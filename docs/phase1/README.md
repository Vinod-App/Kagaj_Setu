# eKagajSetu — Phase 1 Documentation

> Phase 1 delivered the production backend foundation and Cloudflare database for
> eKagajSetu (Nepal Government Document Automation Platform), with the approved
> Arena AI frontend preserved 1:1 and connected to the API.

## What Phase 1 delivered

| Layer | Result |
|---|---|
| Frontend (port 3000) | Next.js 16 hosting the preserved Arena AI UI (`src/arena/`, CSR hash-router SPA, zero visual redesign) + centralized API client, React Query hooks, auth-ready state, live API status chip |
| API worker (port 3001, deployable to Cloudflare Workers unchanged) | Hono + zod, 14 route modules under `/api/v1/*`, standardized envelopes, validation, logging, pagination, filtering, sorting, rate limiting, audit logging |
| Database | 32 relational tables (SQLite / Cloudflare D1 dialect) in 4 version-controlled migrations + idempotent, marker-guarded development seed |
| File storage | R2 storage service (attachments, company documents) with local filesystem adapter for development — upload/download verified byte-identical |
| Auth foundation | PBKDF2 password hashing, bearer session tokens, roles/permissions tables, register/login/logout/me working end-to-end |

## Documentation index

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Production + local topology, dual-runtime design, frontend/backend structure, phase roadmap |
| [DATABASE.md](DATABASE.md) | ER diagram, all 32 tables with columns/constraints/indexes, migration system, seed rules, migration commands |
| [API.md](API.md) | Every endpoint (14 modules), envelope & error codes, auth, pagination/sorting/filtering, storage rules, curl examples |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Cloudflare step-by-step (D1, R2, Workers, domains), environment variables & secrets, observability |
| [LOCAL-DEVELOPMENT.md](LOCAL-DEVELOPMENT.md) | Run both services, sandbox gateway, dev credentials, scripts, troubleshooting, QA checklist |

## Repository map (Phase 1)

```
/home/z/my-project/
├── src/                        # Next.js 16 app (port 3000)
│   ├── app/                    # layout, page (CSR mount), merged design system CSS
│   ├── arena/                  # preserved Arena AI frontend (1:1 port)
│   ├── lib/api/                # API client, hooks, auth store, status chip
│   └── components/             # shadcn/ui set + KagazApp provider wrapper
├── mini-services/api/          # Cloudflare Workers API (also runs locally on 3001)
│   ├── index.ts                # local Bun entry (migrate → seed → serve)
│   ├── src/worker.ts           # Cloudflare entry
│   ├── src/app.ts              # Hono app + middleware
│   ├── src/routes/             # 14 API modules
│   ├── src/lib/                # auth, storage, audit, errors, pagination, …
│   ├── src/db/                 # migrations (4), migrate.ts, seed.ts, seed-data.json
│   ├── src/adapters/           # D1-over-SQLite, R2-over-filesystem
│   └── wrangler.jsonc          # Cloudflare bindings (placeholder IDs only)
├── docs/phase1/                # this documentation set
└── upload/ekagajsetu-audit/     # original Arena AI source (read-only reference)
```

## Development credentials (local seed only — never in production)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@ekagajsetu.np` | `Admin@12345` |
| Staff | `staff@ekagajsetu.np` | `Staff@12345` |
| Customer | `demo@ekagajsetu.np` | `Demo@12345` |

Quick health check: `curl "http://localhost:3001/api/v1/health"` — expect
`status: "ok"`, 4 applied migrations, 33 tables.
