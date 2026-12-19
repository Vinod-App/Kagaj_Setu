#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# db-restore.sh — eKagajSetu restore procedure (Phase 8)
#
# SAFETY (all enforced, learned the hard way in testing):
#   • REFUSES to run while the API is serving (a live SQLite/WAL
#     handle + stale -wal/-shm files corrupt a swapped-in file).
#   • Refuses to run against a non-empty database unless --force.
#   • Refuses to restore a snapshot that fails integrity_check.
#   • Always takes a safety backup of the current database first.
#   • Removes stale -wal/-shm sidecars from the replaced database.
#
# Usage:  bash scripts/db-restore.sh <snapshot.db> [--force]
# ═══════════════════════════════════════════════════════════════
set -euo pipefail

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_PATH="${DB_LOCAL_PATH:-$API_DIR/data/kagazsetu.db}"

SNAPSHOT="${1:-}"
FORCE="${2:-}"
if [[ -z "$SNAPSHOT" || ! -f "$SNAPSHOT" ]]; then
  echo "[restore] usage: bash scripts/db-restore.sh <snapshot.db> [--force]"; exit 1
fi
SNAPSHOT="$(cd "$(dirname "$SNAPSHOT")" && pwd)/$(basename "$SNAPSHOT")"
echo "[restore] snapshot: $SNAPSHOT"

# 1 ── refuse to run while the API is up (live WAL handle corrupts swaps)
if curl -sf -m 2 http://localhost:3001/api/v1/health > /dev/null 2>&1; then
  echo "[restore] the API is running on :3001 — stop it first (a live SQLite"
  echo "[restore] handle plus stale WAL sidecars corrupt a swapped database)."
  exit 1
fi

# 2 ── verify the snapshot BEFORE touching anything
bun -e "
const { Database } = require('bun:sqlite');
const db = new Database(process.argv[1], { readonly: true });
const ok = db.query('PRAGMA integrity_check').get().integrity_check === 'ok';
const fk = db.query('PRAGMA foreign_key_check').all().length;
const mig = db.query('SELECT COUNT(*) n FROM d1_migrations').get().n;
db.close();
if (!ok) { console.error('[restore] snapshot failed integrity_check — aborting'); process.exit(1); }
if (fk > 0) { console.error('[restore] snapshot has ' + fk + ' FK violations — aborting'); process.exit(1); }
console.log('[restore] snapshot verified (integrity ok, ' + mig + ' migrations, 0 FK violations)');
" "$SNAPSHOT"

# 3 ── refuse to clobber a populated database without --force
if [[ -f "$DB_PATH" ]]; then
  ROWS=$(bun -e "
const { Database } = require('bun:sqlite');
const db = new Database(process.argv[1], { readonly: true });
const n = db.query('SELECT COUNT(*) n FROM users').get().n;
db.close(); console.log(n);
" "$DB_PATH")
  if [[ "$ROWS" != "0" && "$FORCE" != "--force" ]]; then
    echo "[restore] target database has $ROWS user rows — pass --force to overwrite"; exit 1
  fi
  # 4 ── safety backup of the current state (name only, no nested paths)
  bash "$API_DIR/scripts/db-backup.sh" pre-restore
fi

# 5 ── swap in the snapshot + remove stale WAL sidecars of the OLD file
mkdir -p "$(dirname "$DB_PATH")"
cp "$SNAPSHOT" "$DB_PATH"
rm -f "$DB_PATH-wal" "$DB_PATH-shm" "$DB_PATH-journal"
echo "[restore] database replaced: $DB_PATH (WAL sidecars cleared)"

# 6 ── optional objects archive note (never auto-extracted)
CANDIDATE="$(ls "$(dirname "$SNAPSHOT")"/r2-objects-*.tar.gz 2>/dev/null | tail -n 1 || true)"
if [[ -n "$CANDIDATE" ]]; then
  echo "[restore] objects archive found: $CANDIDATE — NOT extracted automatically."
  echo "[restore] to restore objects:  tar -xzf $CANDIDATE -C \${R2_LOCAL_DIR:-$API_DIR/data/r2}"
fi

echo "[restore] done. Start the API — it applies any pending migrations on boot."
