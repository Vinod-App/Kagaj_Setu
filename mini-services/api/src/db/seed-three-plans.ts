/* ═══════════════════════════════════════════════════════════════
   Three-plan model migration — Free / Daily / Monthly.

   Restructures the public subscription catalogue to exactly three
   plans (weekly, yearly and every other legacy plan are hidden
   from the public pricing interface):

     FREE      price 0 · 1 free document per Nepal calendar day ·
               free service cards only · eKagajSetu watermark · 1 seat
     DAILY     NPR 1,000 · 1 day validity · 5 documents per active
               subscription day · every service card
     MONTHLY   NPR 14,000 · 30 days validity · 150 documents per
               subscription period · every service card

   All values are EDITABLE SEED VALUES — admins own them from here
   on through the Pricing & Plans manager.

   Idempotency: marker-guarded by system_settings
   'three_plans_seed_version'. Existing ACTIVE subscriptions are
   never touched (terms of an already running subscription stay
   exactly as purchased); legacy plans are only deactivated so no
   NEW subscription can be created on them.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';

const THREE_PLANS_SEED_VERSION = '2026-06-07.3';

export interface ThreePlansSeedReport {
  freeUpdated: number;
  dailyUpserted: boolean;
  monthlyUpserted: boolean;
  legacyHidden: number;
  servicesUnlimitedCleared: number;
  skipped?: string;
}

/* ── Free plan ────────────────────────────────────────────────── */
const FREE_PLAN = {
  slug: 'free',
  name: { en: 'Free', ne: 'निःशुल्क' },
  tagline: { en: 'One document every day, free forever', ne: 'हरेक दिन एउटा कागजात, सधैं निःशुल्क' },
  badge: null as { en: string; ne: string } | null,
  price: { daily: 0, weekly: 0, monthly: 0, yearly: 0 },
  quota: { daily: '1 document / day', monthly: '1 document / day' },
  features: [
    { en: 'One free document generation per day', ne: 'दिनको एक निःशुल्क कागजात उत्पादन' },
    { en: 'One document from any eligible Free Service Card per Nepal calendar day', ne: 'नेपाली क्यालेन्डर दिनको एउटा निःशुल्क सेवा कार्डबाट एक कागजात' },
    { en: 'Free document services only', ne: 'निःशुल्क कागजात सेवा मात्र' },
    { en: 'eKagajSetu logo watermark on generated documents', ne: 'उत्पादित कागजातमा कागज सेतु लोगो वाटरमार्क' },
    { en: 'Daily remaining document quota display', ne: 'दैनिक बाँकी कोटा देखाउने' },
    { en: '1 user seat', ne: '१ प्रयोगकर्ता' }
  ],
  excluded: [
    { en: 'Paid Service Cards', ne: 'शुल्क लाग्ने सेवा कार्ड' },
    { en: 'DOCX export', ne: 'DOCX निर्यात' }
  ],
  highlight: 0,
  limits: {
    advanced_monthly: 0,
    advanced_daily: 0,
    free_daily: 1,
    seats: 1,
    clients: 3,
    pdf_daily: 1,
    docx: 0,
    total_daily: 0,
    total_period: 0,
    watermark: 1
  },
  duration_days: null as number | null
};

/* ── Daily subscription ───────────────────────────────────────── */
const DAILY_PLAN = {
  slug: 'daily',
  name: { en: 'Daily Subscription', ne: 'दैनिक सदस्यता' },
  tagline: { en: 'All documents, one busy day at a time', ne: 'सबै कागजात, एक व्यस्त दिनको लागि' },
  badge: { en: '1 day pass', ne: '१ दिनको पास' },
  price: { daily: 1000, weekly: 0, monthly: 0, yearly: 0 },
  quota: { daily: '5 documents / day', monthly: '5 documents / day' },
  features: [
    { en: 'Access to all document services', ne: 'सबै कागजात सेवाहरूमा पहुँच' },
    { en: 'Generate from both Free and Paid Service Cards', ne: 'निःशुल्क र शुल्क दुवै सेवा कार्डबाट उत्पादन' },
    { en: '5 documents per active subscription day', ne: 'सक्रिय सदस्यताको प्रत्येक दिन ५ कागजात' },
    { en: 'No additional per-document charge while active', ne: 'सदस्यता सक्रिय रहुन्जेल प्रति-कागजात शुल्क छैन' },
    { en: 'PDF and DOCX download', ne: 'PDF र DOCX डाउनलोड' },
    { en: 'Daily quota and expiry display', ne: 'दैनिक कोटा र म्याद देखाउने' }
  ],
  excluded: [
    { en: 'Per-document purchases beyond the daily quota', ne: 'दैनिक कोटाभन्दा बाहिरको प्रति-कागजात खरिद' }
  ],
  highlight: 0,
  limits: {
    advanced_monthly: -1,
    advanced_daily: 5,
    free_daily: 5,
    seats: 1,
    clients: 3,
    pdf_daily: -1,
    docx: 1,
    total_daily: 5,
    total_period: 0,
    watermark: 0
  },
  duration_days: 1
};

/* ── Monthly subscription ─────────────────────────────────────── */
const MONTHLY_PLAN = {
  slug: 'monthly',
  name: { en: 'Monthly Subscription', ne: 'मासिक सदस्यता' },
  tagline: { en: 'The full paperwork desk for a month', ne: 'एक महिनाको पूरा कागज कार्यालय' },
  badge: { en: 'Best value', ne: 'सस्तो छनोट' },
  price: { daily: 0, weekly: 0, monthly: 14000, yearly: 0 },
  quota: { monthly: '150 documents / 30 days' },
  features: [
    { en: 'Access to all document services', ne: 'सबै कागजात सेवाहरूमा पहुँच' },
    { en: 'Generate from both Free and Paid Service Cards', ne: 'निःशुल्क र शुल्क दुवै सेवा कार्डबाट उत्पादन' },
    { en: '150 documents per subscription period', ne: 'प्रत्येक सदस्यता अवधिमा १५० कागजात' },
    { en: 'No additional per-document charge while active', ne: 'सदस्यता सक्रिय रहुन्जेल प्रति-कागजात शुल्क छैन' },
    { en: 'PDF and DOCX download', ne: 'PDF र DOCX डाउनलोड' },
    { en: 'Monthly quota and expiry display', ne: 'मासिक कोटा र म्याद देखाउने' }
  ],
  excluded: [
    { en: 'Per-document purchases beyond the period quota', ne: 'अवधि कोटाभन्दा बाहिरको प्रति-कागजात खरिद' }
  ],
  highlight: 1,
  limits: {
    advanced_monthly: -1,
    advanced_daily: -1,
    free_daily: -1,
    seats: 1,
    clients: 3,
    pdf_daily: -1,
    docx: 1,
    total_daily: 0,
    total_period: 150,
    watermark: 0
  },
  duration_days: 30
};

const LEGACY_PLAN_SLUGS = ['starter', 'firm', 'enterprise', 'weekly', 'yearly'];

export async function runThreePlansSeed(db: D1Database): Promise<ThreePlansSeedReport> {
  const report: ThreePlansSeedReport = {
    freeUpdated: 0,
    dailyUpserted: false,
    monthlyUpserted: false,
    legacyHidden: 0,
    servicesUnlimitedCleared: 0
  };

  const marker = await db
    .prepare(`SELECT value_json FROM system_settings WHERE key = 'three_plans_seed_version'`)
    .first<{ value_json: string }>();
  if (marker && marker.value_json === JSON.stringify(THREE_PLANS_SEED_VERSION)) {
    report.skipped = `three_plans_seed_version ${THREE_PLANS_SEED_VERSION} already applied`;
    return report;
  }

  const now = new Date().toISOString();

  /* 1 ── FREE plan rewrite (the row always exists from the base
     seed; its values become the admin-owned Free configuration) */
  const freeRes = await db
    .prepare(
      `UPDATE subscription_plans SET
          name_json = ?, tagline_json = ?, badge_json = NULL,
          price_daily = 0, price_weekly = 0, price_monthly = 0, price_yearly = 0,
          quota_json = ?, features_json = ?, excluded_json = ?,
          highlight = 0, sort_order = 0, is_active = 1,
          duration_days = NULL, unlimited_usage = 0,
          limits_json = ?, renewal_grace_days = 0, trial_days = 0,
          updated_at = ?
        WHERE slug = 'free'`
    )
    .bind(
      JSON.stringify(FREE_PLAN.name),
      JSON.stringify(FREE_PLAN.tagline),
      JSON.stringify(FREE_PLAN.quota),
      JSON.stringify(FREE_PLAN.features),
      JSON.stringify(FREE_PLAN.excluded),
      JSON.stringify(FREE_PLAN.limits),
      now
    )
    .run();
  report.freeUpdated = freeRes.meta.changes;

  /* 2 ── DAILY + MONTHLY upsert (natural key: slug) */
  for (const plan of [DAILY_PLAN, MONTHLY_PLAN]) {
    await db
      .prepare(
        `INSERT INTO subscription_plans
           (id, slug, name_json, tagline_json, badge_json, price_daily, price_weekly, price_monthly, price_yearly,
            quota_json, features_json, excluded_json, highlight, sort_order, is_active, duration_days,
            unlimited_usage, limits_json, renewal_grace_days, auto_renew_default, trial_days, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)
         ON CONFLICT(slug) DO UPDATE SET
           name_json = excluded.name_json,
           tagline_json = excluded.tagline_json,
           badge_json = excluded.badge_json,
           price_daily = excluded.price_daily,
           price_weekly = excluded.price_weekly,
           price_monthly = excluded.price_monthly,
           price_yearly = excluded.price_yearly,
           quota_json = excluded.quota_json,
           features_json = excluded.features_json,
           excluded_json = excluded.excluded_json,
           highlight = excluded.highlight,
           sort_order = excluded.sort_order,
           is_active = excluded.is_active,
           duration_days = excluded.duration_days,
           unlimited_usage = excluded.unlimited_usage,
           limits_json = excluded.limits_json,
           renewal_grace_days = excluded.renewal_grace_days,
           trial_days = excluded.trial_days,
           updated_at = excluded.created_at`
      )
      .bind(
        uuid(),
        plan.slug,
        JSON.stringify(plan.name),
        JSON.stringify(plan.tagline),
        JSON.stringify(plan.badge),
        plan.price.daily,
        plan.price.weekly,
        plan.price.monthly,
        plan.price.yearly,
        JSON.stringify(plan.quota),
        JSON.stringify(plan.features),
        JSON.stringify(plan.excluded),
        plan.highlight,
        plan.slug === 'daily' ? 1 : 2,
        1,
        plan.duration_days,
        0,
        JSON.stringify(plan.limits),
        0,
        0,
        0,
        now
      )
      .run();
    if (plan.slug === 'daily') report.dailyUpserted = true;
    if (plan.slug === 'monthly') report.monthlyUpserted = true;
  }

  /* 3 ── Hide every other plan (weekly / yearly / legacy tiers).
     Deactivation — never deletion — so subscribers already running
     on a legacy plan keep their purchased terms untouched. They
     are pushed to fixed high sort positions so the admin console
     lists the three live plans first. */
  const legacySort: Record<string, number> = { starter: 91, firm: 92, enterprise: 93, weekly: 94, yearly: 95 };
  for (const slug of LEGACY_PLAN_SLUGS) {
    const res = await db
      .prepare(`UPDATE subscription_plans SET is_active = 0, sort_order = ?, updated_at = ? WHERE slug = ?`)
      .bind(legacySort[slug] ?? 99, now, slug)
      .run();
    report.legacyHidden += res.meta.changes;
  }

  /* 4 ── Free service cards: the old "unlimited free generation"
     promise conflicts with the 1-per-day Free quota — the plan
     (not the service row) now owns the free allowance. */
  const cleared = await db
    .prepare(`UPDATE services SET unlimited_free = 0 WHERE pricing_type = 'free' AND unlimited_free = 1`)
    .run();
  report.servicesUnlimitedCleared = cleared.meta.changes;

  /* 5 ── Marker */
  await db
    .prepare(
      `INSERT INTO system_settings (key, value_json, type, description, updated_at)
       VALUES ('three_plans_seed_version', ?, 'string', 'Three-plan model (Free/Daily/Monthly) seed marker', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(THREE_PLANS_SEED_VERSION, now)
    .run();

  logLine('info', { message: 'three-plans seed applied', ...report });
  return report;
}
