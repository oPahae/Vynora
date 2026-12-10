import { getUserFromRequest } from '@/lib/auth';
import { getBotForRun } from '@/lib/bots';
import { runBot } from '@/lib/botRunner';
import { rateLimit } from '@/lib/rateLimit';
import { validateBotFields } from '@/lib/botOutput';

// Test d'un bot par son auteur (ou un admin), meme avant validation : il peut
// aussi envoyer le code en cours d'edition (`draft`) sans l'enregistrer.
// Aucun serveur n'est concerne : le resultat est seulement renvoye a l'editeur.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  }
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ success: false, message: 'Non authentifie' });

  const limit = rateLimit(`bot-test:${user.id}`, { max: 20, windowMs: 60 * 1000 });
  if (!limit.allowed) return res.status(429).json({ success: false, message: 'Trop de tests, patientez un instant' });

  try {
    let bot;
    const draft = req.body && req.body.draft;
    if (Number(req.query.id) === 0 && draft) {
      // Nouveau bot (pas encore enregistre) : on teste le brouillon.
      const checked = validateBotFields(draft);
      if (checked.error) return res.status(422).json({ success: false, message: checked.error });
      bot = checked.value;
    } else {
      const stored = await getBotForRun(Number(req.query.id));
      if (!stored || (stored.ownerId !== user.id && !user.isAdmin)) {
        return res.status(404).json({ success: false, message: 'Bot introuvable' });
      }
      bot = stored;
      if (draft) {
        const checked = validateBotFields({ ...stored, ...draft });
        if (checked.error) return res.status(422).json({ success: false, message: checked.error });
        bot = checked.value;
      }
    }

    const result = await runBot(bot, (req.body && req.body.input) ?? '', {
      user: { id: user.id, firstName: user.firstName || '' },
      guild: { id: 0, name: 'Test' },
      command: bot.command
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
