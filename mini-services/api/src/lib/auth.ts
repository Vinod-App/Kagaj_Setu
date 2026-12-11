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
export const DEFAULT_PBKDF2_ITERATIONS = 100_000;
export const SESSION_COOKIE = 'ks_session';
export const CSRF_COOKIE = 'ks_csrf';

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
  const sameSiteRaw = (env?.COOKIE_SAMESITE ?? (secure ? 'None' : 'Lax')).toLowerCase();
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
}

/** Resolve a raw session token (cookie or Bearer) to an AuthUser. */
export async function loadUserByToken(
  db: D1Database,
  token: string,
  env: Pick<Env, 'SESSION_TTL_HOURS'> | undefined = undefined
): Promise<AuthUser | null> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.full_name, u.status,
              u.account_type, u.must_change_password
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?`
    )
    .bind(tokenHash, new Date().toISOString())
    .first<SessionRow>();
  if (!row) return null;

  const [roles, permissions, restrictedModules] = await Promise.all([
    loadRoles(db, row.id),
    loadEffectivePermissions(db, row.id),
    loadModuleRestrictions(db, row.id)
  ]);

  /* Sliding renewal — extend sessions that passed half-life. */
  const ttlMs = ttlMsFromEnv(env);
  const expiresMs = Date.parse(row.expires_at);
  if (Number.isFinite(expiresMs) && expiresMs - Date.now() < ttlMs / 2) {
    const renewed = new Date(Date.now() + ttlMs).toISOString();
    await db
      .prepare(`UPDATE user_sessions SET expires_at = ? WHERE id = ? AND revoked_at IS NULL`)
      .bind(renewed, row.session_id)
      .run()
      .catch(() => undefined); // renewal is best-effort
  }

  return {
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
    authVia: 'bearer' // corrected by requireAuth when it came from a cookie
  };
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
  env: Pick<Env, 'SESSION_TTL_HOURS' | 'MAX_SESSIONS_PER_USER' | 'ENVIRONMENT' | 'COOKIE_SECURE' | 'COOKIE_SAMESITE'> | undefined
): Promise<CreatedSession> {
  await enforceSessionCap(db, userId, env);

  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = await sha256Hex(token);
  const id = uuid();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMsFromEnv(env)).toISOString();
  await db
    .prepare(
      `INSERT INTO user_sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at)
       VALUES (?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      userId,
      tokenHash,
      c ? clientIp(c) : null,
      c ? (c.req.header('user-agent') ?? '').slice(0, 512) || null : null,
      expiresAt,
      now.toISOString()
    )
    .run();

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
  const user = await loadUserByToken(c.env.DB, presented.token, c.env);
  if (!user) throw new AppError('UNAUTHORIZED', 'Session is invalid or expired');
  if (user.status !== 'active') throw new AppError('FORBIDDEN', `Account is ${user.status}`);
  user.authVia = presented.via;
  c.set('user', user);
  c.set('authVia', presented.via);

  if (user.mustChangePassword) {
    const path = new URL(c.req.url).pathname;
    if (!MCP_ALLOWLIST.has(path)) {
      throw new AppError(
        'PASSWORD_CHANGE_REQUIRED',
        'A password change is required before using the rest of the API'
      );
    }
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
