/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Official master-DOCX template publication seed.

   Publishes the ORIGINAL government Word file for the
   "प्रा.लि. कम्पनी दर्ता निवेदन" (company registration application)
   as the company-registration template's active version:

     1. Read assets/master-templates/company-registration-v1.docx
        (the authoritative upload copy, byte-frozen in the repo).
     2. Self-heal the bucket copies — master.docx and the reference
        PDF rendered from that very same file — re-uploading them
        when missing or corrupted.
     3. Attach a masterDocx config (bindings + pinned sha-256) to a
        NEW approved template version whose form collects exactly
        the bound values (date, company name, authorized person,
        founders roster).
     4. Update the template row (title/description/current version).

   Idempotent: when the active version already carries this exact
   master (same sha-256 + R2 key) nothing new is published, though
   the bucket copies are always verified first. Runs AFTER the
   DOCX→PDF renderer is registered so the reference PDF can be
   produced (see index.ts step 2f).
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

/* ── constants ──────────────────────────────────────────────── */
const TEMPLATE_CODE = 'company-registration';
const MASTER_VERSION = '1.0';
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface MasterSeedReport {
  published: boolean;
  template: string;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
}

/* ── the official master-DOCX bindings ──────────────────────── */
const MASTER_BINDINGS: MasterBindingInput[] = [
  { token: 'DATE', find: '२०८०।२।२५', fromField: 'application_date', valueTransform: 'bsDateDanda', repeatMode: 'none' },
  { token: 'COMPANY_NAME', find: 'ए. एण्ड एस. मार्केट', fromField: 'company_name', valueTransform: 'stripPratiliSuffix', repeatMode: 'none' },
  { token: 'AUTHORIZED_PERSON', find: 'लक्ष्मी गौली', fromField: 'authorized_person', valueTransform: 'stripAdvocatePrefix', repeatMode: 'none' },
  { token: 'FOUNDERS', find: 'क) अनुप श्रेष्', fromField: 'founders', valueTransform: 'none', repeatMode: 'founderList', founderNameColumn: 'name_ne' }
];
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/** Locate the authoritative master DOCX asset (cwd of the local
 *  runtime first, then module-relative as a fallback). */
function readMasterAsset(): Uint8Array | null {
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

/** Bytes equal check (both views must be exact-size buffers). */
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);
}

/** Ensure the bucket holds exactly these bytes at the key.
 *  Returns 'kept' when already intact, 'healed' when re-uploaded. */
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

/* ── the master-form spec (collects exactly the bound values) ── */
function buildMasterSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिस्ट्रारको कार्यालय',
    docType: 'application',
    language: 'ne',
    sections: [
      { id: 'party', title: { en: 'Applicant & proposed company', ne: 'निवेदक तथा प्रस्तावित कम्पनी' }, step: 1 },
      { id: 'founders', title: { en: 'Founders', ne: 'संस्थापकहरू' }, step: 2 },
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
        help: {
          en: 'Printed on the letter exactly as entered. Do not repeat the प्रा.लि. suffix — the form carries it.',
          ne: 'यही नाम निवेदनमा छापिन्छ। प्रा.लि. जस्तो प्रत्यय नलेख्नुहोस् — ढाँचामा पहिले नै छ।'
        }
      },
      {
        key: 'company_type', label: { en: 'Company type', ne: 'कम्पनीको प्रकार' },
        type: 'dropdown', required: true, section: 'party', step: 1, defaultValue: 'private',
        options: [
          { value: 'private', label: { en: 'Private Limited', ne: 'प्राइभेट लिमिटेड' } },
          { value: 'public', label: { en: 'Public Limited', ne: 'पब्लिक लिमिटेड' } },
          { value: 'proprietorship', label: { en: 'Sole Proprietorship', ne: 'एकल स्वामित्व' } },
          { value: 'ngo', label: { en: 'Non-Profit (NGO/INO)', ne: 'गैरनाफा (गैसस)' } }
        ]
      },
      /* founders roster — names print arranged क) ख) ग) … */
      {
        key: 'founders', label: { en: 'Founders', ne: 'संस्थापकहरू' },
        type: 'repeating_table', required: true, section: 'founders', step: 2, colSpan: 3,
        tableColumns: [
          { key: 'name_ne', label: { en: 'Full name (Nepali)', ne: 'पूरा नाम (नेपाली)' }, type: 'text', required: true },
          { key: 'name_en', label: { en: 'Full name (English)', ne: 'पूरा नाम (अंग्रेजी)' }, type: 'text' },
          { key: 'citizenship_no', label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, type: 'text' },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' },
          { key: 'phone', label: { en: 'Phone', ne: 'सम्पर्क नं.' }, type: 'text' }
        ]
      },
      {
        key: 'authorized_person', label: { en: 'Authorized person (advocate)', ne: 'अख्तियारवाला (अधिवक्ता)' },
        type: 'text', required: true, section: 'sign', step: 3, colSpan: 2,
        help: {
          en: 'The word अधिवक्ता already appears on the letter — enter only the name.',
          ne: 'निवेदनमा अधिवक्ता शब्द पहिले नै छ — नाम मात्र लेख्नुहोस्।'
        }
      },
      {
        key: 'application_date', label: { en: 'Application date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'sign', step: 3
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
    numbering: { enabled: true, pattern: 'OCR/{FY}/REG/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'REG' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original Word file of the Office of the Company Registrar.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिस्ट्रारको कार्यालयको मूल वर्ड फाइलबाटै तयार हुन्छ।'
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

/* ═════════════════════════ RUN ═════════════════ */
export async function runMasterTemplateSeed(db: D1Database, bucket: R2Bucket): Promise<MasterSeedReport> {
  const skip = (reason: string): MasterSeedReport => ({ published: false, template: TEMPLATE_CODE, reason });

  /* 1 ── the authoritative master file ──────────────────────── */
  const masterBytes = readMasterAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'master-seed: asset file not found', expected: 'assets/master-templates/company-registration-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── validate the bindings against the real file BEFORE anything
         is stored (a changed government file must never silently
         publish wrong documents) ─────────────────────────────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const missing = validateMasterBindings(masterXml, PARSED_BINDINGS);
  if (missing.length > 0) {
    logLine('warn', { message: 'master-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── self-healing bucket copies ─────────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  /* reference PDF rendered from the very same file (fidelity proof) */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    const refObj = await bucket.get(REFERENCE_KEY);
    let intact = false;
    if (refObj) {
      /* non-empty PDF is enough — the master bytes above are the
         sha-pinned source of truth */
      const head = new Uint8Array(await new Response(refObj.body).arrayBuffer());
      intact = head.byteLength > 4 && head[0] === 0x25 && head[1] === 0x50; /* %P */
    }
    if (!intact) {
      try {
        const refBytes = await convertDocxToPdf(masterBytes);
        await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
      } catch (error) {
        logLine('warn', { message: 'master-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 4 ── template row (created by the phase-4 seed) ─────────── */
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) return skip('template row not found (run the phase-4 seed first)');

  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;

  /* 5 ── idempotency: this exact master already published? ──── */
  if (active?.body_template_json) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string } };
      /* defer to a NEWER official master that owns this template
         (the full प्रवन्धपत्र+नियमावली v3 supersedes the short
         application form — never re-publish over it) */
      if (current.masterDocx && current.masterDocx.r2Key !== MASTER_KEY) {
        return skip('superseded by a newer official master template');
      }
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

  /* 6 ── publish a NEW approved version carrying the master spec */
  const spec = buildMasterSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(template.id)
      .first<{ next: number }>()
  )!.next;
  const now = new Date().toISOString();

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
        `Official master DOCX v${MASTER_VERSION} published (प्रा.लि. कम्पनी दर्ता निवेदन — renders from the original government file)`,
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
          en: 'Company Registration Application (प्रा.लि. कम्पनी दर्ता निवेदन)',
          ne: 'प्रा.लि. कम्पनी दर्ता निवेदन'
        }),
        JSON.stringify({
          en: 'Official OCR application rendered from the original government Word file — company name, founders, authorized person and date are printed on the exact original layout.',
          ne: 'कम्पनी रजिस्ट्रारको कार्यालयको मूल वर्ड फाइलबाटै तयार हुने आधिकारिक निवेदन — कम्पनीको नाम, संस्थापक, अख्तियारवाला र मिति मूल ढाँचामै छापिन्छ।'
        }),
        nextVersionNo,
        now,
        template.id
      )
  ]);

  return {
    published: true,
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256
  };
}
