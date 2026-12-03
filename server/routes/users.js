const express = require('express');
const { db } = require('../db/db');
const { requireAuth, loadUser } = require('../middleware/auth');
const { badRequest, notFound, wrap } = require('../middleware/error');
const { requireRole } = require('../middleware/roles');
const mailer = require('../services/mailer');
const sse = require('../services/sse');
const { isValidISODate, todayMonthDay } = require('../services/dates');
const { saveDataUrl, removeStored, imageUrl } = require('../services/uploads');
const { withUrls, LANGS } = require('./auth');
const { runBirthdayJob } = require('../cron/birthdays');

const router = express.Router();
router.use(requireAuth);

const PREF_KEYS = ['birthdays', 'feed', 'stage', 'interviews', 'scorecards'];

router.patch('/me', wrap(async (req, res) => {
  const b = req.body || {};
  const sets = [];
  const vals = [];
  const fields = {};

  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (name.length < 2 || name.length > 80) fields.name = 'validation.nameRequired';
    else { sets.push('name = ?'); vals.push(name); }
  }
  // The email decides the role, so it can't be changed by the user.
  if (b.email !== undefined && String(b.email).trim().toLowerCase() !== req.user.email) {
    throw badRequest('errors.emailLocked');
  }
  if (b.language !== undefined) {
    if (!LANGS.includes(b.language)) fields.language = 'validation.languageInvalid';
    else { sets.push('language = ?'); vals.push(b.language); }
  }
  if (b.theme !== undefined) {
    if (!['light', 'dark'].includes(b.theme)) fields.theme = 'validation.themeInvalid';
    else { sets.push('theme = ?'); vals.push(b.theme); }
  }
  if (b.tourCompleted !== undefined) {
    sets.push('tour_completed = ?'); vals.push(b.tourCompleted ? 1 : 0);
  }
  let birthdayChanged = false;
  if (b.birthday !== undefined) {
    if (b.birthday && !isValidISODate(b.birthday)) fields.birthday = 'validation.dateInvalid';
    else { sets.push('birthday = ?'); vals.push(b.birthday || null); birthdayChanged = true; }
  }
  if (b.notificationPrefs !== undefined) {
    if (typeof b.notificationPrefs !== 'object' || b.notificationPrefs === null) fields.notificationPrefs = 'validation.invalid';
    else {
      const prefs = {};
      for (const k of PREF_KEYS) prefs[k] = b.notificationPrefs[k] !== false;
      sets.push('notification_prefs = ?'); vals.push(JSON.stringify(prefs));
    }
  }
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });

  if (b.avatar !== undefined) {
    const old = db.prepare('SELECT avatar_path FROM users WHERE id = ?').get(req.user.id).avatar_path;
    if (b.avatar === null) {
      sets.push('avatar_path = NULL');
    } else {
      const p = saveDataUrl(b.avatar, 'img');
      sets.push('avatar_path = ?'); vals.push(p);
    }
    removeStored(old);
  }

  if (sets.length) {
    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...vals, req.user.id);
  }
  if (birthdayChanged && b.birthday) runBirthdayJob([req.user.id]);
  // Name and picture show up on other people's screens (lists, feed, pipeline).
  if (b.name !== undefined || b.avatar !== undefined) {
    sse.broadcast((c) => c.userId !== req.user.id, 'user:updated', { id: req.user.id, candidateId: req.user.candidate_id || null });
  }
  res.json({ user: withUrls(loadUser.get(req.user.id)) });
}));

/** Birthdays today. Candidates only see people in their own stream. */
router.get('/birthdays/today', (req, res) => {
  const md = todayMonthDay();
  let rows;
  if (req.user.role === 'candidate') {
    rows = db.prepare(
      `SELECT id, name, avatar_path, stream, role FROM users
       WHERE substr(birthday, 6, 5) = ? AND stream = ?`
    ).all(md, req.user.stream || '');
  } else {
    rows = db.prepare(
      `SELECT id, name, avatar_path, stream, role FROM users WHERE substr(birthday, 6, 5) = ?`
    ).all(md);
  }
  res.json({
    birthdays: rows.map((r) => ({
      id: r.id,
      name: r.name,
      avatar: imageUrl(r.avatar_path),
      stream: r.stream,
      role: r.role,
      isSelf: r.id === req.user.id,
    })),
  });
});

// ---- Recruiter approval (TDC only) ----
router.get('/recruiters/pending', requireRole(['tdc']), (req, res) => {
  const rows = db.prepare(
    `SELECT id, name, email, created_at FROM users
     WHERE role = 'recruiter' AND approved = 0 ORDER BY id`
  ).all();
  res.json({ recruiters: rows.map((r) => ({ id: r.id, name: r.name, email: r.email, createdAt: r.created_at })) });
});

function decide(approve) {
  return wrap(async (req, res) => {
    const u = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'recruiter'").get(Number(req.params.id));
    if (!u) throw notFound('errors.notFound');
    db.prepare('UPDATE users SET approved = ? WHERE id = ?').run(approve ? 1 : -1, u.id);
    if (approve) await mailer.send('approved', { to: u.email, name: u.name, language: u.language, link: mailer.links.login() });
    sse.sendToRole('tdc', 'recruiters:pending', { id: u.id });
    res.json({ ok: true, id: u.id, name: u.name, approved: approve });
  });
}
router.post('/:id/approve', requireRole(['tdc']), decide(true));
router.post('/:id/decline', requireRole(['tdc']), decide(false));

module.exports = router;
