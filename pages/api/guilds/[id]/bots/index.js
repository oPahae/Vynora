import { allowMethods, requireMember, denyUnless } from '@/lib/guildApi';
import { can, emitToGuild } from '@/lib/guilds';
import { PERMISSIONS } from '@/lib/guildPermissions';
import { listGuildBots, addGuildBot, removeGuildBot } from '@/lib/bots';

// Bots integres au serveur.
//  GET    : liste (tout membre : sert a l'autocompletion des commandes /)
//  POST   : { botId } ajoute un bot approuve (permission MANAGE_BOTS)
//  DELETE : ?botId=... retire un bot (permission MANAGE_BOTS)
export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'POST', 'DELETE'])) return;
  const member = await requireMember(req, res);
  if (!member) return;

  try {
    if (req.method === 'GET') {
      const bots = await listGuildBots(member.guildId);
      return res.status(200).json({
        success: true,
        bots,
        canManage: can(member.context, PERMISSIONS.MANAGE_BOTS),
        canUse: can(member.context, PERMISSIONS.USE_BOTS)
      });
    }

    if (!denyUnless(res, can(member.context, PERMISSIONS.MANAGE_BOTS), "Vous n'avez pas la permission de gerer les bots")) return;

    if (req.method === 'POST') {
      const botId = Number(req.body && req.body.botId);
      if (!Number.isInteger(botId) || botId <= 0) return res.status(400).json({ success: false, message: 'Bot invalide' });
      const result = await addGuildBot(member.guildId, botId, member.userId);
      if (!result.success) return res.status(422).json(result);
      emitToGuild(member.guildId, 'guild:bots-updated', { guildId: member.guildId });
      return res.status(201).json({ success: true, bots: await listGuildBots(member.guildId) });
    }

    const botId = Number(req.query.botId);
    if (!Number.isInteger(botId) || botId <= 0) return res.status(400).json({ success: false, message: 'Bot invalide' });
    await removeGuildBot(member.guildId, botId);
    emitToGuild(member.guildId, 'guild:bots-updated', { guildId: member.guildId });
    return res.status(200).json({ success: true, bots: await listGuildBots(member.guildId) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
