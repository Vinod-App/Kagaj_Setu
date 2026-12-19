/* ═══════════════════════════════════════════════════════════════
   eKagajSetu API — Cloudflare Workers entry point.

   The SAME Hono app that runs locally under Bun (see ./index.ts) is
   exported here as a Workers fetch handler; D1 / R2 arrive as real
   bindings (c.env.DB / c.env.BUCKET) — identical to the local
   adapters' structural interfaces in src/types.ts.

   PdfBridgeContainer (Cloudflare Containers, Workers Paid) runs
   scripts/pdf-bridge-server.ts (LibreOffice + WeasyPrint) in a
   container instance; the engine registries route PDF work to it
   via the PDF_BRIDGE Durable Object binding when configured
   (see wrangler.containers.jsonc). On the Free plan the binding is
   absent and PDF falls back to PDF_BRIDGE_URL or a clear error.

   Deploy:
     wrangler deploy                          (uses wrangler.jsonc)
     wrangler d1 migrations apply kagazsetu --remote
   ═══════════════════════════════════════════════════════════════ */

import { Container } from '@cloudflare/containers';
import { createApp } from './app';
import type { Env } from './types';

/** Structural subset of the Workers ExecutionContext API used by Hono. */
interface ExecutionContext {
  props: Record<string, unknown> | undefined;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/**
 * PDF bridge container (LibreOffice soffice + WeasyPrint).
 * The bridge server listens on PORT=3100 (see Dockerfile.pdf-bridge);
 * a single instance is enough for document generation traffic —
 * conversions are serialized inside soffice anyway.
 */
export class PdfBridgeContainer extends Container {
  defaultPort = 3100;
  sleepAfter = '10m';
}

const app = createApp();

const worker = {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    return app.fetch(request, env, ctx);
  }
};

export default worker;
