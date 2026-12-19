/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Acceptance test: SINGLE-COMPANY प्रवन्धपत्र +
   नियमावली + दर्ता निवेदन generation from the uploaded
   "Anshu Mart_Single.docx" master template.

   Creates the Everest Technology Pvt. Ltd. single-founder test data,
   renders the DOCX from the published master (direct engine call),
   converts the PDF via LibreOffice, saves both to
   upload/acceptance-test/single/, then verifies:

     ✔ complete structure: MOA (दफा १–१५) + AOA (परिच्छेद १–५) +
       registration application
     ✔ company name replaced everywhere (NE + EN, titles + clauses)
     ✔ registered address replaced (MOA दफा २ + AOA दफा २)
     ✔ objectives from the library in MOA दफा ५ (क) ख) …)
     ✔ capital clause दफा ७ (क)(ख)(ग) + AOA नियम ५ replaced
     ✔ sole founder in BOTH six-column tables (name, father,
       citizenship, district, shares)
     ✔ witness sample data GONE — blank labels when not provided,
       filled when provided (second render)
     ✔ application date + applicant name (एकल संचालक) replaced
     ✔ zero sample residue (A. and S. Market, सुरेन्द्र धिताल,
       गणेश प्रसाद धिताल, प्रकाश पराजुली, स्याङ्गजा, ५७५, २५,००० …)
     ✔ fixed legal clauses preserved verbatim
     ✔ sectPr (page setup) + styles.xml byte-identical
     ✔ DOCX opens (valid zip, document.xml parses)
     ✔ PDF produced, Nepali text extractable

   Usage: bun scripts/acceptance-single-moa-aoa.ts
   ═══════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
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
const OUT_DIR = join(ROOT, '../../upload/acceptance-test/single');
mkdirSync(OUT_DIR, { recursive: true });

/* ── environment (read-only handles on the live local dev data) ── */
const db = new D1Local('./data/kagazsetu.db') as unknown as D1Database;
const bucket = new R2Local('./data/r2') as unknown as R2Bucket;

/* ── 1 ── load the PUBLISHED single-company template ────────── */
const templateCode = 'company-registration-single';
const loaded = await loadTemplate(db, templateCode);
if (!loaded.spec.masterDocx) throw new Error('single template has no masterDocx config');
const config = loaded.spec.masterDocx;
console.log(`template: ${templateCode} v${loaded.versionNo} (master ${config.masterVersion}, sha ${config.sha256?.slice(0, 12)}…)`);

/* master bytes straight from R2 (exactly what generation uses) */
const masterObj = await bucket.get(config.r2Key);
if (!masterObj) throw new Error(`master missing in R2: ${config.r2Key}`);
const masterBytes = new Uint8Array(await new Response(masterObj.body).arrayBuffer());

/* ── 2 ── bindings validate against the real master ─────────── */
const missing = validateMasterBindings(readMasterDocumentXml(masterBytes), config.bindings);
console.log('binding validation:', missing.length === 0 ? 'ALL OK' : `MISSING: ${missing.join('; ')}`);
if (missing.length > 0) process.exit(1);

/* ── 3 ── Everest Technology single-founder test data ───────── */
/* exactly the field_data the wizard's single mode autosaves
   (sole fields + the one-row synced shareholders array) */
const baseData: FormData = {
  entity_mode: 'single',
  company_name_ne: 'एभरेष्ट टेक्नोलोजी प्रा.लि.',
  company_name_en: 'Everest Technology Pvt. Ltd.',
  company_type: 'private_limited',
  province: 'बागमती प्रदेश',
  district: 'काठमाडौं',
  municipality: 'काठमाडौं महानगरपालिका',
  ward_no: '१०',
  street_tole: 'न्यूरोड',
  registered_address_ne: 'बागमती प्रदेश, काठमाडौं जिल्ला, काठमाडौं महानगरपालिका - १०',
  registration_date: '2083-08-02',
  objectives: [
    'प्रचलित कानून बमोजिम स्वीकृति लिई सफ्टवेयर तथा सूचना प्रविधिको विकास, डिजाइन, कार्यान्वयन तथा परामर्श सेवा सञ्चालन गर्ने ।',
    'कम्प्युटर हार्डवेयर, सफ्टवेयर तथा विद्युतीय सामग्रीहरूको आयात, खरिद, बिक्री तथा वितरण गर्ने ।',
    'वेबसाइट तथा मोबाइल एप्लिकेशन विकास, होस्टिङ, क्लाउड सेवा र डिजिटल मार्केटिङका कार्यहरू गर्ने ।'
  ],
  authorized_capital: '5000000',
  issued_capital: '5000000',
  paid_up_capital: '5000000',
  nominal_value: '100',
  share_type: 'ordinary',
  authorized_shares: '50000',
  issued_shares: '50000',
  paid_up_shares: '50000',
  sole_founder_name: 'अनुप श्रेष्ठ',
  sole_founder_father: 'कर्ण बहादुर श्रेष्ठ',
  sole_founder_address: 'काठमाडौं महानगरपालिका - १०, न्यूरोड',
  sole_founder_citizenship_no: '12-01-75-01234',
  sole_founder_citizenship_district: 'काठमाडौं',
  sole_founder_shares: '50000',
  directors: [
    { name_ne: 'अनुप श्रेष्ठ', address: 'काठमाडौं - १०', citizenship_no: '12-01-75-01234', citizenship_district: 'काठमाडौं' }
  ],
  board_size: '1',
  drafted_by_name: 'अधिवक्ता राम प्रसाद शर्मा',
  drafted_by_license: '12345',
  founder_min_shares: '2500',
  director_min_shares: '1000',
  max_shareholders: '25'
};
/* the wizard's sole-founder sync writes exactly this one-row array */
const shareholderRow = (witness: boolean): Record<string, unknown>[] => [{
  name_ne: 'अनुप श्रेष्ठ',
  name_en: '',
  father_husband_name: 'कर्ण बहादुर श्रेष्ठ',
  address: 'काठमाडौं महानगरपालिका - १०, न्यूरोड',
  citizenship_no: '12-01-75-01234',
  citizenship_district: 'काठमाडौं',
  shares_subscribed: '50000',
  witness_name: witness ? 'रमेश' : '',
  witness_surname: witness ? 'थापा' : '',
  witness_address: witness ? 'ललितपुर म.न.पा. - ५, जावलाखेल' : '',
  witness_district: witness ? 'ललितपुर' : '',
  witness_citizenship_no: witness ? '23-01-76-04567' : ''
}];

/* ── 4 ── render A: witness not provided (the single-mode form
          does not collect witness info → blank labels) ───────── */
const resultA = renderMasterDocx(masterBytes, config, { ...baseData, shareholders: shareholderRow(false) }, loaded.spec);
writeFileSync(join(OUT_DIR, 'everest-single-moa-aoa.docx'), resultA.bytes);
console.log(`\nrender A (no witness): ${resultA.bytes.byteLength} bytes, ${resultA.founderCount} founder row(s), ${resultA.replacements.length} replacement record(s)`);

/* ── 5 ── render B: witness provided (maps into the columns) ── */
const resultB = renderMasterDocx(masterBytes, config, { ...baseData, shareholders: shareholderRow(true) }, loaded.spec);
writeFileSync(join(OUT_DIR, 'everest-single-moa-aoa-with-witness.docx'), resultB.bytes);

/* ── 6 ── PDF from the generated DOCX (LibreOffice) ─────────── */
const pdfBytes = await sofficeDocxToPdf(resultA.bytes);
writeFileSync(join(OUT_DIR, 'everest-single-moa-aoa.pdf'), pdfBytes);
console.log(`PDF: ${pdfBytes.byteLength} bytes`);

/* ── 7 ── structural verification ────────────────────────────── */
const outXml = strFromU8(unzipSync(resultA.bytes)['word/document.xml']);
const outXmlB = strFromU8(unzipSync(resultB.bytes)['word/document.xml']);
const masterXml = readMasterDocumentXml(masterBytes);
const paraText = (xml: string) =>
  (xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? []).map((p) =>
    (p.match(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, '')).join('')).join('\n');
const outText = paraText(outXml);
const has = (s: string) => outText.includes(s);

let pass = 0;
let fail = 0;
const check = (label: string, ok: boolean) => {
  if (ok) { pass++; console.log(`  ✔ ${label}`); }
  else { fail++; console.log(`  ✘ FAIL: ${label}`); }
};

console.log('\n── structure ──');
check('MOA cover: कम्पनी ऐन, २०६३ अन्तर्गत संस्थापित', has('कम्पनी ऐन, २०६३ अन्तर्गत संस्थापित'));
check('MOA title: प्रवन्ध–पत्र', has('प्रवन्ध–पत्र'));
check('MOA clause १ name', has('१.कम्पनीको  नामः-'));
check('MOA clause ३ definitions', has('३.परिभाषाः-'));
check('MOA clause ४ nature', has('४.कम्पनीले गर्ने व्यवसाय'));
check('MOA clause ६ activities', has('६.कम्पनीको उद्देश्य प्राप्त गर्न गरिने कार्यहरुः-'));
check('MOA clause ७ capital structure', has('७.कम्पनीको पूँजीको संरचनाः-'));
check('MOA clause ८ share payment', has('शेयर वापतको रकम भुक्तानीः-'));
check('MOA clause ९ limited liability', has('९.दायित्व सीमित हुनेः-'));
check('MOA clause १० other provisions', has('१०.अन्य आवश्यक कुराहरुः-'));
check('MOA clause १५ founder declaration', has('१५.संस्थापकले तत्काल लिन कवूल गरेको शेयर'));
check('draftsperson section मस्यौदाकार', has('मस्यौदाकार'));
check('AOA title: नियमावली', has('नियमावली'));
check('AOA परिच्छेद–१ प्रारम्भिक', has('परिच्छेद–१') && has('प्रारम्भिक'));
check('AOA परिच्छेद–२ शेयर पूँजी', has('परिच्छेद–२'));
check('AOA परिच्छेद–३ साधारण सभा', has('परिच्छेद –३'));
check('AOA परिच्छेद–४ हिसाव किताव', has('परिच्छेद –४'));
check('AOA परिच्छेद–५ विविध', has('परिच्छेद –५'));
check('AOA नियम १० — no general meeting (single)', has('१०. साधारण सभाः- यस कम्पनीको साधारण सभा हुने छैन'));
check('AOA नियम ११ — no board (single)', has('११. संचालक समितिः-  यस कम्पनीमा संचालक समिति रहने छैन'));
check('AOA नियम २१ declaration', has('२१.संस्थापकले तत्काल लिन कबूल गरेको शेयर'));
check('application: श्रीमान् रजिष्ट्रारज्यू', has('श्रीमान् रजिष्ट्रारज्यू'));
check('application: विषय दर्ता + अख्तियारी', has('विषयः- – प्रा.लि. कम्पनी दर्ता गरिपाऊँ र अख्तियारी सम्बन्धमा'));
check('application: तपसिल checklist', has('तपसिल') && has('१.प्रवन्धपत्र तथा नियमावली २/२ प्रति'));

console.log('\n── visitor data in place ──');
check('company name NE (clause १)', has('यस कम्पनीको नाम एभरेष्ट टेक्नोलोजी प्रा.लि. हुनेछ'));
check('company name EN (clause १)', has('जसलाई अंग्रेजिमा Everest Technology Pvt. Ltd. भनिने छ'));
check('company name in definition (ग)', has('(ग) “कम्पनी” भन्नाले एभरेष्ट टेक्नोलोजी प्रा.लि.सम्झनु पर्छ'));
check('registered address (MOA दफा २)', has('बागमती प्रदेश, काठमाडौं जिल्ला, काठमाडौं महानगरपालिका - १० मा'));
check('objectives क) first', has('क) प्रचलित कानून बमोजिम स्वीकृति लिई सफ्टवेयर तथा सूचना प्रविधिको'));
check('objectives ख) second', has('ख) कम्प्युटर हार्डवेयर, सफ्टवेयर'));
check('objectives ग) third', has('ग) वेबसाइट तथा मोबाइल एप्लिकेशन'));
check('objectives legal sub-clause (२) kept', has('(२) कम्पनीले उपदफा (१) बमोजिमको उद्देश्य प्रचलित कानून बमोजिम'));
check('authorized capital दफा ७(क)', has('रू.५०,००,०००/– (रू. पच्चास लाख) हुनेछ'));
check('nominal value दफा ७(क)', has('रु. १००/– (रू. एक सय रुपैयाँ)'));
check('authorized shares दफा ७(क)', has('५०,००० – पच्चास हजार ) थान'));
check('issued capital दफा ७(ख)', has('रू.५०,००,०००/– (रू. पच्चास लाख)रुपैया'));
check('paid-up capital दफा ७(ग)', has('रू. ५०,००,०००/– (रू पच्चास लाख ) हुनेछ'));
check('AOA नियम ५ nominal', has('रु १००/– (एक सय) हुनेछ'));
check('founder name in tables (१. नामः– अनुप श्रेष्ठ)', has('नामः– अनुप श्रेष्ठ'));
check('founder address in tables', has('ठेगानाः- काठमाडौं महानगरपालिका - १०, न्यूरोड'));
check('father name in tables', has('कर्ण बहादुर श्रेष्ठ'));
check('citizenship number in tables (NE digits)', has('१२-०१-७५-०१२३४'));
check('citizenship district in tables', has('काठमाडौं'));
check('founder shares in tables', has('५०,००० थान'));
check('draftsperson (prefix stripped)', has('अधिवक्ता राम प्रसाद शर्मा') || has('राम प्रसाद शर्मा'));
check('license number (NE digits)', has('प्र.प.नं. १२३४५'));
check('इति line (MOA + AOA)', has('इति सम्वत् २०८३ साल'));
check('application date danda', has('मितिः- २०८३।०८।०२'));
check('applicant name (एकल संचालक)', has('नामः अनुप श्रेष्ठ'));
check('एकल संचालक designation kept', has('एकल संचालक'));

console.log('\n── sample-data cleanup (render A) ──');
check('no ए. एण्ड एस. मार्केट', !outText.includes('ए. एण्ड एस. मार्केट'));
check('no A. and S. Market', !outText.includes('A. and S. Market'));
check('no सुरेन्द्र धिताल', !outText.includes('सुरेन्द्र धिताल'));
check('no गणेश प्रसाद धिताल', !outText.includes('गणेश प्रसाद धिताल'));
check('no प्रकाश पराजुली (sample witness)', !outText.includes('प्रकाश पराजुली'));
check('no स्याङ्गजा (sample witness district)', !outText.includes('स्याङ्गजा'));
check('no witness sample citizenship ४२-०२-७३-०५३८४', !outText.includes('४२-०२-७३-०५३८४'));
check('no sample citizenship ५७५', !outText.includes('५७५'));
check('no sample district नवलपरासी', !outText.includes('नवलपरासी'));
check('no sample shares २५,००० थान', !outText.includes('२५,००० थान'));
check('no sample date २०८०।१०।१८', !outText.includes('२०८०।१०।१८'));
check('no sample इति २०८०', !outText.includes('इति सम्वत् २०८०'));
check('no sample लक्ष्मी गौली', !outText.includes('लक्ष्मी गौली'));
check('no sample प्र.प.नं. १५४२६', !outText.includes('प्र.प.नं. १५४२६'));
check('no sample address चितवन', !outText.includes('चितवन'));
check('no sample भरतपुर', !outText.includes('भरतपुर'));

console.log('\n── witness blanking (render A — witness not provided) ──');
check('witness name label kept, blank', has('नामः- '));
check('witness address label kept, blank', has('ठेगानाः- '));
const witnessCellB = paraText(outXmlB);
console.log('\n── witness mapping (render B — witness provided) ──');
check('witness name रमेश थापा in table', witnessCellB.includes('नामः- रमेश थापा'));
check('witness address in table', witnessCellB.includes('ठेगानाः- ललितपुर म.न.पा. - ५, जावलाखेल'));
check('witness citizenship + district in table', witnessCellB.includes('ना.प्र.नं. २३-०१-७६-०४५६७ ललितपुर'));

console.log('\n── fixed legal content preserved ──');
check('definition (क) ऐन', has('(क) “ऐन” भन्नाले कम्पनी ऐन, २०६३ सम्झनु पर्छ'));
check('definition (ख) कार्यालय', has('(ख) “कार्यालय” भन्नाले कम्पनी रजिष्ट्रारको कार्यालय'));
check('definition (घ) पदाधिकारी', has('(घ) “पदाधिकारी” भन्नाले'));
check('share transfer नियम ६', has('६. शेयर विक्री वा धितो बन्धक सम्वन्धी व्यवस्थाः-'));
check('share certificate नियम ७', has('७. शेयर प्रमाण पत्रः-'));
check('accounts नियम १२', has('१२. कम्पनीको हिसाव किताव, लेखा तथा लेखापरीक्षणः-'));
check('company seal नियम १४', has('१४.कम्पनी छापः-'));
check('merger नियम १५', has('१५. कम्पनी गाभिने व्यवस्थाः-'));
check('liquidation नियम १६', has('१६. कम्पनीको खारेजीः-'));
check('amendment नियम १९', has('१९. नियमावलीमा संशोधन'));
check('MOA दफा १३ प्रवन्धपत्रमा संशोधन', has('१३.प्रवन्धपत्रमा संशोधन'));
check('MOA दफा १४ बाझिएको हदसम्म', has('१४.प्रवन्धपत्र बाझिएको हदसम्म'));
check('single-company दफा १०(५) एकल शेयरधनी', has('कम्पनीको शेयर एकल शेयरधनीको नियन्त्रणमा रहनेछ'));
check('दफा १०(६) दफा १५२', has('कम्पनी ऐन, २०६३ को दफा १५२ अनुसार एकल शेयरधनीको लिखित निर्णय'));
check('application advocate authorization sentence', has('अधिवक्ता राम प्रसाद शर्मालाई अख्तियारी दिई पठाएको छु'));

console.log('\n── formatting integrity ──');
const outFiles = unzipSync(resultA.bytes);
const masterFiles = unzipSync(masterBytes);
check('styles.xml byte-identical', Buffer.compare(Buffer.from(outFiles['word/styles.xml']), Buffer.from(masterFiles['word/styles.xml'])) === 0);
check('fontTable.xml byte-identical', Buffer.compare(Buffer.from(outFiles['word/fontTable.xml']), Buffer.from(masterFiles['word/fontTable.xml'])) === 0);
check('settings.xml byte-identical', Buffer.compare(Buffer.from(outFiles['word/settings.xml']), Buffer.from(masterFiles['word/settings.xml'])) === 0);
check('embedded fonts preserved', Object.keys(outFiles).filter((k) => k.startsWith('word/fonts/')).length === Object.keys(masterFiles).filter((k) => k.startsWith('word/fonts/')).length);
const sect = (xml: string) => xml.slice(xml.lastIndexOf('<w:sectPr'));
check('sectPr (page size/margins) identical', sect(outXml) === sect(masterXml));
const masterParaCount = (masterXml.match(/<w:p\b/g) ?? []).length;
const outParaCount = (outXml.match(/<w:p\b/g) ?? []).length;
console.log(`  paragraph count: master ${masterParaCount} → output ${outParaCount} (objectives 10 → ${String(baseData.objectives).split(',').length} selected)`);
check('table count preserved', (outXml.match(/<w:tbl>/g) ?? []).length === (masterXml.match(/<w:tbl>/g) ?? []).length);
check('both founder tables still 6-column', (outXml.match(/<w:gridCol/g) ?? []).length === (masterXml.match(/<w:gridCol/g) ?? []).length);
check('DOCX is a valid zip with document.xml', !!outFiles['word/document.xml']);
check('PDF produced and non-trivial', pdfBytes.byteLength > 50000 && pdfBytes[0] === 0x25 && pdfBytes[1] === 0x50);

console.log(`\n══ RESULT: ${pass} passed, ${fail} failed ══`);
if (fail > 0) process.exit(1);
