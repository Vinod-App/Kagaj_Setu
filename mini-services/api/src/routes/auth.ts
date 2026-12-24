/* ═══════════════════════════════════════════════════════════════
   /api/v1/auth — complete Phase 2 authentication module

   Endpoints
   ─────────
   POST   /register             email+password OR phone+registration_token
   POST   /login                identifier (email|phone) + password (lockout)
   POST   /logout               revoke current session, clear cookies
   POST   /logout-all           revoke every session
   GET    /me                   profile + roles + permissions + restrictions
   PATCH  /me                   update profile / account type / phone
   POST   /verify-email         consume an email verification token
   POST   /resend-verification   (authenticated) new verification token
   POST   /otp/request          6-digit OTP → login (known phone) or
                                registration (unknown phone)
   POST   /otp/verify           verify code → session | registration token
   POST   /forgot-password      always 200; token created when account exists
   POST   /reset-password       consume reset token, rotate all sessions
   POST   /change-password      (authenticated) rotate other sessions
   GET    /sessions             active session list (current flagged)
   DELETE /sessions/:id         revoke one session
   POST   /bootstrap            one-time Super Admin setup (env-protected)

   Security properties
   ────────────────────
   • HttpOnly SameSite cookies; tokens never returned to JS on the
     browser path (dev helpers below expose one-time tokens ONLY in
     the development environment so flows are testable without an
     email/SMS provider).
   • Generic credentials errors; no account enumeration on
     forgot-password.
   • Login lockout via login_attempts (5 failures / 15 min default).
   • OTP + verification + reset tokens stored as sha256 hashes with
     expiry, attempt caps and single-use consumption.
   • Every flow writes a semantic audit event.
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv, D1Database, Env } from '../types';
import { ACCOUNT_TYPES } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { EMAIL_PATTERN, looksLikeEmail, normalizeNepaliPhone, parseJsonBody } from '../lib/validation';
import {
  hashPassword,
  verifyPassword,
  passwordNeedsRehash,
  randomToken,
  randomNumericCode,
  sha256Hex,
  timingSafeEqualStrings
} from '../lib/crypto';
import {
  createSession,
  clearAuthCookies,
  idleTimeoutMsFromEnv,
  isStaffUser,
  loadEffectivePermissions,
  loadModuleRestrictions,
  loadRoles,
  loginLockoutMsFromEnv,
  loginMaxFailuresFromEnv,
  otpMaxAttemptsFromEnv,
  otpTtlSecondsFromEnv,
  passwordResetTtlMsFromEnv,
  PUBLIC_USER_COLUMNS,
  requireAuth,
  revokeAllUserSessions,
  revokeSession
} from '../lib/auth';
import {
  assertPasswordPolicy,
  isPasswordReused,
  recordPasswordHistory
} from '../lib/account-security';
import type { PasswordContext } from '../lib/password-policy';
import { generateTotpSecret, totpProvisioningUri, verifyTotp } from '../lib/totp';
import {
  assertMfaChallengeUsable,
  createMfaChallenge,
  findMfaChallenge,
  incrementMfaChallengeAttempts,
  issueRecoveryCodes,
  markMfaChallengeConsumed,
  verifyMfaCode
} from '../lib/mfa';
import type { MfaUserRow } from '../lib/mfa';
import type { PublicUser } from '../lib/auth';
import { checkRateLimit, clientIp, rateLimitD1PerIp } from '../lib/ratelimit';
import { uuid } from '../lib/ids';
import { logSecurityEvent } from '../lib/audit';
import { logError, logLine } from '../lib/logger';
import { sendSms, sendEmail, passwordResetEmail } from '../lib/messaging';
import { consumeExchangeCode, consumeOAuthState, createExchangeCode, createOAuthState, createPkce, exchangeGoogleCode, googleAuthUrl, googleConfig, sanitizeNext } from '../lib/oauth';


function frontendBase(c: Context<AppEnv>): string {
  const reqOrigin = new URL(c.req.url).origin.replace(/\/$/, '');
  // Local dev: API runs on :3001 while frontend runs on :3000 (loopback only).
  if (reqOrigin === 'http://localhost:3001' || reqOrigin === 'http://127.0.0.1:3001') return 'http://localhost:3000';
  /* Explicit allowlist only: the configured CORS_ORIGINS frontend origins
     plus the request origin itself (same-origin deployments preserve the
     browser-facing URL through the web→API Worker proxy). NEVER derive
     this from Origin/Referer headers — on the OAuth callback those
     describe Google's pages (accounts/myaccount.google.com), which sent
     successful sign-ins to Google Account home instead of the app. */
  const allowed = new Set<string>([reqOrigin]);
  for (const part of (c.env.CORS_ORIGINS ?? '').split(',')) {
    const o = part.trim().replace(/\/$/, '');
    if (/^https?:\/\//i.test(o)) allowed.add(o);
  }
  const envBase = ((c.env.APP_BASE_URL ?? c.env.FRONTEND_URL) ?? '').trim().replace(/\/$/, '');
  if (envBase && allowed.has(envBase)) return envBase;
  return reqOrigin;
}
const auth = new Hono<AppEnv>();

/* Auth requests per minute per IP (module bucket). Default 30; raise
   via AUTH_RATE_LIMIT_PER_MIN when running automated verification.
   Read through globalThis so Workers (no `process` global) boots. */
const AUTH_RATE_LIMIT_PER_MIN = (() => {
  const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.AUTH_RATE_LIMIT_PER_MIN;
  const n = Number(raw ?? 30);
  return Number.isInteger(n) && n >= 5 && n <= 1000 ? n : 30;
})();
auth.use('*', rateLimitD1PerIp(AUTH_RATE_LIMIT_PER_MIN, 60_000, 'auth'));

const isDev = (env: Pick<Env, 'ENVIRONMENT'> | undefined): boolean => (env?.ENVIRONMENT ?? 'development') !== 'production';

/* ── shared helpers ─────────────────────────────────────────── */

interface PasswordUserRow {
  id: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  full_name: string;
  status: string;
  account_type: string;
  must_change_password: number;
  password_set_at: string | null;
  mfa_enabled?: number;
  mfa_secret?: string | null;
  mfa_recovery_codes?: string | null;
  mfa_last_step?: number | null;
}

function passwordContextOf(row: {
  email?: string | null;
  phone?: string | null;
  full_name?: string | null;
}): PasswordContext {
  return { email: row.email ?? null, phone: row.phone ?? null, fullName: row.full_name ?? null };
}

/** Enforce strong-password policy + recent-reuse prevention. */
async function assertAcceptableNewPassword(
  db: D1Database,
  password: string,
  ctx: PasswordContext,
  opts: { userId?: string | null; currentHash?: string | null } = {}
): Promise<void> {
  assertPasswordPolicy(password, ctx);
  if (opts.userId) {
    const reused = await isPasswordReused(
      db,
      opts.userId,
      password,
      opts.currentHash ?? null,
      verifyPassword
    );
    if (reused) {
      throw new AppError(
        'VALIDATION_ERROR',
        'This password was used recently — please choose a different password',
        {
          details: [
            {
              path: 'password',
              message: 'This password was used recently — please choose a different password',
              code: 'password_reused'
            }
          ]
        }
      );
    }
  }
}

/** Issue a short-lived MFA challenge instead of a session. */
async function issueMfaChallengeResponse(
  c: Context<AppEnv>,
  db: D1Database,
  userId: string,
  portal: string | null,
  logContext: Record<string, unknown>
) {
  const challenge = await createMfaChallenge(db, userId, portal);
  await logSecurityEvent(db, {
    actorUserId: userId,
    action: 'auth.login.mfa_required',
    entityType: 'user',
    entityId: userId,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: logContext
  });
  return ok(c, {
    authenticated: false,
    mfa_required: true,
    mfa_token: challenge.token,
    expires_in: challenge.expiresIn
  });
}

/* Verification token helpers ─────────────────────────────────── */

async function findVerificationToken(
  db: D1Database,
  token: string,
  type: TokenType
): Promise<{ id: string; user_id: string; expires_at: string; consumed_at: string | null } | null> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT id, user_id, expires_at, consumed_at FROM verification_tokens
        WHERE token_hash = ? AND type = ?`
    )
    .bind(tokenHash, type)
    .first<{ id: string; user_id: string; expires_at: string; consumed_at: string | null }>();
  if (!row || row.consumed_at || Date.parse(row.expires_at) <= Date.now()) return null;
  return row;
}

async function markVerificationTokenConsumed(db: D1Database, id: string): Promise<boolean> {
  const res = await db
    .prepare('UPDATE verification_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL')
    .bind(new Date().toISOString(), id)
    .run();
  return res.meta.changes > 0;
}

async function findUserByIdentifier(db: D1Database, identifier: string): Promise<PasswordUserRow | null> {
  const trimmed = identifier.trim();
  if (looksLikeEmail(trimmed)) {
    return db
      .prepare('SELECT * FROM users WHERE email = ?')
      .bind(trimmed.toLowerCase())
      .first<PasswordUserRow>();
  }
  const phone = normalizeNepaliPhone(trimmed);
  if (!phone) return null;
  return db.prepare('SELECT * FROM users WHERE phone = ?').bind(phone).first<PasswordUserRow>();
}

async function publicUser(db: D1Database, id: string): Promise<PublicUser | null> {
  return db
    .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`)
    .bind(id)
    .first<PublicUser>();
}

async function activeSessionCount(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM user_sessions
        WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?`
    )
    .bind(userId, new Date().toISOString())
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function issueSessionAndRespond(c: Context<AppEnv>, db: D1Database, userId: string) {
  const session = await createSession(db, userId, c, c.env);
  const user = c.get('user');
  if (user) user.sessionId = session.sessionId;
  return session;
}

/* Lockout bookkeeping ────────────────────────────────────────── */

async function recordLoginAttempt(
  db: D1Database,
  identifier: string,
  userId: string | null,
  ip: string,
  success: boolean
): Promise<void> {
  await db
    .prepare('INSERT INTO login_attempts (id, identifier, user_id, ip_address, success, created_at) VALUES (?,?,?,?,?,?)')
    .bind(uuid(), identifier.toLowerCase(), userId, ip, success ? 1 : 0, new Date().toISOString())
    .run();
}

async function recentFailureCount(db: D1Database, identifier: string, windowMs: number): Promise<{ count: number; firstAt: number | null }> {
  const since = new Date(Date.now() - windowMs).toISOString();
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n, MIN(created_at) AS first_at FROM login_attempts
        WHERE identifier = ? AND success = 0 AND created_at > ?`
    )
    .bind(identifier.toLowerCase(), since)
    .first<{ n: number; first_at: string | null }>();
  return {
    count: row?.n ?? 0,
    firstAt: row?.first_at ? Date.parse(row.first_at) : null
  };
}

/* Verification / reset token helpers ─────────────────────────── */

type TokenType = 'email_verify' | 'password_reset';

async function createVerificationToken(
  db: D1Database,
  userId: string,
  type: TokenType,
  ttlMs: number,
  ip: string | null
): Promise<string> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await db
    .prepare(
      `INSERT INTO verification_tokens (id, user_id, type, token_hash, expires_at, requested_ip, created_at)
       VALUES (?,?,?,?,?,?,?)`
    )
    .bind(
      uuid(),
      userId,
      type,
      tokenHash,
      new Date(Date.now() + ttlMs).toISOString(),
      ip,
      new Date().toISOString()
    )
    .run();
  return token;
}

async function consumeVerificationToken(
  db: D1Database,
  token: string,
  type: TokenType
): Promise<{ user_id: string } | null> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT id, user_id, expires_at, consumed_at FROM verification_tokens
        WHERE token_hash = ? AND type = ?`
    )
    .bind(tokenHash, type)
    .first<{ id: string; user_id: string; expires_at: string; consumed_at: string | null }>();
  if (!row || row.consumed_at || Date.parse(row.expires_at) <= Date.now()) return null;
  await db
    .prepare('UPDATE verification_tokens SET consumed_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), row.id)
    .run();
  return { user_id: row.user_id };
}

/* ── POST /register ──────────────────────────────────────────── */

const registerSchema = z
  .object({
    full_name: z.string().min(1, 'full_name is required').max(200),
    email: z.string().regex(EMAIL_PATTERN, 'A valid email address is required').optional(),
    password: z.string().min(1, 'Password is required').max(200).optional(),
    phone: z.string().min(6).max(20).optional(),
    registration_token: z.string().min(20).max(200).optional(),
    account_type: z.enum(ACCOUNT_TYPES).optional(),
    locale: z.enum(['en', 'ne']).optional()
  })
  .refine((v) => Boolean(v.email && v.password) || Boolean(v.phone && v.registration_token), {
    message: 'Provide email+password, or phone+registration_token (from /auth/otp/verify)'
  });

auth.post('/register', async (c) => {
  const body = await parseJsonBody(c, registerSchema);
  const db = c.env.DB;
  const now = new Date().toISOString();
  const accountType = body.account_type ?? 'individual';
  const email = body.email?.trim().toLowerCase();
  const userId = uuid();
  const devOut: Record<string, unknown> = {};

  let phone: string | null = null;
  let phoneVerified = false;

  if (email) {
    /* ── email + password registration ── */
    const emailTaken = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (emailTaken) throw new AppError('CONFLICT', 'An account with this email already exists');

    await assertAcceptableNewPassword(db, body.password!, {
      email,
      fullName: body.full_name.trim()
    });

    const passwordHash = await hashPassword(body.password!, undefined);
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                               email_verified_at, phone_verified_at, must_change_password, password_set_at,
                               status, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(userId, email, null, passwordHash, body.full_name.trim(), body.locale ?? 'en', accountType,
              null, null, 0, now, 'active', now, now),
      db
        .prepare(`INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE slug = 'customer'`)
        .bind(userId)
    ]);
    await recordPasswordHistory(db, userId, passwordHash);
    /* verification token AFTER the user row exists (FK) */
    const verifyToken = await createVerificationToken(db, userId, 'email_verify', 24 * 3_600_000, clientIp(c));
    if (isDev(c.env)) devOut.dev_verification_token = verifyToken;

    await logSecurityEvent(db, {
      actorUserId: userId,
      action: 'auth.register',
      entityType: 'user',
      entityId: userId,
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { method: 'email', email }
    });
  } else {
    /* ── phone + OTP registration token ── */
    phone = normalizeNepaliPhone(body.phone!);
    if (!phone) throw new AppError('VALIDATION_ERROR', 'A valid Nepali mobile number is required');
    const rawToken = body.registration_token!.trim();
    const tokenHash = await sha256Hex(rawToken);
    const regRow = await db
      .prepare(
        `SELECT id, phone, expires_at, consumed_at FROM registration_tokens
          WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?`
      )
      .bind(tokenHash, now)
      .first<{ id: string; phone: string; expires_at: string; consumed_at: string | null }>();
    if (!regRow) throw new AppError('UNAUTHORIZED', 'Registration token is invalid or expired — request a new OTP');
    if (regRow.phone !== phone) throw new AppError('UNAUTHORIZED', 'Registration token was issued for a different phone number');
    const phoneTaken = await db.prepare('SELECT id FROM users WHERE phone = ?').bind(phone).first();
    if (phoneTaken) throw new AppError('CONFLICT', 'An account with this phone number already exists');

    /* Passwordless account: a random unusable secret is stored; the
       owner sets a real one later via change-password (no current
       password required while password_set_at IS NULL). */
    const randomSecret = randomToken();
    const passwordHash = await hashPassword(randomSecret, undefined);
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                               email_verified_at, phone_verified_at, must_change_password, password_set_at,
                               status, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(userId, null, phone, passwordHash, body.full_name.trim(), body.locale ?? 'en', accountType,
              null, now, 0, null, 'active', now, now),
      db
        .prepare(`INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE slug = 'customer'`)
        .bind(userId),
      db.prepare('UPDATE registration_tokens SET consumed_at = ? WHERE id = ?').bind(now, regRow.id)
    ]);
    phoneVerified = true;
    await logSecurityEvent(db, {
      actorUserId: userId,
      action: 'auth.register',
      entityType: 'user',
      entityId: userId,
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { method: 'phone_otp', phone }
    });
  }

  await issueSessionAndRespond(c, db, userId);
  const roles = await loadRoles(db, userId);
  c.set('user', {
    id: userId,
    email: email ?? null,
    full_name: body.full_name.trim(),
    status: 'active',
    sessionId: (c.get('user')?.sessionId ?? ''),
    roles,
    permissions: [],
    restrictedModules: [],
    accountType: accountType,
    mustChangePassword: false,
    authVia: 'cookie'
  });

  const user = await publicUser(db, userId);
  return ok(c, { user: { ...user, roles }, ...devOut }, null, 201);
});

/* ── POST /login ─────────────────────────────────────────────── */

const loginSchema = z.object({
  identifier: z.string().min(3, 'Email or mobile number is required').max(200),
  password: z.string().min(1, 'Password is required').max(200),
  /* Which door is this sign-in coming from?
     • "public" — navbar Login button (visitor screen): staff accounts
       are refused here and pointed to the footer Office Admin button.
     • "office" — footer Office Admin button (Admin Console entrance):
       visitor (customer-only) accounts are refused.
     Absent → legacy behaviour (no gate), e.g. scripts/tests. */
  portal: z.enum(['public', 'office']).optional()
});


auth.post('/login', async (c) => {
  const body = await parseJsonBody(c, loginSchema);
  const db = c.env.DB;
  const identifier = body.identifier.trim();
  const ip = clientIp(c);

  /* Brute-force lockout (identifier-keyed, IP recorded) */
  const { count, firstAt } = await recentFailureCount(db, identifier, loginLockoutMsFromEnv(c.env));
  const maxFailures = loginMaxFailuresFromEnv(c.env);
  if (count >= maxFailures && firstAt !== null) {
    const retryInMin = Math.max(1, Math.ceil((firstAt + loginLockoutMsFromEnv(c.env) - Date.now()) / 60_000));
    await logSecurityEvent(db, {
      actorUserId: null,
      action: 'auth.login.locked',
      ipAddress: ip,
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { identifier: identifier.toLowerCase(), failures: count }
    });
    throw new AppError('ACCOUNT_LOCKED', `Too many failed attempts — try again in ${retryInMin} minute(s)`);
  }

  const row = await findUserByIdentifier(db, identifier);
  const passwordOk = row ? await verifyPassword(body.password, row.password_hash) : false;

  if (row && passwordOk && passwordNeedsRehash(row.password_hash)) {
    /* Transparent upgrade of legacy/fewer-iteration hashes on login. */
    try {
      const upgraded = await hashPassword(body.password, undefined);
      await db
        .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
        .bind(upgraded, new Date().toISOString(), row.id)
        .run();
      row.password_hash = upgraded;
    } catch {
      /* best-effort — login still succeeds with the old hash */
    }
  }

  if (!row || !passwordOk) {
    await recordLoginAttempt(db, identifier, row?.id ?? null, ip, false);
    await logSecurityEvent(db, {
      actorUserId: row?.id ?? null,
      action: 'auth.login.failed',
      ipAddress: ip,
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { identifier: identifier.toLowerCase(), reason: !row ? 'unknown_identifier' : 'bad_password' }
    });
    throw new AppError('UNAUTHORIZED', 'Invalid credentials');
  }
  if (row.status !== 'active') {
    await recordLoginAttempt(db, identifier, row.id, ip, false);
    throw new AppError('FORBIDDEN', `Account is ${row.status}`);
  }

  /* ── Portal gate ──────────────────────────────────────────────
     Credentials are correct, but the two entrances stay separate:
     the navbar Login (public) never opens the Admin Console and the
     footer Office Admin door never admits visitors. The session is
     NOT issued on a wrong-portal attempt. */
  const roles = await loadRoles(db, row.id);
  const isStaff = roles.some((r) => r !== 'customer');
  if (body.portal === 'public' && isStaff) {
    await logSecurityEvent(db, {
      actorUserId: row.id,
      action: 'auth.login.wrong_portal',
      entityType: 'user',
      entityId: row.id,
      ipAddress: ip,
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { identifier: identifier.toLowerCase(), portal: 'public', reason: 'staff_account_at_public_door' }
    });
    throw new AppError(
      'STAFF_LOGIN_WRONG_PORTAL',
      'This is a staff account — the Admin Console is reached with the Office Admin button in the page footer'
    );
  }
  if (body.portal === 'office' && !isStaff) {
    await logSecurityEvent(db, {
      actorUserId: row.id,
      action: 'auth.login.wrong_portal',
      entityType: 'user',
      entityId: row.id,
      ipAddress: ip,
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { identifier: identifier.toLowerCase(), portal: 'office', reason: 'visitor_account_at_office_door' }
    });
    throw new AppError(
      'CUSTOMER_LOGIN_WRONG_PORTAL',
      'This is a visitor account — please use the Login button in the top navigation'
    );
  }

  /* MFA-enabled accounts must clear a TOTP/recovery challenge before
     any session cookie is issued. */
  if (row.mfa_enabled === 1) {
    return issueMfaChallengeResponse(c, db, row.id, body.portal ?? null, {
      identifier: identifier.toLowerCase(),
      portal: body.portal ?? null,
      method: 'password',
      step: 'password_verified'
    });
  }

  await recordLoginAttempt(db, identifier, row.id, ip, true);
  await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), row.id).run();
  await issueSessionAndRespond(c, db, row.id);

  const permissions = await loadEffectivePermissions(db, row.id);
  c.set('user', {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    status: row.status,
    sessionId: (c.get('user')?.sessionId ?? ''),
    roles,
    permissions,
    restrictedModules: [],
    accountType: row.account_type,
    mustChangePassword: row.must_change_password === 1,
    authVia: 'cookie'
  });

  await logSecurityEvent(db, {
    actorUserId: row.id,
    action: 'auth.login.success',
    entityType: 'user',
    entityId: row.id,
    ipAddress: ip,
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { identifier: identifier.toLowerCase() }
  });

  const user = await publicUser(db, row.id);
  return ok(c, { user: { ...user, roles }, permissions });
});

/* ── POST /logout · POST /logout-all ─────────────────────────── */

auth.post('/logout', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  await revokeSession(c.env.DB, user.sessionId);
  clearAuthCookies(c, c.env);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'auth.logout',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { session_id: user.sessionId }
  });
  return ok(c, { revoked: true });
});

auth.post('/logout-all', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const revoked = await revokeAllUserSessions(c.env.DB, user.id);
  clearAuthCookies(c, c.env);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'auth.logout_all',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { revoked_sessions: revoked }
  });
  return ok(c, { revoked_sessions: revoked });
});

/* ── GET /me · PATCH /me ─────────────────────────────────────── */

auth.get('/me', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  const [profile, roles, permissions, restricted, sessionCount, mfaRow] = await Promise.all([
    publicUser(db, user.id),
    loadRoles(db, user.id),
    loadEffectivePermissions(db, user.id),
    loadModuleRestrictions(db, user.id),
    activeSessionCount(db, user.id),
    db
      .prepare('SELECT mfa_enabled, mfa_recovery_codes FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ mfa_enabled: number; mfa_recovery_codes: string | null }>()
  ]);

  let recoveryCodesRemaining = 0;
  if (mfaRow?.mfa_recovery_codes) {
    try {
      const parsed = JSON.parse(mfaRow.mfa_recovery_codes);
      if (Array.isArray(parsed)) recoveryCodesRemaining = parsed.length;
    } catch {
      recoveryCodesRemaining = 0;
    }
  }
  const mfaEnabled = mfaRow?.mfa_enabled === 1;
  const staff = roles.some((r) => r !== 'customer');
  const mfaRequiredForStaff = String(c.env?.REQUIRE_STAFF_MFA ?? '').toLowerCase() === 'true' && staff;

  return ok(c, {
    user: { ...profile, roles, mfa_enabled: mfaEnabled },
    permissions,
    restricted_modules: restricted,
    active_sessions: sessionCount,
    is_staff: staff,
    mfa_enabled: mfaEnabled,
    mfa_recovery_codes_remaining: recoveryCodesRemaining,
    mfa_required: mfaRequiredForStaff,
    idle_timeout_seconds: Math.floor(idleTimeoutMsFromEnv(c.env) / 1000)
  });
});

const patchMeSchema = z.object({
  full_name: z.string().min(1).max(200).optional(),
  locale: z.enum(['en', 'ne']).optional(),
  phone: z.string().min(6).max(20).nullable().optional(),
  account_type: z.enum(ACCOUNT_TYPES).optional()
});

auth.patch('/me', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, patchMeSchema);
  const db = c.env.DB;

  let normalizedPhone: string | null | undefined;
  if (body.phone !== undefined) {
    if (body.phone === null || body.phone === '') {
      normalizedPhone = null;
    } else {
      normalizedPhone = normalizeNepaliPhone(body.phone);
      if (!normalizedPhone) throw new AppError('VALIDATION_ERROR', 'A valid Nepali mobile number is required');
    }
    /* An unchanged phone is a no-op: keep the existing (possibly
       verified) value and do NOT reset phone_verified_at. Only a
       real number change requires re-verification. */
    const current = await db
      .prepare('SELECT phone FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ phone: string | null }>();
    if ((current?.phone ?? null) === (normalizedPhone ?? null)) {
      normalizedPhone = undefined;
    } else if (normalizedPhone) {
      const taken = await db
        .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
        .bind(normalizedPhone, user.id)
        .first();
      if (taken) throw new AppError('CONFLICT', 'Another account already uses this phone number');
    }
  }

  const sets: string[] = ['updated_at = ?'];
  const params: unknown[] = [new Date().toISOString()];
  if (body.full_name !== undefined) {
    sets.push('full_name = ?');
    params.push(body.full_name.trim());
  }
  if (body.locale !== undefined) {
    sets.push('locale = ?');
    params.push(body.locale);
  }
  if (body.account_type !== undefined) {
    sets.push('account_type = ?');
    params.push(body.account_type);
  }
  if (normalizedPhone !== undefined) {
    sets.push('phone = ?', 'phone_verified_at = ?');
    params.push(normalizedPhone, null); // phone changes require re-verification
  }
  params.push(user.id);
  await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

  const profile = await publicUser(db, user.id);
  const roles = await loadRoles(db, user.id);
  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'auth.profile_update',
    entityType: 'user',
    entityId: user.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { fields: Object.keys(body) }
  });
  return ok(c, { user: { ...profile, roles } });
});

/* ── Email verification ──────────────────────────────────────── */

auth.post('/verify-email', async (c) => {
  const body = await parseJsonBody(c, z.object({ token: z.string().min(20).max(200) }));
  const db = c.env.DB;
  const consumed = await consumeVerificationToken(db, body.token.trim(), 'email_verify');
  if (!consumed) throw new AppError('UNAUTHORIZED', 'Verification token is invalid or expired');

  await db
    .prepare('UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ? AND email_verified_at IS NULL')
    .bind(new Date().toISOString(), new Date().toISOString(), consumed.user_id)
    .run();
  await logSecurityEvent(db, {
    actorUserId: consumed.user_id,
    action: 'auth.email_verified',
    entityType: 'user',
    entityId: consumed.user_id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId')
  });
  return ok(c, { verified: true });
});

auth.post('/resend-verification', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  /* 1 verification email per minute per account */
  const { allowed } = checkRateLimit(`verify:${user.id}`, 1, 60_000);
  if (!allowed) throw new AppError('RATE_LIMITED', 'A verification email was just sent — try again in a minute');

  const row = await db.prepare('SELECT email, email_verified_at FROM users WHERE id = ?').bind(user.id).first<{ email: string | null; email_verified_at: string | null }>();
  if (!row?.email) throw new AppError('CONFLICT', 'This account has no email address to verify');
  if (row.email_verified_at) throw new AppError('CONFLICT', 'Email is already verified');

  const token = await createVerificationToken(db, user.id, 'email_verify', 24 * 3_600_000, clientIp(c));
  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'auth.verification_resent',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId')
  });
  return ok(c, {
    sent: true,
    ...(isDev(c.env) ? { dev_verification_token: token } : {})
  });
});

/* ── Mobile OTP ──────────────────────────────────────────────── */

auth.post('/otp/request', async (c) => {
  const body = await parseJsonBody(c, z.object({ phone: z.string().min(6).max(20) }));
  const db = c.env.DB;
  const phone = normalizeNepaliPhone(body.phone);
  if (!phone) throw new AppError('VALIDATION_ERROR', 'A valid Nepali mobile number is required');

  /* Rate limits: 3 / 10 min per phone + 10 / 10 min per IP (anti-abuse). */
  const ip = clientIp(c);
  const byPhone = checkRateLimit(`otp:phone:${phone}`, 3, 10 * 60_000);
  const byIp = checkRateLimit(`otp:ip:${ip}`, 10, 10 * 60_000);
  if (!byPhone.allowed || !byIp.allowed) {
    const retryAfterMs = Math.max(byPhone.retryAfterMs, byIp.retryAfterMs);
    throw new AppError('RATE_LIMITED', `Too many OTP requests — retry in ${Math.ceil(retryAfterMs / 60_000)} minute(s)`);
  }

  const existing = await db
    .prepare('SELECT id, status FROM users WHERE phone = ?')
    .bind(phone)
    .first<{ id: string; status: string }>();
  if (existing && existing.status !== 'active') {
    throw new AppError('FORBIDDEN', `Account is ${existing.status}`);
  }
  const purpose: 'login' | 'registration' = existing ? 'login' : 'registration';

  const code = randomNumericCode(6);
  const codeHash = await sha256Hex(`${phone}:${code}`);
  const expiresAt = new Date(Date.now() + otpTtlSecondsFromEnv(c.env) * 1000).toISOString();
  const now = new Date().toISOString();

  /* supersede any earlier unconsumed codes for this phone */
  await db
    .prepare(`UPDATE otp_codes SET consumed_at = ? WHERE phone = ? AND consumed_at IS NULL`)
    .bind(now, phone)
    .run();
  await db
    .prepare(
      `INSERT INTO otp_codes (id, phone, user_id, purpose, code_hash, expires_at, attempts, requested_ip, created_at)
       VALUES (?,?,?,?,?,?,0,?,?)`
    )
    .bind(uuid(), phone, existing?.id ?? null, purpose, codeHash, expiresAt, clientIp(c), now)
    .run();

  await logSecurityEvent(db, {
    actorUserId: existing?.id ?? null,
    action: 'auth.otp_requested',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { phone, purpose }
  });

  // Real SMS delivery (required for production). Never expose the OTP.
  const smsText = `eKagajSetu verification code: ${code}. Expires in ${Math.round(otpTtlSecondsFromEnv(c.env) / 60)} minutes. Do not share this code.`;
  const sms = await sendSms(db, c.env, phone, smsText);
  if (!sms.ok) {
    // Do not leave an active code behind when delivery failed.
    await db.prepare('UPDATE otp_codes SET consumed_at = ? WHERE phone = ? AND consumed_at IS NULL AND code_hash = ?').bind(now, phone, codeHash).run().catch(() => undefined);
    await logSecurityEvent(db, {
      actorUserId: existing?.id ?? null,
      action: 'auth.otp_send_failed',
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { phone, purpose, provider: sms.provider, error: sms.error }
    });
    throw new AppError('CONFLICT', sms.error ? `OTP could not be sent: ${sms.error}` : 'OTP could not be sent. Please try again later.');
  }

  await logSecurityEvent(db, {
    actorUserId: existing?.id ?? null,
    action: 'auth.otp_requested',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { phone, purpose, provider: sms.provider }
  });

  return ok(c, {
    purpose,
    expires_in: otpTtlSecondsFromEnv(c.env),
    delivery: 'sms',
    ...(sms.provider === 'log' && isDev(c.env) ? { dev_otp_code: code } : {})
  });
});

auth.post('/otp/verify', async (c) => {
  const body = await parseJsonBody(
    c,
    z.object({
      phone: z.string().min(6).max(20),
      code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
      /* same two-door gate as /login ("public" = navbar screen,
         "office" = footer Office Admin dialog) */
      portal: z.enum(['public', 'office']).optional()
    })
  );
  const db = c.env.DB;
  const phone = normalizeNepaliPhone(body.phone);
  if (!phone) throw new AppError('VALIDATION_ERROR', 'A valid Nepali mobile number is required');

  const row = await db
    .prepare(
      `SELECT id, user_id, purpose, code_hash, expires_at, attempts, consumed_at
         FROM otp_codes
        WHERE phone = ? AND consumed_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC LIMIT 1`
    )
    .bind(phone, new Date().toISOString())
    .first<{ id: string; user_id: string | null; purpose: string; code_hash: string; expires_at: string; attempts: number; consumed_at: string | null }>();
  if (!row) throw new AppError('UNAUTHORIZED', 'No active code for this number — request a new OTP');

  const maxAttempts = otpMaxAttemptsFromEnv(c.env);
  if (row.attempts >= maxAttempts) {
    throw new AppError('UNAUTHORIZED', 'Too many wrong attempts — request a new OTP');
  }

  const codeHash = await sha256Hex(`${phone}:${body.code.trim()}`);
  if (!timingSafeEqualStrings(codeHash, row.code_hash)) {
    await db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
    const remaining = maxAttempts - (row.attempts + 1);
    throw new AppError('UNAUTHORIZED', `Incorrect code${remaining > 0 ? ` — ${remaining} attempt(s) left` : ' — request a new OTP'}`);
  }

  const now = new Date().toISOString();
  await db.prepare('UPDATE otp_codes SET consumed_at = ? WHERE id = ?').bind(now, row.id).run();

  if (row.purpose === 'login') {
    const userRow = row.user_id
      ? await db.prepare('SELECT * FROM users WHERE id = ?').bind(row.user_id).first<PasswordUserRow>()
      : await db.prepare('SELECT * FROM users WHERE phone = ?').bind(phone).first<PasswordUserRow>();
    if (!userRow || userRow.status !== 'active') {
      throw new AppError('FORBIDDEN', `Account is ${userRow?.status ?? 'not active'}`);
    }
    /* Portal gate for OTP sign-in (same rule as /login): staff phones
       cannot authenticate through the public navbar screen, and visitor
       phones cannot authenticate through the office door. */
    const otpRoles = await loadRoles(db, userRow.id);
    const otpIsStaff = otpRoles.some((r) => r !== 'customer');
    if (body.portal === 'public' && otpIsStaff) {
      await logSecurityEvent(db, {
        actorUserId: userRow.id,
        action: 'auth.login.wrong_portal',
        entityType: 'user',
        entityId: userRow.id,
        ipAddress: clientIp(c),
        userAgent: c.req.header('user-agent'),
        requestId: c.get('requestId'),
        context: { phone, purpose: 'login', portal: 'public', reason: 'staff_account_at_public_door' }
      });
      throw new AppError(
        'STAFF_LOGIN_WRONG_PORTAL',
        'This is a staff account — the Admin Console is reached with the Office Admin button in the page footer'
      );
    }
    if (body.portal === 'office' && !otpIsStaff) {
      await logSecurityEvent(db, {
        actorUserId: userRow.id,
        action: 'auth.login.wrong_portal',
        entityType: 'user',
        entityId: userRow.id,
        ipAddress: clientIp(c),
        userAgent: c.req.header('user-agent'),
        requestId: c.get('requestId'),
        context: { phone, purpose: 'login', portal: 'office', reason: 'visitor_account_at_office_door' }
      });
      throw new AppError(
        'CUSTOMER_LOGIN_WRONG_PORTAL',
        'This is a visitor account — please use the Login button in the top navigation'
      );
    }
    if (userRow.mfa_enabled === 1) {
      return issueMfaChallengeResponse(c, db, userRow.id, body.portal ?? null, {
        phone,
        purpose: 'login',
        portal: body.portal ?? null,
        method: 'otp',
        step: 'otp_verified'
      });
    }
    await db
      .prepare('UPDATE users SET phone_verified_at = COALESCE(phone_verified_at, ?), last_login_at = ? WHERE id = ?')
      .bind(now, now, userRow.id)
      .run();
    await issueSessionAndRespond(c, db, userRow.id);
    const roles = await loadRoles(db, userRow.id);
    const permissions = await loadEffectivePermissions(db, userRow.id);
    c.set('user', {
      id: userRow.id,
      email: userRow.email,
      full_name: userRow.full_name,
      status: userRow.status,
      sessionId: c.get('user')?.sessionId ?? '',
      roles,
      permissions,
      restrictedModules: [],
      accountType: userRow.account_type,
      mustChangePassword: userRow.must_change_password === 1,
      authVia: 'cookie'
    });
    await logSecurityEvent(db, {
      actorUserId: userRow.id,
      action: 'auth.otp_verified',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { phone, purpose: 'login' }
    });
    const user = await publicUser(db, userRow.id);
    return ok(c, { authenticated: true, user: { ...user, roles }, permissions });
  }

  /* registration purpose → one-time continuation token */
  const regToken = randomToken();
  const regHash = await sha256Hex(regToken);
  await db
    .prepare(`INSERT INTO registration_tokens (id, phone, token_hash, expires_at, created_at) VALUES (?,?,?,?,?)`)
    .bind(uuid(), phone, regHash, new Date(Date.now() + 15 * 60_000).toISOString(), now)
    .run();
  await logSecurityEvent(db, {
    actorUserId: null,
    action: 'auth.otp_verified',
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { phone, purpose: 'registration' }
  });
  return ok(c, { authenticated: false, registration_token: regToken });
});

/* ── Password reset flows ────────────────────────────────────── */

auth.post('/forgot-password', async (c) => {
  const body = await parseJsonBody(c, z.object({ identifier: z.string().min(3).max(200) }));
  const db = c.env.DB;
  const identifier = body.identifier.trim();

  /* 5 requests / hour / identifier + per-IP cap */
  const byId = checkRateLimit(`forgot:id:${identifier.toLowerCase()}`, 5, 3_600_000);
  const byIp = checkRateLimit(`forgot:ip:${clientIp(c)}`, 20, 3_600_000);
  if (!byId.allowed || !byIp.allowed) throw new AppError('RATE_LIMITED', 'Too many reset requests — try again later');

  const row = await findUserByIdentifier(db, identifier);
  if (row && row.status === 'active') {
    const token = await createVerificationToken(
      db,
      row.id,
      'password_reset',
      passwordResetTtlMsFromEnv(c.env),
      clientIp(c)
    );
    if (row.email) {
      const appBase = frontendBase(c);
      const resetUrl = `${appBase}/#auth?mode=reset&token=${encodeURIComponent(token)}`;
      const minutes = Math.max(1, Math.round(passwordResetTtlMsFromEnv(c.env) / 60000));
      const mail = passwordResetEmail({ name: row.full_name || 'there', resetUrl, minutes });
      const sent = await sendEmail(db, c.env, { to: row.email, subject: mail.subject, html: mail.html, text: mail.text });
      if (!sent.ok) {
        await logSecurityEvent(db, {
          actorUserId: row.id,
          action: 'auth.password_reset_email_failed',
          entityType: 'user',
          entityId: row.id,
          ipAddress: clientIp(c),
          userAgent: c.req.header('user-agent'),
          requestId: c.get('requestId'),
          context: { provider: sent.provider, error: sent.error }
        });
      } else {
        await logSecurityEvent(db, {
          actorUserId: row.id,
          action: 'auth.password_reset_requested',
          entityType: 'user',
          entityId: row.id,
          ipAddress: clientIp(c),
          userAgent: c.req.header('user-agent'),
          requestId: c.get('requestId'),
          context: { provider: sent.provider }
        });
      }
    }
    // In dev, also return token to keep local flows testable (never in production).
    if (isDev(c.env)) {
      return ok(c, {
        message: 'If an account exists for that email or phone, a password reset link has been sent.',
        dev_reset_token: token
      });
    }
  }
  /* Always the same generic answer — no account enumeration. */
  return ok(c, {
    message: 'If an account exists for that email or phone, a password reset link has been sent.'
  });
});

auth.post('/reset-password', async (c) => {
  const body = await parseJsonBody(
    c,
    z.object({
      token: z.string().min(20).max(200),
      new_password: z.string().min(1, 'New password is required').max(200)
    })
  );
  const db = c.env.DB;

  /* Validate the token WITHOUT consuming it first, so a policy /
     reuse failure does not burn the user's single reset link. */
  const tokenRow = await findVerificationToken(db, body.token.trim(), 'password_reset');
  if (!tokenRow) throw new AppError('UNAUTHORIZED', 'Reset token is invalid or expired');

  const userRow = await db
    .prepare('SELECT id, email, phone, full_name, password_hash FROM users WHERE id = ?')
    .bind(tokenRow.user_id)
    .first<{ id: string; email: string | null; phone: string | null; full_name: string; password_hash: string }>();
  if (!userRow) throw new AppError('UNAUTHORIZED', 'Reset token is invalid or expired');

  await assertAcceptableNewPassword(db, body.new_password, passwordContextOf(userRow), {
    userId: userRow.id,
    currentHash: userRow.password_hash
  });

  const consumed = await markVerificationTokenConsumed(db, tokenRow.id);
  if (!consumed) throw new AppError('UNAUTHORIZED', 'Reset token is invalid or expired');

  const passwordHash = await hashPassword(body.new_password, undefined);
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users SET password_hash = ?, password_set_at = ?, must_change_password = 0, updated_at = ? WHERE id = ?`
    )
    .bind(passwordHash, now, now, userRow.id)
    .run();
  await recordPasswordHistory(db, userRow.id, passwordHash);
  const revoked = await revokeAllUserSessions(db, userRow.id);

  await logSecurityEvent(db, {
    actorUserId: userRow.id,
    action: 'auth.password_reset',
    entityType: 'user',
    entityId: userRow.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { revoked_sessions: revoked }
  });

  /* Notify the account owner — never includes the password itself. */
  if (userRow.email) {
    try {
      await sendEmail(db, c.env, {
        to: userRow.email,
        subject: 'Your eKagajSetu password was reset',
        text: 'Your eKagajSetu password was reset and all active sessions were signed out. If this was not you, contact support immediately.',
        html: '<p>Your eKagajSetu password was reset and all active sessions were signed out.</p><p>If this was not you, contact support immediately.</p>'
      });
    } catch {
      /* notification delivery must not fail the reset */
    }
  }

  return ok(c, { reset: true, revoked_sessions: revoked });
});

auth.post('/change-password', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({
      current_password: z.string().max(200).optional(),
      new_password: z.string().min(1, 'New password is required').max(200)
    })
  );
  const db = c.env.DB;

  const row = await db
    .prepare('SELECT password_hash, password_set_at, email, phone, full_name FROM users WHERE id = ?')
    .bind(user.id)
    .first<{
      password_hash: string;
      password_set_at: string | null;
      email: string | null;
      phone: string | null;
      full_name: string;
    }>();
  if (!row) throw new AppError('NOT_FOUND', 'User not found');

  if (row.password_set_at !== null) {
    /* password exists → the current one must be presented */
    if (!body.current_password || !(await verifyPassword(body.current_password, row.password_hash))) {
      await logSecurityEvent(db, {
        actorUserId: user.id,
        action: 'auth.password_change.failed',
        entityType: 'user',
        entityId: user.id,
        ipAddress: clientIp(c),
        userAgent: c.req.header('user-agent'),
        requestId: c.get('requestId'),
        context: { reason: 'wrong_current_password' }
      });
      throw new AppError('UNAUTHORIZED', 'Current password is incorrect');
    }
  }
  /* password_set_at IS NULL → OTP-only account setting its first password. */

  await assertAcceptableNewPassword(db, body.new_password, passwordContextOf(row), {
    userId: user.id,
    currentHash: row.password_hash
  });

  const passwordHash = await hashPassword(body.new_password, undefined);
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users SET password_hash = ?, password_set_at = ?, must_change_password = 0, updated_at = ? WHERE id = ?`
    )
    .bind(passwordHash, now, now, user.id)
    .run();
  await recordPasswordHistory(db, user.id, passwordHash);
  const revoked = await revokeAllUserSessions(db, user.id, user.sessionId);

  /* Rotate the session ID of the current device after a credential
     change (prevents fixation / stolen-cookie reuse). */
  const oldSessionId = user.sessionId;
  const rotated = await createSession(db, user.id, c, c.env, {
    mfaVerified: user.mfaVerified === true
  });
  if (oldSessionId) await revokeSession(db, oldSessionId);
  user.sessionId = rotated.sessionId;

  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'auth.password_change',
    entityType: 'user',
    entityId: user.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { revoked_other_sessions: revoked, session_rotated: true }
  });

  if (row.email) {
    try {
      await sendEmail(db, c.env, {
        to: row.email,
        subject: 'Your eKagajSetu password was changed',
        text: 'Your eKagajSetu password was changed and all other sessions were signed out. If this was not you, reset your password immediately and contact support.',
        html: '<p>Your eKagajSetu password was changed and all other sessions were signed out.</p><p>If this was not you, reset your password immediately and contact support.</p>'
      });
    } catch {
      /* best-effort notification */
    }
  }

  return ok(c, { changed: true, revoked_other_sessions: revoked });
});

/* ── Session management ──────────────────────────────────────── */

auth.get('/sessions', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const nowIso = new Date().toISOString();
  const idleCutoff = new Date(Date.now() - idleTimeoutMsFromEnv(c.env)).toISOString();
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT id, ip_address, user_agent, created_at, expires_at, last_activity_at, mfa_verified
           FROM user_sessions
          WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
            AND (last_activity_at IS NULL OR last_activity_at > ?)
          ORDER BY created_at DESC`
      )
      .bind(user.id, nowIso, idleCutoff)
      .all()
  ).results.map((row) => ({
    id: row.id,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    created_at: row.created_at,
    last_activity_at: row.last_activity_at ?? null,
    expires_at: row.expires_at,
    mfa_verified: row.mfa_verified === 1,
    current: row.id === user.sessionId
  }));
  return ok(c, rows);
});

auth.delete('/sessions/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const id = c.req.param('id');
  const row = await c.env.DB
    .prepare('SELECT id FROM user_sessions WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first();
  if (!row) throw new AppError('NOT_FOUND', 'Session not found');
  await revokeSession(c.env.DB, id);
  if (id === user.sessionId) clearAuthCookies(c, c.env);
  await logSecurityEvent(c.env.DB, {
    actorUserId: user.id,
    action: 'auth.session_revoked',
    entityType: 'session',
    entityId: id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId')
  });
  return ok(c, { revoked: true });
});

/* ── Super Admin bootstrap (one-time, env-protected) ─────────── */

const bootstrapSchema = z.object({
  setup_token: z.string().min(10).max(200),
  email: z.string().regex(EMAIL_PATTERN, 'A valid email address is required'),
  password: z.string().min(1, 'Bootstrap password is required').max(200),
  full_name: z.string().min(1).max(200)
});

auth.post('/bootstrap', async (c) => {
  const body = await parseJsonBody(c, bootstrapSchema);
  const db = c.env.DB;

  const expected = c.env.BOOTSTRAP_TOKEN;
  if (!expected) {
    throw new AppError('FORBIDDEN', 'Bootstrap is disabled — set BOOTSTRAP_TOKEN in the environment to use it');
  }
  if (!timingSafeEqualStrings(body.setup_token, expected)) {
    await logSecurityEvent(db, {
      actorUserId: null,
      action: 'auth.bootstrap.denied',
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { email: body.email.toLowerCase() }
    });
    throw new AppError('FORBIDDEN', 'Invalid setup token');
  }

  /* One-time: refuse as soon as any super_admin exists. */
  const existingSuper = await db
    .prepare(
      `SELECT 1 AS one FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE r.slug = 'super_admin' LIMIT 1`
    )
    .first();
  if (existingSuper) throw new AppError('CONFLICT', 'A Super Admin already exists — bootstrap is permanently closed');

  const email = body.email.trim().toLowerCase();
  const emailTaken = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (emailTaken) throw new AppError('CONFLICT', 'A user with this email already exists');

  await assertAcceptableNewPassword(db, body.password, {
    email,
    fullName: body.full_name.trim()
  });

  const passwordHash = await hashPassword(body.password, undefined);
  const userId = uuid();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                             email_verified_at, phone_verified_at, must_change_password, password_set_at,
                             status, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(userId, email, null, passwordHash, body.full_name.trim(), 'en', 'individual', now, null, 0, now, 'active', now, now),
    db
      .prepare(`INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE slug = 'super_admin'`)
      .bind(userId)
  ]);
  await recordPasswordHistory(db, userId, passwordHash);

  await issueSessionAndRespond(c, db, userId);
  const roles = await loadRoles(db, userId);
  c.set('user', {
    id: userId,
    email,
    full_name: body.full_name.trim(),
    status: 'active',
    sessionId: c.get('user')?.sessionId ?? '',
    roles,
    permissions: [],
    restrictedModules: [],
    accountType: 'individual',
    mustChangePassword: false,
    authVia: 'cookie'
  });

  await logSecurityEvent(db, {
    actorUserId: userId,
    actorType: 'system',
    action: 'auth.bootstrap',
    entityType: 'user',
    entityId: userId,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { email }
  });

  const user = await publicUser(db, userId);
  return ok(c, { user: { ...user, roles }, bootstrapped: true }, null, 201);
});


/* ── Google OAuth 2.0 (real sign-in) ─────────────────────────── */

auth.get('/oauth/google/start', async (c) => {
  const appBase = frontendBase(c);
  const cfg = googleConfig(c.env, new URL(c.req.url).origin);
  if (!cfg) {
    return c.redirect(`${appBase}/#/auth?oauth_error=${encodeURIComponent('Google sign-in is not configured on the server. Please contact support.')}`, 302);
  }
  const next = sanitizeNext(c.req.query('next'));
  const pkce = await createPkce();
  const state = await createOAuthState(c.env.DB, c, { provider: 'google', codeVerifier: pkce.verifier, redirectTo: next });
  const url = googleAuthUrl(cfg, state, pkce.challenge);
  return c.redirect(url, 302);
});

auth.get('/oauth/google/callback', async (c) => {
  const db = c.env.DB;
  const appBase = frontendBase(c);
  const fail = (reason: string) => {
    logLine('warn', { message: 'oauth_callback_fail', requestId: c.get('requestId'), reason: reason.slice(0, 300) }, c.env.LOG_LEVEL);
    return c.redirect(`${appBase}/#/auth?oauth_error=${encodeURIComponent(reason)}`, 302);
  };
  const cfg = googleConfig(c.env, new URL(c.req.url).origin);
  if (!cfg) return fail('Google sign-in is not configured on this server.');

  const err = c.req.query('error');
  if (err) {
    const desc = c.req.query('error_description') || err;
    return fail(desc);
  }
  const code = c.req.query('code');
  const state = c.req.query('state');
  if (!code || !state) return fail('Missing OAuth response. Please try again.');

  const st = await consumeOAuthState(db, state, 'google');
  if (!st || !st.code_verifier) return fail('Sign-in session expired or invalid. Please try again.');

  let profile;
  try {
    profile = await exchangeGoogleCode(cfg, code, st.code_verifier);
  } catch (e: any) {
    const msg = e instanceof AppError ? e.message : 'Google sign-in failed. Please try again.';
    return fail(msg);
  }

  /* Any unexpected throw below (DB/runtime) must bounce back to the
     login screen with a readable message — never a raw 500 JSON page
     on a top-level OAuth navigation. */
  try {
  const now = new Date().toISOString();
  const provider = 'google';
  const subject = profile.sub;

  // 1) Existing OAuth identity -> login
  const existingOauth = await db
    .prepare('SELECT id, user_id FROM oauth_accounts WHERE provider = ? AND provider_subject = ?')
    .bind(provider, subject)
    .first<{ id: string; user_id: string }>();

  let userId: string | null = existingOauth?.user_id ?? null;

  // 2) Verified-email account linking (no duplicate accounts)
  if (!userId && profile.email && profile.email_verified) {
    const byEmail = await db.prepare('SELECT id, status, email_verified_at FROM users WHERE email = ?').bind(profile.email.toLowerCase()).first<{ id: string; status: string; email_verified_at: string | null }>();
    if (byEmail) {
      if (byEmail.status !== 'active') return fail(`Account is ${byEmail.status}`);
      /* Anti pre-hijacking: never auto-link a Google identity into an
         existing password account whose email was never verified —
         whoever registered that address first could otherwise keep a
         password to the victim's account. The owner must prove control
         of the existing account (password login + email verification). */
      if (!byEmail.email_verified_at) {
        return fail('An account with this email already exists. Please sign in with your password once to verify your email, then use Google sign-in.');
      }
      userId = byEmail.id;
      // Link identity
      await db.prepare(
        `INSERT OR IGNORE INTO oauth_accounts (id, user_id, provider, provider_subject, email, email_verified, display_name, avatar_url, profile_json, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(uuid(), userId, provider, subject, profile.email.toLowerCase(), 1, profile.name, profile.picture, JSON.stringify(profile), now, now).run();
      // Mark email verified if not already
      if (!byEmail.email_verified_at) {
        await db.prepare('UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?').bind(now, now, userId).run();
      }
      await logSecurityEvent(db, { actorUserId: userId, action: 'auth.oauth_linked', entityType: 'user', entityId: userId, ipAddress: clientIp(c), userAgent: c.req.header('user-agent'), requestId: c.get('requestId'), context: { provider, subject } });
    }
  }

  // 3) New user (only when we have a verified email, or create a unique email-less? better require email)
  if (!userId) {
    if (!profile.email || !profile.email_verified) {
      return fail('Google account did not provide a verified email address. Please use email/password or phone login.');
    }
    // Safety: re-check race
    const again = await db.prepare('SELECT id, status FROM users WHERE email = ?').bind(profile.email.toLowerCase()).first<{ id: string; status: string }>();
    if (again) {
      if (again.status !== 'active') return fail(`Account is ${again.status}`);
      userId = again.id;
      await db.prepare(
        `INSERT OR IGNORE INTO oauth_accounts (id, user_id, provider, provider_subject, email, email_verified, display_name, avatar_url, profile_json, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(uuid(), userId, provider, subject, profile.email.toLowerCase(), 1, profile.name, profile.picture, JSON.stringify(profile), now, now).run();
    } else {
      userId = uuid();
      const randomSecret = randomToken();
      const passwordHash = await hashPassword(randomSecret, undefined);
      const fullName = (profile.name && profile.name.trim()) || profile.email.split('@')[0] || 'Google User';
      await db.batch([
        db.prepare(
          `INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                               email_verified_at, phone_verified_at, must_change_password, password_set_at,
                               status, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        ).bind(userId, profile.email.toLowerCase(), null, passwordHash, fullName, 'en', 'individual', now, null, 0, null, 'active', now, now),
        db.prepare(`INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE slug = 'customer'`).bind(userId),
        db.prepare(
          `INSERT INTO oauth_accounts (id, user_id, provider, provider_subject, email, email_verified, display_name, avatar_url, profile_json, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`
        ).bind(uuid(), userId, provider, subject, profile.email.toLowerCase(), 1, profile.name, profile.picture, JSON.stringify(profile), now, now)
      ]);
      await logSecurityEvent(db, { actorUserId: userId, action: 'auth.register_oauth', entityType: 'user', entityId: userId, ipAddress: clientIp(c), userAgent: c.req.header('user-agent'), requestId: c.get('requestId'), context: { provider, email: profile.email.toLowerCase() } });
    }
  } else {
    // Update existing oauth account profile
    await db.prepare('UPDATE oauth_accounts SET email = ?, email_verified = ?, display_name = ?, avatar_url = ?, profile_json = ?, updated_at = ? WHERE provider = ? AND provider_subject = ?')
      .bind(profile.email?.toLowerCase() ?? null, profile.email_verified ? 1 : 0, profile.name, profile.picture, JSON.stringify(profile), now, provider, subject).run();
  }

  // Ensure active
  const userRow = await db.prepare('SELECT id, status FROM users WHERE id = ?').bind(userId).first<{ id: string; status: string }>();
  if (!userRow || userRow.status !== 'active') return fail(`Account is ${userRow?.status ?? 'not active'}`);

  await db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').bind(now, now, userId).run();
  await logSecurityEvent(db, { actorUserId: userId, action: 'auth.login.oauth_success', entityType: 'user', entityId: userId, ipAddress: clientIp(c), userAgent: c.req.header('user-agent'), requestId: c.get('requestId'), context: { provider } });

  const next = sanitizeNext(st.redirect_to) || '/app';
  const dest = next.startsWith('/admin') ? '/app' : next; // never send public OAuth login to admin
  const hashPath = dest.startsWith('/') ? dest : `/${dest}`;
  // The callback runs on the API host; a host-only session cookie set
  // here would not reach the frontend host. Hand the frontend a
  // one-time exchange code instead — it exchanges it same-origin for
  // a session cookie on the frontend host (see completeGoogleLogin).
  const exchangeCode = await createExchangeCode(db, c, userId);
  logLine('info', { message: 'oauth_callback_success', requestId: c.get('requestId'), existing_oauth: Boolean(existingOauth) }, c.env.LOG_LEVEL);
  const q = new URLSearchParams({ oauth: 'exchange', code: exchangeCode, next: hashPath });
  return c.redirect(`${appBase}/#/auth?${q.toString()}`, 302);
  } catch (e) {
    logError({ message: 'oauth_callback_failed', requestId: c.get('requestId'), error: e });
    return fail('Google sign-in failed due to a server error. Please try again.');
  }
});

/* Exchange a one-time OAuth code for a session (frontend same-origin). */
auth.post('/oauth/google/exchange', async (c) => {
  const body = await parseJsonBody(c, z.object({ code: z.string().min(8).max(300) }));
  const db = c.env.DB;
  const userId = await consumeExchangeCode(db, body.code.trim());
  if (!userId) throw new AppError('UNAUTHORIZED', 'Sign-in session expired or invalid. Please try Google sign-in again.');
  const userRow = await db
    .prepare('SELECT id, status, mfa_enabled FROM users WHERE id = ?')
    .bind(userId)
    .first<{ id: string; status: string; mfa_enabled: number }>();
  if (!userRow || userRow.status !== 'active') throw new AppError('FORBIDDEN', `Account is ${userRow?.status ?? 'not active'}`);
  if (userRow.mfa_enabled === 1) {
    return issueMfaChallengeResponse(c, db, userId, null, {
      method: 'oauth_google',
      step: 'oauth_exchanged'
    });
  }
  await issueSessionAndRespond(c, db, userId);
  return ok(c, { authenticated: true });
});

/* ── MFA (TOTP) management + login verification ──────────────── */

auth.get('/mfa/status', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const row = await c.env.DB
    .prepare('SELECT mfa_enabled, mfa_recovery_codes, mfa_enrolled_at FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ mfa_enabled: number; mfa_recovery_codes: string | null; mfa_enrolled_at: string | null }>();
  let remaining = 0;
  if (row?.mfa_recovery_codes) {
    try {
      const parsed = JSON.parse(row.mfa_recovery_codes);
      if (Array.isArray(parsed)) remaining = parsed.length;
    } catch {
      remaining = 0;
    }
  }
  return ok(c, {
    enabled: row?.mfa_enabled === 1,
    enrolled_at: row?.mfa_enrolled_at ?? null,
    recovery_codes_remaining: remaining,
    required_for_staff: String(c.env?.REQUIRE_STAFF_MFA ?? '').toLowerCase() === 'true' && isStaffUser(user)
  });
});

auth.post('/mfa/setup', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const current = await db
    .prepare('SELECT mfa_enabled, email FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ mfa_enabled: number; email: string | null }>();
  if (current?.mfa_enabled === 1) {
    throw new AppError('CONFLICT', 'MFA is already enabled. Disable it first to re-enrol.');
  }
  const secret = generateTotpSecret();
  await db
    .prepare('UPDATE users SET mfa_secret = ?, mfa_enabled = 0, mfa_recovery_codes = NULL, mfa_last_step = NULL, updated_at = ? WHERE id = ?')
    .bind(secret, new Date().toISOString(), user.id)
    .run();
  const account = current?.email || user.email || user.id;
  return ok(c, {
    secret,
    otpauth_uri: totpProvisioningUri(secret, account),
    issuer: 'eKagajSetu',
    note: 'Scan the URI in an authenticator app, then submit a 6-digit code to /auth/mfa/enable.'
  });
});

auth.post('/mfa/enable', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code') }));
  const db = c.env.DB;
  const row = await db
    .prepare('SELECT mfa_enabled, mfa_secret, mfa_last_step FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ mfa_enabled: number; mfa_secret: string | null; mfa_last_step: number | null }>();
  if (!row) throw new AppError('NOT_FOUND', 'User not found');
  if (row.mfa_enabled === 1) throw new AppError('CONFLICT', 'MFA is already enabled');
  if (!row.mfa_secret) throw new AppError('VALIDATION_ERROR', 'Start MFA setup before enabling it');
  const step = await verifyTotp(row.mfa_secret, body.code, { lastUsedStep: row.mfa_last_step });
  if (step === null) {
    await logSecurityEvent(db, {
      actorUserId: user.id,
      action: 'auth.mfa.enable_failed',
      entityType: 'user',
      entityId: user.id,
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId')
    });
    throw new AppError('MFA_INVALID', 'Invalid authenticator code');
  }
  const { plain, hashedJson } = await issueRecoveryCodes();
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users SET mfa_enabled = 1, mfa_recovery_codes = ?, mfa_last_step = ?, mfa_enrolled_at = ?, updated_at = ? WHERE id = ?`
    )
    .bind(hashedJson, step, now, now, user.id)
    .run();
  /* Current session counts as MFA-verified; every other pre-MFA session
     is revoked so it cannot bypass the new factor. */
  await db
    .prepare('UPDATE user_sessions SET mfa_verified = 1 WHERE id = ?')
    .bind(user.sessionId)
    .run();
  const revoked = await revokeAllUserSessions(db, user.id, user.sessionId);
  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'auth.mfa.enabled',
    entityType: 'user',
    entityId: user.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { revoked_other_sessions: revoked }
  });
  return ok(c, {
    enabled: true,
    recovery_codes: plain,
    revoked_other_sessions: revoked,
    note: 'Store these single-use recovery codes securely — they are shown only once.'
  });
});

auth.post('/mfa/disable', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(
    c,
    z.object({
      password: z.string().max(200).optional(),
      code: z.string().min(6).max(32).optional()
    })
  );
  const db = c.env.DB;
  const row = await db
    .prepare(
      `SELECT password_hash, password_set_at, mfa_enabled, mfa_secret, mfa_recovery_codes, mfa_last_step
         FROM users WHERE id = ?`
    )
    .bind(user.id)
    .first<MfaUserRow & { password_hash: string; password_set_at: string | null }>();
  if (!row) throw new AppError('NOT_FOUND', 'User not found');
  if (row.mfa_enabled !== 1) throw new AppError('CONFLICT', 'MFA is not enabled');
  if (!body.code) throw new AppError('VALIDATION_ERROR', 'Enter a current authenticator or recovery code');
  if (row.password_set_at !== null) {
    if (!body.password || !(await verifyPassword(body.password, row.password_hash))) {
      throw new AppError('UNAUTHORIZED', 'Current password is incorrect');
    }
  }
  const outcome = await verifyMfaCode(row, body.code);
  if (!outcome.ok) throw new AppError('MFA_INVALID', 'Invalid authenticator or recovery code');
  await db
    .prepare(
      `UPDATE users SET mfa_enabled = 0, mfa_secret = NULL, mfa_recovery_codes = NULL, mfa_last_step = NULL, mfa_enrolled_at = NULL, updated_at = ? WHERE id = ?`
    )
    .bind(new Date().toISOString(), user.id)
    .run();
  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'auth.mfa.disabled',
    entityType: 'user',
    entityId: user.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId')
  });
  return ok(c, { disabled: true });
});

/** Complete a login that required MFA. Consumes the single-use
 *  challenge token and issues the real session cookie. */
auth.post('/mfa/verify', async (c) => {
  const body = await parseJsonBody(
    c,
    z.object({
      mfa_token: z.string().min(20).max(400),
      code: z.string().min(6).max(32)
    })
  );
  const db = c.env.DB;
  const challenge = await findMfaChallenge(db, body.mfa_token.trim());
  if (!challenge) {
    throw new AppError('MFA_INVALID', 'Verification session expired or invalid — please sign in again');
  }
  assertMfaChallengeUsable(challenge);

  const row = await db
    .prepare(
      `SELECT id, email, full_name, status, account_type, must_change_password,
              mfa_enabled, mfa_secret, mfa_recovery_codes, mfa_last_step
         FROM users WHERE id = ?`
    )
    .bind(challenge.user_id)
    .first<MfaUserRow>();
  if (!row || row.status !== 'active' || row.mfa_enabled !== 1) {
    throw new AppError('MFA_INVALID', 'Multi-factor authentication is not available for this account');
  }

  const outcome = await verifyMfaCode(row, body.code);
  if (!outcome.ok) {
    await incrementMfaChallengeAttempts(db, challenge.id);
    await logSecurityEvent(db, {
      actorUserId: row.id,
      action: 'auth.mfa.failed',
      entityType: 'user',
      entityId: row.id,
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent'),
      requestId: c.get('requestId'),
      context: { attempts: challenge.attempts + 1 }
    });
    const left = Math.max(0, 5 - (challenge.attempts + 1));
    throw new AppError(
      'MFA_INVALID',
      left > 0 ? `Invalid verification code — ${left} attempt(s) left` : 'Too many invalid verification codes — please sign in again'
    );
  }

  /* Portal gate must still hold for the original sign-in door. */
  const roles = await loadRoles(db, row.id);
  const staff = roles.some((r) => r !== 'customer');
  if (challenge.portal === 'public' && staff) {
    throw new AppError('STAFF_LOGIN_WRONG_PORTAL', 'This is a staff account — use the Office Admin button in the page footer');
  }
  if (challenge.portal === 'office' && !staff) {
    throw new AppError('CUSTOMER_LOGIN_WRONG_PORTAL', 'This is a visitor account — please use the Login button in the top navigation');
  }

  await markMfaChallengeConsumed(db, challenge.id);
  const now = new Date().toISOString();
  const updateParts = ['last_login_at = ?', 'updated_at = ?'];
  const bindParams: unknown[] = [now, now];
  if (outcome.method === 'totp' && outcome.newLastStep != null) {
    updateParts.push('mfa_last_step = ?');
    bindParams.push(outcome.newLastStep);
  }
  if (outcome.method === 'recovery' && outcome.newRecoveryCodes !== undefined) {
    updateParts.push('mfa_recovery_codes = ?');
    bindParams.push(outcome.newRecoveryCodes);
  }
  bindParams.push(row.id);
  await db.prepare(`UPDATE users SET ${updateParts.join(', ')} WHERE id = ?`).bind(...bindParams).run();

  const session = await createSession(db, row.id, c, c.env, { mfaVerified: true });
  const permissions = await loadEffectivePermissions(db, row.id);
  const restricted = await loadModuleRestrictions(db, row.id);
  c.set('user', {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    status: row.status,
    sessionId: session.sessionId,
    roles,
    permissions,
    restrictedModules: restricted,
    accountType: row.account_type,
    mustChangePassword: row.must_change_password === 1,
    mfaVerified: true,
    mfaEnabled: true,
    authVia: 'cookie'
  });

  await logSecurityEvent(db, {
    actorUserId: row.id,
    action: 'auth.mfa.verified',
    entityType: 'user',
    entityId: row.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { method: outcome.method ?? 'unknown' }
  });
  await logSecurityEvent(db, {
    actorUserId: row.id,
    action: 'auth.login.success',
    entityType: 'user',
    entityId: row.id,
    ipAddress: clientIp(c),
    userAgent: c.req.header('user-agent'),
    requestId: c.get('requestId'),
    context: { method: 'mfa', mfa_method: outcome.method ?? 'unknown' }
  });

  const user = await publicUser(db, row.id);
  return ok(c, {
    authenticated: true,
    user: { ...user, roles, mfa_enabled: true },
    permissions,
    mfa_method: outcome.method ?? 'totp'
  });
});

/** Genuine-activity heartbeat: refreshes the server idle clock. The
 *  request itself is non-background (requireAuth touches last_activity_at). */
auth.post('/activity', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  return ok(c, {
    active: true,
    idle_timeout_seconds: Math.floor(idleTimeoutMsFromEnv(c.env) / 1000)
  });
});
export default auth;
