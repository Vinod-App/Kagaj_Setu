/* ═══════════════════════════════════════════════════════════════
   /api/v1/admin — admin operations, staff & RBAC management

   Permission guards (server-side, enforced per route):
     GET    /stats               dashboard.view
     GET    /audit-logs          audit.view
     GET    /settings            settings.view
     PATCH  /settings/:key       settings.edit
     GET    /roles               roles.view
     GET    /permissions         roles.view
     GET    /staff               users.view
     POST   /staff               users.create + roles.edit
     GET    /staff/:id           users.view
     PATCH  /staff/:id           users.edit (+ roles.edit when roles change)
     POST   /staff/:id/reset-access  users.edit
     GET    /staff/:id/activity  audit.view

   Privilege-escalation guards:
     • Only a super_admin may create/modify/grant the super_admin role.
     • A caller can never grant a permission they do not hold
       (super_admin exempt) nor assign roles above their own.
     • No self-service role/status changes; super_admin accounts are
       protected from non-super admins entirely.
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv, AuthUser, D1Database } from '../types';
import { STAFF_ROLES } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import {
  hasPermission,
  requireAuth,
  requirePermission,
  requireRole,
  revokeAllUserSessions
} from '../lib/auth';
import { hashPassword, verifyPassword } from '../lib/crypto';
import {
  assertPasswordPolicy,
  isPasswordReused,
  recordPasswordHistory
} from '../lib/account-security';
import { clientIp } from '../lib/ratelimit';
import { uuid } from '../lib/ids';
import { logSecurityEvent } from '../lib/audit';

const admin = new Hono<AppEnv>();

admin.use('*', requireAuth);

/* ── GET /admin/stats — Phase 7 dashboard metrics ──────────────
   All 12 requested KPIs + trend series + plan mix + top services,
   computed live from the database. */
admin.get('/stats', requirePermission('dashboard.view'), async (c) => {
  const db = c.env.DB;

  const [
    users,
    activeUsers,
    companies,
    services,
    documents,
    freeDocuments,
    paidDocuments,
    transactions,
    subscriptions,
    activeSubscriptions,
    pendingProcesses,
    supportTickets,
    revenueRow
  ] = await Promise.all([
    countOf(db, 'users'),
    /* "active" = logged in during the last 30 days */
    db
      .prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'active' AND last_login_at >= datetime('now', '-30 days')`)
      .first<{ n: number }>(),
    countOf(db, 'companies'),
    countOf(db, 'services'),
    countOf(db, 'generated_documents'),
    /* free vs paid split: paid = a transaction settled successfully behind it */
    db
      .prepare(`SELECT COUNT(*) AS n FROM generated_documents WHERE status != 'draft' AND id NOT IN
                (SELECT document_id FROM transactions WHERE document_id IS NOT NULL AND status = 'success')`)
      .first<{ n: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM transactions WHERE document_id IS NOT NULL AND status = 'success'`)
      .first<{ n: number }>(),
    countOf(db, 'transactions'),
    countOf(db, 'subscriptions'),
    db.prepare(`SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'`).first<{ n: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM government_processes WHERE status IN ('not_started','in_progress','on_hold','correction_required')`)
      .first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM support_tickets WHERE status IN ('open','pending')`).first<{ n: number }>(),
    db
      .prepare(`SELECT COALESCE(SUM(amount_npr), 0) AS total FROM transactions WHERE status = 'success'`)
      .first<{ total: number }>()
  ]);

  const recentUsers = (
    await db
      .prepare('SELECT id, email, phone, full_name, status, created_at FROM users ORDER BY created_at DESC LIMIT 5')
      .all()
  ).results;

  const recentDocuments = (
    await db
      .prepare(
        `SELECT d.id, d.title, d.status, d.created_at, u.email AS user_email
           FROM generated_documents d
           LEFT JOIN users u ON u.id = d.user_id
          ORDER BY d.created_at DESC
          LIMIT 5`
      )
      .all()
  ).results;

  /* Top services by documents generated (all time) */
  const topServices = (
    await db
      .prepare(
        `SELECT sv.slug,
                COALESCE(json_extract(sv.title_json, '$.en'), sv.slug) AS title_en,
                COALESCE(json_extract(sv.title_json, '$.ne'), json_extract(sv.title_json, '$.en')) AS title_ne,
                COUNT(d.id) AS docs
           FROM services sv
           LEFT JOIN document_templates dt ON dt.service_id = sv.id
           LEFT JOIN generated_documents d ON d.template_id = dt.id
          GROUP BY sv.id
          ORDER BY docs DESC, sv.popularity DESC
          LIMIT 5`
      )
      .all()
  ).results.map((r) => ({ slug: r.slug, title: { en: r.title_en, ne: r.title_ne }, docs: Number(r.docs ?? 0) }));

  /* 6-month series: new users, documents, collected revenue */
  const monthly = (
    await db
      .prepare(
        `SELECT m.month AS month,
                (SELECT COUNT(*) FROM users u WHERE strftime('%Y-%m', u.created_at) = m.month) AS users,
                (SELECT COUNT(*) FROM generated_documents d WHERE strftime('%Y-%m', d.created_at) = m.month) AS documents,
                (SELECT COALESCE(SUM(t.amount_npr), 0) FROM transactions t
                  WHERE strftime('%Y-%m', t.created_at) = m.month AND t.status = 'success') AS revenue_npr
           FROM (SELECT DISTINCT strftime('%Y-%m', x.created_at) AS month
                   FROM (
                     SELECT created_at FROM users
                     UNION ALL SELECT created_at FROM generated_documents
                     UNION ALL SELECT created_at FROM transactions
                   ) x
                  WHERE x.created_at IS NOT NULL
                    AND x.created_at >= datetime('now', '-6 months')) m
          ORDER BY month ASC`
      )
      .all()
  ).results.map((r) => ({
    month: String(r.month ?? ''),
    users: Number(r.users ?? 0),
    documents: Number(r.documents ?? 0),
    revenue_npr: Number(r.revenue_npr ?? 0)
  }));

  /* Active-subscription mix per plan */
  const planMix = (
    await db
      .prepare(
        `SELECT p.slug, COUNT(s.id) AS n
           FROM subscription_plans p
           LEFT JOIN subscriptions s ON s.plan_id = p.id AND s.status = 'active'
          GROUP BY p.id ORDER BY n DESC`
      )
      .all()
  ).results.map((r) => ({ slug: r.slug, n: Number(r.n ?? 0) }));

  return ok(c, {
    users,
    active_users: activeUsers?.n ?? 0,
    companies,
    services,
    documents,
    free_documents: freeDocuments?.n ?? 0,
    paid_documents: paidDocuments?.n ?? 0,
    transactions,
    subscriptions,
    active_subscriptions: activeSubscriptions?.n ?? 0,
    pending_processes: pendingProcesses?.n ?? 0,
    support_tickets: supportTickets?.n ?? 0,
    revenue_npr_total: revenueRow?.total ?? 0,
    recent_users: recentUsers,
    recent_documents: recentDocuments,
    top_services: topServices,
    monthly,
    plan_mix: planMix
  });
});

async function countOf(db: D1Database, table: string): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return row?.n ?? 0;
}

/* ── GET /admin/audit-logs (paginated, filterable) ─────────────── */

admin.get('/audit-logs', requirePermission('audit.view'), async (c) => {
  const p = parsePagination(c);
  const entityType = c.req.query('entity_type');
  const action = c.req.query('action');
  const actor = c.req.query('actor_user_id');

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (entityType) {
    where.push('entity_type = ?');
    params.push(entityType);
  }
  if (action) {
    where.push('a.action LIKE ?');
    params.push(`%${action}%`);
  }
  if (actor) {
    where.push('actor_user_id = ?');
    params.push(actor);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM audit_logs a WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT a.id, a.actor_user_id, a.actor_type, a.action, a.entity_type, a.entity_id,
                a.ip_address, a.user_agent, a.request_id, a.created_at, u.email AS actor_email
           FROM audit_logs a
           LEFT JOIN users u ON u.id = a.actor_user_id
          WHERE ${whereSql}
          ORDER BY a.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

/* ── System settings ─────────────────────────────────────────── */

admin.get('/settings', requirePermission('settings.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT key, value_json, type, description, updated_by, updated_at FROM system_settings ORDER BY key ASC')
      .all()
  ).results;

  return ok(
    c,
    rows.map((row) => ({
      key: row.key,
      value: parseJson<unknown>(row.value_json as string, null),
      type: row.type,
      description: row.description,
      updated_by: row.updated_by,
      updated_at: row.updated_at
    }))
  );
});

const patchSettingSchema = z.object({
  value: z.unknown()
});

admin.patch('/settings/:key', requirePermission('settings.edit'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const key = c.req.param('key');
  if (!/^[a-z0-9_.-]+$/i.test(key) || key.length > 100) {
    throw new AppError('VALIDATION_ERROR', 'Setting key must be alphanumeric/._- (max 100 chars)');
  }
  const body = await parseJsonBody(c, patchSettingSchema);

  let type = 'string';
  if (typeof body.value === 'number') type = 'number';
  else if (typeof body.value === 'boolean') type = 'boolean';
  else if (body.value !== null && typeof body.value === 'object') type = 'json';

  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO system_settings (key, value_json, type, description, updated_by, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         type = excluded.type,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(key, JSON.stringify(body.value ?? null), type, user.id, now)
    .run();

  const row = await c.env.DB
    .prepare('SELECT key, value_json, type, description, updated_by, updated_at FROM system_settings WHERE key = ?')
    .bind(key)
    .first();

  return ok(c, {
    key: row?.key ?? key,
    value: parseJson<unknown>(row?.value_json as string, null),
    type: row?.type,
    updated_by: row?.updated_by,
    updated_at: row?.updated_at
  });
});

/* ═══════════════════════════════════════════════════════════════
   Roles & permissions catalog
   ═══════════════════════════════════════════════════════════════ */

admin.get('/roles', requirePermission('roles.view'), async (c) => {
  const roles = (
    await c.env.DB
      .prepare(
        `SELECT r.id, r.slug, r.name_en, r.name_ne, r.description, r.is_system, r.created_at,
                (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.id) AS user_count
           FROM roles r
          ORDER BY CASE r.slug
                     WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 WHEN 'manager' THEN 3
                     WHEN 'technician' THEN 4 WHEN 'accountant' THEN 5 WHEN 'document_specialist' THEN 6
                     WHEN 'support' THEN 7 WHEN 'sub_user' THEN 8 ELSE 9 END, r.slug`
      )
      .all()
  ).results;

  const withPermissions = await Promise.all(
    roles.map(async (role) => {
      const perms = (
        await c.env.DB
          .prepare(
            `SELECT p.slug FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
              WHERE rp.role_id = ? ORDER BY p.slug`
          )
          .bind(role.id as string)
          .all<{ slug: string }>()
      ).results.map((r) => r.slug);
      return { ...role, permissions: perms };
    })
  );

  return ok(c, withPermissions);
});

admin.get('/permissions', requirePermission('roles.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT slug, module, action, description FROM permissions ORDER BY module, action')
      .all()
  ).results;

  const grouped: Record<string, { slug: string; action: string; description: string | null }[]> = {};
  for (const row of rows) {
    const module = String(row.module);
    grouped[module] = grouped[module] ?? [];
    grouped[module].push({ slug: String(row.slug), action: String(row.action), description: (row.description as string | null) ?? null });
  }
  return ok(c, grouped);
});

/* ═══════════════════════════════════════════════════════════════
   Staff management (sub-users)
   ═══════════════════════════════════════════════════════════════ */

const STAFF_SELECT = `u.id, u.email, u.phone, u.full_name, u.locale, u.account_type, u.status,
  u.email_verified_at, u.phone_verified_at, u.must_change_password, u.last_login_at, u.created_at, u.updated_at`;

async function rolesOf(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(
      `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY r.slug`
    )
    .bind(userId)
    .all<{ slug: string }>();
  return rows.results.map((r) => r.slug);
}

async function directPermissionsOf(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(
      `SELECT p.slug FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
        WHERE up.user_id = ? ORDER BY p.slug`
    )
    .bind(userId)
    .all<{ slug: string }>();
  return rows.results.map((r) => r.slug);
}

async function restrictionsOf(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(`SELECT module FROM user_module_restrictions WHERE user_id = ? ORDER BY module`)
    .bind(userId)
    .all<{ module: string }>();
  return rows.results.map((r) => r.module);
}

async function staffProfileOf(db: D1Database, userId: string): Promise<Record<string, unknown> | null> {
  return db
    .prepare(
      `SELECT employee_code, department, designation, office_id, is_active FROM staff_profiles WHERE user_id = ?`
    )
    .bind(userId)
    .first<Record<string, unknown>>();
}

/* Guard helpers ──────────────────────────────────────────────── */

function assertNotSelf(c: Context<AppEnv>, targetId: string, what: string): void {
  const caller = c.get('user');
  if (caller && caller.id === targetId) {
    throw new AppError('FORBIDDEN', `You cannot ${what} on your own account`);
  }
}

async function assertCanManageTarget(db: D1Database, caller: AuthUser, targetId: string): Promise<void> {
  const targetRoles = await rolesOf(db, targetId);
  if (targetRoles.includes('super_admin') && !caller.roles.includes('super_admin')) {
    throw new AppError('FORBIDDEN', 'Only a Super Admin can manage Super Admin accounts');
  }
}

async function assertCanAssignRoles(caller: AuthUser, roleSlugs: string[]): Promise<void> {
  if (caller.roles.includes('super_admin')) return;
  for (const slug of roleSlugs) {
    if ((slug === 'super_admin' || slug === 'admin') && !caller.roles.includes(slug)) {
      throw new AppError('FORBIDDEN', `Only holders of the ${slug} role may assign it`);
    }
    if (!(STAFF_ROLES as readonly string[]).includes(slug)) {
      throw new AppError('VALIDATION_ERROR', `Unknown staff role: ${slug}`);
    }
  }
}

async function assertCanGrantPermissions(caller: AuthUser, db: D1Database, permissionSlugs: string[]): Promise<void> {
  if (caller.roles.includes('super_admin')) return;
  if (permissionSlugs.length === 0) return;
  const rows = (
    await db
      .prepare(`SELECT slug FROM permissions WHERE slug IN (${permissionSlugs.map(() => '?').join(',')})`)
      .bind(...permissionSlugs)
      .all<{ slug: string }>()
  ).results.map((r) => r.slug);
  if (rows.length !== permissionSlugs.length) {
    throw new AppError('VALIDATION_ERROR', 'One or more permission slugs do not exist');
  }
  for (const slug of permissionSlugs) {
    if (!hasPermission(caller, slug)) {
      throw new AppError('FORBIDDEN', `You cannot grant a permission you do not hold: ${slug}`);
    }
  }
}

async function validModules(db: D1Database, modules: string[]): Promise<void> {
  if (modules.length === 0) return;
  const rows = (
    await db.prepare(`SELECT DISTINCT module FROM permissions`).all<{ module: string }>()
  ).results.map((r) => r.module);
  for (const m of modules) {
    if (!rows.includes(m)) throw new AppError('VALIDATION_ERROR', `Unknown module: ${m}`);
  }
}

/* GET /admin/staff — list staff accounts ─────────────────────── */

admin.get('/staff', requirePermission('users.view'), async (c) => {
  const p = parsePagination(c);
  const q = c.req.query('q')?.trim();
  const role = c.req.query('role')?.trim();
  const status = c.req.query('status')?.trim();

  const where: string[] = [
    `EXISTS (SELECT 1 FROM user_roles ur2 JOIN roles r2 ON r2.id = ur2.role_id
              WHERE ur2.user_id = u.id AND r2.slug != 'customer')`
  ];
  const params: unknown[] = [];
  if (q) {
    where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (role) where.push(`EXISTS (SELECT 1 FROM user_roles ur3 JOIN roles r3 ON r3.id = ur3.role_id WHERE ur3.user_id = u.id AND r3.slug = ?)`);
  if (role) params.push(role);
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM users u WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT ${STAFF_SELECT}
           FROM users u
          WHERE ${whereSql}
          ORDER BY u.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;

  const enriched = await Promise.all(
    rows.map(async (row) => {
      const id = String(row.id);
      const [roles, permissions, restricted, profile] = await Promise.all([
        rolesOf(c.env.DB, id),
        directPermissionsOf(c.env.DB, id),
        restrictionsOf(c.env.DB, id),
        staffProfileOf(c.env.DB, id)
      ]);
      return {
        ...row,
        roles,
        direct_permissions: permissions,
        restricted_modules: restricted,
        staff_profile: profile
      };
    })
  );

  return ok(c, enriched, buildMeta(p, total));
});

/* POST /admin/staff — create a staff account ─────────────────── */

const createStaffSchema = z.object({
  email: z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'A valid email address is required'),
  full_name: z.string().min(1).max(200),
  password: z.string().min(1, 'Password is required').max(200),
  phone: z.string().min(6).max(20).optional(),
  roles: z.array(z.string().min(2).max(40)).min(1, 'At least one staff role is required'),
  department: z.string().max(120).optional(),
  designation: z.string().max(120).optional(),
  office_id: z.string().max(64).optional().nullable(),
  permissions: z.array(z.string().min(3).max(80)).optional().default([]),
  restricted_modules: z.array(z.string().min(2).max(40)).optional().default([]),
  must_change_password: z.boolean().optional().default(true)
});

admin.post('/staff', requirePermission('users.create'), requirePermission('roles.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createStaffSchema);
  const db = c.env.DB;

  await assertCanAssignRoles(caller, body.roles);
  await assertCanGrantPermissions(caller, db, body.permissions);
  await validModules(db, body.restricted_modules);

  const email = body.email.trim().toLowerCase();
  const emailTaken = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (emailTaken) throw new AppError('CONFLICT', 'A user with this email already exists');

  const roleRows = (
    await db.prepare(`SELECT id, slug FROM roles WHERE slug IN (${body.roles.map(() => '?').join(',')})`)
      .bind(...body.roles)
      .all<{ id: string; slug: string }>()
  ).results;
  if (roleRows.length !== body.roles.length) {
    throw new AppError('VALIDATION_ERROR', 'One or more role slugs do not exist');
  }

  assertPasswordPolicy(body.password, {
    email,
    phone: body.phone ?? null,
    fullName: body.full_name.trim()
  });
  const passwordHash = await hashPassword(body.password, undefined);
  const userId = uuid();
  const now = new Date().toISOString();
  const statements = [
    db
      .prepare(
        `INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                             email_verified_at, phone_verified_at, must_change_password, password_set_at,
                             status, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        userId, email, body.phone ?? null, passwordHash, body.full_name.trim(), 'en', 'individual',
        now, null, body.must_change_password ? 1 : 0, now, 'active', now, now
      ),
    ...roleRows.map((r) => db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)').bind(userId, r.id)),
    db
      .prepare(
        `INSERT INTO staff_profiles (id, user_id, employee_code, department, designation, office_id, is_active, created_at, updated_at)
         VALUES (?,?,?,?,?,?,1,?,?)`
      )
      .bind(
        uuid(), userId, `KS-${String(Date.now()).slice(-6)}`, body.department ?? null,
        body.designation ?? null, body.office_id ?? null, now, now
      )
  ];
  await db.batch(statements);
  await recordPasswordHistory(db, userId, passwordHash);

  if (body.permissions.length > 0) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO user_permissions (user_id, permission_id, granted_by)
         SELECT ?, id, ? FROM permissions WHERE slug IN (${body.permissions.map(() => '?').join(',')})`
      )
      .bind(userId, caller.id, ...body.permissions)
      .run();
  }
  if (body.restricted_modules.length > 0) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO user_module_restrictions (user_id, module, restricted_by)
         VALUES ${body.restricted_modules.map(() => '(?,?,?)').join(',')}`
      )
      .bind(...body.restricted_modules.flatMap((m) => [userId, m, caller.id]))
      .run();
  }

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'staff.created',
    entityType: 'user',
    entityId: userId,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { email, roles: body.roles, permissions: body.permissions, restricted_modules: body.restricted_modules }
  });

  const [roles, permissions, restricted, profile] = await Promise.all([
    rolesOf(db, userId),
    directPermissionsOf(db, userId),
    restrictionsOf(db, userId),
    staffProfileOf(db, userId)
  ]);
  const user = await db.prepare(`SELECT ${STAFF_SELECT} FROM users u WHERE u.id = ?`).bind(userId).first();
  return ok(
    c,
    { ...user, roles, direct_permissions: permissions, restricted_modules: restricted, staff_profile: profile },
    null,
    201
  );
});

/* GET /admin/staff/:id ───────────────────────────────────────── */

admin.get('/staff/:id', requirePermission('users.view'), async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;
  const user = await db.prepare(`SELECT ${STAFF_SELECT} FROM users u WHERE u.id = ?`).bind(id).first();
  if (!user) throw new AppError('NOT_FOUND', 'Staff member not found');
  const [roles, permissions, restricted, profile] = await Promise.all([
    rolesOf(db, id),
    directPermissionsOf(db, id),
    restrictionsOf(db, id),
    staffProfileOf(db, id)
  ]);
  return ok(c, { ...user, roles, direct_permissions: permissions, restricted_modules: restricted, staff_profile: profile });
});

/* PATCH /admin/staff/:id — roles, grants, restrictions, status ── */

const patchStaffSchema = z.object({
  full_name: z.string().min(1).max(200).optional(),
  phone: z.string().min(6).max(20).nullable().optional(),
  roles: z.array(z.string().min(2).max(40)).optional(),
  department: z.string().max(120).nullable().optional(),
  designation: z.string().max(120).nullable().optional(),
  office_id: z.string().max(64).nullable().optional(),
  permissions: z.array(z.string().min(3).max(80)).optional(),
  restricted_modules: z.array(z.string().min(2).max(40)).optional(),
  status: z.enum(['active', 'suspended', 'deleted']).optional()
});

admin.patch('/staff/:id', requirePermission('users.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const body = await parseJsonBody(c, patchStaffSchema);
  const db = c.env.DB;

  const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').bind(id).first<{ id: string; email: string | null }>();
  if (!target) throw new AppError('NOT_FOUND', 'Staff member not found');
  await assertCanManageTarget(db, caller, id);

  const changesRoles = body.roles !== undefined || body.permissions !== undefined || body.restricted_modules !== undefined;
  if (changesRoles && !hasPermission(caller, 'roles.edit')) {
    throw new AppError('FORBIDDEN', 'Missing permission: roles.edit');
  }
  if (body.status !== undefined) assertNotSelf(c, id, 'change status');
  if (changesRoles) assertNotSelf(c, id, 'change roles or permissions');

  if (body.roles !== undefined) {
    if (body.roles.length === 0) throw new AppError('VALIDATION_ERROR', 'A staff account needs at least one role');
    await assertCanAssignRoles(caller, body.roles);
    const roleRows = (
      await db.prepare(`SELECT id, slug FROM roles WHERE slug IN (${body.roles.map(() => '?').join(',')})`)
        .bind(...body.roles)
        .all<{ id: string; slug: string }>()
    ).results;
    if (roleRows.length !== body.roles.length) {
      throw new AppError('VALIDATION_ERROR', 'One or more role slugs do not exist');
    }
    await db.batch([
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(id),
      ...roleRows.map((r) => db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)').bind(id, r.id))
    ]);
  }

  if (body.permissions !== undefined) {
    await assertCanGrantPermissions(caller, db, body.permissions);
    await db.prepare('DELETE FROM user_permissions WHERE user_id = ?').bind(id).run();
    if (body.permissions.length > 0) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO user_permissions (user_id, permission_id, granted_by)
           SELECT ?, id, ? FROM permissions WHERE slug IN (${body.permissions.map(() => '?').join(',')})`
        )
        .bind(id, caller.id, ...body.permissions)
        .run();
    }
  }

  if (body.restricted_modules !== undefined) {
    await validModules(db, body.restricted_modules);
    await db.prepare('DELETE FROM user_module_restrictions WHERE user_id = ?').bind(id).run();
    if (body.restricted_modules.length > 0) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO user_module_restrictions (user_id, module, restricted_by)
           VALUES ${body.restricted_modules.map(() => '(?,?,?)').join(',')}`
        )
        .bind(...body.restricted_modules.flatMap((m) => [id, m, caller.id]))
        .run();
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.full_name !== undefined) {
    sets.push('full_name = ?');
    params.push(body.full_name.trim());
  }
  if (body.phone !== undefined) {
    if (body.phone) {
      const taken = await db.prepare('SELECT id FROM users WHERE phone = ? AND id != ?').bind(body.phone, id).first();
      if (taken) throw new AppError('CONFLICT', 'Another account already uses this phone number');
      sets.push('phone = ?', 'phone_verified_at = NULL');
      params.push(body.phone);
    } else {
      sets.push('phone = NULL');
    }
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    params.push(body.status);
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    params.push(new Date().toISOString(), id);
    await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  }

  const profileSets: string[] = [];
  const profileParams: unknown[] = [];
  if (body.department !== undefined) {
    profileSets.push('department = ?');
    profileParams.push(body.department);
  }
  if (body.designation !== undefined) {
    profileSets.push('designation = ?');
    profileParams.push(body.designation);
  }
  if (body.office_id !== undefined) {
    profileSets.push('office_id = ?');
    profileParams.push(body.office_id);
  }
  if (profileSets.length > 0) {
    const existingProfile = await staffProfileOf(db, id);
    if (existingProfile) {
      profileSets.push('updated_at = ?');
      profileParams.push(new Date().toISOString(), id);
      await db.prepare(`UPDATE staff_profiles SET ${profileSets.join(', ')} WHERE user_id = ?`).bind(...profileParams).run();
    } else {
      await db
        .prepare(
          `INSERT INTO staff_profiles (id, user_id, employee_code, department, designation, office_id, is_active, created_at, updated_at)
           VALUES (?,?,?,?,?,?,1,?,?)`
        )
        .bind(uuid(), id, `KS-${String(Date.now()).slice(-6)}`, body.department ?? null, body.designation ?? null, body.office_id ?? null, new Date().toISOString(), new Date().toISOString())
        .run();
    }
  }

  /* Suspension/deletion revokes every active session immediately.
     Role / permission / restriction changes also revoke sessions so
     the new privileges take effect only after a fresh login. */
  if (
    (body.status !== undefined && body.status !== 'active') ||
    body.roles !== undefined ||
    body.permissions !== undefined ||
    body.restricted_modules !== undefined
  ) {
    await revokeAllUserSessions(db, id);
  }

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'staff.updated',
    entityType: 'user',
    entityId: id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { fields: Object.keys(body), status: body.status ?? null }
  });

  const [roles, permissions, restricted, profile] = await Promise.all([
    rolesOf(db, id),
    directPermissionsOf(db, id),
    restrictionsOf(db, id),
    staffProfileOf(db, id)
  ]);
  const user = await db.prepare(`SELECT ${STAFF_SELECT} FROM users u WHERE u.id = ?`).bind(id).first();
  return ok(c, { ...user, roles, direct_permissions: permissions, restricted_modules: restricted, staff_profile: profile });
});

/* POST /admin/staff/:id/reset-access ─────────────────────────── */

const resetAccessSchema = z.object({
  revoke_sessions: z.boolean().optional().default(true),
  new_password: z.string().min(1, 'Password is required').max(200).optional()
});

admin.post('/staff/:id/reset-access', requirePermission('users.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const body = await parseJsonBody(c, resetAccessSchema);
  const db = c.env.DB;

  const target = await db
    .prepare('SELECT id, email, phone, full_name, password_hash FROM users WHERE id = ?')
    .bind(id)
    .first<{ id: string; email: string | null; phone: string | null; full_name: string; password_hash: string }>();
  if (!target) throw new AppError('NOT_FOUND', 'Staff member not found');
  await assertCanManageTarget(db, caller, id);

  if (body.new_password) {
    assertPasswordPolicy(body.new_password, {
      email: target.email,
      phone: target.phone,
      fullName: target.full_name
    });
    if (await isPasswordReused(db, id, body.new_password, target.password_hash, verifyPassword)) {
      throw new AppError('VALIDATION_ERROR', 'This password was used recently — please choose a different password');
    }
  }

  let revokedSessions = 0;
  if (body.revoke_sessions) {
    revokedSessions = await revokeAllUserSessions(db, id);
  }

  let tempPasswordIssued = false;
  if (body.new_password) {
    const passwordHash = await hashPassword(body.new_password, undefined);
    const now = new Date().toISOString();
    await db
      .prepare(`UPDATE users SET password_hash = ?, password_set_at = ?, must_change_password = 1, updated_at = ? WHERE id = ?`)
      .bind(passwordHash, now, now, id)
      .run();
    await recordPasswordHistory(db, id, passwordHash);
    tempPasswordIssued = true;
  }

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'staff.access_reset',
    entityType: 'user',
    entityId: id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { revoked_sessions: revokedSessions, temp_password: tempPasswordIssued }
  });

  return ok(c, { revoked_sessions: revokedSessions, temp_password_issued: tempPasswordIssued });
});

/* GET /admin/staff/:id/activity ──────────────────────────────── */

admin.get('/staff/:id/activity', requirePermission('audit.view'), async (c) => {
  const id = c.req.param('id');
  const p = parsePagination(c);
  const db = c.env.DB;

  const target = await db.prepare('SELECT id FROM users WHERE id = ?').bind(id).first<{ id: string }>();
  if (!target) throw new AppError('NOT_FOUND', 'Staff member not found');

  const total =
    (await db.prepare('SELECT COUNT(*) AS n FROM audit_logs WHERE actor_user_id = ?').bind(id).first<{ n: number }>())?.n ?? 0;
  const rows = (
    await db
      .prepare(
        `SELECT id, action, entity_type, entity_id, ip_address, user_agent, context_json, request_id, created_at
           FROM audit_logs
          WHERE actor_user_id = ?
          ORDER BY created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(id, p.perPage, p.offset)
      .all()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

/* ═══════════════════════════════════════════════════════════════
   Phase 7 additions
   ═══════════════════════════════════════════════════════════════ */

/* ── GET /admin/audit-logs/export — CSV (audit.export) ─────────
   Audit logs are strictly read-only: no PUT/PATCH/DELETE route
   exists on /admin/audit-logs for anyone, including super admins. */
admin.get('/audit-logs/export', requirePermission('audit.export'), async (c) => {
  const db = c.env.DB;
  const entityType = c.req.query('entity_type');
  const action = c.req.query('action');
  const from = c.req.query('from');
  const to = c.req.query('to');

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (entityType) { where.push('a.entity_type = ?'); params.push(entityType); }
  if (action) { where.push('a.action LIKE ?'); params.push(`%${action}%`); }
  if (from) { where.push("date(a.created_at) >= date(?)"); params.push(from); }
  if (to) { where.push("date(a.created_at) <= date(?)"); params.push(to); }

  const rows = (
    await db
      .prepare(
        `SELECT a.id, a.actor_user_id, u.email AS actor_email, a.actor_type, a.action, a.entity_type,
                a.entity_id, a.ip_address, a.request_id, a.created_at
           FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
          WHERE ${where.join(' AND ')}
          ORDER BY a.created_at DESC
          LIMIT 5000`
      )
      .bind(...params)
      .all()
  ).results;

  const esc = (v: unknown): string => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['id', 'actor_user_id', 'actor_email', 'actor_type', 'action', 'entity_type', 'entity_id', 'ip_address', 'request_id', 'created_at'];
  const csv = [
    header.join(','),
    ...rows.map((r) => header.map((h) => esc((r as Record<string, unknown>)[h])).join(','))
  ].join('\r\n');

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ekagajsetu-audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`
    }
  });
});

/* ── POST /admin/roles — create a custom role ────────────────── */

const createRoleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be kebab-case').min(2).max(40),
  name_en: z.string().min(1).max(80),
  name_ne: z.string().min(1).max(80),
  description: z.string().max(300).optional(),
  base_role: z.string().max(40).optional()
});

admin.post('/roles', requirePermission('roles.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createRoleSchema);
  const db = c.env.DB;

  /* reserved slugs belong to the system matrix */
  if (['super_admin', 'admin', 'manager', 'technician', 'accountant', 'document_specialist', 'support', 'sub_user', 'customer'].includes(body.slug)) {
    throw new AppError('CONFLICT', `'${body.slug}' is a system role — edit it directly instead`);
  }
  const exists = await db.prepare('SELECT 1 AS one FROM roles WHERE slug = ?').bind(body.slug).first();
  if (exists) throw new AppError('CONFLICT', `Role '${body.slug}' already exists`);

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO roles (id, slug, name_en, name_ne, description, is_system, created_at)
       VALUES (?,?,?,?,?,0,datetime('now'))`
    )
    .bind(id, body.slug, body.name_en, body.name_ne, body.description ?? null)
    .run();

  /* copy the base role's permission grants when requested */
  let copied = 0;
  if (body.base_role) {
    const base = await db.prepare('SELECT id FROM roles WHERE slug = ?').bind(body.base_role).first<{ id: string }>();
    if (base) {
      const res = await db
        .prepare(
          `INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
           SELECT ?, permission_id FROM role_permissions WHERE role_id = ?`
        )
        .bind(id, base.id)
        .run();
      copied = res.meta.changes ?? 0;
    }
  }

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'role.created',
    entityType: 'role',
    entityId: id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { slug: body.slug, base_role: body.base_role ?? null, permissions_copied: copied }
  });

  const role = await db.prepare('SELECT id, slug, name_en, name_ne, description, is_system FROM roles WHERE id = ?').bind(id).first();
  return ok(c, { role, permissions_copied: copied }, null, 201);
});

/* ── PATCH /admin/roles/:slug/permissions — save the matrix ──── */

const rolePermissionsSchema = z.object({
  permissions: z.array(z.string().min(3).max(80))
});

admin.patch('/roles/:slug/permissions', requirePermission('roles.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const slug = c.req.param('slug');
  const body = await parseJsonBody(c, rolePermissionsSchema);
  const db = c.env.DB;

  const role = await db.prepare('SELECT id, slug FROM roles WHERE slug = ?').bind(slug).first<{ id: string; slug: string }>();
  if (!role) throw new AppError('NOT_FOUND', `Role '${slug}' not found`);
  if (role.slug === 'super_admin' && !caller.roles.includes('super_admin')) {
    throw new AppError('FORBIDDEN', 'Only a Super Admin can edit the Super Admin role');
  }
  /* nobody can grant a permission they do not hold (super_admin exempt) */
  if (!caller.roles.includes('super_admin') && body.permissions.length > 0) {
    await assertCanGrantPermissions(caller, db, body.permissions);
  }

  const valid = (
    await db
      .prepare(`SELECT slug FROM permissions WHERE slug IN (${body.permissions.map(() => '?').join(',')})`)
      .bind(...body.permissions)
      .all<{ slug: string }>()
  ).results.map((r) => r.slug);
  if (valid.length !== body.permissions.length) {
    throw new AppError('VALIDATION_ERROR', 'One or more permission slugs do not exist');
  }

  const statements = [
    db.prepare('DELETE FROM role_permissions WHERE role_id = ?').bind(role.id)
  ];
  if (body.permissions.length > 0) {
    statements.push(
      db.prepare(
        `INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
         SELECT ?, id FROM permissions WHERE slug IN (${body.permissions.map(() => '?').join(',')})`
      ).bind(role.id, ...body.permissions)
    );
  }
  await db.batch(statements);

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'role.permissions_updated',
    entityType: 'role',
    entityId: role.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { slug, granted: body.permissions.length }
  });

  const perms = (
    await db
      .prepare(
        `SELECT p.slug FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
          WHERE rp.role_id = ? ORDER BY p.slug`
      )
      .bind(role.id)
      .all<{ slug: string }>()
  ).results.map((r) => r.slug);
  return ok(c, { slug, permissions: perms });
});

/* ── GET /admin/users/:id/profile — user 360° aggregate ─────── */

admin.get('/users/:id/profile', requirePermission('users.view'), async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;

  const user = await db
    .prepare(
      `SELECT u.id, u.email, u.phone, u.full_name, u.locale, u.account_type, u.status,
              u.email_verified_at, u.phone_verified_at, u.must_change_password, u.last_login_at,
              u.created_at, u.updated_at
         FROM users u WHERE u.id = ?`
    )
    .bind(id)
    .first();
  if (!user) throw new AppError('NOT_FOUND', 'User not found');

  const [roles, staffProfile, counts, documents, companies, subscriptions, transactions, activity] = await Promise.all([
    rolesOf(db, id),
    staffProfileOf(db, id),
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM generated_documents WHERE user_id = ?) AS documents,
           (SELECT COUNT(*) FROM companies WHERE owner_user_id = ?) AS companies,
           (SELECT COUNT(*) FROM subscriptions WHERE user_id = ?) AS subscriptions,
           (SELECT COUNT(*) FROM transactions WHERE user_id = ?) AS transactions,
           (SELECT COUNT(*) FROM support_tickets WHERE user_id = ?) AS tickets,
           (SELECT COALESCE(SUM(amount_npr), 0) FROM transactions WHERE user_id = ? AND status = 'success') AS lifetime_value_npr`
      )
      .bind(id, id, id, id, id, id)
      .first(),
    db
      .prepare(
        `SELECT d.id, d.title, d.doc_number, d.status, d.created_at
           FROM generated_documents d WHERE d.user_id = ? ORDER BY d.created_at DESC LIMIT 10`
      )
      .bind(id)
      .all(),
    db
      .prepare(
        `SELECT c.id, c.name_en, c.name_ne, c.company_type, c.status, c.created_at
           FROM companies c WHERE c.owner_user_id = ? ORDER BY c.created_at DESC LIMIT 10`
      )
      .bind(id)
      .all(),
    db
      .prepare(
        `SELECT s.id, p.slug AS plan_slug, s.billing_period, s.status, s.starts_at, s.ends_at, s.auto_renew, s.created_at
           FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
          WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 10`
      )
      .bind(id)
      .all(),
    db
      .prepare(
        `SELECT t.id, t.gateway, t.amount_npr, t.status, t.created_at
           FROM transactions t WHERE t.user_id = ? ORDER BY t.created_at DESC LIMIT 10`
      )
      .bind(id)
      .all(),
    db
      .prepare(
        `SELECT id, action, entity_type, entity_id, ip_address, created_at
           FROM audit_logs WHERE actor_user_id = ? ORDER BY created_at DESC LIMIT 15`
      )
      .bind(id)
      .all()
  ]);

  return ok(c, {
    user: { ...user, roles },
    staff_profile: staffProfile,
    counts: counts ?? {},
    documents: documents.results,
    companies: companies.results,
    subscriptions: subscriptions.results,
    transactions: transactions.results,
    activity: activity.results
  });
});

/* ── GET /admin/storage-stats — R2/media overview ────────────── */

admin.get('/storage-stats', requirePermission('settings.view'), async (c) => {
  const db = c.env.DB;
  const [media, mediaPurposes, docFiles, processAttachments, companyDocs] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size_bytes), 0) AS bytes FROM cms_media').first(),
    db.prepare('SELECT purpose, COUNT(*) AS n FROM cms_media GROUP BY purpose').all(),
    db.prepare('SELECT COUNT(*) AS n FROM document_files').first(),
    db.prepare('SELECT COUNT(*) AS n FROM process_attachments').first(),
    db.prepare('SELECT COUNT(*) AS n FROM company_documents').first()
  ]);
  return ok(c, {
    media_files: Number(media?.n ?? 0),
    media_bytes: Number((media as { bytes?: number } | null)?.bytes ?? 0),
    media_by_purpose: mediaPurposes.results,
    document_files: docFiles?.n ?? 0,
    process_attachments: processAttachments?.n ?? 0,
    company_documents: companyDocs?.n ?? 0
  });
});

/* ── GET /admin/backup — full logical backup (super admin) ───── */

const BACKUP_TABLES = [
  'users', 'roles', 'permissions', 'user_roles', 'role_permissions', 'user_permissions',
  'user_module_restrictions', 'staff_profiles', 'companies', 'company_shareholders',
  'company_directors', 'company_documents', 'government_offices', 'service_categories',
  'services', 'document_templates', 'document_template_versions', 'generated_documents',
  'document_versions', 'subscription_plans', 'subscriptions', 'subscription_events',
  'transactions', 'invoices', 'usage_records', 'cms_pages', 'cms_sections', 'cms_media',
  'testimonials', 'contact_messages', 'newsletter_subscribers', 'cms_nav_items',
  'notifications', 'notification_templates', 'support_tickets', 'ticket_replies',
  'audit_logs', 'system_settings', 'government_processes', 'process_milestones',
  'compliance_rules', 'compliance_tasks', 'coupons', 'discounts', 'pricing_items',
  'refunds', 'gateway_webhook_events', 'payment_gateways'
];

admin.get('/backup', requireRole('super_admin'), async (c) => {
  const db = c.env.DB;
  const dump: Record<string, unknown[]> = {};
  for (const table of BACKUP_TABLES) {
    try {
      const res = await db.prepare(`SELECT * FROM ${table}`).all();
      dump[table] = res.results;
    } catch {
      dump[table] = [];
    }
  }
  const payload = JSON.stringify(
    { generated_at: new Date().toISOString(), tables: Object.keys(dump), data: dump },
    null,
    2
  );
  await logSecurityEvent(db, {
    actorUserId: c.get('user')?.id ?? null,
    action: 'system.backup_downloaded',
    entityType: 'system',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { tables: BACKUP_TABLES.length }
  });
  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="ekagajsetu-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.json"`
    }
  });
});

export default admin;
