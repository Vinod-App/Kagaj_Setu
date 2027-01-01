/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Public Company MOA & AOA service card seed.

   Registers ONLY the "Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)"
   card in the services catalogue so it appears on:
     • Public Portal (catalogue & search)
     • Visitor Dashboard → Generate Document service picker
     • Admin Console → Service & Catalogue Manager (with full
       active/inactive, free/paid, pricing type, subscription &
       price controls)

   Idempotent: keyed on slug 'public-company-moa-aoa' (INSERT OR IGNORE).
   Never overwrites admin edits or touches any other service row.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

const SERVICE_SLUG = 'public-company-moa-aoa';

const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'company',
  icon: 'building',
  title: bi(
    'Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)',
    'पब्लिक कम्पनी प्रवन्धपत्र / नियमावली (Public Company MOA & AOA)'
  ),
  desc: bi(
    'Complete statutory Public Limited Company incorporation pack under Companies Act 2063 (Schedule-15 AOA Rules 1–53, Schedule-11 MOA Sections 1–15, Schedule-1 Application Items 1–9) in Nepali Unicode (Kalimati).',
    'कम्पनी ऐन, २०६३ बमोजिम पब्लिक लिमिटेड कम्पनी दर्ताको पूर्ण प्याक (अनुसूची-१५ नियमावली नियम १–५३, अनुसूची-११ प्रबन्धपत्र दफा १–१५ र अनुसूची-१ संस्थापना निवेदन) Kalimati युनिकोड फन्टमा।'
  ),
  office: 'OCR / CAMIS',
  free: true,
  price: 0,
  mins: 15,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Generate ready-to-file Public Limited Company incorporation documents matching OCR statutory templates: AOA (Schedule-15), MOA (Schedule-11), and Incorporation Application (Schedule-1).',
    'कम्पनी रजिष्ट्रारको कार्यालयमा पेश गर्न सकिने पब्लिक लिमिटेड कम्पनीको नियमावली (अनुसूची-१५), प्रबन्धपत्र (अनुसूची-११) र निवेदन (अनुसूची-१) तयार गर्न।'
  ),
  eligibility: bi(
    'Founders establishing a Public Limited Company under Section 4(1) of the Companies Act, 2063 with at least 7 founders or statutory minimum.',
    'कम्पनी ऐन, २०६३ को दफा ४(१) बमोजिम पब्लिक लिमिटेड कम्पनी संस्थापना गर्न चाहने संस्थापकहरू।'
  ),
  requirements: [
    bi('Company Nepali & English names, district, municipality/ward & nature of business', 'कम्पनीको नेपाली/अंग्रेजी नाम, ठेगाना र व्यवसायको प्रकृति'),
    bi('Authorized, issued, paid-up capital & ordinary/preference share breakdown', 'अधिकृत, जारी, चुक्ता पूँजी र शेयर विवरण'),
    bi('Objectives (a–d), AGM/EGM notice days & quorum rules', 'उद्देश्यहरू, साधारण सभा सूचना दिन र गणपूरक संख्या'),
    bi('Board composition, independent director count, tenure & copy fees', 'सञ्चालक समिति संरचना, कार्यकाल र प्रतिलिपि दस्तुर'),
    bi('Founders & witnesses table (name, address, phone, email, citizenship, shares)', 'संस्थापक र साक्षीको पूरा विवरण तथा कबुल शेयर संख्या')
  ],
  attachments: [
    bi('MOA & AOA (2 copies each)', 'प्रबन्धपत्र तथा नियमावली प्रत्येकको दुई/दुई प्रति'),
    bi('Citizenship copies of Nepali founders', 'नेपाली संस्थापकहरूको नागरिकताको प्रमाणपत्रको प्रतिलिपि'),
    bi('Pre-incorporation agreement (if any)', 'संस्थापना अघि संस्थापकहरूबीच भएको सम्झौताको प्रतिलिपि'),
    bi('Prior regulatory approval / license (if applicable)', 'सम्बन्धित निकायको पूर्व स्वीकृति वा इजाजतपत्र (चाहिने भएमा मात्र)'),
    bi('Corporate founder / foreign investment documents (if applicable)', 'संगठित संस्था वा विदेशी लगानी सम्बन्धी कागजात (लागू भएमा)')
  ],
  steps: [
    bi('Enter company identity & OCR metadata', 'कम्पनी परिचय र कार्यालय विवरण भर्नुहोस्'),
    bi('Configure capital structure, shares & debentures', 'पूँजी संरचना, शेयर र डिबेञ्चर विवरण भर्नुहोस्'),
    bi('Define objectives, general meetings & quorum', 'उद्देश्य, साधारण सभा र गणपूरक संख्या भर्नुहोस्'),
    bi('Set board members, audit & copy fees', 'सञ्चालक समिति, लेखा र दस्तुर विवरण भर्नुहोस्'),
    bi('Add founders & witnesses and download .docx', 'संस्थापक/साक्षी तालिका पूरा गरी .docx डाउनलोड गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which statutory schedules are included?', 'कुन-कुन अनुसूची समावेश छन्?'),
      a: bi(
        'Three complete statutory documents in Kalimati Unicode: Schedule-15 (AOA, Rules 1–53), Schedule-11 (MOA, Sections 1–15), and Schedule-1 (Incorporation Application, Items 1–9).',
        'तीन पूर्ण कानूनी कागजातहरू (Kalimati युनिकोड): अनुसूची-१५ (नियमावली, नियम १–५३), अनुसूची-११ (प्रबन्धपत्र, दफा १–१५), र अनुसूची-१ (संस्थापना निवेदन, तपसिल १–९)।'
      )
    }
  ],
  related: ['company-registration', 'private-to-public', 'company-amendment']
};

export interface PublicCompanyMoaAoaSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

export async function runPublicCompanyMoaAoaCardSeed(db: D1Database): Promise<PublicCompanyMoaAoaSeedReport> {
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
    logLine('warn', { message: 'public-company-moa-aoa-card-seed: FK not resolved', category: SERVICE.cat, office: SERVICE.office });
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
      36,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'public-company-moa-aoa-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
