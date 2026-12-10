import { query } from '@/lib/db';
import { BOT_LIMITS, validateBotFields } from '@/lib/botOutput';
import { withAvatarUrl } from '@/lib/upload';

// Logique metier des bots : bibliotheque publique (bots approuves), mes bots,
// notes, installation dans un serveur, validation par un administrateur.

const STATUSES = ['pending', 'approved', 'rejected'];

const BOT_SELECT = `
  SELECT b.id, b.ownerId, b.name, b.command, b.description, b.inputType, b.outputType, b.status, b.reviewNote,
         b.reviewedAt, b.ratingSum, b.ratingCount, b.installsCount, b.createdAt, b.updatedAt,
         u.firstName AS ownerFirstName, u.lastName AS ownerLastName`;

const BOT_FROM = ' FROM bot b JOIN user u ON u.id = b.ownerId';

// `includeCode` : le code n'est montre qu'a son auteur et aux administrateurs.
export function formatBot(row, { includeCode = false } = {}) {
  if (!row) return null;
  const ratingCount = Number(row.ratingCount || 0);
  const bot = {
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    command: row.command,
    description: row.description,
    inputType: row.inputType,
    outputType: row.outputType,
    status: row.status,
    reviewNote: row.reviewNote || null,
    reviewedAt: row.reviewedAt || null,
    rating: ratingCount > 0 ? Math.round((Number(row.ratingSum) / ratingCount) * 10) / 10 : 0,
    ratingCount,
    installsCount: Number(row.installsCount || 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    owner: { id: row.ownerId, firstName: row.ownerFirstName, lastName: row.ownerLastName }
  };
  if (includeCode) bot.code = row.code;
  return bot;
}

export async function getBot(botId, { includeCode = false } = {}) {
  const rows = await query(`${BOT_SELECT}${includeCode ? ', b.code' : ''}${BOT_FROM} WHERE b.id = ? LIMIT 1`, [botId]);
  return rows[0] ? formatBot(rows[0], { includeCode }) : null;
}

// Version brute (avec le code) pour l'execution.
export async function getBotForRun(botId) {
  const rows = await query('SELECT id, ownerId, name, command, inputType, outputType, code, status FROM bot WHERE id = ? LIMIT 1', [botId]);
  return rows[0] || null;
}

// ---------------------------------------------------------------------
// Bibliotheque (bots approuves)
// ---------------------------------------------------------------------

const SORTS = {
  popular: 'b.installsCount DESC, b.id DESC',
  rating: '(b.ratingSum / GREATEST(b.ratingCount, 1)) DESC, b.ratingCount DESC, b.id DESC',
  recent: 'b.id DESC'
};

export async function listLibrary({ search = '', sort = 'popular', limit = 24, offset = 0 } = {}) {
  const where = ["b.status = 'approved'"];
  const params = [];
  const term = search.toString().trim().slice(0, 60);
  if (term) {
    where.push('(b.name LIKE ? OR b.command LIKE ? OR b.description LIKE ?)');
    const like = `%${term.replace(/[%_]/g, '\\$&')}%`;
    params.push(like, like, like);
  }
  const rows = await query(
    `${BOT_SELECT}${BOT_FROM} WHERE ${where.join(' AND ')} ORDER BY ${SORTS[sort] || SORTS.popular} LIMIT ${Number(limit) + 1} OFFSET ${Number(offset)}`,
    params
  );
  return { bots: rows.slice(0, limit).map((row) => formatBot(row)), hasMore: rows.length > limit };
}

export async function listMyBots(userId) {
  const rows = await query(`${BOT_SELECT}${BOT_FROM} WHERE b.ownerId = ? ORDER BY b.id DESC`, [userId]);
  return rows.map((row) => formatBot(row));
}

// ---------------------------------------------------------------------
// Creation / modification (par l'auteur)
// ---------------------------------------------------------------------

function duplicateCommandError(error) {
  return error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062);
}

export async function createBot(ownerId, fields) {
  const checked = validateBotFields(fields);
  if (checked.error) return { success: false, message: checked.error };
  const { name, command, description, code, inputType, outputType } = checked.value;

  const [{ total }] = await query('SELECT COUNT(*) AS total FROM bot WHERE ownerId = ?', [ownerId]);
  if (Number(total) >= BOT_LIMITS.botsPerUser) {
    return { success: false, message: `Vous pouvez creer ${BOT_LIMITS.botsPerUser} bots au maximum` };
  }

  try {
    const result = await query(
      'INSERT INTO bot (ownerId, name, command, description, inputType, outputType, code) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [ownerId, name, command, description, inputType, outputType, code]
    );
    return { success: true, bot: await getBot(result.insertId, { includeCode: true }) };
  } catch (error) {
    if (duplicateCommandError(error)) return { success: false, message: 'Cette commande est deja utilisee par un autre bot' };
    throw error;
  }
}

// Toute modification repasse le bot en attente : le code (ou la description)
// approuve ne doit pas pouvoir etre remplace sans nouvelle validation.
export async function updateBot(botId, fields) {
  const checked = validateBotFields(fields);
  if (checked.error) return { success: false, message: checked.error };
  const { name, command, description, code, inputType, outputType } = checked.value;
  try {
    await query(
      `UPDATE bot SET name = ?, command = ?, description = ?, inputType = ?, outputType = ?, code = ?,
         status = 'pending', reviewNote = NULL, reviewedBy = NULL, reviewedAt = NULL
       WHERE id = ?`,
      [name, command, description, inputType, outputType, code, botId]
    );
    return { success: true, bot: await getBot(botId, { includeCode: true }) };
  } catch (error) {
    if (duplicateCommandError(error)) return { success: false, message: 'Cette commande est deja utilisee par un autre bot' };
    throw error;
  }
}

export async function deleteBot(botId) {
  await query('DELETE FROM bot WHERE id = ?', [botId]);
}

// ---------------------------------------------------------------------
// Notes (etoiles)
// ---------------------------------------------------------------------

export async function listReviews(botId, limit = 20) {
  const rows = await query(
    `SELECT r.userId, r.stars, r.comment, r.updatedAt, u.firstName, u.lastName, u.avatarId
     FROM botReview r JOIN user u ON u.id = r.userId
     WHERE r.botId = ? ORDER BY r.updatedAt DESC LIMIT ${Number(limit)}`,
    [botId]
  );
  return rows.map((row) => ({
    userId: row.userId,
    stars: row.stars,
    comment: row.comment,
    updatedAt: row.updatedAt,
    user: withAvatarUrl([{ id: row.userId, firstName: row.firstName, lastName: row.lastName, avatarId: row.avatarId }])[0]
  }));
}

export async function getUserReview(botId, userId) {
  const rows = await query('SELECT stars, comment FROM botReview WHERE botId = ? AND userId = ?', [botId, userId]);
  return rows[0] || null;
}

async function recomputeRating(botId) {
  await query(
    `UPDATE bot SET
       ratingSum = (SELECT COALESCE(SUM(stars), 0) FROM botReview WHERE botId = ?),
       ratingCount = (SELECT COUNT(*) FROM botReview WHERE botId = ?)
     WHERE id = ?`,
    [botId, botId, botId]
  );
}

export async function setReview(botId, userId, stars, comment) {
  const value = Number(stars);
  if (!Number.isInteger(value) || value < 1 || value > 5) return { success: false, message: 'La note doit etre comprise entre 1 et 5' };
  const text = (comment || '').toString().trim().slice(0, 300) || null;
  await query(
    `INSERT INTO botReview (botId, userId, stars, comment) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stars = VALUES(stars), comment = VALUES(comment)`,
    [botId, userId, value, text]
  );
  await recomputeRating(botId);
  return { success: true, bot: await getBot(botId) };
}

export async function deleteReview(botId, userId) {
  await query('DELETE FROM botReview WHERE botId = ? AND userId = ?', [botId, userId]);
  await recomputeRating(botId);
}

// ---------------------------------------------------------------------
// Bots d'un serveur
// ---------------------------------------------------------------------

export async function listGuildBots(guildId) {
  const rows = await query(
    `${BOT_SELECT}, gb.addedAt${BOT_FROM} JOIN guildBot gb ON gb.botId = b.id
     WHERE gb.guildId = ? AND b.status = 'approved' ORDER BY b.name ASC`,
    [guildId]
  );
  return rows.map((row) => ({ ...formatBot(row), addedAt: row.addedAt }));
}

export async function addGuildBot(guildId, botId, userId) {
  const bot = await getBot(botId);
  if (!bot || bot.status !== 'approved') return { success: false, message: "Ce bot n'est pas disponible" };

  const conflict = await query(
    `SELECT b.name FROM guildBot gb JOIN bot b ON b.id = gb.botId
     WHERE gb.guildId = ? AND b.command = ? AND b.id <> ? LIMIT 1`,
    [guildId, bot.command, botId]
  );
  if (conflict.length > 0) return { success: false, message: 'Un bot utilise deja cette commande dans ce serveur' };

  const [{ total }] = await query('SELECT COUNT(*) AS total FROM guildBot WHERE guildId = ?', [guildId]);
  if (Number(total) >= 25) return { success: false, message: 'Un serveur peut avoir 25 bots au maximum' };

  const result = await query('INSERT IGNORE INTO guildBot (guildId, botId, addedBy) VALUES (?, ?, ?)', [guildId, botId, userId]);
  if (result.affectedRows > 0) await query('UPDATE bot SET installsCount = installsCount + 1 WHERE id = ?', [botId]);
  return { success: true, bot };
}

export async function removeGuildBot(guildId, botId) {
  const result = await query('DELETE FROM guildBot WHERE guildId = ? AND botId = ?', [guildId, botId]);
  if (result.affectedRows > 0) await query('UPDATE bot SET installsCount = GREATEST(installsCount - 1, 0) WHERE id = ?', [botId]);
}

// Bot approuve installe dans le serveur, trouve par sa commande.
export async function findGuildBotByCommand(guildId, command) {
  const rows = await query(
    `SELECT b.id, b.ownerId, b.name, b.command, b.inputType, b.outputType, b.code, b.status
     FROM bot b JOIN guildBot gb ON gb.botId = b.id
     WHERE gb.guildId = ? AND b.command = ? AND b.status = 'approved' LIMIT 1`,
    [guildId, command]
  );
  return rows[0] || null;
}

// ---------------------------------------------------------------------
// Validation par un administrateur
// ---------------------------------------------------------------------

export async function listBotsForAdmin(status, offset = 0, limit = 20) {
  const safeStatus = STATUSES.includes(status) ? status : 'pending';
  const rows = await query(
    `${BOT_SELECT}, b.code${BOT_FROM} WHERE b.status = ? ORDER BY b.updatedAt ASC LIMIT ${Number(limit) + 1} OFFSET ${Number(offset)}`,
    [safeStatus]
  );
  return { bots: rows.slice(0, limit).map((row) => formatBot(row, { includeCode: true })), hasMore: rows.length > limit };
}

export async function countPendingBots() {
  const rows = await query("SELECT COUNT(*) AS total FROM bot WHERE status = 'pending'");
  return Number(rows[0]?.total || 0);
}

export async function reviewBot(adminId, botId, decision, note) {
  if (!['approve', 'reject'].includes(decision)) return { success: false, message: 'Decision invalide' };
  const text = (note || '').toString().trim().slice(0, 300) || null;
  if (decision === 'reject' && !text) return { success: false, message: 'Indiquez la raison du refus' };

  const status = decision === 'approve' ? 'approved' : 'rejected';
  const result = await query(
    'UPDATE bot SET status = ?, reviewNote = ?, reviewedBy = ?, reviewedAt = NOW() WHERE id = ?',
    [status, text, adminId, botId]
  );
  if (result.affectedRows === 0) return { success: false, message: 'Bot introuvable' };
  // Un bot refuse (ou retire) disparait des serveurs ou il etait installe.
  if (status !== 'approved') await query('DELETE FROM guildBot WHERE botId = ?', [botId]);
  return { success: true, bot: await getBot(botId, { includeCode: true }) };
}
