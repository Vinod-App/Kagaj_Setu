/* ── Password hashing + token helpers (Web Crypto only) ─────────
   Runs identically on Bun and Cloudflare Workers: crypto.subtle
   PBKDF2-SHA256, 16-byte random salt, timing-safe verification.
   Stored format:  pbkdf2:<iterations>:<saltB64>:<hashB64>
   ─────────────────────────────────────────────────────────────── */

const encoder = new TextEncoder();
const PBKDF2_KEY_LENGTH_BITS = 256;
const SALT_BYTES = 16;

/* Cloudflare Workers Web Crypto enforces a hard maximum of 100,000
   PBKDF2 iterations (values above it throw NotSupportedError). */
export const DEFAULT_PBKDF2_ITERATIONS = 100_000;

/* ── base64 helpers (binary-safe, no Node Buffer) ── */

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* ── PBKDF2 ── */

async function derivePbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    PBKDF2_KEY_LENGTH_BITS
  );
  return new Uint8Array(bits);
}

/** Hash a password for storage: pbkdf2:<iter>:<saltB64>:<hashB64>. */
export async function hashPassword(password: string, iterations = DEFAULT_PBKDF2_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derivePbkdf2(password, salt, iterations);
  return `pbkdf2:${iterations}:${bytesToBase64(salt)}:${bytesToBase64(hash)}`;
}

/** Verify a password against a stored pbkdf2:… string (timing-safe). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10_000_000) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const actual = await derivePbkdf2(password, salt, iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** True when a stored hash was produced with fewer iterations than the
 *  current target — callers transparently rehash after a successful login. */
export function passwordNeedsRehash(stored: string, targetIterations = DEFAULT_PBKDF2_ITERATIONS): boolean {
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return true;
  const iterations = Number(parts[1]);
  return !Number.isFinite(iterations) || iterations < targetIterations;
}

/** Constant-time byte comparison. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* ── Tokens / digests ── */

/** 32 random bytes, base64url — the opaque session token. */
export function randomToken(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** Cryptographically random numeric code (e.g. 6-digit mobile OTP). */
export function randomNumericCode(digits: number): string {
  const max = 10 ** digits;
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % max;
  return String(value).padStart(digits, '0');
}

/** SHA-256 hex digest — used to store session token hashes. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two short ASCII strings (CSRF tokens etc.). */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(encoder.encode(a), encoder.encode(b));
}
