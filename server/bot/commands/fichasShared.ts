// Mensajes de la economía con Fichas que comparten los comandos de barra y los de prefijo (&bal, &daily…).
import { EmbedBuilder, type User } from 'discord.js';
import { formatCoins } from '../services/economy';
import {
  FICHAS_RULES,
  ServerOfflineError,
  UNLINKED_MESSAGE,
  bankBalance,
  bankTop,
  dailyRewardForStreak,
  getLink,
  getLinksByUuid,
  pendingFor,
  streakOf,
  todayEarnings,
  type FichasDailyResult,
  type FichasWorkResult,
  type QueuedCredit,
} from '../services/fichas';
import type { LotteryStatus } from '../services/fichasCasino';
import { discordRelativeTime } from '../utils/interactions';

export const ONLY_FICHAS_MESSAGE = '🎟️ Este comando es del servidor de Discord de Minecraft, donde se juega con Fichas.';
export const NO_BANK_MESSAGE = '🏦 Aquí no hay banco aparte: todas tus fichas están en tu saldo del servidor de Minecraft, y nadie te las puede robar.';
export const DISABLED_WITH_FICHAS = '⛔ Ese comando está apagado en este servidor. Las fichas se ganan jugando en el servidor, platicando, en llamada, con `/daily`, `/work` y las misiones.';

const GOLD = 0xFFD700;

/** Cómo queda el saldo después de un pago: ya llegó, o llega solo cuando el servidor conteste. */
export function deliveryText(delivery: QueuedCredit): string {
  return delivery.status === 'paid'
    ? formatCoins(delivery.balance)
    : '⏳ Llega a tu saldo en cuanto el servidor de Minecraft conteste.';
}

export async function fichasBalanceEmbed(guildId: string, target: User, requester?: User): Promise<EmbedBuilder> {
  const embed = new EmbedBuilder()
    .setColor(GOLD)
    .setAuthor({ name: target.displayName, iconURL: target.displayAvatarURL() })
    .setTitle('🎟️ Fichas')
    .setTimestamp();
  const other = requester && requester.id !== target.id;
  if (other) embed.setFooter({ text: `Consultado por ${requester.displayName}`, iconURL: requester.displayAvatarURL() });
  if (target.bot) return embed.setDescription('Los bots no juegan con fichas. 🤖');

  const link = await getLink(guildId, target.id);
  if (!link) {
    return embed.setDescription(other ? `${target} todavía no vincula su cuenta de Minecraft.` : UNLINKED_MESSAGE);
  }

  let balanceText: string;
  try {
    const balance = await bankBalance(link.uuid);
    balanceText = balance === null ? '❔ El servidor no encuentra a este jugador' : `**${formatCoins(balance)}**`;
  } catch (error) {
    if (!(error instanceof ServerOfflineError)) throw error;
    balanceText = '🔌 El servidor está apagado; el saldo sigue guardado ahí.';
  }
  const [pending, today, streak] = await Promise.all([
    pendingFor(guildId, target.id),
    todayEarnings(guildId, target.id),
    streakOf(guildId, target.id),
  ]);

  embed.addFields(
    { name: 'Saldo en el servidor', value: balanceText, inline: true },
    { name: 'Jugador', value: link.playerName, inline: true },
  );
  if (pending > 0) {
    embed.addFields({ name: '⏳ Por llegar', value: `${formatCoins(pending)}: llegan solas en cuanto el servidor conteste.` });
  }
  embed.addFields({
    name: 'Hoy en Discord',
    value: `💬 ${today.messages}/${FICHAS_RULES.messageDailyCap} por mensajes · 🎙️ ${today.voice}/${FICHAS_RULES.voiceDailyCap} en llamada · 💼 ${today.work}/${FICHAS_RULES.workPerDay} trabajos`,
  });
  if (streak > 0) embed.addFields({ name: '🔥 Racha de /daily', value: `${streak} ${streak === 1 ? 'día' : 'días'}`, inline: true });
  return embed;
}

export function fichasDailyEmbed(result: FichasDailyResult): EmbedBuilder {
  if (!result.ok && result.reason === 'unlinked') {
    return new EmbedBuilder().setColor(0xF39C12).setDescription(UNLINKED_MESSAGE);
  }
  if (!result.ok) {
    return new EmbedBuilder()
      .setColor(0xF39C12)
      .setTitle('⏳ Ya reclamaste tu /daily de hoy')
      .setDescription(`El siguiente sale a medianoche (hora del centro de México), ${discordRelativeTime(result.retryInMs)}.`);
  }
  const streakText = result.streakLost
    ? `${result.streak} día (te saltaste uno, así que empezó de nuevo)`
    : `${result.streak} ${result.streak === 1 ? 'día' : 'días'} seguidos`;
  return new EmbedBuilder()
    .setColor(0x4CAF50)
    .setTitle('🎁 ¡/daily reclamado!')
    .setDescription(`Recibiste **${formatCoins(result.reward)}**.`)
    .addFields(
      { name: '🔥 Racha', value: streakText, inline: true },
      { name: '📅 Mañana', value: `+${formatCoins(dailyRewardForStreak(result.streak + 1))}`, inline: true },
      { name: '🎟️ Tus fichas', value: deliveryText(result.delivery), inline: true },
    )
    .setFooter({ text: `${FICHAS_RULES.dailyBase} el primer día y +${FICHAS_RULES.dailyPerStreakDay} por cada día seguido, hasta ${FICHAS_RULES.dailyMax}. Si te saltas un día, vuelve a empezar.` })
    .setTimestamp();
}

export function fichasWorkEmbed(result: FichasWorkResult, job: { emoji: string; name: string }): EmbedBuilder {
  if (!result.ok && result.reason === 'unlinked') {
    return new EmbedBuilder().setColor(0xF39C12).setDescription(UNLINKED_MESSAGE);
  }
  if (!result.ok) {
    return new EmbedBuilder()
      .setColor(0xF39C12)
      .setTitle('😮‍💨 Ya trabajaste todo lo de hoy')
      .setDescription(`Son ${FICHAS_RULES.workPerDay} turnos al día. Mañana hay más (${discordRelativeTime(result.retryInMs)}).`);
  }
  return new EmbedBuilder()
    .setColor(0x4CAF50)
    .setTitle(`${job.emoji} Trabajo: ${job.name}`)
    .setDescription(`Trabajaste como **${job.name}** y ganaste **${formatCoins(result.amount)}**.`)
    .addFields(
      { name: '💼 Hoy', value: `${result.count} de ${FICHAS_RULES.workPerDay} turnos`, inline: true },
      { name: '🎟️ Tus fichas', value: deliveryText(result.delivery), inline: true },
    )
    .setTimestamp();
}

/** Ranking del servidor (los saldos viven en Minecraft). Devuelve texto si no se puede. */
export async function fichasLeaderboard(guildId: string, limit: number): Promise<EmbedBuilder | string> {
  let top;
  try {
    top = await bankTop(Math.min(limit, 10));
  } catch (error) {
    if (error instanceof ServerOfflineError) return '🔌 El servidor de Minecraft está apagado; el ranking sale de ahí. Inténtalo cuando esté prendido.';
    throw error;
  }
  if (top.length === 0) return 'Todavía nadie tiene fichas en el servidor.';
  const discordIds = await getLinksByUuid(guildId, top.map((row) => row.uuid ?? ''));
  const lines = top.map((row, index) => {
    const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `**${index + 1}.**`;
    const discordId = row.uuid ? discordIds.get(row.uuid.toLowerCase()) : undefined;
    return `${medal} ${row.nombre}${discordId ? ` (<@${discordId}>)` : ''} — ${formatCoins(row.saldo)}`;
  });
  return new EmbedBuilder()
    .setColor(GOLD)
    .setTitle('🏆 Los que más fichas tienen')
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Saldos del servidor de Minecraft' })
    .setTimestamp();
}

export function lotteryEmbed(status: LotteryStatus, pool: number | null): EmbedBuilder {
  const drawAt = status.drawAt ? Math.floor(status.drawAt.getTime() / 1000) : null;
  const embed = new EmbedBuilder()
    .setColor(0xF1C40F)
    .setTitle('🎟️ Lotería semanal')
    .addFields(
      { name: '🗓️ Sorteo', value: drawAt ? `<t:${drawAt}:F> (<t:${drawAt}:R>)` : `Domingo ${status.week}, 8 PM`, inline: false },
      { name: '💰 Premio ahora', value: formatCoins(status.prize), inline: true },
      { name: '🎫 Boletos vendidos', value: `${status.total} de ${status.players} ${status.players === 1 ? 'persona' : 'personas'}`, inline: true },
      { name: '🙋 Los tuyos', value: `${status.mine} de ${FICHAS_RULES.lotteryMaxTickets}`, inline: true },
    )
    .setFooter({
      text: `Cada boleto cuesta ${FICHAS_RULES.lotteryTicketPrice} fichas. Sale un boleto al azar y su dueño se lleva ${Math.round(FICHAS_RULES.lotteryPrizeShare * 100)} de cada 100 fichas juntadas.`,
    });
  if (pool !== null) embed.addFields({ name: '🎰 Pozo del casino', value: `${formatCoins(pool)}: se lo lleva quien saque tres 7 en \`/slots\`.` });
  return embed;
}
