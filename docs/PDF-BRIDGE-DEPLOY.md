# PDF bridge deployment — real PDFs on Cloudflare (Free plan)

Cloudflare Workers cannot run LibreOffice (`soffice`) or WeasyPrint, so the
`kagazsetu-api` Worker delegates PDF rendering to this bridge over HTTPS.
Until the two Worker secrets below are set, generation succeeds with
**DOCX only** (+ a warning toast) and `/api/v1/health` reports
`pdf: unavailable`. No code change is needed to enable PDFs — only hosting
the bridge and setting the secrets.

## 1. Deploy the bridge (free container host)

### Option A — Render (free, blueprint in repo root)

1. Create a free account at <https://render.com> (GitHub sign-in works).
2. Dashboard → **New → Blueprint** → select `Vinod-App/Kagaj_Setu`.
   Render reads `render.yaml` (Dockerfile `mini-services/api/Dockerfile.pdf-bridge`,
   health check `/health`, region Singapore).
   *Manual alternative:* New → Web Service → connect repo → Runtime **Docker** →
   Dockerfile path `mini-services/api/Dockerfile.pdf-bridge`.
3. When prompted, set **`KS_BRIDGE_TOKEN`** to a long random string
   (password manager — treat like a password).
4. Create Web Service. First build takes several minutes (LibreOffice).
   The service URL will be like `https://kagazsetu-pdf-bridge.onrender.com`.
5. Verify: open `https://<your-service>.onrender.com/health`
   → `{"ok":true,"service":"kagazsetu-pdf-bridge"}`.

### Option B — Fly.io (from `mini-services/api/`)

```bash
fly launch --no-deploy --dockerfile Dockerfile.pdf-bridge --name kagazsetu-pdf-bridge
fly secrets set KS_BRIDGE_TOKEN=<long-random-token>
fly deploy
```
Verify: `curl https://kagazsetu-pdf-bridge.fly.dev/health`

### Keep-warm (free tiers sleep when idle)

Render/Fly free instances spin down after idle; the first conversion after
idle is slow (wake-up). The Worker retries once on network errors. To avoid
cold starts entirely, ping `https://<your-service>/health` every ~10 minutes
from any free cron (e.g. cron-job.org) — `/health` is unauthenticated and free.

## 2. Wire the Worker secrets (one time)

From `mini-services/api/` (uses the existing Wrangler login):

```bash
npx wrangler secret put PDF_BRIDGE_URL    # enter https://<your-service>.onrender.com  (no trailing slash needed)
npx wrangler secret put PDF_BRIDGE_TOKEN  # enter the SAME token as KS_BRIDGE_TOKEN
npx wrangler deploy                       # redeploy so the new env is picked up
```

Never commit the token. `PDF_BRIDGE_URL` must be `https://` (loopback
`http://localhost` is accepted for local testing only).

## 3. Verify

```bash
curl https://kagazsetu-api.online-ear2022.workers.dev/api/v1/health
# expect checks.pdf.status == "ok"

# Bridge directly (optional):
curl https://<your-service>.onrender.com/health
```

Then in the app: generate any document (e.g. name-change) with format
**both** — the result should list **pdf + docx** files with no
“DOCX only” warning, and the live preview uses the faithful PDF again.

## How it fits together

| Piece | Where |
|---|---|
| Bridge server (LibreOffice + WeasyPrint) | `mini-services/api/scripts/pdf-bridge-server.ts` |
| Container image | `mini-services/api/Dockerfile.pdf-bridge` |
| Render blueprint | `render.yaml` (repo root) |
| Worker routing (`/render`, `/convert`, cold-start retry) | `mini-services/api/src/lib/engine/pdf-registry.ts`, `docxpdf-registry.ts` |
| Local (no bridge needed) | Bun entry registers soffice/WeasyPrint in-process (`mini-services/api/index.ts`) |
| Workers Paid alternative | `mini-services/api/wrangler.containers.jsonc` (Cloudflare Containers, prepared) |
