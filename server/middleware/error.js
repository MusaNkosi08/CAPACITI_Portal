/**
 * Errors carry an i18n key (code) plus params, never English text.
 * The client translates them with $t(code, params).
 */
class AppError extends Error {
  constructor(status, code, params = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.params = params;
  }
}

const badRequest = (code, params) => new AppError(400, code, params);
const unauthorized = (code = 'errors.unauthorized') => new AppError(401, code);
const forbidden = (code = 'errors.forbidden') => new AppError(403, code);
const notFound = (code = 'errors.notFound') => new AppError(404, code);
const conflict = (code, params) => new AppError(409, code, params);

/** Wrap async handlers so thrown errors reach the error middleware. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'errors.notFound', params: {} });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.code, params: err.params });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'errors.fileTooLarge', params: {} });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'errors.badJson', params: {} });
  }
  // SQLite trigger guards surface here if a route ever skips validation.
  if (err && err.code === 'SQLITE_CONSTRAINT_TRIGGER') {
    const key = String(err.message).includes('release_requires_work_ready')
      ? 'errors.releaseRequiresWorkReady'
      : 'errors.dbRejectedTransition';
    return res.status(400).json({ error: key, params: {} });
  }
  console.error(err);
  res.status(500).json({ error: 'errors.server', params: {} });
}

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, wrap, notFoundHandler, errorHandler };
