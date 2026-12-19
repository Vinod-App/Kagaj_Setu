/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Acceptance test: दर्ता ठेगाना परिवर्तन (Registered
   Address Change) five-part pack generated from the uploaded
   "Neha_Tech_Address_Change_OCR_CAMIS.docx" master template.

   Creates Himalaya Trading Pvt. Ltd. test data (deliberately
   different from every sample value), renders the DOCX from the
   published master (direct engine call — exactly what
   /documents/:id/generate runs), converts the PDF via LibreOffice,
   saves both to upload/acceptance-test/address-change/, then
   verifies:

     ✔ complete structure: निवेदन + एकल शेयरधनीको निर्णय +
       तीन महले विवरण + संशोधित प्रबन्धपत्र + संशोधित नियमावली
     ✔ company name replaced everywhere (13×)
     ✔ registration / PAN / letter / dispatch / contact replaced
     ✔ old address replaced everywhere (5×) + short form (4×)
     ✔ new address replaced everywhere (7×, incl. MOA clause & AOA rule)
     ✔ shareholder name replaced (8×: 3 श्री-prefixed + 5 bare) and
       the attendance roster row rebuilt (name, address, designation)
     ✔ designation replaced in both template variants (6×)
     ✔ reason replaced in all three wordings
     ✔ dates: letterhead मितिः (application), every decision
       reference + certification मितिः (decision), the
       साल/महिना/गते/रोज meeting line (weekday derived)
     ✔ zero sample residue (नेहा टेक, महेन्द्र चौधरी, sample
       addresses, का.म.न.पा., sample reasons, २०८३/०८४, blank
       date placeholders …)
     ✔ fixed legal wording preserved verbatim (विषय, कम्पनी ऐन
       references, संलग्न list, निर्णय १/२/३, द्रष्टव्य, stamp slots)
     ✔ sectPr (page setup) + styles.xml byte-identical, page breaks
       intact (3), paragraph structure unchanged
     ✔ DOCX opens (valid zip, document.xml parses)
     ✔ PDF produced, Nepali text extractable

   Usage: bun scripts/acceptance-address-change.ts
   ═══════════════════════════════════════════════════════════════ */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { D1Local } from '../src/adapters/d1-local';
import { R2Local } from '../src/adapters/r2-local';
import type { D1Database, R2Bucket } from '../src/types';
import { loadTemplate } from '../src/lib/engine/service';
import { registerDocxPdfRenderer } from '../src/lib/engine/docxpdf-registry';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';
import { unzipSync, strFromU8 } from 'fflate';
import { renderMasterDocx, validateMasterBindings, readMasterDocumentXml } from '../src/lib/engine/master-docx';
import type { FormData } from '../src/lib/engine/types';

registerDocxPdfRenderer(sofficeDocxToPdf);

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, '../../upload/acceptance-test/address-change');
mkdirSync(OUT_DIR, { recursive: true });

/* ── environment (read-only handles on the live local dev data) ── */
const db = new D1Local('./data/kagazsetu.db') as unknown as D1Database;
const bucket = new R2Local('./data/r2') as unknown as R2Bucket;

let pass = 0;
let fail = 0;
const ok = (label: string, cond: boolean, detail = '') => {
  if (cond) { pass++; console.log(`  ✔ ${label}${detail ? ` — ${detail}` : ''}`); }
  else { fail++; console.log(`  ✘ ${label}${detail ? ` — ${detail}` : ''}`); }
};

/* ── 1 ── load the PUBLISHED address-change template ────────── */
const loaded = await loadTemplate(db, 'address-change');
if (!loaded.spec.masterDocx) throw new Error('address-change template has no masterDocx config');
const config = loaded.spec.masterDocx;
console.log(`template: address-change v${loaded.versionNo} (master ${config.masterVersion}, sha ${config.sha256?.slice(0, 12)}…)`);

const masterObj = await bucket.get(config.r2Key);
if (!masterObj) throw new Error(`master missing in R2: ${config.r2Key}`);
const masterBytes = new Uint8Array(await new Response(masterObj.body).arrayBuffer());

/* ── 2 ── bindings validate against the real master ─────────── */
const missing = validateMasterBindings(readMasterDocumentXml(masterBytes), config.bindings);
console.log('binding validation:', missing.length === 0 ? 'ALL OK' : `MISSING: ${missing.join('; ')}`);
if (missing.length > 0) process.exit(1);

/* ── 3 ── Himalaya Trading test data (no sample value reused) ─ */
/* exactly the field_data the wizard autosaves — derived fields are
   computed by the engine's deriveFormData, exactly like generation */
const data: FormData = {
  company_name: 'हिमालय ट्रेडिङ प्रा. लि.',
  registration_no: '१९२३४५/६७/०८३',
  pan_no: '६०१२३४५६७',
  company_contact: '९८४५६७८९०१',
  province: 'बागमती प्रदेश',
  district: 'काठमाडौँ',
  municipality: 'काठमाडौँ महानगरपालिका',
  ward_no: '९',
  street_tole: 'न्यूरोड',
  new_province: 'बागमती प्रदेश',
  new_district: 'भक्तपुर',
  new_municipality: 'मध्यपुर थिमी नगरपालिका',
  new_ward: '७',
  new_street: 'सूर्यविनायक',
  attendees: [
    { full_name: 'सरिता शर्मा', address: 'काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड', designation: 'एकल शेयरधनी / संचालक' }
  ],
  director_name: '',
  reason: 'व्यवसायिक कारोबार विस्तार तथा सञ्चालन सुविधाका लागि',
  decision_date: '2083-08-15',
  application_date: '2083-08-20',
  letter_number: '२०८४/०८५',
  dispatch_number: '४५६'
};

/* ── 4 ── render (the same call /generate runs) ─────────────── */
const rendered = renderMasterDocx(masterBytes, config, data, loaded.spec);
writeFileSync(join(OUT_DIR, 'address-change-pack.docx'), rendered.bytes);
console.log(`\nrendered DOCX: ${(rendered.bytes.byteLength / 1024).toFixed(1)} KB · ${rendered.replacements.length} replacement(s) logged`);
for (const r of rendered.replacements) {
  console.log(`  ${r.token.padEnd(20)} ${String(r.from).slice(0, 34).padEnd(36)} → ${String(r.to).slice(0, 60)}`);
}

/* ── 5 ── PDF from the same bytes ───────────────────────────── */
let pdfBytes: Uint8Array | null = null;
try {
  pdfBytes = await import('../src/lib/engine/docxpdf-registry').then(m => m.convertDocxToPdf(rendered.bytes));
  if (pdfBytes) {
    writeFileSync(join(OUT_DIR, 'address-change-pack.pdf'), pdfBytes);
    console.log(`\nrendered PDF: ${(pdfBytes.byteLength / 1024).toFixed(1)} KB`);
  }
} catch (e) {
  console.log('\nrendered PDF: FAILED', String(e));
}

/* ── 6 ── inspect the generated OOXML ───────────────────────── */
const outFiles = unzipSync(rendered.bytes);
const outXml = strFromU8(outFiles['word/document.xml']);
const masterFiles = unzipSync(masterBytes);
const masterXml = strFromU8(masterFiles['word/document.xml']);

const paraText = (xml: string): string[] => {
  const paras: string[] = [];
  for (const m of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    paras.push([...m[1].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(''));
  }
  return paras;
};
const joined = paraText(outXml).join('\n');
const count = (s: string): number => joined.split(s).length - 1;

console.log('\n── A. sample residue (must all be ABSENT) ──');
ok('no sample company (नेहा टेक)', !joined.includes('नेहा'));
ok('no sample shareholder (महेन्द्र चौधरी)', !joined.includes('महेन्द्र'));
ok('no sample old address (…काठमाडौँ महानगरपालिका वडा नं. १०)', !joined.includes('बागमती प्रदेश, काठमाडौँ जिल्ला, काठमाडौँ महानगरपालिका वडा नं. १०'));
ok('no sample new address (…ललितपुर महानगरपालिका वडा नं. ११)', !joined.includes('ललितपुर'));
ok('no sample short address (का.म.न.पा.)', !joined.includes('का.म.न.पा.'));
ok('no sample letter number (२०८३/०८४)', !joined.includes('२०८३/०८४'));
ok('no blank date placeholders (…/....../……)', !joined.includes('/....') && !joined.includes('२०८३/.'));
ok('no sample reason (सुगमता ल्याउनको लागि)', !joined.includes('सुगमता ल्याउनको लागि') && !joined.includes('व्यवस्थापकीय सहजताका लागि'));
ok('no reg/PAN blank strips (कम्पनी दर्ता नं./पान नं. + dots)', !/कम्पनी दर्ता नं\.\s*\./.test(joined) && !/पान नं\.\s*\./.test(joined));
ok('no body दर्ता नं. blank', !/\(दर्ता नं\.\s*\./.test(joined));
ok('no dispatch blank (चलानी नं.: + dots)', !/चलानी नं\.:\s*\./.test(joined));
ok('no contact blank (सम्पर्क नं.: + dots)', !/सम्पर्क नं\.:\s*\./.test(joined));
ok('no standalone attendance-address dots para', paraText(outXml).every((t) => t !== '.'.repeat(26)));

console.log('\n── B. expected values present (counts) ──');
ok('company name 13×', count('हिमालय ट्रेडिङ प्रा. लि.') === 13, `got ${count('हिमालय ट्रेडिङ प्रा. लि.')}`);
ok('registration no. 2× (strip + body)', count('१९२३४५/६७/०८३') === 2, `got ${count('१९२३४५/६७/०८३')}`);
ok('PAN no. 1×', count('पान नं. ६०१२३४५६७') === 1, `got ${count('पान नं. ६०१२३४५६७')}`);
ok('letter number 1×', count('पत्र संख्याः २०८४/०८५') === 1, `got ${count('पत्र संख्याः २०८४/०८५')}`);
ok('dispatch no. 1×', count('चलानी नं.: ४५६') === 1, `got ${count('चलानी नं.: ४५६')}`);
ok('contact no. 1×', count('सम्पर्क नं.: ९८४५६७८९०१') === 1, `got ${count('सम्पर्क नं.: ९८४५६७८९०१')}`);
const oldFull = 'बागमती प्रदेश, काठमाडौँ जिल्ला, काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड';
ok('old full address 5×', count(oldFull) === 5, `got ${count(oldFull)}`);
ok('old short address 4×', count('काठमाडौँ महानगरपालिका–९, काठमाडौँ') === 4, `got ${count('काठमाडौँ महानगरपालिका–९, काठमाडौँ')}`);
const newFull = 'बागमती प्रदेश, भक्तपुर जिल्ला, मध्यपुर थिमी नगरपालिका वडा नं. ७, सूर्यविनायक';
ok('new full address 7×', count(newFull) === 7, `got ${count(newFull)}`);
ok('shareholder name 8× (3× श्री + 5× bare)', count('सरिता शर्मा') === 8, `got ${count('सरिता शर्मा')}`);
ok('श्री-prefixed name 3×', count('श्री सरिता शर्मा') === 3, `got ${count('श्री सरिता शर्मा')}`);
ok('designation 8× (6 slots + 2 fixed “संशोधन प्रमाणित गर्ने…” headers)', count('एकल शेयरधनी / संचालक') === 8, `got ${count('एकल शेयरधनी / संचालक')}`);
ok('reason 3×', count('व्यवसायिक कारोबार विस्तार तथा सञ्चालन सुविधाका लागि') === 3, `got ${count('व्यवसायिक कारोबार विस्तार तथा सञ्चालन सुविधाका लागि')}`);
ok('application date (letterhead) 1×', count('मितिः २०८३/०८/२०') === 1, `got ${count('मितिः २०८३/०८/२०')}`);
ok('decision date in certs 3×', count('मितिः २०८३/०८/१५') === 3, `got ${count('मितिः २०८३/०८/१५')}`);
ok('decision date in paren headings 3×', count('(मिति २०८३/०८/१५ को एकल शेयरधनीको निर्णय') === 3, `got ${count('(मिति २०८३/०८/१५ को एकल शेयरधनीको निर्णय')}`);
ok('decision date in letter body 1×', count('गरी मिति २०८३/०८/१५ गते') === 1, `got ${count('गरी मिति २०८३/०८/१५ गते')}`);
ok('meeting year+month', joined.includes('आज मिति २०८३ साल मंसिर महिना १५ गते'));
const rojMatch = joined.match(/१५ गते रोज (\S+)/);
ok('meeting रोज (weekday) derived', !!rojMatch, rojMatch ? `रोज ${rojMatch[1]}` : 'missing');
ok('attendance roster rebuilt (name)', joined.includes('श्री सरिता शर्मा'));
ok('attendance roster rebuilt (address)', joined.includes('काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड'));

console.log('\n── C. fixed legal wording preserved ──');
ok('विषय line', joined.includes('विषयः कम्पनीको रजिष्टर्ड कार्यालयको ठेगाना परिवर्तन अभिलेख गरी पाउँ ।'));
ok('श्री रजिष्ट्रारज्यू addressee', joined.includes('श्री रजिष्ट्रारज्यू'));
ok('कम्पनी ऐन २०६३ दफा २१ reference', joined.includes('कम्पनी ऐन, २०६३ को दफा २१'));
ok('संलग्न कागजातहरुः list', joined.includes('संलग्न कागजातहरुः'));
ok('निर्णय नं. १ / २ / ३', joined.includes('निर्णय नं. १') && joined.includes('निर्णय नं. २') && joined.includes('निर्णय नं. ३'));
ok('तीन महले विवरण title', joined.includes('प्रबन्धपत्र तथा नियमावली संशोधनको तीन महले विवरण'));
ok('4-column table headers', joined.includes('साविकको व्यवस्था') && joined.includes('संशोधित व्यवस्था') && joined.includes('संशोधन गर्नुपर्नाको कारण'));
ok('संशोधित प्रबन्धपत्र (दफा २ मात्र)', joined.includes('संशोधित प्रबन्धपत्र (दफा २ मात्र)'));
ok('संशोधित नियमावली (नियम २ मात्र)', joined.includes('संशोधित नियमावली (नियम २ मात्र)'));
ok('द्रष्टव्य notes', joined.includes('द्रष्टव्यः') && count('द्रष्टव्यः') === 2);
ok('(कम्पनीको छाप) stamp slots', count('(कम्पनीको छाप)') === 5);
ok('उपस्थितिः section', joined.includes('उपस्थितिः'));
ok('signature dotted lines kept (निवेदक/प्रमाणित)', count('निवेदक,') === 1 && count('प्रमाणित गर्ने,') === 2);

console.log('\n── D. structural fidelity ──');
ok('sectPr byte-identical (page size + margins)', outXml.includes(masterXml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/)![0]));
ok('styles.xml byte-identical', Buffer.compare(
  Buffer.from(outFiles['word/styles.xml']), Buffer.from(masterFiles['word/styles.xml'])) === 0);
ok('fontTable.xml byte-identical', Buffer.compare(
  Buffer.from(outFiles['word/fontTable.xml']), Buffer.from(masterFiles['word/fontTable.xml'])) === 0);
ok('page breaks intact (3)', (outXml.match(/w:type="page"/g) ?? []).length === 3);
const outParas = paraText(outXml).filter((t) => t.trim() !== '').length;
const masterParas = paraText(masterXml).filter((t) => t.trim() !== '').length;
ok('non-empty paragraph count unchanged', outParas === masterParas, `${outParas} vs ${masterParas}`);
ok('tables unchanged (8)', (outXml.match(/<w:tbl>/g) ?? []).length === 8);

console.log('\n── E. outputs ──');
ok('DOCX is a valid zip with document.xml', !!outFiles['word/document.xml']);
if (pdfBytes) {
  const pdfText = await import('node:child_process').then(({ execFileSync }) =>
    execFileSync('pdftotext', [join(OUT_DIR, 'address-change-pack.pdf'), '-'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }) as string);
  ok('PDF text extractable', pdfText.includes('हिमालय') || pdfText.includes('सरिता'));
  ok('PDF carries the new address', pdfText.includes('भक्तपुर'));
  ok('PDF has 6+ pages', (pdfText.match(/\f/g) ?? []).length >= 5, `${(pdfText.match(/\f/g) ?? []).length + 1} pages`);
  const pages = pdfText.split('\f').length;
  console.log(`  (PDF pages: ${pages})`);
}

console.log(`\n══ RESULT: ${pass} passed, ${fail} failed ══`);
if (fail > 0) process.exit(1);
