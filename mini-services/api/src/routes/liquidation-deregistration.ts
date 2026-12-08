/* ═══════════════════════════════════════════════════════════════
   Liquidation / De-registration (परिसमापन / खारेजी) — visitor-driven
   generator.

   POST /liquidation-deregistration/generate
     Accepts the visitor's form payload — the company / letterhead /
     filing / liquidation metadata (applicable section, liquidation
     reason, notice / board-meeting / liquidator-appointment / EGM /
     CAMIS dispatch dates), the dynamic directors attendance list
     (name + position ONLY), the dynamic EGM shareholders (serial,
     name, share kitta), the liquidator and auditor details, the
     Declaration of Solvency figures, the liquidator's final report
     rows and the tax office (IRO) fields — then renders the
     official CAMIS Company Liquidation / De-registration suite in
     Kalimati Unicode font and streams the .docx straight back as a
     downloadable file:

       १. संचालक समितिको बैठक आह्वान
       २. संचालक समितिको बैठकको निर्णय (माइन्युट) with the
           संचालकहरुको उपस्थिति table (संचालकको नाम + पद ONLY)
       ३. संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति
           माइन्युट) — कम्पनी ऐन, २०६३ को दफा १२८
       ४. विशेष साधारण सभाको निर्णय (माइन्युट) with the EGM
           shareholder attendance table
       ५. शोधक्षमताको घोषणापत्र (Declaration of Solvency —
           दफा १२७) with the directors' signatory table
       ६. लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४)
           with the 6-row report table
       ७. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
           निवेदन पत्र — संलग्न १–६
       ८. आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता)
           निवेदन — संलग्न १–३

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildLiquidationDocx,
  liquidationFileName,
  type LiquidationPayload
} from '../lib/engine/liquidation-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable liquidation pack. */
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
  /* company, letterhead & filing metadata (step १) */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: optionalText(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  company_reg_date: optionalText(120),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  contract_place: optionalText(300),
  applicable_section: optionalText(300),
  liquidation_reason: optionalText(1000),
  notice_dispatch_no: optionalText(200),
  notice_date: optionalText(120),
  board_meeting_date: optionalText(120),
  board_meeting_time: optionalText(200),
  liquidator_appt_date: optionalText(120),
  liquidator_appt_time: optionalText(200),
  egm_date: optionalText(120),
  egm_time: optionalText(200),
  camis_dispatch_no: optionalText(200),
  camis_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* liquidator & auditor (step ३) */
  liquidator_name: z.string().min(1, 'liquidator_name is required').max(300),
  liquidator_address: optionalText(600),
  liquidator_id: optionalText(200),
  liquidator_fee: optionalText(200),
  auditor_name: optionalText(300),
  auditor_ican: optionalText(200),
  /* solvency, final report & IRO (step ४) */
  solvency_as_of_date: optionalText(120),
  total_assets: optionalText(200),
  total_liabilities: optionalText(200),
  debt_status_text: optionalText(600),
  solvency_date: optionalText(120),
  public_notice_date: optionalText(120),
  newspaper_name: optionalText(300),
  realized_assets: optionalText(200),
  settled_liabilities: optionalText(200),
  liquidation_expenses: optionalText(200),
  surplus_distributed: optionalText(200),
  final_report_date: optionalText(120),
  iro_office_name: optionalText(400),
  iro_office_address: optionalText(600),
  iro_dispatch_no: optionalText(200),
  iro_app_date: optionalText(120),
  tax_clearance_date: optionalText(120),
  /* dynamic rows */
  directors: z.array(directorSchema).min(1).max(20),
  shareholders: z.array(shareholderSchema).min(1).max(40)
});

const liquidationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
liquidationRoutes.get('/', (c) =>
  ok(c, {
    format: 'Liquidation / De-registration (परिसमापन / खारेजी) — CAMIS Company Liquidation / De-registration suite (Companies Act 2063 §126–135 / §136)',
    documents: [
      'संचालक समितिको बैठक आह्वान',
      'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति (नाम + पद)',
      'संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति माइन्युट) — दफा १२८',
      'विशेष साधारण सभाको निर्णय (माइन्युट) — EGM shareholder attendance table',
      'शोधक्षमताको घोषणापत्र (Declaration of Solvency) — दफा १२७',
      "लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन — दफा १३३/१३४",
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र',
      'आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन'
    ],
    office: 'Company Registrar (OCR / CAMIS) + Inland Revenue Office (IRO)',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
liquidationRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: LiquidationPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'liquidation');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildLiquidationDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = liquidationFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default liquidationRoutes;
