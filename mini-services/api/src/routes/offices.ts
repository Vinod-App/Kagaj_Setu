/* ═══════════════════════════════════════════════════════════════
   /api/v1/offices — government office registry
   ───────────────────────────────────────────────────────────────
   Public
     GET /offices            active offices (frontend-compatible shape)
     GET /offices/all        admin: full registry incl. inactive

   Admin
     POST   /offices         add a new government office
     PATCH  /offices/:id     edit (name, note, icon, type, active)
     DELETE /offices/:id     delete — falls back to deactivation when
                             services still reference the office
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { biSchema, parseBi, parseJsonBody } from '../lib/validation';
import { requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';

const offices = new Hono<AppEnv>();

interface OfficeRow {
  id: string;
  short_code: string;
  name_json: string;
  office_type: string;
  icon: string | null;
  note_json: string | null;
  website: string | null;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string | null;
}

function mapOffice(row: OfficeRow) {
  return {
    id: row.id,
    short: row.short_code,
    name: parseBi(row.name_json),
    icon: row.icon ?? 'building',
    note: row.note_json ? parseBi(row.note_json) : null,
    office_type: row.office_type,
    website: row.website,
    is_active: row.is_active === 1,
    sort_order: row.sort_order,
    created_at: row.created_at
  };
}

/* GET /offices — public, active only (frontend byte-compatible) */
offices.get('/', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT * FROM government_offices
          WHERE is_active = 1
          ORDER BY sort_order ASC, short_code ASC`
      )
      .all<OfficeRow>()
  ).results;
  return ok(c, rows.map(mapOffice));
});

/* GET /offices/all — admin: full registry */
offices.get('/all', requireAuth, requirePermission('services.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM government_offices ORDER BY is_active DESC, sort_order ASC, short_code ASC')
      .all<OfficeRow>()
  ).results;
  return ok(c, rows.map(mapOffice));
});

/* POST /offices — admin add */
const officeSchema = z.object({
  name: biSchema,
  short: z.string().min(1).max(60),
  office_type: z.enum(['department', 'court', 'local', 'bank', 'other']).optional(),
  icon: z.string().max(60).optional(),
  note: biSchema.nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional()
});

offices.post('/', requireAuth, requirePermission('services.create'), async (c) => {
  const body = await parseJsonBody(c, officeSchema);
  const db = c.env.DB;

  const exists = await db.prepare('SELECT id FROM government_offices WHERE short_code = ?').bind(body.short).first();
  if (exists) throw new AppError('CONFLICT', `Office '${body.short}' already exists`);

  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM government_offices').first<{ m: number }>())?.m ?? 0;

  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO government_offices
         (id, name_json, short_code, office_type, icon, note_json, website, is_active, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      JSON.stringify(body.name),
      body.short,
      body.office_type ?? 'department',
      body.icon ?? 'building',
      body.note ? JSON.stringify(body.note) : null,
      body.website ?? null,
      body.is_active === false ? 0 : 1,
      body.sort_order ?? maxOrder + 1,
      now,
      now
    )
    .run();

  const row = await db.prepare('SELECT * FROM government_offices WHERE id = ?').bind(id).first<OfficeRow>();
  return ok(c, row ? mapOffice(row) : null, null, 201);
});

/* PATCH /offices/:id — admin edit */
const officePatchSchema = z.object({
  name: biSchema.optional(),
  short: z.string().min(1).max(60).optional(),
  office_type: z.enum(['department', 'court', 'local', 'bank', 'other']).optional(),
  icon: z.string().max(60).optional(),
  note: biSchema.nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional()
});

offices.patch('/:id', requireAuth, requirePermission('services.edit'), async (c) => {
  const body = await parseJsonBody(c, officePatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM government_offices WHERE id = ?').bind(c.req.param('id')).first<OfficeRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Office not found');

  if (body.short && body.short !== row.short_code) {
    const clash = await db.prepare('SELECT id FROM government_offices WHERE short_code = ?').bind(body.short).first();
    if (clash) throw new AppError('CONFLICT', `Office short code '${body.short}' already exists`);
  }

  await db
    .prepare(
      `UPDATE government_offices SET
         name_json = ?, short_code = ?, office_type = ?, icon = ?, note_json = ?, website = ?,
         is_active = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      body.name ? JSON.stringify(body.name) : row.name_json,
      body.short ?? row.short_code,
      body.office_type ?? row.office_type,
      body.icon ?? row.icon,
      body.note !== undefined ? (body.note ? JSON.stringify(body.note) : null) : row.note_json,
      body.website !== undefined ? body.website : row.website,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      body.sort_order ?? row.sort_order,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM government_offices WHERE id = ?').bind(row.id).first<OfficeRow>();
  return ok(c, updated ? mapOffice(updated) : null);
});

/* DELETE /offices/:id — delete, or deactivate when still referenced */
offices.delete('/:id', requireAuth, requirePermission('services.delete'), async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM government_offices WHERE id = ?').bind(c.req.param('id')).first<OfficeRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Office not found');

  const referenced =
    (await db.prepare('SELECT COUNT(*) AS n FROM services WHERE office_id = ?').bind(row.id).first<{ n: number }>())?.n ?? 0;

  if (referenced > 0) {
    /* FK RESTRICT would fail — deactivate instead so history stays intact */
    await db
      .prepare('UPDATE government_offices SET is_active = 0, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), row.id)
      .run();
    return ok(c, { deleted: false, deactivated: true, referencing_services: referenced, id: row.id });
  }

  await db.prepare('DELETE FROM government_offices WHERE id = ?').bind(row.id).run();
  return ok(c, { deleted: true, deactivated: false, id: row.id });
});

export default offices;
