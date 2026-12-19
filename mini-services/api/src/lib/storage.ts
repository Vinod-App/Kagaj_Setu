/* ── R2 storage service: key builders, upload validation, download ── */

import type { R2Bucket } from '../types';
import { AppError } from './errors';
import { uuid } from './ids';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_UPLOAD_MB = 10;

/** Allowed extension -> canonical MIME type. */
export const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip'
};

export function extensionOf(fileName: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  return match ? match[1].toLowerCase() : '';
}

/** Filesystem/R2-safe file name (no paths, no control chars, bounded length). */
export function safeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, '-')
    .replace(/^\.+/, '_')
    .slice(0, 120);
  return cleaned || 'file';
}

export interface ValidatedUpload {
  ext: string;
  mime: string;
}

/**
 * Validate an uploaded file: size <= 10MB (413) and type must be one of
 * pdf/jpg/jpeg/png/webp/doc/docx/xls/xlsx/zip (415). When the client sends
 * application/octet-stream (curl default) the extension decides.
 */
export function validateUpload(file: { name: string; type: string; size: number }): ValidatedUpload {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError(
      'PAYLOAD_TOO_LARGE',
      `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB) — the limit is ${MAX_UPLOAD_MB} MB`
    );
  }
  const ext = extensionOf(file.name);
  const expectedMime = ALLOWED_UPLOAD_TYPES[ext];
  if (!expectedMime) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      `Unsupported file type '${ext || file.name}'. Allowed: ${Object.keys(ALLOWED_UPLOAD_TYPES).join(', ')}`
    );
  }
  const declaredType = (file.type || '').toLowerCase();
  const mime = declaredType === '' || declaredType === 'application/octet-stream' ? expectedMime : declaredType;
  if (mime !== expectedMime) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      `Content-Type '${file.type || 'unknown'}' does not match the '.${ext}' extension`
    );
  }
  return { ext, mime };
}

/* ── Key builders (deterministic, collision-free) ── */

export function buildDocumentAttachmentKey(documentId: string, fileName: string): string {
  return `documents/${documentId}/attachments/${uuid()}-${safeFileName(fileName)}`;
}

export function buildCompanyDocumentKey(companyId: string, fileName: string): string {
  return `companies/${companyId}/documents/${uuid()}-${safeFileName(fileName)}`;
}

/* ── Streaming download response ── */

export async function downloadFromBucket(
  bucket: R2Bucket,
  key: string,
  fileName: string,
  mime: string,
  sizeBytes: number
): Promise<Response> {
  const object = await bucket.get(key);
  if (!object) throw new AppError('NOT_FOUND', 'File not found in storage');
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': mime || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Content-Length': String(sizeBytes > 0 ? sizeBytes : object.size)
    }
  });
}

/* ── Storage health probe: write + read back + delete ── */

export async function storageHealthCheck(bucket: R2Bucket): Promise<boolean> {
  const key = `health/probe-${uuid()}`;
  try {
    await bucket.put(key, 'ekagajsetu-health-probe', { httpMetadata: { contentType: 'text/plain' } });
    const object = await bucket.get(key);
    if (!object) return false;
    const text = await new Response(object.body).text();
    if (text !== 'ekagajsetu-health-probe') return false;
    await bucket.delete(key);
    return true;
  } catch {
    try {
      await bucket.delete(key);
    } catch {
      /* ignore — cleanup is best-effort */
    }
    return false;
  }
}
