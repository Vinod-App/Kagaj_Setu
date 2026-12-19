-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0007: Phase 4 document automation engine
--
--  1. Template version lifecycle: draft → reviewed → approved →
--     archived (rebuild required: SQLite CHECK constraints are
--     immutable). 'published' maps to 'approved'.
--  2. document_templates gains doc_type + current_version_no.
--  3. generated_documents gains doc_number, content_json (editor
--     output), fiscal_year, last_generated_at.
--  4. document_files — one row per generated PDF/DOCX artifact (R2).
--  5. document_number_sequences — per-scope, per-fiscal-year
--     monotonic counters with a UNIQUE guard against duplicates.
--  6. transactions.document_id — links a sandbox payment to the
--     document it unlocks (payment verification before generation).
-- ═══════════════════════════════════════════════════════════════

-- 1 ── Template version lifecycle rebuild ─────────────────────
CREATE TABLE IF NOT EXISTS document_template_versions_v2 (
  id                 TEXT PRIMARY KEY,
  template_id        TEXT NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  version_no         INTEGER NOT NULL,
  changelog          TEXT,
  body_template_json TEXT,
  status             TEXT NOT NULL DEFAULT 'draft'
                     CHECK(status IN ('draft','reviewed','approved','archived')),
  reviewed_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at        TEXT,
  approved_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at        TEXT,
  published_at       TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(template_id, version_no)
);
INSERT OR IGNORE INTO document_template_versions_v2
  (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
SELECT id, template_id, version_no, changelog, body_template_json,
       CASE status WHEN 'published' THEN 'approved' ELSE status END,
       published_at, created_at
  FROM document_template_versions;
DROP TABLE IF EXISTS document_template_versions;
ALTER TABLE document_template_versions_v2 RENAME TO document_template_versions;

-- 2 ── Template metadata ──────────────────────────────────────
ALTER TABLE document_templates ADD COLUMN doc_type TEXT DEFAULT 'application';
ALTER TABLE document_templates ADD COLUMN current_version_no INTEGER DEFAULT 1;

-- 3 ── Generated documents: numbering + edited content ────────
ALTER TABLE generated_documents ADD COLUMN doc_number TEXT;
ALTER TABLE generated_documents ADD COLUMN content_json TEXT;
ALTER TABLE generated_documents ADD COLUMN fiscal_year TEXT;
ALTER TABLE generated_documents ADD COLUMN last_generated_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_generated_documents_doc_number
  ON generated_documents(doc_number) WHERE doc_number IS NOT NULL;

-- 4 ── Generated file artifacts (PDF / DOCX per version) ──────
CREATE TABLE IF NOT EXISTS document_files (
  id           TEXT PRIMARY KEY,
  document_id  TEXT NOT NULL REFERENCES generated_documents(id) ON DELETE CASCADE,
  version_no   INTEGER NOT NULL,
  format       TEXT NOT NULL CHECK(format IN ('pdf','docx')),
  r2_key       TEXT NOT NULL,
  file_name    TEXT NOT NULL,
  mime_type    TEXT NOT NULL,
  size_bytes   INTEGER NOT NULL,
  doc_number   TEXT,
  created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_document_files_document_id ON document_files(document_id);
CREATE INDEX IF NOT EXISTS idx_document_files_version_no  ON document_files(document_id, version_no);

-- 5 ── Document number sequences ──────────────────────────────
--    scope_type: 'user' | 'company' | 'service' | 'global'
--    scope_id  : the id of the scoped entity ('' for global)
--    fiscal_year: BS fiscal year tag (e.g. '2082-83'); '' when unused
CREATE TABLE IF NOT EXISTS document_number_sequences (
  id          TEXT PRIMARY KEY,
  scope_type  TEXT NOT NULL CHECK(scope_type IN ('user','company','service','global')),
  scope_id    TEXT NOT NULL DEFAULT '',
  fiscal_year TEXT NOT NULL DEFAULT '',
  prefix      TEXT NOT NULL DEFAULT '',
  last_number INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT,
  UNIQUE(scope_type, scope_id, fiscal_year)
);

-- 6 ── Payment ↔ document linkage ────────────────────────────
ALTER TABLE transactions ADD COLUMN document_id TEXT REFERENCES generated_documents(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_document_id ON transactions(document_id);
