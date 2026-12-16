const { check } = require('./errors');

function fields(body, allowed) {
  check(body && typeof body === 'object' && !Array.isArray(body), 400, 'Expected a JSON object.');
  check(Object.keys(body).every(key => allowed.includes(key)), 400, 'Unexpected field.');
}

function text(value, name, max) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), 400, 'Invalid ' + name + '.');
  return value.trim();
}

function credentials(body, signup = false) {
  fields(body, signup ? ['name', 'email', 'password'] : ['email', 'password']);
  const email = text(body.email, 'email', 254).toLowerCase();
  check(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email), 400, 'Invalid email.');
  const { password } = body;
  check(typeof password === 'string' && password.length >= 12 && password.length <= 128 &&
    password.trim(), 400, 'Password must contain 12 to 128 characters and cannot be blank.');
  return { name: signup ? text(body.name, 'name', 100) : undefined, email, password };
}

function positiveInt(value, name, max = Number.MAX_SAFE_INTEGER) {
  check(typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number(value) <= max,
    400, 'Invalid ' + name + '.');
  return Number(value);
}

function eventQuery(query) {
  fields(query, ['search', 'category', 'page', 'limit', 'status']);
  const status = query.status ?? '';
  check(['', 'open', 'full', 'cancelled', 'ended'].includes(status), 400, 'Invalid event status.');
  const page = positiveInt(query.page ?? '1', 'page', 1000000);
  const limit = positiveInt(query.limit ?? '10', 'limit', 100);
  return {
    page, limit, status,
    search: query.search === undefined ? '' : text(query.search, 'search', 120),
    category: query.category === undefined ? '' : text(query.category, 'category', 60),
  };
}

function timestamp(value, name) {
  const format = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  check(typeof value === 'string' && format.test(value) && Number.isFinite(Date.parse(value)),
    400, 'Invalid ' + name + '. Include a time zone.');
  // Date.parse silently rolls dates such as February 30 into the next month.
  const date = value.slice(0, 10);
  const utc = new Date(value).toISOString();
  check(new Date(date).toISOString().startsWith(date) && utc.length === 24, 400, 'Invalid date.');
  return utc;
}

function eventInput(body, current) {
  fields(body, ['title', 'description', 'category', 'venue', 'starts_at', 'ends_at', 'capacity']);
  check(Object.keys(body).length > 0, 400, 'Provide at least one event field.');
  const event = { ...current, ...body };
  const starts_at = timestamp(event.starts_at, 'starts_at');
  const ends_at = timestamp(event.ends_at, 'ends_at');
  check(ends_at > starts_at, 400, 'Event must end after it starts.');
  check(Number.isSafeInteger(event.capacity) && event.capacity > 0, 400, 'Invalid capacity.');
  return {
    title: text(event.title, 'title', 160),
    description: text(event.description, 'description', 4000),
    category: text(event.category, 'category', 60),
    venue: text(event.venue, 'venue', 200),
    starts_at, ends_at, capacity: event.capacity,
  };
}

module.exports = { fields, credentials, positiveInt, eventQuery, eventInput };
