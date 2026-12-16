const { test } = require('node:test');
const assert = require('node:assert/strict');
const { serve, account, eventBody } = require('./helpers');
const { seed } = require('../scripts/seed');

test('administrator creates and edits an event with normalized timestamps', async t => {
  const { request, admin, event } = await serve(t);
  const session = await admin();
  const created = await event(session, {
    starts_at: '2035-04-03T12:30+05:30', ends_at: '2035-04-03T08:30:00Z',
  });
  assert.equal(created.starts_at, '2035-04-03T07:00:00.000Z');
  assert.equal(created.created_by, session.user.id);
  assert.equal(created.status, 'scheduled');
  assert.equal(created.remaining_seats, 3);
  const path = '/events/' + created.id;
  const { data } = await request('PATCH', '/admin' + path, 200, {
    session, body: { title: '  Revised workshop  ', capacity: 15 },
  });
  assert.equal(data.event.title, 'Revised workshop');
  assert.equal(data.event.capacity, 15);
  assert.equal(data.event.description, created.description);
  assert.deepEqual((await request('GET', path, 200)).data, data);
  await request('GET', '/events/9999', 404);
  await request('PATCH', '/admin/events/9999', 404, { session, body: { title: 'Missing' } });
  await request('GET', '/admin/events/9999/registrations', 404, { session });
});

test('event dates, text, capacity, client fields and partial edits are validated', async t => {
  const { request, admin, event } = await serve(t);
  const session = await admin();
  const valid = eventBody();
  for (const overrides of [
    { title: ' ' }, { description: null }, { venue: [] }, { category: 'x'.repeat(61) },
    { starts_at: 'invalid' }, { starts_at: '2024-02-30T12:00Z' }, { starts_at: '2024-04-01T10:00' },
    { ends_at: valid.starts_at }, { starts_at: '2030-03-01T05:00Z', ends_at: '2030-03-01T07:00+05:30' },
    { capacity: 0 }, { capacity: -1 }, { capacity: 2.5 }, { capacity: '4' },
    { status: 'cancelled' }, { created_by: session.user.id },
  ]) {
    await request('POST', '/admin/events', 400, { session, body: { ...valid, ...overrides } });
  }
  const row = await event(session);
  for (const body of [{}, { ends_at: row.starts_at }, { capacity: 0 }, { status: 'cancelled' }]) {
    await request('PATCH', '/admin/events/' + row.id, 400, { session, body });
  }
  assert.deepEqual((await request('GET', '/events', 200)).data.events, [row]);
});

test('repeatable campus seed, search, category, pagination and public details', async t => {
  const { request, db } = await serve(t);
  assert.equal(seed(db), 4);
  assert.equal(seed(db), 0);
  const { data } = await request('GET', '/events?page=2&limit=2', 200);
  assert.deepEqual(data.pagination, { page: 2, limit: 2, total: 4 });
  assert.deepEqual(data.events.map(row => row.category), ['Workshop', 'Cultural']);
  for (const row of data.events) {
    assert.ok(Date.parse(row.starts_at) > Date.now());
    assert.equal(row.created_by, null);
    assert.equal(row.remaining_seats, row.capacity);
  }
  const filtered = await request('GET', '/events?category=workshop&search=NODE', 200);
  assert.deepEqual(filtered.data.events, [data.events[0]]);
  assert.deepEqual((await request('GET', '/events?search=%25', 200)).data.events, []);
  assert.deepEqual((await request('GET', '/events?page=10', 200)).data.events, []);
  for (const table of ['users', 'registrations', 'sessions']) {
    assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 0);
  }
});

test('health, invalid IDs and queries, malformed JSON, body limits and safe errors', async t => {
  const { request } = await serve(t);
  const health = await request('GET', '/health', 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.headers.get('access-control-allow-origin'), null);
  assert.equal(health.headers.get('x-powered-by'), null);
  for (const path of ['/events/0', '/events/1abc', '/events/-1', '/events/1.5', '/events/%ZZ',
    '/events/9007199254740992', '/events?page=0', '/events?limit=101', '/events?search=',
    '/events?category=x&category=y', '/events?extra=1', '/auth/me?user_id=5']) {
    await request('GET', path, 400);
  }
  await request('GET', '/missing', 404);
  const body = account();
  for (const bad of [[], {}, { ...body, email: 'invalid' }, { ...body, name: ' ' },
    { ...body, password: 'x' }, { ...body, name: 3 }, { ...body, email: null }]) {
    await request('POST', '/auth/register', 400, { body: bad });
  }
  await request('POST', '/auth/register', 415, { raw: 'text', headers: { 'Content-Type': 'text/plain' } });
  await request('POST', '/auth/register', 413, { body: { name: 'a'.repeat(17000) } });
  const malformed = await request('POST', '/auth/register', 400, { raw: '{"private":' });
  assert.deepEqual(malformed.data, { error: 'Malformed request.' });
});

test('unexpected database errors return a generic response without SQL or stack traces', async t => {
  const { request, db } = await serve(t);
  const log = t.mock.method(console, 'error', () => {});
  // Simulate a missing table only in this test's in-memory database.
  db.exec('ALTER TABLE events RENAME TO unavailable_events');
  const result = await request('GET', '/events', 500);
  assert.deepEqual(result.data, { error: 'Internal server error.' });
  assert.equal(log.mock.callCount(), 1);
});
