const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole, STREAMS } = require('../middleware/roles');
const { badRequest, notFound, wrap } = require('../middleware/error');
const limits = require('../middleware/rateLimit');
const { getVisibleRow } = require('../services/scope');
const bank = require('../services/questionBank');
const ai = require('../services/ai');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const TYPES = ['behavioural', 'technical', 'mixed'];
const LEVELS = ['entry', 'intermediate'];
const COUNTS = [3, 5];

const parse = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };

function shapeSession(row, { full = true } = {}) {
  const questions = parse(row.questions_json, []);
  const answers = parse(row.answers_json, []);
  const base = {
    id: row.id,
    stream: row.stream,
    type: row.type,
    difficulty: row.difficulty,
    mode: row.mode,
    status: row.status,
    total: questions.length,
    answered: answers.filter(Boolean).length,
    overallScore: row.overall_score,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
  if (!full) return base;
  return {
    ...base,
    // keywords stay on the server; they're for scoring, not for the candidate to copy
    questions: questions.map((q) => ({ q: q.q, type: q.type })),
    answers,
  };
}

// ------------------------------------------------------------ feedback ----

const FILLERS = /\b(um+|uh+|like|basically|you know|kind of|sort of)\b/gi;
const STAR = {
  situation: /\b(when|while|during|at my|in my|in our|on a|last (year|month|week)|once)\b/i,
  action: /\b(i (built|fixed|decided|created|tested|asked|wrote|led|set up|researched|spoke|organised|organized|changed|used|added|designed|planned|checked))\b/i,
  result: /\b(result|as a result|so that|which meant|outcome|learned|learnt|improved|reduced|increased|finished|delivered|on time)\b|\d+\s?%/i,
};

/** Rule-based feedback used when no AI provider is configured. Items are i18n keys. */
function offlineFeedback(question, answer) {
  const text = String(answer || '');
  const words = (text.match(/\S+/g) || []).length;
  const lower = text.toLowerCase();
  const keywords = question.keywords || [];
  const hits = keywords.filter((k) => lower.includes(k.toLowerCase()));
  const coverage = keywords.length ? hits.length / Math.min(keywords.length, 5) : 0.5;
  const lengthScore = words < 15 ? 0.1 : words < 40 ? 0.5 : words <= 260 ? 1 : 0.7;
  const starParts = Object.entries(STAR).filter(([, re]) => re.test(text)).map(([k]) => k);
  const structure = question.type === 'behavioural' ? starParts.length / 3 : Math.min(1, (text.split(/[.!?]\s/).length) / 4);
  const specific = /\d/.test(text) || /\b(react|vue|sql|excel|power bi|python|java|azure|aws|docker|git|html|css|javascript|active directory|windows|linux|api)\b/i.test(text) ? 1 : 0.3;
  const fillers = (text.match(FILLERS) || []).length;

  const raw = 0.35 * Math.min(1, coverage) + 0.25 * lengthScore + 0.25 * structure + 0.15 * specific - Math.min(0.15, fillers * 0.03);
  const score = Math.max(1, Math.min(5, Math.round(1 + raw * 4)));

  const strengths = [];
  const improvements = [];
  if (words >= 40 && words <= 260) strengths.push({ key: 'practice.fb.goodLength' });
  if (words < 40) improvements.push({ key: 'practice.fb.tooShort', params: { words } });
  if (words > 260) improvements.push({ key: 'practice.fb.tooLong' });
  if (hits.length >= 2) strengths.push({ key: 'practice.fb.keyPoints', params: { points: hits.slice(0, 4).join(', ') } });
  else if (keywords.length) improvements.push({ key: 'practice.fb.missingPoints', params: { points: keywords.filter((k) => !hits.includes(k)).slice(0, 3).join(', ') } });
  if (question.type === 'behavioural') {
    if (starParts.length === 3) strengths.push({ key: 'practice.fb.starComplete' });
    else improvements.push({ key: 'practice.fb.starMissing', params: { parts: ['situation', 'action', 'result'].filter((p) => !starParts.includes(p)).join(', ') } });
  }
  if (specific === 1) strengths.push({ key: 'practice.fb.specific' });
  else improvements.push({ key: 'practice.fb.addSpecifics' });
  if (fillers >= 3) improvements.push({ key: 'practice.fb.fillers' });
  if (!strengths.length) strengths.push({ key: 'practice.fb.attempted' });

  return { score, summary: { key: `practice.fb.summary${score}` }, strengths, improvements: improvements.slice(0, 4), betterAnswer: question.outline || '', mode: 'offline' };
}

async function aiFeedback(question, answer, { stream, language }) {
  const system =
    `You are a fair, encouraging interview coach for entry-level ${stream || 'tech'} candidates in South Africa. ` +
    'Judge the answer on relevance, structure (STAR for behavioural questions), technical accuracy and specificity. ' +
    `Write all text in ${ai.languageName(language)}. Be specific to what the candidate wrote. No em dashes.`;
  const prompt =
    `Question (${question.type}): "${question.q}"\nCandidate's answer: "${String(answer).slice(0, 3000)}"\n` +
    'Return {"score": integer 1-5, "summary": "one sentence", "strengths": ["up to 3 short points"], ' +
    '"improvements": ["up to 3 short, actionable points"], "betterAnswer": "a short outline of a strong answer, max 70 words"}.';
  const j = await ai.completeJSON({ system, prompt, maxTokens: 700 });
  const score = Math.max(1, Math.min(5, Math.round(Number(j.score) || 0)));
  if (!score) throw new Error('AI feedback had no score');
  const list = (v) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, 300)).filter(Boolean).slice(0, 3) : []);
  return {
    score,
    summary: String(j.summary || '').slice(0, 300),
    strengths: list(j.strengths),
    improvements: list(j.improvements),
    betterAnswer: String(j.betterAnswer || question.outline || '').slice(0, 800),
    mode: 'ai',
  };
}

async function aiQuestions({ stream, type, difficulty, count, language }) {
  const system = `You interview candidates for entry-level ${stream} roles at South African companies. Write all text in ${ai.languageName(language)}.`;
  const mix = type === 'mixed' ? 'a mix of behavioural and technical' : type;
  const prompt =
    `Write ${count} ${mix} interview questions at ${difficulty === 'intermediate' ? 'intermediate' : 'entry'} level for ${stream}. ` +
    'Vary them; no duplicates. For each give 4 to 7 short keywords a good answer would mention and a short outline of a strong answer. ' +
    'Return {"questions": [{"q": "...", "type": "behavioural" or "technical", "keywords": ["..."], "outline": "..."}]}.';
  const j = await ai.completeJSON({ system, prompt, maxTokens: 1400, temperature: 0.8 });
  const qs = (Array.isArray(j.questions) ? j.questions : [])
    .map((x) => ({
      q: String((x && x.q) || '').slice(0, 400),
      type: x && x.type === 'behavioural' ? 'behavioural' : 'technical',
      keywords: Array.isArray(x && x.keywords) ? x.keywords.map((k) => String(k).slice(0, 40)).slice(0, 8) : [],
      outline: String((x && x.outline) || '').slice(0, 600),
    }))
    .filter((x) => x.q.length > 10)
    .slice(0, count);
  if (qs.length < count) throw new Error('AI returned too few questions');
  return qs;
}

// -------------------------------------------------------------- routes ----

// POST /api/practice/sessions — start a session
router.post('/sessions', requireRole(['candidate']), limits.ai, wrap(async (req, res) => {
  const b = req.body || {};
  const stream = STREAMS.includes(b.stream) ? b.stream : req.user.stream || STREAMS[0];
  const type = TYPES.includes(b.type) ? b.type : 'mixed';
  const difficulty = LEVELS.includes(b.difficulty) ? b.difficulty : 'entry';
  const count = COUNTS.includes(Number(b.count)) ? Number(b.count) : 3;

  let questions = null;
  let mode = 'offline';
  if (ai.isConfigured()) {
    try {
      questions = await aiQuestions({ stream, type, difficulty, count, language: req.user.language });
      mode = 'ai';
    } catch (e) {
      console.error('[practice] AI questions failed, using the question bank:', e.message);
    }
  }
  if (!questions) questions = bank.pick({ stream, type, count });

  const info = db.prepare(
    `INSERT INTO practice_sessions (candidate_id, stream, type, difficulty, mode, questions_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(req.user.candidate_id, stream, type, difficulty, mode, JSON.stringify(questions));
  res.status(201).json({ session: shapeSession(db.prepare('SELECT * FROM practice_sessions WHERE id = ?').get(info.lastInsertRowid)) });
}));

const ownSession = (req) => {
  const row = db.prepare('SELECT * FROM practice_sessions WHERE id = ? AND candidate_id = ?').get(Number(req.params.id), req.user.candidate_id);
  if (!row) throw notFound('errors.notFound');
  return row;
};

// POST /api/practice/sessions/:id/answers — answer one question, get feedback
router.post('/sessions/:id/answers', requireRole(['candidate']), limits.ai, wrap(async (req, res) => {
  const row = ownSession(req);
  if (row.status !== 'active') throw badRequest('errors.practiceFinished');
  const questions = parse(row.questions_json, []);
  const index = Number(req.body && req.body.index);
  const answer = String((req.body && req.body.answer) || '').trim().slice(0, 5000);
  const seconds = Math.max(0, Math.min(3600, Math.round(Number(req.body && req.body.seconds) || 0)));
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) throw badRequest('errors.validation', { fields: { index: 'validation.invalid' } });
  if (answer.length < 3) throw badRequest('errors.validation', { fields: { answer: 'validation.answerRequired' } });

  const question = questions[index];
  let feedback = null;
  if (ai.isConfigured()) {
    try {
      feedback = await aiFeedback(question, answer, { stream: row.stream, language: req.user.language });
    } catch (e) {
      console.error('[practice] AI feedback failed, using offline feedback:', e.message);
    }
  }
  if (!feedback) feedback = offlineFeedback(question, answer);

  const answers = parse(row.answers_json, []);
  answers[index] = { index, answer, seconds, feedback, at: new Date().toISOString() };
  db.prepare('UPDATE practice_sessions SET answers_json = ? WHERE id = ?').run(JSON.stringify(answers), row.id);
  res.json({ answer: answers[index] });
}));

// POST /api/practice/sessions/:id/finish
router.post('/sessions/:id/finish', requireRole(['candidate']), (req, res) => {
  const row = ownSession(req);
  const answers = parse(row.answers_json, []).filter(Boolean);
  if (!answers.length) throw badRequest('errors.practiceNoAnswers');
  const overall = Math.round((answers.reduce((s, a) => s + a.feedback.score, 0) / answers.length) * 10) / 10;
  db.prepare("UPDATE practice_sessions SET status = 'done', overall_score = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?").run(overall, row.id);
  // TDC and Tech Team see practice progress on the candidate's page, live.
  sse.broadcast((c) => c.role === 'tdc' || c.role === 'tech_team' || c.userId === req.user.id, 'practice:updated', { candidateId: req.user.candidate_id });
  res.json({ session: shapeSession(db.prepare('SELECT * FROM practice_sessions WHERE id = ?').get(row.id)) });
});

// GET /api/practice/sessions — the candidate's own history
router.get('/sessions', requireRole(['candidate']), (req, res) => {
  const rows = db.prepare('SELECT * FROM practice_sessions WHERE candidate_id = ? ORDER BY id DESC LIMIT 30').all(req.user.candidate_id);
  res.json({ sessions: rows.map((r) => shapeSession(r, { full: false })) });
});

// GET /api/practice/sessions/:id
router.get('/sessions/:id', requireRole(['candidate']), (req, res) => {
  res.json({ session: shapeSession(ownSession(req)) });
});

// GET /api/practice/summary/:candidateId — TDC and Tech Team: progress only, never the answers
router.get('/summary/:candidateId', requireRole(['tdc', 'tech_team']), (req, res) => {
  const cand = getVisibleRow(req.user, req.params.candidateId);
  const rows = db.prepare(
    "SELECT id, type, overall_score, completed_at FROM practice_sessions WHERE candidate_id = ? AND status = 'done' ORDER BY id DESC LIMIT 10"
  ).all(cand.id);
  const count = db.prepare("SELECT COUNT(*) AS n FROM practice_sessions WHERE candidate_id = ? AND status = 'done'").get(cand.id).n;
  const avg = rows.length ? Math.round((rows.reduce((s, r) => s + r.overall_score, 0) / rows.length) * 10) / 10 : null;
  res.json({
    summary: {
      count,
      averageRecent: avg,
      lastAt: rows[0] ? rows[0].completed_at : null,
      recent: rows.map((r) => ({ id: r.id, type: r.type, score: r.overall_score, at: r.completed_at })).reverse(),
    },
  });
});

module.exports = router;
module.exports.offlineFeedback = offlineFeedback;
