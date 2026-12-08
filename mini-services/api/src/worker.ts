/* ═══════════════════════════════════════════════════════════════
   KagazSetu API — Cloudflare Workers entry point.

   The SAME Hono app that runs locally under Bun (see ./index.ts) is
   exported here as a Workers fetch handler; D1 / R2 arrive as real
   bindings (c.env.DB / c.env.BUCKET) — identical to the local
   adapters' structural interfaces in src/types.ts.

   Deploy:
     wrangler deploy                          (uses wrangler.jsonc)
     wrangler d1 migrations apply kagazsetu --remote
   ═══════════════════════════════════════════════════════════════ */

import { createApp } from './app';
import type { Env } from './types';

/** Structural subset of the Workers ExecutionContext API used by Hono. */
interface ExecutionContext {
  props: Record<string, unknown> | undefined;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const app = createApp();

const worker = {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    return app.fetch(request, env, ctx);
  }
};

export default worker;
