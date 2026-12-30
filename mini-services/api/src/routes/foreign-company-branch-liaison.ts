/* ═══════════════════════════════════════════════════════════════
   Foreign Company Branch Liaison
   (विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता) — dedicated route.

   GET  /foreign-company-branch-liaison           Format descriptor
   POST /foreign-company-branch-liaison/generate  Streams 6-page .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildForeignCompanyBranchLiaisonDocx,
  foreignCompanyBranchLiaisonFileName,
  type ForeignCompanyBranchLiaisonPayload
} from '../lib/engine/foreign-company-branch-liaison-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';
import { persistBespokeDocument } from '../lib/bespoke-document';

const optionalText = (max = 4000) => z.string().max(max).optional().default('');

const directorSchema = z.object({
  d_name: optionalText(300),
  d_addr: optionalText(500),
  d_nat: optionalText(150),
  d_designation: optionalText(200)
});

const generateSchema = z.object({
  app_date: optionalText(120),
  ocr_address: optionalText(400),
  office_type: optionalText(120),
  parent_company_name: z.string().min(1, 'parent_company_name is required').max(400),
  home_country: z.string().min(1, 'home_country is required').max(200),
  parent_reg_no: z.string().min(1, 'parent_reg_no is required').max(200),
  parent_inc_date: optionalText(120),
  parent_address: optionalText(600),
  parent_auth_capital: optionalText(200),
  parent_paid_capital: optionalText(200),
  parent_core_objectives: optionalText(4000),
  nepal_office_address: optionalText(600),
  commencement_date: optionalText(120),
  nepal_objectives: optionalText(4000),
  rep_name: z.string().min(1, 'rep_name is required').max(300),
  rep_address: optionalText(500),
  rep_designation: optionalText(200),
  rep_id_no: optionalText(200),
  rep_contact: optionalText(200),
  rep_email: optionalText(200),
  board_meeting_date: optionalText(120),
  board_meeting_venue: optionalText(400),
  director_name: optionalText(300),
  secretary_name: optionalText(300),
  poa_date: optionalText(120),
  directors: z.array(directorSchema).min(1).max(30),
  /* My Documents persistence — edit an existing saved document / link a company */
  document_id: z.string().min(1).max(100).optional(),
  company_id: z.string().min(1).max(100).optional()
});

const foreignCompanyBranchLiaisonRoutes = new Hono<AppEnv>();

foreignCompanyBranchLiaisonRoutes.get('/', (c) =>
  ok(c, {
    format: 'Foreign Company Branch Liaison (Companies Act 2063 §154 & Chapter 16, CAMIS Portal)',
    documents: [
      'Application for Registration of Branch / Liaison Office (Section 154)',
      'Certified True Copy of the Board Resolution',
      'Power of Attorney (PoA)',
      'Memorandum of Association (MOA)',
      'Articles of Association (AOA)',
      'Particulars of Directors, Secretary & Key Officers + Statutory Declaration of Compliance'
    ],
    office: 'Company Registrar (OCR / CAMIS)',
    font: 'Times New Roman',
    output: 'docx'
  })
);

foreignCompanyBranchLiaisonRoutes.post('/generate', requireAuth, async (c) => {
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
  const payload: ForeignCompanyBranchLiaisonPayload = {
    ...formData,
    ocr_address: formData.ocr_address || 'Tripureshwor, Kathmandu, Nepal',
    office_type: formData.office_type || 'Branch / Liaison',
    rep_designation: formData.rep_designation || 'Authorized Representative'
  };

  const gate = await openServiceGenerationGate(c, 'foreign-company-branch-liaison');
  let bytes: Uint8Array;
  let savedDocumentId: string | null = null;
  let savedDocNumber: string | null = null;
  try {
    bytes = await gate.markBytes(await buildForeignCompanyBranchLiaisonDocx(payload));
    const persisted = await persistBespokeDocument(c, {
      slug: 'foreign-company-branch-liaison',
      prefix: 'FCBL',
      title: 'Foreign Company Branch Liaison',
      titleSuffix: payload.parent_company_name,
      fieldData: payload as unknown as Record<string, unknown>,
      companyId: company_id ?? null,
      documentId: document_id ?? null,
      bytes,
      fileName: foreignCompanyBranchLiaisonFileName(payload),
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    savedDocumentId = persisted?.documentId ?? null;
    savedDocNumber = persisted?.docNumber ?? null;
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = foreignCompanyBranchLiaisonFileName(payload);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store',
    ...(savedDocumentId ? { 'X-Document-Id': savedDocumentId } : {}),
    ...(savedDocNumber ? { 'X-Document-Number': savedDocNumber } : {})
  });
});

export default foreignCompanyBranchLiaisonRoutes;
