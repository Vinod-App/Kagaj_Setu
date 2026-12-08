/* ═══════════════════════════════════════════════════════════════
   KagazSetu — DOCX → PDF conversion registry.

   Master-DOCX templates render their PDF FROM THE GENERATED DOCX so
   the PDF is a faithful print of the original Word layout (same
   page size, margins, fonts, positions). On the local Bun runtime
   the conversion runs through LibreOffice headless (`soffice`),
   which loads the actual OOXML and exports a vector PDF with the
   embedded Baloo/Noto Devanagari fonts.

   On Cloudflare Workers no Office runtime exists — a renderer must
   be registered by the platform entry (HTTPS bridge), otherwise a
   clear error is thrown. Mirrors engine/pdf-registry.ts.
   ═══════════════════════════════════════════════════════════════ */
import { AppError } from '../errors';

type DocxPdfRenderer = (docxBytes: Uint8Array) => Promise<Uint8Array>;

let renderer: DocxPdfRenderer | null = null;

/** Platform entry registers its DOCX→PDF implementation once. */
export function registerDocxPdfRenderer(fn: DocxPdfRenderer): void {
  renderer = fn;
}

/** True when a DOCX→PDF renderer is available in this runtime. */
export function hasDocxPdfRenderer(): boolean {
  return renderer !== null;
}

/** Convert generated DOCX bytes to PDF bytes (throws when unavailable). */
export async function convertDocxToPdf(docxBytes: Uint8Array): Promise<Uint8Array> {
  if (!renderer) {
    throw new AppError(
      'PDF_ERROR',
      'DOCX→PDF conversion is not available in this runtime — register a renderer (local: soffice; Workers: conversion bridge)'
    );
  }
  return renderer(docxBytes);
}
