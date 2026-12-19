#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# push-to-github.sh — push the eKagajSetu repo to GitHub.
#
# Usage:
#   ./scripts/push-to-github.sh https://github.com/<user>/ekagajsetu.git
#
# Or set GITHUB_REPO first. The repo should be created EMPTY on
# GitHub first (no README/license — this repo brings its own).
# ═══════════════════════════════════════════════════════════════
set -euo pipefail

REPO_URL="${1:-${GITHUB_REPO:-}}"
if [ -z "$REPO_URL" ]; then
  echo "Usage: $0 <github-repo-url>"
  echo "  e.g. $0 https://github.com/youruser/ekagajsetu.git"
  echo "  or   GITHUB_REPO=git@github.com:youruser/ekagajsetu.git $0"
  exit 1
fi

cd "$(dirname "$0")/.."

if [ ! -d .git ]; then
  echo "✗ No git repo found — run: git init && git add -A && git commit -m 'Initial release'"
  exit 1
fi

# Sanity: refuse to push secrets or stray databases.
# NOTE: the seeded DB + R2 store and db/custom.db are intentionally
# tracked (sandbox persistence — see .gitignore). To publish on
# GitHub, run with SKIP_DB=1 to exclude them from the push.
LEAKS=$(git ls-files | grep -E '^\.env$|^\.env\..+$|^\.next/|^node_modules/' | grep -v '\.env\.example$' || true)
if [ -n "$LEAKS" ]; then
  echo "✗ Refusing to push — tracked files violate the security policy:"
  echo "$LEAKS"
  exit 1
fi

if [ "${SKIP_DB:-0}" = "1" ]; then
  echo "→ SKIP_DB=1: excluding tracked databases from the GitHub push…"
  git rm -r --cached -q mini-services/api/data db/custom.db
  git commit -q -m "chore: exclude local databases from the public mirror" || true
fi

git remote remove origin 2>/dev/null || true
git remote add origin "$REPO_URL"
git push -u origin main

echo
echo "✓ Pushed to $REPO_URL"
echo "  Next: add the CLOUDFLARE_API_TOKEN repo secret to enable the"
echo "  deploy workflow (.github/workflows/deploy-api.yml)."
