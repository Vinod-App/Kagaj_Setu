# eKagajSetu — कागज सेतु

**Nepal government document automation SaaS.** Every official paper —
company registration, MOA/AOA, applications, court documents, share
transfers — generated in minutes, in Nepali and English, with
Bikram Sambat dates, office-specific formats and numbered documents.

| | |
|---|---|
| **Frontend** | Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · TanStack Query · Zustand |
| **API** | Hono 4 on **dual runtime**: Bun (local dev / self-hosted) and **Cloudflare Workers** (production) — one codebase, one test suite |
| **Database** | Cloudflare **D1** (SQLite) — 18 migrations, 69 tables, full FK integrity |
| **Storage** | Cloudflare **R2** — private per-document keys (owner-checked downloads) |
| **Auth** | HTTP-only cookie sessions (PBKDF2, sha256-hashed tokens, sliding renewal) + CSRF double-submit |
| **RBAC** | 9 roles · 68 permissions · per-module restrictions, enforced server-side on every route |
| **Payments** | eSewa ePay v2 · Khalti ePayment v2 · ConnectIPS · IME Pay — signature-validated webhooks, idempotent settlement, server-side pricing |
| **Documents** | WeasyPrint PDF (embedded Devanagari subsets) + editable DOCX (Nirmala UI / Noto Sans Devanagari) |

## Repository layout

```
src/                        Next.js frontend (the eKagajSetu app shell)
  arena/                    screens: Portal, Auth, Dashboard, Wizard, Editor,
                            Companies, Billing, Admin*, Search, PageView, Mobile
  lib/api/                  API client + typed hooks (cookie session, CSRF)
  lib/engine/               shared template engine types + Bikram Sambat calendar
mini-services/api/          THE API SERVICE (dual-runtime)
  src/routes/               41 modules: auth, users, companies, services,
                            templates, documents, processes, compliance,
                            payments, subscriptions, admin*, cms, support…
  src/lib/                  auth, billing, gateways, storage, ratelimit,
                            audit, notify, engine (pdf/docx/render/nepali)
  src/db/migrations/        0018 SQL migrations (D1 + local SQLite)
  src/db/seed*.ts           idempotent seed scripts (INSERT OR IGNORE)
  src/adapters/             D1/R2 local adapters for the Bun runtime
  src/worker.ts             Cloudflare Workers entry point
  scripts/                  audit-db, db-backup/restore, pdf-bridge-server,
                            bootstrap-admin, verify-phase*
  tests/                    unit + integration suites (bun test)
docs/                       per-phase engineering docs and reports
.github/workflows/          CI (typecheck + tests) and deploy pipeline
```

## Local development

```bash
# 1. Frontend (Next.js, port 3000)
bun install
bun run dev

# 2. API service (Bun, port 3001 — migrations + seeds apply on boot)
cd mini-services/api
bun install
cp .env.example .env      # optional; defaults work for development
bun run dev

# 3. First Super Admin (one-time, needs BOOTSTRAP_TOKEN)
BOOTSTRAP_TOKEN=<random> bun run bootstrap
```

The frontend reaches the API through the gateway at
`/api/v1?…` — see `src/lib/api/client.ts`. In a single-origin
deployment (Workers) the same path is served by the Worker itself.

## Testing

```bash
cd mini-services/api
bun run typecheck         # strict TS, zero errors
bun run test              # 43 tests: unit + full in-process integration
bun run audit:db          # database audit (integrity, FKs, indexes, dupes)
```

The integration suite boots the **real** `createApp()` against a
throwaway database and proves: registration/login/lockout, CSRF,
RBAC matrix, cross-user isolation, SQL-injection resistance,
DOCX + PDF generation (PK/`%PDF` magic, Devanagari), the full
payment flow (signed webhook → settled invoice → RCP receipt →
idempotent replay rejection), forged-signature and amount-tampering
rejection, upload validation (413/415), support tickets and the
audit trail.

## Production deployment (Cloudflare)

See **`docs/DEPLOYMENT.md`** for the full runbook. Summary:

```bash
cd mini-services/api
wrangler d1 create kagazsetu                 # put the id in wrangler.jsonc
wrangler r2 bucket create kagazsetu-documents
wrangler d1 migrations apply kagazsetu --remote   # migrations ONLY — never
                                                  # overwrites row data
wrangler secret put BOOTSTRAP_TOKEN
wrangler secret put PDF_BRIDGE_URL           # PDF rendering bridge (see docs)
wrangler secret put PDF_BRIDGE_TOKEN
wrangler deploy
```

**PDF note:** the production-grade PDF pipeline (WeasyPrint +
Pango/HarfBuzz Devanagari shaping) needs a process runtime, which
Workers cannot host. Deploy `scripts/pdf-bridge-server.ts` on any
container host (or run the whole API on the Bun runtime) and point
`PDF_BRIDGE_URL` at it. DOCX generation is pure JavaScript and
works on every runtime. The API **refuses to simulate** PDFs or
payments in production — a missing bridge returns an explicit
`PDF_UNAVAILABLE` error, never a fake file.

## Tracked vs. never committed

**Never committed:** secrets, `.env*` files (only `.env.example`
templates), backups, SQLite shared-memory files (`*.db-shm`),
build output. CI re-checks every push.

**Intentionally tracked (sandbox persistence model):** the seeded
database `mini-services/api/data/kagazsetu.db`, the R2 object store
`mini-services/api/data/r2/` and `db/custom.db`. This environment
persists the project **through git** — ignored files are dropped on
reopen — so the document state ships with the repo. **Public GitHub
forks should exclude them** (the zip ships them; for a public push
use `SKIP_DB=1 ./scripts/push-to-github.sh <url>`), and CI only
tolerates exactly those two paths for databases.

## License

Proprietary — eKagajSetu.
