-- ────────────────────────────────────────────────────────────────
-- eKagajSetu API — Migration 0020: remaining FK index coverage.
--
-- The audit (bun run audit:db §3) still reported two foreign-key
-- columns without a lookup index after 0013:
--   transactions.manual_verified_by  -> users.id
--   qr_payment_settings.uploaded_by  -> users.id
--
-- Pure performance hardening: no schema shape, constraint or data
-- change — safe to re-run (IF NOT EXISTS).
-- ────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_transactions_manual_verified_by
  ON transactions(manual_verified_by);
CREATE INDEX IF NOT EXISTS idx_qr_payment_settings_uploaded_by
  ON qr_payment_settings(uploaded_by);
