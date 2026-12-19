# AGENTS.md — guidance for AI coding agents (Antigravity, etc.)

Welcome to **eKagajSetu** (कागज सेतु) — a Nepal government document
automation SaaS. Read this before touching code.

> **LOCAL SNAPSHOT NOTICE (downloaded backup, 2026-12-08):**
> This copy is a full project backup **including live databases with real
> data** (`mini-services/api/data/kagazsetu.db`, `db/custom.db`) and the
> R2 object store (`mini-services/api/data/r2/`). Treat them as valuable
> project state — do NOT delete, reset or reseed them (rule 3 below about
> "never committed" applies to the public git repo, not this backup).
> First run: `bun install` at the root AND in `mini-services/api`, then
> `bun run dev` (see "Running locally" below). Full restore details are in
> `README-RESTORE.md`.

## What this project is

A bilingual (Nepali/English) SaaS that generates official documents —
company registration (MOA/AOA), name/address/capital changes, certified
copies, declarations, court documents — as PDF/DOCX in statutory Nepali
formats with Bikram Sambat dates.

## Architecture (two runtimes, one repo)

```
/home/z/my-project
├── src/                      Next.js 16 frontend (App Router, React 19)
│   ├── arena/                The SPA app (screens, components, lib)
│   │   ├── screens/          Portal, Auth, Dashboard, Wizard, Editor,
│   │   │                     Admin*, Search, Mobile, PageView…
│   │   └── lib/              app state (hash router), static data
│   ├── lib/api/              API client + typed hooks (cookie session)
│   ├── lib/engine/           shared engine types + Bikram Sambat calendar
│   └── app/page.tsx          the single Next.js route (SPA entry)
└── mini-services/api/        THE API (Hono 4, dual-runtime)
    ├── index.ts              Bun entry (local dev, port 3001)
    ├── src/worker.ts         Cloudflare Workers entry (production)
    ├── src/routes/           41 route modules
    ├── src/lib/engine/       DOCX/PDF generation, Nepali numerals
    ├── src/db/               18 SQL migrations + idempotent seeds
    └── assets/master-templates/  master DOCX templates (the product!)
```

**The frontend only uses ONE Next.js route (`/`).** Everything else is
a hash-routed SPA inside it (`#/auth`, `#/app`, `#/admin`, …). Do not
add more Next.js pages.

## Running locally

```bash
# Terminal 1 — frontend (port 3000)
bun install && bun run dev

# Terminal 2 — API (port 3001; auto-migrates + seeds on boot)
cd mini-services/api && bun install && bun run dev
```

The API boots via `boot.ts`, a supervisor that waits for the full file
tree, spawns `bun --hot index.ts`, and verifies seed artifacts. Migrations
and seeds are **idempotent** (INSERT OR IGNORE) — safe on every boot.

## Critical rules

1. **Never break the dual-runtime contract.** API code must run on BOTH
   Bun and Cloudflare Workers: no `node:*` imports in `src/` of the api
   service except behind the local adapters (`src/adapters/`), no
   filesystem access outside them.
2. **Never simulate in production.** PDF generation and payments hit real
   dependencies or return explicit errors (`PDF_UNAVAILABLE`). No mocks
   when `ENVIRONMENT=production`.
3. **Databases are never committed.** `*.db` and `mini-services/api/data/`
   are gitignored; CI fails if one appears. Regenerate via seeds.
4. **Auth is cookie-based** (HTTP-only, CSRF double-submit). The frontend
   client (`src/lib/api/client.ts`) handles CSRF tokens automatically.
5. **Documents are numbered** per office (e.g. `KS_2083-84_GHP_0004`) —
   see `src/lib/engine/numbering.ts`. Don't touch numbering without
   checking uniqueness constraints.
6. **Nepali correctness matters.** Devanagari digits, BS dates and legal
   wording are product features. Use `lib/engine/nepali.ts` helpers —
   never hand-roll conversions.

## Testing

```bash
cd mini-services/api
bun run typecheck        # strict TS, must be zero errors
bun run test             # 43 tests: unit + in-process integration
```

The integration suite boots the real app on a throwaway DB. Run it
after any API change.

## Deployment

- **API**: Cloudflare Workers (`.github/workflows/deploy-api.yml`,
  needs `CLOUDFLARE_API_TOKEN` repo secret). See `docs/DEPLOYMENT.md`.
- **PDF pipeline**: needs the WeasyPrint bridge (`scripts/pdf-bridge-server.ts`)
  on a container host — Workers cannot run it.
- **Frontend**: Cloudflare Pages / Workers with OpenNext
  (`@opennextjs/cloudflare`) — see `DEPLOY-CLOUDFLARE.md`.

## Where things live (quick map)

| Task | File |
|---|---|
| Add an API route | `mini-services/api/src/routes/<module>.ts` |
| Add a service/document type | seed in `src/db/seed-*.ts` + master DOCX in `assets/master-templates/` |
| Frontend API call | `src/lib/api/*-hooks.ts` (TanStack Query) |
| New screen | `src/arena/screens/` + register in `src/arena/App.tsx` (lazy!) |
| Styling | Tailwind 4 + CSS vars in `src/app/globals.css` (no blue/indigo) |
| Payments | `src/lib/billing.ts` + `src/lib/gateways.ts` |
