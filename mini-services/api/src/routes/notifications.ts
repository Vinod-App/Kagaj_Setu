/* ═══════════════════════════════════════════════════════════════
   /api/v1/notifications — user inbox + admin notification centre

   User (requireAuth — own rows only):
     GET   /notifications                inbox (unread filter)
     POST  /notifications/:id/read       mark one read
     POST  /notifications/read-all       mark all read

   Admin (support.edit for broadcast/templates; users.view for outbox):
     GET   /admin/notifications/outbox        recent sends + delivery stats
     GET   /admin/notifications/audiences     audience sizes for the composer
     GET   /admin/notifications/templates     template catalogue
     POST  /admin/notifications/templates     create template
     PATCH /admin/notifications/templates/:code  update template
     POST  /admin/notifications/broadcast     fan-out to an audience
     POST  /admin/notifications/dispatch-due  compliance + process reminders
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { requireAuth, requirePermission } from '../lib/auth';
import { clientIp } from '../lib/ratelimit';
import { logSecurityEvent } from '../lib/audit';
import {
  NOTIFY_CHANNELS,
  audienceUserIds,
  dispatchDueReminders,
  notifyBroadcast,
  type BroadcastAudience,
  type NotifyChannel
} from '../lib/notify';

const notifications = new Hono<AppEnv>();

/* ═════════════ User inbox ═════════════ */

notifications.get('/notifications', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const unread = c.req.query('unread') === '1';
  const channel = c.req.query('channel');

  const where: string[] = [`user_id = ?`];
  const params: unknown[] = [user.id];
  if (unread) where.push('read_at IS NULL');
  if (channel) {
    where.push('channel = ?');
    params.push(channel);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM notifications WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;
  const unreadCount =
    (
      await c.env.DB
        .prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL')
        .bind(user.id)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT id, channel, type, title_json, body_json, data_json, read_at, sent_at,
                created_at, delivery_status
           FROM notifications
          WHERE ${whereSql}
          ORDER BY created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results.map((row) => ({
    id: row.id,
    channel: row.channel,
    type: row.type,
    title: parseJson<{ en: string; ne: string }>(row.title_json as string, { en: '', ne: '' }),
    body: parseJson<{ en: string; ne: string }>(row.body_json as string, { en: '', ne: '' }),
    data: parseJson<Record<string, unknown>>(row.data_json as string, {}),
    read_at: row.read_at,
    sent_at: row.sent_at,
    created_at: row.created_at,
    delivery_status: row.delivery_status
  }));

  return ok(c, { items: rows, unread: unreadCount }, buildMeta(p, total));
});

notifications.post('/notifications/:id/read', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const now = new Date().toISOString();
  const res = await c.env.DB
    .prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL')
    .bind(now, c.req.param('id'), user.id)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    throw new AppError('NOT_FOUND', 'Notification not found or already read');
  }
  return ok(c, { id: c.req.param('id'), read_at: now });
});

notifications.post('/notifications/read-all', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const now = new Date().toISOString();
  const res = await c.env.DB
    .prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
    .bind(now, user.id)
    .run();
  return ok(c, { marked: res.meta.changes ?? 0 });
});

/* ═════════════ Admin notification centre ═════════════ */

/* Recent sends + per-channel delivery stats */
notifications.get('/admin/notifications/outbox', requireAuth, requirePermission('users.view'), async (c) => {
  const p = parsePagination(c);
  const channel = c.req.query('channel');
  const where = channel ? 'channel = ?' : '1=1';
  const params: unknown[] = channel ? [channel] : [];

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM notifications WHERE ${where}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT n.id, n.channel, n.type, n.title_json, n.delivery_status, n.error, n.created_at, n.read_at,
                u.email AS user_email, u.full_name AS user_name
           FROM notifications n
           LEFT JOIN users u ON u.id = n.user_id
          WHERE ${where}
          ORDER BY n.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results.map((row) => ({
    id: row.id,
    channel: row.channel,
    type: row.type,
    title: parseJson<{ en: string; ne: string }>(row.title_json as string, { en: '', ne: '' }),
    delivery_status: row.delivery_status,
    error: row.error,
    created_at: row.created_at,
    read_at: row.read_at,
    user_email: row.user_email,
    user_name: row.user_name
  }));

  const stats = (
    await c.env.DB
      .prepare(
        `SELECT channel, delivery_status, COUNT(*) AS n FROM notifications GROUP BY channel, delivery_status`
      )
      .all()
  ).results;

  return ok(c, { items: rows, delivery_stats: stats }, buildMeta(p, total));
});

/* Audience sizes for the composer chips */
notifications.get('/admin/notifications/audiences', requireAuth, requirePermission('support.view'), async (c) => {
  const audiences: BroadcastAudience[] = ['all', 'paid', 'free', 'at_risk'];
  const counts: Record<string, number> = {};
  for (const a of audiences) {
    counts[a] = (await audienceUserIds(c.env.DB, a)).length;
  }
  return ok(c, counts);
});

/* Template catalogue */
notifications.get('/admin/notifications/templates', requireAuth, requirePermission('support.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT code, channel, category, title_en, title_ne, body_en, body_ne, variables_json,
                is_active, updated_at, created_at
           FROM notification_templates
          ORDER BY category, code`
      )
      .all()
  ).results.map((row) => ({
    code: row.code,
    channel: row.channel,
    category: row.category,
    title: { en: row.title_en, ne: row.title_ne },
    body: { en: row.body_en, ne: row.body_ne },
    variables: parseJson<string[]>(row.variables_json as string, []),
    is_active: row.is_active === 1,
    updated_at: row.updated_at,
    created_at: row.created_at
  }));
  return ok(c, rows);
});

const templateSchema = z.object({
  code: z.string().regex(/^[a-z0-9_.-]+$/, 'code must be lowercase letters/digits/._-').max(80).optional(),
  channel: z.enum(['in_app', 'email', 'sms']).optional(),
  category: z.string().max(40).optional(),
  title_en: z.string().min(1).max(200).optional(),
  title_ne: z.string().min(1).max(200).optional(),
  body_en: z.string().min(1).max(2000).optional(),
  body_ne: z.string().min(1).max(2000).optional(),
  variables: z.array(z.string().max(40)).optional(),
  is_active: z.boolean().optional()
});

notifications.post('/admin/notifications/templates', requireAuth, requirePermission('support.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, templateSchema.extend({ code: z.string().min(3).max(80) }));
  const code = body.code;
  const exists = await c.env.DB
    .prepare('SELECT 1 AS one FROM notification_templates WHERE code = ?')
    .bind(code)
    .first();
  if (exists) throw new AppError('CONFLICT', `Template '${code}' already exists`);

  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO notification_templates (code, channel, category, title_en, title_ne, body_en, body_ne,
                                            variables_json, is_active, updated_by, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`
    )
    .bind(
      code,
      body.channel ?? 'in_app',
      body.category ?? 'broadcast',
      body.title_en ?? 'Notification',
      body.title_ne ?? 'सूचना',
      body.body_en ?? '',
      body.body_ne ?? '',
      JSON.stringify(body.variables ?? []),
      body.is_active === false ? 0 : 1,
      caller.id,
      now
    )
    .run();

  const row = await c.env.DB
    .prepare('SELECT code FROM notification_templates WHERE code = ?')
    .bind(code)
    .first();
  return ok(c, row, null, 201);
});

notifications.patch('/admin/notifications/templates/:code', requireAuth, requirePermission('support.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const code = c.req.param('code');
  const body = await parseJsonBody(c, templateSchema);

  const existing = await c.env.DB
    .prepare('SELECT code FROM notification_templates WHERE code = ?')
    .bind(code)
    .first();
  if (!existing) throw new AppError('NOT_FOUND', `Template '${code}' not found`);

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.channel !== undefined) { sets.push('channel = ?'); params.push(body.channel); }
  if (body.category !== undefined) { sets.push('category = ?'); params.push(body.category); }
  if (body.title_en !== undefined) { sets.push('title_en = ?'); params.push(body.title_en); }
  if (body.title_ne !== undefined) { sets.push('title_ne = ?'); params.push(body.title_ne); }
  if (body.body_en !== undefined) { sets.push('body_en = ?'); params.push(body.body_en); }
  if (body.body_ne !== undefined) { sets.push('body_ne = ?'); params.push(body.body_ne); }
  if (body.variables !== undefined) { sets.push('variables_json = ?'); params.push(JSON.stringify(body.variables)); }
  if (body.is_active !== undefined) { sets.push('is_active = ?'); params.push(body.is_active ? 1 : 0); }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_by = ?', 'updated_at = ?');
  params.push(caller.id, new Date().toISOString(), code);

  await c.env.DB
    .prepare(`UPDATE notification_templates SET ${sets.join(', ')} WHERE code = ?`)
    .bind(...params)
    .run();

  const row = await c.env.DB
    .prepare('SELECT code, is_active FROM notification_templates WHERE code = ?')
    .bind(code)
    .first();
  return ok(c, row);
});

/* Broadcast fan-out */
const broadcastSchema = z.object({
  title_ne: z.string().min(1).max(200),
  title_en: z.string().min(1).max(200),
  body_ne: z.string().min(1).max(2000),
  body_en: z.string().min(1).max(2000),
  audience: z.enum(['all', 'paid', 'free', 'at_risk']).default('all'),
  channels: z.array(z.enum(['in_app', 'email', 'sms'])).min(1).default(['in_app']),
  category: z.string().max(40).optional()
});

notifications.post('/admin/notifications/broadcast', requireAuth, requirePermission('support.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, broadcastSchema);
  const channels = body.channels as NotifyChannel[];

  const result = await notifyBroadcast(c.env.DB, {
    title: { en: body.title_en, ne: body.title_ne },
    body: { en: body.body_en, ne: body.body_ne },
    audience: body.audience as BroadcastAudience,
    channels,
    category: body.category,
    actorUserId: caller.id
  });

  await logSecurityEvent(c.env.DB, {
    actorUserId: caller.id,
    action: 'notifications.broadcast',
    entityType: 'notification',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { audience: body.audience, channels, recipients: result.recipients, rows: result.rows }
  });

  return ok(c, result, null, 201);
});

/* Compliance + process due reminders (idempotent per day) */
notifications.post('/admin/notifications/dispatch-due', requireAuth, requirePermission('support.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const result = await dispatchDueReminders(c.env.DB);
  await logSecurityEvent(c.env.DB, {
    actorUserId: caller.id,
    action: 'notifications.dispatch_due',
    entityType: 'notification',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { ...result }
  });
  return ok(c, result);
});

export const NOTIFY_CHANNEL_LIST = NOTIFY_CHANNELS;
export default notifications;
