// Fichas: en el servidor de Discord de FICHAS_SERVIDOR_DISCORD el saldo vive en el servidor de Minecraft
// (plugin Fichas, sobre EssentialsX). BotM no guarda saldos ahí: los pide y los mueve por RCON con los
// comandos de consola "fichasbot", que contestan una sola línea que empieza con un estado (OK, SIN_SALDO…).
//
// - Ganar (mensajes, voz, /daily, /work, premios): se apunta primero en fichas_outbox y luego se manda.
//   Si el servidor está apagado, espera ahí y se suma cuando vuelva. Cada envío lleva un op_id y el
//   servidor no aplica dos veces el mismo, así que reintentar nunca paga doble.
// - Gastar (casino, tienda, /give): se cobra en el momento. Si el servidor está apagado no se puede,
//   para que nadie gaste dos veces lo mismo.
// - Sin vincular (/vincular) se puede hablar, pero no ganar ni gastar fichas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../../db';
import {
  fichasCasinoWeek,
  fichasDaily,
  fichasOutbox,
  fichasStreaks,
  minecraftLinks,
  pendingBets,
  type MinecraftLink,
} from '@shared/schema';
import { RconAuthError, RconClient, RconUnavailableError } from './rcon';
import { getLocalDateString, getZonedParts, zonedTimeToDate } from './timezone';

export const FICHAS_TIMEZONE = 'America/Mexico_City';

// Los números del plan aprobado (documento "Plan del servidor: monedas, misiones y Discord")
export const FICHAS_RULES = {
  messageCoins: 2,
  messageDailyCap: 60,
  messageMinLetters: 5,
  voiceCoins: 5,
  voiceMinutesPerPayout: 10,
  voiceDailyCap: 90,
  dailyBase: 50,
  dailyPerStreakDay: 10,
  dailyMax: 150,
  workMin: 20,
  workMax: 40,
  workPerDay: 5,
  maxBet: 500,
  poolShare: 0.02,
  coinflipMin: 10,
  coinflipMax: 500,
  coinflipFee: 0.05,
  lotteryTicketPrice: 25,
  lotteryMaxTickets: 10,
  lotteryPrizeShare: 0.9,
} as const;

// ===== Configuración =====

export interface FichasConfig {
  guildId: string;
  rcon: { host: string; port: number; password: string } | null;
  casinoChannelId?: string;
  commandsChannelId?: string;
}

let cachedConfig: FichasConfig | null | undefined;

/** Lee server.properties (formato .properties de Java) sin escribir nada en la consola. */
export function parseProperties(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const match = /^((?:\\.|[^=:\s\\])+)\s*[=:\s]\s*(.*)$/.exec(line);
    if (!match) continue;
    const unescape = (s: string) => s.replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (_m, hex: string | undefined, ch: string | undefined) => {
      if (hex) return String.fromCharCode(parseInt(hex, 16));
      if (ch === 't') return '\t';
      if (ch === 'n') return '\n';
      if (ch === 'r') return '\r';
      return ch ?? '';
    });
    result[unescape(match[1])] = unescape(match[2]);
  }
  return result;
}

function readServerProperties(folder: string): Record<string, string> {
  try {
    return parseProperties(fs.readFileSync(path.join(folder, 'server.properties'), 'utf8'));
  } catch (error) {
    console.error(`[FICHAS] No pude leer server.properties en ${folder}: ${(error as Error).message}`);
    return {};
  }
}

function channelEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value && /^\d{17,20}$/.test(value) ? value : undefined;
}

function loadConfig(): FichasConfig | null {
  const guildId = process.env.FICHAS_SERVIDOR_DISCORD?.trim();
  if (!guildId) return null;
  if (!/^\d{17,20}$/.test(guildId)) {
    console.error('[FICHAS] FICHAS_SERVIDOR_DISCORD no es un ID de servidor de Discord válido; las Fichas quedan apagadas.');
    return null;
  }

  const folder = process.env.MINECRAFT_CARPETA?.trim();
  const props = folder ? readServerProperties(folder) : {};
  const host = process.env.MINECRAFT_RCON_HOST?.trim() || '127.0.0.1';
  const port = Number(process.env.MINECRAFT_RCON_PUERTO?.trim() || props['rcon.port'] || '25575');
  const password = process.env.MINECRAFT_RCON_CONTRASENA?.trim() || props['rcon.password'] || '';

  let rcon: FichasConfig['rcon'] = null;
  if (!password) {
    console.error('[FICHAS] Falta la contraseña de RCON. Pon en MINECRAFT_CARPETA la carpeta del servidor (BotM la lee de server.properties). Mientras tanto lo ganado se guarda y el casino y la tienda esperan.');
  } else if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('[FICHAS] El puerto de RCON no es válido. Mientras tanto lo ganado se guarda y el casino y la tienda esperan.');
  } else {
    rcon = { host, port, password };
  }

  return {
    guildId,
    rcon,
    casinoChannelId: channelEnv('FICHAS_CANAL_CASINO'),
    commandsChannelId: channelEnv('FICHAS_CANAL_COMANDOS'),
  };
}

export function fichasConfig(): FichasConfig | null {
  if (cachedConfig === undefined) cachedConfig = loadConfig();
  return cachedConfig;
}

/** true en el servidor de Discord donde el saldo vive en Minecraft. */
export function isFichasGuild(guildId: string | null | undefined): boolean {
  const config = fichasConfig();
  return !!config && !!guildId && config.guildId === guildId;
}

/** Hay algún servidor con Fichas (cambia la palabra "monedas" por "fichas" en los mensajes). */
export function fichasEnabled(): boolean {
  return fichasConfig() !== null;
}

// ===== Errores =====

/** El servidor de Minecraft no contesta (apagado, sin RCON o sin el plugin). */
export class ServerOfflineError extends Error {
  /** true si el comando alcanzó a salir y se perdió la respuesta: el servidor pudo haberlo aplicado. */
  readonly maybeApplied: boolean;

  constructor(message: string, options?: { cause?: unknown; maybeApplied?: boolean }) {
    super(message, options);
    this.name = 'ServerOfflineError';
    this.maybeApplied = options?.maybeApplied ?? false;
  }
}

/** El plugin contestó ERROR: no aplicó nada. */
export class BankError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BankError';
  }
}

export const OFFLINE_MESSAGE = '🔌 El servidor de Minecraft está apagado o no contesta. El casino y la tienda vuelven cuando prenda; lo que ganes mientras tanto se guarda y se suma solo. Si algo se alcanzó a cobrar, se te devuelve solo en unos minutos.';
export const UNLINKED_MESSAGE = '🔗 Primero vincula tu cuenta: entra al servidor de Minecraft, escribe `/vincular` y luego usa aquí `/vincular` con el código que te salga.';

// ===== Conexión con el servidor =====

let client: RconClient | null = null;
let lastOnline = false;
let lastProblemLog = 0;
// Tras un fallo de conexión no se vuelve a intentar durante unos segundos: si el servidor está apagado,
// cada mensaje premiado esperaría su propio intento de conexión
export const RETRY_AFTER_FAILURE_MS = 10_000;
let offlineUntil = 0;

function rcon(): RconClient {
  const config = fichasConfig();
  if (!config?.rcon) throw new ServerOfflineError('RCON no está configurado');
  if (!client) {
    client = new RconClient({ ...config.rcon, connectTimeoutMs: 3000, commandTimeoutMs: 5000 });
  }
  return client;
}

function logProblem(message: string): void {
  const now = Date.now();
  // Una vez cada 10 minutos basta: si el servidor está apagado, esto se repetiría cada minuto
  if (now - lastProblemLog > 10 * 60_000 || lastOnline) {
    console.warn(`[FICHAS] ${message}`);
    lastProblemLog = now;
  }
  lastOnline = false;
}

export interface BankReply {
  status: string;
  args: string[];
  rest: string;
}

/** Quita colores de Minecraft y se queda con la primera línea. */
export function parseReply(raw: string): BankReply {
  const line = raw.replace(/§[0-9a-fk-orx]/gi, '').split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? '';
  const space = line.indexOf(' ');
  const status = (space < 0 ? line : line.slice(0, space)).toUpperCase();
  const rest = space < 0 ? '' : line.slice(space + 1).trim();
  return { status, args: rest ? rest.split(/\s+/) : [], rest };
}

const KNOWN_STATUSES = new Set(['OK', 'REPETIDO', 'SIN_SALDO', 'NO_CUENTA', 'CODIGO_INVALIDO', 'NO_VINCULADO', 'ITEM_INVALIDO', 'VACIO', 'ERROR']);

async function call(command: string): Promise<BankReply> {
  if (Date.now() < offlineUntil) throw new ServerOfflineError('El servidor no contestó hace unos segundos');
  let raw: string;
  try {
    raw = await rcon().command(command);
  } catch (error) {
    if (error instanceof RconUnavailableError || error instanceof RconAuthError) offlineUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
    if (error instanceof ServerOfflineError) {
      logProblem(error.message);
      throw error;
    }
    if (error instanceof RconAuthError) {
      logProblem('RCON rechazó la contraseña. Revisa MINECRAFT_CARPETA o MINECRAFT_RCON_CONTRASENA.');
      throw new ServerOfflineError('RCON rechazó la contraseña', { cause: error });
    }
    if (error instanceof RconUnavailableError) {
      logProblem(`El servidor no contesta: ${error.message}`);
      throw new ServerOfflineError(error.message, { cause: error, maybeApplied: error.sent });
    }
    throw error;
  }
  const reply = parseReply(raw);
  if (!KNOWN_STATUSES.has(reply.status)) {
    // Sin el plugin, Minecraft contesta "Unknown or incomplete command...": ahí seguro no se aplicó nada.
    // Cualquier otra cosa (un error interno a medio comando) se trata como "quizá se aplicó".
    offlineUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
    logProblem(`Respuesta inesperada del servidor a "${command.split(' ').slice(0, 2).join(' ')}": ${raw.slice(0, 120)}`);
    const unknownCommand = /unknown|incomplete|desconocido/i.test(raw);
    throw new ServerOfflineError('El plugin Fichas no contestó como se esperaba', { maybeApplied: !unknownCommand });
  }
  offlineUntil = 0;
  if (!lastOnline) {
    lastOnline = true;
    console.log('[FICHAS] Conectado con el servidor de Minecraft.');
  }
  if (reply.status === 'ERROR') throw new BankError(`El plugin Fichas contestó ERROR: ${reply.rest}`);
  return reply;
}

function toInt(value: string | undefined): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Número inválido en la respuesta del servidor: ${value}`);
  return Math.floor(n);
}

/** Texto seguro para el servidor: sin saltos de línea ni caracteres raros, y corto. */
export function cleanReason(text: string): string {
  return text
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'BotM';
}

export function newOpId(prefix: string): string {
  return `${prefix.replace(/[^a-z0-9]/gi, '').slice(0, 16)}-${crypto.randomUUID()}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(uuid: string): void {
  if (!UUID_RE.test(uuid)) throw new Error(`UUID inválido: ${uuid}`);
}

function assertAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`Cantidad inválida: ${amount}`);
}

// ===== Banco del servidor (comandos fichasbot) =====

export async function bankPing(): Promise<boolean> {
  try {
    return (await call('fichasbot ping')).status === 'OK';
  } catch {
    return false;
  }
}

export async function bankBalance(uuid: string): Promise<number | null> {
  assertUuid(uuid);
  const reply = await call(`fichasbot saldo ${uuid}`);
  if (reply.status === 'NO_CUENTA') return null;
  return toInt(reply.args[0]);
}

export type ChargeResult =
  | { ok: true; balance: number }
  | { ok: false; reason: 'insufficient'; balance: number }
  | { ok: false; reason: 'no_account' };

export async function bankCharge(uuid: string, amount: number, opId: string, reason: string): Promise<ChargeResult> {
  assertUuid(uuid);
  assertAmount(amount);
  const reply = await call(`fichasbot cobrar ${uuid} ${amount} ${opId} ${cleanReason(reason)}`);
  switch (reply.status) {
    case 'OK':
    case 'REPETIDO':
      return { ok: true, balance: toInt(reply.args[0]) };
    case 'SIN_SALDO':
      return { ok: false, reason: 'insufficient', balance: toInt(reply.args[0]) };
    case 'NO_CUENTA':
      return { ok: false, reason: 'no_account' };
    default:
      throw new Error(`Respuesta inesperada a cobrar: ${reply.status}`);
  }
}

export type CreditResult = { ok: true; balance: number } | { ok: false; reason: 'no_account' };

export async function bankCredit(uuid: string, amount: number, opId: string, reason: string): Promise<CreditResult> {
  assertUuid(uuid);
  assertAmount(amount);
  const reply = await call(`fichasbot dar ${uuid} ${amount} ${opId} ${cleanReason(reason)}`);
  switch (reply.status) {
    case 'OK':
    case 'REPETIDO':
      return { ok: true, balance: toInt(reply.args[0]) };
    case 'NO_CUENTA':
      return { ok: false, reason: 'no_account' };
    default:
      throw new Error(`Respuesta inesperada a dar: ${reply.status}`);
  }
}

export async function bankLink(code: string, discordId: string): Promise<{ ok: true; uuid: string; name: string } | { ok: false }> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(clean)) return { ok: false };
  const reply = await call(`fichasbot vincular ${clean} ${discordId}`);
  if (reply.status !== 'OK') return { ok: false };
  const [uuid, name] = reply.args;
  assertUuid(uuid);
  return { ok: true, uuid, name: name ?? 'jugador' };
}

export async function bankUnlink(discordId: string): Promise<void> {
  await call(`fichasbot desvincular ${discordId}`);
}

/** El jugador al que el servidor tiene unida esta cuenta de Discord (null = a ninguno). */
export async function bankLinkOf(discordId: string): Promise<{ uuid: string; name: string } | null> {
  const reply = await call(`fichasbot vinculo ${discordId}`);
  if (reply.status !== 'OK') return null;
  const [uuid, name] = reply.args;
  assertUuid(uuid);
  return { uuid, name: name ?? 'jugador' };
}

export interface ShopEntry {
  id: string;
  nombre: string;
  precio: number;
}

function parseJson<T>(reply: BankReply, what: string): T {
  try {
    return JSON.parse(reply.rest) as T;
  } catch {
    throw new Error(`El servidor mandó ${what} que no se puede leer`);
  }
}

export async function bankShop(): Promise<ShopEntry[]> {
  const reply = await call('fichasbot tienda');
  const items = parseJson<ShopEntry[]>(reply, 'la tienda');
  return Array.isArray(items)
    ? items.filter((i) => typeof i?.id === 'string' && typeof i?.nombre === 'string' && Number.isSafeInteger(i?.precio) && i.precio > 0)
    : [];
}

// delivered: true = ya está en su inventario; false = le espera en /entregas dentro del juego
export type BuyResult =
  | { ok: true; balance: number; delivered?: boolean }
  | { ok: false; reason: 'insufficient'; balance: number }
  | { ok: false; reason: 'invalid_item' | 'no_account' };

export async function bankBuy(uuid: string, itemId: string, opId: string): Promise<BuyResult> {
  assertUuid(uuid);
  if (!/^[a-z0-9_\-]{1,40}$/i.test(itemId)) return { ok: false, reason: 'invalid_item' };
  const reply = await call(`fichasbot comprar ${uuid} ${itemId} ${opId}`);
  switch (reply.status) {
    case 'OK':
    case 'REPETIDO': {
      const where = reply.args[1]?.toUpperCase();
      return { ok: true, balance: toInt(reply.args[0]), delivered: where === 'ENTREGADO' ? true : where === 'PENDIENTE' ? false : undefined };
    }
    case 'SIN_SALDO':
      return { ok: false, reason: 'insufficient', balance: toInt(reply.args[0]) };
    case 'ITEM_INVALIDO':
      return { ok: false, reason: 'invalid_item' };
    case 'NO_CUENTA':
      return { ok: false, reason: 'no_account' };
    default:
      throw new Error(`Respuesta inesperada a comprar: ${reply.status}`);
  }
}

export interface MissionInfo {
  id: number | string;
  tipo: string; // facil | media | dificil (o lo que mande el plugin)
  nombre: string;
  meta: number | string;
  fichas: number;
}

export interface MissionsToday {
  fecha: string;
  misiones: MissionInfo[];
}

export async function bankMissions(): Promise<MissionsToday> {
  return parseJson<MissionsToday>(await call('fichasbot misiones'), 'las misiones');
}

export interface MissionProgress {
  misiones: { id: number | string; progreso: number; meta: number; hecha: boolean }[];
  bono: boolean;
  tiempo?: { pagado: number; tope: number };
}

export async function bankProgress(uuid: string): Promise<MissionProgress> {
  assertUuid(uuid);
  return parseJson<MissionProgress>(await call(`fichasbot progreso ${uuid}`), 'el progreso');
}

export interface TopEntry {
  uuid: string;
  nombre: string;
  saldo: number;
}

export async function bankTop(limit: number): Promise<TopEntry[]> {
  const n = Math.min(Math.max(Math.floor(limit), 1), 10);
  const rows = parseJson<TopEntry[]>(await call(`fichasbot top ${n}`), 'el ranking');
  return Array.isArray(rows) ? rows.filter((r) => typeof r?.nombre === 'string' && Number.isFinite(r?.saldo)) : [];
}

export async function bankPool(): Promise<number> {
  return toInt((await call('fichasbot pozo')).args[0]);
}

async function bankPoolAdd(amount: number, opId: string): Promise<number> {
  assertAmount(amount);
  const reply = await call(`fichasbot pozo sumar ${amount} ${opId}`);
  return toInt(reply.args[0]);
}

export type PoolWinResult =
  | { ok: true; prize: number; balance: number }
  | { ok: false; reason: 'empty'; balance: number }
  | { ok: false; reason: 'no_account' };

/** Le da todo el pozo a ese jugador (tres 7 en /slots). Con el mismo op_id no lo da dos veces. */
export async function bankPoolWin(uuid: string, opId: string): Promise<PoolWinResult> {
  assertUuid(uuid);
  const reply = await call(`fichasbot pozo cobrar ${uuid} ${opId}`);
  switch (reply.status) {
    case 'OK':
    case 'REPETIDO':
      return { ok: true, prize: toInt(reply.args[0]), balance: toInt(reply.args[1]) };
    case 'VACIO':
      return { ok: false, reason: 'empty', balance: toInt(reply.args[0]) };
    case 'NO_CUENTA':
      return { ok: false, reason: 'no_account' };
    default:
      throw new Error(`Respuesta inesperada a pozo cobrar: ${reply.status}`);
  }
}

// ===== Cuentas vinculadas =====

export async function getLink(guildId: string, userId: string): Promise<MinecraftLink | undefined> {
  const [row] = await db
    .select()
    .from(minecraftLinks)
    .where(and(eq(minecraftLinks.guildId, guildId), eq(minecraftLinks.userId, userId)))
    .limit(1);
  return row;
}

export async function getLinksByUuid(guildId: string, uuids: string[]): Promise<Map<string, string>> {
  if (uuids.length === 0) return new Map();
  const rows = await db.select().from(minecraftLinks).where(eq(minecraftLinks.guildId, guildId));
  const wanted = new Set(uuids.map((u) => u.toLowerCase()));
  return new Map(rows.filter((r) => wanted.has(r.uuid.toLowerCase())).map((r) => [r.uuid.toLowerCase(), r.userId]));
}

export async function countLinks(guildId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(minecraftLinks)
    .where(eq(minecraftLinks.guildId, guildId));
  return row?.n ?? 0;
}

/** Guarda el vínculo; si ese jugador o esa cuenta de Discord ya tenían otro, lo reemplaza. */
export async function saveLink(guildId: string, userId: string, uuid: string, playerName: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(minecraftLinks).where(and(eq(minecraftLinks.guildId, guildId), eq(minecraftLinks.uuid, uuid)));
    await tx.delete(minecraftLinks).where(and(eq(minecraftLinks.guildId, guildId), eq(minecraftLinks.userId, userId)));
    await tx.insert(minecraftLinks).values({ guildId, userId, uuid, playerName, linkedAt: new Date() });
  });
}

export async function deleteLink(guildId: string, userId: string): Promise<boolean> {
  const removed = await db
    .delete(minecraftLinks)
    .where(and(eq(minecraftLinks.guildId, guildId), eq(minecraftLinks.userId, userId)))
    .returning({ uuid: minecraftLinks.uuid });
  return removed.length > 0;
}

// ===== Fichas por entregar (outbox) =====

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// prize: solo en el premio del pozo (0 si el pozo estaba vacío)
export type QueuedCredit = { status: 'paid'; balance: number; prize?: number } | { status: 'queued' };

export interface Credit {
  guildId: string;
  userId: string;
  uuid: string;
  amount: number;
  reason: string;
  /** 'premio_pozo' = darle todo el pozo (amount no se usa). Por defecto 'dar'. */
  kind?: 'dar' | 'premio_pozo';
  opId?: string;
}

/** Apunta un pago dentro de una transacción ya abierta. Mándalo después con deliverQueued(opId). */
export async function insertCredit(tx: Tx, entry: Credit): Promise<string> {
  const kind = entry.kind ?? 'dar';
  assertUuid(entry.uuid);
  if (kind === 'dar') assertAmount(entry.amount);
  const opId = entry.opId ?? newOpId(kind === 'dar' ? 'dar' : 'pozopremio');
  await tx.insert(fichasOutbox).values({
    opId,
    guildId: entry.guildId,
    userId: entry.userId,
    uuid: entry.uuid,
    kind,
    amount: kind === 'dar' ? entry.amount : 0,
    reason: cleanReason(entry.reason),
  });
  return opId;
}

/** Apunta un pago y trata de mandarlo enseguida. Si el servidor no contesta, queda guardado. */
export async function queueCredit(guildId: string, userId: string, uuid: string, amount: number, reason: string): Promise<QueuedCredit> {
  const opId = await db.transaction((tx) => insertCredit(tx, { guildId, userId, uuid, amount, reason }));
  return deliverQueued(opId);
}

/** Aporte al pozo del casino (lo gana quien saque tres 7 en /slots). */
export async function queuePool(guildId: string, amount: number, reason: string): Promise<void> {
  const value = Math.floor(amount);
  if (value <= 0) return;
  const opId = newOpId('pozo');
  await db.insert(fichasOutbox).values({ opId, guildId, kind: 'pozo', amount: value, reason: cleanReason(reason) });
  await deliverQueued(opId);
}

async function markNoAccount(opId: string): Promise<QueuedCredit> {
  await db.update(fichasOutbox)
    .set({ attempts: sql`${fichasOutbox.attempts} + 1`, lastError: 'El servidor no conoce a ese jugador (NO_CUENTA)' })
    .where(eq(fichasOutbox.opId, opId));
  return { status: 'queued' };
}

export async function deliverQueued(opId: string): Promise<QueuedCredit> {
  const [row] = await db.select().from(fichasOutbox).where(eq(fichasOutbox.opId, opId)).limit(1);
  if (!row) return { status: 'queued' };
  try {
    let paid: QueuedCredit & { status: 'paid' };
    if (row.kind === 'pozo') {
      paid = { status: 'paid', balance: await bankPoolAdd(row.amount, row.opId) };
    } else if (row.kind === 'premio_pozo') {
      const result = await bankPoolWin(row.uuid!, row.opId);
      if (!result.ok && result.reason === 'no_account') return await markNoAccount(row.opId);
      paid = result.ok
        ? { status: 'paid', balance: result.balance, prize: result.prize }
        : { status: 'paid', balance: result.balance, prize: 0 };
    } else {
      const result = await bankCredit(row.uuid!, row.amount, row.opId, row.reason);
      if (!result.ok) return await markNoAccount(row.opId);
      paid = { status: 'paid', balance: result.balance };
    }
    await db.delete(fichasOutbox).where(eq(fichasOutbox.opId, row.opId));
    return paid;
  } catch (error) {
    await db.update(fichasOutbox)
      .set({ attempts: sql`${fichasOutbox.attempts} + 1`, lastError: (error as Error).message.slice(0, 200) })
      .where(eq(fichasOutbox.opId, row.opId))
      .catch(() => undefined);
    // Solo la primera vez: después queda en last_error y se reintenta cada minuto sin llenar la consola
    if (!(error instanceof ServerOfflineError) && row.attempts === 0) console.error(`[FICHAS] No pude entregar ${row.opId}:`, error);
    return { status: 'queued' };
  }
}

let flushing = false;

/** Manda lo pendiente (cada minuto, desde el programador). Se detiene en cuanto el servidor no contesta. */
export async function flushOutbox(): Promise<void> {
  if (flushing || !fichasConfig()) return;
  flushing = true;
  try {
    // Los que ya fallaron muchas veces van al final, para que no tapen a los nuevos
    const rows = await db.select({ opId: fichasOutbox.opId }).from(fichasOutbox)
      .orderBy(asc(fichasOutbox.attempts), asc(fichasOutbox.createdAt)).limit(200);
    if (rows.length === 0) return;
    if (!(await bankPing())) return;
    let delivered = 0;
    for (const { opId } of rows) {
      const result = await deliverQueued(opId);
      if (result.status === 'paid') delivered++;
      else if (!lastOnline) break;
    }
    if (delivered > 0) console.log(`[FICHAS] Entregué ${delivered} pago(s) que estaban pendientes.`);
  } catch (error) {
    console.error('[FICHAS] Error al mandar los pagos pendientes:', error);
  } finally {
    flushing = false;
  }
}

/** Lo que una persona tiene por cobrar todavía (para mostrarlo junto a su saldo). */
export async function pendingFor(guildId: string, userId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${fichasOutbox.amount}), 0)::int` })
    .from(fichasOutbox)
    .where(and(eq(fichasOutbox.guildId, guildId), eq(fichasOutbox.userId, userId), eq(fichasOutbox.kind, 'dar')));
  return row?.total ?? 0;
}

/** Pagos pendientes de todo el servidor (para /economy-stats). */
export async function pendingTotals(guildId: string): Promise<{ count: number; amount: number }> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int`, amount: sql<number>`coalesce(sum(${fichasOutbox.amount}), 0)::int` })
    .from(fichasOutbox)
    .where(and(eq(fichasOutbox.guildId, guildId), eq(fichasOutbox.kind, 'dar')));
  return { count: row?.count ?? 0, amount: row?.amount ?? 0 };
}

// ===== Fichas retenidas (lo que se gasta desde Discord) =====
// Apuestas, tienda, regalos y boletos se cobran así:
//  1. se apunta la retención en pending_bets con el op_id del cobro;
//  2. se cobra en el servidor con ese op_id;
//  3. al terminar, en una sola transacción se borra la retención y se apunta lo que haya que pagar.
// Si BotM se apaga a medias, o el servidor no contestó y no se sabe si cobró, la retención se queda y
// resolveHolds la cierra después: repite el cobro con el mismo op_id (el servidor no cobra dos veces el
// mismo: contesta REPETIDO) y lo devuelve. Si el servidor contesta que no alcanza, nunca se cobró.
// Así no se pierde nada ni se devuelve algo que no se cobró.

// Retenciones que este proceso todavía está usando (una partida de blackjack puede durar 10 minutos)
const activeHolds = new Set<string>();
// Una retención abandonada espera esto antes de que resolveHolds la revise
const HOLD_GRACE_MS = 2 * 60_000;

export type HoldResult =
  | { ok: true; holdId: string; uuid: string; amount: number; balance: number }
  | { ok: false; reason: 'insufficient'; balance: number }
  | { ok: false; reason: 'no_account' }
  | { ok: false; reason: 'offline' };

/** Cobra `amount` en el servidor dejando la retención apuntada antes. Ciérrala con settleHolds o refundHold. */
export async function holdFichas(guildId: string, userId: string, uuid: string, amount: number, reason: string): Promise<HoldResult> {
  assertUuid(uuid);
  assertAmount(amount);
  const opId = newOpId('cobro');
  const why = cleanReason(reason);
  const [hold] = await db.insert(pendingBets)
    .values({ guildId, userId, amount: String(amount), createdAt: new Date(), opId, uuid, reason: why })
    .returning({ id: pendingBets.id });
  activeHolds.add(hold.id);

  let charge: ChargeResult;
  try {
    charge = await bankCharge(uuid, amount, opId, why);
  } catch (error) {
    // Solo es seguro que no cobró si el comando ni llegó al servidor. Un ERROR del plugin casi siempre es
    // "no se hizo", pero también sale si su base de datos falla justo después de mover las fichas. Ante la
    // duda la retención queda para resolveHolds: repite el mismo cobro (REPETIDO si ya se hizo) y lo devuelve.
    const notSent = error instanceof ServerOfflineError && !error.maybeApplied;
    if (notSent) await dropHold(hold.id);
    else abandonHold(hold.id);
    if (error instanceof ServerOfflineError) return { ok: false, reason: 'offline' };
    throw error;
  }
  if (charge.ok) return { ok: true, holdId: hold.id, uuid, amount, balance: charge.balance };
  await dropHold(hold.id);
  return charge.reason === 'insufficient'
    ? { ok: false, reason: 'insufficient', balance: charge.balance }
    : { ok: false, reason: 'no_account' };
}

/** Borra una retención que nunca se cobró. */
async function dropHold(holdId: string): Promise<void> {
  try {
    await db.delete(pendingBets).where(eq(pendingBets.id, holdId));
  } catch (error) {
    // Si queda, resolveHolds la revisa: repetir un cobro que no se hizo y devolverlo deja todo igual
    console.error(`[FICHAS] No pude borrar la retención ${holdId}; se revisará sola:`, error);
  } finally {
    activeHolds.delete(holdId);
  }
}

/** Deja la retención en manos de resolveHolds (lo que se hacía con ella falló). */
export function abandonHold(holdId: string): void {
  activeHolds.delete(holdId);
}

class HoldGoneError extends Error {}

/**
 * Cierra retenciones ya cobradas: en una sola transacción las borra, apunta los pagos (los de 0 se omiten)
 * y corre `extra` (lo comprado). Después manda los pagos. Devuelve null si alguna retención ya no estaba
 * (la cerró resolveHolds) y entonces no paga nada. Si falla, las retenciones quedan para resolveHolds.
 */
export async function settleHolds<T = undefined>(
  holdIds: string[],
  credits: Credit[],
  extra?: (tx: Tx) => Promise<T>
): Promise<{ deliveries: QueuedCredit[]; info: T | undefined } | null> {
  let committed: { opIds: string[]; info: T | undefined };
  try {
    committed = await db.transaction(async (tx) => {
      const removed = await tx.delete(pendingBets)
        .where(and(inArray(pendingBets.id, holdIds), isNotNull(pendingBets.opId)))
        .returning({ id: pendingBets.id });
      if (removed.length !== new Set(holdIds).size) throw new HoldGoneError();
      const opIds: string[] = [];
      for (const credit of credits) {
        if (credit.amount > 0 || credit.kind === 'premio_pozo') opIds.push(await insertCredit(tx, credit));
      }
      const info = extra ? await extra(tx) : undefined;
      return { opIds, info };
    });
  } catch (error) {
    holdIds.forEach(abandonHold);
    if (error instanceof HoldGoneError) return null;
    throw error;
  }
  holdIds.forEach((id) => activeHolds.delete(id));
  const deliveries: QueuedCredit[] = [];
  for (const opId of committed.opIds) deliveries.push(await deliverQueued(opId));
  return { deliveries, info: committed.info };
}

/** Devuelve una retención ya cobrada (el juego falló, la compra se canceló…). null = ya no estaba. */
export async function refundHold(holdId: string): Promise<QueuedCredit | null> {
  try {
    const opId = await db.transaction(async (tx) => {
      const [removed] = await tx.delete(pendingBets)
        .where(and(eq(pendingBets.id, holdId), isNotNull(pendingBets.opId)))
        .returning();
      if (!removed) return null;
      const amount = Math.floor(Number(removed.amount));
      if (!removed.uuid || !(amount > 0)) return null;
      return insertCredit(tx, {
        guildId: removed.guildId,
        userId: removed.userId,
        uuid: removed.uuid,
        amount,
        reason: `Devolucion: ${removed.reason ?? 'Discord'}`,
        opId: `devol-${holdId}`.slice(0, 64),
      });
    });
    return opId ? await deliverQueued(opId) : null;
  } finally {
    activeHolds.delete(holdId);
  }
}

let resolving = false;
const reportedHolds = new Set<string>();

/**
 * Revisa las retenciones abandonadas: las de antes de arrancar (BotM se apagó a medias) y las que quedaron
 * sin saber si se cobró. Repite el cobro con el mismo op_id y lo devuelve; si el servidor dice que no
 * alcanza o no conoce al jugador, nunca se cobró y solo se borra. `exclusive` es economyTask.
 * Corre al arrancar y cada minuto; se detiene en cuanto el servidor no contesta.
 */
export async function resolveHolds(
  exclusive: <R>(guildId: string, userId: string, fn: () => Promise<R>) => Promise<R>,
  bootedAt: Date
): Promise<void> {
  if (resolving || !fichasConfig()) return;
  resolving = true;
  try {
    const cutoff = Date.now() - HOLD_GRACE_MS;
    const rows = await db.select().from(pendingBets).where(isNotNull(pendingBets.opId)).orderBy(asc(pendingBets.createdAt)).limit(200);
    const due = rows.filter((h) => !activeHolds.has(h.id) && (h.createdAt < bootedAt || h.createdAt.getTime() < cutoff));
    for (const hold of due) {
      const outcome = await exclusive(hold.guildId, hold.userId, () => resolveHold(hold.id));
      if (outcome === 'offline') break;
    }
  } catch (error) {
    console.error('[FICHAS] Error al revisar las fichas retenidas:', error);
  } finally {
    resolving = false;
  }
}

async function resolveHold(holdId: string): Promise<'refunded' | 'dropped' | 'gone' | 'offline' | 'failed'> {
  if (activeHolds.has(holdId)) return 'gone';
  const [hold] = await db.select().from(pendingBets).where(eq(pendingBets.id, holdId)).limit(1);
  if (!hold?.opId) return 'gone';
  const amount = Math.floor(Number(hold.amount));
  if (!hold.uuid || !UUID_RE.test(hold.uuid) || !Number.isSafeInteger(amount) || amount <= 0) {
    console.error(`[FICHAS] Retención ${holdId} con datos inválidos; la borro.`);
    await db.delete(pendingBets).where(eq(pendingBets.id, holdId));
    return 'dropped';
  }
  try {
    const charge = await bankCharge(hold.uuid, amount, hold.opId, hold.reason ?? 'Discord');
    if (!charge.ok) {
      await db.delete(pendingBets).where(eq(pendingBets.id, holdId));
      return 'dropped';
    }
  } catch (error) {
    if (error instanceof ServerOfflineError) return 'offline';
    // Se reintenta cada minuto; el aviso sale una vez por retención para no llenar la consola
    if (!reportedHolds.has(holdId)) {
      reportedHolds.add(holdId);
      console.error(`[FICHAS] No pude revisar la retención ${holdId} (${amount} fichas de ${hold.userId}); se reintenta sola:`, error);
    }
    return 'failed';
  }
  const delivery = await refundHold(holdId);
  console.log(`[FICHAS] Devolví ${amount} fichas retenidas (${hold.reason ?? 'sin motivo'}) a ${hold.userId}${delivery?.status === 'queued' ? '; se entregan en cuanto el servidor conteste' : ''}.`);
  return 'refunded';
}

// ===== Días y semanas (hora del centro de México) =====

export function todayKey(now = new Date()): string {
  return getLocalDateString(now, FICHAS_TIMEZONE);
}

/** El día anterior a una fecha AAAA-MM-DD. */
export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - 1));
  return date.toISOString().slice(0, 10);
}

/** Milisegundos hasta la próxima medianoche del centro de México. */
export function msUntilMidnight(now = new Date()): number {
  const p = getZonedParts(now, FICHAS_TIMEZONE);
  const tomorrow = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const midnight = zonedTimeToDate(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth() + 1, tomorrow.getUTCDate(), 0, 0, FICHAS_TIMEZONE);
  return Math.max((midnight?.getTime() ?? now.getTime() + 3_600_000) - now.getTime(), 0);
}

export const WEEKLY_DRAW_HOUR = 20; // domingo, 8 PM

/** Domingo (AAAA-MM-DD) del próximo sorteo: el de esta semana si todavía no son las 8 PM del domingo. */
export function drawWeekKey(now = new Date()): string {
  const p = getZonedParts(now, FICHAS_TIMEZONE);
  const localMidnight = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const weekday = localMidnight.getUTCDay(); // 0 = domingo
  let daysAhead = (7 - weekday) % 7;
  if (daysAhead === 0 && p.hour >= WEEKLY_DRAW_HOUR) daysAhead = 7;
  return new Date(Date.UTC(p.year, p.month - 1, p.day + daysAhead)).toISOString().slice(0, 10);
}

/** El domingo cuyo sorteo ya tocó más recientemente (o null si hoy es domingo antes de las 8 PM y… nunca). */
export function lastDueDrawKey(now = new Date()): string {
  const p = getZonedParts(now, FICHAS_TIMEZONE);
  const localMidnight = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const weekday = localMidnight.getUTCDay();
  let daysBack = weekday; // hasta el domingo pasado
  if (weekday === 0 && p.hour < WEEKLY_DRAW_HOUR) daysBack = 7;
  return new Date(Date.UTC(p.year, p.month - 1, p.day - daysBack)).toISOString().slice(0, 10);
}

// ===== Lo que se gana en Discord =====

async function ensureDailyRow(tx: Tx, guildId: string, userId: string, day: string) {
  await tx.insert(fichasDaily).values({ guildId, userId, day }).onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(fichasDaily)
    .where(and(eq(fichasDaily.guildId, guildId), eq(fichasDaily.userId, userId), eq(fichasDaily.day, day)))
    .for('update');
  return row;
}

export function countLetters(text: string): number {
  return (text.match(/\p{L}/gu) ?? []).length;
}

/** 2 fichas por mensaje (uno por minuto lo controla quien llama), hasta 60 al día. */
export async function rewardMessage(guildId: string, userId: string, content: string, channelId: string): Promise<number> {
  const config = fichasConfig();
  if (!config || config.guildId !== guildId) return 0;
  if (config.commandsChannelId && channelId === config.commandsChannelId) return 0;
  if (countLetters(content) < FICHAS_RULES.messageMinLetters) return 0;
  const link = await getLink(guildId, userId);
  if (!link) return 0;

  const normalized = content.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 300);
  const day = todayKey();
  const opId = await db.transaction(async (tx) => {
    const row = await ensureDailyRow(tx, guildId, userId, day);
    if (row.lastMessage === normalized) return null;
    if (row.messageCoins >= FICHAS_RULES.messageDailyCap) return null;
    const amount = Math.min(FICHAS_RULES.messageCoins, FICHAS_RULES.messageDailyCap - row.messageCoins);
    await tx.update(fichasDaily)
      .set({ messageCoins: row.messageCoins + amount, lastMessage: normalized })
      .where(and(eq(fichasDaily.guildId, guildId), eq(fichasDaily.userId, userId), eq(fichasDaily.day, day)));
    return insertCredit(tx, { guildId, userId, uuid: link.uuid, amount, reason: 'Mensajes en Discord' });
  });
  if (!opId) return 0;
  await deliverQueued(opId);
  return FICHAS_RULES.messageCoins;
}

/** Un minuto en llamada con al menos otra persona: cada 10 minutos paga 5, hasta 90 al día. */
export async function rewardVoiceMinute(guildId: string, userId: string): Promise<number> {
  if (!isFichasGuild(guildId)) return 0;
  const link = await getLink(guildId, userId);
  if (!link) return 0;
  const day = todayKey();
  const opId = await db.transaction(async (tx) => {
    const row = await ensureDailyRow(tx, guildId, userId, day);
    const minutes = row.voiceMinutes + 1;
    let coins = row.voiceCoins;
    let pay = 0;
    if (minutes % FICHAS_RULES.voiceMinutesPerPayout === 0 && coins < FICHAS_RULES.voiceDailyCap) {
      pay = Math.min(FICHAS_RULES.voiceCoins, FICHAS_RULES.voiceDailyCap - coins);
      coins += pay;
    }
    await tx.update(fichasDaily)
      .set({ voiceMinutes: minutes, voiceCoins: coins })
      .where(and(eq(fichasDaily.guildId, guildId), eq(fichasDaily.userId, userId), eq(fichasDaily.day, day)));
    if (pay <= 0) return null;
    return insertCredit(tx, { guildId, userId, uuid: link.uuid, amount: pay, reason: 'Llamada en Discord' });
  });
  if (!opId) return 0;
  await deliverQueued(opId);
  return FICHAS_RULES.voiceCoins;
}

/** Racha de /daily vigente (0 si ya se rompió). */
export async function streakOf(guildId: string, userId: string): Promise<number> {
  const [row] = await db.select().from(fichasStreaks)
    .where(and(eq(fichasStreaks.guildId, guildId), eq(fichasStreaks.userId, userId))).limit(1);
  if (!row) return 0;
  const day = todayKey();
  return row.lastDay === day || row.lastDay === previousDay(day) ? row.streak : 0;
}

export function dailyRewardForStreak(streak: number): number {
  const days = Math.max(1, Math.floor(streak));
  return Math.min(FICHAS_RULES.dailyBase + FICHAS_RULES.dailyPerStreakDay * (days - 1), FICHAS_RULES.dailyMax);
}

export type FichasDailyResult =
  | { ok: true; reward: number; streak: number; streakLost: boolean; delivery: QueuedCredit }
  | { ok: false; reason: 'already'; retryInMs: number }
  | { ok: false; reason: 'unlinked' };

/** /daily: 50 el primer día, +10 por cada día seguido, hasta 150. Si te saltas un día, vuelve a empezar. */
export async function claimFichasDaily(guildId: string, userId: string): Promise<FichasDailyResult> {
  const link = await getLink(guildId, userId);
  if (!link) return { ok: false, reason: 'unlinked' };
  const day = todayKey();
  const yesterday = previousDay(day);

  const outcome = await db.transaction(async (tx) => {
    await tx.insert(fichasStreaks).values({ guildId, userId, lastDay: '0000-00-00', streak: 0 }).onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(fichasStreaks)
      .where(and(eq(fichasStreaks.guildId, guildId), eq(fichasStreaks.userId, userId)))
      .for('update');
    if (row.lastDay === day) return null;
    const keeps = row.lastDay === yesterday;
    const streak = keeps ? row.streak + 1 : 1;
    const reward = dailyRewardForStreak(streak);
    await tx.update(fichasStreaks)
      .set({ lastDay: day, streak })
      .where(and(eq(fichasStreaks.guildId, guildId), eq(fichasStreaks.userId, userId)));
    const opId = await insertCredit(tx, { guildId, userId, uuid: link.uuid, amount: reward, reason: `Diario, racha ${streak}` });
    return { opId, reward, streak, streakLost: !keeps && row.streak > 0 };
  });

  if (!outcome) return { ok: false, reason: 'already', retryInMs: msUntilMidnight() };
  const delivery = await deliverQueued(outcome.opId);
  return { ok: true, reward: outcome.reward, streak: outcome.streak, streakLost: outcome.streakLost, delivery };
}

export type FichasWorkResult =
  | { ok: true; amount: number; count: number; delivery: QueuedCredit }
  | { ok: false; reason: 'limit'; retryInMs: number }
  | { ok: false; reason: 'unlinked' };

/** /work: de 20 a 40 fichas, hasta 5 veces al día. */
export async function doFichasWork(guildId: string, userId: string, jobName: string): Promise<FichasWorkResult> {
  const link = await getLink(guildId, userId);
  if (!link) return { ok: false, reason: 'unlinked' };
  const day = todayKey();
  const amount = FICHAS_RULES.workMin + crypto.randomInt(FICHAS_RULES.workMax - FICHAS_RULES.workMin + 1);
  const outcome = await db.transaction(async (tx) => {
    const row = await ensureDailyRow(tx, guildId, userId, day);
    if (row.workCount >= FICHAS_RULES.workPerDay) return null;
    await tx.update(fichasDaily)
      .set({ workCount: row.workCount + 1 })
      .where(and(eq(fichasDaily.guildId, guildId), eq(fichasDaily.userId, userId), eq(fichasDaily.day, day)));
    const opId = await insertCredit(tx, { guildId, userId, uuid: link.uuid, amount, reason: `Trabajo: ${jobName}` });
    return { opId, count: row.workCount + 1 };
  });
  if (!outcome) return { ok: false, reason: 'limit', retryInMs: msUntilMidnight() };
  const delivery = await deliverQueued(outcome.opId);
  return { ok: true, amount, count: outcome.count, delivery };
}

/** Lo que lleva hoy (para /balance). */
export async function todayEarnings(guildId: string, userId: string): Promise<{ messages: number; voice: number; work: number }> {
  const [row] = await db
    .select()
    .from(fichasDaily)
    .where(and(eq(fichasDaily.guildId, guildId), eq(fichasDaily.userId, userId), eq(fichasDaily.day, todayKey())))
    .limit(1);
  return { messages: row?.messageCoins ?? 0, voice: row?.voiceCoins ?? 0, work: row?.workCount ?? 0 };
}

// ===== Casino =====

/** Suma al ranking semanal del casino. */
export async function recordCasino(guildId: string, userId: string, wagered: number, net: number): Promise<void> {
  const week = drawWeekKey();
  try {
    await db.insert(fichasCasinoWeek)
      .values({ guildId, week, userId, wagered: Math.max(0, Math.floor(wagered)), net: Math.trunc(net) })
      .onConflictDoUpdate({
        target: [fichasCasinoWeek.guildId, fichasCasinoWeek.week, fichasCasinoWeek.userId],
        set: {
          wagered: sql`${fichasCasinoWeek.wagered} + ${Math.max(0, Math.floor(wagered))}`,
          net: sql`${fichasCasinoWeek.net} + ${Math.trunc(net)}`,
        },
      });
  } catch (error) {
    console.error('[FICHAS] No pude apuntar el resultado del casino:', error);
  }
}

/** Parte de cada apuesta que va al pozo. */
export function poolShareOf(bet: number): number {
  return Math.floor(bet * FICHAS_RULES.poolShare);
}

/** Comisión del coinflip: 5 de cada 100 del bote, al menos 1. */
export function coinflipFee(pot: number): number {
  return Math.max(1, Math.round(pot * FICHAS_RULES.coinflipFee));
}
