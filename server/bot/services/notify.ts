// Enviar un mensaje a un canal por su ID (configurado en el .env), comprobando antes los permisos.
// Lo usan los avisos de Minecraft y los avisos de apagón. Nunca lanza: los problemas van a la consola.
import type { Client, MessageCreateOptions } from 'discord.js';
import { checkSendableChannel } from './channels';

export async function sendToChannelId(
  client: Client,
  channelId: string,
  message: MessageCreateOptions,
  label: string,
): Promise<boolean> {
  try {
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (!channel || !('guild' in channel) || !channel.guild) {
      console.warn(`[${label}] No encuentro el canal ${channelId} (¿el ID está bien y el bot está en ese servidor?).`);
      return false;
    }
    const check = checkSendableChannel(channel);
    if (!check.ok) {
      console.warn(`[${label}] No puedo escribir en el canal ${channelId}: ${check.reason.replace(/\*\*/g, '')}`);
      return false;
    }
    await check.channel.send(message);
    return true;
  } catch (error) {
    console.error(`[${label}] No se pudo enviar el mensaje al canal ${channelId}:`, error);
    return false;
  }
}
