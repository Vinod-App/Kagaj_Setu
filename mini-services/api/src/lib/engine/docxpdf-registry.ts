/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — DOCX → PDF conversion registry.

   Master-DOCX templates render their PDF FROM THE GENERATED DOCX so
   the PDF is a faithful print of the original Word layout (same
   page size, margins, fonts, positions). On the local Bun runtime
   the conversion runs through LibreOffice headless (`soffice`),
   which loads the actual OOXML and exports a vector PDF with the
   embedded Baloo/Noto Devanagari fonts.

   On Cloudflare Workers no Office runtime exists, so — mirroring
   engine/pdf-registry.ts — conversion delegates to the HTTPS
   bridge (PDF_BRIDGE_URL secret) whose /convert endpoint runs the
   same soffice pipeline on a container host. Priority:
     1. registered renderer (local Bun runtime)      → soffice
     2. PDF_BRIDGE_URL configured (Workers regime)   → bridge /convert
     3. neither                                      → explicit error
   ═══════════════════════════════════════════════════════════════ */
import { AppError } from '../errors';
import { fetchPdfBridge, hasContainerBridge, pdfBridgeFromEnv, type PdfEnvLike } from './pdf-registry';

type DocxPdfRenderer = (docxBytes: Uint8Array) => Promise<Uint8Array>;

export type DocxPdfEnv = PdfEnvLike;

let renderer: DocxPdfRenderer | null = null;

/** Platform entry registers its DOCX→PDF implementation once. */
export function registerDocxPdfRenderer(fn: DocxPdfRenderer): void {
  renderer = fn;
}

/** True when a DOCX→PDF renderer (in-process or bridge) is available. */
export function hasDocxPdfRenderer(env?: DocxPdfEnv): boolean {
  if (renderer) return true;
  if (hasContainerBridge(env)) return true;
  try {
    return pdfBridgeFromEnv(env) !== null;
  } catch {
    return false;
  }
}

/** Bridge transport: POST docx bytes → application/pdf bytes. */
async function convertViaBridge(env: DocxPdfEnv, docxBytes: Uint8Array): Promise<Uint8Array> {
  const cfg = hasContainerBridge(env) ? null : pdfBridgeFromEnv(env);
  const res = await fetchPdfBridge(env, '/convert', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ...(cfg?.token ? { Authorization: `Bearer ${cfg.token}` } : {})
    },
    body: docxBytes.buffer as ArrayBuffer
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AppError('PDF_ERROR', `PDF bridge conversion returned ${res.status}: ${text.slice(0, 300)}`);
  }
  if ((res.headers.get('content-type') ?? '') !== 'application/pdf') {
    throw new AppError('PDF_ERROR', 'PDF bridge returned a non-PDF content type');
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength < 5 || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') {
    throw new AppError('PDF_ERROR', 'PDF bridge returned invalid PDF bytes');
  }
  return bytes;
}

/** Convert generated DOCX bytes to PDF bytes (throws when unavailable). */
export async function convertDocxToPdf(docxBytes: Uint8Array, env?: DocxPdfEnv): Promise<Uint8Array> {
  if (renderer) return renderer(docxBytes);
  if (env && (hasContainerBridge(env) || pdfBridgeFromEnv(env))) return convertViaBridge(env, docxBytes);
  throw new AppError(
    'PDF_UNAVAILABLE',
    'DOCX→PDF conversion is not available in this runtime — register a renderer (local: soffice; Workers: set PDF_BRIDGE_URL to a bridge running scripts/pdf-bridge-server.ts). DOCX output remains available.',
    { details: { docx_available: true } }
  );
}
