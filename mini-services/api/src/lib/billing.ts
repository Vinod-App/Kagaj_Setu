/* ═══════════════════════════════════════════════════════════════
   lib/billing.ts — Phase 6 billing core.

   Server-side single source of truth for:
     • plan limits / unlimited resolution
     • billing-period arithmetic (daily/weekly/monthly/yearly +
       admin-defined duration_days)
     • coupon + discount validation and price computation
     • subscription lifecycle helpers (lazy expiry, grace period)
     • service entitlement checks (free / paid / subscription_
       included / pay_per_document) with usage-window accounting
     • package credits (pricing_items of kind 'package')
     • settlement: invoice → receipt → subscription activation /
       renewal / plan change, coupon redemption counting
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database, Env } from '../types';
import { AppError } from './errors';
import { parseJson } from './validation';
import { uuid } from './ids';
import { notifyUser } from './notify';

/* ── Plan limits ─────────────────────────────────────────────── */

export interface PlanLimits {
  advanced_monthly: number; /* -1 unlimited */
  advanced_daily: number;
  free_daily: number;
  seats: number;
  clients: number;
  pdf_daily: number;
  docx: 0 | 1;
  /* ── Three-plan model (Free / Daily / Monthly) ─────────────
     total_daily  > 0 → combined FREE + PAID documents allowed
                    per Nepal calendar day (Daily subscription:
                    5 documents per active subscription day).
     total_period  > 0 → combined documents allowed per active
                    subscription period, counted from starts_at
                    (Monthly subscription: 150 per 30 days).
     When either key is present, the unified check inside
     checkServiceEntitlement governs the whole subscription and
     the legacy per-type windows no longer apply. */
  total_daily: number;
  total_period: number;
  /* 1 = documents generated under this plan carry the eKagajSetu
     watermark / logo mark (Free plan). Admin-controlled. */
  watermark: number;
}

export const DEFAULT_FREE_LIMITS: PlanLimits = {
  advanced_monthly: 0,
  advanced_daily: 0,
  free_daily: 1,
  seats: 1,
  clients: 3,
  pdf_daily: 1,
  docx: 0,
  total_daily: 0,
  total_period: 0,
  watermark: 0
};

export interface PlanRow {
  id: string;
  slug: string;
  name_json: string;
  tagline_json: string | null;
  badge_json: string | null;
  price_daily: number;
  price_weekly: number;
  price_monthly: number;
  price_yearly: number;
  quota_json: string | null;
  features_json: string;
  excluded_json: string;
  highlight: number;
  sort_order: number;
  is_active: number;
  duration_days: number | null;
  unlimited_usage: number;
  limits_json: string | null;
  renewal_grace_days: number;
  auto_renew_default: number;
  trial_days: number;
}

export function planLimits(plan: PlanRow): { limits: PlanLimits; unlimited: boolean } {
  const raw = plan.limits_json ? parseJson<Partial<PlanLimits>>(plan.limits_json, {}) : {};
  const limits: PlanLimits = { ...DEFAULT_FREE_LIMITS, ...raw };
  const unlimited = plan.unlimited_usage === 1;
  if (unlimited) {
    limits.advanced_monthly = -1;
    limits.advanced_daily = -1;
    limits.free_daily = -1;
    limits.seats = -1;
    limits.clients = -1;
    limits.pdf_daily = -1;
  }
  return { limits, unlimited };
}

/* ── Public quota / validity copy derived from live limits ───────
   Admin edits change limits_json + duration_days; quota_json is
   kept in sync separately. Everything shown to users (public
   pricing cards, comparison table, billing cards) is derived from
   these helpers so a quota or validity edit is visible immediately. */
const NE_DIGITS_API = '०१२३४५६७८९';
export function toNepaliDigitsApi(value: number | string): string {
  return String(value).replace(/\d/g, (d) => NE_DIGITS_API[Number(d)]);
}

export interface EffectivePlanQuota {
  quota: Record<string, string>;
  count: number | null;
  unlimited: boolean;
  perDay: boolean;
}

export function effectivePlanQuota(
  plan: Pick<PlanRow, 'slug' | 'duration_days' | 'limits_json' | 'unlimited_usage' | 'quota_json'>,
  limitsArg?: PlanLimits,
  unlimitedArg?: boolean
): EffectivePlanQuota {
  const resolved = limitsArg
    ? { limits: limitsArg, unlimited: unlimitedArg ?? plan.unlimited_usage === 1 }
    : planLimits(plan as PlanRow);
  const { limits, unlimited } = resolved;
  const existing = plan.quota_json ? parseJson<Record<string, string>>(plan.quota_json, {}) : {};
  const docWord = (n: number) => `${n} ${n === 1 ? 'document' : 'documents'}`;

  if (unlimited) {
    const text = 'Unlimited documents';
    return {
      quota: { ...existing, daily: 'Unlimited documents / day', monthly: `${text} / period` },
      count: -1,
      unlimited: true,
      perDay: plan.slug !== 'monthly'
    };
  }

  if (plan.slug === 'free') {
    const n = limits.free_daily;
    if (n < 0) return { quota: { ...existing, daily: 'Unlimited documents / day', monthly: 'Unlimited documents / day' }, count: -1, unlimited: true, perDay: true };
    if (n > 0) {
      const text = `${docWord(n)} / day`;
      return { quota: { ...existing, daily: text, monthly: text }, count: n, unlimited: false, perDay: true };
    }
  }

  if (plan.slug === 'daily') {
    const n = limits.total_daily && limits.total_daily !== 0 ? limits.total_daily : limits.free_daily;
    if (n < 0) return { quota: { ...existing, daily: 'Unlimited documents / day', monthly: 'Unlimited documents / day' }, count: -1, unlimited: true, perDay: true };
    if (n > 0) {
      const text = `${docWord(n)} / day`;
      return { quota: { ...existing, daily: text, monthly: text }, count: n, unlimited: false, perDay: true };
    }
  }

  if (plan.slug === 'monthly') {
    const n = limits.total_period;
    if (n < 0) return { quota: { ...existing, monthly: 'Unlimited documents / period' }, count: -1, unlimited: true, perDay: false };
    if (n > 0) {
      const days = plan.duration_days && plan.duration_days > 0 ? plan.duration_days : 30;
      const text = `${docWord(n)} / ${days} days`;
      return { quota: { ...existing, monthly: text }, count: n, unlimited: false, perDay: false };
    }
  }

  return { quota: existing, count: null, unlimited: false, perDay: false };
}

/** Refresh the seeded quota-mention feature lines so the public card
 *  bullet list matches the live quota (only known seeded phrasings are
 *  rewritten; admin-authored custom features pass through untouched). */
export function applyQuotaToPlanFeatures<T extends { en: string; ne: string }>(
  features: T[],
  info: EffectivePlanQuota,
  slug: string
): T[] {
  if (info.count === null || info.count < 0) return features;
  const n = info.count;
  return features.map((f) => {
    let { en, ne } = f;
    if (slug === 'daily') {
      en = en.replace(/^\d+\s+documents per active subscription day/i, `${n} documents per active subscription day`);
      ne = ne.replace(/(सक्रिय सदस्यताको प्रत्येक दिन\s+)[०-९\d]+(\s+कागजात)/, `$1${toNepaliDigitsApi(n)}$2`);
    }
    if (slug === 'monthly') {
      en = en.replace(/^\d+\s+documents per subscription period/i, `${n} documents per subscription period`);
      ne = ne.replace(/(प्रत्येक सदस्यता अवधिमा\s+)[०-९\d]+(\s+कागजात)/, `$1${toNepaliDigitsApi(n)}$2`);
    }
    if (slug === 'free') {
      en = en.replace(/^one free document generation per day/i, `${n === 1 ? 'One' : n} free document${n === 1 ? '' : 's'} generation per day`);
    }
    return { ...f, en, ne };
  });
}

export function applyValidityToBadge<T extends { en: string; ne: string } | null>(
  badge: T,
  slug: string,
  durationDays: number | null
): T {
  if (!badge || slug !== 'daily' || !durationDays || durationDays < 1) return badge;
  const en = badge.en.replace(/^\d+\s+day pass$/i, `${durationDays} day pass`);
  const ne = badge.ne.replace(/^[०-९\d]+\s*दिनको पास$/, `${toNepaliDigitsApi(durationDays)} दिनको पास`);
  return { ...badge, en, ne };
}

export function priceForPeriod(plan: PlanRow, period: string): number {
  switch (period) {
    case 'daily': return plan.price_daily;
    case 'weekly': return plan.price_weekly;
    case 'monthly': return plan.price_monthly;
    case 'yearly': return plan.price_yearly;
    default: return 0;
  }
}

export function addPeriod(start: Date, period: string, durationDays?: number | null): Date {
  if (durationDays && durationDays > 0) {
    return new Date(start.getTime() + durationDays * 86_400_000);
  }
  const end = new Date(start);
  switch (period) {
    case 'daily': end.setDate(end.getDate() + 1); break;
    case 'weekly': end.setDate(end.getDate() + 7); break;
    case 'monthly': end.setMonth(end.getMonth() + 1); break;
    case 'yearly': end.setFullYear(end.getFullYear() + 1); break;
  }
  return end;
}

/* ── Usage windows ───────────────────────────────────────────── */

/* Nepal runs on a fixed UTC+05:45 offset (no DST) — every daily
   quota window and period key below is anchored to the Nepal
   calendar day (Asia/Kathmandu), not the server's local clock. */
export const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60_000;

/** UTC instant of the Nepal midnight that starts `now`'s day. */
export function nepalDayStart(now: Date = new Date()): Date {
  const nepalNowMs = now.getTime() + NEPAL_OFFSET_MS;
  const nepalMidnightMs = Math.floor(nepalNowMs / 86_400_000) * 86_400_000;
  return new Date(nepalMidnightMs - NEPAL_OFFSET_MS);
}

export function windowStart(now: Date, window: 'daily' | 'weekly' | 'monthly'): { from: string; to: string } {
  const to = new Date(now.getTime() + 86_400_000);
  let from: Date;
  if (window === 'daily') {
    /* Nepal calendar day boundary (resets at 00:00 Asia/Kathmandu) */
    from = nepalDayStart(now);
  } else if (window === 'weekly') {
    from = new Date(now);
    const day = (from.getDay() + 6) % 7; /* Monday = 0 */
    from.setDate(from.getDate() - day);
    from.setHours(0, 0, 0, 0);
  } else {
    from = new Date(now);
    from.setDate(1);
    from.setHours(0, 0, 0, 0);
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

export function periodKey(date: Date): string {
  /* Nepal calendar day (YYYY-MM-DD in Asia/Kathmandu) */
  return new Date(date.getTime() + NEPAL_OFFSET_MS).toISOString().slice(0, 10);
}

/* ── Generation-slot reservations (Phase 2) ────────────────────
   Quota is consumed ONLY after a successful final generation, yet
   concurrent requests must not both slip past the quota check. A
   generation reserves its slot (usage_type 'document_reserved'),
   the reservation is confirmed into 'document_generated' on success
   and released on failure. Counting treats FRESH reservations as
   used; stale ones (crashed renders) stop counting after
   RESERVATION_TTL_MS so they can never permanently strand quota. */
export const RESERVATION_TTL_MS = 10 * 60_000;

/** ISO instant when a quota window resets for the user's display. */
export function nepalNextMidnight(now: Date = new Date()): Date {
  return new Date(nepalDayStart(now).getTime() + 86_400_000);
}

function usageCountSql(whereExtra: string): string {
  /* generated rows count forever; fresh reservations count too */
  return `SELECT COUNT(*) AS n FROM usage_records
            WHERE ${whereExtra}
              AND (
                usage_type = 'document_generated'
                OR (usage_type = 'document_reserved' AND created_at >= ?)
              )`;
}

export async function countUsage(
  db: D1Database,
  userId: string,
  documentType: 'free' | 'advanced',
  window: 'daily' | 'weekly' | 'monthly'
): Promise<number> {
  const { from, to } = windowStart(new Date(), window);
  const row = await db
    .prepare(
      usageCountSql('user_id = ? AND document_type = ? AND created_at >= ? AND created_at < ?')
    )
    .bind(
      userId,
      documentType,
      from,
      to,
      new Date(Date.now() - RESERVATION_TTL_MS).toISOString()
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/* ── Combined counters (three-plan model) ─────────────────────
   The Daily / Monthly plans share ONE quota across every service
   card, free and paid alike — these count both document types. */

/** All documents (free + advanced) generated inside a window. */
export async function countUsageAll(
  db: D1Database,
  userId: string,
  window: 'daily' | 'weekly' | 'monthly'
): Promise<number> {
  const { from, to } = windowStart(new Date(), window);
  const row = await db
    .prepare(usageCountSql('user_id = ? AND created_at >= ? AND created_at < ?'))
    .bind(
      userId,
      from,
      to,
      new Date(Date.now() - RESERVATION_TTL_MS).toISOString()
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** All documents generated since a given instant — the anchor
 *  for subscription-period quotas (Daily 5 / Monthly 150 per
 *  purchased period). */
export async function countUsageSince(db: D1Database, userId: string, sinceIso: string): Promise<number> {
  const row = await db
    .prepare(usageCountSql('user_id = ? AND created_at >= ? AND created_at < ?'))
    .bind(
      userId,
      sinceIso,
      new Date(Date.now() + 86_400_000).toISOString(),
      new Date(Date.now() - RESERVATION_TTL_MS).toISOString()
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Quota-window anchor of a subscription: quota_anchor_at when set,
 *  else starts_at. */
export function quotaAnchorOf(subscription: SubscriptionRow): string {
  return subscription.quota_anchor_at ?? subscription.starts_at;
}

/* ── Reservation lifecycle (generation slots) ────────────────── */

/** Reservations older than this sweep horizon are dead renders —
 *  removed opportunistically so the ledger never grows unbounded.
 *  Deliberately far beyond RESERVATION_TTL_MS so a slow-but-alive
 *  render can never have its slot swept mid-flight. */
const RESERVATION_SWEEP_MS = 6 * 3_600_000;

/** Reserve a generation slot BEFORE rendering. Returns the row id,
 *  or null when the ATOMIC quota guard rejected the reservation —
 *  a concurrent request consumed the last slot in the window between
 *  the entitlement check and this insert (TOCTOU-proof).
 *
 *  When `guard` is provided (quota windows: free 1/day, Daily 5,
 *  Monthly 150), the quota re-check runs INSIDE the same SQL
 *  statement as the INSERT — under SQLite's serialized writes the
 *  count and the insert cannot interleave, so a burst of N parallel
 *  generations on N distinct drafts can never exceed the limit. */
export async function reserveGenerationSlot(
  db: D1Database,
  input: {
    userId: string;
    serviceId: string | null;
    documentId: string | null;
    documentType: 'free' | 'advanced';
    guard?: {
      fromIso: string;
      toIso: string;
      limit: number;
      documentType: 'free' | 'advanced' | null;
    } | null;
  }
): Promise<string | null> {
  const nowIso = new Date().toISOString();

  /* Opportunistic sweep of dead reservations (crashed renders) for
   * this user — keeps the ledger bounded (best-effort). */
  await db
    .prepare(
      `DELETE FROM usage_records
        WHERE user_id = ? AND usage_type = 'document_reserved' AND created_at < ?`
    )
    .bind(input.userId, new Date(Date.now() - RESERVATION_SWEEP_MS).toISOString())
    .run()
    .catch(() => undefined);

  const id = uuid();
  if (input.guard) {
    const typeFilter = input.guard.documentType ? 'AND document_type = ?' : '';
    const res = await db
      .prepare(
        `INSERT INTO usage_records
           (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
         SELECT ?, ?, ?, ?, 'document_reserved', 1, 1, ?, ?, ?
          WHERE (
            SELECT COUNT(*) FROM usage_records
             WHERE user_id = ? ${typeFilter}
               AND created_at >= ? AND created_at < ?
               AND (usage_type = 'document_generated'
                    OR (usage_type = 'document_reserved' AND created_at >= ?))
          ) < ?`
      )
      .bind(
        /* SELECT list */
        id,
        input.userId,
        input.serviceId,
        input.documentId,
        periodKey(new Date()),
        input.documentType,
        nowIso,
        /* guard subquery */
        input.userId,
        ...(input.guard.documentType ? [input.guard.documentType] : []),
        input.guard.fromIso,
        input.guard.toIso,
        new Date(Date.now() - RESERVATION_TTL_MS).toISOString(),
        input.guard.limit
      )
      .run();
    if ((res.meta?.changes ?? 0) === 0) return null; /* window full */
    return id;
  }

  await db
    .prepare(
      `INSERT INTO usage_records
         (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
       VALUES (?,?,?,?, 'document_reserved', 1, 1, ?, ?, ?)`
    )
    .bind(id, input.userId, input.serviceId, input.documentId, periodKey(new Date()), input.documentType, nowIso)
    .run();
  return id;
}

/** Successful final generation — the reservation becomes the
 *  permanent, one-per-document 'document_generated' ledger row. */
export async function confirmGenerationReservation(db: D1Database, reservationId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE usage_records SET usage_type = 'document_generated'
        WHERE id = ? AND usage_type = 'document_reserved'`
    )
    .bind(reservationId)
    .run();
}

/** Failed attempt — never consumes quota. */
export async function releaseGenerationReservation(db: D1Database, reservationId: string): Promise<void> {
  await db
    .prepare(`DELETE FROM usage_records WHERE id = ? AND usage_type = 'document_reserved'`)
    .bind(reservationId)
    .run();
}

/** Has this document already been generated (permanent row), or is a
 *  generation in flight right now (fresh reservation)? Both mean the
 *  quota / payment gate must not run again for it. */
export async function hasGenerationRecord(db: D1Database, documentId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS one FROM usage_records
        WHERE document_id = ?
          AND (usage_type = 'document_generated'
               OR (usage_type = 'document_reserved' AND created_at >= ?))
        LIMIT 1`
    )
    .bind(documentId, new Date(Date.now() - RESERVATION_TTL_MS).toISOString())
    .first<{ one: number }>();
  return Boolean(row);
}

/** Non-generation usage rows (package credits / debits, misc metering).
 *  Generation quota accounting ALWAYS goes through the reservation
 *  lifecycle above so it is consumed once per document, on success
 *  only — never call this with usageType 'document_generated'. */
export async function recordUsage(
  db: D1Database,
  input: {
    userId: string;
    serviceId: string | null;
    documentId: string | null;
    documentType: 'free' | 'advanced';
    charged: number;
    usageType?: string;
    quantity?: number;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO usage_records
         (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      input.userId,
      input.serviceId,
      input.documentId,
      input.usageType ?? 'document_generated',
      input.quantity ?? 1,
      input.charged ? 0 : 1,
      periodKey(new Date()),
      input.documentType,
      new Date().toISOString()
    )
    .run();
}

/* ── Package credits ─────────────────────────────────────────── */

export async function packageCreditsRemaining(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(quantity), 0) FROM usage_records
           WHERE user_id = ? AND usage_type = 'package_credit') AS granted,
         (SELECT COALESCE(SUM(quantity), 0) FROM usage_records
           WHERE user_id = ? AND usage_type = 'package_debit') AS used`
    )
    .bind(userId, userId)
    .first<{ granted: number; used: number }>();
  return (row?.granted ?? 0) - (row?.used ?? 0);
}

/* ── Subscription helpers ────────────────────────────────────── */

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  billing_period: string;
  starts_at: string;
  ends_at: string | null;
  auto_renew: number;
  coupon_code: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string | null;
  /* Phase 2 — instant the CURRENT quota window opened (starts_at on
     activation; the new period base on renewal / plan change). The
     Daily (5) and Monthly (150) quotas count per purchased period
     from this anchor, never per calendar day. */
  quota_anchor_at: string | null;
}

/** Lazily expire subscriptions past ends_at + grace period. */
export async function expireStaleSubscriptions(db: D1Database, userId: string): Promise<void> {
  const now = new Date().toISOString();
  const rows = (
    await db
      .prepare(
        `SELECT s.id, s.ends_at, p.renewal_grace_days
           FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
          WHERE s.user_id = ? AND s.status = 'active' AND s.ends_at IS NOT NULL`
      )
      .bind(userId)
      .all<{ id: string; ends_at: string; renewal_grace_days: number }>()
  ).results;
  for (const row of rows) {
    const graceEnd = new Date(new Date(row.ends_at).getTime() + (row.renewal_grace_days ?? 0) * 86_400_000);
    if (graceEnd.getTime() < Date.now()) {
      await db.batch([
        db
          .prepare(`UPDATE subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`)
          .bind(now, row.id),
        db
          .prepare(
            `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, note, created_at)
             VALUES (?,?,?,?,?,?)`
          )
          .bind(uuid(), row.id, userId, 'expired', 'Quota window ended (grace period elapsed)', now)
      ]);
    }
  }
}

/** Active subscription (honours grace period: still 'active' rows whose
 *  ends_at passed but grace remains are returned with effective=false). */
export async function getActiveSubscription(
  db: D1Database,
  userId: string
): Promise<{ subscription: SubscriptionRow | null; plan: PlanRow | null; withinGrace: boolean }> {
  await expireStaleSubscriptions(db, userId);
  const subscription = await db
    .prepare(
      `SELECT * FROM subscriptions
        WHERE user_id = ? AND status = 'active'
        ORDER BY created_at DESC LIMIT 1`
    )
    .bind(userId)
    .first<SubscriptionRow>();
  if (!subscription) return { subscription: null, plan: await freePlanFallback(db), withinGrace: false };
  const plan = await db
    .prepare('SELECT * FROM subscription_plans WHERE id = ?')
    .bind(subscription.plan_id)
    .first<PlanRow>();
  let withinGrace = true;
  if (subscription.ends_at) {
    withinGrace = new Date(subscription.ends_at).getTime() >= Date.now();
  }
  return { subscription, plan, withinGrace };
}

/* ── Free-plan fallback ────────────────────────────────────────
   Everyone without an active paid subscription still lives on
   the DB-configured Free plan — so the admin-controlled Free
   daily quota and watermark apply to every visitor, subscribed
   or not. Returned ONLY as `plan`; `subscription` stays null so
   subscription-gated services keep requiring a real purchase. */
export async function freePlanFallback(db: D1Database): Promise<PlanRow | null> {
  return (
    await db
      .prepare(`SELECT * FROM subscription_plans WHERE slug = 'free' AND is_active = 1 LIMIT 1`)
      .first<PlanRow>()
  ) ?? null;
}

/* ── Service entitlement ─────────────────────────────────────── */

export interface ServicePricingRow {
  id: string;
  slug: string;
  is_free: number;
  price_npr: number;
  pricing_type: 'free' | 'paid' | 'subscription_included' | 'pay_per_document';
  unlimited_free: number;
}

export interface EntitlementResult {
  allowed: boolean;
  requiresPayment: boolean;
  documentType: 'free' | 'advanced';
  priceNpr: number;
  reason: string;
  reasonCode:
    | 'ok'
    | 'ok_unlimited_free'
    | 'ok_package_credit'
    | 'ok_quota'
    | 'payment_required'
    | 'subscribe_required'
    | 'quota_exceeded'
    | 'free_limit_reached';
  subscription: SubscriptionRow | null;
  plan: PlanRow | null;
  limits: PlanLimits | null;
  /* True when this generation must carry the eKagajSetu watermark /
   * logo mark (Free-plan documents; admin-controlled per plan). */
  watermark: boolean;
  /* Quota window the generation slot reservation must re-check
   * ATOMICALLY (inside the same SQL statement that inserts the
   * reservation) so concurrent requests can never race past the
   * quota check. null = no quota window applies (unlimited / paid
   * per document — no guard needed). */
  quotaWindow?: {
    fromIso: string; /* window start (inclusive) */
    toIso: string; /* window end (exclusive) */
    limit: number; /* max documents inside the window */
    documentType: 'free' | 'advanced' | null; /* null = combined count */
  } | null;
}

/**
 * The single billing decision used by document generation:
 *
 *   THREE-PLAN MODEL (limits.total_daily / total_period set):
 *     Daily / Monthly subscriptions share ONE combined quota across
 *     every free + paid service card, enforced per Nepal calendar
 *     day and per active subscription period respectively.
 *
 *   Legacy model otherwise:
 *     free + unlimited_free      → always allowed
 *     free + limited             → plan free_daily window
 *     subscription_included     → active subscription + quota (never billed)
 *     paid                       → subscription quota first, package credit
 *                                 second, per-document price last
 *     pay_per_document           → package credit or per-document price
 *                                 (never quota-covered)
 */
export async function checkServiceEntitlement(
  db: D1Database,
  userId: string,
  service: ServicePricingRow
): Promise<EntitlementResult> {
  let { subscription, plan } = await getActiveSubscription(db, userId);
  const { limits } = plan ? planLimits(plan) : { limits: DEFAULT_FREE_LIMITS };
  /* Expired beyond its grace window? No paid-subscription benefits —
   * the user falls back to the Free plan rules below. */
  if (subscription && subscription.ends_at && new Date(subscription.ends_at).getTime() <= Date.now()) {
    subscription = null;
  }
  const base = {
    subscription,
    plan,
    limits
  };
  const onFreeTier = !subscription;

  /* ── Unified three-plan quota (Daily / Monthly) ─────────────
     One combined quota across ALL service cards — free, paid and
     pay-per-document alike. An active, verified subscriber never pays
     a separate service-card fee (§6): the card's fee only applies to
     visitors WITHOUT an active subscription. The quota is counted per
     PURCHASED PERIOD from the subscription's quota anchor — Daily
     (total_daily, e.g. 5) and Monthly (total_period, e.g. 150). */
  const unified =
    subscription && plan && (limits.total_daily > 0 || limits.total_period > 0);
  if (unified && subscription && plan) {
    const periodLimit = limits.total_period > 0 ? limits.total_period : limits.total_daily;
    const anchor = quotaAnchorOf(subscription);
    const usedPeriod = await countUsageSince(db, userId, anchor);
    if (usedPeriod >= periodLimit) {
      const until = subscription.ends_at
        ? new Date(subscription.ends_at).toISOString().slice(0, 10)
        : 'the period end';
      return {
        ...base,
        allowed: false,
        requiresPayment: false,
        documentType: 'advanced',
        priceNpr: 0,
        reason:
          limits.total_period > 0
            ? `Subscription quota exhausted — ${periodLimit} documents per subscription period. Renew or upgrade to keep generating; previously generated documents remain yours to re-download.`
            : `Daily quota reached — ${periodLimit} documents per active subscription period (resets ${until} on renewal). Renew or upgrade to keep generating; previously generated documents remain yours to re-download.`,
        reasonCode: 'quota_exceeded',
        watermark: false,
        quotaWindow: { fromIso: anchor, toIso: new Date(Date.now() + 366 * 86_400_000).toISOString(), limit: periodLimit, documentType: null }
      };
    }
    return {
      ...base,
      allowed: true,
      requiresPayment: false,
      documentType: 'advanced',
      priceNpr: 0,
      watermark: false,
      reason: 'Included in your subscription quota',
      reasonCode: 'ok_quota',
      quotaWindow: { fromIso: anchor, toIso: new Date(Date.now() + 366 * 86_400_000).toISOString(), limit: periodLimit, documentType: null }
    };
  }

  const wm = onFreeTier && limits.watermark === 1;

  /* Free services */
  if (service.pricing_type === 'free' || service.is_free === 1) {
    if (service.unlimited_free === 1) {
      return { ...base, allowed: true, requiresPayment: false, documentType: 'free', priceNpr: 0, reason: 'Free service — unlimited generation', reasonCode: 'ok_unlimited_free', watermark: wm };
    }
    if (limits.free_daily === -1) {
      return { ...base, allowed: true, requiresPayment: false, documentType: 'free', priceNpr: 0, reason: 'Free service — unlimited on this plan', reasonCode: 'ok_unlimited_free', watermark: wm };
    }
    const usedToday = await countUsage(db, userId, 'free', 'daily');
    if (usedToday < limits.free_daily) {
      return {
        ...base,
        allowed: true,
        requiresPayment: false,
        documentType: 'free',
        priceNpr: 0,
        reason: 'Free service within daily limit',
        reasonCode: 'ok',
        watermark: wm,
        quotaWindow: {
          fromIso: nepalDayStart(new Date()).toISOString(),
          toIso: nepalNextMidnight(new Date()).toISOString(),
          limit: limits.free_daily,
          documentType: 'free'
        }
      };
    }
    return {
      ...base,
      allowed: false,
      requiresPayment: false,
      documentType: 'free',
      priceNpr: 0,
      reason: `Today's free document is already used (${limits.free_daily} document per day on the Free plan) — the next free document unlocks after midnight (Nepal time), or subscribe to keep generating. Already-generated documents can still be re-downloaded free.`,
      reasonCode: 'free_limit_reached',
      watermark: false
    };
  }

  /* Subscription-included services: never billed, need a subscription. */
  if (service.pricing_type === 'subscription_included') {
    if (!subscription || !plan) {
      return {
        ...base,
        allowed: false,
        requiresPayment: false,
        documentType: 'advanced',
        priceNpr: 0,
        reason: 'This service is included with an active subscription — subscribe to use it',
        reasonCode: 'subscribe_required',
        watermark: false
      };
    }
    if (plan.unlimited_usage === 1 || limits.advanced_daily === -1) {
      return { ...base, allowed: true, requiresPayment: false, documentType: 'advanced', priceNpr: 0, reason: 'Included in your subscription (unlimited)', reasonCode: 'ok_quota', watermark: false };
    }
    const usedDaily = await countUsage(db, userId, 'advanced', 'daily');
    if (limits.advanced_daily > 0 && usedDaily >= limits.advanced_daily) {
      return { ...base, allowed: false, requiresPayment: false, documentType: 'advanced', priceNpr: 0, reason: `Daily advanced-document limit reached (${limits.advanced_daily}/day)`, reasonCode: 'quota_exceeded', watermark: false };
    }
    const usedMonthly = await countUsage(db, userId, 'advanced', 'monthly');
    if (usedMonthly >= limits.advanced_monthly) {
      return { ...base, allowed: false, requiresPayment: false, documentType: 'advanced', priceNpr: 0, reason: `Monthly quota exhausted (${limits.advanced_monthly} advanced documents) — upgrade your plan`, reasonCode: 'quota_exceeded', watermark: false };
    }
    return { ...base, allowed: true, requiresPayment: false, documentType: 'advanced', priceNpr: 0, reason: 'Included in your subscription quota', reasonCode: 'ok_quota', watermark: false };
  }

  /* paid / pay_per_document: price = active pricing-item override, else service price.
     An ACTIVE subscription covers these cards inside its quota (no
     separate service-card fee — §6); without one, the one-time
     document fee applies (§5). */
  const priceRow = await db
    .prepare(
      `SELECT price_npr FROM pricing_items
        WHERE service_id = ? AND kind = 'document' AND is_active = 1
        ORDER BY updated_at DESC LIMIT 1`
    )
    .bind(service.id)
    .first<{ price_npr: number }>();
  const priceNpr = priceRow?.price_npr ?? service.price_npr;

  /* Subscription quota covers 'paid' and 'pay_per_document' services. */
  if ((service.pricing_type === 'paid' || service.pricing_type === 'pay_per_document') && subscription && plan) {
    if (plan.unlimited_usage === 1 || limits.advanced_daily === -1) {
      return { ...base, allowed: true, requiresPayment: false, documentType: 'advanced', priceNpr, reason: 'Covered by your subscription (unlimited)', reasonCode: 'ok_quota', watermark: false };
    }
    const usedDaily = await countUsage(db, userId, 'advanced', 'daily');
    if (limits.advanced_daily > 0 && usedDaily >= limits.advanced_daily) {
      return { ...base, allowed: false, requiresPayment: true, documentType: 'advanced', priceNpr, reason: `Daily quota reached — pay per document (Rs ${priceNpr}) or upgrade`, reasonCode: 'payment_required', watermark: false };
    }
    const usedMonthly = await countUsage(db, userId, 'advanced', 'monthly');
    if (usedMonthly < limits.advanced_monthly) {
      return { ...base, allowed: true, requiresPayment: false, documentType: 'advanced', priceNpr, reason: 'Covered by your subscription quota', reasonCode: 'ok_quota', watermark: false };
    }
    /* monthly quota exhausted → fall through to payment */
  }

  /* Package credits can settle any priced document. */
  const credits = await packageCreditsRemaining(db, userId);
  if (credits > 0) {
    return { ...base, allowed: true, requiresPayment: false, documentType: 'advanced', priceNpr, reason: `Covered by package credits (${credits} remaining)`, reasonCode: 'ok_package_credit', watermark: false };
  }

  return {
    ...base,
    allowed: false,
    requiresPayment: true,
    documentType: 'advanced',
    priceNpr,
    reason: `Payment required — Rs ${priceNpr} per document`,
    reasonCode: 'payment_required',
    watermark: false
  };
}

/* ── Coupons & discounts ─────────────────────────────────────── */

export interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'fixed';
  value: number;
  max_redemptions: number | null;
  redeemed_count: number;
  per_user_limit: number;
  min_amount_npr: number;
  applies_json: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: number;
}

export interface DiscountRow {
  id: string;
  name: string;
  type: 'percent' | 'fixed';
  value: number;
  scope: 'all' | 'plan' | 'service';
  target_slug: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: number;
}

export interface PriceBreakdown {
  subtotalNpr: number;
  couponDiscountNpr: number;
  ruleDiscountNpr: number;
  discountNpr: number;
  taxNpr: number;
  totalNpr: number;
  coupon: CouponRow | null;
  discountNames: string[];
}

/** Validate a coupon against amount + plan; throws AppError on invalid. */
export async function validateCoupon(
  db: D1Database,
  userId: string,
  code: string,
  amountNpr: number,
  planSlug: string | null
): Promise<CouponRow> {
  const coupon = await db
    .prepare('SELECT * FROM coupons WHERE code = ? COLLATE NOCASE')
    .bind(code.trim())
    .first<CouponRow>();
  if (!coupon) throw new AppError('NOT_FOUND', `Coupon '${code}' not found`);
  if (!coupon.is_active) throw new AppError('CONFLICT', `Coupon '${code}' is inactive`);
  const now = new Date();
  if (coupon.starts_at && new Date(coupon.starts_at) > now) {
    throw new AppError('CONFLICT', `Coupon '${code}' is not active yet`);
  }
  if (coupon.ends_at && new Date(coupon.ends_at) < now) {
    throw new AppError('CONFLICT', `Coupon '${code}' has expired`);
  }
  if (coupon.max_redemptions !== null && coupon.redeemed_count >= coupon.max_redemptions) {
    throw new AppError('CONFLICT', `Coupon '${code}' redemption limit reached`);
  }
  if (amountNpr < coupon.min_amount_npr) {
    throw new AppError('CONFLICT', `Coupon '${code}' requires a minimum amount of Rs ${coupon.min_amount_npr}`);
  }
  const applies = parseJson<string[]>(coupon.applies_json, []);
  if (applies.length > 0 && planSlug && !applies.includes(planSlug)) {
    throw new AppError('CONFLICT', `Coupon '${code}' does not apply to plan '${planSlug}'`);
  }
  if (coupon.per_user_limit > 0) {
    const used = await db
      .prepare('SELECT COUNT(*) AS n FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?')
      .bind(coupon.id, userId)
      .first<{ n: number }>();
    if ((used?.n ?? 0) >= coupon.per_user_limit) {
      throw new AppError('CONFLICT', `You have already used coupon '${code}'`);
    }
  }
  return coupon;
}

export function couponDiscount(coupon: CouponRow, amountNpr: number): number {
  const discount =
    coupon.discount_type === 'percent'
      ? Math.floor((amountNpr * Math.min(coupon.value, 100)) / 100)
      : coupon.value;
  return Math.min(discount, amountNpr);
}

/** Active rule-based discounts for a scope. */
export async function activeDiscounts(
  db: D1Database,
  scope: 'all' | 'plan' | 'service',
  targetSlug: string | null
): Promise<DiscountRow[]> {
  const nowIso = new Date().toISOString();
  const rows = (
    await db
      .prepare(
        `SELECT * FROM discounts
          WHERE is_active = 1 AND scope = ?
            AND (starts_at IS NULL OR starts_at <= ?)
            AND (ends_at IS NULL OR ends_at >= ?)
            AND (scope != 'plan' AND scope != 'service' OR target_slug = ?)`
      )
      .bind(scope, nowIso, nowIso, targetSlug)
      .all<DiscountRow>()
  ).results;
  return rows;
}

/** Full price computation: subtotal → coupon → rule discounts → VAT-inclusive total. */
export async function computePrice(
  db: D1Database,
  userId: string,
  input: { amountNpr: number; planSlug?: string | null; couponCode?: string | null; serviceSlug?: string | null }
): Promise<PriceBreakdown> {
  const subtotal = Math.max(0, Math.floor(input.amountNpr));
  let couponDiscountNpr = 0;
  let coupon: CouponRow | null = null;

  if (input.couponCode) {
    coupon = await validateCoupon(db, userId, input.couponCode, subtotal, input.planSlug ?? null);
    couponDiscountNpr = couponDiscount(coupon, subtotal);
  }

  const discounts = [
    ...(input.planSlug ? await activeDiscounts(db, 'plan', input.planSlug) : []),
    ...(input.serviceSlug ? await activeDiscounts(db, 'service', input.serviceSlug) : []),
    ...(await activeDiscounts(db, 'all', null))
  ];
  const seen = new Set<string>();
  let ruleDiscountNpr = 0;
  const discountNames: string[] = [];
  for (const d of discounts) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    const remaining = subtotal - couponDiscountNpr - ruleDiscountNpr;
    if (remaining <= 0) break;
    const value = d.type === 'percent' ? Math.floor((remaining * Math.min(d.value, 100)) / 100) : d.value;
    const applied = Math.min(value, remaining);
    ruleDiscountNpr += applied;
    discountNames.push(d.name);
  }

  const discountNpr = couponDiscountNpr + ruleDiscountNpr;
  const total = Math.max(0, subtotal - discountNpr);
  return {
    subtotalNpr: subtotal,
    couponDiscountNpr,
    ruleDiscountNpr,
    discountNpr,
    taxNpr: 0 /* VAT-inclusive pricing — tax reported at 0, line items carry the gross amount */,
    totalNpr: total,
    coupon,
    discountNames
  };
}

/* ── Invoices / receipts ─────────────────────────────────────── */

export interface InvoiceRow {
  id: string;
  user_id: string;
  subscription_id: string | null;
  invoice_no: string;
  kind: 'subscription' | 'renewal' | 'upgrade' | 'downgrade' | 'document' | 'package';
  description_json: string | null;
  line_items_json: string;
  subtotal_npr: number;
  discount_npr: number;
  coupon_code: string | null;
  tax_npr: number;
  total_npr: number;
  status: 'unpaid' | 'paid' | 'void' | 'overdue' | 'refunded';
  receipt_no: string | null;
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  refunded_npr: number;
  created_at: string;
  updated_at: string | null;
}

export interface LineItem {
  label: string;
  label_ne?: string;
  amount_npr: number;
  kind?: 'plan' | 'discount' | 'credit' | 'document' | 'package';
  meta?: Record<string, unknown>;
}

export async function nextReceiptNo(db: D1Database, date = new Date()): Promise<string> {
  const prefix = `RCP-${date.toISOString().slice(0, 10).replace(/-/g, '')}-`;
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM invoices WHERE receipt_no LIKE ?`)
    .bind(`${prefix}%`)
    .first<{ n: number }>();
  let sequence = (row?.n ?? 0) + 1;
  for (let attempt = 0; attempt < 200; attempt++, sequence++) {
    const candidate = `${prefix}${String(sequence).padStart(4, '0')}`;
    const exists = await db.prepare('SELECT 1 AS one FROM invoices WHERE receipt_no = ?').bind(candidate).first();
    if (!exists) return candidate;
  }
  return `${prefix}${uuid().slice(0, 4).toUpperCase()}`;
}

/* ── Settlement (called ONLY from verified gateway paths) ─────── */

export interface SettleResult {
  transaction: Record<string, unknown>;
  changed: boolean;
  invoice: InvoiceRow | null;
  subscription: SubscriptionRow | null;
}

/**
 * Idempotently settle a transaction. The caller MUST have verified the
 * payment through the gateway's official mechanism (server-side lookup
 * or validated signed callback) before calling this.
 *
 * Concurrency-safe: the transaction flip is a guarded UPDATE
 * (… AND status = 'pending'), so two racing settles can never both
 * apply downstream effects — the loser re-reads the row and either
 * returns the idempotent result (already success) or conflicts.
 * Crash-safe: if an earlier settle died half-way (transaction marked
 * 'success' but the invoice was never paid / subscription never
 * activated), a retry REPAIRS the missing downstream effects instead
 * of short-circuiting on "already settled".
 */
export async function settleTransaction(
  db: D1Database,
  txnId: string,
  verification: { ref: string; method: 'gateway_lookup' | 'gateway_signature' | 'sandbox_simulator' | 'manual'; raw: unknown }
): Promise<SettleResult> {
  const now = new Date().toISOString();
  const txn = await db
    .prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(txnId)
    .first<{ id: string; status: string; invoice_id: string | null; user_id: string; amount_npr: number; gateway: string }>();
  if (!txn) throw new AppError('NOT_FOUND', `Transaction '${txnId}' not found`);

  if (txn.status === 'success') {
    /* Duplicate settlement — but REPAIR a partial settlement first:
     * an earlier settle that crashed between flipping the transaction
     * and paying the invoice / activating the subscription must be
     * completed, never silently skipped. Effects are marked applied
     * by their subscription_events row (invoice_id-keyed). */
    const invoice = txn.invoice_id
      ? ((await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(txn.invoice_id).first<InvoiceRow>()) ?? null)
      : null;
    if (invoice) {
      const effectsApplied =
        invoice.kind === 'package' || !invoice.subscription_id
          ? true /* credit/document invoices carry no subscription effect marker */
          : Boolean(
              await db
                .prepare('SELECT 1 AS one FROM subscription_events WHERE invoice_id = ? LIMIT 1')
                .bind(invoice.id)
                .first<{ one: number }>()
            );
      if (invoice.status !== 'paid' || !effectsApplied) {
        const repairedInvoice = await completeInvoiceSettlement(db, txn, invoice);
        const subscription = repairedInvoice?.subscription_id
          ? ((await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(repairedInvoice.subscription_id).first<SubscriptionRow>()) ?? null)
          : null;
        return {
          transaction: (await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(txnId).first()) as Record<string, unknown>,
          changed: false,
          invoice: repairedInvoice,
          subscription,
          repaired: true
        } as SettleResult & { repaired: boolean };
      }
    }
    const subscription = invoice?.subscription_id
      ? ((await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(invoice.subscription_id).first<SubscriptionRow>()) ?? null)
      : null;
    return {
      transaction: (await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(txnId).first()) as Record<string, unknown>,
      changed: false,
      invoice,
      subscription
    };
  }
  if (txn.status !== 'pending') {
    throw new AppError('CONFLICT', `Transaction is '${txn.status}' — only pending transactions can be settled`);
  }

  /* 1 ── transaction → success (GUARDED — only a pending row can flip;
   *     a concurrent settle loses the race and is treated idempotently
   *     below, never double-applying effects) */
  let flipped = true;
  try {
    const res = await db
      .prepare(
        `UPDATE transactions
            SET status = 'success', gateway_txn_ref = COALESCE(gateway_txn_ref, ?),
                verified_at = ?, verification_method = ?, raw_payload_json = ?, updated_at = ?
          WHERE id = ? AND status = 'pending'`
      )
      .bind(verification.ref, now, verification.method, JSON.stringify(verification.raw), now, txnId)
      .run();
    flipped = (res.meta?.changes ?? 1) > 0;
  } catch (e) {
    /* gateway_txn_ref is UNIQUE — settling two transactions with the
     * same reference is a data conflict, not a server error. */
    const msg = String((e as Error)?.message ?? e);
    if (msg.includes('UNIQUE') || msg.includes('gateway_txn_ref')) {
      throw new AppError('CONFLICT', 'This payment reference is already used by another settled transaction');
    }
    throw e;
  }
  if (!flipped) {
    /* Lost the race — re-read and respond idempotently. */
    const again = await db.prepare('SELECT status FROM transactions WHERE id = ?').bind(txnId).first<{ status: string }>();
    if (again?.status === 'success') return settleTransaction(db, txnId, verification);
    throw new AppError('CONFLICT', `Transaction is '${again?.status ?? 'unknown'}' — only pending transactions can be settled`);
  }

  /* 2 + 3 ── invoice → paid (+ receipt) and downstream effects */
  const invoice = await completeInvoiceSettlement(db, txn);

  /* Phase 7 — event-driven notifications (best-effort, never blocks settlement). */
  try {
    await notifyUser(db, txn.user_id, {
      type: 'payment.success',
      templateCode: 'payment.success',
      channels: ['in_app'],
      vars: {
        amount: (txn.amount_npr ?? 0).toLocaleString('en-IN'),
        receipt: invoice?.receipt_no ?? txn.id.slice(0, 8)
      },
      data: { transaction_id: txn.id, invoice_id: invoice?.id ?? null }
    });
    if (invoice?.kind === 'subscription' && invoice.subscription_id) {
      const sub = await db
        .prepare('SELECT s.user_id, s.ends_at, p.slug AS plan_slug FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.id = ?')
        .bind(invoice.subscription_id)
        .first<{ user_id: string; ends_at: string | null; plan_slug: string }>();
      if (sub) {
        await notifyUser(db, sub.user_id, {
          type: 'subscription.activated',
          templateCode: 'subscription.activated',
          channels: ['in_app'],
          vars: { plan: sub.plan_slug, end_date: String(sub.ends_at ?? '').slice(0, 10) },
          data: { subscription_id: invoice.subscription_id }
        });
      }
    }
    if (invoice?.kind === 'renewal' && invoice.subscription_id) {
      const sub = await db
        .prepare('SELECT s.user_id, s.ends_at, p.slug AS plan_slug FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.id = ?')
        .bind(invoice.subscription_id)
        .first<{ user_id: string; ends_at: string | null; plan_slug: string }>();
      if (sub) {
        await notifyUser(db, sub.user_id, {
          type: 'subscription.renewed',
          templateCode: 'subscription.renewed',
          channels: ['in_app'],
          vars: { plan: sub.plan_slug, end_date: String(sub.ends_at ?? '').slice(0, 10) },
          data: { subscription_id: invoice.subscription_id }
        });
      }
    }
  } catch {
    /* notifications must never break settlement */
  }

  return {
    transaction: (await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(txnId).first()) as Record<string, unknown>,
    changed: true,
    invoice,
    subscription: invoice?.subscription_id
      ? ((await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(invoice.subscription_id).first<SubscriptionRow>()) ?? null)
      : null
  };
}

/**
 * Settlement steps 2 + 3: mark the invoice paid (with a fresh receipt)
 * and apply the invoice-kind downstream effects — subscription
 * activation / renewal / plan change, package credits, coupon
 * redemption. Re-runnable: called both for fresh settlements and to
 * REPAIR a settlement that crashed half-way (idempotent by design —
 * each effect is either guarded or naturally idempotent). */
async function completeInvoiceSettlement(
  db: D1Database,
  txn: { id: string; invoice_id: string | null },
  existing?: InvoiceRow
): Promise<InvoiceRow | null> {
  if (!txn.invoice_id) return existing ?? null;
  let invoice = existing ?? ((await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(txn.invoice_id).first<InvoiceRow>()) ?? null);
  if (!invoice) return null;

  if (invoice.status !== 'paid') {
    const receiptNo = await nextReceiptNo(db);
    await db
      .prepare(`UPDATE invoices SET status = 'paid', paid_at = ?, receipt_no = ?, updated_at = ? WHERE id = ? AND status != 'paid'`)
      .bind(new Date().toISOString(), receiptNo, new Date().toISOString(), invoice.id)
      .run();
    invoice = (await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoice.id).first<InvoiceRow>()) ?? invoice;
  }

  /* Downstream effects are applied when the invoice has JUST been paid
   * (fresh settlement or repair). For an invoice that was already paid
   * AND processed (subscription active etc.) the guarded statements
   * below are harmless re-runs; the subscription branch re-bases the
   * period only while status = 'pending_payment'. */
  const lines = parseJson<LineItem[]>(invoice.line_items_json, []);
  const meta = (lines[0]?.meta ?? {}) as Record<string, unknown>;
  const now2 = new Date();

  if (invoice.kind === 'subscription' && invoice.subscription_id) {
    const plan = await db
      .prepare('SELECT * FROM subscription_plans WHERE id = ?')
      .bind(meta.plan_id ?? '')
      .first<PlanRow>();
    const period = (invoice.kind === 'subscription' ? meta.billing_period : null) as string | undefined;
    const sub = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(invoice.subscription_id).first<SubscriptionRow>();
    if (plan && sub && period && sub.status !== 'active') {
      const startsAt = now2.toISOString();
      const endsAt = addPeriod(now2, period, plan.duration_days).toISOString();
      await db.batch([
        db
          .prepare(
            `UPDATE subscriptions SET status = 'active', starts_at = ?, ends_at = ?, quota_anchor_at = ?, updated_at = ? WHERE id = ? AND status != 'active'`
          )
          .bind(startsAt, endsAt, startsAt, startsAt, sub.id),
        db
          .prepare(
            `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, to_plan_slug, invoice_id, note, created_at)
             VALUES (?,?,?,?,?,?,?,?)`
          )
          .bind(uuid(), sub.id, sub.user_id, 'activated', plan.slug, invoice.id, `Payment settled via ${meta.gateway ?? 'gateway'}`, startsAt)
      ]);
    }
  }

  if (invoice.kind === 'renewal' && invoice.subscription_id) {
    const sub = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(invoice.subscription_id).first<SubscriptionRow>();
    const period = meta.billing_period as string | undefined;
    if (sub && period) {
      const base = sub.ends_at && new Date(sub.ends_at).getTime() > Date.now() ? new Date(sub.ends_at) : now2;
      const newEnd = addPeriod(base, period, meta.duration_days as number | undefined);
      await db.batch([
        db
          .prepare(`UPDATE subscriptions SET status = 'active', ends_at = ?, quota_anchor_at = ?, updated_at = ? WHERE id = ?`)
          .bind(newEnd.toISOString(), base.toISOString(), now2.toISOString(), sub.id),
        db
          .prepare(
            `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, invoice_id, note, created_at)
             VALUES (?,?,?,?,?,?,?)`
          )
          .bind(uuid(), sub.id, sub.user_id, 'renewed', invoice.id, `Renewed until ${newEnd.toISOString().slice(0, 10)}`, now2.toISOString())
      ]);
    }
  }

  if ((invoice.kind === 'upgrade' || invoice.kind === 'downgrade') && invoice.subscription_id) {
    const sub = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(invoice.subscription_id).first<SubscriptionRow>();
    const oldPlan = await db.prepare('SELECT slug FROM subscription_plans WHERE id = ?').bind(sub?.plan_id ?? '').first<{ slug: string }>();
    const newPlanId = meta.new_plan_id as string | undefined;
    const newPeriod = (meta.new_billing_period as string | undefined) ?? sub?.billing_period;
    const newPlan = newPlanId
      ? ((await db.prepare('SELECT * FROM subscription_plans WHERE id = ?').bind(newPlanId).first<PlanRow>()) ?? null)
      : null;
    if (sub && newPlan && newPeriod && sub.plan_id !== newPlan.id) {
      const base = sub.ends_at && new Date(sub.ends_at).getTime() > Date.now() ? new Date(sub.ends_at) : now2;
      const newEnd = addPeriod(base, newPeriod, newPlan.duration_days);
      await db.batch([
        db
          .prepare(
            `UPDATE subscriptions SET plan_id = ?, billing_period = ?, status = 'active', ends_at = ?, quota_anchor_at = ?, updated_at = ? WHERE id = ?`
          )
          .bind(newPlan.id, newPeriod, newEnd.toISOString(), now2.toISOString(), now2.toISOString(), sub.id),
        db
          .prepare(
            `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, from_plan_slug, to_plan_slug, invoice_id, note, created_at)
             VALUES (?,?,?,?,?,?,?,?,?)`
          )
          .bind(
            uuid(),
            sub.id,
            sub.user_id,
            invoice.kind === 'upgrade' ? 'upgraded' : 'downgraded',
            oldPlan?.slug ?? null,
            newPlan.slug,
            invoice.id,
            `Plan changed to ${newPlan.slug} (${newPeriod})`,
            now2.toISOString()
          )
      ]);
    }
  }

  if (invoice.kind === 'package') {
    const quantity = (meta.quantity as number) ?? 1;
    await recordUsage(db, {
      userId: invoice.user_id,
      serviceId: null,
      documentId: null,
      documentType: 'advanced',
      charged: 1,
      usageType: 'package_credit',
      quantity
    });
  }

  /* coupon redemption counting */
  if (invoice.coupon_code) {
    const coupon = await db
      .prepare('SELECT id FROM coupons WHERE code = ? COLLATE NOCASE')
      .bind(invoice.coupon_code)
      .first<{ id: string }>();
    if (coupon) {
      await db.batch([
        db
          .prepare(
            `INSERT OR IGNORE INTO coupon_redemptions (id, coupon_id, user_id, invoice_id, discount_npr, created_at)
             VALUES (?,?,?,?,?,?)`
          )
          .bind(uuid(), coupon.id, invoice.user_id, invoice.id, invoice.discount_npr, new Date().toISOString()),
        db
          .prepare(`UPDATE coupons SET redeemed_count = redeemed_count + 1, updated_at = ? WHERE id = ?`)
          .bind(new Date().toISOString(), coupon.id)
      ]);
    }
  }

  return invoice;
}

/** Mark a pending transaction failed (verified gateway failure or user abort). */
export async function failTransaction(
  db: D1Database,
  txnId: string,
  reason: string,
  raw?: unknown
): Promise<Record<string, unknown>> {
  const now = new Date().toISOString();
  const txn = await db
    .prepare('SELECT id, user_id, amount_npr, gateway FROM transactions WHERE id = ?')
    .bind(txnId)
    .first<{ id: string; user_id: string; amount_npr: number; gateway: string }>();
  await db
    .prepare(
      `UPDATE transactions SET status = 'failed', failure_reason = ?, raw_payload_json = COALESCE(?, raw_payload_json), updated_at = ?
        WHERE id = ? AND status = 'pending'`
    )
    .bind(reason, raw ? JSON.stringify(raw) : null, now, txnId)
    .run();
  /* Phase 7 — payment-failure notification (best-effort). */
  if (txn) {
    try {
      await notifyUser(db, txn.user_id, {
        type: 'payment.failed',
        templateCode: 'payment.failed',
        channels: ['in_app'],
        vars: { amount: (txn.amount_npr ?? 0).toLocaleString('en-IN'), gateway: txn.gateway },
        data: { transaction_id: txn.id }
      });
    } catch {
      /* ignore */
    }
  }
  return (await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(txnId).first()) as Record<string, unknown>;
}

/* ── Frontend billing overview (single call for the Billing screen) ── */

export interface BillingUsageSummary {
  plan_slug: string | null;
  plan_name: { en: string; ne: string } | null;
  status: string | null;
  billing_period: string | null;
  starts_at: string | null;
  ends_at: string | null;
  auto_renew: boolean;
  unlimited: boolean;
  free: { used_today: number; daily_limit: number; reset_at: string | null; exhausted: boolean };
  advanced: { used_today: number; used_month: number; daily_limit: number; monthly_limit: number };
  package_credits: number;
  seats: number;
  clients: number;
  /* Three-plan model: combined quota across every service card.
     active = the plan governs via total_daily / total_period. The
     quota is counted per PURCHASED PERIOD from the subscription's
     anchor (Daily = total_daily, Monthly = total_period). */
  unified: {
    active: boolean;
    used_today: number;
    daily_limit: number;  /* -1 = no per-day cap */
    used_period: number;
    period_limit: number; /* -1 = no per-period cap; 5 Daily / 150 Monthly */
    anchor_at: string | null;
    reset_at: string | null;  /* when a fresh quota window is available */
    exhausted: boolean;
  };
  /* True when documents generated under the current plan carry
     the eKagajSetu watermark (Free tier). */
  watermark: boolean;
}

export async function billingUsageSummary(
  db: D1Database,
  userId: string
): Promise<BillingUsageSummary> {
  const { subscription, plan } = await getActiveSubscription(db, userId);
  const { limits, unlimited } = plan
    ? planLimits(plan)
    : { limits: DEFAULT_FREE_LIMITS, unlimited: false };
  const [freeToday, advToday, advMonth, credits] = await Promise.all([
    countUsage(db, userId, 'free', 'daily'),
    countUsage(db, userId, 'advanced', 'daily'),
    countUsage(db, userId, 'advanced', 'monthly'),
    packageCreditsRemaining(db, userId)
  ]);

  /* Unified three-plan counters (Daily / Monthly): one combined
     quota per purchased period, counted from the subscription's
     quota anchor. An expired subscription reports the Free tier. */
  const subValid =
    !!subscription &&
    (!subscription.ends_at || new Date(subscription.ends_at).getTime() > Date.now());
  const unifiedActive = subValid && (limits.total_daily > 0 || limits.total_period > 0);
  const [usedTodayAll, usedPeriodAll] = unifiedActive && subscription
    ? await Promise.all([
        countUsageAll(db, userId, 'daily'),
        countUsageSince(db, userId, quotaAnchorOf(subscription))
      ])
    : [0, 0];
  const periodLimit = unifiedActive
    ? limits.total_period > 0
      ? limits.total_period
      : limits.total_daily
    : -1;
  const freeExhausted = limits.free_daily > 0 && freeToday >= limits.free_daily;

  return {
    plan_slug: plan?.slug ?? null,
    plan_name: plan ? parseJson<{ en: string; ne: string }>(plan.name_json, { en: 'Free', ne: 'निःशुल्क' }) : null,
    status: subscription?.status ?? null,
    billing_period: subscription?.billing_period ?? null,
    starts_at: subscription?.starts_at ?? null,
    ends_at: subscription?.ends_at ?? null,
    auto_renew: subscription?.auto_renew === 1,
    unlimited,
    free: {
      used_today: freeToday,
      daily_limit: limits.free_daily,
      reset_at: nepalNextMidnight().toISOString(),
      exhausted: freeExhausted
    },
    advanced: {
      used_today: advToday,
      used_month: advMonth,
      daily_limit: limits.advanced_daily,
      monthly_limit: limits.advanced_monthly
    },
    package_credits: credits,
    seats: limits.seats,
    clients: limits.clients,
    unified: {
      active: unifiedActive,
      used_today: usedTodayAll,
      daily_limit: unifiedActive ? limits.total_daily : -1,
      used_period: usedPeriodAll,
      period_limit: periodLimit,
      anchor_at: unifiedActive && subscription ? quotaAnchorOf(subscription) : null,
      reset_at: unifiedActive && subscription ? subscription.ends_at : null,
      exhausted: unifiedActive && periodLimit > 0 && usedPeriodAll >= periodLimit
    },
    watermark: (!subValid && limits.watermark === 1)
  };
}
