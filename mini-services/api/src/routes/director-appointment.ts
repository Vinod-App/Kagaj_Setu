/* ═══════════════════════════════════════════════════════════════
   संचालक नियुक्ति (Director Appointment & Change — संचालक गठन /
   संचालक हेरफेर, CAMIS) — visitor-driven generator

   POST /director-appointment/generate
     Accepts the visitor's form payload (the chosen mode —
     'formation' or 'change' — plus the company, meeting & CAMIS
     metadata, the dynamic संचालकहरुको उपस्थिति directors list and
     the incoming / outgoing director details), renders the official
   Companies Act, 2063 (दफा ८६ तथा ८९) Director Appointment & Change
   (संचालक नियुक्ति हेरफेर — CAMIS) pack with the documents
   STRICTLY linked to the chosen mode:

   mode = 'formation' (संचालक गठन — ५ कागजात, appointment documents
   ONLY — never the outgoing removal / relieving letter):
     • बैठक आह्वान सम्बन्धी सूचना (गठन कार्यसूची)
     • बैठकको निर्णय (माइन्युट) with the संचालकहरुको उपस्थिति table
       (संचालकको नाम + संचालकको पद ONLY) and the गठन प्रस्ताव १–२
     • नयाँ संचालक नियुक्ति पत्र (Appointment Letter)
     • मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
     • कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन
       पत्र (CAMIS — गठन)

   mode = 'change' (संचालक हेरफेर — ६ कागजात, the full change /
   replacement suite):
     • बैठक आह्वान सम्बन्धी सूचना (हेरफेर कार्यसूची)
     • बैठकको निर्णय (माइन्युट) with the संचालकहरुको उपस्थिति table
       and the हेरफेर प्रस्ताव १–३
     • संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको पत्र
     • नयाँ संचालक नियुक्ति पत्र (Appointment Letter)
     • मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
     • कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन
       पत्र (CAMIS — हेरफेर)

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
  buildDirectorAppointmentDocx,
  directorAppointmentFileName,
  DIRECTOR_APPOINTMENT_FORMATION_ENCLOSURES,
  DIRECTOR_APPOINTMENT_CHANGE_ENCLOSURES,
  type DirectorAppointmentPayload
} from '../lib/engine/director-appointment-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document pack — the mode
   plus the shared company identity, the chairperson and the
   incoming director. In हेरफेर mode the outgoing director name is
   also required (the removal letter needs it). */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const generateSchema = z.object({
  /* the mode — STRICTLY drives which documents are generated */
  mode: z.enum(['formation', 'change'], { message: 'mode must be "formation" or "change"' }),
  /* step १ — company, meeting & CAMIS metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: z.string().min(1, 'registered_address is required').max(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  notice_dispatch_no: optionalText(120),
  notice_date: optionalText(120),
  meeting_date: optionalText(120),
  meeting_time: optionalText(120),
  effective_date: optionalText(120),
  camis_dispatch_no: optionalText(120),
  camis_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: z.array(directorSchema).max(12).optional().default([]),
  /* step ३ — नवनियुक्त (incoming) director */
  incoming_director_name: z.string().min(1, 'incoming_director_name is required').max(400),
  incoming_director_role: optionalText(300),
  incoming_director_citizenship: optionalText(200),
  incoming_director_address: optionalText(600),
  incoming_director_contact: optionalText(200),
  appt_dispatch_no: optionalText(120),
  /* step ३ (हेरफेर) — साविक (outgoing) director */
  outgoing_director_name: z.string().max(400).optional().default(''),
  outgoing_director_role: optionalText(300),
  outgoing_director_citizenship: optionalText(200),
  outgoing_director_address: optionalText(600),
  director_change_reason: optionalText(1000),
  removal_dispatch_no: optionalText(120)
}).superRefine((val, ctx) => {
  if (val.mode === 'change' && !val.outgoing_director_name.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['outgoing_director_name'],
      message: 'outgoing_director_name is required in change mode'
    });
  }
});

const directorAppointmentRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
directorAppointmentRoutes.get('/', (c) =>
  ok(c, {
    format: 'संचालक नियुक्ति (Director Appointment & Change — संचालक गठन / संचालक हेरफेर, CAMIS)',
    modes: {
      formation: [
        'बैठक आह्वान सम्बन्धी सूचना (गठन कार्यसूची)',
        'बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र) + गठन प्रस्ताव १–२',
        'नयाँ संचालक नियुक्ति पत्र (Appointment Letter)',
        'मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र',
        'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS — गठन)'
      ],
      change: [
        'बैठक आह्वान सम्बन्धी सूचना (हेरफेर कार्यसूची)',
        'बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र) + हेरफेर प्रस्ताव १–३',
        'संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको पत्र',
        'नयाँ संचालक नियुक्ति पत्र (Appointment Letter)',
        'मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र',
        'कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS — हेरफेर)'
      ]
    },
    office: 'कम्पनी रजिष्ट्रारको कार्यालय (Office of the Company Registrar) — त्रिपुरेश्वर, काठमाडौं',
    act: 'कम्पनी ऐन, २०६३ (Companies Act, 2063) — दफा ८६ तथा ८९',
    font: 'Kalimati',
    output: 'docx',
    defaultEnclosures: {
      formation: DIRECTOR_APPOINTMENT_FORMATION_ENCLOSURES,
      change: DIRECTOR_APPOINTMENT_CHANGE_ENCLOSURES
    }
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
directorAppointmentRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload = parsed.data as DirectorAppointmentPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'director-appointment');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildDirectorAppointmentDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = directorAppointmentFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default directorAppointmentRoutes;
