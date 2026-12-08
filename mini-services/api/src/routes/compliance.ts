/* ── /api/v1/compliance — compliance tasks, reminder rules and
     reminders (Phase 5 §6).

     • Tasks: annual compliance, AGM, tax deadlines, renewals and any
       manual task — with computed state (overdue / due_soon /
       upcoming / done).
     • Rules: ADMIN-configurable generators that anchor due dates to
       the Nepali fiscal year end (Asar) or the company registration
       anniversary. POST /generate fans active rules out into tasks
       for one company (idempotent per rule+company+due date).
     • Reminders: scheduled alerts for processes / tasks.
     ─────────────────────────────────────────────────────────────── */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { canAccessAllRecords, requireAuth, requireRole } from '../lib/auth';
import { logSecurityEvent } from '../lib/audit';
import { BS_CALENDAR, adToBs, bsToAd, bsFiscalYear, todayBs, type BsDate } from '../lib/engine/nepali';
import { uuid } from '../lib/ids';
import type { Context } from 'hono';

const compliance = new Hono<AppEnv>();

compliance.use('*', requireAuth);

const TASK_CATEGORIES = ['annual_return', 'agm', 'tax', 'renewal', 'audit', 'other'] as const;
const RULE_CATEGORIES = TASK_CATEGORIES;
const RULE_ANCHORS = ['fiscal_year_end', 'registration_anniversary', 'custom'] as const;

function dateOnly(v: string): string {
  return v.slice(0, 10);
}

function daysUntil(dateStr: string): number {
  const due = new Date(`${dateOnly(dateStr)}T00:00:00Z`).getTime();
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((due - todayUtc) / 86_400_000);
}

function isoDate(ad: { year: number; month: number; day: number }): string {
  return `${ad.year}-${String(ad.month).padStart(2, '0')}-${String(ad.day).padStart(2, '0')}`;
}

/* ── Rule → due-date computation ─────────────────────────────── */
export interface RuleRow {
  id: string;
  slug: string;
  title_json: string;
  description_json: string | null;
  category: string;
  company_type: string | null;
  anchor: string;
  offset_days: number;
  reminder_days_json: string;
  is_active: number;
  created_at?: string;
  updated_at?: string | null;
}

interface CompanyLite {
  id: string;
  owner_user_id: string;
  company_type: string | null;
  incorporated_at: string | null;
}

/**
 * Next due date for a rule against a company.
 *  - fiscal_year_end: Asar last day of the CURRENT fiscal year
 *    (Shrawan 1 → Asar end), i.e. FY 2082-83 ends Asar 2083.
 *  - registration_anniversary: next annual anniversary of the
 *    registration date.
 *  - custom: null (manual tasks only).
 */
export function nextDueDate(rule: RuleRow, company: CompanyLite): string | null {
  const today = new Date();
  const todayIso = isoDate({ year: today.getUTCFullYear(), month: today.getUTCMonth() + 1, day: today.getUTCDate() });

  if (rule.anchor === 'fiscal_year_end') {
    const fy = bsFiscalYear(todayBs()); // e.g. '2082-83'
    const startYear = Number(fy.split('-')[0]);
    const endYear = startYear + 1;
    const cal = BS_CALENDAR[endYear];
    if (!cal) return null;
    const asarDays = cal[2]; // Asar = month 3 (index 2)
    const fyEndBs: BsDate = { year: endYear, month: 3, day: asarDays };
    const fyEndAd = bsToAd(fyEndBs);
    let due = isoDate(fyEndAd);
    /* If this FY's due date already passed, roll to next FY. */
    if (due < todayIso) {
      const nextCal = BS_CALENDAR[endYear + 1];
      if (!nextCal) return null;
      const nextEnd = bsToAd({ year: endYear + 1, month: 3, day: nextCal[2] });
      due = isoDate(nextEnd);
    }
    return addDays(due, rule.offset_days);
  }

  if (rule.anchor === 'registration_anniversary') {
    if (!company.incorporated_at) return null;
    const reg = dateOnly(company.incorporated_at);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reg);
    if (!m) return null;
    const month = Number(m[2]);
    const day = Number(m[3]);
    const thisYear = today.getUTCFullYear();
    const candidate = `${thisYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const due = candidate >= todayIso ? candidate : `${thisYear + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return addDays(due, rule.offset_days);
  }

  return null;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ── Company ownership check ─────────────────────────────────── */
async function loadCompanyForTask(c: Context<AppEnv>, companyId: string): Promise<CompanyLite> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB
    .prepare('SELECT id, owner_user_id, company_type, incorporated_at FROM companies WHERE id = ?')
    .bind(companyId)
    .first<CompanyLite>();
  if (!row) throw new AppError('NOT_FOUND', 'Company not found');
  if (row.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this company');
  }
  return row;
}

/* ══════════════════════════════════════════════════════════════
   TASKS
   ══════════════════════════════════════════════════════════════ */
interface TaskRow {
  id: string;
  user_id: string;
  company_id: string | null;
  rule_id: string | null;
  title: string;
  title_ne: string | null;
  category: string;
  due_date: string;
  status: string;
  reminder_days_before: number;
  completed_at: string | null;
  note: string | null;
  source: string;
  created_at: string;
  updated_at: string | null;
}

function decorateTask(t: TaskRow & { company_name?: string | null; company_name_ne?: string | null }) {
  const days = daysUntil(t.due_date);
  const state =
    t.status === 'done' ? 'done' : t.status === 'skipped' ? 'skipped' : days < 0 ? 'overdue' : days <= t.reminder_days_before ? 'due_soon' : 'upcoming';
  return { ...t, days_left: days, state };
}

compliance.get('/tasks', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const companyFilter = c.req.query('company_id') ?? '';
  const stateFilter = c.req.query('state') ?? '';
  const statusFilter = c.req.query('status') ?? 'pending';

  const whereParts: string[] = [];
  const params: unknown[] = [];
  if (!canAccessAllRecords(user)) {
    whereParts.push('t.user_id = ?');
    params.push(user.id);
  }
  if (statusFilter === 'pending' || statusFilter === 'done' || statusFilter === 'skipped') {
    whereParts.push('t.status = ?');
    params.push(statusFilter);
  } else if (statusFilter !== 'all') {
    whereParts.push("t.status = 'pending'");
  }
  if (companyFilter) {
    whereParts.push('t.company_id = ?');
    params.push(companyFilter);
  }
  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const total =
    (await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM compliance_tasks t ${whereSql}`).bind(...params).first<{ n: number }>())?.n ?? 0;
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT t.*, co.name_en AS company_name, co.name_ne AS company_name_ne
           FROM compliance_tasks t LEFT JOIN companies co ON co.id = t.company_id
          ${whereSql} ORDER BY t.due_date ASC LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all<TaskRow & { company_name: string | null; company_name_ne: string | null }>()
  ).results;

  let decorated = rows.map(decorateTask);
  if (stateFilter) {
    decorated = decorated.filter((t) => t.state === stateFilter);
  }
  return ok(c, decorated, buildMeta(p, total));
});

const taskCreateSchema = z.object({
  company_id: z.string().max(64).optional(),
  title: z.string().min(1).max(300),
  title_ne: z.string().max(300).optional(),
  category: z.enum(TASK_CATEGORIES).default('other'),
  due_date: z.string().min(10).max(30),
  reminder_days_before: z.number().int().min(0).max(180).optional(),
  note: z.string().max(1000).optional()
});

compliance.post('/tasks', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, taskCreateSchema);
  if (body.company_id) await loadCompanyForTask(c, body.company_id);

  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO compliance_tasks
         (id, user_id, company_id, rule_id, title, title_ne, category, due_date, status,
          reminder_days_before, note, source, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,'pending',?,?,'manual',?,?)`
    )
    .bind(
      id,
      user.id,
      body.company_id ?? null,
      null,
      body.title.trim(),
      body.title_ne ?? null,
      body.category,
      dateOnly(body.due_date),
      body.reminder_days_before ?? 7,
      body.note ?? null,
      now,
      now
    )
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM compliance_tasks WHERE id = ?').bind(id).first<TaskRow>();
  return ok(c, decorateTask(row as TaskRow), null, 201);
});

const taskPatchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  title_ne: z.string().max(300).optional(),
  category: z.enum(TASK_CATEGORIES).optional(),
  due_date: z.string().min(10).max(30).optional(),
  status: z.enum(['pending', 'done', 'skipped']).optional(),
  reminder_days_before: z.number().int().min(0).max(180).optional(),
  note: z.string().max(1000).nullable().optional()
});

async function loadTask(c: Context<AppEnv>, id: string): Promise<TaskRow> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB.prepare('SELECT * FROM compliance_tasks WHERE id = ?').bind(id).first<TaskRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Compliance task not found');
  if (row.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this task');
  }
  return row;
}

compliance.patch('/tasks/:id', async (c) => {
  const task = await loadTask(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, taskPatchSchema);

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
  if (body.category !== undefined) {
    sets.push('category = ?');
    params.push(body.category);
  }
  if (body.due_date !== undefined) {
    sets.push('due_date = ?');
    params.push(dateOnly(body.due_date));
  }
  if (body.reminder_days_before !== undefined) {
    sets.push('reminder_days_before = ?');
    params.push(body.reminder_days_before);
  }
  if (body.note !== undefined) {
    sets.push('note = ?');
    params.push(body.note);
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
  params.push(new Date().toISOString(), task.id);

  await c.env.DB.prepare(`UPDATE compliance_tasks SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  if (body.status === 'done') {
    await logSecurityEvent(c.env.DB, {
      actorUserId: user.id,
      action: 'compliance.task_completed',
      entityType: 'compliance_tasks',
      entityId: task.id,
      requestId: c.get('requestId'),
      context: { title: task.title }
    });
  }
  const row = await c.env.DB.prepare('SELECT * FROM compliance_tasks WHERE id = ?').bind(task.id).first<TaskRow>();
  return ok(c, decorateTask(row as TaskRow));
});

compliance.delete('/tasks/:id', async (c) => {
  const task = await loadTask(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  await c.env.DB.prepare('DELETE FROM compliance_tasks WHERE id = ?').bind(task.id).run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'compliance.task_deleted',
    entityType: 'compliance_tasks',
    entityId: task.id,
    requestId: c.get('requestId')
  });
  return ok(c, { deleted: true, id: task.id });
});

/* ══════════════════════════════════════════════════════════════
   GENERATE TASKS FROM RULES (idempotent per rule+company+due)
   ══════════════════════════════════════════════════════════════ */
compliance.post('/generate', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({ company_id: z.string().min(1).max(64) })
  );
  const company = await loadCompanyForTask(c, body.company_id);

  const rules = (
    await c.env.DB.prepare('SELECT * FROM compliance_rules WHERE is_active = 1').all<RuleRow>()
  ).results.filter((r) => !r.company_type || r.company_type === company.company_type);

  const created: string[] = [];
  const now = new Date().toISOString();
  for (const rule of rules) {
    const due = nextDueDate(rule, company);
    if (!due) continue;
    const existing = await c.env.DB
      .prepare('SELECT id FROM compliance_tasks WHERE rule_id = ? AND company_id = ? AND due_date = ?')
      .bind(rule.id, company.id, due)
      .first();
    if (existing) continue;

    const title = parseJson<{ en: string; ne: string }>(rule.title_json, { en: rule.slug, ne: rule.slug });
    const reminderDays = parseJson<number[]>(rule.reminder_days_json, [30, 15, 7, 1]);
    const id = uuid();
    await c.env.DB
      .prepare(
        `INSERT INTO compliance_tasks
           (id, user_id, company_id, rule_id, title, title_ne, category, due_date, status,
            reminder_days_before, source, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,'pending',?,'rule',?,?)`
      )
      .bind(id, user.id, company.id, rule.id, title.en, title.ne, rule.category, due, reminderDays.length > 0 ? Math.min(...reminderDays) : 7, now, now)
      .run();
    created.push(id);
  }

  return ok(c, { company_id: company.id, rules_evaluated: rules.length, tasks_created: created.length, created_ids: created });
});

/* ══════════════════════════════════════════════════════════════
   RULES — read for everyone; CRUD is admin-only (spec §6)
   ══════════════════════════════════════════════════════════════ */
function ruleToResponse(r: RuleRow) {
  return {
    id: r.id,
    slug: r.slug,
    title: parseJson<{ en: string; ne: string }>(r.title_json, { en: r.slug, ne: r.slug }),
    description: r.description_json ? parseJson<{ en: string; ne: string }>(r.description_json, { en: '', ne: '' }) : null,
    category: r.category,
    company_type: r.company_type,
    anchor: r.anchor,
    offset_days: r.offset_days,
    reminder_days: parseJson<number[]>(r.reminder_days_json, [30, 15, 7, 1]),
    is_active: r.is_active,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

compliance.get('/rules', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const includeInactive = c.req.query('all') === '1' && canAccessAllRecords(user);
  const rows = (
    await c.env.DB
      .prepare(includeInactive ? 'SELECT * FROM compliance_rules ORDER BY category, slug' : 'SELECT * FROM compliance_rules WHERE is_active = 1 ORDER BY category, slug')
      .all<RuleRow>()
  ).results;
  return ok(c, rows.map(ruleToResponse));
});

const ruleSchema = z.object({
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case'),
  title: z.object({ en: z.string().min(1).max(200), ne: z.string().min(1).max(200) }),
  description: z.object({ en: z.string().max(500).optional(), ne: z.string().max(500).optional() }).optional(),
  category: z.enum(RULE_CATEGORIES),
  company_type: z.enum(['private', 'public', 'branch', 'proprietorship', 'ngo', 'ingo']).nullable().optional(),
  anchor: z.enum(RULE_ANCHORS),
  offset_days: z.number().int().min(-180).max(330).default(0),
  reminder_days: z.array(z.number().int().min(0).max(180)).min(1).max(6).default([30, 15, 7, 1])
});

compliance.post('/rules', requireRole('super_admin', 'admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, ruleSchema);

  const taken = await c.env.DB.prepare('SELECT id FROM compliance_rules WHERE slug = ?').bind(body.slug).first();
  if (taken) throw new AppError('CONFLICT', 'A rule with this slug already exists');

  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO compliance_rules
         (id, slug, title_json, description_json, category, company_type, anchor, offset_days,
          reminder_days_json, is_active, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?)`
    )
    .bind(
      id,
      body.slug,
      JSON.stringify(body.title),
      body.description ? JSON.stringify(body.description) : null,
      body.category,
      body.company_type ?? null,
      body.anchor,
      body.offset_days,
      JSON.stringify(body.reminder_days),
      user.id,
      now,
      now
    )
    .run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'compliance.rule_created',
    entityType: 'compliance_rules',
    entityId: id,
    requestId: c.get('requestId'),
    context: { slug: body.slug }
  });
  const row = await c.env.DB.prepare('SELECT * FROM compliance_rules WHERE id = ?').bind(id).first<RuleRow>();
  return ok(c, ruleToResponse(row as RuleRow), null, 201);
});

compliance.patch('/rules/:id', requireRole('super_admin', 'admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM compliance_rules WHERE id = ?').bind(id).first<RuleRow>();
  if (!existing) throw new AppError('NOT_FOUND', 'Rule not found');
  const body = await parseJsonBody(c, ruleSchema.partial().extend({ is_active: z.boolean().optional() }));

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.slug !== undefined) {
    const taken = await c.env.DB.prepare('SELECT id FROM compliance_rules WHERE slug = ? AND id != ?').bind(body.slug, id).first();
    if (taken) throw new AppError('CONFLICT', 'A rule with this slug already exists');
    sets.push('slug = ?');
    params.push(body.slug);
  }
  if (body.title !== undefined) {
    sets.push('title_json = ?');
    params.push(JSON.stringify(body.title));
  }
  if (body.description !== undefined) {
    sets.push('description_json = ?');
    params.push(JSON.stringify(body.description));
  }
  if (body.category !== undefined) {
    sets.push('category = ?');
    params.push(body.category);
  }
  if (body.company_type !== undefined) {
    sets.push('company_type = ?');
    params.push(body.company_type);
  }
  if (body.anchor !== undefined) {
    sets.push('anchor = ?');
    params.push(body.anchor);
  }
  if (body.offset_days !== undefined) {
    sets.push('offset_days = ?');
    params.push(body.offset_days);
  }
  if (body.reminder_days !== undefined) {
    sets.push('reminder_days_json = ?');
    params.push(JSON.stringify(body.reminder_days));
  }
  if (body.is_active !== undefined) {
    sets.push('is_active = ?');
    params.push(body.is_active ? 1 : 0);
  }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), id);

  await c.env.DB.prepare(`UPDATE compliance_rules SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'compliance.rule_updated',
    entityType: 'compliance_rules',
    entityId: id,
    requestId: c.get('requestId'),
    context: { fields: Object.keys(body) }
  });
  const row = await c.env.DB.prepare('SELECT * FROM compliance_rules WHERE id = ?').bind(id).first<RuleRow>();
  return ok(c, ruleToResponse(row as RuleRow));
});

compliance.delete('/rules/:id', requireRole('super_admin', 'admin'), async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM compliance_rules WHERE id = ?').bind(id).first();
  if (!existing) throw new AppError('NOT_FOUND', 'Rule not found');
  await c.env.DB.prepare('DELETE FROM compliance_rules WHERE id = ?').bind(id).run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'compliance.rule_deleted',
    entityType: 'compliance_rules',
    entityId: id,
    requestId: c.get('requestId')
  });
  return ok(c, { deleted: true, id });
});

/* ══════════════════════════════════════════════════════════════
   REMINDERS
   ══════════════════════════════════════════════════════════════ */
compliance.get('/reminders', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT r.*, co.name_en AS company_name,
                p.title AS process_title, t.title AS task_title
           FROM reminders r
           LEFT JOIN companies co ON co.id = r.company_id
           LEFT JOIN government_processes p ON p.id = r.process_id
           LEFT JOIN compliance_tasks t ON t.id = r.task_id
          WHERE r.user_id = ?
          ORDER BY r.remind_at ASC LIMIT 100`
      )
      .bind(user.id)
      .all()
  ).results;
  return ok(c, rows);
});

compliance.post('/reminders', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({
      title: z.string().min(1).max(300),
      remind_at: z.string().min(10).max(30),
      due_date: z.string().max(30).optional(),
      company_id: z.string().max(64).optional(),
      task_id: z.string().max(64).optional(),
      process_id: z.string().max(64).optional()
    })
  );
  if (body.company_id) await loadCompanyForTask(c, body.company_id);
  const id = uuid();
  await c.env.DB
    .prepare('INSERT INTO reminders (id, user_id, company_id, task_id, process_id, title, due_date, remind_at, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(id, user.id, body.company_id ?? null, body.task_id ?? null, body.process_id ?? null, body.title.trim(), body.due_date ?? null, body.remind_at, 'scheduled', new Date().toISOString())
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM reminders WHERE id = ?').bind(id).first();
  return ok(c, row, null, 201);
});

compliance.patch('/reminders/:id', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const body = await parseJsonBody(c, z.object({ status: z.enum(['scheduled', 'sent', 'dismissed']) }));
  const existing = await c.env.DB.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').bind(id, user.id).first();
  if (!existing) throw new AppError('NOT_FOUND', 'Reminder not found');
  await c.env.DB.prepare('UPDATE reminders SET status = ? WHERE id = ?').bind(body.status, id).run();
  const row = await c.env.DB.prepare('SELECT * FROM reminders WHERE id = ?').bind(id).first();
  return ok(c, row);
});

export default compliance;
