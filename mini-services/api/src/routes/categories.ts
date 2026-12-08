/* ═══════════════════════════════════════════════════════════════
   /api/v1/categories — service categories
   ───────────────────────────────────────────────────────────────
   Public
     GET /categories           active categories (frontend shape)
     GET /categories/all       admin: incl. inactive

   Admin
     POST   /categories        create
     PATCH  /categories/:id    edit (label, icon, order, active)
     DELETE /categories/:id    delete, or deactivate when services
                               still reference it
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { biSchema, parseBi, parseJsonBody } from '../lib/validation';
import { requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';

const categories = new Hono<AppEnv>();

interface CategoryRow {
  id: string;
  slug: string;
  label_json: string;
  icon: string | null;
  sort_order: number;
  is_active: number;
  created_at: string;
  updated_at: string | null;
  service_count?: number;
}

function mapCategory(row: CategoryRow) {
  return {
    id: row.slug, /* frontend shape: id === slug */
    db_id: row.id,
    slug: row.slug,
    label: parseBi(row.label_json),
    icon: row.icon ?? 'grid',
    is_active: row.is_active === 1,
    sort_order: row.sort_order,
    service_count: row.service_count ?? undefined
  };
}

/* GET /categories — public, active only */
categories.get('/', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT * FROM service_categories
          WHERE is_active = 1
          ORDER BY sort_order ASC, slug ASC`
      )
      .all<CategoryRow>()
  ).results;
  return ok(c, rows.map(mapCategory));
});

/* GET /categories/all — admin: full list with service counts */
categories.get('/all', requireAuth, requirePermission('services.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id) AS service_count
           FROM service_categories c
          ORDER BY c.is_active DESC, c.sort_order ASC, c.slug ASC`
      )
      .all<CategoryRow>()
  ).results;
  return ok(c, rows.map(mapCategory));
});

/* POST /categories — admin create */
const categorySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case'),
  label: biSchema,
  icon: z.string().max(60).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

categories.post('/', requireAuth, requirePermission('services.create'), async (c) => {
  const body = await parseJsonBody(c, categorySchema);
  const db = c.env.DB;

  const exists = await db.prepare('SELECT id FROM service_categories WHERE slug = ?').bind(body.slug).first();
  if (exists) throw new AppError('CONFLICT', `Category '${body.slug}' already exists`);

  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM service_categories').first<{ m: number }>())?.m ?? 0;

  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO service_categories (id, slug, label_json, icon, sort_order, is_active, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .bind(id, body.slug, JSON.stringify(body.label), body.icon ?? 'grid', body.sort_order ?? maxOrder + 1, body.is_active === false ? 0 : 1, now, now)
    .run();

  const row = await db.prepare('SELECT * FROM service_categories WHERE id = ?').bind(id).first<CategoryRow>();
  return ok(c, row ? mapCategory(row) : null, null, 201);
});

/* PATCH /categories/:id — admin edit (id = db uuid here) */
const categoryPatchSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  label: biSchema.optional(),
  icon: z.string().max(60).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

categories.patch('/:id', requireAuth, requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, categoryPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM service_categories WHERE id = ?').bind(c.req.param('id')).first<CategoryRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Category not found');

  if (body.slug && body.slug !== row.slug) {
    const clash = await db.prepare('SELECT id FROM service_categories WHERE slug = ?').bind(body.slug).first();
    if (clash) throw new AppError('CONFLICT', `Category slug '${body.slug}' already exists`);
  }

  await db
    .prepare(
      `UPDATE service_categories SET slug = ?, label_json = ?, icon = ?, sort_order = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      body.slug ?? row.slug,
      body.label ? JSON.stringify(body.label) : row.label_json,
      body.icon ?? row.icon,
      body.sort_order ?? row.sort_order,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM service_categories WHERE id = ?').bind(row.id).first<CategoryRow>();
  return ok(c, updated ? mapCategory(updated) : null);
});

/* DELETE /categories/:id — delete, or deactivate when referenced */
categories.delete('/:id', requireAuth, requirePermission('services.delete'), async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM service_categories WHERE id = ?').bind(c.req.param('id')).first<CategoryRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Category not found');

  const referenced =
    (await db.prepare('SELECT COUNT(*) AS n FROM services WHERE category_id = ?').bind(row.id).first<{ n: number }>())?.n ?? 0;

  if (referenced > 0) {
    await db
      .prepare('UPDATE service_categories SET is_active = 0, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), row.id)
      .run();
    return ok(c, { deleted: false, deactivated: true, referencing_services: referenced, id: row.id });
  }

  await db.prepare('DELETE FROM service_categories WHERE id = ?').bind(row.id).run();
  return ok(c, { deleted: true, deactivated: false, id: row.id });
});

export default categories;
