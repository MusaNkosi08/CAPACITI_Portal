const express = require('express');
const { db, tx } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole, STREAMS } = require('../middleware/roles');
const { badRequest, notFound, wrap } = require('../middleware/error');
const { saveDataUrl, imageUrl } = require('../services/uploads');
const { notify } = require('../services/notifications');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const SELECT = `
  SELECT p.*, u.name AS author_name, u.role AS author_role, u.avatar_path AS author_avatar,
         EXISTS(SELECT 1 FROM feed_likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked
  FROM feed_posts p JOIN users u ON u.id = p.author_id`;

const shape = (p) => ({
  id: p.id,
  author: { name: p.author_name, role: p.author_role, avatar: imageUrl(p.author_avatar) },
  stream: p.stream,
  content: p.content,
  image: imageUrl(p.image_path),
  likes: p.likes,
  likedByMe: !!p.liked,
  createdAt: p.created_at,
});

/** Candidates see cohort-wide posts and their own stream's posts. Everyone else sees all. */
function canSee(user, post) {
  if (user.role !== 'candidate') return true;
  return !post.stream || post.stream === user.stream;
}

router.get('/', (req, res) => {
  const rows = req.user.role === 'candidate'
    ? db.prepare(`${SELECT} WHERE p.stream IS NULL OR p.stream = ? ORDER BY p.id DESC LIMIT 100`).all(req.user.id, req.user.stream || '')
    : db.prepare(`${SELECT} ORDER BY p.id DESC LIMIT 100`).all(req.user.id);
  res.json({ posts: rows.map(shape) });
});

router.post('/', requireRole(['tech_team', 'tdc']), wrap(async (req, res) => {
  const b = req.body || {};
  const content = String(b.content || '').trim();
  const fields = {};
  if (content.length < 2) fields.content = 'validation.postRequired';
  if (content.length > 2000) fields.content = 'validation.postTooLong';
  const stream = b.stream ? b.stream : null;
  if (stream && !STREAMS.includes(stream)) fields.stream = 'validation.streamRequired';
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });
  const image = b.image ? saveDataUrl(b.image, 'img') : null;

  const info = db.prepare('INSERT INTO feed_posts (author_id, stream, content, image_path) VALUES (?, ?, ?, ?)')
    .run(req.user.id, stream, content, image);
  const post = db.prepare(`${SELECT} WHERE p.id = ?`).get(0, info.lastInsertRowid);

  const audience = db.prepare(
    `SELECT id, role, stream FROM users WHERE id <> ?`
  ).all(req.user.id).filter((u) => canSee(u, post));
  for (const u of audience) {
    notify(u.id, {
      type: 'feed_post',
      key: 'notifications.feedPost',
      params: { name: req.user.name },
      link: '/feed',
    });
  }
  sse.broadcast((c) => c.role !== 'candidate' || !stream || c.stream === stream, 'feed:new', { id: post.id });
  res.status(201).json({ post: shape(post) });
}));

// POST /api/feed/:id/like — toggles the current user's like
router.post('/:id/like', (req, res) => {
  const id = Number(req.params.id);
  const post = db.prepare('SELECT * FROM feed_posts WHERE id = ?').get(id);
  if (!post || !canSee(req.user, post)) throw notFound('errors.notFound');
  const liked = tx(() => {
    const had = db.prepare('SELECT 1 FROM feed_likes WHERE post_id = ? AND user_id = ?').get(id, req.user.id);
    if (had) {
      db.prepare('DELETE FROM feed_likes WHERE post_id = ? AND user_id = ?').run(id, req.user.id);
      db.prepare('UPDATE feed_posts SET likes = MAX(0, likes - 1) WHERE id = ?').run(id);
      return false;
    }
    db.prepare('INSERT INTO feed_likes (post_id, user_id) VALUES (?, ?)').run(id, req.user.id);
    db.prepare('UPDATE feed_posts SET likes = likes + 1 WHERE id = ?').run(id);
    return true;
  });
  const likes = db.prepare('SELECT likes FROM feed_posts WHERE id = ?').get(id).likes;
  sse.broadcast(() => true, 'feed:like', { id, likes });
  res.json({ id, likes, likedByMe: liked });
});

module.exports = router;
