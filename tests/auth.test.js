const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { serve, account, eventBody } = require('./helpers');
const { createFirstAdmin } = require('../src/services/accounts');

test('public signup normalizes emails, rejects roles and stores unique salted hashes', async t => {
  const { request, login, db } = await serve(t);
  const body = account();
  const signup = (input, status) => request('POST', '/auth/register', status, { body: input });
  await signup({ ...body, role: 'admin' }, 400);
  const { data } = await signup(body, 201);
  assert.equal(data.user.role, 'participant');
  assert.deepEqual(Object.keys(data.user).sort(), ['created_at', 'email', 'id', 'name', 'role']);
  await signup({ ...body, email: body.email.toUpperCase() }, 409);
  await signup({ ...body, email: account().email }, 201);
  const hashes = db.prepare('SELECT password_hash FROM users').all();
  assert.equal(hashes.length, 2);
  assert.notEqual(hashes[0].password_hash, hashes[1].password_hash);
  assert.ok(!hashes[0].password_hash.includes(body.password));

  const session = await login({ ...body, email: body.email.toUpperCase() });
  assert.deepEqual(session.user, data.user);
  assert.match(session.setCookie, /HttpOnly/);
  assert.match(session.setCookie, /SameSite=Strict/);
  assert.match(session.setCookie, /Max-Age=28800/);
  assert.doesNotMatch(session.setCookie, /Secure/);
  const token = session.cookie.split('=')[1];
  assert.match(token, /^[a-f0-9]{64}$/);
  const row = db.prepare('SELECT * FROM sessions').get();
  assert.equal(row.token_hash, createHash('sha256').update(token).digest('hex'));
  assert.ok(row.expires_at > Date.now());
  const me = await request('GET', '/auth/me', 200, { session });
  assert.deepEqual(me.data, { user: data.user, csrfToken: session.csrfToken });
});

test('login gives a generic failure and throttles repeated attempts per IP', async t => {
  const { request } = await serve(t);
  const body = account();
  await request('POST', '/auth/register', 201, { body });
  const attempt = (email, status) => request('POST', '/auth/login', status, {
    body: { email, password: account().password },
  });
  const wrong = await attempt(body.email, 401);
  const unknown = await attempt(account().email, 401);
  assert.deepEqual(wrong.data, unknown.data);
  for (let i = 0; i < 8; i++) await request('POST', '/auth/login', 400, { body: {} });
  const blocked = await attempt(body.email, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('login rotates sessions, expiry rejects access and logout revokes the token', async t => {
  const { request, login, db } = await serve(t, ':memory:', { secure: true });
  const body = account();
  await request('POST', '/auth/register', 201, { body });
  const first = await login(body);
  assert.match(first.setCookie, /Secure/);
  const second = await login(body, first);
  assert.notEqual(first.cookie, second.cookie);
  assert.notEqual(first.csrfToken, second.csrfToken);
  await request('GET', '/auth/me', 401, { session: first });
  db.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 1);
  await request('GET', '/auth/me', 401, { session: second });
  const third = await login(body);
  const logout = await request('POST', '/auth/logout', 204, { session: third });
  assert.match(logout.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n, 0);
  await request('GET', '/auth/me', 401, { session: third });
});

test('protected endpoints reject anonymous requests and enforce roles from SQLite', async t => {
  const { request, participant, admin, db } = await serve(t);
  const management = [
    ['POST', '/admin/events'], ['PATCH', '/admin/events/1'], ['PATCH', '/admin/events/1/cancel'],
    ['GET', '/admin/events/1/registrations'], ['GET', '/admin/stats'],
  ];
  const personal = [
    ['GET', '/registrations/me'], ['DELETE', '/registrations/1'], ['POST', '/events/1/register'],
  ];
  for (const [method, path] of [...management, ...personal, ['GET', '/auth/me'], ['POST', '/auth/logout']]) {
    await request(method, path, 401);
  }
  const student = await participant();
  for (const [method, path] of management) {
    await request(method, path, 403, { session: student, headers: { 'X-Role': 'admin' } });
  }
  const owner = await admin();
  for (const [method, path] of personal) await request(method, path, 403, { session: owner });
  await assert.rejects(createFirstAdmin(db, account()), { status: 409 });
  await request('GET', '/admin/stats', 200, { session: owner });
});

test('CSRF tokens are session-bound and writes reject foreign origins', async t => {
  const { request, participant, admin } = await serve(t);
  const owner = await admin();
  const student = await participant();
  const foreign = { Origin: 'https://other.example' };
  await request('POST', '/auth/register', 403, { body: account(), headers: foreign });
  await request('POST', '/auth/login', 403, { body: {}, headers: foreign });
  await request('POST', '/admin/events', 403, { session: owner, headers: foreign, body: eventBody() });
  await request('POST', '/admin/events', 403, {
    session: owner, headers: { 'X-CSRF-Token': student.csrfToken }, body: eventBody(),
  });
  for (const [method, path, session] of [
    ['POST', '/auth/logout', student], ['POST', '/events/1/register', student],
    ['DELETE', '/registrations/1', student], ['PATCH', '/admin/events/1/cancel', owner],
    ['POST', '/admin/events', owner], ['PATCH', '/admin/events/1', owner],
  ]) {
    await request(method, path, 403, { headers: { Cookie: session.cookie } });
  }
  await request('GET', '/auth/me', 200, { session: student });
});
