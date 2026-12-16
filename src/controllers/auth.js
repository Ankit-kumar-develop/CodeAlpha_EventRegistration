const accounts = require('../services/accounts');
const sessions = require('../services/sessions');
const { cookieName, cookieOptions } = require('../middleware/security');

async function register(req, res) {
  const user = await accounts.createParticipant(req.app.locals.db, req.body);
  res.status(201).json({ user });
}

async function login(req, res) {
  const { db, config } = req.app.locals;
  const user = await accounts.authenticate(db, req.body);
  const token = sessions.startSession(db, user.id, req.sessionToken, config.sessionSeconds);
  res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: config.sessionSeconds * 1000 });
  res.json({ user, csrfToken: sessions.csrfToken(token) });
}

function me(req, res) {
  res.json({ user: req.user, csrfToken: sessions.csrfToken(req.sessionToken) });
}

function logout(req, res) {
  sessions.revoke(req.app.locals.db, req.sessionToken);
  res.clearCookie(cookieName, cookieOptions(req));
  res.status(204).end();
}

module.exports = { register, login, me, logout };
