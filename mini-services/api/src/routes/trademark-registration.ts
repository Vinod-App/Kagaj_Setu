/* ═══════════════════════════════════════════════════════════════
   Trademark Registration (ट्रेडमार्क दर्ता) —
   visitor-driven generator

   POST /trademark-registration/generate
     Accepts the visitor's form payload (company & registration
     metadata, fiscal year / dispatch & dates, the trademark &
     classification details — name, type, class, goods & services,
     colour / style —, the dynamic directors attendance list,
     chairperson / authorized person and enclosures), renders the
     official three-document Trademark Registration pack — संचालक
     समितिको बैठक / एकल संचालकको निर्णय (माइन्युट) per the पेटेन्ट,
     डिजाइन र ट्रेडमार्क ऐन, २०२२, the Department of Industry (Trade
     Mark Branch) application letter with the trademark specification
     table, and the ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा
     स्व–घोषणा पत्र — in Kalimati Unicode font and streams the .docx
     straight back as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildTrademarkDocx,
  trademarkFileName,
  TRADEMARK_DEFAULT_ENCLOSURES,
  type TrademarkPayload
} from '../lib/engine/trademark-docx';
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
  /* company & registration metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  /* fiscal year (पत्र संख्या), dispatch & dates */
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(120),
  meeting_date: optionalText(120),
  application_date: optionalText(120),
  /* trademark & classification details */
  trademark_name: z.string().min(1, 'trademark_name is required').max(400),
  trademark_type: optionalText(300),
  trademark_class: optionalText(120),
  goods_services_class: optionalText(2000),
  mark_color_style: optionalText(1000),
  /* attendance (उपस्थिति) — dynamic directors/shareholders list */
  directors: z.array(directorSchema).max(12).optional().default([]),
  /* chairperson & authorized person */
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  authorized_person_name: z.string().min(1, 'authorized_person_name is required').max(300),
  authorized_person_role: optionalText(300),
  authorized_person_cit_no: optionalText(200),
  /* संलग्न कागजात — newline separated; official defaults when empty */
  enclosure_list: optionalText(6000)
});

const trademarkRegistrationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
trademarkRegistrationRoutes.get('/', (c) =>
  ok(c, {
    format: 'Trademark Registration (ट्रेडमार्क दर्ता प्याक)',
    documents: [
      'संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट) — पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२',
      'उद्योग विभाग (ट्रेडमार्क शाखा) निवेदन पत्र — ट्रेडमार्क विवरण तालिका सहित',
      'ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा स्व–घोषणा पत्र'
    ],
    office: 'उद्योग विभाग (Department of Industry) — ट्रेडमार्क शाखा, त्रिपुरेश्वर',
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: TRADEMARK_DEFAULT_ENCLOSURES
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
trademarkRegistrationRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as TrademarkPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'trademark');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildTrademarkDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = trademarkFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default trademarkRegistrationRoutes;
