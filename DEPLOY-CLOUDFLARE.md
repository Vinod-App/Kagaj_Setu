# Deploy to Cloudflare — quick guide

The full operator runbook lives in **`docs/DEPLOYMENT.md`** (reviewed
command-by-command). This is the short path.

## 1. API → Cloudflare Workers (D1 + R2)

**Option A — automated (recommended):** push to GitHub, then add the
repo secret `Settings → Secrets and variables → Actions →
CLOUDFLARE_API_TOKEN` (token scopes: Workers Scripts:Edit, D1:Edit,
Workers KV Storage:Edit). Every push to `main` that touches
`mini-services/api/**` now runs typecheck + tests + migrations +
deploy (`.github/workflows/deploy-api.yml`).

**Option B — manual:**

```bash
bunx wrangler login
./scripts/deploy-cloudflare.sh        # guided: D1 + R2 + migrations + deploy
```

One-time secrets afterwards:

```bash
cd mini-services/api
bunx wrangler secret put BOOTSTRAP_TOKEN
bunx wrangler secret put PDF_BRIDGE_URL       # container host running
bunx wrangler secret put PDF_BRIDGE_TOKEN     # scripts/pdf-bridge-server.ts
```

> **PDF note:** WeasyPrint (Devanagari shaping) cannot run on Workers.
> Deploy `scripts/pdf-bridge-server.ts` on any small container host and
> point `PDF_BRIDGE_URL` at it. DOCX generation is pure JS and works
> everywhere. Production never simulates a PDF — it returns
> `PDF_UNAVAILABLE`.

## 2. Frontend (Next.js 16) → Cloudflare

Implemented with OpenNext (`@opennextjs/cloudflare`):

- `wrangler.jsonc` (repo root) — worker `kagaj-setu` (the script
  Cloudflare Workers Builds is connected to, so GitHub pushes
  build+deploy it), `nodejs_compat`,
  static assets from `.open-next/assets`, and a **service binding**
  `API` → `kagazsetu-api`.
- `cloudflare-worker.ts` — thin wrapper in front of the OpenNext
  worker: `/api/*` is forwarded to the API worker via the service
  binding (same-origin for the browser, so cookie auth + CSRF work
  unchanged); everything else is served by Next.js.
- `NEXT_PUBLIC_API_PORT=""` at build time → the client calls
  `/api/v1` same-origin (no gateway port).
- **Build on Linux/CI, not Windows** — OpenNext bundling fails on
  Windows paths. `.github/workflows/deploy-web.yml` builds
  (`bunx opennextjs-cloudflare build`) and deploys on push to main
  (needs the `CLOUDFLARE_API_TOKEN` repo secret; deploy the API
  worker first so the service binding resolves).

Manual deploy (Linux/macOS/CI):

```bash
NEXT_PUBLIC_API_PORT="" bunx opennextjs-cloudflare build
bunx wrangler deploy
```

Custom domain later: point the domain at `kagazsetu-web` and add it
to `CORS_ORIGINS` in `mini-services/api/wrangler.jsonc` (plus
`kagazsetu-api` route for direct API access if desired).

Alternative: any Node host (`bun run build && bun run start`) also
works — the frontend is standard Next.js; in that topology put the
API behind the same origin (e.g. Caddy/reverse-proxy `/api/*`).

## 3. First-run bootstrap

```bash
curl -X POST https://<api-host>/api/v1/auth/bootstrap \
  -H 'Content-Type: application/json' \
  -d '{"token":"<BOOTSTRAP_TOKEN>","full_name":"Super Admin",
       "email":"admin@example.com","password":"<strong-pass>"}'
```

Then log in via the site footer **Office** login → Admin Console.
