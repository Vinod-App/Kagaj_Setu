/* ── /api/v1/templates — dynamic template engine (Phase 4)
--     GET  /               public list (latest version status)
--     GET  /:key           full spec, ?version=N for a specific one
--     GET  /:key/versions  version history
--     POST /               admin — create template + version 1 (draft)
--     PUT  /:key/spec      admin — save a new draft version of the spec
--     POST /:key/status    admin — lifecycle transitions:
--                            draft → reviewed → approved → archived
--     (legacy field-level endpoints kept for compatibility)
     ───────────────────────────────────────────────────────────── */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, Bi } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { biSchema, parseBi, parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { requireAuth, requireRole } from '../lib/auth';
import { uuid } from '../lib/ids';
import { templateSpecSchema } from '../lib/engine/types';
import { TEMPLATE_VERSION_STATUSES } from '../lib/engine/types';

const templates = new Hono<AppEnv>();

interface TemplateRow {
  id: string;
  service_id: string | null;
  code: string;
  title_json: string;
  description_json: string | null;
  file_format: string;
  is_active: number;
  doc_type: string | null;
  current_version_no: number | null;
  created_at: string;
  updated_at: string | null;
}

interface VersionRow {
  id: string;
  template_id: string;
  version_no: number;
  changelog: string | null;
  body_template_json: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
}

function mapVersion(row: VersionRow, withSpec = false) {
  const base = {
    id: row.id,
    template_id: row.template_id,
    version_no: row.version_no,
    changelog: row.changelog,
    status: row.status,
    reviewed_by: row.reviewed_by,
    reviewed_at: row.reviewed_at,
    approved_by: row.approved_by,
    approved_at: row.approved_at,
    published_at: row.published_at,
    created_at: row.created_at
  };
  if (withSpec) return { ...base, spec: parseJson<Record<string, unknown>>(row.body_template_json ?? '{}', {}) };
  return base;
}

/** Latest non-archived version info per template (single scalar each). */
const LATEST_STATUS_SUBQUERY = `
  SELECT v.status FROM document_template_versions v
   WHERE v.template_id = t.id AND v.status != 'archived'
   ORDER BY v.version_no DESC LIMIT 1`;
const LATEST_VERSIONNO_SUBQUERY = `
  SELECT v.version_no FROM document_template_versions v
   WHERE v.template_id = t.id AND v.status != 'archived'
   ORDER BY v.version_no DESC LIMIT 1`;

/* ── Public list ─────────────────────────────────────────────── */
templates.get('/', async (c) => {
  const p = parsePagination(c);
  const serviceId = c.req.query('service_id');
  const status = c.req.query('status');

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (serviceId) {
    /* accept either the service id or its slug */
    where.push('(t.service_id = ? OR t.service_id = (SELECT id FROM services WHERE slug = ?))');
    params.push(serviceId, serviceId);
  }
  if (status && (TEMPLATE_VERSION_STATUSES as readonly string[]).includes(status)) {
    where.push('EXISTS (SELECT 1 FROM document_template_versions v2 WHERE v2.template_id = t.id AND v2.status = ? AND v2.status != \'archived\')');
    params.push(status);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM document_templates t WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT t.*, (${LATEST_STATUS_SUBQUERY}) AS latest_status,
                (${LATEST_VERSIONNO_SUBQUERY}) AS latest_version_no
           FROM document_templates t
          WHERE ${whereSql}
          ORDER BY t.created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all<TemplateRow & { latest_status: string | null; latest_version_no: number | null }>()
  ).results;

  return ok(
    c,
    rows.map((row) => ({
      id: row.id,
      service_id: row.service_id,
      code: row.code,
      title: parseBi(row.title_json),
      description: row.description_json ? parseBi(row.description_json) : null,
      file_format: row.file_format,
      doc_type: row.doc_type ?? 'application',
      is_active: row.is_active,
      status: row.latest_status,
      version_no: row.latest_version_no,
      created_at: row.created_at,
      updated_at: row.updated_at
    })),
    buildMeta(p, total)
  );
});

/* ── Detail (full spec) ──────────────────────────────────────── */
templates.get('/:id/versions', async (c) => {
  const key = c.req.param('id');
  const tpl = await c.env.DB
    .prepare('SELECT id FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<{ id: string }>();
  if (!tpl) throw new AppError('NOT_FOUND', 'Template not found');
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version_no DESC')
      .bind(tpl.id)
      .all<VersionRow>()
  ).results;
  return ok(c, rows.map((r) => mapVersion(r, true)));
});

templates.get('/:id', async (c) => {
  const key = c.req.param('id');
  const row = await c.env.DB
    .prepare('SELECT * FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<TemplateRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Template not found');

  const versionNoParam = c.req.query('version');
  const publishedParam = c.req.query('published');
  const wantPublished = publishedParam === '1' || publishedParam === 'true';
  const versions = (
    await c.env.DB
      .prepare('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version_no DESC')
      .bind(row.id)
      .all<VersionRow>()
  ).results;

  /* ?published=1 (public preview / editor / generator views) resolves
     the latest APPROVED version so a newer draft cannot shadow the
     published template; admin console keeps the latest non-archived
     version (including drafts under review). */
  const current = versionNoParam
    ? versions.find((v) => v.version_no === Number(versionNoParam))
    : wantPublished
      ? versions.find((v) => v.status === 'approved') ?? versions.find((v) => v.status !== 'archived') ?? versions[0]
      : versions.find((v) => v.status !== 'archived') ?? versions[0];
  if (!current) throw new AppError('NOT_FOUND', 'Template version not found');

  /* the old shape exposed fields[] rows; Phase 4 specs carry fields
     inside the spec JSON — return both for full compatibility */
  const fieldRows = (
    await c.env.DB
      .prepare('SELECT * FROM document_fields WHERE template_id = ? ORDER BY sort_order ASC, field_key ASC')
      .bind(row.id)
      .all()
  ).results;

  return ok(c, {
    template: {
      id: row.id,
      service_id: row.service_id,
      code: row.code,
      title: parseBi(row.title_json),
      description: row.description_json ? parseBi(row.description_json) : null,
      file_format: row.file_format,
      doc_type: row.doc_type ?? 'application',
      is_active: row.is_active,
      current_version_no: current.version_no,
      created_at: row.created_at,
      updated_at: row.updated_at
    },
    spec: parseJson<Record<string, unknown>>(current.body_template_json ?? '{}', {}),
    status: current.status,
    version: mapVersion(current),
    versions: versions.map((v) => mapVersion(v)),
    fields: fieldRows
  });
});

/* ── Admin: create template + version 1 (draft) ─────────────── */

const createTemplateSchema = z.object({
  service_id: z.string().optional(),
  code: z.string().regex(/^[A-Za-z0-9._-]+$/, 'code must be alphanumeric/._-'),
  title: biSchema,
  description: biSchema.optional(),
  doc_type: z.enum(['application', 'agreement', 'minutes', 'moa', 'aoa', 'deed', 'letter', 'declaration', 'other']).optional(),
  spec: z.record(z.string(), z.unknown()).optional()
});

templates.post('/', requireAuth, requireRole('admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createTemplateSchema);
  const db = c.env.DB;

  const exists = await db.prepare('SELECT id FROM document_templates WHERE code = ?').bind(body.code).first();
  if (exists) throw new AppError('CONFLICT', `Template code '${body.code}' already exists`);

  let serviceId: string | null = null;
  if (body.service_id) {
    const service = await db
      .prepare('SELECT id FROM services WHERE id = ? OR slug = ?')
      .bind(body.service_id, body.service_id)
      .first<{ id: string }>();
    if (!service) throw new AppError('NOT_FOUND', 'Service not found');
    serviceId = service.id;
  }

  /* validate the spec when provided */
  let specJson: string | null = null;
  if (body.spec) {
    const parsed = templateSpecSchema.safeParse(body.spec);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 'Invalid template spec', { details: parsed.error.issues.slice(0, 8) });
    }
    specJson = JSON.stringify(parsed.data);
  }

  const id = uuid();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO document_templates
           (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
         VALUES (?,?,?,?,?,'both',1,?,1,?,?)`
      )
      .bind(id, serviceId, body.code, JSON.stringify(body.title), body.description ? JSON.stringify(body.description) : null, body.doc_type ?? 'application', now, now),
    db
      .prepare(
        `INSERT INTO document_template_versions (id, template_id, version_no, changelog, body_template_json, status, created_at)
         VALUES (?,?,?,?,?, 'draft', ?)`
      )
      .bind(uuid(), id, 1, 'Created via admin console', specJson, now)
  ]);

  const row = await db.prepare('SELECT * FROM document_templates WHERE id = ?').bind(id).first<TemplateRow>();
  return ok(c, row ? { ...row, title: parseBi(row.title_json) } : null, null, 201);
});

/* ── Admin: save a new draft version of the spec ─────────────── */

const saveSpecSchema = z.object({
  spec: z.record(z.string(), z.unknown()),
  changelog: z.string().max(500).optional(),
  doc_type: z.enum(['application', 'agreement', 'minutes', 'moa', 'aoa', 'deed', 'letter', 'declaration', 'other']).optional(),
  title: biSchema.optional()
});

templates.put('/:id/spec', requireAuth, requireRole('admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const key = c.req.param('id');
  const db = c.env.DB;
  const tpl = await db
    .prepare('SELECT * FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<TemplateRow>();
  if (!tpl) throw new AppError('NOT_FOUND', 'Template not found');

  const body = await parseJsonBody(c, saveSpecSchema);
  const parsed = templateSpecSchema.safeParse(body.spec);
  if (!parsed.success) {
    throw new AppError('VALIDATION_ERROR', 'Invalid template spec', { details: parsed.error.issues.slice(0, 8) });
  }

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(version_no), 0) AS m FROM document_template_versions WHERE template_id = ?')
    .bind(tpl.id)
    .first<{ m: number }>();
  const versionNo = (maxRow?.m ?? 0) + 1;
  const now = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO document_template_versions (id, template_id, version_no, changelog, body_template_json, status, created_at)
         VALUES (?,?,?,?,?, 'draft', ?)`
      )
      .bind(uuid(), tpl.id, versionNo, body.changelog ?? 'Spec updated via admin console', JSON.stringify(parsed.data), now),
    db
      .prepare('UPDATE document_templates SET current_version_no = ?, doc_type = COALESCE(?, doc_type), title_json = COALESCE(?, title_json), updated_at = ? WHERE id = ?')
      .bind(versionNo, body.doc_type ?? null, body.title ? JSON.stringify(body.title) : null, now, tpl.id)
  ]);

  return ok(c, { template_id: tpl.id, version_no: versionNo, status: 'draft', saved_at: now }, null, 201);
});

/* ── Admin: lifecycle transitions ────────────────────────────── */
/*  draft → reviewed      : any staff admin (self-review request)
    reviewed → approved  : admin/super_admin only (publication gate)
    approved → archived  : admin
    approved → reviewed  : admin (pull back for changes)
    archived → reviewed  : admin (revive)                             */

const statusSchema = z.object({
  status: z.enum(TEMPLATE_VERSION_STATUSES),
  changelog: z.string().max(500).optional(),
  version_no: z.number().int().min(1).optional()
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ['reviewed', 'archived'],
  reviewed: ['approved', 'draft', 'archived'],
  approved: ['archived', 'reviewed'],
  archived: ['reviewed']
};

templates.post('/:id/status', requireAuth, requireRole('admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const key = c.req.param('id');
  const db = c.env.DB;
  const body = await parseJsonBody(c, statusSchema);

  const tpl = await db
    .prepare('SELECT id FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<{ id: string }>();
  if (!tpl) throw new AppError('NOT_FOUND', 'Template not found');

  const current = (
    await db
      .prepare('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version_no DESC LIMIT 1')
      .bind(tpl.id)
      .all<VersionRow>()
  ).results[0];
  if (!current) throw new AppError('NOT_FOUND', 'Template has no versions');

  if (body.version_no && body.version_no !== current.version_no) {
    throw new AppError('CONFLICT', `Only the latest version (v${current.version_no}) can transition`);
  }
  if (current.status === body.status) {
    throw new AppError('CONFLICT', `Version is already '${body.status}'`);
  }
  if (!(ALLOWED_TRANSITIONS[current.status] ?? []).includes(body.status)) {
    throw new AppError('CONFLICT', `Transition '${current.status}' → '${body.status}' is not allowed`);
  }

  /* publication gate — only admin / super_admin may approve */
  const isSeniorAdmin = user.roles.includes('admin') || user.roles.includes('super_admin');
  if (body.status === 'approved' && !isSeniorAdmin) {
    throw new AppError('FORBIDDEN', 'Only administrators can approve templates for publication');
  }

  const now = new Date().toISOString();
  const sets: string[] = ['status = ?', 'changelog = COALESCE(?, changelog)'];
  const params: unknown[] = [body.status, body.changelog ?? null];
  if (body.status === 'reviewed') {
    sets.push('reviewed_by = ?', 'reviewed_at = ?');
    params.push(user.id, now);
  }
  if (body.status === 'approved') {
    sets.push('approved_by = ?', 'approved_at = ?', 'published_at = ?');
    params.push(user.id, now, now);
  }
  params.push(current.id);

  await db.prepare(`UPDATE document_template_versions SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  /* keep the template header in sync: current_version_no points at
     the latest approved version (falling back to the latest active
     one), and updated_at records the lifecycle change. Without this
     an approval left document_templates.current_version_no stale. */
  const active = await db
    .prepare(
      `SELECT version_no FROM document_template_versions
        WHERE template_id = ? AND status != 'archived'
        ORDER BY (status = 'approved') DESC, version_no DESC LIMIT 1`
    )
    .bind(tpl.id)
    .first<{ version_no: number }>();
  await db
    .prepare('UPDATE document_templates SET current_version_no = COALESCE(?, current_version_no), updated_at = ? WHERE id = ?')
    .bind(active?.version_no ?? null, now, tpl.id)
    .run();

  return ok(c, { template_id: tpl.id, version_no: current.version_no, status: body.status, changed_at: now });
});

/* ── Legacy admin: field rows (kept for compatibility) ───────── */

const createFieldSchema = z.object({
  field_key: z.string().regex(/^[a-z0-9_]+$/, 'field_key must be snake_case'),
  label: biSchema,
  field_type: z.enum(['text', 'textarea', 'number', 'date', 'select', 'checkbox', 'file']).optional(),
  is_required: z.boolean().optional(),
  validation: z.record(z.string(), z.unknown()).optional(),
  options: z.array(z.string()).optional(),
  group_name: z.string().max(100).optional(),
  sort_order: z.number().int().optional()
});

templates.post('/:id/fields', requireAuth, requireRole('admin'), async (c) => {
  const key = c.req.param('id');
  const db = c.env.DB;
  const template = await db
    .prepare('SELECT * FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<TemplateRow>();
  if (!template) throw new AppError('NOT_FOUND', 'Template not found');

  const body = await parseJsonBody(c, createFieldSchema);
  const exists = await db
    .prepare('SELECT id FROM document_fields WHERE template_id = ? AND field_key = ?')
    .bind(template.id, body.field_key)
    .first();
  if (exists) throw new AppError('CONFLICT', `Field '${body.field_key}' already exists on this template`);

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_fields
         (id, template_id, field_key, label_json, field_type, is_required, validation_json, options_json, group_name, sort_order, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      template.id,
      body.field_key,
      JSON.stringify(body.label),
      body.field_type ?? 'text',
      body.is_required ? 1 : 0,
      body.validation ? JSON.stringify(body.validation) : null,
      body.options ? JSON.stringify(body.options) : null,
      body.group_name ?? null,
      body.sort_order ?? 0,
      new Date().toISOString()
    )
    .run();

  const row = await db.prepare('SELECT * FROM document_fields WHERE id = ?').bind(id).first();
  return ok(c, row, null, 201);
});

/* ═══════════════════════════════════════════════════════════════
   Official master-DOCX template management (admin)

     GET  /:id/master-docx            download the original .docx
     GET  /:id/master-docx/reference  reference PDF (rendered from
                                      the master) for preview
     POST /:id/master-docx            upload an updated master DOCX
                                      → validated, stored in R2 and
                                      attached to a NEW draft version
                                      (existing versions keep their
                                      own file — version history)
     POST /:id/test-generate          render with sample/provided
                                      data; returns DOCX+PDF plus a
                                      structural comparison report
   ═══════════════════════════════════════════════════════════════ */

async function loadTemplateRow(db: import('../types').D1Database, key: string): Promise<TemplateRow> {
  const template = await db
    .prepare('SELECT * FROM document_templates WHERE id = ? OR code = ?')
    .bind(key, key)
    .first<TemplateRow>();
  if (!template) throw new AppError('NOT_FOUND', 'Template not found');
  return template;
}

async function loadCurrentSpec(db: import('../types').D1Database, templateId: string) {
  const version = (
    await db
      .prepare("SELECT * FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(templateId)
      .all<VersionRow>()
  ).results[0];
  if (!version) throw new AppError('NOT_FOUND', 'Template has no active version');
  const parsed = templateSpecSchema.safeParse(parseJson<Record<string, unknown>>(version.body_template_json ?? '{}', {}));
  if (!parsed.success) throw new AppError('INTERNAL_ERROR', 'Template spec is invalid');
  return { version, spec: parsed.data };
}

/* ── download the original master DOCX ───────────────────────── */
templates.get('/:id/master-docx', requireAuth, requireRole('admin'), async (c) => {
  const template = await loadTemplateRow(c.env.DB, c.req.param('id'));
  const { spec } = await loadCurrentSpec(c.env.DB, template.id);
  const config = spec.masterDocx;
  if (!config) throw new AppError('NOT_FOUND', 'This template has no master DOCX');
  const obj = await c.env.BUCKET.get(config.r2Key);
  if (!obj) throw new AppError('NOT_FOUND', 'Master DOCX file is missing from storage');
  const bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${template.code}-master-v${config.masterVersion}.docx"`
  });
});

/* ── reference PDF (view original format) ─────────────────────── */
templates.get('/:id/master-docx/reference', requireAuth, requireRole('admin'), async (c) => {
  const template = await loadTemplateRow(c.env.DB, c.req.param('id'));
  const { spec } = await loadCurrentSpec(c.env.DB, template.id);
  const config = spec.masterDocx;
  if (!config) throw new AppError('NOT_FOUND', 'This template has no master DOCX');
  const refKey = config.referenceR2Key ?? config.r2Key.replace(/\.docx$/, '-reference.pdf');
  const obj = await c.env.BUCKET.get(refKey);
  if (!obj) throw new AppError('NOT_FOUND', 'Reference PDF is missing from storage');
  const bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${template.code}-master-v${config.masterVersion}-reference.pdf"`
  });
});

/* ── upload an updated master DOCX (creates a new draft version) ── */
templates.post('/:id/master-docx', requireAuth, requireRole('admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const template = await loadTemplateRow(c.env.DB, c.req.param('id'));
  const db = c.env.DB;

  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) throw new AppError('VALIDATION_ERROR', "Multipart field 'file' (the .docx) is required");
  if (file.size > 15 * 1024 * 1024) throw new AppError('VALIDATION_ERROR', 'Master DOCX exceeds 15 MB');
  if (!/\.docx$/i.test(file.name)) throw new AppError('VALIDATION_ERROR', 'Only .docx files are accepted');

  const changelog = typeof body['changelog'] === 'string' && body['changelog'].trim() !== ''
    ? body['changelog'].trim().slice(0, 500)
    : 'Updated master DOCX upload';

  const { spec } = await loadCurrentSpec(db, template.id);
  const config = spec.masterDocx;

  const { verifyUploadContent } = await import('../lib/storage');
  await verifyUploadContent(file, 'docx');
  const bytes = new Uint8Array(await file.arrayBuffer());

  /* validate the uploaded file against the bindings BEFORE storing */
  const { readMasterDocumentXml, validateMasterBindings, sha256Hex, derivePlaceholderBindings, mergePlaceholderBindings } = await import('../lib/engine/master-docx');
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(bytes);
  } catch (error) {
    throw new AppError('VALIDATION_ERROR', 'The uploaded file is not a valid DOCX', { details: [String(error)] });
  }

  /* templates without a masterDocx config yet can attach their first
     master here: every {{placeholder}} token in the file becomes a
     single-value binding (editable later in JSON mode). For later
     uploads, merge any NEW placeholders the updated file introduces
     into the existing binding list so they render instead of staying
     literal in the output. */
  let bindings;
  let bindingsCreated = 0;
  if (config) {
    const merged = mergePlaceholderBindings(masterXml, config.bindings);
    bindings = merged.bindings;
    bindingsCreated = merged.added.length;
  } else {
    bindings = derivePlaceholderBindings(masterXml);
    bindingsCreated = bindings.length;
    if (bindings.length === 0) {
      throw new AppError('VALIDATION_ERROR', 'No {{placeholder}} tokens were found in this DOCX — add at least one placeholder (e.g. {{company_name}}) before attaching it as a master file');
    }
  }

  const missing = validateMasterBindings(masterXml, bindings);
  if (missing.length > 0) {
    throw new AppError('VALIDATION_ERROR', 'The uploaded DOCX does not contain the bound placeholder texts — nothing was stored', {
      details: missing.map((token) => `Binding "${token}" text not found`)
    });
  }

  /* store: new immutable copy for the new version */
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(template.id)
      .first<{ next: number }>()
  )!.next;
  const masterKey = `templates/master/${template.code}/v${nextVersionNo}/master.docx`;
  await c.env.BUCKET.put(masterKey, bytes.buffer as ArrayBuffer, {
    httpMetadata: { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
  });

  /* reference PDF from the very same file (fidelity proof) */
  const { convertDocxToPdf } = await import('../lib/engine/docxpdf-registry');
  const { hasDocxPdfRenderer } = await import('../lib/engine/docxpdf-registry');
  let referenceKey: string | undefined;
  if (hasDocxPdfRenderer(c.env)) {
    const refBytes = await convertDocxToPdf(bytes, c.env);
    referenceKey = `templates/master/${template.code}/v${nextVersionNo}/reference.pdf`;
    await c.env.BUCKET.put(referenceKey, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
  }

  const newSpec = {
    ...spec,
    masterDocx: {
      ...(config ?? { masterVersion: '1.0', bindings }),
      r2Key: masterKey,
      referenceR2Key: referenceKey,
      masterVersion: config?.masterVersion ?? '1.0',
      sha256: await sha256Hex(bytes),
      bindings
    }
  };
  const specJson = JSON.stringify(newSpec);

  const now = new Date().toISOString();
  const versionId = uuid();
  await db
    .prepare(
      `INSERT INTO document_template_versions
         (id, template_id, version_no, changelog, body_template_json, status, created_at)
       VALUES (?,?,?,?,?,'draft',?)`
    )
    .bind(versionId, template.id, nextVersionNo, changelog, specJson, now)
    .run();

  return ok(c, {
    template_id: template.id,
    version_no: nextVersionNo,
    status: 'draft',
    master_r2_key: masterKey,
    reference_r2_key: referenceKey ?? null,
    bindings_created: bindingsCreated,
    message: 'Master DOCX stored on a new DRAFT version — review and approve it to publish'
  }, null, 201);
});

/* ── test generation (no document rows, no billing) ───────────── */
const testGenerateSchema = z.object({
  data: z.record(z.string(), z.unknown()).optional()
});

templates.post('/:id/test-generate', requireAuth, requireRole('admin'), async (c) => {
  const template = await loadTemplateRow(c.env.DB, c.req.param('id'));
  const { spec } = await loadCurrentSpec(c.env.DB, template.id);
  const config = spec.masterDocx;
  if (!config) throw new AppError('VALIDATION_ERROR', 'This template has no master DOCX (test generation applies to master templates)');

  const body = await parseJsonBody(c, testGenerateSchema);
  let data = body.data as Record<string, unknown> | undefined;

  /* built-in QA sample when no data is provided — derived FROM THE
     SPEC so it stays consistent with whatever the template binds
     (capital ÷ nominal = shares; shareholder rows carry every
     required column; lists get two entries). Clearly marked as
     परीक्षण (test) values. */
  if (!data) {
    data = {};
    for (const b of config.bindings) {
      if (data[b.fromField] !== undefined) continue;
      const field = spec.fields.find((f) => f.key === b.fromField);
      const key = b.fromField;
      if (b.repeatMode === 'tableRows' || field?.type === 'repeating_table') {
        const row: Record<string, string> = {};
        for (const col of field?.tableColumns ?? []) {
          if (col.key.toLowerCase().includes('share')) row[col.key] = '1000';
          else if (col.type === 'number' || col.type === 'currency') row[col.key] = '1000';
          else row[col.key] = `परीक्षण ${col.label.ne.replace(/\s*\([^)]*\)\s*/g, '').slice(0, 14)}`;
        }
        data[key] = [row];
        continue;
      }
      if (b.repeatMode === 'listBlock' && b.founderNameColumn) {
        data[key] = [{ [b.founderNameColumn]: 'परीक्षण संचालक', address: 'काठमाडौं', citizenship_no: '१२-३४-५६', citizenship_district: 'काठमाडौं' }];
        continue;
      }
      if (field?.type === 'objectives' || b.repeatMode === 'listBlock') {
        data[key] = [
          'परीक्षण उद्देश्य — यही पाठ ढाँचा परीक्षणका लागि मात्र हो ।',
          'थप परीक्षण उद्देश्य — वास्तविक निर्गमनमा आगन्तुकका उद्देश्य छापिन्छन् ।'
        ];
        continue;
      }
      if (field?.type === 'date') { data[key] = '2083-08-15'; continue; }
      if (field?.type === 'currency' || field?.type === 'number') {
        data[key] = key.toLowerCase().includes('nominal') ? '100' : '100000';
        continue;
      }
      if (field?.type === 'dropdown') { data[key] = field.options?.[0]?.value ?? 'test'; continue; }
      data[key] = 'परीक्षण मान';
    }
  }

  const { loadMasterTemplateBytes } = await import('../lib/engine/service');
  const { renderMasterDocx } = await import('../lib/engine/master-docx');
  const masterBytes = await loadMasterTemplateBytes(c.env.BUCKET, config);
  const rendered = renderMasterDocx(masterBytes, config, data, spec);

  /* structural comparison master vs output */
  const { readMasterDocumentXml } = await import('../lib/engine/master-docx');
  const masterXml = readMasterDocumentXml(masterBytes);
  const { unzipSync, strFromU8 } = await import('fflate');
  const outXml = strFromU8(unzipSync(rendered.bytes)['word/document.xml']);
  const sect = (x: string) => (x.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/) ?? [''])[0];
  const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean =>
    a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);
  const checks = {
    paragraph_count_master: (masterXml.match(/<w:p\s/g) ?? []).length,
    paragraph_count_output: (outXml.match(/<w:p\s/g) ?? []).length,
    sect_pr_identical: sect(masterXml) === sect(outXml),
    styles_identical: bytesEqual(unzipSync(masterBytes)['word/styles.xml'], unzipSync(rendered.bytes)['word/styles.xml']),
    replacements: rendered.replacements
  };

  const { convertDocxToPdf, hasDocxPdfRenderer } = await import('../lib/engine/docxpdf-registry');
  const pdf = hasDocxPdfRenderer(c.env) ? await convertDocxToPdf(rendered.bytes, c.env) : null;

  const toB64 = (u8: Uint8Array): string => {
    let bin = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < u8.length; i += CHUNK) bin += String.fromCharCode(...u8.subarray(i, i + CHUNK));
    return btoa(bin);
  };

  return ok(c, {
    template_code: template.code,
    master_version: config.masterVersion,
    founder_count: rendered.founderCount,
    checks,
    docx_base64: toB64(rendered.bytes),
    pdf_base64: pdf ? toB64(pdf) : null,
    pdf_available: pdf !== null
  });
});

export default templates;
