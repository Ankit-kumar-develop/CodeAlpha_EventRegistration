const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase, transaction } = require('../src/config/database');
const { serve, temporaryFile } = require('./helpers');
const { seed } = require('../scripts/seed');

test('users, events, sessions and registrations survive closing and reopening SQLite', async t => {
  const filename = temporaryFile(t);
  const first = await serve(t, filename);
  const admin = await first.admin();
  const student = await first.participant();
  const event = await first.event(admin);
  await first.request('POST', '/events/' + event.id + '/register', 201, { session: student });
  await first.close();

  const second = await serve(t, filename);
  const result = await second.request('GET', '/registrations/me', 200, { session: student });
  assert.equal(result.data.registrations[0].event_id, event.id);
  const details = await second.request('GET', '/events/' + event.id, 200);
  assert.equal(details.data.event.remaining_seats, event.capacity - 1);
  await second.close();
});

test('foreign keys, role, status, pair uniqueness and capacity constraints hold in SQLite', t => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seed(db);
  const insert = db.prepare('INSERT INTO registrations (user_id, event_id, registered_at) VALUES (?, ?, ?)');
  const now = new Date().toISOString();
  assert.throws(() => insert.run(1, 1, now), /FOREIGN KEY/);
  const user = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  assert.throws(() => user.run('A', 'a@example.test', 'unused', 'staff'), /CHECK/);
  user.run('A', 'a@example.test', 'unused', 'participant');
  assert.throws(() => insert.run(1, 99, now), /FOREIGN KEY/);
  insert.run(1, 1, now);
  assert.throws(() => insert.run(1, 1, now), /UNIQUE/);
  assert.throws(() => db.exec("UPDATE registrations SET status = 'waiting'"), /CHECK/);
  assert.throws(() => db.exec("UPDATE events SET status = 'unknown'"), /CHECK/);
  assert.throws(() => transaction(db, () => {
    db.exec('UPDATE events SET capacity = 42 WHERE id = 1');
    db.exec('UPDATE events SET capacity = 0 WHERE id = 2');
  }), /CHECK/);
  assert.equal(db.prepare('SELECT capacity FROM events WHERE id = 1').get().capacity, 80);
});
