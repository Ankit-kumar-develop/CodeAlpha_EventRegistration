const { transaction } = require('../config/database');
const { credentials } = require('../utils/validation');
const { hashPassword, verifyPassword } = require('../utils/passwords');
const { check } = require('../utils/errors');

async function createAccount(db, body, role) {
  const { name, email, password } = credentials(body, true);
  const hash = await hashPassword(password);
  return transaction(db, () => {
    if (role === 'admin') {
      check(!db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get(),
        409, 'An administrator already exists.');
    }
    const user = db.prepare(`
      INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
      RETURNING id, name, email, role, created_at
    `).get(name, email, hash, role);
    check(user, 409, 'Email is already registered.');
    return user;
  });
}

async function authenticate(db, body) {
  const { email, password } = credentials(body);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const valid = await verifyPassword(password, user?.password_hash);
  check(valid, 401, 'Invalid email or password.');
  const { id, name, role, created_at } = user;
  return { id, name, email, role, created_at };
}

module.exports = {
  createParticipant: (db, body) => createAccount(db, body, 'participant'),
  createFirstAdmin: (db, body) => createAccount(db, body, 'admin'),
  authenticate,
};
