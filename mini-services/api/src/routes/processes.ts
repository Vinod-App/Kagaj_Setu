/* ── /api/v1/processes — government process tracking (Phase 5) ────
     Complete process lifecycle per company/service with:
       • milestone templates (e.g. the 10-stage company registration
         flow: Information Collection → … → Completed)
       • create / edit / status updates / assign responsible user
       • milestones (add, update status, due dates, notes)
       • attachments (R2) + notes + deadline + reminders
       • process timeline & history (process_events)

     Access: the process owner, the assigned responsible user, or
     staff with all-records access. Every mutation is event-logged
     and audit-logged.
     ─────────────────────────────────────────────────────────────── */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { canAccessAllRecords, requireAuth } from '../lib/auth';
import { logSecurityEvent } from '../lib/audit';
import { downloadFromBucket, safeFileName, validateUpload, verifyUploadContent } from '../lib/storage';
import { uuid } from '../lib/ids';
import type { Context } from 'hono';
import type { D1Database } from '../types';

const processes = new Hono<AppEnv>();

processes.use('*', requireAuth);

/* ── Milestone templates (workflow trackers — not legal forms) ── */
export interface MilestoneTemplate {
  en: string;
  ne: string;
}

export const PROCESS_TEMPLATES: Record<string, { label: { en: string; ne: string }; milestones: MilestoneTemplate[] }> = {
  company_registration: {
    label: { en: 'Company Registration', ne: 'कम्पनी दर्ता' },
    milestones: [
      { en: 'Information Collection', ne: 'सूचना संकलन' },
      { en: 'Name Reservation', ne: 'नाम आरक्षण' },
      { en: 'Document Preparation', ne: 'कागजात तयारी' },
      { en: 'Document Review', ne: 'कागजात समीक्षा' },
      { en: 'Application Submission', ne: 'निवेदन पेश' },
      { en: 'Government Review', ne: 'सरकारी समीक्षा' },
      { en: 'Correction Required', ne: 'सुधार आवश्यक' },
      { en: 'Approval', ne: 'स्वीकृति' },
      { en: 'Certificate Received', ne: 'प्रमाणपत्र प्राप्त' },
      { en: 'Completed', ne: 'सम्पन्न' }
    ]
  },
  pan_vat: {
    label: { en: 'PAN / VAT Registration', ne: 'प्यान / भ्याट दर्ता' },
    milestones: [
      { en: 'Information Collection', ne: 'सूचना संकलन' },
      { en: 'Form Preparation', ne: 'फारम तयारी' },
      { en: 'Document Review', ne: 'कागजात समीक्षा' },
      { en: 'Application Submission', ne: 'निवेदन पेश' },
      { en: 'Government Review', ne: 'सरकारी समीक्षा' },
      { en: 'Approval', ne: 'स्वीकृति' },
      { en: 'Certificate Received', ne: 'प्रमाणपत्र प्राप्त' }
    ]
  },
  tax_filing: {
    label: { en: 'Tax Filing', ne: 'कर पेश' },
    milestones: [
      { en: 'Data Collection', ne: 'तथ्याङ्क संकलन' },
      { en: 'Computation', ne: 'हिसाब किताब' },
      { en: 'Return Preparation', ne: 'रिटर्न तयारी' },
      { en: 'Review', ne: 'समीक्षा' },
      { en: 'Submission', ne: 'पेश' },
      { en: 'Assessment', ne: 'मूल्याङ्कन' }
    ]
  },
  court_case: {
    label: { en: 'Court Process', ne: 'अदालती प्रक्रिया' },
    milestones: [
      { en: 'Case Preparation', ne: 'मुद्दा तयारी' },
      { en: 'Document Drafting', ne: 'कागजात मस्यौदा' },
      { en: 'Review', ne: 'समीक्षा' },
      { en: 'Filing', ne: 'दायर' },
      { en: 'Hearing', ne: 'सुनुवाइ' },
      { en: 'Decision', ne: 'फैसला' }
    ]
  },
  renewal: {
    label: { en: 'Renewal', ne: 'नवीकरण' },
    milestones: [
      { en: 'Renewal Preparation', ne: 'नवीकरण तयारी' },
      { en: 'Document Collection', ne: 'कागजात संकलन' },
      { en: 'Review', ne: 'समीक्षा' },
      { en: 'Submission', ne: 'पेश' },
      { en: 'Government Review', ne: 'सरकारी समीक्षा' },
      { en: 'Renewal Completed', ne: 'नवीकरण सम्पन्न' }
    ]
  },
  agm: {
    label: { en: 'AGM', ne: 'वार्षिक साधारण सभा' },
    milestones: [
      { en: 'Notice Preparation', ne: 'सूचना तयारी' },
      { en: 'Notice Issuance (21-day)', ne: 'सूचना जारी (२१ दिने)' },
      { en: 'Meeting Preparation', ne: 'बैठक तयारी' },
      { en: 'AGM Held', ne: 'सभा सम्पन्न' },
      { en: 'Minutes Filed', ne: 'निर्णयपत्र पेश' }
    ]
  },
  general: {
    label: { en: 'General Process', ne: 'सामान्य प्रक्रिया' },
    milestones: [
      { en: 'Information Collection', ne: 'सूचना संकलन' },
      { en: 'Document Preparation', ne: 'कागजात तयारी' },
      { en: 'Review', ne: 'समीक्षा' },
      { en: 'Submission', ne: 'पेश' },
      { en: 'Follow-up', ne: 'पछि लाग्ने' },
      { en: 'Completed', ne: 'सम्पन्न' }
    ]
  }
};

export const PROCESS_TYPES = Object.keys(PROCESS_TEMPLATES);

const PROCESS_STATUSES = ['not_started', 'in_progress', 'on_hold', 'correction_required', 'completed', 'cancelled'] as const;
const MILESTONE_STATUSES = ['pending', 'in_progress', 'done', 'skipped'] as const;

interface ProcessRow {
  id: string;
  user_id: string;
  company_id: string | null;
  service_id: string | null;
  title: string;
  process_type: string;
  status: string;
  current_milestone_no: number;
  responsible_user_id: string | null;
  deadline: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string | null;
}

/* ── Helpers ─────────────────────────────────────────────────── */

async function recordEvent(
  db: D1Database,
  input: {
    processId: string;
    milestoneId?: string | null;
    userId: string | null;
    eventType: string;
    detail?: Record<string, unknown> | null;
  }
): Promise<void> {
  await db
    .prepare('INSERT INTO process_events (id, process_id, milestone_id, user_id, event_type, detail_json, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(uuid(), input.processId, input.milestoneId ?? null, input.userId, input.eventType, input.detail ? JSON.stringify(input.detail) : null, new Date().toISOString())
    .run();
}

/** Load a process and enforce access: owner, responsible user or staff. */
async function loadProcess(c: Context<AppEnv>, id: string): Promise<ProcessRow> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB
    .prepare(
      `SELECT id, user_id, company_id, service_id, title, process_type, status, current_milestone_no,
              responsible_user_id, deadline, completed_at, created_at, updated_at
         FROM government_processes WHERE id = ?`
    )
    .bind(id)
    .first<ProcessRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Process not found');
  if (row.user_id !== user.id && row.responsible_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this process');
  }
  return row;
}

/** Verify the user may attach this process to the given company. */
async function checkCompanyAccess(c: Context<AppEnv>, companyId: string): Promise<void> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  if (canAccessAllRecords(user)) return;
  const company = await c.env.DB
    .prepare('SELECT id FROM companies WHERE id = ? AND owner_user_id = ?')
    .bind(companyId, user.id)
    .first();
  if (!company) throw new AppError('FORBIDDEN', 'You do not have access to this company');
}

/** Recompute current_milestone_no + auto-complete when all done. */
async function refreshProcessProgress(db: D1Database, processId: string): Promise<{ done: number; total: number; currentNo: number }> {
  const ms = (
    await db
      .prepare('SELECT id, milestone_no, status FROM process_milestones WHERE process_id = ? ORDER BY milestone_no ASC')
      .bind(processId)
      .all<{ id: string; milestone_no: number; status: string }>()
  ).results;
  const done = ms.filter((m) => m.status === 'done' || m.status === 'skipped').length;
  const current = ms.find((m) => m.status === 'pending' || m.status === 'in_progress');
  const currentNo = current ? current.milestone_no : ms.length;
  const allDone = ms.length > 0 && done === ms.length;

  const process = await db.prepare('SELECT status, completed_at FROM government_processes WHERE id = ?').bind(processId).first<{ status: string; completed_at: string | null }>();
  if (process && allDone && process.status !== 'completed' && process.status !== 'cancelled') {
    await db
      .prepare("UPDATE government_processes SET status = 'completed', current_milestone_no = ?, completed_at = ?, updated_at = ? WHERE id = ?")
      .bind(currentNo, new Date().toISOString(), new Date().toISOString(), processId)
      .run();
  } else if (process && !allDone && process.status === 'completed') {
    /* A milestone was reopened after completion — the process is active again. */
    await db
      .prepare("UPDATE government_processes SET status = 'in_progress', completed_at = NULL, current_milestone_no = ?, updated_at = ? WHERE id = ?")
      .bind(currentNo, new Date().toISOString(), processId)
      .run();
  } else {
    await db
      .prepare('UPDATE government_processes SET current_milestone_no = ?, updated_at = ? WHERE id = ?')
      .bind(currentNo, new Date().toISOString(), processId)
      .run();
  }
  return { done, total: ms.length, currentNo };
}

/** Milestones + progress for a process list row. */
async function milestonesOf(db: D1Database, processId: string) {
  return (
    await db
      .prepare(
        `SELECT id, milestone_no, title, title_ne, status, due_date, completed_at, notes
           FROM process_milestones WHERE process_id = ? ORDER BY milestone_no ASC`
      )
      .bind(processId)
      .all<{ id: string; milestone_no: number; title: string; title_ne: string | null; status: string; due_date: string | null; completed_at: string | null; notes: string | null }>()
  ).results;
}

/* ── Create schema ───────────────────────────────────────────── */
const createSchema = z.object({
  title: z.string().min(1).max(300),
  process_type: z.enum(PROCESS_TYPES as [string, ...string[]]).default('general'),
  company_id: z.string().max(64).optional(),
  service_id: z.string().max(64).optional(),
  deadline: z.string().max(30).optional(),
  responsible_user_id: z.string().max(64).optional(),
  responsible_email: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
  milestones: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        title_ne: z.string().max(200).optional(),
        due_date: z.string().max(30).optional()
      })
    )
    .min(1)
    .max(30)
    .optional()
});

async function resolveResponsible(c: Context<AppEnv>, body: { responsible_user_id?: string; responsible_email?: string }): Promise<string | null> {
  if (body.responsible_user_id) {
    const target = await c.env.DB
      .prepare("SELECT id FROM users WHERE id = ? AND status = 'active'")
      .bind(body.responsible_user_id)
      .first<{ id: string }>();
    if (!target) throw new AppError('VALIDATION_ERROR', 'Responsible user not found or inactive');
    return body.responsible_user_id;
  }
  if (body.responsible_email) {
    const email = body.responsible_email.trim().toLowerCase();
    const target = await c.env.DB
      .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND status = 'active'")
      .bind(email)
      .first<{ id: string }>();
    if (!target) throw new AppError('VALIDATION_ERROR', `No active user found for email '${body.responsible_email}'`);
    return target.id;
  }
  return null;
}

/* ══════════════════════════════════════════════════════════════
   LIST
   ══════════════════════════════════════════════════════════════ */
processes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const statusFilter = c.req.query('status') ?? '';
  const companyFilter = c.req.query('company_id') ?? '';
  const typeFilter = c.req.query('process_type') ?? '';

  const whereParts: string[] = [];
  const params: unknown[] = [];
  if (!canAccessAllRecords(user)) {
    whereParts.push('(p.user_id = ? OR p.responsible_user_id = ?)');
    params.push(user.id, user.id);
  }
  if (statusFilter) {
    whereParts.push('p.status = ?');
    params.push(statusFilter);
  }
  if (companyFilter) {
    whereParts.push('p.company_id = ?');
    params.push(companyFilter);
  }
  if (typeFilter) {
    whereParts.push('p.process_type = ?');
    params.push(typeFilter);
  }
  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM government_processes p ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT p.*, co.name_en AS company_name, co.name_ne AS company_name_ne,
                u.full_name AS responsible_name
           FROM government_processes p
           LEFT JOIN companies co ON co.id = p.company_id
           LEFT JOIN users u ON u.id = p.responsible_user_id
          ${whereSql}
          ORDER BY p.updated_at DESC, p.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all<
        ProcessRow & { company_name: string | null; company_name_ne: string | null; responsible_name: string | null }
      >()
  ).results;

  const withProgress = [];
  for (const row of rows) {
    const ms = await milestonesOf(c.env.DB, row.id);
    const done = ms.filter((m) => m.status === 'done' || m.status === 'skipped').length;
    const current = ms.find((m) => m.milestone_no === row.current_milestone_no) ?? null;
    withProgress.push({
      id: row.id,
      title: row.title,
      process_type: row.process_type,
      status: row.status,
      company_id: row.company_id,
      company_name: row.company_name,
      company_name_ne: row.company_name_ne,
      responsible_user_id: row.responsible_user_id,
      responsible_name: row.responsible_name,
      deadline: row.deadline,
      current_milestone_no: row.current_milestone_no,
      current_milestone_title: current?.title ?? null,
      current_milestone_title_ne: current?.title_ne ?? null,
      progress: { done, total: ms.length },
      created_at: row.created_at,
      updated_at: row.updated_at,
      completed_at: row.completed_at
    });
  }

  return ok(c, withProgress, buildMeta(p, total));
});

/* ══════════════════════════════════════════════════════════════
   CREATE — with default milestone template or custom milestones
   ══════════════════════════════════════════════════════════════ */
processes.post('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createSchema);

  if (body.company_id) await checkCompanyAccess(c, body.company_id);
  if (body.service_id) {
    const svc = await c.env.DB.prepare('SELECT id FROM services WHERE id = ?').bind(body.service_id).first();
    if (!svc) throw new AppError('VALIDATION_ERROR', 'service_id not found');
  }
  const responsibleId = await resolveResponsible(c, body);

  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO government_processes
         (id, user_id, company_id, service_id, title, process_type, status, current_milestone_no,
          responsible_user_id, deadline, created_at, updated_at)
       VALUES (?,?,?,?,?,?,'in_progress',1,?,?,?,?)`
    )
    .bind(id, user.id, body.company_id ?? null, body.service_id ?? null, body.title.trim(), body.process_type, responsibleId, body.deadline ?? null, now, now)
    .run();

  /* Milestones: custom list, or the default template for the type. */
  const milestoneDefs: Array<{ title: string; title_ne?: string; due_date?: string }> =
    body.milestones ??
    (PROCESS_TEMPLATES[body.process_type] ?? PROCESS_TEMPLATES.general).milestones.map((m) => ({ title: m.en, title_ne: m.ne }));
  let no = 0;
  for (const m of milestoneDefs) {
    no += 1;
    await c.env.DB
      .prepare('INSERT INTO process_milestones (id, process_id, milestone_no, title, title_ne, status, due_date, created_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(uuid(), id, no, m.title.trim(), m.title_ne ?? null, 'pending', m.due_date ?? null, now)
      .run();
  }

  if (body.notes) {
    await c.env.DB
      .prepare('INSERT INTO process_notes (id, process_id, user_id, note, created_at) VALUES (?,?,?,?,?)')
      .bind(uuid(), id, user.id, body.notes.trim(), now)
      .run();
  }

  await recordEvent(c.env.DB, {
    processId: id,
    userId: user.id,
    eventType: 'process.created',
    detail: { title: body.title, process_type: body.process_type, milestones: milestoneDefs.length }
  });
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'process.created',
    entityType: 'processes',
    entityId: id,
    requestId: c.get('requestId'),
    context: { title: body.title, process_type: body.process_type, company_id: body.company_id ?? null }
  });

  const detail = await loadProcess(c, id);
  return ok(c, detail, null, 201);
});

/* ══════════════════════════════════════════════════════════════
   DETAIL — process + milestones + notes + attachments + events
   ══════════════════════════════════════════════════════════════ */
processes.get('/:id', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const milestones = await milestonesOf(c.env.DB, process.id);

  const company = process.company_id
    ? await c.env.DB
        .prepare('SELECT id, name_en, name_ne, registration_no FROM companies WHERE id = ?')
        .bind(process.company_id)
        .first()
    : null;
  const responsible = process.responsible_user_id
    ? await c.env.DB
        .prepare('SELECT id, full_name, email FROM users WHERE id = ?')
        .bind(process.responsible_user_id)
        .first()
    : null;

  const notes = (
    await c.env.DB
      .prepare(
        `SELECT n.id, n.note, n.milestone_id, n.created_at, u.full_name AS user_name
           FROM process_notes n LEFT JOIN users u ON u.id = n.user_id
          WHERE n.process_id = ? ORDER BY n.created_at DESC LIMIT 100`
      )
      .bind(process.id)
      .all()
  ).results;

  const attachments = (
    await c.env.DB
      .prepare(
        `SELECT a.id, a.milestone_id, a.file_name, a.mime_type, a.size_bytes, a.created_at, u.full_name AS uploaded_by_name
           FROM process_attachments a LEFT JOIN users u ON u.id = a.uploaded_by
          WHERE a.process_id = ? ORDER BY a.created_at DESC`
      )
      .bind(process.id)
      .all()
  ).results.map((a) => ({ ...a, download_url: `/api/v1/processes/attachments/${a.id}/download` }));

  const events = (
    await c.env.DB
      .prepare(
        `SELECT e.id, e.event_type, e.milestone_id, e.detail_json, e.created_at, u.full_name AS user_name
           FROM process_events e LEFT JOIN users u ON u.id = e.user_id
          WHERE e.process_id = ? ORDER BY e.created_at DESC LIMIT 100`
      )
      .bind(process.id)
      .all<{ id: string; event_type: string; milestone_id: string | null; detail_json: string | null; created_at: string; user_name: string | null }>()
  ).results.map((e) => ({ ...e, detail: parseJson<Record<string, unknown>>(e.detail_json, {}) }));

  const done = milestones.filter((m) => m.status === 'done' || m.status === 'skipped').length;
  return ok(c, {
    ...process,
    company,
    responsible,
    milestones,
    notes,
    attachments,
    events,
    progress: { done, total: milestones.length }
  });
});

/* ── EDIT (title / status / deadline / responsible / company) ── */
const patchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  status: z.enum(PROCESS_STATUSES).optional(),
  deadline: z.string().max(30).nullable().optional(),
  responsible_user_id: z.string().max(64).nullable().optional(),
  responsible_email: z.string().max(200).nullable().optional(),
  company_id: z.string().max(64).nullable().optional()
});

processes.patch('/:id', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, patchSchema);

  if (body.company_id) await checkCompanyAccess(c, body.company_id);
  let responsibleId: string | null | undefined;
  if (body.responsible_user_id !== undefined || body.responsible_email !== undefined) {
    if (body.responsible_user_id === null && body.responsible_email === null) {
      responsibleId = null;
    } else {
      responsibleId = await resolveResponsible(c, {
        responsible_user_id: body.responsible_user_id ?? undefined,
        responsible_email: body.responsible_email ?? undefined
      });
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.title !== undefined) {
    sets.push('title = ?');
    params.push(body.title.trim());
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    params.push(body.status);
    if (body.status === 'completed' && !process.completed_at) {
      sets.push('completed_at = ?');
      params.push(new Date().toISOString());
    }
    if (body.status !== 'completed' && body.status !== 'cancelled') {
      sets.push('completed_at = NULL');
    }
  }
  if (body.deadline !== undefined) {
    sets.push('deadline = ?');
    params.push(body.deadline);
  }
  if (responsibleId !== undefined) {
    sets.push('responsible_user_id = ?');
    params.push(responsibleId);
  }
  if (body.company_id !== undefined) {
    sets.push('company_id = ?');
    params.push(body.company_id);
  }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), process.id);

  await c.env.DB.prepare(`UPDATE government_processes SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  if (body.status && body.status !== process.status) {
    await recordEvent(c.env.DB, {
      processId: process.id,
      userId: user.id,
      eventType: 'process.status_changed',
      detail: { from: process.status, to: body.status }
    });
  }
  if (responsibleId !== undefined && responsibleId !== process.responsible_user_id) {
    await recordEvent(c.env.DB, { processId: process.id, userId: user.id, eventType: 'process.assigned', detail: { responsible_user_id: responsibleId } });
  }
  if (body.deadline !== undefined && body.deadline !== process.deadline) {
    await recordEvent(c.env.DB, { processId: process.id, userId: user.id, eventType: 'process.deadline_set', detail: { deadline: body.deadline } });
  }
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'process.updated',
    entityType: 'processes',
    entityId: process.id,
    requestId: c.get('requestId'),
    context: { fields: Object.keys(body) }
  });

  const detail = await loadProcess(c, process.id);
  return ok(c, detail);
});

/** DELETE = cancel (processes are kept for history). */
processes.delete('/:id', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const now = new Date().toISOString();
  await c.env.DB
    .prepare("UPDATE government_processes SET status = 'cancelled', updated_at = ? WHERE id = ?")
    .bind(now, process.id)
    .run();
  await recordEvent(c.env.DB, { processId: process.id, userId: user.id, eventType: 'process.cancelled' });
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'process.cancelled',
    entityType: 'processes',
    entityId: process.id,
    requestId: c.get('requestId')
  });
  const detail = await loadProcess(c, process.id);
  return ok(c, detail);
});

/* ══════════════════════════════════════════════════════════════
   MILESTONES
   ══════════════════════════════════════════════════════════════ */
const milestoneSchema = z.object({
  title: z.string().min(1).max(200),
  title_ne: z.string().max(200).optional(),
  due_date: z.string().max(30).optional()
});

processes.post('/:id/milestones', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, milestoneSchema);
  const maxRow = await c.env.DB
    .prepare('SELECT MAX(milestone_no) AS n FROM process_milestones WHERE process_id = ?')
    .bind(process.id)
    .first<{ n: number | null }>();
  const no = (maxRow?.n ?? 0) + 1;
  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare('INSERT INTO process_milestones (id, process_id, milestone_no, title, title_ne, status, due_date, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(id, process.id, no, body.title.trim(), body.title_ne ?? null, 'pending', body.due_date ?? null, now)
    .run();
  await recordEvent(c.env.DB, {
    processId: process.id,
    milestoneId: id,
    userId: user.id,
    eventType: 'milestone.added',
    detail: { title: body.title, milestone_no: no }
  });
  await refreshProcessProgress(c.env.DB, process.id);
  const row = await c.env.DB.prepare('SELECT * FROM process_milestones WHERE id = ?').bind(id).first();
  return ok(c, row, null, 201);
});

const milestonePatchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  title_ne: z.string().max(200).optional(),
  status: z.enum(MILESTONE_STATUSES).optional(),
  due_date: z.string().max(30).nullable().optional(),
  notes: z.string().max(2000).nullable().optional()
});

processes.patch('/:id/milestones/:mid', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const mid = c.req.param('mid');
  const body = await parseJsonBody(c, milestonePatchSchema);
  const target = await c.env.DB
    .prepare('SELECT * FROM process_milestones WHERE id = ? AND process_id = ?')
    .bind(mid, process.id)
    .first<{ id: string; milestone_no: number; title: string; status: string }>();
  if (!target) throw new AppError('NOT_FOUND', 'Milestone not found');

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.title !== undefined) {
    sets.push('title = ?');
    params.push(body.title.trim());
  }
  if (body.title_ne !== undefined) {
    sets.push('title_ne = ?');
    params.push(body.title_ne);
  }
  if (body.due_date !== undefined) {
    sets.push('due_date = ?');
    params.push(body.due_date);
  }
  if (body.notes !== undefined) {
    sets.push('notes = ?');
    params.push(body.notes);
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    params.push(body.status);
    if (body.status === 'done') {
      sets.push('completed_at = ?');
      sets.push('completed_by = ?');
      params.push(new Date().toISOString(), user.id);
    } else {
      sets.push('completed_at = NULL');
      sets.push('completed_by = NULL');
    }
  }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), mid);

  await c.env.DB.prepare(`UPDATE process_milestones SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  if (body.status && body.status !== target.status) {
    await recordEvent(c.env.DB, {
      processId: process.id,
      milestoneId: mid,
      userId: user.id,
      eventType: 'milestone.status_changed',
      detail: { title: target.title, from: target.status, to: body.status }
    });
  } else {
    await recordEvent(c.env.DB, {
      processId: process.id,
      milestoneId: mid,
      userId: user.id,
      eventType: 'milestone.updated',
      detail: { title: body.title ?? target.title }
    });
  }
  const progress = await refreshProcessProgress(c.env.DB, process.id);
  const row = await c.env.DB.prepare('SELECT * FROM process_milestones WHERE id = ?').bind(mid).first();
  return ok(c, { milestone: row, progress });
});

/* ══════════════════════════════════════════════════════════════
   NOTES / ATTACHMENTS / REMINDERS / EVENTS
   ══════════════════════════════════════════════════════════════ */
processes.post('/:id/notes', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({ note: z.string().min(1).max(2000), milestone_id: z.string().max(64).optional() })
  );
  const id = uuid();
  await c.env.DB
    .prepare('INSERT INTO process_notes (id, process_id, milestone_id, user_id, note, created_at) VALUES (?,?,?,?,?,?)')
    .bind(id, process.id, body.milestone_id ?? null, user.id, body.note.trim(), new Date().toISOString())
    .run();
  await recordEvent(c.env.DB, {
    processId: process.id,
    milestoneId: body.milestone_id ?? null,
    userId: user.id,
    eventType: 'note.added'
  });
  const row = await c.env.DB
    .prepare(
      `SELECT n.*, u.full_name AS user_name FROM process_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.id = ?`
    )
    .bind(id)
    .first();
  return ok(c, row, null, 201);
});

/** Attachment download (registered before /:id detail to win routing). */
processes.get('/attachments/:attId/download', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const att = await c.env.DB
    .prepare(
      `SELECT a.*, p.user_id AS owner_user_id, p.responsible_user_id
         FROM process_attachments a JOIN government_processes p ON p.id = a.process_id
        WHERE a.id = ?`
    )
    .bind(c.req.param('attId'))
    .first<{
      r2_key: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      owner_user_id: string;
      responsible_user_id: string | null;
    }>();
  if (!att) throw new AppError('NOT_FOUND', 'Attachment not found');
  if (att.owner_user_id !== user.id && att.responsible_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this attachment');
  }
  return downloadFromBucket(c.env.BUCKET, att.r2_key, att.file_name, att.mime_type, att.size_bytes);
});

processes.post('/:id/attachments', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) throw new AppError('VALIDATION_ERROR', "Multipart field 'file' is required");
  const milestoneId = typeof body['milestone_id'] === 'string' && body['milestone_id'] !== '' ? body['milestone_id'] : null;
  if (milestoneId) {
    const ms = await c.env.DB
      .prepare('SELECT id FROM process_milestones WHERE id = ? AND process_id = ?')
      .bind(milestoneId, process.id)
      .first();
    if (!ms) throw new AppError('VALIDATION_ERROR', 'milestone_id does not belong to this process');
  }

  const { ext, mime } = validateUpload({ name: file.name, type: file.type, size: file.size });
  await verifyUploadContent(file, ext);
  const key = `processes/${process.id}/attachments/${uuid()}-${safeFileName(file.name)}`;
  await c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });

  const id = uuid();
  await c.env.DB
    .prepare('INSERT INTO process_attachments (id, process_id, milestone_id, r2_key, file_name, mime_type, size_bytes, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, process.id, milestoneId, key, file.name, mime, file.size, user.id, new Date().toISOString())
    .run();
  await recordEvent(c.env.DB, {
    processId: process.id,
    milestoneId,
    userId: user.id,
    eventType: 'attachment.added',
    detail: { file_name: file.name }
  });
  const row = await c.env.DB.prepare('SELECT * FROM process_attachments WHERE id = ?').bind(id).first();
  return ok(c, { ...row, download_url: `/api/v1/processes/attachments/${id}/download` }, null, 201);
});

processes.post('/:id/reminders', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({
      title: z.string().min(1).max(300).optional(),
      remind_at: z.string().min(10).max(30),
      due_date: z.string().max(30).optional()
    })
  );
  const id = uuid();
  await c.env.DB
    .prepare('INSERT INTO reminders (id, user_id, company_id, process_id, title, due_date, remind_at, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(
      id,
      user.id,
      process.company_id,
      process.id,
      body.title?.trim() ?? `Process reminder: ${process.title}`,
      body.due_date ?? process.deadline,
      body.remind_at,
      'scheduled',
      new Date().toISOString()
    )
    .run();
  await recordEvent(c.env.DB, {
    processId: process.id,
    userId: user.id,
    eventType: 'reminder.added',
    detail: { remind_at: body.remind_at }
  });
  const row = await c.env.DB.prepare('SELECT * FROM reminders WHERE id = ?').bind(id).first();
  return ok(c, row, null, 201);
});

processes.get('/:id/events', async (c) => {
  const process = await loadProcess(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT e.*, u.full_name AS user_name
           FROM process_events e LEFT JOIN users u ON u.id = e.user_id
          WHERE e.process_id = ? ORDER BY e.created_at DESC LIMIT 200`
      )
      .bind(process.id)
      .all<{ detail_json: string | null }>()
  ).results.map((e) => ({ ...e, detail: parseJson<Record<string, unknown>>(e.detail_json, {}) }));
  return ok(c, rows);
});

/* ── Template catalogue for the UI (create modal) ────────────── */
processes.get('/templates/list', (c) => {
  /* NOTE: mounted before /:id in the router, so this literal wins. */
  return ok(
    c,
    Object.entries(PROCESS_TEMPLATES).map(([type, t]) => ({
      type,
      label: t.label,
      milestones: t.milestones
    }))
  );
});

export default processes;
