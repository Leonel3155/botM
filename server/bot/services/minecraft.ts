// Servidor de Minecraft: el bot le pregunta cada minuto si está encendido y cuántos jugadores hay
// (el mismo "ping" que hace la lista de servidores del juego), avisa en Discord cuando se enciende,
// se apaga o entra/sale alguien, y responde /minecraft. Todo se configura en el .env
// (MINECRAFT_HOST y compañía); sin MINECRAFT_HOST no hace nada.
// No necesita plugins ni mods en el servidor: solo que el puerto (25565) se pueda alcanzar desde aquí.
import { EmbedBuilder, type Client } from 'discord.js';
import net from 'node:net';
import { sendToChannelId } from './notify';

export interface MinecraftStatus {
  online: boolean;
  version?: string;
  playersOnline?: number;
  playersMax?: number;
  /** Nombres que manda el servidor (como mucho ~12; en servidores grandes no son todos) */
  playerNames?: string[];
  motd?: string;
  latencyMs?: number;
  error?: string;
}

export interface MinecraftConfig {
  host: string;
  port: number;
  name: string;
  channelId?: string;
  announcePlayers: boolean;
  publicAddress?: string;
}

const PING_TIMEOUT_MS = 5_000;
// Fallos seguidos antes de decir "se apagó" (un ping perdido no es un apagón)
const FAILS_BEFORE_OFFLINE = 2;

export function minecraftConfig(): MinecraftConfig | null {
  const host = process.env.MINECRAFT_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.MINECRAFT_PORT?.trim() || '25565');
  return {
    host,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 25565,
    name: process.env.MINECRAFT_NOMBRE?.trim() || 'Servidor de Minecraft',
    channelId: process.env.MINECRAFT_CANAL_ID?.trim() || undefined,
    announcePlayers: process.env.MINECRAFT_AVISAR_JUGADORES?.trim() !== '0',
    publicAddress: process.env.MINECRAFT_DIRECCION_PUBLICA?.trim() || undefined,
  };
}

// ---------- Protocolo "Server List Ping" (Minecraft Java 1.7 o más nuevo) ----------

function writeVarInt(value: number): Buffer {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (v !== 0);
  return Buffer.from(bytes);
}

/** Lee un VarInt desde `offset`; null si todavía no llegaron todos los bytes. */
function readVarInt(buffer: Buffer, offset: number): { value: number; size: number } | null {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buffer.length) return null;
    const byte = buffer[offset + i];
    value |= (byte & 0x7f) << (7 * i);
    if ((byte & 0x80) === 0) return { value, size: i + 1 };
  }
  throw new Error('respuesta inválida del servidor (VarInt demasiado largo)');
}

function packet(id: number, data: Buffer): Buffer {
  const body = Buffer.concat([writeVarInt(id), data]);
  return Buffer.concat([writeVarInt(body.length), body]);
}

function mcString(text: string): Buffer {
  const bytes = Buffer.from(text, 'utf8');
  return Buffer.concat([writeVarInt(bytes.length), bytes]);
}

// El MOTD puede venir como texto o como componente de chat ({ text, extra: [...] })
function flattenChat(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(flattenChat).join('');
  if (value && typeof value === 'object') {
    const obj = value as { text?: unknown; extra?: unknown; translate?: unknown };
    return flattenChat(obj.text ?? obj.translate ?? '') + flattenChat(obj.extra ?? '');
  }
  return '';
}

function cleanMotd(raw: unknown): string {
  return flattenChat(raw).replace(/§./g, '').replace(/[ \t]+/g, ' ').trim();
}

/** Pregunta al servidor su estado. Nunca lanza: si no contesta devuelve { online: false, error }. */
export function pingMinecraft(host: string, port: number, timeoutMs = PING_TIMEOUT_MS): Promise<MinecraftStatus> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = net.createConnection({ host, port });
    let received = Buffer.alloc(0);
    let done = false;

    const finish = (status: MinecraftStatus) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(status);
    };

    socket.setTimeout(timeoutMs, () => finish({ online: false, error: 'no contestó a tiempo' }));
    socket.on('error', (error: NodeJS.ErrnoException) => {
      const reason = error.code === 'ECONNREFUSED' ? 'la computadora contesta, pero Minecraft no está abierto en ese puerto'
        : error.code === 'EHOSTUNREACH' || error.code === 'ENETUNREACH' ? 'no encuentro esa computadora en la red'
        : error.code === 'ENOTFOUND' ? 'no existe esa dirección'
        : error.message;
      finish({ online: false, error: reason });
    });

    socket.on('connect', () => {
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port);
      // Handshake (protocolo 767; para pedir el estado da igual la versión) + petición de estado
      socket.write(packet(0x00, Buffer.concat([writeVarInt(767), mcString(host), portBuf, writeVarInt(1)])));
      socket.write(packet(0x00, Buffer.alloc(0)));
    });

    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      if (received.length > 1024 * 1024) return finish({ online: false, error: 'respuesta demasiado grande' });
      try {
        const length = readVarInt(received, 0);
        if (!length || received.length < length.size + length.value) return; // falta llegar
        let offset = length.size;
        const id = readVarInt(received, offset);
        if (!id || id.value !== 0x00) return finish({ online: false, error: 'respuesta inesperada' });
        offset += id.size;
        const strLen = readVarInt(received, offset);
        if (!strLen) return;
        offset += strLen.size;
        const json = JSON.parse(received.subarray(offset, offset + strLen.value).toString('utf8'));
        const sample = Array.isArray(json?.players?.sample) ? json.players.sample : [];
        finish({
          online: true,
          version: typeof json?.version?.name === 'string' ? json.version.name : undefined,
          playersOnline: Number(json?.players?.online) || 0,
          playersMax: Number(json?.players?.max) || 0,
          playerNames: sample
            .map((p: { name?: unknown }) => (typeof p?.name === 'string' ? p.name : ''))
            // Algunos servidores rellenan la lista con texto decorativo: solo nombres de jugador válidos
            .filter((name: string) => /^[A-Za-z0-9_]{1,16}$/.test(name)),
          motd: cleanMotd(json?.description) || undefined,
          latencyMs: Date.now() - started,
        });
      } catch (error) {
        finish({ online: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  });
}

// ---------- Mensajes ----------

export function statusEmbed(config: MinecraftConfig, status: MinecraftStatus): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`⛏️ ${config.name}`)
    .setColor(status.online ? 0x57F287 : 0xED4245)
    .setTimestamp();

  if (!status.online) {
    embed.setDescription(`🔴 **Apagado** o no lo alcanzo ahora.${status.error ? `\n-# Motivo: ${status.error}` : ''}`);
    return embed;
  }

  const names = status.playerNames ?? [];
  const playersLine = names.length > 0
    ? names.map((name) => `\`${name}\``).join(', ') + ((status.playersOnline ?? 0) > names.length ? ' y más…' : '')
    : 'Nadie conectado';
  embed.setDescription(`🟢 **Encendido**${status.motd ? `\n> ${status.motd.split('\n').join('\n> ')}` : ''}`);
  embed.addFields(
    { name: 'Jugadores', value: `${status.playersOnline}/${status.playersMax}`, inline: true },
    { name: 'Versión', value: status.version ?? '¿?', inline: true },
    { name: 'Respuesta', value: `${status.latencyMs} ms`, inline: true },
    { name: 'Conectados', value: playersLine.slice(0, 1024) },
  );
  if (config.publicAddress) embed.addFields({ name: 'Cómo entrar', value: `Multijugador → Agregar servidor → \`${config.publicAddress}\`` });
  return embed;
}

// ---------- Vigilancia cada minuto (la llama el programador) ----------

const watch = {
  state: 'unknown' as 'unknown' | 'online' | 'offline',
  failStreak: 0,
  players: new Set<string>(),
  running: false,
  configWarned: false,
};

export async function minecraftTick(client: Client): Promise<void> {
  const config = minecraftConfig();
  if (!config || !client.isReady() || watch.running) return;
  watch.running = true;
  try {
    if (!config.channelId && !watch.configWarned) {
      watch.configWarned = true;
      console.log('⛏️ Minecraft: sin MINECRAFT_CANAL_ID solo funciona /minecraft (no hay avisos automáticos).');
    }
    const status = await pingMinecraft(config.host, config.port);
    const notify = (content: string) => config.channelId
      ? sendToChannelId(client, config.channelId, { content, allowedMentions: { parse: [] } }, 'Minecraft')
      : Promise.resolve();

    if (status.online) {
      const names = new Set(status.playerNames ?? []);
      if (watch.state === 'offline') {
        console.log(`⛏️ Minecraft: ${config.name} se encendió.`);
        await notify(`🟢 **${config.name}** está encendido. ¡Ya pueden entrar!`);
      } else if (watch.state === 'online' && config.announcePlayers) {
        // Solo si la lista está completa: en servidores con muchos jugadores el ping no trae todos
        const complete = (status.playersOnline ?? 0) <= names.size;
        if (complete) {
          for (const name of names) if (!watch.players.has(name)) await notify(`➕ **${name}** entró a ${config.name}.`);
          for (const name of watch.players) if (!names.has(name)) await notify(`➖ **${name}** salió de ${config.name}.`);
        }
      }
      watch.state = 'online';
      watch.failStreak = 0;
      watch.players = names;
      return;
    }

    watch.failStreak++;
    if (watch.failStreak < FAILS_BEFORE_OFFLINE) return;
    if (watch.state === 'online') {
      console.log(`⛏️ Minecraft: ${config.name} dejó de contestar (${status.error ?? 'sin motivo'}).`);
      await notify(`🔴 **${config.name}** se apagó o dejó de contestar.`);
    } else if (watch.state === 'unknown') {
      console.log(`⛏️ Minecraft: ${config.name} (${config.host}:${config.port}) no contesta ahora (${status.error ?? 'sin motivo'}). Aviso cuando se encienda.`);
    }
    watch.state = 'offline';
    watch.players = new Set();
  } catch (error) {
    console.error('⛏️ Minecraft: error al revisar el servidor:', error);
  } finally {
    watch.running = false;
  }
}
