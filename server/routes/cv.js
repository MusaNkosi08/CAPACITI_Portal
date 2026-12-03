const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { badRequest, wrap } = require('../middleware/error');
const limits = require('../middleware/rateLimit');
const cvs = require('../services/cv');
const ai = require('../services/ai');
const { DIRS, removeStored } = require('../services/uploads');
const sse = require('../services/sse');

// Candidates only, and only ever their own CV.
const router = express.Router();
router.use(requireAuth, requireRole(['candidate']));

const getDoc = db.prepare('SELECT * FROM cv_documents WHERE candidate_id = ?');

function load(req) {
  const row = getDoc.get(req.user.candidate_id);
  if (row) {
    let data;
    try { data = cvs.clean(JSON.parse(row.data_json)); } catch { data = cvs.emptyCv(); }
    return { data, template: row.template, updatedAt: row.updated_at, publishedAt: row.published_at, prefilled: false };
  }
  const projects = db.prepare('SELECT * FROM projects WHERE candidate_id = ? ORDER BY id DESC').all(req.user.candidate_id);
  return { data: cvs.prefill({ user: req.user, projects }), template: 'chevron', updatedAt: null, publishedAt: null, prefilled: true };
}

// Section headings for the PDF, sent by the client in the candidate's language.
const LABEL_KEYS = ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages', 'references', 'present'];
function labelsFrom(body) {
  const out = {};
  const src = (body && body.labels) || {};
  for (const k of LABEL_KEYS) if (typeof src[k] === 'string' && src[k].trim()) out[k] = src[k].trim().slice(0, 40);
  return out;
}

// GET /api/cv — the saved CV, or a first draft built from the profile
router.get('/', (req, res) => {
  res.json(load(req));
});

// PUT /api/cv — autosave
router.put('/', (req, res) => {
  const b = req.body || {};
  const template = cvs.TEMPLATES.includes(b.template) ? b.template : 'chevron';
  const data = cvs.clean(b.data);
  const json = JSON.stringify(data);
  if (json.length > 60000) throw badRequest('errors.cvTooLong');
  db.prepare(
    `INSERT INTO cv_documents (candidate_id, data_json, template, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(candidate_id) DO UPDATE SET data_json = excluded.data_json, template = excluded.template, updated_at = CURRENT_TIMESTAMP`
  ).run(req.user.candidate_id, json, template);
  const row = getDoc.get(req.user.candidate_id);
  res.json({ updatedAt: row.updated_at, publishedAt: row.published_at });
});

// POST /api/cv/pdf — render the saved CV and download it
router.post('/pdf', wrap(async (req, res) => {
  const { data, template } = load(req);
  const pdf = await cvs.renderPdf(data, template, labelsFrom(req.body));
  const name = (data.personal.fullName || 'cv').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'cv';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-CV.pdf"`);
  res.send(pdf);
}));

// POST /api/cv/publish — "Use as my CV": becomes the PDF recruiters and the TDC see
router.post('/publish', wrap(async (req, res) => {
  const { data, template, prefilled } = load(req);
  if (prefilled) throw badRequest('errors.cvSaveFirst');
  if (!data.personal.fullName || (!data.summary && !data.experience.length && !data.projects.length)) {
    throw badRequest('errors.cvTooEmpty');
  }
  const pdf = await cvs.renderPdf(data, template, labelsFrom(req.body));
  const file = `${crypto.randomBytes(12).toString('hex')}.pdf`;
  fs.writeFileSync(path.join(DIRS.cv, file), pdf);
  const id = req.user.candidate_id;
  const old = db.prepare('SELECT cv_path FROM candidates WHERE id = ?').get(id).cv_path;
  db.prepare('UPDATE candidates SET cv_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(`private/cv/${file}`, id);
  db.prepare('UPDATE cv_documents SET published_at = CURRENT_TIMESTAMP WHERE candidate_id = ?').run(id);
  removeStored(old);
  // Staff and recruiter screens showing this candidate refresh live.
  sse.broadcast((c) => c.role !== 'candidate' || c.userId === req.user.id, 'candidate:updated', { id, reason: 'cv' });
  res.json({ ok: true, publishedAt: getDoc.get(id).published_at });
}));

/**
 * POST /api/cv/assist — writing help.
 * kind: 'summary' (write or improve the profile) | 'bullet' (strengthen one bullet)
 * Uses the AI provider when configured, otherwise rule-based suggestions.
 */
router.post('/assist', limits.ai, wrap(async (req, res) => {
  const b = req.body || {};
  const kind = b.kind === 'bullet' ? 'bullet' : 'summary';
  const text = String(b.text || '').slice(0, 1200);
  const c = b.context && typeof b.context === 'object' ? b.context : {};
  const context = {
    stream: req.user.stream,
    headline: String(c.headline || '').slice(0, 120),
    role: String(c.role || '').slice(0, 100),
    company: String(c.company || '').slice(0, 100),
    skills: Array.isArray(c.skills) ? c.skills.slice(0, 12).map((s) => String(s).slice(0, 40)) : [],
  };
  if (kind === 'bullet' && !text.trim()) throw badRequest('errors.validation', { fields: { text: 'validation.bulletRequired' } });

  if (ai.isConfigured()) {
    try {
      const system =
        'You are a careful CV editor for South African entry-level tech candidates. Write in plain, honest English. ' +
        'Never invent employers, dates, numbers or achievements that were not given; where a number would help, use a placeholder like [X%]. ' +
        'No em dashes, no buzzwords such as "passionate", "synergy" or "results-driven".';
      const prompt = kind === 'summary'
        ? `Write 3 alternative CV profile summaries (2 or 3 sentences, max 60 words each) for a candidate in ${context.stream}. ` +
          `Headline: "${context.headline}". Skills: ${context.skills.join(', ') || 'not given'}. Current draft: "${text || 'none'}". ` +
          'Return {"suggestions": ["...", "...", "..."]}.'
        : `Rewrite this CV bullet 3 ways. Start with a strong action verb, keep it under 25 words, keep the facts. ` +
          `Role: "${context.role}" at "${context.company}". Bullet: "${text}". Return {"suggestions": ["...", "...", "..."]}.`;
      const json = await ai.completeJSON({ system, prompt });
      const suggestions = Array.isArray(json.suggestions) ? json.suggestions.map((s) => String(s).slice(0, 600)).filter(Boolean).slice(0, 3) : [];
      if (suggestions.length) return res.json({ mode: 'ai', suggestions });
    } catch (e) {
      console.error('[cv assist] AI failed, using offline suggestions:', e.message);
    }
  }
  res.json({ mode: 'offline', suggestions: cvs.offlineAssist(kind, { text, context }) });
}));

module.exports = router;
