/* ── Application error codes + AppError ───────────────────────── */

import type { ContentfulStatusCode } from 'hono/utils/http-status';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'ACCOUNT_LOCKED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'SESSION_IDLE_EXPIRED'
  | 'MFA_REQUIRED'
  | 'MFA_SETUP_REQUIRED'
  | 'MFA_INVALID'
  | 'STAFF_LOGIN_WRONG_PORTAL'
  | 'CUSTOMER_LOGIN_WRONG_PORTAL'
  | 'PAYMENT_REQUIRED'
  | 'TEMPLATE_LOCKED'
  | 'TEMPLATE_ERROR'
  | 'PDF_ERROR'
  | 'PDF_TIMEOUT'
  | 'PDF_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export const ERROR_STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  ACCOUNT_LOCKED: 423,
  PASSWORD_CHANGE_REQUIRED: 403,
  SESSION_IDLE_EXPIRED: 401,
  MFA_REQUIRED: 401,
  MFA_SETUP_REQUIRED: 403,
  MFA_INVALID: 401,
  /* two-door login gate: staff refused at the public navbar Login,
     visitors refused at the footer Office Admin door */
  STAFF_LOGIN_WRONG_PORTAL: 403,
  CUSTOMER_LOGIN_WRONG_PORTAL: 403,
  PAYMENT_REQUIRED: 402,
  TEMPLATE_LOCKED: 409,
  TEMPLATE_ERROR: 422,
  PDF_ERROR: 500,
  PDF_TIMEOUT: 504,
  PDF_UNAVAILABLE: 501,
  INTERNAL_ERROR: 500,
};

export interface AppErrorOptions {
  /** Extra machine-readable context (e.g. zod issue list). */
  details?: unknown;
  /** Extra response headers (e.g. Retry-After for RATE_LIMITED). */
  headers?: Record<string, string>;
}

/**
 * Typed application error. Thrown anywhere in route handlers / middleware;
 * converted into the standardized error envelope by the global onError.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  readonly headers?: Record<string, string>;

  constructor(code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = options.details;
    this.headers = options.headers;
  }
}
