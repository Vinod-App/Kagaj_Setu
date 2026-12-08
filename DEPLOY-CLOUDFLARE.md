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

Use OpenNext for Cloudflare:

```bash
bun add -D @opennextjs/cloudflare wrangler
```

Create `wrangler.jsonc` (frontend root):

```jsonc
{
  "name": "kagazsetu-web",
  "main": ".open-next/worker.js",
  "compatibility_date": "2025-01-15",
  "assets": { "directory": ".open-next/assets" },
  "vars": { "NEXT_PUBLIC_API_PORT": "" }
}
```

Build & deploy:

```bash
bunx opennextjs-cloudflare build
bunx wrangler deploy
```

Set `NEXT_PUBLIC_API_PORT=""` in the frontend env so the API client
calls `/api/v1` on the same origin — then either route the Worker to
the API worker on the same domain, or add the frontend origin to the
API worker's `CORS_ORIGINS` (wrangler.jsonc) — cookie auth needs it.

Alternative: any Node host (`bun run build && bun run start`) also
works — the frontend is standard Next.js.

## 3. First-run bootstrap

```bash
curl -X POST https://<api-host>/api/v1/auth/bootstrap \
  -H 'Content-Type: application/json' \
  -d '{"token":"<BOOTSTRAP_TOKEN>","full_name":"Super Admin",
       "email":"admin@example.com","password":"<strong-pass>"}'
```

Then log in via the site footer **Office** login → Admin Console.
