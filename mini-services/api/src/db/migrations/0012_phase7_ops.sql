-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0012: Phase 7 admin operations
--   • ticket_replies        — support ticket threads + attachments
--   • notification_templates — bilingual (NE/EN) message templates
--   • notifications extras  — template ref + delivery tracking
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ticket_replies (
  id             TEXT PRIMARY KEY,
  ticket_id      TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_staff       INTEGER NOT NULL DEFAULT 0,
  is_system      INTEGER NOT NULL DEFAULT 0,   -- status-change / assignment trail
  message        TEXT NOT NULL,
  attachments_json TEXT,                       -- [{url,name,size}] uploaded to R2
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ticket_replies_ticket_id ON ticket_replies(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_replies_author   ON ticket_replies(author_user_id);

CREATE TABLE IF NOT EXISTS notification_templates (
  code          TEXT PRIMARY KEY,              -- e.g. payment.success
  channel       TEXT NOT NULL DEFAULT 'in_app' CHECK(channel IN ('in_app','email','sms')),
  category      TEXT NOT NULL DEFAULT 'account', -- payment|process|compliance|account|broadcast
  title_en      TEXT NOT NULL,
  title_ne      TEXT NOT NULL,
  body_en       TEXT NOT NULL,
  body_ne       TEXT NOT NULL,
  variables_json TEXT,                         -- ["name","amount",…]
  is_active     INTEGER NOT NULL DEFAULT 1,
  updated_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Delivery tracking on the existing notifications table (added in 0004).
ALTER TABLE notifications ADD COLUMN template_code TEXT;
ALTER TABLE notifications ADD COLUMN delivery_status TEXT NOT NULL DEFAULT 'sent';
  -- sent | logged (provider in log/dry-run mode) | failed
ALTER TABLE notifications ADD COLUMN provider_ref TEXT;
ALTER TABLE notifications ADD COLUMN error TEXT;
CREATE INDEX IF NOT EXISTS idx_notifications_delivery ON notifications(delivery_status);
