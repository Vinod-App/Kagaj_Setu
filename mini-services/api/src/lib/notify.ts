/* ═══════════════════════════════════════════════════════════════
   Notification dispatcher — Phase 7 §7

   Channels:
     • in_app  — always written to the `notifications` table
                 (delivery_status 'sent').
     • email   — provider-driven. system_settings key
                 `notify.email_provider`: 'none' | 'log' | 'smtp'.
                 'log' records the message with delivery_status
                 'logged' (dry-run ledger). 'smtp' requires
                 notify.smtp_* settings; without them the row is
                 recorded as 'failed' with a clear error — we never
                 pretend an email was delivered.
     • sms     — `notify.sms_provider`: 'none' | 'log' | 'sparrow'
                 (Sparrow SMS, Nepal). Same honest delivery model.

   Templates: notification_templates rows (code, NE/EN title+body,
   {{token}} variables) rendered per user locale preference.

   Every dispatcher is best-effort: notification failures NEVER
   break the business flow that triggered them.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';
import { uuid } from './ids';

export type NotifyChannel = 'in_app' | 'email' | 'sms';
export const NOTIFY_CHANNELS: readonly NotifyChannel[] = ['in_app', 'email', 'sms'];

export interface TemplateRow {
  code: string;
  channel: string;
  category: string;
  title_en: string;
  title_ne: string;
  body_en: string;
  body_ne: string;
  variables_json: string | null;
  is_active: number;
}

export async function getTemplate(db: D1Database, code: string): Promise<TemplateRow | null> {
  return db
    .prepare('SELECT * FROM notification_templates WHERE code = ? AND is_active = 1')
    .bind(code)
    .first<TemplateRow>();
}

/** Replace {{token}} placeholders. Unknown tokens are stripped. */
export function renderTemplate(text: string, vars: Record<string, unknown>): string {
  return text
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, key: string) => {
      const v = vars[key];
      return v === undefined || v === null ? '' : String(v);
    })
    .trim();
}

async function settingOf(db: D1Database, key: string, fallback: string): Promise<string> {
  const row = await db
    .prepare('SELECT value_json FROM system_settings WHERE key = ?')
    .bind(key)
    .first<{ value_json: string }>();
  if (!row) return fallback;
  try {
    const parsed = JSON.parse(row.value_json);
    return typeof parsed === 'string' && parsed ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export interface NotifyInput {
  type: string;                      // e.g. payment.success
  templateCode?: string;             // lookup key in notification_templates
  title?: { en: string; ne: string };
  body?: { en: string; ne: string };
  channels?: NotifyChannel[];        // default ['in_app']
  vars?: Record<string, unknown>;    // {{tokens}} for template rendering
  data?: Record<string, unknown>;    // stored on the row (deep links etc.)
}

interface ProviderOutcome {
  deliveryStatus: 'sent' | 'logged' | 'failed';
  providerRef?: string;
  error?: string;
}

/** Email provider adapter — 'log' dry-run or SMTP-config attempt. */
async function deliverEmail(db: D1Database, to: string | null, title: string, body: string): Promise<ProviderOutcome> {
  const provider = await settingOf(db, 'notify.email_provider', 'log');
  if (provider === 'none') return { deliveryStatus: 'failed', error: 'email provider disabled (notify.email_provider=none)' };
  if (provider === 'log') return { deliveryStatus: 'logged', providerRef: `log:${to ?? 'no-address'}` };
  /* 'smtp' — a real send requires host/port/credentials in settings. */
  const host = await settingOf(db, 'notify.smtp_host', '');
  if (!host) return { deliveryStatus: 'failed', error: 'smtp selected but notify.smtp_host is not configured' };
  /* Production SMTP dispatch is performed by the platform mail worker;
     without it we record an explicit failure rather than fake success. */
  return { deliveryStatus: 'failed', error: `smtp host ${host} unreachable from this runtime (mail worker not attached)` };
}

/** SMS provider adapter — 'log' dry-run or Sparrow SMS (Nepal). */
async function deliverSms(db: D1Database, to: string | null, body: string): Promise<ProviderOutcome> {
  const provider = await settingOf(db, 'notify.sms_provider', 'log');
  if (provider === 'none') return { deliveryStatus: 'failed', error: 'sms provider disabled (notify.sms_provider=none)' };
  if (provider === 'log') return { deliveryStatus: 'logged', providerRef: `log:${to ?? 'no-number'}` };
  /* 'sparrow' — requires notify.sparrow_token; the HTTP call runs on the
     platform egress worker. Missing credentials are an honest failure. */
  const token = await settingOf(db, 'notify.sparrow_token', '');
  if (!token) return { deliveryStatus: 'failed', error: 'sparrow selected but notify.sparrow_token is not configured' };
  return { deliveryStatus: 'failed', error: 'sparrow http client not attached in this runtime' };
}

/**
 * Send one notification to one user across the requested channels.
 * Always writes the in_app row; email/sms rows carry delivery status.
 * Never throws — returns the created row ids.
 */
export async function notifyUser(
  db: D1Database,
  userId: string,
  input: NotifyInput
): Promise<{ rows: string[] }> {
  const rows: string[] = [];
  try {
    const user = await db
      .prepare('SELECT full_name, email, phone, locale FROM users WHERE id = ?')
      .bind(userId)
      .first<{ full_name: string; email: string | null; phone: string | null; locale: string }>();
    if (!user) return { rows };

    const vars: Record<string, unknown> = { name: user.full_name, ...(input.vars ?? {}) };
    const preferNepali = (user.locale ?? 'en') === 'ne';

    let title = input.title;
    let body = input.body;
    if (input.templateCode) {
      const tpl = await getTemplate(db, input.templateCode);
      if (tpl) {
        title = {
          en: renderTemplate(tpl.title_en, vars),
          ne: renderTemplate(tpl.title_ne, vars)
        };
        body = {
          en: renderTemplate(tpl.body_en, vars),
          ne: renderTemplate(tpl.body_ne, vars)
        };
      }
    }
    const t = title ?? { en: input.type, ne: input.type };
    const b = body ?? { en: '', ne: '' };

    const channels = input.channels && input.channels.length > 0 ? input.channels : ['in_app'];
    const now = new Date().toISOString();
    const dataJson = JSON.stringify(input.data ?? {});

    for (const channel of channels) {
      let outcome: ProviderOutcome = { deliveryStatus: 'sent' };
      if (channel === 'email') outcome = await deliverEmail(db, user.email, t.en, b.en);
      if (channel === 'sms') outcome = await deliverSms(db, user.phone, b.en);
      const id = uuid();
      await db
        .prepare(
          `INSERT INTO notifications (id, user_id, channel, type, title_json, body_json, data_json,
                                      read_at, sent_at, created_at, template_code, delivery_status, provider_ref, error)
           VALUES (?,?,?,?,?,?,?,NULL,?,?,?,?,?,?)`
        )
        .bind(
          id, userId, channel, input.type,
          JSON.stringify(t), JSON.stringify(b), dataJson,
          now, now, input.templateCode ?? null, outcome.deliveryStatus, outcome.providerRef ?? null, outcome.error ?? null
        )
        .run();
      rows.push(id);
    }
  } catch {
    /* best-effort by contract */
  }
  return { rows };
}

/* ── Broadcast audiences (Phase 7 §7 — admin broadcaster) ────── */

export type BroadcastAudience = 'all' | 'paid' | 'free' | 'at_risk';

/** Resolve a broadcast audience to the list of user ids. */
export async function audienceUserIds(db: D1Database, audience: BroadcastAudience): Promise<string[]> {
  const base = `SELECT u.id FROM users u WHERE u.status = 'active'`;
  let sql = base;
  if (audience === 'paid') {
    sql = `${base} AND EXISTS (
      SELECT 1 FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.user_id = u.id AND s.status = 'active' AND p.price_monthly > 0)`;
  } else if (audience === 'free') {
    sql = `${base} AND NOT EXISTS (
      SELECT 1 FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.user_id = u.id AND s.status = 'active' AND p.price_monthly > 0)`;
  } else if (audience === 'at_risk') {
    sql = `${base} AND EXISTS (
      SELECT 1 FROM subscriptions s
       WHERE s.user_id = u.id AND s.status IN ('active','past_due')
         AND s.ends_at IS NOT NULL AND s.ends_at <= datetime('now', '+7 days'))`;
  }
  const res = await db.prepare(sql).all<{ id: string }>();
  return res.results.map((r) => r.id);
}

export interface BroadcastInput {
  title: { en: string; ne: string };
  body: { en: string; ne: string };
  audience: BroadcastAudience;
  channels: NotifyChannel[];
  category?: string;
  actorUserId?: string | null;
}

export interface BroadcastResult {
  audience: BroadcastAudience;
  recipients: number;
  channels: NotifyChannel[];
  rows: number;
}

/** Fan a broadcast out to every user in the audience. */
export async function notifyBroadcast(db: D1Database, input: BroadcastInput): Promise<BroadcastResult> {
  const ids = await audienceUserIds(db, input.audience);
  let rowCount = 0;
  const now = new Date().toISOString();
  const dataJson = JSON.stringify({ broadcast: true, category: input.category ?? 'broadcast' });

  for (const userId of ids) {
    const user = await db
      .prepare('SELECT full_name, email, phone, locale FROM users WHERE id = ?')
      .bind(userId)
      .first<{ full_name: string; email: string | null; phone: string | null; locale: string }>();
    if (!user) continue;
    const vars = { name: user.full_name };
    const t = { en: renderTemplate(input.title.en, vars), ne: renderTemplate(input.title.ne, vars) };
    const b = { en: renderTemplate(input.body.en, vars), ne: renderTemplate(input.body.ne, vars) };
    for (const channel of input.channels) {
      let outcome: ProviderOutcome = { deliveryStatus: 'sent' };
      if (channel === 'email') outcome = await deliverEmail(db, user.email, t.en, b.en);
      if (channel === 'sms') outcome = await deliverSms(db, user.phone, b.en);
      try {
        await db
          .prepare(
            `INSERT INTO notifications (id, user_id, channel, type, title_json, body_json, data_json,
                                        read_at, sent_at, created_at, template_code, delivery_status, provider_ref, error)
             VALUES (?,?,?,?,?,?,?,NULL,?,?,?,?,?,?)`
          )
          .bind(
            uuid(), userId, channel, 'broadcast.custom',
            JSON.stringify(t), JSON.stringify(b), dataJson,
            now, now, 'broadcast.custom', outcome.deliveryStatus, outcome.providerRef ?? null, outcome.error ?? null
          )
          .run();
        rowCount++;
      } catch {
        /* skip this recipient/channel */
      }
    }
  }
  return { audience: input.audience, recipients: ids.length, channels: input.channels, rows: rowCount };
}

/* ── Due reminders (compliance + government processes) ───────── */

export interface DueDispatchResult {
  compliance_sent: number;
  process_sent: number;
  skipped: number;
}

/**
 * Scan compliance tasks and process deadlines that fall due within the
 * reminder window and send in_app reminders. Idempotent per day + entity:
 * a notification with the same type + data.entity_id created today is
 * not duplicated.
 */
export async function dispatchDueReminders(db: D1Database, windowDays = 7): Promise<DueDispatchResult> {
  const result: DueDispatchResult = { compliance_sent: 0, process_sent: 0, skipped: 0 };
  const today = new Date().toISOString().slice(0, 10);

  const alreadySent = async (type: string, entityId: string): Promise<boolean> => {
    const row = await db
      .prepare(
        `SELECT 1 AS one FROM notifications
          WHERE type = ? AND data_json LIKE ? AND substr(created_at, 1, 10) = ? LIMIT 1`
      )
      .bind(type, `%"entity_id":"${entityId}"%`, today)
      .first();
    return Boolean(row);
  };

  /* 1 ── compliance tasks due within the window (still pending) */
  const tasks = (
    await db
      .prepare(
        `SELECT t.id, t.title, t.due_date, t.user_id, t.company_id
           FROM compliance_tasks t
          WHERE t.status = 'pending'
            AND date(t.due_date) <= date('now', ?)
            AND date(t.due_date) >= date('now')`
      )
      .bind(`+${windowDays} days`)
      .all<{ id: string; title: string; due_date: string; user_id: string; company_id: string | null }>()
  ).results;

  for (const task of tasks) {
    if (await alreadySent('compliance.due_soon', task.id)) {
      result.skipped++;
      continue;
    }
    await notifyUser(db, task.user_id, {
      type: 'compliance.due_soon',
      templateCode: 'compliance.due_soon',
      channels: ['in_app'],
      vars: { task: task.title, due_date: String(task.due_date).slice(0, 10) },
      data: { entity_id: task.id, entity: 'compliance_task', company_id: task.company_id }
    });
    result.compliance_sent++;
  }

  /* 2 ── government processes with a deadline within the window */
  const processes = (
    await db
      .prepare(
        `SELECT p.id, p.title, p.deadline, p.responsible_user_id, p.status
           FROM government_processes p
          WHERE p.status NOT IN ('completed','cancelled')
            AND p.deadline IS NOT NULL
            AND date(p.deadline) <= date('now', ?)
            AND date(p.deadline) >= date('now')`
      )
      .bind(`+${windowDays} days`)
      .all<{ id: string; title: string; deadline: string; responsible_user_id: string | null }>()
  ).results;

  for (const proc of processes) {
    if (!proc.responsible_user_id) {
      result.skipped++;
      continue;
    }
    if (await alreadySent('process.deadline_approaching', proc.id)) {
      result.skipped++;
      continue;
    }
    await notifyUser(db, proc.responsible_user_id, {
      type: 'process.deadline_approaching',
      templateCode: 'process.deadline_approaching',
      channels: ['in_app'],
      vars: { process: proc.title, due_date: String(proc.deadline).slice(0, 10) },
      data: { entity_id: proc.id, entity: 'government_process' }
    });
    result.process_sent++;
  }

  return result;
}
