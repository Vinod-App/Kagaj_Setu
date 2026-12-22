/* ── Client-side mirror of the server password policy ──────────────
   The SERVER is the source of truth (mini-services/api/src/lib/
   password-policy.ts). This helper only powers instant strength hints
   and friendly messages in the UI; never rely on it for enforcement.
   ─────────────────────────────────────────────────────────────────── */

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

export interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  labelEn: string;
  labelNe: string;
}

const COMMON_CORES = [
  "password", "passw0rd", "qwerty", "123456", "111111", "abc123",
  "iloveyou", "welcome", "admin", "administrator", "letmein", "monkey",
  "dragon", "football", "sunshine", "trustno1", "changeme", "secret",
  "master", "login", "starwars", "freedom", "nepal", "kathmandu",
  "ekagajsetu", "kagajsetu", "kagazsetu", "nepali",
];

function leet(value: string): string {
  return value
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/@/g, "a")
    .replace(/\$/g, "s");
}

export function passwordStrength(password: string): PasswordStrengthInfo {
  const pw = password ?? "";
  let score = 0;
  if (pw.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (pw.length >= 16) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length >= 20) score = Math.min(4, score + 1);
  if (pw.length < 8) score = 0;
  const bounded = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4;
  const en = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];
  const ne = ["धेरै कमजोर", "कमजोर", "ठीकै", "बलियो", "धेरै बलियो"];
  return { score: bounded, labelEn: en[bounded], labelNe: ne[bounded] };
}

export interface ClientPasswordContext {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
}

/** Quick client-side checks — mirrors the server's key rejections. */
export function validatePasswordClient(
  password: string,
  ctx: ClientPasswordContext = {},
): { valid: boolean; errors: string[]; errorsNe: string[]; strength: PasswordStrengthInfo } {
  const pw = password ?? "";
  const errors: string[] = [];
  const errorsNe: string[] = [];

  if (pw.length < MIN_PASSWORD_LENGTH) {
    errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    errorsNe.push(`पासवर्ड कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षरको हुनुपर्छ।`);
  }
  if (pw.length > MAX_PASSWORD_LENGTH) {
    errors.push(`Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`);
    errorsNe.push(`पासवर्ड ${MAX_PASSWORD_LENGTH} अक्षरभन्दा बढी हुनु हुँदैन।`);
  }
  if (pw.length > 0 && pw.trim().length !== pw.length) {
    errors.push("Password must not start or end with spaces.");
    errorsNe.push("पासवर्डको सुरु वा अन्त्यमा खाली ठाउँ हुनु हुँदैन।");
  }

  const lower = pw.toLowerCase();
  const folded = leet(pw);
  for (const core of COMMON_CORES) {
    if (pw.length > 0 && (lower === core || lower.includes(core) || folded.includes(leet(core)))) {
      errors.push("Password must not contain common password words or patterns.");
      errorsNe.push("पासवर्डमा प्रचलित वा कमजोर शब्द/ढाँचा राख्नु हुँदैन।");
      break;
    }
  }
  if (/^(.)\1+$/.test(lower) || (/^\d+$/.test(pw) && pw.length < 16) || (/^[a-z]+$/.test(lower) && pw.length < 16)) {
    errors.push("Password is too predictable — use a longer mix of words or characters.");
    errorsNe.push("पासवर्ड धेरै अनुमानयोग्य छ — लामो वाक्यांश वा विविध अक्षर प्रयोग गर्नुहोस्।");
  }

  const tokens: string[] = [];
  const email = (ctx.email ?? "").trim().toLowerCase();
  if (email) {
    tokens.push(email);
    const local = email.split("@")[0] ?? "";
    if (local.length >= 3) tokens.push(local);
  }
  const phone = (ctx.phone ?? "").replace(/\D/g, "");
  if (phone.length >= 6) {
    tokens.push(phone);
    const tail = phone.slice(-10);
    if (tail.length >= 8) tokens.push(tail);
  }
  const name = (ctx.fullName ?? "").trim().toLowerCase();
  if (name) {
    tokens.push(name);
    for (const part of name.split(/[\s._-]+/g)) if (part.length >= 3) tokens.push(part);
  }
  if (pw.length > 0 && tokens.some((t) => lower.includes(t) || folded.includes(leet(t)))) {
    errors.push("Password must not contain your email, phone number or name.");
    errorsNe.push("पासवर्डमा तपाईंको इमेल, फोन नम्बर वा नाम हुनु हुँदैन।");
  }

  const strength = passwordStrength(pw);
  if (errors.length === 0 && pw.length > 0 && strength.score < 2) {
    errors.push("Password is too weak — add more length or a mix of letters, numbers and symbols.");
    errorsNe.push("पासवर्ड कमजोर छ — लम्बाइ बढाउनुहोस् वा अक्षर, अंक र चिन्ह मिलाउनुहोस्।");
  }

  return { valid: errors.length === 0 && pw.length > 0, errors, errorsNe, strength };
}
