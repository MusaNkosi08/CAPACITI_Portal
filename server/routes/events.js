const express = require('express');
const { db } = require('../db/db');
const { requireAuth } = require('../middleware/auth');
const { requireRole, STREAMS } = require('../middleware/roles');
const { badRequest, notFound } = require('../middleware/error');
const { notify } = require('../services/notifications');
const { isValidDateTime, todayISO } = require('../services/dates');
const sse = require('../services/sse');

const router = express.Router();
router.use(requireAuth);

const EVENT_TYPES = ['cohort_start', 'bootcamp', 'upskilling'];

function scopedEvents(user) {
  const base = `SELECT e.*, cu.name AS candidate_name FROM events e
                LEFT JOIN candidates c ON c.id = e.candidate_id
                LEFT JOIN users cu ON cu.id = c.user_id`;
  switch (user.role) {
    case 'tdc':
      return db.prepare(`${base} ORDER BY e.date`).all();
    case 'candidate':
      return db.prepare(
        `${base} WHERE (e.stream IS NULL OR e.stream = ?) AND (e.candidate_id IS NULL OR e.candidate_id = ?) ORDER BY e.date`
      ).all(user.stream || '', user.candidate_id || 0);
    case 'tech_team':
      return db.prepare(`${base} WHERE e.candidate_id IS NULL ORDER BY e.date`).all();
    default:
      return db.prepare(`${base} WHERE e.candidate_id IS NULL AND e.type = 'cohort_start' ORDER BY e.date`).all();
  }
}

function scopedInterviews(user) {
  const base = `SELECT i.id, i.scheduled_at, i.location, i.status, cu.name AS candidate_name, r.name AS recruiter_name
                FROM interviews i JOIN candidates c ON c.id = i.candidate_id
                JOIN users cu ON cu.id = c.user_id JOIN users r ON r.id = i.recruiter_id`;
  if (user.role === 'tdc') return db.prepare(base).all();
  if (user.role === 'recruiter') return db.prepare(`${base} WHERE i.recruiter_id = ?`).all(user.id);
  if (user.role === 'candidate') return db.prepare(`${base} WHERE c.user_id = ?`).all(user.id);
  return []; // Tech Team cannot see recruiter scheduling
}

function scopedBirthdays(user) {
  if (user.role === 'recruiter') return [];
  if (user.role === 'tdc') return db.prepare('SELECT id, name, birthday FROM users WHERE birthday IS NOT NULL').all();
  if (user.role === 'tech_team') return db.prepare('SELECT id, name, birthday FROM users WHERE birthday IS NOT NULL').all();
  return db.prepare('SELECT id, name, birthday FROM users WHERE birthday IS NOT NULL AND stream = ?').all(user.stream || '');
}

// GET /api/events?start=YYYY-MM-DD&end=YYYY-MM-DD&upcoming=1
router.get('/', (req, res) => {
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const startYear = req.query.start ? Number(String(req.query.start).slice(0, 4)) || year : year;
  const endYear = req.query.end ? Number(String(req.query.end).slice(0, 4)) || year : year;

  const items = [];
  for (const e of scopedEvents(req.user)) {
    items.push({
      id: `event-${e.id}`,
      title: e.title,
      start: e.date,
      allDay: e.date.length <= 10,
      type: e.type,
      stream: e.stream,
      candidateName: e.candidate_name || null,
    });
  }
  for (const i of scopedInterviews(req.user)) {
    items.push({
      id: `interview-${i.id}`,
      title: i.candidate_name,
      start: i.scheduled_at,
      allDay: false,
      type: 'interview',
      location: i.location,
      status: i.status,
      candidateName: i.candidate_name,
      recruiterName: i.recruiter_name,
    });
  }
  for (const b of scopedBirthdays(req.user)) {
    const md = b.birthday.slice(5);
    for (let y = startYear; y <= Math.min(endYear, startYear + 2); y += 1) {
      const date = `${y}-${md}`;
      items.push({
        id: `birthday-${b.id}-${y}`,
        title: b.name,
        start: date,
        allDay: true,
        type: 'birthday',
        isToday: date === today,
        isSelf: b.id === req.user.id,
      });
    }
  }

  let result = items;
  if (req.query.upcoming === '1') {
    result = items
      .filter((i) => i.type !== 'birthday' && String(i.start).slice(0, 10) >= today)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))
      .slice(0, 20);
  }
  res.json({ events: result, today });
});

// POST /api/events — TDC only (cohort starts, bootcamps, upskilling meetings)
router.post('/', requireRole(['tdc']), (req, res) => {
  const b = req.body || {};
  const fields = {};
  const title = String(b.title || '').trim();
  if (title.length < 2) fields.title = 'validation.titleRequired';
  if (!isValidDateTime(b.date)) fields.date = 'validation.dateTimeInvalid';
  if (!EVENT_TYPES.includes(b.type)) fields.type = 'validation.invalid';
  if (b.stream && !STREAMS.includes(b.stream)) fields.stream = 'validation.streamRequired';
  let candidate = null;
  if (b.candidateId) {
    candidate = db.prepare('SELECT c.id, c.user_id, c.stream FROM candidates c WHERE c.id = ?').get(Number(b.candidateId));
    if (!candidate) throw notFound('errors.candidateNotFound');
  }
  if (Object.keys(fields).length) throw badRequest('errors.validation', { fields });

  const stream = candidate ? candidate.stream : b.stream || null;
  const info = db.prepare('INSERT INTO events (title, date, type, stream, candidate_id, created_by) VALUES (?, ?, ?, ?, ?, ?)')
    .run(title.slice(0, 160), b.date, b.type, stream, candidate ? candidate.id : null, req.user.id);

  const audience = candidate
    ? [candidate.user_id]
    : db.prepare(`SELECT id FROM users WHERE role = 'tech_team' OR (role = 'candidate' AND (? IS NULL OR stream = ?))`)
        .all(stream, stream).map((r) => r.id);
  for (const uid of audience) {
    notify(uid, {
      type: 'event',
      key: `notifications.event_${b.type}`,
      params: { title, date: b.date },
      link: '/calendar',
    });
  }
  sse.broadcast(() => true, 'events:updated', { id: info.lastInsertRowid });
  res.status(201).json({ id: info.lastInsertRowid });
});

module.exports = router;
