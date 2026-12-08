/* ═══════════════════════════════════════════════════════════════
   pdf-bridge-server.ts — container-side PDF renderer endpoint.

   When the API runs on Cloudflare Workers it cannot host the
   WeasyPrint process; PDFs are delegated to this tiny HTTPS service
   running the SAME rendering pipeline (python3 + WeasyPrint) on any
   container host (Fly.io / Render / a Nepal-based VM for data
   residency).

   Protocol (see src/lib/engine/pdf-registry.ts):
     POST /render   body: text/html   → 200 application/pdf bytes
                    Authorization: Bearer $PDF_BRIDGE_TOKEN (required
                    when KS_BRIDGE_TOKEN is set on this server)
     GET  /health   → 200 {"ok":true}
   ═══════════════════════════════════════════════════════════════ */

import { htmlToPdfBytes } from '../src/lib/engine/pdf';

const PORT = Number(process.env.PORT ?? 3100);
const TOKEN = process.env.KS_BRIDGE_TOKEN; // required shared secret
const MAX_HTML_BYTES = 8 * 1024 * 1024; // 8 MB of HTML is far beyond any document

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/health') {
      return Response.json({ ok: true, service: 'kagazsetu-pdf-bridge' });
    }

    if (req.method === 'POST' && url.pathname === '/render') {
      if (TOKEN) {
        const auth = req.headers.get('authorization') ?? '';
        if (auth !== `Bearer ${TOKEN}`) {
          return Response.json({ error: 'unauthorized' }, { status: 401 });
        }
      }
      const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
      if (!contentType.includes('text/html')) {
        return Response.json({ error: 'content-type must be text/html' }, { status: 415 });
      }
      const html = await req.text();
      if (!html || html.length > MAX_HTML_BYTES) {
        return Response.json({ error: 'empty or oversized html payload' }, { status: 413 });
      }
      try {
        const bytes = await htmlToPdfBytes(html);
        return new Response(bytes.buffer as ArrayBuffer, {
          status: 200,
          headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' }
        });
      } catch (err) {
        return Response.json({ error: (err as Error).message ?? 'render failed' }, { status: 502 });
      }
    }

    return Response.json({ error: 'not found' }, { status: 404 });
  }
});

console.log(JSON.stringify({ level: 'info', message: `pdf-bridge listening on :${PORT}`, auth: Boolean(TOKEN) }));
