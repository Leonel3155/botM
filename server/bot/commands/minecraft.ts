import { SlashCommandBuilder, MessageFlags, type ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from './index';
import { minecraftConfig, pingMinecraft, statusEmbed } from '../services/minecraft';

// /minecraft: ¿está encendido el servidor y quién está jugando?
export const minecraft: BotCommand = {
  data: new SlashCommandBuilder()
    .setName('minecraft')
    .setDescription('Muestra si el servidor de Minecraft está encendido y quién está jugando'),

  async execute(interaction: ChatInputCommandInteraction) {
    const config = minecraftConfig();
    if (!config) {
      await interaction.reply({
        content: '⛏️ Todavía no hay un servidor de Minecraft configurado. (Quien maneja el bot debe poner MINECRAFT_HOST en el archivo .env.)',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply();
    const status = await pingMinecraft(config.host, config.port);
    await interaction.editReply({ embeds: [statusEmbed(config, status)] });
  },
};
