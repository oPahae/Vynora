import { getUserFromRequest } from '@/lib/auth';
import { getBot, updateBot, deleteBot, getUserReview } from '@/lib/bots';

// GET : fiche d'un bot (le code n'est visible que par son auteur et les admins).
// PUT : modification par l'auteur (repasse en attente de validation).
// DELETE : suppression par l'auteur ou un administrateur.
export default async function handler(req, res) {
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ success: false, message: 'Non authentifie' });

  const botId = Number(req.query.id);
  if (!Number.isInteger(botId) || botId <= 0) return res.status(400).json({ success: false, message: 'Bot invalide' });

  try {
    const bot = await getBot(botId, { includeCode: true });
    const canSee = bot && (bot.status === 'approved' || bot.ownerId === user.id || user.isAdmin);
    if (!canSee) return res.status(404).json({ success: false, message: 'Bot introuvable' });
    const isOwner = bot.ownerId === user.id;

    if (req.method === 'GET') {
      const visible = { ...bot, isOwner };
      if (!isOwner && !user.isAdmin) delete visible.code;
      return res.status(200).json({ success: true, bot: visible, myReview: await getUserReview(botId, user.id) });
    }

    if (req.method === 'PUT') {
      if (!isOwner) return res.status(403).json({ success: false, message: 'Seul son auteur peut modifier ce bot' });
      const result = await updateBot(botId, req.body || {});
      return res.status(result.success ? 200 : 422).json(result);
    }

    if (req.method === 'DELETE') {
      if (!isOwner && !user.isAdmin) return res.status(403).json({ success: false, message: 'Action non autorisee' });
      await deleteBot(botId);
      return res.status(200).json({ success: true });
    }

    res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
