const express = require('express');
const fs = require('fs');
const { db, tx } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest, notFound, forbidden, wrap } = require('../middleware/error');
const { listCandidates, getVisible, getVisibleRow } = require('../services/scope');
const { STAGES, validateTransition, writeAudit, listAudit } = require('../services/audit');
const { notify } = require('../services/notifications');
const { absolute } = require('../services/uploads');
const sse = require('../services/sse');
const { demoMode } = require('../services/config');

const router = express.Router();
router.use(requireAuth);

/** Tell every connected client a candidate changed; each refetches within its own scope. */
function announceCandidate(candidateId, reason) {
  sse.broadcast(() => true, 'candidate:updated', { id: candidateId, reason });
}

// GET /api/candidates — role-scoped list
router.get('/', (req, res) => {
  const extra = [];
  const params = [];
  if (req.query.stage && STAGES.includes(req.query.stage)) {
    extra.push('AND c.current_stage = ?');
    params.push(req.query.stage);
  }
  const candidates = listCandidates(req.user, extra.join(' '), params);
  if (req.user.role === 'tech_team' || req.user.role === 'tdc') {
    const last = db.prepare('SELECT MAX(created_at) AS at, COUNT(*) AS n FROM scorecards WHERE candidate_id = ?');
    for (const c of candidates) {
      const r = last.get(c.id);
      c.lastScorecardAt = r.at;
      c.scorecardCount = r.n;
    }
  }
  res.json({ candidates });
});

// GET /api/candidates/work-ready — Recruiter only. Both conditions, explicitly.
router.get('/work-ready', requireRole(['recruiter']), (req, res) => {
  const candidates = listCandidates(
    req.user,
    "AND c.current_stage = 'Work Ready' AND c.released_to_recruiter = 1"
  );
  const counts = db.prepare(
    'SELECT COUNT(*) AS projects FROM projects WHERE candidate_id = ?'
  );
  for (const c of candidates) c.projectCount = counts.get(c.id).projects;
  res.json({ candidates });
});

// GET /api/candidates/activity — TDC cross-role activity feed
router.get('/activity', requireRole(['tdc']), (req, res) => {
  const limit = 40;
  const items = db.prepare(
    `SELECT * FROM (
       SELECT 'stage' AS type, a.timestamp AS at, actor.name AS actor, cu.name AS candidate, c.id AS candidate_id,
              a.from_stage AS a, a.to_stage AS b, a.reason AS extra
         FROM audit_log a JOIN users actor ON actor.id = a.changed_by
         JOIN candidates c ON c.id = a.candidate_id JOIN users cu ON cu.id = c.user_id
       UNION ALL
       SELECT 'scorecard', s.created_at, actor.name, cu.name, c.id, s.presentation_date, NULL, NULL
         FROM scorecards s JOIN users actor ON actor.id = s.submitted_by
         JOIN candidates c ON c.id = s.candidate_id JOIN users cu ON cu.id = c.user_id
       UNION ALL
       SELECT 'interview', i.created_at, actor.name, cu.name, c.id, i.scheduled_at, i.status, i.location
         FROM interviews i JOIN users actor ON actor.id = i.recruiter_id
         JOIN candidates c ON c.id = i.candidate_id JOIN users cu ON cu.id = c.user_id
       UNION ALL
       SELECT 'release', c.released_at, actor.name, cu.name, c.id, NULL, NULL, NULL
         FROM candidates c JOIN users cu ON cu.id = c.user_id JOIN users actor ON actor.id = c.released_by
         WHERE c.released_to_recruiter = 1
     ) ORDER BY at DESC LIMIT ?`
  ).all(limit);
  res.json({
    activity: items.map((r, i) => ({
      id: `${r.type}-${r.candidate_id}-${i}`,
      type: r.type,
      at: r.at,
      actor: r.actor,
      candidate: r.candidate,
      candidateId: r.candidate_id,
      a: r.a,
      b: r.b,
      extra: r.extra,
    })),
  });
});

// GET /api/candidates/:id
router.get('/:id', (req, res) => {
  res.json({ candidate: getVisible(req.user, req.params.id) });
});

// GET /api/candidates/:id/cv — access-checked PDF download
router.get('/:id/cv', (req, res, next) => {
  try {
    const row = getVisibleRow(req.user, req.params.id);
    if (!row.cv_path) throw notFound('errors.cvMissing');
    const file = absolute(row.cv_path);
    if (!fs.existsSync(file)) throw notFound('errors.cvMissing');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="cv-${row.id}.pdf"`);
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    next(e);
  }
});

// GET /api/candidates/:id/audit — TDC, or the candidate themselves
router.get('/:id/audit', (req, res) => {
  const row = getVisibleRow(req.user, req.params.id);
  const own = req.user.role === 'candidate' && row.user_id === req.user.id;
  if (req.user.role !== 'tdc' && !own) throw forbidden('errors.roleForbidden');
  res.json({
    audit: listAudit.all(row.id).map((a) => ({
      id: a.id,
      from: a.from_stage,
      to: a.to_stage,
      changedBy: a.changed_by_name,
      reason: a.reason,
      at: a.timestamp,
    })),
  });
});

/**
 * PATCH /api/candidates/:id/status — the only way the status bar moves.
 * One transaction: validate -> update -> insert audit -> commit.
 * Anything invalid throws and nothing is written.
 */
router.patch('/:id/status', requireRole(['tdc']), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const to = req.body && req.body.to;
  const reason = req.body && typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  const result = tx(() => {
    const row = db.prepare('SELECT * FROM candidates WHERE id = ?').get(id);
    if (!row) throw notFound('errors.candidateNotFound');
    const from = row.current_stage;
    // Demo control "Try skip" (DEMO_MODE only): for a non-adjacent move, skip the API check on
    // purpose so the SQLite trigger is what rejects it. Adjacent moves are
    // always validated normally, so this flag can never loosen a rule.
    const gap = Math.abs(STAGES.indexOf(to) - STAGES.indexOf(from));
    const dbOnly = demoMode && req.body && req.body.demoDbCheck === true && STAGES.includes(to) && (gap > 1 || from === 'Completed');
    if (!dbOnly) validateTransition({ from, to, reason, role: req.user.role });

    // Moving back out of Work Ready withdraws the recruiter release.
    const withdraw = from === 'Work Ready' && to === 'In Training';
    try {
      db.prepare(
        `UPDATE candidates
           SET current_stage = ?, stage_changed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
               ${withdraw ? ', released_to_recruiter = 0, released_by = NULL, released_at = NULL' : ''}
         WHERE id = ?`
      ).run(to, id);
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_TRIGGER') throw badRequest('errors.dbRejectedTransition', { from, to });
      throw e;
    }
    writeAudit({ candidateId: id, from, to, changedBy: req.user.id, reason });
    return { from, to, row };
  });

  notify(result.row.user_id, {
    type: 'stage_change',
    key: 'notifications.stageChanged',
    params: { from: result.from, to: result.to },
    link: '/dashboard',
  });
  if (result.row.released_by && result.row.released_by !== req.user.id) {
    const name = db.prepare('SELECT u.name FROM users u WHERE u.id = ?').get(result.row.user_id).name;
    notify(result.row.released_by, {
      type: 'stage_change',
      key: 'notifications.stageChangedTdc',
      params: { name, from: result.from, to: result.to },
      link: `/candidates/${id}`,
    });
  }
  announceCandidate(id, 'stage');
  res.json({ candidate: getVisible(req.user, id) });
}));

/**
 * POST /api/candidates/:id/release — the only route that sets released_to_recruiter.
 * Body: { sharedScorecardIds: number[] } — TDC picks what recruiters may see.
 */
router.post('/:id/release', requireRole(['tdc']), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const shared = Array.isArray(req.body && req.body.sharedScorecardIds)
    ? req.body.sharedScorecardIds.map(Number).filter(Number.isInteger)
    : [];

  const row = tx(() => {
    const c = db.prepare('SELECT * FROM candidates WHERE id = ?').get(id);
    if (!c) throw notFound('errors.candidateNotFound');
    if (c.current_stage !== 'Work Ready') throw badRequest('errors.releaseRequiresWorkReady');
    if (c.released_to_recruiter) throw badRequest('errors.alreadyReleased');
    db.prepare(
      `UPDATE candidates SET released_to_recruiter = 1, released_by = ?, released_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(req.user.id, id);
    db.prepare('UPDATE scorecards SET shared_with_recruiter = 0 WHERE candidate_id = ?').run(id);
    const share = db.prepare('UPDATE scorecards SET shared_with_recruiter = 1 WHERE id = ? AND candidate_id = ?');
    for (const sid of shared) share.run(sid, id);
    return c;
  });

  notify(row.user_id, {
    type: 'release',
    key: 'notifications.released',
    params: {},
    link: '/dashboard',
  });
  announceCandidate(id, 'release');
  res.json({ candidate: getVisible(req.user, id) });
}));

// PATCH /api/candidates/:id/skills-gap — TDC assessment (notes + tags)
router.patch('/:id/skills-gap', requireRole(['tdc']), (req, res) => {
  const id = Number(req.params.id);
  const notes = String((req.body && req.body.notes) || '').slice(0, 4000);
  const tagsIn = Array.isArray(req.body && req.body.tags) ? req.body.tags : [];
  const tags = [...new Set(tagsIn.map((t) => String(t).trim()).filter(Boolean).map((t) => t.slice(0, 40)))].slice(0, 20);
  const info = db.prepare(
    'UPDATE candidates SET skills_gap_notes = ?, skills_gap_tags = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).run(notes, JSON.stringify(tags), id);
  if (!info.changes) throw notFound('errors.candidateNotFound');
  sse.sendToRole('tdc', 'candidate:updated', { id, reason: 'skills' });
  res.json({ candidate: getVisible(req.user, id) });
});

module.exports = router;
module.exports.announceCandidate = announceCandidate;
