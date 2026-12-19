# eKagajSetu — Project Backup & Restore Guide

Complete, runnable snapshot of the **eKagajSetu project** (Nepal government
document automation portal), **including both SQLite databases with all live
data** (users, companies, documents, billing history, generated files).

Snapshot date: **2026-12-08** (UTC)

---

## Integrate with Antigravity (or any agentic IDE) — 3 steps

**1. Get the project** — download the workspace archive
(`ekagajsetu-workspace-<date>.tar.gz`, ~100 MB) from the running preview
(`/downloads/…` link) or the platform workspace download. Extract it
anywhere, e.g. `~/projects/ekagajsetu`:

```bash
mkdir -p ~/projects/ekagajsetu && tar -xzf ekagajsetu-workspace-*.tar.gz -C ~/projects/ekagajsetu
```

**2. Open the folder in Antigravity.** The project includes `AGENTS.md`
at the root — Antigravity reads it automatically. It contains the
architecture map, critical rules (dual-runtime contract, Nepali
formatting, numbering constraints) and the run commands.

**3. Give the agent this prompt:**

```
Read AGENTS.md first. This is a downloaded backup that already includes
both SQLite databases with live data — do not delete, reset or reseed
them. Set the project up and run it:
1. bun install  (repo root)
2. cd mini-services/api && bun install
3. bun run db:generate  (Prisma client, repo root)
4. Start the API:  cd mini-services/api && bun run dev   (port 3001)
5. Start the app:  bun run dev                          (port 3000)
Then open http://localhost:3000 and verify the portal loads and the
API health check (footer status chip) is green.
```

Requirements: **Bun ≥ 1.2** only (<https://bun.sh>) — no external database,
Redis or other services; everything is SQLite files included here.

> Note: the bundled `.env` uses a portable relative path
> (`DATABASE_URL=file:../db/custom.db`, resolved against
> `prisma/schema.prisma`), so the app runs from any location.
> `NEXT_PUBLIC_API_PORT=3001` is the default. The Next.js server also
> auto-revives the API on port 3001 if it isn't running
> (`src/lib/ensure-api-service.ts`).

## What's new in this snapshot (since 2026-11-22)

- **Subscriptions & billing** — three plans (Free / Daily NPR 1,000
  incl. 5 documents / Monthly NPR 14,000 incl. 150 documents), quota
  enforcement, renewal & extension, idempotent re-purchase.
- **Khalti QR payments** — staged scan-then-submit flow: the portal
  shows the merchant QR, the user submits the Khalti transaction ID,
  and an admin verifies it (admin console → Billing). The Khalti
  *wallet* option was removed from the payment screen.
- **Dashboard cleanup** — visitor dashboard focused on documents,
  companies and billing; unused options removed.
- **Functional Settings** — profile, password, company profile and
  preferences now save for real.
- **New document flows** — business & sole-proprietorship registration,
  business agreements, director appointment/removal (Companies Act 2063
  §§86/89), joint-venture, foreign investment (FITTA 2075), industry
  registration, court plaint (फारिसि), share-transfer deed, rent
  agreement, employment/empowerment contracts, tax-return pack,
  trademark & PAN/VAT registration.
- 41 screens, 41 API route modules, 18 migrations, 69 tables.

## What is inside

| Path | What it is |
|---|---|
| `src/` | Next.js 16 (App Router) frontend — eKagajSetu portal, visitor dashboard, admin console, all document generator screens |
| `prisma/` | Prisma schema (SQLite) for main-app bookkeeping |
| `db/custom.db` | **Prisma SQLite database (live data, verified snapshot)** |
| `mini-services/api/` | eKagajSetu API — Bun + Hono service (port 3001), all document engines (docx/pdf), auth, billing, CMS |
| `mini-services/api/data/kagazsetu.db` | **Main application SQLite database (live data — 69 tables)** |
| `mini-services/api/data/r2/` | Object store: master .docx templates + generated documents (PDF/DOCX) |
| `mini-services/api/assets/` | Master template .docx assets used by the engine |
| `mini-services/api/upload/` | Uploaded dynamic templates (.docx) and working documents |
| `public/` | Static assets (logo, pdf.js worker) |
| `docs/` | Phase documentation (architecture, API, DB, deployment) |
| `scripts/`, `tests/`, `examples/` | Helper scripts, test suite, examples |
| `AGENTS.md` | Agent guidance for Antigravity & other AI IDEs (architecture, rules, run commands) |
| `.git/` | Full git history (7 commits) — continue development and push to GitHub from it |
| `Caddyfile` | Sandbox gateway config (reference only — not needed locally) |

**Not included / excluded** (regenerable / not needed to run):
`node_modules/` (both roots — restore with `bun install`), `.next/` build
cache, log files, QA verification screenshots, sandbox tooling folders.

## Services & ports

| Service | Port | Start command |
|---|---|---|
| Next.js frontend | 3000 | `bun run dev` (repo root) |
| eKagajSetu API (Bun/Hono) | 3001 | `cd mini-services/api && bun run dev` |

The frontend calls the API with relative URLs (`/api/v1/...?XTransformPort=3001`
through the sandbox gateway). On a local machine both services on their
default ports work as-is; the API auto-start bridge keeps port 3001 alive.
If you change ports, update `NEXT_PUBLIC_API_PORT`.

## Databases

Two independent SQLite databases are included **with data**:

1. `mini-services/api/data/kagazsetu.db` — the main application database
   (users, RBAC, companies, documents, templates, billing, CMS, processes,
   notifications … 69 tables). Schema migrations live in
   `mini-services/api/src/db/migrations/` and are applied automatically by
   `boot.ts` on start.
2. `db/custom.db` — Prisma bookkeeping database for the Next.js app.

Useful database commands:

```bash
# API db — re-run migrations only
cd mini-services/api && bun run db:migrate:local

# API db — reset & reseed from scratch (DESTROYS current data — avoid on this backup)
cd mini-services/api && bun run db:seed:local

# API db — consistent online backup (writes to mini-services/api/backups/)
cd mini-services/api && bash scripts/db-backup.sh daily -r

# Prisma db — push schema / migrate
bun run db:push        # dev shortcut
bun run db:migrate     # create/apply migrations
```

## Default admin bootstrap

If you need an admin account for the Admin Console (footer → Office):

```bash
cd mini-services/api && bun run bootstrap
```

(Existing accounts — including any created through the UI — are already
inside the included `kagazsetu.db`.)

## Testing & type checking (after changes)

```bash
cd mini-services/api
bun run typecheck     # strict TS, zero errors required
bun run test          # 43 tests: unit + in-process integration
```

## Next steps (mobile app + GitHub + Cloudflare)

- **Mobile app** — the same SPA shell renders a dedicated mobile layout
  (`src/arena/screens/Mobile*`); wrap with Capacitor/PWA as needed.
- **GitHub** — the `.git` history is included; push with
  `SKIP_DB=1 ./scripts/push-to-github.sh <url>` for a public repo
  (keeps databases out), or `git push` as-is for a private repo.
- **Cloudflare** — see `DEPLOY-CLOUDFLARE.md` and `docs/DEPLOYMENT.md`
  (API on Workers + D1, frontend on Pages with OpenNext).

## Deployment (optional)

The API service is dual-runtime (local Bun + Cloudflare Workers). See
`mini-services/api/wrangler.jsonc`, `DEPLOY-CLOUDFLARE.md`,
`docs/DEPLOYMENT.md` and `scripts/deploy-cloudflare.sh`.

---

*Code, templates, generated documents and databases are exactly as they
were in the sandbox on 2026-12-08.*
