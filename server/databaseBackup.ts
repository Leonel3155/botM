// Respaldo diario de la base integrada (PGlite).
//
// Una vez al día, a la hora de RESPALDOS_HORA (hora de la computadora, 04:30 si no se pone), BotM guarda una
// copia comprimida de su base en RESPALDOS_CARPETA (por defecto la carpeta "respaldos" junto a la de la
// base) y deja solo las últimas RESPALDOS_DIAS (7 si no se pone; 0 apaga los respaldos). Si la computadora
// estaba apagada a esa hora, el respaldo se hace en cuanto BotM vuelve a arrancar.
//
// La copia la hace la misma base (embeddedDb.dump) mientras BotM sigue funcionando, así que sale entera.
// Copiar la carpeta de la base a mano con BotM abierto puede dejar una copia dañada.
// Para restaurar: cerrar BotM y usar scripts/restaurar-respaldo.mjs (ver el README).
import fs from 'node:fs/promises';
import path from 'node:path';
import { dbDriver, dumpEmbeddedDatabase, embeddedDataDir } from './db';
import { projectRoot } from './dataFolder';

const FILE_PATTERN = /^botm-(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})\.tar\.gz$/;
const DEFAULT_KEEP = 7;
const DEFAULT_TIME = { hour: 4, minute: 30 };
const RETRY_AFTER_FAILURE_MS = 30 * 60 * 1000;
// Una base de BotM vacía ya ocupa varios cientos de KB comprimida: menos que esto es una copia rota
const MIN_BACKUP_BYTES = 64 * 1024;

export interface BackupSettings {
  /** Carpeta absoluta de los respaldos. */
  dir: string;
  /** Cuántos respaldos se guardan (los más nuevos). */
  keep: number;
  hour: number;
  minute: number;
}

/**
 * Lee RESPALDOS_CARPETA, RESPALDOS_DIAS y RESPALDOS_HORA. Devuelve null si los respaldos están apagados
 * (RESPALDOS_DIAS=0) o si todavía no se sabe la carpeta de la base. Los valores mal escritos se avisan en
 * "warnings" y se usa el valor por defecto.
 */
export function readBackupSettings(
  env: NodeJS.ProcessEnv,
  dataDir: string | null,
  root: string = projectRoot()
): { settings: BackupSettings | null; warnings: string[] } {
  const warnings: string[] = [];

  let keep = DEFAULT_KEEP;
  const rawKeep = env.RESPALDOS_DIAS?.trim();
  if (rawKeep) {
    if (/^\d+$/.test(rawKeep) && Number(rawKeep) <= 365) keep = Number(rawKeep);
    else warnings.push(`RESPALDOS_DIAS="${rawKeep}" no es un número de 0 a 365: se guardan ${DEFAULT_KEEP}.`);
  }

  let { hour, minute } = DEFAULT_TIME;
  const rawTime = env.RESPALDOS_HORA?.trim();
  if (rawTime) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(rawTime);
    if (match && Number(match[1]) < 24 && Number(match[2]) < 60) {
      hour = Number(match[1]);
      minute = Number(match[2]);
    } else {
      warnings.push(`RESPALDOS_HORA="${rawTime}" no es una hora como 04:30: se usa 04:30.`);
    }
  }

  if (keep === 0 || !dataDir) return { settings: null, warnings };
  const rawDir = env.RESPALDOS_CARPETA?.trim();
  const dir = rawDir ? path.resolve(root, rawDir) : path.join(path.dirname(dataDir), 'respaldos');
  return { settings: { dir, keep, hour, minute }, warnings };
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Nombre del respaldo hecho en ese momento (hora de la computadora): botm-AAAA-MM-DD_HHMM.tar.gz */
export function backupFileName(date: Date): string {
  return `botm-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}.tar.gz`;
}

/** Momento en que se hizo un respaldo, según su nombre; null si no es un respaldo de BotM. */
export function backupTime(fileName: string): Date | null {
  const match = FILE_PATTERN.exec(fileName);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  return new Date(y, mo - 1, d, h, mi);
}

/** La última hora de respaldo que ya pasó: hoy a la hora configurada, o ayer si todavía no llega. */
export function lastScheduledTime(now: Date, settings: Pick<BackupSettings, 'hour' | 'minute'>): Date {
  const slot = new Date(now);
  slot.setHours(settings.hour, settings.minute, 0, 0);
  if (slot.getTime() > now.getTime()) slot.setDate(slot.getDate() - 1);
  return slot;
}

/** Respaldos que hay en la carpeta, del más nuevo al más viejo. */
async function listBackups(dir: string): Promise<{ name: string; time: Date }[]> {
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return names
    .map((name) => ({ name, time: backupTime(name) }))
    .filter((entry): entry is { name: string; time: Date } => entry.time !== null)
    .sort((a, b) => b.time.getTime() - a.time.getTime() || b.name.localeCompare(a.name));
}

/** ¿Falta el respaldo de la última hora programada? */
export async function backupIsDue(now: Date, settings: BackupSettings): Promise<boolean> {
  const [newest] = await listBackups(settings.dir);
  return !newest || newest.time.getTime() < lastScheduledTime(now, settings).getTime();
}

/** Escribe un respaldo con la copia que da "dump" (primero como .tmp, para no dejar uno a medias). */
export async function writeBackup(dir: string, now: Date, dump: () => Promise<Blob | null>): Promise<{ file: string; bytes: number }> {
  const blob = await dump();
  if (!blob) throw new Error('BotM no usa su base integrada (DATABASE_URL tiene una dirección)');
  const data = Buffer.from(await blob.arrayBuffer());
  if (data.length < MIN_BACKUP_BYTES || data[0] !== 0x1f || data[1] !== 0x8b) {
    throw new Error(`la copia salió incompleta (${data.length} bytes)`);
  }
  await fs.mkdir(dir, { recursive: true });
  for (const name of await fs.readdir(dir)) {
    // Restos de un respaldo que se cortó (BotM se cerró a la mitad)
    if (name.startsWith('botm-') && name.endsWith('.tar.gz.tmp')) await fs.rm(path.join(dir, name), { force: true });
  }
  const file = path.join(dir, backupFileName(now));
  const temporary = `${file}.tmp`;
  await fs.writeFile(temporary, data);
  await fs.rename(temporary, file);
  return { file, bytes: data.length };
}

/** Borra los respaldos que sobran (deja los "keep" más nuevos). Devuelve los nombres borrados. */
export async function pruneBackups(dir: string, keep: number): Promise<string[]> {
  const extra = (await listBackups(dir)).slice(Math.max(keep, 1));
  for (const { name } of extra) await fs.rm(path.join(dir, name), { force: true });
  return extra.map(({ name }) => name);
}

let running = false;
let retryAt = 0;
let warned = false;

/**
 * Se llama cada minuto desde el programador del bot. Hace el respaldo si toca y nunca lanza: si falla, lo
 * avisa en la consola y lo vuelve a intentar en 30 minutos.
 */
export async function databaseBackupTick(now: Date = new Date()): Promise<void> {
  if (dbDriver !== 'pglite' || running || now.getTime() < retryAt) return;
  const { settings, warnings } = readBackupSettings(process.env, embeddedDataDir());
  if (!warned) {
    warned = true;
    for (const warning of warnings) console.warn(`⚠️ ${warning}`);
  }
  if (!settings) return;

  running = true;
  try {
    if (!(await backupIsDue(now, settings))) return;
    const { file, bytes } = await writeBackup(settings.dir, now, dumpEmbeddedDatabase);
    const removed = await pruneBackups(settings.dir, settings.keep);
    const size = bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
    console.log(
      `💾 Respaldo de la base de datos guardado en ${file} (${size}).` +
      (removed.length === 1 ? ` Se borró 1 respaldo viejo (se guardan ${settings.keep}).` : '') +
      (removed.length > 1 ? ` Se borraron ${removed.length} respaldos viejos (se guardan ${settings.keep}).` : '')
    );
  } catch (error) {
    retryAt = now.getTime() + RETRY_AFTER_FAILURE_MS;
    console.error(
      `⚠️ No se pudo hacer el respaldo de la base de datos (${(error as Error)?.message ?? error}). ` +
      'BotM sigue funcionando; se vuelve a intentar en 30 minutos.'
    );
  } finally {
    running = false;
  }
}
