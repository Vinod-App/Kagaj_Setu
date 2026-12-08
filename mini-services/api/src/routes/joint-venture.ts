/* ═══════════════════════════════════════════════════════════════
   Joint Venture Agreement — visitor-driven generator

   POST /joint-venture/generate
     Accepts the visitor's form payload (execution, Nepalese party
     & foreign investor details, the industry / project scope,
     capital structure & shareholding details and the governance,
     technology transfer, term, dispute resolution & witnesses
     details), renders the official Joint Venture Agreement for
     filing with the Department of Industry, Tripureswor, Kathmandu,
     Nepal under the Foreign Investment and Technology Transfer
     Act, 2075 (2019) (FITTA) and the FITTA Rules, 2077 (2021) —
     the centered JOINT VENTURE AGREEMENT title banner, the two
     party blocks, RECITALS, ARTICLE 1 through ARTICLE 7, the
     Capital Structure & Shareholding comparison table, the dual
     party signature blocks and the witness lines — in Georgia
     (per the uploaded template) and streams the .docx straight
     back as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildJointVentureDocx,
  jointVentureFileName,
  type JointVenturePayload
} from '../lib/engine/joint-venture-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal agreement. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* step 1 — execution, Nepalese party & foreign investor details */
  execution_date: optionalText(200),
  execution_place: optionalText(300),
  nepali_party_name: z.string().min(1, 'nepali_party_name is required').max(400),
  nepali_reg_no: z.string().min(1, 'nepali_reg_no is required').max(200),
  nepali_pan_no: optionalText(200),
  nepali_registered_address: z.string().min(1, 'nepali_registered_address is required').max(600),
  nepali_rep_name: z.string().min(1, 'nepali_rep_name is required').max(300),
  nepali_rep_designation: optionalText(300),
  foreign_investor_name: z.string().min(1, 'foreign_investor_name is required').max(400),
  foreign_investor_type: optionalText(300),
  foreign_investor_country: optionalText(200),
  foreign_investor_id_no: optionalText(200),
  foreign_investor_address: optionalText(600),
  foreign_investor_rep_name: z.string().min(1, 'foreign_investor_rep_name is required').max(300),
  foreign_investor_rep_designation: optionalText(300),
  /* step 2 — industry / project scope, capital structure & shareholding */
  industry_name: z.string().min(1, 'industry_name is required').max(400),
  industry_classification: optionalText(400),
  industry_location: optionalText(600),
  business_scope: optionalText(2000),
  fdi_amount_npr: optionalText(200),
  fdi_amount_foreign_curr: optionalText(400),
  fdi_amount_words: optionalText(1000),
  fdi_share_percent: optionalText(200),
  nepali_share_percent: optionalText(200),
  fdi_mode: optionalText(400),
  nepali_amount_npr: optionalText(200),
  fdi_source_of_funds: optionalText(1000),
  nepali_source_of_funds: optionalText(1000),
  fixed_capital: optionalText(200),
  working_capital: optionalText(200),
  total_capital: optionalText(200),
  /* step 3 — governance, technology transfer, term, dispute & witnesses */
  board_size: optionalText(200),
  board_representation_terms: optionalText(1000),
  tech_transfer_terms: optionalText(2000),
  agreement_term: optionalText(600),
  amicable_days: optionalText(200),
  dispute_forum: optionalText(600),
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600)
});

const jointVentureRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
jointVentureRoutes.get('/', (c) =>
  ok(c, {
    format: 'Joint Venture Agreement — Department of Industry, Tripureswor (FITTA, 2075 & FITTA Rules, 2077)',
    documents: ['Joint Venture Agreement (title banner, parties, recitals, Articles 1–7, capital structure & shareholding table, dual signature blocks, witnesses)'],
    office: 'Department of Industry (DOI) — Tripureswor, Kathmandu, Nepal',
    font: 'Georgia',
    language: 'English',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
jointVentureRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as JointVenturePayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'joint-venture');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildJointVentureDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = jointVentureFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default jointVentureRoutes;
