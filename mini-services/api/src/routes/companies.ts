/* ── /api/v1/companies — Phase 5 company vault ────────────────────
     Multiple companies per user. Full profile (registration, PAN,
     capital structure, fiscal year), shareholders with share
     certificates + transfer history (records are NEVER overwritten —
     soft removes + history tables), directors with appointment /
     removal dates + history, document repository (R2) with typed
     categories, and an aggregated /overview payload for the UI.

     Security: non-admin users only see their own companies; every
     mutation is ownership-checked and audit-logged.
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
import { buildCompanyDocumentKey, downloadFromBucket, validateUpload, verifyUploadContent } from '../lib/storage';
import { bsFiscalYear, todayBs } from '../lib/engine/nepali';
import { uuid } from '../lib/ids';
import type { Context } from 'hono';
import type { D1Database } from '../types';

const companies = new Hono<AppEnv>();

companies.use('*', requireAuth);

interface CompanyRow {
  id: string;
  owner_user_id: string;
  name_en: string;
  name_ne: string | null;
  registration_no: string | null;
  pan_vat_no: string | null;
  company_type: string | null;
  province: string | null;
  district: string | null;
  municipality: string | null;
  ward_no: number | null;
  street_address: string | null;
  status: string;
  incorporated_at: string | null;
  authorized_capital: number | null;
  issued_capital: number | null;
  paid_up_capital: number | null;
  fiscal_year: string | null;
  created_at: string;
  updated_at: string | null;
}

interface ShareholderRow {
  id: string;
  company_id: string;
  full_name: string;
  citizenship_no: string | null;
  address: string | null;
  share_percent: number | null;
  share_type: string | null;
  is_nominee: number;
  num_shares: number | null;
  share_value: number | null;
  share_certificate_ref: string | null;
  status: string;
  removed_at: string | null;
  removed_reason: string | null;
  created_at: string;
  updated_at: string | null;
}

interface DirectorRow {
  id: string;
  company_id: string;
  full_name: string;
  citizenship_no: string | null;
  position: string | null;
  appointment_date: string | null;
  resignation_date: string | null;
  removal_date: string | null;
  removal_reason: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  removed_at: string | null;
  created_at: string;
  updated_at: string | null;
}

/** Document repository categories (Phase 5 spec §4). */
export const COMPANY_DOC_CATEGORIES = [
  'registration_certificate',
  'moa',
  'aoa',
  'pan',
  'tax',
  'shareholder',
  'director',
  'agm_minutes',
  'board_minutes',
  'application',
  'generated',
  'attachment',
  'other'
] as const;

/* ── Ownership-checked company loader ─────────────────────────── */
async function loadCompany(c: Context<AppEnv>, id: string): Promise<CompanyRow> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB
    .prepare(
      `SELECT id, owner_user_id, name_en, name_ne, registration_no, pan_vat_no, company_type,
              province, district, municipality, ward_no, street_address, status, incorporated_at,
              authorized_capital, issued_capital, paid_up_capital, fiscal_year, created_at, updated_at
         FROM companies WHERE id = ?`
    )
    .bind(id)
    .first<CompanyRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Company not found');
  if (row.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this company');
  }
  return row;
}

/* ── Share percentage recomputation ──────────────────────────── */
/** Recompute share_percent for all active shareholders when every
    active shareholder has a share count. Returns rows unchanged when
    the totals are incomplete. */
async function recomputeSharePercents(db: D1Database, companyId: string): Promise<void> {
  const rows = (
    await db
      .prepare("SELECT id, num_shares, share_percent FROM company_shareholders WHERE company_id = ? AND status = 'active'")
      .bind(companyId)
      .all<{ id: string; num_shares: number | null; share_percent: number | null }>()
  ).results;
  if (rows.length === 0) return;
  if (rows.some((r) => r.num_shares === null)) return;
  const total = rows.reduce((sum, r) => sum + (r.num_shares ?? 0), 0);
  if (total <= 0) return;
  for (const r of rows) {
    const pct = Math.round(((r.num_shares ?? 0) / total) * 10000) / 100;
    if (pct !== r.share_percent) {
      await db
        .prepare('UPDATE company_shareholders SET share_percent = ?, updated_at = ? WHERE id = ?')
        .bind(pct, new Date().toISOString(), r.id)
        .run();
    }
  }
}

async function shareholderHistory(
  db: D1Database,
  input: {
    companyId: string;
    shareholderId: string | null;
    eventType: 'added' | 'updated' | 'removed' | 'transferred_in' | 'transferred_out';
    fullName: string;
    counterparty?: string | null;
    numShares?: number | null;
    sharePercent?: number | null;
    shareValue?: number | null;
    certificateRef?: string | null;
    note?: string | null;
    effectiveDate?: string | null;
    recordedBy: string;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO shareholder_history
         (id, company_id, shareholder_id, event_type, full_name, counterparty, num_shares,
          share_percent, share_value, share_certificate_ref, note, effective_date, recorded_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      input.companyId,
      input.shareholderId,
      input.eventType,
      input.fullName,
      input.counterparty ?? null,
      input.numShares ?? null,
      input.sharePercent ?? null,
      input.shareValue ?? null,
      input.certificateRef ?? null,
      input.note ?? null,
      input.effectiveDate ?? new Date().toISOString().slice(0, 10),
      input.recordedBy,
      new Date().toISOString()
    )
    .run();
}

async function directorHistory(
  db: D1Database,
  input: {
    companyId: string;
    directorId: string | null;
    eventType: 'appointed' | 'updated' | 'removed' | 'resigned';
    fullName: string;
    position?: string | null;
    note?: string | null;
    effectiveDate?: string | null;
    recordedBy: string;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO director_history
         (id, company_id, director_id, event_type, full_name, position, note, effective_date, recorded_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      input.companyId,
      input.directorId,
      input.eventType,
      input.fullName,
      input.position ?? null,
      input.note ?? null,
      input.effectiveDate ?? new Date().toISOString().slice(0, 10),
      input.recordedBy,
      new Date().toISOString()
    )
    .run();
}

/* ── Schemas ─────────────────────────────────────────────────── */
const createSchema = z.object({
  name_en: z.string().min(1, 'name_en is required').max(300),
  name_ne: z.string().max(300).optional(),
  registration_no: z.string().max(100).optional(),
  pan_vat_no: z.string().max(100).optional(),
  company_type: z.enum(['private', 'public', 'branch', 'proprietorship', 'ngo', 'ingo']).optional(),
  province: z.string().max(100).optional(),
  district: z.string().max(100).optional(),
  municipality: z.string().max(150).optional(),
  ward_no: z.number().int().min(1).max(35).optional(),
  street_address: z.string().max(300).optional(),
  incorporated_at: z.string().max(30).optional(),
  authorized_capital: z.number().min(0).optional(),
  issued_capital: z.number().min(0).optional(),
  paid_up_capital: z.number().min(0).optional(),
  fiscal_year: z.string().max(20).optional()
});

const dateOnly = (v: string): string => v.slice(0, 10);

/* ══════════════════════════════════════════════════════════════
   LIST + STATS
   ══════════════════════════════════════════════════════════════ */

function countMap(rows: { company_id: string; n: number }[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.company_id, r.n);
  return map;
}

function daysUntil(dateStr: string): number {
  const due = new Date(`${dateOnly(dateStr)}T00:00:00Z`).getTime();
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((due - todayUtc) / 86_400_000);
}

/** Health score + risk band for a company (0-100). */
export function healthScore(input: {
  overdue: number;
  dueSoon: number;
  stuckProcesses: number;
}): { health: number; risk: 'ok' | 'warn' | 'risk' } {
  let score = 100;
  score -= Math.min(input.overdue * 25, 60);
  score -= Math.min(input.dueSoon * 8, 24);
  score -= Math.min(input.stuckProcesses * 12, 24);
  const health = Math.max(5, Math.min(100, Math.round(score)));
  const risk = health > 80 && input.overdue === 0 ? 'ok' : health >= 60 ? 'warn' : 'risk';
  return { health, risk };
}

companies.get('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const statusFilter = (c.req.query('status') ?? 'active').toLowerCase(); // active | archived | all
  const withStats = c.req.query('with_stats') === '1';

  const whereParts: string[] = [];
  const params: unknown[] = [];
  if (!canAccessAllRecords(user)) {
    whereParts.push('owner_user_id = ?');
    params.push(user.id);
  }
  if (statusFilter === 'active' || statusFilter === 'archived') {
    whereParts.push('status = ?');
    params.push(statusFilter);
  }
  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM companies ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM companies ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all<CompanyRow>()
  ).results;

  if (!withStats) {
    return ok(c, rows, buildMeta(p, total));
  }

  /* Aggregated stats (6 grouped queries, then mapped in memory). */
  const ids = rows.map((r) => r.id);
  const inClause = ids.length > 0 ? ids.map(() => '?').join(',') : "''";
  const bindIds = <T,>(stmt: { all: (q?: unknown) => Promise<{ results: T[] }> }, extra: unknown[] = []) =>
    stmt.all(...[...ids, ...extra] as unknown[]) as Promise<{ results: T[] }>;

  const shareholderCounts = countMap(
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(
              `SELECT company_id, COUNT(*) AS n FROM company_shareholders WHERE status = 'active' AND company_id IN (${inClause}) GROUP BY company_id`
            )
            .bind(...ids)
            .all<{ company_id: string; n: number }>()
        ).results
      : []
  );
  const directorCounts = countMap(
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(
              `SELECT company_id, COUNT(*) AS n FROM company_directors WHERE status = 'active' AND company_id IN (${inClause}) GROUP BY company_id`
            )
            .bind(...ids)
            .all<{ company_id: string; n: number }>()
        ).results
      : []
  );
  const documentCounts = countMap(
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(`SELECT company_id, COUNT(*) AS n FROM company_documents WHERE company_id IN (${inClause}) GROUP BY company_id`)
            .bind(...ids)
            .all<{ company_id: string; n: number }>()
        ).results
      : []
  );
  const generatedCounts = countMap(
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(`SELECT company_id, COUNT(*) AS n FROM generated_documents WHERE company_id IN (${inClause}) GROUP BY company_id`)
            .bind(...ids)
            .all<{ company_id: string; n: number }>()
        ).results
      : []
  );
  const tasks =
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(
              `SELECT id, company_id, due_date, reminder_days_before FROM compliance_tasks
                WHERE status = 'pending' AND company_id IN (${inClause})`
            )
            .bind(...ids)
            .all<{ id: string; company_id: string; due_date: string; reminder_days_before: number }>()
        ).results
      : [];
  const processes =
    ids.length > 0
      ? (
          await c.env.DB
            .prepare(
              `SELECT id, company_id, title, status, current_milestone_no, deadline, updated_at
                 FROM government_processes
                WHERE company_id IN (${inClause}) AND status IN ('not_started','in_progress','on_hold','correction_required')
                ORDER BY updated_at DESC`
            )
            .bind(...ids)
            .all<{ id: string; company_id: string; title: string; status: string; current_milestone_no: number; deadline: string | null; updated_at: string | null }>()
        ).results
      : [];
  const milestoneAgg =
    processes.length > 0
      ? (
          await c.env.DB
            .prepare(
              `SELECT process_id,
                      COUNT(*) AS total,
                      SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
                 FROM process_milestones
                WHERE process_id IN (${processes.map(() => '?').join(',')})
                GROUP BY process_id`
            )
            .bind(...processes.map((pr) => pr.id))
            .all<{ process_id: string; total: number; done: number }>()
        ).results
      : [];
  const milestoneMap = new Map(milestoneAgg.map((m) => [m.process_id, m]));

  void bindIds; // (kept for clarity — grouped queries bind directly above)

  const data = rows.map((row) => {
    const companyTasks = tasks.filter((t) => t.company_id === row.id);
    const overdue = companyTasks.filter((t) => daysUntil(t.due_date) < 0).length;
    const dueSoon = companyTasks.filter(
      (t) => daysUntil(t.due_date) >= 0 && daysUntil(t.due_date) <= t.reminder_days_before
    ).length;
    const companyProcesses = processes.filter((pr) => pr.company_id === row.id);
    const stuck = companyProcesses.filter((pr) => pr.status === 'on_hold' || pr.status === 'correction_required').length;
    const { health, risk } = healthScore({ overdue, dueSoon, stuckProcesses: stuck });
    const primary = companyProcesses[0] ?? null;
    const primaryAgg = primary ? milestoneMap.get(primary.id) : undefined;
    return {
      ...row,
      counts: {
        shareholders: shareholderCounts.get(row.id) ?? 0,
        directors: directorCounts.get(row.id) ?? 0,
        documents: (documentCounts.get(row.id) ?? 0) + (generatedCounts.get(row.id) ?? 0),
        processes: companyProcesses.length
      },
      compliance: { overdue, due_soon: dueSoon, pending: companyTasks.length },
      process_progress: primary
        ? {
            process_id: primary.id,
            title: primary.title,
            status: primary.status,
            done: primaryAgg?.done ?? 0,
            total: primaryAgg?.total ?? 0,
            current_milestone_no: primary.current_milestone_no
          }
        : null,
      health,
      risk
    };
  });

  return ok(c, data, buildMeta(p, total));
});

/* ══════════════════════════════════════════════════════════════
   CREATE / READ / UPDATE / ARCHIVE / RESTORE
   ══════════════════════════════════════════════════════════════ */

companies.post('/', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, createSchema);

  if (body.registration_no) {
    const taken = await c.env.DB
      .prepare('SELECT id FROM companies WHERE registration_no = ?')
      .bind(body.registration_no)
      .first();
    if (taken) throw new AppError('CONFLICT', 'A company with this registration number already exists');
  }

  const id = uuid();
  const now = new Date().toISOString();
  const fiscalYear = body.fiscal_year ?? bsFiscalYear(todayBs());
  await c.env.DB
    .prepare(
      `INSERT INTO companies
         (id, owner_user_id, name_en, name_ne, registration_no, pan_vat_no, company_type,
          province, district, municipality, ward_no, street_address, status, incorporated_at,
          authorized_capital, issued_capital, paid_up_capital, fiscal_year, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      user.id,
      body.name_en.trim(),
      body.name_ne ?? null,
      body.registration_no ?? null,
      body.pan_vat_no ?? null,
      body.company_type ?? null,
      body.province ?? null,
      body.district ?? null,
      body.municipality ?? null,
      body.ward_no ?? null,
      body.street_address ?? null,
      body.incorporated_at ?? null,
      body.authorized_capital ?? null,
      body.issued_capital ?? null,
      body.paid_up_capital ?? null,
      fiscalYear,
      now,
      now
    )
    .run();

  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'company.created',
    entityType: 'companies',
    entityId: id,
    requestId: c.get('requestId'),
    context: { name_en: body.name_en, registration_no: body.registration_no ?? null }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM companies WHERE id = ?')
    .bind(id)
    .first<CompanyRow>();
  return ok(c, row, null, 201);
});

companies.get('/:id', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  return ok(c, company);
});

const patchSchema = createSchema.partial().extend({
  status: z.enum(['active', 'archived']).optional()
});

companies.patch('/:id', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, patchSchema);

  if (body.registration_no && body.registration_no !== company.registration_no) {
    const taken = await c.env.DB
      .prepare('SELECT id FROM companies WHERE registration_no = ? AND id != ?')
      .bind(body.registration_no, company.id)
      .first();
    if (taken) throw new AppError('CONFLICT', 'A company with this registration number already exists');
  }

  const fields: Array<[string, unknown]> = [
    ['name_en', body.name_en?.trim()],
    ['name_ne', body.name_ne],
    ['registration_no', body.registration_no],
    ['pan_vat_no', body.pan_vat_no],
    ['company_type', body.company_type],
    ['province', body.province],
    ['district', body.district],
    ['municipality', body.municipality],
    ['ward_no', body.ward_no],
    ['street_address', body.street_address],
    ['incorporated_at', body.incorporated_at],
    ['authorized_capital', body.authorized_capital],
    ['issued_capital', body.issued_capital],
    ['paid_up_capital', body.paid_up_capital],
    ['fiscal_year', body.fiscal_year],
    ['status', body.status]
  ];
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [column, value] of fields) {
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(value);
    }
  }
  if (sets.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  }
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), company.id);

  await c.env.DB.prepare(`UPDATE companies SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'company.updated',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { fields: fields.filter(([, v]) => v !== undefined).map(([k]) => k) }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM companies WHERE id = ?')
    .bind(company.id)
    .first<CompanyRow>();
  return ok(c, row);
});

/** DELETE = soft archive (status 'archived'), never a hard delete. */
companies.delete('/:id', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const now = new Date().toISOString();
  await c.env.DB
    .prepare("UPDATE companies SET status = 'archived', updated_at = ? WHERE id = ?")
    .bind(now, company.id)
    .run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'company.archived',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId')
  });
  const row = await c.env.DB
    .prepare('SELECT * FROM companies WHERE id = ?')
    .bind(company.id)
    .first<CompanyRow>();
  return ok(c, row);
});

/** Restore an archived company. */
companies.post('/:id/restore', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  await c.env.DB
    .prepare("UPDATE companies SET status = 'active', updated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), company.id)
    .run();
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'company.restored',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId')
  });
  const row = await c.env.DB
    .prepare('SELECT * FROM companies WHERE id = ?')
    .bind(company.id)
    .first<CompanyRow>();
  return ok(c, row);
});

/* ══════════════════════════════════════════════════════════════
   AGGREGATED OVERVIEW (powers the Companies detail screen)
   ══════════════════════════════════════════════════════════════ */

companies.get('/:id/overview', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));

  const shareholders = (
    await c.env.DB
      .prepare("SELECT * FROM company_shareholders WHERE company_id = ? AND status = 'active' ORDER BY created_at ASC")
      .bind(company.id)
      .all<ShareholderRow>()
  ).results;

  const directors = (
    await c.env.DB
      .prepare("SELECT * FROM company_directors WHERE company_id = ? AND status = 'active' ORDER BY created_at ASC")
      .bind(company.id)
      .all<DirectorRow>()
  ).results;

  const documents = (
    await c.env.DB
      .prepare('SELECT * FROM company_documents WHERE company_id = ? ORDER BY created_at DESC LIMIT 12')
      .bind(company.id)
      .all()
  ).results;

  const generated = (
    await c.env.DB
      .prepare(
        `SELECT d.id, d.title, d.status, d.doc_number, d.created_at, d.updated_at,
                t.title_json AS template_title_json
           FROM generated_documents d
           LEFT JOIN document_templates t ON t.id = d.template_id
          WHERE d.company_id = ? ORDER BY d.created_at DESC LIMIT 12`
      )
      .bind(company.id)
      .all<{
        id: string;
        title: string;
        status: string;
        doc_number: string | null;
        created_at: string;
        updated_at: string | null;
        template_title_json: string | null;
      }>()
  ).results.map((g) => ({
    id: g.id,
    title: g.title,
    status: g.status,
    doc_number: g.doc_number,
    created_at: g.created_at,
    updated_at: g.updated_at,
    template: g.template_title_json ? parseJson<{ en: string; ne: string }>(g.template_title_json, { en: '', ne: '' }) : null
  }));

  const taskRows = (
    await c.env.DB
      .prepare(
        "SELECT id, title, title_ne, category, due_date, status, reminder_days_before, note, source, completed_at, created_at FROM compliance_tasks WHERE company_id = ? ORDER BY due_date ASC"
      )
      .bind(company.id)
      .all<{
        id: string;
        title: string;
        title_ne: string | null;
        category: string;
        due_date: string;
        status: string;
        reminder_days_before: number;
        note: string | null;
        source: string;
        completed_at: string | null;
        created_at: string;
      }>()
  ).results;
  const compliance = taskRows.map((t) => {
    const days = daysUntil(t.due_date);
    const state =
      t.status === 'done' ? 'done' : t.status === 'skipped' ? 'skipped' : days < 0 ? 'overdue' : days <= t.reminder_days_before ? 'due_soon' : 'upcoming';
    return { ...t, days_left: days, state };
  });
  const pending = compliance.filter((t) => t.state === 'overdue' || t.state === 'due_soon' || t.state === 'upcoming');
  const overdue = compliance.filter((t) => t.state === 'overdue').length;
  const dueSoon = compliance.filter((t) => t.state === 'due_soon').length;

  const processes = (
    await c.env.DB
      .prepare(
        `SELECT id, title, process_type, status, current_milestone_no, deadline, created_at, updated_at
           FROM government_processes
          WHERE company_id = ? AND status NOT IN ('cancelled','completed')
          ORDER BY updated_at DESC`
      )
      .bind(company.id)
      .all<{
        id: string;
        title: string;
        process_type: string;
        status: string;
        current_milestone_no: number;
        deadline: string | null;
        created_at: string;
        updated_at: string | null;
      }>()
  ).results;

  const milestonesByProcess = new Map<string, { id: string; milestone_no: number; title: string; title_ne: string | null; status: string; due_date: string | null; completed_at: string | null }[]>();
  if (processes.length > 0) {
    const msRows = (
      await c.env.DB
        .prepare(
          `SELECT id, process_id, milestone_no, title, title_ne, status, due_date, completed_at
             FROM process_milestones WHERE process_id IN (${processes.map(() => '?').join(',')})
            ORDER BY milestone_no ASC`
        )
        .bind(...processes.map((p2) => p2.id))
        .all<{ id: string; process_id: string; milestone_no: number; title: string; title_ne: string | null; status: string; due_date: string | null; completed_at: string | null }>()
    ).results;
    for (const m of msRows) {
      const list = milestonesByProcess.get(m.process_id) ?? [];
      list.push(m);
      milestonesByProcess.set(m.process_id, list);
    }
  }

  const processesWithProgress = processes.map((p2) => {
    const ms = milestonesByProcess.get(p2.id) ?? [];
    return {
      ...p2,
      milestones: ms,
      progress: { done: ms.filter((m) => m.status === 'done').length, total: ms.length }
    };
  });

  const stuck = processesWithProgress.filter((p2) => p2.status === 'on_hold' || p2.status === 'correction_required').length;
  const { health, risk } = healthScore({ overdue, dueSoon, stuckProcesses: stuck });

  return ok(c, {
    company,
    counts: {
      shareholders: shareholders.length,
      directors: directors.length,
      documents: documents.length,
      generated_documents: generated.length,
      processes: processesWithProgress.length
    },
    shareholders,
    directors,
    documents,
    generated_documents: generated,
    compliance: {
      summary: { total: compliance.length, done: compliance.filter((t) => t.state === 'done').length, overdue, due_soon: dueSoon, pending: pending.length },
      tasks: compliance
    },
    processes: processesWithProgress,
    primary_process: processesWithProgress[0] ?? null,
    health,
    risk
  });
});

/* ══════════════════════════════════════════════════════════════
   SHAREHOLDERS — add / list / edit / soft-remove / transfer /
   history (ownership changes are recorded, never overwritten)
   ══════════════════════════════════════════════════════════════ */

const shareholderSchema = z.object({
  full_name: z.string().min(1).max(200),
  citizenship_no: z.string().max(50).optional(),
  address: z.string().max(300).optional(),
  share_percent: z.number().min(0).max(100).optional(),
  share_type: z.string().max(50).optional(),
  is_nominee: z.boolean().optional(),
  num_shares: z.number().int().min(0).optional(),
  share_value: z.number().min(0).optional(),
  share_certificate_ref: z.string().max(100).optional()
});

companies.post('/:id/shareholders', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, shareholderSchema);
  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO company_shareholders
         (id, company_id, full_name, citizenship_no, address, share_percent, share_type, is_nominee,
          num_shares, share_value, share_certificate_ref, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'active',?,?)`
    )
    .bind(
      id,
      company.id,
      body.full_name.trim(),
      body.citizenship_no ?? null,
      body.address ?? null,
      body.share_percent ?? null,
      body.share_type ?? null,
      body.is_nominee ? 1 : 0,
      body.num_shares ?? null,
      body.share_value ?? null,
      body.share_certificate_ref ?? null,
      now,
      now
    )
    .run();

  await shareholderHistory(c.env.DB, {
    companyId: company.id,
    shareholderId: id,
    eventType: 'added',
    fullName: body.full_name.trim(),
    numShares: body.num_shares ?? null,
    sharePercent: body.share_percent ?? null,
    shareValue: body.share_value ?? null,
    certificateRef: body.share_certificate_ref ?? null,
    recordedBy: user.id
  });
  await recomputeSharePercents(c.env.DB, company.id);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'shareholder.added',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { shareholder_id: id, full_name: body.full_name }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_shareholders WHERE id = ?')
    .bind(id)
    .first<ShareholderRow>();
  return ok(c, row, null, 201);
});

companies.get('/:id/shareholders', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const includeRemoved = c.req.query('all') === '1';
  const rows = (
    await c.env.DB
      .prepare(
        includeRemoved
          ? 'SELECT * FROM company_shareholders WHERE company_id = ? ORDER BY created_at ASC'
          : "SELECT * FROM company_shareholders WHERE company_id = ? AND status = 'active' ORDER BY created_at ASC"
      )
      .bind(company.id)
      .all<ShareholderRow>()
  ).results;
  return ok(c, rows);
});

companies.patch('/:id/shareholders/:sid', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const sid = c.req.param('sid');
  const body = await parseJsonBody(c, shareholderSchema.partial());
  const target = await c.env.DB
    .prepare("SELECT * FROM company_shareholders WHERE id = ? AND company_id = ? AND status = 'active'")
    .bind(sid, company.id)
    .first<ShareholderRow>();
  if (!target) throw new AppError('NOT_FOUND', 'Active shareholder not found');

  const sets: string[] = [];
  const params: unknown[] = [];
  const changed: string[] = [];
  const fields: Array<[string, unknown]> = [
    ['full_name', body.full_name?.trim()],
    ['citizenship_no', body.citizenship_no],
    ['address', body.address],
    ['share_percent', body.share_percent],
    ['share_type', body.share_type],
    ['is_nominee', body.is_nominee === undefined ? undefined : body.is_nominee ? 1 : 0],
    ['num_shares', body.num_shares],
    ['share_value', body.share_value],
    ['share_certificate_ref', body.share_certificate_ref]
  ];
  for (const [column, value] of fields) {
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(value);
      changed.push(column);
    }
  }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), sid);

  await c.env.DB
    .prepare(`UPDATE company_shareholders SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...params)
    .run();

  const updated = await c.env.DB
    .prepare('SELECT * FROM company_shareholders WHERE id = ?')
    .bind(sid)
    .first<ShareholderRow>();

  /* Record an 'updated' history row whenever share-relevant data changed. */
  const shareRelevant = ['num_shares', 'share_percent', 'share_value', 'share_certificate_ref', 'full_name'];
  if (changed.some((f) => shareRelevant.includes(f)) && updated) {
    await shareholderHistory(c.env.DB, {
      companyId: company.id,
      shareholderId: sid,
      eventType: 'updated',
      fullName: updated.full_name,
      numShares: updated.num_shares,
      sharePercent: updated.share_percent,
      shareValue: updated.share_value,
      certificateRef: updated.share_certificate_ref,
      note: `Updated: ${changed.join(', ')}`,
      recordedBy: user.id
    });
  }
  await recomputeSharePercents(c.env.DB, company.id);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'shareholder.updated',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { shareholder_id: sid, changed }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_shareholders WHERE id = ?')
    .bind(sid)
    .first<ShareholderRow>();
  return ok(c, row);
});

/** DELETE = soft remove; the shareholder + full history are preserved. */
companies.delete('/:id/shareholders/:sid', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const sid = c.req.param('sid');
  const reason = (c.req.query('reason') ?? '').slice(0, 300) || null;
  const target = await c.env.DB
    .prepare("SELECT * FROM company_shareholders WHERE id = ? AND company_id = ? AND status = 'active'")
    .bind(sid, company.id)
    .first<ShareholderRow>();
  if (!target) throw new AppError('NOT_FOUND', 'Active shareholder not found');

  const now = new Date().toISOString();
  await c.env.DB
    .prepare("UPDATE company_shareholders SET status = 'removed', removed_at = ?, removed_reason = ?, updated_at = ? WHERE id = ?")
    .bind(now, reason, now, sid)
    .run();
  await shareholderHistory(c.env.DB, {
    companyId: company.id,
    shareholderId: sid,
    eventType: 'removed',
    fullName: target.full_name,
    numShares: target.num_shares,
    sharePercent: target.share_percent,
    note: reason,
    recordedBy: user.id
  });
  await recomputeSharePercents(c.env.DB, company.id);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'shareholder.removed',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { shareholder_id: sid, full_name: target.full_name }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_shareholders WHERE id = ?')
    .bind(sid)
    .first<ShareholderRow>();
  return ok(c, row);
});

/** Share transfer: source → target (found or created by name). History is
    written on BOTH sides; share counts are adjusted; percentages recomputed. */
const transferSchema = z.object({
  to_name: z.string().min(1).max(200),
  to_citizenship_no: z.string().max(50).optional(),
  to_address: z.string().max(300).optional(),
  num_shares: z.number().int().min(1),
  share_value: z.number().min(0).optional(),
  share_certificate_ref: z.string().max(100).optional(),
  effective_date: z.string().max(30).optional(),
  note: z.string().max(500).optional()
});

companies.post('/:id/shareholders/:sid/transfer', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const sid = c.req.param('sid');
  const body = await parseJsonBody(c, transferSchema);

  const source = await c.env.DB
    .prepare("SELECT * FROM company_shareholders WHERE id = ? AND company_id = ? AND status = 'active'")
    .bind(sid, company.id)
    .first<ShareholderRow>();
  if (!source) throw new AppError('NOT_FOUND', 'Active source shareholder not found');
  if (source.num_shares === null) {
    throw new AppError('VALIDATION_ERROR', 'The source shareholder has no share count recorded — update share details first');
  }
  if (body.num_shares > source.num_shares) {
    throw new AppError('VALIDATION_ERROR', `Cannot transfer ${body.num_shares} shares — ${source.full_name} holds only ${source.num_shares}`);
  }

  /* Find an active shareholder with the same name, or create one. */
  const toName = body.to_name.trim();
  let target = await c.env.DB
    .prepare(
      "SELECT * FROM company_shareholders WHERE company_id = ? AND status = 'active' AND LOWER(TRIM(full_name)) = LOWER(TRIM(?))"
    )
    .bind(company.id, toName)
    .first<ShareholderRow>();
  const now = new Date().toISOString();
  if (!target) {
    const tid = uuid();
    await c.env.DB
      .prepare(
        `INSERT INTO company_shareholders
           (id, company_id, full_name, citizenship_no, address, num_shares, share_value, share_certificate_ref, status, created_at, updated_at)
         VALUES (?,?,?,?,?,0,?,?,'active',?,?)`
      )
      .bind(tid, company.id, toName, body.to_citizenship_no ?? null, body.to_address ?? null, body.share_value ?? null, body.share_certificate_ref ?? null, now, now)
      .run();
    target = await c.env.DB
      .prepare('SELECT * FROM company_shareholders WHERE id = ?')
      .bind(tid)
      .first<ShareholderRow>();
  }
  if (!target) throw new AppError('INTERNAL_ERROR', 'Could not create the receiving shareholder');
  if (target.id === source.id) {
    throw new AppError('VALIDATION_ERROR', 'Source and receiving shareholder are the same person');
  }

  const sourceRemaining = (source.num_shares ?? 0) - body.num_shares;
  await c.env.DB
    .prepare('UPDATE company_shareholders SET num_shares = ?, updated_at = ? WHERE id = ?')
    .bind(sourceRemaining, now, source.id)
    .run();
  await c.env.DB
    .prepare('UPDATE company_shareholders SET num_shares = COALESCE(num_shares, 0) + ?, share_value = COALESCE(?, share_value), share_certificate_ref = COALESCE(?, share_certificate_ref), citizenship_no = COALESCE(?, citizenship_no), address = COALESCE(?, address), updated_at = ? WHERE id = ?')
    .bind(
      body.num_shares,
      body.share_value ?? null,
      body.share_certificate_ref ?? null,
      body.to_citizenship_no ?? null,
      body.to_address ?? null,
      now,
      target.id
    )
    .run();

  await shareholderHistory(c.env.DB, {
    companyId: company.id,
    shareholderId: source.id,
    eventType: 'transferred_out',
    fullName: source.full_name,
    counterparty: toName,
    numShares: body.num_shares,
    shareValue: body.share_value ?? null,
    certificateRef: body.share_certificate_ref ?? null,
    note: body.note ?? null,
    effectiveDate: body.effective_date ?? null,
    recordedBy: user.id
  });
  await shareholderHistory(c.env.DB, {
    companyId: company.id,
    shareholderId: target.id,
    eventType: 'transferred_in',
    fullName: toName,
    counterparty: source.full_name,
    numShares: body.num_shares,
    shareValue: body.share_value ?? null,
    certificateRef: body.share_certificate_ref ?? null,
    note: body.note ?? null,
    effectiveDate: body.effective_date ?? null,
    recordedBy: user.id
  });
  await recomputeSharePercents(c.env.DB, company.id);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'shareholder.transferred',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { from: source.full_name, to: toName, num_shares: body.num_shares }
  });

  const shareholders = (
    await c.env.DB
      .prepare("SELECT * FROM company_shareholders WHERE company_id = ? AND status = 'active' ORDER BY created_at ASC")
      .bind(company.id)
      .all<ShareholderRow>()
  ).results;
  return ok(c, { transferred: body.num_shares, from: source.full_name, to: toName, shareholders });
});

companies.get('/:id/shareholders/history', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT sh.*, u.full_name AS recorded_by_name
           FROM shareholder_history sh
           LEFT JOIN users u ON u.id = sh.recorded_by
          WHERE sh.company_id = ? ORDER BY sh.created_at DESC LIMIT 200`
      )
      .bind(company.id)
      .all()
  ).results;
  return ok(c, rows);
});

/* ══════════════════════════════════════════════════════════════
   DIRECTORS — add / list / edit / soft-remove / history
   ══════════════════════════════════════════════════════════════ */

const directorSchema = z.object({
  full_name: z.string().min(1).max(200),
  citizenship_no: z.string().max(50).optional(),
  position: z.string().max(100).optional(),
  appointment_date: z.string().max(30).optional(),
  resignation_date: z.string().max(30).optional(),
  removal_date: z.string().max(30).optional(),
  removal_reason: z.string().max(300).optional(),
  address: z.string().max(300).optional(),
  email: z.string().max(200).optional(),
  phone: z.string().max(30).optional()
});

companies.post('/:id/directors', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, directorSchema);
  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO company_directors
         (id, company_id, full_name, citizenship_no, position, appointment_date, resignation_date,
          removal_date, removal_reason, address, email, phone, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?)`
    )
    .bind(
      id,
      company.id,
      body.full_name.trim(),
      body.citizenship_no ?? null,
      body.position ?? null,
      body.appointment_date ?? null,
      body.resignation_date ?? null,
      body.removal_date ?? null,
      body.removal_reason ?? null,
      body.address ?? null,
      body.email ?? null,
      body.phone ?? null,
      now,
      now
    )
    .run();

  await directorHistory(c.env.DB, {
    companyId: company.id,
    directorId: id,
    eventType: 'appointed',
    fullName: body.full_name.trim(),
    position: body.position ?? null,
    effectiveDate: body.appointment_date ?? null,
    recordedBy: user.id
  });
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'director.appointed',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { director_id: id, full_name: body.full_name, position: body.position ?? null }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_directors WHERE id = ?')
    .bind(id)
    .first<DirectorRow>();
  return ok(c, row, null, 201);
});

companies.get('/:id/directors', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const includeRemoved = c.req.query('all') === '1';
  const rows = (
    await c.env.DB
      .prepare(
        includeRemoved
          ? 'SELECT * FROM company_directors WHERE company_id = ? ORDER BY created_at ASC'
          : "SELECT * FROM company_directors WHERE company_id = ? AND status = 'active' ORDER BY created_at ASC"
      )
      .bind(company.id)
      .all<DirectorRow>()
  ).results;
  return ok(c, rows);
});

companies.patch('/:id/directors/:did', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const did = c.req.param('did');
  const body = await parseJsonBody(c, directorSchema.partial());
  const target = await c.env.DB
    .prepare("SELECT * FROM company_directors WHERE id = ? AND company_id = ? AND status = 'active'")
    .bind(did, company.id)
    .first<DirectorRow>();
  if (!target) throw new AppError('NOT_FOUND', 'Active director not found');

  const sets: string[] = [];
  const params: unknown[] = [];
  const changed: string[] = [];
  const fields: Array<[string, unknown]> = [
    ['full_name', body.full_name?.trim()],
    ['citizenship_no', body.citizenship_no],
    ['position', body.position],
    ['appointment_date', body.appointment_date],
    ['resignation_date', body.resignation_date],
    ['removal_date', body.removal_date],
    ['removal_reason', body.removal_reason],
    ['address', body.address],
    ['email', body.email],
    ['phone', body.phone]
  ];
  for (const [column, value] of fields) {
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(value);
      changed.push(column);
    }
  }
  if (sets.length === 0) throw new AppError('VALIDATION_ERROR', 'Nothing to update');
  sets.push('updated_at = ?');
  params.push(new Date().toISOString(), did);

  await c.env.DB
    .prepare(`UPDATE company_directors SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...params)
    .run();

  /* Resignation date newly set → history event 'resigned'. */
  if (body.resignation_date && body.resignation_date !== target.resignation_date) {
    await directorHistory(c.env.DB, {
      companyId: company.id,
      directorId: did,
      eventType: 'resigned',
      fullName: target.full_name,
      position: target.position,
      effectiveDate: body.resignation_date,
      recordedBy: user.id
    });
  } else {
    await directorHistory(c.env.DB, {
      companyId: company.id,
      directorId: did,
      eventType: 'updated',
      fullName: body.full_name?.trim() ?? target.full_name,
      position: body.position ?? target.position,
      note: `Updated: ${changed.join(', ')}`,
      recordedBy: user.id
    });
  }
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'director.updated',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { director_id: did, changed }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_directors WHERE id = ?')
    .bind(did)
    .first<DirectorRow>();
  return ok(c, row);
});

/** DELETE = soft remove with removal date + reason; history preserved. */
companies.delete('/:id/directors/:did', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const did = c.req.param('did');
  const removalDate = (c.req.query('removal_date') ?? '').slice(0, 30) || new Date().toISOString().slice(0, 10);
  const reason = (c.req.query('reason') ?? '').slice(0, 300) || null;
  const target = await c.env.DB
    .prepare("SELECT * FROM company_directors WHERE id = ? AND company_id = ? AND status = 'active'")
    .bind(did, company.id)
    .first<DirectorRow>();
  if (!target) throw new AppError('NOT_FOUND', 'Active director not found');

  const now = new Date().toISOString();
  await c.env.DB
    .prepare("UPDATE company_directors SET status = 'removed', removed_at = ?, removal_date = ?, removal_reason = ?, updated_at = ? WHERE id = ?")
    .bind(now, removalDate, reason, now, did)
    .run();
  await directorHistory(c.env.DB, {
    companyId: company.id,
    directorId: did,
    eventType: 'removed',
    fullName: target.full_name,
    position: target.position,
    note: reason,
    effectiveDate: removalDate,
    recordedBy: user.id
  });
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'director.removed',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { director_id: did, full_name: target.full_name }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_directors WHERE id = ?')
    .bind(did)
    .first<DirectorRow>();
  return ok(c, row);
});

companies.get('/:id/directors/history', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT dh.*, u.full_name AS recorded_by_name
           FROM director_history dh
           LEFT JOIN users u ON u.id = dh.recorded_by
          WHERE dh.company_id = ? ORDER BY dh.created_at DESC LIMIT 200`
      )
      .bind(company.id)
      .all()
  ).results;
  return ok(c, rows);
});

/* ══════════════════════════════════════════════════════════════
   DOCUMENT REPOSITORY (R2 uploads with typed categories)
   ══════════════════════════════════════════════════════════════ */

/** Download endpoint registered first so it wins over /:id routes. */
companies.get('/documents/:docId/download', async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const doc = await c.env.DB
    .prepare(
      `SELECT cd.*, co.owner_user_id
         FROM company_documents cd
         JOIN companies co ON co.id = cd.company_id
        WHERE cd.id = ?`
    )
    .bind(c.req.param('docId'))
    .first<{
      id: string;
      r2_key: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      owner_user_id: string;
    }>();
  if (!doc) throw new AppError('NOT_FOUND', 'Company document not found');
  if (doc.owner_user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this document');
  }
  return downloadFromBucket(c.env.BUCKET, doc.r2_key, doc.file_name, doc.mime_type, doc.size_bytes);
});

companies.post('/:id/documents', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');

  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) {
    throw new AppError('VALIDATION_ERROR', "Multipart field 'file' is required");
  }
  const rawType = typeof body['doc_type'] === 'string' && body['doc_type'].trim() !== '' ? body['doc_type'].trim() : 'other';
  const docType = (COMPANY_DOC_CATEGORIES as readonly string[]).includes(rawType) ? rawType : 'other';

  const { ext, mime } = validateUpload({ name: file.name, type: file.type, size: file.size });
  await verifyUploadContent(file, ext);
  const key = buildCompanyDocumentKey(company.id, file.name);
  await c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });

  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO company_documents
         (id, company_id, r2_key, file_name, mime_type, size_bytes, doc_type, uploaded_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    .bind(id, company.id, key, file.name, mime, file.size, docType, user.id, now)
    .run();

  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'company.document_uploaded',
    entityType: 'companies',
    entityId: company.id,
    requestId: c.get('requestId'),
    context: { document_id: id, doc_type: docType, file_name: file.name }
  });

  const row = await c.env.DB
    .prepare('SELECT * FROM company_documents WHERE id = ?')
    .bind(id)
    .first();
  return ok(c, row, null, 201);
});

companies.get('/:id/documents', async (c) => {
  const company = await loadCompany(c, c.req.param('id'));
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM company_documents WHERE company_id = ? ORDER BY created_at DESC')
      .bind(company.id)
      .all()
  ).results;
  return ok(c, rows);
});

export default companies;
