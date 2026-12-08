/* ── /api/v1/users — user management (permission-guarded) ────────
   GET   /        users.view    list/search/filter users
   GET   /:id     users.view    user detail
   PATCH /:id     users.edit    update profile / status
   Super Admin accounts can only be modified by Super Admins. ── */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, AuthUser } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJsonBody } from '../lib/validation';
import { buildMeta, orderClause, parsePagination, parseSort, searchParam } from '../lib/pagination';
import { loadRoles, requireAuth, requirePermission, revokeAllUserSessions } from '../lib/auth';
import { clientIp } from '../lib/ratelimit';
import { logSecurityEvent } from '../lib/audit';
import { notifyUser } from '../lib/notify';
import { billingUsageSummary } from '../lib/billing';
import { adToBs, BS_MONTHS_EN, BS_MONTHS_NE } from '../lib/engine/nepali';
import { parseJson } from '../lib/validation';
import type { D1Database } from '../types';

const users = new Hono<AppEnv>();

users.use('*', requireAuth);

/* ── GET /me/dashboard — the signed-in user's own overview ─────
   Phase 8: real numbers for the user dashboard KPI cards, charts
   and quota ring (replaces the last prototype dictionary). Self-
   scoped only — no users.view permission required. */
users.get('/me/dashboard', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  /* KPI counters (single-row queries) */
  const [documentsTotal, pendingSubmissions, companiesActive] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS n FROM generated_documents WHERE user_id = ?').bind(user.id).first<{ n: number }>(),
    db.prepare("SELECT COUNT(*) AS n FROM generated_documents WHERE user_id = ? AND status = 'submitted'").bind(user.id).first<{ n: number }>(),
    db.prepare("SELECT COUNT(*) AS n FROM companies WHERE owner_user_id = ? AND status = 'active'").bind(user.id).first<{ n: number }>()
  ]);

  /* Quota — the plan's governing window, three-plan model:
     • active Daily / Monthly subscriber → ONE combined quota counted
       per purchased period from the subscription's quota anchor
       (Daily 5 / Monthly 150 — free AND paid service cards);
     • otherwise the Free tier → the admin-configured daily free
       document count (1/day), resetting at Nepal midnight. */
  const usage = await billingUsageSummary(db, user.id);
  const subValid =
    !!usage.unified.active;
  const quota = subValid
    ? {
        unlimited: false as const,
        used: usage.unified.used_period,
        limit: usage.unified.period_limit,
        window: (usage.plan_slug === 'daily' ? 'daily' : 'monthly') as 'daily' | 'monthly',
        percent: usage.unified.period_limit > 0
          ? Math.min(100, Math.round((usage.unified.used_period / usage.unified.period_limit) * 100))
          : 0,
        remaining: Math.max(0, usage.unified.period_limit - usage.unified.used_period),
        exhausted: usage.unified.exhausted,
        reset_at: usage.unified.reset_at
      }
    : usage.unlimited
      ? { unlimited: true as const, used: usage.advanced.used_month, limit: null as number | null, window: 'unlimited' as const, percent: 0, remaining: null as number | null, exhausted: false, reset_at: null as string | null }
      : {
          unlimited: false as const,
          used: usage.free.used_today,
          limit: usage.free.daily_limit,
          window: 'daily' as const,
          percent: usage.free.daily_limit > 0 ? Math.min(100, Math.round((usage.free.used_today / usage.free.daily_limit) * 100)) : 0,
          remaining: Math.max(0, usage.free.daily_limit - usage.free.used_today),
          exhausted: usage.free.exhausted,
          reset_at: usage.free.reset_at
        };

  /* Monthly chart — documents bucketed by Bikram Sambat month for
     the last 12 BS months (labels are true BS month names). */
  const since = new Date(Date.now() - 400 * 24 * 3_600_000).toISOString();
  const dateRows = (
    await db
      .prepare('SELECT created_at FROM generated_documents WHERE user_id = ? AND created_at >= ?')
      .bind(user.id, since)
      .all<{ created_at: string }>()
  ).results;
  const buckets = new Map<string, number>();
  for (const r of dateRows) {
    const t = new Date(r.created_at);
    if (Number.isNaN(t.getTime())) continue;
    const bs = adToBs({ year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() });
    const key = `${bs.year}-${String(bs.month).padStart(2, '0')}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  let cursor = todayBs12();
  const monthly: { bs_year: number; bs_month: number; count: number; label: { ne: string; en: string } }[] = [];
  for (let i = 0; i < 12; i++) {
    const key = `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
    monthly.unshift({
      bs_year: cursor.year,
      bs_month: cursor.month,
      count: buckets.get(key) ?? 0,
      label: { ne: BS_MONTHS_NE[cursor.month - 1], en: BS_MONTHS_EN[cursor.month - 1] }
    });
    cursor = prevBsMonth(cursor);
  }

  /* Category split — top 5 categories by generated documents. */
  const catRows = (
    await db
      .prepare(
        `SELECT c.id, c.label_json, COUNT(*) AS n
           FROM generated_documents d
           JOIN services s ON s.id = d.service_id
           JOIN service_categories c ON c.id = s.category_id
          WHERE d.user_id = ?
          GROUP BY c.id
          ORDER BY n DESC
          LIMIT 5`
      )
      .bind(user.id)
      .all<{ id: string; label_json: string; n: number }>()
  ).results.map((r) => ({
    id: r.id,
    label: parseJson<{ en: string; ne: string }>(r.label_json, { en: '—', ne: '—' }),
    count: r.n
  }));
  const categorizedTotal = (
    await db
      .prepare(
        `SELECT COUNT(*) AS n
           FROM generated_documents d
           JOIN services s ON s.id = d.service_id
          WHERE d.user_id = ? AND s.category_id IS NOT NULL`
      )
      .bind(user.id)
      .first<{ n: number }>()
  )?.n ?? 0;
  const otherCount = categorizedTotal - catRows.reduce((s, r) => s + r.count, 0);
  if (otherCount > 0) {
    catRows.push({ id: 'other', label: { en: 'Other', ne: 'अन्य' }, count: otherCount });
  }

  return ok(c, {
    documents_total: documentsTotal?.n ?? 0,
    pending_submissions: pendingSubmissions?.n ?? 0,
    companies_active: companiesActive?.n ?? 0,
    quota: {
      ...quota,
      plan_slug: usage.plan_slug,
      plan_name: usage.plan_name
    },
    monthly,
    category_split: catRows
  });
});

/* BS month cursor helpers (no dependency on calendar internals). */
function todayBs12(): { year: number; month: number } {
  const t = new Date();
  const bs = adToBs({ year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() });
  return { year: bs.year, month: bs.month };
}
function prevBsMonth(m: { year: number; month: number }): { year: number; month: number } {
  return m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 };
}

const USER_SORT_WHITELIST = ['created_at', 'full_name'] as const;
const USER_STATUSES = ['active', 'suspended', 'deleted'] as const;

/** Public user columns (never password_hash), with optional alias. */
const PUBLIC_USER_SELECT = `u.id, u.email, u.phone, u.full_name, u.locale, u.account_type, u.status,
  u.email_verified_at, u.phone_verified_at, u.must_change_password, u.last_login_at, u.created_at, u.updated_at`;

interface PublicUserRow {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  locale: string;
  account_type: string;
  status: string;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string | null;
}

const patchSchema = z.object({
  full_name: z.string().min(1).max(200).optional(),
  phone: z.string().min(5).max(30).nullable().optional(),
  status: z.enum(USER_STATUSES).optional(),
  /* Phase 7 — suspension metadata (stored in the audit context) */
  reason: z.string().max(300).optional(),
  notify_user: z.boolean().optional()
});

async function rolesForUsers(db: D1Database, userIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (userIds.length === 0) return map;
  const placeholders = userIds.map(() => '?').join(',');
  const rows = (
    await db
      .prepare(
        `SELECT ur.user_id, r.slug
           FROM user_roles ur
           JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id IN (${placeholders})`
      )
      .bind(...userIds)
      .all<{ user_id: string; slug: string }>()
  ).results;
  for (const row of rows) {
    const list = map.get(row.user_id) ?? [];
    list.push(row.slug);
    map.set(row.user_id, list);
  }
  return map;
}

users.get('/', requirePermission('users.view'), async (c) => {
  const p = parsePagination(c);
  const sort = parseSort(c, USER_SORT_WHITELIST);
  const q = searchParam(c);
  const status = c.req.query('status');
  const role = c.req.query('role');

  if (status !== undefined && status !== '' && !(USER_STATUSES as readonly string[]).includes(status)) {
    throw new AppError('VALIDATION_ERROR', `status must be one of: ${USER_STATUSES.join(', ')}`);
  }
  if (role !== undefined && role !== '' && !/^[a-z0-9-]+$/.test(role)) {
    throw new AppError('VALIDATION_ERROR', "Query parameter 'role' must be a role slug");
  }

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (q) {
    where.push('(u.full_name LIKE ? OR u.email LIKE ?)');
    params.push(q, q);
  }
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }
  if (role) {
    where.push(
      `EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.slug = ?)`
    );
    params.push(role);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM users u WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const order = orderClause(sort, 'ORDER BY u.created_at DESC', 'u');
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT ${PUBLIC_USER_SELECT}
           FROM users u
          WHERE ${whereSql}
          ${order}
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all<PublicUserRow>()
  ).results;

  const roleMap = await rolesForUsers(c.env.DB, rows.map((r) => r.id));
  return ok(
    c,
    rows.map((row) => ({ ...row, roles: roleMap.get(row.id) ?? [] })),
    buildMeta(p, total)
  );
});

users.get('/:id', requirePermission('users.view'), async (c) => {
  const id = c.req.param('id');
  const user = await c.env.DB
    .prepare(
      `SELECT ${PUBLIC_USER_SELECT} FROM users u WHERE u.id = ?`
    )
    .bind(id)
    .first<PublicUserRow>();
  if (!user) throw new AppError('NOT_FOUND', 'User not found');
  const roles = await loadRoles(c.env.DB, id);
  return ok(c, { ...user, roles });
});

users.patch('/:id', requirePermission('users.edit'), async (c) => {
  const id = c.req.param('id');
  const body = await parseJsonBody(c, patchSchema);
  const db = c.env.DB;
  const caller = c.get('user') as AuthUser;

  const target = await db.prepare('SELECT id FROM users WHERE id = ?').bind(id).first();
  if (!target) throw new AppError('NOT_FOUND', 'User not found');

  /* Cross-tenant guard: only a super_admin may modify super_admins,
     and nobody may suspend themselves through this endpoint. */
  const targetRoles = await loadRoles(db, id);
  if (targetRoles.includes('super_admin') && !caller.roles.includes('super_admin')) {
    throw new AppError('FORBIDDEN', 'Only a Super Admin can modify Super Admin accounts');
  }
  if (body.status !== undefined && body.status !== 'active' && caller.id === id) {
    throw new AppError('FORBIDDEN', 'You cannot suspend or delete your own account');
  }

  if (body.phone) {
    const phoneTaken = await db
      .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
      .bind(body.phone, id)
      .first();
    if (phoneTaken) throw new AppError('CONFLICT', 'Another account already uses this phone number');
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.full_name !== undefined) {
    sets.push('full_name = ?');
    params.push(body.full_name.trim());
  }
  if (body.phone !== undefined) {
    sets.push('phone = ?');
    params.push(body.phone);
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    params.push(body.status);
  }
  if (sets.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Nothing to update — provide full_name, phone or status');
  }
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), id);

  await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  /* Suspension/deletion kills every active session immediately. */
  if (body.status !== undefined && body.status !== 'active') {
    await revokeAllUserSessions(db, id);
  }
  /* Phase 7 — notify the user about an account status change. */
  if (body.status !== undefined && body.notify_user) {
    await notifyUser(db, id, {
      type: body.status === 'active' ? 'account.restored' : 'account.suspended',
      templateCode: body.status === 'active' ? 'account.restored' : 'account.suspended',
      channels: ['in_app'],
      vars: { reason: body.reason ?? '—' },
      data: { status: body.status }
    });
  }
  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: body.status === 'suspended' ? 'user.suspended' : body.status === 'active' ? 'user.restored' : 'user.updated',
    entityType: 'user',
    entityId: id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { fields: Object.keys(body), status: body.status ?? null, reason: body.reason ?? null, notified: body.notify_user === true }
  });

  const updated = await db
    .prepare(`SELECT ${PUBLIC_USER_SELECT} FROM users u WHERE u.id = ?`)
    .bind(id)
    .first<PublicUserRow>();
  const roles = await loadRoles(db, id);
  return ok(c, { ...updated, roles });
});

export default users;
