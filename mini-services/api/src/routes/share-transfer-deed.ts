/* ═══════════════════════════════════════════════════════════════
   Share Transfer Deed (शेयर हस्तान्तरण) — visitor-driven generator.

   POST /share-transfer-deed/generate
     Accepts the visitor's form payload — the company / letterhead /
     filing metadata (board-meeting, EGM and CAMIS dispatch dates),
     the dynamic directors attendance list (name + position ONLY),
     the dynamic selling shareholders (kitta range, consideration
     and deed details), the dynamic buying shareholders, the deed
     witnesses, the दफा ४६(१) updated share register rows with
     totals and the लगानीको श्रोत फारम rows with the total
     investment — then renders the official CAMIS Share Purchase &
     Sale suite in Kalimati Unicode font and streams the .docx
     straight back as a downloadable file:

       १. शेयर बिक्री निवेदन — one page per selling shareholder
       २. दा.खा. निवेदन — one page per buying shareholder
       ३. शेयर बिक्री लिखत (हस्तान्तरण लिखत) — कम्पनी ऐन, २०६३ को
           दफा ४२ — one page per transfer pair
       ४. संचालक समितिको बैठक आह्वान
       ५. संचालक समितिको बैठकको निर्णय (माइन्युट) with the
           संचालकहरुको उपस्थिति table (संचालकको नाम + पद ONLY)
       ६. नियमावली संशोधनको विशेष साधारण सभा माइन्युट तथा
           संशोधन विवरण (दफा २१ comparative table)
       ७. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
           निवेदन पत्र
       ८. अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)
       ९. लगानीको श्रोत फारम

     MULTI-SHAREHOLDER AUTO-GENERATION: more than one shareholder
     selling or buying automatically produces the individual
     applications and deed pages for each party/pair, alongside
     the consolidated minutes, register and fund form.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this
   module changes nothing elsewhere in the API.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import {
  buildShareTransferDocx,
  shareTransferFileName,
  type ShareTransferPayload
} from '../lib/engine/share-transfer-docx';
import { coerceShareTransferPayload, shareTransferToMasterData } from '../lib/engine/share-transfer-master';
import { loadTemplate, renderMasterForDocument } from '../lib/engine/service';
import { convertDocxToPdf } from '../lib/engine/docxpdf-registry';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

/* ── validation ────────────────────────────────────────────────
   Every placeholder is a free string; the layout itself decides
   which optional lines print. Only the essentials are required so
   a visitor always gets a usable share transfer pack. */
const optionalText = (max = 3000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  name: optionalText(300),
  role: optionalText(300)
});

const sellerSchema = z.object({
  name: z.string().min(1, 'seller name is required').max(300),
  father: optionalText(300),
  cit_no: optionalText(200),
  cit_dist: optionalText(200),
  address: optionalText(600),
  age: optionalText(120),
  phone: optionalText(200),
  kitta_from: optionalText(200),
  kitta_to: optionalText(200),
  total_kitta: optionalText(200),
  paid_amount: optionalText(200),
  sale_amount: optionalText(200),
  consideration_words: optionalText(600),
  deed_date: optionalText(120),
  deed_day: optionalText(200),
  app_date: optionalText(120)
});

const buyerSchema = z.object({
  name: z.string().min(1, 'buyer name is required').max(300),
  father: optionalText(300),
  cit_no: optionalText(200),
  cit_dist: optionalText(200),
  address: optionalText(600),
  age: optionalText(120),
  phone: optionalText(200),
  dakhil_app_date: optionalText(120)
});

const registerRowSchema = z.object({
  name_address: optionalText(600),
  father: optionalText(300),
  cit_dist: optionalText(300),
  kitta_from: optionalText(200),
  kitta_to: optionalText(200),
  total_kitta: optionalText(200),
  paid: optionalText(200),
  unpaid: optionalText(200),
  reg_date: optionalText(120),
  cancel_date: optionalText(120),
  remarks: optionalText(600)
});

const investRowSchema = z.object({
  name: optionalText(300),
  address_phone: optionalText(600),
  security_type: optionalText(300),
  amount: optionalText(200),
  source: optionalText(600),
  remarks: optionalText(600)
});

const generateSchema = z.object({
  /* company, letterhead & filing metadata */
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: optionalText(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  fiscal_year: optionalText(120),
  face_value: optionalText(200),
  notice_dispatch_no: optionalText(200),
  notice_date: optionalText(120),
  board_meeting_date: optionalText(120),
  board_meeting_time: optionalText(200),
  egm_date: optionalText(120),
  camis_dispatch_no: optionalText(200),
  camis_app_date: optionalText(120),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(300),
  moa_aoa_clause_no: optionalText(200),
  old_clause_text: optionalText(3000),
  new_clause_text: optionalText(3000),
  amendment_reason: optionalText(3000),
  /* dynamic party / register / fund rows */
  directors: z.array(directorSchema).min(1).max(20),
  sellers: z.array(sellerSchema).min(1).max(20),
  buyers: z.array(buyerSchema).min(1).max(20),
  register: z.array(registerRowSchema).min(1).max(40),
  invest: z.array(investRowSchema).min(1).max(40),
  /* deed witnesses */
  witness_1_name: optionalText(300),
  witness_1_address: optionalText(600),
  witness_2_name: optionalText(300),
  witness_2_address: optionalText(600),
  /* totals (auto-summed by the form; blank → engine re-sums) */
  total_kitta_all: optionalText(200),
  total_paid_all: optionalText(200),
  total_unpaid_all: optionalText(200),
  total_invest_amount: optionalText(200)
});

const shareTransferRoutes = new Hono<AppEnv>();

/* format descriptor — lets the frontend confirm the module is live */
shareTransferRoutes.get('/', (c) =>
  ok(c, {
    format: 'Share Transfer Deed (शेयर हस्तान्तरण) — CAMIS Share Purchase & Sale suite (Companies Act 2063 §42/§46(1)/§21)',
    documents: [
      'शेयर बिक्री निवेदन (per seller)',
      'दाखिल खारेज (दा.खा.) निवेदन (per buyer)',
      'शेयर बिक्री लिखत (हस्तान्तरण लिखत) — कम्पनी ऐन, २०६३ को दफा ४२ (per transfer pair)',
      'संचालक समितिको बैठक आह्वान',
      'संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको उपस्थिति (नाम + पद)',
      'नियमावली संशोधनको विशेष साधारण सभा माइन्युट तथा संशोधन विवरण',
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र',
      'अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)',
      'लगानीको श्रोत फारम'
    ],
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

/* ── official master DOCX integration ────────────────────────────
   Once the Admin Console attaches & approves a master DOCX for the
   share-transfer template, both the public live preview and the
   generated pack render FROM that master (mapping the dedicated
   form payload onto the master's placeholder keys). When no master
   is configured the original self-contained renderer is kept. */

async function loadShareTransferMaster(db: import('../types').D1Database) {
  try {
    const template = await loadTemplate(db, 'share-transfer');
    /* only an APPROVED (published) version may drive public previews
       and generation; drafts stay in the Admin Console */
    return template.spec.masterDocx && template.status === 'approved' ? template : null;
  } catch (error) {
    if (error instanceof AppError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

async function renderFromMaster(
  env: AppEnv['Bindings'],
  payload: ShareTransferPayload
): Promise<Uint8Array | null> {
  const template = await loadShareTransferMaster(env.DB);
  if (!template) return null;
  const data = shareTransferToMasterData(payload);
  const { docx } = await renderMasterForDocument(env.DB, env.BUCKET, template, data, { fillMissingBindings: '………', mergePlaceholderBindings: true });
  return docx;
}

/* Live preview (official master DOCX → PDF) — nothing persisted. */
shareTransferRoutes.post('/preview-file', requireAuth, async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const template = await loadShareTransferMaster(c.env.DB);
  if (!template) throw new AppError('NOT_FOUND', 'Share Transfer master template is not configured');
  const payload = coerceShareTransferPayload(raw);
  const data = shareTransferToMasterData(payload);
  const { docx } = await renderMasterForDocument(c.env.DB, c.env.BUCKET, template, data, { fillMissingBindings: '………', mergePlaceholderBindings: true });
  const pdf = await convertDocxToPdf(docx, c.env);
  return c.body(pdf.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'inline; filename="share-transfer-preview.pdf"',
    'Cache-Control': 'no-store'
  });
});

/* Live preview fallback when the runtime has no PDF bridge (Workers
   Free): returns the rendered master DOCX for the in-browser viewer. */
shareTransferRoutes.post('/preview-docx', requireAuth, async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const template = await loadShareTransferMaster(c.env.DB);
  if (!template) throw new AppError('NOT_FOUND', 'Share Transfer master template is not configured');
  const payload = coerceShareTransferPayload(raw);
  const data = shareTransferToMasterData(payload);
  const { docx } = await renderMasterForDocument(c.env.DB, c.env.BUCKET, template, data, { fillMissingBindings: '………', mergePlaceholderBindings: true });
  return c.body(docx.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': 'inline; filename="share-transfer-preview.docx"',
    'Cache-Control': 'no-store'
  });
});

/* ── the auto-generator endpoint ─────────────────────────────── */
shareTransferRoutes.post('/generate', requireAuth, async (c) => {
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

  const payload: ShareTransferPayload = parsed.data;
  /* ── Phase 2 billing gate (lib/service-generation-gate.ts) ─────
     Authentication + entitlement + ATOMIC quota reservation + the
     Free-tier KagajSetu watermark. An active subscription covers
     this card inside its plan quota; without one the paid one-time
     service purchase applies (402 PAYMENT_REQUIRED carries the
     purchase details for the frontend paywall). */
  const gate = await openServiceGenerationGate(c, 'share-transfer');
  let bytes: Uint8Array;
  try {
    const fromMaster = await renderFromMaster(c.env, payload);
    bytes = await gate.markBytes(fromMaster ?? (await buildShareTransferDocx(payload)));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }
  const fileName = shareTransferFileName(payload);

  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default shareTransferRoutes;
