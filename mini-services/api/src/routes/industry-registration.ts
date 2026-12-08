/* ═══════════════════════════════════════════════════════════════
   Industry Registration Certificate (उद्योग दर्ता प्रमाणपत्र) —
   visitor-driven generator

   POST /industry-registration/generate
     Accepts the visitor's form payload (company & meeting / DOI
     application metadata, the dynamic संचालकहरुको उपस्थिति
     directors list, the industry classification / location /
     capital & capacity details and the certificate format
     metadata), renders the official six-document DOI Industry
     Registration pack — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना,
     संचालक समितिको बैठकको निर्णय (माइन्युट) with the संचालकहरुको
     उपस्थिति table (संचालकको नाम + संचालकको पद ONLY), उद्योग दर्ताको
     विस्तृत विवरण (Industry Registration Detail Sheet), वातावरणीय
     प्रभाव तथा प्रचलित कानून पालना गर्ने स्वघोषणा पत्र, उद्योग विभाग,
     त्रिपुरेश्वरमा उद्योग दर्ता प्रमाणपत्रको लागि निवेदन पत्र and
     उद्योग दर्ता प्रमाणपत्र (ढाँचा) — in Kalimati Unicode font and
     streams the .docx straight back as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildIndustryRegistrationDocx,
  industryRegistrationFileName,
  INDUSTRY_REGISTRATION_DEFAULT_ENCLOSURES,
  type IndustryRegistrationPayload
} from '../lib/engine/industry-registration-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const generateSchema = z.object({
  /* step १ — company & meeting / DOI application metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  notice_dispatch_no: optionalText(120),
  notice_date: optionalText(120),
  board_meeting_date: optionalText(120),
  board_meeting_time: optionalText(120),
  doi_dispatch_no: optionalText(120),
  doi_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: z.array(directorSchema).max(12).optional().default([]),
  /* step ३ — industry classification, location, capital & capacity */
  industry_name: z.string().min(1, 'industry_name is required').max(400),
  industry_classification: optionalText(400),
  main_products_services: optionalText(2000),
  industry_location: optionalText(600),
  land_building_status: optionalText(600),
  fixed_capital: optionalText(200),
  working_capital: optionalText(200),
  total_capital: optionalText(200),
  annual_capacity: optionalText(400),
  estimated_employment: optionalText(400),
  main_machinery: optionalText(2000),
  raw_material_source: optionalText(1000),
  /* step ४ — certificate format metadata */
  ind_reg_no: optionalText(200),
  ind_reg_date: optionalText(120)
});

const industryRegistrationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
industryRegistrationRoutes.get('/', (c) =>
  ok(c, {
    format: 'Industry Registration Certificate (उद्योग दर्ता प्रमाणपत्र)',
    documents: [
      'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना',
      'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र)',
      'उद्योग दर्ताको विस्तृत विवरण (Industry Registration Detail Sheet)',
      'वातावरणीय प्रभाव तथा प्रचलित कानून पालना गर्ने स्वघोषणा पत्र',
      'उद्योग विभाग, त्रिपुरेश्वरमा उद्योग दर्ता प्रमाणपत्रको लागि निवेदन पत्र',
      'उद्योग दर्ता प्रमाणपत्र (ढाँचा)'
    ],
    office: 'उद्योग विभाग (Department of Industry) — त्रिपुरेश्वर, काठमाडौं',
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: INDUSTRY_REGISTRATION_DEFAULT_ENCLOSURES
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
industryRegistrationRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as IndustryRegistrationPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'industry-registration');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildIndustryRegistrationDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = industryRegistrationFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default industryRegistrationRoutes;
