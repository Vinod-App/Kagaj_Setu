/* ═══════════════════════════════════════════════════════════════
   audit-db.ts — Phase 8 database audit (repeatable operations tool)

   Checks:
     1. Integrity check + foreign_key_check (orphaned rows)
     2. Migration files vs applied migrations parity
     3. FK columns missing an index (join/constraint performance)
     4. Logical duplicates on business unique keys
     5. Row counts per table (operational overview)
   Exit code 0 = all green, 1 = audit findings (CI-usable).

   Usage: bun scripts/audit-db.ts [path-to-sqlite]
   ═══════════════════════════════════════════════════════════════ */
import { Database } from 'bun:sqlite';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const DB_PATH = process.argv[2] ?? join(import.meta.dir, '..', 'data', 'kagazsetu.db');
const MIGRATIONS_DIR = join(import.meta.dir, '..', 'src', 'db', 'migrations');

let failures = 0;
const fail = (msg: string) => { failures++; console.log('  ✗ ' + msg); };
const pass = (msg: string) => console.log('  ✓ ' + msg);

try {
  const db = new Database(DB_PATH, { readonly: true });

  /* 1 ── integrity + orphans */
  console.log('\n[1] Integrity & foreign keys');
  const integrity = db.query('PRAGMA integrity_check').get() as { integrity_check: string };
  integrity.integrity_check === 'ok' ? pass('integrity_check ok') : fail('integrity_check: ' + integrity.integrity_check);
  const fkViolations = db.query('PRAGMA foreign_key_check').all() as unknown[];
  fkViolations.length === 0 ? pass('foreign_key_check: 0 violations') : fail(`foreign_key_check: ${fkViolations.length} violation(s) — ${JSON.stringify(fkViolations.slice(0, 3))}`);

  /* 2 ── migration parity */
  console.log('\n[2] Migrations');
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  const applied = db.query('SELECT name FROM d1_migrations ORDER BY name').all().map((r: any) => r.name as string);
  const missingLocally = files.filter((f) => !applied.includes(f));
  const unknownApplied = applied.filter((a) => !files.includes(a));
  missingLocally.length === 0 ? pass(`${applied.length}/${files.length} migrations applied`) : fail(`not yet applied: ${missingLocally.join(', ')}`);
  unknownApplied.length === 0 ? pass('no unknown migration rows') : fail(`applied but no file: ${unknownApplied.join(', ')}`);

  /* 3 ── FK index coverage */
  console.log('\n[3] FK index coverage');
  const tables = db
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations'")
    .all()
    .map((r: any) => r.name as string);
  let missing = 0;
  for (const t of tables) {
    const fks = db.query(`PRAGMA foreign_key_list("${t}")`).all() as any[];
    if (fks.length === 0) continue;
    const idxCols = new Set<string>();
    for (const ix of db.query(`PRAGMA index_list("${t}")`).all() as any[]) {
      for (const c of db.query(`PRAGMA index_info("${ix.name}")`).all() as any[]) idxCols.add(c.name);
    }
    for (const fk of fks) if (!idxCols.has(fk.from)) { missing++; fail(`no index on ${t}.${fk.from} -> ${fk.table}.${fk.to}`); }
  }
  if (missing === 0) pass(`every FK column on ${tables.length} tables is indexed`);

  /* 4 ── logical duplicates */
  console.log('\n[4] Duplicate probes');
  const probes: [string, string][] = [
    ['users', 'email'], ['users', 'phone'], ['services', 'slug'], ['service_categories', 'slug'],
    ['government_offices', 'code'], ['subscription_plans', 'slug'], ['roles', 'slug'],
    ['permissions', 'slug'], ['cms_pages', 'slug'], ['notification_templates', 'code'],
    ['document_templates', 'code'], ['payment_gateways', 'code'], ['coupons', 'code']
  ];
  let dupes = 0;
  for (const [t, c] of probes) {
    try {
      const rows = db.query(`SELECT ${c} v, COUNT(*) n FROM ${t} WHERE ${c} IS NOT NULL GROUP BY ${c} HAVING n > 1 LIMIT 3`).all() as any[];
      if (rows.length) { dupes++; fail(`duplicate ${t}.${c}: ${JSON.stringify(rows)}`); }
    } catch { /* column does not exist on this schema — skip */ }
  }
  if (dupes === 0) pass('no logical duplicates on business keys');

  /* 5 ── row counts */
  console.log('\n[5] Table sizes');
  const counts: [string, number][] = [];
  for (const t of tables) counts.push([t, (db.query(`SELECT COUNT(*) n FROM "${t}"`).get() as any).n]);
  const nonEmpty = counts.filter(([, n]) => n > 0);
  console.log('  · ' + nonEmpty.map(([t, n]) => `${t}=${n}`).join(' '));
  pass(`${nonEmpty.length} populated / ${tables.length} tables`);

  db.close();
  console.log(`\n${failures === 0 ? 'AUDIT PASSED' : `AUDIT FAILED — ${failures} finding(s)`}\n`);
  process.exit(failures === 0 ? 0 : 1);
} catch (err) {
  console.error('audit error:', (err as Error).message);
  process.exit(1);
}
