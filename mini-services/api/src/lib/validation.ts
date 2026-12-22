/* ── Zod-backed body/query validation helpers ─────────────────── */

import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv, Bi } from '../types';
import { AppError } from './errors';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Nepali mobile: 10 digits starting with 97/98 (leading +977/0 tolerated). */
const NEPALI_MOBILE_PATTERN = /^9[78]\d{8}$/;

/** Normalize any reasonable Nepali mobile input to a bare 10-digit string. */
export function normalizeNepaliPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const bare = digits.startsWith('977') ? digits.slice(3) : digits;
  const local = bare.startsWith('0') ? bare.slice(1) : bare;
  if (NEPALI_MOBILE_PATTERN.test(local)) return local;
  return null;
}

/** An identifier is an email when it looks like one; else treat as phone. */
export function looksLikeEmail(identifier: string): boolean {
  return EMAIL_PATTERN.test(identifier.trim());
}

/** Bilingual pair schema ({ en, ne }). */
export const biSchema = z.object({
  en: z.string().min(1),
  ne: z.string().min(1)
});

export interface ValidationIssue {
  path: string;
  message: string;
  code: string;
}

export function zodIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)',
    message: issue.message,
    code: String(issue.code)
  }));
}

/**
 * Parse + validate the JSON request body against a zod schema.
 * 422 VALIDATION_ERROR envelope on bad JSON or schema mismatch.
 */
export async function parseJsonBody<T>(c: Context<AppEnv>, schema: z.ZodType<T>): Promise<T> {
  let text: string;
  try {
    text = await c.req.text();
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON');
  }
  if (text.length > 4 * 1024 * 1024) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'JSON request body is too large (maximum 4 MB)');
  }
  let raw: unknown;
  try {
    /* Body-less POST (curl -X POST, some fetch wrappers) parses as an
       empty object — schemas with all-optional fields accept it. */
    raw = text.trim() === '' ? {} : JSON.parse(text);
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', 'Validation failed', { details: zodIssues(result.error) });
  }
  return result.data;
}

/** Parse + validate the query string against a zod schema. */
export function parseQuery<T>(c: Context<AppEnv>, schema: z.ZodType<T>): T {
  const result = schema.safeParse(c.req.query());
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', 'Invalid query parameters', { details: zodIssues(result.error) });
  }
  return result.data;
}

/** Defensive JSON column reader with a fallback (never throws). */
export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Parse a NOT NULL bilingual JSON column. */
export function parseBi(raw: string | null | undefined): Bi {
  return parseJson<Bi>(raw, { en: '', ne: '' });
}
