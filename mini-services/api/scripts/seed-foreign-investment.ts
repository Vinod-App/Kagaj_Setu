/* ═══════════════════════════════════════════════════════════════
   Seed — विदेशी लगानी (Foreign Investment) service card
   (one-off, idempotent, fully self-contained)

   Adds the single 'foreign-investment' service card (the DOI
   Foreign Investment Approval — FITTA, 2075 pack) to the services
   catalogue so it appears — and only it appears, nothing else is
   touched — in:

     • Public Portal → All Services
     • Visitor Dashboard → Generate Document → service picker

   INSERT OR IGNORE against the unique services.slug means a
   re-run never duplicates the row and never overwrites an admin's
   later edits. Run:  bun scripts/seed-foreign-investment.ts
   ═══════════════════════════════════════════════════════════════ */

import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';

const DB_PATH = process.env.DB_LOCAL_PATH ?? './data/kagazsetu.db';

interface Bi {
  en: string;
  ne: string;
}
const bi = (en: string, ne: string): Bi => ({ en, ne });

const J = (v: Bi): string => JSON.stringify(v);

/* ── the one card this script seeds ─────────────────────────── */
const CARD = {
  slug: 'foreign-investment',
  cat: 'company',
  office: 'DOI',
  icon: 'globe',
  title: bi('Foreign Investment (विदेशी लगानी)', 'विदेशी लगानी (Foreign Investment)'),
  desc: bi(
    'Bring foreign investment into your company or industry — the FITTA 2075 pack auto-drafts the board meeting notice, the minute with the directors attendance table, the Foreign Investment Detail Sheet, the investor self-declaration & undertaking and the Department of Industry (Tripureshwor) approval application.',
    'कम्पनी वा उद्योगमा विदेशी लगानी भित्र्याउनुहोस् — विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA) बमोजिमको प्याकः संचालक समितिको बैठक आह्वान सूचना, संचालकहरुको उपस्थिति तालिकासहितको माइन्युट, विदेशी लगानीको विस्तृत विवरण, लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र र उद्योग विभाग (त्रिपुरेश्वर) को स्वीकृति निवेदन — सबै स्वतः तयार ।'
  ),
  tag: bi('New', 'नयाँ'),
  free: 0,
  price: 1200,
  mins: 12,
  docs: 0,
  requirements: [
    bi('Foreign investor name, country & address', 'विदेशी लगानीकर्ताको नाम, देश र ठेगाना'),
    bi('Investor passport / company registration no.', 'लगानीकर्ताको पासपोर्ट / कम्पनी दर्ता नं.'),
    bi('FDI amount (NPR & foreign currency) and share %', 'विदेशी लगानी रकम (ने.रू. र विदेशी मुद्रा) तथा हिस्सा प्रतिशत'),
    bi('Industry / project details & capital structure', 'उद्योग / परियोजना विवरण तथा पूँजी संरचना'),
    bi('Board decision date (BS)', 'संचालक समिति निर्णय मिति (वि.सं.)')
  ],
  steps: [
    bi('Pass the board decision accepting the FDI (notice + minute)', 'विदेशी लगानी स्वीकार गर्ने संचालक निर्णय पारित (सूचना + माइन्युट)'),
    bi('Fill the wizard — the 5-document FITTA pack auto-drafts', 'विजार्ड भर्नुहोस् — ५ कागजातको FITTA प्याक स्वतः तयार'),
    bi('Preview live, download, sign & stamp', 'प्रत्यक्ष हेर्नुहोस्, डाउनलोड गरी हस्ताक्षर र छाप'),
    bi('File via the DOI online system (Tripureshwor)', 'उद्योग विभागको अनलाइन प्रणालीबाट पेश गर्नुहोस्'),
    bi('Receive the Foreign Investment Approval letter', 'विदेशी लगानी स्वीकृति पत्र प्राप्त गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which law governs this approval?', 'यो स्वीकृति कुन कानूनअन्तर्गत पर्छ?'),
      a: bi(
        'The Foreign Investment and Technology Transfer Act, 2075 (FITTA) and its Rules, 2077 — applications are filed through the Department of Industry online system.',
        'विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA) र त्यसको नियमावली, २०७७ — निवेदन उद्योग विभागको अनलाइन प्रणालीबाट पेश गरिन्छ ।'
      )
    },
    {
      q: bi('Is a joint venture agreement required?', 'संयुक्त लगानी सम्झौता चाहिन्छ?'),
      a: bi(
        'For share-investment structures a Joint Venture Agreement (JVA) and the investor passport / company registration certificate are part of the standard annexes.',
        'शेयर लगानी संरचनामा संयुक्त लगानी सम्झौता (JVA) र लगानीकर्ताको पासपोर्ट / कम्पनी दर्ता प्रमाणपत्र संलग्न कागजातमा पर्छन् ।'
      )
    }
  ],
  purpose: bi(
    'Obtain the Department of Industry approval that legally brings foreign investment into a Nepali company or industry.',
    'नेपाली कम्पनी वा उद्योगमा विदेशी लगानी कानूनसम्मत रूपमा भित्र्याउन उद्योग विभागको स्वीकृति प्राप्त गर्नुहोस् ।'
  ),
  eligibility: bi(
    'Companies registered at OCR with a board decision, a defined project and a legally-eligible foreign investor.',
    'कार्यालय रजिस्ट्रारमा दर्ता भएका, संचालक निर्णय, परियोजना विवरण र ऐनबमोजिम योग्य विदेशी लगानीकर्ता भएका कम्पनी ।'
  ),
  attachments: [
    bi('Board meeting notice & minute (board decision)', 'संचालक समितिको बैठक सूचना र माइन्युट (निर्णय)'),
    bi('Foreign Investment Detail Sheet', 'विदेशी लगानीको विस्तृत विवरण'),
    bi('Investor self-declaration & undertaking', 'लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र'),
    bi('JVA copy + investor passport / registration certificate', 'JVA प्रतिलिपि + पासपोर्ट / दर्ता प्रमाणपत्र')
  ],
  related: ['industry-registration', 'trademark', 'company-registration']
};

function main(): void {
  const db = new Database(DB_PATH, { create: true });

  const existing = db
    .prepare('SELECT id FROM services WHERE slug = ?')
    .get(CARD.slug) as { id: string } | null;
  if (existing) {
    console.log(`✓ service '${CARD.slug}' already present (id ${existing.id}) — nothing to do`);
    db.close();
    return;
  }

  /* resolve the FK maps exactly like the shared seeds do */
  const office = db
    .prepare('SELECT id FROM government_offices WHERE short_code = ?')
    .get(CARD.office) as { id: string } | null;
  const cat = db
    .prepare('SELECT id FROM service_categories WHERE slug = ?')
    .get(CARD.cat) as { id: string } | null;
  if (!office || !cat) {
    console.error(`✗ cannot resolve FKs: office '${CARD.office}' / category '${CARD.cat}' missing — run the base seed first`);
    db.close();
    process.exit(1);
  }

  const now = new Date().toISOString();
  const maxOrder =
    (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').get() as { m: number }).m ?? 0;

  db.run(
    `INSERT OR IGNORE INTO services
       (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
        processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
        is_active, sort_order, purpose_json, eligibility_json, attachments_json, related_json,
        pricing_type, unlimited_free, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      randomUUID(),
      CARD.slug,
      cat.id,
      office.id,
      CARD.icon,
      J(CARD.title),
      J(CARD.desc),
      J(CARD.tag),
      CARD.free,
      CARD.price,
      CARD.mins,
      CARD.docs,
      JSON.stringify(CARD.requirements),
      JSON.stringify(CARD.steps),
      JSON.stringify(CARD.faq),
      CARD.docs,
      1,
      maxOrder + 1,
      J(CARD.purpose),
      J(CARD.eligibility),
      JSON.stringify(CARD.attachments),
      JSON.stringify(CARD.related),
      'paid',
      0,
      now,
      now
    ]
  );

  const check = db
    .prepare('SELECT id, sort_order FROM services WHERE slug = ?')
    .get(CARD.slug) as { id: string; sort_order: number } | null;
  console.log(
    check
      ? `✓ service '${CARD.slug}' seeded (id ${check.id}, sort_order ${check.sort_order})`
      : `✗ service '${CARD.slug}' insert failed`
  );
  db.close();
}

main();
