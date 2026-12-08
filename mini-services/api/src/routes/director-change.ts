/* ═══════════════════════════════════════════════════════════════
   Company director Appointment / Removable (कम्पनी सचिव /
   संचालक नियुक्ति–खारेज) — visitor-driven generator

   POST /director-change/generate
     Accepts the visitor's form payload (the chosen mode —
     'appointment' or 'removal' — plus the company, meeting &
     filing metadata, the dynamic संचालकहरुको उपस्थिति directors
     list and the mode-specific incoming / outgoing person details),
     renders the official Companies Act, 2063 (Section 185 & 186)
   Company Secretary / Director Appointment & Removal pack with the
   documents STRICTLY linked to the chosen mode:

   mode = 'appointment' (appointment documents ONLY — never the
   removal / relieving letter):
     • संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (नियुक्ति कार्यसूची)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) with the
       संचालकहरुको उपस्थिति table (संचालकको नाम + संचालकको पद ONLY)
       and the नियुक्ति प्रस्ताव १–३
     • नयाँ नियुक्ति पत्र (Appointment Letter)
     • मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
     • कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन
       पत्र (CAMIS अभिलेख — नियुक्ति)

   mode = 'removal' (removal documents ONLY — never the appointment
   letter or the new appointee consent / declaration):
     • संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (खारेज कार्यसूची)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) with the
       संचालकहरुको उपस्थिति table and the खारेज प्रस्ताव १–२
     • पदबाट खारेज / पदमुक्त गरिएको पत्र (Removal / Relieving
       Letter)
     • कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन
       पत्र (CAMIS अभिलेख — खारेजी)

   …in Kalimati Unicode font and streams the .docx straight back
   as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildDirectorChangeDocx,
  directorChangeFileName,
  DIRECTOR_CHANGE_APPOINTMENT_ENCLOSURES,
  DIRECTOR_CHANGE_REMOVAL_ENCLOSURES,
  type DirectorChangePayload
} from '../lib/engine/director-change-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document pack — the mode
   plus the shared company identity and the mode-specific person. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const generateSchema = z.object({
  /* the mode — STRICTLY drives which documents are generated */
  mode: z.enum(['appointment', 'removal'], { message: 'mode must be "appointment" or "removal"' }),
  /* step १ — company, meeting & filing metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  notice_dispatch_no: optionalText(120),
  notice_date: optionalText(120),
  board_meeting_date: optionalText(120),
  board_meeting_time: optionalText(120),
  effective_date: optionalText(120),
  ocr_dispatch_no: optionalText(120),
  ocr_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: z.array(directorSchema).max(12).optional().default([]),
  /* step ३ (नियुक्ति) — incoming person / appointee */
  incoming_secretary_name: z.string().max(400).optional().default(''),
  incoming_secretary_citizenship: optionalText(200),
  incoming_secretary_qualification: optionalText(300),
  incoming_secretary_address: optionalText(600),
  incoming_secretary_contact: optionalText(200),
  secretary_remuneration: optionalText(600),
  appt_dispatch_no: optionalText(120),
  /* step ३ (खारेज) — outgoing person */
  outgoing_secretary_name: z.string().max(400).optional().default(''),
  outgoing_secretary_citizenship: optionalText(200),
  outgoing_secretary_address: optionalText(600),
  removal_reason: optionalText(1000),
  removal_dispatch_no: optionalText(120)
}).superRefine((val, ctx) => {
  if (val.mode === 'appointment' && !val.incoming_secretary_name.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['incoming_secretary_name'],
      message: 'incoming_secretary_name is required in appointment mode'
    });
  }
  if (val.mode === 'removal' && !val.outgoing_secretary_name.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['outgoing_secretary_name'],
      message: 'outgoing_secretary_name is required in removal mode'
    });
  }
});

const directorChangeRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
directorChangeRoutes.get('/', (c) =>
  ok(c, {
    format: 'Company director Appointment / Removable (कम्पनी सचिव / संचालक नियुक्ति–खारेज)',
    modes: {
      appointment: [
        'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (नियुक्ति कार्यसूची)',
        'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र) + नियुक्ति प्रस्ताव १–३',
        'नयाँ नियुक्ति पत्र (Appointment Letter)',
        'मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र',
        'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS अभिलेख — नियुक्ति)'
      ],
      removal: [
        'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (खारेज कार्यसूची)',
        'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र) + खारेज प्रस्ताव १–२',
        'पदबाट खारेज / पदमुक्त गरिएको पत्र (Removal / Relieving Letter)',
        'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS अभिलेख — खारेजी)'
      ]
    },
    office: 'कम्पनी रजिष्ट्रारको कार्यालय (Office of the Company Registrar) — त्रिपुरेश्वर, काठमाडौं',
    act: 'कम्पनी ऐन, २०६३ (Companies Act, 2063) — दफा १८५ र १८६',
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: {
      appointment: DIRECTOR_CHANGE_APPOINTMENT_ENCLOSURES,
      removal: DIRECTOR_CHANGE_REMOVAL_ENCLOSURES
    }
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
directorChangeRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as DirectorChangePayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'director-change');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildDirectorChangeDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = directorChangeFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default directorChangeRoutes;
