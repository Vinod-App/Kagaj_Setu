/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Phase 5 seed.

   1. Default compliance rules (annual return, AGM, income tax,
      audit, business renewal) — admin can edit/deactivate them
      later from the Admin Console.
   2. Demo-data hygiene: archive exact duplicate companies left by
      e2e test runs (same owner + same name, oldest kept).
   3. Demo enrichment: capital structure + fiscal year for bare
      demo companies, rule-generated compliance tasks and one
      sample government process (company registration, 10-stage
      template) so the dashboard shows real records.

   Idempotent: rules by slug, tasks by (rule, company, due date),
   process by title, capital only when NULL, dedupe only exact
   active duplicates.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { PROCESS_TEMPLATES } from '../routes/processes';
import { BS_CALENDAR, bsToAd, bsFiscalYear, todayBs } from '../lib/engine/nepali';
import { nextDueDate } from '../routes/compliance';
import type { RuleRow } from '../routes/compliance';

interface SeedReport {
  rules: number;
  tasks: number;
  processes: number;
  archivedDuplicates: number;
  enriched: number;
}

/* ── 1. Default compliance rules ─────────────────────────────── */
const DEFAULT_RULES: Array<{
  slug: string;
  title: { en: string; ne: string };
  description: { en: string; ne: string };
  category: 'annual_return' | 'agm' | 'tax' | 'renewal' | 'audit';
  company_type: string | null;
  anchor: 'fiscal_year_end' | 'registration_anniversary';
  offset_days: number;
  reminder_days: number[];
}> = [
  {
    slug: 'agm-annual',
    title: { en: 'Annual General Meeting (AGM)', ne: 'वार्षिक साधारण सभा' },
    description: {
      en: 'Hold the AGM within six months of the fiscal year end and file the minutes.',
      ne: 'आर्थिक वर्ष समाप्तिको ६ महिनाभित्र साधारण सभा गरी निर्णयपत्र पेश गर्नुहोस्।'
    },
    category: 'agm',
    company_type: null,
    anchor: 'fiscal_year_end',
    offset_days: 150,
    reminder_days: [45, 30, 15, 7, 1]
  },
  {
    slug: 'annual-return-ocr',
    title: { en: 'Annual Return at OCR', ne: 'कम्पनी रजिस्ट्रारमा वार्षिक विवरण' },
    description: {
      en: 'File the company annual return at the Office of the Company Registrar.',
      ne: 'कम्पनी रजिस्ट्रारको कार्यालयमा वार्षिक विवरण पेश गर्नुहोस्।'
    },
    category: 'annual_return',
    company_type: null,
    anchor: 'fiscal_year_end',
    offset_days: 180,
    reminder_days: [45, 30, 15, 7, 1]
  },
  {
    slug: 'income-tax-return',
    title: { en: 'Income Tax Return', ne: 'आयकर रिटर्न' },
    description: {
      en: 'File the annual income tax return with the Inland Revenue Department.',
      ne: 'आन्तरिक राजस्व विभागमा वार्षिक आयकर रिटर्न पेश गर्नुहोस्।'
    },
    category: 'tax',
    company_type: null,
    anchor: 'fiscal_year_end',
    offset_days: 90,
    reminder_days: [30, 15, 7, 1]
  },
  {
    slug: 'audit-report',
    title: { en: 'Annual Audit Report', ne: 'वार्षिक लेखापरीक्षण प्रतिवेदन' },
    description: {
      en: 'Appoint an auditor and complete the annual audit.',
      ne: 'लेखापरीक्षक नियुक्त गरी वार्षिक लेखापरीक्षण गराउनुहोस्।'
    },
    category: 'audit',
    company_type: null,
    anchor: 'fiscal_year_end',
    offset_days: 120,
    reminder_days: [30, 15, 7, 1]
  },
  {
    slug: 'business-renewal',
    title: { en: 'Business Renewal (Ward)', ne: 'व्यवसाय नवीकरण (वडा)' },
    description: {
      en: 'Renew the business registration at the local ward office.',
      ne: 'स्थानीय वडा कार्यालयमा व्यवसाय दर्ता नवीकरण गर्नुहोस्।'
    },
    category: 'renewal',
    company_type: null,
    anchor: 'registration_anniversary',
    offset_days: 0,
    reminder_days: [30, 15, 7, 1]
  }
];

function isoDate(ad: { year: number; month: number; day: number }): string {
  return `${ad.year}-${String(ad.month).padStart(2, '0')}-${String(ad.day).padStart(2, '0')}`;
}

export async function runPhase5Seed(db: D1Database): Promise<SeedReport> {
  const report: SeedReport = { rules: 0, tasks: 0, processes: 0, archivedDuplicates: 0, enriched: 0 };
  const now = new Date().toISOString();

  /* ── 1. Compliance rules (by slug) ────────────────────────── */
  for (const rule of DEFAULT_RULES) {
    const existing = await db.prepare('SELECT id FROM compliance_rules WHERE slug = ?').bind(rule.slug).first();
    if (existing) continue;
    await db
      .prepare(
        `INSERT INTO compliance_rules
           (id, slug, title_json, description_json, category, company_type, anchor, offset_days,
            reminder_days_json, is_active, created_by, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,1,NULL,?,NULL)`
      )
      .bind(
        uuid(),
        rule.slug,
        JSON.stringify(rule.title),
        JSON.stringify(rule.description),
        rule.category,
        rule.company_type,
        rule.anchor,
        rule.offset_days,
        JSON.stringify(rule.reminder_days),
        now
      )
      .run();
    report.rules++;
  }

  /* ── 2. Archive exact duplicate active companies ───────────── */
  const dupes = (
    await db
      .prepare(
        `SELECT owner_user_id, name_en, COUNT(*) AS n
           FROM companies WHERE status = 'active'
          GROUP BY owner_user_id, LOWER(TRIM(name_en))
         HAVING n > 1`
      )
      .all<{ owner_user_id: string; name_en: string; n: number }>()
  ).results;
  for (const d of dupes) {
    const rows = (
      await db
        .prepare("SELECT id FROM companies WHERE owner_user_id = ? AND LOWER(TRIM(name_en)) = LOWER(TRIM(?)) AND status = 'active' ORDER BY created_at ASC")
        .bind(d.owner_user_id, d.name_en)
        .all<{ id: string }>()
    ).results;
    for (const row of rows.slice(1)) {
      await db.prepare("UPDATE companies SET status = 'archived', updated_at = ? WHERE id = ?").bind(now, row.id).run();
      report.archivedDuplicates++;
    }
  }

  /* ── 3. Demo enrichment (demo user's active companies) ─────── */
  const demoUser = await db
    .prepare("SELECT id FROM users WHERE email = 'demo@ekagajsetu.np'")
    .first<{ id: string }>();
  if (!demoUser) {
    logLine('debug', { message: 'phase5-seed: no demo user, skipping enrichment' });
    return report;
  }

  const companies = (
    await db
      .prepare("SELECT id, name_en, company_type, incorporated_at, authorized_capital, paid_up_capital, fiscal_year FROM companies WHERE owner_user_id = ? AND status = 'active' ORDER BY created_at ASC")
      .bind(demoUser.id)
      .all<{
        id: string;
        name_en: string;
        company_type: string | null;
        incorporated_at: string | null;
        authorized_capital: number | null;
        paid_up_capital: number | null;
        fiscal_year: string | null;
      }>()
  ).results;

  if (companies.length === 0) return report;

  /* Capital + fiscal year for bare demo rows (only when NULL). */
  for (const co of companies) {
    if (co.authorized_capital === null && co.paid_up_capital === null) {
      const cap = 10_000_000 + Math.floor(Math.random() * 40) * 1_000_000;
      await db
        .prepare('UPDATE companies SET authorized_capital = ?, issued_capital = ?, paid_up_capital = ?, fiscal_year = COALESCE(fiscal_year, ?), updated_at = ? WHERE id = ?')
        .bind(cap, Math.round(cap * 0.6), Math.round(cap * 0.5), bsFiscalYear(todayBs()), now, co.id)
        .run();
      report.enriched++;
    } else if (co.fiscal_year === null) {
      await db.prepare('UPDATE companies SET fiscal_year = ?, updated_at = ? WHERE id = ?').bind(bsFiscalYear(todayBs()), now, co.id).run();
      report.enriched++;
    }
  }

  /* Compliance tasks from rules for the first two companies. */
  const rules = (
    await db.prepare('SELECT * FROM compliance_rules WHERE is_active = 1').all<RuleRow>()
  ).results;
  for (const co of companies.slice(0, 2)) {
    for (const rule of rules) {
      if (rule.company_type && rule.company_type !== co.company_type) continue;
      const due = nextDueDate(rule, { id: co.id, owner_user_id: demoUser.id, company_type: co.company_type, incorporated_at: co.incorporated_at });
      if (!due) continue;
      const existing = await db
        .prepare('SELECT id FROM compliance_tasks WHERE rule_id = ? AND company_id = ? AND due_date = ?')
        .bind(rule.id, co.id, due)
        .first();
      if (existing) continue;
      const title = JSON.parse(rule.title_json) as { en: string; ne: string };
      const reminderDays = JSON.parse(rule.reminder_days_json) as number[];
      await db
        .prepare(
          `INSERT INTO compliance_tasks
             (id, user_id, company_id, rule_id, title, title_ne, category, due_date, status,
              reminder_days_before, source, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,'pending',?,'rule',?,?)`
        )
        .bind(uuid(), demoUser.id, co.id, rule.id, title.en, title.ne, rule.category, due, reminderDays.length > 0 ? Math.min(...reminderDays) : 7, now, now)
        .run();
      report.tasks++;
    }
  }

  /* Two manual demo tasks with near dates so the checklist shows
     real due_soon / overdue states (idempotent by title+company). */
  const first = companies[0];
  const addDays = (iso: string, days: number): string => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const todayIso = new Date().toISOString().slice(0, 10);
  const manualDemoTasks: Array<{ title: string; title_ne: string; category: string; due: string; reminder: number }> = [
    { title: 'VAT return (monthly)', title_ne: 'भ्याट रिटर्न (मासिक)', category: 'tax', due: addDays(todayIso, 7), reminder: 15 },
    { title: 'Business renewal (ward)', title_ne: 'व्यवसाय नवीकरण (वडा)', category: 'renewal', due: addDays(todayIso, -5), reminder: 30 }
  ];
  for (const t of manualDemoTasks) {
    const existingManual = await db
      .prepare('SELECT id FROM compliance_tasks WHERE company_id = ? AND title = ?')
      .bind(first.id, t.title)
      .first();
    if (existingManual) continue;
    await db
      .prepare(
        `INSERT INTO compliance_tasks
           (id, user_id, company_id, rule_id, title, title_ne, category, due_date, status,
            reminder_days_before, source, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,'pending',?,'manual',?,?)`
      )
      .bind(uuid(), demoUser.id, first.id, null, t.title, t.title_ne, t.category, t.due, t.reminder, now, now)
      .run();
    report.tasks++;
  }

  /* One sample government process for the first company. */
  const processTitle = `Company Registration — ${first.name_en}`;
  const existingProcess = await db
    .prepare('SELECT id FROM government_processes WHERE company_id = ? AND title = ?')
    .bind(first.id, processTitle)
    .first();
  if (!existingProcess) {
    const pid = uuid();
    await db
      .prepare(
        `INSERT INTO government_processes
           (id, user_id, company_id, title, process_type, status, current_milestone_no, deadline, created_at, updated_at)
         VALUES (?,?,?,?,?,'in_progress',5,?,?,?)`
      )
      .bind(pid, demoUser.id, first.id, processTitle, 'company_registration', isoDate(bsToAd({ year: todayBs().year, month: 10, day: 15 })), now, now)
      .run();

    const template = PROCESS_TEMPLATES.company_registration.milestones;
    let no = 0;
    for (const m of template) {
      no += 1;
      /* Demo state: steps 1-4 done, step 5 in progress, rest pending. */
      const status = no <= 4 ? 'done' : no === 5 ? 'in_progress' : 'pending';
      await db
        .prepare('INSERT INTO process_milestones (id, process_id, milestone_no, title, title_ne, status, completed_at, completed_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(uuid(), pid, no, m.en, m.ne, status, status === 'done' ? now : null, status === 'done' ? demoUser.id : null, now)
        .run();
    }
    await db
      .prepare('INSERT INTO process_events (id, process_id, user_id, event_type, detail_json, created_at) VALUES (?,?,?,?,?,?)')
      .bind(uuid(), pid, demoUser.id, 'process.created', JSON.stringify({ title: processTitle, process_type: 'company_registration', milestones: template.length }), now)
      .run();
    report.processes++;
  }

  return report;
}
