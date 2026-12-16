const path = require('node:path');

function integer(value, max, name) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1 || number > max) {
    throw new Error('Invalid ' + name);
  }
  return number;
}

function settings(env = process.env) {
  const secure = env.COOKIE_SECURE ?? 'false';
  if (!['true', 'false'].includes(secure)) throw new Error('Invalid COOKIE_SECURE');

  return {
    host: env.HOST || '127.0.0.1',
    port: integer(env.PORT ?? '3001', 65535, 'PORT'),
    databasePath: path.resolve(__dirname, '../..', env.DATABASE_PATH || 'data/eventflow.sqlite'),
    sessionSeconds: integer(env.SESSION_TTL_SECONDS ?? '28800', 2592000, 'SESSION_TTL_SECONDS'),
    secure: secure === 'true',
  };
}

module.exports = { settings };
