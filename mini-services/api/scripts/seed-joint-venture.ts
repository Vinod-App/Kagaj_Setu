/* ═══════════════════════════════════════════════════════════════
   Seed — Joint Venture Agreement service card
   (one-off, idempotent, fully self-contained)

   Adds the single 'joint-venture' service card (the Joint Venture
   Agreement for filing with the Department of Industry, Tripureswor
   under FITTA, 2075 & FITTA Rules, 2077) to the services catalogue
   so it appears — and only it appears, nothing else is touched —
   in:

     • Public Portal → All Services
     • Visitor Dashboard → Generate Document → service picker

   INSERT OR IGNORE against the unique services.slug means a
   re-run never duplicates the row and never overwrites an admin's
   later edits. Run:  bun scripts/seed-joint-venture.ts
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
  slug: 'joint-venture',
  cat: 'contract',
  office: 'DOI',
  icon: 'handshake',
  title: bi('Joint Venture Agreement', 'संयुक्त लगानी सम्झौता (Joint Venture)'),
  desc: bi(
    'Execute a Foreign Investor × Nepalese Party joint venture — the wizard auto-drafts the full English agreement for the Department of Industry, Tripureswor under FITTA, 2075 (2019) and the FITTA Rules, 2077 (2021): the title banner, both party blocks, recitals, Articles 1–7, the capital structure & shareholding comparison table, the dual party signature blocks and the witness lines.',
    'विदेशी लगानीकर्ता र नेपाली पक्षबीचको संयुक्त लगानी सम्झौता — विजार्डले विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA) र नियमावली, २०७७ बमोजिम उद्योग विभाग, त्रिपुरेश्वरमा पेश गर्ने पूरा अंग्रेजी सम्झौता स्वतः तयार गर्छः शीर्षक ब्यानर, दुवै पक्षका विवरण, RECITALS, वुधि १–७, पूँजी संरचना तथा शेयरधनी तुलना तालिका, दुवै पक्षका हस्ताक्षर खण्ड र साक्षी पंक्तिहरु ।'
  ),
  tag: bi('New', 'नयाँ'),
  free: 0,
  price: 1200,
  mins: 10,
  docs: 0,
  requirements: [
    bi('Nepalese party details (name, registration no., PAN, address)', 'नेपाली पक्षको विवरण (नाम, दर्ता नं., PAN, ठेगाना)'),
    bi('Foreign investor details (name, country, passport / registration no.)', 'विदेशी लगानीकर्ताको विवरण (नाम, देश, पासपोर्ट / दर्ता नं.)'),
    bi('FDI amount (NPR & foreign currency) and share split %', 'विदेशी लगानी रकम (ने.रू. र विदेशी मुद्रा) तथा शेयर विभाजन प्रतिशत'),
    bi('Industry / project scope & capital structure', 'उद्योग / परियोजना क्षेत्र तथा पूँजी संरचना'),
    bi('Board size, term and dispute resolution preferences', 'संचालक समिति आकार, अवधि र विवाद समाधान प्राथमिकता')
  ],
  steps: [
    bi('Pick / import the Nepalese party and fill the foreign investor details', 'नेपाली पक्ष आयात वा भर्नुहोस् र विदेशी लगानीकर्ताको विवरण भर्नुहोस्'),
    bi('Enter the project scope, capital structure & shareholding split', 'परियोजना क्षेत्र, पूँजी संरचना र शेयर विभाजन भर्नुहोस्'),
    bi('Set governance, technology transfer, term, dispute & witnesses', 'संचालन, प्रविधि हस्तान्तरण, अवधि, विवाद र साक्षी मिलाउनुहोस्'),
    bi('Preview live, download the .docx, sign & stamp both parties', 'प्रत्यक्ष हेर्नुहोस्, .docx डाउनलोड गरी दुवै पक्षले हस्ताक्षर र छाप'),
    bi('File with the Department of Industry online system (Tripureswor)', 'उद्योग विभागको अनलाइन प्रणालीबाट पेश गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which law governs this agreement?', 'यो सम्झौता कुन कानूनअन्तर्गत पर्छ?'),
      a: bi(
        'The Foreign Investment and Technology Transfer Act, 2075 (2019) (FITTA) and the Foreign Investment and Technology Transfer Rules, 2077 (2021) — the executed agreement is filed with the Department of Industry, Tripureswor as a core annex of the foreign investment approval.',
        'विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA) र नियमावली, २०७७ — कार्यान्वयन भएको सम्झौता विदेशी लगानी स्वीकृतिको मुख्य संलग्नका रूपमा उद्योग विभाग, त्रिपुरेश्वरमा पेश गरिन्छ ।'
      )
    },
    {
      q: bi('In which language is the agreement executed?', 'सम्झौता कुन भाषामा कार्यान्वयन हुन्छ?'),
      a: bi(
        'The auto-drafted agreement is in English (as the DOI filing set requires); a Nepalese translation can be attached for official filing where required.',
        'स्वतः तयार हुने सम्झौता अंग्रेजीमा हुन्छ (उद्योग विभागको पेश गर्ने सेटअनुसार); आवश्यक परेमा आधिकारिक पेशका लागि नेपाली अनुवाद संलग्न गर्न सकिन्छ ।'
      )
    }
  ],
  purpose: bi(
    'Record the foreign investor × Nepalese party joint venture — capital structure, shareholding, governance, technology transfer, term and dispute resolution — in one DOI-filing-ready agreement.',
    'विदेशी लगानीकर्ता र नेपाली पक्षबीचको संयुक्त लगानी — पूँजी संरचना, शेयरधनी, संचालन, प्रविधि हस्तान्तरण, अवधि र विवाद समाधान — उद्योग विभागमा पेश गर्न तयार एउटै सम्झौतामा रेकर्ड गर्नुहोस् ।'
  ),
  eligibility: bi(
    'A Nepali company / partner registered at OCR paired with a legally-eligible foreign investor under FITTA (not on the negative list).',
    'OCR मा दर्ता नेपाली कम्पनी / साझेदार र FITTA बमोजिम योग्य (नकारात्मक सूचीमा नपर्ने) विदेशी लगानीकर्ता ।'
  ),
  attachments: [
    bi('Executed Joint Venture Agreement (both parties signed)', 'कार्यान्वयन भएको संयुक्त लगानी सम्झौता (दुवै पक्षको हस्ताक्षर)'),
    bi('Board decision approving the joint venture', 'संयुक्त लगानी स्वीकृत संचालक निर्णय'),
    bi('Foreign investor passport / company registration certificate', 'विदेशी लगानीकर्ताको पासपोर्ट / कम्पनी दर्ता प्रमाणपत्र'),
    bi('Company registration certificate, MOA/AOA, PAN', 'कम्पनी दर्ता प्रमाणपत्र, प्रवन्धपत्र / नियमावली, PAN')
  ],
  related: ['foreign-investment', 'industry-registration', 'business-agreements']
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
