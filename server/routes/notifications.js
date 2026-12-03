const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { notFound } = require('../middleware/error');
const { serialize } = require('../services/notifications');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id);
  const unread = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).n;
  res.json({ notifications: rows.map(serialize), unread });
});

// Must come before /:id/read so "all" is not treated as an id.
router.patch('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

router.patch('/:id/read', (req, res) => {
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.user.id);
  if (!info.changes) throw notFound('errors.notFound');
  res.json({ ok: true });
});

module.exports = router;
