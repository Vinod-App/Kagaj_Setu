# eKagajSetu — Phase 1 Local Development Guide

Two processes run side by side: the **Next.js frontend** on `:3000` and the **API worker** (Bun runtime) on `:3001`. A gateway in front of both makes the browser see a single origin.

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Bun | ≥ 1.2 | `bun --version` |
| Node | ≥ 20 (Next.js 16 requirement) | `node --version` |
| curl + jq | any | for the QA checks below |

## 2. Install & run

```bash
# ── Frontend (repo root) ─────────────────────────────────────────
cd /home/z/my-project
bun install
bun run dev                # next dev -p 3000, logs tee'd to dev.log

# ── API worker ───────────────────────────────────────────────────
cd /home/z/my-project/mini-services/api
bun install                # hono + zod (dev: @types/bun, typescript)
bun run dev                # bun --hot index.ts → http://localhost:3001
```

What the API does on boot (in order):

1. Applies pending migrations (idempotent, tracked in `d1_migrations`).
2. Seeds dev data when `ENVIRONMENT !== 'production'` **and** the `system_settings.seed_version` marker is stale (all inserts `INSERT OR IGNORE` — restart-safe, never duplicates).
3. Serves the shared Hono app on `PORT` (default 3001) with local adapters:
   - D1 → `bun:sqlite` at `./data/kagazsetu.db` (WAL, `PRAGMA foreign_keys = ON`)
   - R2 → filesystem at `./data/r2/`

Both servers hot-reload (`next dev` / `bun --hot`). Config comes from `mini-services/api/.env` (copy from `.env.example` if absent — defaults work out of the box).

### Running the API detached (survives the shell)

```bash
cd /home/z/my-project/mini-services/api
(setsid bun run dev > api-dev.log 2>&1 < /dev/null &)
tail -f api-dev.log         # watch JSON logs
```

## 3. The sandbox gateway (`XTransformPort`)

The browser must reach **one origin**, but two dev servers run on two ports. The Caddy gateway (see `Caddyfile` at the repo root; it listens on `:81` in this sandbox) solves this with a query-param convention:

```mermaid
flowchart LR
    B["Browser<br/>(sandbox preview URL)"] --> G{"Caddy gateway<br/>(Caddyfile)"}
    G -->|"path is /api/v1/* AND<br/>?XTransformPort=3001 present"| API["API worker<br/>localhost:3001"]
    G -->|"everything else"| NX["Next.js<br/>localhost:3000"]
```

Rule (from the `Caddyfile`):

- Request **has** a `XTransformPort=<port>` query param → `reverse_proxy localhost:<port>` (with `X-Forwarded-For` / `X-Real-IP` / `X-Forwarded-Proto` set).
- Everything else → `localhost:3000` (Next.js).

The frontend API client (`src/lib/api/client.ts`) appends `?XTransformPort=3001` (from `NEXT_PUBLIC_API_PORT`, default `3001`) to **every** API call, so `fetch('/api/v1/health')` actually goes to `/api/v1/health?XTransformPort=3001` and lands on the worker. The API ignores unknown query params. In production this param is disabled by setting `NEXT_PUBLIC_API_PORT=""` (same-origin `/api/v1`).

## 4. Dev credentials (development seed only)

Seeding is skipped entirely when `ENVIRONMENT=production`, so these accounts **cannot exist in production**.

| Account | Email | Password | Role |
|---|---|---|---|
| Administrator | `admin@ekagajsetu.np` | `Admin@12345` | admin (all 68 permissions) |
| Staff | `staff@ekagajsetu.np` | `Staff@12345` | technician (dashboard/documents view/create/edit, services & templates view) |
| Demo customer | `demo@ekagajsetu.np` | `Demo@12345` | customer (phone 9812345678, OTP login enabled) |

Login is cookie-session based (Phase 2+): the response sets an HTTP-only
`ks_session` cookie — there is no token in the payload.

```bash
curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -c cookies.txt \
  -d '{"identifier":"demo@ekagajsetu.np","password":"Demo@12345"}'
curl -s -b cookies.txt http://localhost:3001/api/v1/auth/me   # session check
```

## 5. Re-seeding & regenerating seed data

| Task | Command | Notes |
|---|---|---|
| Regenerate `src/db/seed-data.json` from the approved frontend dictionary | `cd mini-services/api && bun run seed:extract` | Source: `upload/ekagajsetu-audit/src/lib/data.ts` (override with `DATA_TS_PATH=/path/to/data.ts`). Prints counts (services: 22, offices: 9, …) |
| Apply migrations only | `bun run db:migrate:local` | `bun index.ts --migrate-only` |
| Migrate + force seed run | `bun run db:seed:local` | `bun index.ts --seed-only` — **skips** if the `seed_version` marker is current |
| Force a re-seed after changing seed data | bump `SEED_VERSION` in `src/db/seed.ts`, **or** `sqlite3 data/kagazsetu.db "DELETE FROM system_settings WHERE key='seed_version'"`, then restart / `db:seed:local` | Safe: every insert is `INSERT OR IGNORE` on natural keys; dev users are matched by email so role links survive |
| Full reset (nuclear) | `rm -rf mini-services/api/data/` then restart | Next boot re-migrates + re-seeds a clean database (and an empty `data/r2/`) |

## 6. Useful scripts

### Frontend (`/home/z/my-project/package.json`)

| Script | Command | What it does |
|---|---|---|
| `dev` | `bun run dev` | Next.js dev server on :3000, output also to `dev.log` |
| `build` | `bun run build` | Production build (standalone output + static/public copy) |
| `start` | `bun run start` | Runs the standalone production server (logs to `server.log`) |
| `lint` | `bun run lint` | ESLint |
| `db:*` | — | Prisma scripts — **legacy scaffold, unused by eKagajSetu Phase 1** (the real schema is `mini-services/api/src/db/migrations/`) |

### API (`mini-services/api/package.json`)

| Script | Command | What it does |
|---|---|---|
| `dev` | `bun run dev` | Hot-reload API on :3001 (auto-migrate + seed) |
| `start` | `bun run start` | API without hot reload |
| `seed:extract` | `bun run seed:extract` | Regenerate `seed-data.json` from the frontend dictionary |
| `db:migrate:local` | `bun run db:migrate:local` | Apply pending migrations, exit |
| `db:seed:local` | `bun run db:seed:local` | Migrate + seed, exit |
| `typecheck` | `bun run typecheck` | `tsc --noEmit` |

## 7. Troubleshooting

| Symptom | Cause → fix |
|---|---|
| `EADDRINUSE` / port already in use (3000 or 3001) | Another instance is running: `lsof -i :3001` (or `ss -ltnp \| grep 3001`), kill the stale process; or change `PORT` in `mini-services/api/.env` and `NEXT_PUBLIC_API_PORT` accordingly |
| Frontend shows "API offline · bundled data" in the footer | API not reachable: check `curl -s http://localhost:3001/api/v1/health`; check the API process (`api-dev.log`); check that requests carry `?XTransformPort=3001` (devtools Network tab) |
| Login fails with 401 | Wrong credentials (see §4) or the seed never ran — check the boot log for `{"message":"seed applied", …}`; a stale DB from an older seed can be reset (§5) |
| Seed changes don't appear | The `seed_version` marker is still current — force a re-seed (§5) |
| Schema experiments left the DB dirty | Full reset: `rm -rf mini-services/api/data/` and restart (all dev data is disposable) |
| Where are the logs? | Frontend: `dev.log` (repo root). API: stdout, or `api-dev.log` when detached — one JSON line per request: `{ts, level, method, path, status, durationMs, requestId, userId}` |
| Checking DB contents directly | `sqlite3 mini-services/api/data/kagazsetu.db ".tables"` / `… "SELECT slug FROM services"` |
| 429 on repeated logins | Auth rate limit (30 req/min/IP) — wait for `Retry-After` or restart the worker (in-memory buckets) |

## 8. QA verification checklist

Run through this after any clean start or reset — all checks must pass:

```bash
# 1 — Health: status ok, 4 migrations applied, 33 tables (32 + d1_migrations), storage probe ok
curl -s http://localhost:3001/api/v1/health | jq '.data'

# 2 — Catalogue: exactly 22 seeded services, exact frontend Service shape
curl -s 'http://localhost:3001/api/v1/services?per_page=100' | jq '.meta.total, .data[0]'

# 3 — Public offices (9) and categories (7)
curl -s http://localhost:3001/api/v1/offices | jq '.data | length'
curl -s http://localhost:3001/api/v1/categories | jq '.data | length'

# 4 — Plans (4, exact PLANS shape) and CMS pages (blog / citizen-charter / faq)
curl -s http://localhost:3001/api/v1/subscriptions/plans | jq '.data | length'
curl -s http://localhost:3001/api/v1/cms/pages | jq '.data[].slug'

# 5 — Login as each dev account (200 + token)
curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@ekagajsetu.np","password":"Demo@12345"}' | jq '.data.user.roles, (.data.token | length)'

# 6 — Restart idempotency: restart the API and re-run #1/#2 — counts unchanged
```

- [ ] `GET /health` → `"status": "ok"`, `appliedMigrations: 4`, `tableCount: 33`
- [ ] `GET /services` → `meta.total: 22` (the source dictionary contains 22 services — not 23)
- [ ] Login works for admin / staff / demo; `roles` returned correctly
- [ ] In the browser, the footer status chip reads **“API online · 33 tables · D1 ok”** (green dot); with the API stopped it falls back to “API offline · bundled data” and the UI still renders from the bundled dictionary
- [ ] Registration of a fresh account works and gets the `customer` role
