/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Acceptance test: प्रा.लि. कम्पनी दर्ता निवेदन
   generation from the ORIGINAL application.docx master template.

   Renders the official registration application for the Everest
   Technology test data straight from the published v1 master
   (bypassing auth — direct engine + service-layer calls), converts
   the PDF via LibreOffice, saves DOCX/PDF/PNG to
   upload/acceptance-test/, then verifies the generated document
   against the original:

     ✔ every fixed section preserved (recipient, विषयः, महोदय, the
       full legal paragraph, signature dots, अख्तियारवालाको
       दस्तखत नमुना, तपसिल १–४, निवेदक / दस्तखत block)
     ✔ page size + margins identical (sectPr byte-equal)
     ✔ paragraph properties identical (pPr sequence equal)
     ✔ every non-document.xml zip part byte-identical (fonts,
       styles, settings, theme)
     ✔ bold styling kept on company name + authorized person runs
     ✔ right alignment + Baloo font kept on the date line
     ✔ all sample data replaced (ए. एण्ड एस. मार्केट, लक्ष्मी
       गौली, २०८०।२।२५, sample founder)
     ✔ test data printed exactly (मितिः- २०८३।०८।०२, एभरेष्ट
       टेक्नोलोजी, अधिवक्ता राम प्रसाद शर्मा, क) अनुप श्रेष्ठ)
     ✔ multi-founder repeatable signature block (क) ख) ग) …)
     ✔ no fabricated signature (dots line kept for hand signing)
     ✔ PDF produced, 1 page A4, text extracted

   Run: bun scripts/acceptance-application.ts
   ═══════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { D1Local } from '../src/adapters/d1-local';
import { R2Local } from '../src/adapters/r2-local';
import type { D1Database, R2Bucket } from '../src/types';
import { loadTemplate, loadMasterTemplateBytes } from '../src/lib/engine/service';
import { registerDocxPdfRenderer } from '../src/lib/engine/docxpdf-registry';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';
import { unzipSync, strFromU8 } from 'fflate';
import { renderMasterDocx } from '../src/lib/engine/master-docx';
import type { FormData } from '../src/lib/engine/types';

/* ── environment (mirrors index.ts local wiring) ─────────────── */
process.env.AUTH_SESSION_SECRET ??= 'dev-session-secret-for-local-acceptance-test-only';
registerDocxPdfRenderer(sofficeDocxToPdf);
const db = new D1Local('./data/kagazsetu.db') as unknown as D1Database;
const bucket = new R2Local('./data/r2') as unknown as R2Bucket;

const OUT_DIR = '/home/z/my-project/upload/acceptance-test';
mkdirSync(OUT_DIR, { recursive: true });

/* ═════════════════════════ TEST DATA (§8 required sample) ═════ */
const TEST: FormData = {
  company: null,
  company_name: 'एभरेष्ट टेक्नोलोजी प्रा.लि.',
  company_type: 'single_owner',
  application_date: '2083-08-02', /* → मितिः- २०८३।०८।०२ */
  authorized_person: 'अधिवक्ता राम प्रसाद शर्मा', /* अधिवक्ता prefix auto-trimmed */
  founders: [
    { name_ne: 'अनुप श्रेष्ठ', name_en: 'Anup Shrestha', citizenship_no: '९९९९/८२', address: 'काठमाडौं', contact_no: '९८१२३४५६७८' }
  ]
};

/* multi-founder variant — the signature block repeats क) ख) ग) … */
const TEST_MULTI: FormData = {
  ...TEST,
  company_type: 'multiple_owner',
  founders: [
    { name_ne: 'अनुप श्रेष्ठ', name_en: 'Anup Shrestha', citizenship_no: '९९९९/८२', address: 'काठमाडौं', contact_no: '' },
    { name_ne: 'सीता शर्मा', name_en: 'Sita Sharma', citizenship_no: '८८८८/८१', address: 'ललितपुर', contact_no: '' },
    { name_ne: 'हरि गुरुङ', name_en: 'Hari Gurung', citizenship_no: '७७७७/८०', address: 'काभ्रे', contact_no: '' }
  ]
};

/* ═════════════════════════ VERIFICATION ════════════════════════ */
interface Check { name: string; pass: boolean; detail?: string }

function docText(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  const doc = files['word/document.xml'];
  if (!doc) throw new Error('generated docx missing document.xml');
  const xml = strFromU8(doc);
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1]
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .join('');
}

function structureOf(xml: string) {
  return {
    paras: (xml.match(/<w:p\s/g) ?? []).length,
    tables: (xml.match(/<w:tbl>/g) ?? []).length,
    rows: (xml.match(/<w:tr(?:\s|>)/g) ?? []).length,
    breaks: (xml.match(/w:type="page"/g) ?? []).length
  };
}

/** Ordered paragraph-property blocks (indent, alignment, spacing). */
function pPrList(xml: string): string[] {
  return [...xml.matchAll(/<w:pPr>[\s\S]*?<\/w:pPr>/g)].map((m) => m[0]);
}

function sectPr(xml: string): string {
  const m = /<w:sectPr[\s\S]*<\/w:sectPr>/.exec(xml);
  return m ? m[0] : '';
}

/** every zip part except word/document.xml must be byte-identical */
function zipPartsIdentical(a: Uint8Array, b: Uint8Array): { ok: boolean; detail: string } {
  const fa = unzipSync(a);
  const fb = unzipSync(b);
  const namesA = Object.keys(fa).sort();
  const namesB = Object.keys(fb).sort();
  if (namesA.join('|') !== namesB.join('|')) {
    return { ok: false, detail: `entry sets differ: ${namesA.join(',')} vs ${namesB.join(',')}` };
  }
  for (const n of namesA) {
    if (n === 'word/document.xml') continue;
    const da = fa[n];
    const dbb = fb[n];
    if (da.byteLength !== dbb.byteLength || !da.every((v, i) => v === dbb[i])) {
      return { ok: false, detail: `part ${n} differs` };
    }
  }
  return { ok: true, detail: `${namesA.length} parts` };
}

/** the <w:r>…</w:r> containing a literal (already-escaped) text.
 *  NB: lastIndexOf('<w:r') would match <w:rPr> — require the exact
 *  element start ('<w:r>' or '<w:r ' with attributes). */
function runContaining(xml: string, escapedText: string): string | null {
  const at = xml.indexOf(escapedText);
  if (at < 0) return null;
  const rStart = Math.max(xml.lastIndexOf('<w:r>', at), xml.lastIndexOf('<w:r ', at));
  const rEnd = xml.indexOf('</w:r>', at);
  if (rStart < 0 || rEnd < 0) return null;
  return xml.slice(rStart, rEnd + 6);
}

/** the <w:p>…</w:p> containing a literal text ('<w:pPr' excluded) */
function paraContaining(xml: string, escapedText: string): string | null {
  const at = xml.indexOf(escapedText);
  if (at < 0) return null;
  const pStart = Math.max(xml.lastIndexOf('<w:p>', at), xml.lastIndexOf('<w:p ', at));
  const pEnd = xml.indexOf('</w:p>', at);
  if (pStart < 0 || pEnd < 0) return null;
  return xml.slice(pStart, pEnd + 6);
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** "sample text gone" — allows a longer TEST value to contain the
 *  sample as a Unicode prefix (श्रेष् ⊂ श्रेष्ठ) when the next
 *  char proves it is actually the replacement value. */
function sampleGone(haystack: string, needle: string, allowedNext?: string): boolean {
  let at = haystack.indexOf(needle);
  while (at >= 0) {
    const nextChar = haystack[at + needle.length] ?? '';
    if (!allowedNext || nextChar !== allowedNext) return false;
    at = haystack.indexOf(needle, at + 1);
  }
  return true;
}

async function run(): Promise<{ failed: Check[] }> {
  const checks: Check[] = [];
  const check = (name: string, pass: boolean, detail?: string) => checks.push({ name, pass, detail });

  /* 1 ── template + master through the SERVICE layer ────────── */
  const template = await loadTemplate(db as unknown as Parameters<typeof loadTemplate>[0], 'company-registration-application');
  if (!template.spec.masterDocx) {
    console.error('FATAL: active company-registration-application version has no masterDocx config');
    process.exit(1);
  }
  check('template v1 carries the application master (r2Key v1)', template.spec.masterDocx.r2Key.includes('/v1/'), template.spec.masterDocx.r2Key);
  check('template status approved (generation-locked)', template.status === 'approved', template.status);

  /* 2 ── load the master from R2 (sha-256 verified inside) and
         render the official DOCX via the engine ──────────────── */
  const masterBytes = await loadMasterTemplateBytes(bucket, template.spec.masterDocx);
  const masterXmlRaw = strFromU8(unzipSync(masterBytes)['word/document.xml']);
  check('R2 master matches the authoritative upload byte-for-byte', Buffer.from(masterBytes).equals(readFileSync('./assets/master-templates/company-registration-v1.docx')));

  const render = renderMasterDocx(masterBytes, template.spec.masterDocx, TEST, template.spec);
  const genXml = docText(render.bytes); /* joined visible text */
  const genRaw = strFromU8(unzipSync(render.bytes)['word/document.xml']);
  check(`DOCX generated from master (${Math.round(render.bytes.byteLength / 1024)} KB)`, render.bytes.byteLength > 10_000);
  check('all 4 bindings applied: ' + render.replacements.map((r) => r.token).join(', '), render.replacements.length === 4);

  /* 3 ── structural comparison against the original ─────────── */
  const orig = structureOf(masterXmlRaw);
  const gen = structureOf(genRaw);
  check(`paragraph count identical (${gen.paras}/${orig.paras})`, gen.paras === orig.paras, JSON.stringify({ orig, gen }));
  check('no tables introduced/removed', gen.tables === orig.tables);
  check('no page breaks introduced/removed', gen.breaks === orig.breaks);
  check('sectPr identical — page size + margins preserved', sectPr(genRaw) === sectPr(masterXmlRaw));
  const pPrOrig = pPrList(masterXmlRaw);
  const pPrGen = pPrList(genRaw);
  check(
    `every paragraph's pPr block identical (${pPrGen.length}/${pPrOrig.length} — indent, alignment, spacing, fonts)`,
    pPrGen.length === pPrOrig.length && pPrGen.every((p, i) => p === pPrOrig[i]),
    pPrGen.length === pPrOrig.length ? 'first differing block: ' + pPrGen.findIndex((p, i) => p !== pPrOrig[i]) : ''
  );
  const zip = zipPartsIdentical(masterBytes, render.bytes);
  check(`all other zip parts byte-identical (${zip.detail} — styles, fontTable, settings, theme)`, zip.ok, zip.detail);

  /* 4 ── fixed legal content preserved (spot checks §2) ─────── */
  const fixed = [
    ['Section A prefix', 'मितिः- '],
    ['Section B recipient line 1', 'श्रीमान् रजिष्ट्रारज्यू, '],
    ['Section B recipient line 2', 'कम्पनी रजिष्ट्रारको कार्यालय'],
    ['Section B recipient line 3', 'त्रिपुरेश्वर, काठमाण्डौ ।'],
    ['Section C subject', 'विषयः- – प्रा.लि. कम्पनी दर्ता गरिपाऊँ र अख्तियारी सम्बन्धमा ।'],
    ['Section D salutation', 'महोदय,'],
    ['Section D opening', 'हामी निबेदकले“ '],
    ['Section D fixed wording', ' प्रा.लि नामको प्राइभेट कम्पनी संस्थापना गर्ने इच्छा भएको हुदा कम्पनी ऐन, २०६३ को दफा ४ को उपदफा (१) बमोंजिम कम्पनी संस्थापना गर्न तपसिल बमोजिमका कागजातहरु संलग्न राखी यो निवेदन पेश गरेका छौँ ।'],
    ['Section D no-dues statement', 'उक्त कम्पनी हाम्रो नाममा दर्ता गरी पाउ । हामीले सरकारी वा सार्वजनिक संस्थानहरुलाई तिर्नु बुझाउनु पर्ने बाकी वक्यौता नभएको व्यहोरा समेत जानकारी गराउदछौ साँथै यो कम्पनीको संस्थापकहरुको कुनैपनि वैंक तथा वित्तिय संस्थाको कालो सूचीमा परेको छैनौं'],
    ['Section D authorization lead-in (fixed word अधिवक्ता)', 'साथै उक्त कार्य गर्नको लागि कम्पनीको तर्फबाट अधिवक्ता '],
    ['Section D authorization tail', 'लाई अख्तियारी दिई पठाएको छौं ।'],
    ['Section E signature dots (kept blank — no fabricated signature)', '............................'],
    ['Section E signature sample label', 'अख्तियारवालाको दस्तखत नमुना'],
    ['Section F heading', 'तपसिल'],
    ['Section F item १', '१.प्रवन्धपत्र तथा नियमावली २/२ प्रति'],
    ['Section F item २', '२.नागरिकताको प्रमाणपत्रको प्रतिलिपि'],
    ['Section F item ३', '३.मञ्जुरनामा सक्कल १ प्रति'],
    ['Section F item ४ (declaration)', '४.उपर्युक्त व्यहोरा ठीक साँचो छ, झुट्टा ठहरे कानुन बमोजिम सहुँला बुझाउँला ।'],
    ['Section G applicant label', 'निवेदक '],
    ['Section G signature label', '  दस्तखत ']
  ] as const;
  for (const [label, f] of fixed) {
    check(`fixed text preserved: ${label}`, genXml.includes(f), JSON.stringify(f.slice(0, 40)));
  }

  /* 5 ── sample data fully replaced ─────────────────────────── */
  check('sample company name removed (ए. एण्ड एस. मार्केट)', sampleGone(genXml, 'ए. एण्ड एस. मार्केट'));
  check('sample advocate removed (लक्ष्मी गौली)', sampleGone(genXml, 'लक्ष्मी गौली'));
  check('sample date removed (२०८०।२।२५)', sampleGone(genXml, '२०८०।२।२५'));
  /* the sample applicant "क) अनुप श्रेष्" is a Unicode prefix of the
     test founder "क) अनुप श्रेष्ठ" — it may only survive when the very
     next char is ठ (i.e. it is actually the test value) */
  check('sample founder line replaced (क) अनुप श्रेष् … only as test श्रेष्ठ)', sampleGone(genXml, 'क) अनुप श्रेष्', 'ठ'));

  /* 6 ── test data printed exactly (§8) ─────────────────────── */
  check('date printed as मितिः- २०८३।०८।०२ (danda format)', genXml.includes('मितिः- २०८३।०८।०२'));
  check('company name printed inside the paragraph', genXml.includes('हामी निबेदकले“ एभरेष्ट टेक्नोलोजी प्रा.लि नामको'));
  /* NB: no space before लाई — the original DOCX run split is
     '…अधिवक्ता ' + NAME + 'लाई अख्तियारी…' and the engine keeps it */
  check('authorized person printed with the fixed अधिवक्ता word', genXml.includes('अधिवक्ता राम प्रसाद शर्मालाई अख्तियारी दिई पठाएको छौं ।'));
  check('founder printed as क) अनुप श्रेष्ठ at the signature block', genXml.includes('क) अनुप श्रेष्ठ'));

  /* 7 ── run-level formatting preserved ────────────────────── */
  const companyRun = runContaining(genRaw, escapeXml('एभरेष्ट टेक्नोलोजी'));
  check('company name run keeps <w:b/> bold', !!companyRun && companyRun.includes('<w:b/>'), companyRun?.slice(0, 160));
  check('company name run keeps the Baloo font', !!companyRun && companyRun.includes('w:ascii="Baloo"'));
  const personRun = runContaining(genRaw, escapeXml('राम प्रसाद शर्मा'));
  check('authorized person run keeps <w:b/> bold', !!personRun && personRun.includes('<w:b/>'), personRun?.slice(0, 160));
  check('authorized person run keeps the Baloo font', !!personRun && personRun.includes('w:ascii="Baloo"'));
  const datePara = paraContaining(genRaw, escapeXml('मितिः- २०८३।०८।०२'));
  check('date paragraph keeps right alignment (jc=right)', !!datePara && datePara.includes('<w:jc w:val="right"/>'));
  check('date run keeps the Baloo font + bold', !!datePara && datePara.includes('w:ascii="Baloo"') && datePara.includes('<w:b/>'));
  const founderRun = runContaining(genRaw, escapeXml('क) अनुप श्रेष्ठ'));
  check('founder line keeps <w:b/> bold + Baloo (signature block styling)', !!founderRun && founderRun.includes('<w:b/>') && founderRun.includes('w:ascii="Baloo"'));
  const founderPara = paraContaining(genRaw, escapeXml('क) अनुप श्रेष्ठ'));
  check('founder line keeps the original signature-block indent (w:left="7470" w:hanging="360")', !!founderPara && founderPara.includes('w:left="7470"') && founderPara.includes('w:hanging="360"'));
  check('subject run keeps bold + italic + underline', genRaw.includes('विषयः- – प्रा.लि. कम्पनी दर्ता गरिपाऊँ र अख्तियारी सम्बन्धमा ।') && (() => { const p = paraContaining(genRaw, escapeXml('विषयः- – प्रा.लि.')); return !!p && p.includes('<w:i/>') && p.includes('<w:u w:val="single"/>') && p.includes('<w:jc w:val="center"/>'); })());

  /* 8 ── multi-founder repeatable signature block ──────────── */
  const renderMulti = renderMasterDocx(masterBytes, template.spec.masterDocx, TEST_MULTI, template.spec);
  const multiXml = docText(renderMulti.bytes);
  const multiRaw = strFromU8(unzipSync(renderMulti.bytes)['word/document.xml']);
  check('multi-founder: क) ख) ग) lines all printed', multiXml.includes('क) अनुप श्रेष्ठ') && multiXml.includes('ख) सीता शर्मा') && multiXml.includes('ग) हरि गुरुङ'));
  const multiStruct = structureOf(multiRaw);
  check(`multi-founder: paragraph count grows exactly by 2 (${multiStruct.paras} = ${orig.paras} + 2)`, multiStruct.paras === orig.paras + 2);
  const pPrMulti = pPrList(multiRaw);
  const applicantPPr = pPrList(masterXmlRaw).at(-1); /* the sample applicant paragraph's pPr */
  check(
    'multi-founder: cloned lines reuse the applicant paragraph pPr (indent kept)',
    pPrMulti.length === pPrOrig.length + 2 && pPrMulti.at(-1) === applicantPPr && pPrMulti.at(-2) === applicantPPr
  );
  check('multi-founder: clone paragraph ids regenerated (w14:paraId unique)', new Set((multiRaw.match(/w14:paraId="([0-9A-F]{8})"/g) ?? []).map((s) => s)).size === (multiRaw.match(/w14:paraId="/g) ?? []).length);
  const zipMulti = zipPartsIdentical(masterBytes, renderMulti.bytes);
  check(`multi-founder: all other zip parts still byte-identical (${zipMulti.detail})`, zipMulti.ok);

  /* 9 ── save the DOCX files ────────────────────────────────── */
  const docxPath = join(OUT_DIR, 'everest-technology-application.docx');
  writeFileSync(docxPath, render.bytes);
  writeFileSync(join(OUT_DIR, 'everest-technology-application-multifounder.docx'), renderMulti.bytes);

  /* 10 ── report DOCX stage ─────────────────────────────────── */
  const failed = checks.filter((c) => !c.pass);
  console.log('\n════════════════════════════════════════════════');
  console.log(`ACCEPTANCE TEST (DOCX) — ${checks.length - failed.length}/${checks.length} passed`);
  console.log('════════════════════════════════════════════════');
  for (const c of checks) {
    console.log(`${c.pass ? '✔' : '✘'} ${c.name}${c.detail && !c.pass ? '  →  ' + c.detail : ''}`);
  }
  return { failed };
}

/* ── PDF stage + visual renders + exit code ─────────────────── */
const result = await run();

let pdfFailures = 0;
try {
  const pdfBytes = await sofficeDocxToPdf(
    (await import('node:fs')).readFileSync(join(OUT_DIR, 'everest-technology-application.docx'))
  );
  const pdfPath = join(OUT_DIR, 'everest-technology-application.pdf');
  (await import('node:fs')).writeFileSync(pdfPath, pdfBytes);
  console.log(`\nPDF saved: ${pdfPath} (${Math.round(pdfBytes.byteLength / 1024)} KB)`);

  /* PDF structure checks */
  const head = new TextDecoder().decode(pdfBytes.slice(0, 5));
  console.log(`${head === '%PDF-' ? '✔' : '✘'} PDF header valid (${head.trim()})`);
  if (head !== '%PDF-') pdfFailures++;

  const info = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  const pages = /Pages:\s+(\d+)/.exec(info.stdout)?.[1];
  const size = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info.stdout);
  console.log(`${pages === '1' ? '✔' : '✘'} PDF page count = ${pages} (original is a single A4 page)`);
  if (pages !== '1') pdfFailures++;
  const a4 = size && Math.abs(Number(size[1]) - 595.3) < 2 && Math.abs(Number(size[2]) - 841.9) < 2;
  console.log(`${a4 ? '✔' : '✘'} PDF page size = ${size?.[0]} × ${size?.[1]} pts (A4 like the original)`);
  if (!a4) pdfFailures++;

  /* PDF text spot checks (Devanagari extraction is lossy — treat as
     informational unless key names are fully wrong) */
  const txt = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' }).stdout ?? '';
  const hasName = txt.includes('एभरेष्ट') || txt.includes('राम प्रसाद') || txt.includes('अनुप');
  const noSample = !txt.includes('ए. एण्ड') && !txt.includes('लक्ष्मी');
  console.log(`${hasName ? '✔' : '⚠'} PDF text layer carries the test names (Devanagari extraction is lossy)`);
  console.log(`${noSample ? '✔' : '✘'} PDF text layer free of sample data (ए. एण्ड एस. / लक्ष्मी गौली)`);
  if (!noSample) pdfFailures++;

  /* PNG renders for visual comparison: original reference + generated */
  const refPdf = './data/r2/templates/master/company-registration-application/v1/reference.pdf';
  spawnSync('pdftoppm', ['-png', '-r', '110', refPdf, join(OUT_DIR, 'application-original')]);
  spawnSync('pdftoppm', ['-png', '-r', '110', pdfPath, join(OUT_DIR, 'application-generated')]);
  console.log('PNG renders saved: application-original-1.png / application-generated-1.png');
} catch (error) {
  console.error('PDF conversion FAILED:', String(error));
  pdfFailures++;
}

if (result.failed.length > 0 || pdfFailures > 0) {
  console.log(`\n${result.failed.length + pdfFailures} FAILURES — files saved for inspection in ${OUT_DIR}`);
  process.exit(1);
}
console.log(`\nAll checks passed. Files saved in ${OUT_DIR}`);
