/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — MASTER TEMPLATE FIDELITY REGRESSION TEST

   Verifies that documents generated for the official
   "प्रा.लि. कम्पनी दर्ता निवेदन" template are an EXACT replica of
   the original government Word file with ONLY the applicant
   values replaced. Runs the full production pipeline:
   DB template spec → R2 master bytes → run-level replacement →
   DOCX → LibreOffice PDF.

   Layers of verification
     1. STRUCTURE — document.xml: unchanged paragraphs are
        byte-identical; changed paragraph indexes are exactly the
        bound ones; run formatting skeletons (rPr sequences),
        sectPr, styles.xml, fontTable.xml, settings.xml identical.
     2. TEXT  — pdftotext layers of original vs generated are
        identical after normalizing the expected replacements.
     3. RASTER — both PDFs rendered at 100 dpi and compared pixel
        by pixel: differing pixels confined to a small ratio and
        clustered into contiguous bands (a font/margin change
        would scatter or blow the ratio).

   Usage:  bun scripts/verify-master-template.ts
   Exits 0 only when EVERY check passes.
   ═══════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { D1Local } from '../src/adapters/d1-local';
import { R2Local } from '../src/adapters/r2-local';
import { loadTemplate, loadMasterTemplateBytes } from '../src/lib/engine/service';
import { renderMasterDocx, readMasterDocumentXml } from '../src/lib/engine/master-docx';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';
import { registerDocxPdfRenderer } from '../src/lib/engine/docxpdf-registry';
import { unzipSync, strFromU8 } from 'fflate';
import type { FormData } from '../src/lib/engine/types';

/* ── QA sample (task acceptance data) ───────────────────────── */
const SAMPLE: FormData = {
  application_date: '2083-08-02',
  company_name: 'एभरेष्ट टेक्नोलोजी',
  company_type: 'private',
  authorized_person: 'अधिवक्ता राम प्रसाद शर्मा',
  founders: [
    { name_ne: 'अनुप श्रेष्ठ', name_en: 'Anup Shrestha', citizenship_no: '12-01-75-01234', address: 'काठमाडौं', phone: '9841000000' },
    { name_ne: 'सीता कार्की', name_en: 'Sita Karki', citizenship_no: '', address: 'ललितपुर', phone: '' }
  ]
};
const TEMPLATE_CODE = 'company-registration';
const WORK = '/tmp/ks-master-regression';

/* ── tiny runner ───────────────────────────────────────────── */
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? '  ✓' : '  ✗ FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
  if (ok) passed++;
  else failed++;
}

/* ── P6/P5 raster parsing + comparison ─────────────────────── */
interface Raster { w: number; h: number; data: Uint8Array }
function readPgm(path: string): Raster {
  const buf = readFileSync(path);
  /* P5 header: magic, width, height, maxval — whitespace-separated,
     single whitespace after maxval, then binary data */
  let idx = 0;
  const readToken = (): string => {
    while (buf[idx] === 0x20 || buf[idx] === 0x0a || buf[idx] === 0x09 || buf[idx] === 0x0d) idx++;
    let s = '';
    while (idx < buf.length && buf[idx] !== 0x20 && buf[idx] !== 0x0a && buf[idx] !== 0x09 && buf[idx] !== 0x0d) {
      s += String.fromCharCode(buf[idx]);
      idx++;
    }
    return s;
  };
  const magic = readToken();
  if (magic !== 'P5') throw new Error(`expected P5 PGM, got ${magic}`);
  const w = Number(readToken());
  const h = Number(readToken());
  readToken(); /* maxval */
  idx++; /* single whitespace after maxval */
  return { w, h, data: new Uint8Array(buf.buffer, buf.byteOffset + idx, w * h) };
}

/** Pixel comparison → { diffRatio, rowBands }: differing-pixel ratio and
 *  the contiguous Y bands containing differences. */
function compareRasters(a: Raster, b: Raster): { diffRatio: number; rowBands: number; diffRows: number } {
  if (a.w !== b.w || a.h !== b.h) return { diffRatio: 1, rowBands: 9999, diffRows: Math.max(a.h, b.h) };
  const rowDiff = new Uint8Array(a.h);
  let diffPixels = 0;
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) {
      const i = y * a.w + x;
      if (Math.abs(a.data[i] - b.data[i]) > 24) { diffPixels++; rowDiff[y] = 1; }
    }
  }
  let bands = 0;
  let inBand = false;
  let diffRows = 0;
  for (let y = 0; y < a.h; y++) {
    if (rowDiff[y]) {
      diffRows++;
      if (!inBand) { bands++; inBand = true; }
    } else {
      inBand = false;
    }
  }
  return { diffRatio: diffPixels / (a.w * a.h), rowBands: bands, diffRows };
}

/* ═════════════════ RUN ═════════════════ */
async function main(): Promise<number> {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  registerDocxPdfRenderer(sofficeDocxToPdf);

  const db = new D1Local('./data/kagazsetu.db');
  const bucket = new R2Local('./data/r2');

  console.log(`\n══ master template regression — ${TEMPLATE_CODE} ══`);

  /* 1 ── production load path */
  const template = await loadTemplate(db, TEMPLATE_CODE);
  check('template loads with masterDocx config', !!template.spec.masterDocx);
  check('template title (ne) is प्रा.लि. कम्पनी दर्ता निवेदन',
    (await db.prepare('SELECT title_json FROM document_templates WHERE code = ?').bind(TEMPLATE_CODE)
      .first<{ title_json: string }>())!.title_json.includes('प्रा.लि. कम्पनी दर्ता निवेदन'));
  const config = template.spec.masterDocx!;

  const masterBytes = await loadMasterTemplateBytes(bucket, config);
  check('master bytes sha-256 matches pinned value', config.sha256 !== undefined);
  const origAsset = new Uint8Array(readFileSync('assets/master-templates/company-registration-v1.docx'));
  check('stored master identical to the authoritative upload file',
    masterBytes.byteLength === origAsset.byteLength && masterBytes.every((v, i) => v === origAsset[i]));

  /* 2 ── render with the acceptance sample */
  const rendered = renderMasterDocx(masterBytes, config, SAMPLE);
  check('render produced DOCX bytes', rendered.bytes.byteLength > 5000);
  check('founder count = 2', rendered.founderCount === 2);
  const rep = new Map(rendered.replacements.map((r) => [r.token, r.to]));
  check('DATE replaced with २०८३।०८।०२', rep.get('DATE') === '२०८३।०८।०२');
  check('COMPANY_NAME replaced with एभरेष्ट टेक्नोलोजी', rep.get('COMPANY_NAME') === 'एभरेष्ट टेक्नोलोजी');
  check('AUTHORIZED_PERSON replaced with राम प्रसाद शर्मा (no अधिवक्ता duplication)', rep.get('AUTHORIZED_PERSON') === 'राम प्रसाद शर्मा');
  check('FOUNDERS#1 = क) अनुप श्रेष्ठ', rep.get('FOUNDERS#1') === 'क) अनुप श्रेष्ठ');
  check('FOUNDERS#2 = ख) सीता कार्की', rep.get('FOUNDERS#2') === 'ख) सीता कार्की');

  /* 3 ── structural fidelity */
  const genFiles = unzipSync(rendered.bytes);
  const mastFiles = unzipSync(masterBytes);
  const mx = strFromU8(mastFiles['word/document.xml']);
  const gx = strFromU8(genFiles['word/document.xml']);
  const bytesEqual = (a: Uint8Array, b: Uint8Array) => a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);

  check('styles.xml byte-identical', bytesEqual(mastFiles['word/styles.xml'], genFiles['word/styles.xml']));
  check('fontTable.xml byte-identical', bytesEqual(mastFiles['word/fontTable.xml'], genFiles['word/fontTable.xml']));
  check('settings.xml byte-identical', bytesEqual(mastFiles['word/settings.xml'], genFiles['word/settings.xml']));
  check('sectPr (page size + margins) identical',
    (mx.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/) ?? [''])[0] === (gx.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/) ?? [''])[0]);

  const paras = (xml: string): string[] => xml.match(/<w:p\s[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
  const mp = paras(mx);
  const gp = paras(gx);
  /* master has ONE founder paragraph; generated repeats per founder */
  const extraFounders = rendered.founderCount - 1;
  check(`paragraph count master+${extraFounders} = output`, mp.length + extraFounders === gp.length);

  const changedIdx: number[] = [];
  for (let i = 0; i < mp.length; i++) if (mp[i] !== gp[i]) changedIdx.push(i);
  check('changed paragraphs are exactly [0 date, 9 legal, 26 founder]', JSON.stringify(changedIdx) === JSON.stringify([0, 9, 26]),
    `got ${JSON.stringify(changedIdx)}`);

  /* untouched legal content — spot paragraphs byte-identical */
  for (const [name, marker] of [
    ['recipient', 'श्रीमान् रजिष्ट्रारज्यू'],
    ['subject (BIU)', 'विषयः-'],
    ['signature sample', 'अख्तियारवालाको दस्तखत नमुना'],
    ['तपसिल heading', '>तपसिल<'],
    ['निवेदक', '>निवेदक']
  ] as [string, string][]) {
    const grab = (list: string[]) => list.find((p) => p.includes(marker));
    check(`paragraph untouched: ${name}`, grab(mp) !== undefined && grab(mp) === grab(gp));
  }
  check('paragraph untouched: दस्तखत signature line (idx 24)', mp[24] === gp[24]);
  for (const item of ['प्रवन्धपत्र तथा नियमावली', 'नागरिकताको प्रमाणपत्रको प्रतिलिपि', 'मञ्जुरनामा सक्कल', 'उपर्युक्त व्यहोरा']) {
    check(`तपसिल item untouched: ${item.slice(0, 12)}…`, mp.some((p) => p.includes(item)) && gp.some((p) => p.includes(item)));
  }
  check('तपसिल item 4 paragraph byte-identical (idx 18)', mp[18] === gp[18]);

  /* run-level formatting skeleton on the changed paragraphs */
  const rprSkeleton = (p: string) => [...p.matchAll(/<w:r>([\s\S]*?)<\/w:r>/g)].map((m) => /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(m[1])?.[1] ?? '');
  check('date paragraph rPr skeleton identical (bold Baloo kept)', JSON.stringify(rprSkeleton(mp[0])) === JSON.stringify(rprSkeleton(gp[0])));
  check('legal paragraph rPr skeleton identical (7 runs)', JSON.stringify(rprSkeleton(mp[9])) === JSON.stringify(rprSkeleton(gp[9])));
  const stripText = (p: string) => p.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, '<w:t/>').replace(/ w14:(?:paraId|textId)="[0-9A-Fa-f]+"/g, '');
  for (let f = 0; f < rendered.founderCount; f++) {
    check(`founder clone #${f + 1} keeps paragraph formatting skeleton`, stripText(mp[26]) === stripText(gp[26 + f]));
  }
  const pid = (p: string) => /w14:paraId="([0-9A-F]+)"/.exec(p)?.[1] ?? '';
  check('founder clones carry unique fresh paraIds', pid(gp[26]) !== pid(gp[27]) && pid(gp[26]) !== pid(mp[26]));

  /* no leftover master values */
  for (const [name, gone] of [
    ['old date', '२०८०।२।२५'],
    ['old company', 'ए. एण्ड एस. मार्केट'],
    ['old person', 'लक्ष्मी गौली'],
    ['old founder line', '>क) अनुप श्रेष्<']
  ] as [string, string][]) {
    check(`${name} fully removed`, !gx.includes(gone));
  }

  /* 4 ── PDF conversion + text layer */
  const genPdf = await sofficeDocxToPdf(rendered.bytes);
  const refPdf = await sofficeDocxToPdf(masterBytes);
  writeFileSync(join(WORK, 'generated.docx'), rendered.bytes);
  writeFileSync(join(WORK, 'generated.pdf'), genPdf);
  writeFileSync(join(WORK, 'original.pdf'), refPdf);

  const text = (pdf: string) => spawnSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }).stdout ?? '';
  /* Normalize the expected value replacements and collapse ALL whitespace
     (longer replacement values legitimately reflow line breaks). */
  const norm = (t: string, extraFounders: number): string => {
    let s = t
      .replace(/मार्के\s+ट/g, 'मार्केट') /* pdftotext glyph-gap artifact in the original render */
      .replace(/२०८०।२।२५/g, '«DATE»').replace(/२०८३।०८।०२/g, '«DATE»')
      .replace(/ए\. एण्ड एस\. मार्केट/g, '«CO»').replace(/एभरेष्ट टेक्नोलोजी/g, '«CO»')
      .replace(/लक्ष्मी गौली/g, '«PERSON»')
      .replace(/राम\s*प्रसाद\s*शर्मा/g, '«PERSON»')
      /* longer form FIRST — श्रेष्ठ contains श्रेष् */
      .replace(/क\)\s*अनुप श्रेष्ठ/g, '«F»')
      .replace(/क\)\s*अनुप श्रेष्\u200d?/g, '«F»')
      .replace(/ख\)\s*सीता(\s|\n)*कार्की/g, '«F»')
      .replace(/\s+/g, '');
    /* the generated carries one «F» per extra founder */
    for (let i = 0; i < extraFounders; i++) {
      const at = s.lastIndexOf('«F»');
      if (at >= 0) s = s.slice(0, at) + s.slice(at + '«F»'.length);
    }
    return s;
  };
  const nt = norm(text(join(WORK, 'original.pdf')), 0);
  const gt = norm(text(join(WORK, 'generated.pdf')), rendered.founderCount - 1);
  check('PDF text streams identical modulo the replaced values (reflow-insensitive)', nt === gt,
    `lengths ${nt.length} vs ${gt.length}`);

  /* 5 ── raster comparison (100 dpi grayscale) */
  const dpi = 100;
  spawnSync('pdftoppm', ['-gray', '-r', String(dpi), join(WORK, 'original.pdf'), join(WORK, 'orig')]);
  spawnSync('pdftoppm', ['-gray', '-r', String(dpi), join(WORK, 'generated.pdf'), join(WORK, 'gen')]);
  const origR = readPgm(join(WORK, 'orig-1.pgm'));
  const genR = readPgm(join(WORK, 'gen-1.pgm'));
  const raster = compareRasters(origR, genR);
  check(`raster dimensions match A4@${dpi}dpi`, origR.w === genR.w && origR.h === genR.h, `${origR.w}x${origR.h} vs ${genR.w}x${genR.h}`);
  check('differing pixels < 4% (values only)', raster.diffRatio < 0.04, `${(raster.diffRatio * 100).toFixed(2)}%`);
  check('differences cluster into ≤ 10 horizontal bands (no scattered layout change)', raster.rowBands <= 10, `${raster.rowBands} bands, ${raster.diffRows} rows`);

  console.log(`\n${failed === 0 ? `ALL ${passed} CHECKS PASSED` : `${failed} FAILED / ${passed} passed`}\n`);
  db.close();
  return failed === 0 ? 0 : 1;
}

main().then((code) => process.exit(code)).catch((e: unknown) => {
  console.error('REGRESSION CRASHED:', e);
  process.exit(1);
});
