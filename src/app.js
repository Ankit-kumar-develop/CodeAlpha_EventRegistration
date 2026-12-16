const express = require('express');
const path = require('node:path');
const { apiRouter } = require('./routes/api');
const { requestChecks } = require('./middleware/security');
const { handleError } = require('./middleware/errors');

function createApp(db, { sessionSeconds = 28800, secure = false } = {}) {
  if (!db) throw new Error('A database connection is required.');
  const app = express();
  app.locals.db = db;
  app.locals.config = { sessionSeconds, secure };
  app.disable('x-powered-by');
  app.use(requestChecks);
  app.use(express.json({ limit: '16kb', inflate: false }));
  app.use('/api', apiRouter());
  app.use(express.static(path.join(__dirname, '..', 'public'), { redirect: false, dotfiles: 'ignore' }));
  app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use(handleError);
  return app;
}

module.exports = { createApp };
