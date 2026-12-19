/* ═══════════════════════════════════════════════════════════════
   pdf-bridge-server.ts — container-side PDF renderer endpoint.

   When the API runs on Cloudflare Workers it cannot host the
   WeasyPrint process; PDFs are delegated to this tiny HTTPS service
   running the SAME rendering pipeline (python3 + WeasyPrint) on any
   container host (Fly.io / Render / a Nepal-based VM for data
   residency).

   Protocol (see src/lib/engine/pdf-registry.ts):
     POST /render   body: text/html   → 200 application/pdf bytes
     POST /convert  body: DOCX bytes  → 200 application/pdf bytes
                    (LibreOffice headless — faithful master-DOCX PDF)
                    Authorization: Bearer $PDF_BRIDGE_TOKEN (required
                    when KS_BRIDGE_TOKEN is set on this server)
     GET  /health   → 200 {"ok":true}
   ═══════════════════════════════════════════════════════════════ */

import { htmlToPdfBytes } from '../src/lib/engine/pdf';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';

const PORT = Number(process.env.PORT ?? 3100);
const TOKEN = process.env.KS_BRIDGE_TOKEN; // required shared secret
const MAX_HTML_BYTES = 8 * 1024 * 1024; // 8 MB of HTML is far beyond any document
const MAX_DOCX_BYTES = 32 * 1024 * 1024; // 32 MB ceiling for DOCX conversion payloads

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/health') {
      return Response.json({ ok: true, service: 'ekagajsetu-pdf-bridge' });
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

    if (req.method === 'POST' && url.pathname === '/convert') {
      if (TOKEN) {
        const auth = req.headers.get('authorization') ?? '';
        if (auth !== `Bearer ${TOKEN}`) {
          return Response.json({ error: 'unauthorized' }, { status: 401 });
        }
      }
      const buf = await req.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > MAX_DOCX_BYTES) {
        return Response.json({ error: 'empty or oversized docx payload' }, { status: 413 });
      }
      try {
        const bytes = await sofficeDocxToPdf(new Uint8Array(buf));
        return new Response(bytes.buffer as ArrayBuffer, {
          status: 200,
          headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' }
        });
      } catch (err) {
        return Response.json({ error: (err as Error).message ?? 'conversion failed' }, { status: 502 });
      }
    }

    return Response.json({ error: 'not found' }, { status: 404 });
  }
});

console.log(JSON.stringify({ level: 'info', message: `pdf-bridge listening on :${PORT}`, auth: Boolean(TOKEN) }));
