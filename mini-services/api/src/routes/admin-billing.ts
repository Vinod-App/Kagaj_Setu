/* ═══════════════════════════════════════════════════════════════
   /api/v1/admin — Phase 6 billing administration.

   Permission guards (enforced per route):
     Plans        billing.view / create / edit / delete
     Coupons      billing.view / create / edit / delete
     Discounts    billing.view / create / edit / delete
     Pricing items billing.view / create / edit / delete
     Gateways     payments.view / payments.edit
     Refunds      payments.view / payments.edit
     Webhooks     payments.view
     Billing stats billing.view
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';
import { ADAPTERS, type GatewayCode } from '../lib/gateways';
import { logSecurityEvent } from '../lib/audit';
import { notifyUser } from '../lib/notify';
import { effectivePlanQuota, failTransaction, settleTransaction, type InvoiceRow, type PlanRow } from '../lib/billing';
import { safeFileName, validateUpload, verifyUploadContent } from '../lib/storage';
import { activeQrSettings, type QrSettingsRow } from './payments';

const adminBilling = new Hono<AppEnv>();

adminBilling.use('*', requireAuth);

/* ── Plans ───────────────────────────────────────────────────── */

const PLAN_INPUT = {
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/, 'slug: lowercase letters, numbers and dashes only'),
  name_json: z.record(z.string(), z.string()),
  tagline_json: z.record(z.string(), z.string()).nullish(),
  badge_json: z.record(z.string(), z.string()).nullish(),
  price_daily: z.number().int().min(0),
  price_weekly: z.number().int().min(0),
  price_monthly: z.number().int().min(0),
  price_yearly: z.number().int().min(0),
  quota_json: z.record(z.string(), z.string()).nullish(),
  features_json: z.array(z.record(z.string(), z.string())).optional(),
  excluded_json: z.array(z.record(z.string(), z.string())).optional(),
  highlight: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
  duration_days: z.number().int().min(1).max(3650).nullish(),
  unlimited_usage: z.boolean().optional(),
  limits_json: z.record(z.string(), z.number()).nullish(),
  renewal_grace_days: z.number().int().min(0).max(365).optional(),
  auto_renew_default: z.boolean().optional(),
  trial_days: z.number().int().min(0).max(365).optional()
};

function planOutput(row: Record<string, unknown>) {
  return {
    ...row,
    price: {
      daily: Number(row.price_daily ?? 0),
      weekly: Number(row.price_weekly ?? 0),
      monthly: Number(row.price_monthly ?? 0),
      yearly: Number(row.price_yearly ?? 0)
    },
    name: parseJson<{ en: string; ne: string }>(String(row.name_json ?? '{}'), { en: '', ne: '' }),
    tagline: row.tagline_json ? parseJson<{ en: string; ne: string }>(String(row.tagline_json), { en: '', ne: '' }) : null,
    badge: row.badge_json ? parseJson<{ en: string; ne: string }>(String(row.badge_json), { en: '', ne: '' }) : null,
    quota: row.quota_json ? parseJson<Record<string, string>>(String(row.quota_json), {}) : null,
    limits: row.limits_json ? parseJson<Record<string, number>>(String(row.limits_json), {}) : null,
    features: parseJson<Array<{ en: string; ne: string }>>(String(row.features_json ?? '[]'), []),
    excluded: parseJson<Array<{ en: string; ne: string }>>(String(row.excluded_json ?? '[]'), []),
    highlight: row.highlight === 1,
    is_active: row.is_active === 1,
    unlimited_usage: row.unlimited_usage === 1,
    auto_renew_default: row.auto_renew_default === 1
  };
}

adminBilling.get('/plans', requirePermission('billing.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM subscription_plans ORDER BY sort_order ASC, slug ASC')
      .all()
  ).results;
  /* subscriber counts per plan */
  const counts = (
    await c.env.DB
      .prepare(`SELECT plan_id, COUNT(*) AS n FROM subscriptions WHERE status = 'active' GROUP BY plan_id`)
      .all<{ plan_id: string; n: number }>()
  ).results;
  const countMap = new Map(counts.map((r) => [r.plan_id, r.n]));
  return ok(
    c,
    rows.map((r) => ({ ...planOutput(r), active_subscribers: countMap.get(String(r.id)) ?? 0 }))
  );
});

adminBilling.post('/plans', requirePermission('billing.create'), async (c) => {
  const body = await parseJsonBody(
    c,
    z.object(PLAN_INPUT).extend({ slug: PLAN_INPUT.slug })
  );
  const db = c.env.DB;
  const existing = await db.prepare('SELECT id FROM subscription_plans WHERE slug = ?').bind(body.slug).first();
  if (existing) throw new AppError('CONFLICT', `Plan slug '${body.slug}' already exists`);
  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO subscription_plans
         (id, slug, name_json, tagline_json, badge_json, price_daily, price_weekly, price_monthly, price_yearly,
          quota_json, features_json, excluded_json, highlight, sort_order, is_active, duration_days,
          unlimited_usage, limits_json, renewal_grace_days, auto_renew_default, trial_days, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`
    )
    .bind(
      id,
      body.slug,
      JSON.stringify(body.name_json),
      body.tagline_json ? JSON.stringify(body.tagline_json) : null,
      body.badge_json ? JSON.stringify(body.badge_json) : null,
      body.price_daily,
      body.price_weekly,
      body.price_monthly,
      body.price_yearly,
      body.quota_json ? JSON.stringify(body.quota_json) : null,
      JSON.stringify(body.features_json ?? []),
      JSON.stringify(body.excluded_json ?? []),
      body.highlight ? 1 : 0,
      body.sort_order ?? 100,
      body.is_active === false ? 0 : 1,
      body.duration_days ?? null,
      body.unlimited_usage ? 1 : 0,
      body.limits_json ? JSON.stringify(body.limits_json) : null,
      body.renewal_grace_days ?? 0,
      body.auto_renew_default === false ? 0 : 1,
      body.trial_days ?? 0,
      now
    )
    .run();
  const row = await db.prepare('SELECT * FROM subscription_plans WHERE id = ?').bind(id).first();
  return ok(c, planOutput(row as Record<string, unknown>), null, 201);
});

const planPatchSchema = z.object({
  name_json: z.record(z.string(), z.string()).optional(),
  tagline_json: z.record(z.string(), z.string()).nullish(),
  badge_json: z.record(z.string(), z.string()).nullish(),
  price_daily: z.number().int().min(0).optional(),
  price_weekly: z.number().int().min(0).optional(),
  price_monthly: z.number().int().min(0).optional(),
  price_yearly: z.number().int().min(0).optional(),
  quota_json: z.record(z.string(), z.string()).nullish(),
  features_json: z.array(z.record(z.string(), z.string())).optional(),
  excluded_json: z.array(z.record(z.string(), z.string())).optional(),
  highlight: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
  duration_days: z.number().int().min(1).max(3650).nullish(),
  unlimited_usage: z.boolean().optional(),
  limits_json: z.record(z.string(), z.number()).nullish(),
  renewal_grace_days: z.number().int().min(0).max(365).optional(),
  auto_renew_default: z.boolean().optional(),
  trial_days: z.number().int().min(0).max(365).optional()
});

adminBilling.patch('/plans/:id', requirePermission('billing.edit'), async (c) => {
  const db = c.env.DB;
  const idOrSlug = c.req.param('id');
  const plan = await db
    .prepare('SELECT * FROM subscription_plans WHERE id = ? OR slug = ?')
    .bind(idOrSlug, idOrSlug)
    .first<Record<string, unknown>>();
  if (!plan) throw new AppError('NOT_FOUND', `Plan '${idOrSlug}' not found`);
  const body = await parseJsonBody(c, planPatchSchema);

  const jsonFields: Array<[string, keyof typeof body]> = [
    ['name_json', 'name_json'],
    ['tagline_json', 'tagline_json'],
    ['badge_json', 'badge_json'],
    ['quota_json', 'quota_json'],
    ['features_json', 'features_json'],
    ['excluded_json', 'excluded_json'],
    ['limits_json', 'limits_json']
  ];
  const numFields: Array<[string, keyof typeof body]> = [
    ['price_daily', 'price_daily'],
    ['price_weekly', 'price_weekly'],
    ['price_monthly', 'price_monthly'],
    ['price_yearly', 'price_yearly'],
    ['sort_order', 'sort_order'],
    ['renewal_grace_days', 'renewal_grace_days'],
    ['trial_days', 'trial_days']
  ];
  const boolFields: Array<[string, keyof typeof body]> = [
    ['highlight', 'highlight'],
    ['is_active', 'is_active'],
    ['unlimited_usage', 'unlimited_usage'],
    ['auto_renew_default', 'auto_renew_default']
  ];

  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [col, key] of numFields) {
    const v = body[key];
    if (v !== undefined && v !== null) {
      sets.push(`${col} = ?`);
      params.push(v);
    }
  }
  for (const [col, key] of boolFields) {
    const v = body[key];
    if (v !== undefined) {
      sets.push(`${col} = ?`);
      params.push(v ? 1 : 0);
    }
  }
  for (const [col, key] of jsonFields) {
    const v = body[key];
    if (v !== undefined) {
      sets.push(`${col} = ?`);
      params.push(v === null ? null : JSON.stringify(v));
    }
  }
  if (body.duration_days !== undefined) {
    sets.push('duration_days = ?');
    params.push(body.duration_days ?? null);
  }
  if (!sets.length) throw new AppError('VALIDATION_ERROR', 'Nothing to update');

  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), plan.id);
  await db.prepare(`UPDATE subscription_plans SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  const row = await db.prepare('SELECT * FROM subscription_plans WHERE id = ?').bind(plan.id).first<Record<string, unknown>>();
  /* Keep the human-readable quota_json in sync with the edited
     limits_json / duration_days so every consumer sees the change. */
  if (row && body.quota_json === undefined) {
    const info = effectivePlanQuota(row as unknown as PlanRow);
    if (Object.keys(info.quota).length) {
      const serialized = JSON.stringify(info.quota);
      await db.prepare('UPDATE subscription_plans SET quota_json = ? WHERE id = ?').bind(serialized, plan.id).run();
      row.quota_json = serialized;
    }
  }
  return ok(c, planOutput(row as Record<string, unknown>));
});

adminBilling.delete('/plans/:id', requirePermission('billing.delete'), async (c) => {
  const db = c.env.DB;
  const idOrSlug = c.req.param('id');
  const plan = await db
    .prepare('SELECT id FROM subscription_plans WHERE id = ? OR slug = ?')
    .bind(idOrSlug, idOrSlug)
    .first<{ id: string }>();
  if (!plan) throw new AppError('NOT_FOUND', `Plan '${idOrSlug}' not found`);
  const active = await db
    .prepare(`SELECT COUNT(*) AS n FROM subscriptions WHERE plan_id = ? AND status = 'active'`)
    .bind(plan.id)
    .first<{ n: number }>();
  if ((active?.n ?? 0) > 0) {
    /* Never strand active subscribers — deactivate instead of delete. */
    await db
      .prepare(`UPDATE subscription_plans SET is_active = 0, updated_at = ? WHERE id = ?`)
      .bind(new Date().toISOString(), plan.id)
      .run();
    return ok(c, { deleted: false, deactivated: true, active_subscribers: active?.n ?? 0, note: 'Plan has active subscribers — deactivated instead of deleted' });
  }
  await db.prepare('DELETE FROM subscription_plans WHERE id = ?').bind(plan.id).run();
  return ok(c, { deleted: true });
});

/* ── Coupons ─────────────────────────────────────────────────── */

const couponInput = {
  code: z.string().min(3).max(60).regex(/^[A-Za-z0-9_-]+$/, 'code: letters, numbers, dashes only'),
  description: z.string().max(300).nullish(),
  discount_type: z.enum(['percent', 'fixed']),
  value: z.number().int().min(0),
  max_redemptions: z.number().int().min(0).nullish(),
  per_user_limit: z.number().int().min(0).optional(),
  min_amount_npr: z.number().int().min(0).optional(),
  applies_json: z.array(z.string()).optional(),
  starts_at: z.string().datetime().nullish(),
  ends_at: z.string().datetime().nullish(),
  is_active: z.boolean().optional()
};

adminBilling.get('/coupons', requirePermission('billing.view'), async (c) => {
  const p = parsePagination(c);
  const total = ((await c.env.DB.prepare('SELECT COUNT(*) AS n FROM coupons').first<{ n: number }>())?.n ?? 0);
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM coupons ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .bind(p.perPage, p.offset)
      .all()
  ).results;
  return ok(
    c,
    rows.map((r) => ({
      ...r,
      applies: parseJson<string[]>(String(r.applies_json ?? '[]'), []),
      is_active: r.is_active === 1
    })),
    buildMeta(p, total)
  );
});

adminBilling.post('/coupons', requirePermission('billing.create'), async (c) => {
  const body = await parseJsonBody(c, z.object(couponInput));
  const db = c.env.DB;
  const existing = await db.prepare('SELECT id FROM coupons WHERE code = ? COLLATE NOCASE').bind(body.code).first();
  if (existing) throw new AppError('CONFLICT', `Coupon code '${body.code}' already exists`);
  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO coupons
         (id, code, description, discount_type, value, max_redemptions, per_user_limit, min_amount_npr,
          applies_json, starts_at, ends_at, is_active, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`
    )
    .bind(
      id,
      body.code.toUpperCase(),
      body.description ?? null,
      body.discount_type,
      body.value,
      body.max_redemptions ?? null,
      body.per_user_limit ?? 1,
      body.min_amount_npr ?? 0,
      JSON.stringify(body.applies_json ?? []),
      body.starts_at ?? null,
      body.ends_at ?? null,
      body.is_active === false ? 0 : 1,
      c.get('user')?.id ?? null,
      now
    )
    .run();
  const row = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first();
  return ok(c, { ...row, applies: parseJson<string[]>(String((row as { applies_json?: string })?.applies_json ?? '[]'), []), is_active: (row as { is_active: number }).is_active === 1 }, null, 201);
});

adminBilling.patch('/coupons/:id', requirePermission('billing.edit'), async (c) => {
  const db = c.env.DB;
  const coupon = await db.prepare('SELECT * FROM coupons WHERE id = ? OR code = ? COLLATE NOCASE').bind(c.req.param('id'), c.req.param('id')).first<Record<string, unknown>>();
  if (!coupon) throw new AppError('NOT_FOUND', 'Coupon not found');
  const body = await parseJsonBody(
    c,
    z.object({
      description: z.string().max(300).nullish(),
      discount_type: z.enum(['percent', 'fixed']).optional(),
      value: z.number().int().min(0).optional(),
      max_redemptions: z.number().int().min(0).nullish(),
      per_user_limit: z.number().int().min(0).optional(),
      min_amount_npr: z.number().int().min(0).optional(),
      applies_json: z.array(z.string()).optional(),
      starts_at: z.string().datetime().nullish(),
      ends_at: z.string().datetime().nullish(),
      is_active: z.boolean().optional()
    })
  );
  const sets: string[] = [];
  const params: unknown[] = [];
  const simple: Array<[string, keyof typeof body]> = [
    ['description', 'description'],
    ['discount_type', 'discount_type'],
    ['value', 'value'],
    ['per_user_limit', 'per_user_limit'],
    ['min_amount_npr', 'min_amount_npr'],
    ['starts_at', 'starts_at'],
    ['ends_at', 'ends_at']
  ];
  for (const [col, key] of simple) {
    const v = body[key];
    if (v !== undefined) {
      sets.push(`${col} = ?`);
      params.push(v);
    }
  }
  if (body.max_redemptions !== undefined) {
    sets.push('max_redemptions = ?');
    params.push(body.max_redemptions ?? null);
  }
  if (body.applies_json !== undefined) {
    sets.push('applies_json = ?');
    params.push(JSON.stringify(body.applies_json));
  }
  if (body.is_active !== undefined) {
    sets.push('is_active = ?');
    params.push(body.is_active ? 1 : 0);
  }
  if (!sets.length) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), coupon.id);
  await db.prepare(`UPDATE coupons SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  const row = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(coupon.id).first();
  return ok(c, { ...row, applies: parseJson<string[]>(String((row as { applies_json?: string })?.applies_json ?? '[]'), []), is_active: (row as { is_active: number }).is_active === 1 });
});

adminBilling.delete('/coupons/:id', requirePermission('billing.delete'), async (c) => {
  const db = c.env.DB;
  const coupon = await db.prepare('SELECT id FROM coupons WHERE id = ? OR code = ? COLLATE NOCASE').bind(c.req.param('id'), c.req.param('id')).first<{ id: string }>();
  if (!coupon) throw new AppError('NOT_FOUND', 'Coupon not found');
  await db.prepare('DELETE FROM coupons WHERE id = ?').bind(coupon.id).run();
  return ok(c, { deleted: true });
});

/* ── Discounts ───────────────────────────────────────────────── */

adminBilling.get('/discounts', requirePermission('billing.view'), async (c) => {
  const rows = (await c.env.DB.prepare('SELECT * FROM discounts ORDER BY created_at DESC').all()).results;
  return ok(c, rows.map((r) => ({ ...r, is_active: r.is_active === 1 })));
});

adminBilling.post('/discounts', requirePermission('billing.create'), async (c) => {
  const body = await parseJsonBody(
    c,
    z.object({
      name: z.string().min(2).max(200),
      type: z.enum(['percent', 'fixed']),
      value: z.number().int().min(0),
      scope: z.enum(['all', 'plan', 'service']).optional(),
      target_slug: z.string().nullish(),
      starts_at: z.string().datetime().nullish(),
      ends_at: z.string().datetime().nullish(),
      is_active: z.boolean().optional()
    })
  );
  const id = uuid();
  await c.env.DB
    .prepare(
      `INSERT INTO discounts (id, name, type, value, scope, target_slug, starts_at, ends_at, is_active, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,NULL)`
    )
    .bind(
      id,
      body.name,
      body.type,
      body.value,
      body.scope ?? 'all',
      body.target_slug ?? null,
      body.starts_at ?? null,
      body.ends_at ?? null,
      body.is_active === false ? 0 : 1,
      new Date().toISOString()
    )
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM discounts WHERE id = ?').bind(id).first();
  return ok(c, { ...row, is_active: (row as { is_active: number }).is_active === 1 }, null, 201);
});

adminBilling.patch('/discounts/:id', requirePermission('billing.edit'), async (c) => {
  const db = c.env.DB;
  const discount = await db.prepare('SELECT * FROM discounts WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!discount) throw new AppError('NOT_FOUND', 'Discount not found');
  const body = await parseJsonBody(
    c,
    z.object({
      name: z.string().min(2).max(200).optional(),
      type: z.enum(['percent', 'fixed']).optional(),
      value: z.number().int().min(0).optional(),
      scope: z.enum(['all', 'plan', 'service']).optional(),
      target_slug: z.string().nullish(),
      starts_at: z.string().datetime().nullish(),
      ends_at: z.string().datetime().nullish(),
      is_active: z.boolean().optional()
    })
  );
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [col, key] of [
    ['name', 'name'],
    ['type', 'type'],
    ['value', 'value'],
    ['scope', 'scope'],
    ['starts_at', 'starts_at'],
    ['ends_at', 'ends_at']
  ] as Array<[string, keyof typeof body]>) {
    const v = body[key];
    if (v !== undefined) {
      sets.push(`${col} = ?`);
      params.push(v);
    }
  }
  if (body.target_slug !== undefined) {
    sets.push('target_slug = ?');
    params.push(body.target_slug ?? null);
  }
  if (body.is_active !== undefined) {
    sets.push('is_active = ?');
    params.push(body.is_active ? 1 : 0);
  }
  if (!sets.length) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), discount.id);
  await db.prepare(`UPDATE discounts SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  const row = await db.prepare('SELECT * FROM discounts WHERE id = ?').bind(discount.id).first();
  return ok(c, { ...row, is_active: (row as { is_active: number }).is_active === 1 });
});

adminBilling.delete('/discounts/:id', requirePermission('billing.delete'), async (c) => {
  const discount = await c.env.DB.prepare('SELECT id FROM discounts WHERE id = ?').bind(c.req.param('id')).first<{ id: string }>();
  if (!discount) throw new AppError('NOT_FOUND', 'Discount not found');
  await c.env.DB.prepare('DELETE FROM discounts WHERE id = ?').bind(discount.id).run();
  return ok(c, { deleted: true });
});

/* ── Pricing items (document pricing + custom packages) ──────── */

adminBilling.get('/pricing-items', requirePermission('billing.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT pi.*, s.slug AS service_slug
           FROM pricing_items pi
           LEFT JOIN services s ON s.id = pi.service_id
          ORDER BY pi.sort_order ASC, pi.created_at ASC`
      )
      .all()
  ).results;
  return ok(
    c,
    rows.map((r) => ({
      ...r,
      name: parseJson<{ en: string; ne: string }>(String(r.name_json ?? '{}'), { en: '', ne: '' }),
      desc: r.desc_json ? parseJson<{ en: string; ne: string }>(String(r.desc_json), { en: '', ne: '' }) : null,
      limits: parseJson<Record<string, number>>(String(r.limits_json ?? '{}'), {}),
      is_active: r.is_active === 1
    }))
  );
});

adminBilling.post('/pricing-items', requirePermission('billing.create'), async (c) => {
  const body = await parseJsonBody(
    c,
    z.object({
      slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
      kind: z.enum(['document', 'package']),
      name_json: z.record(z.string(), z.string()),
      desc_json: z.record(z.string(), z.string()).nullish(),
      service_id: z.string().nullish(),
      price_npr: z.number().int().min(0),
      limits_json: z.record(z.string(), z.number()).optional(),
      is_active: z.boolean().optional(),
      sort_order: z.number().int().optional()
    })
  );
  const db = c.env.DB;
  const existing = await db.prepare('SELECT id FROM pricing_items WHERE slug = ?').bind(body.slug).first();
  if (existing) throw new AppError('CONFLICT', `Pricing item '${body.slug}' already exists`);
  if (body.service_id) {
    const svc = await db.prepare('SELECT id FROM services WHERE id = ? OR slug = ?').bind(body.service_id, body.service_id).first<{ id: string }>();
    if (!svc) throw new AppError('NOT_FOUND', `Service '${body.service_id}' not found`);
    body.service_id = svc.id;
  }
  const id = uuid();
  await db
    .prepare(
      `INSERT INTO pricing_items
         (id, slug, kind, name_json, desc_json, service_id, price_npr, limits_json, is_active, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,NULL)`
    )
    .bind(
      id,
      body.slug,
      body.kind,
      JSON.stringify(body.name_json),
      body.desc_json ? JSON.stringify(body.desc_json) : null,
      body.service_id ?? null,
      body.price_npr,
      JSON.stringify(body.limits_json ?? {}),
      body.is_active === false ? 0 : 1,
      body.sort_order ?? 100,
      new Date().toISOString()
    )
    .run();
  const row = await db.prepare('SELECT * FROM pricing_items WHERE id = ?').bind(id).first();
  return ok(c, row, null, 201);
});

adminBilling.patch('/pricing-items/:id', requirePermission('billing.edit'), async (c) => {
  const db = c.env.DB;
  const item = await db.prepare('SELECT * FROM pricing_items WHERE id = ? OR slug = ?').bind(c.req.param('id'), c.req.param('id')).first<{ id: string }>();
  if (!item) throw new AppError('NOT_FOUND', 'Pricing item not found');
  const body = await parseJsonBody(
    c,
    z.object({
      name_json: z.record(z.string(), z.string()).optional(),
      desc_json: z.record(z.string(), z.string()).nullish(),
      service_id: z.string().nullish(),
      price_npr: z.number().int().min(0).optional(),
      limits_json: z.record(z.string(), z.number()).optional(),
      is_active: z.boolean().optional(),
      sort_order: z.number().int().optional()
    })
  );
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.name_json !== undefined) {
    sets.push('name_json = ?');
    params.push(JSON.stringify(body.name_json));
  }
  if (body.desc_json !== undefined) {
    sets.push('desc_json = ?');
    params.push(body.desc_json === null ? null : JSON.stringify(body.desc_json));
  }
  if (body.service_id !== undefined) {
    let svcId: string | null = null;
    if (body.service_id) {
      const svc = await db.prepare('SELECT id FROM services WHERE id = ? OR slug = ?').bind(body.service_id, body.service_id).first<{ id: string }>();
      if (!svc) throw new AppError('NOT_FOUND', `Service '${body.service_id}' not found`);
      svcId = svc.id;
    }
    sets.push('service_id = ?');
    params.push(svcId);
  }
  if (body.price_npr !== undefined) {
    sets.push('price_npr = ?');
    params.push(body.price_npr);
  }
  if (body.limits_json !== undefined) {
    sets.push('limits_json = ?');
    params.push(JSON.stringify(body.limits_json));
  }
  if (body.is_active !== undefined) {
    sets.push('is_active = ?');
    params.push(body.is_active ? 1 : 0);
  }
  if (body.sort_order !== undefined) {
    sets.push('sort_order = ?');
    params.push(body.sort_order);
  }
  if (!sets.length) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), item.id);
  await db.prepare(`UPDATE pricing_items SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  const row = await db.prepare('SELECT * FROM pricing_items WHERE id = ?').bind(item.id).first();
  return ok(c, row);
});

adminBilling.delete('/pricing-items/:id', requirePermission('billing.delete'), async (c) => {
  const item = await c.env.DB.prepare('SELECT id FROM pricing_items WHERE id = ? OR slug = ?').bind(c.req.param('id'), c.req.param('id')).first<{ id: string }>();
  if (!item) throw new AppError('NOT_FOUND', 'Pricing item not found');
  await c.env.DB.prepare('DELETE FROM pricing_items WHERE id = ?').bind(item.id).run();
  return ok(c, { deleted: true });
});

/* ── Service pricing (free / paid / subscription / per document) ── */

adminBilling.get('/services-pricing', requirePermission('billing.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT s.id, s.slug, s.title_json, s.is_free, s.price_npr, s.pricing_type, s.unlimited_free
           FROM services s ORDER BY s.sort_order ASC`
      )
      .all()
  ).results;
  return ok(
    c,
    rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: parseJson<{ en: string; ne: string }>(String(r.title_json ?? '{}'), { en: String(r.slug), ne: String(r.slug) }),
      is_free: r.is_free === 1,
      price_npr: r.price_npr,
      pricing_type: r.pricing_type,
      unlimited_free: r.unlimited_free === 1
    }))
  );
});

adminBilling.patch('/services-pricing/:slug', requirePermission('services.edit'), async (c) => {
  const db = c.env.DB;
  const svc = await db.prepare('SELECT * FROM services WHERE slug = ? OR id = ?').bind(c.req.param('slug'), c.req.param('slug')).first<{ id: string; slug: string }>();
  if (!svc) throw new AppError('NOT_FOUND', 'Service not found');
  const body = await parseJsonBody(
    c,
    z.object({
      pricing_type: z.enum(['free', 'paid', 'subscription_included', 'pay_per_document']).optional(),
      price_npr: z.number().int().min(0).optional(),
      unlimited_free: z.boolean().optional(),
      is_free: z.boolean().optional()
    })
  );
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.pricing_type !== undefined) {
    sets.push('pricing_type = ?');
    params.push(body.pricing_type);
    /* keep the legacy is_free flag in sync for the public UI */
    sets.push('is_free = ?');
    params.push(body.pricing_type === 'free' ? 1 : 0);
  }
  if (body.is_free !== undefined) {
    sets.push('is_free = ?');
    params.push(body.is_free ? 1 : 0);
  }
  if (body.price_npr !== undefined) {
    sets.push('price_npr = ?');
    params.push(body.price_npr);
  }
  if (body.unlimited_free !== undefined) {
    sets.push('unlimited_free = ?');
    params.push(body.unlimited_free ? 1 : 0);
  }
  if (!sets.length) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), svc.id);
  await db.prepare(`UPDATE services SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  const row = await db
    .prepare('SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE id = ?')
    .bind(svc.id)
    .first();
  return ok(c, { ...row, is_free: (row as { is_free: number }).is_free === 1, unlimited_free: (row as { unlimited_free: number }).unlimited_free === 1 });
});

/* ── Payment gateways (masked config, mode switching) ────────── */

const SECRET_KEYS = new Set(['secret_key', 'password', 'private_key', 'api_key', 'salt_key']);

function maskConfig(config: Record<string, string>): Record<string, string> {
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(config)) {
    masked[k] = SECRET_KEYS.has(k) ? (v ? '••••••••' : '') : v;
  }
  return masked;
}

adminBilling.get('/gateways', requirePermission('payments.view'), async (c) => {
  const rows = (
    await c.env.DB.prepare('SELECT * FROM payment_gateways ORDER BY sort_order ASC').all()
  ).results as Array<Record<string, unknown>>;
  return ok(
    c,
    rows.map((r) => {
      const config = parseJson<Record<string, string>>(String(r.config_json ?? '{}'), {});
      const adapter = ADAPTERS[r.code as GatewayCode];
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        is_enabled: r.is_enabled === 1,
        mode: r.mode,
        config: maskConfig(config),
        configured: adapter ? adapter.hasLiveKeys(config) : false,
        note: r.note,
        sort_order: r.sort_order
      };
    })
  );
});

adminBilling.patch('/gateways/:code', requirePermission('payments.edit'), async (c) => {
  const db = c.env.DB;
  const gw = await db.prepare('SELECT * FROM payment_gateways WHERE code = ?').bind(c.req.param('code')).first<Record<string, unknown>>();
  if (!gw) throw new AppError('NOT_FOUND', `Gateway '${c.req.param('code')}' not installed`);
  const body = await parseJsonBody(
    c,
    z.object({
      is_enabled: z.boolean().optional(),
      mode: z.enum(['sandbox', 'production']).optional(),
      config: z.record(z.string(), z.string()).optional(),
      note: z.string().max(500).nullish()
    })
  );

  const current = parseJson<Record<string, string>>(String(gw.config_json ?? '{}'), {});
  /* Merge — masked placeholder values never overwrite real secrets. */
  const merged = { ...current };
  if (body.config) {
    for (const [k, v] of Object.entries(body.config)) {
      if (v === '' || v.startsWith('••')) continue; /* cleared/masked → keep existing */
      merged[k] = v;
    }
  }
  const adapter = ADAPTERS[gw.code as GatewayCode];
  const mode = body.mode ?? (gw.mode as string);
  if (mode === 'production' && body.is_enabled !== false) {
    if (!adapter || !adapter.hasLiveKeys(merged)) {
      throw new AppError(
        'CONFLICT',
        'Cannot run a gateway in production mode without complete credentials — enter the merchant keys first'
      );
    }
  }
  if (gw.code === 'phonepe' && body.is_enabled === true && !adapter?.hasLiveKeys(merged)) {
    throw new AppError(
      'CONFLICT',
      'PhonePe can only be enabled after a suitable Nepal merchant integration is configured and verified'
    );
  }

  const sets = ['config_json = ?', 'updated_at = ?'];
  const params: unknown[] = [JSON.stringify(merged), new Date().toISOString()];
  if (body.is_enabled !== undefined) {
    sets.push('is_enabled = ?');
    params.push(body.is_enabled ? 1 : 0);
  }
  if (body.mode !== undefined) {
    sets.push('mode = ?');
    params.push(body.mode);
  }
  if (body.note !== undefined) {
    sets.push('note = ?');
    params.push(body.note ?? null);
  }
  params.push(gw.id);
  await db.prepare(`UPDATE payment_gateways SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  await logSecurityEvent(c.env.DB, {
    actorUserId: c.get('user')?.id ?? null,
    action: 'payments.gateway.config_updated',
    entityType: 'payment_gateway',
    entityId: String(gw.id),
    requestId: c.get('requestId') ?? null,
    context: { gateway: gw.code, mode, enabled: body.is_enabled }
  });

  const row = await db.prepare('SELECT * FROM payment_gateways WHERE id = ?').bind(gw.id).first();
  return ok(c, {
    ...row,
    is_enabled: (row as { is_enabled: number }).is_enabled === 1,
    config: maskConfig(merged),
    configured: adapter ? adapter.hasLiveKeys(merged) : false
  });
});

/* ── Refunds (admin workflow) ────────────────────────────────── */

adminBilling.get('/refunds', requirePermission('payments.view'), async (c) => {
  const p = parsePagination(c);
  const status = c.req.query('status');
  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');
  const total =
    ((await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM refunds r WHERE ${whereSql}`).bind(...params).first<{ n: number }>())?.n ?? 0);
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT r.*, t.gateway, t.gateway_txn_ref, t.amount_npr AS txn_amount, t.refunded_npr AS txn_refunded,
                i.invoice_no, u.email AS user_email, u.full_name AS user_name
           FROM refunds r
           JOIN transactions t ON t.id = r.transaction_id
           LEFT JOIN invoices i ON i.id = r.invoice_id
           LEFT JOIN users u ON u.id = r.user_id
          WHERE ${whereSql}
          ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;
  return ok(c, rows, buildMeta(p, total));
});

adminBilling.post('/refunds/:id/approve', requirePermission('payments.edit'), async (c) => {
  const db = c.env.DB;
  const refund = await db.prepare('SELECT * FROM refunds WHERE id = ?').bind(c.req.param('id')).first<Record<string, unknown>>();
  if (!refund) throw new AppError('NOT_FOUND', 'Refund not found');
  if (refund.status !== 'requested') throw new AppError('CONFLICT', `Refund is '${refund.status}' — only requested refunds can be approved`);
  await db
    .prepare(`UPDATE refunds SET status = 'approved', processed_by = ?, updated_at = ? WHERE id = ?`)
    .bind(c.get('user')?.id ?? null, new Date().toISOString(), refund.id)
    .run();
  const row = await db.prepare('SELECT * FROM refunds WHERE id = ?').bind(refund.id).first();
  return ok(c, row);
});

adminBilling.post('/refunds/:id/reject', requirePermission('payments.edit'), async (c) => {
  const db = c.env.DB;
  const refund = await db.prepare('SELECT * FROM refunds WHERE id = ?').bind(c.req.param('id')).first<Record<string, unknown>>();
  if (!refund) throw new AppError('NOT_FOUND', 'Refund not found');
  if (refund.status !== 'requested' && refund.status !== 'approved') {
    throw new AppError('CONFLICT', `Refund is '${refund.status}' — cannot reject`);
  }
  await db
    .prepare(`UPDATE refunds SET status = 'rejected', processed_by = ?, updated_at = ? WHERE id = ?`)
    .bind(c.get('user')?.id ?? null, new Date().toISOString(), refund.id)
    .run();
  const row = await db.prepare('SELECT * FROM refunds WHERE id = ?').bind(refund.id).first();
  return ok(c, row);
});

adminBilling.post('/refunds/:id/process', requirePermission('payments.edit'), async (c) => {
  const db = c.env.DB;
  const refund = await db
    .prepare('SELECT * FROM refunds WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{
      id: string;
      transaction_id: string;
      invoice_id: string | null;
      user_id: string;
      amount_npr: number;
      reason: string | null;
      status: string;
    }>();
  if (!refund) throw new AppError('NOT_FOUND', 'Refund not found');
  if (refund.status !== 'approved') throw new AppError('CONFLICT', 'Approve the refund before processing it');

  const txn = await db
    .prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(refund.transaction_id)
    .first<{
      id: string;
      gateway: string;
      gateway_order_ref: string | null;
      amount_npr: number;
      status: string;
      refunded_npr: number;
      user_id: string;
      invoice_id: string | null;
      product_code: string | null;
    }>();
  if (!txn) throw new AppError('NOT_FOUND', 'Transaction not found');
  if (txn.refunded_npr >= txn.amount_npr) throw new AppError('CONFLICT', 'Transaction is already fully refunded');

  const now = new Date().toISOString();
  let gatewayRef = `MANUAL-${uuid().slice(0, 8).toUpperCase()}`;

  /* Attempt the real gateway refund when credentials are live. */
  const { loadGateway } = await import('../lib/gateways');
  try {
    const cfg = await loadGateway(db, c.env, txn.gateway as GatewayCode, { requireEnabled: false });
    const adapter = ADAPTERS[txn.gateway as GatewayCode];
    if (cfg.live && adapter.refund) {
      const res = await adapter.refund({
        txn: { id: txn.id, amount_npr: txn.amount_npr, gateway: txn.gateway, gateway_order_ref: txn.gateway_order_ref, product_code: txn.product_code, user_id: txn.user_id },
        amountNpr: refund.amount_npr,
        cfg,
        reason: refund.reason ?? 'customer refund'
      });
      gatewayRef = res.ref;
    }
  } catch {
    /* Gateway refund unavailable → recorded as manual processing. */
  }

  const newRefunded = Math.min(txn.amount_npr, txn.refunded_npr + refund.amount_npr);
  const fullyRefunded = newRefunded >= txn.amount_npr;

  await db.batch([
    db
      .prepare(`UPDATE refunds SET status = 'processed', gateway_ref = ?, processed_by = ?, updated_at = ? WHERE id = ?`)
      .bind(gatewayRef, c.get('user')?.id ?? null, now, refund.id),
    db
      .prepare(`UPDATE transactions SET refunded_npr = ?, status = ?, updated_at = ? WHERE id = ?`)
      .bind(newRefunded, fullyRefunded ? 'refunded' : txn.status, now, txn.id),
    ...(refund.invoice_id
      ? [
          db
            .prepare(`UPDATE invoices SET refunded_npr = ?, status = CASE WHEN ? >= total_npr THEN 'refunded' ELSE status END, updated_at = ? WHERE id = ?`)
            .bind(newRefunded, newRefunded, now, refund.invoice_id)
        ]
      : [])
  ]);

  const row = await db.prepare('SELECT * FROM refunds WHERE id = ?').bind(refund.id).first();

  /* Phase 7 — refund-processed notification (best-effort). */
  try {
    const { notifyUser } = await import('../lib/notify');
    await notifyUser(db, refund.user_id, {
      type: 'payment.refunded',
      templateCode: 'payment.refunded',
      channels: ['in_app'],
      vars: { amount: refund.amount_npr.toLocaleString('en-IN'), ref: gatewayRef },
      data: { refund_id: refund.id, transaction_id: txn.id }
    });
  } catch {
    /* ignore */
  }

  return ok(c, { refund: row, transaction_refunded_npr: newRefunded, fully_refunded: fullyRefunded, gateway_ref: gatewayRef });
});

/* ── Webhook events ledger ───────────────────────────────────── */

adminBilling.get('/webhook-events', requirePermission('payments.view'), async (c) => {
  const p = parsePagination(c);
  const gateway = c.req.query('gateway');
  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (gateway) {
    where.push('gateway = ?');
    params.push(gateway);
  }
  const whereSql = where.join(' AND ');
  const total =
    ((await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM gateway_webhook_events WHERE ${whereSql}`).bind(...params).first<{ n: number }>())?.n ?? 0);
  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM gateway_webhook_events WHERE ${whereSql} ORDER BY received_at DESC LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;
  return ok(c, rows, buildMeta(p, total));
});

/* ── Billing stats (payments dashboard) ──────────────────────── */

adminBilling.get('/billing/stats', requirePermission('billing.view'), async (c) => {
  const db = c.env.DB;
  const today = new Date().toISOString().slice(0, 10);
  const [
    collectedTotal,
    collectedToday,
    successCount,
    failedCount,
    pendingCount,
    refundRows,
    gatewayRows,
    activeSubs,
    monthlySeries,
    planMix
  ] = await Promise.all([
    db.prepare(`SELECT COALESCE(SUM(amount_npr),0) AS n FROM transactions WHERE status = 'success'`).first<{ n: number }>(),
    db.prepare(`SELECT COALESCE(SUM(amount_npr),0) AS n FROM transactions WHERE status = 'success' AND created_at >= ?`).bind(`${today}T00:00:00.000Z`).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM transactions WHERE status = 'success'`).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM transactions WHERE status = 'failed'`).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM transactions WHERE status = 'pending'`).first<{ n: number }>(),
    db.prepare(`SELECT COALESCE(SUM(amount_npr),0) AS amount, COUNT(*) AS n FROM refunds WHERE status = 'processed'`).first<{ amount: number; n: number }>(),
    db.prepare(
      `SELECT gateway, COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'success' THEN amount_npr ELSE 0 END),0) AS collected,
              ROUND(100.0 * SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) / COUNT(*), 1) AS success_rate
         FROM transactions GROUP BY gateway ORDER BY n DESC`
    ).all(),
    db.prepare(`SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'`).first<{ n: number }>(),
    db.prepare(
      `SELECT substr(created_at, 1, 7) AS month, COALESCE(SUM(amount_npr),0) AS collected, COUNT(*) AS n
         FROM transactions WHERE status = 'success' AND created_at >= date('now', '-6 months')
         GROUP BY substr(created_at, 1, 7) ORDER BY month ASC`
    ).all(),
    db.prepare(
      `SELECT p.slug, COUNT(*) AS n FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
        WHERE s.status = 'active' GROUP BY p.slug ORDER BY n DESC`
    ).all()
  ]);

  return ok(c, {
    collected_total_npr: collectedTotal?.n ?? 0,
    collected_today_npr: collectedToday?.n ?? 0,
    success_count: successCount?.n ?? 0,
    failed_count: failedCount?.n ?? 0,
    pending_count: pendingCount?.n ?? 0,
    refunds: { count: refundRows?.n ?? 0, amount_npr: refundRows?.amount ?? 0 },
    gateways: gatewayRows.results,
    active_subscriptions: activeSubs?.n ?? 0,
    monthly: monthlySeries.results,
    plan_mix: planMix.results
  });
});

/* ═══════════════════════════════════════════════════════════════
   PHASE 3 — KHALTI QR MANAGEMENT + PAYMENT VERIFICATION DASHBOARD

   • Admin uploads / replaces / (de)activates the Khalti QR image
     (stored in R2) with instructions + receiver information. The
     ONE active row is what every user payment screen displays.
   • Payment Verification queue: every manual QR payment request
     with the submitted Transaction ID, expected amount, optional
     screenshot and its current status.
   • Verify → settleTransaction() activates the Daily/Monthly
     subscription or releases the purchased document (the ONLY
     path that does). Reject → failTransaction() with a reason.
   Both record the admin identity + timestamp and write an audit
   log entry; both are idempotent on terminal states.
   ═══════════════════════════════════════════════════════════════ */

/* ── QR settings serialization (admin view) ──────────────────── */

function mapQrSettings(row: QrSettingsRow) {
  return {
    id: row.id,
    title: row.title,
    is_active: row.is_active === 1,
    image_url: `/api/v1/admin/payments/qr/${row.id}/image`,
    image_name: row.qr_image_name,
    image_size: row.qr_image_size,
    instructions: { en: row.instructions_en ?? '', ne: row.instructions_ne ?? '' },
    receiver: { name: row.receiver_name ?? '', account: row.receiver_account ?? '', note: row.receiver_note ?? '' },
    supported_apps: parseJson<string[]>(row.supported_apps_json, []),
    screenshot_required: row.screenshot_required === 1,
    uploaded_by: row.uploaded_by,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

adminBilling.get('/payments/qr', requirePermission('payments.view'), async (c) => {
  const rows = (
    await c.env.DB.prepare('SELECT * FROM qr_payment_settings ORDER BY is_active DESC, created_at DESC LIMIT 50').all<QrSettingsRow>()
  ).results;
  return ok(c, {
    active: rows.find((r) => r.is_active === 1) ? mapQrSettings(rows.find((r) => r.is_active === 1)!) : null,
    history: rows.map(mapQrSettings)
  });
});

/* ── GET /admin/payments/qr/:id/image — preview any QR row ────
   (the public /payments/qr/image only serves the ACTIVE QR). */
adminBilling.get('/payments/qr/:id/image', requirePermission('payments.view'), async (c) => {
  const row = await c.env.DB
    .prepare('SELECT * FROM qr_payment_settings WHERE id = ?')
    .bind(c.req.param('id'))
    .first<QrSettingsRow>();
  if (!row) throw new AppError('NOT_FOUND', `QR settings '${c.req.param('id')}' not found`);
  const object = await c.env.BUCKET.get(row.qr_image_key);
  if (!object) throw new AppError('NOT_FOUND', 'The QR image is missing from storage');
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': row.qr_image_mime || 'image/png',
      'Content-Disposition': `inline; filename="${row.qr_image_name ?? 'qr.png'}"`,
      'Cache-Control': 'private, max-age=300',
      'X-API-Version': c.env?.API_VERSION ?? 'v1',
      'X-Request-Id': c.get('requestId') ?? '',
      'X-Content-Type-Options': 'nosniff'
    }
  });
});

/* ── POST /admin/payments/qr — upload / replace the Khalti QR ──
   Multipart: file (required image), title, instructions_en/ne,
   receiver_name, receiver_account, receiver_note, supported_apps
   (comma-separated or JSON array), screenshot_required, activate.
   Uploading with activate=1 (default) deactivates the previous QR —
   history rows are kept for audit, only the latest active row is
   shown to payers. */
adminBilling.post('/payments/qr', requirePermission('payments.edit'), async (c) => {
  const admin = c.get('user');
  if (!admin) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const form = await c.req.formData();

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    throw new AppError('VALIDATION_ERROR', 'A QR image file (png/jpg/jpeg/webp) is required');
  }
  const { ext, mime } = validateUpload(file);
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', `The QR image must be png, jpg, jpeg or webp — received '.${ext}'`);
  }
  await verifyUploadContent(file, ext);

  const title = String(form.get('title') ?? '').trim() || 'Khalti QR';
  const instructionsEn = String(form.get('instructions_en') ?? '').trim() || null;
  const instructionsNe = String(form.get('instructions_ne') ?? '').trim() || null;
  const receiverName = String(form.get('receiver_name') ?? '').trim() || null;
  const receiverAccount = String(form.get('receiver_account') ?? '').trim() || null;
  const receiverNote = String(form.get('receiver_note') ?? '').trim() || null;
  const screenshotRequired = ['1', 'true', 'on'].includes(String(form.get('screenshot_required') ?? '').toLowerCase());
  const activate = !['0', 'false', 'off'].includes(String(form.get('activate') ?? '1').toLowerCase());

  const appsRaw = String(form.get('supported_apps') ?? '').trim();
  let supportedApps = ['Khalti App', 'Mobile Banking', 'connectIPS', 'PhonePay', 'IME Pay'];
  if (appsRaw) {
    const parsed = appsRaw.startsWith('[')
      ? parseJson<string[]>(appsRaw, [])
      : appsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    if (parsed.length > 0) supportedApps = parsed.slice(0, 10);
  }

  const key = `payments/qr/${uuid()}-${safeFileName(file.name)}`;
  await c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });

  /* The partial unique index (one active row) means the deactivate
     UPDATE MUST run before the INSERT — a batch that inserts first
     would violate idx_qr_settings_one_active mid-transaction. */
  const id = uuid();
  const now = new Date().toISOString();
  const stmts = [];
  if (activate) {
    stmts.push(
      c.env.DB
        .prepare('UPDATE qr_payment_settings SET is_active = 0, updated_at = ? WHERE is_active = 1')
        .bind(now)
    );
  }
  stmts.push(
    c.env.DB
      .prepare(
        `INSERT INTO qr_payment_settings
           (id, title, is_active, qr_image_key, qr_image_name, qr_image_mime, qr_image_size,
            instructions_en, instructions_ne, receiver_name, receiver_account, receiver_note,
            supported_apps_json, screenshot_required, uploaded_by, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(id, title, activate ? 1 : 0, key, file.name, mime, file.size, instructionsEn, instructionsNe,
        receiverName, receiverAccount, receiverNote, JSON.stringify(supportedApps), screenshotRequired ? 1 : 0,
        admin.id, now, now)
  );
  await c.env.DB.batch(stmts);

  await logSecurityEvent(c.env.DB, {
    actorUserId: admin.id,
    action: 'payments.qr.uploaded',
    entityType: 'qr_payment_settings',
    entityId: id,
    context: { file_name: file.name, size: file.size, activated: activate, replaced_previous: activate }
  });

  const row = await c.env.DB.prepare('SELECT * FROM qr_payment_settings WHERE id = ?').bind(id).first<QrSettingsRow>();
  return ok(c, { settings: row ? mapQrSettings(row) : null, activated: activate }, null, 201);
});

/* ── PATCH /admin/payments/qr/:id — edit settings / activate ─── */
const qrPatchSchema = z.object({
  title: z.string().min(1).max(80).optional(),
  instructions_en: z.string().max(1000).nullable().optional(),
  instructions_ne: z.string().max(1000).nullable().optional(),
  receiver_name: z.string().max(120).nullable().optional(),
  receiver_account: z.string().max(160).nullable().optional(),
  receiver_note: z.string().max(300).nullable().optional(),
  supported_apps: z.array(z.string().max(40)).max(10).optional(),
  screenshot_required: z.boolean().optional(),
  is_active: z.boolean().optional()
});

adminBilling.patch('/payments/qr/:id', requirePermission('payments.edit'), async (c) => {
  const admin = c.get('user');
  if (!admin) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, qrPatchSchema);
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM qr_payment_settings WHERE id = ?').bind(id).first<QrSettingsRow>();
  if (!row) throw new AppError('NOT_FOUND', `QR settings '${id}' not found`);

  const now = new Date().toISOString();
  /* Activating one QR must deactivate every other FIRST — the partial
     unique index (one active row) rejects a second active row even
     mid-operation. */
  if (body.is_active === true) {
    await c.env.DB
      .prepare('UPDATE qr_payment_settings SET is_active = 0, updated_at = ? WHERE is_active = 1 AND id != ?')
      .bind(now, id)
      .run();
  }
  await c.env.DB
    .prepare(
      `UPDATE qr_payment_settings
          SET title = ?, instructions_en = ?, instructions_ne = ?, receiver_name = ?, receiver_account = ?,
              receiver_note = ?, supported_apps_json = ?, screenshot_required = ?, is_active = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(
      body.title ?? row.title,
      body.instructions_en !== undefined ? body.instructions_en : row.instructions_en,
      body.instructions_ne !== undefined ? body.instructions_ne : row.instructions_ne,
      body.receiver_name !== undefined ? body.receiver_name : row.receiver_name,
      body.receiver_account !== undefined ? body.receiver_account : row.receiver_account,
      body.receiver_note !== undefined ? body.receiver_note : row.receiver_note,
      body.supported_apps ? JSON.stringify(body.supported_apps) : row.supported_apps_json,
      body.screenshot_required !== undefined ? (body.screenshot_required ? 1 : 0) : row.screenshot_required,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      now,
      id
    )
    .run();

  await logSecurityEvent(c.env.DB, {
    actorUserId: admin.id,
    action: 'payments.qr.updated',
    entityType: 'qr_payment_settings',
    entityId: id,
    context: { is_active: body.is_active, fields: Object.keys(body) }
  });

  const updated = await c.env.DB.prepare('SELECT * FROM qr_payment_settings WHERE id = ?').bind(id).first<QrSettingsRow>();
  return ok(c, { settings: updated ? mapQrSettings(updated) : null });
});

/* ── Payment Verification queue ─────────────────────────────── */

interface VerificationRow {
  id: string;
  user_id: string;
  amount_npr: number;
  status: string;
  created_at: string;
  updated_at: string | null;
  gateway_txn_ref: string | null;
  manual_submitted_at: string | null;
  manual_paid_at: string | null;
  manual_proof_key: string | null;
  manual_proof_name: string | null;
  manual_reject_reason: string | null;
  manual_verified_by: string | null;
  manual_verified_at: string | null;
  invoice_id: string | null;
  document_id: string | null;
  invoice_no: string | null;
  invoice_kind: string | null;
  user_name: string | null;
  user_email: string | null;
  user_phone: string | null;
  sub_period: string | null;
  plan_slug: string | null;
  plan_name_json: string | null;
  line_plan_slug: string | null;
  line_plan_name_json: string | null;
  line_period: string | null;
  service_slug: string | null;
  service_title_json: string | null;
  /* one-time SERVICE-CARD purchase (dedicated generator screens):
     invoice line item carries meta.service_slug, no document row */
  invoice_service_slug: string | null;
  invoice_service_title_json: string | null;
  company_name: string | null;
  verifier_email: string | null;
}

const VERIFICATION_SELECT = `
  SELECT t.id, t.user_id, t.amount_npr, t.status, t.created_at, t.updated_at,
         t.gateway_txn_ref, t.manual_submitted_at, t.manual_paid_at,
         t.manual_proof_key, t.manual_proof_name, t.manual_reject_reason,
         t.manual_verified_by, t.manual_verified_at,
         t.invoice_id, t.document_id, i.invoice_no, i.kind AS invoice_kind,
         u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
         s.billing_period AS sub_period, p.slug AS plan_slug, p.name_json AS plan_name_json,
         /* the plan the invoice is actually BUYING (upgrade/downgrade/
            new-subscription line item) — preferred over the
            subscription's current plan, which may still be Free */
         lip.slug AS line_plan_slug, lip.name_json AS line_plan_name_json,
         json_extract(i.line_items_json, '$[0].meta.new_billing_period') AS line_period,
         svc.slug AS service_slug, svc.title_json AS service_title_json,
         json_extract(i.line_items_json, '$[0].meta.service_slug') AS invoice_service_slug,
         isvc.title_json AS invoice_service_title_json,
         cm.name_en AS company_name, va.email AS verifier_email
    FROM transactions t
    JOIN users u ON u.id = t.user_id
    LEFT JOIN invoices i ON i.id = t.invoice_id
    LEFT JOIN subscriptions s ON s.id = i.subscription_id
    LEFT JOIN subscription_plans p ON p.id = s.plan_id
    LEFT JOIN subscription_plans lip ON lip.id = json_extract(i.line_items_json, '$[0].meta.plan_id')
    LEFT JOIN generated_documents d ON d.id = t.document_id
    LEFT JOIN services svc ON svc.id = d.service_id
    LEFT JOIN services isvc ON isvc.slug = json_extract(i.line_items_json, '$[0].meta.service_slug')
    LEFT JOIN companies cm ON cm.id = d.company_id
    LEFT JOIN users va ON va.id = t.manual_verified_by
   WHERE t.gateway = 'manual'`;

function mapVerification(r: VerificationRow) {
  /* Prefer the plan named on the INVOICE line item (what the payer is
     buying) — for upgrades/downgrades the subscription's current plan
     (e.g. Free) is NOT what the admin is verifying a payment for. */
  const linePlanName = r.line_plan_name_json
    ? parseJson<{ en: string; ne: string }>(r.line_plan_name_json, { en: r.line_plan_slug ?? '', ne: r.line_plan_slug ?? '' })
    : null;
  const planName = linePlanName
    ?? (r.plan_name_json ? parseJson<{ en: string; ne: string }>(r.plan_name_json, { en: r.plan_slug ?? '', ne: r.plan_slug ?? '' }) : null);
  const planSlug = r.line_plan_slug ?? r.plan_slug;
  const planPeriod = r.line_period ?? r.sub_period;
  const serviceTitle = r.service_title_json ? parseJson<{ en: string; ne: string }>(r.service_title_json, { en: r.service_slug ?? '', ne: r.service_slug ?? '' }) : null;
  /* One-time SERVICE-CARD purchase (no stored document — the invoice
   * line item carries the service slug). */
  const isServicePurchase = Boolean(r.invoice_service_slug);
  const servicePurchaseTitle = r.invoice_service_title_json
    ? parseJson<{ en: string; ne: string }>(r.invoice_service_title_json, { en: r.invoice_service_slug ?? '', ne: r.invoice_service_slug ?? '' })
    : null;
  const isDocument = r.document_id !== null || isServicePurchase;
  const isRenewal = r.invoice_kind === 'renewal' || r.invoice_kind === 'upgrade' || r.invoice_kind === 'downgrade';
  return {
    id: r.id,
    user_id: r.user_id,
    user: { name: r.user_name ?? '—', email: r.user_email ?? '—', phone: r.user_phone ?? null },
    company_name: r.company_name ?? null,
    payment_type: isDocument ? 'document' : 'subscription',
    type_label: isDocument
      ? 'One-time Document'
      : isRenewal
        ? `${r.invoice_kind} subscription`
        : `${planPeriod === 'daily' ? 'Daily' : planPeriod === 'monthly' ? 'Monthly' : planPeriod ?? ''} Subscription`,
    item_name: isDocument
      ? (serviceTitle
          ? { en: serviceTitle.en, ne: serviceTitle.ne }
          : servicePurchaseTitle
            ? { en: servicePurchaseTitle.en, ne: servicePurchaseTitle.ne }
            : null)
      : (planName ? { en: planName.en, ne: planName.ne } : null),
    item_slug: isDocument ? (r.service_slug ?? r.invoice_service_slug) : planSlug,
    service_name: serviceTitle ?? servicePurchaseTitle ?? null,
    plan_name: planName ?? null,
    billing_period: planPeriod,
    invoice_id: r.invoice_id,
    invoice_no: r.invoice_no,
    document_id: r.document_id,
    expected_amount_npr: r.amount_npr,
    submitted_txn_id: r.gateway_txn_ref,
    submitted_at: r.manual_submitted_at,
    paid_at: r.manual_paid_at,
    proof_url: r.manual_proof_key ? `/api/v1/payments/proof/${encodeURIComponent(r.manual_proof_key)}` : null,
    proof_name: r.manual_proof_name,
    status: r.status,
    submitted: r.manual_submitted_at !== null,
    reject_reason: r.manual_reject_reason,
    verified_by: r.manual_verified_by,
    verified_by_email: r.verifier_email,
    verified_at: r.manual_verified_at,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

adminBilling.get('/payments/verifications', requirePermission('payments.view'), async (c) => {
  const p = parsePagination(c);
  const status = c.req.query('status'); // pending | success | failed | all
  const type = c.req.query('type'); // subscription | document | all
  const submitted = c.req.query('submitted'); // only rows with a submitted Transaction ID

  const where: string[] = [];
  const params: unknown[] = [];
  if (status && status !== 'all') {
    where.push('t.status = ?');
    params.push(status);
  }
  if (submitted === '1') where.push("t.manual_submitted_at IS NOT NULL AND t.status = 'pending'");
  if (type === 'document') where.push("(t.document_id IS NOT NULL OR json_extract(i.line_items_json, '$[0].meta.service_slug') IS NOT NULL)");
  if (type === 'subscription') where.push("t.document_id IS NULL AND json_extract(i.line_items_json, '$[0].meta.service_slug') IS NULL");
  const whereSql = where.length > 0 ? ` AND ${where.join(' AND ')}` : '';

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM transactions t WHERE t.gateway = 'manual'${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(`${VERIFICATION_SELECT}${whereSql} ORDER BY t.manual_submitted_at DESC, t.created_at DESC LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all<VerificationRow>()
  ).results;

  const [pending, verified, rejected, pendingNpr] = await Promise.all([
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM transactions WHERE gateway = 'manual' AND status = 'pending' AND manual_submitted_at IS NOT NULL").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM transactions WHERE gateway = 'manual' AND status = 'success'").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM transactions WHERE gateway = 'manual' AND status = 'failed'").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COALESCE(SUM(amount_npr),0) AS n FROM transactions WHERE gateway = 'manual' AND status = 'pending' AND manual_submitted_at IS NOT NULL").first<{ n: number }>()
  ]);

  return ok(
    c,
    {
      items: rows.map(mapVerification),
      stats: {
        pending: pending?.n ?? 0,
        verified: verified?.n ?? 0,
        rejected: rejected?.n ?? 0,
        pending_amount_npr: pendingNpr?.n ?? 0
      }
    },
    buildMeta(p, total)
  );
});

adminBilling.get('/payments/verifications/:id', requirePermission('payments.view'), async (c) => {
  const row = (
    await c.env.DB.prepare(`${VERIFICATION_SELECT} AND t.id = ?`).bind(c.req.param('id')).all<VerificationRow>()
  ).results[0];
  if (!row) throw new AppError('NOT_FOUND', `Payment request '${c.req.param('id')}' not found`);
  const invoice = row.invoice_id
    ? ((await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(row.invoice_id).first<InvoiceRow>()) ?? null)
    : null;
  return ok(c, {
    payment: mapVerification(row),
    invoice: invoice
      ? { ...invoice, line_items: parseJson<Array<{ label: string; label_ne?: string; amount_npr: number }>>(invoice.line_items_json, []) }
      : null
  });
});

/* ── Verify — the ONLY path that settles a manual QR payment ────
   The admin has independently confirmed in the Khalti/account
   statement that the submitted Transaction ID is genuine, the
   amount matches and the money belongs to this payment request.
   settleTransaction() then marks the invoice paid (+ receipt),
   activates the Daily/Monthly subscription or releases the
   purchased document, exactly once (idempotent). */
adminBilling.post('/payments/verifications/:id/verify', requirePermission('payments.edit'), async (c) => {
  const admin = c.get('user');
  if (!admin) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, z.object({ note: z.string().max(500).optional() }));
  const db = c.env.DB;

  const row = (
    await db.prepare(`${VERIFICATION_SELECT} AND t.id = ?`).bind(c.req.param('id')).all<VerificationRow>()
  ).results[0];
  if (!row) throw new AppError('NOT_FOUND', `Payment request '${c.req.param('id')}' not found`);
  if (!row.manual_submitted_at || !row.gateway_txn_ref) {
    throw new AppError('CONFLICT', 'The user has not submitted a Transaction ID for this payment yet — nothing to verify');
  }

  if (row.status === 'success') {
    /* Already verified — still route through settleTransaction so a
     * PARTIAL settlement from an earlier crash (invoice left unpaid /
     * subscription never activated) is repaired before returning. */
    const rechecked = await settleTransaction(db, row.id, {
      ref: row.gateway_txn_ref!,
      method: 'manual',
      raw: { by_admin_id: admin.id, by_admin_email: admin.email ?? null, decision: 'reconcile-repair', decided_at: new Date().toISOString() }
    });
    const repaired = (rechecked as { repaired?: boolean }).repaired === true;
    return ok(c, {
      transaction: { id: row.id, status: row.status },
      changed: false,
      repaired,
      note: repaired
        ? 'Payment was already verified — missing invoice/subscription effects have been repaired'
        : 'This payment is already verified'
    });
  }
  if (row.status !== 'pending') {
    throw new AppError('CONFLICT', `This payment is '${row.status}' — only pending payments can be verified`);
  }

  const audit = {
    by_admin_id: admin.id,
    by_admin_email: admin.email ?? null,
    decision: 'verify',
    submitted_txn_id: row.gateway_txn_ref,
    expected_amount_npr: row.amount_npr,
    note: body.note ?? null,
    payment_type: row.document_id ? 'document' : 'subscription',
    decided_at: new Date().toISOString()
  };

  const settled = await settleTransaction(db, row.id, {
    ref: row.gateway_txn_ref,
    method: 'manual',
    raw: audit
  });

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE transactions SET manual_verified_by = ?, manual_verified_at = ?, updated_at = ? WHERE id = ?')
    .bind(admin.id, now, now, row.id)
    .run();

  /* Success notification — exact Phase 3 §8 copy per payment type. */
  const isDocument = row.document_id !== null;
  try {
    const sub = isDocument
      ? null
      : await db
          .prepare('SELECT s.user_id, s.ends_at, p.slug AS plan_slug FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.id = (SELECT subscription_id FROM invoices WHERE id = ?)')
          .bind(row.invoice_id)
          .first<{ user_id: string; ends_at: string | null; plan_slug: string }>();
    await notifyUser(db, row.user_id, {
      type: 'payment.manual.verified',
      title: { en: 'Payment verified', ne: 'भुक्तानी प्रमाणित भयो' },
      body: isDocument
        ? {
            en: 'Payment verified successfully. Your document is now available for download.',
            ne: 'भुक्तानी सफलतापूर्वक प्रमाणित भयो। तपाईंको कागजात अब डाउनलोडका लागि उपलब्ध छ।'
          }
        : {
            en: 'Payment verified successfully. Your subscription is now active. You can now generate documents according to your plan.',
            ne: 'भुक्तानी सफलतापूर्वक प्रमाणित भयो। तपाईंको सदस्यता अब सक्रिय छ। अब तपाईं आफ्नो योजनाअनुसार कागजातहरू बनाउन सक्नुहुन्छ।'
          },
      channels: ['in_app'],
      vars: { amount: row.amount_npr.toLocaleString('en-IN'), ref: row.gateway_txn_ref },
      data: { transaction_id: row.id, plan_slug: sub?.plan_slug ?? null, document_id: row.document_id }
    });
  } catch {
    /* notifications never break verification */
  }

  await logSecurityEvent(db, {
    actorUserId: admin.id,
    action: 'payments.manual.verified',
    entityType: 'transaction',
    entityId: row.id,
    context: audit
  });

  return ok(c, {
    transaction: settled.transaction,
    changed: settled.changed,
    note: settled.changed
      ? isDocument
        ? 'Payment verified — the purchased document is now available'
        : 'Payment verified — subscription activated'
      : 'Payment was already settled'
  });
});

/* ── Reject — admin found the Transaction ID/amount does not match ── */
adminBilling.post('/payments/verifications/:id/reject', requirePermission('payments.edit'), async (c) => {
  const admin = c.get('user');
  if (!admin) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({ reason: z.string().min(3, 'A rejection reason is required').max(500) })
  );
  const db = c.env.DB;

  const row = (
    await db.prepare(`${VERIFICATION_SELECT} AND t.id = ?`).bind(c.req.param('id')).all<VerificationRow>()
  ).results[0];
  if (!row) throw new AppError('NOT_FOUND', `Payment request '${c.req.param('id')}' not found`);

  if (row.status === 'failed') {
    return ok(c, { transaction: { id: row.id, status: row.status }, changed: false, note: 'This payment was already rejected' });
  }
  if (row.status !== 'pending') {
    throw new AppError('CONFLICT', `This payment is '${row.status}' — only pending payments can be rejected`);
  }

  const audit = {
    by_admin_id: admin.id,
    by_admin_email: admin.email ?? null,
    decision: 'reject',
    submitted_txn_id: row.gateway_txn_ref,
    expected_amount_npr: row.amount_npr,
    reason: body.reason,
    decided_at: new Date().toISOString()
  };

  await failTransaction(db, row.id, `Admin rejected: ${body.reason}`, audit);

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE transactions SET manual_reject_reason = ?, updated_at = ? WHERE id = ?')
    .bind(body.reason, now, row.id)
    .run();

  /* Rejection notification — exact Phase 3 §8 copy + the reason. */
  try {
    await notifyUser(db, row.user_id, {
      type: 'payment.manual.rejected',
      title: { en: 'Payment could not be verified', ne: 'भुक्तानी प्रमाणित हुन सकेन' },
      body: {
        en: `Your payment could not be verified. Please check your Transaction ID and contact Admin if you believe this is an error. Reason: ${body.reason}`,
        ne: `तपाईंको भुक्तानी प्रमाणित हुन सकेन। कृपया आफ्नो Transaction ID जाँच गर्नुहोस्; यो त्रुटि भएको ठान्नुहुन्छ भने Admin सम्पर्क गर्नुहोस्। कारण: ${body.reason}`
      },
      channels: ['in_app'],
      data: { transaction_id: row.id, reason: body.reason, document_id: row.document_id }
    });
  } catch {
    /* notifications never break rejection */
  }

  await logSecurityEvent(db, {
    actorUserId: admin.id,
    action: 'payments.manual.rejected',
    entityType: 'transaction',
    entityId: row.id,
    context: audit
  });

  return ok(c, { transaction: { id: row.id, status: 'failed' }, changed: true, note: 'Payment rejected — the user has been notified with the reason' });
});

export default adminBilling;
