// Comandos que solo existen con Fichas (el saldo vive en el servidor de Minecraft): vincular la cuenta,
// misiones del día, coinflip entre dos personas, lotería semanal y la tienda del juego.
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
} from 'discord.js';
import type { DiscordBot } from '../index';
import { economyTask, formatCoins } from '../services/economy';
import {
  BankError,
  FICHAS_RULES,
  OFFLINE_MESSAGE,
  RETRY_AFTER_FAILURE_MS,
  ServerOfflineError,
  UNLINKED_MESSAGE,
  bankBuy,
  bankLink,
  bankLinkOf,
  bankMissions,
  bankPool,
  bankProgress,
  bankShop,
  bankUnlink,
  coinflipFee,
  deleteLink,
  getLink,
  isFichasGuild,
  newOpId,
  saveLink,
  type BuyResult,
  type ShopEntry,
} from '../services/fichas';
import {
  buyLotteryTickets,
  cancelCoinflipStake,
  lotteryStatus,
  settleCoinflip,
  stakeCoinflip,
} from '../services/fichasCasino';
import { truncate } from '../services/channels';
import { respond } from '../utils/interactions';
import { ONLY_FICHAS_MESSAGE, deliveryText, lotteryEmbed } from './fichasShared';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Responde y devuelve false si el comando se usó fuera del servidor con Fichas. */
async function inFichasGuild(interaction: ChatInputCommandInteraction): Promise<boolean> {
  if (isFichasGuild(interaction.guildId)) return true;
  await respond(interaction, ONLY_FICHAS_MESSAGE, { ephemeral: true });
  return false;
}

// ===== Tienda del juego (con caché corta para las sugerencias al escribir) =====

let shopCache: { at: number; items: ShopEntry[] } | null = null;

async function shopItems(): Promise<ShopEntry[]> {
  if (shopCache && Date.now() - shopCache.at < 60_000) return shopCache.items;
  const items = await bankShop();
  shopCache = { at: Date.now(), items };
  return items;
}

const MISSION_LEVEL: Record<string, string> = {
  facil: '🟢 Fácil',
  fácil: '🟢 Fácil',
  media: '🟡 Media',
  medio: '🟡 Media',
  dificil: '🔴 Difícil',
  difícil: '🔴 Difícil',
};

function progressBar(done: number, goal: number): string {
  const slots = 8;
  const filled = goal > 0 ? Math.min(slots, Math.round((done / goal) * slots)) : 0;
  return `${'▰'.repeat(filled)}${'▱'.repeat(slots - filled)}`;
}

export const fichasCommands = [
  {
    data: new SlashCommandBuilder()
      .setName('vincular')
      .setDescription('🔗 Une tu cuenta de Discord con tu jugador de Minecraft (Java o Bedrock)')
      .addStringOption(option =>
        option.setName('codigo')
          .setDescription('El código que te da /vincular dentro del juego')
          .setRequired(true)
          .setMinLength(4)
          .setMaxLength(10)
      ),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const code = interaction.options.getString('codigo', true);
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const offline = '🔌 Para vincular, el servidor de Minecraft tiene que estar prendido. Inténtalo cuando esté arriba.';
      const linkOnce = async () => {
        try {
          return await bankLink(code, userId);
        } catch (error) {
          if (error instanceof ServerOfflineError) return error.maybeApplied ? 'lost' as const : 'offline' as const;
          throw error;
        }
      };

      const linked = (name: string) => `✅ Listo: tu cuenta quedó unida a **${name}**. Lo que ganes aquí (mensajes, llamadas, \`/daily\`, \`/work\`) se suma a tu saldo del servidor, y el casino de Discord usa ese mismo saldo.`;

      // Si la respuesta se pierde, el mismo código se manda otra vez: si el primer intento sí vinculó, el
      // código ya se usó y contesta CODIGO_INVALIDO, y abajo se toma el vínculo que tenga el servidor.
      let retried = false;
      let result = await linkOnce();
      if (result === 'lost') {
        retried = true;
        await sleep(RETRY_AFTER_FAILURE_MS + 500);
        result = await linkOnce();
      }
      if (result === 'offline' || result === 'lost') {
        await respond(interaction, offline);
        return;
      }
      if (result.ok) {
        await saveLink(guildId, userId, result.uuid, result.name);
        await respond(interaction, linked(result.name));
        return;
      }

      // Código inválido. Tras una respuesta perdida, o si el servidor tiene esta cuenta unida a un jugador que
      // BotM no conoce, un intento anterior sí vinculó y su respuesta no llegó: se toma el vínculo del servidor.
      const known = await getLink(guildId, userId);
      const current = await bankLinkOf(userId).catch(() => null);
      if (current && (retried || current.uuid !== known?.uuid)) {
        await saveLink(guildId, userId, current.uuid, current.name);
        await respond(interaction, retried
          ? linked(current.name)
          : `✅ Ese código ya se había usado: tu cuenta quedó unida a **${current.name}**. Si querías otro jugador, escribe \`/vincular\` dentro del juego y usa aquí el código nuevo.`);
        return;
      }
      await respond(interaction, '❌ Ese código no sirve o ya venció (duran 10 minutos). Entra al servidor, escribe `/vincular` y usa aquí el código nuevo.');
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('desvincular')
      .setDescription('🔗 Separa tu cuenta de Discord de tu jugador de Minecraft'),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const link = await getLink(interaction.guildId!, interaction.user.id);
      if (!link) {
        await respond(interaction, 'No tienes ninguna cuenta de Minecraft vinculada.');
        return;
      }
      // El servidor también lo olvida; si está apagado, basta con olvidarlo aquí (al volver a vincular se reemplaza)
      await bankUnlink(interaction.user.id).catch((error) => {
        if (!(error instanceof ServerOfflineError)) console.error('[FICHAS] No pude avisar al servidor de una desvinculación:', error);
      });
      await deleteLink(interaction.guildId!, interaction.user.id);
      await respond(interaction, `✅ Tu cuenta ya no está unida a **${link.playerName}**. Tus fichas se quedan en ese jugador; puedes volver a vincular cuando quieras.`);
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('misiones')
      .setDescription('📜 Las 3 misiones de hoy en el servidor y cómo vas'),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      await interaction.deferReply();
      let today;
      try {
        today = await bankMissions();
      } catch (error) {
        if (error instanceof ServerOfflineError) {
          await respond(interaction, '🔌 Las misiones salen del servidor de Minecraft, que ahora está apagado. Inténtalo cuando esté prendido.');
          return;
        }
        throw error;
      }

      const link = await getLink(interaction.guildId!, interaction.user.id);
      const progress = link ? await bankProgress(link.uuid).catch(() => null) : null;
      const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle('📜 Misiones de hoy')
        .setDescription('Las mismas 3 para todos; cambian a medianoche. Si completas las 3, ganas un bono extra.')
        .setTimestamp();

      for (const mission of (today.misiones ?? []).slice(0, 10)) {
        const level = MISSION_LEVEL[String(mission.tipo).toLowerCase()] ?? truncate(String(mission.tipo), 20);
        const mine = progress?.misiones?.find((m) => String(m.id) === String(mission.id));
        const status = mine
          ? mine.hecha ? '✅ ¡Hecha!' : `${progressBar(mine.progreso, mine.meta)} ${mine.progreso}/${mine.meta}`
          : `Meta: ${mission.meta}`;
        embed.addFields({ name: truncate(`${level} · ${mission.nombre}`, 256), value: `**+${formatCoins(mission.fichas)}** · ${status}` });
      }
      if (progress) {
        const extras = [progress.bono ? '🎉 Ya cobraste el bono de las 3.' : '🎯 Bono por completar las 3: pendiente.'];
        if (progress.tiempo) extras.push(`⏱️ Por tiempo jugado hoy: ${formatCoins(progress.tiempo.pagado)} de ${formatCoins(progress.tiempo.tope)}.`);
        embed.addFields({ name: 'Tú', value: extras.join('\n') });
      } else if (!link) {
        embed.setFooter({ text: 'Vincula tu cuenta con /vincular para ver cómo vas.' });
      }
      await respond(interaction, { embeds: [embed] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('coinflip')
      .setDescription('🪙 Reta a alguien a un volado: los dos ponen lo mismo y el ganador se lleva casi todo')
      .addUserOption(option => option.setName('rival').setDescription('A quién retas').setRequired(true))
      .addIntegerOption(option =>
        option.setName('cantidad')
          .setDescription(`Cuánto pone cada uno (de ${FICHAS_RULES.coinflipMin} a ${FICHAS_RULES.coinflipMax})`)
          .setRequired(true)
          .setMinValue(FICHAS_RULES.coinflipMin)
          .setMaxValue(FICHAS_RULES.coinflipMax)
      ),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      const me = interaction.user;
      const rival = interaction.options.getUser('rival', true);
      const amount = interaction.options.getInteger('cantidad', true);
      if (rival.id === me.id) {
        await respond(interaction, '⛔ No puedes retarte a ti mismo.', { ephemeral: true });
        return;
      }
      if (rival.bot) {
        await respond(interaction, '🤖 Los bots no juegan volados; reta a una persona.', { ephemeral: true });
        return;
      }
      if (!Number.isSafeInteger(amount) || amount < FICHAS_RULES.coinflipMin || amount > FICHAS_RULES.coinflipMax) {
        await respond(interaction, `❌ Cada uno pone de ${formatCoins(FICHAS_RULES.coinflipMin)} a ${formatCoins(FICHAS_RULES.coinflipMax)}.`, { ephemeral: true });
        return;
      }

      await interaction.deferReply();
      const guildId = interaction.guildId!;
      if (!(await getLink(guildId, rival.id))) {
        await respond(interaction, `❌ ${rival.displayName} todavía no vincula su cuenta de Minecraft, así que no puede apostar fichas.`, { ephemeral: true });
        return;
      }

      // Lo del que reta se aparta desde ya, para que el volado se pueda pagar si el otro acepta
      const mine = await economyTask(guildId, me.id, () => stakeCoinflip(guildId, me.id, amount, rival.username));
      if (!mine.ok) {
        const message = mine.reason === 'unlinked' ? UNLINKED_MESSAGE
          : mine.reason === 'offline' ? OFFLINE_MESSAGE
            : `❌ No te alcanza: tienes ${formatCoins(mine.available)}.`;
        await respond(interaction, message, { ephemeral: true });
        return;
      }

      const pot = amount * 2;
      const fee = coinflipFee(pot);
      const prize = pot - fee;
      let theirsHoldId: string | null = null;
      let finished = false;
      try {
        const ids = { accept: `cf:ok:${interaction.id}`, decline: `cf:no:${interaction.id}` };
        const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(ids.accept).setLabel('Aceptar').setEmoji('🪙').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(ids.decline).setLabel('Rechazar').setStyle(ButtonStyle.Secondary),
        );
        const embed = new EmbedBuilder()
          .setColor(0xF1C40F)
          .setTitle('🪙 Volado')
          .setDescription(`${me} reta a ${rival} a un volado de **${formatCoins(amount)}** cada uno.\nEl ganador se lleva **${formatCoins(prize)}** (de ${formatCoins(pot)}, la casa se queda ${formatCoins(fee)}).`)
          .setFooter({ text: `${rival.displayName} tiene 60 segundos para aceptar. Lo de ${me.displayName} ya está apartado.` });
        const message = await interaction.editReply({
          content: `${rival}`,
          embeds: [embed],
          components: [buttons],
          allowedMentions: { users: [rival.id] },
        });

        const decision = await new Promise<'accept' | 'decline' | 'timeout'>((resolve) => {
          const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button, time: 60_000 });
          collector.on('collect', async (click) => {
            try {
              if (click.customId === ids.accept && click.user.id === rival.id) {
                await click.deferUpdate();
                collector.stop('accept');
              } else if (click.customId === ids.decline && (click.user.id === rival.id || click.user.id === me.id)) {
                await click.deferUpdate();
                collector.stop('decline');
              } else {
                await click.reply({
                  content: click.user.id === me.id ? 'Espera a que tu rival acepte. 🪙' : 'Este volado no es tuyo. Reta a alguien con `/coinflip`.',
                  flags: MessageFlags.Ephemeral,
                });
              }
            } catch (error) {
              console.error('Coinflip: error al responder un botón:', error);
            }
          });
          collector.on('end', (_collected, reason) => resolve(reason === 'accept' ? 'accept' : reason === 'decline' ? 'decline' : 'timeout'));
        });

        if (decision !== 'accept') {
          finished = true;
          await cancelCoinflipStake(mine.holdId);
          const why = decision === 'decline' ? '❌ El volado se canceló.' : `⏰ ${rival.displayName} no contestó a tiempo.`;
          await interaction.editReply({ content: '', embeds: [embed.setDescription(`${why} ${me}, te devolví tus ${formatCoins(amount)}.`).setFooter(null)], components: [] });
          return;
        }

        const theirs = await economyTask(guildId, rival.id, () => stakeCoinflip(guildId, rival.id, amount, me.username));
        if (!theirs.ok) {
          finished = true;
          await cancelCoinflipStake(mine.holdId);
          const why = theirs.reason === 'insufficient' ? `a ${rival.displayName} no le alcanza (tiene ${formatCoins(theirs.available)})`
            : theirs.reason === 'offline' ? 'el servidor de Minecraft no contesta'
              : `${rival.displayName} no tiene su cuenta vinculada`;
          await interaction.editReply({ content: '', embeds: [embed.setDescription(`❌ No se pudo jugar: ${why}. ${me}, te devolví tus fichas.`).setFooter(null)], components: [] });
          return;
        }
        theirsHoldId = theirs.holdId;

        await interaction.editReply({
          content: '',
          embeds: [new EmbedBuilder().setColor(0xF1C40F).setTitle('🪙 Volado').setDescription('La moneda está en el aire…')],
          components: [],
        }).catch(() => undefined);
        const result = await settleCoinflip(
          guildId,
          { userId: me.id, uuid: mine.uuid, holdId: mine.holdId },
          { userId: rival.id, uuid: theirs.uuid, holdId: theirs.holdId },
          amount,
        );
        finished = true;
        await sleep(1500);

        const winner = result.winner.userId === me.id ? me : rival;
        const loser = winner.id === me.id ? rival : me;
        const final = new EmbedBuilder()
          .setColor(0x27AE60)
          .setTitle('🪙 Volado: resultado')
          .setDescription(`🎉 ¡Ganó ${winner}! Se lleva **${formatCoins(result.prize)}**.\n${loser.displayName} pierde ${formatCoins(amount)}.`)
          .addFields({ name: `🎟️ Fichas de ${winner.displayName}`, value: deliveryText(result.delivery), inline: true })
          .setFooter({ text: `La casa se quedó ${formatCoins(result.fee)}; una parte va al pozo del casino.` });
        await interaction.editReply({ content: '', embeds: [final], components: [] });
      } finally {
        // Si algo falló antes de jugar, se devuelve lo apartado (lo de un volado ya pagado no se toca)
        if (!finished) {
          await cancelCoinflipStake(mine.holdId);
          if (theirsHoldId) await cancelCoinflipStake(theirsHoldId);
        }
      }
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('loteria')
      .setDescription('🎟️ Lotería semanal: boletos de 25 y el domingo a las 8 PM uno se lleva casi todo')
      .addSubcommand(sub => sub.setName('ver').setDescription('Mira el premio, tus boletos y cuándo es el sorteo'))
      .addSubcommand(sub =>
        sub.setName('comprar')
          .setDescription(`Compra boletos (${FICHAS_RULES.lotteryTicketPrice} fichas cada uno, hasta ${FICHAS_RULES.lotteryMaxTickets} por semana)`)
          .addIntegerOption(option =>
            option.setName('cantidad')
              .setDescription('Cuántos boletos (1 si no dices nada)')
              .setMinValue(1)
              .setMaxValue(FICHAS_RULES.lotteryMaxTickets)
          )
      ),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;

      if (interaction.options.getSubcommand() === 'ver') {
        await interaction.deferReply();
        const [status, pool] = await Promise.all([lotteryStatus(guildId, userId), bankPool().catch(() => null)]);
        await respond(interaction, { embeds: [lotteryEmbed(status, pool)] });
        return;
      }

      const count = interaction.options.getInteger('cantidad') ?? 1;
      await interaction.deferReply();
      const result = await economyTask(guildId, userId, () => buyLotteryTickets(guildId, userId, count));
      if (!result.ok) {
        let message: string;
        switch (result.reason) {
          case 'unlinked': message = UNLINKED_MESSAGE; break;
          case 'offline': message = OFFLINE_MESSAGE; break;
          case 'closing': message = '⏳ El sorteo de esta semana se está haciendo justo ahora. Vuelve a intentarlo en un momento y tus boletos irán al siguiente.'; break;
          case 'limit':
            message = `❌ Ya tienes ${result.mine} de ${FICHAS_RULES.lotteryMaxTickets} boletos esta semana${result.mine < FICHAS_RULES.lotteryMaxTickets ? `; puedes comprar ${FICHAS_RULES.lotteryMaxTickets - result.mine} más` : ''}.`;
            break;
          case 'insufficient':
            message = `❌ No te alcanza: ${count} ${count === 1 ? 'boleto cuesta' : 'boletos cuestan'} ${formatCoins(count * FICHAS_RULES.lotteryTicketPrice)} y tienes ${formatCoins(result.available)}.`;
            break;
        }
        await respond(interaction, message, { ephemeral: true });
        return;
      }
      const status = await lotteryStatus(guildId, userId);
      const embed = lotteryEmbed(status, null)
        .setTitle(`🎟️ Compraste ${result.bought} ${result.bought === 1 ? 'boleto' : 'boletos'}`)
        .addFields({ name: '🎟️ Tus fichas', value: formatCoins(result.balance), inline: true });
      await respond(interaction, { embeds: [embed] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('tienda-juego')
      .setDescription('🛒 Lo que puedes comprar con fichas y te llega dentro del juego'),

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      await interaction.deferReply();
      let items: ShopEntry[];
      try {
        items = await shopItems();
      } catch (error) {
        if (error instanceof ServerOfflineError) {
          await respond(interaction, '🔌 La tienda del juego está en el servidor de Minecraft, que ahora está apagado. Inténtalo cuando esté prendido.');
          return;
        }
        throw error;
      }
      const embed = new EmbedBuilder().setColor(0xFFD700).setTitle('🛒 Tienda del juego').setTimestamp();
      if (items.length === 0) {
        embed.setDescription('No hay nada que se pueda comprar desde Discord por ahora. Lo demás está en `/tienda` dentro del juego.');
      } else {
        const lines = [...items].sort((a, b) => a.precio - b.precio).map((item) => `**${item.nombre}** · ${formatCoins(item.precio)}`);
        embed.setDescription(truncate(lines.join('\n'), 4000))
          .setFooter({ text: 'Cómpralo con /comprar-juego. Si estás conectado y tienes espacio te llega al instante; si no, al entrar usa /entregas.' });
      }
      await respond(interaction, { embeds: [embed] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('comprar-juego')
      .setDescription('🛍️ Compra algo de la tienda del juego; te llega dentro de Minecraft')
      .addStringOption(option =>
        option.setName('articulo').setDescription('Qué quieres comprar').setRequired(true).setAutocomplete(true)
      ),

    async autocomplete(interaction: AutocompleteInteraction) {
      if (!isFichasGuild(interaction.guildId)) {
        await interaction.respond([]);
        return;
      }
      const typed = interaction.options.getFocused().trim().toLowerCase();
      const items = await shopItems().catch(() => [] as ShopEntry[]);
      await interaction.respond(items
        .filter((item) => !typed || item.nombre.toLowerCase().includes(typed))
        .sort((a, b) => a.precio - b.precio)
        .slice(0, 25)
        .map((item) => ({ name: truncate(`${item.nombre} · ${formatCoins(item.precio)}`, 100), value: item.id })));
    },

    async execute(interaction: ChatInputCommandInteraction, _bot: DiscordBot) {
      if (!(await inFichasGuild(interaction))) return;
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const typed = interaction.options.getString('articulo', true).trim();
      await interaction.deferReply();

      const link = await getLink(guildId, userId);
      if (!link) {
        await respond(interaction, UNLINKED_MESSAGE, { ephemeral: true });
        return;
      }
      let item: ShopEntry | undefined;
      try {
        const items = await shopItems();
        item = items.find((i) => i.id === typed) ?? items.find((i) => i.nombre.toLowerCase() === typed.toLowerCase());
      } catch (error) {
        if (error instanceof ServerOfflineError) {
          await respond(interaction, OFFLINE_MESSAGE, { ephemeral: true });
          return;
        }
        throw error;
      }
      if (!item) {
        await respond(interaction, '❌ No encontré eso en la tienda del juego. Elige de la lista al escribir, o revisa `/tienda-juego`.', { ephemeral: true });
        return;
      }

      // Si la compra salió pero no llegó la respuesta, se repite con el mismo op_id cuando termina la pausa
      // que BotM hace tras una falla: si ya se había cobrado, el servidor contesta REPETIDO y no cobra otra vez
      const opId = newOpId('compra');
      const buy = () => economyTask(guildId, userId, () => bankBuy(link.uuid, item!.id, opId));
      // Un ERROR del plugin casi siempre es "no se hizo", pero también sale si su base de datos falla justo
      // después de cobrar; por eso se trata como una respuesta perdida: la misma compra otra vez lo aclara.
      const buyOnceMore = async (): Promise<BuyResult | 'offline' | 'unknown'> => {
        let pause: number;
        try {
          return await buy();
        } catch (error) {
          if (error instanceof ServerOfflineError) {
            if (!error.maybeApplied) return 'offline';
            pause = RETRY_AFTER_FAILURE_MS + 500; // tras una falla, call() espera eso antes de mandar otra vez
          } else if (error instanceof BankError) {
            pause = 2000;
          } else {
            throw error;
          }
        }
        await sleep(pause);
        try {
          return await buy();
        } catch (error) {
          if (!(error instanceof ServerOfflineError) && !(error instanceof BankError)) throw error;
          return 'unknown';
        }
      };
      const result = await buyOnceMore();
      if (result === 'offline' || result === 'unknown') {
        await respond(interaction, result === 'unknown'
          ? '⚠️ No pude confirmar la compra con el servidor y no sé si se completó. Antes de volver a comprar, revisa `/entregas` dentro del juego o tu saldo con `/balance`.'
          : OFFLINE_MESSAGE, { ephemeral: true });
        return;
      }

      if (!result.ok) {
        const message = result.reason === 'insufficient'
          ? `❌ No te alcanza: **${item.nombre}** cuesta ${formatCoins(item.precio)} y tienes ${formatCoins(result.balance)}.`
          : result.reason === 'invalid_item'
            ? '❌ Eso ya no está a la venta. Revisa `/tienda-juego`.'
            : '❌ El servidor no encuentra a tu jugador. Vuelve a vincular tu cuenta con `/vincular`.';
        shopCache = null;
        await respond(interaction, message, { ephemeral: true });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(0x4CAF50)
        .setTitle('🛍️ ¡Compra hecha!')
        .setDescription(`Compraste **${item.nombre}** por ${formatCoins(item.precio)}.\n${result.delivered === true
          ? 'Ya está en tu inventario.'
          : result.delivered === false
            ? 'Te espera dentro del juego: al entrar (y con espacio en el inventario) usa `/entregas`.'
            : 'Te llega dentro del juego: si estás conectado y tienes espacio, ya está en tu inventario; si no, al entrar usa `/entregas`.'}`)
        .addFields({ name: '🎟️ Tus fichas', value: formatCoins(result.balance), inline: true })
        .setTimestamp();
      await respond(interaction, { embeds: [embed] });
    },
  },
];
