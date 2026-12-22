/* ═══════════════════════════════════════════════════════════════
   /api/v1/subscriptions — Phase 6 full lifecycle.

   • GET  /plans        public plan catalogue (DB-driven prices,
                        limits, renewal rules — nothing hardcoded)
   • POST /             activate a plan (free plans activate
                        instantly; paid plans wait for verified
                        payment settlement)
   • POST /:id/change   upgrade / downgrade (prorated credit,
                        switches on settlement for paid changes)
   • POST /:id/renew    extend the period (immediately when free,
                        on settlement when paid)
   • POST /:id/cancel   cancel + stop auto-renew
   • GET  /me           current plan + usage + pending invoice
   • GET  /history      plan history (subscription_events)
   • GET  /usage        quota windows + remaining
   • GET  /             admin listing
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, Bi, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseBi, parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, parsePagination } from '../lib/pagination';
import { requireAuth, requireRole } from '../lib/auth';
import { nextInvoiceNo, uuid } from '../lib/ids';
import {
  addPeriod,
  applyQuotaToPlanFeatures,
  applyValidityToBadge,
  billingUsageSummary,
  checkServiceEntitlement,
  computePrice,
  effectivePlanQuota,
  expireStaleSubscriptions,
  getActiveSubscription,
  planLimits,
  priceForPeriod,
  type InvoiceRow,
  type LineItem,
  type PlanRow,
  type ServicePricingRow,
  type SubscriptionRow
} from '../lib/billing';

const subscriptions = new Hono<AppEnv>();

const BILLING_PERIODS = ['daily', 'weekly', 'monthly', 'yearly'] as const;
const SUBSCRIPTION_STATUSES = ['pending_payment', 'active', 'expired', 'cancelled', 'past_due'] as const;

/* ── Plan mapping (exact frontend PLANS shape + machine limits) ─ */

function mapPlan(row: PlanRow) {
  const { limits, unlimited } = planLimits(row);
  const quotaInfo = effectivePlanQuota(row, limits, unlimited);
  const features = applyQuotaToPlanFeatures(parseJson<Bi[]>(row.features_json, []), quotaInfo, row.slug);
  return {
    id: row.slug,
    name: parseBi(row.name_json),
    price: {
      daily: row.price_daily,
      weekly: row.price_weekly,
      monthly: row.price_monthly,
      yearly: row.price_yearly
    },
    quota: quotaInfo.quota,
    limits,
    unlimited_usage: unlimited,
    duration_days: row.duration_days,
    renewal_grace_days: row.renewal_grace_days,
    trial_days: row.trial_days,
    tagline: parseBi(row.tagline_json ?? '{"en":"","ne":""}'),
    highlight: row.highlight,
    badge: applyValidityToBadge(row.badge_json ? parseBi(row.badge_json) : null, row.slug, row.duration_days),
    features,
    excluded: parseJson<Bi[]>(row.excluded_json, [])
  };
}

async function findPlan(db: D1Database, idOrSlug: string, opts: { allowInactive?: boolean } = {}): Promise<PlanRow> {
  const plan = await db
    .prepare('SELECT * FROM subscription_plans WHERE id = ? OR slug = ?')
    .bind(idOrSlug, idOrSlug)
    .first<PlanRow>();
  if (!plan) throw new AppError('NOT_FOUND', `Plan '${idOrSlug}' not found`);
  if (!plan.is_active && !opts.allowInactive) throw new AppError('CONFLICT', `Plan '${plan.slug}' is not active`);
  return plan;
}

/* ── Period guard (three-plan model) ─────────────────────────────
   Each public plan is sold in exactly ONE period: Daily is billed
   per day, Monthly per month. A plan that carries any price > 0
   must be purchased at a period that also carries a price > 0 —
   otherwise a paid plan could be bought free of charge through
   a zero-priced period column (e.g. 'weekly' on the Daily plan).
   Fully-free plans (all prices 0) may use any period. */
function assertPlanPurchasablePeriod(plan: PlanRow, period: string): void {
  const anyPaid = plan.price_daily > 0 || plan.price_weekly > 0 || plan.price_monthly > 0 || plan.price_yearly > 0;
  if (!anyPaid) return;
  if (priceForPeriod(plan, period) <= 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Plan '${plan.slug}' is not sold for the '${period}' period — use its listed billing period`,
      { details: { plan_slug: plan.slug, allowed_period: plan.price_daily > 0 ? 'daily' : plan.price_monthly > 0 ? 'monthly' : plan.price_yearly > 0 ? 'yearly' : 'weekly' } }
    );
  }
}

/* ── GET /plans — public ─────────────────────────────────────── */

subscriptions.get('/plans', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC, slug ASC`)
      .all<PlanRow>()
  ).results;
  /* Admin pricing/limits edits must appear immediately on the public
     portal — never let a browser or edge cache serve stale plans. */
  c.header('Cache-Control', 'no-store');
  return ok(c, rows.map(mapPlan));
});

/* ── POST / — activate a plan ────────────────────────────────── */

const subscribeSchema = z.object({
  plan_id: z.string().min(1, 'plan_id (id or slug) is required'),
  billing_period: z.enum(BILLING_PERIODS),
  coupon_code: z.string().max(60).optional(),
  auto_renew: z.boolean().optional()
});

subscriptions.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, subscribeSchema);
  const db = c.env.DB;

  const plan = await findPlan(db, body.plan_id);
  assertPlanPurchasablePeriod(plan, body.billing_period);

  /* One active subscription per user — changes go through /change. */
  const existing = await getActiveSubscription(db, user.id);
  if (existing.subscription && existing.subscription.status === 'active') {
    throw new AppError(
      'CONFLICT',
      `You already have an active '${existing.plan?.slug ?? ''}' subscription — use the change-plan endpoint to switch`,
      { details: { subscription_id: existing.subscription.id, action: 'change' } }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const breakdown = await computePrice(db, user.id, {
    amountNpr: priceForPeriod(plan, body.billing_period),
    planSlug: plan.slug,
    couponCode: body.coupon_code
  });

  const subscriptionId = uuid();
  const invoiceId = uuid();
  const invoiceNo = await nextInvoiceNo(db, now);
  const startsAt = breakdown.totalNpr === 0 ? nowIso : nowIso; /* paid subs re-base starts_at at settlement */
  const endsAt = breakdown.totalNpr === 0 ? addPeriod(now, body.billing_period, plan.duration_days).toISOString() : null;
  const status = breakdown.totalNpr === 0 ? 'active' : 'pending_payment';
  const autoRenew = body.auto_renew ?? plan.auto_renew_default === 1;

  const lineItems: LineItem[] = [
    {
      label: `${parseJson<{ en: string }>(plan.name_json, { en: plan.slug }).en} — ${body.billing_period}`,
      amount_npr: breakdown.subtotalNpr,
      kind: 'plan',
      meta: { plan_id: plan.id, plan_slug: plan.slug, billing_period: body.billing_period, duration_days: plan.duration_days }
    },
    ...(breakdown.couponDiscountNpr > 0
      ? [{ label: `Coupon ${breakdown.coupon?.code}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }]
      : []),
    ...breakdown.discountNames.map((n) => ({ label: n, amount_npr: 0, kind: 'discount' as const }))
  ];

  await db.batch([
    db
      .prepare(
        `INSERT INTO subscriptions
           (id, user_id, plan_id, status, billing_period, starts_at, ends_at, auto_renew, coupon_code, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(subscriptionId, user.id, plan.id, status, body.billing_period, startsAt, endsAt, autoRenew ? 1 : 0, breakdown.coupon?.code ?? null, nowIso, nowIso),
    db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, receipt_no, issued_at, due_at, paid_at, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        invoiceId,
        user.id,
        subscriptionId,
        invoiceNo,
        'subscription',
        JSON.stringify({ en: `${plan.slug} plan — ${body.billing_period}`, ne: `${plan.slug} योजना — ${body.billing_period}` }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr,
        breakdown.discountNpr,
        breakdown.coupon?.code ?? null,
        0,
        breakdown.totalNpr,
        breakdown.totalNpr === 0 ? 'paid' : 'unpaid',
        null, /* receipt assigned at settlement (free: below) */
        nowIso,
        new Date(now.getTime() + 7 * 86_400_000).toISOString(),
        null,
        nowIso,
        nowIso
      ),
    db
      .prepare(
        `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, to_plan_slug, invoice_id, note, created_at)
         VALUES (?,?,?,?,?,?,?,?)`
      )
      .bind(
        uuid(),
        subscriptionId,
        user.id,
        status === 'active' ? 'activated' : 'created',
        plan.slug,
        invoiceId,
        status === 'active' ? 'Free plan — activated immediately' : 'Awaiting payment settlement',
        nowIso
      )
  ]);

  /* Free plans settle instantly: issue the receipt right away. */
  if (breakdown.totalNpr === 0) {
    const { nextReceiptNo } = await import('../lib/billing');
    const receiptNo = await nextReceiptNo(db, now);
    await db
      .prepare(`UPDATE invoices SET status = 'paid', paid_at = ?, receipt_no = ?, updated_at = ? WHERE id = ?`)
      .bind(nowIso, receiptNo, nowIso, invoiceId)
      .run();
  }

  const subscription = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(subscriptionId).first<SubscriptionRow>();
  const invoice = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first<InvoiceRow>();
  return ok(
    c,
    {
      subscription,
      plan: mapPlan(plan),
      invoice,
      requires_payment: breakdown.totalNpr > 0
    },
    null,
    201
  );
});

/* ── POST /:id/change — upgrade / downgrade ──────────────────── */

const changeSchema = z.object({
  plan_id: z.string().min(1),
  billing_period: z.enum(BILLING_PERIODS).optional()
});

subscriptions.post('/:id/change', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, changeSchema);
  const db = c.env.DB;

  const sub = await db
    .prepare('SELECT * FROM subscriptions WHERE id = ?')
    .bind(c.req.param('id'))
    .first<SubscriptionRow>();
  if (!sub) throw new AppError('NOT_FOUND', 'Subscription not found');
  if (sub.user_id !== user.id) throw new AppError('FORBIDDEN', 'You do not have access to this subscription');

  const oldPlan = await findPlan(db, sub.plan_id, { allowInactive: true });
  const newPlan = await findPlan(db, body.plan_id);
  const period = body.billing_period ?? sub.billing_period;
  if (newPlan.id === oldPlan.id && period === sub.billing_period) {
    throw new AppError('CONFLICT', 'You are already on this plan and period');
  }
  assertPlanPurchasablePeriod(newPlan, period);

  /* Prorated credit for the unused remainder of the current period. */
  let creditNpr = 0;
  if (sub.ends_at) {
    const end = new Date(sub.ends_at).getTime();
    const start = new Date(sub.starts_at).getTime();
    const total = Math.max(1, end - start);
    const remaining = Math.max(0, end - Date.now());
    creditNpr = Math.floor((priceForPeriod(oldPlan, sub.billing_period) * remaining) / total);
  }

  const breakdown = await computePrice(db, user.id, {
    amountNpr: priceForPeriod(newPlan, period),
    planSlug: newPlan.slug,
    couponCode: undefined
  });
  const dueNpr = Math.max(0, breakdown.totalNpr - creditNpr);
  const isUpgrade = dueNpr > 0;
  const kind = isUpgrade ? 'upgrade' : 'downgrade';

  const invoiceId = uuid();
  const invoiceNo = await nextInvoiceNo(db);
  const nowIso = new Date().toISOString();
  const lineItems: LineItem[] = [
    {
      label: `${parseJson<{ en: string }>(newPlan.name_json, { en: newPlan.slug }).en} — ${period}`,
      amount_npr: breakdown.subtotalNpr,
      kind: 'plan',
      meta: {
        plan_id: newPlan.id,
        plan_slug: newPlan.slug,
        new_plan_id: newPlan.id,
        new_billing_period: period,
        duration_days: newPlan.duration_days
      }
    },
    ...(creditNpr > 0 ? [{ label: 'Prorated credit from current plan', amount_npr: -creditNpr, kind: 'credit' as const }] : []),
    ...(breakdown.couponDiscountNpr > 0 ? [{ label: `Coupon ${breakdown.coupon?.code}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }] : [])
  ];

  await db.batch([
    db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, issued_at, due_at, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'unpaid', ?, ?, ?, ?)`
      )
      .bind(
        invoiceId,
        user.id,
        sub.id,
        invoiceNo,
        kind,
        JSON.stringify({ en: `Plan change ${oldPlan.slug} → ${newPlan.slug}`, ne: `योजना परिवर्तन ${oldPlan.slug} → ${newPlan.slug}` }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr - creditNpr >= 0 ? breakdown.subtotalNpr : breakdown.subtotalNpr,
        breakdown.discountNpr + creditNpr,
        null,
        0,
        dueNpr,
        nowIso,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        nowIso,
        nowIso
      )
  ]);

  if (dueNpr === 0) {
    /* Zero-due change (pure downgrade / fully credited): apply now. */
    const newEnd = addPeriod(new Date(sub.ends_at ?? Date.now()), period, newPlan.duration_days);
    await db.batch([
      db
        .prepare(`UPDATE subscriptions SET plan_id = ?, billing_period = ?, status = 'active', ends_at = ?, updated_at = ? WHERE id = ?`)
        .bind(newPlan.id, period, newEnd.toISOString(), nowIso, sub.id),
      db.prepare(`UPDATE invoices SET status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?`).bind(nowIso, nowIso, invoiceId),
      db
        .prepare(
          `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, from_plan_slug, to_plan_slug, invoice_id, note, created_at)
           VALUES (?,?,?,?,?,?,?,?,?)`
        )
        .bind(uuid(), sub.id, user.id, kind === 'upgrade' ? 'upgraded' : 'downgraded', oldPlan.slug, newPlan.slug, invoiceId, 'Applied immediately — no payment due', nowIso)
    ]);
  } else {
    await db
      .prepare(
        `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, from_plan_slug, to_plan_slug, invoice_id, note, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .bind(uuid(), sub.id, user.id, kind === 'upgrade' ? 'upgraded' : 'downgraded', oldPlan.slug, newPlan.slug, invoiceId, `PENDING — switch to ${newPlan.slug} activates on payment`, nowIso)
      .run();
  }

  const invoice = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first<InvoiceRow>();
  const subscription = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(sub.id).first<SubscriptionRow>();
  return ok(
    c,
    {
      subscription,
      invoice,
      kind,
      credit_npr: creditNpr,
      due_npr: dueNpr,
      requires_payment: dueNpr > 0,
      note: dueNpr > 0 ? `Pay the invoice to switch to ${newPlan.slug}` : `Switched to ${newPlan.slug}`
    },
    null,
    201
  );
});

/* ── POST /:id/renew ─────────────────────────────────────────── */

const renewSchema = z.object({
  coupon_code: z.string().max(60).optional(),
  auto_renew: z.boolean().optional()
});

subscriptions.post('/:id/renew', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, renewSchema);
  const db = c.env.DB;

  const sub = await db
    .prepare('SELECT * FROM subscriptions WHERE id = ?')
    .bind(c.req.param('id'))
    .first<SubscriptionRow>();
  if (!sub) throw new AppError('NOT_FOUND', 'Subscription not found');
  if (sub.user_id !== user.id) throw new AppError('FORBIDDEN', 'You do not have access to this subscription');
  if (sub.status === 'cancelled') throw new AppError('CONFLICT', 'Cancelled subscriptions cannot be renewed — subscribe again');

  /* Idempotent renewal: a subscriber who clicks Renew again while an
     earlier renewal invoice for this subscription is still unpaid gets
     THAT invoice back — repeated clicks never pile up duplicate
     renewal bills. The next manual/gateway payment session for the
     same invoice is itself idempotent, so the whole retry path is
     duplicate-free. */
  const openRenewal = await db
    .prepare(
      `SELECT * FROM invoices
        WHERE subscription_id = ? AND kind = 'renewal' AND status IN ('unpaid','overdue')
        ORDER BY created_at DESC LIMIT 1`
    )
    .bind(sub.id)
    .first<InvoiceRow>();
  if (openRenewal) {
    const current = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(sub.id).first<SubscriptionRow>();
    return ok(c, { subscription: current, invoice: openRenewal, requires_payment: openRenewal.total_npr > 0 }, null, 200);
  }

  const plan = await findPlan(db, sub.plan_id, { allowInactive: true });
  const breakdown = await computePrice(db, user.id, {
    amountNpr: priceForPeriod(plan, sub.billing_period),
    planSlug: plan.slug,
    couponCode: body.coupon_code
  });

  const nowIso = new Date().toISOString();
  const invoiceId = uuid();
  const invoiceNo = await nextInvoiceNo(db);
  const lineItems: LineItem[] = [
    {
      label: `Renewal — ${parseJson<{ en: string }>(plan.name_json, { en: plan.slug }).en} (${sub.billing_period})`,
      amount_npr: breakdown.subtotalNpr,
      kind: 'plan',
      meta: { plan_id: plan.id, plan_slug: plan.slug, billing_period: sub.billing_period, duration_days: plan.duration_days }
    },
    ...(breakdown.couponDiscountNpr > 0 ? [{ label: `Coupon ${breakdown.coupon?.code}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }] : [])
  ];

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.auto_renew !== undefined) {
    sets.push('auto_renew = ?');
    params.push(body.auto_renew ? 1 : 0);
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, issued_at, due_at, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'unpaid', ?, ?, ?, ?)`
      )
      .bind(
        invoiceId,
        user.id,
        sub.id,
        invoiceNo,
        'renewal',
        JSON.stringify({ en: `Renewal — ${plan.slug}`, ne: `नवीकरण — ${plan.slug}` }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr,
        breakdown.discountNpr,
        breakdown.coupon?.code ?? null,
        0,
        breakdown.totalNpr,
        nowIso,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        nowIso,
        nowIso
      ),
    ...(sets.length
      ? [db.prepare(`UPDATE subscriptions SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).bind(...params, nowIso, sub.id)]
      : [])
  ]);

  if (breakdown.totalNpr === 0) {
    /* Free renewal applies instantly. */
    const base = sub.ends_at && new Date(sub.ends_at).getTime() > Date.now() ? new Date(sub.ends_at) : new Date();
    const newEnd = addPeriod(base, sub.billing_period, plan.duration_days);
    const { nextReceiptNo } = await import('../lib/billing');
    const receiptNo = await nextReceiptNo(db);
    await db.batch([
      db.prepare(`UPDATE invoices SET status = 'paid', paid_at = ?, receipt_no = ?, updated_at = ? WHERE id = ?`).bind(nowIso, receiptNo, nowIso, invoiceId),
      db.prepare(`UPDATE subscriptions SET status = 'active', ends_at = ?, updated_at = ? WHERE id = ?`).bind(newEnd.toISOString(), nowIso, sub.id),
      db
        .prepare(
          `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, invoice_id, note, created_at)
           VALUES (?,?,?,?,?,?,?)`
        )
        .bind(uuid(), sub.id, user.id, 'renewed', invoiceId, `Free renewal until ${newEnd.toISOString().slice(0, 10)}`, nowIso)
    ]);
  }

  const invoice = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first<InvoiceRow>();
  const subscription = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(sub.id).first<SubscriptionRow>();
  return ok(c, { subscription, invoice, requires_payment: breakdown.totalNpr > 0 }, null, 201);
});

/* ── POST /:id/cancel ────────────────────────────────────────── */

subscriptions.post('/:id/cancel', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const sub = await db
    .prepare('SELECT * FROM subscriptions WHERE id = ?')
    .bind(c.req.param('id'))
    .first<SubscriptionRow>();
  if (!sub) throw new AppError('NOT_FOUND', 'Subscription not found');
  if (sub.user_id !== user.id) throw new AppError('FORBIDDEN', 'You do not have access to this subscription');
  if (sub.status === 'cancelled') throw new AppError('CONFLICT', 'Subscription is already cancelled');

  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .prepare(`UPDATE subscriptions SET status = 'cancelled', auto_renew = 0, cancelled_at = ?, updated_at = ? WHERE id = ?`)
      .bind(nowIso, nowIso, sub.id),
    db
      .prepare(
        `INSERT INTO subscription_events (id, subscription_id, user_id, event_type, note, created_at)
         VALUES (?,?,?,?,?,?)`
      )
      .bind(uuid(), sub.id, user.id, 'cancelled', 'Cancelled by user', nowIso)
  ]);
  /* Void any still-unpaid invoices for this subscription. */
  await db
    .prepare(`UPDATE invoices SET status = 'void', updated_at = ? WHERE subscription_id = ? AND status IN ('unpaid','overdue')`)
    .bind(nowIso, sub.id)
    .run();

  /* Phase 7 — cancellation notification (best-effort). */
  try {
    const { notifyUser } = await import('../lib/notify');
    const plan = await db
      .prepare('SELECT slug FROM subscription_plans WHERE id = ?')
      .bind(sub.plan_id)
      .first<{ slug: string }>();
    await notifyUser(db, user.id, {
      type: 'subscription.cancelled',
      templateCode: 'subscription.cancelled',
      channels: ['in_app'],
      vars: { plan: plan?.slug ?? 'plan', end_date: String(sub.ends_at ?? '').slice(0, 10) },
      data: { subscription_id: sub.id }
    });
  } catch {
    /* ignore */
  }

  const subscription = await db.prepare('SELECT * FROM subscriptions WHERE id = ?').bind(sub.id).first<SubscriptionRow>();
  return ok(c, { subscription });
});

/* ── GET /me — current plan + usage + pending invoice ────────── */

subscriptions.get('/me', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  await expireStaleSubscriptions(db, user.id);
  const { subscription, plan } = await getActiveSubscription(db, user.id);

  /* No ACTIVE subscription? Surface the newest pending payment so the
     billing screen can show what is owed (past_due / pending_payment). */
  let current = subscription;
  if (!current) {
    current = await db
      .prepare(
        `SELECT * FROM subscriptions
          WHERE user_id = ? AND status IN ('pending_payment','past_due')
          ORDER BY created_at DESC LIMIT 1`
      )
      .bind(user.id)
      .first<SubscriptionRow>();
  }
  const currentPlan = current
    ? ((await db.prepare('SELECT * FROM subscription_plans WHERE id = ?').bind(current.plan_id).first<PlanRow>()) ?? null)
    : plan;
  const usage = await billingUsageSummary(db, user.id);

  let pending = null;
  if (current) {
    pending = await db
      .prepare(`SELECT id, invoice_no, kind, total_npr, status, due_at FROM invoices WHERE subscription_id = ? AND status IN ('unpaid','overdue') ORDER BY created_at DESC LIMIT 1`)
      .bind(current.id)
      .first();
  }

  return ok(c, {
    subscription: current,
    plan: currentPlan ? mapPlan(currentPlan) : null,
    usage,
    pending_invoice: pending
  });
});

/* ── GET /history — plan history ─────────────────────────────── */

subscriptions.get('/history', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM subscription_events WHERE user_id = ?`)
        .bind(user.id)
        .first<{ n: number }>()
    )?.n ?? 0;
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT e.*, i.invoice_no, p.name_json AS plan_name_json
           FROM subscription_events e
           LEFT JOIN invoices i ON i.id = e.invoice_id
           LEFT JOIN subscription_plans p ON p.slug = e.to_plan_slug
          WHERE e.user_id = ?
          ORDER BY e.created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(user.id, p.perPage, p.offset)
      .all()
  ).results;
  return ok(c, rows, buildMeta(p, total));
});

/* ── GET /usage — quota windows ──────────────────────────────── */

subscriptions.get('/usage', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const summary = await billingUsageSummary(c.env.DB, user.id);
  return ok(c, summary);
});

/* ── GET / — admin listing ───────────────────────────────────── */

subscriptions.get('/', requireAuth, requireRole('admin'), async (c) => {
  const p = parsePagination(c);
  const status = c.req.query('status');

  if (status !== undefined && status !== '' && !(SUBSCRIPTION_STATUSES as readonly string[]).includes(status)) {
    throw new AppError('VALIDATION_ERROR', `status must be one of: ${SUBSCRIPTION_STATUSES.join(', ')}`);
  }

  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (status) {
    where.push('s.status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM subscriptions s WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(
        `SELECT s.*, u.email AS user_email, u.full_name AS user_name, p.slug AS plan_slug
           FROM subscriptions s
           JOIN users u ON u.id = s.user_id
           JOIN subscription_plans p ON p.id = s.plan_id
          WHERE ${whereSql}
          ORDER BY (s.status = 'active') DESC, s.created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

export default subscriptions;
