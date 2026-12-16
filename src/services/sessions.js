const { createHash, createHmac, randomBytes } = require('node:crypto');
const { transaction } = require('../config/database');

const hash = token => createHash('sha256').update(token).digest('hex');
const csrfToken = token => createHmac('sha256', token).update('eventflow:csrf').digest('hex');

function revoke(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token));
}

function startSession(db, userId, previous, seconds) {
  const token = randomBytes(32).toString('hex');
  transaction(db, () => {
    revoke(db, previous);
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hash(token), userId, now + seconds * 1000);
  });
  return token;
}

function findUser(db, token) {
  if (!token) return null;
  return db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(hash(token), Date.now());
}

module.exports = { csrfToken, revoke, startSession, findUser };
