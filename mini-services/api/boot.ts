/* ═══════════════════════════════════════════════════════════════
   eKagajSetu API — supervised boot wrapper (local Bun runtime).

   WHY THIS EXISTS — the cold-start race (observed 2026-11-21):
   The sandbox restores project files progressively (lazy FUSE
   hydration) AFTER services are already launched. The API booted
   from the OLD index.ts (restored first), then bun --hot tried to
   reload the NEW index.ts while its new seed modules were still
   being restored → "Cannot find module './src/db/seed-address-change'"
   → the hot reload failed and the server kept running STALE code,
   so the address-change / name-change / capital-change master seeds
   never published and their service cards appeared broken.

   WHAT THIS DOES:
     1. Waits until the whole source tree (every statically imported
        module, master DOCX assets and node_modules) is present.
     2. Spawns `bun --hot index.ts` as a supervised child.
     3. After the child boots, verifies the seed ARTIFACTS (master
        templates in the DB + R2 store). Restarts the child when
        they are missing so the idempotent seeds re-run.
     4. Respawns the child if it ever crashes.

   `bun run dev` → `bun boot.ts` (child keeps bun --hot, so file
   edits still hot-reload exactly as before).
   ═══════════════════════════════════════════════════════════════ */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

/* Everything index.ts statically imports (plus its master DOCX
   assets and the runtime deps) — every path must exist before the
   server is allowed to start. Keep in sync with index.ts imports. */
const REQUIRED_FILES: string[] = [
  'index.ts',
  'src/app.ts',
  'src/types.ts',
  'src/adapters/d1-local.ts',
  'src/adapters/r2-local.ts',
  'src/db/migrate.ts',
  'src/db/seed.ts',
  'src/db/seed-phase4.ts',
  'src/db/seed-phase5.ts',
  'src/db/seed-phase6.ts',
  'src/db/seed-phase7.ts',
  'src/db/seed-three-plans.ts',
  'src/db/seed-master.ts',
  'src/db/seed-moa-aoa.ts',
  'src/db/seed-moa-aoa-card.ts',
  'src/db/seed-moa-aoa-single.ts',
  'src/db/seed-application.ts',
  'src/db/seed-address-change.ts',
  'src/db/seed-name-change.ts',
  'src/db/seed-capital-change.ts',
  'src/db/seed-share-transfer.ts',
  'src/db/seed-prati-lipi.ts',
  'src/db/seed-declaration.ts',
  'src/db/seed-agm-minute.ts',
  'src/db/seed-dafa51.ts',
  'src/db/seed-dafa92.ts',
  'src/db/seed-general-minute.ts',
  'src/db/seed-initial-info.ts',
  'src/lib/engine/pdf-registry.ts',
  'src/lib/engine/pdf.ts',
  'src/lib/engine/docxpdf-registry.ts',
  'src/lib/engine/company-cancellation-docx.ts',
  'src/routes/company-registration-cancellation.ts',
  'src/lib/engine/soffice.ts',
  'assets/master-templates/company-registration-v1.docx',
  'assets/master-templates/company-registration-moa-aoa-v1.docx',
  'assets/master-templates/company-registration-moa-aoa-single-v1.docx',
  'assets/master-templates/address-change-v1.docx',
  'assets/master-templates/name-change-v1.docx',
  'assets/master-templates/capital-change-v1.docx',
  'assets/master-templates/share-transfer-v1.docx',
  'assets/master-templates/prati-lipi-v1.docx',
  'assets/master-templates/declaration-institutional-v1.docx',
  'assets/master-templates/declaration-individual-v1.docx',
  'assets/master-templates/agm-minute-v1.docx',
  'assets/master-templates/dafa51-logat-v1.docx',
  'assets/master-templates/dafa51-capital-v1.docx',
  'assets/master-templates/dafa92-v1.docx',
  'assets/master-templates/general-minute-v1.docx',
  'node_modules/hono/package.json',
  'node_modules/zod/package.json',
  'node_modules/docx/package.json'
];

const DB_PATH = process.env.DB_LOCAL_PATH ?? './data/kagazsetu.db';
const R2_DIR = process.env.R2_LOCAL_DIR ?? './data/r2';

/** Seed artifacts that MUST exist after a healthy boot — the master
 *  template packs published by the master seeds. If any is missing
 *  the server is running stale/incomplete code and gets restarted. */
const REQUIRED_MASTER_KEYS: string[] = [
  'templates/master/company-registration/v5/master.docx',
  'templates/master/company-registration-application/v1/master.docx',
  'templates/master/company-registration-single/v1/master.docx',
  'templates/master/address-change/v1/master.docx',
  'templates/master/name-change/v1/master.docx',
  'templates/master/capital-increase/v1/master.docx',
  'templates/master/share-transfer/v1/master.docx',
  'templates/master/prati-lipi/v1/master.docx',
  'templates/master/declaration-institutional/v1/master.docx',
  'templates/master/declaration-individual/v1/master.docx',
  'templates/master/agm-minute/v1/master.docx',
  'templates/master/dafa51-logat/v1/master.docx',
  'templates/master/dafa51-capital/v1/master.docx',
  'templates/master/dafa92/v1/master.docx',
  'templates/master/auditor-change/v1/master.docx',
  'templates/master/general-minute/v1/master.docx'
];

const TEMPLATE_CODES_IN_DB: string[] = [
  'company-registration',
  'company-registration-application',
  'company-registration-single',
  'address-change',
  'name-change',
  'capital-increase',
  'share-transfer',
  'prati-lipi',
  'declaration-institutional',
  'declaration-individual',
  'agm-minute',
  'dafa51-logat',
  'dafa51-capital',
  'dafa92',
  'auditor-change',
  'general-minute'
];

const TREE_TIMEOUT_MS = 180_000; // pfs top-up can be slow on cold start
const SEED_SETTLE_TIMEOUT_MS = 180_000; // LibreOffice PDF renders are slow on first boot
const POLL_MS = 1_000;
const MAX_ARTIFACT_RESTARTS = 3;
const PORT = Number(process.env.PORT ?? 3001);
const LOCK_FILE = join(tmpdir(), 'ks-api-boot.lock');

function log(message: string, extra?: Record<string, unknown>): void {
  const line = { ts: new Date().toISOString(), level: 'info', message: 'boot-supervisor', detail: message, ...extra };
  console.log(JSON.stringify(line));
}

/** Is something already listening on the API port? (used to avoid
 *  double-spawning when several launchers race at boot). */
function portBusy(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const finish = (busy: boolean) => {
      socket.destroy();
      resolve(busy);
    };
    socket.setTimeout(1_500);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    try {
      socket.connect(PORT, '127.0.0.1');
    } catch {
      finish(false);
    }
  });
}

/** Exclusive single-supervisor lock — a live holder's pid keeps this
 *  process out; a stale lock (dead holder) is taken over. */
function acquireLock(): boolean {
  try {
    const existing = existsSync(LOCK_FILE) ? Number(readFileSync(LOCK_FILE, 'utf8').trim()) : NaN;
    if (Number.isFinite(existing) && existing !== process.pid) {
      try {
        process.kill(existing, 0); /* liveness probe — throws when dead */
        return false; /* a live supervisor already owns the service */
      } catch {
        /* stale lock — take over below */
      }
    }
    writeFileSync(LOCK_FILE, String(process.pid));
    return true;
  } catch {
    return false; /* /tmp unwritable — proceed without a lock */
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function missingFiles(): string[] {
  return REQUIRED_FILES.filter((f) => !existsSync(f));
}

async function waitForTree(): Promise<boolean> {
  const started = Date.now();
  let lastCount = -1;
  for (;;) {
    const missing = missingFiles();
    if (missing.length === 0) return true;
    if (missing.length !== lastCount) {
      log('waiting for project files to be restored', { missing: missing.length, examples: missing.slice(0, 5) });
      lastCount = missing.length;
    }
    if (Date.now() - started > TREE_TIMEOUT_MS) {
      log('timed out waiting for the file tree — starting anyway', { missing: missing.length });
      return false;
    }
    await sleep(POLL_MS);
  }
}

/** Direct read-only checks against the SQLite DB + R2 directory —
 *  independent of the (possibly stale) server process. */
async function seedArtifactsPresent(): Promise<{ ok: boolean; missing: string[] }> {
  const missing: string[] = [];
  for (const key of REQUIRED_MASTER_KEYS) {
    if (!existsSync(join(R2_DIR, ...key.split('/')))) missing.push(`r2:${key}`);
  }
  try {
    const { Database } = await import('bun:sqlite');
    const db = new Database(DB_PATH, { readonly: true });
    try {
      const placeholders = TEMPLATE_CODES_IN_DB.map(() => '?').join(',');
      const rows = db
        .prepare(`SELECT code FROM document_templates WHERE code IN (${placeholders})`)
        .all(...TEMPLATE_CODES_IN_DB) as { code: string }[];
      const present = new Set(rows.map((r) => r.code));
      for (const code of TEMPLATE_CODES_IN_DB) {
        if (!present.has(code)) missing.push(`db:${code}`);
      }
    } finally {
      db.close();
    }
  } catch (error) {
    missing.push(`db-error:${String(error)}`);
  }
  return { ok: missing.length === 0, missing };
}

/** Wait until the freshly spawned server is LISTENING and has
 *  finished its seed pass (artifacts appear), or the settle timeout
 *  elapses. */
async function waitForSeedArtifacts(): Promise<boolean> {
  const started = Date.now();
  for (;;) {
    const listening = await portBusy();
    const { ok, missing } = await seedArtifactsPresent();
    if (listening && ok) return true;
    if (Date.now() - started > SEED_SETTLE_TIMEOUT_MS) {
      log('server still not healthy after settle timeout', { listening, missing });
      return false;
    }
    await sleep(3_000);
  }
}

async function main(): Promise<void> {
  log('supervisor starting', { pid: process.pid, cwd: process.cwd() });
  if (!acquireLock()) {
    log('another live supervisor owns the service — exiting');
    process.exit(0);
  }
  await waitForTree();

  /* A previous instance may already be serving (started by the boot
     script before this supervisor existed) — do not fight it. */
  if (await portBusy()) {
    log('port 3001 already served by another instance — exiting');
    process.exit(0);
  }

  let artifactRestarts = 0;

  for (;;) {
    log('spawning API server', { cmd: 'bun --hot index.ts' });
    const child = Bun.spawn({
      cmd: ['bun', '--hot', 'index.ts'],
      stdout: 'inherit',
      stderr: 'inherit',
      /* Force the API's own port — a parent launcher (e.g. the Next.js
         dev server) may export its own PORT in the environment. */
      env: { ...process.env, PORT: String(PORT) }
    });

    const forwardSignal = (signal: NodeJS.Signals) => {
      log('supervisor received signal — stopping child', { signal });
      child.kill(signal);
      process.exit(0);
    };
    process.on('SIGTERM', forwardSignal);
    process.on('SIGINT', forwardSignal);

    /* ── 1st health gate: did it survive its own boot? ────────── */
    await sleep(4_000);
    if (child.exitCode !== null) {
      log('API server exited during boot — respawning', { exitCode: child.exitCode });
      process.removeAllListeners('SIGTERM');
      process.removeAllListeners('SIGINT');
      await sleep(2_000);
      continue;
    }

    /* ── 2nd health gate: are the seed artifacts published? ───── */
    const healthy = await waitForSeedArtifacts();
    if (!healthy && artifactRestarts < MAX_ARTIFACT_RESTARTS) {
      artifactRestarts += 1;
      log('seed artifacts missing — restarting the API server so the idempotent seeds re-run', {
        attempt: artifactRestarts,
        max: MAX_ARTIFACT_RESTARTS
      });
      child.kill('SIGTERM');
      await child.exited;
      process.removeAllListeners('SIGTERM');
      process.removeAllListeners('SIGINT');
      await sleep(2_000);
      continue;
    }
    if (!healthy) {
      log('giving up on artifact restarts — keeping the server up in its current state', {
        restarts: artifactRestarts
      });
    } else {
      log('API server healthy — all master seed artifacts present', { pid: child.pid });
    }

    /* ── steady state: supervise until it exits, then respawn ── */
    const exitCode = await child.exited;
    log('API server exited — respawning', { exitCode });
    process.removeAllListeners('SIGTERM');
    process.removeAllListeners('SIGINT');
    await sleep(2_000);
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', message: 'boot-supervisor fatal', error: String(error) }));
  process.exit(1);
});
