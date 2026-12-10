/* ═══════════════════════════════════════════════════════════════
   व्यवसाय / एकल स्वामित्व दर्ता (Business / Sole Proprietorship
   Registration) — visitor-driven generator

   POST /sole-proprietorship/generate
     Accepts the visitor's form payload (the registering office &
     firm details, the proprietor details, the family consent /
     ward recommendation / commercial rent details and the IRD
     PAN/VAT registration details), renders the COMPLETE
     five-document sole proprietorship registration pack under the
     Private Firm Registration Act, 2014 (प्राइभेट फर्म रजिष्ट्रेशन
     ऐन, २०१४) / Rules, 2034 (नियमावली, २०३४), the Civil Code, 2074
     (मुलुकी देवानी संहिता, २०७४) and the Income Tax Act, 2058 /
     VAT Act, 2052:

     १. प्राइभेट फर्म दर्ता दरखास्त फाराम — with the 11-row
        specification table, the right/left thumbprint boxes and
        the proprietor signature block.
     २. परिवारको मञ्जुरीनामा पत्र — with the consent giver details,
        thumbprint boxes and signature block.
     ३. वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र — with the
        enclosures.
     ४. घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि) — with
        clauses १–६ and the landlord / proprietor / witness
        signature blocks.
     ५. आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT)
        दर्ता निवेदन तथा कबुलियतनामा — with the taxpayer
        declaration and the enclosures.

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
  buildSoleProprietorshipDocx,
  soleProprietorshipFileName,
  type SoleProprietorshipPayload
} from '../lib/engine/sole-proprietorship-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable registration pack — the
   registering office, the firm's identity & address, the business
   objective & capital, the proprietor's identity, the family
   consent essentials, the lease essentials and the IRD
   registration type & office. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* step १ — registering office, firm details & proprietor details */
  application_date: optionalText(120),
  registering_officer_title: z.string().min(1, 'registering_officer_title is required').max(300),
  registering_office_name: z.string().min(1, 'registering_office_name is required').max(400),
  registering_office_address: optionalText(600),
  firm_name_np: z.string().min(1, 'firm_name_np is required').max(400),
  firm_name_en: optionalText(400),
  firm_district: z.string().min(1, 'firm_district is required').max(200),
  firm_municipality: z.string().min(1, 'firm_municipality is required').max(300),
  firm_ward: z.string().min(1, 'firm_ward is required').max(60),
  firm_tole: optionalText(300),
  firm_contact: optionalText(200),
  business_objectives: z.string().min(1, 'business_objectives is required').max(3000),
  firm_capital: z.string().min(1, 'firm_capital is required').max(200),
  firm_capital_words: z.string().min(1, 'firm_capital_words is required').max(400),
  proprietor_name: z.string().min(1, 'proprietor_name is required').max(300),
  proprietor_perm_address: z.string().min(1, 'proprietor_perm_address is required').max(600),
  proprietor_citizenship_no: z.string().min(1, 'proprietor_citizenship_no is required').max(200),
  citizenship_district: optionalText(200),
  citizenship_date: optionalText(120),
  father_or_spouse_name: optionalText(300),
  grandfather_name: optionalText(300),
  /* step २ — family consent, ward recommendation & commercial rent */
  consent_giver_name: z.string().min(1, 'consent_giver_name is required').max(300),
  consent_giver_relation: z.string().min(1, 'consent_giver_relation is required').max(200),
  consent_giver_citizenship: optionalText(200),
  landlord_name: z.string().min(1, 'landlord_name is required').max(300),
  landlord_address: optionalText(600),
  landlord_citizenship: optionalText(200),
  landlord_contact: optionalText(200),
  property_kitta_no: z.string().min(1, 'property_kitta_no is required').max(200),
  rented_portion: z.string().min(1, 'rented_portion is required').max(300),
  rent_agreement_date: optionalText(120),
  rent_from_date: z.string().min(1, 'rent_from_date is required').max(120),
  rent_to_date: z.string().min(1, 'rent_to_date is required').max(120),
  rent_duration: optionalText(200),
  monthly_rent_amount: z.string().min(1, 'monthly_rent_amount is required').max(200),
  monthly_rent_words: z.string().min(1, 'monthly_rent_words is required').max(400),
  rent_payment_day: optionalText(120),
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600),
  /* step ३ — IRD (PAN / VAT) registration */
  ird_office_location: z.string().min(1, 'ird_office_location is required').max(300),
  tax_reg_type: z.enum(['PAN', 'VAT', 'PAN / VAT'], { message: 'tax_reg_type must be "PAN", "VAT" or "PAN / VAT"' }),
  firm_reg_no: optionalText(200),
  firm_reg_date: optionalText(120),
  ird_submission_no: optionalText(200),
  proprietor_personal_pan: optionalText(200)
});

const soleProprietorshipRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
soleProprietorshipRoutes.get('/', (c) =>
  ok(c, {
    format: 'व्यवसाय / एकल स्वामित्व दर्ता (Business / Sole Proprietorship Registration)',
    documents: [
      'प्राइभेट फर्म दर्ता दरखास्त फाराम (11-row specification table, right/left thumbprint boxes, proprietor signature)',
      'परिवारको मञ्जुरीनामा पत्र (thumbprint boxes, consent giver details)',
      'वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र (enclosures)',
      'घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि) — Civil Code, 2074 clauses + landlord/proprietor/witness signatures',
      'आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT) दर्ता निवेदन तथा कबुलियतनामा'
    ],
    acts: [
      'प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा नियमावली, २०३४',
      'मुलुकी देवानी संहिता (Civil Code), २०७४',
      'आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२'
    ],
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
soleProprietorshipRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as SoleProprietorshipPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'business-registration');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildSoleProprietorshipDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = soleProprietorshipFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default soleProprietorshipRoutes;
