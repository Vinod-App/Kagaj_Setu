/* ── TOTP (RFC 6238) — Web Crypto only, runs on Bun + Workers ──────
   SHA-1, 6 digits, 30-second step, ±1 step verification window.
   Secrets are 20 random bytes encoded as RFC 4648 base32 (uppercase).
   Recovery codes are 10 single-use uppercase codes stored hashed.
   ─────────────────────────────────────────────────────────────────── */

import { bytesToBase64Url, sha256Hex, timingSafeEqualStrings } from './crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const encoder = new TextEncoder();

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}

async function hmacSha1(keyBytes: Uint8Array<ArrayBuffer>, message: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, message);
  return new Uint8Array(sig);
}

/** Compute the TOTP code for a given time step (Unix seconds / 30). */
export async function totpAtStep(secretBase32: string, step: number): Promise<string> {
  const counter = new Uint8Array(8);
  const view = new DataView(counter.buffer);
  // JS bit ops are 32-bit; write high/low words explicitly.
  const high = Math.floor(step / 0x1_0000_0000);
  const low = step >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);
  const secret = base32Decode(secretBase32) as Uint8Array<ArrayBuffer>;
  const mac = await hmacSha1(secret, counter as Uint8Array<ArrayBuffer>);
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function currentTotpStep(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
}

/**
 * Verify a TOTP code against a secret. Returns the matched time step
 * (for replay protection) or null when no ±1 window step matches.
 */
export async function verifyTotp(
  secretBase32: string,
  code: string,
  opts: { nowMs?: number; window?: number; lastUsedStep?: number | null } = {}
): Promise<number | null> {
  const normalized = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  if (!secretBase32) return null;
  const nowStep = currentTotpStep(opts.nowMs ?? Date.now());
  const window = opts.window ?? 1;
  // Check current step first, then ± window; reject already-used steps.
  for (let delta = 0; delta <= window; delta++) {
    const deltas = delta === 0 ? [0] : [-delta, delta];
    for (const d of deltas) {
      const step = nowStep + d;
      if (opts.lastUsedStep != null && step <= opts.lastUsedStep) continue;
      const expected = await totpAtStep(secretBase32, step);
      if (timingSafeEqualStrings(normalized, expected)) return step;
    }
  }
  return null;
}

/** Build the otpauth:// provisioning URI for authenticator apps. */
export function totpProvisioningUri(secretBase32: string, accountLabel: string, issuer = 'eKagajSetu'): string {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}

/** Generate human-friendly single-use recovery codes. */
export function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(10)))
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 12)
      .padEnd(12, 'X');
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return [...new Set(codes)];
}

export function normalizeRecoveryCode(code: string): string {
  return String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return sha256Hex(`mfa-recovery:${normalizeRecoveryCode(code)}`);
}

/** Return the remaining (unused) hashed recovery codes after matching one. */
export async function consumeRecoveryCode(
  storedJson: string | null,
  code: string
): Promise<{ matched: boolean; remainingJson: string }> {
  let hashes: string[] = [];
  try {
    const parsed = JSON.parse(storedJson ?? '[]');
    if (Array.isArray(parsed)) hashes = parsed.filter((h): h is string => typeof h === 'string');
  } catch {
    hashes = [];
  }
  const candidate = await hashRecoveryCode(code);
  const index = hashes.findIndex((h) => timingSafeEqualStrings(h, candidate));
  if (index === -1) return { matched: false, remainingJson: JSON.stringify(hashes) };
  hashes.splice(index, 1);
  return { matched: true, remainingJson: JSON.stringify(hashes) };
}

/** Small helper used by tests/UI: base32 secret shape check. */
export function isLikelyTotpSecret(secret: string): boolean {
  return /^[A-Z2-7]{16,64}$/.test(secret ?? '');
}

export { encoder as totpEncoder };
