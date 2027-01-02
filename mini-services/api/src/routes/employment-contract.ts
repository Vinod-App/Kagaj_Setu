/* ═══════════════════════════════════════════════════════════════
   Employment Service Contract Pack — dedicated generator route.
   Reconstructs all 6 pages (Appointment Letter, Sec. 11 Contract,
   Joining KYC & NDA, Confirmation + Experience/Relieving Letter,
   and Navy #1E3A8A 12-Clause Employment Service Contract).
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildEmploymentContractDocx,
  employmentContractFileName,
  type EmploymentContractPayload
} from '../lib/engine/employment-contract-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

const opt = (max = 1000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  contract_date: opt(120),
  contract_place: opt(200),
  company_name_np: z.string().min(1, 'company_name_np is required').max(400),
  company_reg_no: opt(120),
  company_pan: opt(120),
  company_address: opt(500),
  company_phone: opt(120),
  company_rep_name: opt(300),
  company_rep_designation: opt(200),

  employee_name: z.string().min(1, 'employee_name is required').max(300),
  employee_father_name: opt(300),
  employee_citizenship_no: opt(120),
  employee_citizenship_district: opt(120),
  employee_address: opt(500),
  employee_phone: opt(100),
  employee_email: opt(200),

  department: opt(200),
  job_title: opt(200),
  job_level: opt(160),
  employment_type: opt(160),
  work_location: opt(300),
  start_date: opt(120),
  probation_months: opt(60),
  working_hours: opt(200),
  duties_note: opt(3000),

  basic_salary: opt(120),
  allowances: opt(120),
  gross_salary: opt(120),
  pay_day: opt(160),
  notice_days: opt(60),
  witness_1_name: opt(300),
  witness_1_addr: opt(400),
  witness_2_name: opt(300),
  witness_2_addr: opt(400),

  fiscal_year: opt(60),
  dispatch_no: opt(120),
  issue_date: opt(120),
  contract_no: opt(120),
  contract_duration: opt(200),
  daily_hours: opt(60),
  weekly_hours: opt(60),
  weekly_off: opt(100),
  benefits_summary: opt(500),
  employee_pan: opt(120),
  employee_ssf: opt(120),
  employee_dob: opt(120),
  employee_temp_address: opt(500),
  employee_spouse: opt(300),
  employee_education: opt(400),
  employee_experience: opt(400),
  bank_name: opt(200),
  bank_account_no: opt(120),
  emergency_contact_name: opt(300),
  emergency_relation: opt(120),
  emergency_phone: opt(100),
  confirmation_date: opt(120),
  relieving_date: opt(120),
  conduct_remark: opt(400)
});

const employmentContractRoutes = new Hono<AppEnv>();

employmentContractRoutes.get('/', (c) =>
  ok(c, {
    format: 'Employment Service Contract Complete Pack (6 pages) — Labor Act 2074 / Labor Rules 2075',
    pages: [
      'Page 1: नियुक्ति पत्र (Appointment Letter)',
      'Page 2: रोजगार करारनामा (Employment Contract — दफा 11)',
      'Page 3: Joining KYC & NDA (गोपनीयता कबुलियतनामा)',
      'Page 4: Confirmation Letter + Experience & Relieving Letter',
      'Pages 5–6: रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र (Navy #1E3A8A, Clauses 1–12)'
    ],
    office: 'Labour Office',
    font: 'Kalimati',
    output: 'docx'
  })
);

employmentContractRoutes.post('/generate', requireAuth, async (c) => {
  const json = await c.req.json().catch(() => null);
  if (!json) {
    return c.json(
      { success: false, error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' } },
      400
    );
  }
  const parsed = generateSchema.safeParse(json);
  if (!parsed.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload',
          details: parsed.error.issues
        }
      },
      400
    );
  }

  const gate = await openServiceGenerationGate(c, 'employment-contract');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildEmploymentContractDocx(parsed.data as EmploymentContractPayload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = employmentContractFileName(parsed.data.employee_name);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default employmentContractRoutes;
