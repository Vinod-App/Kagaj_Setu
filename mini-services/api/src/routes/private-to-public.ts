/* ═══════════════════════════════════════════════════════════════
   Private to Public Conversion (प्राइभेटबाट पब्लिक कम्पनीमा परिणत)
   — dedicated visitor-driven generator route.

   GET  /private-to-public           Format descriptor
   POST /private-to-public/generate  Validates form payload and
                                     streams the 3-page Kalimati .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildPrivateToPublicDocx,
  privateToPublicFileName,
  type PrivateToPublicPayload
} from '../lib/engine/private-to-public-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';
import { persistBespokeDocument } from '../lib/bespoke-document';

const optionalText = (max = 4000) => z.string().max(max).optional().default('');

const shareholderSchema = z.object({
  name: optionalText(300),
  role: optionalText(200)
});

const clauseRowSchema = z.object({
  old_text: optionalText(4000),
  new_text: optionalText(4000),
  reason: optionalText(4000)
});

const generateSchema = z.object({
  old_company_name: z.string().min(1, 'old_company_name is required').max(400),
  new_company_name: z.string().min(1, 'new_company_name is required').max(400),
  registered_address: optionalText(600),
  reg_number: z.string().min(1, 'reg_number is required').max(200),
  pan_number: optionalText(200),
  contact_no: optionalText(200),
  ocr_address: optionalText(400),
  fiscal_year: optionalText(120),
  dispatch_no: optionalText(200),
  app_date: optionalText(120),
  egm_date: optionalText(120),
  egm_time: optionalText(120),
  shareholder_count: optionalText(120),
  paid_capital: optionalText(200),
  old_capital_clause: optionalText(3000),
  new_capital_clause: optionalText(3000),
  chairperson_name: z.string().min(1, 'chairperson_name is required').max(300),
  chairperson_role: optionalText(200),
  shareholders: z.array(shareholderSchema).min(1).max(40),
  moa_rows: z.array(clauseRowSchema).min(1).max(30),
  aoa_rows: z.array(clauseRowSchema).min(1).max(30),
  /* My Documents persistence — edit an existing saved document / link a company */
  document_id: z.string().min(1).max(100).optional(),
  company_id: z.string().min(1).max(100).optional()
});

const privateToPublicRoutes = new Hono<AppEnv>();

privateToPublicRoutes.get('/', (c) =>
  ok(c, {
    format: 'Private to Public Conversion (प्राइभेटबाट पब्लिक कम्पनीमा परिणत) — Companies Act 2063 §13 & §21',
    documents: [
      'कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र (संलग्न १–७)',
      'विशेष साधारण सभाको निर्णय (माइन्युट) — उपस्थित शेयरधनी तालिका (क्र.सं. / नाम / पद / दस्तखत)',
      'प्रबन्धपत्र तथा नियमावली संशोधनको तिनमहले (महलवारी) विवरण'
    ],
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Kalimati',
    output: 'docx'
  })
);

privateToPublicRoutes.post('/generate', requireAuth, async (c) => {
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

  const { document_id, company_id, ...formData } = parsed.data;
  const payload: PrivateToPublicPayload = {
    ...formData,
    ocr_address: formData.ocr_address || 'त्रिपुरेश्वर, काठमाडौं',
    fiscal_year: formData.fiscal_year || '२०८३/८४',
    chairperson_role: formData.chairperson_role || 'अध्यक्ष'
  };

  const gate = await openServiceGenerationGate(c, 'private-to-public');
  let bytes: Uint8Array;
  let savedDocumentId: string | null = null;
  let savedDocNumber: string | null = null;
  try {
    bytes = await gate.markBytes(await buildPrivateToPublicDocx(payload));
    const persisted = await persistBespokeDocument(c, {
      slug: 'private-to-public',
      prefix: 'PVT2PUB',
      title: 'Private to Public Conversion',
      titleSuffix: payload.new_company_name,
      fieldData: payload as unknown as Record<string, unknown>,
      companyId: company_id ?? null,
      documentId: document_id ?? null,
      bytes,
      fileName: privateToPublicFileName(payload),
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    savedDocumentId = persisted?.documentId ?? null;
    savedDocNumber = persisted?.docNumber ?? null;
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = privateToPublicFileName(payload);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store',
    ...(savedDocumentId ? { 'X-Document-Id': savedDocumentId } : {}),
    ...(savedDocNumber ? { 'X-Document-Number': savedDocNumber } : {})
  });
});

export default privateToPublicRoutes;
