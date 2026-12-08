/* ═══════════════════════════════════════════════════════════════
   PAN/VAT Registration (स्थायी लेखा नम्बर / भ्याट दर्ता) —
   visitor-driven generator

   POST /pan-vat-registration/generate
     Accepts the visitor's form payload (registration type, company
     & registration metadata, tax office details, the dynamic
     directors attendance list, chairperson / authorized person,
     location map and enclosures), renders the official three-
     document PAN/VAT pack — संचालक समितिको निर्णय (माइन्युट),
     the IRD application letter and the अख्तियारनामा तथा
     स्व–घोषणा पत्र with the Location Map block — in Kalimati
     Unicode font and streams the .docx straight back as a
     downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildPanVatDocx,
  panVatFileName,
  PAN_VAT_DEFAULT_ENCLOSURES,
  type PanVatPayload
} from '../lib/engine/pan-vat-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300),
  shares: optionalText(300)
});

const generateSchema = z.object({
  /* PAN | VAT | PAN & VAT — the full Nepali label is sent */
  registration_type: optionalText(200),
  /* company & registration metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  company_reg_date: optionalText(120),
  contact_no: optionalText(200),
  /* fiscal year, dispatch & dates */
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(120),
  meeting_date: optionalText(120),
  application_date: optionalText(120),
  /* PAN / VAT & tax office details */
  submission_no: optionalText(200),
  business_nature: optionalText(600),
  tax_officer_designation: optionalText(300),
  tax_office_name: optionalText(300),
  tax_office_address: optionalText(300),
  /* attendance (उपस्थिति) — dynamic directors/shareholders list */
  directors: z.array(directorSchema).max(12).optional().default([]),
  /* chairperson & authorized person */
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  authorized_person_name: z.string().min(1, 'authorized_person_name is required').max(300),
  authorized_person_role: optionalText(300),
  authorized_person_cit_no: optionalText(200),
  /* location map (लोकेसन नक्सा) */
  district: optionalText(200),
  municipality: optionalText(200),
  ward_no: optionalText(120),
  tole_street: optionalText(300),
  landmark: optionalText(300),
  /* संलग्न कागजात — newline separated; official defaults when empty */
  enclosure_list: optionalText(6000)
});

const panVatRegistrationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
panVatRegistrationRoutes.get('/', (c) =>
  ok(c, {
    format: 'PAN/VAT Registration (स्थायी लेखा नम्बर / भ्याट दर्ता)',
    documents: [
      'संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)',
      'आन्तरिक राजस्व कार्यालय निवेदन पत्र',
      'अख्तियारनामा तथा स्व–घोषणा पत्र (लोकेसन नक्सा सहित)'
    ],
    registrationTypes: ['PAN', 'VAT', 'PAN & VAT'],
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: PAN_VAT_DEFAULT_ENCLOSURES
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
panVatRegistrationRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as PanVatPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'pan-vat');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildPanVatDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = panVatFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default panVatRegistrationRoutes;
