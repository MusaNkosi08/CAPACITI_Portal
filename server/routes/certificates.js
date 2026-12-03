const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole, STREAMS } = require('../middleware/roles');
const { badRequest, notFound } = require('../middleware/error');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const shape = (c) => ({
  id: c.id,
  stream: c.stream,
  name: c.name,
  issuer: c.issuer,
  mandatory: !!c.mandatory,
  createdAt: c.created_at,
});

function validate(b, user) {
  const fields = {};
  const name = String(b.name || '').trim();
  if (name.length < 2) fields.name = 'validation.nameRequired';
  const stream = b.stream;
  if (!STREAMS.includes(stream)) fields.stream = 'validation.streamRequired';
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });
  return { name: name.slice(0, 120), stream, issuer: String(b.issuer || '').trim().slice(0, 120) || null, mandatory: b.mandatory === false ? 0 : 1 };
}

// GET /api/certificates?stream=
router.get('/', (req, res) => {
  let stream = req.query.stream;
  if (req.user.role === 'candidate') stream = req.user.stream; // candidates: own stream only
  const rows = stream
    ? db.prepare('SELECT * FROM certificates WHERE stream = ? ORDER BY mandatory DESC, name').all(stream)
    : db.prepare('SELECT * FROM certificates ORDER BY stream, mandatory DESC, name').all();
  res.json({ certificates: rows.map(shape) });
});

// POST /api/certificates — Tech Team only, any stream
router.post('/', requireRole(['tech_team']), (req, res) => {
  const v = validate(req.body || {}, req.user);
  const info = db.prepare('INSERT INTO certificates (stream, name, issuer, mandatory) VALUES (?, ?, ?, ?)')
    .run(v.stream, v.name, v.issuer, v.mandatory);
  sse.broadcast((c) => c.stream === v.stream || c.role !== 'candidate', 'certificates:updated', { stream: v.stream });
  res.status(201).json({ certificate: shape(db.prepare('SELECT * FROM certificates WHERE id = ?').get(info.lastInsertRowid)) });
});

// PATCH /api/certificates/:id — Tech Team only
router.patch('/:id', requireRole(['tech_team']), (req, res) => {
  const existing = db.prepare('SELECT * FROM certificates WHERE id = ?').get(Number(req.params.id));
  if (!existing) throw notFound('errors.notFound');
  const v = validate({ ...shape(existing), ...req.body }, req.user);
  db.prepare('UPDATE certificates SET stream = ?, name = ?, issuer = ?, mandatory = ? WHERE id = ?').run(v.stream, v.name, v.issuer, v.mandatory, existing.id);
  sse.broadcast((c) => c.stream === v.stream || c.role !== 'candidate', 'certificates:updated', { stream: v.stream });
  res.json({ certificate: shape(db.prepare('SELECT * FROM certificates WHERE id = ?').get(existing.id)) });
});

// DELETE /api/certificates/:id — Tech Team only
router.delete('/:id', requireRole(['tech_team']), (req, res) => {
  const existing = db.prepare('SELECT * FROM certificates WHERE id = ?').get(Number(req.params.id));
  if (!existing) throw notFound('errors.notFound');
  db.prepare('DELETE FROM certificates WHERE id = ?').run(existing.id);
  sse.broadcast((c) => c.stream === existing.stream || c.role !== 'candidate', 'certificates:updated', { stream: existing.stream });
  res.json({ ok: true });
});

module.exports = router;
