/**
 * Who may see which candidate. Every candidate read goes through here, so the
 * recruiter rule ("Work Ready AND released, nobody else exists") lives in one
 * place.
 */
const { db } = require('../db/db');
const { notFound } = require('../middleware/error');
const { daysSince } = require('./dates');
const { imageUrl } = require('./uploads');

const BASE_SELECT = `
  SELECT c.*, u.name, u.email, u.avatar_path, u.birthday, u.stream AS user_stream
  FROM candidates c JOIN users u ON u.id = c.user_id`;

/** SQL fragment + params restricting candidates to what this user may see. */
function scopeClause(user) {
  switch (user.role) {
    case 'tdc':
      return { where: '1 = 1', params: [] };
    case 'tech_team':
      return { where: '1 = 1', params: [] }; // Tech Team scores every stream
    case 'recruiter':
      return { where: "c.current_stage = 'Work Ready' AND c.released_to_recruiter = 1", params: [] };
    case 'candidate':
      return { where: 'c.user_id = ?', params: [user.id] };
    default:
      return { where: '0 = 1', params: [] };
  }
}

function shape(row, user) {
  if (!row) return null;
  let tags = [];
  try { tags = JSON.parse(row.skills_gap_tags || '[]'); } catch { tags = []; }
  const base = {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    avatar: imageUrl(row.avatar_path),
    stream: row.stream,
    stage: row.current_stage,
    releasedToRecruiter: !!row.released_to_recruiter,
    releasedAt: row.released_at,
    stageChangedAt: row.stage_changed_at,
    daysInStage: daysSince(row.stage_changed_at),
    hasCv: !!row.cv_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  // Skills-gap notes are internal to TDC (and the candidate themselves).
  if (user.role === 'tdc' || (user.role === 'candidate' && row.user_id === user.id)) {
    base.skillsGapNotes = row.skills_gap_notes || '';
    base.skillsGapTags = tags;
  }
  if (user.role === 'tdc') base.releasedBy = row.released_by;
  return base;
}

function listCandidates(user, extraWhere = '', extraParams = []) {
  const { where, params } = scopeClause(user);
  const sql = `${BASE_SELECT} WHERE ${where} ${extraWhere} ORDER BY u.name COLLATE NOCASE`;
  return db.prepare(sql).all(...params, ...extraParams).map((r) => shape(r, user));
}

/** Returns the raw row if visible, otherwise throws 404 (never 403: unreleased candidates "do not exist"). */
function getVisibleRow(user, candidateId) {
  const { where, params } = scopeClause(user);
  const row = db.prepare(`${BASE_SELECT} WHERE c.id = ? AND ${where}`).get(Number(candidateId), ...params);
  if (!row) throw notFound('errors.candidateNotFound');
  return row;
}

function getVisible(user, candidateId) {
  return shape(getVisibleRow(user, candidateId), user);
}

module.exports = { scopeClause, listCandidates, getVisible, getVisibleRow, shape };
