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
  /* Cloudflare overwrites CF-Connecting-IP at the edge — prefer it so a
     client cannot rotate X-Forwarded-For to evade per-IP rate limits. */
  const cf = c.req.header('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = c.req.header('x-real-ip')?.trim();
  if (real) return real;
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'unknown';
}

/**
 * D1-backed fixed-window limiter shared across Worker isolates.
 * Used for the auth module bucket so rate limits survive isolate
 * recycling / multi-colo routing. Fails open on transient DB errors
 * (the in-memory limiter and DB login lockout still apply).
 */
export async function checkRateLimitDb(
  db: import('../types').D1Database | undefined,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const memory = checkRateLimit(key, limit, windowMs);
  if (!memory.allowed) return memory;
  if (!db) return memory;
  try {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const resetAt = new Date(now + windowMs).toISOString();
    await db
      .prepare(
        `INSERT INTO rate_limit_buckets (key, count, reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET
           count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
           reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END`
      )
      .bind(key, resetAt, nowIso, nowIso, resetAt)
      .run();
    const row = await db
      .prepare('SELECT count, reset_at FROM rate_limit_buckets WHERE key = ?')
      .bind(key)
      .first<{ count: number; reset_at: string }>();
    if (row && row.count > limit) {
      const resetMs = Date.parse(row.reset_at);
      return { allowed: false, retryAfterMs: Math.max(resetMs - now, 1) };
    }
    // Opportunistic cleanup of expired buckets.
    if (Math.random() < 0.02) {
      await db
        .prepare('DELETE FROM rate_limit_buckets WHERE reset_at < ?')
        .bind(nowIso)
        .run()
        .catch(() => undefined);
    }
    return { allowed: true, retryAfterMs: 0 };
  } catch {
    return memory;
  }
}

/** D1-backed per-IP namespace limiter for authentication endpoints. */
export function rateLimitD1PerIp(
  limit: number,
  windowMs: number,
  namespace: string
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const { allowed, retryAfterMs } = await checkRateLimitDb(
      c.env?.DB,
      `${namespace}:${clientIp(c)}`,
      limit,
      windowMs
    );
    if (!allowed) throw tooManyRequests(retryAfterMs);
    await next();
  };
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
