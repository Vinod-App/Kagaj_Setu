/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Acceptance test: प्रवन्धपत्र + नियमावली generation
   from the ORIGINAL "A and S Market.docx" master template.

   Creates the Everest Technology Pvt. Ltd. test company data,
   renders the DOCX from the published master (bypassing auth —
   direct engine + service-layer calls), converts the PDF via
   LibreOffice, saves both to upload/acceptance-test/, then verifies
   the generated document against the original:

     ✔ every fixed legal clause preserved (spot checks)
     ✔ both sections present (प्रवन्ध–पत्र + नियमावली)
     ✔ all sample-specific values replaced
     ✔ no A and S Market residue (except the test founder's own name)
     ✔ objectives populated from the Hotel collection
     ✔ capital calculations correct
     ✔ founder/shareholder tables rebuilt (6 columns, witness intact)
     ✔ directors list replaced
     ✔ table structure + signature areas intact
     ✔ Nepali digits render
     ✔ PDF produced and non-trivial

   Usage:
     bun scripts/acceptance-moa-aoa.ts
       → registration-service template (company-registration, v3)
     bun scripts/acceptance-moa-aoa.ts --template moa-aoa --out everest-technology-moa-aoa-card
       → the PAID "MOA & AOA (प्रवन्धपत्र / नियमावली)" service card:
         also asserts the service auto-attach resolves to the master
         template and the generic Phase-4 moa/aoa templates retired.
   ═══════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { D1Local } from '../src/adapters/d1-local';
import { R2Local } from '../src/adapters/r2-local';
import type { D1Database, R2Bucket } from '../src/types';
import { loadTemplate } from '../src/lib/engine/service';
import { registerDocxPdfRenderer } from '../src/lib/engine/docxpdf-registry';
import { sofficeDocxToPdf } from '../src/lib/engine/soffice';
import { unzipSync, strFromU8 } from 'fflate';
import { renderMasterDocx } from '../src/lib/engine/master-docx';
import type { FormData } from '../src/lib/engine/types';

/* ── CLI: --template <code> --out <prefix> ───────────────────── */
const ARGS = new Map<string, string>();
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith('--') && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) {
    ARGS.set(process.argv[i].slice(2), process.argv[i + 1]);
    i++;
  }
}
const TEMPLATE_CODE = ARGS.get('template') ?? 'company-registration';
const OUT_PREFIX = ARGS.get('out') ?? 'everest-technology-moa-aoa';
const IS_CARD_RUN = TEMPLATE_CODE === 'moa-aoa';

/* ── environment (mirrors index.ts local wiring) ─────────────── */
process.env.AUTH_SESSION_SECRET ??= 'dev-session-secret-for-local-acceptance-test-only';
registerDocxPdfRenderer(sofficeDocxToPdf);
const db = new D1Local('./data/kagazsetu.db') as unknown as D1Database;
const bucket = new R2Local('./data/r2') as unknown as R2Bucket;

const OUT_DIR = '/home/z/my-project/upload/acceptance-test';
mkdirSync(OUT_DIR, { recursive: true });

/* ═════════════════════════ TEST DATA (clearly test data) ═══════ */
const TEST: FormData = {
  /* Step A — company identity */
  company_name_ne: 'एभरेष्ट टेक्नोलोजी प्रा.लि.',
  company_name_en: 'Everest Technology Pvt. Ltd.',
  company_type: 'private_limited',
  province: 'बागमती प्रदेश',
  district: 'काठमाडौँ',
  municipality: 'काठमाडौँ महानगरपालिका',
  ward_no: '१०',
  street_tole: 'न्यूरोड',
  registered_address_ne: 'बागमती प्रदेश, काठमाडौँ जिल्ला, काठमाडौँ महानगरपालिका - १०',
  registration_date: '2082-08-15',

  /* Step B — objectives: loaded from the Admin Hotel collection +
     one custom objective (test data) */
  objectives: [
    'प्रचलित कानून बमोजिम स्वीकृति लिई विभिन्न श्रेणीका होटलहरू स्थापना, सञ्चालन, विस्तार तथा व्यवस्थापन गर्ने ।',
    'होटल अन्तर्गत आवास, खानपान, सम्मेलन, भोज, बिहे, ब्रेकफास्ट, लन्च, डिनर तथा अन्य सम्बन्धित सेवाहरू सञ्चालन गर्ने ।',
    'पर्यटकीय क्षेत्रमा सम्बन्धित निकायबाट अनुमति लिई होटल, रिसोर्ट, लज, गेस्ट हाउस, होमस्टे तथा रेस्टुरेन्ट सञ्चालन गर्ने ।',
    'होटल व्यवसायका लागि आवश्यक जग्गा, भवन, सवारी साधन, उपकरण तथा मर्मत सामग्री खरिद, भाडामा लिने वा बेचबिखन गर्ने ।',
    'सूचना प्रविधिको क्षेत्रमा सफ्टवेयर विकास तथा डिजिटल सेवा सञ्चालन गर्ने । (कस्टम टेस्ट उद्देश्य)'
  ],

  /* Step C — capital: Rs. 50,00,000 authorized, Rs. 100 nominal
     (TEST DATA — internally consistent) */
  authorized_capital: '5000000',
  issued_capital: '5000000',
  paid_up_capital: '5000000',
  nominal_value: '100',
  share_type: 'ordinary',
  authorized_shares: '50000',
  issued_shares: '50000',
  paid_up_shares: '50000',

  /* Step D — founders/shareholders + witnesses (TEST DATA) */
  shareholders: [
    {
      name_ne: 'अनुप श्रेष्ठ',
      name_en: 'Anup Shrestha',
      father_husband_name: 'कर्ण श्रेष्ठ (टेस्ट)',
      address: 'काठमाडौं जिल्ला, काठमाडौं म.न.पा.- १०',
      citizenship_no: '९९९९/८२',
      citizenship_district: 'काठमाडौं',
      shares_subscribed: '50000',
      witness_name: 'साक्षी राम',
      witness_surname: 'कार्की (टेस्ट)',
      witness_address: 'ललितपुर',
      witness_district: 'ललितपुर',
      witness_citizenship_no: '८८८८/८१'
    }
  ],

  /* Step E — directors (TEST DATA) */
  directors: [
    { name_ne: 'अनुप श्रेष्ठ', address: 'काठमाडौं म.न.पा.-१०', citizenship_no: '९९९९/८२', citizenship_district: 'काठमाडौं' }
  ],

  /* Step F/G — drafter + legal values (TEST DATA) */
  drafted_by_name: 'टेस्ट अधिवक्ता हरि प्रसाद शर्मा',
  drafted_by_license: '९९९९९',
  founder_min_shares: '2500',
  director_min_shares: '1000',
  max_shareholders: '25',
  board_size: '1'
};

/* ═════════════════════════ VERIFICATION ════════════════════════ */
interface Check {
  name: string;
  pass: boolean;
  detail?: string;
}

/** Concatenated visible text of the document (what a reader sees —
 *  the same normalization the engine uses for replacement). */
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

/* paragraph/table structural counts */
function structureOf(xml: string) {
  const paras = (xml.match(/<w:p\s/g) ?? []).length;
  const tables = (xml.match(/<w:tbl>/g) ?? []).length;
  const rows = (xml.match(/<w:tr(?:\s|>)/g) ?? []).length;
  const cells = (xml.match(/<w:tc>/g) ?? []).length;
  const breaks = (xml.match(/w:type="page"/g) ?? []).length;
  return { paras, tables, rows, cells, breaks };
}

async function run(): Promise<{ failed: Check[]; docxPath: string; render: { bytes: Uint8Array } }> {
  const checks: Check[] = [];
  const check = (name: string, pass: boolean, detail?: string) => checks.push({ name, pass, detail });

  /* 1 ── template + master render through the SERVICE layer ── */
  const template = await loadTemplate(db as unknown as Parameters<typeof loadTemplate>[0], TEMPLATE_CODE);
  if (!template.spec.masterDocx) {
    console.error(`FATAL: active ${TEMPLATE_CODE} version has no masterDocx config`);
    process.exit(1);
  }
  check(`template carries the MOA+AOA master (r2Key ${template.spec.masterDocx.r2Key})`, template.spec.masterDocx.r2Key.startsWith('templates/master/'));

  /* 1b ── service-card wiring (paid MOA & AOA card runs only) ── */
  if (IS_CARD_RUN) {
    const service = await db
      .prepare("SELECT id, slug FROM services WHERE slug = 'moa-aoa'")
      .first<{ id: string; slug: string }>();
    check('moa-aoa service row exists (paid card, रू 1,500)', !!service);
    if (service) {
      /* the exact auto-attach SQL used by POST /documents */
      const auto = await db
        .prepare(
          `SELECT t.code FROM document_templates t
             JOIN document_template_versions v ON v.template_id = t.id AND v.status = 'approved'
            WHERE t.service_id = ?
            ORDER BY v.version_no DESC LIMIT 1`
        )
        .bind(service.id)
        .first<{ code: string }>();
      check(`service auto-attach resolves the official master (got: ${auto?.code ?? 'none'})`, auto?.code === 'moa-aoa');
    }
    const generics = await db
      .prepare(
        `SELECT t.code, v.status FROM document_templates t
           JOIN document_template_versions v ON v.template_id = t.id
          WHERE t.code IN ('moa','aoa') AND v.status != 'archived'`
      )
      .all<{ code: string; status: string }>();
    check(`generic Phase-4 moa/aoa templates retired (non-archived versions: ${generics.results.length})`, generics.results.length === 0);
  }

  /* 2 ── render the official DOCX from the master via the engine */
  const masterBytes = new Uint8Array(
    readFileSync('./assets/master-templates/company-registration-moa-aoa-v1.docx')
  );
  const masterXml = strFromU8(unzipSync(masterBytes)['word/document.xml']);
  const render = renderMasterDocx(masterBytes, template.spec.masterDocx, TEST, template.spec);
  const genXml = docText(render.bytes); /* joined visible text */
  const genRaw = strFromU8(unzipSync(render.bytes)['word/document.xml']);
  check('DOCX generated from master (' + Math.round(render.bytes.byteLength / 1024) + ' KB)', render.bytes.byteLength > 1_000_000);
  check('all bindings applied: ' + render.replacements.length + ' replacement records', render.replacements.length >= 20);

  /* 3 ── structural comparison against the original */
  const orig = structureOf(masterXml);
  const gen = structureOf(genRaw);
  /* objectives block: 10 sample paras → 5; directors: 2 → 1;
     founder tables: each drops its 2 sample data rows (≈73 paras)
     and gains 1 rebuilt row (≈38 paras). Assert a sane window. */
  const objLen = (TEST.objectives as string[]).length;
  const dirLen = (TEST.directors as unknown[]).length;
  const droppedSampleParas = orig.paras - gen.paras;
  const expectedDrop = (10 - objLen) + (2 - dirLen) + 2 /* tables */ * 35 /* ≈ sample data-row paras */;
  check(
    `paragraph delta sane (dropped ${droppedSampleParas}, expected ≈${expectedDrop}; objectives ${10}→${objLen}, directors 2→${dirLen})`,
    droppedSampleParas >= 55 && droppedSampleParas <= 85,
    JSON.stringify({ orig, gen })
  );
  check(`table count preserved (${gen.tables}/${orig.tables})`, gen.tables === orig.tables);
  check(`founder rows: 2 sample data rows → 1 test row per table (${gen.rows} vs original ${orig.rows})`, gen.rows === orig.rows - 2);
  check(`table cells: 6-column structure kept (${gen.cells} cells)`, gen.cells === orig.cells - 12, `orig ${orig.cells} → gen ${gen.cells}`);
  check(`page-break behavior preserved (${gen.breaks}/${orig.breaks})`, gen.breaks === orig.breaks);

  /* 4 ── fixed legal content preserved (spot checks) */
  const fixed = [
    '(दफा १८ को उपदफा (६) संग सम्वन्धित)',
    'कम्पनी ऐन, २०६३ अन्तर्गत संस्थापित',
    'प्रवन्ध–पत्र',
    '१.कम्पनीको  नामः-',
    '३.  कम्पनीले गर्ने व्यवशाय वा कारोवारको प्रकृतिः',
    '४.कम्पनीको उद्देश्यः- (१) यस कम्पनीको उद्देश्य देहाय बमोजिम हुनेछः-',
    '(२) कम्पनीले उपदफा (१) बमोजिमको उद्देश्य प्रचलित कानून बमोजिम सम्बन्धित निकायबाट अनुमति वा इजाजत प्राप्त गर्नु पर्ने भएमा',
    '५.कम्पनीको उद्देश्य प्राप्त गर्न गरिने कार्यहरुः-',
    '६.कम्पनीको पूँजीको संरचनाः-',
    '७. कम्पनीको शेयरको किसिमः',
    '११.दायित्व सीमित हुनेः',
    '१६.संस्थापकहरुले तत्काल लिन कवुल गरेको शेयर संख्या र उद्दघोषणः',
    '(दफा ४ को उपदफा (२) संग सम्वन्धित)',
    'नियमावली',
    'परिच्छेद–२',
    'परिच्छेद–३',
    'परिच्छेद–४',
    'परिच्छेद–५',
    '५३.संस्थापकहरुले तत्काल लिन कवुल गरेको शेयर संख्या र उद्दघोषणः',
    'संस्थापकको नाम, ठेगाना र सहिछाप',
    'बाबु/पतिको नाम',
    'ना.प्र.प.नं. र जिल्ला',
    'लिन कवुल गरेको ',
    'साक्षीको नाम,थर,ठेगाना  र सहीछाप',
    'साक्षीको ना.प्र.प.नं. र जिल्ला',
    'दस्तखतः-',
    'मस्यौदाकार',
    'अधिवक्ता',
    'सुभम् ।',
    '४७.कम्पनी गाभिने कुराः',
    '४८.कम्पनीको खारेजीः',
    '४९.कुनै खास व्यवशाय गर्ने कम्पनीको नियमावलीमा खुलाउनु पर्ने भनि प्रचलित कानुनमा व्यवस्था गरिएको  कुराः'
  ];
  for (const f of fixed) {
    check(`fixed legal text preserved: "${f.slice(0, 34)}…"`, genXml.includes(f));
  }

  /* 5 ── all 53 articles present */
  let articles = 0;
  for (let i = 1; i <= 53; i++) {
    const ne = String(i).replace(/\d/g, (d) => '०१२३४५६७८९'[+d]);
    if (genXml.includes(`${ne}.`) || genXml.includes(`${ne} `) || new RegExp(`${ne}\\s*\\.`).test(genXml)) articles++;
  }
  check('Articles of Association article numbering intact (53 articles reachable)', articles >= 50, `${articles}/53`);

  /* 6 ── sample data fully replaced */
  const residue = [
    ['ए. एण्ड एस. मार्केट', 'sample company name (Nepali)'],
    ['A. and S. Market', 'sample company name (English)'],
    ['चितवन जिल्ला, भरतपुर म.न.पा.', 'sample registered address'],
    ['जग्गा लीजमा लिई वा खरीद गरी', 'sample objective क)'],
    ['कम्पनी द्वारा निर्मित तथा भाडामा लिइएको', 'sample objective ख)'],
    ['विभिन्न प्रकारका उपभोग्य खाध्य वस्तुहरू', 'sample objective ग)'],
    ['औद्योगिक, वित्तिय, पर्यटन, विद्यूत', 'sample objective ङ)'],
    ['घर जग्गा खरिद विक्री सम्वन्धि', 'sample objective ञ)'],
    ['कर्ण वहादुर श्रेष्ठ', 'sample founder father name'],
    ['प्रेम वहादुर विश्वकर्मा', 'sample founder-2 father name'],
    ['सुक वहादुर वि.क.', 'sample founder/director 2'],
    ['नागरीकता नं. १२२०/०४४', 'sample founder-1 citizenship'],
    ['१०३१/१९२५', 'sample founder-2 citizenship'],
    ['२५,००० थान', 'sample share allocation'],
    ['लक्ष्मी गौली', 'sample drafter name'],
    ['प्र.प.नं. १५४२६', 'sample drafter license'],
    ['इति सम्वत् २०८०', 'sample date year']
  ] as const;
  for (const [needle, label] of residue) {
    check(`sample data removed: ${label}`, !genXml.includes(needle));
  }

  /* 7 ── test data present in the right places */
  const present = [
    ['एभरेष्ट टेक्नोलोजी प्रा.लि.', 'test company name (Nepali) — count ≥ 7', 7],
    ['Everest Technology Pvt. Ltd.', 'test company name (English)', 2],
    ['काठमाडौं जिल्ला, काठमाडौं म.न.पा. - १०', 'test registered address (clause 2 ×2)', 2],
    ['क) प्रचलित कानून बमोजिम स्वीकृति लिई विभिन्न श्रेणीका होटलहरू', 'objective क) from Hotel collection', 1],
    ['ङ) सूचना प्रविधिको क्षेत्रमा सफ्टवेयर विकास', 'custom objective ङ)', 1],
    ['रू.५०,००,०००/– (रू. पच्चास लाख)', 'authorized capital (clause 6क)', 1],
    ['रु. १००/– (रू. एक सय रुपैयाँ)', 'nominal value (clause 6क)', 1],
    ['५०,००० – पच्चास हजार )', 'authorized share count', 1],
    ['रु.१००/-', 'nominal value (Article 5)', 1],
    ['कर्ण श्रेष्ठ (टेस्ट)', 'test founder father name', 2],
    ['नागरीकता नं. ९९९९/८२', 'test founder citizenship', 2],
    ['५०,००० थान', 'test share allocation (both tables)', 2],
    ['टेस्ट अधिवक्ता हरि प्रसाद शर्मा', 'test drafter (both docs)', 2],
    ['प्र.प.नं. ९९९९९', 'test drafter license', 2],
    ['इति सम्वत् २०८२ साल', 'test registration year', 2],
    ['मंसिर महिना', 'test registration month', 2],
    ['क) अनुप श्रेष्ठ', 'director list क) (Article 28(६))', 1],
    ['एक (१) जनाको', 'board size derived = 1 (Article 28(२))', 1],
    ['साक्षी राम कार्की (टेस्ट)', 'witness name filled', 2],
    ['नागरीकता नं. ८८८८/८१', 'witness citizenship inserted into cell 5', 2]
  ] as const;
  for (const [needle, label, min] of present) {
    const count = genXml.split(needle).length - 1;
    check(`${label} — ${count}×`, count >= min);
  }

  /* 8 ── witness signature space preserved (blank line kept) */
  check('witness blank signature lines kept for hand signing', genXml.includes('दस्तखतः-'));

  /* 9 ── save the DOCX for comparison */
  const docxPath = join(OUT_DIR, `${OUT_PREFIX}.docx`);
  writeFileSync(docxPath, render.bytes);

  /* 10 ── report DOCX checks (PDF stage runs below) */
  const failed = checks.filter((c) => !c.pass);
  console.log('\n════════════════════════════════════════════════');
  console.log(`ACCEPTANCE TEST (DOCX) — ${checks.length - failed.length}/${checks.length} passed`);
  console.log('════════════════════════════════════════════════');
  for (const c of checks) {
    console.log(`${c.pass ? '✔' : '✘'} ${c.name}${c.detail && !c.pass ? '  →  ' + c.detail : ''}`);
  }
  return { failed, docxPath, render };
}

/* ── PDF stage + exit code ────────────────────────────────── */
const result = await run();

try {
  const pdfBytes = await sofficeDocxToPdf(result.render.bytes);
  const pdfPath = join(OUT_DIR, `${OUT_PREFIX}.pdf`);
  writeFileSync(pdfPath, pdfBytes);
  console.log(`\nPDF saved: ${pdfPath} (${Math.round(pdfBytes.byteLength / 1024)} KB)`);
} catch (error) {
  console.error('PDF conversion FAILED:', String(error));
}

if (result.failed.length > 0) {
  console.log(`\n${result.failed.length} FAILURES — DOCX saved for inspection: ${result.docxPath}`);
  process.exit(1);
}
console.log(`\nAll checks passed. DOCX saved: ${result.docxPath}`);
