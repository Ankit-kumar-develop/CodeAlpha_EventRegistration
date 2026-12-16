const { HttpError } = require('../utils/errors');

function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });

  if (error.status === 413) return res.status(413).json({ error: 'Request body too large.' });
  if (error.status === 415) return res.status(415).json({ error: 'Unsupported encoding.' });
  if (error.status === 400) return res.status(400).json({ error: 'Malformed request.' });
  if (error.errcode === 5) return res.status(503).json({ error: 'Database busy. Try again.' });

  console.error('Request failed', error.code || error.name);
  res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { handleError };
