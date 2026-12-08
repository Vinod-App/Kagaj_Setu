-- ════════════════════════════════════════════════════════════════
-- Phase 2 — document access, subscription quota and one-time
-- service payments.
--
--  1. subscriptions.quota_anchor_at
--     The instant the CURRENT quota window of a subscription started
--     (= starts_at on activation, the new period base on renewal /
--     plan change). Daily (5 docs) and Monthly (150 docs) quotas are
--     counted per PURCHASED PERIOD from this anchor — not per
--     calendar day — so a subscription can never spend more than its
--     configured quota inside one period, and every renewal buys a
--     fresh window.
--
--  2. One generation record per document (hard DB guarantee).
--     usage_records rows of usage_type 'document_generated' are the
--     quota ledger. A document that has already been generated (or
--     paid for) must never consume quota twice — re-generation and
--     re-download stay free. Duplicates are removed first, then a
--     partial UNIQUE INDEX makes double counting structurally
--     impossible, even under concurrent requests.
-- ════════════════════════════════════════════════════════════════

-- 1 ── quota anchor column + backfill ─────────────────────────────
ALTER TABLE subscriptions ADD COLUMN quota_anchor_at TEXT;
UPDATE subscriptions SET quota_anchor_at = starts_at WHERE quota_anchor_at IS NULL;

-- 2 ── dedupe historic generation records (keep the earliest row
--     per document), then enforce one-per-document at the DB level.
DELETE FROM usage_records
 WHERE usage_type = 'document_generated'
   AND document_id IS NOT NULL
   AND rowid NOT IN (
     SELECT MIN(rowid) FROM usage_records
      WHERE usage_type = 'document_generated'
        AND document_id IS NOT NULL
      GROUP BY document_id
   );

CREATE UNIQUE INDEX idx_usage_generated_once
    ON usage_records(document_id)
 WHERE usage_type = 'document_generated'
   AND document_id IS NOT NULL;
