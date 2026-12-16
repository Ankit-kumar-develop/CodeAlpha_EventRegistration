const { transaction } = require('../config/database');
const { eventInput, eventQuery } = require('../utils/validation');
const { check } = require('../utils/errors');

const eventSelect = `
  SELECT e.id, e.title, e.description, e.category, e.venue, e.starts_at, e.ends_at,
         e.capacity, e.status, e.created_by, e.created_at, e.updated_at,
         (SELECT count(*) FROM registrations r
          WHERE r.event_id = e.id AND r.status = 'active') AS active_registrations
  FROM events e`;

function withSeats(event) {
  return { ...event, remaining_seats: event.capacity - event.active_registrations };
}

function getEvent(db, id) {
  const event = db.prepare(eventSelect + ' WHERE e.id = ?').get(id);
  check(event, 404, 'Event not found.');
  return withSeats(event);
}

function listEvents(db, query) {
  const { search, category, page, limit, status } = eventQuery(query);
  const filter = `
    WHERE ($category = '' OR e.category = $category)
      AND ($status = '' OR $status = CASE
        WHEN e.status = 'cancelled' THEN 'cancelled'
        WHEN e.ends_at <= $now THEN 'ended'
        WHEN e.active_registrations >= e.capacity THEN 'full'
        ELSE 'open' END)
      AND (instr(lower(e.title), lower($search)) > 0
        OR instr(lower(e.description), lower($search)) > 0
        OR instr(lower(e.venue), lower($search)) > 0)`;
  const params = { category, search, status, now: new Date().toISOString() };
  const from = ' FROM (' + eventSelect + ') e' + filter;
  const { total } = db.prepare('SELECT count(*) AS total' + from).get(params);
  const events = db.prepare('SELECT e.*' + from + `
    ORDER BY e.starts_at, e.id LIMIT $limit OFFSET $offset
  `).all({ ...params, limit, offset: (page - 1) * limit });
  const categories = db.prepare('SELECT category FROM events GROUP BY category ORDER BY min(id)')
    .all().map(row => row.category);
  return { events: events.map(withSeats), pagination: { page, limit, total }, categories };
}

function createEvent(db, body, creatorId, seedKey = null) {
  const event = eventInput(body);
  const row = db.prepare(`
    INSERT INTO events (title, description, category, venue, starts_at, ends_at,
                        capacity, created_by, seed_key)
    VALUES ($title, $description, $category, $venue, $starts_at, $ends_at,
            $capacity, $creatorId, $seedKey)
    ON CONFLICT(seed_key) DO NOTHING RETURNING id
  `).get({ ...event, creatorId, seedKey });
  return row ? getEvent(db, row.id) : null;
}

function editEvent(db, id, body) {
  return transaction(db, () => {
    const current = getEvent(db, id);
    check(current.status === 'scheduled', 409, 'Cannot edit a cancelled event.');
    const event = eventInput(body, current);
    check(event.capacity >= current.active_registrations, 409, 'Capacity below active registrations.');
    db.prepare(`
      UPDATE events SET title = $title, description = $description, category = $category,
        venue = $venue, starts_at = $starts_at, ends_at = $ends_at, capacity = $capacity,
        updated_at = $now WHERE id = $id
    `).run({ ...event, now: new Date().toISOString(), id });
    return getEvent(db, id);
  });
}

function cancelEvent(db, id) {
  return transaction(db, () => {
    const event = getEvent(db, id);
    check(event.status === 'scheduled', 409, 'Event already cancelled.');
    const now = new Date().toISOString();
    db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(now, id);
    db.prepare(`
      UPDATE registrations SET status = 'cancelled', cancelled_at = ?
      WHERE event_id = ? AND status = 'active'
    `).run(now, id);
    return getEvent(db, id);
  });
}

function stats(db) {
  return db.prepare(`
    SELECT (SELECT count(*) FROM users WHERE role = 'participant') AS participants,
           (SELECT count(*) FROM events) AS total_events,
           (SELECT count(*) FROM events WHERE status = 'cancelled') AS cancelled_events,
           (SELECT count(*) FROM registrations WHERE status = 'active') AS active_registrations,
           (SELECT count(*) FROM registrations WHERE status = 'cancelled') AS cancelled_registrations
  `).get();
}

// Only events still running or coming up contribute to available capacity.
function inventory(db) {
  return db.prepare(`
    SELECT count(*) AS active_events, total(capacity) AS capacity,
           total(capacity - active_registrations) AS available
    FROM (${eventSelect}) WHERE status = 'scheduled' AND ends_at > ?
  `).get(new Date().toISOString());
}

module.exports = { listEvents, getEvent, createEvent, editEvent, cancelEvent, stats, inventory };
