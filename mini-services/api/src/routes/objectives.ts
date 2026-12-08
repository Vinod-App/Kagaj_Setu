/* ═══════════════════════════════════════════════════════════════
   /api/v1/objectives — Company Objectives Library

   Admin-managed collections of detailed Nepali company objectives
   (प्रवन्धपत्र दफा ४). Visitors pick whole collections or individual
   objectives; they can also type custom ones. Stored in D1 — never
   browser-only state.
   ───────────────────────────────────────────────────────────────
   Public (login)
     GET /objectives                 active categories + items
     GET /objectives/:slug           one category with its items

   Admin (services.* permissions, same as template management)
     GET    /objectives/all          incl. inactive + item counts
     POST   /objectives/categories            create category
     PATCH  /objectives/categories/:id        rename/desc/edit/activate/order
     DELETE /objectives/categories/:id        delete (items cascade)
     POST   /objectives/categories/:id/items  add objective
     PATCH  /objectives/items/:id             edit text/activate/order
     DELETE /objectives/items/:id             delete objective
     POST   /objectives/categories/:id/reorder  explicit item order
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJsonBody } from '../lib/validation';
import { requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';

const objectives = new Hono<AppEnv>();

interface CategoryRow {
  id: string;
  slug: string;
  title_ne: string;
  title_en: string;
  description_ne: string | null;
  description_en: string | null;
  icon: string | null;
  sort_order: number;
  is_active: number;
  allow_visitor_edit: number;
  created_at: string;
  updated_at: string | null;
  item_count?: number;
}

interface ItemRow {
  id: string;
  category_id: string;
  text_ne: string;
  text_en: string | null;
  sort_order: number;
  is_active: number;
  created_at: string;
  updated_at: string | null;
}

function mapCategory(row: CategoryRow, items: ItemRow[] = []) {
  return {
    id: row.id,
    slug: row.slug,
    title: { ne: row.title_ne, en: row.title_en },
    description: { ne: row.description_ne ?? '', en: row.description_en ?? '' },
    icon: row.icon ?? 'target',
    sort_order: row.sort_order,
    is_active: row.is_active === 1,
    allow_visitor_edit: row.allow_visitor_edit === 1,
    item_count: row.item_count ?? items.length,
    items: items.map(mapItem)
  };
}

function mapItem(row: ItemRow) {
  return {
    id: row.id,
    category_id: row.category_id,
    text: { ne: row.text_ne, en: row.text_en ?? '' },
    sort_order: row.sort_order,
    is_active: row.is_active === 1
  };
}

async function itemsForCategories(db: D1Database, categoryIds: string[], activeOnly: boolean): Promise<Map<string, ItemRow[]>> {
  const map = new Map<string, ItemRow[]>();
  if (categoryIds.length === 0) return map;
  const placeholders = categoryIds.map(() => '?').join(',');
  const rows = (
    await db
      .prepare(
        `SELECT * FROM objective_items
          WHERE category_id IN (${placeholders}) ${activeOnly ? 'AND is_active = 1' : ''}
          ORDER BY sort_order ASC, created_at ASC`
      )
      .bind(...categoryIds)
      .all<ItemRow>()
  ).results;
  for (const r of rows) {
    const list = map.get(r.category_id) ?? [];
    list.push(r);
    map.set(r.category_id, list);
  }
  return map;
}

/* ── GET /objectives — visitor: active categories with items ── */
objectives.use('*', requireAuth);

objectives.get('/', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT * FROM objective_categories
          WHERE is_active = 1
          ORDER BY sort_order ASC, slug ASC`
      )
      .all<CategoryRow>()
  ).results;
  const items = await itemsForCategories(c.env.DB, rows.map((r) => r.id), true);
  return ok(c, rows.map((r) => mapCategory(r, items.get(r.id) ?? [])));
});

/* ── GET /objectives/all — admin: everything + counts ────────── */
objectives.get('/all', requirePermission('services.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT cat.*,
                (SELECT COUNT(*) FROM objective_items i WHERE i.category_id = cat.id) AS item_count
           FROM objective_categories cat
          ORDER BY cat.is_active DESC, cat.sort_order ASC, cat.slug ASC`
      )
      .all<CategoryRow>()
  ).results;
  const items = await itemsForCategories(c.env.DB, rows.map((r) => r.id), false);
  return ok(c, rows.map((r) => mapCategory(r, items.get(r.id) ?? [])));
});

/* ── GET /objectives/:slug — one category (visitor) ──────────── */
objectives.get('/:slug', async (c) => {
  const row = await c.env.DB
    .prepare('SELECT * FROM objective_categories WHERE slug = ? AND is_active = 1')
    .bind(c.req.param('slug'))
    .first<CategoryRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Objective category not found');
  const items = await itemsForCategories(c.env.DB, [row.id], true);
  return ok(c, mapCategory(row, items.get(row.id) ?? []));
});

/* ── POST /objectives/categories — create ────────────────────── */
const categorySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case'),
  title_ne: z.string().min(1),
  title_en: z.string().min(1),
  description_ne: z.string().optional(),
  description_en: z.string().optional(),
  icon: z.string().max(60).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
  allow_visitor_edit: z.boolean().optional(),
  items: z.array(z.object({ text_ne: z.string().min(1), text_en: z.string().optional() })).optional()
});

objectives.post('/categories', requirePermission('services.create'), async (c) => {
  const body = await parseJsonBody(c, categorySchema);
  const db = c.env.DB;

  const exists = await db.prepare('SELECT id FROM objective_categories WHERE slug = ?').bind(body.slug).first();
  if (exists) throw new AppError('CONFLICT', `Objective category '${body.slug}' already exists`);

  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM objective_categories').first<{ m: number }>())?.m ?? 0;

  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO objective_categories (id, slug, title_ne, title_en, description_ne, description_en, icon, sort_order, is_active, allow_visitor_edit, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id, body.slug, body.title_ne, body.title_en,
      body.description_ne ?? null, body.description_en ?? null,
      body.icon ?? 'target', body.sort_order ?? maxOrder + 1,
      body.is_active === false ? 0 : 1, body.allow_visitor_edit ? 1 : 0, now, now
    )
    .run();

  /* optional seed items in the same request */
  let order = 0;
  for (const item of body.items ?? []) {
    order++;
    await db
      .prepare('INSERT INTO objective_items (id, category_id, text_ne, text_en, sort_order, is_active, created_at) VALUES (?,?,?,?,?,1,?)')
      .bind(uuid(), id, item.text_ne, item.text_en ?? null, order, now)
      .run();
  }

  const row = await db.prepare('SELECT * FROM objective_categories WHERE id = ?').bind(id).first<CategoryRow>();
  const items = await itemsForCategories(db, [id], false);
  return ok(c, row ? mapCategory(row, items.get(id) ?? []) : null, null, 201);
});

/* ── PATCH /objectives/categories/:id — edit ─────────────────── */
const categoryPatchSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  title_ne: z.string().min(1).optional(),
  title_en: z.string().min(1).optional(),
  description_ne: z.string().optional(),
  description_en: z.string().optional(),
  icon: z.string().max(60).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
  allow_visitor_edit: z.boolean().optional()
});

objectives.patch('/categories/:id', requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, categoryPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM objective_categories WHERE id = ?').bind(c.req.param('id')).first<CategoryRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Objective category not found');

  if (body.slug && body.slug !== row.slug) {
    const clash = await db.prepare('SELECT id FROM objective_categories WHERE slug = ?').bind(body.slug).first();
    if (clash) throw new AppError('CONFLICT', `Objective category slug '${body.slug}' already exists`);
  }

  await db
    .prepare(
      `UPDATE objective_categories SET slug = ?, title_ne = ?, title_en = ?, description_ne = ?, description_en = ?,
              icon = ?, sort_order = ?, is_active = ?, allow_visitor_edit = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(
      body.slug ?? row.slug,
      body.title_ne ?? row.title_ne,
      body.title_en ?? row.title_en,
      body.description_ne !== undefined ? (body.description_ne || null) : row.description_ne,
      body.description_en !== undefined ? (body.description_en || null) : row.description_en,
      body.icon ?? row.icon,
      body.sort_order ?? row.sort_order,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      body.allow_visitor_edit !== undefined ? (body.allow_visitor_edit ? 1 : 0) : row.allow_visitor_edit,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM objective_categories WHERE id = ?').bind(row.id).first<CategoryRow>();
  const items = await itemsForCategories(db, [row.id], false);
  return ok(c, updated ? mapCategory(updated, items.get(row.id) ?? []) : null);
});

/* ── DELETE /objectives/categories/:id — delete (items cascade) ─ */
objectives.delete('/categories/:id', requirePermission('services.delete'), async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT id FROM objective_categories WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!row) throw new AppError('NOT_FOUND', 'Objective category not found');
  await db.prepare('DELETE FROM objective_categories WHERE id = ?').bind(row.id).run();
  return ok(c, { deleted: true, id: row.id });
});

/* ── POST /objectives/categories/:id/items — add objective ───── */
const itemSchema = z.object({
  text_ne: z.string().min(1),
  text_en: z.string().optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

objectives.post('/categories/:id/items', requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, itemSchema);
  const db = c.env.DB;
  const cat = await db.prepare('SELECT id FROM objective_categories WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!cat) throw new AppError('NOT_FOUND', 'Objective category not found');

  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM objective_items WHERE category_id = ?').bind(cat.id).first<{ m: number }>())?.m ?? 0;

  const id = uuid();
  await db
    .prepare('INSERT INTO objective_items (id, category_id, text_ne, text_en, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(id, cat.id, body.text_ne, body.text_en ?? null, body.sort_order ?? maxOrder + 1, body.is_active === false ? 0 : 1, new Date().toISOString())
    .run();

  const row = await db.prepare('SELECT * FROM objective_items WHERE id = ?').bind(id).first<ItemRow>();
  return ok(c, row ? mapItem(row) : null, null, 201);
});

/* ── PATCH /objectives/items/:id — edit objective ─────────────── */
const itemPatchSchema = z.object({
  text_ne: z.string().min(1).optional(),
  text_en: z.string().optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

objectives.patch('/items/:id', requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, itemPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM objective_items WHERE id = ?').bind(c.req.param('id')).first<ItemRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Objective not found');

  await db
    .prepare('UPDATE objective_items SET text_ne = ?, text_en = ?, sort_order = ?, is_active = ?, updated_at = ? WHERE id = ?')
    .bind(
      body.text_ne ?? row.text_ne,
      body.text_en !== undefined ? (body.text_en || null) : row.text_en,
      body.sort_order ?? row.sort_order,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM objective_items WHERE id = ?').bind(row.id).first<ItemRow>();
  return ok(c, updated ? mapItem(updated) : null);
});

/* ── DELETE /objectives/items/:id ─────────────────────────────── */
objectives.delete('/items/:id', requirePermission('services.edit'), async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT id FROM objective_items WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!row) throw new AppError('NOT_FOUND', 'Objective not found');
  await db.prepare('DELETE FROM objective_items WHERE id = ?').bind(row.id).run();
  return ok(c, { deleted: true, id: row.id });
});

/* ── POST /objectives/categories/:id/reorder — explicit order ── */
const reorderSchema = z.object({ item_ids: z.array(z.string()).min(1) });

objectives.post('/categories/:id/reorder', requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, reorderSchema);
  const db = c.env.DB;
  const cat = await db.prepare('SELECT id FROM objective_categories WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!cat) throw new AppError('NOT_FOUND', 'Objective category not found');
  const now = new Date().toISOString();
  for (let i = 0; i < body.item_ids.length; i++) {
    await db
      .prepare('UPDATE objective_items SET sort_order = ?, updated_at = ? WHERE id = ? AND category_id = ?')
      .bind(i + 1, now, body.item_ids[i], cat.id)
      .run();
  }
  return ok(c, { reordered: body.item_ids.length });
});

export default objectives;
