/* ═══════════════════════════════════════════════════════════════
   Authentication & authorization core (Phase 2)

   Session model — dual presentation, single storage:
     • Browser:  HttpOnly `ks_session` cookie (Secure + SameSite in
                 production) + readable `ks_csrf` cookie for the
                 double-submit CSRF check. Tokens NEVER touch
                 localStorage / JavaScript.
     • API/M2M:  `Authorization: Bearer <token>` (no CSRF needed —
                 an explicit credential, not ambient).

   Storage: user_sessions rows hold sha256(token) — never the token.
   Sliding renewal: sessions past half-life are extended on use.
   RBAC:    super_admin bypasses everything; otherwise permission =
           (role grants ∪ direct user grants) − module restrictions,
           all preloaded onto AuthUser at session load.
   ═══════════════════════════════════════════════════════════════ */

import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, AuthUser, AuthVia, D1Database, Env } from '../types';
import { AppError } from './errors';
import { randomToken, sha256Hex } from './crypto';
import { uuid } from './ids';
import { clientIp } from './ratelimit';

export const DEFAULT_SESSION_TTL_HOURS = 168;
/* Cloudflare Workers Web Crypto enforces a hard maximum of 100,000
   PBKDF2 iterations (values above it throw NotSupportedError). */
export const DEFAULT_PBKDF2_ITERATIONS = 100_000;
export const SESSION_COOKIE = 'ks_session';
export const CSRF_COOKIE = 'ks_csrf';

/* ── Idle timeout (Phase 3) ────────────────────────────────────────
   30 minutes (1800 seconds) of genuine inactivity expires the session
   server-side. This is deliberately separate from the absolute
   SESSION_TTL_HOURS lifetime: activity can never extend a session past
   its absolute expiry, and background polling never refreshes the idle
   clock. */
export const IDLE_TIMEOUT_SECONDS = 1800;
export const IDLE_TIMEOUT_MESSAGE =
  'Your session expired due to 30 minutes of inactivity. Please log in again.';

export function idleTimeoutMsFromEnv(env: Pick<Env, 'SESSION_IDLE_TIMEOUT_SECONDS'> | undefined): number {
  const n = Number(env?.SESSION_IDLE_TIMEOUT_SECONDS ?? IDLE_TIMEOUT_SECONDS);
  // Allow tuning for tests, but never permit disabling the timeout or
  // making it absurdly long/short in production config.
  return Number.isFinite(n) && n >= 5 && n <= 86_400 ? Math.floor(n * 1000) : IDLE_TIMEOUT_SECONDS * 1000;
}

/* ── Environment tuning helpers ───────────────────────────────── */

export function iterationsFromEnv(env: Pick<Env, 'PBKDF2_ITERATIONS'> | undefined): number {
  const n = Number(env?.PBKDF2_ITERATIONS ?? DEFAULT_PBKDF2_ITERATIONS);
  return Number.isInteger(n) && n >= 1_000 && n <= 10_000_000 ? n : DEFAULT_PBKDF2_ITERATIONS;
}

export function ttlMsFromEnv(env: Pick<Env, 'SESSION_TTL_HOURS'> | undefined): number {
  const n = Number(env?.SESSION_TTL_HOURS ?? DEFAULT_SESSION_TTL_HOURS);
  const hours = Number.isFinite(n) && n > 0 && n <= 24 * 365 ? n : DEFAULT_SESSION_TTL_HOURS;
  return hours * 3_600_000;
}

export function maxSessionsFromEnv(env: Pick<Env, 'MAX_SESSIONS_PER_USER'> | undefined): number {
  const n = Number(env?.MAX_SESSIONS_PER_USER ?? 10);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 10;
}

function intFromEnv(env: Record<string, string | undefined> | undefined, key: string, fallback: number, min: number, max: number): number {
  const raw = (env as Record<string, string | undefined> | undefined)?.[key];
  const n = Number(raw ?? fallback);
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : fallback;
}

export function otpTtlSecondsFromEnv(env: Pick<Env, 'OTP_TTL_SECONDS'> | undefined): number {
  return intFromEnv(env, 'OTP_TTL_SECONDS', 300, 60, 3_600);
}
export function otpMaxAttemptsFromEnv(env: Pick<Env, 'OTP_MAX_ATTEMPTS'> | undefined): number {
  return intFromEnv(env, 'OTP_MAX_ATTEMPTS', 5, 1, 20);
}
export function loginMaxFailuresFromEnv(env: Pick<Env, 'LOGIN_MAX_FAILURES'> | undefined): number {
  return intFromEnv(env, 'LOGIN_MAX_FAILURES', 5, 1, 100);
}
export function loginLockoutMsFromEnv(env: Pick<Env, 'LOGIN_LOCKOUT_MINUTES'> | undefined): number {
  return intFromEnv(env, 'LOGIN_LOCKOUT_MINUTES', 15, 1, 24 * 60) * 60_000;
}
export function passwordResetTtlMsFromEnv(env: Pick<Env, 'PASSWORD_RESET_TTL_MINUTES'> | undefined): number {
  // Default 30 minutes (within requested 15-30 min window). Configurable via env.
  return intFromEnv(env, 'PASSWORD_RESET_TTL_MINUTES', 30, 15, 60) * 60_000;
}

/* ── Cookie security attributes ───────────────────────────────── */

export interface CookieSecurity {
  secure: boolean;
  sameSite: 'Lax' | 'None' | 'Strict';
}

function requestLooksHttps(c: Context<AppEnv>): boolean {
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (proto === 'https') return true;
  // The browser's own view of the origin (gateway TLS may terminate
  // upstream of the runtime, so trust Origin/Referer as a hint).
  const origin = c.req.header('origin') ?? c.req.header('referer') ?? '';
  return origin.startsWith('https://');
}

export function cookieSecurity(c: Context<AppEnv>, env: Pick<Env, 'ENVIRONMENT' | 'COOKIE_SECURE' | 'COOKIE_SAMESITE'> | undefined): CookieSecurity {
  const mode = (env?.COOKIE_SECURE ?? 'auto').toLowerCase();
  const secure =
    mode === 'true' ||
    (mode !== 'false' && (env?.ENVIRONMENT === 'production' || requestLooksHttps(c)));
  /* Default to Lax (safe for same-site SPA + Worker API). Deployments
     that genuinely split frontend/API hosts can opt into SameSite=None,
     which is only ever emitted together with Secure. */
  const sameSiteRaw = (env?.COOKIE_SAMESITE ?? 'Lax').toLowerCase();
  const sameSite = sameSiteRaw === 'strict' ? 'Strict' : sameSiteRaw === 'none' ? 'None' : 'Lax';
  // SameSite=None without Secure is rejected by browsers — force Secure.
  return { secure: secure || sameSite === 'None', sameSite };
}

function serializeCookie(
  name: string,
  value: string,
  security: CookieSecurity,
  maxAgeSeconds: number
): string {
  const parts = [`${name}=${value}`, 'Path=/', `Max-Age=${maxAgeSeconds}`, `SameSite=${security.sameSite}`];
  if (name === SESSION_COOKIE) parts.push('HttpOnly');
  if (security.secure) parts.push('Secure');
  return parts.join('; ');
}

/* ── User loading (roles + permissions + restrictions) ───────── */

export async function loadRoles(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(
      `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY r.slug`
    )
    .bind(userId)
    .all<{ slug: string }>();
  return rows.results.map((r) => r.slug);
}

export async function loadEffectivePermissions(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(
      `SELECT p.slug FROM permissions p
         JOIN role_permissions rp ON rp.permission_id = p.id
         JOIN user_roles ur ON ur.role_id = rp.role_id
        WHERE ur.user_id = ?
       UNION
       SELECT p.slug FROM permissions p
         JOIN user_permissions up ON up.permission_id = p.id
        WHERE up.user_id = ?
       ORDER BY slug`
    )
    .bind(userId, userId)
    .all<{ slug: string }>();
  return rows.results.map((r) => r.slug);
}

export async function loadModuleRestrictions(db: D1Database, userId: string): Promise<string[]> {
  const rows = await db
    .prepare(`SELECT module FROM user_module_restrictions WHERE user_id = ? ORDER BY module`)
    .bind(userId)
    .all<{ module: string }>();
  return rows.results.map((r) => r.module);
}

interface SessionRow {
  session_id: string;
  id: string;
  email: string | null;
  full_name: string;
  status: string;
  account_type: string;
  must_change_password: number;
  expires_at: string;
  created_at: string | null;
  last_activity_at: string | null;
  absolute_expires_at: string | null;
  mfa_verified: number | null;
  mfa_enabled: number | null;
}

export type SessionFailureReason = 'invalid' | 'idle_expired' | 'absolute_expired' | 'mfa_unverified';

export interface SessionResolution {
  user: AuthUser | null;
  reason: SessionFailureReason | null;
}

/**
 * Requests that are generated by timers/background polls rather than a
 * genuine user action. They MUST NOT refresh last_activity_at, otherwise
 * a dashboard left open overnight would never idle out.
 */
const BACKGROUND_POLL_PATTERNS: RegExp[] = [
  /^\/api\/v1\/auth\/me$/,
  /^\/api\/v1\/auth\/sessions$/,
  /^\/api\/v1\/auth\/mfa\/status$/,
  /^\/api\/v1\/notifications(\/|$)/,
  /^\/api\/v1\/admin\/stats$/,
  /^\/api\/v1\/users\/me\/dashboard$/,
  /^\/api\/v1\/health(\/|$)/,
  /^\/api\/v1\/payments\/[^/]+\/status$/
];

export function isBackgroundPollingRequest(method: string, pathname: string): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  return BACKGROUND_POLL_PATTERNS.some((re) => re.test(pathname));
}

/**
 * Resolve a raw session token (cookie or Bearer) to an AuthUser, enforcing
 * BOTH the absolute lifetime and the 1800-second (30-minute) idle timeout. Expired idle
 * sessions are revoked in D1 immediately. Genuine activity refreshes
 * last_activity_at (unless touch === false).
 */
export async function resolveSession(
  db: D1Database,
  token: string,
  env: Pick<Env, 'SESSION_TTL_HOURS' | 'SESSION_IDLE_TIMEOUT_SECONDS'> | undefined = undefined,
  opts: { touch?: boolean; nowMs?: number } = {}
): Promise<SessionResolution> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at, s.created_at, s.last_activity_at,
              s.absolute_expires_at, s.mfa_verified,
              u.id, u.email, u.full_name, u.status, u.account_type,
              u.must_change_password, u.mfa_enabled
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.revoked_at IS NULL`
    )
    .bind(tokenHash)
    .first<SessionRow>();
  if (!row) return { user: null, reason: 'invalid' };

  const now = opts.nowMs ?? Date.now();
  const nowIso = new Date(now).toISOString();

  const absoluteMs = Date.parse(row.absolute_expires_at ?? row.expires_at);
  if (!Number.isFinite(absoluteMs) || absoluteMs <= now) {
    await db
      .prepare(`UPDATE user_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?`)
      .bind(nowIso, row.session_id)
      .run()
      .catch(() => undefined);
    return { user: null, reason: 'absolute_expired' };
  }

  const lastActivityMs = Date.parse(row.last_activity_at ?? row.created_at ?? nowIso);
  const idleMs = idleTimeoutMsFromEnv(env);
  if (Number.isFinite(lastActivityMs) && now - lastActivityMs >= idleMs) {
    /* Immediate DB invalidation — the session can never be reused. */
    await db
      .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
      .bind(nowIso, row.session_id)
      .run()
      .catch(() => undefined);
    return { user: null, reason: 'idle_expired' };
  }

  const [roles, permissions, restrictedModules] = await Promise.all([
    loadRoles(db, row.id),
    loadEffectivePermissions(db, row.id),
    loadModuleRestrictions(db, row.id)
  ]);

  /* An MFA-enabled account only accepts sessions that cleared MFA.
     Legacy sessions created before MFA enrolment are revoked. */
  if (row.mfa_enabled === 1 && row.mfa_verified !== 1) {
    await db
      .prepare(`UPDATE user_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?`)
      .bind(nowIso, row.session_id)
      .run()
      .catch(() => undefined);
    return { user: null, reason: 'mfa_unverified' };
  }

  if (opts.touch !== false) {
    await db
      .prepare(`UPDATE user_sessions SET last_activity_at = ? WHERE id = ? AND revoked_at IS NULL`)
      .bind(nowIso, row.session_id)
      .run()
      .catch(() => undefined); // activity touch is best-effort
  }

  return {
    reason: null,
    user: {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      status: row.status,
      sessionId: row.session_id,
      roles,
      permissions,
      restrictedModules,
      accountType: row.account_type,
      mustChangePassword: row.must_change_password === 1,
      mfaVerified: row.mfa_verified === 1,
      mfaEnabled: row.mfa_enabled === 1,
      authVia: 'bearer' // corrected by requireAuth when it came from a cookie
    }
  };
}

/** Resolve a raw session token (cookie or Bearer) to an AuthUser. */
export async function loadUserByToken(
  db: D1Database,
  token: string,
  env: Pick<Env, 'SESSION_TTL_HOURS' | 'SESSION_IDLE_TIMEOUT_SECONDS'> | undefined = undefined
): Promise<AuthUser | null> {
  const resolved = await resolveSession(db, token, env, { touch: true });
  return resolved.user;
}

/** Explicitly refresh the idle clock (used by /auth/activity heartbeats). */
export async function touchSessionActivity(db: D1Database, sessionId: string): Promise<void> {
  await db
    .prepare(`UPDATE user_sessions SET last_activity_at = ? WHERE id = ? AND revoked_at IS NULL`)
    .bind(new Date().toISOString(), sessionId)
    .run();
}

/* ── Session issuance / revocation ───────────────────────────── */

export interface CreatedSession {
  token: string;
  csrfToken: string;
  sessionId: string;
  expiresAt: string;
}

/** Enforce the per-user active session cap (oldest evicted first). */
async function enforceSessionCap(db: D1Database, userId: string, env: Pick<Env, 'MAX_SESSIONS_PER_USER'> | undefined): Promise<void> {
  const cap = maxSessionsFromEnv(env) - 1; // minus the one being created
  await db
    .prepare(
      `DELETE FROM user_sessions
        WHERE user_id = ?
          AND revoked_at IS NULL
          AND id NOT IN (
            SELECT id FROM user_sessions
             WHERE user_id = ? AND revoked_at IS NULL
             ORDER BY created_at DESC LIMIT ?
          )`
    )
    .bind(userId, userId, Math.max(cap, 0))
    .run();
}

/**
 * Issue a new session: DB row (hashed token) + browser cookies.
 * Returns the raw token + CSRF token exactly once.
 */
export async function createSession(
  db: D1Database,
  userId: string,
  c: Context<AppEnv> | null,
  env: Pick<Env, 'SESSION_TTL_HOURS' | 'MAX_SESSIONS_PER_USER' | 'ENVIRONMENT' | 'COOKIE_SECURE' | 'COOKIE_SAMESITE'> | undefined,
  opts: { mfaVerified?: boolean } = {}
): Promise<CreatedSession> {
  await enforceSessionCap(db, userId, env);

  const now = new Date();
  const nowIso = now.toISOString();

  /* Session rotation / anti-fixation: any session token previously
     presented by this browser is revoked the moment a fresh session is
     issued (login, MFA verify, password change). */
  if (c) {
    const presented = getCookie(c, SESSION_COOKIE);
    if (presented) {
      try {
        const presentedHash = await sha256Hex(presented);
        await db
          .prepare('UPDATE user_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE token_hash = ?')
          .bind(nowIso, presentedHash)
          .run();
      } catch {
        /* best-effort rotation */
      }
    }
  }

  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = await sha256Hex(token);
  const id = uuid();
  const expiresAt = new Date(now.getTime() + ttlMsFromEnv(env)).toISOString();
  await db
    .prepare(
      `INSERT INTO user_sessions
         (id, user_id, token_hash, ip_address, user_agent, expires_at, absolute_expires_at,
          last_activity_at, mfa_verified, created_at)
       VALUES (?,?,?,?,?,?,?,?,0,?)`
    )
    .bind(
      id,
      userId,
      tokenHash,
      c ? clientIp(c) : null,
      c ? (c.req.header('user-agent') ?? '').slice(0, 512) || null : null,
      expiresAt,
      expiresAt,
      nowIso,
      nowIso
    )
    .run();
  if (opts.mfaVerified) {
    await db
      .prepare('UPDATE user_sessions SET mfa_verified = 1 WHERE id = ?')
      .bind(id)
      .run();
  }

  if (c) {
    const security = cookieSecurity(c, env);
    const maxAge = Math.floor(ttlMsFromEnv(env) / 1000);
    c.header('Set-Cookie', serializeCookie(SESSION_COOKIE, token, security, maxAge), { append: true });
    c.header('Set-Cookie', serializeCookie(CSRF_COOKIE, csrfToken, security, maxAge), { append: true });
  }

  return { token, csrfToken, sessionId: id, expiresAt };
}

/** Expire the auth cookies on the outgoing response (logout paths). */
export function clearAuthCookies(c: Context<AppEnv>, env: Pick<Env, 'ENVIRONMENT' | 'COOKIE_SECURE' | 'COOKIE_SAMESITE'> | undefined): void {
  const security = cookieSecurity(c, env);
  c.header('Set-Cookie', serializeCookie(SESSION_COOKIE, '', security, 0), { append: true });
  c.header('Set-Cookie', serializeCookie(CSRF_COOKIE, '', security, 0), { append: true });
}

export async function revokeSession(db: D1Database, sessionId: string): Promise<void> {
  await db
    .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
    .bind(new Date().toISOString(), sessionId)
    .run();
}

export async function revokeAllUserSessions(db: D1Database, userId: string, exceptSessionId?: string): Promise<number> {
  const now = new Date().toISOString();
  if (exceptSessionId) {
    const res = await db
      .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND id != ?`)
      .bind(now, userId, exceptSessionId)
      .run();
    return res.meta.changes;
  }
  const res = await db
    .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(now, userId)
    .run();
  return res.meta.changes;
}

/* ── Public-safe user projection (never exposes password_hash) ── */

export interface PublicUser {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  locale: string;
  account_type: string;
  status: string;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string | null;
}

export const PUBLIC_USER_COLUMNS = `id, email, phone, full_name, locale, account_type, status,
  email_verified_at, phone_verified_at, must_change_password, last_login_at, created_at, updated_at`;

/* ── Permission engine ───────────────────────────────────────── */

/** Effective check: super_admin bypass; deny-list wins; then grants. */
export function hasPermission(user: AuthUser, permissionSlug: string): boolean {
  if (user.roles.includes('super_admin')) return true;
  const module = permissionSlug.split('.')[0] ?? '';
  if (module && user.restrictedModules.includes(module)) return false;
  return user.permissions.includes(permissionSlug);
}

/**
 * Staff visibility of OTHER users' records (companies, documents,
 * payments). super_admin or any holder of users.view.
 */
export function canAccessAllRecords(user: AuthUser): boolean {
  return user.roles.includes('super_admin') || hasPermission(user, 'users.view');
}

/** True when the user holds any staff role (admin area access). */
export function isStaffUser(user: AuthUser): boolean {
  return user.roles.some((r) => r !== 'customer');
}

/* ── Middleware ───────────────────────────────────────────────── */

const MCP_ALLOWLIST = new Set([
  '/api/v1/auth/change-password',
  '/api/v1/auth/me',
  '/api/v1/auth/logout',
  '/api/v1/auth/logout-all',
  '/api/v1/auth/sessions'
]);

const MFA_ALLOWLIST = new Set([
  '/api/v1/auth/me',
  '/api/v1/auth/mfa/status',
  '/api/v1/auth/mfa/setup',
  '/api/v1/auth/mfa/enable',
  '/api/v1/auth/mfa/disable',
  '/api/v1/auth/activity',
  '/api/v1/auth/sessions',
  '/api/v1/auth/logout',
  '/api/v1/auth/logout-all'
]);

function extractToken(c: Context<AppEnv>): { token: string; via: AuthVia } | null {
  const header = c.req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (match?.[1]) return { token: match[1].trim(), via: 'bearer' };
  const cookieToken = getCookie(c, SESSION_COOKIE);
  if (cookieToken) return { token: cookieToken, via: 'cookie' };
  return null;
}

/** Require a valid session (cookie or Bearer); attaches AuthUser. */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const presented = extractToken(c);
  if (!presented) {
    throw new AppError('UNAUTHORIZED', 'Authentication required (session cookie or Bearer token)');
  }
  const path = new URL(c.req.url).pathname;
  const background =
    isBackgroundPollingRequest(c.req.method, path) ||
    c.req.header('x-background') === '1';
  const resolved = await resolveSession(c.env.DB, presented.token, c.env, { touch: !background });
  const user = resolved.user;
  if (!user) {
    if (resolved.reason === 'idle_expired') {
      clearAuthCookies(c, c.env);
      throw new AppError('SESSION_IDLE_EXPIRED', IDLE_TIMEOUT_MESSAGE);
    }
    if (resolved.reason === 'mfa_unverified') {
      clearAuthCookies(c, c.env);
      throw new AppError('MFA_REQUIRED', 'Multi-factor authentication is required. Please sign in again.');
    }
    throw new AppError('UNAUTHORIZED', 'Session is invalid or expired');
  }
  if (user.status !== 'active') throw new AppError('FORBIDDEN', `Account is ${user.status}`);
  user.authVia = presented.via;
  c.set('user', user);
  c.set('authVia', presented.via);

  if (user.mustChangePassword) {
    if (!MCP_ALLOWLIST.has(path)) {
      throw new AppError(
        'PASSWORD_CHANGE_REQUIRED',
        'A password change is required before using the rest of the API'
      );
    }
  }
  /* Optional org policy: when REQUIRE_STAFF_MFA=true, staff accounts
     must enrol TOTP before using protected endpoints. */
  if (
    String(c.env?.REQUIRE_STAFF_MFA ?? '').toLowerCase() === 'true' &&
    isStaffUser(user) &&
    user.mfaEnabled !== true &&
    !MFA_ALLOWLIST.has(path)
  ) {
    throw new AppError(
      'MFA_SETUP_REQUIRED',
      'Multi-factor authentication setup is required for staff accounts. Enable TOTP in Settings to continue.'
    );
  }
  await next();
};

/** Require any of the given role slugs (must run after requireAuth).
 *  super_admin bypasses — it is the bootstrap owner of every
 *  administrative function (same rule as hasPermission). */
export function requireRole(...roleSlugs: string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
    if (!user.roles.includes('super_admin') && !user.roles.some((role) => roleSlugs.includes(role))) {
      throw new AppError('FORBIDDEN', `This endpoint requires role: ${roleSlugs.join(' or ')}`);
    }
    await next();
  };
}

/** Middleware: require a specific permission slug (server-side RBAC). */
export function requirePermission(permissionSlug: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
    if (!hasPermission(user, permissionSlug)) {
      throw new AppError('FORBIDDEN', `Missing permission: ${permissionSlug}`);
    }
    await next();
  };
}
