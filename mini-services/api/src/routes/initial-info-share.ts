/* ═══════════════════════════════════════════════════════════════
   Initial Information & Share Distribution (कम्पनी स्थापनाको
   जानकारी तथा शुरु शेयर बाँडफाँड) — visitor-driven generator.

   POST /initial-info-share/generate
     Accepts the visitor's form payload — the company & registration
     metadata, the meeting/application dates, the chairperson,
     authorized-person and certifying details, the auditor
     (लेखापरीक्षक) details, the dynamic शेयरवालाको दर्ता किताब
     (दफा ४६ को उपदफा १) shareholder rows and the dynamic लगानीको
     श्रोत फारम investor rows — then renders the official CAMIS
     compliance pack in Kalimati Unicode font and streams the .docx
     straight back as a downloadable file:

       1. कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट
       2. लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय
       3. संचालक समितिको बैठकको निर्णय (माइन्युट)
       4. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र
       5. शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) — 12 columns
       6. लगानीको श्रोत फारम — 7 columns

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildInitialInfoDocx,
  initialInfoFileName,
  type InitialInfoPayload,
  type ShareholderRow,
  type InvestorRow
} from '../lib/engine/initial-info-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable compliance pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const shareholderSchema = z.object({
  name_address: optionalText(400),
  father_husband: optionalText(300),
  cit_district: optionalText(300),
  kitta_from: optionalText(120),
  kitta_to: optionalText(120),
  total_kitta: optionalText(120),
  paid_amount: optionalText(120),
  unpaid_amount: optionalText(120),
  reg_date: optionalText(200),
  cancel_date: optionalText(200),
  nominee_remarks: optionalText(300)
});

const investorSchema = z.object({
  name: optionalText(300),
  address_phone: optionalText(400),
  security_type: optionalText(300),
  invest_amount: optionalText(120),
  source_of_fund: optionalText(400),
  remarks: optionalText(300)
});

const generateSchema = z.object({
  /* company & registration metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(120),
  /* dates */
  incorporation_date: optionalText(120),
  incorporation_meeting_date: optionalText(120),
  auditor_meeting_date: optionalText(120),
  board_meeting_date: optionalText(120),
  application_date: optionalText(120),
  certifying_date: optionalText(120),
  /* capital */
  par_value: optionalText(120),
  /* chairperson */
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* authorized person */
  authorized_name: optionalText(300),
  authorized_role: optionalText(300),
  authorized_cit_no: optionalText(200),
  /* certifying authority */
  certifying_name: optionalText(300),
  certifying_role: optionalText(300),
  /* auditor (लेखापरीक्षक विवरण) */
  auditor_name: optionalText(300),
  auditor_license_no: optionalText(200),
  auditor_address: optionalText(400),
  auditor_phone: optionalText(200),
  auditor_remuneration: optionalText(400),
  /* dynamic rows */
  shareholders: z.array(shareholderSchema).max(20).optional().default([]),
  investors: z.array(investorSchema).max(20).optional().default([])
});

const initialInfoShareRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
initialInfoShareRoutes.get('/', (c) =>
  ok(c, {
    format: 'Initial Information & Share Distribution (कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड) — CAMIS compliance pack',
    documents: [
      'कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट',
      'लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय',
      'संचालक समितिको बैठकको निर्णय (माइन्युट)',
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र',
      'शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १ सँग सम्बन्धित) — १२ महले',
      'लगानीको श्रोत फारम'
    ],
    office: 'OCR / CAMIS',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
initialInfoShareRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: InitialInfoPayload = {
    ...parsed.data,
    shareholders: (parsed.data.shareholders ?? []) as ShareholderRow[],
    investors: (parsed.data.investors ?? []) as InvestorRow[]
  };
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'initial-info-share');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildInitialInfoDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = initialInfoFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default initialInfoShareRoutes;
