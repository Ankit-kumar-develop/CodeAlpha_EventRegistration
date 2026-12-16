const { test } = require('node:test');
const assert = require('node:assert/strict');
const { serve, account, eventBody } = require('./helpers');
const { seed } = require('../scripts/seed');
const { createEvent } = require('../src/services/events');

test('the browser entry point and local resources load with restricted security headers', async t => {
  const { origin } = await serve(t);
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  const html = await response.text();
  assert.match(html, /<main id="content"/);
  const resources = Array.from(html.matchAll(/(?:src|href)="(\/[^"]+)"/g), match => match[1]);
  assert.ok(resources.includes('/js/app.js'));
  for (const path of [...resources, '/js/catalog.js', '/js/admin.js', '/js/api.js', '/js/ui.js',
    '/js/auth.js', '/js/participant.js', '/assets/campus.svg', '/assets/hackathon.svg',
    '/assets/cultural.svg', '/assets/workshop.svg', '/assets/seminar.svg']) {
    const asset = await fetch(origin + path);
    assert.equal(asset.status, 200, path);
    assert.ok((await asset.arrayBuffer()).byteLength > 0);
  }
});

test('only public files are served and missing API routes remain JSON errors', async t => {
  const { origin } = await serve(t);
  for (const path of ['/.env', '/.env.example', '/.git/config', '/data/eventflow.sqlite', '/data/.gitkeep',
    '/src/config/schema.sql', '/%2e%2e%2fsrc%2fapp.js', '/package.json', '/server.js',
    '/scripts/create-admin.js', '/tests/helpers.js', '/node_modules/express/package.json', '/api/missing']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 404, path);
    assert.deepEqual(await response.json(), { error: 'Route not found.' });
  }
});

test('event status filters run before pagination and category options span the catalogue', async t => {
  const { db, request, admin, participant, event } = await serve(t);
  const owner = await admin();
  const student = await participant();
  const full = await event(owner, { capacity: 1 });
  await request('POST', '/events/' + full.id + '/register', 201, { session: student });
  const past = await event(owner, {
    starts_at: '2020-03-01T11:30Z', ends_at: '2020-03-01T12:30Z', category: 'History',
  });
  seed(db);
  const cancelled = await event(owner, { category: 'Science' });
  await request('PATCH', '/admin/events/' + cancelled.id + '/cancel', 200, { session: owner });
  for (const [filter, id] of [['full', full.id], ['ended', past.id], ['cancelled', cancelled.id]]) {
    const { data } = await request('GET', '/events?status=' + filter, 200);
    assert.deepEqual(data.events.map(row => row.id), [id]);
  }
  const { data } = await request('GET', '/events?status=open&limit=2&page=2', 200);
  assert.deepEqual(data.pagination, { total: 4, page: 2, limit: 2 });
  assert.equal(data.events.length, 2);
  assert.ok(data.categories.includes('History') && data.categories.includes('Science'));
  assert.equal(data.categories.filter(name => name === 'Workshop').length, 1);
  await request('GET', '/events?status=invalid', 400);
  await request('GET', '/events?status=open&status=full', 400);
  const stats = await request('GET', '/admin/stats', 200, { session: owner });
  assert.deepEqual(stats.data.inventory, { active_events: 5, capacity: 361, available: 360 });
});

test('browser cookie and CSRF header work with same-origin requests and refresh availability', async t => {
  const { request, db, origin, admin } = await serve(t);
  const owner = await admin();
  const row = createEvent(db, eventBody({ capacity: 1 }), owner.user.id);
  const body = account();
  const headers = { Origin: origin, 'Sec-Fetch-Site': 'same-origin' };
  await request('POST', '/auth/register', 201, { body, headers });
  const login = await request('POST', '/auth/login', 200, {
    body: { email: body.email, password: body.password }, headers,
  });
  headers.Cookie = login.headers.get('set-cookie').split(';')[0];
  const me = await request('GET', '/auth/me', 200, { headers });
  const join = '/events/' + row.id + '/register';
  await request('POST', join, 403, { headers });
  headers['X-CSRF-Token'] = me.data.csrfToken;
  const result = await request('POST', join, 201, { headers });
  const inventory = async () => (await request('GET', '/admin/stats', 200, { session: owner })).data.inventory;
  assert.equal((await inventory()).available, 0);
  await request('DELETE', '/registrations/' + result.data.registration.id, 200, { headers });
  assert.equal((await inventory()).available, 1);
  await request('POST', '/auth/logout', 204, { headers });
  await request('GET', '/registrations/me', 401, { headers });
});
