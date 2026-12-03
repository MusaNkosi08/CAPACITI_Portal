const { db } = require('../db/db');
const { badRequest } = require('../middleware/error');

const STAGES = ['Enrolled', 'In Training', 'Work Ready', 'Placed', 'Completed'];

/**
 * The placement state machine.
 *  - Forward: exactly one step.
 *  - Backward: exactly one step, TDC only, written reason (min 10 chars).
 *  - Completed is terminal.
 * Throws an AppError (400) with an i18n key on any violation.
 */
function validateTransition({ from, to, reason, role }) {
  if (role !== 'tdc') throw badRequest('errors.onlyTdcStage');
  if (!STAGES.includes(to)) throw badRequest('errors.unknownStage', { stage: to });
  const fromIdx = STAGES.indexOf(from);
  const toIdx = STAGES.indexOf(to);
  if (fromIdx === toIdx) throw badRequest('errors.sameStage', { stage: from });
  if (from === 'Completed') throw badRequest('errors.completedTerminal');

  const step = toIdx - fromIdx;
  if (step > 1) {
    throw badRequest('errors.cannotSkip', { from, to, next: STAGES[fromIdx + 1] });
  }
  if (step < -1) {
    throw badRequest('errors.cannotSkipBack', { from, to, prev: STAGES[fromIdx - 1] });
  }
  if (step === -1) {
    const r = (reason || '').trim();
    if (r.length < 10) throw badRequest('errors.reasonRequired', { min: 10 });
  }
  return { direction: step > 0 ? 'forward' : 'backward' };
}

const insertAudit = db.prepare(
  `INSERT INTO audit_log (candidate_id, from_stage, to_stage, changed_by, reason)
   VALUES (?, ?, ?, ?, ?)`
);

function writeAudit({ candidateId, from, to, changedBy, reason }) {
  return insertAudit.run(candidateId, from, to, changedBy, reason || null);
}

const listAudit = db.prepare(
  `SELECT a.*, u.name AS changed_by_name
   FROM audit_log a JOIN users u ON u.id = a.changed_by
   WHERE a.candidate_id = ? ORDER BY a.id DESC`
);

module.exports = { STAGES, validateTransition, writeAudit, listAudit };
