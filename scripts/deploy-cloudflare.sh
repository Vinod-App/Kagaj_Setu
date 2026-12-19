#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# deploy-cloudflare.sh — one-shot helper to deploy the eKagajSetu
# API to Cloudflare Workers (D1 + R2).
#
# Prereqs (see docs/DEPLOYMENT.md for the full runbook):
#   • Cloudflare account (Workers paid plan for D1 time travel)
#   • wrangler CLI:  bunx wrangler login
#
# The script is SAFE to re-run: it creates nothing that already
# exists, applies migrations additively, and refuses placeholders.
# ═══════════════════════════════════════════════════════════════
set -euo pipefail
cd "$(dirname "$0")/../mini-services/api"

WRANGLER="bunx wrangler"

echo "── 1/5  Checking wrangler auth…"
$WRANGLER whoami >/dev/null 2>&1 || {
  echo "✗ Not authenticated. Run:  bunx wrangler login"
  exit 1
}

echo "── 2/5  Creating D1 database (idempotent)…"
D1_ID=$($WRANGLER d1 list --json 2>/dev/null | grep -o '"uuid":"[^"]*"' | head -1 | cut -d'"' -f4 || true)
if [ -z "$D1_ID" ]; then
  $WRANGLER d1 create kagazsetu
  echo "  → put the returned database_id into wrangler.jsonc, then re-run."
  exit 0
fi
echo "  D1 found: $D1_ID — ensure wrangler.jsonc database_id matches."

echo "── 3/5  Creating R2 bucket (idempotent)…"
$WRANGLER r2 bucket create kagazsetu-documents 2>/dev/null || echo "  bucket already exists (ok)"

echo "── 4/5  Applying D1 migrations (additive — data preserved)…"
$WRANGLER d1 migrations apply kagazsetu --remote

echo "── 5/5  Deploying the Worker…"
if grep -q "REPLACE_WITH_YOUR_D1_DATABASE_ID" wrangler.jsonc; then
  echo "✗ wrangler.jsonc still has a placeholder database_id — fix it first."
  exit 1
fi
$WRANGLER deploy

cat <<'NEXT'

✓ API deployed. Remaining one-time steps (see docs/DEPLOYMENT.md):
    bunx wrangler secret put BOOTSTRAP_TOKEN
    bunx wrangler secret put PDF_BRIDGE_URL      # WeasyPrint bridge host
    bunx wrangler secret put PDF_BRIDGE_TOKEN
    # then bootstrap the Super Admin:
    curl -X POST https://<your-worker>.workers.dev/api/v1/auth/bootstrap \
      -H 'Content-Type: application/json' \
      -d '{"token":"<BOOTSTRAP_TOKEN>","full_name":"…","email":"…","password":"…"}'

Frontend: deploy with OpenNext for Cloudflare (DEPLOY-CLOUDFLARE.md §2)
NEXT
