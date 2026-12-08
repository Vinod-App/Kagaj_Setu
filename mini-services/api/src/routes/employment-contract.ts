/* ═══════════════════════════════════════════════════════════════
   Employment Contract (रोजगार सम्झौता) — visitor-driven generator.

   POST /employment-contract/generate
     Accepts the visitor's form payload — the company / letterhead /
     contract metadata, the employee's personal, identification,
     bank & emergency (Joining KYC) details, the role / terms /
     compensation / schedule & witnesses and the confirmation /
     relieving details — then renders the official 4-page
     Employment Contract suite in Kalimati Unicode font and streams
     the .docx straight back as a downloadable file:

       1. नियुक्ति पत्र (Appointment Letter)
       2. रोजगार करारनामा (Employment Contract) — नेपालको श्रम ऐन,
          २०७४ को दफा ११ तथा श्रम नियमावली, २०७५ बमोजिम
       3. कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता
          कबुलियतनामा (NDA)
       4. परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र र अनुभव तथा
          कार्यमुक्ति प्रमाणपत्र

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildEmploymentDocx,
  employmentFileName,
  type EmploymentPayload
} from '../lib/engine/employment-contract-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable employment contract pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* company, letterhead & contract metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  company_address: optionalText(600),
  reg_number: optionalText(200),
  pan_number: optionalText(200),
  company_phone: optionalText(200),
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(200),
  issue_date: optionalText(120),
  contract_no: z.string().min(1, 'contract_no is required').max(200),
  contract_date: z.string().min(1, 'contract_date is required').max(120),
  contract_place: z.string().min(1, 'contract_place is required').max(400),
  employer_rep: z.string().min(1, 'employer_rep is required').max(300),
  employer_role: optionalText(300),
  /* employee personal, identification, bank & emergency (Joining KYC) */
  employee_name: z.string().min(1, 'employee_name is required').max(300),
  employee_guardian: optionalText(300),
  employee_spouse: optionalText(300),
  employee_dob: optionalText(120),
  employee_address: z.string().min(1, 'employee_address is required').max(600),
  employee_temp_address: optionalText(600),
  employee_cit_no: optionalText(200),
  employee_pan: optionalText(200),
  employee_ssf: optionalText(200),
  employee_phone: optionalText(200),
  employee_education: optionalText(600),
  employee_experience: optionalText(600),
  bank_name: optionalText(300),
  bank_account_no: optionalText(200),
  emergency_contact_name: optionalText(300),
  emergency_relation: optionalText(200),
  emergency_phone: optionalText(200),
  /* role, terms, compensation, schedule & witnesses */
  job_title: z.string().min(1, 'job_title is required').max(300),
  job_level: optionalText(200),
  department: optionalText(300),
  employment_type: optionalText(300),
  contract_duration: optionalText(300),
  probation_period: optionalText(200),
  joining_date: z.string().min(1, 'joining_date is required').max(120),
  work_location: optionalText(400),
  job_duties: optionalText(2000),
  daily_hours: optionalText(120),
  weekly_hours: optionalText(120),
  weekly_off: optionalText(200),
  basic_salary: optionalText(200),
  allowances: optionalText(400),
  gross_salary: optionalText(200),
  benefits_summary: optionalText(1000),
  notice_days: optionalText(120),
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600),
  /* confirmation & experience / relieving */
  confirmation_date: optionalText(120),
  relieving_date: optionalText(120),
  conduct_remark: optionalText(1000)
});

const employmentRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
employmentRoutes.get('/', (c) =>
  ok(c, {
    format: 'Employment Contract (रोजगार सम्झौता) — Labour Act 2074 Section 11 appointment & employment suite',
    documents: [
      'नियुक्ति पत्र (Appointment Letter)',
      'रोजगार करारनामा (Employment Contract) — श्रम ऐन, २०७४ को दफा ११',
      'कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)',
      'परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र र अनुभव तथा कार्यमुक्ति प्रमाणपत्र'
    ],
    office: 'Labour Office',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
employmentRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: EmploymentPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'employment-contract');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildEmploymentDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = employmentFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default employmentRoutes;
