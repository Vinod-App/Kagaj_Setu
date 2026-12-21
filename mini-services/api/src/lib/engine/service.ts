/* ═══════════════════════════════════════════════════════════════
   Document generation service (Phase 4)

   Brings the whole pipeline together for POST /documents/:id/generate:
     1. load document + template (approved version) + service
     2. validate the saved form data against the template spec
     3. payment verification (paid template ⇒ settled transaction
        for this document OR an active subscription)
     4. allocate the document number (scoped, fiscal-year aware)
     5. build the render context (company profile w/ shareholders
        & directors, user, dates, office)
     6. resolve → RenderedDocument (using the editor's saved content
        when present)
     7. render PDF (WeasyPrint) + DOCX, store both in R2, record
        document_files rows
   Also exposes the preview renderer used by the editor iframe.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database, R2Bucket } from '../../types';
import { AppError } from '../errors';
import { uuid } from '../ids';
import { parseJson } from '../validation';
import { templateSpecSchema, type FormData, type RenderContext, type RenderCompany, type RenderedDocument, type TemplateSpec, type MasterDocxConfig } from './types';
import { resolveDocument } from './render';
import { renderHtml } from './html';
import { validateFormData } from './validate';
import { allocateDocumentNumber } from './numbering';
import { adToBs, todayBs, bsFiscalYear } from './nepali';
import { pdfAvailable, renderPdf } from './pdf-registry';
import { renderMasterDocx, sha256Hex, expandFiscalYearVariants, mergeRenderedDocxs, readMasterDocumentXml, mergePlaceholderBindings } from './master-docx';
import { convertDocxToPdf, hasDocxPdfRenderer } from './docxpdf-registry';
import { injectDocxTextWatermark } from './watermark';

export interface LoadedTemplate {
  templateId: string;
  code: string;
  versionNo: number;
  status: string;
  spec: TemplateSpec;
  serviceId: string | null;
}

/** Latest version (or a specific one) of a template, parsed + validated. */
export async function loadTemplate(
  db: D1Database,
  key: string,
  versionNo?: number
): Promise<LoadedTemplate> {
  const template = await db
    .prepare('SELECT id, code, service_id FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<{ id: string; code: string; service_id: string | null }>();
  if (!template) throw new AppError('NOT_FOUND', `Template '${key}' not found`);

  const version = versionNo
    ? await db
        .prepare('SELECT version_no, status, body_template_json FROM document_template_versions WHERE template_id = ? AND version_no = ?')
        .bind(template.id, versionNo)
        .first<{ version_no: number; status: string; body_template_json: string | null }>()
    : await db
        /* Prefer the latest APPROVED version so a newer draft under
           review never shadows the published template in public
           previews / generation. Fall back to the latest active
           version when nothing has been approved yet. */
        .prepare(
          `SELECT version_no, status, body_template_json FROM document_template_versions
            WHERE template_id = ? AND status != 'archived'
            ORDER BY (status = 'approved') DESC, version_no DESC LIMIT 1`
        )
        .bind(template.id)
        .first<{ version_no: number; status: string; body_template_json: string | null }>();

  if (!version) throw new AppError('NOT_FOUND', `No active version for template '${key}'`);
  const rawSpec = parseJson<Record<string, unknown>>(version.body_template_json ?? '{}', {});
  const parsed = templateSpecSchema.safeParse(rawSpec);
  if (!parsed.success) {
    throw new AppError('INTERNAL_ERROR', `Template '${key}' v${version.version_no} has an invalid spec`, { details: parsed.error.issues.slice(0, 6) });
  }
  return {
    templateId: template.id,
    code: template.code,
    versionNo: version.version_no,
    status: version.status,
    spec: parsed.data,
    serviceId: template.service_id
  };
}

/** Company profile with shareholders + directors for the render context. */
export async function loadCompanyProfile(db: D1Database, companyId: string): Promise<RenderCompany | null> {
  const co = await db
    .prepare(
      `SELECT id, name_en, name_ne, registration_no, pan_vat_no, company_type,
              province, district, municipality, ward_no, street_address
         FROM companies WHERE id = ?`
    )
    .bind(companyId)
    .first<{
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; company_type: string | null; province: string | null;
      district: string | null; municipality: string | null; ward_no: number | null; street_address: string | null;
    }>();
  if (!co) return null;

  const shareholders = (
    await db
      .prepare('SELECT full_name, address, share_percent FROM company_shareholders WHERE company_id = ? ORDER BY created_at ASC')
      .bind(companyId)
      .all<{ full_name: string; address: string | null; share_percent: number | null }>()
  ).results.map((s) => ({ name: s.full_name, shares: 0, percent: s.share_percent ?? 0, address: s.address ?? undefined }));

  const directors = (
    await db
      .prepare('SELECT full_name, position, address FROM company_directors WHERE company_id = ? AND resignation_date IS NULL ORDER BY created_at ASC')
      .bind(companyId)
      .all<{ full_name: string; position: string | null; address: string | null }>()
  ).results.map((d) => ({ name: d.full_name, position: d.position ?? '', address: d.address ?? undefined }));

  const addressParts = [co.municipality, co.district, co.province].filter(Boolean);
  const ward = co.ward_no ? `वडा ${co.ward_no}` : null;
  const addressEn = [co.street_address, ...addressParts].filter(Boolean).join(', ');
  const addressNe = [co.street_address, co.municipality, ward, co.district, co.province].filter(Boolean).join(', ');

  return {
    id: co.id,
    name: co.name_en,
    nameNe: co.name_ne ?? co.name_en,
    registrationNo: co.registration_no,
    panVatNo: co.pan_vat_no,
    companyType: co.company_type,
    address: addressEn,
    addressNe: addressNe || addressEn,
    capital: '',
    shareholders,
    directors
  };
}

export interface GenerationDeps {
  db: D1Database;
  bucket: R2Bucket;
  /** Environment carrying the optional PDF_BRIDGE_URL/TOKEN (Workers). */
  pdfEnv?: { PDF_BRIDGE_URL?: string; PDF_BRIDGE_TOKEN?: string };
}

/** Load the immutable master DOCX from template storage (R2) and
 *  verify its integrity when the spec pins a sha-256. */
export async function loadMasterTemplateBytes(bucket: R2Bucket, config: MasterDocxConfig): Promise<Uint8Array> {
  const obj = await bucket.get(config.r2Key);
  if (!obj) {
    throw new AppError('TEMPLATE_ERROR', `Master template file is missing from storage (${config.r2Key})`);
  }
  const bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
  if (config.sha256) {
    const digest = await sha256Hex(bytes);
    if (digest !== config.sha256) {
      throw new AppError('TEMPLATE_ERROR', 'Master template integrity check failed — stored file does not match the recorded sha-256');
    }
  }
  return bytes;
}

/**
 * Load the master DOCX and merge bindings for any placeholder tokens
 * present in the file but missing from the stored config (e.g. a
 * placeholder added by a newer upload that reused an older binding
 * list). Keeps rendering robust on existing stored template versions.
 */
async function loadMergedMaster(
  bucket: R2Bucket,
  config: MasterDocxConfig,
  mergePlaceholders: boolean
): Promise<{ config: MasterDocxConfig; bytes: Uint8Array }> {
  const bytes = await loadMasterTemplateBytes(bucket, config);
  if (!mergePlaceholders) return { config, bytes };
  const xml = readMasterDocumentXml(bytes);
  const merged = mergePlaceholderBindings(xml, config.bindings);
  /* Runtime-merged bindings stay OPTIONAL: they were not part of the
     reviewed config, so an empty value keeps the original Word text
     (the historical behaviour) instead of failing an unrelated
     template's generation. Dedicated packs (Share Transfer) map every
     placeholder and pass fillMissingBindings for full coverage. */
  const added = merged.added.map((b) => ({ ...b, optional: true }));
  const effective = added.length > 0 ? { ...config, bindings: [...config.bindings, ...added] } : config;
  return { config: effective, bytes };
}

/** Share-Transfer-specific render options: its dedicated pack maps the
 *  form onto every master placeholder, so enabling runtime binding
 *  merge + blank fallbacks keeps every stored version renderable. */
function masterRenderOptions(template: LoadedTemplate): { mergePlaceholderBindings?: boolean; fillMissingBindings?: string } | undefined {
  return template.code === 'share-transfer'
    ? { mergePlaceholderBindings: true, fillMissingBindings: '………' }
    : undefined;
}

/** Fill every single-value binding field that has no value with a
 *  fallback (the legacy pack printed "………" for blank fields), so a
 *  master that introduces a placeholder the caller's mapper does not
 *  know yet still renders instead of throwing VALIDATION_ERROR. */
function fillMissingBindingValues(config: MasterDocxConfig, formData: FormData, fallback: string): FormData {
  const out: FormData = { ...formData };
  for (const b of config.bindings) {
    if (b.repeatMode !== 'none') continue;
    const v = out[b.fromField];
    if (v === undefined || v === null || String(v).trim() === '') out[b.fromField] = fallback;
  }
  return out;
}

/** Render the official DOCX for a document's current form data.
 *  Used by generation, preview and the admin test-generator.
 *  `opts.fillMissingBindings` substitutes a fallback for empty
 *  single-value fields (tolerant previews / dedicated packs). */
export async function renderMasterForDocument(
  db: D1Database,
  bucket: R2Bucket,
  template: LoadedTemplate,
  formData: FormData,
  opts?: { fillMissingBindings?: string; mergePlaceholderBindings?: boolean }
): Promise<{ docx: Uint8Array; replacements: { token: string; from: string; to: string }[]; founderCount: number }> {
  const config = template.spec.masterDocx;
  if (!config) throw new AppError('INTERNAL_ERROR', 'renderMasterForDocument called for a non-master template');
  const { config: effectiveConfig, bytes: masterBytes } = await loadMergedMaster(bucket, config, opts?.mergePlaceholderBindings === true);
  const data = opts?.fillMissingBindings
    ? fillMissingBindingValues(effectiveConfig, formData, opts.fillMissingBindings)
    : formData;
  /* multi-fiscal-year packs (Board Meeting Minute): render the pack
     once per selected year and compile into ONE Word file */
  const variants = expandFiscalYearVariants(data, template.spec);
  if (variants.length === 1) {
    const result = renderMasterDocx(masterBytes, effectiveConfig, variants[0], template.spec);
    return { docx: result.bytes, replacements: result.replacements, founderCount: result.founderCount };
  }
  const parts: Uint8Array[] = [];
  const replacements: { token: string; from: string; to: string }[] = [];
  let founderCount = 0;
  for (const variant of variants) {
    const result = renderMasterDocx(masterBytes, effectiveConfig, variant, template.spec);
    parts.push(result.bytes);
    replacements.push(...result.replacements);
    founderCount += result.founderCount;
  }
  return { docx: mergeRenderedDocxs(parts), replacements, founderCount };
}

export interface GenerateResult {
  documentId: string;
  docNumber: string | null;
  status: string;
  files: { id: string; format: string; file_name: string; size_bytes: number; download_url: string }[];
  /** Non-fatal issues (e.g. PDF unavailable on the Free Workers plan —
   *  DOCX was produced instead). Surfaced to the user as a warning. */
  warnings?: string[];
  /** False when no PDF renderer/bridge is configured in this runtime. */
  pdfAvailable?: boolean;
}

/** Generation options — `watermark` stamps the eKagajSetu logo mark
 *  on every produced page (Free-plan documents). */
export interface GenerateOptions {
  watermark?: boolean;
}

/**
 * Full generation pipeline. `formats` controls which artifacts are
 * produced ('pdf' | 'docx' | 'both'). Throws AppError on any failure.
 */
export async function generateDocumentFiles(
  deps: GenerationDeps,
  documentId: string,
  formats: ('pdf' | 'docx')[],
  opts: GenerateOptions = {}
): Promise<GenerateResult> {
  const { db, bucket, pdfEnv } = deps;

  const doc = await db
    .prepare(
      `SELECT d.id, d.user_id, d.company_id, d.service_id, d.template_id, d.status,
              d.current_version_no, d.doc_number, d.fiscal_year, d.content_json,
              u.full_name AS user_name, u.phone AS user_phone, u.email AS user_email
         FROM generated_documents d
         JOIN users u ON u.id = d.user_id
        WHERE d.id = ?`
    )
    .bind(documentId)
    .first<{
      id: string; user_id: string; company_id: string | null; service_id: string | null;
      template_id: string | null; status: string; current_version_no: number;
      doc_number: string | null; fiscal_year: string | null; content_json: string | null;
      user_name: string; user_phone: string | null; user_email: string | null;
    }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Document not found');
  if (!doc.template_id) throw new AppError('VALIDATION_ERROR', 'Document has no template attached');

  /* 1 ── template + payment rules */
  const template = await loadTemplate(db, doc.template_id);
  if (template.status !== 'approved') {
    throw new AppError('TEMPLATE_LOCKED', `Template '${template.code}' is '${template.status}' — only approved templates can generate documents`);
  }

  /* 2 ── form data (latest version) */
  const versionRow = await db
    .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
    .bind(documentId, doc.current_version_no)
    .first<{ field_data_json: string }>();
  const formData = parseJson<FormData>(versionRow?.field_data_json ?? '{}', {});

  /* 3 ── validation (per fiscal-year variant — multi-year packs
        repeat the whole form, so every year's variant must pass) ── */
  const fyVariants = expandFiscalYearVariants(formData, template.spec);
  const issues = fyVariants.flatMap((variant) => validateFormData(template.spec, variant));
  if (issues.length > 0) {
    throw new AppError('VALIDATION_ERROR', 'Form data has validation errors', { details: issues });
  }

  /* 4 ── access / payment decision — NOT made here.
     Billing lives in the route layer (documents.ts POST /:id/generate):
     it decides from the admin-configured SERVICE price (services.
     price_npr / pricing_items), the subscription quota, free-tier
     limits and the settled per-document transaction — then calls
     this pure rendering pipeline. The historical template-level
     assertPaymentSettled() gate was removed in Phase 2: it priced
     from a stale template.pricing block that diverged from the
     admin-controlled service catalogue (e.g. name-change 1200 in
     the template vs 100 configured on the service card), which
     made verified one-time purchases impossible to fulfil. */

  /* 5 ── doc number (allocate once, then reuse) */
  let docNumber = doc.doc_number;
  const service = doc.service_id
    ? await db.prepare('SELECT id, title_json FROM services WHERE id = ?').bind(doc.service_id).first<{ id: string; title_json: string }>()
    : null;
  if (!docNumber && template.spec.numbering.enabled) {
    docNumber = await allocateDocumentNumber({
      db,
      spec: template.spec,
      userId: doc.user_id,
      companyId: doc.company_id,
      serviceId: doc.service_id
    });
  }

  /* 6 ── render context */
  const company = doc.company_id ? await loadCompanyProfile(db, doc.company_id) : null;
  const serviceTitle = service ? parseJson<{ en: string; ne: string }>(service.title_json, { en: '', ne: '' }) : null;
  const docDateField = template.spec.fields.find((f) => f.type === 'date' && f.required)?.key;
  let bsDate = todayBs();
  if (docDateField && typeof formData[docDateField] === 'string') {
    try {
      const [y, m, d] = (formData[docDateField] as string).split('-').map(Number);
      if (y && m && d) bsDate = { year: y, month: m, day: d };
    } catch { /* keep today */ }
  }
  const ctx: RenderContext = {
    docNumber,
    company,
    user: { name: doc.user_name, phone: doc.user_phone, email: doc.user_email },
    bsDate,
    serviceTitle,
    templateTitle: { en: template.code, ne: template.code },
    officeName: template.spec.office,
    officeNameNe: template.spec.officeNe
  };

  /* 7 ── artifacts
     MASTER-DOCX templates: the official Word file is the renderer —
     bound values are replaced inside the original OOXML and the
     PDF is converted FROM that exact DOCX (identical layout).
     Editor block content is deliberately ignored here: the legal
     format must stay byte-faithful to the master template.
     Classic templates keep the block pipeline below. */
  const master = template.spec.masterDocx ?? null;
  let masterDocx: Uint8Array | null = null;
  if (master) {
    const { config: masterConfig, bytes: masterBytes } = await loadMergedMaster(bucket, master, template.code === 'share-transfer');
    if (fyVariants.length === 1) {
      masterDocx = renderMasterDocx(masterBytes, masterConfig, fyVariants[0], template.spec).bytes;
    } else {
      /* one compiled Word file: the full pack repeated per fiscal
         year, page-break separated (PDF converts from this DOCX) */
      masterDocx = mergeRenderedDocxs(
        fyVariants.map((variant) => renderMasterDocx(masterBytes, masterConfig, variant, template.spec).bytes)
      );
    }
  }

  let rendered: RenderedDocument | null = null;
  if (!master) {
    const editedContent = parseJson<RenderedDocument | null>(doc.content_json ?? 'null', null);
    if (editedContent && Array.isArray(editedContent.blocks) && editedContent.blocks.length > 0) {
      rendered = editedContent;
      /* keep doc number + header date in sync with the record */
      rendered.docNumber = docNumber;
      rendered.header.referenceNo = docNumber;
    } else {
      rendered = resolveDocument(template.spec, formData, ctx);
    }
  }

  const files: GenerateResult['files'] = [];
  const now = new Date().toISOString();
  const safeNumber = (docNumber ?? 'draft').replace(/[^\w.-]+/g, '_');
  const titleBase = (template.code ?? 'document').replace(/[^\w.-]+/g, '_');

  /* Free-plan Workers have no PDF renderer/bridge: never fail the
     whole generation for that — produce the DOCX (always available)
     and report the missing PDF as a warning. If only PDF was
     requested, fall back to DOCX so the user still gets their file. */
  const pdfOk = master ? hasDocxPdfRenderer(pdfEnv) : pdfAvailable(pdfEnv);
  const warnings: string[] = [];
  const effectiveFormats: ('pdf' | 'docx')[] = [...formats];
  if (!pdfOk && effectiveFormats.includes('pdf')) {
    warnings.push('PDF rendering is not available on this server (Free Cloudflare plan) — DOCX was generated instead. Open the DOCX in Word/LibreOffice to export PDF.');
    if (!effectiveFormats.includes('docx')) effectiveFormats.push('docx');
  }

  for (const format of effectiveFormats) {
    if (format === 'pdf' && !pdfOk) continue;
    let bytes: Uint8Array;
    let mime: string;
    try {
      if (master && masterDocx) {
        if (format === 'pdf') {
          /* Watermark the DOCX first — the PDF then inherits it on
             every page through the faithful DOCX→PDF conversion. */
          const src = opts.watermark ? await injectDocxTextWatermark(masterDocx) : masterDocx;
          bytes = await convertDocxToPdf(src, pdfEnv);
          mime = 'application/pdf';
        } else {
          bytes = opts.watermark ? await injectDocxTextWatermark(masterDocx) : masterDocx;
          mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        }
      } else if (format === 'pdf') {
        bytes = await renderPdf(renderHtml(rendered as RenderedDocument, { watermark: opts.watermark }), pdfEnv);
        mime = 'application/pdf';
      } else {
        const { renderedDocToDocx } = await import('./docx');
        const docxBytes = await renderedDocToDocx(rendered as RenderedDocument);
        bytes = opts.watermark ? await injectDocxTextWatermark(docxBytes) : docxBytes;
        mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      }
    } catch (e) {
      /* PDF became unavailable mid-flight (friendlier than failing
         generation): warn and continue with any remaining formats. */
      if (format === 'pdf' && e instanceof AppError && e.code === 'PDF_UNAVAILABLE') {
        warnings.push('PDF rendering is not available on this server — DOCX output remains available.');
        continue;
      }
      throw e;
    }

    const key = `documents/${documentId}/v${doc.current_version_no}/${format}/${safeNumber}.${format}`;
    await bucket.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType: mime } });

    const fileId = uuid();
    await db
      .prepare(
        `INSERT INTO document_files (id, document_id, version_no, format, r2_key, file_name, mime_type, size_bytes, doc_number, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(fileId, documentId, doc.current_version_no, format, key, `${titleBase}-${safeNumber}.${format}`, mime, bytes.byteLength, docNumber, doc.user_id, now)
      .run();

    files.push({
      id: fileId,
      format,
      file_name: `${titleBase}-${safeNumber}.${format}`,
      size_bytes: bytes.byteLength,
      download_url: `/api/v1/documents/files/${fileId}/download`
    });
  }

  /* 9 ── persist document state (+ pin the exact template version
         whose master produced these bytes) */
  await db
    .prepare(
      `UPDATE generated_documents
          SET status = 'generated', doc_number = ?, fiscal_year = ?, last_generated_at = ?,
              template_version_no = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(docNumber, bsFiscalYear(bsDate), now, template.versionNo, now, documentId)
    .run();

  if (files.length === 0) {
    throw new AppError('PDF_UNAVAILABLE', 'PDF rendering is not available on this server and no DOCX could be produced.');
  }
  return {
    documentId,
    docNumber,
    status: 'generated',
    files,
    ...(warnings.length ? { warnings, pdfAvailable: false } : { pdfAvailable: pdfOk })
  };
}

/** Resolved RenderedDocument for the editor (content_json if present, else fresh resolve). */
export async function resolveDocumentForApi(
  db: D1Database,
  documentId: string,
  langOverride?: 'ne' | 'en'
): Promise<RenderedDocument> {
  const doc = await db
    .prepare(
      `SELECT d.company_id, d.service_id, d.template_id, d.current_version_no, d.doc_number, d.content_json,
              u.full_name AS user_name, u.phone AS user_phone, u.email AS user_email
         FROM generated_documents d JOIN users u ON u.id = d.user_id WHERE d.id = ?`
    )
    .bind(documentId)
    .first<{
      company_id: string | null; service_id: string | null; template_id: string | null;
      current_version_no: number; doc_number: string | null; content_json: string | null;
      user_name: string; user_phone: string | null; user_email: string | null;
    }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Document not found');
  if (!doc.template_id) throw new AppError('VALIDATION_ERROR', 'Document has no template');

  const template = await loadTemplate(db, doc.template_id);
  const versionRow = await db
    .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
    .bind(documentId, doc.current_version_no)
    .first<{ field_data_json: string }>();
  const formData = parseJson<FormData>(versionRow?.field_data_json ?? '{}', {});

  const company = doc.company_id ? await loadCompanyProfile(db, doc.company_id) : null;
  let bsDate = todayBs();
  const dateField = template.spec.fields.find((f) => f.type === 'date' && f.required);
  if (dateField && typeof formData[dateField.key] === 'string') {
    try {
      const [y, m, d] = (formData[dateField.key] as string).split('-').map(Number);
      if (y && m && d) bsDate = { year: y, month: m, day: d };
    } catch { /* today */ }
  }

  const edited = parseJson<RenderedDocument | null>(doc.content_json ?? 'null', null);
  if (edited && Array.isArray(edited.blocks) && edited.blocks.length > 0) {
    return edited;
  }

  const ctx: RenderContext = {
    docNumber: doc.doc_number,
    company,
    user: { name: doc.user_name, phone: doc.user_phone, email: doc.user_email },
    bsDate,
    serviceTitle: null,
    templateTitle: { en: template.code, ne: template.code },
    officeName: template.spec.office,
    officeNameNe: template.spec.officeNe
  };
  return resolveDocument(template.spec, formData, ctx, langOverride);
}

/** MASTER-DOCX preview: render the official DOCX from the CURRENT
 *  (optionally overridden) form data and convert it to PDF without
 *  storing anything — the preview shows exactly what generation
 *  will produce, fonts and layout included. */
export async function renderMasterPreviewPdf(
  db: D1Database,
  bucket: R2Bucket,
  documentId: string,
  dataOverride?: FormData,
  pdfEnv?: { PDF_BRIDGE_URL?: string; PDF_BRIDGE_TOKEN?: string }
): Promise<Uint8Array> {
  const doc = await db
    .prepare('SELECT template_id, current_version_no FROM generated_documents WHERE id = ?')
    .bind(documentId)
    .first<{ template_id: string | null; current_version_no: number }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Document not found');
  if (!doc.template_id) throw new AppError('VALIDATION_ERROR', 'Document has no template');

  const template = await loadTemplate(db, doc.template_id);
  const config = template.spec.masterDocx;
  if (!config) throw new AppError('VALIDATION_ERROR', 'This template does not use an official master DOCX');

  let formData = dataOverride;
  if (!formData) {
    const versionRow = await db
      .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
      .bind(documentId, doc.current_version_no)
      .first<{ field_data_json: string }>();
    formData = parseJson<FormData>(versionRow?.field_data_json ?? '{}', {});
  }

  const { docx } = await renderMasterForDocument(db, bucket, template, formData, masterRenderOptions(template));
  return convertDocxToPdf(docx, pdfEnv);
}

/** MASTER-DOCX preview as DOCX bytes (Free-plan fallback): used when
 *  no PDF renderer/bridge exists (Cloudflare Workers Free). The
 *  frontend renders this DOCX to HTML client-side (mammoth) for the
 *  live preview — no LibreOffice/WeasyPrint required. */
export async function renderMasterPreviewDocx(
  db: D1Database,
  bucket: R2Bucket,
  documentId: string,
  dataOverride?: FormData
): Promise<Uint8Array> {
  const doc = await db
    .prepare('SELECT template_id, current_version_no FROM generated_documents WHERE id = ?')
    .bind(documentId)
    .first<{ template_id: string | null; current_version_no: number }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Document not found');
  if (!doc.template_id) throw new AppError('VALIDATION_ERROR', 'Document has no template');

  const template = await loadTemplate(db, doc.template_id);
  const config = template.spec.masterDocx;
  if (!config) throw new AppError('VALIDATION_ERROR', 'This template does not use an official master DOCX');

  let formData = dataOverride;
  if (!formData) {
    const versionRow = await db
      .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
      .bind(documentId, doc.current_version_no)
      .first<{ field_data_json: string }>();
    formData = parseJson<FormData>(versionRow?.field_data_json ?? '{}', {});
  }

  const { docx } = await renderMasterForDocument(db, bucket, template, formData, masterRenderOptions(template));
  return docx;
}

/** Rendered HTML for the editor preview iframe (no files stored). */
export async function renderPreviewHtml(
  db: D1Database,
  documentId: string,
  contentOverride?: RenderedDocument,
  langOverride?: 'ne' | 'en'
): Promise<string> {
  const doc = await db
    .prepare(
      `SELECT d.company_id, d.service_id, d.template_id, d.current_version_no, d.doc_number, d.content_json,
              u.full_name AS user_name, u.phone AS user_phone, u.email AS user_email
         FROM generated_documents d JOIN users u ON u.id = d.user_id WHERE d.id = ?`
    )
    .bind(documentId)
    .first<{
      company_id: string | null; service_id: string | null; template_id: string | null;
      current_version_no: number; doc_number: string | null; content_json: string | null;
      user_name: string; user_phone: string | null; user_email: string | null;
    }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Document not found');
  if (!doc.template_id) throw new AppError('VALIDATION_ERROR', 'Document has no template');

  const template = await loadTemplate(db, doc.template_id);
  const versionRow = await db
    .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
    .bind(documentId, doc.current_version_no)
    .first<{ field_data_json: string }>();
  const formData = parseJson<FormData>(versionRow?.field_data_json ?? '{}', {});

  const company = doc.company_id ? await loadCompanyProfile(db, doc.company_id) : null;
  const ctx: RenderContext = {
    docNumber: doc.doc_number,
    company,
    user: { name: doc.user_name, phone: doc.user_phone, email: doc.user_email },
    bsDate: todayBs(),
    serviceTitle: null,
    templateTitle: { en: template.code, ne: template.code },
    officeName: template.spec.office,
    officeNameNe: template.spec.officeNe
  };

  let rendered: RenderedDocument;
  if (contentOverride) {
    rendered = contentOverride;
  } else {
    const edited = parseJson<RenderedDocument | null>(doc.content_json ?? 'null', null);
    rendered = edited && Array.isArray(edited.blocks) && edited.blocks.length > 0
      ? edited
      : resolveDocument(template.spec, formData, ctx, langOverride);
  }
  return renderHtml(rendered, { forIframe: true });
}

export { adToBs };
