// Restaura un respaldo diario de la base de datos de BotM (botm-AAAA-MM-DD_HHMM.tar.gz, de
// server/databaseBackup.ts) en una carpeta vacía.
//
// Uso, con BotM cerrado y desde la carpeta del proyecto:
//   node scripts/restaurar-respaldo.mjs <respaldo.tar.gz> <carpeta de la base>
// La carpeta no debe existir o debe estar vacía: antes cámbiale el nombre a la carpeta actual
// (por ejemplo de "data" a "data-anterior"), así nada se pierde si algo sale mal.
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const [file, target] = process.argv.slice(2);
if (!file || !target) {
  console.error('Uso: node scripts/restaurar-respaldo.mjs <respaldo.tar.gz> <carpeta de la base>');
  console.error('Ejemplo: node scripts/restaurar-respaldo.mjs "D:\\Respaldos\\BotM\\botm-2026-12-05_0430.tar.gz" data');
  process.exit(2);
}
if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
  console.error(`❌ No existe el respaldo ${file}.`);
  process.exit(1);
}
if (fs.existsSync(target) && fs.readdirSync(target).length > 0) {
  console.error(
    `❌ La carpeta ${target} ya tiene archivos. Cierra BotM y cámbiale el nombre (por ejemplo a "${path.basename(target)}-anterior") ` +
    'antes de restaurar: así no se pierde nada si algo sale mal.'
  );
  process.exit(1);
}

const data = fs.readFileSync(file);
if (data[0] !== 0x1f || data[1] !== 0x8b) {
  console.error(`❌ ${file} no es un respaldo de BotM (debe ser un .tar.gz).`);
  process.exit(1);
}

fs.mkdirSync(target, { recursive: true });
let guilds;
try {
  const pg = await PGlite.create(target, { loadDataDir: new Blob([data], { type: 'application/x-gzip' }) });
  try {
    const { rows } = await pg.query('select count(*)::int as n from guilds');
    guilds = rows[0]?.n ?? 0;
  } finally {
    await pg.close();
  }
} catch (error) {
  console.error(
    `❌ No se pudo restaurar el respaldo (${error?.message ?? error}). Borra la carpeta ${target} y devuélvele su ` +
    'nombre a la anterior; BotM vuelve a quedar como estaba.'
  );
  process.exit(1);
}

// El candado viaja dentro del respaldo: es de la BotM que hizo la copia y aquí ya no sirve
for (const name of fs.readdirSync(target)) {
  if (name === 'botm.lock' || name.startsWith('botm.lock.')) fs.rmSync(path.join(target, name), { force: true });
}

console.log(
  `✅ Respaldo restaurado en ${path.resolve(target)} (${guilds} ${guilds === 1 ? 'servidor' : 'servidores'} de Discord). ` +
  'Si es la carpeta que usa BotM (la de la línea 📁 al arrancar), ya puedes abrirlo.'
);
