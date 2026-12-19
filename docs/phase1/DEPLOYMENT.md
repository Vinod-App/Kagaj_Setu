# eKagajSetu — Phase 1 Cloudflare Deployment Guide

Deploy target: the API worker (`mini-services/api/`) on **Cloudflare Workers** with **D1** (database) and **R2** (object storage). The Next.js frontend deploys separately (any Node/edge host); only one env var differs from local.

## 1. Prerequisites

| Requirement | Check |
|---|---|
| Cloudflare account (Workers paid plan recommended for D1+R2 production volumes) | — |
| `wrangler` CLI, logged in | `npx wrangler login` (or `bunx wrangler login`) |
| Bun (local tooling, migrations testing) | `bun --version` |
| API dependencies installed | `cd mini-services/api && bun install` |
| Typecheck green | `cd mini-services/api && bun run typecheck` |

All `wrangler` commands below run from **`mini-services/api/`** (that is where `wrangler.jsonc` lives).

## 2. Create the Cloudflare resources (once)

```bash
cd mini-services/api

# 2.1 — D1 database (note the returned "database_id")
npx wrangler d1 create kagazsetu

# 2.2 — R2 bucket for attachments/vault documents
npx wrangler r2 bucket create kagazsetu-documents
```

## 3. Fill in `wrangler.jsonc`

`mini-services/api/wrangler.jsonc` ships with placeholders only — replace both:

```jsonc
{
  "name": "kagazsetu-api",
  "main": "src/worker.ts",
  "compatibility_date": "2025-01-15",
  "observability": { "enabled": true },
  "vars": {
    "ENVIRONMENT": "production",
    "API_VERSION": "v1",
    "CORS_ORIGINS": "https://app.ekagajsetu.np",
    "PBKDF2_ITERATIONS": "100000",
    "SESSION_TTL_HOURS": "168",
    "LOG_LEVEL": "info"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "kagazsetu",
      "database_id": "REPLACE_WITH_YOUR_D1_DATABASE_ID",   // ← from step 2.1
      "migrations_dir": "src/db/migrations"
    }
  ],
  "r2_buckets": [
    {
      "binding": "BUCKET",
      "bucket_name": "REPLACE_WITH_YOUR_R2_BUCKET_NAME"   // ← e.g. kagazsetu-documents
    }
  ]
}
```

Adjust `CORS_ORIGINS` to your real frontend origin(s), comma-separated.

## 4. Apply migrations to the remote D1

```bash
npx wrangler d1 migrations apply kagazsetu --remote
```

Wrangler reads `migrations_dir` (`src/db/migrations`) from `wrangler.jsonc` and applies the same four SQL files the local runner uses (0001–0004, 32 tables). Wrangler tracks applied migrations in its own `d1_migrations` table inside the remote database — each runtime tracks its own database independently.

Sanity check afterwards:

```bash
npx wrangler d1 execute ekagajsetu --remote \
  --command "SELECT name FROM d1_migrations ORDER BY name"
# expect: 0001_core.sql … 0004_system.sql
```

## 5. Deploy the worker

```bash
npx wrangler deploy
```

This bundles `src/worker.ts` (the shared Hono app) and prints the deployed URL, e.g. `https://kagazsetu-api.<account>.workers.dev`. Verify:

```bash
curl -s https://kagazsetu-api.<account>.workers.dev/api/v1/health
# expect: {"success":true,"data":{"status":"ok",...,"checks":{"database":{"appliedMigrations":4,"tableCount":33},...
```

## 6. Custom domain / route mapping

Two supported shapes (pick one):

| Option | Setup | Frontend env |
|---|---|---|
| **Same-origin** (recommended) | Add a route on your Cloudflare zone: pattern `app.ekagajsetu.np/api/v1/*` → service `kagazsetu-api`. The browser then calls `/api/v1/*` on the same origin as the app. | `NEXT_PUBLIC_API_PORT=""` (empty) |
| Dedicated API domain | Workers → kagazsetu-api → Settings → Domains & Routes → **Add → Custom domain** → `api.ekagajsetu.np`. | `NEXT_PUBLIC_API_PORT=""` **and** set the API base URL to the domain in `src/lib/api/client.ts` (it currently hard-codes the relative `/api/v1` path) |

With the same-origin route, CORS is not exercised (requests are same-origin), but `CORS_ORIGINS` still applies to any cross-origin callers.

## 7. Frontend deployment

The Next.js app is runtime-agnostic (Node host, Docker, or Cloudflare Pages with a Node adapter):

```bash
bun install
bun run build          # next build (+ standalone copy steps, see package.json)
bun run start          # NODE_ENV=production bun .next/standalone/server.js
```

Set the environment variable **before building** (it is inlined into the client bundle as `NEXT_PUBLIC_*`):

| Variable | Production value | Meaning |
|---|---|---|
| `NEXT_PUBLIC_API_PORT` | `""` (empty) | Disables the `?XTransformPort=…` sandbox gateway param → requests go same-origin to `/api/v1/*` |

Local development keeps `NEXT_PUBLIC_API_PORT=3001` (see [LOCAL-DEVELOPMENT.md](LOCAL-DEVELOPMENT.md)).

## 8. Environment variables & secrets — complete reference

### 8.1 API worker — `wrangler.jsonc` `vars` (production, non-secret)

| Var | Default in repo | Purpose |
|---|---|---|
| `ENVIRONMENT` | `production` | **`production` disables seeding and sandbox payment verification** (403). Keep it. |
| `API_VERSION` | `v1` | Echoed in `X-API-Version` and `GET /api/v1` |
| `CORS_ORIGINS` | `https://app.ekagajsetu.np` | Comma-separated allowed origins (no `*` in production) |
| `PBKDF2_ITERATIONS` | `100000` | Password hashing cost (clamped to 1 000–10 000 000) |
| `SESSION_TTL_HOURS` | `168` | Bearer session lifetime (7 days) |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` |

### 8.2 API worker — local Bun runtime — `.env` (copy of `mini-services/api/.env.example`)

| Var | Dev default | Purpose |
|---|---|---|
| `PORT` | `3001` | Local listen port |
| `ENVIRONMENT` | `development` | Enables seeding + sandbox payment verify |
| `DB_LOCAL_PATH` | `./data/kagazsetu.db` | Local SQLite file (D1Local adapter) |
| `R2_LOCAL_DIR` | `./data/r2` | Local object-storage directory (R2Local adapter) |
| `CORS_ORIGINS` | `*` | Wide open in dev |
| `SESSION_TTL_HOURS` | `168` | as above |
| `PBKDF2_ITERATIONS` | `100000` | as above |
| `LOG_LEVEL` | `info` | as above |

(`API_VERSION` is also honored if set — defaults to `v1`.)

### 8.3 Frontend — `.env.local` (copy of `.env.example`)

| Var | Dev value | Production value | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_PORT` | `3001` | `""` (empty) | Sandbox gateway port injected as `?XTransformPort=…`; empty = same-origin `/api/v1` |

### 8.4 Secrets

**No secrets exist in Phase 1 and none are committed** — `wrangler.jsonc` carries placeholders only, `.env*` files are templates, and `.gitignore` keeps real env files out of the repo.

Future phases add secrets (notably **payment gateway API keys in Phase 6**: eSewa / Khalti / Connect IPS). The flow when that lands:

```bash
# add a secret to the deployed worker (never in wrangler.jsonc, never in git)
npx wrangler secret put ESEWA_SECRET_KEY --name kagazsetu-api

# list what is configured
npx wrangler secret list --name kagazsetu-api
```

Secrets arrive in the worker as `env.ESEWA_SECRET_KEY`-style bindings; extend `Env` in `src/types.ts` when adding one.

## 9. Observability

| Tool | Command / detail |
|---|---|
| **`wrangler tail`** | `npx wrangler tail kagazsetu-api --format pretty` — live request/error stream from production |
| JSON request logs | Every request logs one JSON line: `{ts, level, method, path, status, durationMs, requestId, userId}` (level: `info` <400, `warn` ≥400, `error` ≥500). Startup logs migrations + seed outcome. Visible in `wrangler tail` and Workers Logs |
| Workers Logs | `"observability": { "enabled": true }` in `wrangler.jsonc` enables request logs + exception tracking in the Cloudflare dashboard |
| Request correlation | `X-Request-Id` response header ↔ `requestId` in log lines ↔ `audit_logs.request_id` |
| Health endpoint | `GET /api/v1/health` (200/503) — wire uptime monitors to it |
| D1 insights | `npx wrangler d1 insights ekagajsetu` — query analytics |

## 10. Deployment checklist

- [ ] `bun run typecheck` green in `mini-services/api`
- [ ] D1 created; real `database_id` in `wrangler.jsonc`
- [ ] R2 bucket created; real `bucket_name` in `wrangler.jsonc`
- [ ] `wrangler d1 migrations apply kagazsetu --remote` — 4 migrations applied
- [ ] `ENVIRONMENT=production` in `vars` (seed + sandbox verify disabled)
- [ ] `CORS_ORIGINS` points at the real frontend origin
- [ ] `wrangler deploy` succeeded; `GET /api/v1/health` returns `status: "ok"`, `appliedMigrations: 4`, `tableCount: 33`
- [ ] Frontend built with `NEXT_PUBLIC_API_PORT=""`; login against production works
- [ ] `wrangler tail` shows requests with `X-Request-Id` correlation

## 11. Safety rules

1. **Never seed production.** The seed self-blocks under `ENVIRONMENT=production` — never run `bun run db:seed:local` against anything but `mini-services/api/data/`.
2. **Never write secrets into `wrangler.jsonc`** — use `wrangler secret put`.
3. **Never edit applied migration files** — add `0005_*.sql` forward-only (wrangler skips files whose names are already tracked).
4. The dev credentials (`admin@ekagajsetu.np` etc.) exist **only** in the dev seed — they cannot exist in a production database because seeding never runs there. Create the first admin via `POST /api/v1/auth/register` + a direct `user_roles` insert (or a one-off admin bootstrap script) on first deployment.
