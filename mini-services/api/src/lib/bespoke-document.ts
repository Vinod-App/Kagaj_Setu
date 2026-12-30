/* ═══════════════════════════════════════════════════════════════
   lib/bespoke-document.ts — persist generated files for the
   dedicated visitor-driven generators (Public to Private,
   Private to Public, Foreign Company Branch Liaison).

   These endpoints render their .docx directly from the submitted
   form (no template). This helper records the generated document in
   the same generated_documents / document_versions / document_files
   tables as every other generated document, so it appears in My
   Documents with files, edit, open-in-wizard and delete support.
   ═══════════════════════════════════════════════════════════════ */
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { AppError } from './errors';
import { uuid } from './ids';
import { safeFileName } from './storage';
import { canAccessAllRecords } from './auth';
import { parseJson } from './validation';
import { bsFiscalYear, todayBs } from './engine/nepali';
import { allocateDocumentNumber } from './engine/numbering';
import type { TemplateSpec } from './engine/types';

export interface PersistBespokeInput {
  slug: string;
  /** short numbering prefix, e.g. P2P / PVT2PUB / FCBL */
  prefix: string;
  /** fallback/primary title (service title) */
  title: string;
  /** appended after " — " when present (e.g. company name) */
  titleSuffix?: string | null;
  /** normalised form payload stored as document_versions.field_data_json */
  fieldData: Record<string, unknown>;
  /** optional vault company link */
  companyId?: string | null;
  /** when editing an existing document, update/version this row */
  documentId?: string | null;
  bytes: Uint8Array;
  fileName: string;
  mime: string;
}

export interface PersistedBespokeDocument {
  documentId: string;
  docNumber: string | null;
  versionNo: number;
}

interface ExistingDocument {
  id: string;
  user_id: string;
  company_id: string | null;
  status: string;
  current_version_no: number;
  doc_number: string | null;
}

export async function persistBespokeDocument(
  c: Context<AppEnv>,
  input: PersistBespokeInput
): Promise<PersistedBespokeDocument | null> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  const service = await db
    .prepare('SELECT id, title_json FROM services WHERE slug = ?')
    .bind(input.slug)
    .first<{ id: string; title_json: string }>();
  if (!service) return null;

  const serviceTitle = parseJson<{ en?: string; ne?: string }>(service.title_json, {});
  const baseTitle = (input.title || serviceTitle.en || input.slug).trim();
  const suffix = (input.titleSuffix ?? '').trim();
  const title = (suffix ? `${baseTitle} — ${suffix}` : baseTitle).slice(0, 300);

  let companyId: string | null = null;
  if (input.companyId) {
    const company = await db
      .prepare('SELECT id, owner_user_id FROM companies WHERE id = ?')
      .bind(input.companyId)
      .first<{ id: string; owner_user_id: string }>();
    if (!company) throw new AppError('NOT_FOUND', `Company '${input.companyId}' not found`);
    if (company.owner_user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this company');
    }
    companyId = company.id;
  }

  let existing: ExistingDocument | null = null;
  if (input.documentId) {
    existing = await db
      .prepare(
        `SELECT id, user_id, company_id, status, current_version_no, doc_number
           FROM generated_documents WHERE id = ?`
      )
      .bind(input.documentId)
      .first<ExistingDocument>();
    if (!existing) throw new AppError('NOT_FOUND', 'Document not found');
    if (existing.user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this document');
    }
  }

  const now = new Date().toISOString();
  const fiscalYear = bsFiscalYear(todayBs());
  const docId = existing?.id ?? uuid();
  const versionNo = existing
    ? existing.status === 'generated'
      ? existing.current_version_no + 1
      : existing.current_version_no
    : 1;
  const linkedCompanyId = companyId ?? existing?.company_id ?? null;

  let docNumber = existing?.doc_number ?? null;
  if (!docNumber) {
    const numberingSpec = {
      numbering: {
        enabled: true,
        pattern: 'KS/{FY}/{PREFIX}/{SEQ}',
        scope: 'service',
        useFiscalYear: true,
        prefix: input.prefix
      }
    } as unknown as TemplateSpec;
    docNumber = await allocateDocumentNumber({
      db,
      spec: numberingSpec,
      userId: user.id,
      companyId: linkedCompanyId,
      serviceId: service.id
    });
  }

  const fieldJson = JSON.stringify(input.fieldData ?? {});
  const r2Key = `documents/${docId}/v${versionNo}/docx/${uuid()}-${safeFileName(input.fileName)}`;
  const bodyBytes = input.bytes.buffer.slice(
    input.bytes.byteOffset,
    input.bytes.byteOffset + input.bytes.byteLength
  ) as ArrayBuffer;
  await c.env.BUCKET.put(r2Key, bodyBytes, { httpMetadata: { contentType: input.mime } });
  const fileId = uuid();

  const fileStmt = db
    .prepare(
      `INSERT INTO document_files
         (id, document_id, version_no, format, r2_key, file_name, mime_type, size_bytes, doc_number, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      fileId,
      docId,
      versionNo,
      'docx',
      r2Key,
      input.fileName,
      input.mime,
      input.bytes.byteLength,
      docNumber,
      user.id,
      now
    );

  if (!existing) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO generated_documents
             (id, user_id, company_id, service_id, template_id, title, status, current_version_no,
              doc_number, fiscal_year, last_generated_at, created_at, updated_at)
           VALUES (?,?,?,?,NULL,?, 'generated', ?, ?, ?, ?, ?, ?)`
        )
        .bind(docId, user.id, linkedCompanyId, service.id, title, versionNo, docNumber, fiscalYear, now, now, now),
      db
        .prepare(
          `INSERT INTO document_versions
             (id, document_id, version_no, field_data_json, created_by, created_at)
           VALUES (?,?,?,?,?,?)`
        )
        .bind(uuid(), docId, versionNo, fieldJson, user.id, now),
      fileStmt
    ]);
  } else {
    const hasVersion = await db
      .prepare('SELECT id FROM document_versions WHERE document_id = ? AND version_no = ?')
      .bind(docId, versionNo)
      .first<{ id: string }>();
    const versionStmt = hasVersion
      ? db
          .prepare('UPDATE document_versions SET field_data_json = ?, created_by = ?, created_at = ? WHERE id = ?')
          .bind(fieldJson, user.id, now, hasVersion.id)
      : db
          .prepare(
            `INSERT INTO document_versions
               (id, document_id, version_no, field_data_json, created_by, created_at)
             VALUES (?,?,?,?,?,?)`
          )
          .bind(uuid(), docId, versionNo, fieldJson, user.id, now);
    await db.batch([
      versionStmt,
      db
        .prepare(
          `UPDATE generated_documents
              SET title = ?, company_id = ?, status = 'generated', current_version_no = ?,
                  doc_number = ?, fiscal_year = COALESCE(fiscal_year, ?),
                  last_generated_at = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(title, linkedCompanyId, versionNo, docNumber, fiscalYear, now, now, docId),
      fileStmt
    ]);
  }

  return { documentId: docId, docNumber, versionNo };
}
