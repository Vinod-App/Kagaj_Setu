/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — प्रा.लि. कम्पनी दर्ता निवेदन master seed.

   Publishes the ORIGINAL "application.docx" (the official OCR
   Private Limited Company Registration application) as its own
   SERVICE + TEMPLATE pair so the card appears on the public
   portal's All Services and the visitor dashboard:

     • Service  : "Application for New Company Registration"
                  (slug company-registration-application, free,
                  category company, office OCR / CAMIS)
     • Template : company-registration-application (code) with an
                  approved v1 whose masterDocx config drives the
                  run-aware OOXML engine.

   Dynamic values replaced on the original file (everything else —
   the श्रीमान् रजिष्ट्रारज्यू block, विषयः, the full legal
   paragraph, ............................  signature sample, तपसिल
   list, निवेदक / दस्तखत lines, fonts, margins, alignment — is
   preserved byte-for-byte):

     मितिः- २०८०।२।२५      → application_date   (bsDateDanda)
     ए. एण्ड एस. मार्केट     → company_name      (stripPratiliSuffix)
     लक्ष्मी गौली            → authorized_person (stripAdvocatePrefix)
     क) अनुप श्रेष्          → founders          (founderList क) ख) ग) …)

   Idempotent: when the active version already carries this exact
   master (same sha-256 + R2 key) nothing new is published; the
   service + template rows are INSERT OR IGNORE; the R2 copies are
   self-healed on every run.
   ═══════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { D1Database, R2Bucket } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import {
  templateSpecSchema,
  type TemplateSpec,
  type MasterBindingInput,
  masterBindingSchema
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
import { bi } from '../lib/engine/types';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'company-registration-application';
const TEMPLATE_CODE = 'company-registration-application';
const MASTER_VERSION = '1.0';
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface ApplicationSeedReport {
  published: boolean;
  serviceCreated: boolean;
  template: string;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (exact literal text from application.docx)
   ═══════════════════════════════════════════════════════════════ */
const MASTER_BINDINGS: MasterBindingInput[] = [
  /* Section A — मितिः- २०८०।२।२५ (right-aligned, Baloo bold):
     only the BS date digits are replaced, keeping the original
     "मितिः- " prefix run untouched. */
  { token: 'DATE', find: '२०८०।२।२५', fromField: 'application_date', valueTransform: 'bsDateDanda', repeatMode: 'none' },
  /* Section D — the bold company-name run inside the main paragraph.
     The fixed " प्रा.लि नामको प्राइभेट कम्पनी…" text follows it, so a
     trailing प्रा.लि. suffix on the value is stripped. */
  { token: 'COMPANY_NAME', find: 'ए. एण्ड एस. मार्केट', fromField: 'company_name', valueTransform: 'stripPratiliSuffix', repeatMode: 'none' },
  /* Section D — the bold authorized-person run. The fixed word
     "अधिवक्ता" precedes it in the original text, so the value's own
     अधिवक्ता prefix is stripped to avoid printing it twice. */
  { token: 'AUTHORIZED_PERSON', find: 'लक्ष्मी गौली', fromField: 'authorized_person', valueTransform: 'stripAdvocatePrefix', repeatMode: 'none' },
  /* Section H — क) अनुप श्रेष् (bold Baloo applicant line at the
     signature block): the paragraph repeats once per founder with
     क) ख) ग) … prefixes, keeping the original indentation. */
  { token: 'FOUNDERS', find: 'क) अनुप श्रेष्', fromField: 'founders', valueTransform: 'none', repeatMode: 'founderList', founderNameColumn: 'name_ne' }
];
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD (public portal All Services + dashboard)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'company',
  icon: 'file-text',
  title: bi('Application for New Company Registration', 'प्रा.लि. कम्पनी दर्ता निवेदन'),
  desc: bi(
    'The official OCR registration application (निवेदन) rendered from the original government Word file — company name, founders, authorized advocate and date print on the exact original layout, ready to sign and file.',
    'कम्पनी रजिष्ट्रारको मूल वर्ड फाइलबाटै तयार हुने आधिकारिक दर्ता निवेदन — कम्पनीको नाम, संस्थापकहरू, अख्तियारवाला अधिवक्ता र मिति सरकारको मूल ढाँचामै छापिन्छन्, हस्ताक्षर गरी पेश गर्न तत्पर।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 4,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'File the official Private Limited company registration application at the Office of the Company Registrar under Companies Act 2063, Section 4(1).',
    'कम्पनी ऐन २०६३ को दफा ४(१) बमोजिम कम्पनी रजिष्ट्रारको कार्यालयमा दिइने आधिकारिक प्रा.लि. कम्पनी दर्ता निवेदन।'
  ),
  eligibility: bi(
    'Nepali citizens founding a private limited company (single or multiple owners) — no outstanding government dues and not blacklisted by any bank or financial institution.',
    'प्रा.लि. कम्पनी संस्थापन गर्ने नेपाली नागरिक (एकल वा बहु स्वामित्व) — सरकारी वक्यौता नभएको र कुनै बैंक/वित्तीय संस्थाको कालो सूचीमा नपरेको।'
  ),
  requirements: [
    bi('Memorandum & Articles of Association, 2/2 copies', 'प्रवन्धपत्र तथा नियमावली २/२ प्रति'),
    bi('Citizenship certificate copy of every founder', 'प्रत्येक संस्थापकको नागरिकताको प्रमाणपत्रको प्रतिलिपि'),
    bi('Consent letter (मञ्जुरनामा) original, 1 copy', 'मञ्जुरनामा सक्कल १ प्रति'),
    bi('Authorized person’s signature sample', 'अख्तियारवालाको दस्तखत नमुना')
  ],
  attachments: [
    bi('Citizenship certificate copies of all founders', 'सबै संस्थापकको नागरिकताको प्रतिलिपि'),
    bi('Signed MOA & AOA (2/2 copies)', 'हस्ताक्षरित प्रवन्धपत्र तथा नियमावली (२/२ प्रति)'),
    bi('Original consent letter (मञ्जुरनामा)', 'मञ्जुरनामा सक्कल'),
    bi('Advocate’s authorization letter', 'अधिवक्ताको अख्तियारी पत्र')
  ],
  steps: [
    bi('Fill the company, founders and authorized advocate details', 'कम्पनी, संस्थापक र अख्तियारवाला अधिवक्ताको विवरण भर्नुहोस्'),
    bi('Watch the live preview render on the official form', 'मूल सरकारी ढाँचामै प्रत्यक्ष पूर्वावलोकन हेर्नुहोस्'),
    bi('Download PDF/DOCX and sign with the authorized advocate', 'PDF/DOCX डाउनलोड गरी अख्तियारवालासँग हस्ताक्षर गर्नुहोस्'),
    bi('File at the Company Registrar’s office, Tripureshwor', 'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Where is this application filed?', 'यो निवेदन कहाँ पेश गर्ने?'),
      a: bi(
        'At the Office of the Company Registrar, Tripureshwor, Kathmandu (or the applicable provincial office) — the letter is already addressed to it.',
        'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर, काठमाडौं (वा सम्बन्धित प्रादेशिक कार्यालय) — निवेदन त्यही कार्यालयमा मात्र सम्बोधित छ।'
      )
    },
    {
      q: bi('Can multiple founders sign one application?', 'एउटै निवेदनमा धेरै संस्थापकले हस्ताक्षर गर्न मिल्छ?'),
      a: bi(
        'Yes — add every founder in the wizard and each prints arranged क) ख) ग) … at the signature block, exactly like the official form.',
        'मिल्छ — विजार्डमा सबै संस्थापक थप्नुहोस्; सबैको नाम आधिकारिक ढाँचाझैँ क) ख) ग) क्रममा हस्ताक्षर खण्डमा छापिन्छ।'
      )
    }
  ],
  related: JSON.stringify(['company-registration', 'director-change'])
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */
function buildApplicationSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'application',
    language: 'ne',
    sections: [
      { id: 'party', title: { en: 'Applicant & proposed company', ne: 'निवेदक तथा प्रस्तावित कम्पनी' }, step: 1 },
      { id: 'founders', title: { en: 'Founders / applicants', ne: 'संस्थापक / निवेदकहरू' }, step: 2 },
      { id: 'sign', title: { en: 'Authorized person & date', ne: 'अख्तियारवाला तथा मिति' }, step: 3 }
    ],
    fields: [
      /* company vault selector — drives autofill, prints nothing */
      {
        key: 'company', label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' }, type: 'company',
        required: false, section: 'party', step: 1, colSpan: 3
      },
      {
        key: 'company_name', label: { en: 'Proposed company name (Nepali)', ne: 'प्रस्तावित कम्पनीको नाम (नेपाली)' },
        type: 'text', required: true, section: 'party', step: 1, colSpan: 2,
        placeholder: { ne: 'एभरेष्ट टेक्नोलोजी प्रा.लि.', en: 'एभरेष्ट टेक्नोलोजी प्रा.लि.' },
        help: {
          en: 'Printed bold inside the application paragraph. The form itself carries the “ प्रा.लि नामको” wording — a trailing प्रा.लि. is trimmed automatically.',
          ne: 'निवेदनको मुख्य अनुच्छेदमा बोल्डमा छापिन्छ। ढाँचामा “ प्रा.लि नामको” शब्द पहिले नै भएकाले पछाडिको प्रा.लि. स्वतः हटाइन्छ।'
        }
      },
      {
        key: 'company_type', label: { en: 'Ownership type', ne: 'स्वामित्वको प्रकार' },
        type: 'dropdown', required: true, section: 'party', step: 1, defaultValue: 'single_owner',
        options: [
          { value: 'single_owner', label: { en: 'Single owner (एकल स्वामित्व)', ne: 'एकल स्वामित्व' } },
          { value: 'multiple_owner', label: { en: 'Multiple owners (बहु स्वामित्व)', ne: 'बहु स्वामित्व' } }
        ],
        help: {
          en: 'Recorded with the draft — the printed application format stays the official original either way.',
          ne: 'ड्राफ्टमा अभिलेखित हुन्छ — छापिने निवेदन दुवै अवस्थामा मूल आधिकारिक ढाँचामै हुन्छ।'
        }
      },
      /* founders roster — names print arranged क) ख) ग) … */
      {
        key: 'founders', label: { en: 'Founders / applicants', ne: 'संस्थापक / निवेदकहरू' },
        type: 'repeating_table', required: true, section: 'founders', step: 2, colSpan: 3,
        help: {
          en: 'Every founder prints on the signature block arranged क) ख) ग) … — add or remove rows freely.',
          ne: 'हरेक संस्थापक हस्ताक्षर खण्डमा क) ख) ग) क्रममा छापिन्छ — पंक्ति जथाभावी थप्न/हटाउन मिल्छ।'
        },
        tableColumns: [
          { key: 'name_ne', label: { en: 'Full name (Nepali)', ne: 'पूरा नाम (नेपाली)' }, type: 'text', required: true },
          { key: 'name_en', label: { en: 'Full name (English)', ne: 'पूरा नाम (अंग्रेजी)' }, type: 'text' },
          { key: 'citizenship_no', label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, type: 'text' },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' },
          { key: 'contact_no', label: { en: 'Contact no.', ne: 'सम्पर्क नं.' }, type: 'text' }
        ]
      },
      {
        key: 'authorized_person', label: { en: 'Authorized person / advocate', ne: 'अख्तियारी प्राप्त व्यक्ति (अधिवक्ता)' },
        type: 'text', required: true, section: 'sign', step: 3, colSpan: 2,
        placeholder: { ne: 'राम प्रसाद शर्मा', en: 'राम प्रसाद शर्मा' },
        help: {
          en: 'Printed bold after the fixed word “अधिवक्ता” — the prefix is trimmed automatically, enter the name only.',
          ne: 'ढाँचामा “अधिवक्ता” शब्द पहिले नै भएकाले नाम मात्र लेख्नुहोस् — अगाडि “अधिवक्ता” लेखे पनि स्वतः हटाइन्छ।'
        }
      },
      {
        key: 'application_date', label: { en: 'Application date (Bikram Sambat)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'sign', step: 3,
        help: {
          en: 'Printed on the top-right as मितिः- in the original २०८३।०८।०२ danda format.',
          ne: 'माथि दायाँ “मितिः-” सँगै मूल ढाँचाकै २०८३।०८।०२ शैलीमा छापिन्छ।'
        }
      }
    ],
    /* master templates render from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Government of Nepal', ne: 'श्री ५ सरकार' },
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिस्ट्रारको कार्यालय' }
      ]
    },
    numbering: { enabled: true, pattern: 'OCR/{FY}/APP/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'APP' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original Word file of the Office of the Company Registrar.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिष्ट्रारको कार्यालयको मूल वर्ड फाइलबाटै तयार हुन्छ।'
    },
    masterDocx: {
      r2Key: MASTER_KEY,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: MASTER_BINDINGS
    }
  });
}

/* ── helpers ────────────────────────────────────────────────── */

function readApplicationAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/company-registration-v1.docx'),
    join(here, '../../assets/master-templates/company-registration-v1.docx')
  ];
  for (const path of candidates) {
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  return null;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);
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
    if (bytesEqual(current, bytes)) return 'kept';
  }
  await bucket.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType } });
  return 'healed';
}

/** Insert the service card (INSERT OR IGNORE — idempotent). */
async function ensureServiceRow(db: D1Database, now: string): Promise<'created' | 'exists'> {
  const existing = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (existing) return 'exists';

  const categoryId = (
    await db.prepare("SELECT id FROM service_categories WHERE slug = ?").bind(SERVICE.cat).first<{ id: string }>()
  )?.id;
  const officeId = (
    await db.prepare("SELECT id FROM government_offices WHERE short_code = ?").bind(SERVICE.office).first<{ id: string }>()
  )?.id;
  if (!categoryId || !officeId) {
    throw new Error(`application-seed: FK not resolved (category=${SERVICE.cat} office=${SERVICE.office})`);
  }

  /* sort_order 1 — right after the MOA & AOA registration card
     (formerly "Private Limited Company Registration", sort 0). */
  await db
    .prepare(
      `INSERT INTO services
         (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
          processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
          is_active, sort_order, purpose_json, eligibility_json, attachments_json, related_json,
          created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      SERVICE.slug,
      categoryId,
      officeId,
      SERVICE.icon,
      JSON.stringify(SERVICE.title),
      JSON.stringify(SERVICE.desc),
      JSON.stringify(SERVICE.tag),
      SERVICE.free ? 1 : 0,
      SERVICE.price,
      SERVICE.mins,
      SERVICE.docs,
      JSON.stringify(SERVICE.requirements),
      JSON.stringify(SERVICE.steps),
      JSON.stringify(SERVICE.faq),
      SERVICE.docs,
      1,
      1,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      SERVICE.related,
      now,
      now
    )
    .run();
  return 'created';
}

/** Insert the template row (INSERT OR IGNORE — idempotent). */
async function ensureTemplateRow(db: D1Database, serviceId: string, now: string): Promise<string> {
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'application',0,?,?)`
    )
    .bind(
      id,
      serviceId,
      TEMPLATE_CODE,
      JSON.stringify({
        en: 'प्रा.लि. कम्पनी दर्ता निवेदन (Company Registration Application)',
        ne: 'प्रा.लि. कम्पनी दर्ता निवेदन'
      }),
      JSON.stringify({
        en: 'Official OCR application rendered from the original government Word file — company name, founders, authorized person and date print on the exact original layout.',
        ne: 'कम्पनी रजिष्ट्रारको कार्यालयको मूल वर्ड फाइलबाटै तयार हुने आधिकारिक निवेदन — कम्पनीको नाम, संस्थापक, अख्तियारवाला र मिति मूल ढाँचामै छापिन्छन्।'
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═════════════════════════════════════════════════ RUN ═══════ */
export async function runApplicationSeed(db: D1Database, bucket: R2Bucket): Promise<ApplicationSeedReport> {
  const skip = (reason: string, serviceCreated = false): ApplicationSeedReport => ({
    published: false, serviceCreated, template: TEMPLATE_CODE, reason
  });

  /* 1 ── the authoritative master file (application.docx) ────── */
  const masterBytes = readApplicationAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'application-seed: asset file not found', expected: 'assets/master-templates/company-registration-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── validate every binding against the real file BEFORE
         anything is stored ───────────────────────────────────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const missing = validateMasterBindings(masterXml, PARSED_BINDINGS);
  if (missing.length > 0) {
    logLine('warn', { message: 'application-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the service card + template row ────────────────────── */
  const now = new Date().toISOString();
  const serviceState = await ensureServiceRow(db, now);
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('service row missing after insert', serviceState === 'created');
  const templateId = await ensureTemplateRow(db, service.id, now);

  /* 4 ── idempotency: this exact master already published? ──── */
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(templateId)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;
  if (active?.body_template_json) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string } };
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256) {
        /* still self-heal the bucket copies before skipping */
        await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);
        return {
          published: false,
          serviceCreated: serviceState === 'created',
          template: TEMPLATE_CODE,
          version: active.version_no,
          masterR2Key: MASTER_KEY,
          sha256,
          reason: 'already published'
        };
      }
    } catch {
      /* unparsable spec → publish a fresh version below */
    }
  }

  /* 5 ── self-healing bucket copies ─────────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  /* reference PDF rendered from the very same file (fidelity proof) */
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
        logLine('warn', { message: 'application-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── publish the approved version carrying the master spec ─ */
  const spec = buildApplicationSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(templateId)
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
        templateId,
        nextVersionNo,
        `Official master DOCX v${MASTER_VERSION} — प्रा.लि. कम्पनी दर्ता निवेदन (application.docx original): run-aware replacement of application date, company name, authorized advocate and the repeatable क) ख) ग) founders signature block`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
           SET current_version_no = ?, is_active = 1, updated_at = ?
         WHERE id = ?`
      )
      .bind(nextVersionNo, now, templateId)
  ]);

  logLine('info', {
    message: 'application-seed: published',
    template: TEMPLATE_CODE,
    service: SERVICE_SLUG,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    serviceCreated: serviceState === 'created',
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256
  };
}
