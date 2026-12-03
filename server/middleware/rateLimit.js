/**
 * Rate limits (express-rate-limit, in-memory store: one server process).
 * Every limit answers with the i18n error the client already translates.
 */
const { rateLimit } = require('express-rate-limit');

const ip = (req) => req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
const email = (req) => String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 254);

function limiter({ windowMs, limit, key }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: key,
    handler: (req, res) => res.status(429).json({ error: 'errors.tooManyRequests', params: {} }),
  });
}

module.exports = {
  // Everything under /api: generous ceiling per IP. SSE reconnects count, so keep it high.
  api: limiter({ windowMs: 60 * 1000, limit: 600, key: (r) => `api:${ip(r)}` }),
  // Login: per IP and email (stops password guessing on one account) ...
  login: [
    limiter({ windowMs: 15 * 60 * 1000, limit: 10, key: (r) => `login:${ip(r)}:${email(r)}` }),
    // ... and per IP overall (stops spraying many accounts).
    limiter({ windowMs: 15 * 60 * 1000, limit: 50, key: (r) => `loginip:${ip(r)}` }),
  ],
  register: limiter({ windowMs: 60 * 60 * 1000, limit: 10, key: (r) => `register:${ip(r)}` }),
  // Chat costs money per call: per signed-in user.
  chat: limiter({ windowMs: 5 * 60 * 1000, limit: 20, key: (r) => `chat:${r.user ? r.user.id : ip(r)}` }),
  // CV help and interview feedback: also paid AI calls when a provider is configured.
  ai: limiter({ windowMs: 5 * 60 * 1000, limit: 40, key: (r) => `ai:${r.user ? r.user.id : ip(r)}` }),
};
