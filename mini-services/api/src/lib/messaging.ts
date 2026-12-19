/* Real outbound messaging for auth flows (SMS OTP + email reset/verify).
   - Runs on Cloudflare Workers and Bun (fetch-based).
   - Never logs secrets or message contents containing secrets/OTPs.
   - Returns honest outcomes; callers must not claim delivery on failure.
*/
import type { D1Database, Env } from '../types';
import { logError, logLine } from './logger';

async function settingOf(db: D1Database, key: string, fallback: string): Promise<string> {
  const row = await db.prepare('SELECT value_json FROM system_settings WHERE key = ?').bind(key).first<{ value_json: string }>();
  if (!row) return fallback;
  try { const v = JSON.parse(row.value_json); return typeof v === 'string' ? v : fallback; } catch { return fallback; }
}

function envStr(v: string | undefined): string { return (v ?? '').trim(); }

export interface SendOutcome { ok: boolean; provider: string; error?: string; messageId?: string; }

// ---------- SMS ----------
export async function sendSms(db: D1Database, env: Env, toE164OrLocal: string, text: string): Promise<SendOutcome> {
  const provider = (envStr(env.SMS_PROVIDER) || await settingOf(db, 'notify.sms_provider', 'log')).toLowerCase();
  if (provider === 'none' || !provider) return { ok: false, provider: provider || 'none', error: 'SMS provider not configured' };
  if (provider === 'log') {
    // "log" is a dev-only dry-run. Never pretend SMS was sent in production.
    if ((env.ENVIRONMENT ?? 'development') === 'production') {
      return { ok: false, provider: 'log', error: 'SMS provider is set to log (dry-run) in production. Configure a real SMS provider (sparrow/aakash).' };
    }
    logLine('info', { message: 'sms.log_delivery', to: maskPhone(toE164OrLocal), note: 'dev/log provider (no real SMS sent)' }, env.LOG_LEVEL);
    return { ok: true, provider: 'log', messageId: 'log' };
  }

  const token = envStr(env.SMS_API_TOKEN) || await settingOf(db, 'notify.sparrow_token', '');
  const sender = envStr(env.SMS_SENDER_ID) || await settingOf(db, 'notify.sparrow_from', 'eKagajSetu');
  const to = normalizeSmsTo(toE164OrLocal);

  try {
    if (provider === 'sparrow') {
      // Sparrow SMS (Nepal) - https://api.sparrowsms.com/v2/sms/
      if (!token) return { ok: false, provider, error: 'Sparrow SMS token (SMS_API_TOKEN/notify.sparrow_token) is not configured' };
      const body = new URLSearchParams({ token, from: sender, to, text });
      const res = await fetch('https://api.sparrowsms.com/v2/sms/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      const data = await res.json().catch(() => ({} as any)) as any;
      if (res.ok && (data.response_code === 200 || data.response === '200' || data.status === 'OK')) {
        return { ok: true, provider, messageId: String(data.message_id ?? data.id ?? 'ok') };
      }
      const err = typeof data.message === 'string' ? data.message : typeof data.response === 'string' ? data.response : `HTTP ${res.status}`;
      return { ok: false, provider, error: `Sparrow SMS rejected: ${err}` };
    }

    if (provider === 'aakash') {
      // Aakash SMS (Nepal) - https://sms.aakashsms.com/sms/v3/send
      if (!token) return { ok: false, provider, error: 'Aakash SMS token (SMS_API_TOKEN) is not configured' };
      // Aakash expects Nepali 10-digit numbers (98XXXXXXXX)
      const toNepal = to.replace(/^\+?977/, '');
      const res = await fetch('https://sms.aakashsms.com/sms/v3/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to: [toNepal], text, from: sender }),
      });
      const data = await res.json().catch(() => ({} as any)) as any;
      if (res.ok && (data.success === true || data.status === 'success' || data.error === false)) {
        return { ok: true, provider, messageId: String(data.data?.id ?? data.message_id ?? 'ok') };
      }
      const err = typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : `HTTP ${res.status}`;
      return { ok: false, provider, error: `Aakash SMS rejected: ${err}` };
    }

    return { ok: false, provider, error: `Unsupported SMS provider '${provider}' (supported: sparrow, aakash, log)` };
  } catch (e) {
    logError({ message: 'sms_send_failed', provider, error: e });
    return { ok: false, provider, error: 'SMS delivery failed (network/provider error)' };
  }
}

function normalizeSmsTo(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('977')) return digits; // sparrow likes 97798...
  if (digits.length === 10 && digits.startsWith('9')) return `977${digits}`;
  return digits;
}
function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length < 4) return '***';
  return `${d.slice(0,3)}****${d.slice(-2)}`;
}

// ---------- EMAIL ----------
export interface EmailMessage { to: string; subject: string; html: string; text?: string; }

export async function sendEmail(db: D1Database, env: Env, msg: EmailMessage): Promise<SendOutcome> {
  const provider = (envStr(env.EMAIL_PROVIDER) || await settingOf(db, 'notify.email_provider', 'log')).toLowerCase();
  if (provider === 'none' || !provider) return { ok: false, provider: provider || 'none', error: 'Email provider not configured' };
  if (provider === 'log') {
    // "log" is a dev-only dry-run. Never pretend email was sent in production.
    if ((env.ENVIRONMENT ?? 'development') === 'production') {
      return { ok: false, provider: 'log', error: 'Email provider is set to log (dry-run) in production. Configure a real email provider (resend).' };
    }
    logLine('info', { message: 'email.log_delivery', to: maskEmail(msg.to), subject: msg.subject, note: 'dev/log provider (no real email sent)' }, env.LOG_LEVEL);
    return { ok: true, provider: 'log', messageId: 'log' };
  }

  try {
    if (provider === 'resend') {
      const apiKey = envStr(env.EMAIL_API_KEY);
      const from = envStr(env.EMAIL_FROM) || await settingOf(db, 'notify.from_email', 'eKagajSetu <no-reply@ekagajsetu.np>');
      if (!apiKey) return { ok: false, provider, error: 'Resend API key (EMAIL_API_KEY) is not configured' };
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text ?? stripHtml(msg.html) }),
      });
      const data = await res.json().catch(() => ({} as any)) as any;
      if (res.ok && data.id) return { ok: true, provider, messageId: String(data.id) };
      const err = typeof data.message === 'string' ? data.message : (data.name ? String(data.name) : `HTTP ${res.status}`);
      return { ok: false, provider, error: `Resend rejected: ${err}` };
    }

    return { ok: false, provider, error: `Unsupported email provider '${provider}' (supported: resend, log)` };
  } catch (e) {
    logError({ message: 'email_send_failed', provider, error: e });
    return { ok: false, provider, error: 'Email delivery failed (network/provider error)' };
  }
}

function maskEmail(email: string): string {
  const [u, d] = email.split('@');
  if (!d) return '***';
  const head = u.length <= 2 ? u[0] ?? '*' : u.slice(0, 2);
  return `${head}***@${d}`;
}
function stripHtml(html: string): string { return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }

export function passwordResetEmail(opts: { name: string; resetUrl: string; minutes: number }): { subject: string; html: string; text: string } {
  const subject = 'eKagajSetu — Password Reset Request';
  const safeName = escapeHtml(opts.name || 'there');
  const url = opts.resetUrl;
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f6f7fb;padding:24px;color:#1f2937;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px;border:1px solid #e5e7eb;">
    <h2 style="margin:0 0 8px;color:#111827;">eKagajSetu <span style="color:#6b7280;font-size:14px;">(कागज सेतु)</span></h2>
    <p style="margin:0 0 18px;color:#6b7280;font-size:13px;">Nepal government document automation</p>
    <p>Hello ${safeName},</p>
    <p>We received a request to reset the password for your eKagajSetu account.</p>
    <p style="margin:22px 0;"><a href="${escapeHtml(url)}" style="background:#4f46e5;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;display:inline-block;font-weight:600;">Reset your password</a></p>
    <p style="font-size:13px;color:#374151;">This link expires in <strong>${opts.minutes} minutes</strong> and can be used only once.</p>
    <p style="font-size:13px;color:#6b7280;">If the button doesn't work, copy and paste this URL into your browser:<br><span style="word-break:break-all;">${escapeHtml(url)}</span></p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;">
    <p style="font-size:12px;color:#6b7280;">If you did not request a password reset, you can safely ignore this email. Your password will not change.</p>
  </div></body></html>`;
  const text = `eKagajSetu — Password Reset Request\n\nHello ${opts.name || 'there'},\n\nReset your password using this link (expires in ${opts.minutes} minutes, one-time use):\n${url}\n\nIf you did not request this, ignore this email.`;
  return { subject, html, text };
}

function escapeHtml(s: string): string { return s.replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] as string)); }
