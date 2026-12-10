import { getUserFromRequest } from '@/lib/auth';
import { getTrendingHashtags } from '@/lib/explore';

// Hashtags les plus utilises sur 7 jours (publications publiques) : alimente la
// carte "Tendances" de la colonne de droite.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  }

  const payload = await getUserFromRequest(req);
  if (!payload) {
    return res.status(401).json({ success: false, message: 'Non authentifie' });
  }

  try {
    const hashtags = await getTrendingHashtags(5);
    return res.status(200).json({ success: true, hashtags });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
