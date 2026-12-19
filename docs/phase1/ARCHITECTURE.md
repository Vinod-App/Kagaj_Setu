# eKagajSetu — Phase 1 Architecture

> Status: **Phase 1 delivered** (backend foundation + API-connected frontend).
> This document describes what **is** running today. For per-endpoint detail see [API.md](API.md); for schema detail see [DATABASE.md](DATABASE.md).

## 1. What eKagajSetu is

eKagajSetu (कागजपुल — "paper bridge") is a Nepal Government Document Automation SaaS: customers browse a bilingual (English/नेपाली) catalogue of 22 government services, fill document wizards, manage company records (shareholders, directors, vault documents), subscribe to plans, and pay via Nepali gateways (eSewa, Khalti, Connect IPS). Staff and admins work the same data through RBAC-protected endpoints.

Phase 1 delivered the complete production-shaped backend and wired the preserved Arena AI frontend to it:

| Layer | Delivered in Phase 1 |
|---|---|
| API | Hono + zod worker, 14 route modules, 60+ endpoints, `/api/v1` |
| Database | 32 tables in 4 D1/SQLite migrations + idempotent dev seed |
| Storage | R2 object storage for document/company attachments (10 MB, MIME-whitelisted) |
| Auth | PBKDF2-SHA256 passwords, bearer sessions, RBAC (admin/staff/customer), 60 permissions |
| Business | Documents + versions + attachments, processes read-model, sandbox payments, subscriptions + invoices |
| System | Audit trail, JSON-line request logging, rate limiting, pagination/sorting/filtering, response envelopes |
| Frontend | Preserved Arena UI reading live data via React Query hooks with static fallback; real login/register/logout |

## 2. Production topology

```mermaid
flowchart TB
    subgraph Browser["User browser"]
        UI["Next.js app<br/>(React 19, CSR hash-router SPA)"]
    end

    subgraph CF["Cloudflare"]
        route{"Route /api/v1/*<br/>or api.ekagajsetu.np"}
        worker["kagazsetu-api<br/>(Cloudflare Worker — src/worker.ts)"]
        d1[("D1 database<br/>binding DB — 32 tables")]
        r2[("R2 bucket<br/>binding BUCKET<br/>documents/, companies/")]
        pages["Next.js frontend<br/>app.ekagajsetu.np<br/>(Pages/Workers hosting)"]
    end

    UI -->|"https://app.ekagajsetu.np<br/>same-origin /api/v1/*<br/>NEXT_PUBLIC_API_PORT=&quot;&quot;"| route
    route --> worker
    worker --> d1
    worker --> r2
    UI --> pages
```

Production characteristics:

- **One origin.** The frontend calls the API same-origin at `/api/v1/*` (Cloudflare route maps the path prefix to the worker), so no CORS is strictly required; `CORS_ORIGINS` in `wrangler.jsonc` still lists `https://app.ekagajsetu.np`.
- **Zero servers.** Worker (compute) + D1 (relational) + R2 (objects) are all Cloudflare-managed. Dependencies are **hono + zod only**.
- **No secrets committed.** `wrangler.jsonc` contains only `REPLACE_WITH_…` placeholders for `database_id` / `bucket_name`. See [DEPLOYMENT.md](DEPLOYMENT.md).

## 3. Local development topology (this sandbox)

```mermaid
flowchart TB
    subgraph Browser["Browser (sandbox preview URL)"]
        UI["Next.js app :3000<br/>client-rendered"]
    end

    subgraph Gateway["Caddy gateway (Caddyfile, :81 in this sandbox)"]
        decision{"?XTransformPort=&lt;port&gt;<br/>in query string?"}
    end

    nextjs["Next.js dev server<br/>localhost:3000"]
    api["Hono API (Bun runtime)<br/>index.ts → localhost:3001"]

    subgraph LocalAdapters["Local bindings (src/adapters/)"]
        d1l[("D1Local — bun:sqlite<br/>data/kagazsetu.db<br/>WAL + foreign_keys=ON")]
        r2l[("R2Local — filesystem<br/>data/r2/&lt;key&gt;<br/>+ &lt;key&gt;.meta.json")]
    end

    UI --> decision
    decision -->|"/api/v1/health?XTransformPort=3001"| api
    decision -->|"everything else"| nextjs
    api --> d1l
    api --> r2l
```

- The frontend's API client (`src/lib/api/client.ts`) appends `?XTransformPort=3001` (from `NEXT_PUBLIC_API_PORT`) to every request so the gateway proxies it to the worker on :3001. The API ignores the unknown query parameter.
- Everything else (pages, assets) goes to Next.js on :3000.
- The API boots with **auto-migrate + auto-seed** (idempotent; skipped when `ENVIRONMENT=production`).

## 4. Dual-runtime model — one codebase, two entries

```mermaid
flowchart LR
    subgraph Shared["Shared application code"]
        app["src/app.ts — createApp()<br/>middleware chain + routes"]
        routes["src/routes/* (14 modules)"]
        libs["src/lib/* (auth, storage, audit,<br/>pagination, ratelimit, crypto, ...)"]
        db["src/db/* (migrations, migrate, seed)"]
    end

    subgraph BunEntry["Local — index.ts (Bun :3001)"]
        d1local["D1Local adapter<br/>(bun:sqlite)"]
        r2local["R2Local adapter<br/>(filesystem)"]
    end

    subgraph WorkerEntry["Cloudflare — src/worker.ts"]
        reald1["real D1 binding<br/>c.env.DB"]
        realr2["real R2 binding<br/>c.env.BUCKET"]
    end

    BunEntry -->|"Bun.serve(fetch: req =&gt; app.fetch(req, env))"| app
    WorkerEntry -->|"export default { fetch(request, env, ctx) }"| app
    app --> routes --> libs --> db
```

| | Local dev (Bun) | Production (Cloudflare Workers) |
|---|---|---|
| Entry file | `index.ts` | `src/worker.ts` |
| Server | `Bun.serve` on `PORT` (default 3001), `bun --hot` | Workers fetch handler exported from `src/worker.ts` |
| D1 database | `D1Local` (`src/adapters/d1-local.ts`) over `bun:sqlite` at `DB_LOCAL_PATH` (`./data/kagazsetu.db`); `PRAGMA foreign_keys = ON`, WAL journal, `batch()` = one transaction | Real D1 binding `c.env.DB` |
| R2 storage | `R2Local` (`src/adapters/r2-local.ts`) over `R2_LOCAL_DIR` (`./data/r2/`); each object gets a sibling `<key>.meta.json` (size, uploaded, httpMetadata) so `head()/list()` behave like R2 | Real R2 binding `c.env.BUCKET` |
| Migrations | Auto-applied on boot by `runMigrations` (also `bun run db:migrate:local`) | `wrangler d1 migrations apply kagazsetu --remote` |
| Seed | Auto-applied on boot when `ENVIRONMENT !== 'production'` | Never (seed refuses to run when `ENVIRONMENT=production`) |
| Config | `.env` (see `.env.example`) | `wrangler.jsonc` vars + `wrangler secret put` |

**How this works:** `src/types.ts` defines *structural* TypeScript interfaces — `D1Database` (`prepare/bind/first/all/run/raw/batch/exec`) and `R2Bucket` (`put/get/head/delete/list`). Route and lib code is written only against those interfaces and `c.env.DB` / `c.env.BUCKET`, so the exact same Hono app runs in both runtimes: the Bun entry injects the adapters via `app.fetch(request, env)`, the Workers entry receives real bindings. `strict: false` on the Hono app makes `/api/v1` and `/api/v1/` both route (proxy-friendly).

## 5. Request lifecycle (shared middleware chain)

Every request through `createApp()` passes this chain (outer → inner):

```mermaid
flowchart TB
    req["Incoming request"] --> rid["1. requestId — echo inbound X-Request-Id<br/>(if /^[\\w.-]{8,128}$/) else UUIDv4"]
    rid --> logger["2. Request logger — one JSON line:<br/>ts level method path status durationMs requestId userId"]
    logger --> headers["3. Final headers — X-API-Version, X-Request-Id,<br/>X-Content-Type-Options, X-Frame-Options, Referrer-Policy<br/>(applied even to raw file downloads)"]
    headers --> cors["4. CORS — env.CORS_ORIGINS ('*' in dev)<br/>+ Authorization/Content-Type/X-Request-Id allow-headers"]
    cors --> audit["5. Audit trail — successful mutating authenticated<br/>/api/v1 requests → audit_logs row"]
    audit --> routes["6. Routes — /api/v1/* (14 modules)"]
    routes --> nf["7. notFound → 404 envelope"]
    routes --> err["8. onError — ZodError → 422,<br/>AppError → its code/status,<br/>else 500 (stack logged)"]
```

Additional guarantees:

- **Response envelope** everywhere: `{success, data, meta, requestId}` or `{success, error{code, message, details}, requestId}` — including 404/500 and raw downloads (which still carry the standard + security headers).
- **Audit writes never fail a request** — errors are logged, not thrown.
- **Ownership + RBAC** are enforced inside each route module via `requireAuth` / `requireRole('admin')` and per-row owner checks (admin bypasses).

## 6. Frontend architecture

The frontend is the **approved Arena AI prototype preserved 1:1** and mounted inside Next.js as a client-side rendered SPA — no visual or UX changes, only an infrastructure layer added.

```mermaid
flowchart TB
    subgraph NextApp["Next.js 16 (src/app/page.tsx)"]
        dyn["next/dynamic import of the app<br/>ssr: false (hash-router SPA,<br/>localStorage / matchMedia are client-only)"]
    end

    subgraph Provider["src/components/kagaz-app.tsx"]
        qc["QueryClientProvider<br/>staleTime 5 min · retry 1 · refetchOnWindowFocus off"]
    end

    subgraph Arena["src/arena/ — preserved Arena UI (React 19 + Tailwind CSS 4)"]
        router["App.tsx — hash router:<br/>/ · /service/:slug · /auth · /app/* · /admin/* · /mobile"]
        screens["screens/: Portal, ServiceDetail, Wizard,<br/>Auth, Dashboard, Admin, Mobile, Market,<br/>Billing, Companies, AdminOps"]
        chrome["components/chrome.tsx — Navbar + Footer<br/>(Footer renders ApiStatusChip)"]
    end

    subgraph ApiLayer["src/lib/api/ — added infrastructure"]
        hooks["hooks.ts — useHealth, useServices,<br/>useOffices, useCategories, usePlans,<br/>useCmsContent (React Query)"]
        store["auth-store.ts — zustand:<br/>login / register / logout / restore"]
        bridge["auth-bridge.tsx — validates stored token<br/>on boot, flips shell loggedIn state"]
        chip["status-chip.tsx — live footer health chip"]
        client["client.ts — fetch wrapper:<br/>/api/v1 base, XTransformPort injection,<br/>Bearer interceptor, envelope parse, ApiError"]
    end

    subgraph Fallback["src/arena/lib/data.ts — bundled content dictionary<br/>(SERVICES, OFFICES, CATEGORIES, PLANS, POSTS, CHARTER, FAQS)"]
    end

    dyn --> Provider --> Arena
    screens --> hooks
    screens --> store
    Arena --> bridge
    chrome --> chip
    hooks --> client
    store --> client
    bridge --> store
    chip --> hooks
    hooks -.->|"placeholderData / fallback"| Fallback
    client -->|"fetch ?XTransformPort=3001"| API["Hono API :3001"]
```

Key mechanics:

- **Preserved UI.** `src/arena/` is the original prototype (hash-router SPA with its own components and design tokens). It is rendered via `next/dynamic` with `ssr: false` from `src/app/page.tsx`, exactly like the original Vite app.
- **API layer.** `client.ts` is the single choke point: base path `/api/v1`, sandbox gateway param injection (`?XTransformPort=<NEXT_PUBLIC_API_PORT|3001>`), Bearer token from `localStorage["ks-api-token"]`, 15 s `AbortController` timeout, strict JSON/envelope parsing into `ApiError` (with `code`, `status`, `details`), and a 401 response interceptor that clears the token and dispatches `ks:unauthorized`.
- **Data flow with static fallback.** Every React Query hook uses the bundled dictionary as `placeholderData` and falls back to it on error — the visual experience is identical whether the API is up or down; live data silently replaces the placeholder. Seed data is generated from the same dictionary, so API payloads byte-match the fallback shapes.
- **Auth wiring.** The Auth screen calls the real `POST /auth/login` / `POST /auth/register` through the zustand store; `AuthBridge` validates any stored token on boot (`GET /auth/me`) and corrects the prototype's `loggedIn` flag in both directions; logout revokes the server session.
- **Live status.** `ApiStatusChip` (footer) polls `GET /health` every 60 s and renders *connecting… / API online · N tables · D1 ok / API offline · bundled data* using only the approved design tokens.

**What is live vs prototype in the UI (Phase 1):** Portal (services/offices/categories), Service Detail, Wizard's service data, Market (plans, blog, charter, FAQ), Auth (login/register/logout), footer status chip are API-backed. Dashboard, Admin, Billing and Companies screens still operate on prototype-local state — connecting their mutations to the new endpoints is Phase 2 work.

## 7. Repository layout (API + integration points)

```
mini-services/api/               # Cloudflare Workers-compatible API (dual-runtime)
├── index.ts                     # Bun entry :3001 — adapters + migrate + seed + serve
├── wrangler.jsonc               # Cloudflare deploy config (placeholders only)
├── .env.example                 # local Bun runtime env template
├── scripts/extract-seed.ts      # regenerates seed-data.json from the frontend dictionary
└── src/
    ├── worker.ts                # Cloudflare Workers entry (fetch handler)
    ├── app.ts                   # createApp(): shared Hono app + middleware chain
    ├── types.ts                 # structural D1/R2 interfaces + Env + domain types
    ├── adapters/
    │   ├── d1-local.ts          # D1Database over bun:sqlite
    │   └── r2-local.ts          # R2Bucket over filesystem
    ├── db/
    │   ├── migrations/          # 0001_core … 0004_system (32 tables)
    │   ├── migrate.ts           # idempotent runner (d1_migrations tracking)
    │   ├── seed.ts              # marker-guarded dev seed (INSERT OR IGNORE)
    │   └── seed-data.json       # generated from the approved frontend dictionary
    ├── lib/                     # response, errors, auth, crypto, storage, audit,
    │                            # ratelimit, pagination, validation, logger, ids
    └── routes/                  # index.ts + 14 modules: health, auth, users,
                                 # companies, offices, categories, services,
                                 # templates, documents, processes, payments,
                                 # subscriptions, admin, cms

src/                            # Next.js frontend
├── app/page.tsx                # dynamic(ssr:false) mount of the Arena app
├── components/kagaz-app.tsx    # React Query provider wrapper
├── arena/                      # preserved Arena AI UI (screens, components, lib)
└── lib/api/                    # client.ts, hooks.ts, auth-store.ts,
                                # auth-bridge.tsx, status-chip.tsx

Caddyfile                       # sandbox gateway (XTransformPort routing)
.env.example                    # frontend env template (NEXT_PUBLIC_API_PORT)
docs/phase1/                    # this documentation set
```

## 8. Phase roadmap positioning

Phase 1 built the **foundation**: everything needed to run, secure, and extend the product against real Cloudflare infrastructure, with a production-faithful local loop.

| Phase | Scope | Status / evidence in code |
|---|---|---|
| **1 — Backend foundation** | Dual-runtime API, 32-table schema, auth/RBAC, company vault, document pipeline (draft → versions → attachments), processes read-model, sandbox payments, subscriptions + invoices, audit, CMS, admin stats, seeded catalogue, frontend read-integration + real auth | **Delivered** (this document set) |
| 2 — Full frontend integration | Wire Dashboard / Admin / Billing / Companies screens to the live endpoints (companies CRUD, documents, processes, subscriptions); replace remaining prototype-local state | Screens exist in `src/arena/`, hooks + client ready; mutations not yet called from those screens |
| 3 — Document generation engine | Render `document_template_versions.body_template_json` into real PDF/DOCX output; template builder UI on `document_fields` | Tables + endpoints exist; no renderer yet (documents stay in `draft`/status set manually) |
| 4 — Notifications & verification | `notifications` delivery (in_app/email/sms), email/phone verification flows | `notifications` table + `email_verified_at` / `phone_verified_at` columns exist, no routes |
| 5 — Support & requirements | Support ticket workflow (`support_tickets`), per-service `service_requirements` management | Tables exist, no routes |
| **6 — Payment gateways** | Real eSewa / Khalti / Connect IPS integration; `checkout_url`, signatures, webhooks; `wrangler secret put` for gateway keys | Explicitly deferred in `src/routes/payments.ts` ("Real gateway integration arrives in Phase 6"); `GET /payments/gateways` returns `configured: false` |
| 7 — Billing hardening | Quota enforcement from `usage_records`, `role_permissions`-driven UI gating, invoice lifecycle (`overdue`/`void`) | `usage_records` rows are written on document creation; no quota checks yet |
| 8 — Scale & launch | Durable-Object rate limiting, custom domains, observability dashboards, load/perf work | `src/lib/ratelimit.ts` notes the in-memory limiter is per-isolate and should move to Durable Objects |

> Anchored rows (1, 2, 3 partially, 6, 7 partially, 8 partially) are grounded in code comments and scaffolded-but-unused schema; the remaining granularity is indicative planning, not a committed contract.

## 9. Cross-cutting design decisions (Phase 1)

- **Bilingual by construction** — every user-facing content column is JSON `{en, ne}` (`Bi`), surfaced as objects in API responses (`title: {en, ne}`).
- **UUIDv4 TEXT primary keys** generated in app code (`crypto.randomUUID()`), never autoincrement — D1-safe, merge-safe.
- **Soft state, never destructive surprises** — `DELETE /companies/:id` archives; document attachment deletes remove the R2 object + row intentionally; users are `suspended`/`deleted` via status, not row removal.
- **Defense in depth on uploads** — size (≤ 10 MB → 413), extension whitelist (pdf/jpg/jpeg/png/webp/doc/docx/xls/xlsx/zip → 415), MIME/extension consistency, filename sanitization (no paths/control chars, ≤ 120 chars), deterministic collision-free R2 keys (`documents/<id>/attachments/<uuid>-<name>`).
- **Token hygiene** — opaque 32-byte base64url tokens shown once; only `sha256(token)` is stored; sessions carry IP/UA and are revocable (`revoked_at`); passwords are PBKDF2-SHA256 (100k iterations, 16-byte salt, timing-safe compare).
- **Same-source seeding** — the dev seed is generated *from* the approved frontend dictionary (`scripts/extract-seed.ts` → `seed-data.json`), guaranteeing API responses match the shapes the preserved UI renders.
