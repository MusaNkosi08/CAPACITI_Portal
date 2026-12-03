-- CAPACITI Placement Portal schema
-- Runs on every boot. Every statement is idempotent (IF NOT EXISTS).
-- Columns marked "ext" extend the original brief; see README "Schema notes".

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('candidate','tech_team','tdc','recruiter')),
  stream TEXT,
  avatar_path TEXT,
  language TEXT DEFAULT 'en',
  theme TEXT DEFAULT 'light',
  birthday TEXT,
  tour_completed INTEGER DEFAULT 0,
  notification_prefs TEXT DEFAULT '{"birthdays":true,"feed":true,"stage":true,"interviews":true,"scorecards":true}', -- ext
  email_verified INTEGER NOT NULL DEFAULT 1,          -- ext: kept for older databases; email confirmation is off
  approved INTEGER NOT NULL DEFAULT 1,                -- ext: 1 approved, 0 pending (new recruiters), -1 declined
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stream TEXT,
  current_stage TEXT DEFAULT 'Enrolled' CHECK (current_stage IN ('Enrolled','In Training','Work Ready','Placed','Completed')),
  released_to_recruiter INTEGER DEFAULT 0,
  released_by INTEGER REFERENCES users(id),          -- ext: the TDC who released (notified on interviews)
  released_at TEXT,                                   -- ext
  stage_changed_at TEXT DEFAULT CURRENT_TIMESTAMP,    -- ext: powers "days in stage"
  skills_gap_notes TEXT,                              -- ext: TDC skills-gap assessment
  skills_gap_tags TEXT DEFAULT '[]',                  -- ext: JSON array of tags
  cv_path TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  live_url TEXT,
  repo_url TEXT,
  image_path TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scorecards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  submitted_by INTEGER NOT NULL REFERENCES users(id),
  presentation_date TEXT NOT NULL,
  scores_json TEXT NOT NULL,
  notes TEXT,
  tdc_feedback TEXT,
  shared_with_recruiter INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stream TEXT NOT NULL,
  name TEXT NOT NULL,
  issuer TEXT,
  mandatory INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS interviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  recruiter_id INTEGER NOT NULL REFERENCES users(id),
  scheduled_at TEXT NOT NULL,
  location TEXT,
  notes TEXT,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled','offer','onboarding','hired','declined')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL,                 -- 'cohort_start','bootcamp','upskilling'
  stream TEXT,
  candidate_id INTEGER REFERENCES candidates(id) ON DELETE CASCADE, -- ext: one-to-one upskilling meeting
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feed_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL REFERENCES users(id),
  stream TEXT,
  content TEXT NOT NULL,
  image_path TEXT,
  likes INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ext: one like per user per post (likes column stays the counter)
CREATE TABLE IF NOT EXISTS feed_likes (
  post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,              -- JSON {"key": "i18n.key", "params": {...}} so the client translates it
  link TEXT,
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  from_stage TEXT NOT NULL,
  to_stage TEXT NOT NULL,
  changed_by INTEGER NOT NULL REFERENCES users(id),
  reason TEXT,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ext: makes the birthday job idempotent (cron, boot catch-up and register all call it)
CREATE TABLE IF NOT EXISTS birthday_runs (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  run_date TEXT NOT NULL,
  PRIMARY KEY (user_id, run_date)
);

CREATE INDEX IF NOT EXISTS idx_candidates_stage ON candidates(current_stage, released_to_recruiter);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_scorecards_candidate ON scorecards(candidate_id);
CREATE INDEX IF NOT EXISTS idx_audit_candidate ON audit_log(candidate_id);

-- ---------------------------------------------------------------------------
-- Database-level guards. The API validates first and returns a friendly 400;
-- these triggers make the rules hold even if someone writes SQL directly.
-- ---------------------------------------------------------------------------

-- Only one step at a time. Forward: next stage. Backward: previous stage
-- (never out of Completed). Skipping aborts the statement.
CREATE TRIGGER IF NOT EXISTS trg_candidates_stage_guard
BEFORE UPDATE OF current_stage ON candidates
WHEN NEW.current_stage <> OLD.current_stage AND NOT (
     (OLD.current_stage = 'Enrolled'    AND NEW.current_stage = 'In Training')
  OR (OLD.current_stage = 'In Training' AND NEW.current_stage IN ('Work Ready', 'Enrolled'))
  OR (OLD.current_stage = 'Work Ready'  AND NEW.current_stage IN ('Placed', 'In Training'))
  OR (OLD.current_stage = 'Placed'      AND NEW.current_stage IN ('Completed', 'Work Ready'))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_stage_transition');
END;

-- A candidate can only be flagged as released while Work Ready.
CREATE TRIGGER IF NOT EXISTS trg_candidates_release_guard
BEFORE UPDATE OF released_to_recruiter ON candidates
WHEN NEW.released_to_recruiter = 1 AND NEW.current_stage <> 'Work Ready'
BEGIN
  SELECT RAISE(ABORT, 'release_requires_work_ready');
END;

-- ext: CV builder. One working CV per candidate; "Use as my CV" renders it to
-- the PDF recruiters see (candidates.cv_path).
CREATE TABLE IF NOT EXISTS cv_documents (
  candidate_id INTEGER PRIMARY KEY REFERENCES candidates(id) ON DELETE CASCADE,
  data_json TEXT NOT NULL,
  template TEXT NOT NULL DEFAULT 'chevron' CHECK (template IN ('chevron','classic','minimal')),
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);

-- ext: interview practice sessions (questions, answers and feedback as JSON)
CREATE TABLE IF NOT EXISTS practice_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  stream TEXT,
  type TEXT NOT NULL CHECK (type IN ('behavioural','technical','mixed')),
  difficulty TEXT NOT NULL DEFAULT 'entry' CHECK (difficulty IN ('entry','intermediate')),
  mode TEXT NOT NULL DEFAULT 'offline' CHECK (mode IN ('ai','offline')),
  questions_json TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '[]',
  overall_score REAL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_practice_candidate ON practice_sessions(candidate_id, created_at);
