/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — MOA & AOA service-card master seed.

   Links the PAID "MOA & AOA (प्रवन्धपत्र / नियमावली)" service card
   (slug `moa-aoa`, रू 1,500, filed at OCR / CAMIS) to the ORIGINAL
   "A and S Market.docx" master — the same authoritative 13-page
   प्रवन्धपत्र + नियमावली (Companies Act 2063, दफा १८(६) + दफा ४(२))
   already published for the registration service:

     1. Template row `moa-aoa` (code) attached to the existing
        service — the wizard and POST /documents auto-attach resolve
        it as soon as the generic templates are retired.
     2. Approved v1 carrying the SAME run-aware masterDocx spec
        (identity, objectives, capital, founder tables + witnesses,
        directors, drafter) plus a company-vault selector and its
        own OCR/{FY}/MOA/{SEQ} doc-number series.
     3. Self-contained R2 copies — templates/master/moa-aoa/v1/
        master.docx + reference.pdf — so the Admin upload/rollback
        lifecycle of this template never touches the registration
        service's copies.
     4. Retires the generic Phase-4 `moa` / `aoa` block templates:
        their versions are archived (history stays restorable in
        Admin → Templates → Versions) and the rows marked inactive.
        The official master supersedes them for this service card.

   Idempotent: when the active version already carries this exact
   master (same sha-256 + R2 key) nothing new is published; the R2
   copies are self-healed and the generic templates re-retired on
   every run.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database, R2Bucket } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { templateSpecSchema, type TemplateSpec } from '../lib/engine/types';
import {
  validateMasterBindings,
  readMasterDocumentXml,
  sha256Hex
} from '../lib/engine/master-docx';
import {
  hasDocxPdfRenderer,
  convertDocxToPdf
} from '../lib/engine/docxpdf-registry';
import {
  buildMoaAoaSpec,
  MOA_AOA_BINDINGS,
  readMoaAoaAsset
} from './seed-moa-aoa';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'moa-aoa';
const TEMPLATE_CODE = 'moa-aoa';
const MASTER_VERSION = '2.0';
/* Visitor-form revision (marker-guarded republish, like the other
   MOA/AOA seeds) — bumped whenever buildMoaAoaSpec's form fields or
   the shared bindings change so this card republishes too. */
const FORM_REVISION = 1;
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface MoaAoaCardSeedReport {
  published: boolean;
  template: string;
  serviceCreated?: boolean;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  retiredGeneric?: number;
  reason?: string;
}

/* ── helpers ────────────────────────────────────────────────── */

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

/** Insert the template row for the moa-aoa service (idempotent). */
async function ensureTemplateRow(db: D1Database, serviceId: string, now: string): Promise<'created' | 'exists'> {
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (existing) return 'exists';

  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'moa',0,?,?)`
    )
    .bind(
      uuid(),
      serviceId,
      TEMPLATE_CODE,
      JSON.stringify({
        en: 'MOA & AOA — प्रवन्धपत्र तथा नियमावली (Official Master)',
        ne: 'प्रवन्धपत्र तथा नियमावली (आधिकारिक मास्टर)'
      }),
      JSON.stringify({
        en: 'The complete Memorandum and Articles of Association rendered from the original 13-page government Word file — company name, objectives, capital clause, founder and witness tables and directors print on the exact original layout.',
        ne: 'मूल १३-पृष्ठको सरकारी वर्ड फाइलबाटै तयार हुने पूरा प्रवन्धपत्र तथा नियमावली — कम्पनीको नाम, उद्देश्य, पूँजी, संस्थापक तालिका र संचालक मूल ढाँचामै छापिन्छन्।'
      }),
      now,
      now
    )
    .run();
  return 'created';
}

/**
 * Retire the generic Phase-4 `moa` / `aoa` block templates for this
 * service: archive every non-archived version and mark the rows
 * inactive. Version history stays restorable from the Admin console;
 * new drafts auto-attach to the official master instead.
 */
async function retireGenericTemplates(db: D1Database, now: string): Promise<number> {
  const archived = await db
    .prepare(
      `UPDATE document_template_versions
          SET status = 'archived'
        WHERE status != 'archived'
          AND template_id IN (SELECT id FROM document_templates WHERE code IN ('moa','aoa'))`
    )
    .run();
  await db
    .prepare(`UPDATE document_templates SET is_active = 0, updated_at = ? WHERE code IN ('moa','aoa') AND is_active = 1`)
    .bind(now)
    .run();
  return archived.meta?.changes ?? 0;
}

/** Same master spec as the registration service, plus the company
 *  vault selector on step 1 and its own MOA doc-number series. */
function buildCardSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  const spec = buildMoaAoaSpec(sha256, referenceKey, MASTER_KEY);
  spec.fields = [
    {
      key: 'company',
      label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
      type: 'company',
      required: false,
      section: 'identity',
      step: 1,
      colSpan: 3
    },
    ...spec.fields
  ];
  spec.numbering = { enabled: true, pattern: 'OCR/{FY}/MOA/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'MOA' };
  return templateSpecSchema.parse(spec);
}

/* ═════════════════════════════════════════════ RUN ═══════ */
export async function runMoaAoaCardSeed(db: D1Database, bucket: R2Bucket): Promise<MoaAoaCardSeedReport> {
  const skip = (reason: string): MoaAoaCardSeedReport => ({ published: false, template: TEMPLATE_CODE, reason });

  /* 1 ── the authoritative master file (A and S Market original) ── */
  const masterBytes = readMoaAoaAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'moa-aoa-card-seed: asset file not found', expected: 'assets/master-templates/company-registration-moa-aoa-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── validate every binding against the real file ─────────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const missing = validateMasterBindings(masterXml, MOA_AOA_BINDINGS);
  if (missing.length > 0) {
    logLine('warn', { message: 'moa-aoa-card-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + template row ─────────────── */
  const service = await db
    .prepare('SELECT id FROM services WHERE slug = ?')
    .bind(SERVICE_SLUG)
    .first<{ id: string }>();
  if (!service) {
    return skip('service row not found (run the base seed first)');
  }
  const now = new Date().toISOString();
  const templateState = await ensureTemplateRow(db, service.id, now);
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) return skip('template row missing after insert');

  /* 4 ── idempotency: this exact master + current form revision already published? ── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.moa_aoa_card.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;
  let alreadyPublished = false;
  if (active?.body_template_json) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string } };
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256 && currentFormRev === FORM_REVISION) {
        alreadyPublished = true;
      }
    } catch {
      /* unparsable spec → publish a fresh version below */
    }
  }

  /* 5 ── self-healing bucket copies (own keys) ────────────────── */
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
        logLine('warn', { message: 'moa-aoa-card-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── retire the generic moa/aoa block templates ──────────── */
  const retired = await retireGenericTemplates(db, now);

  if (alreadyPublished) {
    return {
      published: false,
      template: TEMPLATE_CODE,
      version: active!.version_no,
      masterR2Key: MASTER_KEY,
      referenceR2Key: referenceKey,
      sha256,
      retiredGeneric: retired,
      reason: 'already published'
    };
  }

  /* 7 ── publish the approved version carrying the master spec ── */
  const spec = buildCardSpec(sha256, referenceKey);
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
        `Official master DOCX v${MASTER_VERSION} — प्रवन्धपत्र + नियमावली (A and S Market original) on the MOA & AOA service card: full 13-page original with run-aware replacement of company identity, objectives, capital, founder tables, directors, witnesses and drafter`,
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
      .bind(nextVersionNo, now, template.id),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.moa_aoa_card.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'moa-aoa-card-seed: published',
    template: TEMPLATE_CODE,
    service: SERVICE_SLUG,
    version: nextVersionNo,
    retiredGeneric: retired,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256,
    retiredGeneric: retired
  };
}
