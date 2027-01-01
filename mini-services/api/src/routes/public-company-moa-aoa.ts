/* ═══════════════════════════════════════════════════════════════
   Public Company MOA & AOA (प्रवन्धपत्र / नियमावली) — dedicated
   generator route.

   GET  /public-company-moa-aoa           Format descriptor + defaults
   POST /public-company-moa-aoa/generate  Validates payload & streams
                                          the 3-schedule Kalimati .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildPublicCompanyMoaAoaDocx,
  DEFAULT_PUBLIC_COMPANY_VALUES,
  publicCompanyMoaAoaFileName,
  type PublicCompanyPayload
} from '../lib/engine/public-company-moa-aoa-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

const optionalText = (max = 4000) => z.string().max(max).optional().default('');

const founderSchema = z.object({
  name: optionalText(300),
  addr: optionalText(400),
  phone: optionalText(120),
  email: optionalText(200),
  father: optionalText(300),
  id: optionalText(200),
  shares: optionalText(100),
  witness_name: optionalText(300),
  witness_addr: optionalText(400),
  witness_id: optionalText(200)
});

const generateSchema = z.object({
  company_name_np: z.string().min(1, 'company_name_np is required').max(400),
  company_name_en: z.string().min(1, 'company_name_en is required').max(400),
  district: optionalText(200),
  muni_ward: optionalText(400),
  nature_of_business: optionalText(1000),
  ocr_address: optionalText(400),
  app_date: optionalText(120),
  draft_bs: optionalText(120),

  authorized_capital: optionalText(200),
  share_par_value: optionalText(100),
  auth_ordinary_shares: optionalText(120),
  auth_preference_shares: optionalText(120),
  issued_capital: optionalText(200),
  issued_ordinary_shares: optionalText(120),
  issued_preference_shares: optionalText(120),
  paid_up_capital: optionalText(200),
  public_ordinary_pct: optionalText(60),
  public_preference_pct: optionalText(60),
  share_class_a: optionalText(1000),
  share_class_b: optionalText(1000),
  rule_8_variation: optionalText(1500),
  pref_share_details: optionalText(2000),
  min_founder_shares: optionalText(100),
  share_cert_signers: optionalText(600),
  buyback_details: optionalText(1500),
  debenture_details: optionalText(1500),
  inspection_notice_days: optionalText(60),
  restrict_a: optionalText(600),
  restrict_b: optionalText(600),
  restrict_c: optionalText(600),

  obj_a: optionalText(1500),
  obj_b: optionalText(1500),
  obj_c: optionalText(1500),
  obj_d: optionalText(1500),
  moa_12_extra: optionalText(2000),
  agm_first_months: optionalText(60),
  agm_next_months: optionalText(60),
  agm_notice_days: optionalText(60),
  egm_notice_days: optionalText(60),
  adjourned_agm_days: optionalText(60),
  adjourned_pub_days: optionalText(60),
  rule_20_other: optionalText(1500),
  rule_21_special: optionalText(1500),
  quorum_pct: optionalText(60),
  quorum_count: optionalText(60),

  board_total_count: optionalText(60),
  board_independent_count: optionalText(60),
  board_tenure_years: optionalText(60),
  min_director_shares: optionalText(100),
  board_members: z.array(z.string().max(300)).optional().default([]),
  rule_30_reappoint: optionalText(1000),
  rule_31_special: optionalText(1000),
  rule_33_duties: optionalText(1500),
  rule_37_caller: optionalText(600),
  rule_41_audit_comm: optionalText(1500),
  copy_fee_doc: optionalText(60),
  copy_fee_agm: optionalText(60),
  copy_fee_board: optionalText(60),
  copy_fee_share_cert: optionalText(60),
  copy_fee_reg: optionalText(60),
  rule_49_special_biz: optionalText(1500),
  rule_50_other: optionalText(1500),

  founders: z.array(founderSchema).min(1).max(20)
});

const publicCompanyMoaAoaRoutes = new Hono<AppEnv>();

publicCompanyMoaAoaRoutes.get('/', (c) =>
  ok(c, {
    format: 'Public Company MOA & AOA (प्रवन्धपत्र / नियमावली) — Companies Act 2063 Schedule-15, Schedule-11 & Schedule-1',
    documents: [
      'अनुसूची-15 (दफा 20(4)) — पब्लिक लिमिटेड कम्पनीको नियमावली (परिच्छेद 1–6, नियम 1–53)',
      'अनुसूची-11 (दफा 18(6)) — पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्र (दफा 1–15)',
      'अनुसूची-1 (दफा 4(1)) — कम्पनी संस्थापना निवेदन (तपसिल 1–9 र निवेदक विवरण)'
    ],
    defaults: DEFAULT_PUBLIC_COMPANY_VALUES,
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

publicCompanyMoaAoaRoutes.post('/generate', requireAuth, async (c) => {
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

  const gate = await openServiceGenerationGate(c, 'public-company-moa-aoa');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildPublicCompanyMoaAoaDocx(parsed.data as PublicCompanyPayload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = publicCompanyMoaAoaFileName(parsed.data.company_name_en);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default publicCompanyMoaAoaRoutes;
