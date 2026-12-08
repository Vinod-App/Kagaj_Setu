/* ── Standardized response envelopes ────────────────────────────
   Success: { success: true,  data, meta, requestId }
   Error:   { success: false, error: { code, message, details }, requestId }
   Every JSON response also carries X-API-Version / X-Request-Id
   (set here, and re-applied by the outer middleware for raw
   streaming Responses such as file downloads).
   ─────────────────────────────────────────────────────────────── */

import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv, PaginationMeta } from '../types';
import { AppError, ERROR_STATUS, type ErrorCode } from './errors';

function applyStandardHeaders(c: Context<AppEnv>): void {
  c.header('X-API-Version', c.env?.API_VERSION ?? 'v1');
  const requestId = c.get('requestId');
  if (requestId) c.header('X-Request-Id', requestId);
}

/** Success envelope. */
export function ok(
  c: Context<AppEnv>,
  data: unknown,
  meta: PaginationMeta | null = null,
  status: ContentfulStatusCode = 200
): Response {
  applyStandardHeaders(c);
  return c.json({ success: true, data, meta, requestId: c.get('requestId') ?? '' }, status);
}

/** Error envelope (used by the global onError / notFound handlers). */
export function fail(
  c: Context<AppEnv>,
  code: ErrorCode,
  message: string,
  details: unknown = [],
  headers?: Record<string, string>
): Response {
  if (headers) {
    for (const [name, value] of Object.entries(headers)) c.header(name, value);
  }
  applyStandardHeaders(c);
  return c.json(
    {
      success: false,
      error: { code, message, details: details ?? [] },
      requestId: c.get('requestId') ?? ''
    },
    ERROR_STATUS[code]
  );
}

/** Convenience: throw-free NOT_FOUND for optional rows. */
export function notFound(message: string): AppError {
  return new AppError('NOT_FOUND', message);
}
