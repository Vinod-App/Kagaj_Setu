# Phase 6 — Payment Gateway Configuration (Sandbox & Production)

Gateway credentials are **admin-managed in the database**
(`payment_gateways.config_json`) — Admin Console → Pricing & Plans →
Gateways. Environment variables (`ESEWA_SECRET_KEY`, `KHALTI_SECRET_KEY`,
`CONNECTIPS_MERCHANT_ID`, `CONNECTIPS_APP_ID`, `IMEPAY_API_KEY`) only
pre-fill missing keys; database values always win.

**Rule:** test with sandbox credentials first. The checkout simulator is
available ONLY in development without keys — production never simulates.

---

## eSewa (ePay v2)

| Field | Sandbox | Production |
|---|---|---|
| `product_code` | `EPAYTEST` | your merchant product code |
| `secret_key` | eSewa developer sandbox secret | production merchant secret |

- Sandbox merchant portal: <https://developer.esewa.com.np> (create a
  sandbox merchant to obtain the secret key; `EPAYTEST` works for the
  public sandbox checkout).
- Flow implemented: HMAC-SHA256 signature over
  `total_amount=…,transaction_uuid=…,product_code=…` (base64) → form POST
  to `…/api/epay/main/v2/form` → payer returns to our `/payments/return/esewa`
  → **server-side status lookup** `GET …/api/epay/transaction/status/`
  decides settlement (the return payload is never trusted alone).
- Production endpoints: `https://epay.esewa.com.np` (form + status).

## Khalti (ePayment v2)

| Field | Sandbox | Production |
|---|---|---|
| `secret_key` | `test_secret_key_…` from the Khalti merchant dashboard (Sandbox → Keys) | live secret key |
| `public_key` | test public key | live public key |

- Dashboard: <https://merchant.khalti.com> — the same API host
  (`https://a.khalti.com/api/v2/epayment/`) serves test and live; the key
  determines the mode.
- Flow implemented: `POST …/initiate/` (amount in **paisa**,
  `purchase_order_id` = our transaction id) → redirect to
  `payment_url` → return → **`POST …/lookup/` with `pidx`** decides
  settlement. Callbacks are validated with the
  `Signature` header (HMAC-SHA256 of the raw body with the secret key).
- Refunds: `POST …/epayment/refund/` (used by the admin refund workflow
  when live keys are set).

## ConnectIPS (also backs “Mobile Banking”)

| Field | Meaning |
|---|---|
| `merchant_id` | ConnectIPS merchant ID (issued after bank onboarding) |
| `app_id` | Application ID registered in the merchant portal |
| `password` | Merchant password used to derive the TOKEN |
| `private_key` | Merchant certificate/private key material if issued |

- Onboarding: <https://connectips.com> → merchant enrollment with your
  bank (requires a settlement account).
- Endpoints: UAT `https://uat.clientapi.connectips.com:7443` /
  production `https://clientapi.connectips.com`. The initiate payload
  (MERCHANTID, APPID, TXNDATE, REFID, TXNID, TXNAMT in paisa, CURRENCYID
  `N24`) is signed (SHA-256 keyed with the merchant password → base64
  TOKEN). Status is verified through the creditor validation API before
  any settlement.
- The **Mobile Banking** channel uses the same ConnectIPS aggregation —
  configure its own merchant credentials if you provision a second
  merchant, otherwise keep one config.

## IME Pay

| Field | Meaning |
|---|---|
| `api_key` | API key from IME Pay merchant support |
| `module` | Module name agreed with IME Pay (default `KAGAZSETU`) |

- Onboarding via IME Pay merchant services; staging host
  `https://stg.imepay.com.np:8062` (production host is issued with the
  agreement). Flow: token → `WebPayment/Initiate` → hosted checkout →
  `WebPayment/Status` verification.

## PhonePe — policy

PhonePe is an India-focused processor with **no generally available Nepal
merchant programme**. It ships DISABLED and the admin API rejects enabling
it until a suitable Nepal merchant integration is configured
(`merchant_id` + `salt_key` + `salt_index`) **and** verified. When a Nepal
route exists, complete the credential fields, switch mode, and test in
sandbox before enabling.

---

## Sandbox mode (default)

1. Admin → Pricing & Plans → **Gateways** → Configure.
2. Enter the gateway's **sandbox/test credentials**.
3. Leave mode = `sandbox`. Payments run against the gateway's official
   sandbox (eSewa `rc-` hosts, Khalti test keys, ConnectIPS UAT).
4. **Without any keys** (fresh install), the same UI flow runs through the
   local **checkout simulator** — a hosted page that exercises the REAL
   pipeline (signed webhook → hash-idempotent settlement → server-side
   verify) with Approve / Fail / Keep-pending actions. This is how the
   90-check test matrix runs without external accounts.

## Production go-live checklist

1. Obtain production credentials from each gateway (merchant agreements,
   settlement bank accounts).
2. Admin → Gateways → Configure → paste production keys → set mode
   `production`. The API refuses production mode while keys are
   incomplete, and refuses `ENVIRONMENT=production` deployments for any
   unkeyed gateway.
3. Set service env (Cloudflare vars or `.env`):
   - `ENVIRONMENT=production`
   - `PUBLIC_BASE_URL=https://api.yourdomain.np` (return/callback URLs)
   - `FRONTEND_URL=https://app.yourdomain.np`
   - Optional `*_SECRET_KEY` / `*_MERCHANT_ID` vars as bootstrap.
4. Register the webhook endpoints with each gateway (if subscribed):
   `https://…/api/v1/payments/webhooks/{esewa|khalti|connectips|ime_pay}`.
5. Run a **small real transaction** end-to-end (NPR 10), confirm:
   invoice → receipt PDF → webhook ledger entry (`signature_valid = 1`)
   → refund it. Only then raise price points.
6. Confirm the simulator is dead in production:
   `/api/v1/payments/simulator/*` → 403 (verified by test §17).

## Security invariants (enforced in code, verified by tests)

- Settlement only after server-side gateway lookup or validated signature.
- Webhook idempotency by payload hash; duplicate callbacks never
  double-credit.
- Per-document payments unlock exactly one document (no quota leakage).
- Refunds update transaction/invoice refunded amounts; full refunds mark
  both `refunded`.
- Cross-user payment/invoice access is rejected.
