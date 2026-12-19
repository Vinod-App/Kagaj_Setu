#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# db-backup.sh — eKagajSetu backup procedure (Phase 8)
#
# Produces a consistent snapshot even while the API is running:
#   1. `VACUUM INTO` (SQLite online snapshot — safe under WAL)
#   2. integrity_check on the snapshot
#   3. optional tar.gz of the R2 object store directory
#
# Output: backups/<dest>/ekagajsetu-<timestamp>.db
#         backups/<dest>/r2-objects-<timestamp>.tar.gz (with -r)
#
# Usage:
#   bash scripts/db-backup.sh                 # -> backups/daily/…
#   bash scripts/db-backup.sh pre-migration   # -> backups/pre-migration/…
#   bash scripts/db-backup.sh daily -r        # include R2 objects
# ═══════════════════════════════════════════════════════════════
set -euo pipefail

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_PATH="${DB_LOCAL_PATH:-$API_DIR/data/kagazsetu.db}"
R2_DIR="${R2_LOCAL_DIR:-$API_DIR/data/r2}"
DEST="${1:-daily}"
INCLUDE_R2="${2:-}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="$API_DIR/backups/$DEST"
mkdir -p "$OUT_DIR"

if [[ ! -f "$DB_PATH" ]]; then echo "[backup] no database at $DB_PATH"; exit 1; fi

# 1 ── online snapshot (consistent, safe while the API serves traffic)
bun -e "
const { Database } = require('bun:sqlite');
const db = new Database('$DB_PATH');
db.exec(\"VACUUM INTO '$OUT_DIR/ekagajsetu-$STAMP.db'\");
db.close();
console.log('[backup] snapshot: $OUT_DIR/ekagajsetu-$STAMP.db');
"

# 2 ── verify the snapshot
bun -e "
const { Database } = require('bun:sqlite');
const db = new Database('$OUT_DIR/ekagajsetu-$STAMP.db', { readonly: true });
const ok = db.query('PRAGMA integrity_check').get().integrity_check === 'ok';
const tables = db.query(\"SELECT COUNT(*) n FROM sqlite_master WHERE type='table'\").get().n;
db.close();
if (!ok) { console.error('[backup] snapshot failed integrity check'); process.exit(1); }
console.log('[backup] snapshot verified (' + tables + ' tables, integrity ok)');
"

# 3 ── optional object store archive
if [[ "$INCLUDE_R2" == "-r" && -d "$R2_DIR" ]]; then
  tar -czf "$OUT_DIR/r2-objects-$STAMP.tar.gz" -C "$R2_DIR" .
  echo "[backup] objects: $OUT_DIR/r2-objects-$STAMP.tar.gz"
fi

# 4 ── retention: keep the newest 14 snapshots per destination
ls -1t "$OUT_DIR"/ekagajsetu-*.db 2>/dev/null | tail -n +15 | xargs -r rm --
echo "[backup] done ($STAMP)."
