const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest, forbidden, notFound, wrap } = require('../middleware/error');
const { getVisibleRow } = require('../services/scope');
const { saveDataUrl, removeStored, imageUrl } = require('../services/uploads');
const sse = require('../services/sse');

// Mounted at /api/candidates
const router = express.Router();
router.use(requireAuth);

function isHttpUrl(s) {
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function shapeProject(p) {
  return {
    id: p.id,
    candidateId: p.candidate_id,
    title: p.title,
    description: p.description,
    liveUrl: p.live_url,
    repoUrl: p.repo_url,
    image: imageUrl(p.image_path),
    createdAt: p.created_at,
  };
}

/** Candidates may only write to their own record. */
function ownCandidate(req) {
  const id = Number(req.params.id);
  if (!req.user.candidate_id || req.user.candidate_id !== id) throw forbidden('errors.ownDataOnly');
  return id;
}

router.get('/:id/projects', (req, res) => {
  const row = getVisibleRow(req.user, req.params.id);
  const projects = db.prepare('SELECT * FROM projects WHERE candidate_id = ? ORDER BY id DESC').all(row.id);
  res.json({ projects: projects.map(shapeProject) });
});

router.post('/:id/projects', requireRole(['candidate']), wrap(async (req, res) => {
  const id = ownCandidate(req);
  const b = req.body || {};
  const fields = {};
  const title = String(b.title || '').trim();
  if (title.length < 2) fields.title = 'validation.titleRequired';
  if (!isHttpUrl(b.liveUrl)) fields.liveUrl = 'validation.urlInvalid';
  if (!isHttpUrl(b.repoUrl)) fields.repoUrl = 'validation.urlInvalid';
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });
  const image = b.image ? saveDataUrl(b.image, 'img') : null;
  const info = db.prepare(
    `INSERT INTO projects (candidate_id, title, description, live_url, repo_url, image_path)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, title, String(b.description || '').slice(0, 2000), b.liveUrl || null, b.repoUrl || null, image);
  sse.broadcast((c) => c.role !== 'candidate', 'candidate:updated', { id, reason: 'project' });
  const p = db.prepare('SELECT * FROM projects WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ project: shapeProject(p) });
}));

router.delete('/:id/projects/:projectId', requireRole(['candidate']), (req, res) => {
  const id = ownCandidate(req);
  const p = db.prepare('SELECT * FROM projects WHERE id = ? AND candidate_id = ?').get(Number(req.params.projectId), id);
  if (!p) throw notFound('errors.notFound');
  db.prepare('DELETE FROM projects WHERE id = ?').run(p.id);
  removeStored(p.image_path);
  sse.broadcast((c) => c.role !== 'candidate', 'candidate:updated', { id, reason: 'project' });
  res.json({ ok: true });
});

router.post('/:id/cv', requireRole(['candidate']), wrap(async (req, res) => {
  const id = ownCandidate(req);
  const path = saveDataUrl(req.body && req.body.file, 'cv');
  const old = db.prepare('SELECT cv_path FROM candidates WHERE id = ?').get(id).cv_path;
  db.prepare('UPDATE candidates SET cv_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(path, id);
  removeStored(old);
  sse.broadcast((c) => c.role !== 'candidate', 'candidate:updated', { id, reason: 'cv' });
  res.json({ ok: true, hasCv: true });
}));

module.exports = router;
