/* ═══════════════════════════════════════════════════════════════
   createApp() — the single Hono application shared by both runtimes
   (local Bun entry index.ts and Cloudflare Workers src/worker.ts).

   Middleware chain (outer → inner):
     1. requestId       — X-Request-Id per request (echoed inbound)
     2. request logger  — JSON line: ts level method path status
                          durationMs requestId userId
     3. final headers   — X-API-Version / X-Request-Id / security
                          headers applied to EVERY outgoing response
                          (including raw file downloads)
     4. CORS            — env.CORS_ORIGINS ('*' in development)
     5. audit trail     — mutating authenticated /api/v1 requests
     6. routes          — /api/v1/*
     7. notFound        — 404 envelope
     8. onError         — ZodError → 422, AppError → its status,
                          anything else → 500 (stack logged)
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { z } from 'zod';
import type { AppEnv } from './types';
import apiRoutes from './routes';
import { fail } from './lib/response';
import { AppError } from './lib/errors';
import { logError, logLine } from './lib/logger';
import { zodIssues } from './lib/validation';
import { uuid } from './lib/ids';
import { writeAuditLog } from './lib/audit';
import { clearAuthCookies, CSRF_COOKIE } from './lib/auth';
import { timingSafeEqualStrings } from './lib/crypto';
import { ensureSecuritySchema } from './lib/schema-guard';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/* Pre-authentication flows + logout are exempt from the session CSRF
   check. Rationale: these endpoints operate BEFORE a session exists (a
   stale `ks_session` cookie from an expired/rotated session must never
   block a fresh login — the very bug that produced "Cross-origin request
   rejected" for users with stale cookies) and logout is idempotent /
   low-risk. Every authenticated mutation keeps full double-submit CSRF. */
const CSRF_EXEMPT_PATHS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/otp/request',
  '/api/v1/auth/otp/verify',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/resend-verification',
  '/api/v1/auth/oauth/google/exchange',
  '/api/v1/auth/mfa/verify',
  '/api/v1/auth/logout',
  '/api/v1/auth/logout-all',
  /* Phase 6: the sandbox simulator's hosted checkout page posts the
     payment decision from a plain <script> fetch (no CSRF token can be
     attached there). The decide endpoint is development-only (403 in
     production) and every mutation it triggers goes through the
     SIGNATURE-VALIDATED webhook path — CSRF tokens add nothing. */
  '/api/v1/payments/simulator/decide'
]);

function applySecurityHeaders(c: Context<AppEnv>): void {
  const res = c.res;
  const contentType = res?.headers?.get('content-type') ?? '';
  const isHtml = contentType.includes('text/html');
  c.header('X-Content-Type-Options', 'nosniff');
  /* SAMEORIGIN (not DENY): the app frames its OWN hosted payment
     checkout (/api/v1/payments/checkout/…) inside the wizard's
     payment modal — same-origin embedding is allowed, every
     cross-site frame stays blocked. */
  c.header('X-Frame-Options', 'SAMEORIGIN');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
  c.header('X-XSS-Protection', '0');
  /* API JSON/files default to a deny-all CSP. Hosted checkout HTML
     pages are self-contained and need inline style/script. */
  c.header(
    'Content-Security-Policy',
    isHtml
      ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"
      : "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
  );
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const isHttps =
    proto === 'https' ||
    (c.env?.ENVIRONMENT ?? 'development') === 'production' ||
    new URL(c.req.url).protocol === 'https:';
  if (isHttps) {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

function parseCorsOrigins(raw: string | undefined, environment: string | undefined): string[] {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) {
    /* Development default: every origin allowed. Production default:
       NO cross-origin trust — same-origin SPA + Worker requests need no
       CORS headers, and an unset CORS_ORIGINS must never mean '*'. */
    return (environment ?? 'development') === 'production' ? [] : ['*'];
  }
  if ((environment ?? 'development') === 'production') {
    return list.filter((origin) => origin !== '*');
  }
  return list;
}

export function createApp(): Hono<AppEnv> {
  // strict:false -> '/api/v1' and '/api/v1/' both route (friendlier for proxies).
  const app = new Hono<AppEnv>({ strict: false });

  /* 1 ── Request id ────────────────────────────────────────────── */
  app.use('*', async (c, next) => {
    const inbound = c.req.header('x-request-id');
    c.set('requestId', inbound && /^[\w.-]{8,128}$/.test(inbound) ? inbound : uuid());
    await next();
  });

  /* 2 ── Request logger (one JSON line per request) ────────────── */
  app.use('*', async (c, next) => {
    const startedAt = Date.now();
    await next();
    const status = c.res.status;
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    logLine(
      level,
      {
        method: c.req.method,
        path: new URL(c.req.url).pathname,
        status,
        durationMs: Date.now() - startedAt,
        requestId: c.get('requestId'),
        userId: c.get('user')?.id ?? null
      },
      c.env?.LOG_LEVEL
    );
  });

  /* 3 ── Standard + security headers on the final response ─────── */
  app.use('*', async (c, next) => {
    await next();
    const res = c.res;
    try {
      res.headers.set('X-API-Version', c.env?.API_VERSION ?? 'v1');
      const requestId = c.get('requestId');
      if (requestId) res.headers.set('X-Request-Id', requestId);
      res.headers.set('X-Content-Type-Options', 'nosniff');
      /* SAMEORIGIN — the wizard's payment modal frames the hosted
         checkout (same origin); cross-site framing stays blocked. */
      res.headers.set('X-Frame-Options', 'SAMEORIGIN');
      res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
      res.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      res.headers.set('X-XSS-Protection', '0');
      const contentType = res.headers.get('content-type') ?? '';
      const isHtml = contentType.includes('text/html');
      res.headers.set(
        'Content-Security-Policy',
        isHtml
          ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"
          : "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
      );
      const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
      const isHttps =
        proto === 'https' ||
        (c.env?.ENVIRONMENT ?? 'development') === 'production' ||
        new URL(c.req.url).protocol === 'https:';
      if (isHttps) {
        res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
    } catch {
      /* response headers immutable (e.g. generated elsewhere) — skip */
    }
  });

  /* Additive security schema guard (no-op when migration 0021 has
     already been applied). Runs before any auth/API handler so a
     deployment whose token could not run `wrangler d1 migrations`
     still starts with the required columns/tables. */
  app.use('/api/v1/*', async (c, next) => {
    await ensureSecuritySchema(c.env.DB);
    await next();
  });

  /* 3b ── Request body size cap (12 MB: 10 MB file + multipart overhead) ── */
  app.use('/api/v1/*', async (c, next) => {
    const rawLength = c.req.header('content-length');
    const MAX_BODY_BYTES = 12 * 1024 * 1024;
    if (rawLength) {
      const length = Number(rawLength);
      if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
        throw new AppError('PAYLOAD_TOO_LARGE', 'Request body is too large (maximum 12 MB)');
      }
    }
    await next();
  });

  /* 4 ── CORS ────────────────────────────────────────────────────
     credentials:true so cross-origin deployments (frontend on a
     different domain than the API) can carry the HTTP-only session
     cookie. With CORS_ORIGINS='*' (development) the request origin is
     echoed back — valid for credentialed responses because it is the
     exact origin, never the literal '*'. CSRF remains enforced by the
     double-submit token on authenticated mutations. */
  app.use('/api/*', (c, next) => {
    const origins = parseCorsOrigins(c.env?.CORS_ORIGINS, c.env?.ENVIRONMENT);
    const allowAll = origins.includes('*');
    return cors({
      origin: (origin) => {
        if (allowAll) return origin ?? '*';
        return origin && origins.includes(origin) ? origin : null;
      },
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type', 'X-Requested-With', 'X-Request-Id', 'X-CSRF-Token', 'X-Background'],
      exposeHeaders: ['X-Request-Id', 'X-API-Version', 'X-Document-Id', 'X-Document-Number'],
      maxAge: 86_400,
      credentials: true
    })(c, next);
  });

  /* 5 ── CSRF protection for cookie-authenticated mutations ──────
     Bearer requests carry an explicit credential and are exempt.
     Cookie requests must double-submit the readable `ks_csrf`
     cookie via the `X-CSRF-Token` header, and any Origin header
     must match the request host (defence in depth on top of
     SameSite). Runs BEFORE requireAuth (it inspects the raw
     headers), so ordering with the route modules is irrelevant. */
  app.use('/api/v1/*', async (c, next) => {
    if (!MUTATING_METHODS.has(c.req.method)) return next();
    if (/^Bearer\s+/i.test((c.req.header('authorization') ?? '').trim())) return next();
    if (CSRF_EXEMPT_PATHS.has(new URL(c.req.url).pathname)) return next();
    const sessionCookie = getCookie(c, 'ks_session');
    if (!sessionCookie) return next(); // unauthenticated (login/register/otp…)

    const csrfCookie = getCookie(c, CSRF_COOKIE) ?? '';
    const csrfHeader = c.req.header('x-csrf-token') ?? '';
    if (!csrfCookie || !csrfHeader || !timingSafeEqualStrings(csrfCookie, csrfHeader)) {
      throw new AppError('FORBIDDEN', 'CSRF validation failed — include the X-CSRF-Token header');
    }

    const origin = c.req.header('origin');
    if (origin && origin !== 'null') {
      /* Cookies are port-agnostic (a cookie set on :81 is sent to :3000
         of the same host), so the security-equivalent comparison is the
         HOSTNAME — not host:port. Behind the sandbox gateway the Host
         header arrives without a port while the browser Origin carries
         one; behind Cloudflare they match exactly. */
      let originHostname: string | null = null;
      try {
        originHostname = new URL(origin).hostname.toLowerCase();
      } catch {
        originHostname = null;
      }
      const allowedHostnames = new Set<string>();
      const pushHost = (value: string | undefined) => {
        if (!value) return;
        for (const part of value.split(',')) {
          const host = part.trim();
          if (!host) continue;
          try {
            allowedHostnames.add(new URL(`http://${host}`).hostname.toLowerCase());
          } catch {
            /* malformed — skip */
          }
        }
      };
      pushHost(c.req.header('host'));
      pushHost(c.req.header('x-forwarded-host'));
      try {
        pushHost(new URL(c.req.url).host);
      } catch {
        /* skip */
      }

      /* Explicit CORS trust list. Two cases bypass hostname matching:
         • CORS_ORIGINS='*' (development default) — reverse proxies in
           dev/sandbox deployments routinely rewrite the Host header, so
           hostname matching would reject legitimate same-site traffic.
           The double-submit CSRF check above has already passed, which
           remains the primary CSRF defence.
         • The exact Origin is listed in CORS_ORIGINS (production) —
           origins a deployment explicitly trusts are by definition
           allowed to carry its cookies. */
      const corsOrigins = parseCorsOrigins(c.env?.CORS_ORIGINS, c.env?.ENVIRONMENT);
      const explicitlyAllowed =
        corsOrigins.includes('*') || corsOrigins.includes(origin);
      /* Development / sandbox deployments sit behind layered reverse
         proxies that routinely rewrite Host — hostname matching there
         produces false "Cross-origin request rejected" errors for
         perfectly same-site traffic. The double-submit CSRF check above
         (already passed at this point) remains the primary defence, so
         the hostname cross-check only runs in production, where
         CORS_ORIGINS must list the real frontend origins. */
      const isProduction = (c.env?.ENVIRONMENT ?? 'development') === 'production';
      if (
        isProduction &&
        !explicitlyAllowed &&
        (!originHostname || !allowedHostnames.has(originHostname))
      ) {
        throw new AppError(
          'FORBIDDEN',
          `Cross-origin request rejected — add '${origin}' to CORS_ORIGINS`
        );
      }
    }
    await next();
  });

  /* 6 ── Never cache auth responses ────────────────────────────── */
  app.use('/api/v1/auth/*', async (c, next) => {
    await next();
    try {
      c.res.headers.set('Cache-Control', 'no-store');
    } catch {
      /* immutable response — skip */
    }
  });

  /* 7 ── Audit trail for mutating authenticated requests ───────── */
  app.use('/api/v1/*', async (c, next) => {
    await next();
    const user = c.get('user');
    if (!user || !MUTATING_METHODS.has(c.req.method)) return;
    if (c.res.status >= 400) return; // only successful mutations
    await writeAuditLog(c, user.id);
  });

  /* 8 ── Routes ────────────────────────────────────────────────── */
  app.route('/api/v1', apiRoutes);

  /* 9 ── 404 envelope ──────────────────────────────────────────── */
  app.notFound((c) => {
    applySecurityHeaders(c);
    const url = new URL(c.req.url);
    return fail(c, 'NOT_FOUND', `Route ${c.req.method} ${url.pathname} not found`);
  });

  /* 10 ── Global error handler ─────────────────────────────────── */
  app.onError((err, c) => {
    applySecurityHeaders(c);
    const requestId = c.get('requestId') ?? '';

    if (err instanceof z.ZodError) {
      return fail(c, 'VALIDATION_ERROR', 'Validation failed', zodIssues(err));
    }
    if (err instanceof AppError) {
      if (err.code === 'SESSION_IDLE_EXPIRED' || err.code === 'MFA_REQUIRED') {
        try {
          clearAuthCookies(c, c.env);
        } catch {
          /* header already committed — ignore */
        }
      }
      return fail(c, err.code, err.message, err.details ?? [], err.headers);
    }

    logError({
      message: 'unhandled_error',
      requestId,
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      error: err
    });
    return fail(c, 'INTERNAL_ERROR', 'Internal server error');
  });

  return app;
}
