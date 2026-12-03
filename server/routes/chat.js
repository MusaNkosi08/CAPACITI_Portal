const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest } = require('../middleware/error');
const limits = require('../middleware/rateLimit');
const { sanitizeMessages, reply } = require('../services/chatbot');

const router = express.Router();
router.use(requireAuth, requireRole(['candidate']), limits.chat);

/**
 * POST /api/chat — streams the assistant reply as SSE:
 *   event: meta   data: {"mode": "ai" | "offline"}
 *   event: delta  data: {"text": "..."}
 *   event: done   data: {}
 *   event: error  data: {"error": "chat.errorKey"}
 */
router.post('/', async (req, res, next) => {
  const messages = sanitizeMessages(req.body && req.body.messages);
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return next(badRequest('errors.chatEmpty'));
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const controller = new AbortController();
  res.on('close', () => controller.abort());

  try {
    // AI when a provider is configured, the offline coach otherwise. Either way
    // the candidate gets an answer.
    await reply({
      messages,
      stream: req.user.stream,
      language: req.user.language,
      signal: controller.signal,
      send,
      // A suggestion chip's topic, so the offline coach understands it in any language.
      intent: typeof (req.body && req.body.intent) === 'string' ? req.body.intent.slice(0, 20) : undefined,
    });
    if (!controller.signal.aborted) send('done', {});
  } catch (e) {
    if (!controller.signal.aborted) {
      console.error('[chat]', e.message);
      send('error', { error: 'chat.errorGeneric' });
    }
  } finally {
    res.end();
  }
});

module.exports = router;
