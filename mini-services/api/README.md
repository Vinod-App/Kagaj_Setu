# eKagajSetu API (Phase 1 — backend foundation)

Nepal Government Document Automation SaaS — production backend foundation.

**Dual-runtime, single codebase:**

| Runtime | Entry | D1 database | R2 storage |
|---|---|---|---|
| Local dev (Bun) | `index.ts` | `src/adapters/d1-local.ts` over `bun:sqlite` | `src/adapters/r2-local.ts` over `data/r2/` |
| Cloudflare Workers | `src/worker.ts` | real `c.env.DB` D1 binding | real `c.env.BUCKET` R2 binding |

The same Hono app (`src/app.ts`) runs in both — bindings are injected via
`app.fetch(request, env, ctx)`, so `c.env.DB` / `c.env.BUCKET` work
identically everywhere. Dependencies: **hono** + **zod** only.

## Quickstart (local)

```bash
cd mini-services/api
bun install                 # hono + zod (dev: @types/bun, typescript)
bun run seed:extract        # regenerate src/db/seed-data.json from the approved
                            # frontend dictionary (upload/ekagajsetu-audit/src/lib/data.ts)
bun run dev                 # bun --hot index.ts  ->  http://localhost:3001
```

The first start applies all migrations and seeds dev data automatically
(idempotent — restart-safe, never duplicates). A reverse proxy forwards
`/api/v1/*?XTransformPort=3001` to the service; unknown query params
(like `XTransformPort`) are ignored.

Useful commands:

```bash
bun run db:migrate:local    # bun index.ts --migrate-only
bun run db:seed:local       # bun index.ts --seed-only
bun run typecheck           # tsc --noEmit
```

## DEV-ONLY seed credentials (never available in production)

Seeding is skipped entirely when `ENVIRONMENT=production`.

Development seeds three documented accounts (matching
[`docs/phase1/LOCAL-DEVELOPMENT.md`](../../docs/phase1/LOCAL-DEVELOPMENT.md));
none of them can exist in production. The first **production** Super
Admin is still created with the one-time, environment-protected
bootstrap:

```bash
# .env: BOOTSTRAP_TOKEN=<openssl rand -base64 32>
BOOTSTRAP_EMAIL=you@example.com bun run bootstrap
```

| Account | Email | Password | Role |
|---|---|---|---|
| Demo customer | `demo@ekagajsetu.np` | `Demo@12345` | customer (phone 9812345678, OTP login enabled) |
| Dev Administrator | `admin@ekagajsetu.np` | `Admin@12345` | admin (all 68 permissions) |
| Dev Staff | `staff@ekagajsetu.np` | `Staff@12345` | technician (dashboard/documents view/create/edit, services & templates view) |
| Super Admin | *(bootstrap)* | *(generated, printed once)* | super_admin |

Staff accounts sign in through the portal footer **Office** button
(Admin Console); visitors use the navbar **Login**.

Full Phase 2 auth/RBAC documentation: [`docs/phase2/`](../../docs/phase2/)

## Environment (`.env`, see `.env.example`)

```
PORT=3001
ENVIRONMENT=development
DB_LOCAL_PATH=./data/kagazsetu.db
R2_LOCAL_DIR=./data/r2
CORS_ORIGINS=*
SESSION_TTL_HOURS=168
PBKDF2_ITERATIONS=100000
LOG_LEVEL=info
# Phase 2 — see .env.example / docs/phase2/SECURITY.md for the full list
BOOTSTRAP_TOKEN=            # required once, for the Super Admin bootstrap
OTP_TTL_SECONDS=300         # + OTP/lockout/session/cookie tuning variables
```

## Response envelope

```jsonc
// success
{ "success": true, "data": <payload>, "meta": { "page": 1, "per_page": 20, "total": 23, "total_pages": 2 } | null, "requestId": "<uuid>" }
// error
{ "success": false, "error": { "code": "NOT_FOUND", "message": "...", "details": [] }, "requestId": "<uuid>" }
```

Every response carries `X-API-Version: v1` and `X-Request-Id` headers plus
security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

Error codes: `VALIDATION_ERROR` 422, `UNAUTHORIZED` 401, `FORBIDDEN` 403,
`NOT_FOUND` 404, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413,
`UNSUPPORTED_MEDIA_TYPE` 415, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500.

Pagination `?page=1&per_page=20` (max 100). Sorting `?sort=field` /
`?sort=-field` with per-resource whitelists (services: popularity,
price_npr, processing_minutes, title_json; users: created_at, full_name;
payments/invoices: created_at, amount_npr|total_npr).

## Endpoints (all under `/api/v1`)

**index/health**
- `GET /api/v1` — name, version, environment, modules
- `GET /api/v1/health` — status + checks (database: appliedMigrations,
  tableCount; storage: write/read/delete probe). 503 `degraded` on failure.

**auth** (rate limited 30 req/min/IP on the whole module)
- `POST /auth/register` `{email, password(min 8), full_name, phone?, locale?}` → `{user, token}`
- `POST /auth/login` `{email, password}` → `{user (incl roles[]), token}`
- `POST /auth/logout` (auth) — revoke session
- `GET /auth/me` (auth) → `{user, roles, permissions[]}`

**users** (admin)
- `GET /users` (paginated; `q`, `status`, `role` filters; sort)
- `GET /users/:id` · `PATCH /users/:id` `{full_name?, phone?, status?}`

**companies** (auth; non-admin sees only own)
- `GET /companies` · `POST /companies` · `GET|PATCH|DELETE /companies/:id`
  (DELETE = archive)
- `POST|GET /companies/:id/shareholders` · `PATCH|DELETE /companies/:id/shareholders/:sid`
- `POST|GET /companies/:id/directors` · `PATCH|DELETE /companies/:id/directors/:did`
- `POST /companies/:id/documents` (multipart `file` + `doc_type`) → R2
- `GET /companies/:id/documents` · `GET /companies/documents/:docId/download`

**public catalogue** (frontend byte-compatible shapes)
- `GET /offices` → `[{id, short, name:{en,ne}, icon, note:{en,ne}}]`
- `GET /categories` → `[{id:<slug>, label:{en,ne}, icon}]`
- `GET /services` (paginated; filters `category`, `office`, `q`, `free`,
  `is_active`; sort) → items in the exact frontend `Service` shape
  `{id, slug, cat, icon, title, office, desc, free, price, mins, tag, docs, requirements, steps, faq}`
- `GET /services/:slug` · `POST /services` (admin, minimal create)
- `GET /subscriptions/plans` → exact frontend `PLANS` shape
  `[{id, name, price:{daily,weekly,monthly,yearly}, quota, tagline, highlight, badge, features, excluded}]`
- `GET /cms/pages` · `GET /cms/pages/:slug` →
  `{page, sections:[{id, section_key, data:<original seeded object>, sort_order}]}`
  (seeded pages: `blog`, `citizen-charter`, `faq`) · `POST /cms/pages` (admin)

**templates** (GET public, writes admin)
- `GET /templates?service_id=` · `GET /templates/:id` (fields + versions)
- `POST /templates` · `POST /templates/:id/fields` · `POST /templates/:id/versions`

**documents** (auth, ownership enforced; admin sees all)
- `GET /documents` (filter `status`; sort `created_at`)
- `POST /documents` `{service_id, template_id?, company_id?, title?}` →
  draft + version 1
- `GET /documents/:id` · `PATCH /documents/:id` `{title?, status?}`
- `POST /documents/:id/versions` `{field_data}` → new version
- `POST /documents/:id/attachments` (multipart `file`, optional
  `attachment_type`; pdf/jpg/jpeg/png/webp/doc/docx/xls/xlsx/zip, max 10 MB
  → 413 / 415)
- `GET /documents/:id/attachments`
- `GET /documents/attachments/:attId/download` (owner/admin)
- `DELETE /documents/attachments/:attId`

**processes** (auth)
- `GET /processes` → `[{id, title, service:{slug,title}, status, stage,
  current_version_no, created_at, updated_at}]` (stage map: draft→Filling,
  pending_payment→Payment, generating→Generating, generated→Ready,
  submitted→Submitted, failed→Failed)
- `GET /processes/:documentId` → document + versions timeline

**payments** (sandbox until Phase 6)
- `GET /payments/gateways` → `[{id, name, configured:false}]`
- `POST /payments/initiate` (auth) `{gateway, amount_npr, invoice_id?}` →
  pending transaction + `checkout_url: null` + sandbox note
- `POST /payments/:id/verify` (auth, dev-only; 403 in production) →
  pending→success + linked invoice paid
- `GET /payments` (auth; own; admin all) · `GET /payments/invoices`
  (auth; own; admin all)

**subscriptions**
- `GET /subscriptions/plans` (public)
- `POST /subscriptions` (auth) `{plan_id, billing_period}` → subscription
  (period-correct ends_at) + invoice
- `GET /subscriptions/me` (auth) → active subscription + plan
- `GET /subscriptions` (admin, paginated)

**admin** (admin role)
- `GET /admin/stats` → `{users, companies, services, documents,
  transactions, subscriptions, revenue_npr_total, recent_users[5], recent_documents[5]}`
- `GET /admin/audit-logs` (paginated; `entity_type`, `action` filters)
- `GET /admin/settings` · `PATCH /admin/settings/:key` `{value}`

Mutating authenticated requests write `audit_logs` rows
(`action: "METHOD /path"`, entity type/id from path, actor, ip, user agent,
request id).

## Database

32 tables in 4 migrations under `src/db/migrations/`
(0001 core, 0002 company+government, 0003 documents+business,
0004 system). SQLite/D1 dialect; `id TEXT PRIMARY KEY` (UUIDv4 from app
code), bilingual content as JSON text, `PRAGMA foreign_keys = ON` locally.

Local runner (idempotent, one transaction per file, tracked in
`d1_migrations`): `bun run db:migrate:local`.

## Cloudflare deployment

```bash
# 1. create resources (once)
wrangler d1 create kagazsetu          # put database_id into wrangler.jsonc
wrangler r2 bucket create REPLACE_WITH_YOUR_R2_BUCKET_NAME

# 2. apply migrations (same SQL files, migrations_dir from wrangler.jsonc)
wrangler d1 migrations apply kagazsetu --remote

# 3. deploy
wrangler deploy
```

`wrangler.jsonc` contains placeholders only (`REPLACE_WITH_...`); no secrets
are committed. Production vars: `ENVIRONMENT=production` (disables seeding
and sandbox payment verification).
