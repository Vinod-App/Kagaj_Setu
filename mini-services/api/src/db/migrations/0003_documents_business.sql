-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0003: documents + business (billing)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS document_templates (
  id               TEXT PRIMARY KEY,
  service_id       TEXT REFERENCES services(id) ON DELETE SET NULL,
  code             TEXT NOT NULL UNIQUE,
  title_json       TEXT NOT NULL,
  description_json TEXT,
  file_format      TEXT NOT NULL DEFAULT 'pdf' CHECK(file_format IN ('pdf','docx','both')),
  is_active        INTEGER DEFAULT 1,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT
);
CREATE INDEX IF NOT EXISTS idx_document_templates_service_id ON document_templates(service_id);

CREATE TABLE IF NOT EXISTS document_template_versions (
  id                 TEXT PRIMARY KEY,
  template_id        TEXT NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  version_no         INTEGER NOT NULL,
  changelog          TEXT,
  body_template_json TEXT,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  published_at       TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(template_id, version_no)
);

CREATE TABLE IF NOT EXISTS document_fields (
  id              TEXT PRIMARY KEY,
  template_id     TEXT NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  field_key       TEXT NOT NULL,
  label_json      TEXT NOT NULL,
  field_type      TEXT NOT NULL DEFAULT 'text' CHECK(field_type IN ('text','textarea','number','date','select','checkbox','file')),
  is_required     INTEGER DEFAULT 0,
  validation_json TEXT,
  options_json    TEXT,
  group_name      TEXT,
  sort_order      INTEGER DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(template_id, field_key)
);

CREATE TABLE IF NOT EXISTS generated_documents (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id         TEXT REFERENCES companies(id) ON DELETE SET NULL,
  service_id         TEXT REFERENCES services(id) ON DELETE SET NULL,
  template_id        TEXT REFERENCES document_templates(id) ON DELETE SET NULL,
  title              TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_payment','generating','generated','submitted','failed','archived')),
  current_version_no INTEGER DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT
);
CREATE INDEX IF NOT EXISTS idx_generated_documents_user_id    ON generated_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_documents_status     ON generated_documents(status);
CREATE INDEX IF NOT EXISTS idx_generated_documents_company_id ON generated_documents(company_id);
CREATE INDEX IF NOT EXISTS idx_generated_documents_service_id ON generated_documents(service_id);
CREATE INDEX IF NOT EXISTS idx_generated_documents_template_id ON generated_documents(template_id);

CREATE TABLE IF NOT EXISTS document_versions (
  id              TEXT PRIMARY KEY,
  document_id     TEXT NOT NULL REFERENCES generated_documents(id) ON DELETE CASCADE,
  version_no      INTEGER NOT NULL,
  field_data_json TEXT NOT NULL DEFAULT '{}',
  created_by      TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(document_id, version_no)
);

CREATE TABLE IF NOT EXISTS document_attachments (
  id              TEXT PRIMARY KEY,
  document_id     TEXT NOT NULL REFERENCES generated_documents(id) ON DELETE CASCADE,
  r2_key          TEXT NOT NULL,
  file_name       TEXT NOT NULL,
  mime_type       TEXT NOT NULL,
  size_bytes      INTEGER NOT NULL,
  attachment_type TEXT NOT NULL DEFAULT 'supporting',
  uploaded_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_document_attachments_document_id ON document_attachments(document_id);
CREATE INDEX IF NOT EXISTS idx_document_attachments_uploaded_by ON document_attachments(uploaded_by);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name_json      TEXT NOT NULL,
  tagline_json   TEXT,
  badge_json     TEXT,
  price_daily    INTEGER DEFAULT 0,
  price_weekly   INTEGER DEFAULT 0,
  price_monthly  INTEGER DEFAULT 0,
  price_yearly   INTEGER DEFAULT 0,
  quota_json     TEXT,
  features_json  TEXT NOT NULL DEFAULT '[]',
  excluded_json  TEXT NOT NULL DEFAULT '[]',
  highlight      INTEGER DEFAULT 0,
  sort_order     INTEGER DEFAULT 0,
  is_active      INTEGER DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id         TEXT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  status          TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired','cancelled','past_due')),
  billing_period  TEXT NOT NULL DEFAULT 'monthly' CHECK(billing_period IN ('daily','weekly','monthly','yearly')),
  starts_at       TEXT NOT NULL,
  ends_at         TEXT,
  auto_renew      INTEGER DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_id ON subscriptions(plan_id);

CREATE TABLE IF NOT EXISTS transactions (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id  TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  invoice_id       TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  gateway          TEXT NOT NULL CHECK(gateway IN ('esewa','khalti','connectips','manual')),
  gateway_txn_ref  TEXT UNIQUE,
  amount_npr       INTEGER NOT NULL,
  currency         TEXT NOT NULL DEFAULT 'NPR',
  status           TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','success','failed','refunded')),
  raw_payload_json TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT
);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id         ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status          ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_subscription_id ON transactions(subscription_id);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice_id      ON transactions(invoice_id);

CREATE TABLE IF NOT EXISTS invoices (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  invoice_no      TEXT NOT NULL UNIQUE,
  subtotal_npr    INTEGER NOT NULL DEFAULT 0,
  discount_npr    INTEGER DEFAULT 0,
  tax_npr         INTEGER DEFAULT 0,
  total_npr       INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid','paid','void','overdue')),
  issued_at       TEXT,
  due_at          TEXT,
  paid_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_invoices_user_id         ON invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_subscription_id ON invoices(subscription_id);

CREATE TABLE IF NOT EXISTS usage_records (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id    TEXT REFERENCES services(id) ON DELETE SET NULL,
  document_id   TEXT REFERENCES generated_documents(id) ON DELETE SET NULL,
  usage_type    TEXT NOT NULL,
  quantity      INTEGER DEFAULT 1,
  quota_included INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_usage_records_user_id    ON usage_records(user_id);
CREATE INDEX IF NOT EXISTS idx_usage_records_created_at ON usage_records(created_at);
CREATE INDEX IF NOT EXISTS idx_usage_records_service_id ON usage_records(service_id);
CREATE INDEX IF NOT EXISTS idx_usage_records_document_id ON usage_records(document_id);
