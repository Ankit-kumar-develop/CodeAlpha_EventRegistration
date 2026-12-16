const registrations = require('../services/registrations');

function register(req, res) {
  const registration = registrations.register(req.app.locals.db, req.user.id, req.id);
  res.status(201).json({ registration });
}

function mine(req, res) {
  res.json({ registrations: registrations.forUser(req.app.locals.db, req.user.id) });
}

function cancel(req, res) {
  res.json({ registration: registrations.cancel(req.app.locals.db, req.user.id, req.id) });
}

module.exports = { register, mine, cancel };
