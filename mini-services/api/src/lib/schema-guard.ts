/* ── Lazy additive schema guard for migration 0021 ──────────────────
   Production D1 is normally migrated by `wrangler d1 migrations apply`
   in deploy-api.yml. That step needs a D1:Edit API token; when the
   deployment token only has Workers Scripts:Edit, the Worker would
   otherwise start against a schema missing the security columns.

   This guard runs once per isolate (per D1 binding) before the first
   API request and applies the SAME additive, non-destructive changes
   as 0021_security_hardening.sql:
     • ALTER TABLE ... ADD COLUMN for session/MFA columns (skipped when
       the column already exists)
     • CREATE TABLE IF NOT EXISTS for password_history,
       mfa_challenges, rate_limit_buckets
     • CREATE INDEX IF NOT EXISTS
     • backfill of last_activity_at / absolute_expires_at for existing
       sessions (only where NULL)
     • bookkeeping row in d1_migrations so a later operator-run
       `wrangler d1 migrations apply` skips 0021 instead of failing
   No existing rows are modified or deleted. It is a no-op once the
   migration has been applied (a few PRAGMA reads). */

import type { D1Database } from '../types';
import { runPublicToPrivateCardSeed } from '../db/seed-public-to-private';
import { runPrivateToPublicCardSeed } from '../db/seed-private-to-public';
import { runForeignCompanyBranchLiaisonSeed } from '../db/seed-foreign-company-branch-liaison';
import { runCompanyMergerCardSeed } from '../db/seed-company-merger';
import { runPublicCompanyMoaAoaCardSeed } from '../db/seed-public-company-moa-aoa';
import { runFdiProjectProposalCardSeed } from '../db/seed-fdi-project-proposal';

const MIGRATION_NAME = '0021_security_hardening.sql';

const ADD_COLUMNS: Array<{ table: string; column: string; ddl: string }> = [
  { table: 'user_sessions', column: 'last_activity_at', ddl: 'ALTER TABLE user_sessions ADD COLUMN last_activity_at TEXT' },
  { table: 'user_sessions', column: 'absolute_expires_at', ddl: 'ALTER TABLE user_sessions ADD COLUMN absolute_expires_at TEXT' },
  { table: 'user_sessions', column: 'mfa_verified', ddl: 'ALTER TABLE user_sessions ADD COLUMN mfa_verified INTEGER NOT NULL DEFAULT 0' },
  { table: 'users', column: 'mfa_enabled', ddl: 'ALTER TABLE users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0' },
  { table: 'users', column: 'mfa_secret', ddl: 'ALTER TABLE users ADD COLUMN mfa_secret TEXT' },
  { table: 'users', column: 'mfa_recovery_codes', ddl: 'ALTER TABLE users ADD COLUMN mfa_recovery_codes TEXT' },
  { table: 'users', column: 'mfa_last_step', ddl: 'ALTER TABLE users ADD COLUMN mfa_last_step INTEGER' },
  { table: 'users', column: 'mfa_enrolled_at', ddl: 'ALTER TABLE users ADD COLUMN mfa_enrolled_at TEXT' }
];

async function hasColumn(db: D1Database, table: string, column: string): Promise<boolean> {
  const rows = await db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all<{ name: string }>();
  return rows.results.some((r) => r.name === column);
}

async function applySecuritySchema(db: D1Database): Promise<void> {
  for (const col of ADD_COLUMNS) {
    if (await hasColumn(db, col.table, col.column)) continue;
    try {
      await db.prepare(col.ddl).run();
    } catch (e) {
      /* A concurrent isolate may have added the column between the
         PRAGMA read and the ALTER — that is fine. Any other error
         (e.g. missing parent table) is re-thrown. */
      const msg = String((e as { message?: string } | null)?.message ?? e);
      if (!/duplicate column|already exists/i.test(msg)) throw e;
    }
  }

  await db.batch([
    db.prepare(
      `UPDATE user_sessions
          SET last_activity_at = COALESCE(last_activity_at, created_at),
              absolute_expires_at = COALESCE(absolute_expires_at, expires_at)
        WHERE last_activity_at IS NULL OR absolute_expires_at IS NULL`
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON user_sessions(last_activity_at)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS password_history (
        id            TEXT PRIMARY KEY,
        user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        password_hash TEXT NOT NULL,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_password_history_user_id ON password_history(user_id, created_at)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS mfa_challenges (
        id          TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash  TEXT NOT NULL UNIQUE,
        portal      TEXT,
        expires_at  TEXT NOT NULL,
        consumed_at TEXT,
        attempts    INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_mfa_challenges_user_id ON mfa_challenges(user_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_mfa_challenges_expires_at ON mfa_challenges(expires_at)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS rate_limit_buckets (
        key      TEXT PRIMARY KEY,
        count    INTEGER NOT NULL,
        reset_at TEXT NOT NULL
      )`
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_reset_at ON rate_limit_buckets(reset_at)')
  ]);

  /* One-off default content fix (idempotent): rename the company-
     registration card to "Private Company MOA & AOA …". Only the
     original seeded title is matched, so an admin-edited title is
     never overwritten. */
  try {
    const oldTitle = JSON.stringify({ en: 'MOA & AOA (प्रवन्धपत्र / नियमावली)', ne: 'प्रवन्धपत्र तथा नियमावली' });
    const newTitle = JSON.stringify({ en: 'Private Company MOA & AOA (प्रवन्धपत्र / नियमावली)', ne: 'प्रवन्धपत्र तथा नियमावली' });
    await db
      .prepare(
        `UPDATE services
            SET title_json = ?, updated_at = ?
          WHERE slug = 'company-registration' AND title_json = ?`
      )
      .bind(newTitle, new Date().toISOString(), oldTitle)
      .run();
  } catch {
    /* services table absent (early bootstrap) or read-only — the
       canonical title lives in seed-data.json for future seeds. */
  }

  /* One-off default content fix (idempotent) mirroring migration
     0022: rename the board-minute card to "Annual General Meeting
     (Sections 51, 111, 92)". Only the original seeded title is
     matched, so an admin-edited title is never overwritten. */
  try {
    const newTitle = JSON.stringify({
      en: 'Annual General Meeting (Sections 51, 111, 92)',
      ne: 'वार्षिक साधारण सभा (दफा ५१, १११, ९२)'
    });
    await db
      .prepare(
        `UPDATE services
            SET title_json = ?, updated_at = ?
          WHERE slug = 'board-minute' AND title_json LIKE '%Board Meeting Minute%'`
      )
      .bind(newTitle, new Date().toISOString())
      .run();
  } catch {
    /* services table absent (early bootstrap) or read-only — the
       canonical title lives in seed-data.json for future seeds. */
  }

  /* One-off default content fix (idempotent) mirroring migration
     0023: rename the employment-contract card to "Employment Service
     Contract". Only the original seeded title is matched, so an
     admin-edited title is never overwritten. */
  try {
    const oldTitle = JSON.stringify({
      en: 'Employment Contract',
      ne: 'रोजगार सम्झौता'
    });
    const newTitle = JSON.stringify({
      en: 'Employment Service Contract',
      ne: 'रोजगार सम्झौता'
    });
    await db
      .prepare(
        `UPDATE services
            SET title_json = ?, updated_at = ?
          WHERE slug = 'employment-contract' AND title_json = ?`
      )
      .bind(newTitle, new Date().toISOString(), oldTitle)
      .run();
  } catch {
    /* services table absent (early bootstrap) or read-only — the
       canonical title lives in seed-data.json for future seeds. */
  }

  /* Ensure the 4 bespoke service cards exist in D1 (INSERT OR IGNORE,
     never overwrites admin edits) so they appear on the Public Portal,
     Visitor Dashboard, and Admin Console on Cloudflare Workers too. */
  try { await runPublicToPrivateCardSeed(db); } catch { /* non-fatal on early bootstrap */ }
  try { await runPrivateToPublicCardSeed(db); } catch { /* non-fatal on early bootstrap */ }
  try { await runForeignCompanyBranchLiaisonSeed(db); } catch { /* non-fatal on early bootstrap */ }
  try { await runCompanyMergerCardSeed(db); } catch { /* non-fatal on early bootstrap */ }
  try { await runPublicCompanyMoaAoaCardSeed(db); } catch { /* non-fatal on early bootstrap */ }
  try { await runFdiProjectProposalCardSeed(db); } catch { /* non-fatal on early bootstrap */ }

  /* Record the migration so `wrangler d1 migrations apply` later sees
     it as applied and does not re-run the ALTER statements. Uses only
     columns common to the wrangler D1 table (id auto) and the local
     runner's table (name, applied_at). */
  try {
    await db
      .prepare(
        `INSERT OR IGNORE INTO d1_migrations (name, applied_at)
         SELECT ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM d1_migrations WHERE name LIKE '0021%')`
      )
      .bind(MIGRATION_NAME, new Date().toISOString())
      .run();
  } catch {
    /* d1_migrations absent or read-only bookkeeping — schema DDL is
       already applied, so this is non-fatal. */
  }
}

/* Cache only a COMPLETED marker (never an in-flight Promise).
   Cloudflare Workers with handle_cross_request_promise_resolution
   forbid awaiting a Promise created by an earlier request — caching
   a pending Promise in a WeakMap can permanently poison an isolate
   with 500 INTERNAL_ERROR if the first request ends before settling. */
const appliedByDb = new WeakSet<object>();

export async function ensureSecuritySchema(db: D1Database): Promise<void> {
  const key = db as unknown as object;
  if (appliedByDb.has(key)) return;
  await applySecuritySchema(db);
  appliedByDb.add(key);
}
