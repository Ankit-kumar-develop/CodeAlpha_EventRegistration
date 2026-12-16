const { transaction } = require('../config/database');
const { check } = require('../utils/errors');
const { getEvent } = require('./events');

function register(db, userId, eventId) {
  return transaction(db, () => {
    const event = getEvent(db, eventId);
    const now = new Date().toISOString();
    check(event.status === 'scheduled', 409, 'Event is cancelled.');
    check(event.ends_at > now, 409, 'Event has ended.');

    const existing = db.prepare('SELECT status FROM registrations WHERE user_id = ? AND event_id = ?')
      .get(userId, eventId);
    check(existing?.status !== 'active', 409, 'Already registered.');
    check(event.remaining_seats > 0, 409, 'Event is full.');

    // A cancelled reservation can be reactivated without creating a duplicate pair.
    return db.prepare(`
      INSERT INTO registrations (user_id, event_id, registered_at) VALUES (?, ?, ?)
      ON CONFLICT(user_id, event_id) DO UPDATE SET
        status = 'active', registered_at = excluded.registered_at, cancelled_at = NULL
      RETURNING *
    `).get(userId, eventId, now);
  });
}

function cancel(db, userId, id) {
  return transaction(db, () => {
    const row = db.prepare('SELECT status FROM registrations WHERE id = ? AND user_id = ?')
      .get(id, userId);
    check(row, 404, 'Registration not found.');
    check(row.status === 'active', 409, 'Registration already cancelled.');
    return db.prepare(`
      UPDATE registrations SET status = 'cancelled', cancelled_at = ?
      WHERE id = ? AND user_id = ? RETURNING *
    `).get(new Date().toISOString(), id, userId);
  });
}

function forUser(db, userId) {
  return db.prepare(`
    SELECT r.*, e.title, e.venue, e.starts_at, e.ends_at, e.status AS event_status
    FROM registrations r JOIN events e ON r.event_id = e.id
    WHERE r.user_id = ? ORDER BY r.registered_at DESC, r.id DESC
  `).all(userId);
}

function forEvent(db, eventId) {
  getEvent(db, eventId);
  return db.prepare(`
    SELECT r.*, u.name, u.email FROM registrations r JOIN users u ON r.user_id = u.id
    WHERE r.event_id = ? ORDER BY r.registered_at, r.id
  `).all(eventId);
}

module.exports = { register, cancel, forUser, forEvent };
