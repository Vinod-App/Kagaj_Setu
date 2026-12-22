/* ═══════════════════════════════════════════════════════════════
   /api/v1/support — support tickets (Phase 7 §8)

   Users (requireAuth — own tickets):
     POST /support/tickets                 create (subject, description, priority)
     GET  /support/tickets                 own list
     GET  /support/tickets/:id             own ticket + thread
     POST /support/tickets/:id/replies     reply (JSON or multipart w/ files)

   Staff (support.view / support.edit):
     GET   /support/tickets?scope=all      every ticket, filters q/status/priority/assigned
     GET   /support/tickets/:id            any ticket + thread
     PATCH /support/tickets/:id            status / priority / assignee
     POST  /support/tickets/:id/replies    staff reply (notifies the owner)

   Status changes and assignments append an is_system reply row so the
   resolution history lives inside the thread itself (plus audit_logs).
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { canAccessAllRecords, requireAuth, requirePermission } from '../lib/auth';
import { clientIp } from '../lib/ratelimit';
import { logSecurityEvent } from '../lib/audit';
import { uuid } from '../lib/ids';
import { buildDocumentAttachmentKey, downloadFromBucket, validateUpload, verifyUploadContent } from '../lib/storage';
import { notifyUser } from '../lib/notify';

const support = new Hono<AppEnv>();

support.use('*', requireAuth);

const TICKET_STATUSES = ['open', 'pending', 'resolved', 'closed'] as const;
const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

interface TicketRow {
  id: string;
  user_id: string;
  ticket_no: string;
  subject: string;
  description: string | null;
  priority: string;
  status: string;
  assigned_to: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string | null;
}

const TICKET_LIST_SELECT = `
  t.id, t.ticket_no, t.subject, t.priority, t.status, t.assigned_to, t.resolved_at,
  t.created_at, t.updated_at,
  u.email AS user_email, u.full_name AS user_name,
  a.email AS assigned_email, a.full_name AS assigned_name,
  (SELECT COUNT(*) FROM ticket_replies r WHERE r.ticket_id = t.id AND r.is_staff = 1) AS staff_replies`;

async function nextTicketNo(db: D1Database): Promise<string> {
  const prefix = `TKT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-`;
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM support_tickets WHERE ticket_no LIKE ?')
    .bind(`${prefix}%`)
    .first<{ n: number }>();
  let sequence = (row?.n ?? 0) + 1;
  for (let attempt = 0; attempt < 200; attempt++, sequence++) {
    const candidate = `${prefix}${String(sequence).padStart(4, '0')}`;
    const exists = await db.prepare('SELECT 1 AS one FROM support_tickets WHERE ticket_no = ?').bind(candidate).first();
    if (!exists) return candidate;
  }
  return `${prefix}${uuid().slice(0, 4).toUpperCase()}`;
}

/* ── POST /support/tickets — create ─────────────────────────── */

const createTicketSchema = z.object({
  subject: z.string().min(3).max(200),
  description: z.string().max(4000).optional(),
  priority: z.enum(TICKET_PRIORITIES).default('normal')
});

support.post('/tickets', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createTicketSchema);
  const db = c.env.DB;
  const id = uuid();
  const ticketNo = await nextTicketNo(db);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO support_tickets (id, user_id, ticket_no, subject, description, priority, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?, 'open', ?, ?)`
    )
    .bind(id, user.id, ticketNo, body.subject.trim(), body.description?.trim() ?? null, body.priority, now, now)
    .run();

  const ticket = await db
    .prepare('SELECT * FROM support_tickets WHERE id = ?')
    .bind(id)
    .first<TicketRow>();
  return ok(c, ticket, null, 201);
});

/* ── GET /support/tickets — list (own; staff scope=all) ─────── */

support.get('/tickets', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const scopeAll = c.req.query('scope') === 'all' && canAccessAllRecords(user);
  const q = c.req.query('q')?.trim();
  const status = c.req.query('status');
  const priority = c.req.query('priority');
  const assigned = c.req.query('assigned');

  if (status !== undefined && status !== '' && !(TICKET_STATUSES as readonly string[]).includes(status)) {
    throw new AppError('VALIDATION_ERROR', `status must be one of: ${TICKET_STATUSES.join(', ')}`);
  }

  const where: string[] = [scopeAll ? '1=1' : 't.user_id = ?'];
  const params: unknown[] = scopeAll ? [] : [user.id];
  if (q) {
    where.push('(t.subject LIKE ? OR t.ticket_no LIKE ? OR u.email LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (priority) { where.push('t.priority = ?'); params.push(priority); }
  if (assigned) { where.push('t.assigned_to = ?'); params.push(assigned); }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(
          `SELECT COUNT(*) AS n FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id WHERE ${whereSql}`
        )
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT ${TICKET_LIST_SELECT}
           FROM support_tickets t
           LEFT JOIN users u ON u.id = t.user_id
           LEFT JOIN users a ON a.id = t.assigned_to
          WHERE ${whereSql}
          ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'pending' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END,
                   CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
                   t.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

/* ── thread helper ──────────────────────────────────────────── */

async function ticketThread(db: D1Database, ticketId: string) {
  const rows = (
    await db
      .prepare(
        `SELECT r.id, r.ticket_id, r.author_user_id, r.is_staff, r.is_system, r.message,
                r.attachments_json, r.created_at, u.full_name AS author_name, u.email AS author_email
           FROM ticket_replies r
           LEFT JOIN users u ON u.id = r.author_user_id
          WHERE r.ticket_id = ?
          ORDER BY r.created_at ASC, r.id ASC`
      )
      .bind(ticketId)
      .all()
  ).results.map((row) => ({
    id: row.id,
    is_staff: row.is_staff === 1,
    is_system: row.is_system === 1,
    message: row.message,
    attachments: parseJson<Array<{ url: string; name: string; size: number }>>(row.attachments_json as string, []),
    created_at: row.created_at,
    author_name: row.author_name,
    author_email: row.author_email
  }));
  return rows;
}

/* ── GET /support/tickets/:id — detail + thread ─────────────── */

support.get('/tickets/:id', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const idOrNo = c.req.param('id');
  const ticket = await db
    .prepare(
      `SELECT t.*, u.email AS user_email, u.full_name AS user_name,
              a.email AS assigned_email, a.full_name AS assigned_name
         FROM support_tickets t
         LEFT JOIN users u ON u.id = t.user_id
         LEFT JOIN users a ON a.id = t.assigned_to
        WHERE t.id = ? OR t.ticket_no = ?`
    )
    .bind(idOrNo, idOrNo)
    .first();
  if (!ticket) throw new AppError('NOT_FOUND', 'Ticket not found');
  if (ticket.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this ticket');
  }
  const replies = await ticketThread(db, ticket.id as string);
  return ok(c, { ticket, replies });
});

/* ── POST /support/tickets/:id/replies — reply (JSON or multipart) ── */

async function addReply(
  c: Context<AppEnv>,
  ticket: TicketRow,
  authorUserId: string,
  isStaff: boolean
) {
  const db = c.env.DB;
  let message = '';
  const attachments: Array<{ url: string; name: string; size: number }> = [];

  const contentType = c.req.header('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    message = String(form.get('message') ?? '').trim();
    const files = form.getAll('files').filter((f): f is File => f instanceof File);
    for (const file of files) {
      const { ext, mime } = validateUpload(file);
      await verifyUploadContent(file, ext);
      const key = buildDocumentAttachmentKey(`ticket-${ticket.id}`, file.name);
      const buffer = await file.arrayBuffer();
      await c.env.BUCKET.put(key, buffer, { httpMetadata: { contentType: mime } });
      attachments.push({ url: `/api/v1/support/attachments/${encodeURIComponent(key)}`, name: file.name, size: file.size });
      void ext;
    }
  } else {
    const body = await parseJsonBody(
      c,
      z.object({
        message: z.string().min(1).max(4000),
        attachments: z.array(z.object({ url: z.string().max(500), name: z.string().max(200), size: z.number().optional() })).optional()
      })
    );
    message = body.message.trim();
    if (body.attachments) attachments.push(...body.attachments.map((a) => ({ url: a.url, name: a.name, size: a.size ?? 0 })));
  }

  if (!message && attachments.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'A reply needs a message or an attachment');
  }

  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO ticket_replies (id, ticket_id, author_user_id, is_staff, is_system, message, attachments_json, created_at)
       VALUES (?,?,?,?,0,?,?,?)`
    )
    .bind(id, ticket.id, authorUserId, isStaff ? 1 : 0, message || '(attachment)', JSON.stringify(attachments), now)
    .run();
  await db
    .prepare(`UPDATE support_tickets SET updated_at = ? WHERE id = ?`)
    .bind(now, ticket.id)
    .run();

  /* staff reply → notify the ticket owner */
  if (isStaff && ticket.user_id !== authorUserId) {
    await notifyUser(db, ticket.user_id, {
      type: 'ticket.replied',
      templateCode: 'ticket.replied',
      channels: ['in_app'],
      vars: {
        ticket_no: ticket.ticket_no,
        excerpt: message.slice(0, 80)
      },
      data: { ticket_id: ticket.id, ticket_no: ticket.ticket_no }
    });
  }

  const reply = await db.prepare('SELECT * FROM ticket_replies WHERE id = ?').bind(id).first();
  return ok(c, { reply, attachments }, null, 201);
}

support.post('/tickets/:id/replies', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const idOrNo = c.req.param('id');
  const ticket = await db
    .prepare('SELECT * FROM support_tickets WHERE id = ? OR ticket_no = ?')
    .bind(idOrNo, idOrNo)
    .first<TicketRow>();
  if (!ticket) throw new AppError('NOT_FOUND', 'Ticket not found');

  const isStaff = canAccessAllRecords(user);
  if (ticket.user_id !== user.id && !isStaff) {
    throw new AppError('FORBIDDEN', 'You do not have access to this ticket');
  }
  if (ticket.status === 'closed') {
    throw new AppError('CONFLICT', 'This ticket is closed — open a new ticket instead');
  }
  return addReply(c, ticket, user.id, isStaff);
});

/* ── PATCH /support/tickets/:id — status / priority / assignee (staff) ── */

const patchTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assigned_to: z.string().max(64).nullable().optional()
});

support.patch('/tickets/:id', requirePermission('support.edit'), async (c) => {
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const idOrNo = c.req.param('id');
  const body = await parseJsonBody(c, patchTicketSchema);
  const ticket = await db
    .prepare('SELECT * FROM support_tickets WHERE id = ? OR ticket_no = ?')
    .bind(idOrNo, idOrNo)
    .first<TicketRow>();
  if (!ticket) throw new AppError('NOT_FOUND', 'Ticket not found');

  if (body.assigned_to) {
    const staffExists = await db
      .prepare('SELECT id FROM users WHERE id = ?')
      .bind(body.assigned_to)
      .first();
    if (!staffExists) throw new AppError('VALIDATION_ERROR', 'assigned_to must be an existing user id');
  }

  const now = new Date().toISOString();
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.status !== undefined) {
    sets.push('status = ?', 'resolved_at = ?');
    params.push(body.status, body.status === 'resolved' || body.status === 'closed' ? now : null);
  }
  if (body.priority !== undefined) { sets.push('priority = ?'); params.push(body.priority); }
  if (body.assigned_to !== undefined) { sets.push('assigned_to = ?'); params.push(body.assigned_to); }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update — provide status, priority or assigned_to');
  sets.push('updated_at = ?');
  params.push(now, ticket.id);
  await db.prepare(`UPDATE support_tickets SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  /* System trail rows keep the resolution history inside the thread. */
  const systemLines: string[] = [];
  if (body.status !== undefined && body.status !== ticket.status) {
    systemLines.push(`Status: ${ticket.status} → ${body.status}`);
  }
  if (body.priority !== undefined && body.priority !== ticket.priority) {
    systemLines.push(`Priority: ${ticket.priority} → ${body.priority}`);
  }
  if (body.assigned_to !== undefined) {
    const assignee = body.assigned_to
      ? await db.prepare('SELECT full_name FROM users WHERE id = ?').bind(body.assigned_to).first<{ full_name: string }>()
      : null;
    systemLines.push(assignee ? `Assigned to ${assignee.full_name}` : 'Unassigned');
  }
  for (const line of systemLines) {
    await db
      .prepare(
        `INSERT INTO ticket_replies (id, ticket_id, author_user_id, is_staff, is_system, message, attachments_json, created_at)
         VALUES (?,?,?,1,1,?,NULL,?)`
      )
      .bind(uuid(), ticket.id, caller.id, line, now)
      .run();
  }

  /* Notify the owner about a status change. */
  if (body.status !== undefined && body.status !== ticket.status && ticket.user_id !== caller.id) {
    await notifyUser(db, ticket.user_id, {
      type: 'ticket.status_changed',
      templateCode: 'ticket.status_changed',
      channels: ['in_app'],
      vars: { ticket_no: ticket.ticket_no, status: body.status },
      data: { ticket_id: ticket.id, ticket_no: ticket.ticket_no, status: body.status }
    });
  }

  await logSecurityEvent(db, {
    actorUserId: caller.id,
    action: 'ticket.updated',
    entityType: 'support_ticket',
    entityId: ticket.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { ticket_no: ticket.ticket_no, ...body }
  });

  const updated = await db
    .prepare(
      `SELECT t.*, u.email AS user_email, a.email AS assigned_email
         FROM support_tickets t
         LEFT JOIN users u ON u.id = t.user_id
         LEFT JOIN users a ON a.id = t.assigned_to
        WHERE t.id = ?`
    )
    .bind(ticket.id)
    .first();
  return ok(c, updated);
});

/* ── GET /support/attachments/:key — download a reply attachment ── */

support.get('/attachments/:key', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const key = decodeURIComponent(c.req.param('key'));
  /* Only allow keys under documents/ticket-… (never arbitrary bucket reads). */
  if (!key.startsWith('documents/ticket-')) {
    throw new AppError('FORBIDDEN', 'Invalid attachment key');
  }
  const ticketId = key.split('/')[1].replace(/^ticket-/, '');
  const ticket = await c.env.DB
    .prepare('SELECT user_id FROM support_tickets WHERE id = ?')
    .bind(ticketId)
    .first<{ user_id: string }>();
  if (!ticket) throw new AppError('NOT_FOUND', 'Attachment not found');
  if (ticket.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this attachment');
  }
  const fileName = key.split('/').pop() ?? 'attachment';
  const ext = fileName.split('.').pop() ?? '';
  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    webp: 'image/webp', doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    zip: 'application/zip'
  };
  return downloadFromBucket(c.env.BUCKET, key, fileName, mimeMap[ext] ?? 'application/octet-stream', 0);
});

export default support;
