/* ═══════════════════════════════════════════════════════════════
   Court Plaint & Bakaspatra (अदालती फारिसी / बकसपत्र) —
   visitor-driven generator.

   POST /court-plaint-bakaspatra/generate
     Accepts the visitor's form payload — the court / case / filing
     metadata (court name & address, fiscal year, case subject, case
     reg. no., malpot office, family relationship, ancestor, deed
     reg. date & no., bakaspatra type, knowledge date, dispute
     ground, claimed share ratio, claim amount & words, court /
     reply fee, filing date parts, lawyer name & bar no.), the
     plaintiff / defendants / attorney (वारेस) / witnesses block, the
     bakaspatra donor (दाता) / donee (ग्रहीता) / ward recommendation
     block and the dynamic land / kitta (तपसिल) rows — then renders
     the official Court Plaint & Bakaspatra suite in Kalimati
     Unicode font and streams the .docx straight back as a
     downloadable file:

       १. अदालतमा पेश गर्ने फिरादपत्र (Court Plaint) — with the
           वादी / प्रतिवादी party boxes, बुँदा १–७ and the
           तपसिल land schedule table
       २. वारेसनामा पत्र (Power of Attorney — मु.दे.का.सं. २०७४
           को दफा १४४) — with the वारेस / पक्ष signature pair and
           साक्षी १–२
       ३. अदालतमा पेश गर्ने प्रतिउत्तरपत्र (Written Statement) —
           with the defendant's खण्डन बुँदा १–४
       ४. मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift) —
           with the दाता / ग्रहीता विवरण बुँदा १–५ and the
           तपसिल land schedule table
       ५. स्थानीय तह (वडा कार्यालय) को बकसपत्र सिफारिस तथा
           चारकिल्ला/नाता प्रमाणित निवेदन — संलग्न १–३

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildCourtPlaintBakaspatraDocx,
  courtPlaintFileName,
  type CourtPlaintPayload
} from '../lib/engine/court-plaint-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable court pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const propertySchema = z.object({
  sn: optionalText(120),
  local_level: optionalText(400),
  old_vdc: optionalText(400),
  sheet_no: optionalText(200),
  kitta_no: optionalText(200),
  area: optionalText(200),
  four_boundaries: optionalText(1000)
});

const generateSchema = z.object({
  /* step १ — court, case & filing metadata */
  court_name: z.string().min(1, 'court_name is required').max(400),
  court_address: optionalText(600),
  fiscal_year: optionalText(120),
  case_subject: z.string().min(1, 'case_subject is required').max(600),
  case_reg_no: optionalText(200),
  malpot_office_address: optionalText(600),
  family_relationship: optionalText(400),
  ancestor_name: optionalText(400),
  deed_reg_date: optionalText(120),
  deed_reg_no: optionalText(200),
  bakaspatra_type: optionalText(400),
  knowledge_date: optionalText(120),
  dispute_specific_ground: optionalText(1000),
  claimed_share_ratio: optionalText(300),
  claim_amount_numeric: optionalText(300),
  claim_amount_words: optionalText(600),
  court_fee_amount: optionalText(300),
  reply_fee_amount: optionalText(300),
  filing_year: optionalText(120),
  filing_month: optionalText(120),
  filing_day: optionalText(120),
  filing_day_of_week: optionalText(120),
  filing_date: optionalText(120),
  lawyer_name: optionalText(300),
  lawyer_bar_no: optionalText(200),
  /* step २ — plaintiff, defendants, वारेस & witnesses */
  plaintiff_grandfather: optionalText(300),
  plaintiff_father: optionalText(300),
  plaintiff_district: optionalText(200),
  plaintiff_local_level: optionalText(400),
  plaintiff_ward: optionalText(120),
  plaintiff_age: optionalText(120),
  plaintiff_name: z.string().min(1, 'plaintiff_name is required').max(300),
  plaintiff_cit_no: optionalText(200),
  plaintiff_phone: optionalText(200),
  def1_district: optionalText(200),
  def1_local_level: optionalText(400),
  def1_ward: optionalText(120),
  def1_father: optionalText(300),
  def1_age: optionalText(120),
  def1_name: optionalText(300),
  def2_grandfather: optionalText(300),
  def2_district: optionalText(200),
  def2_local_level: optionalText(400),
  def2_ward: optionalText(120),
  def2_father: optionalText(300),
  def2_age: optionalText(120),
  def2_name: optionalText(300),
  def2_cit_no: optionalText(200),
  attorney_district: optionalText(200),
  attorney_local_level: optionalText(400),
  attorney_ward: optionalText(120),
  attorney_father: optionalText(300),
  attorney_age: optionalText(120),
  attorney_name: optionalText(300),
  attorney_cit_no: optionalText(200),
  attorney_phone: optionalText(200),
  wit1_district: optionalText(200),
  wit1_address: optionalText(400),
  wit1_age: optionalText(120),
  wit1_name: optionalText(300),
  wit2_district: optionalText(200),
  wit2_address: optionalText(400),
  wit2_age: optionalText(120),
  wit2_name: optionalText(300),
  /* step ३ — donor, donee & ward recommendation */
  donor_grandfather: optionalText(300),
  donor_father: optionalText(300),
  donor_district: optionalText(200),
  donor_local_level: optionalText(400),
  donor_ward: optionalText(120),
  donor_age: optionalText(120),
  donor_name: optionalText(300),
  donor_cit_no: optionalText(200),
  donor_cit_date: optionalText(120),
  donor_cit_district: optionalText(200),
  donor_pan: optionalText(200),
  donor_phone: optionalText(200),
  donor_donee_relation: optionalText(300),
  donee_grandfather: optionalText(300),
  donee_father: optionalText(300),
  donee_district: optionalText(200),
  donee_local_level: optionalText(400),
  donee_ward: optionalText(120),
  donee_age: optionalText(120),
  donee_name: optionalText(300),
  donee_cit_no: optionalText(200),
  donee_cit_date: optionalText(120),
  donee_cit_district: optionalText(200),
  property_source_type: optionalText(600),
  effective_clause_text: optionalText(1000),
  municipality_name: optionalText(400),
  ward_no: optionalText(120),
  ward_address: optionalText(600),
  ward_app_date: optionalText(120),
  /* step ४ — dynamic land / kitta rows */
  properties: z.array(propertySchema).min(1).max(40)
});

const courtPlaintRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
courtPlaintRoutes.get('/', (c) =>
  ok(c, {
    format: 'Court Plaint & Bakaspatra (अदालती फारिसी / बकसपत्र) — Court Plaint & Bakaspatra suite (Muluki Civil Code 2074 §§402–413, Civil Procedure Code 2074 §144)',
    documents: [
      'अदालतमा पेश गर्ने फिरादपत्र (Court Plaint) — वादी / प्रतिवादी party boxes + बुँदा १–७ + तपसिल land schedule table',
      'वारेसनामा पत्र (Power of Attorney — दफा १४४) — वारेस / पक्ष signature pair + साक्षी १–२',
      'अदालतमा पेश गर्ने प्रतिउत्तरपत्र (Written Statement) — खण्डन बुँदा १–४',
      'मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift) — दाता / ग्रहीता विवरण बुँदा १–५ + तपसिल land schedule table',
      'स्थानीय तह (वडा कार्यालय) को बकसपत्र सिफारिस तथा चारकिल्ला/नाता प्रमाणित निवेदन — संलग्न १–३'
    ],
    office: 'District Court + Malpot (Land Revenue) Office + Local Ward Office',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
courtPlaintRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: CourtPlaintPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'court-plaint');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildCourtPlaintBakaspatraDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = courtPlaintFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default courtPlaintRoutes;
