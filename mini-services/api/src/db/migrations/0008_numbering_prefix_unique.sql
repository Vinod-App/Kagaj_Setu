-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0008: fix document_number_sequences
-- uniqueness. Counters are per (scope_type, scope_id, fiscal_year,
-- PREFIX) — each template prefix keeps its own sequence inside the
-- same scope. 0007's UNIQUE omitted the prefix, so the second
-- template sharing a scope could never insert its counter row.
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS document_number_sequences_v2 (
  id          TEXT PRIMARY KEY,
  scope_type  TEXT NOT NULL CHECK(scope_type IN ('user','company','service','global')),
  scope_id    TEXT NOT NULL DEFAULT '',
  fiscal_year TEXT NOT NULL DEFAULT '',
  prefix      TEXT NOT NULL DEFAULT '',
  last_number INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT,
  UNIQUE(scope_type, scope_id, fiscal_year, prefix)
);
INSERT OR IGNORE INTO document_number_sequences_v2 (id, scope_type, scope_id, fiscal_year, prefix, last_number, updated_at)
SELECT id, scope_type, scope_id, fiscal_year, prefix, last_number, updated_at FROM document_number_sequences;
DROP TABLE IF EXISTS document_number_sequences;
ALTER TABLE document_number_sequences_v2 RENAME TO document_number_sequences;
