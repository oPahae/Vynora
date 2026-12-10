import { requireAdmin } from '@/lib/auth';
import { listBotsForAdmin, reviewBot, countPendingBots, deleteBot } from '@/lib/bots';
import { query } from '@/lib/db';

// Validation des bots par un administrateur.
//  GET  ?status=pending|approved|rejected&offset=  : liste (avec le code a relire)
//  POST { id, decision: 'approve' | 'reject', note } : valide ou refuse
//  DELETE ?id= : supprime un bot
export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return undefined;

  try {
    if (req.method === 'GET') {
      const result = await listBotsForAdmin((req.query.status || 'pending').toString(), Math.max(Number(req.query.offset) || 0, 0), 20);
      return res.status(200).json({ success: true, ...result, pendingCount: await countPendingBots() });
    }

    if (req.method === 'POST') {
      const { id, decision, note } = req.body || {};
      const result = await reviewBot(admin.id, Number(id), (decision || '').toString(), note);
      if (result.success) {
        await query('INSERT INTO adminAudit (adminId, action, targetType, targetId, details) VALUES (?, ?, ?, ?, ?)', [
          admin.id,
          decision === 'approve' ? 'bot_approve' : 'bot_reject',
          'bot',
          Number(id),
          (note || '').toString().slice(0, 300) || null
        ]).catch(() => {});
      }
      return res.status(result.success ? 200 : 422).json(result);
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query.id);
      if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Bot invalide' });
      await deleteBot(id);
      return res.status(200).json({ success: true });
    }

    res.setHeader('Allow', ['GET', 'POST', 'DELETE']);
    return res.status(405).json({ success: false, message: 'Methode non autorisee' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}
