const express = require('express');
const { requireAuth, requireStreamTicket, signStreamTicket } = require('../middleware/auth');
const sse = require('../services/sse');

const router = express.Router();

// POST /api/stream/ticket — the tab's session token buys a one-minute ticket for EventSource.
router.post('/ticket', requireAuth, (req, res) => {
  res.json({ ticket: signStreamTicket(req.user) });
});

// GET /api/stream?ticket=... — one authenticated SSE connection per tab.
router.get('/', requireStreamTicket, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write(`event: ready\ndata: ${JSON.stringify({ userId: req.user.id })}\n\n`);

  const remove = sse.addClient(req.user, res);
  req.on('close', remove);
});

module.exports = router;
