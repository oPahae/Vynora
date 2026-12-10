import { getUserFromRequest } from '@/lib/auth';
import { createBot, listLibrary } from '@/lib/bots';
import { rateLimit } from '@/lib/rateLimit';

// GET : bibliotheque publique (bots approuves). POST : cree un bot (en attente de validation).
export default async function handler(req, res) {
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ success: false, message: 'Non authentifie' });

  try {
    if (req.method === 'GET') {
      const result = await listLibrary({
        search: (req.query.q || '').toString(),
        sort: (req.query.sort || 'popular').toString(),
        limit: 24,
        offset: Math.max(Number(req.query.offset) || 0, 0)
      });
      return res.status(200).json({ success: true, ...result });
    }

    if (req.method === 'POST') {
      const limit = rateLimit(`bot-create:${user.id}`, { max: 10, windowMs: 60 * 60 * 1000 });
      if (!limit.allowed) return res.status(429).json({ success: false, message: 'Trop de creations, reessayez plus tard' });
      const result = await createBot(user.id, req.body || {});
      return res.status(result.success ? 201 : 422).json(result);
    }

    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
