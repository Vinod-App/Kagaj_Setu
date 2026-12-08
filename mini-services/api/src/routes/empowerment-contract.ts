/* ═══════════════════════════════════════════════════════════════
   Empowerment Contract (सशक्तिकरण करारनामा) — visitor-driven
   generator.

   POST /empowerment-contract/generate
     Accepts the visitor's form payload — the contract & program
     metadata, the first party (सशक्तिकरण प्रदायक) details, the
     second party (सशक्तिकरण प्राप्तकर्ता / सहभागी) details with
     guardian contact, the scope / support / financial / duration /
     worksite / notice terms, the two witnesses and the progress /
     completion / settlement details — then renders the official
     empowerment contract suite in Kalimati Unicode font and
     streams the .docx straight back as a downloadable file:

       1. सशक्तिकरण करारनामा (Empowerment Contract)
       2. सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम
       3. सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण
       4. सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildEmpowermentDocx,
  empowermentFileName,
  type EmpowermentPayload
} from '../lib/engine/empowerment-contract-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable empowerment contract pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  /* contract & program metadata */
  contract_no: z.string().min(1, 'contract_no is required').max(200),
  contract_date: z.string().min(1, 'contract_date is required').max(120),
  contract_place: z.string().min(1, 'contract_place is required').max(400),
  program_name: z.string().min(1, 'program_name is required').max(600),
  /* first party — सशक्तिकरण प्रदायक */
  party1_name: z.string().min(1, 'party1_name is required').max(400),
  party1_address: optionalText(600),
  party1_rep: z.string().min(1, 'party1_rep is required').max(300),
  party1_role: optionalText(300),
  party1_id: optionalText(200),
  party1_phone: z.string().min(1, 'party1_phone is required').max(200),
  /* second party — सशक्तिकरण प्राप्तकर्ता / सहभागी */
  party2_name: z.string().min(1, 'party2_name is required').max(400),
  party2_address: z.string().min(1, 'party2_address is required').max(600),
  party2_id: optionalText(200),
  party2_phone: z.string().min(1, 'party2_phone is required').max(200),
  party2_email: optionalText(300),
  guardian_name: optionalText(300),
  guardian_phone: optionalText(200),
  /* scope, terms, duration & witnesses */
  empowerment_scope: z.string().min(1, 'empowerment_scope is required').max(600),
  participant_goal: optionalText(600),
  support_package: optionalText(1000),
  financial_terms: optionalText(2000),
  start_date: z.string().min(1, 'start_date is required').max(120),
  end_date: z.string().min(1, 'end_date is required').max(120),
  duration: z.string().min(1, 'duration is required').max(200),
  worksite_address: optionalText(600),
  notice_days: optionalText(120),
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600),
  /* progress report, completion & settlement */
  review_date: optionalText(120),
  milestone_status: optionalText(300),
  skill_outcome: optionalText(2000),
  resource_outcome: optionalText(2000),
  impact_outcome: optionalText(2000),
  compliance_outcome: optionalText(2000),
  settlement_date: optionalText(120),
  settlement_status: optionalText(300),
  settlement_details: optionalText(3000)
});

const empowermentRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
empowermentRoutes.get('/', (c) =>
  ok(c, {
    format: 'Empowerment Contract (सशक्तिकरण करारनामा) — capacity building, skill transfer & empowerment program suite',
    documents: [
      'सशक्तिकरण करारनामा (Empowerment Contract)',
      'सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम',
      'सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण',
      'सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र'
    ],
    office: 'Private / Program',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
empowermentRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: EmpowermentPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'empowerment-contract');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildEmpowermentDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = empowermentFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default empowermentRoutes;
