/* ── Simple in-memory sliding-window rate limiter ────────────────
   Per-key window of timestamps; used for /api/v1/auth/* (30 req/min/IP).
   NOTE: in-memory per-isolate — perfectly fine for local dev and
   single-isolate Phase 1 deploys; swap for Durable Objects later.
   ─────────────────────────────────────────────────────────────── */

import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types';
import { AppError } from './errors';

const buckets = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
}

export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();

  // Opportunistic cleanup so the map cannot grow without bound.
  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [k, timestamps] of buckets) {
      const alive = timestamps.filter((t) => now - t < windowMs);
      if (alive.length === 0) buckets.delete(k);
      else buckets.set(k, alive);
    }
  }

  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= limit) {
    buckets.set(key, timestamps);
    const retryAfterMs = Math.max(timestamps[0] + windowMs - now, 1);
    return { allowed: false, retryAfterMs };
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  return { allowed: true, retryAfterMs: 0 };
}

export function clientIp(c: Context<AppEnv>): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return c.req.header('x-real-ip') ?? 'unknown';
}

/**
 * Middleware factory: N requests per windowMs per client IP,
 * keyed by full request path (per-endpoint buckets).
 */
export function rateLimit(limit: number, windowMs: number): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const key = `${c.req.path}:${clientIp(c)}`;
    const { allowed, retryAfterMs } = checkRateLimit(key, limit, windowMs);
    if (!allowed) {
      throw tooManyRequests(retryAfterMs);
    }
    await next();
  };
}

/**
 * Middleware factory: N requests per windowMs per client IP, keyed by a
 * shared namespace instead of the path — one bucket per IP for a whole
 * module (used for /api/v1/auth/*: 30 req/min/IP).
 */
export function rateLimitPerIp(
  limit: number,
  windowMs: number,
  namespace: string
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const { allowed, retryAfterMs } = checkRateLimit(`${namespace}:${clientIp(c)}`, limit, windowMs);
    if (!allowed) {
      throw tooManyRequests(retryAfterMs);
    }
    await next();
  };
}

function tooManyRequests(retryAfterMs: number): AppError {
  const retryAfterSec = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return new AppError('RATE_LIMITED', `Too many requests — retry after ${retryAfterSec}s`, {
    headers: { 'Retry-After': String(retryAfterSec) }
  });
}
