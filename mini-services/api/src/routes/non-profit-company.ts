/* ═══════════════════════════════════════════════════════════════
   Non Profit Company (मुनाफा वितरण नगर्ने कम्पनी) — dedicated
   generator route.

   GET  /non-profit-company           Format descriptor + defaults
   POST /non-profit-company/generate  Validates payload & streams
                                      the 3-part Kalimati .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildNonProfitCompanyDocx,
  DEFAULT_NPC_ACTIVITIES,
  DEFAULT_NPC_OBJECTIVES,
  nonProfitCompanyFileName,
  type NonProfitCompanyPayload
} from '../lib/engine/non-profit-company-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

const optionalText = (max = 4000) => z.string().max(max).optional().default('');

const founderSchema = z.object({
  name: optionalText(300),
  addr: optionalText(400),
  phone: optionalText(120),
  father: optionalText(300),
  id: optionalText(200),
  witness_name: optionalText(300),
  witness_address: optionalText(400),
  witness_citizenship: optionalText(200)
});

const generateSchema = z.object({
  company_name_np: z.string().min(1, 'company_name_np is required').max(400),
  company_name_en: z.string().min(1, 'company_name_en is required').max(400),
  registered_address: optionalText(600),
  ocr_address: optionalText(400),
  app_date: optionalText(120),
  initial_capital: optionalText(200),
  membership_fee: optionalText(200),
  board_count: optionalText(50),
  board_tenure: optionalText(50),
  b1: optionalText(300),
  b2: optionalText(300),
  b3: optionalText(300),
  b4: optionalText(300),
  b5: optionalText(300),
  objectives: z.array(z.string().max(3000)).optional().default([]),
  activities: z.array(z.string().max(3000)).optional().default([]),
  founders: z.array(founderSchema).min(1).max(10),
  drafter_name: optionalText(300),
  drafter_license: optionalText(150),
  draft_date: optionalText(120),
  legal_boilerplate_note: optionalText(2000)
});

const nonProfitCompanyRoutes = new Hono<AppEnv>();

nonProfitCompanyRoutes.get('/', (c) =>
  ok(c, {
    format: 'Non Profit Company (मुनाफा वितरण नगर्ने कम्पनी) — Companies Act 2063 §18(6), §20(4) & §4(1)',
    documents: [
      'प्रबन्धपत्र (दफा १८(६)) — Sections 1–17',
      'नियमावली (दफा २०(४)) — Chapters 1–5, Rules 1–39',
      'संस्थापना निवेदन (दफा ४(१)) — OCR Application & Applicants Grid'
    ],
    defaults: {
      ocr_address: 'त्रिपुरेश्वर, काठमाडौं',
      initial_capital: 'रू. २५,००,०००/–',
      membership_fee: 'रू. १०,०००/–',
      board_count: '५',
      board_tenure: '४',
      objectives: DEFAULT_NPC_OBJECTIVES,
      activities: DEFAULT_NPC_ACTIVITIES
    },
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

nonProfitCompanyRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: NonProfitCompanyPayload = {
    ...parsed.data,
    ocr_address: parsed.data.ocr_address || 'त्रिपुरेश्वर, काठमाडौं',
    initial_capital: parsed.data.initial_capital || 'रू. २५,००,०००/–',
    membership_fee: parsed.data.membership_fee || 'रू. १०,०००/–',
    board_count: parsed.data.board_count || '५',
    board_tenure: parsed.data.board_tenure || '४',
    objectives: parsed.data.objectives.length ? parsed.data.objectives : DEFAULT_NPC_OBJECTIVES,
    activities: parsed.data.activities.length ? parsed.data.activities : DEFAULT_NPC_ACTIVITIES
  };

  const gate = await openServiceGenerationGate(c, 'company-registration');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildNonProfitCompanyDocx(payload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = nonProfitCompanyFileName(payload);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default nonProfitCompanyRoutes;
