/* ═══════════════════════════════════════════════════════════════
   House Rent Agreement (घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र) —
   visitor-driven generator.

   POST /rent-agreement/generate
     Accepts the visitor's form payload — the agreement dates &
     lease term, the landlord (घरधनी) details, the tenant
     (बहालमा लिने व्यक्ति / संस्था) details, the rented property
     description, the rent / deposit / payment & notice terms, the
     two witnesses and the receipt / handover / settlement details —
     then renders the official house rent pack in Kalimati Unicode
     font and streams the .docx straight back as a downloadable
     file:

       1. घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (House Rent Agreement)
       2. घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र
       3. घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने
          सहमति पत्र (भाग क + भाग ख)

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildRentAgreementDocx,
  rentAgreementFileName,
  type RentAgreementPayload
} from '../lib/engine/rent-agreement-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable rent pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* agreement dates & term */
  agreement_date: z.string().min(1, 'agreement_date is required').max(120),
  lease_start_date: z.string().min(1, 'lease_start_date is required').max(120),
  lease_end_date: z.string().min(1, 'lease_end_date is required').max(120),
  lease_duration: z.string().min(1, 'lease_duration is required').max(200),
  /* landlord / lessor (घरधनी) */
  landlord_name: z.string().min(1, 'landlord_name is required').max(300),
  landlord_address: z.string().min(1, 'landlord_address is required').max(600),
  landlord_cit_no: optionalText(200),
  landlord_cit_district: optionalText(200),
  landlord_phone: z.string().min(1, 'landlord_phone is required').max(200),
  landlord_email: optionalText(300),
  /* tenant / lessee (बहालमा लिने पक्ष) */
  tenant_name: z.string().min(1, 'tenant_name is required').max(400),
  tenant_rep_name: optionalText(300),
  tenant_rep_role: optionalText(300),
  tenant_address: z.string().min(1, 'tenant_address is required').max(600),
  tenant_reg_pan: optionalText(200),
  tenant_cit_no: optionalText(200),
  tenant_phone: z.string().min(1, 'tenant_phone is required').max(200),
  /* rented property */
  property_address: z.string().min(1, 'property_address is required').max(600),
  property_ward: optionalText(120),
  property_municipality: z.string().min(1, 'property_municipality is required').max(400),
  kitta_no: optionalText(200),
  rented_portion_desc: z.string().min(1, 'rented_portion_desc is required').max(600),
  rent_purpose: z.string().min(1, 'rent_purpose is required').max(400),
  /* rent, deposit, payment & notice terms */
  monthly_rent: z.string().min(1, 'monthly_rent is required').max(200),
  monthly_rent_words: optionalText(400),
  rent_tax_arrangement: optionalText(600),
  utility_arrangement: optionalText(600),
  security_deposit: optionalText(200),
  deposit_terms: optionalText(600),
  payment_due_day: optionalText(120),
  payment_method: optionalText(300),
  notice_days: optionalText(120),
  /* witnesses */
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600),
  /* receipt & handover / settlement */
  receipt_date: optionalText(120),
  rent_month_year: optionalText(200),
  handover_date: optionalText(120),
  deducted_amount: optionalText(200),
  refunded_amount: optionalText(200)
});

const rentAgreementRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
rentAgreementRoutes.get('/', (c) =>
  ok(c, {
    format: 'House Rent Agreement (घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र) — rent agreement pack',
    documents: [
      'घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (House Rent Agreement)',
      'घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र',
      'घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने सहमति पत्र'
    ],
    office: 'Ward / Malpot',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
rentAgreementRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: RentAgreementPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'rent-agreement');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildRentAgreementDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = rentAgreementFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default rentAgreementRoutes;
