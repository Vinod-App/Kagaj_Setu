/* ═══════════════════════════════════════════════════════════════
   Seed — संचालक नियुक्ति (Director Appointment & Change) service card
   (one-off, idempotent, fully self-contained)

   Adds the single 'director-appointment' service card (the
   Director Appointment & Change — संचालक नियुक्ति हेरफेर CAMIS pack,
   Companies Act 2063 दफा ८६ तथा ८९) to the services catalogue so it
   appears — and only it appears, nothing else is touched — in:

     • Public Portal → All Services
     • Visitor Dashboard → Generate Document → service picker

   INSERT OR IGNORE against the unique services.slug means a
   re-run never duplicates the row and never overwrites an admin's
   later edits. Run:  bun scripts/seed-director-appointment.ts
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
  slug: 'director-appointment',
  cat: 'amend',
  office: 'OCR / CAMIS',
  icon: 'user-check',
  title: bi('संचालक नियुक्ति (Director Appointment)', 'संचालक नियुक्ति'),
  desc: bi(
    'Appoint a new director or replace an existing one — pick संचालक गठन (formation) or संचालक हेरफेर (change) and the pack auto-drafts the board meeting notice, the minute with the directors attendance table, the removal / relieving letter (change only), the new director appointment letter, the consent & non-disqualification declaration and the Company Registrar (Tripureshwor) CAMIS application — under the Companies Act, 2063 (Sections 86 & 89).',
    'नयाँ संचालक नियुक्ति वा साविक संचालक हेरफेर — संचालक गठन वा संचालक हेरफेर मोड छान्नुहोस् र प्याक स्वतः तयार हुन्छः बैठक आह्वान सम्बन्धी सूचना, संचालकहरुको उपस्थिति तालिकासहितको माइन्युट, पदबाट राजीनामा स्वीकृत / पदमुक्त पत्र (हेरफेरमा मात्र), नयाँ संचालक नियुक्ति पत्र, मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र र कम्पनी रजिष्ट्रारको कार्यालय (त्रिपुरेश्वर) को CAMIS निवेदन — कम्पनी ऐन, २०६३ (दफा ८६ तथा ८९) बमोजिम ।'
  ),
  tag: bi('New', 'नयाँ'),
  free: 0,
  price: 900,
  mins: 8,
  docs: 0,
  requirements: [
    bi('Company registration, PAN & contact details', 'कम्पनी दर्ता नं., प्यान र सम्पर्क विवरण'),
    bi('Meeting notice, meeting & effective dates (BS)', 'सूचना, बैठक तथा लागू मिति (वि.सं.)'),
    bi('Directors attendance list (name & position)', 'संचालकहरुको उपस्थिति (नाम र पद)'),
    bi('New director name, position, citizenship, address & contact', 'नयाँ संचालकको नाम, पद, नागरिकता, ठेगाना र सम्पर्क'),
    bi('Outgoing director details & change reason (संचालक हेरफेर)', 'साविक संचालक विवरण तथा हेरफेरको कारण (संचालक हेरफेर)')
  ],
  steps: [
    bi('Pick the mode — संचालक गठन or संचालक हेरफेर', 'मोड छान्नुहोस् — संचालक गठन वा संचालक हेरफेर'),
    bi('Import your company or fill the details step-by-step', 'कम्पनी आयात गर्नुहोस् वा चरणबद्ध विवरण भर्नुहोस्'),
    bi('Preview the pack live and download the .docx', 'प्याक प्रत्यक्ष हेरी .docx डाउनलोड गर्नुहोस्'),
    bi('Sign, stamp and file via the CAMIS online system', 'हस्ताक्षर गरी CAMIS अनलाइन प्रणालीबाट पेश गर्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which sections of the Companies Act apply?', 'कम्पनी ऐनका कुन दफा लागू हुन्छन्?'),
      a: bi(
        'Sections 86 and 89 of the Companies Act, 2063 — the appointment of directors and the disqualification grounds — the pack cites both where required.',
        'कम्पनी ऐन, २०६३ का दफा ८६ र ८९ — संचालक नियुक्ति तथा अयोग्यता सम्बन्धी दफा — प्याकमा आवश्यक ठाउँमा दुवै उल्लेख छन् ।'
      )
    },
    {
      q: bi('What is the difference between the two modes?', 'दुई मोडबीच के भिन्नता छ?'),
      a: bi(
        'संचालक गठन generates the 5-document appointment pack (notice, minute, appointment letter, consent & declaration, CAMIS application); संचालक हेरफेर generates the 6-document replacement suite which additionally carries the removal / relieving letter for the outgoing director.',
        'संचालक गठनले ५ कागजातको नियुक्ति प्याक (सूचना, माइन्युट, नियुक्ति पत्र, मञ्जुरीनामा तथा स्वघोषणा, CAMIS निवेदन) बनाउँछ; संचालक हेरफेरले साविक संचालकको पदमुक्त पत्रसहितको ६ कागजातको पूरा हेरफेर प्याक बनाउँछ ।'
      )
    }
  ],
  purpose: bi(
    'Keep the legal director board at the Company Registrar (CAMIS) current — appoint a new director or record a replacement with a complete, correctly-worded pack.',
    'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा संचालक बोर्ड अद्यावधिक राख्नुहोस् — नयाँ संचालक नियुक्ति वा हेरफेर पूरा, शुद्ध शब्दावलीको प्याकसहित ।'
  ),
  eligibility: bi(
    'Any OCR-registered company; the incoming director must consent, not be disqualified under Companies Act 2063 S.89, and the board decision must be minuted.',
    'कम्पनी रजिष्ट्रारमा दर्ता कुनै पनि कम्पनी; नयाँ संचालकले मञ्जुरी दिनुपर्ने, कम्पनी ऐन २०६३ को दफा ८९ बमोजिम अयोग्य नहुनुपर्ने र बैठक निर्णय अभिलेखित हुनुपर्ने ।'
  ),
  attachments: [
    bi('Board meeting notice & minute (board decision)', 'बैठक आह्वान सूचना र माइन्युट (निर्णय)'),
    bi('New director appointment letter + consent & declaration', 'नयाँ संचालक नियुक्ति पत्र + मञ्जुरीनामा तथा स्वघोषणा'),
    bi('Removal / relieving letter of the outgoing director (हेरफेर)', 'साविक संचालकको पदमुक्त पत्र (हेरफेर)'),
    bi('Citizenship certificate copies', 'नागरिकता प्रमाणपत्रका प्रतिलिपि')
  ],
  related: ['director-change', 'company-registration', 'board-minute']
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
