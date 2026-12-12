/* ═══════════════════════════════════════════════════════════════
   PDF renderer registry — runtime-portable dispatch (Phase 8)

   WHY THIS EXISTS
   The production-grade PDF pipeline (WeasyPrint + Pango/HarfBuzz)
   shapes Devanagari conjuncts exactly and embeds font subsets, but
   it requires a process runtime (Python) that Cloudflare Workers
   cannot host. Bundling `node:child_process` into the Worker would
   break `wrangler deploy`.

   DESIGN
   • `registerPdfRenderer(fn)`  — called ONCE at boot by the local
     Bun entry (index.ts) with the in-process WeasyPrint bridge.
   • `renderPdf(html)`          — called by the engine service.
     1. registered renderer (local Bun runtime)      → WeasyPrint
     2. PDF_BRIDGE_URL secret (Workers deployment)   → HTTPS bridge
        running this same codebase on a container host
     3. neither                                       → explicit
        AppError; DOCX generation is unaffected.

   The bridge protocol is a single POST (HTML in, PDF bytes out)
   authenticated with a shared bearer token, so the container only
   needs to expose one endpoint (see scripts/pdf-bridge-server.ts).
   ═══════════════════════════════════════════════════════════════ */

import { AppError } from '../errors';

export type PdfRenderFn = (html: string) => Promise<Uint8Array>;

let registered: PdfRenderFn | null = null;

/** Local runtime boot hook — registers the in-process renderer. */
export function registerPdfRenderer(fn: PdfRenderFn): void {
  registered = fn;
}

/** Test helper — drop the registered renderer. */
export function resetPdfRenderer(): void {
  registered = null;
}

export interface PdfBridgeConfig {
  url: string;
  token?: string;
}

/** Resolve the optional HTTPS bridge config from env (Workers path). */
export function pdfBridgeFromEnv(env: { PDF_BRIDGE_URL?: string; PDF_BRIDGE_TOKEN?: string } | undefined): PdfBridgeConfig | null {
  const url = (env?.PDF_BRIDGE_URL ?? '').trim();
  if (!url) return null;
  /* https everywhere, except loopback http for local bridge testing
     (a Workers runtime cannot reach a visitor's localhost anyway). */
  const isLoopback = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);
  if (!/^https:\/\/.+/i.test(url) && !isLoopback) {
    throw new AppError('INTERNAL_ERROR', 'PDF_BRIDGE_URL must be an https:// URL');
  }
  return { url: url.replace(/\/+$/, ''), token: env?.PDF_BRIDGE_TOKEN };
}

/** Bridge transport: POST html → application/pdf bytes. */
async function renderViaBridge(cfg: PdfBridgeConfig, html: string): Promise<Uint8Array> {
  const res = await fetch(`${cfg.url}/render`, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {})
    },
    body: html
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AppError('PDF_ERROR', `PDF bridge returned ${res.status}: ${text.slice(0, 300)}`);
  }
  if ((res.headers.get('content-type') ?? '') !== 'application/pdf') {
    throw new AppError('PDF_ERROR', 'PDF bridge returned a non-PDF content type');
  }
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Render HTML → PDF bytes on whatever runtime we are on.
 * Priority: in-process renderer → HTTPS bridge → explicit error.
 */
export async function renderPdf(
  html: string,
  env: { PDF_BRIDGE_URL?: string; PDF_BRIDGE_TOKEN?: string } | undefined = undefined
): Promise<Uint8Array> {
  if (registered) return registered(html);
  const bridge = pdfBridgeFromEnv(env);
  if (bridge) return renderViaBridge(bridge, html);
  throw new AppError(
    'PDF_UNAVAILABLE',
    'PDF rendering is not configured on this runtime — deploy with the WeasyPrint bridge (self-hosted/enterprise runtime or PDF_BRIDGE_URL). DOCX output remains available.',
    { details: { docx_available: true } }
  );
}

/** True when ANY pdf path is available (health/feature reporting). */
export function pdfAvailable(env: { PDF_BRIDGE_URL?: string } | undefined = undefined): boolean {
  return registered !== null || Boolean((env?.PDF_BRIDGE_URL ?? '').trim());
}
