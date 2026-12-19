-- ════════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0017: Phase 3 Khalti QR manual payments.
--
--  1. qr_payment_settings — Admin-uploaded Khalti QR configuration.
--     The Admin uploads the QR image (stored in R2 under payments/qr/),
--     adds payment instructions and receiver/account information and
--     activates exactly ONE row at a time. The active row is what
--     every user payment screen displays. Replacing the QR creates a
--     new row (history preserved for audit); activating it
--     deactivates the previous one via the partial unique index.
--
--  2. transactions — manual verification lifecycle columns.
--     gateway='manual' rows are paid by scanning the admin's QR in
--     the Khalti/banking app. The user then submits their Transaction
--     ID (gateway_txn_ref, UNIQUE — one Transaction ID can never be
--     reused for a different payment request), an optional payment
--     date and, when the admin requires it, a payment screenshot
--     (stored in R2). The payment stays 'pending' = Pending
--     Verification until an authorized admin opens the Payment
--     Verification dashboard and clicks Verify (settleTransaction
--     activates the subscription / releases the purchased document)
--     or Reject (failTransaction + reason).
-- ════════════════════════════════════════════════════════════════

-- ── 1. Admin-managed Khalti QR settings ───────────────────────
CREATE TABLE IF NOT EXISTS qr_payment_settings (
  id                  TEXT PRIMARY KEY,
  title               TEXT NOT NULL DEFAULT 'Khalti QR',
  is_active           INTEGER NOT NULL DEFAULT 0,
  -- exactly one active row (partial unique index below)
  qr_image_key        TEXT NOT NULL,
  -- R2 object key — the QR image is served from storage, never
  -- hardcoded in the frontend
  qr_image_name       TEXT,
  qr_image_mime       TEXT NOT NULL DEFAULT 'image/png',
  qr_image_size       INTEGER NOT NULL DEFAULT 0,
  instructions_en     TEXT,
  instructions_ne     TEXT,
  receiver_name       TEXT,
  -- payment receiver / account holder display name
  receiver_account    TEXT,
  -- account / wallet / merchant identifier shown to the payer
  receiver_note       TEXT,
  supported_apps_json TEXT NOT NULL
                      DEFAULT '["Khalti App","Mobile Banking","connectIPS","PhonePay","IME Pay"]',
  -- apps the payer may use; listed as OPTIONS only — actual QR
  -- compatibility depends on the QR/payment network
  screenshot_required INTEGER NOT NULL DEFAULT 0,
  -- 1 = user must attach a payment screenshot when submitting the
  -- Transaction ID
  uploaded_by         TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_qr_settings_one_active
    ON qr_payment_settings(is_active) WHERE is_active = 1;
CREATE INDEX IF NOT EXISTS idx_qr_settings_created ON qr_payment_settings(created_at);

-- ── 2. Manual payment submission + verification columns ───────
ALTER TABLE transactions ADD COLUMN manual_submitted_at TEXT;
-- when the user submitted their Transaction ID (NULL until then)
ALTER TABLE transactions ADD COLUMN manual_paid_at TEXT;
-- user-declared payment date, if provided
ALTER TABLE transactions ADD COLUMN manual_proof_key TEXT;
-- R2 object key of the optional payment screenshot
ALTER TABLE transactions ADD COLUMN manual_proof_name TEXT;
ALTER TABLE transactions ADD COLUMN manual_reject_reason TEXT;
-- admin's rejection reason shown to the user
ALTER TABLE transactions ADD COLUMN manual_verified_by TEXT REFERENCES users(id) ON DELETE SET NULL;
-- admin user id that clicked Verify
ALTER TABLE transactions ADD COLUMN manual_verified_at TEXT;
-- verification timestamp

CREATE INDEX IF NOT EXISTS idx_transactions_manual_pending
    ON transactions(manual_submitted_at) WHERE gateway = 'manual';
CREATE INDEX IF NOT EXISTS idx_transactions_gateway_manual
    ON transactions(gateway, status);
