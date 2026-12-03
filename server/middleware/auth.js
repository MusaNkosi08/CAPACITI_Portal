const jwt = require('jsonwebtoken');
const { db } = require('../db/db');
const { unauthorized } = require('./error');
const { jwtSecret, jwtExpiresIn, isProd } = require('../services/config');

const COOKIE_NAME = 'capaciti_token';

function signToken(user) {
  return jwt.sign({ sub: user.id, typ: 'session' }, jwtSecret, { expiresIn: jwtExpiresIn, algorithm: 'HS256' });
}

/** A one-minute ticket that only opens the live stream (EventSource can't send headers). */
function signStreamTicket(user) {
  return jwt.sign({ sub: user.id, typ: 'sse' }, jwtSecret, { expiresIn: '60s', algorithm: 'HS256' });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/', httpOnly: true, sameSite: 'lax', secure: isProd });
}

const loadUser = db.prepare(
  `SELECT u.id, u.name, u.email, u.role, u.stream, u.avatar_path, u.language, u.theme,
          u.birthday, u.tour_completed, u.notification_prefs, u.created_at,
          u.email_verified, u.approved,
          c.id AS candidate_id
   FROM users u LEFT JOIN candidates c ON c.user_id = u.id
   WHERE u.id = ?`
);

/**
 * Each browser tab keeps its own session token (sessionStorage) and sends it
 * as "Authorization: Bearer ...". There is no shared cookie, so four tabs in
 * one browser can be four different roles, and a new tab starts signed out.
 * Bearer headers are never sent automatically by the browser, which also
 * rules out cross-site request forgery.
 */
function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return { token: header.slice(7).trim(), via: 'header' };
  return { token: null, via: null };
}

function authenticate(token, allowedType) {
  const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  // Tokens from before typed tokens existed count as session tokens.
  if ((payload.typ || 'session') !== allowedType) throw new Error('wrong token type');
  return loadUser.get(payload.sub);
}

/**
 * Loads a fresh user row on every request, so role and approval are always
 * read from the database. Pending or declined accounts are rejected.
 */
function requireAuth(req, res, next) {
  const { token, via } = readToken(req);
  if (!token) return next(unauthorized());
  try {
    const user = authenticate(token, 'session');
    req.authVia = via;
    if (!user) return next(unauthorized());
    if (user.approved === 0) return next(unauthorized('errors.awaitingApproval'));
    if (user.approved < 0) return next(unauthorized('errors.accountDeclined'));
    req.user = user;
    next();
  } catch {
    next(unauthorized('errors.sessionExpired'));
  }
}

function publicUser(u) {
  let prefs;
  try { prefs = JSON.parse(u.notification_prefs || '{}'); } catch { prefs = {}; }
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    stream: u.stream,
    avatar: u.avatar_path,
    language: u.language,
    theme: u.theme,
    birthday: u.birthday,
    tourCompleted: !!u.tour_completed,
    notificationPrefs: prefs,
    candidateId: u.candidate_id || null,
    createdAt: u.created_at,
  };
}

/** For GET /api/stream only: accepts a one-minute stream ticket from the query string. */
function requireStreamTicket(req, res, next) {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  if (!ticket) return next(unauthorized());
  try {
    const user = authenticate(ticket, 'sse');
    if (!user || user.approved !== 1) return next(unauthorized());
    req.user = user;
    next();
  } catch {
    next(unauthorized('errors.sessionExpired'));
  }
}

module.exports = {
  requireAuth, requireStreamTicket, signToken, signStreamTicket, setAuthCookie, clearAuthCookie, publicUser, loadUser, COOKIE_NAME,
};
