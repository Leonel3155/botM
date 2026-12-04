// Cliente RCON mínimo (protocolo Source RCON, el que usa Minecraft).
// Una sola conexión y un comando a la vez: el servidor contesta en orden y así nunca se mezclan las
// respuestas. Si la conexión se cae, el siguiente comando vuelve a conectar. Nunca muestra la contraseña.
import net from 'node:net';

const TYPE_AUTH = 3;
const TYPE_COMMAND = 2;
const TYPE_AUTH_RESPONSE = 2;

// Minecraft parte las respuestas largas en paquetes de hasta 4096 bytes. Las nuestras son cortas, pero si
// llega un paquete casi lleno esperamos un momento por si viene la continuación.
const NEAR_FULL_PACKET = 4000;
const CONTINUATION_WAIT_MS = 80;

export class RconUnavailableError extends Error {
  /** true si el comando alcanzó a salir: el servidor pudo haberlo aplicado aunque no llegó la respuesta. */
  readonly sent: boolean;

  constructor(message: string, options?: { cause?: unknown; sent?: boolean }) {
    super(message, options);
    this.name = 'RconUnavailableError';
    this.sent = options?.sent ?? false;
  }
}

export class RconAuthError extends Error {
  constructor() {
    super('RCON rechazó la contraseña');
    this.name = 'RconAuthError';
  }
}

export interface RconOptions {
  host: string;
  port: number;
  password: string;
  connectTimeoutMs?: number;
  commandTimeoutMs?: number;
}

export interface RconPacket {
  id: number;
  type: number;
  body: string;
}

export function encodePacket(id: number, type: number, body: string): Buffer {
  const payload = Buffer.from(body, 'utf8');
  const buffer = Buffer.alloc(4 + 4 + 4 + payload.length + 2);
  buffer.writeInt32LE(4 + 4 + payload.length + 2, 0);
  buffer.writeInt32LE(id, 4);
  buffer.writeInt32LE(type, 8);
  payload.copy(buffer, 12);
  // Los dos bytes finales se quedan en 0: fin del texto y fin del paquete
  return buffer;
}

/** Saca los paquetes completos del búfer y devuelve lo que sobra (un paquete a medias). */
export function decodePackets(buffer: Buffer): { packets: RconPacket[]; rest: Buffer } {
  const packets: RconPacket[] = [];
  let offset = 0;
  while (buffer.length - offset >= 4) {
    const size = buffer.readInt32LE(offset);
    if (size < 10 || size > 1024 * 1024) throw new Error(`Paquete RCON con tamaño inválido (${size})`);
    if (buffer.length - offset - 4 < size) break;
    packets.push({
      id: buffer.readInt32LE(offset + 4),
      type: buffer.readInt32LE(offset + 8),
      body: buffer.toString('utf8', offset + 12, offset + 4 + size - 2),
    });
    offset += 4 + size;
  }
  return { packets, rest: buffer.subarray(offset) };
}

interface PendingRequest {
  accept(packet: RconPacket): boolean; // true = el paquete es de esta petición
  fail(error: Error): void;
}

export class RconClient {
  private socket: net.Socket | null = null;
  private connecting: Promise<net.Socket> | null = null;
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pending: PendingRequest | null = null;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: RconOptions) {}

  /** Ejecuta un comando de consola y devuelve lo que contestó el servidor. */
  command(text: string): Promise<string> {
    const run = () => this.runCommand(text);
    const result = this.chain.then(run, run);
    this.chain = result.catch(() => undefined);
    return result;
  }

  close(): void {
    this.socket?.destroy();
    this.socket = null;
  }

  private takeId(): number {
    const id = this.nextId;
    this.nextId = this.nextId >= 0x7ffffff0 ? 1 : this.nextId + 1;
    return id;
  }

  private async runCommand(text: string): Promise<string> {
    // Si falla al conectar, el comando nunca salió (sent = false)
    const socket = await this.ensureConnected();
    const id = this.takeId();
    const timeoutMs = this.options.commandTimeoutMs ?? 5000;
    try {
      const packets = await this.request(socket, id, TYPE_COMMAND, text, timeoutMs, (packet) => packet.id === id);
      return packets.map((p) => p.body).join('');
    } catch (error) {
      // Ya se mandó: sin respuesta no se sabe si el servidor lo aplicó
      if (error instanceof RconUnavailableError) {
        throw new RconUnavailableError(error.message, { cause: error, sent: true });
      }
      throw error;
    }
  }

  private ensureConnected(): Promise<net.Socket> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve(this.socket);
    if (!this.connecting) {
      this.connecting = this.connect().finally(() => {
        this.connecting = null;
      });
    }
    return this.connecting;
  }

  private connect(): Promise<net.Socket> {
    const { host, port } = this.options;
    const timeoutMs = this.options.connectTimeoutMs ?? 3000;
    return new Promise<net.Socket>((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      socket.setNoDelay(true);
      let connected = false;
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new RconUnavailableError(`RCON no contestó en ${timeoutMs} ms (${host}:${port})`));
      }, timeoutMs);

      socket.on('data', (chunk) => this.onData(socket, chunk));
      socket.on('error', (error) => {
        if (!connected) {
          clearTimeout(timer);
          reject(new RconUnavailableError(`No pude conectar a RCON en ${host}:${port}: ${error.message}`, { cause: error }));
        }
        this.failPending(new RconUnavailableError(`Se cortó la conexión RCON: ${error.message}`, { cause: error }));
      });
      socket.on('close', () => {
        if (this.socket === socket) this.socket = null;
        this.buffer = Buffer.alloc(0);
        this.failPending(new RconUnavailableError('Se cerró la conexión RCON'));
      });
      socket.once('connect', () => {
        connected = true;
        clearTimeout(timer);
        const id = this.takeId();
        // La respuesta a la autenticación es de tipo 2 con el mismo id, o con id -1 si la contraseña no sirve
        this.request(socket, id, TYPE_AUTH, this.options.password, timeoutMs,
          (packet) => packet.type === TYPE_AUTH_RESPONSE && (packet.id === id || packet.id === -1))
          .then((packets) => {
            if (packets[0].id === -1) {
              socket.destroy();
              reject(new RconAuthError());
              return;
            }
            this.socket = socket;
            resolve(socket);
          }, (error) => {
            socket.destroy();
            reject(error);
          });
      });
    });
  }

  /** Manda un paquete y junta su respuesta (con las continuaciones si llega un paquete casi lleno). */
  private request(
    socket: net.Socket,
    id: number,
    type: number,
    body: string,
    timeoutMs: number,
    matches: (packet: RconPacket) => boolean,
  ): Promise<RconPacket[]> {
    return new Promise<RconPacket[]>((resolve, reject) => {
      const received: RconPacket[] = [];
      let continuationTimer: NodeJS.Timeout | null = null;
      const finish = () => {
        clearTimeout(timer);
        if (continuationTimer) clearTimeout(continuationTimer);
        if (this.pending === entry) this.pending = null;
        resolve(received);
      };
      const timer = setTimeout(() => {
        if (this.pending === entry) this.pending = null;
        if (received.length > 0) {
          resolve(received);
          return;
        }
        reject(new RconUnavailableError(`RCON no contestó en ${timeoutMs} ms`));
        // Una respuesta tardía desordenaría las siguientes: mejor empezar de cero
        socket.destroy();
      }, timeoutMs);
      const entry: PendingRequest = {
        accept: (packet) => {
          if (!matches(packet)) return false;
          received.push(packet);
          if (continuationTimer) clearTimeout(continuationTimer);
          if (Buffer.byteLength(packet.body, 'utf8') >= NEAR_FULL_PACKET) {
            continuationTimer = setTimeout(finish, CONTINUATION_WAIT_MS);
          } else {
            finish();
          }
          return true;
        },
        fail: (error) => {
          clearTimeout(timer);
          if (continuationTimer) clearTimeout(continuationTimer);
          if (this.pending === entry) this.pending = null;
          reject(error);
        },
      };
      this.pending = entry;
      socket.write(encodePacket(id, type, body));
    });
  }

  private onData(socket: net.Socket, chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    let decoded: ReturnType<typeof decodePackets>;
    try {
      decoded = decodePackets(this.buffer);
    } catch (error) {
      this.buffer = Buffer.alloc(0);
      this.failPending(error instanceof Error ? error : new Error(String(error)));
      socket.destroy();
      return;
    }
    this.buffer = decoded.rest;
    for (const packet of decoded.packets) {
      // Paquetes que no son de la petición en curso (p. ej. el vacío que algunos servidores mandan antes
      // de autenticar) se ignoran
      this.pending?.accept(packet);
    }
  }

  private failPending(error: Error): void {
    const entry = this.pending;
    this.pending = null;
    entry?.fail(error);
  }
}
