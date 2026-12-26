/* ── Remote seed / migration bootstrap for Cloudflare D1 + R2 ─────
   The Bun boot sequence (index.ts) cannot run on Workers (node:fs
   asset reads), so this script replays the EXACT same migrations +
   seeds against the REMOTE bindings via Wrangler's platform proxy.
   Remote bindings require "remote": true in wrangler.jsonc and do
   NOT work under the Bun runtime — run with Node via tsx:

     bunx tsx scripts/seed-remote.ts            # migrate + seed
     bunx tsx scripts/seed-remote.ts --probe    # only the pragma/remote probe
     (on Windows, run from a short path — Node ESM chokes on
      absolute Windows paths with spaces in some loaders)

   Migrations are applied SEQUENTIALLY (prepare+run per statement):
   pre-compiled batches fail on table-rebuild migrations (0005/0011)
   whose later statements reference the renamed table. Everything is
   idempotent / marker-guarded exactly like local boot, so re-running
   is safe. Master DOCX assets are read from ./assets (local disk)
   and published into the remote R2 bucket by the seed functions. */
import { getPlatformProxy } from 'wrangler';
import { join } from 'node:path';
import { runSeed } from '../src/db/seed';
import { runPhase4Seed } from '../src/db/seed-phase4';
import { runPhase5Seed } from '../src/db/seed-phase5';
import { runPhase6Seed } from '../src/db/seed-phase6';
import { runPhase7Seed } from '../src/db/seed-phase7';
import { runThreePlansSeed } from '../src/db/seed-three-plans';
import { runMasterTemplateSeed } from '../src/db/seed-master';
import { runMoaAoaSeed } from '../src/db/seed-moa-aoa';
import { runMoaAoaCardSeed } from '../src/db/seed-moa-aoa-card';
import { runSingleMoaAoaSeed } from '../src/db/seed-moa-aoa-single';
import { runApplicationSeed } from '../src/db/seed-application';
import { runAddressChangeSeed } from '../src/db/seed-address-change';
import { runNameChangeSeed } from '../src/db/seed-name-change';
import { runCapitalChangeSeed } from '../src/db/seed-capital-change';
import { runShareTransferSeed } from '../src/db/seed-share-transfer';
import { runPratiLipiSeed } from '../src/db/seed-prati-lipi';
import { runDeclarationSeed } from '../src/db/seed-declaration';
import { runAgmMinuteSeed } from '../src/db/seed-agm-minute';
import { runDafa51Seed } from '../src/db/seed-dafa51';
import { runDafa92Seed } from '../src/db/seed-dafa92';
import { runAuditorChangeSeed } from '../src/db/seed-auditor-change';
import { runGeneralMinuteSeed } from '../src/db/seed-general-minute';
import { runInitialInfoCardSeed } from '../src/db/seed-initial-info';
import { runEmpowermentCardSeed } from '../src/db/seed-empowerment-contract';
import { runFooterPagesSeed } from '../src/db/seed-footer-pages';
import { registerDocxPdfRenderer } from '../src/lib/engine/docxpdf-registry';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';
import { readdirSync, readFileSync } from 'node:fs';
import type { D1Database, R2Bucket, Env } from '../src/types';

/* Local copies of the SQL splitter from src/adapters/d1-local.ts —
   imported here would pull `bun:sqlite` into the graph, which Node
   (required for remote platform-proxy bindings) cannot load. */
function hasExecutableSql(statement: string): boolean {
  return statement
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim()
    .length > 0;
}
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1] ?? '';
    if (inLineComment) {
      current += char;
      if (char === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      current += char;
      if (char === '*' && next === '/') {
        current += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && char === '-' && next === '-') {
      inLineComment = true;
      current += char;
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && char === '/' && next === '*') {
      inBlockComment = true;
      current += char;
      continue;
    }
    if (char === "'" && !inDoubleQuote) inSingleQuote = !inSingleQuote;
    else if (char === '"' && !inSingleQuote) inDoubleQuote = !inDoubleQuote;
    if (char === ';' && !inSingleQuote && !inDoubleQuote) {
      statements.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  statements.push(current);
  return statements.map((s) => s.trim()).filter((s) => s.length > 0 && hasExecutableSql(s));
}
function stripSqlComments(statement: string): string {
  return statement
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim();
}
const MIGRATIONS_DIR = join(process.cwd(), 'src/db/migrations');

registerDocxPdfRenderer(sofficeDocxToPdf);

const probeOnly = process.argv.includes('--probe');
/* --only=<name[,name]> runs just the named remote seed(s) without
   replaying migrations or the other seeds (used by CI to publish the
   Share Transfer master to production safely). */
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const only = onlyArg
  ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;

/** Rewrite rename-first parent rebuilds (ALTER t RENAME TO t_old;
 *  CREATE t; INSERT SELECT FROM t_old; DROP t_old) into the safe
 *  create-new pattern (CREATE t__new; INSERT INTO t__new SELECT
 *  FROM t; DROP t; RENAME t__new→t). D1 rewrites child FK
 *  references on RENAME regardless of legacy_alter_table, which
 *  leaves children pointing at the dropped table — the create-new
 *  pattern never rewrites references, so it is D1-safe. */
function transformRenameRebuilds(statements: string[]): string[] {
  /* pre-scan: rename-FIRST rebuilds only — ALTER t RENAME TO t_old
     immediately followed by CREATE TABLE t. Rename-LAST rebuilds
     (CREATE t_new; …; DROP t; ALTER t_new RENAME TO t — migration
     0011) pass through untouched. */
  const bases = new Map<string, string>(); // oldName -> baseName
  for (let i = 0; i < statements.length - 1; i++) {
    const clean = stripSqlComments(statements[i]).trim();
    const m = clean.match(/^ALTER\s+TABLE\s+(\w+)\s+RENAME\s+TO\s+(\w+)$/i);
    if (!m) continue;
    const next = stripSqlComments(statements[i + 1]).trim();
    if (new RegExp(`^CREATE\\s+TABLE\\s+${m[1]}\\s*\\(`, 'i').test(next)) {
      bases.set(m[2], m[1]);
    }
  }
  if (bases.size === 0) return statements;
  const out: string[] = [];
  for (const stmt of statements) {
    const clean = stripSqlComments(stmt).trim();
    const mRename = clean.match(/^ALTER\s+TABLE\s+(\w+)\s+RENAME\s+TO\s+(\w+)$/i);
    if (mRename && bases.get(mRename[2]) === mRename[1]) continue;
    const mDrop = clean.match(/^DROP\s+TABLE\s+(\w+)$/i);
    if (mDrop && bases.has(mDrop[1])) {
      const base = bases.get(mDrop[1])!;
      out.push(`DROP TABLE ${base}`);
      out.push(`ALTER TABLE ${base}__new RENAME TO ${base}`);
      continue;
    }
    let s = clean;
    const mCreate = s.match(/^CREATE\s+TABLE\s+(\w+)\s*\(/i);
    if (mCreate && [...bases.values()].includes(mCreate[1])) {
      s = s.replace(/^CREATE\s+TABLE\s+\w+/i, `CREATE TABLE ${mCreate[1]}__new`);
    }
    for (const [oldName, base] of bases) {
      s = s.replace(new RegExp(`\\bINSERT\\s+INTO\\s+${base}\\b`, 'i'), `INSERT INTO ${base}__new`);
      s = s.replace(new RegExp(`\\bFROM\\s+${oldName}\\b`, 'i'), `FROM ${base}`);
    }
    out.push(s);
  }
  return out;
}

async function migrateRemote(dbRaw: D1Database): Promise<void> {
  /* one sticky session for the whole migration run: pragmas and
     sequential DDL visibility (table rebuilds) only hold within a
     single D1 session */
  const db = (typeof (dbRaw as { withSession?: unknown }).withSession === 'function'
    ? (dbRaw as unknown as { withSession: () => D1Database }).withSession()
    : dbRaw) as D1Database;
  await db.prepare(`CREATE TABLE IF NOT EXISTS d1_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`).run();
  const appliedRows = await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>();
  const done = new Set(appliedRows.results.map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (done.has(file)) { console.log(`  skip ${file}`); continue; }
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const rebuild = sql.includes('@ekagajsetu:foreign-keys-off');
    const rawStatements = splitSqlStatements(sql).filter(
      (s) => !/^PRAGMA\s+defer_foreign_keys\b/i.test(stripSqlComments(s))
    );
    const statements = rebuild ? transformRenameRebuilds(rawStatements) : rawStatements;
    console.log(`  apply ${file} (${statements.length} statements, sequential)`);
    if (rebuild) {
      await db.prepare('PRAGMA legacy_alter_table = ON').run();
      await db.prepare('PRAGMA foreign_keys = OFF').run();
    }
    try {
      for (let i = 0; i < statements.length; i++) {
        try {
          await db.prepare(statements[i]).run();
        } catch (e) {
          console.log(`  !! stmt ${i + 1}/${statements.length} failed: ${statements[i].slice(0, 160).replace(/\s+/g, ' ')}`);
          throw e;
        }
      }
      await db.prepare('INSERT INTO d1_migrations (name, applied_at) VALUES (?, ?)').bind(file, new Date().toISOString()).run();
    } finally {
      if (rebuild) {
        await db.prepare('PRAGMA legacy_alter_table = OFF').run();
        await db.prepare('PRAGMA foreign_keys = ON').run();
        const violations = await db.prepare('PRAGMA foreign_key_check').all();
        if (violations.results.length > 0) {
          throw new Error(`migration ${file}: foreign_key_check reported ${violations.results.length} violation(s)`);
        }
      }
    }
  }
}

async function main(): Promise<void> {
  const proxy = await getPlatformProxy<Env>({ configPath: join(process.cwd(), 'wrangler.jsonc') });
  const db = proxy.env.DB as unknown as D1Database;
  const bucket = proxy.env.BUCKET as unknown as R2Bucket;
  try {
    /* remote probe: fresh remote DB starts with ~0 tables */
    const tables = await db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").first<{ n: number }>();
    console.log(`remote probe: tables=${tables?.n}`);
    for (const pragma of ['legacy_alter_table', 'foreign_keys']) {
      try {
        await db.prepare(`PRAGMA ${pragma} = ON`).run();
        const v = await db.prepare(`PRAGMA ${pragma}`).all();
        console.log(`  PRAGMA ${pragma}=ON ok; readback:`, JSON.stringify(v.results));
      } catch (e) {
        console.log(`  PRAGMA ${pragma}: FAILED — ${String(e)}`);
      }
    }
    if (probeOnly) return;

    if (!only) {
      console.log('── remote migrations ──');
      await migrateRemote(db);
    }

    const env = { ENVIRONMENT: 'production', LOG_LEVEL: 'info' } as unknown as Env;
    /* the base seed (categories/offices/services/users that every
       later seed FK-resolves against) intentionally refuses to run
       under ENVIRONMENT=production — run it in dev mode here, exactly
       as a fresh local boot would; production hardening (no demo
       simulator etc.) comes from the Worker's ENVIRONMENT var. */
    const devEnv = { ENVIRONMENT: 'development', LOG_LEVEL: 'info' } as unknown as Env;
    const step = async (name: string, fn: () => Promise<unknown>) => {
      try { console.log(name, JSON.stringify(await fn())); }
      catch (e) { console.log(name, 'FAILED —', e instanceof Error ? (e.stack ?? e.message) : String(e)); }
    };

    if (only) {
      console.log('── remote seeds (selected: ' + [...only].join(', ') + ') ──');
      if (only.has('share-transfer')) await step('runShareTransferSeed:', () => runShareTransferSeed(db, bucket));
      if (only.has('footer-pages')) await step('runFooterPagesSeed:', () => runFooterPagesSeed(db));
      console.log('── remote seed complete ──');
      return;
    }

    console.log('── remote seeds (same sequence as index.ts boot) ──');
    await step('runSeed:', () => runSeed(db, devEnv));
    await step('runPhase4Seed:', () => runPhase4Seed(db));
    await step('runPhase5Seed:', () => runPhase5Seed(db));
    await step('runPhase6Seed:', () => runPhase6Seed(db));
    await step('runPhase7Seed:', () => runPhase7Seed(db));
    await step('runThreePlansSeed:', () => runThreePlansSeed(db));
    await step('runMasterTemplateSeed:', () => runMasterTemplateSeed(db, bucket));
    await step('runMoaAoaSeed:', () => runMoaAoaSeed(db, bucket));
    await step('runApplicationSeed:', () => runApplicationSeed(db, bucket));
    await step('runMoaAoaCardSeed:', () => runMoaAoaCardSeed(db, bucket));
    await step('runSingleMoaAoaSeed:', () => runSingleMoaAoaSeed(db, bucket));
    await step('runAddressChangeSeed:', () => runAddressChangeSeed(db, bucket));
    await step('runNameChangeSeed:', () => runNameChangeSeed(db, bucket));
    await step('runCapitalChangeSeed:', () => runCapitalChangeSeed(db, bucket));
    await step('runShareTransferSeed:', () => runShareTransferSeed(db, bucket));
    await step('runPratiLipiSeed:', () => runPratiLipiSeed(db, bucket));
    await step('runDeclarationSeed:', () => runDeclarationSeed(db, bucket));
    await step('runAgmMinuteSeed:', () => runAgmMinuteSeed(db, bucket));
    await step('runDafa51Seed:', () => runDafa51Seed(db, bucket));
    await step('runDafa92Seed:', () => runDafa92Seed(db, bucket));
    await step('runAuditorChangeSeed:', () => runAuditorChangeSeed(db, bucket));
    await step('runGeneralMinuteSeed:', () => runGeneralMinuteSeed(db, bucket));
    await step('runInitialInfoCardSeed:', () => runInitialInfoCardSeed(db));
    await step('runEmpowermentCardSeed:', () => runEmpowermentCardSeed(db));
    await step('runFooterPagesSeed:', () => runFooterPagesSeed(db));
    console.log('── remote seed complete ──');
  } finally {
    await proxy.dispose();
  }
}

main().catch((e) => { console.error('seed-remote FAILED:', e); process.exit(1); });
