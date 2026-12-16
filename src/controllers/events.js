const events = require('../services/events');
const registrations = require('../services/registrations');

function list(req, res) {
  res.json(events.listEvents(req.app.locals.db, req.query));
}

function details(req, res) {
  res.json({ event: events.getEvent(req.app.locals.db, req.id) });
}

function create(req, res) {
  const event = events.createEvent(req.app.locals.db, req.body, req.user.id);
  res.status(201).location('/api/events/' + event.id).json({ event });
}

function edit(req, res) {
  res.json({ event: events.editEvent(req.app.locals.db, req.id, req.body) });
}

function cancel(req, res) {
  res.json({ event: events.cancelEvent(req.app.locals.db, req.id) });
}

function roster(req, res) {
  res.json({ registrations: registrations.forEvent(req.app.locals.db, req.id) });
}

function stats(req, res) {
  const { db } = req.app.locals;
  res.json({ stats: events.stats(db), inventory: events.inventory(db) });
}

module.exports = { list, details, create, edit, cancel, roster, stats };
