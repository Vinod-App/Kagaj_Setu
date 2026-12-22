/* ── /api/v1/documents — generated documents, versions, attachments
--     (auth required; ownership enforced; admin sees everything)
     ─────────────────────────────────────────────────────────────── */

import { Hono } from 'hono';
import { z } from 'zod';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, orderClause, parsePagination, parseSort } from '../lib/pagination';
import { canAccessAllRecords, requireAuth } from '../lib/auth';
import {
  buildDocumentAttachmentKey,
  downloadFromBucket,
  validateUpload,
  verifyUploadContent
} from '../lib/storage';
import { uuid } from '../lib/ids';
import {
  checkServiceEntitlement,
  confirmGenerationReservation,
  getActiveSubscription,
  hasGenerationRecord,
  packageCreditsRemaining,
  periodKey,
  planLimits,
  recordUsage,
  releaseGenerationReservation,
  reserveGenerationSlot,
  type ServicePricingRow
} from '../lib/billing';
import {
  generateDocumentFiles,
  renderPreviewHtml,
  renderMasterPreviewDocx,
  renderMasterPreviewPdf,
  resolveDocumentForApi
} from '../lib/engine/service';
import type { RenderedDocument } from '../lib/engine/types';

const documents = new Hono<AppEnv>();

documents.use('*', requireAuth);

const DOCUMENT_STATUSES = [
  'draft',
  'pending_payment',
  'generating',
  'generated',
  'submitted',
  'failed',
  'archived'
] as const;

const DOCUMENT_SORT_WHITELIST = ['created_at'] as const;

interface DocumentRow {
  id: string;
  user_id: string;
  company_id: string | null;
  service_id: string | null;
  template_id: string | null;
  title: string;
  status: string;
  current_version_no: number;
  doc_number?: string | null;
  fiscal_year?: string | null;
  last_generated_at?: string | null;
  template_version_no?: number | null;
  created_at: string;
  updated_at: string | null;
  service_slug: string | null;
  service_title_json: string | null;
  template_code?: string | null;
  template_title_json?: string | null;
  company_name?: string | null;
}

const DOCUMENT_SELECT = `
  SELECT d.id, d.user_id, d.company_id, d.service_id, d.template_id, d.title, d.status,
         d.current_version_no, d.doc_number, d.fiscal_year, d.last_generated_at, d.template_version_no,
         d.created_at, d.updated_at,
         s.slug AS service_slug, s.title_json AS service_title_json,
         t.code AS template_code, t.title_json AS template_title_json,
         c.name_en AS company_name
    FROM generated_documents d
    LEFT JOIN services s ON s.id = d.service_id
    LEFT JOIN document_templates t ON t.id = d.template_id
    LEFT JOIN companies c ON c.id = d.company_id
`;


/** Load a document and enforce ownership (owner or admin). */
async function loadDocument(c: Context<AppEnv>, id: string): Promise<DocumentRow> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB
    .prepare(`${DOCUMENT_SELECT} WHERE d.id = ?`)
    .bind(id)
    .first<DocumentRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Document not found');
  if (row.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this document');
  }
  return row;
}

function mapDocument(row: DocumentRow) {
  const serviceTitle = row.service_title_json
    ? parseJson<{ en: string; ne: string }>(row.service_title_json, { en: '', ne: '' })
    : null;
  const templateTitle = row.template_title_json
    ? parseJson<{ en: string; ne: string }>(row.template_title_json, { en: '', ne: '' })
    : null;
  return {
    id: row.id,
    user_id: row.user_id,
    company_id: row.company_id,
    company_name: row.company_name ?? null,
    service_id: row.service_id,
    service: row.service_slug ? { slug: row.service_slug, title: serviceTitle } : null,
    template_id: row.template_id,
    template: row.template_code ? { code: row.template_code, title: templateTitle } : null,
    title: row.title,
    status: row.status,
    doc_number: row.doc_number ?? null,
    fiscal_year: row.fiscal_year ?? null,
    last_generated_at: row.last_generated_at ?? null,
    current_version_no: row.current_version_no,
    template_version_no: row.template_version_no ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

interface DocumentVersionRow {
  id: string;
  document_id: string;
  version_no: number;
  field_data_json: string;
  created_by: string | null;
  created_at: string;
}

function mapVersion(row: DocumentVersionRow) {
  return {
    id: row.id,
    document_id: row.document_id,
    version_no: row.version_no,
    field_data: parseJson<Record<string, unknown>>(row.field_data_json, {}),
    created_by: row.created_by,
    created_at: row.created_at
  };
}

async function versionsFor(c: Context<AppEnv>, documentId: string) {
  return (
    await c.env.DB
      .prepare(
        'SELECT id, document_id, version_no, field_data_json, created_by, created_at FROM document_versions WHERE document_id = ? ORDER BY version_no ASC'
      )
      .bind(documentId)
      .all<DocumentVersionRow>()
  ).results.map(mapVersion);
}

/* ── List (filter status, sort created_at) ─────────────────────── */

documents.get('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const sort = parseSort(c, DOCUMENT_SORT_WHITELIST);
  const status = c.req.query('status');

  if (status !== undefined && status !== '' && !(DOCUMENT_STATUSES as readonly string[]).includes(status)) {
    throw new AppError('VALIDATION_ERROR', `status must be one of: ${DOCUMENT_STATUSES.join(', ')}`);
  }

  const where: string[] = [canAccessAllRecords(user) ? '1=1' : 'd.user_id = ?'];
  const params: unknown[] = canAccessAllRecords(user) ? [] : [user.id];
  if (status) {
    where.push('d.status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM generated_documents d WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const order = orderClause(sort, 'ORDER BY d.created_at DESC', 'd');
  const rows = (
    await c.env.DB
      .prepare(`${DOCUMENT_SELECT} WHERE ${whereSql} ${order} LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all<DocumentRow>()
  ).results;

  return ok(c, rows.map(mapDocument), buildMeta(p, total));
});

/* ── Create draft + version 1 ──────────────────────────────────── */

const createDocumentSchema = z.object({
  service_id: z.string().min(1, 'service_id (id or slug) is required'),
  template_id: z.string().optional(),
  company_id: z.string().optional(),
  title: z.string().min(1).max(300).optional(),
  field_data: z.record(z.string(), z.unknown()).optional()
});

documents.post('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createDocumentSchema);
  const db = c.env.DB;

  const service = await db
    .prepare('SELECT id, title_json, pricing_type, is_free FROM services WHERE id = ? OR slug = ?')
    .bind(body.service_id, body.service_id)
    .first<{ id: string; title_json: string; pricing_type: string; is_free: number }>();
  if (!service) throw new AppError('NOT_FOUND', `Service '${body.service_id}' not found`);
  /* quota bucket for the audit row: free services count as 'free' */
  const serviceRowPricingType = service.pricing_type === 'free' || service.is_free === 1 ? 'free' : 'advanced';

  let templateId: string | null = null;
  if (body.template_id) {
    const template = await db
      .prepare('SELECT id FROM document_templates WHERE id = ? OR code = ?')
      .bind(body.template_id, body.template_id)
      .first<{ id: string }>();
    if (!template) throw new AppError('NOT_FOUND', `Template '${body.template_id}' not found`);
    templateId = template.id;
  } else {
    /* auto-attach the latest approved template for this service */
    const auto = await db
      .prepare(
        `SELECT t.id FROM document_templates t
           JOIN document_template_versions v ON v.template_id = t.id AND v.status = 'approved'
          WHERE t.service_id = ?
          ORDER BY v.version_no DESC LIMIT 1`
      )
      .bind(service.id)
      .first<{ id: string }>();
    templateId = auto?.id ?? null;
  }

  let companyId: string | null = null;
  if (body.company_id) {
    const company = await db
      .prepare('SELECT id, owner_user_id FROM companies WHERE id = ?')
      .bind(body.company_id)
      .first<{ id: string; owner_user_id: string }>();
    if (!company) throw new AppError('NOT_FOUND', `Company '${body.company_id}' not found`);
    if (company.owner_user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this company');
    }
    companyId = company.id;
  }

  const defaultTitle = parseJson<{ en: string }>(service.title_json, { en: 'Untitled document' }).en;
  const id = uuid();
  const now = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO generated_documents
           (id, user_id, company_id, service_id, template_id, title, status, current_version_no, created_at, updated_at)
         VALUES (?,?,?,?,?,?, 'draft', 1, ?, ?)`
      )
      .bind(id, user.id, companyId, service.id, templateId, body.title?.trim() || defaultTitle, now, now),
    db
      .prepare(
        `INSERT INTO document_versions (id, document_id, version_no, field_data_json, created_by, created_at)
         VALUES (?, ?, 1, ?, ?, ?)`
      )
      .bind(uuid(), id, JSON.stringify(body.field_data ?? {}), user.id, now),
    db
      .prepare(
        `INSERT INTO usage_records (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
         VALUES (?,?,?,?, 'document_created', 1, 0, ?, ?, ?)`
      )
      .bind(
        uuid(),
        user.id,
        service.id,
        id,
        periodKey(new Date()),
        serviceRowPricingType ?? 'free',
        now
      )
  ]);

  const row = await db.prepare(`${DOCUMENT_SELECT} WHERE d.id = ?`).bind(id).first<DocumentRow>();
  return ok(c, row ? { ...mapDocument(row), versions: await versionsFor(c, id) } : null, null, 201);
});

/* ── Detail ────────────────────────────────────────────────────── */

documents.get('/:id', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  return ok(c, { ...mapDocument(document), versions: await versionsFor(c, document.id) });
});

/* ── Patch title/status ────────────────────────────────────────── */

const patchDocumentSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  status: z.enum(DOCUMENT_STATUSES).optional()
});

documents.patch('/:id', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, patchDocumentSchema);

  if (body.title === undefined && body.status === undefined) {
    throw new AppError('VALIDATION_ERROR', 'Nothing to update — provide title or status');
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.title !== undefined) {
    sets.push('title = ?');
    params.push(body.title.trim());
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    params.push(body.status);
  }
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), document.id);

  await c.env.DB
    .prepare(`UPDATE generated_documents SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...params)
    .run();

  const row = await c.env.DB
    .prepare(`${DOCUMENT_SELECT} WHERE d.id = ?`)
    .bind(document.id)
    .first<DocumentRow>();
  return ok(c, row ? mapDocument(row) : null);
});

/* ── New version ───────────────────────────────────────────────── */

const createVersionSchema = z.object({
  field_data: z.record(z.string(), z.unknown()).optional()
});

documents.post('/:id/versions', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createVersionSchema);

  const versionNo = document.current_version_no + 1;
  const now = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB
      .prepare(
        `INSERT INTO document_versions (id, document_id, version_no, field_data_json, created_by, created_at)
         VALUES (?,?,?,?,?,?)`
      )
      .bind(uuid(), document.id, versionNo, JSON.stringify(body.field_data ?? {}), user.id, now),
    c.env.DB
      .prepare('UPDATE generated_documents SET current_version_no = ?, updated_at = ? WHERE id = ?')
      .bind(versionNo, now, document.id)
  ]);

  const versions = await versionsFor(c, document.id);
  return ok(c, { document_id: document.id, version_no: versionNo, versions }, null, 201);
});

/* ── Autosave draft data (PUT /:id/data) ─────────────────────── */

const saveDataSchema = z.object({
  field_data: z.record(z.string(), z.unknown()),
  title: z.string().min(1).max(300).optional(),
  /** link / re-link the draft to a vault company (e.g. the visitor
   * picked the company AFTER the autosave created the draft) */
  company_id: z.string().optional()
});

documents.put('/:id/data', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, saveDataSchema);
  const user = c.get('user');
  const now = new Date().toISOString();

  /* optional company re-link — same ownership rule as creation */
  let companyId: string | null = null;
  if (body.company_id) {
    if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
    const company = await c.env.DB
      .prepare('SELECT id, owner_user_id FROM companies WHERE id = ?')
      .bind(body.company_id)
      .first<{ id: string; owner_user_id: string }>();
    if (!company) throw new AppError('NOT_FOUND', `Company '${body.company_id}' not found`);
    if (company.owner_user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this company');
    }
    companyId = company.id;
  }

  /* upsert the CURRENT version row — autosave never forks versions */
  await c.env.DB.batch([
    c.env.DB
      .prepare(
        `UPDATE document_versions SET field_data_json = ? WHERE document_id = ? AND version_no = ?`
      )
      .bind(JSON.stringify(body.field_data), document.id, document.current_version_no),
    c.env.DB
      .prepare(
        `UPDATE generated_documents SET updated_at = ?, title = COALESCE(?, title)
           ${companyId ? ', company_id = ?' : ''} WHERE id = ?`
      )
      .bind(...(companyId ? [now, body.title ?? null, companyId, document.id] : [now, body.title ?? null, document.id]))
  ]);

  return ok(c, { saved: true, document_id: document.id, version_no: document.current_version_no, saved_at: now });
});

/* ── Save edited content (editor) — PUT /:id/content ─────────── */

const saveContentSchema = z.object({
  content: z.unknown(),
  changelog: z.string().max(500).optional()
});

documents.put('/:id/content', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, saveContentSchema);

  const rendered = body.content as RenderedDocument | null;
  if (!rendered || typeof rendered !== 'object' || !Array.isArray((rendered as { blocks?: unknown }).blocks)) {
    throw new AppError('VALIDATION_ERROR', 'content.blocks must be an array of resolved blocks');
  }

  const now = new Date().toISOString();
  /* content edits create a new document version (history) */
  const versionNo = document.current_version_no + 1;
  const prevData = await c.env.DB
    .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
    .bind(document.id, document.current_version_no)
    .first<{ field_data_json: string }>();

  await c.env.DB.batch([
    c.env.DB
      .prepare(
        `INSERT INTO document_versions (id, document_id, version_no, field_data_json, created_by, created_at)
         VALUES (?,?,?,?,?,?)`
      )
      .bind(uuid(), document.id, versionNo, prevData?.field_data_json ?? '{}', user.id, now),
    c.env.DB
      .prepare(
        `UPDATE generated_documents SET content_json = ?, current_version_no = ?, updated_at = ? WHERE id = ?`
      )
      .bind(JSON.stringify(rendered), versionNo, now, document.id)
  ]);

  return ok(c, { saved: true, version_no: versionNo, saved_at: now });
});

/* ── Resolved content for the editor — GET /:id/content ──────── */

documents.get('/:id/content', async (c) => {
  await loadDocument(c, c.req.param('id'));
  const rendered = await resolveDocumentForApi(c.env.DB, c.req.param('id'));
  return ok(c, rendered);
});

/* ── Editor preview (HTML for sandboxed iframe) ──────────────── */

const previewSchema = z.object({
  content: z.unknown().optional()
});

documents.post('/:id/preview', async (c) => {
  await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, previewSchema);
  const html = await renderPreviewHtml(
    c.env.DB,
    c.req.param('id'),
    (body.content as RenderedDocument | undefined) ?? undefined
  );
  return c.html(html);
});

/* ── Official master-DOCX preview (PDF, nothing stored) ─────── */

const previewFileSchema = z.object({
  data: z.record(z.string(), z.unknown()).optional()
});

documents.post('/:id/preview-file', async (c) => {
  await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, previewFileSchema);
  const pdf = await renderMasterPreviewPdf(
    c.env.DB,
    c.env.BUCKET,
    c.req.param('id'),
    body.data as Record<string, unknown> | undefined,
    c.env
  );
  return c.body(pdf.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'inline; filename="preview.pdf"',
    'Cache-Control': 'no-store'
  });
});

/* DOCX preview — Free-plan fallback when no PDF renderer/bridge is
   configured (Cloudflare Workers Free has no LibreOffice). The
   frontend renders these bytes client-side (mammoth → HTML) for the
   live preview; nothing is stored. */
documents.post('/:id/preview-docx', async (c) => {
  await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, previewFileSchema);
  const docx = await renderMasterPreviewDocx(
    c.env.DB,
    c.env.BUCKET,
    c.req.param('id'),
    body.data as Record<string, unknown> | undefined
  );
  return c.body(docx.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': 'inline; filename="preview.docx"',
    'Cache-Control': 'no-store'
  });
});

/* ── Generate PDF/DOCX — POST /:id/generate ──────────────────── */

const generateSchema = z.object({
  format: z.enum(['pdf', 'docx', 'both']).prefault('both')
});

documents.post('/:id/generate', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const document = await loadDocument(c, c.req.param('id'));
  const body = await parseJsonBody(c, generateSchema);
  const formats: ('pdf' | 'docx')[] = body.format === 'both' ? ['pdf', 'docx'] : [body.format];
  const db = c.env.DB;

  /* ── Phase 2 billing gate ──────────────────────────────────────
     File generation is the billable event. Entitlement is decided
     server-side from the service pricing model + plan limits; a
     settled transaction linked to this document unlocks it.

     OWNERSHIP-ONCE RULE (§7): a document that has already been
     generated (or is mid-generation right now) or already PAID for
     is re-rendered freely — no second quota consumption, no second
     payment, exactly one ledger row per document. */
  const service = document.service_id
    ? ((await db
        .prepare('SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE id = ?')
        .bind(document.service_id)
        .first<ServicePricingRow>()) ?? null)
    : null;
  let usesPackageCredit = false;
  let watermark = false;
  let reservationId: string | null = null;

  if (service) {
    /* Already paid for this document? (verified settlement only) */
    const paid = await db
      .prepare(`SELECT id FROM transactions WHERE document_id = ? AND status = 'success' LIMIT 1`)
      .bind(document.id)
      .first<{ id: string }>();

    /* Already generated (or a generation is in flight for this very
     * document — its slot is already accounted for). */
    const alreadyGenerated = paid ? true : await hasGenerationRecord(db, document.id);

    if (!alreadyGenerated) {
      const entitlement = await checkServiceEntitlement(db, user.id, service);
      watermark = entitlement.allowed && entitlement.watermark;
      if (!entitlement.allowed) {
        if (entitlement.requiresPayment) {
          await db
            .prepare(`UPDATE generated_documents SET status = 'pending_payment', updated_at = ? WHERE id = ?`)
            .bind(new Date().toISOString(), document.id)
            .run();
          throw new AppError('PAYMENT_REQUIRED', entitlement.reason, {
            details: {
              requires_payment: true,
              amount_npr: entitlement.priceNpr,
              document_id: document.id,
              service_slug: service.slug,
              pricing_type: service.pricing_type
            }
          });
        }
        /* subscribe_required / quota_exceeded / free_limit_reached */
        throw new AppError('PAYMENT_REQUIRED', entitlement.reason, {
          details: {
            requires_payment: false,
            action:
              entitlement.reasonCode === 'subscribe_required'
                ? 'subscribe'
                : entitlement.reasonCode === 'free_limit_reached'
                  ? 'upgrade'
                  : 'upgrade',
            document_id: document.id,
            service_slug: service.slug,
            pricing_type: service.pricing_type
          }
        });
      }
      /* Package-credit coverage: verified available now, debited only
         after a successful generation (below). */
      if (entitlement.reasonCode === 'ok_package_credit') {
        const credits = await packageCreditsRemaining(db, user.id);
        if (credits <= 0) {
          throw new AppError('PAYMENT_REQUIRED', 'Package credits exhausted', {
            details: { requires_payment: true, amount_npr: entitlement.priceNpr, document_id: document.id, service_slug: service.slug }
          });
        }
        usesPackageCredit = true;
      }
      /* Reserve the quota slot BEFORE rendering so a concurrent
       * request cannot also slip past the quota check. The reservation
       * re-checks the quota window ATOMICALLY (inside the INSERT
       * statement) — a null return means a concurrent request consumed
       * the last slot between the entitlement check and now. Confirmed
       * on success, released on failure — failed attempts never
       * consume quota (§7). */
      reservationId = await reserveGenerationSlot(db, {
        userId: user.id,
        serviceId: service.id,
        documentId: document.id,
        documentType: entitlement.documentType,
        guard: entitlement.quotaWindow ?? null
      });
      if (reservationId === null) {
        throw new AppError(
          'PAYMENT_REQUIRED',
          `Quota reached — a concurrent request just consumed the last document slot in your plan window. Already-generated documents remain yours to re-download; retry later or upgrade your plan.`,
          {
            details: {
              requires_payment: false,
              action: 'upgrade',
              document_id: document.id,
              service_slug: service.slug,
              pricing_type: service.pricing_type
            }
          }
        );
      }
    } else if (!paid) {
      /* Re-render of a quota-covered document: the Free watermark
         still applies while the owner sits on the Free tier with a
         free service (§2); subscribers never get it (§6). */
      const { subscription, plan } = await getActiveSubscription(db, user.id);
      const subValid =
        !!subscription && (!subscription.ends_at || new Date(subscription.ends_at).getTime() > Date.now());
      const svcFree = service.pricing_type === 'free' || service.is_free === 1;
      watermark = !subValid && svcFree && (plan ? planLimits(plan).limits.watermark === 1 : false);
    }
  }

  let result;
  try {
    result = await generateDocumentFiles(
      { db: c.env.DB, bucket: c.env.BUCKET, pdfEnv: c.env },
      c.req.param('id'),
      formats,
      { watermark }
    );
  } catch (e) {
    /* failed generation → no quota consumed, no package credit debited */
    if (reservationId) await releaseGenerationReservation(db, reservationId);
    throw e;
  }

  /* ── Quota accounting — ONLY after a successful generation, and
     exactly once per document: the reservation becomes the permanent
     one-per-document 'document_generated' ledger row (a partial
     UNIQUE INDEX enforces this even under concurrent requests). A
     parallel render of the SAME document that loses the confirm race
     simply drops its own reservation — the document is generated
     either way, never double-counted. */
  if (reservationId) {
    try {
      await confirmGenerationReservation(db, reservationId);
    } catch {
      await releaseGenerationReservation(db, reservationId).catch(() => undefined);
    }
  }
  if (service && usesPackageCredit) {
    await recordUsage(db, {
      userId: user.id,
      serviceId: service.id,
      documentId: document.id,
      documentType: 'advanced',
      charged: 1,
      usageType: 'package_debit',
      quantity: 1
    });
  }
  return ok(c, result, null, 201);
});

/* ── Generated files list + download ─────────────────────────── */

documents.get('/files/:fileId/download', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const file = await c.env.DB
    .prepare(
      `SELECT f.id, f.r2_key, f.file_name, f.mime_type, f.size_bytes, d.user_id AS owner_user_id
         FROM document_files f
         JOIN generated_documents d ON d.id = f.document_id
        WHERE f.id = ?`
    )
    .bind(c.req.param('fileId'))
    .first<{ id: string; r2_key: string; file_name: string; mime_type: string; size_bytes: number; owner_user_id: string }>();
  if (!file) throw new AppError('NOT_FOUND', 'File not found');
  if (file.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this file');
  }
  return downloadFromBucket(c.env.BUCKET, file.r2_key, file.file_name, file.mime_type, file.size_bytes);
});

documents.get('/:id/files', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT id, document_id, version_no, format, file_name, mime_type, size_bytes, doc_number, created_at
           FROM document_files WHERE document_id = ? ORDER BY created_at DESC`
      )
      .bind(document.id)
      .all()
  ).results;
  return ok(
    c,
    (rows as Record<string, unknown>[]).map((r) => ({
      ...r,
      download_url: `/api/v1/documents/files/${String(r.id)}/download`
    }))
  );
});

/* ── Restore a version — POST /:id/versions/:no/restore ─────── */

documents.post('/:id/versions/:no/restore', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const versionNo = Number(c.req.param('no'));
  if (!Number.isInteger(versionNo) || versionNo < 1) {
    throw new AppError('VALIDATION_ERROR', 'Invalid version number');
  }
  const source = await c.env.DB
    .prepare('SELECT field_data_json FROM document_versions WHERE document_id = ? AND version_no = ?')
    .bind(document.id, versionNo)
    .first<{ field_data_json: string }>();
  if (!source) throw new AppError('NOT_FOUND', `Version ${versionNo} not found`);

  const now = new Date().toISOString();
  const newNo = document.current_version_no + 1;
  await c.env.DB.batch([
    c.env.DB
      .prepare(
        `INSERT INTO document_versions (id, document_id, version_no, field_data_json, created_by, created_at)
         VALUES (?,?,?,?,?,?)`
      )
      .bind(uuid(), document.id, newNo, source.field_data_json, user.id, now),
    c.env.DB
      .prepare('UPDATE generated_documents SET current_version_no = ?, updated_at = ? WHERE id = ?')
      .bind(newNo, now, document.id)
  ]);
  return ok(c, { restored_from: versionNo, new_version_no: newNo });
});

/* ── Attachments (R2) ──────────────────────────────────────────── */
/* Static /attachments/... paths are registered BEFORE /:id/attachments
   so they take precedence in Hono's routing order.                 */

documents.get('/attachments/:attId/download', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const att = await c.env.DB
    .prepare(
      `SELECT a.id, a.r2_key, a.file_name, a.mime_type, a.size_bytes, d.user_id AS owner_user_id
         FROM document_attachments a
         JOIN generated_documents d ON d.id = a.document_id
        WHERE a.id = ?`
    )
    .bind(c.req.param('attId'))
    .first<{
      id: string;
      r2_key: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      owner_user_id: string;
    }>();
  if (!att) throw new AppError('NOT_FOUND', 'Attachment not found');
  if (att.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this attachment');
  }
  return downloadFromBucket(c.env.BUCKET, att.r2_key, att.file_name, att.mime_type, att.size_bytes);
});

documents.delete('/attachments/:attId', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const att = await c.env.DB
    .prepare(
      `SELECT a.id, a.r2_key, d.user_id AS owner_user_id
         FROM document_attachments a
         JOIN generated_documents d ON d.id = a.document_id
        WHERE a.id = ?`
    )
    .bind(c.req.param('attId'))
    .first<{ id: string; r2_key: string; owner_user_id: string }>();
  if (!att) throw new AppError('NOT_FOUND', 'Attachment not found');
  if (att.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this attachment');
  }
  await c.env.BUCKET.delete(att.r2_key);
  await c.env.DB.prepare('DELETE FROM document_attachments WHERE id = ?').bind(att.id).run();
  return ok(c, { deleted: true, id: att.id });
});

/* ── Delete a document (owner or admin) ─────────────────────────
     Drafts AND generated documents can be removed: every version
     row, generated file and attachment is purged from D1 and R2. */

documents.delete('/:id', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));

  /* best-effort R2 cleanup for generated files + uploaded attachments */
  const fileKeys = (
    await c.env.DB
      .prepare('SELECT r2_key FROM document_files WHERE document_id = ?')
      .bind(document.id)
      .all<{ r2_key: string }>()
  ).results;
  const attKeys = (
    await c.env.DB
      .prepare('SELECT r2_key FROM document_attachments WHERE document_id = ?')
      .bind(document.id)
      .all<{ r2_key: string }>()
  ).results;
  for (const row of [...fileKeys, ...attKeys]) {
    try {
      await c.env.BUCKET.delete(row.r2_key);
    } catch {
      /* R2 already gone — continue */
    }
  }

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM document_files WHERE document_id = ?').bind(document.id),
    c.env.DB.prepare('DELETE FROM document_attachments WHERE document_id = ?').bind(document.id),
    c.env.DB.prepare('DELETE FROM document_versions WHERE document_id = ?').bind(document.id),
    c.env.DB.prepare('DELETE FROM generated_documents WHERE id = ?').bind(document.id)
  ]);

  return ok(c, { deleted: true, id: document.id, title: document.title });
});

documents.post('/:id/attachments', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');

  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) {
    throw new AppError('VALIDATION_ERROR', "Multipart field 'file' is required");
  }
  const attachmentType =
    typeof body['attachment_type'] === 'string' && body['attachment_type'].trim() !== ''
      ? body['attachment_type'].trim().slice(0, 50)
      : 'supporting';

  const { ext, mime } = validateUpload({ name: file.name, type: file.type, size: file.size });
  await verifyUploadContent(file, ext);
  const key = buildDocumentAttachmentKey(document.id, file.name);
  await c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });

  const id = uuid();
  await c.env.DB
    .prepare(
      `INSERT INTO document_attachments
         (id, document_id, r2_key, file_name, mime_type, size_bytes, attachment_type, uploaded_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    .bind(id, document.id, key, file.name, mime, file.size, attachmentType, user.id, new Date().toISOString())
    .run();

  const row = await c.env.DB
    .prepare('SELECT * FROM document_attachments WHERE id = ?')
    .bind(id)
    .first();
  return ok(c, row, null, 201);
});

documents.get('/:id/attachments', async (c) => {
  const document = await loadDocument(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM document_attachments WHERE document_id = ? ORDER BY created_at DESC')
      .bind(document.id)
      .all()
  ).results;
  return ok(c, rows);
});

export default documents;
