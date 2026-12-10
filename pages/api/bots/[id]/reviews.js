import { getUserFromRequest } from '@/lib/auth';
import { getBot, listReviews, getUserReview, setReview, deleteReview } from '@/lib/bots';

// GET : avis (etoiles + commentaire). POST : note ce bot (1 a 5, modifiable).
// DELETE : retire mon avis. Un auteur ne peut pas noter son propre bot.
export default async function handler(req, res) {
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ success: false, message: 'Non authentifie' });

  const botId = Number(req.query.id);
  if (!Number.isInteger(botId) || botId <= 0) return res.status(400).json({ success: false, message: 'Bot invalide' });

  try {
    const bot = await getBot(botId);
    if (!bot || bot.status !== 'approved') return res.status(404).json({ success: false, message: 'Bot introuvable' });

    if (req.method === 'GET') {
      return res.status(200).json({
        success: true,
        reviews: await listReviews(botId),
        myReview: await getUserReview(botId, user.id),
        bot
      });
    }

    if (req.method === 'POST') {
      if (bot.ownerId === user.id) return res.status(403).json({ success: false, message: 'Vous ne pouvez pas noter votre propre bot' });
      const result = await setReview(botId, user.id, req.body && req.body.stars, req.body && req.body.comment);
      return res.status(result.success ? 200 : 422).json(result);
    }

    if (req.method === 'DELETE') {
      await deleteReview(botId, user.id);
      return res.status(200).json({ success: true, bot: await getBot(botId) });
    }

    res.setHeader('Allow', ['GET', 'POST', 'DELETE']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
