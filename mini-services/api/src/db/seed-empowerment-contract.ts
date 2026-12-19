/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Empowerment Contract service card seed.

   Registers the NEW "Empowerment Contract" (सशक्तिकरण करारनामा)
   card — the capacity building / skill transfer / economic-social
   empowerment program suite — in the public services catalogue so
   it appears in BOTH surfaces that share the same catalogue:

     • Public Portal → All Services
     • Visitor Dashboard → Generate Document picker

   The card opens its own dedicated visitor-driven auto-generator
   (src/arena/screens/EmpowermentContract.tsx → POST /api/v1/
   empowerment-contract/generate); no template rows are created.

   Idempotent: keyed on the unique service slug — an existing row
   is never duplicated or modified, and no other service card is
   touched.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { bi } from '../lib/engine/types';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'empowerment-contract';

/* The card content (mirrors src/arena/lib/data.ts byte-for-byte) */
const SERVICE = {
  slug: SERVICE_SLUG,
  cat: 'contract',
  icon: 'handshake',
  title: bi(
    'Empowerment Contract (सशक्तिकरण करारनामा)',
    'सशक्तिकरण करारनामा'
  ),
  desc: bi(
    'The complete 4-page empowerment suite — सशक्तिकरण करारनामा with the party & term tables and the five statutory clauses, कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम with the consent declaration, प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण with the 4-row milestone evaluation table, and करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र — auto-filled from your program, party and settlement details.',
    'पूरा ४-पृष्ठको सशक्तिकरण प्याक — पक्ष तथा अवधि तालिका र पाँच दफा शर्तसहित सशक्तिकरण करारनामा, मञ्जुरीनामा खण्डसहित कार्यक्रम सहभागिता फारम, ४-पंक्तिको मूल्यांकन तालिकासहित प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण, र करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र — कार्यक्रम, पक्ष र फर्स्यौट विवरणबाट स्वतः तयार।'
  ),
  office: 'Private',
  free: true,
  price: 0,
  mins: 7,
  docs: 0,
  tag: bi('New', 'नयाँ'),
  purpose: bi(
    'Enter into a formal capacity building, skill transfer, resource support or economic-social empowerment program agreement between a provider organization and a participant / group, with enrollment consent, milestone completion certification and settlement all covered by one pack.',
    'प्रदायक संस्था र सहभागी / समूहबीच क्षमता विकास, सीप हस्तान्तरण, स्रोत सहयोग वा आर्थिक-सामाजिक सशक्तिकरण कार्यक्रमको औपचारिक करार — सहभागिता मञ्जुरीनामा, प्रगति प्रमाणिकरण र फर्स्यौटसहित एउटै प्याकमा।'
  ),
  eligibility: bi(
    'Provider organizations (NGO / INGO / cooperative / company / training center / local program) and individual participants or groups entering an empowerment, skill-training or support program under prevailing Nepal law.',
    'प्रचलित नेपाल कानूनबमोजिम सशक्तिकरण, सीप-तालिम वा सहयोग कार्यक्रममा संलग्न हुने प्रदायक संस्था (गैरसरकारी संस्था / सहकारी / कम्पनी / तालिम केन्द्र / स्थानीय कार्यक्रम) र व्यक्तिगत सहभागी तथा समूह।'
  ),
  requirements: [
    bi('Contract no., date, place & program name', 'करार नं., मिति, स्थान र कार्यक्रमको नाम'),
    bi('First party (provider) organization & representative details', 'पहिलो पक्ष (प्रदायक) संस्था र प्रतिनिधि विवरण'),
    bi('Second party (participant) & guardian / emergency contact', 'दोस्रो पक्ष (सहभागी) र संरक्षक / आपत्कालीन सम्पर्क'),
    bi('Scope, support package, financial terms & duration', 'दायरा, सहयोग प्याकेज, आर्थिक शर्त र अवधि'),
    bi('Milestone outcomes & settlement details', 'उपलब्धि तथा फर्स्यौट विवरण'),
    bi('Two witnesses', 'दुई जना साक्षी')
  ],
  attachments: [
    bi('Provider organization registration copy', 'प्रदायक संस्था दर्ता प्रमाणपत्रको प्रतिलिपि'),
    bi('Participant citizenship / ID copy', 'सहभागीको नागरिकता / परिचय पत्रको प्रतिलिपि'),
    bi('Program budget & support package note', 'कार्यक्रम बजेट र सहयोग प्याकेज विवरण')
  ],
  steps: [
    bi('Fill the contract, program & both party details', 'करार, कार्यक्रम र दुवै पक्षको विवरण भर्नुहोस्'),
    bi('Set the scope, support package, terms & duration', 'दायरा, सहयोग प्याकेज, शर्त र अवधि तय गर्नुहोस्'),
    bi('Preview the four-page empowerment suite live', '४ पृष्ठको सशक्तिकरण प्याक पूर्वावलोकन गर्नुहोस्'),
    bi('Download the .docx, sign with witnesses & archive', '.docx डाउनलोड गरी साक्षीसामु हस्ताक्षर गरी अभिलेख राख्नुहोस्')
  ],
  faq: [
    {
      q: bi('Which documents are included?', 'कुन कागजातहरू समावेश छन्?'),
      a: bi(
        'Four documents: the main सशक्तिकरण करारनामा (with the party, duration & worksite tables and clauses १.–५.), the program enrollment & consent form (मञ्जुरीनामा), the progress report & completion certificate with the 4-row milestone evaluation table, and the amendment / termination & settlement agreement.',
        'चार कागजात: मुख्य सशक्तिकरण करारनामा (पक्ष, अवधि र कार्यस्थल तालिका तथा दफा १.–५. सहित), कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम, ४-पंक्तिको मूल्यांकन तालिकासहित प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण, र संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र।'
      )
    },
    {
      q: bi('Who signs the contract?', 'करारमा कसले हस्ताक्षर गर्ने?'),
      a: bi(
        'The authorized representative of the provider organization (पहिलो पक्ष) and the participant or group lead (दोस्रो पक्ष) sign with their stamps, in front of two witnesses whose names and addresses print in the साक्षी block.',
        'प्रदायक संस्थाको अख्तियारप्राप्त प्रतिनिधि (पहिलो पक्ष) र सहभागी वा समूह प्रमुख (दोस्रो पक्ष) ले छापसहित हस्ताक्षर गर्नुहुन्छ — दुई जना साक्षीको नाम र ठेगाना साक्षी खण्डमा छापिन्छ।'
      )
    }
  ],
  related: ['rent-agreement', 'employment-contract', 'nda']
};

export interface EmpowermentCardSeedReport {
  created: boolean;
  service: string;
  reason?: string;
}

/** Insert the service card (slug-keyed — idempotent, never overwrites). */
export async function runEmpowermentCardSeed(db: D1Database): Promise<EmpowermentCardSeedReport> {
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
    logLine('warn', { message: 'empowerment-card-seed: FK not resolved (base seed missing?)', category: SERVICE.cat, office: SERVICE.office });
    return { created: false, service: SERVICE_SLUG, reason: 'FK not resolved' };
  }

  /* sort_order 31 — a clean append at the end of the catalogue;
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
      31,
      JSON.stringify(SERVICE.purpose),
      JSON.stringify(SERVICE.eligibility),
      JSON.stringify(SERVICE.attachments),
      JSON.stringify(SERVICE.related),
      now,
      now
    )
    .run();

  logLine('info', { message: 'empowerment-card-seed: card registered', slug: SERVICE_SLUG });
  return { created: true, service: SERVICE_SLUG };
}
