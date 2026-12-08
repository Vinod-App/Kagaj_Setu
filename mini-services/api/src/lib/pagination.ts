/* ── Pagination, sorting and flag query-param parsing ────────────
   ?page=1&per_page=20 (per_page capped at 100)
   ?sort=field | ?sort=-field  (descending) — whitelist per endpoint
   ?free=1|0 / ?is_active=1|0 style boolean flags
   ─────────────────────────────────────────────────────────────── */

import type { Context } from 'hono';
import type { AppEnv, PaginationMeta } from '../types';
import { AppError } from './errors';

export interface Pagination {
  page: number;
  perPage: number;
  offset: number;
}

export interface SortSpec {
  column: string;
  direction: 'ASC' | 'DESC';
}

function positiveIntParam(raw: string | undefined, name: string): number | null {
  if (raw === undefined || raw === '') return null;
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    throw new AppError('VALIDATION_ERROR', `Query parameter '${name}' must be a positive integer`);
  }
  return Number(raw);
}

export const MAX_PER_PAGE = 100;
export const DEFAULT_PER_PAGE = 20;

export function parsePagination(c: Context<AppEnv>): Pagination {
  const page = positiveIntParam(c.req.query('page'), 'page') ?? 1;
  const perPage = positiveIntParam(c.req.query('per_page'), 'per_page') ?? DEFAULT_PER_PAGE;
  if (perPage > MAX_PER_PAGE) {
    throw new AppError('VALIDATION_ERROR', `Query parameter 'per_page' must be ${MAX_PER_PAGE} or less`);
  }
  return { page, perPage, offset: (page - 1) * perPage };
}

export function buildMeta(p: Pagination, total: number): PaginationMeta {
  return {
    page: p.page,
    per_page: p.perPage,
    total,
    total_pages: Math.ceil(total / p.perPage)
  };
}

/**
 * Parse ?sort=field / ?sort=-field against a per-endpoint whitelist of
 * real column names. Returns null when no sort requested (caller default).
 * Throws 422 for anything not on the whitelist.
 */
export function parseSort(c: Context<AppEnv>, whitelist: readonly string[]): SortSpec | null {
  const raw = c.req.query('sort');
  if (raw === undefined || raw === '') return null;
  const direction: 'ASC' | 'DESC' = raw.startsWith('-') ? 'DESC' : 'ASC';
  const field = (raw.startsWith('-') ? raw.slice(1) : raw).trim();
  if (field === '') {
    throw new AppError('VALIDATION_ERROR', "Query parameter 'sort' must name a field (prefix '-' for descending)");
  }
  if (!whitelist.includes(field)) {
    throw new AppError('VALIDATION_ERROR', `Cannot sort by '${field}'. Allowed: ${whitelist.join(', ')}`);
  }
  return { column: field, direction };
}

export function orderClause(sort: SortSpec | null, fallback: string, prefix?: string): string {
  if (!sort) return fallback;
  return `ORDER BY ${prefix ? `${prefix}.` : ''}${sort.column} ${sort.direction}`;
}

/** Parse a 0/1 (or true/false) flag; returns null when absent. */
export function parseFlag(c: Context<AppEnv>, name: string): 0 | 1 | null {
  const raw = c.req.query(name);
  if (raw === undefined || raw === '') return null;
  const value = raw.toLowerCase();
  if (value === '1' || value === 'true') return 1;
  if (value === '0' || value === 'false') return 0;
  throw new AppError('VALIDATION_ERROR', `Query parameter '${name}' must be 0 or 1`);
}

/** Optional free-text search param, trimmed. */
export function searchParam(c: Context<AppEnv>, name = 'q'): string | null {
  const raw = c.req.query(name);
  if (raw === undefined || raw.trim() === '') return null;
  return `%${raw.trim()}%`;
}
