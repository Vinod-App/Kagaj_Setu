/* ── Idempotent migration runner (local Bun runtime) ─────────────
   Tracks applied migrations in `d1_migrations(name, applied_at)`.
   Each pending file is applied inside ONE transaction (BEGIN …
   COMMIT with sequential execution), together with its bookkeeping
   row, so a crash can never leave a half-applied migration recorded.

   Sequential (not batch/prepared-upfront) execution matters: later
   statements may depend on DDL run by earlier ones — e.g. migration
   0005 rebuilds the users table (RENAME → CREATE → INSERT … SELECT
   → DROP), which cannot be pre-compiled against the old schema.

   Parent-table rebuild support:
     A migration whose SQL contains the marker
        -- @ekagajsetu:foreign-keys-off
     is executed with connection-level `PRAGMA foreign_keys = OFF`
     (set BEFORE the transaction — SQLite ignores the pragma inside
     one) and `PRAGMA legacy_alter_table = ON` (so RENAME does not
     rewrite child REFERENCES clauses). This is the verified-safe
     way to rebuild a parent table without cascade-deleting child
     rows in the development database. After the transaction the
     pragmas are restored and `PRAGMA foreign_key_check` must report
     zero violations, otherwise the migration fails loudly.

   D1-only pragmas (`PRAGMA defer_foreign_keys`) are skipped by the
   local runner — they are inert locally; wrangler applies them on
   Cloudflare D1, which reads the very same SQL files.

   Production path (documented, not executed here):
     wrangler d1 migrations apply kagazsetu --remote
   ─────────────────────────────────────────────────────────────── */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { D1Database } from '../types';
import { D1Local, splitSqlStatements, stripSqlComments } from '../adapters/d1-local';

export const MIGRATIONS_DIR = join(import.meta.dir, 'migrations');

/** Marker that switches the runner into safe-rebuild mode (see header). */
const FK_OFF_MARKER = '@ekagajsetu:foreign-keys-off';

export interface MigrationOutcome {
  applied: string[];
  skipped: string[];
}

function isD1OnlyPragma(statement: string): boolean {
  return /^PRAGMA\s+defer_foreign_keys\b/i.test(stripSqlComments(statement));
}

export async function runMigrations(
  db: D1Database,
  migrationsDir: string = MIGRATIONS_DIR
): Promise<MigrationOutcome> {
  await db.exec(`CREATE TABLE IF NOT EXISTS d1_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>();
  const alreadyApplied = new Set(appliedRows.results.map((r) => r.name));

  const applied: string[] = [];
  const skipped: string[] = [];
  for (const file of files) {
    if (alreadyApplied.has(file)) {
      skipped.push(file);
      continue;
    }
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    const statements = splitSqlStatements(sql).filter((s) => !isD1OnlyPragma(s));

    if (!(db instanceof D1Local)) {
      /* Non-local D1-shaped clients (unused today; wrangler handles D1). */
      await db.batch(
        statements
          .map((s) => db.prepare(s))
          .concat([db.prepare('INSERT INTO d1_migrations (name, applied_at) VALUES (?, ?)').bind(file, new Date().toISOString())])
      );
      applied.push(file);
      continue;
    }

    const local = db as D1Local;
    const rebuildMode = sql.includes(FK_OFF_MARKER);
    const bookkeeping = `INSERT INTO d1_migrations (name, applied_at) VALUES ('${file.replace(/'/g, "''")}', '${new Date().toISOString()}')`;

    if (rebuildMode) {
      // Must happen BEFORE the transaction — SQLite ignores the
      // foreign_keys pragma inside one.
      local.setForeignKeys(false);
      local.setLegacyAlterTable(true);
    }
    try {
      local.runScriptStatements([...statements, bookkeeping]);
      if (rebuildMode) {
        local.setLegacyAlterTable(false);
        local.setForeignKeys(true);
        const violations = local.foreignKeyViolations();
        if (violations > 0) {
          throw new Error(
            `migration ${file}: foreign_key_check reported ${violations} violation(s) after apply`
          );
        }
      }
    } catch (error) {
      if (rebuildMode) {
        // Restore connection defaults even when the script rolled back.
        try {
          local.setLegacyAlterTable(false);
          local.setForeignKeys(true);
        } catch {
          /* connection-level restore is best-effort */
        }
      }
      throw error;
    }
    applied.push(file);
  }
  return { applied, skipped };
}
