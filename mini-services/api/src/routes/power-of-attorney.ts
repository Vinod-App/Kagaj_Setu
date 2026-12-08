/* ═══════════════════════════════════════════════════════════════
   Power of Attorney (अख्तियारनामा) — visitor-driven generator

   POST /power-of-attorney/generate
     Accepts the visitor's form payload — the primary action
     selector ('create' — अख्तियारनामा बनाउने / प्रदान गर्ने, or
     'revoke' — अख्तियारनामा खारेज गर्ने / खारेजीको सूचना), the
     creation sub-type selection (Special POA / General POA /
     Consent & Authorization Letter), the company & registration
     metadata, letter numbers & dates, the grantor / principal, the
     agent / attorney-in-fact and the scope & target authority
     details — then renders the official Power of Attorney pack in
     Kalimati Unicode font and streams the .docx straight back as a
     downloadable file.

     Conditional page assembly is enforced on BOTH ends:
       • action='create'  → ONLY the selected creation pages
         (Special POA / General POA / Consent & Authorization) —
         the revocation page is NEVER rendered.
       • action='revoke'  → ONLY the revocation page
         (अख्तियारनामा खारेजीको सूचना / पत्र) — the creation pages
         are NEVER rendered.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildPoaDocx,
  poaFileName,
  type PoaPayload
} from '../lib/engine/power-of-attorney-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z
  .object({
    /* primary action — Create (creation pages only) vs Revoke */
    action: z.enum(['create', 'revoke']),
    /* creation sub-types — honoured only when action='create' */
    include_special_poa: z.boolean().optional().default(true),
    include_general_poa: z.boolean().optional().default(true),
    include_consent_letter: z.boolean().optional().default(true),
    /* company / organization & registration metadata */
    company_name: z.string().min(1, 'company_name is required').max(400),
    registered_address: z.string().min(1, 'registered_address is required').max(600),
    reg_number: z.string().min(1, 'reg_number is required').max(200),
    pan_number: optionalText(200),
    contact_no: optionalText(200),
    /* letter numbers & dates */
    fiscal_year: optionalText(120),
    dispatch_no: optionalText(120),
    issue_date: optionalText(120),
    board_meeting_date: optionalText(120),
    validity_period: optionalText(300),
    previous_poa_date: optionalText(120),
    revocation_date: optionalText(120),
    /* grantor / principal (अख्तियारी दिने पक्ष) */
    grantor_name: z.string().min(1, 'grantor_name is required').max(300),
    grantor_role: optionalText(300),
    grantor_cit_no: optionalText(200),
    /* agent / attorney-in-fact (अख्तियारी पाउने वारिस / प्रतिनिधि) */
    agent_name: z.string().min(1, 'agent_name is required').max(300),
    agent_role: optionalText(300),
    agent_address: optionalText(600),
    agent_cit_no: optionalText(200),
    agent_phone: optionalText(200),
    /* scope & target authority */
    target_office_or_entity: optionalText(600),
    special_purpose_scope: optionalText(3000)
  })
  .refine(
    (v) =>
      v.action === 'revoke' ||
      v.include_special_poa ||
      v.include_general_poa ||
      v.include_consent_letter,
    {
      message:
        'select at least one creation page (include_special_poa / include_general_poa / include_consent_letter) when action=create',
      path: ['include_special_poa']
    }
  );

const powerOfAttorneyRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
powerOfAttorneyRoutes.get('/', (c) =>
  ok(c, {
    format: 'Power of Attorney (अख्तियारनामा) — निर्माण तथा खारेजी',
    actions: [
      'create — अख्तियारनामा बनाउने / प्रदान गर्ने (Special POA / General POA / Consent & Authorization Letter)',
      'revoke — अख्तियारनामा खारेज गर्ने / खारेजीको सूचना (Revocation of Power of Attorney)'
    ],
    documents: [
      'विशेष अख्तियारनामा (Special Power of Attorney)',
      'सामान्य अख्तियारनामा (General Power of Attorney)',
      'मञ्जुरीनामा तथा अख्तियारनामा पत्र (Consent Letter & Authorization)',
      'अख्तियारनामा खारेजीको सूचना / पत्र (Revocation of Power of Attorney)'
    ],
    office: 'Court / Notary / सम्बन्धित निकाय',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
powerOfAttorneyRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as PoaPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'power-of-attorney');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildPoaDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = poaFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default powerOfAttorneyRoutes;
