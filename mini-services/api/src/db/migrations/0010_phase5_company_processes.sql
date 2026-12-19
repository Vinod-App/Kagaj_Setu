-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0010: Phase 5
--   Company management + government process tracking
--   • company profile: capital structure + fiscal year
--   • shareholders: share details + SOFT remove (history preserved)
--   • shareholder_history / director_history (ownership changes are
--     recorded, never overwritten)
--   • directors: contact/identity details + removal date + soft remove
--   • government_processes + milestones + notes + attachments (R2)
--     + events (process timeline & history)
--   • compliance_rules (admin configurable) + compliance_tasks
--   • reminders (process / compliance deadline alerts)
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Company profile: capital + fiscal year ──────────────────
ALTER TABLE companies ADD COLUMN authorized_capital REAL;
ALTER TABLE companies ADD COLUMN issued_capital REAL;
ALTER TABLE companies ADD COLUMN paid_up_capital REAL;
ALTER TABLE companies ADD COLUMN fiscal_year TEXT;

-- ── 2. Shareholders: share details + soft remove ───────────────
ALTER TABLE company_shareholders ADD COLUMN num_shares INTEGER
  CHECK(num_shares IS NULL OR num_shares >= 0);
ALTER TABLE company_shareholders ADD COLUMN share_value REAL
  CHECK(share_value IS NULL OR share_value >= 0);
ALTER TABLE company_shareholders ADD COLUMN share_certificate_ref TEXT;
ALTER TABLE company_shareholders ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active','removed'));
ALTER TABLE company_shareholders ADD COLUMN removed_at TEXT;
ALTER TABLE company_shareholders ADD COLUMN removed_reason TEXT;

-- ── 3. Shareholder history (transfers & ownership changes) ─────
CREATE TABLE IF NOT EXISTS shareholder_history (
  id           TEXT PRIMARY KEY,
  company_id   TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shareholder_id TEXT REFERENCES company_shareholders(id) ON DELETE SET NULL,
  event_type   TEXT NOT NULL CHECK(event_type IN ('added','updated','removed','transferred_in','transferred_out')),
  full_name    TEXT NOT NULL,
  counterparty TEXT,
  num_shares   INTEGER,
  share_percent REAL,
  share_value  REAL,
  share_certificate_ref TEXT,
  note         TEXT,
  effective_date TEXT,
  recorded_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_shareholder_history_company_id ON shareholder_history(company_id);
CREATE INDEX IF NOT EXISTS idx_shareholder_history_shareholder_id ON shareholder_history(shareholder_id);

-- ── 4. Directors: contact + identity + removal + soft remove ───
ALTER TABLE company_directors ADD COLUMN email TEXT;
ALTER TABLE company_directors ADD COLUMN phone TEXT;
ALTER TABLE company_directors ADD COLUMN removal_date TEXT;
ALTER TABLE company_directors ADD COLUMN removal_reason TEXT;
ALTER TABLE company_directors ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active','removed'));
ALTER TABLE company_directors ADD COLUMN removed_at TEXT;

-- ── 5. Director history ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS director_history (
  id           TEXT PRIMARY KEY,
  company_id   TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  director_id  TEXT REFERENCES company_directors(id) ON DELETE SET NULL,
  event_type   TEXT NOT NULL CHECK(event_type IN ('appointed','updated','removed','resigned')),
  full_name    TEXT NOT NULL,
  position     TEXT,
  note         TEXT,
  effective_date TEXT,
  recorded_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_director_history_company_id ON director_history(company_id);
CREATE INDEX IF NOT EXISTS idx_director_history_director_id ON director_history(director_id);

-- ── 6. Government processes ────────────────────────────────────
CREATE TABLE IF NOT EXISTS government_processes (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id    TEXT REFERENCES companies(id) ON DELETE CASCADE,
  service_id    TEXT REFERENCES services(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  process_type  TEXT NOT NULL DEFAULT 'general',
  status        TEXT NOT NULL DEFAULT 'in_progress'
                CHECK(status IN ('not_started','in_progress','on_hold','correction_required','completed','cancelled')),
  current_milestone_no INTEGER NOT NULL DEFAULT 1,
  responsible_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  deadline      TEXT,
  completed_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_gov_processes_user_id ON government_processes(user_id);
CREATE INDEX IF NOT EXISTS idx_gov_processes_company_id ON government_processes(company_id);
CREATE INDEX IF NOT EXISTS idx_gov_processes_status ON government_processes(status);

CREATE TABLE IF NOT EXISTS process_milestones (
  id           TEXT PRIMARY KEY,
  process_id   TEXT NOT NULL REFERENCES government_processes(id) ON DELETE CASCADE,
  milestone_no INTEGER NOT NULL,
  title        TEXT NOT NULL,
  title_ne     TEXT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','done','skipped')),
  due_date     TEXT,
  completed_at TEXT,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  notes        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_process_milestones_no ON process_milestones(process_id, milestone_no);
CREATE INDEX IF NOT EXISTS idx_process_milestones_process_id ON process_milestones(process_id);

CREATE TABLE IF NOT EXISTS process_notes (
  id          TEXT PRIMARY KEY,
  process_id  TEXT NOT NULL REFERENCES government_processes(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES process_milestones(id) ON DELETE SET NULL,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  note        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_process_notes_process_id ON process_notes(process_id);

CREATE TABLE IF NOT EXISTS process_attachments (
  id          TEXT PRIMARY KEY,
  process_id  TEXT NOT NULL REFERENCES government_processes(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES process_milestones(id) ON DELETE SET NULL,
  r2_key      TEXT NOT NULL,
  file_name   TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_process_attachments_process_id ON process_attachments(process_id);

CREATE TABLE IF NOT EXISTS process_events (
  id          TEXT PRIMARY KEY,
  process_id  TEXT NOT NULL REFERENCES government_processes(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES process_milestones(id) ON DELETE SET NULL,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_type  TEXT NOT NULL,
  detail_json TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_process_events_process_id ON process_events(process_id);

-- ── 7. Compliance rules (admin configurable) ───────────────────
CREATE TABLE IF NOT EXISTS compliance_rules (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title_json    TEXT NOT NULL,
  description_json TEXT,
  category      TEXT NOT NULL DEFAULT 'other'
                CHECK(category IN ('annual_return','agm','tax','renewal','audit','other')),
  company_type  TEXT,
  anchor        TEXT NOT NULL DEFAULT 'fiscal_year_end'
                CHECK(anchor IN ('fiscal_year_end','registration_anniversary','custom')),
  offset_days   INTEGER NOT NULL DEFAULT 0,
  reminder_days_json TEXT NOT NULL DEFAULT '[30,15,7,1]',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT
);

-- ── 8. Compliance tasks (per company / user) ───────────────────
CREATE TABLE IF NOT EXISTS compliance_tasks (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id  TEXT REFERENCES companies(id) ON DELETE CASCADE,
  rule_id     TEXT REFERENCES compliance_rules(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  title_ne    TEXT,
  category    TEXT NOT NULL DEFAULT 'other',
  due_date    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done','skipped')),
  reminder_days_before INTEGER NOT NULL DEFAULT 7,
  completed_at TEXT,
  completed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note        TEXT,
  source      TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','rule')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_user_id ON compliance_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_company_id ON compliance_tasks(company_id);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_rule_id ON compliance_tasks(rule_id);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_due_date ON compliance_tasks(due_date);

-- ── 9. Reminders ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reminders (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id  TEXT REFERENCES companies(id) ON DELETE CASCADE,
  task_id     TEXT REFERENCES compliance_tasks(id) ON DELETE CASCADE,
  process_id  TEXT REFERENCES government_processes(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  due_date    TEXT,
  remind_at   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','sent','dismissed')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON reminders(user_id);
CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);
