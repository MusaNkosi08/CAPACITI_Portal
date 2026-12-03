const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db, tx } = require('../db/db');
const { requireAuth, signToken, clearAuthCookie, publicUser, loadUser } = require('../middleware/auth');
const { STREAMS } = require('../middleware/roles');
const { badRequest, conflict, unauthorized, wrap } = require('../middleware/error');
const limits = require('../middleware/rateLimit');
const { isValidISODate } = require('../services/dates');
const { imageUrl } = require('../services/uploads');
const { roleFromEmail } = require('../services/emailRoles');
const { notify } = require('../services/notifications');
const sse = require('../services/sse');
const config = require('../services/config');
const { runBirthdayJob } = require('../cron/birthdays');

const router = express.Router();
const LANGS = ['en', 'zu', 'xh', 'af', 'nso'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_COST = 12;
// Compared against when an email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), BCRYPT_COST);

function withUrls(u) {
  const p = publicUser(u);
  p.avatar = imageUrl(p.avatar);
  return p;
}

function validateRegister(body) {
  const fields = {};
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 80) fields.name = 'validation.nameRequired';
  const parsed = roleFromEmail(body.email);
  if (parsed.error) fields.email = parsed.error;
  const pw = String(body.password || '');
  if (pw.length < 10 || pw.length > 128 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) fields.password = 'validation.passwordWeak';
  const role = parsed.role;
  // Only candidates belong to a stream.
  if (role === 'candidate' && !STREAMS.includes(body.stream)) fields.stream = 'validation.streamRequired';
  if (body.birthday && !isValidISODate(body.birthday)) fields.birthday = 'validation.dateInvalid';
  return { fields, name, role, email: parsed.email };
}

/** Tell every TDC that a recruiter is waiting (only when RECRUITER_APPROVAL is on). */
function announcePendingRecruiter(user) {
  const tdcs = db.prepare("SELECT id FROM users WHERE role = 'tdc'").all();
  for (const t of tdcs) {
    notify(t.id, {
      type: 'recruiter_pending',
      key: 'notifications.recruiterPending',
      params: { name: user.name, email: user.email },
      link: '/dashboard',
    });
  }
  sse.sendToRole('tdc', 'recruiters:pending', { id: user.id });
}

/**
 * POST /api/auth/register
 * The role is read from the email address; anything sent as "role" is ignored.
 * The new user is signed in straight away and lands on their role's dashboard.
 */
router.post('/register', limits.register, wrap(async (req, res) => {
  const body = req.body || {};
  const { fields, name, role, email } = validateRegister(body);
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw conflict('errors.validation', { fields: { email: 'validation.emailTaken' } });
  }

  const stream = role === 'candidate' ? body.stream : null;
  const language = LANGS.includes(body.language) ? body.language : 'en';
  const theme = body.theme === 'dark' ? 'dark' : 'light';
  const approved = role === 'recruiter' && config.recruiterApproval ? 0 : 1;
  const hash = await bcrypt.hash(String(body.password), BCRYPT_COST);

  const userId = tx(() => {
    const info = db.prepare(
      `INSERT INTO users (name, email, password_hash, role, stream, language, theme, birthday, email_verified, approved)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(name, email, hash, role, stream, language, theme, body.birthday || null, approved);
    if (role === 'candidate') {
      db.prepare('INSERT INTO candidates (user_id, stream) VALUES (?, ?)').run(info.lastInsertRowid, stream);
    }
    return Number(info.lastInsertRowid);
  });

  const user = loadUser.get(userId);
  if (body.birthday) runBirthdayJob([userId]);
  // New candidates appear live on every staff pipeline.
  if (role === 'candidate') sse.broadcast((c) => c.role !== 'candidate', 'candidate:updated', { id: user.candidate_id, reason: 'registered' });
  if (!approved) {
    announcePendingRecruiter(user);
    return res.status(202).json({ awaitingApproval: true, email });
  }
  // The tab keeps this token in sessionStorage: one session per tab.
  res.status(201).json({ user: withUrls(user), token: signToken(user) });
}));

router.post('/login', limits.login, wrap(async (req, res) => {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  const password = String((req.body && req.body.password) || '');
  if (!email || !password) throw badRequest('errors.loginMissing');
  if (password.length > 128) throw unauthorized('errors.badCredentials');
  const row = db.prepare('SELECT id, password_hash, approved FROM users WHERE email = ?').get(email);
  const ok = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) throw unauthorized('errors.badCredentials');
  if (row.approved === 0) throw unauthorized('errors.awaitingApproval');
  if (row.approved < 0) throw unauthorized('errors.accountDeclined');
  // The stored role came from the address at sign-up, so this opens that role's dashboard.
  const user = loadUser.get(row.id);
  res.json({ user: withUrls(user), token: signToken(user) });
}));

// Signing out forgets the tab's token on the client. The cookie clear tidies up
// sessions left over from older versions, which used a shared cookie.
router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: withUrls(req.user) });
});

module.exports = router;
module.exports.withUrls = withUrls;
module.exports.LANGS = LANGS;
module.exports.EMAIL_RE = EMAIL_RE;
