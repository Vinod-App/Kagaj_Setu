/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Foreign Company Branch Liaison service card seed.

   Registers ONLY the new "Foreign Company Branch Liaison"
   (विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता) card in the services
   catalogue. Idempotent: keyed on slug 'foreign-company-branch-liaison'.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

const SERVICE_SLUG = 'foreign-company-branch-liaison';

const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'company',
  icon: 'globe',
  title: bi(
    'Foreign Company Branch Liaison',
    'विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता'
  ),
  desc: bi(
    'Register a Foreign Company Branch or Liaison Office in Nepal under Companies Act 2063 (Section 154 & Chapter 16, CAMIS Portal) — complete 6-page English pack: Application Form, Board Resolution, Power of Attorney, MOA, AOA, Directors Particulars & Statutory Declaration.',
    'कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ बमोजिम नेपालमा विदेशी कम्पनीको शाखा वा सम्पर्क कार्यालय दर्ता गर्ने पूरा ६-पृष्ठको अङ्ग्रेजी (Times New Roman) क्यामिस प्याक — निवेदन, बोर्ड निर्णय, वारेसनामा, प्रबन्धपत्र, नियमावली, संचालक विवरण र उद्घोषण पत्र।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 12,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Complete statutory filing pack to register a Branch or Liaison Office of a foreign company with the Office of the Company Registrar (OCR / CAMIS) in Nepal.',
    'विदेशी कम्पनीको शाखा वा सम्पर्क कार्यालय कम्पनी रजिष्ट्रारको कार्यालय (OCR / CAMIS) मा दर्ता गर्न आवश्यक सम्पूर्ण ६-पृष्ठको आधिकारिक प्याक।'
  ),
  eligibility: bi(
    'Foreign companies incorporated outside Nepal seeking to establish a Branch or Liaison Office pursuant to Section 154 and Chapter 16 of the Companies Act, 2063 (2006).',
    'कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ बमोजिम नेपालमा शाखा वा सम्पर्क कार्यालय खोल्न चाहने विदेशी कम्पनीहरू।'
  ),
  requirements: [
    bi('Parent company incorporation, registration no. & capital details', 'मुख्य विदेशी कम्पनीको दर्ता, देश र पूँजी विवरण'),
    bi('Nepal office address, representative & commencement date', 'नेपाल कार्यालयको ठेगाना, आधिकारिक प्रतिनिधि र सुरु मिति'),
    bi('Board resolution & Power of Attorney details', 'संचालक समितिको निर्णय र वारेसनामा विवरण'),
    bi('Directors, Managing Director & Company Secretary particulars', 'संचालक, प्रबन्ध संचालक र कम्पनी सचिवको विवरण')
  ],
  attachments: [
    bi('Notarized Certificate of Incorporation', 'दर्ता प्रमाणपत्रको नोटरीकृत प्रतिलिपि'),
    bi('Full MOA & AOA (notarized, with English translation)', 'नोटरीकृत प्रबन्धपत्र तथा नियमावली'),
    bi('Certified Board Resolution & Power of Attorney', 'प्रमाणित बोर्ड निर्णय र वारेसनामा'),
    bi('Directors, MD & Company Secretary particulars', 'संचालक, प्रबन्ध संचालक र सचिवको विवरण'),
    bi('Statutory Declaration of Compliance', 'कानूनी अनुपालन उद्घोषण पत्र'),
    bi('Passport/Citizenship copy of Authorized Representative', 'आधिकारिक प्रतिनिधिको राहदानी/नागरिकता प्रतिलिपि')
  ],
  steps: [
    bi('Import company or enter parent foreign company metadata', 'कम्पनी आयात गर्नुहोस् वा मुख्य कम्पनीको विवरण भर्नुहोस्'),
    bi('Enter Nepal office, representative & commencement details', 'नेपाल कार्यालय र प्रतिनिधिको विवरण भर्नुहोस्'),
    bi('Fill Board Resolution & Power of Attorney details', 'बोर्ड निर्णय र वारेसनामा विवरण भर्नुहोस्'),
    bi('Complete Directors table & download 6-page .docx', 'संचालक तालिका पूरा गरी ६-पृष्ठको .docx डाउनलोड गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which statutory provisions apply?', 'कुन कानूनी व्यवस्था लागू हुन्छ?'),
      a: bi(
        'Registration of foreign company branch and liaison offices is governed by Section 154 and Chapter 16 of the Companies Act, 2063 (2006) of Nepal.',
        'विदेशी कम्पनीको शाखा र सम्पर्क कार्यालय दर्ता कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ बमोजिम हुन्छ।'
      )
    }
  ],
  related: ['company-registration', 'foreign-investment', 'joint-venture']
};

export interface ForeignCompanyBranchLiaisonSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

export async function runForeignCompanyBranchLiaisonSeed(
  db: D1Database
): Promise<ForeignCompanyBranchLiaisonSeedReport> {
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
    logLine('warn', { message: 'foreign-company-branch-liaison-seed: FK not resolved', category: SERVICE.cat, office: SERVICE.office });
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
      34,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'foreign-company-branch-liaison-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
