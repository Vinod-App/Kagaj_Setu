/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Company Merger service card seed.

   Registers ONLY the new "Company Merger" (कम्पनी गाभ्ने / मर्ज गर्ने)
   card in the services catalogue. Idempotent: keyed on slug
   'company-merger'.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

const SERVICE_SLUG = 'company-merger';

const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'amend',
  icon: 'layers',
  title: bi('Company Merger', 'कम्पनी गाभ्ने / मर्ज गर्ने'),
  desc: bi(
    'Complete 5-page Company Merger CAMIS pack under Companies Act 2063 (including Section 51(1) particulars) in Nepali Unicode (Kalimati): Merger Application, Joint Board Meeting, Board Meeting, AGM/EGM Special Resolution & Section 51(1) Return.',
    'कम्पनी ऐन, २०६३ तथा दफा ५१(१) बमोजिम कम्पनी गाभ्ने (मर्ज गर्ने) पूरा ५-पृष्ठको क्यामिस प्याक (Kalimati युनिकोड) — निवेदन पत्र, संयुक्त बोर्ड बैठक, संचालक समितिको बैठक, वार्षिक/विशेष साधारण सभाको निर्णय र दफा ५१(१) बमोजिमको लगत।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 12,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Draft and file a complete statutory company merger suite combining one acquirer and target companies with swap ratio, employee transfer, joint board minutes and Section 51(1) particulars.',
    'गाभ्ने र गाभिने कम्पनीहरूको संयुक्त निर्णय, विशेष साधारण सभा, शेयर आदानप्रदान अनुपात, कर्मचारी स्थानान्तरण र दफा ५१(१) को लगतसहितको पूर्ण मर्जर प्याक तयार गर्न।'
  ),
  eligibility: bi(
    'OCR-registered companies with compatible objectives passing special resolutions to merge under the Companies Act, 2063.',
    'उद्देश्य मिल्दो र कम्पनी ऐन, २०६३ बमोजिम विशेष साधारण सभाबाट मर्जर प्रस्ताव पारित गर्ने दर्ता कम्पनीहरू।'
  ),
  requirements: [
    bi('Acquirer & target company registration, address & PAN details', 'गाभ्ने र गाभिने कम्पनीको दर्ता, ठेगाना र प्यान विवरण'),
    bi('Joint board meeting, board meeting & AGM/EGM schedule', 'संयुक्त बैठक, बोर्ड बैठक र साधारण सभा विवरण'),
    bi('Merger agreement date, auditor & swap ratio', 'मर्जर सम्झौता मिति, लेखापरीक्षक र स्वाप अनुपात'),
    bi('Section 51(1) capital & share particulars', 'दफा ५१(१) बमोजिमको पूँजी तथा शेयर लगत')
  ],
  attachments: [
    bi('Certified AGM/EGM minutes of all merging companies (1/1 copy)', 'सबै कम्पनीको साधारण सभाको प्रमाणित प्रतिलिपि (१/१ थान)'),
    bi('Merger Agreement copy (1 copy)', 'मर्जर/गाभ्ने सम्झौता पत्र (१ थान)'),
    bi('Audited financial statements & AGM reports (1/1 copy)', 'लेखापरीक्षण प्रतिवेदन तथा साधारण सभा प्रतिवेदन (१/१ थान)'),
    bi('Section 51(1) return of all companies (1/1 copy)', 'दफा ५१(१) बमोजिमको लगत (१/१ थान)'),
    bi('Joint Board Resolution & Power of Attorney (1/1 copy)', 'संयुक्त बैठकको निर्णय तथा अख्तियारनामा (१/१ थान)')
  ],
  steps: [
    bi('Import acquirer & target company details', 'गाभ्ने र गाभिने कम्पनीको विवरण आयात गर्नुहोस्'),
    bi('Enter joint board meeting & attorney details', 'संयुक्त बैठक र अख्तियारवाला विवरण भर्नुहोस्'),
    bi('Set board/AGM schedule, auditor & swap ratio', 'सभा मिति, लेखापरीक्षक र स्वाप अनुपात तय गर्नुहोस्'),
    bi('Complete Section 51(1) return & download .docx', 'दफा ५१(१) लगत पूरा गरी .docx डाउनलोड गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('How many pages are generated?', 'कति पृष्ठ तयार हुन्छ?'),
      a: bi(
        'Five pages: Merger Application, Joint Board Meeting, Board Meeting, AGM/EGM Minute, and Section 51(1) Return — all formatted in Kalimati Unicode font.',
        'पाँच पृष्ठः निवेदन पत्र, संयुक्त बैठक, संचालक समितिको बैठक, साधारण सभाको निर्णय र दफा ५१(१) बमोजिमको लगत — सबै Kalimati युनिकोड फन्टमा।'
      )
    }
  ],
  related: ['company-amendment', 'capital-change', 'company-cancellation']
};

export interface CompanyMergerSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

export async function runCompanyMergerCardSeed(db: D1Database): Promise<CompanyMergerSeedReport> {
  const existing = await db
    .prepare('SELECT id FROM services WHERE slug = ?')
    .bind(SERVICE_SLUG)
    .first<{ id: string }>();
  if (existing) return { created: false, service: SERVICE_SLUG, reason: 'card already registered' };

  const categoryId = (
    await db.prepare('SELECT id FROM service_categories WHERE slug = ?').bind(SERVICE.cat).first<{ id: string }>()
  )?.id;
  const officeId = (
    await db.prepare('SELECT id FROM government_offices WHERE short_code = ?').bind(SERVICE.office).first<{ id: string }>()
  )?.id;
  if (!categoryId || !officeId) {
    logLine('warn', { message: 'company-merger-card-seed: FK not resolved', category: SERVICE.cat, office: SERVICE.office });
    return { created: false, service: SERVICE_SLUG, reason: 'FK not resolved' };
  }

  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO services
         (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
          pricing_type, unlimited_free,
          processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
          is_active, sort_order, purpose_json, eligibility_json, attachments_json, related_json,
          created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      SERVICE.slug,
      categoryId,
      officeId,
      SERVICE.icon,
      JSON.stringify(SERVICE.title),
      JSON.stringify(SERVICE.desc),
      JSON.stringify(SERVICE.tag),
      SERVICE.free ? 1 : 0,
      SERVICE.price,
      SERVICE.free ? 'free' : 'paid',
      0,
      SERVICE.mins,
      SERVICE.docs,
      JSON.stringify(SERVICE.requirements),
      JSON.stringify(SERVICE.steps),
      JSON.stringify(SERVICE.faq),
      SERVICE.docs,
      1,
      35,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'company-merger-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
