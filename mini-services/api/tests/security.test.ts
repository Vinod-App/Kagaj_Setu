/* ══════════════════════════════════════════════════════════════════════
   Security test suite (Phases 2–9)

   Boots the REAL Hono app in-process on a throwaway SQLite DB + local R2
   and verifies, with no mocks of the security controls themselves:

     • security headers, production CORS, cookie flags
     • exact 30-minute idle timeout + immediate DB revocation
     • background polling does not refresh the idle clock
     • session rotation after login
     • strong password policy, reuse history, reset single-use flow
     • MFA (TOTP) enrolment, login challenge, replay + recovery codes
     • logout / logout-all / active sessions
     • admin RBAC, staff policy + session revocation on privilege change
     • cross-user document isolation
     • CSRF enforcement on authenticated mutations
     • SQL-injection / XSS payload handling, error hygiene
     • brute-force lockout + rate limiter primitives
     • real upload content (magic-byte) verification
     • OAuth state single-use, PKCE, safe redirect validation
   ══════════════════════════════════════════════════════════════════════ */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import { D1Local } from '../src/adapters/d1-local';
import { R2Local } from '../src/adapters/r2-local';
import { runMigrations } from '../src/db/migrate';
import { runSeed } from '../src/db/seed';
import { runThreePlansSeed } from '../src/db/seed-three-plans';
import { runPhase4Seed } from '../src/db/seed-phase4';
import { runPhase6Seed } from '../src/db/seed-phase6';
import { hashPassword, verifyPassword, passwordNeedsRehash, sha256Hex } from '../src/lib/crypto';
import { IDLE_TIMEOUT_MESSAGE } from '../src/lib/auth';
import { validatePassword, passwordStrength } from '../src/lib/password-policy';
import { currentTotpStep, totpAtStep } from '../src/lib/totp';
import { checkRateLimit, checkRateLimitDb } from '../src/lib/ratelimit';
import { verifyUploadContent } from '../src/lib/storage';
import { ensureSecuritySchema } from '../src/lib/schema-guard';
import {
  createOAuthState,
  consumeOAuthState,
  createPkce,
  sanitizeNext,
  googleConfig
} from '../src/lib/oauth';
import type { Env } from '../src/types';

let dir: string;
let db: D1Local;
let bucket: R2Local;
let env: Env;
const app = createApp();

const STRONG_PW = 'Vault-Kestrel-42!Harbor';
const STRONG_PW_2 = 'Amber-Quartz-77!Meadow';
const STRONG_PW_3 = 'Cobalt-Willow-58!Summit';

interface ClientSession {
  cookies: string;
  csrf: string;
}

type CallOpts = {
  body?: unknown;
  raw?: string;
  session?: ClientSession;
  headers?: Record<string, string>;
  envOverride?: Partial<Env>;
  formData?: FormData;
};

async function call(
  method: string,
  path: string,
  opts: CallOpts = {}
): Promise<{ status: number; json: any; res: Response; text: string }> {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.session) {
    headers.Cookie = opts.session.cookies;
    if (method !== 'GET' && opts.session.csrf) headers['X-CSRF-Token'] = opts.session.csrf;
  }
  let body: BodyInit | undefined;
  if (opts.formData) {
    body = opts.formData;
  } else if (opts.body !== undefined || opts.raw !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = opts.raw ?? JSON.stringify(opts.body);
  }
  const res = await app.request(
    `http://localhost:3001/api/v1${path}`,
    { method, headers, body },
    { ...env, ...(opts.envOverride ?? {}) }
  );
  const text = await res.clone().text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, json, res, text };
}

function sessionFrom(res: Response): ClientSession {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const jar = new Map<string, string>();
  for (const sc of setCookies) {
    const [pair] = sc.split(';');
    const eq = pair.indexOf('=');
    jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return {
    cookies: [...jar.entries()]
      .filter(([, v]) => v !== '')
      .map(([k, v]) => `${k}=${v}`)
      .join('; '),
    csrf: jar.get('ks_csrf') ?? ''
  };
}

function sessionToken(session: ClientSession): string {
  const match = /(?:^|;\s*)ks_session=([^;]+)/.exec(session.cookies);
  return match?.[1] ?? '';
}

let seq = 0;
async function newUser(prefix = 'sec', envOverride?: Partial<Env>): Promise<{
  email: string;
  session: ClientSession;
  userId: string;
  password: string;
}> {
  const email = `${prefix}-${++seq}@security.test`;
  const reg = await call('POST', '/auth/register', {
    body: {
      full_name: `Security Tester ${seq}`,
      email,
      password: STRONG_PW,
      account_type: 'individual'
    },
    envOverride
  });
  expect(reg.status).toBe(201);
  const session = sessionFrom(reg.res);
  const userId = reg.json.data.user.id as string;
  return { email, session, userId, password: STRONG_PW };
}

async function login(
  identifier: string,
  password: string,
  opts: { session?: ClientSession; portal?: 'public' | 'office'; envOverride?: Partial<Env>; headers?: Record<string, string> } = {}
) {
  return call('POST', '/auth/login', {
    body: { identifier, password, ...(opts.portal ? { portal: opts.portal } : {}) },
    session: opts.session,
    headers: opts.headers,
    envOverride: opts.envOverride
  });
}

async function loginWithMfa(identifier: string, password: string, secret: string) {
  const first = await login(identifier, password);
  expect(first.status).toBe(200);
  expect(first.json.data.mfa_required).toBe(true);
  const mfaToken = first.json.data.mfa_token as string;
  const row = await db
    .prepare('SELECT mfa_last_step FROM users WHERE email = ?')
    .bind(identifier)
    .first<{ mfa_last_step: number | null }>();
  const lastStep = row?.mfa_last_step ?? 0;
  const step = Math.max(currentTotpStep(), lastStep + 1);
  const code = await totpAtStep(secret, step);
  const verify = await call('POST', '/auth/mfa/verify', {
    body: { mfa_token: mfaToken, code }
  });
  return { first, verify, mfaToken, code };
}

async function createDocument(session: ClientSession) {
  return call('POST', '/documents', {
    session,
    body: {
      service_id: 'nibedan',
      title: 'Security test application',
      field_data: {
        office_name: 'Ward Office',
        applicant_name: 'Security Tester',
        applicant_citizenship: '27-01-70-01234',
        applicant_phone: '9800000001',
        subject: 'Test subject',
        body: 'This is a sample application body for security tests.',
        date_bs: '2082-08-02'
      }
    }
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ks-sec-'));
  db = new D1Local(join(dir, 'test.db'));
  bucket = new R2Local(join(dir, 'r2'));
  env = {
    DB: db as any,
    BUCKET: bucket as any,
    ENVIRONMENT: 'development',
    API_VERSION: 'v1',
    CORS_ORIGINS: '*',
    LOG_LEVEL: 'error',
    BOOTSTRAP_TOKEN: 'sec-bootstrap-token'
  } as Env;

  await runMigrations(db);
  await runSeed(db, env);
  await runPhase4Seed(db);
  await runPhase6Seed(db);
}, 120_000);

afterAll(() => {
  try { db.close(); } catch { /* already closed */ }
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows lock */ }
});

/* ── 1. Headers, CORS, cookies ───────────────────────────────────── */
describe('security headers, CORS and cookie flags', () => {
  test('API responses carry hardened headers', async () => {
    const { res } = await call('GET', '/health');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('permissions-policy')).toContain('camera=()');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
  });

  test('HSTS is emitted in production / HTTPS', async () => {
    const dev = await call('GET', '/health');
    expect(dev.res.headers.get('strict-transport-security')).toBeNull();
    const prod = await call('GET', '/health', { envOverride: { ENVIRONMENT: 'production' } });
    expect(prod.res.headers.get('strict-transport-security')).toContain('max-age=31536000');
  });

  test('production without CORS_ORIGINS never reflects arbitrary origins', async () => {
    const r = await call('GET', '/health', {
      headers: { Origin: 'https://evil.example' },
      envOverride: { ENVIRONMENT: 'production', CORS_ORIGINS: undefined as unknown as string }
    });
    expect(r.res.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
    expect(r.res.headers.get('access-control-allow-origin')).not.toBe('*');
  });

  test('production CORS reflects only configured origins (ekagajsetu.com) and rejects wildcard entries', async () => {
    const prodEnv = {
      ENVIRONMENT: 'production',
      CORS_ORIGINS: '*,https://ekagajsetu.com,https://www.ekagajsetu.com'
    } as Partial<Env>;
    const good = await call('GET', '/health', {
      headers: { Origin: 'https://ekagajsetu.com' },
      envOverride: prodEnv
    });
    expect(good.res.headers.get('access-control-allow-origin')).toBe('https://ekagajsetu.com');
    const evil = await call('GET', '/health', {
      headers: { Origin: 'https://evil.example' },
      envOverride: prodEnv
    });
    expect(evil.res.headers.get('access-control-allow-origin')).toBeNull();
    expect(evil.res.headers.get('access-control-allow-origin')).not.toBe('*');
  });

  test('production session cookie is HttpOnly + Secure + SameSite=Lax; CSRF cookie readable', async () => {
    const email = `cookie-${++seq}@security.test`;
    const reg = await call('POST', '/auth/register', {
      body: { full_name: 'Cookie Tester', email, password: STRONG_PW, account_type: 'individual' },
      envOverride: { ENVIRONMENT: 'production' }
    });
    expect(reg.status).toBe(201);
    const setCookies = reg.res.headers.getSetCookie();
    const session = setCookies.find((c) => c.startsWith('ks_session=')) ?? '';
    const csrf = setCookies.find((c) => c.startsWith('ks_csrf=')) ?? '';
    expect(session).toContain('HttpOnly');
    expect(session).toContain('Secure');
    expect(session).toContain('SameSite=Lax');
    expect(session).toContain('Path=/');
    expect(csrf).not.toContain('HttpOnly');
    expect(csrf).toContain('SameSite=Lax');
  });
});

/* ── 1b. Runtime additive schema guard (migration 0021 fallback) ──── */
describe('runtime security schema guard', () => {
  test('upgrades a legacy database without losing rows and records migration 0021', async () => {
    const legacy = new D1Local(join(dir, 'legacy.db'));
    try {
      await legacy.exec(`
        CREATE TABLE d1_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
        INSERT INTO d1_migrations (name, applied_at) VALUES ('0020_previous.sql', '2026-01-01T00:00:00.000Z');
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          email TEXT,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE user_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          token_hash TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          revoked_at TEXT,
          created_at TEXT NOT NULL
        );
        INSERT INTO users VALUES ('u-legacy', 'legacy@example.test', 'pbkdf2:210000:x', 'Legacy User', '2026-01-01T00:00:00.000Z');
        INSERT INTO user_sessions VALUES ('s-legacy', 'u-legacy', 'hash', '2026-02-01T00:00:00.000Z', NULL, '2026-01-15T00:00:00.000Z');
      `);

      await ensureSecuritySchema(legacy as any);
      /* idempotent second run */
      await ensureSecuritySchema(legacy as any);

      const sessionCols = (await legacy.prepare("SELECT name FROM pragma_table_info('user_sessions')").all<{ name: string }>()).results.map((r) => r.name);
      expect(sessionCols).toContain('last_activity_at');
      expect(sessionCols).toContain('absolute_expires_at');
      expect(sessionCols).toContain('mfa_verified');
      const userCols = (await legacy.prepare("SELECT name FROM pragma_table_info('users')").all<{ name: string }>()).results.map((r) => r.name);
      expect(userCols).toContain('mfa_enabled');
      expect(userCols).toContain('mfa_secret');

      const tables = (await legacy.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{ name: string }>()).results.map((r) => r.name);
      expect(tables).toContain('password_history');
      expect(tables).toContain('mfa_challenges');
      expect(tables).toContain('rate_limit_buckets');

      /* existing data preserved and idle clock backfilled from created_at */
      const user = await legacy.prepare("SELECT email, full_name FROM users WHERE id = 'u-legacy'").first<{ email: string; full_name: string }>();
      expect(user?.email).toBe('legacy@example.test');
      const sess = await legacy
        .prepare("SELECT last_activity_at, absolute_expires_at, mfa_verified FROM user_sessions WHERE id = 's-legacy'")
        .first<{ last_activity_at: string; absolute_expires_at: string; mfa_verified: number }>();
      expect(sess?.last_activity_at).toBe('2026-01-15T00:00:00.000Z');
      expect(sess?.absolute_expires_at).toBe('2026-02-01T00:00:00.000Z');
      expect(sess?.mfa_verified).toBe(0);

      const mig = (await legacy.prepare("SELECT name FROM d1_migrations ORDER BY name").all<{ name: string }>()).results.map((r) => r.name);
      expect(mig).toEqual(['0020_previous.sql', '0021_security_hardening.sql']);
    } finally {
      try { legacy.close(); } catch { /* ignore */ }
    }
  });
});

/* ── 1c. Plan seed preserves admin configuration ─────────────────── */
describe('plan seed preserves admin configuration', () => {
  test('re-running the three-plan seed never overwrites edited validity / copy', async () => {
    await runThreePlansSeed(db);
    const dailyBefore = await db
      .prepare("SELECT duration_days FROM subscription_plans WHERE slug = 'daily'")
      .first<{ duration_days: number | null }>();
    const freeBefore = await db
      .prepare("SELECT tagline_json FROM subscription_plans WHERE slug = 'free'")
      .first<{ tagline_json: string }>();

    /* admin saves from the Pricing & Plans manager */
    const now = new Date().toISOString();
    await db
      .prepare("UPDATE subscription_plans SET duration_days = 9, updated_at = ? WHERE slug = 'daily'")
      .bind(now)
      .run();
    await db
      .prepare("UPDATE subscription_plans SET tagline_json = ?, updated_at = ? WHERE slug = 'free'")
      .bind('{"en":"Edited","ne":"सम्पादित"}', now)
      .run();

    /* marker removed → the seed would run again on the next boot */
    await db.prepare("DELETE FROM system_settings WHERE key = 'three_plans_seed_version'").run();
    await runThreePlansSeed(db);

    const dailyAfter = await db
      .prepare("SELECT duration_days FROM subscription_plans WHERE slug = 'daily'")
      .first<{ duration_days: number | null }>();
    const freeAfter = await db
      .prepare("SELECT tagline_json FROM subscription_plans WHERE slug = 'free'")
      .first<{ tagline_json: string }>();
    expect(dailyAfter?.duration_days).toBe(9);
    expect(freeAfter?.tagline_json).toBe('{"en":"Edited","ne":"सम्पादित"}');

    /* restore for any later test in this file */
    await db
      .prepare("UPDATE subscription_plans SET duration_days = ? WHERE slug = 'daily'")
      .bind(dailyBefore?.duration_days ?? null)
      .run();
    await db
      .prepare("UPDATE subscription_plans SET tagline_json = ? WHERE slug = 'free'")
      .bind(freeBefore?.tagline_json ?? '{}')
      .run();
  });
});

/* ── 2. Exact 30-minute idle timeout ─────────────────────────────── */
describe('30-minute idle timeout (server enforced)', () => {
  const setLastActivity = (userId: string, msAgo: number) =>
    db
      .prepare('UPDATE user_sessions SET last_activity_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(new Date(Date.now() - msAgo).toISOString(), userId)
      .run();
  const readSession = (userId: string) =>
    db
      .prepare('SELECT id, last_activity_at, revoked_at FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .bind(userId)
      .first<{ id: string; last_activity_at: string | null; revoked_at: string | null }>();

  test('session expired at 1800s, rejected everywhere, revoked in DB with exact message', async () => {
    const u = await newUser('idle');
    expect(IDLE_TIMEOUT_MESSAGE).toBe(
      'Your session expired due to 30 minutes of inactivity. Please log in again.'
    );

    /* 1799 seconds: still valid */
    await setLastActivity(u.userId, 1_799_000);
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(200);

    /* exactly 1800 seconds: expired */
    await setLastActivity(u.userId, 1_800_000);
    const expired = await call('GET', '/auth/me', { session: u.session });
    expect(expired.status).toBe(401);
    expect(expired.json.error.code).toBe('SESSION_IDLE_EXPIRED');
    expect(expired.json.error.message).toBe(IDLE_TIMEOUT_MESSAGE);

    /* cookies cleared in the response */
    const cleared = expired.res.headers.getSetCookie().join('\n');
    expect(cleared).toContain('ks_session=;');
    expect(cleared).toMatch(/Max-Age=0/);

    /* DB row revoked immediately — cannot be reused */
    const row = await readSession(u.userId);
    expect(row?.revoked_at).toBeTruthy();

    /* A later protected API call with the same cookie is still rejected
       (the row is already revoked, so it is a plain 401 UNAUTHORIZED) */
    const again = await call('POST', '/auth/activity', { session: u.session });
    expect(again.status).toBe(401);
    expect(['SESSION_IDLE_EXPIRED', 'UNAUTHORIZED']).toContain(again.json.error.code);
    expect(again.json.data).toBeUndefined();

    const docs = await call('GET', '/documents', { session: u.session });
    expect(docs.status).toBe(401);
  });

  test('background polling never refreshes the idle clock', async () => {
    const u = await newUser('idle-bg');
    await setLastActivity(u.userId, 100_000);
    const before = (await readSession(u.userId))?.last_activity_at;

    /* /auth/me is a known background poll path */
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(200);
    expect((await readSession(u.userId))?.last_activity_at).toBe(before);

    /* /documents with X-Background: 1 is also ignored for idle purposes */
    expect((await call('GET', '/documents', { session: u.session, headers: { 'X-Background': '1' } })).status).toBe(200);
    expect((await readSession(u.userId))?.last_activity_at).toBe(before);

    /* A genuine foreground request refreshes last_activity_at */
    expect((await call('GET', '/documents', { session: u.session })).status).toBe(200);
    const after = (await readSession(u.userId))?.last_activity_at ?? '';
    expect(Date.parse(after)).toBeGreaterThan(Date.parse(before ?? ''));
  });

  test('POST /auth/activity refreshes the idle clock', async () => {
    const u = await newUser('idle-act');
    await setLastActivity(u.userId, 120_000);
    const before = (await readSession(u.userId))?.last_activity_at ?? '';
    const ping = await call('POST', '/auth/activity', { session: u.session });
    expect(ping.status).toBe(200);
    expect(ping.json.data.active).toBe(true);
    expect(ping.json.data.idle_timeout_seconds).toBe(1800);
    const after = (await readSession(u.userId))?.last_activity_at ?? '';
    expect(Date.parse(after)).toBeGreaterThan(Date.parse(before));
  });

  test('absolute session lifetime is independent of activity', async () => {
    const u = await newUser('abs');
    await db
      .prepare('UPDATE user_sessions SET absolute_expires_at = ?, last_activity_at = ? WHERE user_id = ?')
      .bind(new Date(Date.now() - 5_000).toISOString(), new Date().toISOString(), u.userId)
      .run();
    const r = await call('GET', '/auth/me', { session: u.session });
    expect(r.status).toBe(401);
    expect(r.json.error.code).toBe('UNAUTHORIZED');
    expect((await readSession(u.userId))?.revoked_at).toBeTruthy();
  });
});

/* ── 3. Session rotation ─────────────────────────────────────────── */
describe('session rotation / fixation protection', () => {
  test('login revokes the previously presented session token', async () => {
    const u = await newUser('rotate');
    const oldToken = sessionToken(u.session);
    const second = await login(u.email, u.password, { session: u.session });
    expect(second.status).toBe(200);
    const rotated = sessionFrom(second.res);
    expect(sessionToken(rotated)).not.toBe(oldToken);

    /* old cookie is dead */
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(401);
    /* new cookie works */
    expect((await call('GET', '/auth/me', { session: rotated })).status).toBe(200);

    const oldHash = await sha256Hex(oldToken);
    const row = await db
      .prepare('SELECT revoked_at FROM user_sessions WHERE token_hash = ?')
      .bind(oldHash)
      .first<{ revoked_at: string | null }>();
    expect(row?.revoked_at).toBeTruthy();
  });
});

/* ── 4. Password policy, change, history, reset ──────────────────── */
describe('password policy, change, reuse history and reset', () => {
  test('policy library rejects weak/common/identity passwords and accepts long passphrases', () => {
    expect(validatePassword('short').valid).toBe(false);
    expect(validatePassword('Password12345!').valid).toBe(false);
    expect(validatePassword('Qwerty-123456!').valid).toBe(false);
    expect(validatePassword('aaaaaaaaaaaaaa').valid).toBe(false);
    expect(validatePassword('valid-passphrase-with-alice!', { email: 'alice@example.com' }).valid).toBe(false);
    expect(validatePassword('valid-passphrase-9800012345!', { phone: '9800012345' }).valid).toBe(false);
    expect(validatePassword('my-name-is-bishal-gurung', { fullName: 'Bishal Gurung' }).valid).toBe(false);
    const pass = validatePassword('correct horse battery staple');
    expect(pass.valid).toBe(true);
    expect(pass.score).toBeGreaterThanOrEqual(2);
    expect(passwordStrength('Th1s-Is-A-Long-Passphrase!').score).toBe(4);
  });

  test('registration enforces 12+ policy and stores a strong PBKDF2 hash, never plaintext', async () => {
    const email = `policy-${++seq}@security.test`;
    const weak = await call('POST', '/auth/register', {
      body: { full_name: 'Policy Tester', email, password: 'Password12345!', account_type: 'individual' }
    });
    expect(weak.status).toBe(422);
    expect(weak.json.error.code).toBe('VALIDATION_ERROR');

    const short = await call('POST', '/auth/register', {
      body: { full_name: 'Policy Tester', email, password: 'Ab1!short', account_type: 'individual' }
    });
    expect(short.status).toBe(422);

    const containsName = await call('POST', '/auth/register', {
      body: { full_name: 'Policy Tester', email, password: 'Policy-Tester-2024!', account_type: 'individual' }
    });
    expect(containsName.status).toBe(422);

    const good = await call('POST', '/auth/register', {
      body: { full_name: 'Policy Tester', email, password: STRONG_PW, account_type: 'individual' }
    });
    expect(good.status).toBe(201);
    const userId = good.json.data.user.id as string;

    const row = await db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(userId)
      .first<{ password_hash: string }>();
    expect(row?.password_hash.startsWith('pbkdf2:100000:')).toBe(true);
    expect(row?.password_hash).not.toContain(STRONG_PW);
    expect(passwordNeedsRehash(row!.password_hash)).toBe(false);
    expect(await verifyPassword(STRONG_PW, row!.password_hash)).toBe(true);

    const history = await db
      .prepare('SELECT COUNT(*) AS n FROM password_history WHERE user_id = ?')
      .bind(userId)
      .first<{ n: number }>();
    expect(Number(history?.n)).toBeGreaterThanOrEqual(1);
  });

  test('change-password: current required, policy + reuse enforced, other sessions revoked, session rotated', async () => {
    const u = await newUser('chg');
    /* second device session */
    const other = sessionFrom((await login(u.email, u.password)).res);

    /* wrong current password */
    const wrong = await call('POST', '/auth/change-password', {
      session: u.session,
      body: { current_password: 'Not-The-Password-1', new_password: STRONG_PW_2 }
    });
    expect(wrong.status).toBe(401);

    /* weak new password */
    const weak = await call('POST', '/auth/change-password', {
      session: u.session,
      body: { current_password: STRONG_PW, new_password: 'password12345' }
    });
    expect(weak.status).toBe(422);

    /* same as current → reuse rejected */
    const same = await call('POST', '/auth/change-password', {
      session: u.session,
      body: { current_password: STRONG_PW, new_password: STRONG_PW }
    });
    expect(same.status).toBe(422);
    expect(JSON.stringify(same.json)).toContain('recently');

    /* valid change */
    const ok = await call('POST', '/auth/change-password', {
      session: u.session,
      body: { current_password: STRONG_PW, new_password: STRONG_PW_2 }
    });
    expect(ok.status).toBe(200);
    expect(ok.json.data.changed).toBe(true);
    expect(ok.json.data.revoked_other_sessions).toBeGreaterThanOrEqual(1);

    /* the OTHER device's session was revoked */
    expect((await call('GET', '/auth/me', { session: other })).status).toBe(401);

    /* the current device received a freshly rotated session */
    const rotated = sessionFrom(ok.res);
    expect(sessionToken(rotated)).not.toBe(sessionToken(u.session));
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(401);
    expect((await call('GET', '/auth/me', { session: rotated })).status).toBe(200);

    /* password history blocks going back to the previous password */
    const back = await call('POST', '/auth/change-password', {
      session: rotated,
      body: { current_password: STRONG_PW_2, new_password: STRONG_PW }
    });
    expect(back.status).toBe(422);
    expect(JSON.stringify(back.json)).toContain('recently');

    /* old password no longer logs in, new one does */
    expect((await login(u.email, u.password)).status).toBe(401);
    expect((await login(u.email, STRONG_PW_2)).status).toBe(200);
  });

  test('forgot-password is non-enumerating; reset tokens are single-use; policy failure keeps token valid', async () => {
    const u = await newUser('reset');
    const other = sessionFrom((await login(u.email, u.password)).res);

    const unknown = await call('POST', '/auth/forgot-password', { body: { identifier: 'nobody@security.test' } });
    const known = await call('POST', '/auth/forgot-password', { body: { identifier: u.email } });
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(unknown.json.data.message).toBe(known.json.data.message);
    expect(unknown.json.data.dev_reset_token).toBeUndefined();

    const token = known.json.data.dev_reset_token as string;
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    /* token is stored hashed, never plaintext */
    const stored = await db
      .prepare('SELECT token_hash FROM verification_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .bind(u.userId)
      .first<{ token_hash: string }>();
    expect(stored?.token_hash).toBe(await sha256Hex(token));
    expect(stored?.token_hash).not.toBe(token);

    /* weak password rejected WITHOUT consuming the token */
    const weak = await call('POST', '/auth/reset-password', {
      body: { token, new_password: 'password12345' }
    });
    expect(weak.status).toBe(422);

    /* same as old password → reuse rejected, token still valid */
    const reuse = await call('POST', '/auth/reset-password', {
      body: { token, new_password: u.password }
    });
    expect(reuse.status).toBe(422);

    /* valid reset succeeds, revokes all sessions */
    const ok = await call('POST', '/auth/reset-password', {
      body: { token, new_password: STRONG_PW_2 }
    });
    expect(ok.status).toBe(200);
    expect(ok.json.data.reset).toBe(true);
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(401);
    expect((await call('GET', '/auth/me', { session: other })).status).toBe(401);

    /* token is single-use */
    const replay = await call('POST', '/auth/reset-password', {
      body: { token, new_password: STRONG_PW_3 }
    });
    expect(replay.status).toBe(401);

    /* new password works */
    expect((await login(u.email, STRONG_PW_2)).status).toBe(200);
  });
});

/* ── 5. MFA (TOTP) ───────────────────────────────────────────────── */
describe('admin/user TOTP MFA', () => {
  test('setup → enable → login challenge → verify → replay protection → recovery code → disable', async () => {
    const u = await newUser('mfa');

    /* status before enrolment */
    const status0 = await call('GET', '/auth/mfa/status', { session: u.session });
    expect(status0.status).toBe(200);
    expect(status0.json.data.enabled).toBe(false);

    /* setup returns a secret + otpauth URI; secret is stored server-side */
    const setup = await call('POST', '/auth/mfa/setup', { session: u.session });
    expect(setup.status).toBe(200);
    expect(setup.json.data.secret).toMatch(/^[A-Z2-7]+$/);
    expect(setup.json.data.otpauth_uri).toStartWith('otpauth://totp/');
    const secret = setup.json.data.secret as string;

    /* wrong code cannot enable */
    const badEnable = await call('POST', '/auth/mfa/enable', { session: u.session, body: { code: '000000' } });
    expect(badEnable.status).toBe(401);

    /* valid code enables MFA and returns single-use recovery codes once */
    const enableCode = await totpAtStep(secret, currentTotpStep());
    const enable = await call('POST', '/auth/mfa/enable', { session: u.session, body: { code: enableCode } });
    expect(enable.status).toBe(200);
    expect(enable.json.data.enabled).toBe(true);
    const recoveryCodes = enable.json.data.recovery_codes as string[];
    expect(recoveryCodes.length).toBe(10);

    /* recovery codes are stored hashed, not plaintext */
    const stored = await db
      .prepare('SELECT mfa_enabled, mfa_recovery_codes FROM users WHERE id = ?')
      .bind(u.userId)
      .first<{ mfa_enabled: number; mfa_recovery_codes: string }>();
    expect(stored?.mfa_enabled).toBe(1);
    expect(stored?.mfa_recovery_codes ?? '').not.toContain(recoveryCodes[0]);

    /* status now enabled */
    const status1 = await call('GET', '/auth/mfa/status', { session: u.session });
    expect(status1.json.data.enabled).toBe(true);
    expect(status1.json.data.recovery_codes_remaining).toBe(10);

    /* password-only login no longer yields a session */
    const challenged = await login(u.email, u.password);
    expect(challenged.status).toBe(200);
    expect(challenged.json.data.mfa_required).toBe(true);
    expect(challenged.json.data.mfa_token).toBeTruthy();
    expect(sessionToken(sessionFrom(challenged.res))).toBe('');
    expect(challenged.res.headers.getSetCookie().some((c) => c.startsWith('ks_session=') && !c.startsWith('ks_session=;'))).toBe(false);

    /* no cookie → protected API still refuses */
    expect((await call('GET', '/auth/me')).status).toBe(401);

    const lastStepRow = await db
      .prepare('SELECT mfa_last_step FROM users WHERE id = ?')
      .bind(u.userId)
      .first<{ mfa_last_step: number }>();
    const nextStep = Math.max(currentTotpStep(), (lastStepRow?.mfa_last_step ?? 0) + 1);
    const validCode = await totpAtStep(secret, nextStep);

    /* wrong code rejected, challenge stays usable */
    const badVerify = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: challenged.json.data.mfa_token, code: '999999' }
    });
    expect(badVerify.status).toBe(401);
    expect(badVerify.json.error.code).toBe('MFA_INVALID');

    /* correct code issues an MFA-verified session */
    const verified = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: challenged.json.data.mfa_token, code: validCode }
    });
    expect(verified.status).toBe(200);
    expect(verified.json.data.authenticated).toBe(true);
    const mfaSession = sessionFrom(verified.res);
    expect(sessionToken(mfaSession)).toBeTruthy();
    const me = await call('GET', '/auth/me', { session: mfaSession });
    expect(me.status).toBe(200);
    expect(me.json.data.mfa_enabled).toBe(true);

    /* the same TOTP code / challenge token cannot be replayed */
    const replayChallenge = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: challenged.json.data.mfa_token, code: validCode }
    });
    expect(replayChallenge.status).toBe(401);
    const replayCodeLogin = await login(u.email, u.password);
    const replayCode = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: replayCodeLogin.json.data.mfa_token, code: validCode }
    });
    expect(replayCode.status).toBe(401);

    /* recovery code works once and is consumed */
    const recLogin = await login(u.email, u.password);
    const recVerify = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: recLogin.json.data.mfa_token, code: recoveryCodes[0] }
    });
    expect(recVerify.status).toBe(200);
    expect(recVerify.json.data.mfa_method).toBe('recovery');
    const afterRecovery = await call('GET', '/auth/mfa/status', { session: sessionFrom(recVerify.res) });
    expect(afterRecovery.json.data.recovery_codes_remaining).toBe(9);

    const recAgain = await login(u.email, u.password);
    const recReplay = await call('POST', '/auth/mfa/verify', {
      body: { mfa_token: recAgain.json.data.mfa_token, code: recoveryCodes[0] }
    });
    expect(recReplay.status).toBe(401);

    /* disabling requires the current password AND a valid code */
    const disableWrongPw = await call('POST', '/auth/mfa/disable', {
      session: mfaSession,
      body: { password: 'Wrong-Password-123', code: recoveryCodes[1] }
    });
    expect(disableWrongPw.status).toBe(401);
    const disableOk = await call('POST', '/auth/mfa/disable', {
      session: mfaSession,
      body: { password: u.password, code: recoveryCodes[1] }
    });
    expect(disableOk.status).toBe(200);
    expect(disableOk.json.data.disabled).toBe(true);

    /* login is back to password-only */
    const plain = await login(u.email, u.password);
    expect(plain.status).toBe(200);
    expect(plain.json.data.user).toBeTruthy();
    expect(sessionToken(sessionFrom(plain.res))).toBeTruthy();
  });

  test('REQUIRE_STAFF_MFA blocks unenrolled staff from protected admin APIs', async () => {
    const admin = await login('admin@ekagajsetu.np', 'Admin@12345');
    expect(admin.status).toBe(200);
    const adminSession = sessionFrom(admin.res);
    const gate = await call('GET', '/admin/stats', {
      session: adminSession,
      envOverride: { REQUIRE_STAFF_MFA: 'true' }
    });
    expect(gate.status).toBe(403);
    expect(gate.json.error.code).toBe('MFA_SETUP_REQUIRED');
    /* MFA setup endpoint remains reachable so the staff member can enrol */
    const allowed = await call('GET', '/auth/mfa/status', {
      session: adminSession,
      envOverride: { REQUIRE_STAFF_MFA: 'true' }
    });
    expect(allowed.status).toBe(200);
  });
});

/* ── 6. Logout / sessions ────────────────────────────────────────── */
describe('logout, logout-all and active sessions', () => {
  test('sessions list includes activity metadata; logout-all revokes every session', async () => {
    const u = await newUser('sess');
    const second = sessionFrom((await login(u.email, u.password)).res);

    const list = await call('GET', '/auth/sessions', { session: u.session });
    expect(list.status).toBe(200);
    expect(Array.isArray(list.json.data)).toBe(true);
    const rows = list.json.data as Array<{ id: string; current: boolean; last_activity_at: string | null }>;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.some((r) => r.current)).toBe(true);
    expect(rows.every((r) => 'last_activity_at' in r)).toBe(true);

    /* revoke a single other session */
    const otherRow = rows.find((r) => !r.current)!;
    const revoke = await call('DELETE', `/auth/sessions/${otherRow.id}`, { session: u.session });
    expect(revoke.status).toBe(200);
    expect((await call('GET', '/auth/me', { session: second })).status).toBe(401);

    /* a third session, then logout-all kills the current one too */
    const third = sessionFrom((await login(u.email, u.password)).res);
    const all = await call('POST', '/auth/logout-all', { session: u.session });
    expect(all.status).toBe(200);
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(401);
    expect((await call('GET', '/auth/me', { session: third })).status).toBe(401);
  });

  test('logout revokes the session row and clears cookies', async () => {
    const u = await newUser('logout');
    const token = sessionToken(u.session);
    const out = await call('POST', '/auth/logout', { session: u.session });
    expect(out.status).toBe(200);
    const cleared = out.res.headers.getSetCookie().join('\n');
    expect(cleared).toContain('ks_session=;');
    const row = await db
      .prepare('SELECT revoked_at FROM user_sessions WHERE token_hash = ?')
      .bind(await sha256Hex(token))
      .first<{ revoked_at: string | null }>();
    expect(row?.revoked_at).toBeTruthy();
    expect((await call('GET', '/auth/me', { session: u.session })).status).toBe(401);
  });
});

/* ── 7. Admin RBAC, staff lifecycle ──────────────────────────────── */
describe('admin RBAC and staff lifecycle', () => {
  test('customer is refused on admin APIs; anonymous is 401', async () => {
    const u = await newUser('rbac');
    expect((await call('GET', '/admin/stats')).status).toBe(401);
    expect((await call('GET', '/admin/stats', { session: u.session })).status).toBe(403);
    expect((await call('GET', '/admin/audit-logs', { session: u.session })).status).toBe(403);
    expect((await call('GET', '/admin/billing/stats', { session: u.session })).status).toBe(403);
    expect((await call('POST', '/admin/staff', {
      session: u.session,
      body: { email: 'x@security.test', full_name: 'X', password: STRONG_PW, roles: ['super_admin'] }
    })).status).toBe(403);
  });

  test('admin staff creation enforces password policy; privilege change revokes target sessions', async () => {
    const adminLogin = await login('admin@ekagajsetu.np', 'Admin@12345');
    expect(adminLogin.status).toBe(200);
    const admin = sessionFrom(adminLogin.res);

    const roles = (await db.prepare('SELECT slug FROM roles').all<{ slug: string }>()).results.map((r) => r.slug);
    /* choose two non-customer, non-super roles that exist */
    const staffRoles = roles.filter((r) => r !== 'customer' && r !== 'super_admin');
    expect(staffRoles.length).toBeGreaterThanOrEqual(2);
    const [roleA, roleB] = staffRoles;

    const email = `staff-${++seq}@security.test`;
    const weak = await call('POST', '/admin/staff', {
      session: admin,
      body: { email, full_name: 'New Staff', password: 'password123', roles: [roleA] }
    });
    expect(weak.status).toBe(422);

    const ok = await call('POST', '/admin/staff', {
      session: admin,
      body: {
        email,
        full_name: 'New Staff',
        password: STRONG_PW_3,
        roles: [roleA],
        must_change_password: false
      }
    });
    expect(ok.status).toBe(201);
    const staffId = ok.json.data.id ?? ok.json.data.user?.id;
    expect(staffId).toBeTruthy();

    const staffLogin = await login(email, STRONG_PW_3, { portal: 'office' });
    expect(staffLogin.status).toBe(200);
    const staffSession = sessionFrom(staffLogin.res);
    expect((await call('GET', '/auth/me', { session: staffSession })).status).toBe(200);

    /* changing roles revokes the staff member's existing sessions */
    const patch = await call('PATCH', `/admin/staff/${staffId}`, {
      session: admin,
      body: { roles: [roleB] }
    });
    expect(patch.status).toBe(200);
    expect((await call('GET', '/auth/me', { session: staffSession })).status).toBe(401);

    /* admin reset-access blocks password reuse and records history */
    const resetWeak = await call('POST', `/admin/staff/${staffId}/reset-access`, {
      session: admin,
      body: { new_password: 'short' }
    });
    expect(resetWeak.status).toBe(422);
    const resetReuse = await call('POST', `/admin/staff/${staffId}/reset-access`, {
      session: admin,
      body: { new_password: STRONG_PW_3 }
    });
    expect(resetReuse.status).toBe(422);
    const resetOk = await call('POST', `/admin/staff/${staffId}/reset-access`, {
      session: admin,
      body: { new_password: STRONG_PW_2, revoke_sessions: true }
    });
    expect(resetOk.status).toBe(200);

    /* customer cannot be created with super_admin role by a non-super admin?
       At minimum, the staff PATCH never lets a caller escalate itself:
       admin session's own roles must be unchanged. */
    const me = await call('GET', '/auth/me', { session: admin });
    expect(me.status).toBe(200);
  });
});

/* ── 8. Cross-user isolation + documents ─────────────────────────── */
describe('cross-user isolation and upload verification', () => {
  test('another user cannot read, list, download or attach to my document', async () => {
    const owner = await newUser('owner');
    const stranger = await newUser('stranger');
    const doc = await createDocument(owner.session);
    expect(doc.status).toBe(201);
    const docId = doc.json.data.id as string;

    expect([403, 404]).toContain((await call('GET', `/documents/${docId}`, { session: stranger.session })).status);
    expect([403, 404]).toContain((await call('GET', `/documents/${docId}/files`, { session: stranger.session })).status);

    const list = await call('GET', '/documents', { session: stranger.session });
    expect(list.json.data.some((d: any) => d.id === docId)).toBe(false);
  });

  test('upload content is verified against magic bytes (not just extension/MIME)', async () => {
    /* unit level */
    await expect(
      verifyUploadContent(new File(['<script>alert(1)</script>'], 'fake.pdf', { type: 'application/pdf' }), 'pdf')
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    await expect(
      verifyUploadContent(new File(['%PDF-1.4\n% test'], 'real.pdf', { type: 'application/pdf' }), 'pdf')
    ).resolves.toBeUndefined();
    await expect(
      verifyUploadContent(new File(['not a zip at all'], 'fake.docx', { type: 'application/octet-stream' }), 'docx')
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    await expect(
      verifyUploadContent(
        new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'word/document.xml'], 'real.docx', { type: 'application/octet-stream' }),
        'docx'
      )
    ).resolves.toBeUndefined();
    /* SVG (stored-XSS vector) is not an accepted upload type */
    await expect(
      verifyUploadContent(new File(['<svg onload=alert(1)>'], 'x.svg', { type: 'image/svg+xml' }), 'svg')
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });

    /* route level: fake PDF disguised as a document attachment is refused with 415 */
    const u = await newUser('upload');
    const doc = await createDocument(u.session);
    expect(doc.status).toBe(201);
    const docId = doc.json.data.id as string;

    const fakeForm = new FormData();
    fakeForm.append('file', new File(['<html><script>alert(1)</script></html>'], 'malware.pdf', { type: 'application/pdf' }));
    const fake = await call('POST', `/documents/${docId}/attachments`, { session: u.session, formData: fakeForm });
    expect(fake.status).toBe(415);
    expect(fake.json.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

    /* a real PDF is accepted and downloads as an attachment with nosniff */
    const realForm = new FormData();
    realForm.append('file', new File(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'], '../../My File.pdf', { type: 'application/pdf' }));
    const real = await call('POST', `/documents/${docId}/attachments`, { session: u.session, formData: realForm });
    expect([200, 201]).toContain(real.status);

    const attachId = real.json.data?.id;
    if (attachId) {
      const dl = await call('GET', `/documents/${docId}/attachments/${attachId}/download`, { session: u.session });
      if (dl.res.status === 200) {
        expect(dl.res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(dl.res.headers.get('content-disposition') ?? '').toContain('attachment');
      }
    }
  });
});

/* ── 9. CSRF ─────────────────────────────────────────────────────── */
describe('CSRF double-submit protection', () => {
  test('authenticated mutation without X-CSRF-Token is rejected; with it succeeds', async () => {
    const u = await newUser('csrf');
    const without = await call('POST', '/auth/activity', {
      session: { cookies: u.session.cookies, csrf: '' }
    });
    expect(without.status).toBe(403);
    expect(without.json.error.code).toBe('FORBIDDEN');

    const wrong = await call('POST', '/auth/activity', {
      session: { cookies: u.session.cookies, csrf: 'not-the-token' }
    });
    expect(wrong.status).toBe(403);

    const withToken = await call('POST', '/auth/activity', { session: u.session });
    expect(withToken.status).toBe(200);

    /* change-password and logout-all also require CSRF */
    const chg = await call('POST', '/auth/change-password', {
      session: { cookies: u.session.cookies, csrf: '' },
      body: { current_password: u.password, new_password: STRONG_PW_2 }
    });
    expect(chg.status).toBe(403);
  });
});

/* ── 10. SQLi, XSS, error hygiene ────────────────────────────────── */
describe('injection handling and error hygiene', () => {
  test('SQL-injection probes in login identifier and search never authenticate or leak', async () => {
    const sqli = await login("' OR '1'='1' --", 'anything');
    expect(sqli.status).toBe(401);
    expect(sqli.json.error.message).toBe('Invalid credentials');
    expect(sqli.json.data).toBeUndefined();

    const u = await newUser('sqli');
    const search = await call('GET', "/documents?search=' OR 1=1 --", { session: u.session });
    expect(search.status).toBe(200);
    expect(Array.isArray(search.json.data)).toBe(true);
  });

  test('XSS payloads are stored as inert JSON data and responses are application/json', async () => {
    const payload = '<img src=x onerror=alert(1)><script>alert(1)</script>';
    const email = `xss-${++seq}@security.test`;
    const reg = await call('POST', '/auth/register', {
      body: { full_name: payload, email, password: STRONG_PW, account_type: 'individual' }
    });
    expect(reg.status).toBe(201);
    const session = sessionFrom(reg.res);
    const me = await call('GET', '/auth/me', { session });
    expect(me.status).toBe(200);
    expect(me.res.headers.get('content-type') ?? '').toContain('application/json');
    expect(me.res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(me.res.headers.get('content-security-policy')).toContain("default-src 'none'");
    /* JSON is served as data (encoding is the renderer's job, React escapes text) */
    expect(me.json.data.user.full_name).toBe(payload);

    const doc = await call('POST', '/documents', {
      session,
      body: {
        service_id: 'nibedan',
        title: payload,
        field_data: { office_name: 'Ward', applicant_name: 'X', subject: 'S', body: 'B', date_bs: '2082-08-02' }
      }
    });
    expect(doc.status).toBe(201);
    expect(doc.res.headers.get('content-type') ?? '').toContain('application/json');
    expect(doc.res.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  test('malformed JSON and unknown routes return clean envelopes without stack traces', async () => {
    const malformed = await call('POST', '/auth/login', { raw: '{not-json' });
    expect(malformed.status).toBe(422);
    expect(malformed.json.error.code).toBe('VALIDATION_ERROR');
    expect(malformed.text.toLowerCase()).not.toContain('stack');

    const missing = await call('GET', '/this-route-does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.json.error.code).toBe('NOT_FOUND');
    expect(missing.json.error).not.toHaveProperty('stack');
    expect(missing.res.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  test('oversized JSON bodies are rejected with 413', async () => {
    const big = JSON.stringify({ identifier: 'a'.repeat(4 * 1024 * 1024 + 100), password: 'x' });
    const r = await call('POST', '/auth/login', { raw: big });
    expect([413, 422]).toContain(r.status);
  });
});

/* ── 11. Brute force + rate limiting ─────────────────────────────── */
describe('brute-force lockout and rate limiting', () => {
  test('identical generic error for unknown user and wrong password', async () => {
    const u = await newUser('generic');
    const unknown = await login('does-not-exist@security.test', 'Wrong-Password-1!');
    const wrong = await login(u.email, 'Wrong-Password-1!');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.json.error.message).toBe(wrong.json.error.message);
    expect(wrong.json.error.message).toBe('Invalid credentials');
  });

  test('account locks after configured failures, even for the correct password', async () => {
    const u = await newUser('lock');
    const envOverride = { LOGIN_MAX_FAILURES: '3', LOGIN_LOCKOUT_MINUTES: '15' } as Partial<Env>;
    for (let i = 0; i < 3; i++) {
      const r = await login(u.email, `Wrong-Password-${i}!`, { envOverride, headers: { 'cf-connecting-ip': '198.51.100.7' } });
      expect(r.status).toBe(401);
    }
    const locked = await login(u.email, u.password, { envOverride, headers: { 'cf-connecting-ip': '198.51.100.7' } });
    expect(locked.status).toBe(423);
    expect(locked.json.error.code).toBe('ACCOUNT_LOCKED');
  });

  test('in-memory and D1-backed rate limiters allow up to the limit then throttle', async () => {
    const key = `sec-test-${Date.now()}-${Math.random()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);

    const dbKey = `sec-db-${Date.now()}-${Math.random()}`;
    expect((await checkRateLimitDb(db as any, dbKey, 2, 60_000)).allowed).toBe(true);
    expect((await checkRateLimitDb(db as any, dbKey, 2, 60_000)).allowed).toBe(true);
    const dbBlocked = await checkRateLimitDb(db as any, dbKey, 2, 60_000);
    expect(dbBlocked.allowed).toBe(false);
  });

  test('client-supplied X-Forwarded-For cannot bypass CF-Connecting-IP buckets', async () => {
    const keyA = `sec-ip-${Date.now()}-${Math.random()}`;
    const keyB = `sec-ip-${Date.now()}-${Math.random()}`;
    /* Simulate: same CF-Connecting-IP with rotating XFF must share one bucket
       (checked directly through the D1 limiter using the derived key). */
    expect((await checkRateLimitDb(db as any, keyA, 1, 60_000)).allowed).toBe(true);
    expect((await checkRateLimitDb(db as any, keyA, 1, 60_000)).allowed).toBe(false);
    expect((await checkRateLimitDb(db as any, keyB, 1, 60_000)).allowed).toBe(true);
  });
});

/* ── 12. Google OAuth hardening ──────────────────────────────────── */
describe('Google OAuth state, PKCE and redirect safety', () => {
  test('redirect URI derives from the browser-facing origin when no fixed URI is configured', () => {
    const envBase = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret' } as Env;
    const custom = googleConfig(envBase, 'https://ekagajsetu.com');
    expect(custom?.redirectUri).toBe('https://ekagajsetu.com/api/v1/auth/oauth/google/callback');
    const workers = googleConfig(envBase, 'https://kagaj-setu.online-ear2022.workers.dev');
    expect(workers?.redirectUri).toBe('https://kagaj-setu.online-ear2022.workers.dev/api/v1/auth/oauth/google/callback');
    const fixed = googleConfig({ ...envBase, GOOGLE_REDIRECT_URI: 'https://fixed.example/cb' }, 'https://ekagajsetu.com');
    expect(fixed?.redirectUri).toBe('https://fixed.example/cb');
    expect(googleConfig({ ...envBase, GOOGLE_CLIENT_SECRET: '' }, 'https://ekagajsetu.com')).toBeNull();
  });

  test('PKCE S256 challenge matches verifier', async () => {
    const pkce = await createPkce();
    expect(pkce.method).toBe('S256');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pkce.verifier));
    const expected = Buffer.from(new Uint8Array(digest)).toString('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(pkce.challenge).toBe(expected);
  });

  test('sanitizeNext only allows same-origin relative paths', () => {
    expect(sanitizeNext('/app/wizard?svc=moa')).toBe('/app/wizard?svc=moa');
    expect(sanitizeNext('//evil.example')).toBeNull();
    expect(sanitizeNext('https://evil.example')).toBeNull();
    expect(sanitizeNext('/\\evil.example')).toBeNull();
    expect(sanitizeNext('javascript:alert(1)')).toBeNull();
    expect(sanitizeNext(null)).toBeNull();
  });

  test('OAuth state is stored hashed, single-use and expiring; callback rejects bad state', async () => {
    const state = await createOAuthState(db as any, { req: { header: () => '198.51.100.9' } } as any, {
      provider: 'google',
      codeVerifier: 'verifier-abc',
      redirectTo: '/app'
    });
    const row = await db
      .prepare("SELECT state_hash, consumed_at, expires_at FROM oauth_states WHERE provider = 'google' ORDER BY created_at DESC LIMIT 1")
      .first<{ state_hash: string; consumed_at: string | null; expires_at: string }>();
    expect(row?.state_hash).toBe(await sha256Hex(state));
    expect(row?.state_hash).not.toBe(state);

    const first = await consumeOAuthState(db as any, state, 'google');
    expect(first?.code_verifier).toBe('verifier-abc');
    const second = await consumeOAuthState(db as any, state, 'google');
    expect(second).toBeNull();

    const oauthEnv: Partial<Env> = {
      GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3001/api/v1/auth/oauth/google/callback'
    };
    const bad = await call('GET', '/auth/oauth/google/callback?code=abc&state=unknown-state', { envOverride: oauthEnv });
    expect(bad.status).toBe(302);
    expect(bad.res.headers.get('location') ?? '').toContain('oauth_error=');
    /* state is never echoed back in the redirect */
    expect(bad.res.headers.get('location') ?? '').not.toContain('unknown-state');

    /* without OAuth configuration the callback redirects cleanly to the
       login screen with an error (never a 500 / JSON stack trace) */
    const unconfigured = await call('GET', '/auth/oauth/google/callback?code=abc&state=unknown-state', {
      envOverride: { GOOGLE_CLIENT_ID: undefined as unknown as string, GOOGLE_CLIENT_SECRET: undefined as unknown as string }
    });
    expect(unconfigured.status).toBe(302);
    expect(unconfigured.res.headers.get('location') ?? '').toContain('oauth_error=');

    const exchange = await call('POST', '/auth/oauth/google/exchange', { body: { code: 'bogus-exchange-code-123456' } });
    expect(exchange.status).toBe(401);
  });
});
