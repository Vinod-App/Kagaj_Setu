/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Public to Private Conversion service card seed.

   Registers ONLY the new "Public to Private Conversion"
   (पब्लिकबाट प्राइभेट कम्पनीमा परिणत) card in the services catalogue.
   Idempotent: keyed on slug 'public-to-private'; never overwrites
   or modifies any other service card.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

const SERVICE_SLUG = 'public-to-private';

const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'amend',
  icon: 'building',
  title: bi(
    'Public to Private Conversion',
    'पब्लिकबाट प्राइभेट कम्पनीमा परिणत'
  ),
  desc: bi(
    'Convert a public limited company into a private limited company under Companies Act 2063 (Section 14 & Section 21) — 3-page CAMIS pack: Application Letter, EGM Minute (with Role-based attendance) and three-column comparative MOA/AOA Amendment Tables (तिनमहले).',
    'कम्पनी ऐन, २०६३ को दफा १४ तथा दफा २१ बमोजिम पब्लिक लिमिटेड कम्पनीलाई प्राइभेट लिमिटेड कम्पनीमा परिणत गर्ने पूरा ३-पृष्ठको क्यामिस प्याक — निवेदन पत्र, विशेष साधारण सभाको निर्णय (पद सहितको उपस्थिति तालिका) र प्रबन्धपत्र/नियमावलीको तिनमहले तुलनात्मक तालिका।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 8,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Legally convert an existing public limited company into a private limited company with streamlined governance, share transfer restrictions and updated MOA/AOA filed through CAMIS.',
    'पब्लिक लिमिटेड कम्पनीलाई प्राइभेट लिमिटेड कम्पनीमा कानुनी रूपमा परिणत गरी संशोधित प्रबन्धपत्र तथा नियमावली क्यामिसमार्फत अभिलेखन गर्न।'
  ),
  eligibility: bi(
    'OCR-registered public limited companies fulfilling Companies Act 2063 Section 14 conditions and passing a special resolution at an Extraordinary General Meeting (EGM).',
    'कम्पनी ऐन, २०६३ को दफा १४ का शर्त पूरा गर्ने र विशेष साधारण सभाबाट विशेष प्रस्ताव पारित गर्ने पब्लिक लिमिटेड कम्पनीहरू।'
  ),
  requirements: [
    bi('Old & proposed new company name (प्रा.लि.)', 'साबिक र प्रस्तावित नयाँ कम्पनीको नाम (प्रा.लि.)'),
    bi('Registration no., PAN & registered address', 'दर्ता नं., प्यान नं. र दर्ता ठेगाना'),
    bi('EGM date, time, shareholder count & paid-up capital', 'विशेष साधारण सभाको मिति, समय, शेयरधनी संख्या र चुक्ता पूँजी'),
    bi('Attending shareholders / officers (Name & Role)', 'उपस्थित शेयरधनी / पदाधिकारीको नाम र पद'),
    bi('Three-column comparative MOA & AOA clauses', 'प्रबन्धपत्र र नियमावलीका तिनमहले संशोधन विवरण')
  ],
  attachments: [
    bi('Certified copy of EGM Minute (1 copy)', 'विशेष साधारण सभाको माइन्युटको प्रमाणित प्रतिलिपि (१ थान)'),
    bi('Comparative MOA/AOA three-column table (1/1 copy)', 'संशोधित प्रबन्धपत्र र नियमावलीको तिनमहले विवरण (१/१ थान)'),
    bi('Updated MOA & AOA signed on every page (2/2 copies)', 'अद्यावधिक प्रबन्धपत्र र नियमावली (२/२ प्रति)'),
    bi('Shareholder register (Section 46) certified copy (1 copy)', 'अद्यावधिक शेयरवालाको दर्ता किताब (१ थान)'),
    bi('Board declaration of no creditor claims (1 copy)', 'साहु/ऋणदाताको दाबी नरहेको उद्घोषण पत्र (१ थान)'),
    bi('Fee payment voucher / online receipt (1 copy)', 'दस्तुर भुक्तानी भौचर / अनलाइन रसिद (१ थान)')
  ],
  steps: [
    bi('Import company or enter filing metadata', 'कम्पनी आयात गर्नुहोस् वा विवरण भर्नुहोस्'),
    bi('Add EGM date, time & capital clauses', 'सभा मिति, समय र पूँजी विवरण राख्नुहोस्'),
    bi('Enter attending shareholders / officers (Name & Role)', 'उपस्थित शेयरधनी/पदाधिकारीको नाम र पद राख्नुहोस्'),
    bi('Review MOA/AOA three-column tables & download .docx', 'तिनमहले तालिका समीक्षा गरी .docx डाउनलोड गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which statutory sections apply?', 'कुन कानूनी दफा लागू हुन्छ?'),
      a: bi(
        'Conversion is governed by Section 14(1)–(2) and the MOA/AOA amendment by Section 21 of the Companies Act, 2063.',
        'कम्पनी ऐन, २०६३ को दफा १४(१)–(२) र प्रबन्धपत्र/नियमावली संशोधन दफा २१ बमोजिम हुन्छ।'
      )
    }
  ],
  related: ['company-amendment', 'name-change', 'capital-change']
};

export interface PublicToPrivateCardSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

export async function runPublicToPrivateCardSeed(db: D1Database): Promise<PublicToPrivateCardSeedReport> {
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
    logLine('warn', { message: 'public-to-private-card-seed: FK not resolved', category: SERVICE.cat, office: SERVICE.office });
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
      32,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'public-to-private-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
