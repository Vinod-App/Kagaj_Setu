/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — FDI Project Proposal Nepal service card seed.

   Registers ONLY 'fdi-project-proposal-nepal' in the services
   catalogue (INSERT OR IGNORE, never overwrites admin edits).
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

const SERVICE_SLUG = 'fdi-project-proposal-nepal';

const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'company',
  icon: 'globe',
  title: bi('FDI Project Proposal Nepal', 'वैदेशिक लगानी परियोजना प्रस्ताव (FDI Project Proposal Nepal)'),
  desc: bi(
    'FITTA-compliant English FDI Project Proposal (.docx, Times New Roman, Navy #1E3A8A headers, A4) with Executive Summary, Investor Profile, Market & Technical Plans, HR Matrix, Project Cost & Financing, 5-Year P&L, KPIs, ESG, Implementation Schedule & Declaration.',
    'विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन (FITTA) बमोजिम तयार गरिएको पूर्ण अंग्रेजी वैदेशिक लगानी परियोजना प्रस्ताव (.docx, Times New Roman, A4) — कार्यकारी सारांश, लगानीकर्ता विवरण, बजार/प्राविधिक योजना, जनशक्ति, ५-वर्षे प्रक्षेपण र कार्यान्वयन तालिका सहित।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 20,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Prepare a structured Foreign Direct Investment approval proposal under FITTA, Government of Nepal, ready for submission to DOI / IBN and Nepal Rastra Bank.',
    'नेपाल सरकार (उद्योग विभाग / लगानी बोर्ड) र नेपाल राष्ट्र बैंकमा पेश गर्न FITTA बमोजिमको वैदेशिक लगानी परियोजना प्रस्ताव तयार गर्न।'
  ),
  eligibility: bi(
    'Foreign investors, joint-venture partners, and Nepali consultants preparing an FDI approval application under FITTA, 2019.',
    'वैदेशिक लगानी स्वीकृतिका लागि आवेदन तयार गर्ने विदेशी लगानीकर्ता, संयुक्त उद्यम साझेदार वा परामर्शदाताहरू।'
  ),
  requirements: [
    bi('Proposed company name, address, site, sector & scale', 'प्रस्तावित कम्पनीको नाम, ठेगाना, क्षेत्र र स्तर'),
    bi('Foreign & local investor profiles and shareholding %', 'विदेशी र स्थानीय लगानीकर्ताको विवरण तथा शेयर प्रतिशत'),
    bi('Machinery list, HR employment matrix & utilities', 'मेसिनरी सूची, जनशक्ति तालिका र पूर्वाधार विवरण'),
    bi('Project cost breakdown, financing plan & 5-year P&L', 'परियोजना लागत, वित्तीय स्रोत र ५-वर्षे प्रक्षेपण'),
    bi('Environmental impact, implementation schedule & signatory', 'वातावरणीय प्रभाव, कार्यान्वयन तालिका र हस्ताक्षरकर्ता')
  ],
  attachments: [
    bi('Investor incorporation/passport documents', 'लगानीकर्ताको दर्ता वा राहदानी कागजात'),
    bi('Joint Venture Agreement (if applicable)', 'संयुक्त उद्यम सम्झौता (लागू भएमा)'),
    bi('Financial commitment / bank reference letter', 'वित्तीय प्रतिबद्धता / बैंक सिफारिस पत्र')
  ],
  steps: [
    bi('Enter project particulars & executive summary', 'परियोजना विवरण र कार्यकारी सारांश भर्नुहोस्'),
    bi('Add foreign & local investor profiles', 'विदेशी र स्थानीय लगानीकर्ताको विवरण भर्नुहोस्'),
    bi('Fill project scope, market, technical & machinery details', 'बजार, प्राविधिक योजना र मेसिनरी विवरण भर्नुहोस्'),
    bi('Complete HR matrix, cost & means of financing', 'जनशक्ति, परियोजना लागत र वित्तीय स्रोत भर्नुहोस्'),
    bi('Enter 5-year P&L, KPIs, ESG, schedule & download .docx', '५-वर्षे P&L, KPI, तालिका पूरा गरी .docx डाउनलोड गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('What format is generated?', 'कुन ढाँचामा कागजात तयार हुन्छ?'),
      a: bi(
        'A formatted A4 English .docx in Times New Roman with Navy (#1E3A8A) headers, zebra-striped tables, and soft-blue total rows matching FDI_Project_Proposal_Nepal.docx.',
        'Times New Roman फन्ट, Navy (#1E3A8A) हेडर र A4 लेआउटमा FITTA अनुरुपको पूर्ण अंग्रेजी .docx तयार हुन्छ।'
      )
    }
  ],
  related: ['foreign-investment', 'joint-venture', 'foreign-company-branch-liaison']
};

export interface FdiProposalSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

export async function runFdiProjectProposalCardSeed(db: D1Database): Promise<FdiProposalSeedReport> {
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
    logLine('warn', { message: 'fdi-project-proposal-card-seed: FK not resolved', category: SERVICE.cat, office: SERVICE.office });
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
      37,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'fdi-project-proposal-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
