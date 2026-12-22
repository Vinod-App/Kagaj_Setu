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

/* ── Content (magic-byte) verification ────────────────────────────
   Never trust the client-supplied MIME type or extension: read the
   first bytes of the actual upload and confirm the file really is the
   declared type. DOCX/XLSX are ZIP containers, so we also require the
   expected OOXML folder marker inside the first 64 KB.
   ─────────────────────────────────────────────────────────────── */

const MAGIC: Record<string, number[][]> = {
  pdf: [[0x25, 0x50, 0x44, 0x46, 0x2d]], // %PDF-
  png: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  jpg: [[0xff, 0xd8, 0xff]],
  jpeg: [[0xff, 0xd8, 0xff]],
  webp: [[0x52, 0x49, 0x46, 0x46]], // RIFF + WEBP at offset 8 (checked below)
  zip: [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06]],
  docx: [[0x50, 0x4b, 0x03, 0x04]],
  xlsx: [[0x50, 0x4b, 0x03, 0x04]],
  gif: [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
  doc: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  xls: [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]]
};

function startsWithBytes(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) return false;
  return true;
}

function asciiIncludes(bytes: Uint8Array, needle: string): boolean {
  const target = [...needle].map((ch) => ch.charCodeAt(0));
  outer: for (let i = 0; i <= bytes.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer;
    }
    return true;
  }
  return false;
}

/** Verify the actual bytes of an uploaded File match its declared extension. */
export async function verifyUploadContent(file: File, ext: string): Promise<void> {
  const normalizedExt = ext.toLowerCase();
  const magics = MAGIC[normalizedExt];
  if (!magics) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', `Unsupported file type '.${normalizedExt}'`);
  }
  if (!file || file.size === 0) {
    throw new AppError('VALIDATION_ERROR', 'Uploaded file is empty');
  }
  const slice = typeof file.slice === 'function' ? file.slice(0, 65_536) : file;
  const bytes = new Uint8Array(await slice.arrayBuffer());
  const magicOk = magics.some((m) => startsWithBytes(bytes, m));
  if (!magicOk) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      `File content does not match its declared type '.${normalizedExt}'`
    );
  }
  if (normalizedExt === 'webp') {
    if (bytes.length < 12 || !asciiIncludes(bytes.subarray(0, 12), 'WEBP')) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', "File content is not a valid '.webp' image");
    }
  }
  if (normalizedExt === 'docx' && !asciiIncludes(bytes, 'word/') && !asciiIncludes(bytes, '[Content_Types].xml')) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', "File content is not a valid '.docx' document");
  }
  if (normalizedExt === 'xlsx' && !asciiIncludes(bytes, 'xl/') && !asciiIncludes(bytes, '[Content_Types].xml')) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', "File content is not a valid '.xlsx' workbook");
  }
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
