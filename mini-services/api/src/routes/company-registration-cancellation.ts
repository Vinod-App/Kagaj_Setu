/* ═══════════════════════════════════════════════════════════════
   Company Registration Cancellation (कम्पनी दर्ता खारेजी) —
   visitor-driven generator.

   POST /company-registration-cancellation/generate
     Accepts the visitor's form payload — the company / letterhead /
     cancellation metadata (reason, operation status, closure audit
     date, declaration date, notice / board-meeting / EGM / CAMIS
     dispatch dates), the dynamic directors attendance list (name +
     position ONLY — printed in the board-minute table and the
     Directors/Shareholders Declaration & Undertaking table), the
     dynamic EGM shareholders (serial, name, share kitta) and the
     IRO + local ward office fields — then renders the official
     CAMIS Company Registration Cancellation (Section 136) suite in
     Kalimati Unicode font and streams the .docx straight back as a
     downloadable file:

       १. संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
       २. संचालक समितिको बैठकको निर्णय (माइन्युट) with the
           संचालकहरुको उपस्थिति table (संचालकको नाम + पद ONLY)
       ३. विशेष साधारण सभाको निर्णय (माइन्युट) with the EGM
           shareholder attendance table
       ४. संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा पत्र
           with the directors' signatory table
       ५. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश
           गर्ने निवेदन पत्र — संलग्न १–६
       ६. आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता)
           निवेदन पत्र — संलग्न १–३
       ७. स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता खारेजी
           निवेदन पत्र — संलग्न १–३

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildCompanyCancellationDocx,
  companyCancellationFileName,
  type CompanyCancellationPayload
} from '../lib/engine/company-cancellation-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable cancellation pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const shareholderSchema = z.object({
  sn: optionalText(120),
  name: optionalText(300),
  kitta: optionalText(200)
});

const generateSchema = z.object({
  /* company, letterhead & cancellation metadata (step १) */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: optionalText(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  company_reg_date: optionalText(120),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  contract_place: optionalText(300),
  cancellation_reason: optionalText(1000),
  operation_status_text: optionalText(600),
  closure_audit_date: optionalText(120),
  declaration_date: optionalText(120),
  notice_dispatch_no: optionalText(200),
  notice_date: optionalText(120),
  board_meeting_date: optionalText(120),
  board_meeting_time: optionalText(200),
  egm_date: optionalText(120),
  egm_time: optionalText(200),
  camis_dispatch_no: optionalText(200),
  camis_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* IRO & ward office (step ४) */
  iro_office_name: optionalText(400),
  iro_office_address: optionalText(600),
  iro_dispatch_no: optionalText(200),
  iro_app_date: optionalText(120),
  tax_clearance_date: optionalText(120),
  municipality_name: optionalText(400),
  ward_no: optionalText(120),
  ward_address: optionalText(600),
  ward_reg_date: optionalText(120),
  ward_reg_no: optionalText(200),
  ward_dispatch_no: optionalText(200),
  ward_app_date: optionalText(120),
  /* dynamic rows */
  directors: z.array(directorSchema).min(1).max(20),
  shareholders: z.array(shareholderSchema).min(1).max(40)
});

const companyCancellationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
companyCancellationRoutes.get('/', (c) =>
  ok(c, {
    format: 'Company Registration Cancellation (कम्पनी दर्ता खारेजी) — CAMIS Company Registration Cancellation suite (Companies Act 2063 §136)',
    documents: [
      'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना',
      'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति (नाम + पद)',
      'विशेष साधारण सभाको निर्णय (माइन्युट) — EGM shareholder attendance table',
      'संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा पत्र',
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने निवेदन पत्र',
      'आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन पत्र',
      'स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता खारेजी निवेदन पत्र'
    ],
    office: 'Company Registrar (OCR / CAMIS) + Inland Revenue Office (IRO) + Local Ward Office',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
companyCancellationRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: CompanyCancellationPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'company-cancellation');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildCompanyCancellationDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = companyCancellationFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default companyCancellationRoutes;
