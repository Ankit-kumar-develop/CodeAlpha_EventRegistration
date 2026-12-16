class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}

module.exports = { HttpError, check };
