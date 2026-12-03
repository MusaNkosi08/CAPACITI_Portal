const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest, notFound } = require('../middleware/error');
const { getVisibleRow } = require('../services/scope');
const { notify } = require('../services/notifications');
const { isValidDateTime } = require('../services/dates');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const STATUSES = ['scheduled', 'offer', 'onboarding', 'hired', 'declined'];

const SELECT = `
  SELECT i.*, r.name AS recruiter_name, cu.name AS candidate_name, c.user_id AS candidate_user_id,
         c.released_by AS released_by, c.stream AS stream
  FROM interviews i
  JOIN users r ON r.id = i.recruiter_id
  JOIN candidates c ON c.id = i.candidate_id
  JOIN users cu ON cu.id = c.user_id`;

const shape = (i) => ({
  id: i.id,
  candidateId: i.candidate_id,
  candidateName: i.candidate_name,
  stream: i.stream,
  recruiterId: i.recruiter_id,
  recruiterName: i.recruiter_name,
  scheduledAt: i.scheduled_at,
  location: i.location,
  notes: i.notes,
  status: i.status,
  createdAt: i.created_at,
});

/** The TDC(s) who should hear about this candidate: whoever released them, else every TDC. */
function tdcAudience(row) {
  if (row.released_by) return [row.released_by];
  return db.prepare("SELECT id FROM users WHERE role = 'tdc'").all().map((r) => r.id);
}

/**
 * POST /api/interviews — Recruiter only.
 * Handoff 2: one write, two live pushes (candidate + releasing TDC).
 */
router.post('/', requireRole(['recruiter']), (req, res) => {
  const b = req.body || {};
  const cand = getVisibleRow(req.user, b.candidateId); // only Work Ready + released exist for recruiters
  const fields = {};
  if (!isValidDateTime(b.scheduledAt)) fields.scheduledAt = 'validation.dateTimeInvalid';
  else if (new Date(b.scheduledAt).getTime() < Date.now() - 60000) fields.scheduledAt = 'validation.dateInPast';
  const location = String(b.location || '').trim();
  if (location.length < 2) fields.location = 'validation.locationRequired';
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });

  const info = db.prepare(
    'INSERT INTO interviews (candidate_id, recruiter_id, scheduled_at, location, notes) VALUES (?, ?, ?, ?, ?)'
  ).run(cand.id, req.user.id, b.scheduledAt, location.slice(0, 200), String(b.notes || '').slice(0, 2000));
  const row = db.prepare(`${SELECT} WHERE i.id = ?`).get(info.lastInsertRowid);
  const interview = shape(row);

  notify(cand.user_id, {
    type: 'interview',
    key: 'notifications.interviewCandidate',
    params: { company: req.user.name, at: b.scheduledAt },
    link: '/dashboard',
  });
  const tdcs = tdcAudience(row);
  for (const t of tdcs) {
    notify(t, {
      type: 'interview',
      key: 'notifications.interviewTdc',
      params: { name: cand.name, company: req.user.name, at: b.scheduledAt },
      link: `/candidates/${cand.id}`,
    });
  }
  sse.sendToUsers([cand.user_id, ...tdcs, req.user.id], 'interview:scheduled', interview);
  res.status(201).json({ interview });
});

// GET /api/interviews?candidateId=
router.get('/', requireRole(['candidate', 'tdc', 'recruiter']), (req, res) => {
  const where = [];
  const params = [];
  if (req.user.role === 'candidate') {
    where.push('c.user_id = ?');
    params.push(req.user.id);
  } else if (req.user.role === 'recruiter') {
    where.push('i.recruiter_id = ?');
    params.push(req.user.id);
  }
  if (req.query.candidateId) {
    where.push('i.candidate_id = ?');
    params.push(Number(req.query.candidateId));
  }
  if (req.query.upcoming === '1') where.push("i.scheduled_at >= datetime('now', '-1 day')");
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY i.scheduled_at ASC`;
  res.json({ interviews: db.prepare(sql).all(...params).map(shape) });
});

// PATCH /api/interviews/:id/status — Recruiter (own) moves Interview -> Offer -> Onboarding -> Hired
router.patch('/:id/status', requireRole(['recruiter']), (req, res) => {
  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) throw badRequest('errors.validation', { fields: { status: 'validation.invalid' } });
  const row = db.prepare(`${SELECT} WHERE i.id = ? AND i.recruiter_id = ?`).get(Number(req.params.id), req.user.id);
  if (!row) throw notFound('errors.notFound');
  db.prepare('UPDATE interviews SET status = ? WHERE id = ?').run(status, row.id);
  const updated = shape(db.prepare(`${SELECT} WHERE i.id = ?`).get(row.id));
  const tdcs = tdcAudience(row);
  notify(row.candidate_user_id, {
    type: 'offer_update',
    key: 'notifications.offerCandidate',
    params: { company: req.user.name, status },
    link: '/dashboard',
  });
  for (const t of tdcs) {
    notify(t, {
      type: 'offer_update',
      key: 'notifications.offerTdc',
      params: { name: row.candidate_name, company: req.user.name, status },
      link: `/candidates/${row.candidate_id}`,
    });
  }
  sse.sendToUsers([row.candidate_user_id, ...tdcs, req.user.id], 'interview:updated', updated);
  res.json({ interview: updated });
});

module.exports = router;
