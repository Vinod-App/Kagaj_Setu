-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0011: Phase 6 subscription, pricing
-- and payment-gateway billing core.
--
-- • subscription_plans  + duration / unlimited_usage / limits_json
--                       / renewal rules / trial days
-- • services            + pricing_type (free | paid |
--                       subscription_included | pay_per_document)
--                       + unlimited_free
-- • subscriptions       rebuild: + 'pending_payment' status,
--                       cancelled_at, coupon_code, source_invoice_id
-- • invoices            rebuild: + 'refunded' status, kind,
--                       line_items_json, coupon_code, receipt_no,
--                       refunded_npr, description_json
-- • transactions        rebuild: extended gateway whitelist,
--                       idempotency_key, failure_reason,
--                       refunded_npr, verified_at,
--                       verification_method, checkout_payload_json,
--                       product_code, gateway_order_ref
-- • usage_records       + period_key / document_type (quota windows)
-- • NEW payment_gateways, coupons, coupon_redemptions, discounts,
--       pricing_items, refunds, gateway_webhook_events,
--       subscription_events
--
-- Runs in parent-table rebuild mode (see migrate.ts): subscriptions,
-- invoices and transactions are parents of each other / of new
-- tables, so the whole script applies with foreign_keys OFF +
-- legacy_alter_table ON (identical technique to 0005's users
-- rebuild); PRAGMA foreign_key_check must be clean afterwards.
-- ═══════════════════════════════════════════════════════════════
-- @ekagajsetu:foreign-keys-off

-- ── 1. subscription_plans — pricing / quota / renewal control ──
ALTER TABLE subscription_plans ADD COLUMN duration_days INTEGER;
-- Custom plan duration in days (overrides billing_period arithmetic
-- when set — used by admin-defined custom packages).
ALTER TABLE subscription_plans ADD COLUMN unlimited_usage INTEGER NOT NULL DEFAULT 0;
-- 1 = ignore every numeric limit in limits_json (admin-controlled
-- "unlimited usage" switch).
ALTER TABLE subscription_plans ADD COLUMN limits_json TEXT;
-- Machine-readable limits: {"advanced_monthly":-1,"advanced_daily":-1,
-- "free_daily":5,"seats":1,"clients":3,"pdf_daily":5,"docx":false}
-- (-1 = unlimited). quota_json stays the display dictionary.
ALTER TABLE subscription_plans ADD COLUMN renewal_grace_days INTEGER NOT NULL DEFAULT 0;
-- Days after ends_at the plan still honours quota before hard expiry.
ALTER TABLE subscription_plans ADD COLUMN auto_renew_default INTEGER NOT NULL DEFAULT 1;
-- Default auto_renew value for new subscriptions on this plan.
ALTER TABLE subscription_plans ADD COLUMN trial_days INTEGER NOT NULL DEFAULT 0;

-- ── 2. services — free / paid / subscription / per-document ────
ALTER TABLE services ADD COLUMN pricing_type TEXT NOT NULL DEFAULT 'paid'
  CHECK(pricing_type IN ('free','paid','subscription_included','pay_per_document'));
-- free                 → never charged
-- paid                 → covered by an active subscription quota OR
--                        charged per document (service.price_npr)
-- subscription_included → only usable with an active subscription,
--                        consumes plan quota, never billed per doc
-- pay_per_document     → always billed service.price_npr per
--                        generated document (never quota-covered)
ALTER TABLE services ADD COLUMN unlimited_free INTEGER NOT NULL DEFAULT 0;
-- For free services: 1 = unlimited generation for everyone.

-- ── 3. subscriptions rebuild (adds pending_payment lifecycle) ──
CREATE TABLE subscriptions_phase6 (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id         TEXT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  status          TEXT NOT NULL DEFAULT 'pending_payment'
                  CHECK(status IN ('pending_payment','active','expired','cancelled','past_due')),
  billing_period  TEXT NOT NULL DEFAULT 'monthly' CHECK(billing_period IN ('daily','weekly','monthly','yearly')),
  starts_at       TEXT NOT NULL,
  ends_at         TEXT,
  auto_renew      INTEGER DEFAULT 1,
  coupon_code     TEXT,
  cancelled_at    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
INSERT INTO subscriptions_phase6
  (id, user_id, plan_id, status, billing_period, starts_at, ends_at, auto_renew,
   coupon_code, cancelled_at, created_at, updated_at)
SELECT id, user_id, plan_id, status, billing_period, starts_at, ends_at, auto_renew,
       NULL, NULL, created_at, updated_at
  FROM subscriptions;
DROP TABLE subscriptions;
ALTER TABLE subscriptions_phase6 RENAME TO subscriptions;
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_id ON subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status  ON subscriptions(status);

-- ── 4. invoices rebuild (line items, coupons, receipts) ────────
CREATE TABLE invoices_phase6 (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  invoice_no      TEXT NOT NULL UNIQUE,
  kind            TEXT NOT NULL DEFAULT 'subscription'
                  CHECK(kind IN ('subscription','renewal','upgrade','downgrade','document','package')),
  description_json TEXT,
  line_items_json TEXT NOT NULL DEFAULT '[]',
  subtotal_npr    INTEGER NOT NULL DEFAULT 0,
  discount_npr    INTEGER DEFAULT 0,
  coupon_code     TEXT,
  tax_npr         INTEGER NOT NULL DEFAULT 0,
  total_npr       INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'unpaid'
                  CHECK(status IN ('unpaid','paid','void','overdue','refunded')),
  receipt_no      TEXT UNIQUE,
  issued_at       TEXT,
  due_at          TEXT,
  paid_at         TEXT,
  refunded_npr    INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT
);
INSERT INTO invoices_phase6
  (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
   subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, receipt_no,
   issued_at, due_at, paid_at, refunded_npr, created_at, updated_at)
SELECT id, user_id, subscription_id, invoice_no, 'subscription', NULL,
       JSON_ARRAY(JSON_OBJECT('label','Subscription','amount_npr',total_npr)),
       total_npr, discount_npr, NULL, tax_npr, total_npr, status, NULL,
       issued_at, due_at, paid_at, 0, created_at, updated_at
  FROM invoices;
DROP TABLE invoices;
ALTER TABLE invoices_phase6 RENAME TO invoices;
CREATE INDEX IF NOT EXISTS idx_invoices_user_id         ON invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_subscription_id ON invoices(subscription_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status          ON invoices(status);

-- ── 5. transactions rebuild (real gateway lifecycle) ───────────
CREATE TABLE transactions_phase6 (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id  TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  invoice_id       TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  document_id      TEXT,
  gateway          TEXT NOT NULL
                   CHECK(gateway IN ('esewa','khalti','connectips','ime_pay',
                                     'mobile_banking','phonepe','manual')),
  gateway_txn_ref  TEXT UNIQUE,
  gateway_order_ref TEXT,
  product_code     TEXT,
  idempotency_key  TEXT UNIQUE,
  amount_npr       INTEGER NOT NULL,
  currency         TEXT NOT NULL DEFAULT 'NPR',
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK(status IN ('pending','success','failed','refunded')),
  failure_reason   TEXT,
  refunded_npr     INTEGER NOT NULL DEFAULT 0,
  verified_at      TEXT,
  verification_method TEXT
                   CHECK(verification_method IS NULL OR verification_method IN
                   ('gateway_lookup','gateway_signature','sandbox_simulator','manual')),
  raw_payload_json TEXT,
  checkout_payload_json TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT
);
INSERT INTO transactions_phase6
  (id, user_id, subscription_id, invoice_id, document_id, gateway, gateway_txn_ref,
   gateway_order_ref, product_code, idempotency_key, amount_npr, currency, status,
   failure_reason, refunded_npr, verified_at, verification_method, raw_payload_json,
   checkout_payload_json, created_at, updated_at)
SELECT id, user_id, subscription_id, invoice_id, document_id, gateway, gateway_txn_ref,
       NULL, NULL, NULL, amount_npr, currency, status, NULL,
       CASE WHEN status = 'refunded' THEN amount_npr ELSE 0 END,
       CASE WHEN status = 'success' THEN updated_at ELSE NULL END,
       CASE WHEN status IN ('success','refunded') THEN 'sandbox_simulator' ELSE NULL END,
       raw_payload_json, NULL, created_at, updated_at
  FROM transactions;
DROP TABLE transactions;
ALTER TABLE transactions_phase6 RENAME TO transactions;
CREATE INDEX IF NOT EXISTS idx_transactions_user_id         ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status          ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_subscription_id ON transactions(subscription_id);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice_id      ON transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_transactions_document_id     ON transactions(document_id);
CREATE INDEX IF NOT EXISTS idx_transactions_gateway         ON transactions(gateway);

-- ── 6. usage_records — quota window keys ───────────────────────
ALTER TABLE usage_records ADD COLUMN period_key TEXT;
-- 'YYYY-MM-DD' daily · 'YYYY-Www' weekly · 'YYYY-MM' monthly window.
ALTER TABLE usage_records ADD COLUMN document_type TEXT DEFAULT 'free'
  CHECK(document_type IN ('free','advanced'));
-- Whether the generation consumed the free tier or advanced quota.
CREATE INDEX IF NOT EXISTS idx_usage_records_period ON usage_records(user_id, period_key);

-- ── 7. payment gateways (admin-configured, DB-driven) ──────────
CREATE TABLE IF NOT EXISTS payment_gateways (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE
              CHECK(code IN ('esewa','khalti','connectips','ime_pay',
                             'mobile_banking','phonepe')),
  name        TEXT NOT NULL,
  is_enabled  INTEGER NOT NULL DEFAULT 0,
  mode        TEXT NOT NULL DEFAULT 'sandbox' CHECK(mode IN ('sandbox','production')),
  config_json TEXT NOT NULL DEFAULT '{}',
  -- Keys/merchants per gateway (stored as JSON; secrets masked in
  -- API responses). Sandbox mode uses official sandbox endpoints +
  -- the local checkout simulator when live keys are absent.
  note        TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);

-- ── 8. coupons ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS coupons (
  id               TEXT PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  description      TEXT,
  discount_type    TEXT NOT NULL CHECK(discount_type IN ('percent','fixed')),
  value            INTEGER NOT NULL CHECK(value >= 0),
  max_redemptions  INTEGER CHECK(max_redemptions IS NULL OR max_redemptions >= 0),
  redeemed_count   INTEGER NOT NULL DEFAULT 0,
  per_user_limit   INTEGER NOT NULL DEFAULT 1 CHECK(per_user_limit >= 0),
  min_amount_npr   INTEGER NOT NULL DEFAULT 0,
  applies_json     TEXT NOT NULL DEFAULT '[]',
  -- Empty array = all plans; otherwise list of plan slugs.
  starts_at        TEXT,
  ends_at          TEXT,
  is_active        INTEGER NOT NULL DEFAULT 1,
  created_by       TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id           TEXT PRIMARY KEY,
  coupon_id    TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invoice_id   TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  discount_npr INTEGER NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(coupon_id, user_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_id ON coupon_redemptions(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user_id   ON coupon_redemptions(user_id);

-- ── 9. discounts (rule-based, no code entry) ───────────────────
CREATE TABLE IF NOT EXISTS discounts (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK(type IN ('percent','fixed')),
  value       INTEGER NOT NULL CHECK(value >= 0),
  scope       TEXT NOT NULL DEFAULT 'all'
              CHECK(scope IN ('all','plan','service')),
  target_slug TEXT,
  starts_at   TEXT,
  ends_at     TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);

-- ── 10. pricing items — document pricing + custom packages ─────
CREATE TABLE IF NOT EXISTS pricing_items (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  kind        TEXT NOT NULL CHECK(kind IN ('document','package')),
  name_json   TEXT NOT NULL,
  desc_json   TEXT,
  service_id  TEXT REFERENCES services(id) ON DELETE CASCADE,
  price_npr   INTEGER NOT NULL CHECK(price_npr >= 0),
  limits_json TEXT NOT NULL DEFAULT '{}',
  is_active   INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_pricing_items_kind ON pricing_items(kind);

-- ── 11. refunds ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refunds (
  id             TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
  invoice_id     TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_npr     INTEGER NOT NULL CHECK(amount_npr > 0),
  reason         TEXT,
  status         TEXT NOT NULL DEFAULT 'requested'
                 CHECK(status IN ('requested','approved','rejected','processed','failed')),
  requested_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  processed_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  gateway_ref    TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_refunds_transaction_id ON refunds(transaction_id);
CREATE INDEX IF NOT EXISTS idx_refunds_user_id        ON refunds(user_id);
CREATE INDEX IF NOT EXISTS idx_refunds_status         ON refunds(status);

-- ── 12. gateway webhook events (idempotency ledger) ────────────
CREATE TABLE IF NOT EXISTS gateway_webhook_events (
  id              TEXT PRIMARY KEY,
  gateway         TEXT NOT NULL,
  event_type      TEXT,
  signature_valid INTEGER NOT NULL DEFAULT 0,
  payload_hash    TEXT NOT NULL UNIQUE,
  transaction_id  TEXT,
  status_before   TEXT,
  status_after    TEXT,
  raw_body        TEXT,
  received_at     TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at    TEXT,
  error           TEXT
);
CREATE INDEX IF NOT EXISTS idx_gateway_webhook_events_gateway ON gateway_webhook_events(gateway);
CREATE INDEX IF NOT EXISTS idx_gateway_webhook_events_txn     ON gateway_webhook_events(transaction_id);

-- ── 13. subscription events (plan history) ─────────────────────
CREATE TABLE IF NOT EXISTS subscription_events (
  id              TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type      TEXT NOT NULL
                  CHECK(event_type IN ('created','activated','upgraded','downgraded',
                                       'renewed','cancelled','expired','payment_failed',
                                       'payment_settled','auto_renew_changed')),
  from_plan_slug  TEXT,
  to_plan_slug    TEXT,
  invoice_id      TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  note            TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_subscription_events_subscription_id ON subscription_events(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscription_events_user_id        ON subscription_events(user_id);

-- ── 14. receipts sequence helper (system_settings driven) ──────
INSERT OR IGNORE INTO system_settings (key, value_json, type, description, updated_at)
VALUES ('receipt_sequence', '0', 'number', 'Last issued receipt sequence (RCP-YYYYMMDD-XXXX)', datetime('now'));
