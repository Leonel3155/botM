// Lo del casino con Fichas que no es una apuesta suelta: la lotería semanal, el coinflip entre dos
// personas y el cierre de cada domingo a las 8 PM (hora del centro de México): sorteo de la lotería y
// ranking del casino, publicados en FICHAS_CANAL_CASINO. También corre las tareas de cada minuto.
import crypto from 'node:crypto';
import { EmbedBuilder, type Client } from 'discord.js';
import { and, asc, eq, lte } from 'drizzle-orm';
import { db } from '../../db';
import { fichasCasinoWeek, fichasLottery, fichasWeeklyRuns } from '@shared/schema';
import { formatCoins, resolveFichasHolds } from './economy';
import {
  FICHAS_RULES,
  FICHAS_TIMEZONE,
  WEEKLY_DRAW_HOUR,
  bankPool,
  coinflipFee,
  deliverQueued,
  drawWeekKey,
  fichasConfig,
  flushOutbox,
  getLink,
  holdFichas,
  insertCredit,
  lastDueDrawKey,
  poolShareOf,
  queuePool,
  recordCasino,
  refundHold,
  settleHolds,
  type QueuedCredit,
} from './fichas';
import { resolveSendableChannel } from './channels';
import { zonedTimeToDate } from './timezone';

// ===== Lotería semanal =====
// Boletos de 25, hasta 10 por persona y semana. El domingo a las 8 PM sale un boleto al azar y su dueño
// se lleva 90 de cada 100 fichas juntadas; el resto se lo queda la casa (así no se inflan las fichas).

/** Momento del sorteo de una semana (domingo AAAA-MM-DD a las 8 PM, hora del centro de México). */
export function drawTime(week: string): Date | null {
  const [y, m, d] = week.split('-').map(Number);
  return zonedTimeToDate(y, m, d, WEEKLY_DRAW_HOUR, 0, FICHAS_TIMEZONE);
}

export interface LotteryStatus {
  week: string;
  drawAt: Date | null;
  mine: number;
  total: number;
  players: number;
  prize: number;
}

export async function lotteryStatus(guildId: string, userId: string): Promise<LotteryStatus> {
  const week = drawWeekKey();
  const rows = await db.select().from(fichasLottery)
    .where(and(eq(fichasLottery.guildId, guildId), eq(fichasLottery.week, week)));
  const total = rows.reduce((sum, row) => sum + row.tickets, 0);
  return {
    week,
    drawAt: drawTime(week),
    mine: rows.find((row) => row.userId === userId)?.tickets ?? 0,
    total,
    players: rows.filter((row) => row.tickets > 0).length,
    prize: Math.floor(total * FICHAS_RULES.lotteryTicketPrice * FICHAS_RULES.lotteryPrizeShare),
  };
}

export type LotteryBuyResult =
  | { ok: true; bought: number; mine: number; week: string; balance: number }
  | { ok: false; reason: 'unlinked' | 'offline' | 'closing' }
  | { ok: false; reason: 'limit'; mine: number }
  | { ok: false; reason: 'insufficient'; available: number };

class LotteryLimitError extends Error {
  constructor(readonly mine: number) {
    super('Tope de boletos');
  }
}
class LotteryClosingError extends Error {}

/** Compra boletos para el próximo sorteo. Úsalo dentro de economyTask. */
export async function buyLotteryTickets(guildId: string, userId: string, count: number): Promise<LotteryBuyResult> {
  if (!Number.isSafeInteger(count) || count < 1) throw new Error(`Cantidad de boletos inválida: ${count}`);
  const link = await getLink(guildId, userId);
  if (!link) return { ok: false, reason: 'unlinked' };

  const before = await lotteryStatus(guildId, userId);
  if (before.mine + count > FICHAS_RULES.lotteryMaxTickets) return { ok: false, reason: 'limit', mine: before.mine };

  const cost = count * FICHAS_RULES.lotteryTicketPrice;
  const hold = await holdFichas(guildId, userId, link.uuid, cost, `Loteria: ${count} boleto(s)`);
  if (!hold.ok) {
    if (hold.reason === 'insufficient') return { ok: false, reason: 'insufficient', available: hold.balance };
    if (hold.reason === 'offline') return { ok: false, reason: 'offline' };
    return { ok: false, reason: 'unlinked' };
  }

  try {
    const settled = await settleHolds([hold.holdId], [], async (tx) => {
      // La semana se vuelve a calcular aquí: si justo dieron las 8 PM del domingo, va al sorteo siguiente
      const week = drawWeekKey();
      const [run] = await tx.select({ week: fichasWeeklyRuns.week }).from(fichasWeeklyRuns)
        .where(and(eq(fichasWeeklyRuns.guildId, guildId), eq(fichasWeeklyRuns.week, week))).limit(1);
      if (run) throw new LotteryClosingError();
      const where = and(eq(fichasLottery.guildId, guildId), eq(fichasLottery.week, week), eq(fichasLottery.userId, userId));
      await tx.insert(fichasLottery).values({ guildId, week, userId, uuid: link.uuid, tickets: 0 }).onConflictDoNothing();
      const [row] = await tx.select().from(fichasLottery).where(where).for('update');
      if (row.tickets + count > FICHAS_RULES.lotteryMaxTickets) throw new LotteryLimitError(row.tickets);
      await tx.update(fichasLottery).set({ tickets: row.tickets + count, uuid: link.uuid }).where(where);
      return { week, mine: row.tickets + count };
    });
    if (!settled?.info) throw new Error('La retención de los boletos ya no estaba');
    return { ok: true, bought: count, mine: settled.info.mine, week: settled.info.week, balance: hold.balance };
  } catch (error) {
    // No se apuntaron los boletos: se devuelve lo cobrado (si esto también falla, se devuelve solo después)
    await refundHold(hold.holdId).catch((refundError) => console.error('[FICHAS] No pude devolver una compra de boletos:', refundError));
    if (error instanceof LotteryLimitError) return { ok: false, reason: 'limit', mine: error.mine };
    if (error instanceof LotteryClosingError) return { ok: false, reason: 'closing' };
    throw error;
  }
}

// ===== Coinflip entre dos personas =====
// Los dos ponen lo mismo (de 10 a 500) y el ganador se lleva todo menos 5 de cada 100. De esa comisión,
// 2 de cada 100 del bote van al pozo; lo demás se lo queda la casa.

export type CoinflipStake =
  | { ok: true; holdId: string; uuid: string; balance: number }
  | { ok: false; reason: 'unlinked' }
  | { ok: false; reason: 'offline' }
  | { ok: false; reason: 'insufficient'; available: number };

/** Retiene lo que pone un jugador. Úsalo dentro de economyTask de esa persona. */
export async function stakeCoinflip(guildId: string, userId: string, amount: number, against: string): Promise<CoinflipStake> {
  const link = await getLink(guildId, userId);
  if (!link) return { ok: false, reason: 'unlinked' };
  const hold = await holdFichas(guildId, userId, link.uuid, amount, `Coinflip contra ${against}`);
  if (hold.ok) return { ok: true, holdId: hold.holdId, uuid: link.uuid, balance: hold.balance };
  if (hold.reason === 'insufficient') return { ok: false, reason: 'insufficient', available: hold.balance };
  if (hold.reason === 'offline') return { ok: false, reason: 'offline' };
  return { ok: false, reason: 'unlinked' };
}

export interface CoinflipSide {
  userId: string;
  uuid: string;
  holdId: string;
}

export interface CoinflipResult {
  winner: CoinflipSide;
  loser: CoinflipSide;
  pot: number;
  fee: number;
  prize: number;
  delivery: QueuedCredit;
}

/** Tira la moneda y paga al ganador en la misma transacción que cierra las dos retenciones. */
export async function settleCoinflip(guildId: string, a: CoinflipSide, b: CoinflipSide, amount: number): Promise<CoinflipResult> {
  const pot = amount * 2;
  const fee = coinflipFee(pot);
  const prize = pot - fee;
  const [winner, loser] = crypto.randomInt(2) === 0 ? [a, b] : [b, a];
  const settled = await settleHolds([a.holdId, b.holdId], [
    { guildId, userId: winner.userId, uuid: winner.uuid, amount: prize, reason: 'Coinflip ganado' },
  ]);
  if (!settled) throw new Error('Coinflip: una de las retenciones ya no estaba');

  queuePool(guildId, poolShareOf(pot), 'Pozo: Coinflip').catch((error) => console.error('[FICHAS] No pude apuntar el aporte al pozo:', error));
  void recordCasino(guildId, winner.userId, amount, prize - amount);
  void recordCasino(guildId, loser.userId, amount, -amount);
  return { winner, loser, pot, fee, prize, delivery: settled.deliveries[0] ?? { status: 'queued' } };
}

/** Devuelve lo retenido de un coinflip que no se jugó. */
export async function cancelCoinflipStake(holdId: string): Promise<void> {
  try {
    await refundHold(holdId);
  } catch (error) {
    console.error('[FICHAS] No pude devolver lo de un coinflip cancelado; se devolverá solo:', error);
  }
}

// ===== Cierre del domingo =====

export interface WeeklySummary {
  lottery: { winnerId: string; tickets: number; total: number; players: number; prize: number } | null;
  winners: { userId: string; net: number }[];
  losers: { userId: string; net: number }[];
  wagered: number;
  players: number;
}

/** Semanas ya cerradas (su domingo 8 PM pasó) con boletos o apuestas y todavía sin sorteo. */
async function dueWeeks(guildId: string): Promise<string[]> {
  const last = lastDueDrawKey();
  const [lottery, casino, runs] = await Promise.all([
    db.selectDistinct({ week: fichasLottery.week }).from(fichasLottery)
      .where(and(eq(fichasLottery.guildId, guildId), lte(fichasLottery.week, last))),
    db.selectDistinct({ week: fichasCasinoWeek.week }).from(fichasCasinoWeek)
      .where(and(eq(fichasCasinoWeek.guildId, guildId), lte(fichasCasinoWeek.week, last))),
    db.select({ week: fichasWeeklyRuns.week }).from(fichasWeeklyRuns).where(eq(fichasWeeklyRuns.guildId, guildId)),
  ]);
  const done = new Set(runs.map((r) => r.week));
  return [...new Set([...lottery, ...casino].map((r) => r.week))].filter((w) => !done.has(w)).sort();
}

/** Sortea la lotería y arma el ranking de una semana. null si otro ya lo hizo. */
async function closeWeek(guildId: string, week: string): Promise<{ summary: WeeklySummary; prizeOpId?: string } | null> {
  return db.transaction(async (tx) => {
    const claimed = await tx.insert(fichasWeeklyRuns).values({ guildId, week }).onConflictDoNothing()
      .returning({ week: fichasWeeklyRuns.week });
    if (claimed.length === 0) return null;

    const tickets = await tx.select().from(fichasLottery)
      .where(and(eq(fichasLottery.guildId, guildId), eq(fichasLottery.week, week)))
      .orderBy(asc(fichasLottery.userId));
    const holders = tickets.filter((row) => row.tickets > 0);
    const total = holders.reduce((sum, row) => sum + row.tickets, 0);

    let lottery: WeeklySummary['lottery'] = null;
    let prizeOpId: string | undefined;
    if (total > 0) {
      // Cada boleto tiene la misma probabilidad
      let pick = crypto.randomInt(total);
      const winner = holders.find((row) => (pick -= row.tickets) < 0) ?? holders[holders.length - 1];
      const prize = Math.floor(total * FICHAS_RULES.lotteryTicketPrice * FICHAS_RULES.lotteryPrizeShare);
      if (prize > 0) {
        prizeOpId = await insertCredit(tx, {
          guildId,
          userId: winner.userId,
          uuid: winner.uuid,
          amount: prize,
          reason: 'Loteria semanal',
          opId: `loteria-${guildId}-${week}`,
        });
      }
      lottery = { winnerId: winner.userId, tickets: winner.tickets, total, players: holders.length, prize };
    }

    const casino = await tx.select().from(fichasCasinoWeek)
      .where(and(eq(fichasCasinoWeek.guildId, guildId), eq(fichasCasinoWeek.week, week)));
    const summary: WeeklySummary = {
      lottery,
      winners: casino.filter((r) => r.net > 0).sort((x, y) => y.net - x.net).slice(0, 3).map((r) => ({ userId: r.userId, net: r.net })),
      losers: casino.filter((r) => r.net < 0).sort((x, y) => x.net - y.net).slice(0, 3).map((r) => ({ userId: r.userId, net: r.net })),
      wagered: casino.reduce((sum, r) => sum + r.wagered, 0),
      players: casino.length,
    };
    await tx.update(fichasWeeklyRuns).set({ summary })
      .where(and(eq(fichasWeeklyRuns.guildId, guildId), eq(fichasWeeklyRuns.week, week)));
    return { summary, prizeOpId };
  });
}

function weekLabel(week: string): string {
  const [y, m, d] = week.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function weeklyEmbed(week: string, summary: WeeklySummary, pool: number | null, late: boolean): EmbedBuilder {
  const medals = ['🥇', '🥈', '🥉'];
  const embed = new EmbedBuilder()
    .setColor(0xF1C40F)
    .setTitle(`🎰 Cierre de la semana · domingo ${weekLabel(week)}`)
    .setTimestamp();
  if (late) embed.setDescription('BotM estaba apagado a la hora del cierre, así que se hizo en cuanto volvió.');

  const lottery = summary.lottery
    ? `Ganó <@${summary.lottery.winnerId}> con ${summary.lottery.tickets} de ${summary.lottery.total} boletos y se lleva **${formatCoins(summary.lottery.prize)}**.`
    : 'Nadie compró boletos esta semana. Se compran con `/loteria comprar`.';
  embed.addFields({ name: '🎟️ Lotería', value: lottery });

  if (summary.players > 0) {
    embed.addFields(
      {
        name: '📈 Los que más ganaron',
        value: summary.winners.length ? summary.winners.map((r, i) => `${medals[i]} <@${r.userId}> +${formatCoins(r.net)}`).join('\n') : 'Nadie terminó arriba.',
        inline: true,
      },
      {
        name: '📉 Los que más perdieron',
        value: summary.losers.length ? summary.losers.map((r, i) => `${medals[i]} <@${r.userId}> −${formatCoins(-r.net)}`).join('\n') : 'Nadie terminó abajo.',
        inline: true,
      },
      { name: '🎲 Apostado en la semana', value: formatCoins(summary.wagered), inline: false },
    );
  }
  if (pool !== null) embed.setFooter({ text: `El pozo va en ${formatCoins(pool)}: se lo lleva quien saque tres 7 en /slots.` });
  return embed;
}

async function postWeekly(client: Client, guildId: string, week: string, summary: WeeklySummary): Promise<void> {
  if (!summary.lottery && summary.players === 0) return;
  const channelId = fichasConfig()?.casinoChannelId;
  const guild = client.guilds.cache.get(guildId);
  if (!channelId || !guild) {
    console.log(`[FICHAS] Cierre de la semana ${week} hecho; no lo publico porque falta FICHAS_CANAL_CASINO.`);
    return;
  }
  const check = resolveSendableChannel(guild, channelId);
  if (!check.ok) {
    console.warn(`[FICHAS] No puedo publicar el cierre de la semana en el canal ${channelId}: ${check.reason.replace(/\*\*/g, '')}`);
    return;
  }
  const pool = await bankPool().catch(() => null);
  const late = Date.now() - (drawTime(week)?.getTime() ?? Date.now()) > 30 * 60_000;
  const winnerId = summary.lottery?.winnerId;
  await check.channel.send({
    content: winnerId ? `🎉 ¡<@${winnerId}> ganó la lotería de la semana!` : undefined,
    embeds: [weeklyEmbed(week, summary, pool, late)],
    allowedMentions: { users: winnerId ? [winnerId] : [] },
  });
}

let weeklyRunning = false;

async function weeklyTick(client: Client, guildId: string): Promise<void> {
  if (weeklyRunning) return;
  weeklyRunning = true;
  try {
    for (const week of await dueWeeks(guildId)) {
      const closed = await closeWeek(guildId, week);
      if (!closed) continue;
      console.log(`[FICHAS] Cierre de la semana ${week}: ${closed.summary.lottery ? `ganó la lotería ${closed.summary.lottery.winnerId} (${closed.summary.lottery.prize} fichas)` : 'sin lotería'}, ${closed.summary.players} en el casino.`);
      if (closed.prizeOpId) await deliverQueued(closed.prizeOpId);
      await postWeekly(client, guildId, week, closed.summary).catch((error) => console.error('[FICHAS] No pude publicar el cierre de la semana:', error));
    }
  } catch (error) {
    console.error('[FICHAS] Error en el cierre de la semana:', error);
  } finally {
    weeklyRunning = false;
  }
}

// ===== Cada minuto (desde el programador) =====

export async function fichasTick(client: Client): Promise<void> {
  const config = fichasConfig();
  if (!config) return;
  try {
    await flushOutbox();
    await resolveFichasHolds();
    if (client.isReady()) await weeklyTick(client, config.guildId);
  } catch (error) {
    console.error('[FICHAS] Error en las tareas de cada minuto:', error);
  }
}
