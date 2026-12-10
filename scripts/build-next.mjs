/* Production build dispatcher (`bun run build`).
 *
 * Why this exists: Cloudflare Workers Builds (GitHub-connected)
 * runs the package.json build script, then `wrangler deploy`.
 * Plain `next build` alone leaves no OpenNext bundle, and wrangler
 * deploy then fails ("Could not find compiled Open Next config").
 * This dispatcher therefore:
 *   1. forces NEXT_PUBLIC_API_PORT="" when unset (production =
 *      same-origin /api; local `bun run dev` still reads .env),
 *   2. runs `next build` + the standalone copy step,
 *   3. bundles OpenNext with --skipNextBuild (no recursion: the
 *      Next build above is reused, and when the OpenNext CLI itself
 *      invokes `bun run build` the outer CLI simply re-bundles).
 *
 * On Windows the OpenNext bundling step is known-broken (absolute
 * path ESM errors) — there it degrades to a warning so local
 * standalone builds still succeed; set KS_SKIP_OPENNEXT_BUNDLE=1
 * to skip the step entirely. Everywhere else a bundling failure
 * fails the build loudly.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

if (!('NEXT_PUBLIC_API_PORT' in process.env)) {
  process.env.NEXT_PUBLIC_API_PORT = '';
}

/* Spawn CLIs via their Node entry points directly — no shell /
 * bunx shim involved (Windows cmd shims mangle paths with spaces). */
function runNodeEntry(entry, args) {
  const r = spawnSync(process.execPath, [entry, ...args], { stdio: 'inherit' });
  if (r.error) throw r.error;
  return r.status ?? 1;
}

const nextBin = join(process.cwd(), 'node_modules/next/dist/bin/next');
const openNextBin = join(process.cwd(), 'node_modules/@opennextjs/cloudflare/dist/cli/index.js');
if (!existsSync(nextBin)) { console.error('[build] next not installed — run bun install first'); process.exit(1); }

let status = runNodeEntry(nextBin, ['build']);
if (status !== 0) process.exit(status);

status = runNodeEntry(join(process.cwd(), 'scripts/copy-standalone.mjs'), []);
if (status !== 0) process.exit(status);

if (process.env.KS_SKIP_OPENNEXT_BUNDLE === '1') {
  console.log('[build] OpenNext bundle skipped (KS_SKIP_OPENNEXT_BUNDLE=1)');
  process.exit(0);
}

if (!existsSync(openNextBin)) {
  console.warn('[build] WARNING: @opennextjs/cloudflare not installed — skipping OpenNext bundle (standalone build intact).');
  process.exit(0);
}
status = runNodeEntry(openNextBin, ['build', '--skipNextBuild']);
if (status !== 0) {
  if (process.platform === 'win32') {
    console.warn('[build] WARNING: OpenNext bundling failed on Windows (known limitation) — standalone build is intact; bundle on Linux/CI for Cloudflare deploys.');
    process.exit(0);
  }
  console.error('[build] OpenNext bundling failed — aborting.');
  process.exit(status);
}
console.log('[build] Next.js + standalone + OpenNext bundle complete.');
