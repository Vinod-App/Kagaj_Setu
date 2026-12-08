/* ═══════════════════════════════════════════════════════════════
   Annual Tax Return Pack (वार्षिक कर रिटर्न प्याक) —
   visitor-driven generator

   POST /tax-return-pack/generate
     Accepts the visitor's form payload (return form type, company
     & registration metadata, fiscal years & dates, tax office &
     auditor details, the tax return / financial summary figures,
     the dynamic directors attendance list, chairperson /
     authorized person and enclosures), renders the official
     three-document Annual Tax Return Pack — संचालक समितिको बैठक /
     वार्षिक साधारण सभाको निर्णय (माइन्युट), the Inland Revenue
     Office application letter with the financial & tax summary
     table, and the वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा
     अख्तियारनामा पत्र — in Kalimati Unicode font and streams the
     .docx straight back as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildTaxReturnDocx,
  taxReturnFileName,
  TAX_RETURN_DEFAULT_ENCLOSURES,
  type TaxReturnPayload
} from '../lib/engine/tax-return-docx';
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
  /* return form type label, e.g. D-01 / D-03 */
  return_form_type: optionalText(120),
  /* company & registration metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  /* fiscal years, dispatch & dates */
  fiscal_year: optionalText(120),
  current_fiscal_year: optionalText(120),
  dispatch_no: optionalText(120),
  meeting_date: optionalText(120),
  application_date: optionalText(120),
  /* tax office & auditor details */
  tax_officer_designation: optionalText(300),
  tax_office_name: optionalText(300),
  tax_office_address: optionalText(300),
  auditor_firm: optionalText(300),
  auditor_ican: optionalText(200),
  /* tax return & financial summary */
  tax_submission_no: optionalText(200),
  annual_turnover: optionalText(300),
  net_profit_loss: optionalText(300),
  taxable_income: optionalText(300),
  income_tax_amount: optionalText(300),
  tax_voucher_no: optionalText(200),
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

const taxReturnPackRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
taxReturnPackRoutes.get('/', (c) =>
  ok(c, {
    format: 'Annual Tax Return Pack (वार्षिक कर रिटर्न प्याक)',
    documents: [
      'संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय (माइन्युट)',
      'आन्तरिक राजस्व कार्यालय निवेदन पत्र (वित्तीय तथा कर सारांश तालिका सहित)',
      'वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा अख्तियारनामा पत्र'
    ],
    returnFormTypes: ['D-01', 'D-03'],
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: TAX_RETURN_DEFAULT_ENCLOSURES
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
taxReturnPackRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as TaxReturnPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'tax-return');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildTaxReturnDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = taxReturnFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default taxReturnPackRoutes;
