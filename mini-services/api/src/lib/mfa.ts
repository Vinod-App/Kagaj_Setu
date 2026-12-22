/* ── Login MFA challenge helpers (TOTP / recovery codes) ───────── */

import type { D1Database } from '../types';
import { AppError } from './errors';
import { uuid } from './ids';
import { randomToken, sha256Hex, timingSafeEqualStrings } from './crypto';
import {
  consumeRecoveryCode,
  currentTotpStep,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotp
} from './totp';

export const MFA_CHALLENGE_TTL_SECONDS = 300;
export const MFA_MAX_CODE_ATTEMPTS = 5;

export interface MfaChallengeRow {
  id: string;
  user_id: string;
  portal: string | null;
  expires_at: string;
  consumed_at: string | null;
  attempts: number;
}

export async function createMfaChallenge(
  db: D1Database,
  userId: string,
  portal: string | null
): Promise<{ token: string; expiresIn: number }> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  await db
    .prepare(
      `INSERT INTO mfa_challenges (id, user_id, token_hash, portal, expires_at, attempts, created_at)
       VALUES (?,?,?,?,?,0,?)`
    )
    .bind(
      uuid(),
      userId,
      tokenHash,
      portal,
      new Date(now.getTime() + MFA_CHALLENGE_TTL_SECONDS * 1000).toISOString(),
      now.toISOString()
    )
    .run();
  return { token, expiresIn: MFA_CHALLENGE_TTL_SECONDS };
}

export async function findMfaChallenge(
  db: D1Database,
  token: string
): Promise<MfaChallengeRow | null> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT id, user_id, portal, expires_at, consumed_at, attempts
         FROM mfa_challenges
        WHERE token_hash = ?`
    )
    .bind(tokenHash)
    .first<MfaChallengeRow>();
  if (!row) return null;
  if (row.consumed_at) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  return row;
}

export interface MfaUserRow {
  id: string;
  email: string | null;
  full_name: string;
  status: string;
  account_type: string;
  must_change_password: number;
  mfa_enabled: number;
  mfa_secret: string | null;
  mfa_recovery_codes: string | null;
  mfa_last_step: number | null;
}

export interface MfaVerifyOutcome {
  ok: boolean;
  method?: 'totp' | 'recovery';
  newLastStep?: number;
  newRecoveryCodes?: string;
}

/** Verify a TOTP code or a single-use recovery code against the user row. */
export async function verifyMfaCode(user: MfaUserRow, rawCode: string): Promise<MfaVerifyOutcome> {
  const code = String(rawCode ?? '').trim();
  if (!code) return { ok: false };

  // 6-digit TOTP
  if (/^\d{6}$/.test(code.replace(/\s+/g, '')) && user.mfa_secret) {
    const step = await verifyTotp(user.mfa_secret, code, {
      nowMs: Date.now(),
      lastUsedStep: user.mfa_last_step
    });
    if (step !== null) {
      return { ok: true, method: 'totp', newLastStep: Math.max(step, currentTotpStep()) };
    }
  }

  // Recovery code (XXXX-XXXX-XXXX); single-use, hashed at rest.
  if (user.mfa_recovery_codes) {
    const res = await consumeRecoveryCode(user.mfa_recovery_codes, code);
    if (res.matched) {
      return { ok: true, method: 'recovery', newRecoveryCodes: res.remainingJson };
    }
  }

  return { ok: false };
}

export async function markMfaChallengeConsumed(db: D1Database, id: string): Promise<void> {
  await db
    .prepare('UPDATE mfa_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL')
    .bind(new Date().toISOString(), id)
    .run();
}

export async function incrementMfaChallengeAttempts(db: D1Database, id: string): Promise<void> {
  await db.prepare('UPDATE mfa_challenges SET attempts = attempts + 1 WHERE id = ?').bind(id).run();
}

export function assertMfaChallengeUsable(challenge: MfaChallengeRow): void {
  if (challenge.attempts >= MFA_MAX_CODE_ATTEMPTS) {
    throw new AppError('MFA_INVALID', 'Too many invalid verification codes — please sign in again');
  }
}

/** Generate recovery codes and return both plaintext (once) and hashed JSON. */
export async function issueRecoveryCodes(): Promise<{ plain: string[]; hashedJson: string }> {
  const plain = generateRecoveryCodes(10);
  const hashed = await Promise.all(plain.map((c) => hashRecoveryCode(c)));
  return { plain, hashedJson: JSON.stringify(hashed) };
}

export function timingSafeRecoveryHashMatch(a: string, b: string): boolean {
  return timingSafeEqualStrings(a, b);
}
