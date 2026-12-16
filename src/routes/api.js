const express = require('express');
const auth = require('../controllers/auth');
const events = require('../controllers/events');
const registrations = require('../controllers/registrations');
const { requireUser, requireRole, requireCsrf, noBody, rateLimit } = require('../middleware/security');
const { positiveInt, fields } = require('../utils/validation');

function apiRouter() {
  const api = express.Router();
  const participant = [requireUser, requireRole('participant')];

  api.use((req, res, next) => {
    if (req.method !== 'GET' || !/^\/events\/?$/i.test(req.path)) fields(req.query, []);
    next();
  });
  api.param('id', (req, res, next, id) => {
    req.id = positiveInt(id, 'id');
    next();
  });

  api.get('/health', (req, res) => {
    req.app.locals.db.prepare('SELECT 1').get();
    res.json({ status: 'ok' });
  });
  api.post('/auth/register', rateLimit(20, 15 * 60 * 1000), auth.register);
  api.post('/auth/login', rateLimit(10, 15 * 60 * 1000), auth.login);
  api.get('/auth/me', requireUser, auth.me);
  api.post('/auth/logout', requireUser, requireCsrf, noBody, auth.logout);

  api.get('/events', events.list);
  api.get('/events/:id', events.details);
  api.post('/events/:id/register', participant, requireCsrf, noBody, registrations.register);
  api.get('/registrations/me', participant, registrations.mine);
  api.delete('/registrations/:id', participant, requireCsrf, noBody, registrations.cancel);

  api.use('/admin', requireUser, requireRole('admin'));
  api.post('/admin/events', requireCsrf, events.create);
  api.patch('/admin/events/:id', requireCsrf, events.edit);
  api.patch('/admin/events/:id/cancel', requireCsrf, noBody, events.cancel);
  api.get('/admin/events/:id/registrations', events.roster);
  api.get('/admin/stats', events.stats);
  return api;
}

module.exports = { apiRouter };
