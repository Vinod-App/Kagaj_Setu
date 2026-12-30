/* ═══════════════════════════════════════════════════════════════
   /api/v1/services — public catalogue + admin management
   ───────────────────────────────────────────────────────────────
   Public
     GET /services                filters: q (bilingual — title, desc,
                                  office name, category label), category,
                                  office, free, is_active, all (admin)
                                  sort: popularity | price_npr |
                                  processing_minutes | title_json |
                                  created_at (recent)
     GET /services/:slug          full detail incl. purpose, eligibility,
                                  attachments + resolved related services

   Admin (session + admin role)
     POST   /services             create (full Phase-3 detail set)
     PATCH  /services/:slug       update any field (active toggle =
                                  publish/unpublish, free/paid, price…)
     DELETE /services/:slug
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, Bi, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { biSchema, parseBi, parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, orderClause, parseFlag, parsePagination, parseSort, searchParam } from '../lib/pagination';
import { requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';

const services = new Hono<AppEnv>();

const SERVICE_SORT_WHITELIST = ['popularity', 'price_npr', 'processing_minutes', 'title_json', 'created_at'] as const;

interface ServiceRow {
  id: string;
  slug: string;
  category_id: string;
  office_id: string;
  icon: string | null;
  title_json: string;
  desc_json: string;
  tag_json: string | null;
  is_free: number;
  price_npr: number;
  pricing_type: 'free' | 'paid' | 'subscription_included' | 'pay_per_document';
  unlimited_free: number;
  processing_minutes: number | null;
  docs_generated: number;
  requirements_json: string;
  steps_json: string;
  faq_json: string;
  purpose_json: string | null;
  eligibility_json: string | null;
  attachments_json: string;
  related_json: string;
  popularity: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string | null;
  cat_slug: string;
  office_short: string;
}

/** Map a joined service row to the frontend `Service` shape (+ detail fields). */
function mapService(row: ServiceRow, includeDetail = false) {
  const base = {
    id: row.id,
    slug: row.slug,
    cat: row.cat_slug,
    icon: row.icon,
    title: parseBi(row.title_json),
    office: row.office_short,
    desc: parseBi(row.desc_json),
    free: row.is_free,
    price: row.price_npr,
    pricing_type: row.pricing_type,
    unlimited_free: row.unlimited_free === 1,
    mins: row.processing_minutes,
    tag: row.tag_json ? parseBi(row.tag_json) : null,
    docs: row.docs_generated,
    requirements: parseJson<Bi[]>(row.requirements_json, []),
    steps: parseJson<Bi[]>(row.steps_json, []),
    faq: parseJson<{ q: Bi; a: Bi }[]>(row.faq_json, []),
    is_active: row.is_active === 1,
    popularity: row.popularity,
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
  if (!includeDetail) return base;
  return {
    ...base,
    purpose: row.purpose_json ? parseBi(row.purpose_json) : null,
    eligibility: row.eligibility_json ? parseBi(row.eligibility_json) : null,
    attachments: parseJson<Bi[]>(row.attachments_json, []),
    related: parseJson<string[]>(row.related_json, [])
  };
}

const SERVICE_SELECT = `
  SELECT s.id, s.slug, s.category_id, s.office_id, s.icon, s.title_json, s.desc_json, s.tag_json,
         s.is_free, s.price_npr, s.pricing_type, s.unlimited_free, s.processing_minutes, s.docs_generated,
         s.requirements_json, s.steps_json, s.faq_json,
         s.purpose_json, s.eligibility_json, s.attachments_json, s.related_json,
         s.popularity, s.is_active, s.sort_order, s.created_at, s.updated_at,
         cat.slug AS cat_slug, off.short_code AS office_short
    FROM services s
    JOIN service_categories cat ON cat.id = s.category_id
    JOIN government_offices off ON off.id = s.office_id
`;

/* ── GET /services — catalogue + database-backed search ─────── */
services.get('/', async (c) => {
  const p = parsePagination(c);
  const sort = parseSort(c, SERVICE_SORT_WHITELIST);
  const category = c.req.query('category');
  const office = c.req.query('office');
  const q = searchParam(c);
  const free = parseFlag(c, 'free');
  const all = parseFlag(c, 'all') === 1; /* admin: include inactive */
  const isActive = parseFlag(c, 'is_active') ?? (all ? null : 1);

  const where: string[] = [];
  const params: unknown[] = [];
  if (isActive !== null) {
    where.push('s.is_active = ?');
    params.push(isActive);
  }
  if (category) {
    where.push('cat.slug = ?');
    params.push(category);
  }
  if (office) {
    where.push('off.short_code = ?');
    params.push(office);
  }
  if (q) {
    /* Bilingual search: title, description, office name and category
       label are all stored as {en, ne} JSON — a LIKE over the raw
       column matches both languages at once. */
    where.push('(s.title_json LIKE ? OR s.desc_json LIKE ? OR off.name_json LIKE ? OR cat.label_json LIKE ?)');
    params.push(q, q, q, q);
  }
  if (free !== null) {
    where.push('s.is_free = ?');
    params.push(free);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const total =
    (
      await c.env.DB
        .prepare(
          `SELECT COUNT(*) AS n
             FROM services s
             JOIN service_categories cat ON cat.id = s.category_id
             JOIN government_offices off ON off.id = s.office_id
            ${whereSql}`
        )
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const order = orderClause(sort, 'ORDER BY s.sort_order ASC, s.slug ASC', 's');
  const rows = (
    await c.env.DB
      .prepare(`${SERVICE_SELECT} ${whereSql} ${order} LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all<ServiceRow>()
  ).results;

  return ok(c, rows.map((row) => mapService(row)), buildMeta(p, total));
});

/* ── GET /services/:slug — public detail with related services ─ */
services.get('/:slug', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.DB
    .prepare(`${SERVICE_SELECT} WHERE s.slug = ?`)
    .bind(slug)
    .first<ServiceRow>();
  if (!row || row.is_active !== 1) throw new AppError('NOT_FOUND', `Service '${slug}' not found`);

  const detail = mapService(row, true) as ReturnType<typeof mapService> & {
    purpose: Bi | null;
    eligibility: Bi | null;
    attachments: Bi[];
    related: string[];
  };

  /* resolve related slugs into lightweight service summaries */
  const relatedSlugs = detail.related.filter((s) => s !== slug);
  let related_services: unknown[] = [];
  if (relatedSlugs.length > 0) {
    const placeholders = relatedSlugs.map(() => '?').join(',');
    const relatedRows = (
      await c.env.DB
        .prepare(`${SERVICE_SELECT} WHERE s.slug IN (${placeholders}) AND s.is_active = 1`)
        .bind(...relatedSlugs)
        .all<ServiceRow>()
    ).results;
    related_services = relatedRows.map((r) => mapService(r));
  }

  return ok(c, { ...detail, related_services });
});

/* ── Admin: create / update / delete ─────────────────────────── */

const serviceWriteSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case').optional(),
  cat: z.string().min(1, 'cat (category slug) is required').optional(),
  office: z.string().min(1, 'office (short_code) is required').optional(),
  icon: z.string().max(60).nullable().optional(),
  title: biSchema.optional(),
  desc: biSchema.optional(),
  purpose: biSchema.nullable().optional(),
  eligibility: biSchema.nullable().optional(),
  free: z.boolean().optional(),
  price: z.number().int().min(0).optional(),
  pricing_type: z.enum(['free', 'paid', 'subscription_included', 'pay_per_document']).optional(),
  unlimited_free: z.boolean().optional(),
  mins: z.number().int().min(0).nullable().optional(),
  tag: biSchema.nullable().optional(),
  docs: z.number().int().min(0).optional(),
  requirements: z.array(biSchema).optional(),
  attachments: z.array(biSchema).optional(),
  steps: z.array(biSchema).optional(),
  related: z.array(z.string().regex(/^[a-z0-9-]+$/)).optional(),
  faq: z.array(z.object({ q: biSchema, a: biSchema })).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional()
});

async function resolveCatalogRefs(
  db: D1Database,
  cat: string | undefined,
  office: string | undefined
): Promise<{ categoryId?: string; officeId?: string }> {
  const out: { categoryId?: string; officeId?: string } = {};
  if (cat) {
    const category = await db.prepare('SELECT id FROM service_categories WHERE slug = ?').bind(cat).first<{ id: string }>();
    if (!category) throw new AppError('NOT_FOUND', `Category '${cat}' not found`);
    out.categoryId = category.id;
  }
  if (office) {
    const officeRow = await db.prepare('SELECT id FROM government_offices WHERE short_code = ?').bind(office).first<{ id: string }>();
    if (!officeRow) throw new AppError('NOT_FOUND', `Office '${office}' not found`);
    out.officeId = officeRow.id;
  }
  return out;
}

/* POST /services — admin create */
services.post('/', requireAuth, requirePermission('services.create'), async (c) => {
  const CreateSchema = serviceWriteSchema.extend({ slug: z.string().regex(/^[a-z0-9-]+$/) });
  const body = await parseJsonBody(c, CreateSchema);
  const db = c.env.DB;

  if (!body.cat || !body.office || !body.title || !body.desc) {
    throw new AppError('VALIDATION_ERROR', 'slug, cat, office, title and desc are required');
  }

  const exists = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(body.slug).first();
  if (exists) throw new AppError('CONFLICT', `Service '${body.slug}' already exists`);

  const refs = await resolveCatalogRefs(db, body.cat, body.office);
  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').first<{ m: number }>())?.m ?? 0;

  const id = uuid();
  const now = new Date().toISOString();
  const resolvedPricingType = body.pricing_type ?? (body.free ? 'free' : 'paid');
  const resolvedIsFree = resolvedPricingType === 'free' ? 1 : 0;
  await db
    .prepare(
      `INSERT INTO services
         (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
          pricing_type, unlimited_free,
          processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
          purpose_json, eligibility_json, attachments_json, related_json,
          is_active, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      body.slug,
      refs.categoryId,
      refs.officeId,
      body.icon ?? 'file-text',
      JSON.stringify(body.title),
      JSON.stringify(body.desc),
      body.tag ? JSON.stringify(body.tag) : null,
      resolvedIsFree,
      resolvedIsFree === 1 ? 0 : (body.price ?? 0),
      resolvedPricingType,
      body.unlimited_free ? 1 : 0,
      body.mins ?? null,
      body.docs ?? 0,
      JSON.stringify(body.requirements ?? []),
      JSON.stringify(body.steps ?? []),
      JSON.stringify(body.faq ?? []),
      body.docs ?? 0,
      body.purpose ? JSON.stringify(body.purpose) : null,
      body.eligibility ? JSON.stringify(body.eligibility) : null,
      JSON.stringify(body.attachments ?? []),
      JSON.stringify(body.related ?? []),
      body.is_active === false ? 0 : 1,
      body.sort_order ?? maxOrder + 1,
      now,
      now
    )
    .run();

  const row = await db
    .prepare(`${SERVICE_SELECT} WHERE s.slug = ?`)
    .bind(body.slug)
    .first<ServiceRow>();
  return ok(c, row ? mapService(row, true) : null, null, 201);
});

/* PATCH /services/:slug — admin update (any subset of fields) */
services.patch('/:slug', requireAuth, requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, serviceWriteSchema);
  const db = c.env.DB;
  const slug = c.req.param('slug');

  const existing = await db
    .prepare(`${SERVICE_SELECT} WHERE s.slug = ?`)
    .bind(slug)
    .first<ServiceRow>();
  if (!existing) throw new AppError('NOT_FOUND', `Service '${slug}' not found`);

  const refs = await resolveCatalogRefs(db, body.cat, body.office);
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE services SET
         slug = ?,
         category_id = ?,
         office_id = ?,
         icon = ?,
         title_json = ?,
         desc_json = ?,
         tag_json = ?,
         is_free = ?,
         price_npr = ?,
         pricing_type = ?,
         unlimited_free = ?,
         processing_minutes = ?,
         docs_generated = ?,
         requirements_json = ?,
         steps_json = ?,
         faq_json = ?,
         purpose_json = ?,
         eligibility_json = ?,
         attachments_json = ?,
         related_json = ?,
         is_active = ?,
         sort_order = ?,
         updated_at = ?
       WHERE id = ?`
    )
    .bind(
      body.slug ?? existing.slug,
      refs.categoryId ?? existing.category_id,
      refs.officeId ?? existing.office_id,
      body.icon !== undefined ? body.icon : existing.icon,
      body.title ? JSON.stringify(body.title) : existing.title_json,
      body.desc ? JSON.stringify(body.desc) : existing.desc_json,
      body.tag !== undefined ? (body.tag ? JSON.stringify(body.tag) : null) : existing.tag_json,
      body.pricing_type !== undefined
        ? body.pricing_type === 'free' ? 1 : 0
        : body.free !== undefined
          ? body.free ? 1 : 0
          : existing.is_free,
      body.price ?? existing.price_npr,
      body.pricing_type !== undefined
        ? body.pricing_type
        : body.free !== undefined
          ? (body.free ? 'free' : (existing.pricing_type === 'free' ? 'paid' : existing.pricing_type))
          : existing.pricing_type,
      body.unlimited_free !== undefined ? (body.unlimited_free ? 1 : 0) : existing.unlimited_free,
      body.mins !== undefined ? body.mins : existing.processing_minutes,
      body.docs ?? existing.docs_generated,
      body.requirements ? JSON.stringify(body.requirements) : existing.requirements_json,
      body.steps ? JSON.stringify(body.steps) : existing.steps_json,
      body.faq ? JSON.stringify(body.faq) : existing.faq_json,
      body.purpose !== undefined ? (body.purpose ? JSON.stringify(body.purpose) : null) : existing.purpose_json,
      body.eligibility !== undefined ? (body.eligibility ? JSON.stringify(body.eligibility) : null) : existing.eligibility_json,
      body.attachments ? JSON.stringify(body.attachments) : existing.attachments_json,
      body.related ? JSON.stringify(body.related) : existing.related_json,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
      body.sort_order ?? existing.sort_order,
      now,
      existing.id
    )
    .run();

  const row = await db
    .prepare(`${SERVICE_SELECT} WHERE s.id = ?`)
    .bind(existing.id)
    .first<ServiceRow>();
  return ok(c, row ? mapService(row, true) : null);
});

/* DELETE /services/:slug — admin delete */
services.delete('/:slug', requireAuth, requirePermission('services.delete'), async (c) => {
  const db = c.env.DB;
  const slug = c.req.param('slug');
  const existing = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(slug).first<{ id: string }>();
  if (!existing) throw new AppError('NOT_FOUND', `Service '${slug}' not found`);

  await db.prepare('DELETE FROM services WHERE id = ?').bind(existing.id).run();
  return ok(c, { deleted: true, slug });
});

export default services;
