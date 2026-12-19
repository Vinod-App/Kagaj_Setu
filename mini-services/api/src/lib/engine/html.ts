/* ═══════════════════════════════════════════════════════════════
   Template engine — HTML renderer (PDF + print-fidelity preview)

   Produces a complete, self-contained HTML document styled for A4.
   The PDF path runs it through WeasyPrint (Pango/HarfBuzz — proper
   Devanagari conjunct shaping, real vector PDF, not a screenshot).
   Fonts are registered from FONT_DIR (sandbox: Noto Devanagari TTFs).
   ═══════════════════════════════════════════════════════════════ */
import type { RenderedDocument, ResolvedBlock } from './types';

/* globalThis-guarded: Workers has no `process` global (top-level
   process.env here previously crashed Worker startup validation) */
export const FONT_DIR = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.KS_FONT_DIR ?? '/home/z/.local/share/fonts';

const FONT_FILES: Record<string, { regular: string; bold: string }> = {
  sans: {
    regular: `${FONT_DIR}/NotoSansDevanagari-Regular.ttf`,
    bold: `${FONT_DIR}/NotoSansDevanagari-Bold.ttf`
  },
  serif: {
    regular: `${FONT_DIR}/NotoSerifDevanagari-Regular.ttf`,
    bold: `${FONT_DIR}/NotoSerifDevanagari-Bold.ttf`
  }
};

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Inline formatting allowed in edited paragraph HTML (editor subset). */
function sanitizeInline(html: string): string {
  return html
    // keep only an editor-safe inline subset
    .replace(/<(?!\/?(b|i|u|strong|em|br|span|sub|sup)\b)[^>]*>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/javascript:/gi, '');
}

import type { BlockStyle } from './types';

/** Editor style overrides → inline CSS (font/align/spacing/bold-italic-underline). */
function styleCss(style: BlockStyle | undefined, fallbackAlign?: string): string {
  if (!style) return '';
  const parts: string[] = [];
  if (style.fontSizePt) parts.push(`font-size:${style.fontSizePt}pt`);
  if (style.fontFamily === 'sans') parts.push("font-family:'KS Devanagari Sans',sans-serif");
  if (style.fontFamily === 'mono') parts.push("font-family:'DejaVu Sans Mono',monospace");
  if (style.fontFamily === 'serif') parts.push("font-family:'KS Devanagari Serif',serif");
  if (style.align && fallbackAlign) parts.push(`text-align:${style.align}`);
  if (style.lineHeight) parts.push(`line-height:${style.lineHeight}`);
  if (style.spacingBefore !== undefined) parts.push(`margin-top:${style.spacingBefore / 20}pt`);
  if (style.spacingAfter !== undefined) parts.push(`margin-bottom:${style.spacingAfter / 20}pt`);
  if (style.bold) parts.push('font-weight:bold');
  if (style.italic) parts.push('font-style:italic');
  if (style.underline) parts.push('text-decoration:underline');
  return parts.join(';');
}

function wrapStyled(inner: string, style: BlockStyle | undefined, extra: string, tag: string, cls: string, fallbackAlign?: string): string {
  const css = [extra, styleCss(style, fallbackAlign)].filter(Boolean).join(';');
  return css ? `<${tag} class="${cls}" style="${css}">${inner}</${tag}>` : `<${tag} class="${cls}">${inner}</${tag}>`;
}

function blockHtml(b: ResolvedBlock): string {
  switch (b.type) {
    case 'title':
      return wrapStyled(sanitizeInline(b.text), b.style, `text-align:${b.align}${b.underline ? ';border-bottom:1.5pt solid #222;padding-bottom:4px' : ''}`, 'h1', 'doc-title', b.align);
    case 'subtitle':
      return wrapStyled(sanitizeInline(b.text), b.style, `text-align:${b.align}`, 'p', 'doc-subtitle', b.align);
    case 'spacer':
      return `<div class="spacer-${b.size}"></div>`;
    case 'divider':
      return '<hr class="doc-divider"/>';
    case 'pageBreak':
      return '<div style="break-before:page"></div>';
    case 'meta': {
      const rows = b.rows
        .map((r) =>
          r.label
            ? `<div class="meta-cell${r.mono ? ' mono' : ''}${r.align === 'right' ? ' right' : ''}"><span class="meta-label">${sanitizeInline(r.label)}</span> <span class="meta-value">${sanitizeInline(r.text)}</span></div>`
            : `<div class="meta-cell${r.mono ? ' mono' : ''}${r.align === 'right' ? ' right' : ''}">${sanitizeInline(r.text)}</div>`
        )
        .join('');
      return `<div class="meta-grid cols-${b.columns}">${rows}</div>`;
    }
    case 'subject':
      return wrapStyled(`<span class="doc-subject-label">विषय:</span> ${sanitizeInline(b.text)}`, b.style, '', 'p', 'doc-subject');
    case 'salutation':
      return wrapStyled(sanitizeInline(b.text), b.style, '', 'p', 'doc-salutation');
    case 'paragraph':
      return wrapStyled(sanitizeInline(b.html), b.style, `text-align:${b.align}`, 'p', `doc-para${b.indent ? ' indent' : ''}${b.bold ? ' bold' : ''}`, b.align);
    case 'numbered': {
      const css = styleCss(b.style, 'left');
      const items = b.items.map((i) => `<li>${sanitizeInline(i)}</li>`).join('');
      return css
        ? `<ol class="doc-list" start="${b.start}" style="${css}">${items}</ol>`
        : `<ol class="doc-list" start="${b.start}">${items}</ol>`;
    }
    case 'fieldTable': {
      const rows = b.rows
        .map((r) => `<div class="ft-row${r.span === 2 ? ' span-2' : ''}"><span class="ft-label">${sanitizeInline(r.label)}:</span> <span class="ft-value">${sanitizeInline(r.text)}</span></div>`)
        .join('');
      return `<div class="ft-grid cols-${b.columns}">${rows}</div>`;
    }
    case 'repeatTable': {
      const head = `<tr>${b.columns.map((c) => `<th>${sanitizeInline(c.label)}</th>`).join('')}</tr>`;
      const body = b.rows
        .map((row) => `<tr>${b.columns.map((c) => `<td>${sanitizeInline(row[c.key] ?? '')}</td>`).join('')}</tr>`)
        .join('');
      const total = b.totalRow
        ? `<tr class="total-row">${b.totalRow.cells.map((cell) => `<td>${sanitizeInline(cell)}</td>`).join('')}</tr>`
        : '';
      return `<table class="doc-table"><thead>${head}</thead><tbody>${body}${total}</tbody></table>`;
    }
    case 'declaration': {
      const css = styleCss(b.style, 'justify');
      const para = css
        ? `<p style="${css}">${sanitizeInline(b.text)}</p>`
        : `<p>${sanitizeInline(b.text)}</p>`;
      return `<div class="doc-declaration">${para}<div class="sig-block"><div class="sig-line"></div><p class="sig-name">${sanitizeInline(b.signatureLabel)}</p></div></div>`;
    }
    case 'signatures': {
      const slot = (s: { label?: string; name: string; role: string; showDate: boolean }) => `
        <div class="sig-slot">
          <div class="sig-line"></div>
          ${s.label ? `<p class="sig-label">${sanitizeInline(s.label)}</p>` : ''}
          <p class="sig-name">${sanitizeInline(s.name)}</p>
          ${s.role ? `<p class="sig-role">${sanitizeInline(s.role)}</p>` : ''}
        </div>`;
      if (b.layout === 'right') {
        return `<div class="sig-row right">${b.slots.map(slot).join('')}</div>`;
      }
      return `<div class="sig-row spread">${b.slots.map(slot).join('')}</div>`;
    }
    case 'witnesses':
      return `<div class="witness-block"><p class="witness-title">${sanitizeInline(b.title)}</p><div class="sig-row spread">${b.slots.map((s) => `<div class="sig-slot"><div class="sig-line"></div><p class="sig-name">${sanitizeInline(s.name)}</p>${s.address ? `<p class="sig-role">${sanitizeInline(s.address)}</p>` : ''}</div>`).join('')}</div></div>`;
    case 'annexList':
      return `<div class="annex-block"><p class="annex-title">${sanitizeInline(b.title)}</p><ul>${b.items.map((i) => `<li>${sanitizeInline(i)}</li>`).join('')}</ul></div>`;
  }
}

function headerHtml(doc: RenderedDocument): string {
  if (doc.header.style === 'none') return '';
  const office = doc.header.officeLines.map((l) => `<div>${sanitizeInline(l)}</div>`).join('');
  const ref = doc.header.showReferenceNo && doc.header.referenceNo
    ? `<div class="hd-ref mono">${sanitizeInline(doc.header.referenceNo)}</div>`
    : '';
  const date = doc.header.showDate
    ? `<div class="hd-date mono">${sanitizeInline(doc.header.dateBsNumeric)}</div>`
    : '';
  return `
    <div class="doc-header">
      <div class="hd-office">${office}</div>
      <div class="hd-meta">${ref}${date}</div>
    </div>`;
}

export function renderHtml(doc: RenderedDocument, opts: { forIframe?: boolean; watermark?: boolean } = {}): string {
  const p = doc.page;
  const fontChoice = FONT_FILES[p.fontFamily] ?? FONT_FILES.serif;
  const fontFamilyCss = p.fontFamily === 'sans' ? "'KS Devanagari Sans'" : p.fontFamily === 'mono' ? "'KS Devanagari Sans'" : "'KS Devanagari Serif'";
  const bodyBlocks = doc.blocks.map(blockHtml).join('\n');
  const footerNote = doc.footer.footerNote
    ? `<div class="doc-footer-note">${sanitizeInline(doc.footer.footerNote)}</div>`
    : '';
  const disclaimer = doc.footer.disclaimer
    ? `<div class="doc-disclaimer">${sanitizeInline(doc.footer.disclaimer)}</div>`
    : '';
  /* Free-plan eKagajSetu logo mark — a fixed-position layer repeats
     on every printed page (WeasyPrint honours position:fixed per page). */
  const watermarkCss = opts.watermark
    ? `.ks-wm{position:fixed;inset:0;pointer-events:none;z-index:-1}
.ks-wm span{position:absolute;top:42%;left:50%;transform:translate(-50%,-50%) rotate(-38deg);font-family:'KS Devanagari Sans',sans-serif;font-size:64pt;font-weight:bold;letter-spacing:6px;color:rgba(120,120,120,0.14);white-space:nowrap}
.ks-wm em{position:absolute;bottom:6mm;left:0;right:0;text-align:center;font-family:'KS Devanagari Sans',sans-serif;font-size:8pt;font-style:normal;color:rgba(120,120,120,0.5)}
`
    : '';
  const watermarkLayer = opts.watermark
    ? '<div class="ks-wm" aria-hidden="true"><span>eKagajSetu</span><em>कागज सेतु · ekagajsetu.com — निःशुल्क योजना</em></div>'
    : '';
  const pageCounter = doc.footer.showPageNumbers
    ? doc.footer.pageNumbersInNepali
      ? `@bottom-center { content: "पृष्ठ " counter(page, devanagari) " / " counter(pages, devanagari); font-family: ${fontFamilyCss}; font-size: 8.5pt; color: #444; }`
      : `@bottom-center { content: "Page " counter(page) " of " counter(pages); font-family: ${fontFamilyCss}; font-size: 8.5pt; color: #444; }`
    : '';

  return `<!DOCTYPE html>
<html lang="ne">
<head>
<meta charset="utf-8"/>
<title>${esc(doc.titleNe || doc.title)}</title>
<style>
@font-face { font-family: 'KS Devanagari Sans'; src: url('file://${fontChoice.regular}'); font-weight: normal; }
@font-face { font-family: 'KS Devanagari Sans'; src: url('file://${fontChoice.bold}'); font-weight: bold; }
@font-face { font-family: 'KS Devanagari Serif'; src: url('file://${FONT_FILES.serif.regular}'); font-weight: normal; }
@font-face { font-family: 'KS Devanagari Serif'; src: url('file://${FONT_FILES.serif.bold}'); font-weight: bold; }
@page {
  size: A4;
  margin: ${p.margins.top}mm ${p.margins.right}mm ${p.margins.bottom}mm ${p.margins.left}mm;
  ${pageCounter}
}
* { box-sizing: border-box; }
body {
  font-family: ${fontFamilyCss}, 'Noto Sans Devanagari', sans-serif;
  font-size: ${p.fontSizePt}pt;
  line-height: ${p.lineHeight};
  color: #1a1a1a;
  margin: 0;
}
${opts.forIframe ? 'body { padding: 24px; background: #fff; }' : ''}
.doc-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.2pt solid #333; padding-bottom: 6px; margin-bottom: 8px; }
.hd-office { font-weight: bold; font-size: 10.5pt; line-height: 1.5; }
.hd-meta { text-align: right; font-size: 9pt; }
.hd-ref, .hd-date { white-space: nowrap; }
.mono { font-family: 'DejaVu Sans Mono', monospace; font-size: 9pt; }
.doc-title { font-size: 15pt; font-weight: bold; margin: 18px 0 2px; letter-spacing: .2px; }
.doc-subtitle { text-align: center; font-size: 10pt; color: #555; margin: 0 0 6px; }
.doc-subject { font-weight: bold; margin: 14px 0 4px; }
.doc-subject-label { font-weight: bold; }
.doc-salutation { font-weight: bold; margin: 10px 0; }
.doc-para { margin: 6px 0; text-align: justify; }
.doc-para.indent { text-indent: 2.2em; }
.doc-para.bold { font-weight: bold; }
.doc-list { margin: 6px 0 6px 0; padding-right: 6px; }
.doc-list li { margin: 3px 0; text-align: justify; }
.meta-grid { display: grid; grid-template-columns: repeat(${doc.header.style === 'none' ? 2 : 3}, 1fr); gap: 2px 18px; margin: 6px 0; font-size: 10pt; }
.meta-grid.cols-2 { grid-template-columns: repeat(2, 1fr); }
.meta-grid.cols-1 { grid-template-columns: 1fr; }
.meta-cell.right { text-align: right; }
.meta-label { font-weight: bold; }
.ft-grid { display: grid; gap: 4px 24px; margin: 10px 0; font-size: 10.5pt; }
.ft-grid.cols-2 { grid-template-columns: repeat(2, 1fr); }
.ft-grid.cols-1 { grid-template-columns: 1fr; }
.ft-row.span-2 { grid-column: span 2; }
.ft-label { font-weight: bold; }
.doc-table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10pt; }
.doc-table th, .doc-table td { border: 0.8pt solid #333; padding: 4px 8px; text-align: left; }
.doc-table th { background: #f0f0f0; font-weight: bold; }
.doc-table .total-row td { font-weight: bold; background: #f7f7f7; }
.doc-declaration { margin: 16px 0; padding: 10px 12px; border: 0.8pt solid #999; }
.doc-declaration p { margin: 0 0 8px; text-align: justify; }
.sig-row { display: flex; margin-top: 26px; }
.sig-row.right { justify-content: flex-end; }
.sig-row.spread { justify-content: space-around; }
.sig-slot { text-align: center; min-width: 200px; }
.sig-line { border-bottom: 1pt dotted #333; width: 190px; height: 34px; margin: 0 auto; }
.sig-label { font-size: 9.5pt; color: #555; margin: 2px 0 0; }
.sig-name { font-weight: bold; margin: 3px 0 0; font-size: 10.5pt; }
.sig-role { font-size: 9.5pt; color: #444; margin: 0; }
.witness-block { margin-top: 22px; }
.witness-title { font-weight: bold; margin-bottom: 2px; }
.annex-block { margin-top: 18px; }
.annex-title { font-weight: bold; margin-bottom: 4px; }
.annex-block ul { margin: 0; padding-left: 20px; }
.annex-block li { margin: 2px 0; font-size: 10pt; }
.spacer-sm { height: 8px; }
.spacer-md { height: 18px; }
.spacer-lg { height: 34px; }
.doc-divider { border: none; border-top: 0.8pt solid #333; margin: 12px 0; }
.doc-footer-note { margin-top: 16px; font-size: 9pt; color: #555; }
.doc-disclaimer { margin-top: 14px; padding: 7px 10px; border: 0.7pt dashed #a33; color: #7a2222; font-size: 8.4pt; border-radius: 4px; }
${watermarkCss}</style>
</head>
<body>
${watermarkLayer}
${headerHtml(doc)}
${bodyBlocks}
${footerNote}
${disclaimer}
</body>
</html>`;
}
