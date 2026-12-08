/* ═══════════════════════════════════════════════════════════════
   MOA / AOA Amendment (प्रवन्धपत्र / नियमावली संशोधन) — visitor-
   driven generator.

   POST /moa-aoa-amendment/generate
     Accepts the visitor's form payload — the company / letterhead /
     filing metadata (amendment scope, overall reason, board-meeting,
     EGM and CAMIS dispatch dates), the dynamic directors attendance
     list (name + position ONLY), the dynamic EGM shareholders (serial
     + name + kitta), the dynamic MOA amendment clause rows and the
     dynamic AOA / other-document amendment clause rows (clause no. /
     old provision / amended provision / reason), the amended MOA &
     AOA full clause texts and the other-office filing metadata —
     then renders the official CAMIS MOA / AOA Amendment suite in
     Kalimati Unicode font and streams the .docx straight back as a
     downloadable file:

       १. संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
       २. संचालक समितिको बैठकको निर्णय (माइन्युट) with the
           संचालकहरुको उपस्थिति table (संचालकको नाम + पद ONLY)
       ३. विशेष साधारण सभाको निर्णय (माइन्युट) with the EGM
           shareholder attendance table (क्र.सं. / नाम / कित्ता /
           दस्तखत — the दस्तखत column prints blank)
       ४. प्रबन्धपत्र (MOA) संशोधन विवरण — महलवारी तुलनात्मक तालिका
       ५. नियमावली (AOA) तथा अन्य विवरण संशोधन — तुलनात्मक तालिका
       ६. संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ
           (Amended Text Sheet)
       ७. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन
           पत्र (संलग्न १–५)
       ८. अन्य निकायमा अभिलेख अद्यावधिक निवेदन (संलग्न १–३)

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildMoaAoaAmendmentDocx,
  moaAoaAmendmentFileName,
  type MoaAoaAmendmentPayload
} from '../lib/engine/moa-aoa-amendment-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable amendment pack. */
const optionalText = (max = 8000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const shareholderSchema = z.object({
  sn: optionalText(120),
  name: optionalText(300),
  kitta: optionalText(200)
});

const clauseRowSchema = z.object({
  clause_no: optionalText(200),
  old_text: optionalText(4000),
  new_text: optionalText(4000),
  reason: optionalText(4000)
});

const generateSchema = z.object({
  /* company, letterhead & filing metadata (चरण १) */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: optionalText(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  amendment_scope_label: z.string().min(1, 'amendment_scope_label is required').max(300),
  overall_amendment_reason: optionalText(3000),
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
  /* dynamic lists (चरण २ + चरण ३) */
  directors: z.array(directorSchema).min(1).max(20),
  shareholders: z.array(shareholderSchema).min(1).max(40),
  moa_rows: z.array(clauseRowSchema).min(1).max(40),
  aoa_rows: z.array(clauseRowSchema).min(1).max(40),
  /* amended text sheet + other-office filing (चरण ४) */
  amended_moa_full_clause: optionalText(12000),
  amended_aoa_full_clause: optionalText(12000),
  other_office_head: optionalText(300),
  other_office_name: optionalText(400),
  other_office_address: optionalText(600),
  other_dispatch_no: optionalText(200),
  other_app_date: optionalText(120)
});

const moaAoaAmendmentRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
moaAoaAmendmentRoutes.get('/', (c) =>
  ok(c, {
    format: 'MOA / AOA Amendment (प्रवन्धपत्र / नियमावली संशोधन) — CAMIS MOA / AOA Amendment suite (Companies Act 2063 §21)',
    documents: [
      'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना',
      'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति (नाम + पद)',
      'विशेष साधारण सभाको निर्णय (माइन्युट) — उपस्थित शेयरधनी तालिका (क्र.सं. / नाम / कित्ता / दस्तखत)',
      'प्रबन्धपत्र (MOA) संशोधन विवरण — महलवारी तुलनात्मक तालिका',
      'नियमावली (AOA) तथा अन्य विवरण संशोधन — तुलनात्मक तालिका',
      'संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended Text Sheet)',
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र',
      'अन्य निकायमा अभिलेख अद्यावधिक निवेदन'
    ],
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
moaAoaAmendmentRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: MoaAoaAmendmentPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'company-amendment');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildMoaAoaAmendmentDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = moaAoaAmendmentFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default moaAoaAmendmentRoutes;
