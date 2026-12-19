# Phase 6 — Payment Test Report

**Suite:** `mini-services/api/scripts/verify-phase6.ts`
(`bun run verify:phase6`)

**Result: 90 / 90 checks passed — 0 failures**

Environment: development sandbox, API on `:3001`, SQLite/D1 local
adapter, R2-local storage. No real money moved — sandbox simulator +
signed webhook pipeline (identical to the production code path), plus a
temporary `ENVIRONMENT=production` instance for the guard tests.

> Browser end-to-end verification was additionally performed with a real
> Chromium session (login → billing screen with live DB data → renew →
> Khalti simulator checkout → approve → server-verified success panel →
> PDF receipt download → admin console price edit reflected on the public
> pricing API).

---

## Section results

| § | Section | Pass/Fail |
|---|---|---|
| 1 | DB-driven catalogues (gateways, plans w/ limits, service pricing, packages) | 9 / 0 |
| 2 | Free plan — instant activation, receipt, no payment | 5 / 0 |
| 3 | Paid subscription → simulator approve → server verify | 12 / 0 |
| 4 | Failed payment (decline, unpaid invoice, retry success) | 5 / 0 |
| 5 | Pending payment (stays pending, no activation) | 2 / 0 |
| 6 | Duplicate webhook callbacks (idempotent, no double credit) | 5 / 0 |
| 7 | Incorrect webhook signature (403, ledger, untouched txn) | 3 / 0 |
| 8 | Refund workflow (request → approve → process → refunded) | 6 / 0 |
| 9 | Expired subscription (lazy expiry + history event) | 2 / 0 |
| 10 | Free unlimited service (7× generation) | 1 / 0 |
| 11 | Paid document access (402 gate → pay → generate; no quota leakage) | 6 / 0 |
| 12 | Usage limit enforcement (monthly quota, pay_per_document never covered) | 4 / 0 |
| 13 | Upgrade / downgrade / renew / cancel + full plan history | 7 / 0 |
| 14 | Admin pricing control (price edit → public API, coupons, gateway policy) | 10 / 0 |
| 15 | Invoices/receipts PDFs + CSV statement | 4 / 0 |
| 16 | Cross-user data security | 4 / 0 |
| 17 | Production mode guard (simulator dead, unkeyed gateways refuse) | 5 / 0 |

## Notable verified behaviours

**Payments**
- `POST /payments/initiate` computes amounts **server-side**; identical
  invoice+gateway re-initiation reuses the pending transaction; explicit
  `idempotency_key` returns the same transaction.
- Simulator approve routes through the **signed webhook** → settlement →
  receipt (`RCP-…`) → subscription activation, all idempotent.
- A second valid success callback for a settled transaction is
  acknowledged with `duplicate_state: true` — exactly ONE success
  transaction exists per invoice after replay attacks.
- Forged signature → 403, `gateway_webhook_events.signature_valid = 0`,
  transaction untouched.
- Declined payment → transaction `failed` with reason, invoice unpaid,
  subscription stays `pending_payment`; retry succeeds and activates.
- Refund: user request → admin approve → process → transaction
  `refunded` (full amount), invoice `refunded`, refund record with
  gateway/manual reference.

**Entitlements & quotas**
- Free plan activates instantly with a paid zero invoice + receipt.
- Free service (`unlimited_free=1`) generated 7× without charge.
- `paid` service for a zero-quota user → 402 with server-computed price
  (Rs 1,500 for MOA/AOA) → after verified payment generation succeeds and
  usage is recorded as `advanced`/charged; the NEXT document of the same
  service is charged again (no quota leakage).
- With admin-lowered limits (advanced 2/month) the 3rd advanced document
  is blocked; `GET /subscriptions/usage` reports the exhausted window.
- `pay_per_document` service (Rs 3,500 court plaint) is **never** covered
  by an active subscription (402 for a subscriber).
- A failed render (template validation) consumes **no** quota, credit or
  payment slot — usage is recorded only after successful generation.

**Lifecycle**
- free → starter upgrade payable; plan switches on settlement.
- starter → free downgrade with full prorated credit applies immediately.
- free renewal instant + receipted; cancel → `cancelled` + auto-renew off
  + unpaid invoices voided; history records
  `upgraded/downgraded/renewed/cancelled/expired`.

**Admin control**
- Plan price edit (`1,499 → 1,599`) is visible on the **public** plans API
  immediately; restored afterwards.
- Coupon CRUD works; per-user redemption limit enforced (CONFLICT).
- Gateway secrets are masked in admin responses; production mode without
  keys → 409; PhonePe enable without Nepal merchant config → 409.
- Service pricing model switch (`paid ↔ pay_per_document`) propagates to
  the public service payload.

**Documents**
- Invoice + receipt PDFs are real WeasyPrint PDFs (`%PDF` magic bytes,
  ~18 KB) with bilingual content and PAID stamps.
- CSV statement has the documented header and TOTALS summary row.

**Security**
- Cross-user invoice read / foreign-invoice payment → 403; users see only
  their own transactions; admins see all.
- `ENVIRONMENT=production` instance: simulator page, decide endpoint and
  webhooks all → **403**; initiation through an unkeyed gateway → 409
  (“production deployments never simulate payments”).

## Issues found & fixed during verification

1. `subscription_events.event_type` CHECK rejected `upgrade`/`downgrade`
   (invoice kinds) — now mapped to `upgraded`/`downgraded`.
2. Frontend checkout navigation double-prefixed `/api/v1` — fixed.
3. Admin-billing routes were imported but not mounted — mounted.
4. Usage was recorded before generation succeeded (failed validations
   consumed quota) — recording moved after successful generation.
5. Body-less POSTs (`renew`/`cancel`) failed JSON parsing — empty body
   now parses as `{}`.
6. PDF renderer picked a system python without WeasyPrint — resolver now
   prefers the deployment venv.
7. `/subscriptions/me` hid `pending_payment` subscriptions — now
   surfaces the newest pending one with its unpaid invoice.

## Sample artifacts

- Receipt PDF: `download/test-receipt.pdf` (18,534 bytes, PDF 1.7)
- Invoice PDF: `download/test-invoice.pdf` (17,852 bytes, PDF 1.7)
- Statement CSV (excerpt):

```
date,type,invoice,user,gateway,status,amount_npr,refunded_npr
"2026-11-18T08:03:53Z","payment","INV-20261118-0001","demo@ekagajsetu.np","khalti","success","1350","0"
"…","TOTALS",,,,,"collected=19851,refunded=0,net=19851"
```
