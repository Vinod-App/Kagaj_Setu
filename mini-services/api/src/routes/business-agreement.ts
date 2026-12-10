/* ═══════════════════════════════════════════════════════════════
   व्यवसायिक सम्झौता (Business Agreements — Supply / Distribution /
   Franchise) — visitor-driven generator

   POST /business-agreement/generate
     Accepts the visitor's form payload (the chosen agreement type
     — 'supply', 'distribution' or 'franchise' — plus the first
     party / company & execution details, the second party details,
     the agreement-specific terms & commercial details and the two
     witnesses), renders the Civil Code, २०७४ (मुलुकी देवानी संहिता)
     and prevailing Nepali commercial law agreement letter with the
     document STRICTLY linked to the chosen type:

   atype = 'supply' (आपूर्ति) — व्यावसायिक आपूर्ति सम्झौता पत्र
     (SUPPLY AGREEMENT) with the Schedule of Goods/Services table
     (क्र.सं., वस्तु / सेवाको विवरण, परिमाण / एकाई, दररेट / मूल्य
     (रू.)), duration, delivery timeline/location, VAT/TDS payment
     terms, quality/replacement clause, confidentiality/force
     majeure/dispute resolution and the dual party + witness
     signature blocks.

   atype = 'distribution' (वितरण) — आधिकारिक वितरक सम्झौता पत्र
     (DISTRIBUTION AGREEMENT) with territory/exclusivity, duration,
     minimum sales target, distributor margin/commission, payment
     terms & security deposit, warehousing/MRP control,
     trademark/IP protection, termination/dispute resolution and
     the dual party + witness signature blocks.

   atype = 'franchise' (फ्रेन्चाइज) — फ्रेन्चाइज संचालन सम्झौता पत्र
     (FRANCHISE AGREEMENT) with brand/SOP/outlet location rights,
     franchise term, initial franchise fee, monthly royalty % &
     marketing fee % due day, SOP/training/quality standards,
     inspection/audit rights, confidentiality/2-year non-compete/
     de-branding on termination, dispute resolution and the dual
     party + witness signature blocks.

   …in Kalimati Unicode font and streams the .docx straight back
   as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildBusinessAgreementDocx,
  businessAgreementFileName,
  type BusinessAgreementPayload
} from '../lib/engine/business-agreement-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal agreement letter — the
   type plus both parties' identities and their authorized
   representatives, the effective period, and the type-specific
   essentials (the first supply row with delivery/payment, the
   distribution brand & territory, or the franchise brand, outlet
   & initial fee). */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* the agreement type — STRICTLY drives which document is generated */
  atype: z.enum(['supply', 'distribution', 'franchise'], { message: 'atype must be "supply", "distribution" or "franchise"' }),
  /* step १ — first party / company & execution details */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  agreement_date: optionalText(120),
  execution_place: optionalText(200),
  first_party_rep_name: z.string().min(1, 'first_party_rep_name is required').max(300),
  first_party_rep_role: optionalText(300),
  first_party_rep_citizenship: optionalText(200),
  /* step १ — second party details */
  second_party_name: z.string().min(1, 'second_party_name is required').max(400),
  second_party_address: z.string().min(1, 'second_party_address is required').max(600),
  second_party_reg_no: optionalText(200),
  second_party_pan_no: optionalText(200),
  second_party_rep_name: z.string().min(1, 'second_party_rep_name is required').max(300),
  second_party_rep_role: optionalText(300),
  second_party_rep_citizenship: optionalText(200),
  /* step २ — common period fields */
  effective_from: z.string().min(1, 'effective_from is required').max(120),
  effective_to: z.string().min(1, 'effective_to is required').max(120),
  /* step २ — Supply */
  agreement_duration: optionalText(200),
  supply_item_1: optionalText(400),
  supply_qty_1: optionalText(200),
  supply_rate_1: optionalText(200),
  supply_item_2: optionalText(400),
  supply_qty_2: optionalText(200),
  supply_rate_2: optionalText(200),
  supply_item_3: optionalText(400),
  supply_qty_3: optionalText(200),
  supply_rate_3: optionalText(200),
  delivery_days: optionalText(120),
  delivery_location: optionalText(400),
  payment_days: optionalText(120),
  /* step २ — Distribution */
  product_brand_name: optionalText(300),
  distribution_territory: optionalText(400),
  exclusivity_type: optionalText(200),
  minimum_sales_target: optionalText(200),
  distributor_margin: optionalText(200),
  payment_terms_dist: optionalText(400),
  security_deposit: optionalText(200),
  /* step २ — Franchise */
  franchise_term: optionalText(200),
  franchise_brand_name: optionalText(300),
  franchise_outlet_location: optionalText(400),
  initial_franchise_fee: optionalText(200),
  royalty_percent: optionalText(120),
  marketing_fee_percent: optionalText(120),
  royalty_due_day: optionalText(120),
  /* step ३ — witnesses */
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600)
});

const businessAgreementRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
businessAgreementRoutes.get('/', (c) =>
  ok(c, {
    format: 'व्यवसायिक सम्झौता (Business Agreements — Supply / Distribution / Franchise)',
    types: {
      supply: [
        'व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT)',
        'Schedule of Goods/Services table (क्र.सं., वस्तु / सेवाको विवरण, परिमाण / एकाई, दररेट / मूल्य (रू.))',
        'Duration, delivery timeline/location, VAT/TDS payment terms',
        'Quality/replacement clause',
        'Confidentiality / force majeure / dispute resolution',
        'Dual party + witness signature blocks'
      ],
      distribution: [
        'आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION AGREEMENT)',
        'Territory / exclusivity, duration, minimum sales target',
        'Distributor margin / commission, payment terms & security deposit',
        'Warehousing / MRP control',
        'Trademark / IP protection, termination / dispute resolution',
        'Dual party + witness signature blocks'
      ],
      franchise: [
        'फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE AGREEMENT)',
        'Brand / SOP / outlet location rights, franchise term',
        'Initial franchise fee, monthly royalty % & marketing fee % due day',
        'SOP / training / quality standards, inspection / audit rights',
        'Confidentiality / 2-year non-compete / de-branding on termination',
        'Dispute resolution + dual party & witness signature blocks'
      ]
    },
    act: 'मुलुकी देवानी संहिता, २०७४ (Civil Code, 2074) तथा प्रचलित नेपाली व्यावसायिक कानून',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
businessAgreementRoutes.post('/generate', requireAuth, async (c) => {
  const json = await c.req.json().catch(() => null);
  if (!json) {
    return c.json(
      { success: false, error: { code: 'BAD_JSON', message: 'Request body must be JSON' }, requestId: c.get('requestId') ?? '' },
      400
    );
  }

  const parsed = generateSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: first ? `${first.path.join('.') || 'payload'}: ${first.message}` : 'Invalid payload',
          details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
        },
        requestId: c.get('requestId') ?? ''
      },
      422
    );
  }

  const payload = parsed.data as BusinessAgreementPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'business-agreements');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildBusinessAgreementDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = businessAgreementFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default businessAgreementRoutes;
