const { test } = require('node:test');
const assert = require('node:assert/strict');
const { serve } = require('./helpers');

test('participant can view, cancel and reclaim a seat without exposing other users', async t => {
  const { request, participant, admin, event, db } = await serve(t);
  const owner = await admin();
  const alice = await participant();
  const bob = await participant();
  const row = await event(owner, { capacity: 1 });
  const path = '/events/' + row.id;
  const join = (session, status) => request('POST', path + '/register', status, { session });
  const seats = async () => (await request('GET', path, 200)).data.event.remaining_seats;
  await request('POST', path + '/register', 400, { session: alice, body: { user_id: bob.user.id } });
  await request('POST', '/events/999/register', 404, { session: alice });
  await request('DELETE', '/registrations/999', 404, { session: alice });
  const { registration } = (await join(alice, 201)).data;
  const cancel = (session, status) => request('DELETE', '/registrations/' + registration.id, status, { session });
  assert.equal(registration.user_id, alice.user.id);
  assert.equal(registration.status, 'active');
  assert.equal(await seats(), 0);
  assert.equal((await join(alice, 409)).data.error, 'Already registered.');
  await join(bob, 409);
  await cancel(bob, 404);
  assert.deepEqual((await request('GET', '/registrations/me', 200, { session: bob })).data.registrations, []);
  const mine = await request('GET', '/registrations/me', 200, { session: alice });
  assert.equal(mine.data.registrations[0].id, registration.id);
  assert.equal(mine.data.registrations[0].title, row.title);
  const cancelled = await cancel(alice, 200);
  assert.ok(cancelled.data.registration.cancelled_at);
  await cancel(alice, 409);
  assert.equal(await seats(), 1);
  const again = (await join(alice, 201)).data.registration;
  assert.equal(again.id, registration.id);
  assert.equal(again.cancelled_at, null);
  assert.equal(await seats(), 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registrations').get().n, 1);
});

test('simultaneous requests compete for one seat and cannot reduce capacity below attendance', async t => {
  const { request, admin, participant, event } = await serve(t);
  const session = await admin();
  const students = await Promise.all([participant(), participant(), participant()]);
  const row = await event(session, { capacity: 2 });
  const path = '/events/' + row.id;
  const join = student => request('POST', path + '/register', null, { session: student });
  assert.equal((await join(students[0])).status, 201);
  const results = await Promise.all(students.slice(1).map(join));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  await request('PATCH', '/admin' + path, 409, { session, body: { capacity: 1 } });
  const { data } = await request('GET', '/events', 200);
  assert.equal(data.events[0].capacity, 2);
  assert.equal(data.events[0].active_registrations, 2);
  assert.equal(data.events[0].remaining_seats, 0);
  const roster = await request('GET', '/admin' + path + '/registrations', 200, { session });
  assert.equal(roster.data.registrations.length, 2);
  assert.equal(roster.data.registrations[0].email, students[0].user.email);
  assert.ok(!JSON.stringify(roster.data).includes('password'));
});

test('event cancellation preserves history and blocks new and expired registrations', async t => {
  const { request, admin, participant, event } = await serve(t);
  const session = await admin();
  const student = await participant();
  const other = await participant();
  const past = await event(session, {
    starts_at: '2020-01-01T09:00Z', ends_at: '2020-01-01T10:00Z',
  });
  await request('POST', '/events/' + past.id + '/register', 409, { session: student });
  const row = await event(session);
  const path = '/events/' + row.id;
  const first = await request('POST', path + '/register', 201, { session: other });
  const earlier = await request('DELETE', '/registrations/' + first.data.registration.id, 200, { session: other });
  await request('POST', path + '/register', 201, { session: student });
  const { data } = await request('PATCH', '/admin' + path + '/cancel', 200, { session });
  assert.equal(data.event.status, 'cancelled');
  assert.equal(data.event.active_registrations, 0);
  await request('PATCH', '/admin' + path + '/cancel', 409, { session });
  await request('PATCH', '/admin' + path, 409, { session, body: { capacity: 10 } });
  await request('POST', path + '/register', 409, { session: student });
  const mine = await request('GET', '/registrations/me', 200, { session: student });
  assert.equal(mine.data.registrations[0].event_status, 'cancelled');
  assert.equal(mine.data.registrations[0].status, 'cancelled');
  const roster = await request('GET', '/admin' + path + '/registrations', 200, { session });
  assert.equal(roster.data.registrations.length, 2);
  assert.equal(roster.data.registrations[0].cancelled_at, earlier.data.registration.cancelled_at);
  const stats = await request('GET', '/admin/stats', 200, { session });
  assert.deepEqual(stats.data.stats, {
    participants: 2, total_events: 2, cancelled_events: 1, active_registrations: 0, cancelled_registrations: 2,
  });
});
