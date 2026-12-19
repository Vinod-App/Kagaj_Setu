-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0002: companies + government catalogue
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS companies (
  id              TEXT PRIMARY KEY,
  owner_user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name_en         TEXT NOT NULL,
  name_ne         TEXT,
  registration_no TEXT UNIQUE,
  pan_vat_no      TEXT,
  company_type    TEXT CHECK(company_type IN ('private','public','branch','proprietorship','ngo','ingo')),
  province        TEXT,
  district        TEXT,
  municipality    TEXT,
  ward_no         INTEGER,
  street_address  TEXT,
  status          TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
  incorporated_at TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_companies_owner_user_id  ON companies(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_companies_registration_no ON companies(registration_no);

CREATE TABLE IF NOT EXISTS company_shareholders (
  id            TEXT PRIMARY KEY,
  company_id    TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  full_name     TEXT NOT NULL,
  citizenship_no TEXT,
  address       TEXT,
  share_percent REAL CHECK(share_percent IS NULL OR (share_percent >= 0 AND share_percent <= 100)),
  share_type    TEXT,
  is_nominee    INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_company_shareholders_company_id ON company_shareholders(company_id);

CREATE TABLE IF NOT EXISTS company_directors (
  id              TEXT PRIMARY KEY,
  company_id      TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  citizenship_no  TEXT,
  position        TEXT,
  appointment_date TEXT,
  resignation_date TEXT,
  address         TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_company_directors_company_id ON company_directors(company_id);

CREATE TABLE IF NOT EXISTS company_documents (
  id         TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  r2_key     TEXT NOT NULL,
  file_name  TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  doc_type   TEXT NOT NULL DEFAULT 'other',
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_company_documents_company_id ON company_documents(company_id);
CREATE INDEX IF NOT EXISTS idx_company_documents_uploaded_by ON company_documents(uploaded_by);

CREATE TABLE IF NOT EXISTS government_offices (
  id          TEXT PRIMARY KEY,
  name_json   TEXT NOT NULL,
  short_code  TEXT NOT NULL UNIQUE,
  office_type TEXT NOT NULL DEFAULT 'department',
  icon        TEXT DEFAULT 'building',
  note_json   TEXT,
  website     TEXT,
  is_active   INTEGER DEFAULT 1,
  sort_order  INTEGER DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);

CREATE TABLE IF NOT EXISTS service_categories (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  label_json TEXT NOT NULL,
  icon       TEXT,
  sort_order INTEGER DEFAULT 0,
  is_active  INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  category_id       TEXT NOT NULL REFERENCES service_categories(id) ON DELETE RESTRICT,
  office_id         TEXT NOT NULL REFERENCES government_offices(id) ON DELETE RESTRICT,
  icon              TEXT,
  title_json        TEXT NOT NULL,
  desc_json         TEXT NOT NULL,
  tag_json          TEXT,
  is_free           INTEGER NOT NULL DEFAULT 0,
  price_npr         INTEGER NOT NULL DEFAULT 0,
  processing_minutes INTEGER,
  docs_generated    INTEGER DEFAULT 0,
  requirements_json TEXT NOT NULL DEFAULT '[]',
  steps_json        TEXT NOT NULL DEFAULT '[]',
  faq_json          TEXT NOT NULL DEFAULT '[]',
  popularity        INTEGER DEFAULT 0,
  is_active         INTEGER DEFAULT 1,
  sort_order        INTEGER DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_services_category_id ON services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_office_id   ON services(office_id);
CREATE INDEX IF NOT EXISTS idx_services_is_free     ON services(is_free);
CREATE INDEX IF NOT EXISTS idx_services_popularity  ON services(popularity);

CREATE TABLE IF NOT EXISTS service_requirements (
  id               TEXT PRIMARY KEY,
  service_id       TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  title_json       TEXT NOT NULL,
  description_json TEXT,
  doc_type         TEXT DEFAULT 'document',
  is_mandatory     INTEGER DEFAULT 1,
  sort_order       INTEGER DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_service_requirements_service_id ON service_requirements(service_id);
