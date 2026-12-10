import { allowMethods, requireMember, denyUnless } from '@/lib/guildApi';
import { can, getChannel, canViewChannel, getSlowmodeRemaining, createMessage, emitToChannel } from '@/lib/guilds';
import { PERMISSIONS } from '@/lib/guildPermissions';
import { findGuildBotByCommand } from '@/lib/bots';
import { runBot } from '@/lib/botRunner';
import { normalizeCommand, SHAREABLE_OUTPUT_TYPES } from '@/lib/botOutput';
import { rateLimit } from '@/lib/rateLimit';
import { query } from '@/lib/db';

// Execute la commande d'un bot du serveur : POST { command, input, channelId? }.
//
//  - Le membre est dans un salon VOCAL du serveur et la sortie est un lecteur / audio / video :
//    la sortie est jouee pour tous les participants du salon (session partagee).
//  - Sinon, si `channelId` (salon textuel) est fourni : la sortie est postee dans le salon,
//    au nom du bot.
//  - Sinon : la sortie est simplement renvoyee a l'appelant (mode "inline").
export default async function handler(req, res) {
  if (!allowMethods(req, res, ['POST'])) return;
  const member = await requireMember(req, res);
  if (!member) return;
  if (!denyUnless(res, can(member.context, PERMISSIONS.USE_BOTS), "Vous ne pouvez pas utiliser les bots dans ce serveur")) return;

  const limit = rateLimit(`bot-run:${member.userId}`, { max: 15, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return res.status(429).json({ success: false, message: 'Trop de commandes, patientez un instant' });
  }

  try {
    const command = normalizeCommand(req.body && req.body.command);
    const bot = command ? await findGuildBotByCommand(member.guildId, command) : null;
    if (!bot) return res.status(404).json({ success: false, message: `Commande /${command || '?'} inconnue dans ce serveur` });

    // Salon textuel (facultatif) : visible et ecrivable par le membre.
    let channel = null;
    const channelId = Number(req.body && req.body.channelId);
    if (Number.isInteger(channelId) && channelId > 0) {
      channel = await getChannel(channelId);
      if (!channel || channel.guildId !== member.guildId || channel.type !== 'text' || !(await canViewChannel(member.context, channel, member.userId))) {
        return res.status(404).json({ success: false, message: 'Salon introuvable' });
      }
      if (!denyUnless(res, can(member.context, PERMISSIONS.SEND_MESSAGES), 'Vous ne pouvez pas ecrire dans ce salon')) return;
    }

    const [author] = await query('SELECT firstName, lastName FROM user WHERE id = ?', [member.userId]);
    const run = await runBot(bot, (req.body && req.body.input) ?? '', {
      user: { id: member.userId, firstName: author ? author.firstName : '' },
      guild: { id: member.guildId, name: member.context.guild.name },
      command
    });
    if (!run.ok) {
      return res.status(422).json({ success: false, message: run.message, bot: { id: bot.id, name: bot.name } });
    }
    const output = run.output;
    const botInfo = { id: bot.id, name: bot.name, command: bot.command };

    // 1) Salon vocal : lecture partagee.
    const voice = global.guildVoiceState;
    const voiceChannelId = voice ? voice.findUserChannel(member.userId, member.guildId) : null;
    if (voiceChannelId && SHAREABLE_OUTPUT_TYPES.includes(output.kind)) {
      const voiceChannel = await getChannel(voiceChannelId);
      const media = voice.startMedia(voiceChannelId, {
        botId: bot.id,
        botName: bot.name,
        command: bot.command,
        kind: output.kind,
        url: output.url,
        title: output.title || null,
        startedBy: { id: member.userId, name: author ? `${author.firstName} ${author.lastName}`.trim() : '' }
      });
      if (channel && voiceChannel) {
        const text = `\u25B6 ${output.title || bot.name} \u2014 lecture lancee dans \u00AB ${voiceChannel.name} \u00BB`;
        const message = await createMessage(channel, member.userId, text, null, { ...botInfo, output: { kind: 'text' } });
        await emitToChannel(channel, 'guild:message', message);
      }
      return res.status(200).json({ success: true, mode: 'voice', voiceChannelId, media, bot: botInfo });
    }

    // 2) Salon textuel : message au nom du bot.
    if (channel) {
      if (!can(member.context, PERMISSIONS.BYPASS_SLOWMODE)) {
        const remaining = await getSlowmodeRemaining(channel, member.userId);
        if (remaining > 0) {
          return res.status(429).json({ success: false, message: `Mode lent actif : patientez encore ${remaining} s`, retryAfterSeconds: remaining });
        }
      }
      const text = output.kind === 'text' ? output.text : '';
      const message = await createMessage(channel, member.userId, text, null, { ...botInfo, output });
      await emitToChannel(channel, 'guild:message', message);
      return res.status(201).json({ success: true, mode: 'message', message, bot: botInfo });
    }

    // 3) Aucun salon : resultat renvoye tel quel.
    return res.status(200).json({ success: true, mode: 'inline', output, bot: botInfo });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
