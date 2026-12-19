/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Initial Information & Share Distribution service
   card seed.

   Registers the NEW "Initial Information and Share Distribution"
   (कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड) card — the
   CAMIS compliance pack service — in the public services
   catalogue so it appears in BOTH surfaces that share the same
   catalogue:

     • Public Portal → All Services
     • Visitor Dashboard → Generate Document picker

   The card opens its own dedicated visitor-driven auto-generator
   (src/arena/screens/InitialInfoShare.tsx → POST /api/v1/
   initial-info-share/generate); no template rows are created.

   Idempotent: keyed on the unique service slug — an existing row
   is never duplicated or modified, and no other service card is
   touched.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'initial-info-share';

/* The card content (mirrors src/arena/lib/data.ts byte-for-byte) */
const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'company',
  icon: 'file-stack',
  title: bi(
    'Initial Information and Share Distribution',
    'कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड'
  ),
  desc: bi(
    'The complete CAMIS compliance pack — कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्ति निर्णय, संचालक समितिको बैठक माइन्युट, CAMIS निवेदन पत्र, १२-महले शेयरवालाको दर्ता किताब (दफा ४६ उपदफा १) र लगानीको श्रोत फारम — auto-filled from your company, shareholder and investor details.',
    'पूरा क्यामिस अनुपालन प्याक — कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्ति निर्णय, संचालक समितिको बैठक माइन्युट, क्यामिस निवेदन पत्र, १२-महले शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) र लगानीको श्रोत फारम — कम्पनी, शेयरधनी र लगानीकर्ता विवरणबाट स्वतः तयार।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 8,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Submit the company establishment information, initial share allotment and the updated share register to the Office of the Company Registrar through the CAMIS online system.',
    'कम्पनी स्थापनाको जानकारी, शुरु शेयर बाँडफाँड र अद्यावधिक शेयर लगत कम्पनी रजिष्ट्रारको कार्यालयको क्यामिस अनलाइन प्रणालीमा पेश गर्ने।'
  ),
  eligibility: bi(
    'Companies registered at the Office of the Company Registrar that must file their incorporation information, initial share allotment and share register under Companies Act 2063.',
    'कम्पनी ऐन २०६३ बमोजिम कम्पनी स्थापनाको जानकारी, शुरु शेयर बाँडफाँड र शेयर लगत पेश गर्नुपर्ने दर्ता भएका कम्पनीहरू।'
  ),
  requirements: [
    bi('Company registration, PAN & contact details', 'कम्पनी दर्ता नं., प्यान र सम्पर्क विवरण'),
    bi('Meeting & application dates (BS)', 'बैठक तथा निवेदन मितिहरू (वि.सं.)'),
    bi('Chairperson, authorized person & certifying details', 'अध्यक्ष, अख्तियारप्राप्त र प्रमाणित गर्नेको विवरण'),
    bi('Auditor name & ICAN licence no.', 'लेखापरीक्षकको नाम तथा आइक्यान दर्ता नं.'),
    bi('Shareholder details (12-column register)', 'शेयरधनी विवरण (१२ महले दर्ता किताब)'),
    bi('Investor & source-of-fund details', 'लगानीकर्ता तथा लगानीको श्रोत विवरण')
  ],
  attachments: [
    bi('Company registration certificate copy', 'कम्पनी दर्ता प्रमाणपत्रको प्रतिलिपि'),
    bi('MOA & AOA copy', 'प्रवन्धपत्र तथा नियमावलीको प्रतिलिपि'),
    bi('PAN certificate copy', 'प्यान प्रमाणपत्रको प्रतिलिपि'),
    bi("Auditor's consent letter", 'लेखापरीक्षकको सहमति पत्र')
  ],
  steps: [
    bi('Fill the company, dates, chairperson & auditor details', 'कम्पनी, मिति, अध्यक्ष र लेखापरीक्षक विवरण भर्नुहोस्'),
    bi('Add shareholders & investors — totals auto-sum', 'शेयरधनी र लगानीकर्ता थप्नुहोस् — जम्मा स्वतः गणना हुन्छ'),
    bi('Preview the six-page CAMIS pack live', '६ पृष्ठको क्यामिस प्याक पूर्वावलोकन गर्नुहोस्'),
    bi('Download the .docx, sign & file via CAMIS', '.docx डाउनलोड गरी हस्ताक्षर गरेर क्यामिसमा पेश गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which documents are included?', 'कुन कागजातहरू समावेश छन्?'),
      a: bi(
        'Six documents: the incorporation & initial share allotment minute, the auditor appointment decision (Companies Act 2063 दफा १११), the board meeting minute, the CAMIS application letter, the 12-column shareholder register book (दफा ४६ उपदफा १) and the investment source form.',
        'छ कागजात: कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्ति निर्णय (कम्पनी ऐन २०६३ दफा १११), संचालक समितिको बैठक निर्णय, क्यामिस निवेदन पत्र, १२ महले शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) र लगानीको श्रोत फारम।'
      )
    },
    {
      q: bi('Are totals computed automatically?', 'जम्मा रकम स्वतः गणना हुन्छ?'),
      a: bi(
        'Yes — the कित्ता, paid, unpaid and investment totals are auto-summed from your shareholder and investor rows and printed in the जम्मा rows.',
        'हो — कित्ता, चुक्ता, बाँकी र लगानी रकम शेयरधनी तथा लगानीकर्ता पंक्तिबाट स्वतः जोडिई जम्मा महलमा छापिन्छ।'
      )
    }
  ],
  related: ['company-registration-application', 'company-registration', 'capital-change']
};

export interface InitialInfoCardSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

/** Insert the service card (slug-keyed — idempotent, never overwrites). */
export async function runInitialInfoCardSeed(db: D1Database): Promise<InitialInfoCardSeedReport> {
  const existing = await db
    .prepare('SELECT id FROM services WHERE slug = ?')
    .bind(SERVICE_SLUG)
    .first<{ id: string }>();
  if (existing) return { created: false, service: SERVICE_SLUG, reason: 'card already registered' };

  const categoryId = (
    await db.prepare("SELECT id FROM service_categories WHERE slug = ?").bind(SERVICE.cat).first<{ id: string }>()
  )?.id;
  const officeId = (
    await db.prepare("SELECT id FROM government_offices WHERE short_code = ?").bind(SERVICE.office).first<{ id: string }>()
  )?.id;
  if (!categoryId || !officeId) {
    logLine('warn', { message: 'initial-info-card-seed: FK not resolved (base seed missing?)', category: SERVICE.cat, office: SERVICE.office });
    return { created: false, service: SERVICE_SLUG, reason: 'FK not resolved' };
  }

  /* sort_order 30 — a clean append at the end of the catalogue;
     every other card's ordering stays exactly as before. */
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO services
         (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
          processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
          is_active, sort_order, purpose_json, eligibility_json, attachments_json, related_json,
          created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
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
      SERVICE.mins,
      SERVICE.docs,
      JSON.stringify(SERVICE.requirements),
      JSON.stringify(SERVICE.steps),
      JSON.stringify(SERVICE.faq),
      SERVICE.docs,
      1,
      30,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'initial-info-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
