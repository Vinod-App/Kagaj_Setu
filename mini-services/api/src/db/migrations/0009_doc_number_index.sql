-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0009: doc_number index semantics.
--
-- Document numbers are unique WITHIN their numbering scope
-- (user/company/service/global + prefix + fiscal year) — the
-- document_number_sequences UNIQUE constraint enforces that
-- atomically. A company-scoped template legitimately restarts at
-- 0001 for each company, so the previous GLOBAL unique index on
-- generated_documents.doc_number wrongly rejected those. Replace
-- it with a plain lookup index.
-- ═══════════════════════════════════════════════════════════════

DROP INDEX IF EXISTS idx_generated_documents_doc_number;
CREATE INDEX IF NOT EXISTS idx_generated_documents_doc_number
  ON generated_documents(doc_number);
