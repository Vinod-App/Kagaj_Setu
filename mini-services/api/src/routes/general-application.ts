/* ═══════════════════════════════════════════════════════════════
   General Application (सामान्य निवेदन) — visitor-driven generator

   POST /general-application/generate
     Accepts the visitor's form payload (application mode, sector
     preset + every template placeholder), renders the official
     Universal All-Rounder / Job Application format in Kalimati
     Unicode font and streams the .docx straight back as a
     downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildGeneralApplicationDocx,
  generalApplicationFileName,
  type GeneralApplicationPayload
} from '../lib/engine/general-application-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable legal document. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const generateSchema = z.object({
  mode: z.enum(['all-rounder', 'job']),
  sector: optionalText(60),
  /* header & metadata */
  doc_header_title: optionalText(300),
  ref_no: optionalText(120),
  dispatch_no: optionalText(120),
  application_date: optionalText(120),
  through_or_cc: optionalText(300),
  /* recipient & subject */
  recipient_designation: optionalText(300),
  recipient_organization: optionalText(300),
  recipient_address: optionalText(300),
  opening_salutation: optionalText(300),
  subject_line: optionalText(600),
  /* all-rounder body & enclosures */
  body_paragraph_1: optionalText(3000),
  body_paragraph_2: optionalText(3000),
  body_paragraph_3: optionalText(3000),
  enclosure_1: optionalText(600),
  enclosure_2: optionalText(600),
  enclosure_3: optionalText(600),
  /* job application fields */
  job_recipient_designation: optionalText(300),
  applied_post: optionalText(300),
  post_level: optionalText(300),
  vacancy_notice_date: optionalText(120),
  vacancy_source: optionalText(300),
  advertisement_no: optionalText(120),
  academic_qualification: optionalText(1000),
  work_experience: optionalText(1000),
  skills_and_training: optionalText(1000),
  job_enclosure_1: optionalText(600),
  job_enclosure_2: optionalText(600),
  job_enclosure_3: optionalText(600),
  job_enclosure_4: optionalText(600),
  /* applicant & signatory block */
  closing_salutation: optionalText(300),
  left_footer_note: optionalText(600),
  applicant_name: z.string().min(1, 'applicant_name is required').max(300),
  applicant_role_or_id: optionalText(300),
  applicant_address: optionalText(600),
  applicant_phone: optionalText(120),
  applicant_email: optionalText(200)
});

const generalApplicationRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
generalApplicationRoutes.get('/', (c) =>
  ok(c, {
    format: 'Universal All-Rounder Application (निवेदन पत्र)',
    modes: ['all-rounder', 'job'],
    sectors: [
      'school',
      'government-office',
      'campus',
      'guardian',
      'private-job',
      'government-job',
      'other'
    ],
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── the auto-generator endpoint ─────────────────────────────── */
generalApplicationRoutes.post('/generate', requireAuth, async (c) => {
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

  /* mode-specific essentials */
  const p = parsed.data;
  if (p.mode === 'all-rounder' && !p.subject_line.trim()) {
    return c.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'subject_line is required for the all-rounder format' }, requestId: c.get('requestId') ?? '' },
      422
    );
  }
  if (p.mode === 'job' && !p.applied_post.trim()) {
    return c.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'applied_post is required for the job application format' }, requestId: c.get('requestId') ?? '' },
      422
    );
  }

  const payload = p as GeneralApplicationPayload;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'nibedan');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildGeneralApplicationDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = generalApplicationFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default generalApplicationRoutes;
