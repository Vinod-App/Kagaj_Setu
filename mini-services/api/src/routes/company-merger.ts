/* ═══════════════════════════════════════════════════════════════
   Company Merger (कम्पनी गाभ्ने / मर्ज गर्ने) — dedicated route.

   GET  /company-merger           Format descriptor
   POST /company-merger/generate  Streams 5-page Kalimati .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildCompanyMergerDocx,
  companyMergerFileName,
  mergerTargets,
  type CompanyMergerPayload
} from '../lib/engine/company-merger-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

const optionalText = (max = 2000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  acquirer_name: z.string().min(1, 'acquirer_name is required').max(400),
  acquirer_address: optionalText(600),
  acquirer_reg_no: z.string().min(1, 'acquirer_reg_no is required').max(200),
  acquirer_pan: optionalText(200),
  acquirer_contact: optionalText(200),
  targets: z
    .array(
      z.object({
        name: optionalText(400),
        address: optionalText(600),
        reg_no: optionalText(200),
        rep_name: optionalText(300),
        rep_role: optionalText(200)
      })
    )
    .max(20)
    .optional(),
  target_1_name: optionalText(400),
  target_1_address: optionalText(600),
  target_1_reg_no: optionalText(200),
  target_2_name: optionalText(400),
  target_2_address: optionalText(600),
  target_2_reg_no: optionalText(200),
  ocr_address: optionalText(400),
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(200),
  app_date: optionalText(120),
  audit_fy: optionalText(120),
  next_fy: optionalText(120),
  attorney_name: optionalText(300),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(200),
  t1_rep_name: optionalText(300),
  t1_rep_role: optionalText(200),
  t2_rep_name: optionalText(300),
  t2_rep_role: optionalText(200),
  joint_venue: optionalText(400),
  joint_date: optionalText(120),
  joint_time: optionalText(120),
  board_date: optionalText(120),
  board_time: optionalText(120),
  agm_date: optionalText(120),
  agm_time: optionalText(120),
  agm_venue: optionalText(400),
  auditor_name: optionalText(300),
  merger_agreement_date: optionalText(120),
  swap_ratio: optionalText(200),
  auth_capital: optionalText(200),
  auth_shares: optionalText(200),
  issued_capital: optionalText(200),
  paid_capital: optionalText(200),
  per_share_val: optionalText(200),
  collected_amount: optionalText(200),
  pending_amount: optionalText(200),
  loan_investment_note: optionalText(1000)
});

const companyMergerRoutes = new Hono<AppEnv>();

companyMergerRoutes.get('/', (c) =>
  ok(c, {
    format: 'Company Merger (कम्पनी गाभ्ने / मर्ज गर्ने) — Companies Act 2063 & Section 51(1), CAMIS Portal',
    documents: [
      'कम्पनी गाभ्ने (मर्ज गर्ने) निवेदन पत्र (संलग्न १–६)',
      'संचालक समितिको संयुक्त बैठक (सबै कम्पनीको उपस्थिति तालिका)',
      'संचालक समितिको बैठक (साधारण सभा आह्वान प्रस्ताव १–६)',
      'वार्षिक / विशेष साधारण सभाको निर्णय (निर्णय १–५)',
      'दफा ५१(१) बमोजिमको लगत (क–ञ)'
    ],
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

companyMergerRoutes.post('/generate', requireAuth, async (c) => {
  const json = await c.req.json().catch(() => null);
  if (!json) {
    return c.json(
      {
        success: false,
        error: { code: 'BAD_JSON', message: 'Request body must be JSON' },
        requestId: c.get('requestId') ?? ''
      },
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

  const resolvedTargets = mergerTargets(parsed.data);
  if (!resolvedTargets[0]?.name) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targets.0.name: at least one target company name is required',
          details: [{ path: 'targets.0.name', message: 'At least one target company name is required' }]
        },
        requestId: c.get('requestId') ?? ''
      },
      422
    );
  }

  const payload: CompanyMergerPayload = {
    ...parsed.data,
    targets: resolvedTargets,
    ocr_address: parsed.data.ocr_address || 'त्रिपुरेश्वर, काठमाडौं',
    fiscal_year: parsed.data.fiscal_year || '२०८३/८४',
    audit_fy: parsed.data.audit_fy || '०८२/०८३',
    next_fy: parsed.data.next_fy || '२०८३/०८४',
    chairperson_role: parsed.data.chairperson_role || 'संचालक अध्यक्ष',
    swap_ratio: parsed.data.swap_ratio || '१:१ (एक बराबर एक)',
    per_share_val: parsed.data.per_share_val || 'रू. १००/–',
    pending_amount: parsed.data.pending_amount || 'छैन',
    loan_investment_note: parsed.data.loan_investment_note || 'लेखापरीक्षण प्रतिवेदनमा उल्लेख भए बमोजिम'
  };

  const gate = await openServiceGenerationGate(c, 'company-merger');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildCompanyMergerDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = companyMergerFileName(payload);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default companyMergerRoutes;
