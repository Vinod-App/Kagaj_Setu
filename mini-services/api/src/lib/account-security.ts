/* ── Account security helpers: password policy + reuse history ─────
   Shared across registration, password reset, password change,
   bootstrap and admin-created/reset staff accounts.

   • Policy checks live in password-policy.ts (pure, shared with UI).
   • Reuse prevention: the last N hashes (password_history) plus the
     current hash are verified against the candidate — never plaintext.
   • Hashes are stored with the current PBKDF2 work factor.
   ─────────────────────────────────────────────────────────────────── */

import type { D1Database } from '../types';
import { AppError } from './errors';
import { uuid } from './ids';
import { validatePassword, type PasswordContext } from './password-policy';

export const PASSWORD_HISTORY_LIMIT = 5;
export const PASSWORD_HISTORY_RETAIN = 10;

export function assertPasswordPolicy(password: string, ctx: PasswordContext = {}): void {
  const result = validatePassword(password, ctx);
  if (!result.valid) {
    throw new AppError(
      'VALIDATION_ERROR',
      result.errors[0] ?? 'Password does not meet the security policy',
      {
        details: result.errors.map((message) => ({
          path: 'password',
          message,
          code: 'password_policy'
        }))
      }
    );
  }
}

export async function recentPasswordHashes(
  db: D1Database,
  userId: string,
  limit = PASSWORD_HISTORY_LIMIT
): Promise<string[]> {
  try {
    const rows = await db
      .prepare(
        `SELECT password_hash FROM password_history
          WHERE user_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT ?`
      )
      .bind(userId, limit)
      .all<{ password_hash: string }>();
    return rows.results.map((r) => r.password_hash);
  } catch {
    return [];
  }
}

/**
 * Returns true when the candidate matches the current password or any
 * of the recent password hashes. Callers pass verifyPassword so this
 * module stays free of crypto implementation details.
 */
export async function isPasswordReused(
  db: D1Database,
  userId: string,
  candidate: string,
  currentHash: string | null,
  verify: (password: string, stored: string) => Promise<boolean>
): Promise<boolean> {
  if (currentHash && (await verify(candidate, currentHash))) return true;
  const history = await recentPasswordHashes(db, userId);
  for (const hash of history) {
    if (await verify(candidate, hash)) return true;
  }
  return false;
}

export async function recordPasswordHistory(
  db: D1Database,
  userId: string,
  passwordHash: string
): Promise<void> {
  try {
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO password_history (id, user_id, password_hash, created_at)
         VALUES (?,?,?,?)`
      )
      .bind(uuid(), userId, passwordHash, now)
      .run();
    // Keep history bounded per user.
    await db
      .prepare(
        `DELETE FROM password_history
          WHERE user_id = ?
            AND id NOT IN (
              SELECT id FROM password_history
               WHERE user_id = ?
               ORDER BY created_at DESC, id DESC
               LIMIT ?
            )`
      )
      .bind(userId, userId, PASSWORD_HISTORY_RETAIN)
      .run()
      .catch(() => undefined);
  } catch {
    /* history is defence-in-depth; a write failure must not block a
       legitimate password change after the password itself changed */
  }
}
