const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { openDatabase } = require('../src/config/database');
const { createFirstAdmin } = require('../src/services/accounts');

function temporaryFile(t) {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'eventflow-test-'));
  const filename = path.join(directory, 'test.sqlite');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return filename;
}

function account(name = 'Student') {
  const id = randomBytes(8).toString('hex');
  return { name, email: id + '@example.test', password: randomBytes(24).toString('hex') };
}

function eventBody(overrides) {
  return {
    title: 'Design a campus API', category: 'Workshop', venue: 'Lab A',
    description: 'Practical examples for students.', capacity: 3,
    starts_at: new Date(Date.now() + 3600000).toISOString(),
    ends_at: new Date(Date.now() + 7200000).toISOString(),
    ...overrides,
  };
}

async function serve(t, filename = ':memory:', config = {}) {
  const db = openDatabase(filename);
  const server = createApp(db, config).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api';
  async function close() {
    if (!server.listening) return;
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
  t.after(close);

  async function request(method, path, status, { body, session, headers, raw } = {}) {
    const response = await fetch(url + path, {
      method, body: raw ?? JSON.stringify(body),
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { Cookie: session.cookie, 'X-CSRF-Token': session.csrfToken } : {}),
        ...headers,
      },
    });
    const data = response.status === 204 ? null : await response.json();
    if (status !== null) assert.equal(response.status, status, method + ' ' + path + ' ' + (data?.error || ''));
    if (response.status >= 400) {
      assert.deepEqual(Object.keys(data), ['error']);
      assert.equal(typeof data.error, 'string');
    }
    return { data, headers: response.headers, status: response.status };
  }

  async function login({ email, password }, previous) {
    const { data, headers } = await request('POST', '/auth/login', 200, {
      body: { email, password }, session: previous,
    });
    const setCookie = headers.get('set-cookie');
    return { ...data, setCookie, cookie: setCookie.split(';')[0] };
  }

  async function participant() {
    const body = account();
    await request('POST', '/auth/register', 201, { body });
    return login(body);
  }

  async function admin() {
    const body = account('Administrator');
    await createFirstAdmin(db, body);
    return login(body);
  }

  async function event(session, overrides) {
    const { data } = await request('POST', '/admin/events', 201, { session, body: eventBody(overrides) });
    return data.event;
  }

  return { db, request, login, participant, admin, event, close, origin: new URL(url).origin };
}

module.exports = { serve, account, eventBody, temporaryFile };
