const { timingSafeEqual } = require('node:crypto');
const { check } = require('../utils/errors');
const { fields } = require('../utils/validation');
const sessions = require('../services/sessions');

const cookieName = 'eventflow_session';

function cookieOptions(req) {
  return {
    httpOnly: true, sameSite: 'strict', path: '/',
    secure: req.app.locals.config.secure || req.secure,
  };
}

function requestChecks(req, res, next) {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cross-Origin-Resource-Policy', 'same-origin');
  res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  res.set('Referrer-Policy', 'no-referrer');
  res.set('X-Frame-Options', 'DENY');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const read = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!read) {
    const scheme = cookieOptions(req).secure ? 'https' : 'http';
    const origin = req.get('origin');
    check(origin === undefined || origin === scheme + '://' + req.get('host'), 403, 'Invalid origin.');
    check(req.get('sec-fetch-site') !== 'cross-site', 403, 'Cross-site request rejected.');
  }
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
    check(!read, 400, 'Unexpected request body.');
    check(req.is('application/json'), 415, 'Expected application/json.');
  }
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='));
  const value = cookie?.slice(cookieName.length + 1);
  req.sessionToken = /^[a-f0-9]{64}$/.test(value) ? value : null;
  next();
}

function requireUser(req, res, next) {
  req.user = sessions.findUser(req.app.locals.db, req.sessionToken);
  check(req.user, 401, 'Sign in required.');
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    check(req.user.role === role, 403, 'Access denied.');
    next();
  };
}

function requireCsrf(req, res, next) {
  const expected = Buffer.from(sessions.csrfToken(req.sessionToken));
  const received = Buffer.from(req.get('x-csrf-token') || '');
  check(received.length === expected.length && timingSafeEqual(received, expected),
    403, 'Missing or invalid CSRF token.');
  next();
}

function noBody(req, res, next) {
  if (req.body !== undefined) fields(req.body, []);
  next();
}

function rateLimit(max, windowMs) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [ip, entry] of attempts) {
      if (entry.reset <= now) attempts.delete(ip);
      else break; // Fixed windows are inserted in expiration order.
    }
    const entry = attempts.get(req.ip) || { count: 0, reset: now + windowMs };
    if (entry.count >= max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    }
    entry.count++;
    attempts.set(req.ip, entry);
    next();
  };
}

module.exports = {
  cookieName, cookieOptions, requestChecks, requireUser, requireRole, requireCsrf, noBody, rateLimit,
};
