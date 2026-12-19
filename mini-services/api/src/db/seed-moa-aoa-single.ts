/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — SINGLE-COMPANY प्रवन्धपत्र (MOA) + नियमावली (AOA) +
   दर्ता निवेदन (registration application) master seed.

   Publishes the uploaded "Anshu Mart_Single.docx" (एकल शेयरधनी /
   single-shareholder variant — MOA दफा १–१५ + AOA परिच्छेद १–५ नियम
   १–२१ + the final company-registration application letter) as its
   OWN template attached to the SAME free company-registration
   service:

     1. Read assets/master-templates/company-registration-moa-aoa-
        single-v1.docx (the authoritative upload copy, byte-frozen).
     2. Validate EVERY binding's literal text against the real
        document.xml BEFORE storing anything.
     3. Self-heal the R2 copies — master.docx + reference PDF.
     4. Publish an approved template version whose FORM IS
        BYTE-IDENTICAL to the multi-company Parties Details form
        (buildMoaAoaSpec is reused verbatim — only the masterDocx
        bindings differ), so the visitor sees the exact same form
        and only the underlying official Word file changes.
     5. The wizard picks this template when the Company-setup
        dashboard choice is "एकल कम्पनी" (entity_mode = single).

   Differences from the multi-company master, all reflected in the
   bindings below:
     • the single-founder tables carry FILLED sample witness cells
       (प्रकाश पराजुली …) — replaced with the visitor's witness when
       provided, otherwise blanked to the bare label (never leaked);
     • no directors / board-size / founder-min-shares / director-
       min-shares / max-shareholders clauses (the AOA states the
       sole shareholder decides everything) — those form fields stay
       on the form but print only in the multi-company master;
     • the MOA and AOA founder tables lay the founder name/address
       out DIFFERENTLY (combined paragraph vs separate paragraphs) —
       handled with cell-scoped cell templates;
     • the registration application (date, applicant name) is bound.
   ═══════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { D1Database, R2Bucket } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import {
  masterBindingSchema,
  type MasterBinding,
  type MasterBindingInput
} from '../lib/engine/types';
import {
  validateMasterBindings,
  readMasterDocumentXml,
  sha256Hex
} from '../lib/engine/master-docx';
import {
  hasDocxPdfRenderer,
  convertDocxToPdf
} from '../lib/engine/docxpdf-registry';
import { buildMoaAoaSpec } from './seed-moa-aoa';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'company-registration';
const TEMPLATE_CODE = 'company-registration-single';
const MASTER_VERSION = '1.0';
/* Form revision for THIS template (marker-guarded republish). */
const FORM_REVISION = 3;
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface SingleMoaAoaSeedReport {
  published: boolean;
  template: string;
  serviceCreated?: boolean;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (exact literal text from Anshu Mart_Single.docx)
   ═══════════════════════════════════════════════════════════════
   Field-map reference (paragraph texts from the sample document):
     MOA  प्रवन्धपत्र
       title (cover)      ए. एण्ड एस. मार्केट प्रा.लि      → company_name_ne (2× — MOA + AOA covers)
       दफा १  name NE     ए. एण्ड एस. मार्केट प्रा.लि.    → company_name_ne (7×)
       दफा १  name EN     A. and S. Market Pvt.Ltd.       → company_name_en (MOA + AOA, same spelling)
       दफा २  address     चितवन जिल्ला, भरतपुर म.न.पा. - १८ → registered_address_ne (MOA + AOA)
       दफा ४  objectives  10 sample objective paragraphs   → objectives (listBlock)
       दफा ६(क) auth      रू.५०,००,०००/– (रू. पच्चास लाख)   → authorized_capital  [FIRST only — also a
                                                                          substring of दफा ६(ख)]
       दफा ६(क) nominal   रु. १००/– (रू. एक सय रुपैयाँ)      → nominal_value
       दफा ६(क) shares    ५०,००० – पचास लाख )             → authorized_shares
       दफा ६(ख) issued    रू.५०,००,०००/– (रू. पच्चास लाख)रुपैया → issued_capital
       दफा ६(ग) paid      रू. ५०,००,०००/– (रू पच्चास लाख )   → paid_up_capital
       founder table (6 columns × 1 sample row)            → shareholders (tableRows, cell-scoped)
       मस्यौदाकार      लक्ष्मी गौली (3×)                   → drafted_by_name
       प्र.प.नं.        १५४२६ (2×)                          → drafted_by_license
       इति line        २०८० साल … (2×)                      → registration_date
     AOA  नियमावली
       नियम ५ nominal   रु १००/– (एक सय)                   → nominal_value
       second founder table (name/address in SEPARATE paragraphs)
     Application  दर्ता निवेदन
       मितिः- २०८०।१०।१८                                 → registration_date (bsDateDanda)
       नामः सुरेन्द्र धिताल (एकल संचालक signature)        → sole_founder_name
   ═══════════════════════════════════════════════════════════════ */
const BINDINGS: MasterBindingInput[] = [
  /* company identity — Nepali name WITH the trailing dot, every
     occurrence (clause 1, definitions, declarations, application).
     MUST run before the no-dot title binding below. */
  {
    token: 'COMPANY_NAME_NE',
    find: 'ए. एण्ड एस. मार्केट प्रा.लि.',
    fromField: 'company_name_ne',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* cover-page titles (MOA + AOA) carry the name without the dot */
  {
    token: 'COMPANY_NAME_NE_TITLE',
    find: 'ए. एण्ड एस. मार्केट प्रा.लि',
    fromField: 'company_name_ne',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* English name — MOA दफा १ and AOA दफा १ share the spelling */
  {
    token: 'COMPANY_NAME_EN',
    find: 'A. and S. Market Pvt.Ltd.',
    fromField: 'company_name_en',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* registered office — MOA दफा २ + AOA दफा २ */
  {
    token: 'REGISTERED_ADDRESS',
    find: 'चितवन जिल्ला, भरतपुर म.न.पा. - १८',
    fromField: 'registered_address_ne',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* दफा ५ — company objectives: replace the whole sample block
     (identical sample paragraphs to the multi-company master) */
  {
    token: 'OBJECTIVES',
    find: 'जग्गा लीजमा लिई वा खरीद गरी आधुनिक सुविधा सम्पन्न कमर्सियल अपार्टमेण्ट',
    fromField: 'objectives',
    repeatMode: 'listBlock',
    blockFind: [
      'जग्गा लीजमा लिई वा खरीद गरी आधुनिक सुविधा सम्पन्न कमर्सियल अपार्टमेण्ट',
      'कम्पनी द्वारा निर्मित तथा भाडामा लिइएको सुविधायूक्त भवनका कवलहरूमा',
      'विभिन्न प्रकारका उपभोग्य खाध्य वस्तुहरू खरिद गरि',
      'प्रचलित कानूनको अधिनमा रही व्यापारिक कारोवारको वढवा',
      'औद्योगिक, वित्तिय, पर्यटन, विद्यूत',
      'विदेशी लगानी प्रविधि तथा व्यवस्थापनमा स्थापना हुने',
      'नेपालमा स्थापित अन्य औद्योगिक, वित्तिय फर्म',
      'नेपाल सरकार, नेपाल  राष्ट्रवैंक र वित्तिय संस्था',
      'विभिन्न किसिमका खाद्य तथा पेय पदार्थ सामाग्री',
      'घर जग्गा खरिद विक्री सम्वन्धि कार्यहरु गर्ने'
    ]
  },
  /* दफा ६(क) — authorized capital. occurrences FIRST: the same
     spelling is a substring of दफा ६(ख), so only the (क) paragraph
     (which comes first in the document) is replaced here. */
  {
    token: 'AUTHORIZED_CAPITAL',
    find: 'रू.५०,००,०००/– (रू. पच्चास लाख)',
    fromField: 'authorized_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू.{value}/– (रू. {value|words})'
  },
  {
    token: 'NOMINAL_VALUE_FULL',
    find: 'रु. १००/– (रू. एक सय रुपैयाँ)',
    fromField: 'nominal_value',
    valueTransform: 'nepaliGroup',
    template: 'रु. {value}/– (रू. {value|words} रुपैयाँ)'
  },
  {
    token: 'AUTHORIZED_SHARES',
    find: '५०,००० – पचास लाख )',
    fromField: 'authorized_shares',
    valueTransform: 'nepaliGroup',
    template: '{value} – {value|words} )'
  },
  /* दफा ६(ख) — issued capital (spelled without a space before रुपैया) */
  {
    token: 'ISSUED_CAPITAL',
    find: 'रू.५०,००,०००/– (रू. पच्चास लाख)रुपैया',
    fromField: 'issued_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू.{value}/– (रू. {value|words})रुपैया'
  },
  /* दफा ६(ग) — paid-up capital agreed by the founder */
  {
    token: 'PAID_UP_CAPITAL',
    find: 'रू. ५०,००,०००/– (रू पच्चास लाख )',
    fromField: 'paid_up_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू. {value}/– (रू {value|words} )'
  },
  /* AOA नियम ५ — nominal value (compact spelling रु १००/– (एक सय)) */
  {
    token: 'NOMINAL_VALUE_AOA',
    find: 'रु १००/– (एक सय)',
    fromField: 'nominal_value',
    valueTransform: 'nepaliGroup',
    template: 'रु {value}/– ({value|words})'
  },
  /* founder/shareholder tables — MOA दफा १५ + AOA नियम २१.
     The TWO tables lay the founder name and address out differently:
       MOA  cell 0 ¶3 = "१. नामः– सुरेन्द्र धिताल ठेगानाः- नवलपरासी …" (one paragraph)
       AOA  cell 0 ¶3 = "१. नामः– सुरेन्द्र धिताल" + ¶4 = "ठेगानाः- नवलपरासी …"
     → cell-scoped templates: the MOA variant runs first (longest
     find), the AOA variants match only where the MOA one did not.
     Witness cells are FILLED with sample data in this master —
     emptyTemplate blanks them to the bare label (sample data never
     leaks) while provided witnesses print in place. */
  {
    token: 'FOUNDER_TABLE',
    find: '१. नामः– सुरेन्द्र धिताल',
    fromField: 'shareholders',
    repeatMode: 'tableRows',
    tableHeaderFind: 'संस्थापकको नाम, ठेगाना र सहिछाप',
    sampleRowFind: '१. नामः– सुरेन्द्र धिताल',
    cellTemplates: [
      /* MOA table — name + address combined in one paragraph (must run FIRST) */
      {
        cell: 0,
        find: '१. नामः– सुरेन्द्र धिताल ठेगानाः- नवलपरासी (सुस्ता पूर्व)  जिल्ला देवचुली  न.पा.,वडा नं. १५',
        template: '{i}. नामः– {name_ne} ठेगानाः- {address}'
      },
      /* AOA table — name and address in separate paragraphs */
      { cell: 0, find: '१. नामः– सुरेन्द्र धिताल', template: '{i}. नामः– {name_ne}' },
      { cell: 0, find: 'ठेगानाः- नवलपरासी (सुस्ता पूर्व)  जिल्ला देवचुली  न.पा.,वडा नं. १५', template: 'ठेगानाः- {address}' },
      /* father/husband cell */
      { cell: 1, find: 'गणेश प्रसाद धिताल', template: '{father_husband_name}' },
      /* citizenship cell — number (¶ " ५७५") and district (¶ "नवलपरासी");
         |digits prints the visitor's number in the document's own
         Nepali-digit style */
      { cell: 2, find: '५७५', template: '{citizenship_no|digits}' },
      { cell: 2, find: 'नवलपरासी', template: '{citizenship_district}' },
      /* subscribed shares cell */
      { cell: 3, find: '२५,००० थान', template: '{shares_subscribed|group} थान' },
      /* witness name/address cell — sample FILLED; blank to the label when absent */
      { cell: 4, find: 'नामः- प्रकाश पराजुली', template: 'नामः- {witness_name} {witness_surname}', optional: true, emptyTemplate: 'नामः- ' },
      { cell: 4, find: 'ठेगानाः-  स्याङ्गजा जिल्ला, सिमिकोट- ९', template: 'ठेगानाः- {witness_address}', optional: true, emptyTemplate: 'ठेगानाः- ' },
      /* witness citizenship cell — sample FILLED; blank to the label when absent */
      { cell: 5, find: 'ना.प्र.नं. ४२-०२-७३-०५३८४ स्याङ्गजा', template: 'ना.प्र.नं. {witness_citizenship_no|digits} {witness_district}', optional: true, emptyTemplate: 'ना.प्र.नं. ' }
    ],
    sumSharesField: 'paid_up_shares',
    sharesColumn: 'shares_subscribed'
  },
  /* मस्यौदाकार — drafter (advocate) name, MOA + AOA + application */
  {
    token: 'DRAFTED_BY',
    find: 'लक्ष्मी गौली',
    fromField: 'drafted_by_name',
    valueTransform: 'stripAdvocatePrefix',
    occurrences: 'all'
  },
  {
    token: 'DRAFTED_BY_LICENSE',
    find: 'प्र.प.नं. १५४२६',
    fromField: 'drafted_by_license',
    valueTransform: 'nepaliDigits',
    template: 'प्र.प.नं. {value}',
    occurrences: 'all'
  },
  /* इति … सुभम् । — registration date line, MOA + AOA */
  {
    token: 'REGISTRATION_DATE',
    find: 'इति सम्वत् २०८० साल ………….महिना …… गते ……….. रोज  सुभम् ।',
    fromField: 'registration_date',
    valueTransform: 'none',
    template: 'इति सम्वत् {value|bsYear} साल {value|bsMonthName} महिना {value|bsDay} गते {value|roj} रोज सुभम् ।',
    occurrences: 'all'
  },
  /* registration application — मितिः- line (BS danda date) */
  {
    token: 'APPLICATION_DATE',
    find: '२०८०।१०।१८',
    fromField: 'registration_date',
    valueTransform: 'bsDateDanda',
    template: '{value}'
  },
  /* registration application — applicant signature (एकल संचालक) */
  {
    token: 'APPLICANT_NAME',
    find: 'नामः सुरेन्द्र धिताल',
    fromField: 'sole_founder_name',
    valueTransform: 'none',
    template: 'नामः {value}',
    occurrences: 'all'
  }
];

/* ── helpers ────────────────────────────────────────────────── */

/** The parsed single-company master bindings. */
export const SINGLE_MOA_AOA_BINDINGS: MasterBinding[] = masterBindingSchema.array().parse(BINDINGS);

export function readSingleMoaAoaAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/company-registration-moa-aoa-single-v1.docx'),
    join(here, '../../assets/master-templates/company-registration-moa-aoa-single-v1.docx')
  ];
  for (const path of candidates) {
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  return null;
}

async function ensureBucketObject(
  bucket: R2Bucket,
  key: string,
  bytes: Uint8Array,
  contentType: string
): Promise<'kept' | 'healed'> {
  const existing = await bucket.get(key);
  if (existing) {
    const current = new Uint8Array(await new Response(existing.body).arrayBuffer());
    if (current.byteLength === bytes.byteLength && current.every((v, i) => v === bytes[i])) return 'kept';
  }
  await bucket.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType } });
  return 'healed';
}

/** Insert the template row for the company-registration service
 *  (idempotent) — the SAME service card as the multi template; the
 *  wizard selects between them by the entity_mode dashboard choice. */
async function ensureTemplateRow(db: D1Database, now: string): Promise<{ status: 'created' | 'exists'; serviceId: string | null }> {
  const service = await db
    .prepare('SELECT id FROM services WHERE slug = ?')
    .bind(SERVICE_SLUG)
    .first<{ id: string }>();
  if (!service) return { status: 'exists', serviceId: null };

  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (existing) return { status: 'exists', serviceId: service.id };

  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'moa',0,?,?)`
    )
    .bind(
      uuid(),
      service.id,
      TEMPLATE_CODE,
      JSON.stringify({
        en: 'Single Company Registration — MOA & AOA + Application (एकल कम्पनी)',
        ne: 'एकल कम्पनी दर्ता — प्रवन्धपत्र, नियमावली र दर्ता निवेदन'
      }),
      JSON.stringify({
        en: 'The single-shareholder company package rendered from the original Word file — Memorandum (Clauses 1–15), Articles (Chapters 1–5) and the company-registration application, with the sole founder and witness printed in the original six-column tables.',
        ne: 'एकल शेयरधनी कम्पनीको पूरा प्याकेज मूल वर्ड फाइलबाटै — प्रवन्धपत्र (दफा १–१५), नियमावली (परिच्छेद १–५) र दर्ता निवेदन, एकल संस्थापक र साक्षी मूल छ-कोटि तालिकामै छापिन्छन्।'
      }),
      now,
      now
    )
    .run();
  return { status: 'created', serviceId: service.id };
}

/* ═══════════════════════════════════════════════════════════════
   RUN
   ═══════════════════════════════════════════════════════════════ */
export async function runSingleMoaAoaSeed(db: D1Database, bucket: R2Bucket): Promise<SingleMoaAoaSeedReport> {
  const skip = (reason: string): SingleMoaAoaSeedReport => ({ published: false, template: TEMPLATE_CODE, reason });

  /* 1 ── the authoritative master file ──────────────────────── */
  const masterBytes = readSingleMoaAoaAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'single-moa-aoa-seed: asset file not found', expected: 'assets/master-templates/company-registration-moa-aoa-single-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── validate every binding against the real file ───────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const parsedBindings = masterBindingSchema.array().parse(BINDINGS);
  const missing = validateMasterBindings(masterXml, parsedBindings);
  if (missing.length > 0) {
    logLine('warn', { message: 'single-moa-aoa-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── self-healing bucket copies ─────────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    const refObj = await bucket.get(REFERENCE_KEY);
    let intact = false;
    if (refObj) {
      const head = new Uint8Array(await new Response(refObj.body).arrayBuffer());
      intact = head.byteLength > 4 && head[0] === 0x25 && head[1] === 0x50; /* %P */
    }
    if (!intact) {
      try {
        const refBytes = await convertDocxToPdf(masterBytes);
        await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
      } catch (error) {
        logLine('warn', { message: 'single-moa-aoa-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 4 ── template row (attached to the registration service) ── */
  const now = new Date().toISOString();
  const row = await ensureTemplateRow(db, now);
  if (!row.serviceId) {
    return skip('service row not found (slug "company-registration")');
  }
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) {
    return skip('template row could not be created');
  }

  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;

  /* 5 ── idempotency ────────────────────────────────────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.moa_aoa_single.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }
  if (active?.body_template_json && currentFormRev === FORM_REVISION) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string } };
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256) {
        return {
          published: false,
          template: TEMPLATE_CODE,
          version: active.version_no,
          masterR2Key: MASTER_KEY,
          referenceR2Key: referenceKey,
          sha256,
          reason: 'already published'
        };
      }
    } catch {
      /* unparsable spec → publish a fresh version below */
    }
  }

  /* 6 ── publish the NEW approved version ───────────────────── */
  /* buildMoaAoaSpec is reused VERBATIM (same form fields, same
     sections, same validation) — only the masterDocx block differs,
     so the Single Company Parties Details Form stays exactly as it
     is on the multi-company template. */
  const spec = buildMoaAoaSpec(sha256, referenceKey, MASTER_KEY, parsedBindings);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(template.id)
      .first<{ next: number }>()
  )!.next;

  await db.batch([
    db
      .prepare(
        `INSERT INTO document_template_versions
           (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
         VALUES (?,?,?,?,?,'approved',?,?)`
      )
      .bind(
        uuid(),
        template.id,
        nextVersionNo,
        `Single-company master v${MASTER_VERSION} — एकल शेयरधनी प्रवन्धपत्र (दफा १–१५) + नियमावली (परिच्छेद १–५, नियम १–२१) + दर्ता निवेदन from the original Anshu Mart_Single.docx; identical Parties Details form as the multi-company template; sole-founder and witness print in the original six-column tables (witness blanks preserved when not provided)`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
           SET title_json = ?, description_json = ?, current_version_no = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        JSON.stringify({
          en: 'Single Company Registration — MOA & AOA + Application (एकल कम्पनी)',
          ne: 'एकल कम्पनी दर्ता — प्रवन्धपत्र, नियमावली र दर्ता निवेदन'
        }),
        JSON.stringify({
          en: 'The single-shareholder company package rendered from the original Word file — Memorandum (Clauses 1–15), Articles (Chapters 1–5) and the company-registration application, with the sole founder and witness printed in the original six-column tables.',
          ne: 'एकल शेयरधनी कम्पनीको पूरा प्याकेज मूल वर्ड फाइलबाटै — प्रवन्धपत्र (दफा १–१५), नियमावली (परिच्छेद १–५) र दर्ता निवेदन, एकल संस्थापक र साक्षी मूल छ-कोटि तालिकामै छापिन्छन्।'
        }),
        nextVersionNo,
        now,
        template.id
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.moa_aoa_single.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'single-moa-aoa-seed: published',
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    template: TEMPLATE_CODE,
    serviceCreated: row.status === 'created' || undefined,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256
  };
}
