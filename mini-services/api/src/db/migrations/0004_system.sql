-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0004: system (CMS, notifications,
-- support, audit, settings)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS cms_pages (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  title_json      TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','archived')),
  seo_title       TEXT,
  seo_description TEXT,
  published_at    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);

CREATE TABLE IF NOT EXISTS cms_sections (
  id          TEXT PRIMARY KEY,
  page_id     TEXT NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL,
  title_json  TEXT,
  body_json   TEXT,
  data_json   TEXT,
  sort_order  INTEGER DEFAULT 0,
  is_active   INTEGER DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT,
  UNIQUE(page_id, section_key)
);
CREATE INDEX IF NOT EXISTS idx_cms_sections_page_id ON cms_sections(page_id);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel    TEXT NOT NULL DEFAULT 'in_app' CHECK(channel IN ('in_app','email','sms')),
  type       TEXT NOT NULL,
  title_json TEXT,
  body_json  TEXT,
  data_json  TEXT,
  read_at    TEXT,
  sent_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);

CREATE TABLE IF NOT EXISTS support_tickets (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_no      TEXT NOT NULL UNIQUE,
  subject        TEXT NOT NULL,
  description    TEXT,
  priority       TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
  status         TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','pending','resolved','closed')),
  assigned_to    TEXT REFERENCES users(id) ON DELETE SET NULL,
  resolved_at    TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id     ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status      ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to ON support_tickets(assigned_to);

CREATE TABLE IF NOT EXISTS audit_logs (
  id            TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_type    TEXT NOT NULL DEFAULT 'user' CHECK(actor_type IN ('user','system','gateway')),
  action        TEXT NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  ip_address    TEXT,
  user_agent    TEXT,
  context_json  TEXT,
  request_id    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id ON audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_type   ON audit_logs(entity_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at    ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS system_settings (
  key          TEXT PRIMARY KEY,
  value_json   TEXT NOT NULL,
  type         TEXT DEFAULT 'string',
  description  TEXT,
  updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at   TEXT
);
