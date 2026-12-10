import { getUserFromRequest } from '@/lib/auth';
import { listMyBots } from '@/lib/bots';

// Mes bots (tous statuts : en attente, approuves, refuses).
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  }
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ success: false, message: 'Non authentifie' });
  try {
    return res.status(200).json({ success: true, bots: await listMyBots(user.id) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
