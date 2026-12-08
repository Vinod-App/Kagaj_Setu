# Phase 6 — Subscription, Pricing & Payment Gateway Integration

Complete subscription and billing engine with real Nepal payment gateway
integrations, server-side payment verification, refunds, invoices/receipts
(PDF) and a fully database-driven pricing model.

> **Design rule enforced everywhere:** every price, quota, limit, coupon and
> gateway configuration lives in the database. No component hardcodes
> prices — the bundled prototype values act only as first-paint
> placeholders and as editable seed rows.

---

## What was built

### 1. Admin pricing control (all database-driven)

| Capability | Where |
|---|---|
| Free / Daily / Weekly / Monthly / Yearly plan prices | `subscription_plans.price_*` |
| Custom plan duration (`duration_days` override) | `subscription_plans.duration_days` |
| Usage limits (advanced monthly/daily, free daily, seats, clients, PDF/day, DOCX) | `subscription_plans.limits_json` |
| Unlimited usage switch | `subscription_plans.unlimited_usage` |
| Renewal rules (grace days, default auto-renew, trial days) | `subscription_plans.renewal_grace_days` / `auto_renew_default` / `trial_days` |
| Individual document pricing | `pricing_items` (kind `document`, linked to a service) |
| Custom packages (N-document credit packs) | `pricing_items` (kind `package`) |
| Coupons (percent/fixed, windows, redemption caps, per-user limits, plan scoping) | `coupons` + `coupon_redemptions` |
| Rule-based discounts (all/plan/service scope) | `discounts` |
| Service-specific pricing model | `services.pricing_type` + `price_npr` + `unlimited_free` |

Admin endpoints: `/api/v1/admin/plans`, `/admin/coupons`, `/admin/discounts`,
`/admin/pricing-items`, `/admin/services-pricing`, `/admin/gateways`,
`/admin/billing/stats`, `/admin/webhook-events`, `/admin/refunds`.

Admin UI (preserved design, new capability tabs): **Pricing & Plans
Manager → Plans & pricing · Coupons · Packages & docs · Service pricing ·
Gateways · Discounts**.

### 2. Free service rules

Every service carries one of four billing models:

| `pricing_type` | Behaviour |
|---|---|
| `free` | Never charged. `unlimited_free = 1` → unlimited generation for everyone (the seeded default); otherwise the plan's free-daily window applies |
| `paid` | Covered by an active subscription's advanced quota; without quota → charged `price_npr` per document |
| `subscription_included` | Usable only with an active subscription (never billed per document) |
| `pay_per_document` | Always charged per document — never covered by any subscription |

Users are never charged for free services.

### 3. Payment gateways (official protocols)

- **eSewa ePay v2** — HMAC-SHA256 signature over
  `total_amount,transaction_uuid,product_code`, form checkout, server-side
  transaction-status lookup.
- **Khalti ePayment v2** — `initiate` / `lookup` REST API with secret-key
  auth (paisa amounts), signed callbacks, refund API.
- **ConnectIPS** — creditor initiate API with SHA256-signed payload;
  validation API for status (also backs the aggregated **Mobile Banking**
  channel).
- **IME Pay** — token → initiate → hosted checkout → status API.
- **PhonePe** — **disabled by default**; the admin API refuses to enable it
  until a suitable Nepal merchant integration is configured and verified.

Gateway configuration is per-gateway (`sandbox` / `production` mode +
credential fields, secrets masked in responses). Without credentials a
gateway in sandbox mode routes through the **local checkout simulator**
(development only — see below).

### 4. Payment security

- Amounts are computed **server-side** from invoices/services — the client
  never states a price.
- **Initiation** is idempotent (explicit `idempotency_key` + natural
  reuse of a pending transaction per invoice+gateway).
- **Verification** happens only through the gateway's official mechanism
  (status lookup / signature validation). The frontend's `POST
  /payments/:id/verify` never trusts browser parameters.
- **Webhooks** are signature-validated and hash-idempotent
  (`gateway_webhook_events.payload_hash` UNIQUE) — duplicate callbacks are
  acknowledged, never double-processed.
- Settlement (`settleTransaction`) is the single path that marks invoices
  paid, issues receipts, activates/renews subscriptions and grants package
  credits. It is itself idempotent.
- **Failed transactions** keep invoices unpaid; users can retry.
- **Reconciliation**: `POST /payments/:id/reconcile` (admin) re-checks any
  transaction against the gateway.
- **Refund workflow**: user request → admin approve → admin process (real
  gateway refund API when keys are live; manual reference otherwise) →
  transaction/invoice refunded amounts updated.
- **Production guarantee**: `ENVIRONMENT=production` disables the simulator
  entirely (page, decide, webhooks → 403) and refuses initiation through
  any gateway without complete credentials. Production payments are never
  simulated.

### 5. Invoices & receipts

- Invoices with line items, coupon codes, discounts, prorated credits
  (plan changes), kinds (`subscription`, `renewal`, `upgrade`,
  `downgrade`, `document`, `package`).
- Receipts (`RCP-YYYYMMDD-NNNN`) issued automatically on settlement.
- **PDF invoices and receipts** rendered through the same WeasyPrint
  pipeline as government documents (bilingual, A4, PAID/UNPAID stamp).
- **CSV financial statements** (`GET /payments/statement`) with totals —
  per user, or all users for admins (`scope=all`).

### 6. Subscription management

`activate` (instant for free plans, on verified payment for paid) ·
`upgrade` / `downgrade` (prorated credit, applied immediately when
nothing is due, on settlement otherwise) · `renew` (stacks from the
current end date) · `cancel` (voids unpaid invoices, stops auto-renew) ·
lazy `expire` with per-plan grace periods · usage tracking
(`GET /subscriptions/usage`) · remaining quota · full plan history
(`GET /subscriptions/history`).

### 7. Payment dashboard (real data)

- **Billing & Plans screen** — current plan, live usage meters (advanced
  monthly/daily, free daily, package credits, seats), pending invoices,
  real payment methods, hosted-checkout payment flow with server-verified
  return handling, real invoice history with PDF downloads and CSV
  export. Design preserved 1:1 from the approved prototype.
- **Admin → Payments** — live stats (collected today/total, success
  rate, refunds), gateway-filtered transaction table with reconciliation,
  refund workflow, gateway health, webhook ledger, monthly collection.

---

## Database changes (migration `0011_phase6_billing.sql`)

- `subscription_plans` + duration/unlimited/limits/renewal/trial columns
- `services` + `pricing_type` / `unlimited_free`
- `subscriptions` rebuilt with `pending_payment` lifecycle + `coupon_code`
- `invoices` rebuilt with kinds, line items, coupons, receipts, refunds
- `transactions` rebuilt with gateway refs, idempotency keys, failure
  reasons, refund amounts, verification metadata
- `usage_records` + `period_key` / `document_type` (quota windows)
- New: `payment_gateways`, `coupons`, `coupon_redemptions`, `discounts`,
  `pricing_items`, `refunds`, `gateway_webhook_events`,
  `subscription_events`

Seed (`seed-phase6.ts`, marker-guarded, idempotent): gateway catalogue,
service pricing model derivation, plan limits, sample coupons/discounts/
packages (editable seed values from the approved prototype copy).

## Key files

```
mini-services/api/src/
  db/migrations/0011_phase6_billing.sql     schema
  db/seed-phase6.ts                         seed catalogue
  lib/billing.ts      pricing engine, entitlement, settlement, usage
  lib/gateways.ts     eSewa/Khalti/ConnectIPS/IME adapters + simulator
  routes/payments.ts  initiate/verify/webhooks/refunds/invoices/PDFs/CSV
  routes/subscriptions.ts                   full lifecycle
  routes/admin-billing.ts                   admin pricing control
  routes/documents.ts  billing gate on generate
  routes/services.ts   pricing model exposure
  scripts/verify-phase6.ts                  90-check test matrix
src/lib/api/phase6-hooks.ts                 frontend hooks
src/arena/screens/Billing.tsx               user billing (rewired)
src/arena/screens/AdminOps.tsx              PlansManager + PaymentsOps (rewired)
```

## Running the tests

```bash
cd mini-services/api
bun run verify:phase6     # 90 checks — see docs/phase6/TEST-REPORT.md
```

## Gateway configuration

See [GATEWAY-CONFIG.md](./GATEWAY-CONFIG.md) for sandbox credentials and
the production go-live checklist.
