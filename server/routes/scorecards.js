const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest, notFound, wrap } = require('../middleware/error');
const { getVisibleRow, scopeClause } = require('../services/scope');
const { notify, notifyMany } = require('../services/notifications');
const { isValidISODate } = require('../services/dates');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const CRITERIA = ['communication', 'technical', 'problemSolving', 'presentation', 'teamwork'];

const SELECT = `
  SELECT s.*, sub.name AS submitted_by_name, cu.name AS candidate_name, c.stream AS candidate_stream, c.user_id AS candidate_user_id
  FROM scorecards s
  JOIN users sub ON sub.id = s.submitted_by
  JOIN candidates c ON c.id = s.candidate_id
  JOIN users cu ON cu.id = c.user_id`;

function shape(s) {
  let scores = {};
  try { scores = JSON.parse(s.scores_json); } catch { scores = {}; }
  const vals = Object.values(scores).filter((v) => typeof v === 'number');
  return {
    id: s.id,
    candidateId: s.candidate_id,
    candidateName: s.candidate_name,
    stream: s.candidate_stream,
    submittedBy: s.submitted_by_name,
    presentationDate: s.presentation_date,
    scores,
    average: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
    notes: s.notes,
    tdcFeedback: s.tdc_feedback,
    sharedWithRecruiter: !!s.shared_with_recruiter,
    createdAt: s.created_at,
  };
}

function pushUpdate(row) {
  const payload = { id: row.id, candidateId: row.candidate_id };
  sse.sendToRole('tdc', 'scorecard:updated', payload);
  sse.sendToUser(row.candidate_user_id, 'scorecard:updated', payload);
  sse.sendToRole('tech_team', 'scorecard:updated', payload);
}

// POST /api/scorecards — Tech Team only
router.post('/', requireRole(['tech_team']), wrap(async (req, res) => {
  const b = req.body || {};
  const cand = getVisibleRow(req.user, b.candidateId); // 404 unless in their stream
  const fields = {};
  if (!isValidISODate(b.presentationDate)) fields.presentationDate = 'validation.dateInvalid';
  const scores = {};
  for (const k of CRITERIA) {
    const v = Number(b.scores && b.scores[k]);
    if (!Number.isInteger(v) || v < 1 || v > 5) fields[`score_${k}`] = 'validation.scoreRange';
    else scores[k] = v;
  }
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });

  const info = db.prepare(
    `INSERT INTO scorecards (candidate_id, submitted_by, presentation_date, scores_json, notes)
     VALUES (?, ?, ?, ?, ?)`
  ).run(cand.id, req.user.id, b.presentationDate, JSON.stringify(scores), String(b.notes || '').slice(0, 4000));
  const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(info.lastInsertRowid);

  notify(cand.user_id, {
    type: 'scorecard',
    key: 'notifications.scorecardNew',
    params: { by: req.user.name },
    link: '/dashboard',
  });
  const tdcs = db.prepare("SELECT id FROM users WHERE role = 'tdc'").all().map((r) => r.id);
  notifyMany(tdcs, {
    type: 'scorecard',
    key: 'notifications.scorecardForTdc',
    params: { name: cand.name, by: req.user.name },
    link: `/candidates/${cand.id}`,
  });
  pushUpdate(row);
  res.status(201).json({ scorecard: shape(row) });
}));

// GET /api/scorecards?candidateId=&from=&to=&pending=1
router.get('/', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.candidateId) {
    const cand = getVisibleRow(req.user, req.query.candidateId);
    where.push('s.candidate_id = ?');
    params.push(cand.id);
  } else {
    const scope = scopeClause(req.user);
    where.push(scope.where);
    params.push(...scope.params);
  }
  // Recruiters only ever see what the TDC chose to share.
  if (req.user.role === 'recruiter') where.push('s.shared_with_recruiter = 1');
  if (req.query.from && isValidISODate(req.query.from)) { where.push('s.presentation_date >= ?'); params.push(req.query.from); }
  if (req.query.to && isValidISODate(req.query.to)) { where.push('s.presentation_date <= ?'); params.push(req.query.to); }
  if (req.query.pending === '1' && req.user.role === 'tdc') where.push("(s.tdc_feedback IS NULL OR s.tdc_feedback = '')");
  if (req.query.mine === '1' && req.user.role === 'tech_team') { where.push('s.submitted_by = ?'); params.push(req.user.id); }

  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY s.presentation_date DESC, s.id DESC LIMIT 200`).all(...params);
  res.json({ scorecards: rows.map(shape), criteria: CRITERIA });
});

// PATCH /api/scorecards/:id/feedback — TDC only
router.patch('/:id/feedback', requireRole(['tdc']), (req, res) => {
  const feedback = String((req.body && req.body.feedback) || '').trim();
  if (feedback.length < 3) throw badRequest('errors.validation', { fields: { feedback: 'validation.feedbackRequired' } });
  const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(Number(req.params.id));
  if (!row) throw notFound('errors.notFound');
  db.prepare('UPDATE scorecards SET tdc_feedback = ? WHERE id = ?').run(feedback.slice(0, 4000), row.id);
  notify(row.candidate_user_id, {
    type: 'scorecard_feedback',
    key: 'notifications.feedbackNew',
    params: { date: row.presentation_date },
    link: '/dashboard',
  });
  notify(row.submitted_by, {
    type: 'scorecard_feedback',
    key: 'notifications.feedbackForTech',
    params: { name: row.candidate_name },
    link: `/candidates/${row.candidate_id}`,
  });
  pushUpdate(row);
  res.json({ scorecard: shape(db.prepare(`${SELECT} WHERE s.id = ?`).get(row.id)) });
});

// PATCH /api/scorecards/:id/share — TDC only
router.patch('/:id/share', requireRole(['tdc']), (req, res) => {
  const shared = !!(req.body && req.body.shared);
  const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(Number(req.params.id));
  if (!row) throw notFound('errors.notFound');
  db.prepare('UPDATE scorecards SET shared_with_recruiter = ? WHERE id = ?').run(shared ? 1 : 0, row.id);
  pushUpdate(row);
  sse.sendToRole('recruiter', 'candidate:updated', { id: row.candidate_id, reason: 'share' });
  res.json({ scorecard: shape(db.prepare(`${SELECT} WHERE s.id = ?`).get(row.id)) });
});

module.exports = router;
