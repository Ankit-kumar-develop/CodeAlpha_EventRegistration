const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const version = 'scrypt-v1';

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64, options);
  return [version, salt, key.toString('hex')].join('$');
}

async function verifyPassword(password, stored) {
  // Do the same expensive work when the email is unknown.
  const [algorithm, salt, expected] = (stored || '').split('$');
  const key = await derive(password, salt || '0'.repeat(32), 64, options);
  return algorithm === version && timingSafeEqual(key, Buffer.from(expected, 'hex'));
}

module.exports = { hashPassword, verifyPassword };
