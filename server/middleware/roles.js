const { forbidden } = require('./error');

const ROLES = ['candidate', 'tech_team', 'tdc', 'recruiter'];
// Only candidates belong to a stream. Tech Team and TDC work across all of them.
const STREAMS = ['Web Development', 'Software Engineering', 'IT Support', 'Data Analytics', 'Cloud Computing'];

/** requireRole(['tdc']) — use after requireAuth. */
function requireRole(allowed) {
  const set = new Set(allowed);
  return (req, res, next) => {
    if (!req.user || !set.has(req.user.role)) return next(forbidden('errors.roleForbidden'));
    next();
  };
}

module.exports = { requireRole, ROLES, STREAMS };
