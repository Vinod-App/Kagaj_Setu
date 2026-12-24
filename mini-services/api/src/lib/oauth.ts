/* Google OAuth 2.0 (Authorization Code + PKCE) helpers.
   Web Crypto only (Workers/Bun compatible). */

import type { Context } from 'hono';
import type { AppEnv, D1Database, Env } from '../types';
import { AppError } from './errors';
import { randomToken, sha256Hex, timingSafeEqualStrings } from './crypto';
import { uuid } from './ids';
import { clientIp } from './ratelimit';

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function googleConfig(env: Pick<Env, 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET' | 'GOOGLE_REDIRECT_URI' | 'PUBLIC_BASE_URL' | 'APP_BASE_URL' | 'FRONTEND_URL' | 'CORS_ORIGINS'>, requestOrigin?: string): GoogleConfig | null {
  const clientId = (env.GOOGLE_CLIENT_ID ?? '').trim();
  const clientSecret = (env.GOOGLE_CLIENT_SECRET ?? '').trim();
  /* The API is reached same-origin through the web Worker (service
     binding), so the request origin is the origin the browser is on
     (e.g. https://ekagajsetu.com or the workers.dev host). When no
     fixed redirect URI is configured we derive the callback from that
     origin — both origins must be registered as authorised redirect
     URIs on the Google OAuth client. A fixed GOOGLE_REDIRECT_URI still
     takes precedence (used by local dev and tests). Configured bases
     are honoured only when allowlisted (CORS_ORIGINS or the request
     origin) — never derived from Origin/Referer headers, which on the
     callback belong to Google's pages. */
  const origin = (requestOrigin ?? '').trim().replace(/\/$/, '');
  const allowed = new Set<string>(origin ? [origin] : []);
  for (const part of (env.CORS_ORIGINS ?? '').split(',')) {
    const o = part.trim().replace(/\/$/, '');
    if (/^https?:\/\//i.test(o)) allowed.add(o);
  }
  const envBase = (env.PUBLIC_BASE_URL ?? env.APP_BASE_URL ?? env.FRONTEND_URL ?? '').trim().replace(/\/$/, '');
  const base = envBase && allowed.has(envBase) ? envBase : origin;
  const redirectUri = (env.GOOGLE_REDIRECT_URI ?? '').trim() || (base ? `${base}/api/v1/auth/oauth/google/callback` : '');
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

function b64url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createPkce(): Promise<{ verifier: string; challenge: string; method: 'S256' }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)), method: 'S256' };
}

export function sanitizeNext(next: string | null | undefined): string | null {
  if (!next) return null;
  const v = next.trim();
  if (!v.startsWith('/') || v.startsWith('//')) return null;
  if (v.includes('://') || v.includes('\\')) return null;
  return v.slice(0, 500);
}

export async function createOAuthState(
  db: D1Database,
  c: Context<AppEnv>,
  opts: { provider: 'google'; codeVerifier: string; redirectTo: string | null }
): Promise<string> {
  const state = randomToken();
  const stateHash = await sha256Hex(state);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();
  await db
    .prepare(
      `INSERT INTO oauth_states (id, state_hash, provider, code_verifier, redirect_to, expires_at, created_ip, created_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .bind(uuid(), stateHash, opts.provider, opts.codeVerifier, opts.redirectTo, expiresAt, clientIp(c), now.toISOString())
    .run();
  return state;
}

export async function consumeOAuthState(
  db: D1Database,
  state: string,
  provider: 'google'
): Promise<{ code_verifier: string | null; redirect_to: string | null } | null> {
  const stateHash = await sha256Hex(state);
  const now = new Date().toISOString();
  const row = await db
    .prepare(
      `SELECT id, code_verifier, redirect_to, expires_at, consumed_at FROM oauth_states
        WHERE state_hash = ? AND provider = ?`
    )
    .bind(stateHash, provider)
    .first<{ id: string; code_verifier: string | null; redirect_to: string | null; expires_at: string; consumed_at: string | null }>();
  if (!row) return null;
  if (row.consumed_at || Date.parse(row.expires_at) <= Date.now()) return null;
  await db.prepare('UPDATE oauth_states SET consumed_at = ? WHERE id = ?').bind(now, row.id).run();
  return { code_verifier: row.code_verifier, redirect_to: row.redirect_to };
}

/* One-time session-exchange code: the OAuth callback runs on the API
   host, so its host-only session cookie would not reach the frontend
   host. Instead the callback redirects to the frontend with this
   short-lived code (stored hashed, provider='google_exchange',
   redirect_to=user_id) and the frontend exchanges it same-origin
   (POST /auth/oauth/google/exchange) for a session cookie set on the
   frontend host. Single-use, 2-minute expiry. */
export async function createExchangeCode(
  db: D1Database,
  c: Context<AppEnv>,
  userId: string
): Promise<string> {
  const code = randomToken();
  const codeHash = await sha256Hex(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 2 * 60_000).toISOString();
  await db
    .prepare(
      `INSERT INTO oauth_states (id, state_hash, provider, code_verifier, redirect_to, expires_at, created_ip, created_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .bind(uuid(), codeHash, 'google_exchange', null, userId, expiresAt, clientIp(c), now.toISOString())
    .run();
  return code;
}

export async function consumeExchangeCode(db: D1Database, code: string): Promise<string | null> {
  const codeHash = await sha256Hex(code);
  const row = await db
    .prepare(
      `SELECT id, redirect_to, expires_at, consumed_at FROM oauth_states
        WHERE state_hash = ? AND provider = 'google_exchange'`
    )
    .bind(codeHash)
    .first<{ id: string; redirect_to: string | null; expires_at: string; consumed_at: string | null }>();
  if (!row || !row.redirect_to) return null;
  if (row.consumed_at || Date.parse(row.expires_at) <= Date.now()) return null;
  await db.prepare('UPDATE oauth_states SET consumed_at = ? WHERE id = ?').bind(new Date().toISOString(), row.id).run();
  return row.redirect_to;
}

export interface GoogleProfile {
  sub: string;
  email: string | null;
  email_verified: boolean;
  name: string | null;
  picture: string | null;
}

export async function exchangeGoogleCode(cfg: GoogleConfig, code: string, codeVerifier: string): Promise<GoogleProfile> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    }),
  });
  const tokenJson = await tokenRes.json().catch(() => ({})) as Record<string, unknown>;
  if (!tokenRes.ok) {
    const msg = typeof tokenJson.error_description === 'string' ? tokenJson.error_description : typeof tokenJson.error === 'string' ? tokenJson.error : 'token exchange failed';
    throw new AppError('UNAUTHORIZED', `Google sign-in failed: ${msg}`);
  }
  const accessToken = typeof tokenJson.access_token === 'string' ? tokenJson.access_token : '';
  if (!accessToken) throw new AppError('UNAUTHORIZED', 'Google sign-in failed: missing access token');

  // Prefer userinfo endpoint; also tolerate id_token-less flow.
  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const profile = await profileRes.json().catch(() => ({})) as Record<string, unknown>;
  if (!profileRes.ok) {
    throw new AppError('UNAUTHORIZED', 'Google sign-in failed: could not read profile');
  }
  const sub = typeof profile.sub === 'string' ? profile.sub : '';
  if (!sub) throw new AppError('UNAUTHORIZED', 'Google sign-in failed: missing account id');
  const email = typeof profile.email === 'string' ? profile.email.toLowerCase() : null;
  const emailVerified = profile.email_verified === true || profile.email_verified === 'true';
  const name = typeof profile.name === 'string' ? profile.name : null;
  const picture = typeof profile.picture === 'string' ? profile.picture : null;
  return { sub, email, email_verified: emailVerified, name, picture };
}

export function googleAuthUrl(cfg: GoogleConfig, state: string, challenge: string): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', cfg.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('access_type', 'online');
  url.searchParams.set('include_granted_scopes', 'true');
  return url.toString();
}

export function assertConfigured(cfg: GoogleConfig | null): GoogleConfig {
  if (!cfg) {
    throw new AppError('CONFLICT', 'Google sign-in is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.');
  }
  return cfg;
}
