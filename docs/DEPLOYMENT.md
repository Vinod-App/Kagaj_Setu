# eKagajSetu — Production Deployment Runbook (Phase 8)

This is the operator guide for deploying eKagajSetu to production on
Cloudflare (Workers + D1 + R2) with the PDF bridge. **Every command
here has been reviewed; the sandbox verification covers everything
up to and including `wrangler deploy --dry-run`. The steps that
require a real Cloudflare account are marked ⟸ ACCOUNT.**

## 0. Prerequisites

- Cloudflare account with Workers paid plan (D1 + R2)
- `wrangler` CLI authenticated (`wrangler login`)
- (For PDF) A small container host for the PDF bridge — any VM,
  Fly.io, Render, or a Nepal-hosted server (data residency)

## 1. One-time resource creation ⟸ ACCOUNT

**These steps are executed ONCE. They are never part of CI and never
duplicated by deployment — the GitHub workflow fails if the
wrangler.jsonc bindings are still placeholders.**

```bash
cd mini-services/api

# D1 database (production)
wrangler d1 create kagazsetu
#   → copy the returned database_id into wrangler.jsonc

# R2 bucket (private generated documents)
wrangler r2 bucket create kagazsetu-documents
#   → put the bucket name into wrangler.jsonc

# Optional: a separate PREVIEW database for staging
wrangler d1 create kagazsetu-preview
```

Edit `wrangler.jsonc`:
- `database_id` ← from the create output
- `bucket_name` ← `kagazsetu-documents`
- `CORS_ORIGINS` ← **every** origin the frontend is served from,
  comma-separated, no trailing slash (e.g. `https://ekagajsetu.np,https://www.ekagajsetu.np`)

## 2. Secrets ⟸ ACCOUNT

```bash
# One-time Super Admin bootstrap (then removed or rotated)
wrangler secret put BOOTSTRAP_TOKEN

# PDF bridge (see §4)
wrangler secret put PDF_BRIDGE_URL
wrangler secret put PDF_BRIDGE_TOKEN

# Payment gateway credentials (production merchant accounts —
# alternatively configure per-gateway in the Admin Console →
# Payments, which stores them in D1 and takes precedence)
wrangler secret put ESEWA_PRODUCT_CODE
wrangler secret put ESEWA_SECRET_KEY
wrangler secret put KHALTI_SECRET_KEY
wrangler secret put CONNECTIPS_MERCHANT_ID
wrangler secret put CONNECTIPS_APP_ID
wrangler secret put IMEPAY_API_KEY
```

## 3. Migrations (additive only)

```bash
wrangler d1 migrations apply kagazsetu --remote
```

`d1 migrations apply` only runs **new** migration files
(`d1_migrations` tracks applied ones). It never drops tables and
never overwrites row data. Production records are preserved. The
same 13 files power local development, so parity is guaranteed.

## 4. PDF bridge (WeasyPrint)

Cloudflare Workers cannot host the Python/Pango PDF pipeline. Two
supported production topologies:

**A. Bridge mode (Workers + container):** deploy
`mini-services/api/scripts/pdf-bridge-server.ts` on a container host:

```bash
# on the container host
KS_BRIDGE_TOKEN=<same-as-PDF_BRIDGE_TOKEN> PORT=3100 bun scripts/pdf-bridge-server.ts
# front it with TLS (Caddy/nginx) and point PDF_BRIDGE_URL at it
```

Protocol: `POST /render` (text/html + Bearer token) → `application/pdf`.
The Workers API calls the bridge through
`src/lib/engine/pdf-registry.ts` and reports `pdf: ok` in
`/api/v1/health`.

**B. Single-runtime mode (Bun on a VM/container):** run the entire
API with `bun run start` (it registers the in-process WeasyPrint
renderer automatically) and front it with TLS. Simplest for a
Nepal-hosted, data-residency-first deployment.

**Behaviour without a bridge:** DOCX generation works everywhere;
PDF requests fail with an explicit `PDF_UNAVAILABLE` (501) error.
The API never fakes a PDF and never simulates payments in
production (`ENVIRONMENT=production` hard-locks both).

## 5. Deploy

```bash
# via CI (recommended): push to main — .github/workflows/deploy-api.yml
#   runs typecheck + tests, guards placeholders, applies migrations, deploys

# or manually:
wrangler deploy
```

## 6. Frontend

The Next.js app deploys to any Node host (or Cloudflare via
`@opennextjs`). Set `NEXT_PUBLIC_API_PORT=""` so the client calls
`/api/v1` on the same origin (no gateway port), and put the API
behind the same domain or add its origin to `CORS_ORIGINS`.

## 7. Custom domain + HTTPS ⟸ ACCOUNT

- Workers: add a Custom Domain to the `kagazsetu-api` worker
  (e.g. `api.ekagajsetu.np`) — HTTPS is automatic.
- Frontend: host on `https://ekagajsetu.np` (Cloudflare proxy = HTTPS).
- Cookies: production sets `Secure` + `SameSite=None` automatically
  (`COOKIE_SECURE=true`, `COOKIE_SAMESITE=None` in wrangler.jsonc).

## 8. First-run bootstrap

```bash
# from any machine with the BOOTSTRAP_TOKEN:
curl -X POST https://api.ekagajsetu.np/api/v1/auth/bootstrap \
  -H 'Content-Type: application/json' \
  -d '{"token":"<BOOTSTRAP_TOKEN>","full_name":"…","email":"…","password":"…"}'
```

Then log in through the footer **Office** login → Admin Console →
Staff to create the rest of the staff with proper roles.

## 9. Backups & restore

Local/Bun runtime:
```bash
bash scripts/db-backup.sh daily -r     # VACUUM INTO snapshot + R2 archive
bash scripts/db-restore.sh <snapshot> [--force]   # API must be STOPPED
```

Cloudflare D1: `wrangler d1 export kagazsetu --remote --output backup.sql`
(schedule via cron; retain per your data policy). The restore guard
refuses to swap a database under a running API (WAL corruption) —
verified the hard way in Phase 8 testing.

## 10. Post-deploy checklist

- [ ] `GET /api/v1/health` → `{"status":"ok"}`, `pdf: ok`
- [ ] Register + login via the frontend
- [ ] Admin login via footer Office login
- [ ] Generate a free document → PDF + DOCX download (Nepali renders)
- [ ] Checkout with a real gateway (Khalti test keys) → invoice paid
- [ ] `wrangler tail` shows request logs, no 5xx
- [ ] D1 `SELECT COUNT(*) FROM users` matches expectations
