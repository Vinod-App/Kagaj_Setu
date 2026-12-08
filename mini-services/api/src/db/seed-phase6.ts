/* ═══════════════════════════════════════════════════════════════
   Phase 6 seed — gateway catalogue, service pricing model, plan
   limits, sample coupons / discounts / pricing items.

   Idempotency: guarded by the system_settings marker
   'phase6_seed_version'. All inserts use natural keys with
   INSERT OR IGNORE so a forced re-seed never duplicates rows.
   The values below are EDITABLE SEED VALUES derived from the
   approved prototype copy — admins own them from here on.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';

const PHASE6_SEED_VERSION = '2025-11-18.3';

export interface Phase6SeedReport {
  gateways: number;
  servicesPriced: number;
  plansLimited: number;
  coupons: number;
  discounts: number;
  pricingItems: number;
  skipped?: string;
}

/* Official gateway catalogue. `config_json` starts EMPTY — secrets
   are supplied by the admin (sandbox credentials first, see
   docs/phase6/GATEWAY-CONFIG.md). With no keys the sandbox mode
   routes through the local checkout simulator; production mode
   requires fully configured keys and refuses to simulate. */
const GATEWAYS: Array<{
  code: string;
  name: string;
  is_enabled: number;
  note: string | null;
  sort_order: number;
  config: Record<string, string>;
}> = [
  {
    code: 'esewa',
    name: 'eSewa',
    is_enabled: 1,
    note: 'eSewa ePay v2 — HMAC-SHA256 signature + server-side transaction status lookup.',
    sort_order: 1,
    config: { product_code: 'EPAYTEST', secret_key: '' }
  },
  {
    /* Disabled by default — the product uses the admin-verified
       Khalti QR (manual) flow. The wallet/ePayment gateway stays
       available in the catalogue for the office to enable later
       (Admin → Payments → gateway toggle) once live keys exist. */
    code: 'khalti',
    name: 'Khalti',
    is_enabled: 0,
    note: 'Khalti ePayment v2 wallet — disabled by default; enable from the admin gateway settings once live keys are configured.',
    sort_order: 2,
    config: { secret_key: '', public_key: '' }
  },
  {
    code: 'connectips',
    name: 'Connect IPS',
    is_enabled: 1,
    note: 'ConnectIPS creditor API — SHA256-signed payload, direct bank debit.',
    sort_order: 3,
    config: { merchant_id: '', app_id: '', password: '', private_key: '' }
  },
  {
    code: 'mobile_banking',
    name: 'Mobile Banking',
    is_enabled: 1,
    note: 'Nepal bank mobile banking channels aggregated through ConnectIPS.',
    sort_order: 4,
    config: { merchant_id: '', app_id: '', password: '', private_key: '' }
  },
  {
    code: 'ime_pay',
    name: 'IME Pay',
    is_enabled: 1,
    note: 'IME Pay web payment (token + refId verification).',
    sort_order: 5,
    config: { api_key: '', module: 'KAGAZSETU' }
  },
  {
    code: 'phonepe',
    name: 'PhonePe',
    is_enabled: 0,
    note: 'Disabled — enable only after a suitable Nepal merchant integration is verified and available.',
    sort_order: 6,
    config: { merchant_id: '', salt_key: '', salt_index: '' }
  }
];

/* Machine-readable plan limits. -1 = unlimited. These mirror the
   approved plan copy (Free: 5 PDF/day & 1 seat; Starter: 400
   advanced docs/month & 3 seats; Firm: unlimited advanced & 15
   seats; Enterprise: unlimited everything). */
const PLAN_LIMITS: Record<string, { limits: Record<string, number>; unlimited: number; renewal_grace: number; trial: number }> = {
  free: {
    limits: { advanced_monthly: 0, advanced_daily: 0, free_daily: 5, seats: 1, clients: 3, pdf_daily: 5, docx: 0 },
    unlimited: 0,
    renewal_grace: 0,
    trial: 0
  },
  starter: {
    limits: { advanced_monthly: 400, advanced_daily: 15, free_daily: -1, seats: 3, clients: 25, pdf_daily: -1, docx: 1 },
    unlimited: 0,
    renewal_grace: 3,
    trial: 0
  },
  firm: {
    limits: { advanced_monthly: -1, advanced_daily: -1, free_daily: -1, seats: 15, clients: 25, pdf_daily: -1, docx: 1 },
    unlimited: 0,
    renewal_grace: 7,
    trial: 0
  },
  enterprise: {
    limits: { advanced_monthly: -1, advanced_daily: -1, free_daily: -1, seats: -1, clients: -1, pdf_daily: -1, docx: 1 },
    unlimited: 1,
    renewal_grace: 15,
    trial: 0
  }
};

/* Sample coupons — editable seed values from the prototype copy.
   Windows are seeded RELATIVE to the seed date so samples are usable
   on any deployment date (admins own them afterwards). */
const daysFromNow = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();
const COUPONS: Array<{
  code: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  value: number;
  max_redemptions: number | null;
  per_user_limit: number;
  min_amount_npr: number;
  applies: string[];
  starts_at: string;
  ends_at: string;
  is_active: number;
}> = [
  {
    code: 'NEPAL2082',
    description: 'Seasonal 10% off any plan',
    discount_type: 'percent',
    value: 10,
    max_redemptions: 500,
    per_user_limit: 1,
    min_amount_npr: 0,
    applies: [],
    starts_at: daysFromNow(-30),
    ends_at: daysFromNow(180),
    is_active: 1
  },
  {
    code: 'CA-FIRM-25',
    description: 'CA firm onboarding 25% off',
    discount_type: 'percent',
    value: 25,
    max_redemptions: 200,
    per_user_limit: 1,
    min_amount_npr: 1000,
    applies: ['firm'],
    starts_at: daysFromNow(-30),
    ends_at: daysFromNow(60),
    is_active: 1
  },
  {
    code: 'NEWYEAR',
    description: 'New Year 15% off (expired sample)',
    discount_type: 'percent',
    value: 15,
    max_redemptions: 300,
    per_user_limit: 1,
    min_amount_npr: 0,
    applies: [],
    starts_at: daysFromNow(-400),
    ends_at: daysFromNow(-30),
    is_active: 0
  }
];

/* Sample discounts (rule-based, no code entry). */
const DISCOUNTS: Array<{
  name: string;
  type: 'percent' | 'fixed';
  value: number;
  scope: 'all' | 'plan' | 'service';
  target_slug: string | null;
  starts_at: string;
  ends_at: string;
  is_active: number;
}> = [
  {
    name: 'Launch offer — 5% off everything',
    type: 'percent',
    value: 5,
    scope: 'all',
    target_slug: null,
    starts_at: '2025-07-01T00:00:00.000Z',
    ends_at: '2026-07-01T00:00:00.000Z',
    is_active: 1
  },
  {
    name: 'Yearly prepay bonus — Rs 1,000 off yearly plans',
    type: 'fixed',
    value: 1000,
    scope: 'all',
    target_slug: null,
    starts_at: '2025-07-01T00:00:00.000Z',
    ends_at: '2026-07-01T00:00:00.000Z',
    is_active: 0
  }
];

/* Pricing items — individual document pricing + custom packages.
   Prototype-inspired editable values. */
const PRICING_ITEMS: Array<{
  slug: string;
  kind: 'document' | 'package';
  name: { en: string; ne: string };
  desc: { en: string; ne: string } | null;
  service_slug: string | null;
  price_npr: number;
  limits: Record<string, number>;
  sort_order: number;
}> = [
  {
    slug: 'court-pack-5',
    kind: 'package',
    name: { en: 'Court Pack — 5 filings', ne: 'अदालत प्याक — ५ फाराम' },
    desc: { en: 'Five court document generations (plaint, written reply, appeal…)', ne: 'पाँच अदालती कागजात उत्पादन (फर्द, जवाफ, पुनरावेदन…)' },
    service_slug: null,
    price_npr: 14999,
    limits: { documents: 5 },
    sort_order: 1
  },
  {
    slug: 'tax-season-10',
    kind: 'package',
    name: { en: 'Tax Season Pack — 10 filings', ne: 'कर सिजन प्याक — १० फाराम' },
    desc: { en: 'Ten tax-return / PAN / VAT document generations', ne: 'दस कर / प्यान / भ्याट कागजात उत्पादन' },
    service_slug: null,
    price_npr: 9999,
    limits: { documents: 10 },
    sort_order: 2
  },
  {
    slug: 'moa-aoa-bulk-10',
    kind: 'package',
    name: { en: 'MOA/AOA Bulk — 10 companies', ne: 'प्रवन्धपत्र बल्क — १० कम्पनी' },
    desc: { en: 'Memorandum + articles for ten companies in one purchase', ne: 'दस कम्पनीका लागि प्रवन्धपत्र एकै खरिदमा' },
    service_slug: null,
    price_npr: 24999,
    limits: { documents: 10 },
    sort_order: 3
  }
];

export async function runPhase6Seed(db: D1Database): Promise<Phase6SeedReport> {
  const report: Phase6SeedReport = {
    gateways: 0,
    servicesPriced: 0,
    plansLimited: 0,
    coupons: 0,
    discounts: 0,
    pricingItems: 0
  };

  /* Marker guard — one-time mapping; admin edits are never clobbered
     (a marker version bump re-derives only because no admin edits can
     exist before launch). */
  const marker = await db
    .prepare(`SELECT value_json FROM system_settings WHERE key = 'phase6_seed_version'`)
    .first<{ value_json: string }>();
  if (marker && marker.value_json === JSON.stringify(PHASE6_SEED_VERSION)) {
    report.skipped = `phase6_seed_version ${PHASE6_SEED_VERSION} already applied`;
    return report;
  }

  const now = new Date().toISOString();

  /* 1 ── Payment gateways (INSERT OR IGNORE by code) ─────────── */
  for (const g of GATEWAYS) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO payment_gateways
           (id, code, name, is_enabled, mode, config_json, note, sort_order, created_at, updated_at)
         VALUES (?,?,?,?, 'sandbox', ?, ?, ?, ?, NULL)`
      )
      .bind(uuid(), g.code, g.name, g.is_enabled, JSON.stringify(g.config), g.note, g.sort_order, now)
      .run();
    if (res.meta.changes > 0) report.gateways++;
  }

  /* 2 ── Service pricing model (one-time derivation) ────────── */
  /* free service → 'free' + unlimited_free=1 (prototype promise:
     unlimited FREE documents);
     specialist one-off engagements → 'pay_per_document' (never
     covered by a subscription);
     every other priced service → 'paid' (advanced documents:
     subscription quota covers them, per-document price applies
     only without an active subscription — exactly the published
     plan matrix). */
  const PER_DOCUMENT_SLUGS = ['trademark', 'liquidation', 'labour-audit'];
  const priced = await db
    .prepare(
      `UPDATE services
          SET pricing_type = CASE
                WHEN is_free = 1 THEN 'free'
                WHEN slug IN (${PER_DOCUMENT_SLUGS.map(() => '?').join(',')}) THEN 'pay_per_document'
                ELSE 'paid' END,
              unlimited_free = CASE WHEN is_free = 1 THEN 1 ELSE 0 END
        WHERE pricing_type IN ('paid','pay_per_document','subscription_included')
          OR pricing_type IS NULL`
    )
    .bind(...PER_DOCUMENT_SLUGS)
    .run();
  report.servicesPriced = priced.meta.changes;

  /* 3 ── Plan limits (only where limits_json IS NULL) ────────── */
  const plans = (
    await db.prepare('SELECT id, slug FROM subscription_plans').all<{ id: string; slug: string }>()
  ).results;
  for (const plan of plans) {
    const cfg = PLAN_LIMITS[plan.slug];
    if (!cfg) continue;
    const res = await db
      .prepare(
        `UPDATE subscription_plans
            SET limits_json = ?, unlimited_usage = ?, renewal_grace_days = ?, trial_days = ?, updated_at = ?
          WHERE id = ? AND limits_json IS NULL`
      )
      .bind(JSON.stringify(cfg.limits), cfg.unlimited, cfg.renewal_grace, cfg.trial, now, plan.id)
      .run();
    if (res.meta.changes > 0) report.plansLimited++;
  }

  /* 4 ── Coupons (update windows + activation when marker changed) ── */
  for (const cp of COUPONS) {
    const res = await db
      .prepare(
        `INSERT INTO coupons
           (id, code, description, discount_type, value, max_redemptions, per_user_limit,
            min_amount_npr, applies_json, starts_at, ends_at, is_active, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)
         ON CONFLICT(code) DO UPDATE SET
           starts_at = excluded.starts_at,
           ends_at = excluded.ends_at,
           is_active = excluded.is_active,
           updated_at = excluded.created_at`
      )
      .bind(
        uuid(),
        cp.code,
        cp.description,
        cp.discount_type,
        cp.value,
        cp.max_redemptions,
        cp.per_user_limit,
        cp.min_amount_npr,
        JSON.stringify(cp.applies),
        cp.starts_at,
        cp.ends_at,
        cp.is_active,
        now
      )
      .run();
    if (res.meta.changes > 0) report.coupons++;
  }

  /* 5 ── Discounts ──────────────────────────────────────────── */
  /* Natural-key guard: a discount is identified by name+scope+target.
     Without it every seed run (boot.ts re-runs seeds on each start)
     inserted ANOTHER copy of the launch offer, and computePrice()
     stacked them — 5% taken once per copy — driving every computed
     price toward zero. */
  for (const d of DISCOUNTS) {
    const exists = await db
      .prepare(
        `SELECT 1 AS one FROM discounts
          WHERE name = ? AND scope = ?
            AND ((target_slug IS NULL AND ? IS NULL) OR target_slug = ?)
          LIMIT 1`
      )
      .bind(d.name, d.scope, d.target_slug, d.target_slug)
      .first();
    if (exists) continue;
    const res = await db
      .prepare(
        `INSERT INTO discounts
           (id, name, type, value, scope, target_slug, starts_at, ends_at, is_active, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,NULL)`
      )
      .bind(uuid(), d.name, d.type, d.value, d.scope, d.target_slug, d.starts_at, d.ends_at, d.is_active, now)
      .run();
    if (res.meta.changes > 0) report.discounts++;
  }

  /* 6 ── Pricing items ──────────────────────────────────────── */
  const serviceIdBySlug = new Map(
    (await db.prepare('SELECT id, slug FROM services').all<{ id: string; slug: string }>())
      .results.map((r) => [r.slug, r.id])
  );
  for (const item of PRICING_ITEMS) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO pricing_items
           (id, slug, kind, name_json, desc_json, service_id, price_npr, limits_json, is_active, sort_order, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,1,?,?,NULL)`
      )
      .bind(
        uuid(),
        item.slug,
        item.kind,
        JSON.stringify(item.name),
        item.desc ? JSON.stringify(item.desc) : null,
        item.service_slug ? serviceIdBySlug.get(item.service_slug) ?? null : null,
        item.price_npr,
        JSON.stringify(item.limits),
        item.sort_order,
        now
      )
      .run();
    if (res.meta.changes > 0) report.pricingItems++;
  }

  /* 7 ── Marker ─────────────────────────────────────────────── */
  await db
    .prepare(
      `INSERT INTO system_settings (key, value_json, type, description, updated_at)
       VALUES ('phase6_seed_version', ?, 'string', 'Phase 6 billing seed marker', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(PHASE6_SEED_VERSION, now)
    .run();

  logLine('info', { message: 'phase6 seed applied', ...report });
  return report;
}
