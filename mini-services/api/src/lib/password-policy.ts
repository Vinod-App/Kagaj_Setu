/* ── Strong password policy (shared by registration, password changes,
      resets, admin staff creation and bootstrap) ─────────────────────

   Design goals:
     • Minimum 12 characters (NIST/OWASP-aligned; long passphrases welcome)
     • Do NOT impose arbitrary complexity rules that push users toward
       predictable patterns. Composition is *reported* in the strength
       score, never required by a rigid matrix.
     • Reject well-known/common passwords and trivial patterns
     • Reject passwords containing the user's email / phone / name
     • Never log, store or echo the password itself
   ─────────────────────────────────────────────────────────────────── */

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

export interface PasswordContext {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
}

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
  score: 0 | 1 | 2 | 3 | 4;
  label: 'very-weak' | 'weak' | 'fair' | 'strong' | 'very-strong';
}

/** Common/breached password cores (lower-case). Substring match on the
    normalized password catches variants such as "Password123!" too. */
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password12', 'password123', 'password1234',
  'passw0rd', 'p@ssword', 'p@ssw0rd', 'qwerty', 'qwerty123', 'qwertyuiop',
  '123456', '1234567', '12345678', '123456789', '1234567890', '12345678910',
  '111111111111', '000000000000', 'abc123', 'abcd1234', 'iloveyou',
  'welcome', 'welcome1', 'welcome123', 'admin', 'admin123', 'administrator',
  'letmein', 'monkey', 'dragon', 'football', 'baseball', 'sunshine',
  'princess', 'trustno1', 'changeme', 'changeme123', 'secret', 'master',
  'login', 'starwars', 'whatever', 'freedom', 'hello123', 'test1234',
  'nepal', 'nepal123', 'nepal1234', 'kathmandu', 'kathmandu123', 'ekagajsetu',
  'kagajsetu', 'kagazsetu', 'nepali', 'nepali123', 'meroaccount',
  'welcome@123', 'admin@123', 'admin@12345', 'admin12345', 'password@123'
]);

/** Reject runs of the same character (aaaaaaaaaaaa) or simple sequences. */
function isTrivialPattern(pw: string): boolean {
  const lower = pw.toLowerCase();
  if (/^(.)\1+$/.test(lower)) return true;
  if (/^(0123456789|1234567890|abcdefghij|qwertyuiop|asdfghjkl|zxcvbnm)/i.test(pw) && pw.length <= 16) return true;
  // Only digits / only letters with no variation and no length gain
  if (/^\d+$/.test(pw) && pw.length < 16) return true;
  if (/^[a-z]+$/.test(lower) && pw.length < 16) return true;
  const compact = lower.replace(/[^a-z]/g, '');
  if (compact.length >= 8 && new Set(compact).size <= 3) return true;
  return false;
}

function normalizedLeetspeak(pw: string): string {
  return pw
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
}

function identityTokens(ctx: PasswordContext): string[] {
  const tokens: string[] = [];
  const email = (ctx.email ?? '').trim().toLowerCase();
  if (email) {
    tokens.push(email);
    const local = email.split('@')[0] ?? '';
    if (local.length >= 3) tokens.push(local);
  }
  const phone = (ctx.phone ?? '').replace(/\D/g, '');
  if (phone.length >= 6) {
    tokens.push(phone);
    // Nepali numbers are often written +977-98… or 98…; test the tail too.
    const tail = phone.slice(-10);
    if (tail.length >= 8) tokens.push(tail);
  }
  const name = (ctx.fullName ?? '').trim().toLowerCase();
  if (name) {
    tokens.push(name);
    for (const part of name.split(/[\s._-]+/g)) {
      if (part.length >= 3) tokens.push(part);
    }
  }
  return [...new Set(tokens)];
}

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: PasswordPolicyResult['label'] } {
  let score = 0;
  if (pw.length >= 12) score += 1;
  if (pw.length >= 16) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length >= 20) score = Math.min(4, score + 1);
  if (pw.length < 8) score = 0;
  const bounded = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4;
  const labels: PasswordPolicyResult['label'][] = ['very-weak', 'weak', 'fair', 'strong', 'very-strong'];
  return { score: bounded, label: labels[bounded] };
}

/**
 * Validate a candidate password. Returns structured errors suitable for
 * field-level UI messages and API VALIDATION_ERROR details.
 */
export function validatePassword(password: string, ctx: PasswordContext = {}): PasswordPolicyResult {
  const errors: string[] = [];
  const pw = password ?? '';

  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD_LENGTH) {
    errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (pw.length > MAX_PASSWORD_LENGTH) {
    errors.push(`Password must not exceed ${MAX_PASSWORD_LENGTH} characters`);
  }
  if (pw.trim().length !== pw.length) {
    // Leading/trailing spaces are allowed but almost always accidental.
    errors.push('Password must not start or end with spaces');
  }

  const lower = pw.toLowerCase();
  const leet = normalizedLeetspeak(pw);

  for (const common of COMMON_PASSWORDS) {
    const commonLeet = normalizedLeetspeak(common);
    if (lower === common || leet === commonLeet) {
      errors.push('This password appears in a list of commonly used or compromised passwords');
      break;
    }
    // Catch common cores embedded inside otherwise long passwords
    if (common.length >= 6 && (lower.includes(common) || leet.includes(commonLeet))) {
      errors.push('Password must not contain common password words or patterns');
      break;
    }
  }

  if (isTrivialPattern(pw)) {
    errors.push('Password is too predictable — use a longer mix of words or characters');
  }

  for (const token of identityTokens(ctx)) {
    if (token.length >= 3 && (lower.includes(token) || leet.includes(normalizedLeetspeak(token)))) {
      errors.push('Password must not contain your email, phone number or name');
      break;
    }
  }

  const strength = passwordStrength(pw);
  if (errors.length === 0 && strength.score < 2) {
    errors.push('Password is too weak — add more length or a mix of letters, numbers and symbols');
  }

  // de-duplicate while preserving order
  const unique = [...new Set(errors)];
  return { valid: unique.length === 0, errors: unique, score: strength.score, label: strength.label };
}
