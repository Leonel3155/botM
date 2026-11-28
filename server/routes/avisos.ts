// Avisos desde otras computadoras de la casa (p. ej. la laptop del servidor de Minecraft cuando se va
// la luz): POST /hooks/aviso con la cabecera "Authorization: Bearer <AVISOS_TOKEN>", y el bot lo publica
// en AVISOS_CANAL_ID. Sin AVISOS_TOKEN en el .env esta ruta no existe (responde 404).
// Ejemplo de cuerpo: { "tipo": "apagon", "equipo": "Leonardo", "bateria": 87 }
import type { Express, Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { bot } from '../bot/index';
import { sendToChannelId } from '../bot/services/notify';

const avisoSchema = z.object({
  tipo: z.enum(['apagon', 'luz', 'bateria_baja', 'mensaje']),
  equipo: z.string().trim().max(50).optional(),
  bateria: z.number().min(0).max(100).optional(),
  mensaje: z.string().trim().max(500).optional(),
});

// Como mucho 10 avisos por minuto: si un script se vuelve loco, no llena el canal
const RATE_LIMIT = 10;
let windowStart = 0;
let windowCount = 0;

function tokenMatches(header: string | undefined, token: string): boolean {
  const given = Buffer.from((header ?? '').replace(/^Bearer\s+/i, '').trim());
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function avisoText(aviso: z.infer<typeof avisoSchema>): string {
  const equipo = aviso.equipo ? ` (${aviso.equipo})` : '';
  const bateria = aviso.bateria !== undefined ? ` Batería: ${Math.round(aviso.bateria)} %.` : '';
  const extra = aviso.mensaje ? `\n> ${aviso.mensaje}` : '';
  switch (aviso.tipo) {
    case 'apagon': return `⚡🔴 **Se fue la luz**${equipo}. El servidor sigue con batería por ahora.${bateria}${extra}`;
    case 'luz': return `⚡🟢 **Volvió la luz**${equipo}.${bateria}${extra}`;
    case 'bateria_baja': return `🪫 **Batería baja**${equipo}: el servidor se va a apagar pronto.${bateria}${extra}`;
    default: return `📢 **Aviso**${equipo}:${extra || ' (sin texto)'}${bateria}`;
  }
}

export function setupAvisosRoutes(app: Express) {
  app.post('/hooks/aviso', async (req: Request, res: Response) => {
    const token = process.env.AVISOS_TOKEN?.trim();
    if (!token) return res.status(404).json({ error: 'Los avisos no están activados (falta AVISOS_TOKEN).' });
    if (token.length < 24) return res.status(503).json({ error: 'AVISOS_TOKEN es muy corto (mínimo 24 caracteres).' });
    if (!tokenMatches(req.headers.authorization, token)) return res.status(401).json({ error: 'Token incorrecto.' });

    const now = Date.now();
    if (now - windowStart > 60_000) { windowStart = now; windowCount = 0; }
    if (++windowCount > RATE_LIMIT) return res.status(429).json({ error: 'Demasiados avisos; espera un minuto.' });

    const parsed = avisoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Aviso inválido: "tipo" debe ser apagon, luz, bateria_baja o mensaje.' });

    const channelId = process.env.AVISOS_CANAL_ID?.trim() || process.env.MINECRAFT_CANAL_ID?.trim();
    if (!channelId) return res.status(503).json({ error: 'Falta AVISOS_CANAL_ID en el .env.' });
    if (!bot.client.isReady()) return res.status(503).json({ error: 'El bot todavía no está conectado a Discord.' });

    const roleId = process.env.AVISOS_ROL_ID?.trim();
    const mention = roleId && /^\d{17,20}$/.test(roleId) && parsed.data.tipo !== 'mensaje' ? `<@&${roleId}> ` : '';
    const sent = await sendToChannelId(bot.client, channelId, {
      content: mention + avisoText(parsed.data),
      allowedMentions: { roles: mention ? [roleId!] : [] },
    }, 'AVISOS');
    console.log(`⚡ Aviso "${parsed.data.tipo}" recibido${parsed.data.equipo ? ` de ${parsed.data.equipo}` : ''}${sent ? '' : ' (no se pudo publicar)'}.`);
    return sent ? res.json({ ok: true }) : res.status(502).json({ error: 'No pude publicar en el canal (revisa la consola de BotM).' });
  });
}
