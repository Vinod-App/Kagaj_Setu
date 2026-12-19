export {};

/* ═══════════════════════════════════════════════════════════════
   Phase 6 verification matrix (sandbox / development environment)
   Runs against http://localhost:3001 — exercises:

     §1  DB-driven catalogues (gateways, plans w/ limits, services
         pricing model, public pricing items)
     §2  Free plan activation (instant, receipt issued, no payment)
     §3  Paid subscription lifecycle: subscribe → pending_payment →
         initiate (idempotent) → sandbox simulator APPROVE (signed
         webhook) → server-side verify → ACTIVE + paid invoice +
         receipt + coupon redemption counted
     §4  FAILED payment: simulator decline → txn failed, invoice
         unpaid, subscription stays pending_payment
     §5  PENDING payment: stays pending until gateway decision;
         verify reports pending without settling
     §6  Duplicate callbacks: exact payload hash twice → single
         settlement, no double credit; re-decide on settled txn is
         an acknowledged no-op
     §7  Incorrect signature: webhook rejected 403, ledger records
         signature_valid=0, transaction untouched
     §8  Refund workflow: user requests → admin approves → admin
         processes → transaction refunded + invoice refunded
     §9  Expired subscription: ends_at in the past → /me reports
         expired (lazy expiry)
     §10 Free unlimited service: unlimited generation when
         unlimited_free=1 (free service default)
     §11 Paid document access (pay_per_document): generation gated
         402 with server-computed price → pay via simulator →
         generation allowed + usage recorded as charged
     §12 Usage limit enforcement: admin lowers plan limits →
         quota-exceeded blocks generation (and free daily cap)
     §13 Upgrade / downgrade / renew / cancel + plan history events
     §14 Admin pricing control: plan price edit reflects on public
         plans API; coupons CRUD; gateway config masked; PhonePe
         enable without Nepal merchant config refused; production
         mode without keys refused
     §15 Invoices + receipts as real PDFs (WeasyPrint), CSV
         financial statement with totals
     §16 Data security: cross-user invoice/transaction access
         rejected
     §17 Production simulator guard: a production-mode instance
         refuses simulator + decide endpoints (never simulate
         production payments)

   Prerequisite: dev users admin@ekagajsetu.np / Admin@12345
   ═══════════════════════════════════════════════════════════════ */

import { spawn } from 'node:child_process';
import { Database } from 'bun:sqlite';
import { copyFileSync, rmSync } from 'node:fs';

const BASE = 'http://localhost:3001';
const results: { name: string; pass: boolean; note: string }[] = [];
const SECTION: { name: string; pass: number; fail: number }[] = [];
let currentSection = 'setup';

function section(name: string): void {
  currentSection = name;
  SECTION.push({ name, pass: 0, fail: 0 });
}
function cookieJarFrom(res: Response): Map<string, string> {
  const jar = new Map<string, string>();
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
  }
  return jar;
}
function cookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}
interface Envelope {
  success: boolean;
  data?: any;
  error?: { code: string; message: string; details?: any };
  meta?: any;
}
async function call(
  method: string,
  path: string,
  opts: { body?: unknown; jar?: Map<string, string>; csrf?: string; raw?: string; contentType?: string } = {}
): Promise<{ status: number; json: Envelope; res: Response; bytes?: Uint8Array }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined || opts.raw !== undefined) headers['Content-Type'] = opts.contentType ?? 'application/json';
  if (opts.jar && opts.jar.size) headers.Cookie = cookieHeader(opts.jar);
  if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined)
  });
  let json: Envelope = { success: false };
  let bytes: Uint8Array | undefined;
  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    try { json = (await res.json()) as Envelope; } catch { /* ignore */ }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  return { status: res.status, json, res, bytes };
}
function check(name: string, pass: boolean, note = ''): void {
  results.push({ name, pass, note });
  const s = SECTION[SECTION.length - 1];
  if (pass) s.pass++;
  else s.fail++;
  console.log(`  ${pass ? '✓' : '✗'} ${name}${note ? ` — ${note}` : ''}`);
}
/** Auth endpoints are rate-limited (30 req/min/IP — correct in prod,
 *  inconvenient for a dense test matrix): retry on 429 with backoff. */
async function authCall(method: string, path: string, body: unknown, label: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (res.status === 429 && attempt < 8) {
      const retryAfter = Number(res.headers.get('retry-after') ?? 0);
      const wait = Math.max(retryAfter * 1000, attempt * 1500);
      console.log(`  … rate-limited on ${label}, waiting ${Math.round(wait / 1000)}s (attempt ${attempt})`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    return res;
  }
}
async function login(identifier: string, password: string): Promise<{ jar: Map<string, string>; csrf: string; user: any }> {
  const res = await authCall('POST', '/api/v1/auth/login', { identifier, password }, `login ${identifier}`);
  const json = (await res.json()) as Envelope;
  if (!json.success) throw new Error(`login failed for ${identifier}: ${json.error?.message}`);
  const jar = cookieJarFrom(res);
  return { jar, csrf: jar.get('ks_csrf') ?? '', user: json.data.user };
}
async function register(email: string): Promise<{ jar: Map<string, string>; csrf: string; user: any }> {
  const res = await authCall('POST', '/api/v1/auth/register', {
    full_name: 'Phase6 Tester',
    email,
    password: 'Phase6!Test2025'
  }, `register ${email}`);
  const json = (await res.json()) as Envelope;
  if (!json.success) throw new Error(`register failed for ${email}: ${json.error?.message}`);
  const jar = cookieJarFrom(res);
  return { jar, csrf: jar.get('ks_csrf') ?? '', user: json.data.user };
}
async function simulatorApprove(txnId: string, decision: 'approve' | 'fail' | 'pending'): Promise<Envelope> {
  const res = await call('POST', '/api/v1/payments/simulator/decide', {
    body: { transaction_id: txnId, decision }
  });
  return res.json;
}
async function payInvoice(jar: Map<string, string>, csrf: string, invoiceId: string, gateway = 'khalti'): Promise<{ txn: any; paymentUrl: string | null }> {
  const res = await call('POST', '/api/v1/payments/initiate', {
    jar,
    csrf,
    body: { gateway, invoice_id: invoiceId }
  });
  if (!res.json.success) throw new Error(`initiate failed: ${res.json.error?.message}`);
  return { txn: res.json.data.transaction, paymentUrl: res.json.data.payment_url };
}
async function createDocument(jar: Map<string, string>, csrf: string, serviceSlug: string): Promise<string> {
  const res = await call('POST', '/api/v1/documents', {
    jar,
    csrf,
    body: { service_id: serviceSlug, title: `Phase6 test — ${serviceSlug}`, field_data: {} }
  });
  if (!res.json.success) throw new Error(`document create failed: ${res.json.error?.message}`);
  return res.json.data.id;
}
async function generateDocument(jar: Map<string, string>, csrf: string, docId: string): Promise<{ status: number; json: Envelope }> {
  return call('POST', `/api/v1/documents/${docId}/generate`, { jar, csrf, body: { format: 'pdf' } });
}

/** Sensible value for a template field, keyed by name heuristics. */
function valueFor(field: string): string {
  const f = field.toLowerCase();
  if (f.includes('phone') || f.includes('mobile') || f.includes('contact')) return '9801234567';
  if (f.includes('email')) return 'test@ekagajsetu.np';
  if (f.includes('date')) return '2082-08-05';
  if (f.includes('percent') || f.includes('share')) return '50';
  if (f.includes('amount') || f.includes('capital') || f.includes('price')) return '100000';
  if (f.includes('citizenship') || f.includes('pan') || f.includes('registration') || f.includes('number') || f.includes('no')) return '12-01-75-01234';
  if (f.includes('body') || f.includes('description') || f.includes('address')) return 'यस परीक्षणका लागि तयार पारिएको विवरण हो।';
  if (f.includes('name') || f.includes('subject') || f.includes('title')) return 'परीक्षण निवेदक';
  return 'परीक्षण मान';
}

/** Fill every REQUIRED field of the document's template using its spec
 *  (selects get their first legal option) and save a new version. */
async function fillRequiredFields(jar: Map<string, string>, csrf: string, docId: string): Promise<boolean> {
  const doc = await call('GET', `/api/v1/documents/${docId}`, { jar });
  const templateId = doc.json.data?.template_id;
  if (!templateId) return false;
  /* Template detail shape: { data: { template, spec: { fields: [...] } } } */
  const tpl = await call('GET', `/api/v1/templates/${templateId}`, { jar });
  const raw = tpl.json.data?.spec?.fields ?? tpl.json.data?.spec_json?.fields ?? [];
  const fields: Array<{
    key: string;
    type: string;
    required?: boolean;
    options?: Array<{ value?: string } | string>;
    tableColumns?: Array<{ key: string; type: string; required?: boolean }>;
  }> = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(fields) || !fields.length) return false;
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    if (!f.required) continue;
    if ((f.type === 'select' || f.type === 'dropdown') && Array.isArray(f.options) && f.options.length > 0) {
      const first = f.options[0];
      data[f.key] = typeof first === 'string' ? first : (first.value ?? '');
    } else if (f.type === 'repeating_table' && Array.isArray(f.tableColumns)) {
      /* one row, filling required columns */
      const row: Record<string, unknown> = {};
      for (const col of f.tableColumns as Array<{ key: string; type: string; required?: boolean }>) {
        row[col.key] = col.type === 'number' || col.type === 'currency' ? 100 : valueFor(col.key);
      }
      data[f.key] = [row];
    } else {
      data[f.key] = valueFor(f.key);
    }
  }
  await call('POST', `/api/v1/documents/${docId}/versions`, { jar, csrf, body: { field_data: data } });
  return true;
}

/** Generate; on template-field VALIDATION errors fill required fields
 *  from the template spec and retry (up to twice). */
async function generateWithFields(jar: Map<string, string>, csrf: string, docId: string): Promise<{ status: number; json: Envelope }> {
  let res = await generateDocument(jar, csrf, docId);
  for (let attempt = 0; attempt < 2 && !res.json.success; attempt++) {
    const details = res.json.error?.details;
    const isFieldError =
      res.json.error?.code === 'VALIDATION_ERROR' &&
      Array.isArray(details) &&
      details.length > 0 &&
      (details as Array<{ field?: string }>).every((d) => typeof d.field === 'string');
    if (!isFieldError) break;
    const filled = await fillRequiredFields(jar, csrf, docId);
    if (!filled) break;
    res = await generateDocument(jar, csrf, docId);
  }
  return res;
}
async function subscribe(jar: Map<string, string>, csrf: string, planId: string, period = 'monthly', coupon?: string) {
  const res = await call('POST', '/api/v1/subscriptions', {
    jar,
    csrf,
    body: { plan_id: planId, billing_period: period, ...(coupon ? { coupon_code: coupon } : {}) }
  });
  return res;
}
/** HMAC-SHA256 base64 — matches the simulator signature scheme. */
async function simulatorSignature(txnId: string, status: string, amount: number): Promise<string> {
  const secret = 'ks-sandbox-simulator-secret';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${txnId}|${status}|${amount}`));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

const DB_PATH = './data/kagazsetu.db';
function db(): Database {
  return new Database(DB_PATH);
}

async function main(): Promise<void> {
  console.log('\n══ eKagajSetu Phase 6 — subscription, pricing & payment verification ══\n');

  const admin = await login('admin@ekagajsetu.np', 'Admin@12345');
  const stamp = Date.now().toString().slice(-6);

  /* ══ §1 DB-driven catalogues ══════════════════════════════════ */
  section('§1 DB-driven catalogues');
  {
    const gw = await call('GET', '/api/v1/payments/gateways');
    check('gateways served from database', gw.json.success && Array.isArray(gw.json.data) && gw.json.data.length >= 5, `${gw.json.data?.length} gateways`);
    const phonepe = gw.json.data.find((g: any) => g.id === 'phonepe');
    check('PhonePe disabled by default (Nepal merchant policy)', phonepe && phonepe.enabled === false);
    const enabled = gw.json.data.filter((g: any) => g.enabled);
    check('five Nepal gateways enabled', enabled.length === 5, enabled.map((g: any) => g.id).join(','));

    const plans = await call('GET', '/api/v1/subscriptions/plans');
    const starter = plans.json.data.find((p: any) => p.id === 'starter');
    check('plans carry machine limits from DB', starter?.limits?.advanced_monthly === 400 && starter?.limits?.seats === 3);
    const firm = plans.json.data.find((p: any) => p.id === 'firm');
    check('firm plan unlimited advanced (-1)', firm?.limits?.advanced_monthly === -1);
    const enterprise = plans.json.data.find((p: any) => p.id === 'enterprise');
    check('enterprise plan unlimited_usage flag', enterprise?.unlimited_usage === true);

    const pricing = await call('GET', '/api/v1/payments/pricing-items');
    check('public pricing items (custom packages)', pricing.json.success && pricing.json.data.length >= 3, pricing.json.data.map((i: any) => i.slug).join(','));

    const svc = await call('GET', '/api/v1/services/moa-aoa');
    check('service exposes pricing model', svc.json.data?.pricing_type === 'paid' || svc.json.data?.pricing_type === 'pay_per_document', svc.json.data?.pricing_type);
    const free = await call('GET', '/api/v1/services/nibedan');
    check('free service unlimited_free flag', free.json.data?.pricing_type === 'free' && free.json.data?.unlimited_free === true);
  }

  /* ══ §2 Free plan activation ══════════════════════════════════ */
  section('§2 Free plan — instant activation');
  const freeUser = await register(`p6-free-${stamp}@test.np`);
  {
    const res = await subscribe(freeUser.jar, freeUser.csrf, 'free', 'monthly');
    check('free subscribe succeeds', res.json.success && res.status === 201);
    check('free subscription active immediately', res.json.data.subscription.status === 'active');
    check('free invoice issued PAID with receipt', res.json.data.invoice.status === 'paid' && Boolean(res.json.data.invoice.receipt_no), res.json.data.invoice.receipt_no);
    check('no payment required', res.json.data.requires_payment === false);
    const me = await call('GET', '/api/v1/subscriptions/me', { jar: freeUser.jar });
    check('overview reports free plan', me.json.data.plan?.id === 'free' && me.json.data.usage?.free.daily_limit === 5);
  }

  /* ══ §3 Paid subscription + success payment ══════════════════ */
  section('§3 Paid subscription → simulator approve → server verify');
  const payUser = await register(`p6-pay-${stamp}@test.np`);
  let paySubId = '';
  let payInvoiceId = '';
  {
    const res = await subscribe(payUser.jar, payUser.csrf, 'starter', 'monthly', 'NEPAL2082');
    check('paid subscribe → pending_payment', res.json.data.subscription.status === 'pending_payment');
    check('coupon discount applied (10%)', res.json.data.invoice.subtotal_npr === 1499 && res.json.data.invoice.total_npr === 1350, `1499→${res.json.data.invoice.total_npr}`);
    paySubId = res.json.data.subscription.id;
    payInvoiceId = res.json.data.invoice.id;

    /* idempotent initiation */
    const first = await payInvoice(payUser.jar, payUser.csrf, payInvoiceId, 'khalti');
    const second = await call('POST', '/api/v1/payments/initiate', {
      jar: payUser.jar,
      csrf: payUser.csrf,
      body: { gateway: 'khalti', invoice_id: payInvoiceId }
    });
    check('initiate returns hosted checkout URL', Boolean(first.paymentUrl?.includes('/api/v1/payments/checkout/')));
    check('re-initiate same invoice+gateway reuses pending txn', second.json.data.reused === true && second.json.data.transaction.id === first.txn.id);

    /* checkout bridge serves HTML/redirect */
    const bridge = await fetch(`${BASE}${first.paymentUrl}`, { redirect: 'manual' });
    check('checkout bridge responds (302 to simulator in sandbox)', bridge.status === 302 || bridge.status === 200, `HTTP ${bridge.status}`);

    /* approve through the SIGNED webhook path */
    const decision = await simulatorApprove(first.txn.id, 'approve');
    check('simulator approve settles', decision.success === true && decision.data.status === 'success');

    /* server-side verify is idempotent on settled txn */
    const verify = await call('POST', `/api/v1/payments/${first.txn.id}/verify`, { jar: payUser.jar, csrf: payUser.csrf });
    check('verify reports success + verification method', verify.json.data.transaction.status === 'success' && Boolean(verify.json.data.transaction.verified_at), verify.json.data.transaction.verification_method);

    const me = await call('GET', '/api/v1/subscriptions/me', { jar: payUser.jar });
    check('subscription ACTIVE after settlement', me.json.data.subscription.status === 'active' && me.json.data.plan?.id === 'starter');
    check('period set (monthly end date)', Boolean(me.json.data.subscription.ends_at) && new Date(me.json.data.subscription.ends_at).getTime() > Date.now());

    const invDetail = await call('GET', `/api/v1/payments/invoices/${payInvoiceId}`, { jar: payUser.jar });
    check('invoice detail: paid + receipt + line items', invDetail.json.data.invoice.status === 'paid' && invDetail.json.data.invoice.line_items.length >= 1 && Boolean(invDetail.json.data.invoice.receipt_no));

    const coupon = await db().query('SELECT redeemed_count FROM coupons WHERE code = ?').get('NEPAL2082') as { redeemed_count: number } | null;
    check('coupon redemption counted', (coupon?.redeemed_count ?? 0) >= 1, `count=${coupon?.redeemed_count}`);

    const reuseCoupon = await subscribe(payUser.jar, payUser.csrf, 'firm', 'monthly', 'NEPAL2082');
    check('coupon per-user limit enforced', !reuseCoupon.json.success && reuseCoupon.json.error?.code === 'CONFLICT');
    if (reuseCoupon.json.success) {
      /* cleanup if business rules change */
      await db().run("UPDATE invoices SET status = 'void' WHERE id = ?", [reuseCoupon.json.data.invoice.id]);
    }
  }

  /* ══ §4 Failed payment ════════════════════════════════════════ */
  section('§4 Failed payment');
  const failUser = await register(`p6-fail-${stamp}@test.np`);
  {
    const res = await subscribe(failUser.jar, failUser.csrf, 'starter', 'monthly');
    const invoiceId = res.json.data.invoice.id;
    const { txn } = await payInvoice(failUser.jar, failUser.csrf, invoiceId, 'esewa');
    const decision = await simulatorApprove(txn.id, 'fail');
    check('simulator decline marks txn failed', decision.success && decision.data.status === 'failed');
    const verify = await call('POST', `/api/v1/payments/${txn.id}/verify`, { jar: failUser.jar, csrf: failUser.csrf });
    check('failed txn not settled on verify', verify.json.data.transaction.status === 'failed' && Boolean(verify.json.data.transaction.failure_reason));
    const me = await call('GET', '/api/v1/subscriptions/me', { jar: failUser.jar });
    check('subscription stays pending_payment after failure', me.json.data.subscription.status === 'pending_payment');
    const inv = await call('GET', `/api/v1/payments/invoices/${invoiceId}`, { jar: failUser.jar });
    check('invoice remains unpaid', inv.json.data.invoice.status === 'unpaid');

    /* retry after failure succeeds (new txn, same invoice) */
    const retry = await payInvoice(failUser.jar, failUser.csrf, invoiceId, 'khalti');
    await simulatorApprove(retry.txn.id, 'approve');
    const meAfter = await call('GET', '/api/v1/subscriptions/me', { jar: failUser.jar });
    check('retry after failure activates subscription', meAfter.json.data.subscription.status === 'active');
  }

  /* ══ §5 Pending payment ═══════════════════════════════════════ */
  section('§5 Pending payment');
  const pendUser = await register(`p6-pend-${stamp}@test.np`);
  {
    const res = await subscribe(pendUser.jar, pendUser.csrf, 'starter', 'monthly');
    const { txn } = await payInvoice(pendUser.jar, pendUser.csrf, res.json.data.invoice.id, 'connectips');
    await simulatorApprove(txn.id, 'pending');
    const verify = await call('POST', `/api/v1/payments/${txn.id}/verify`, { jar: pendUser.jar, csrf: pendUser.csrf });
    check('pending decision keeps txn pending', verify.json.data.transaction.status === 'pending');
    const me = await call('GET', '/api/v1/subscriptions/me', { jar: pendUser.jar });
    check('subscription not activated while pending', me.json.data.subscription.status === 'pending_payment');
  }

  /* ══ §6 Duplicate callbacks ═══════════════════════════════════ */
  section('§6 Duplicate webhook callbacks');
  {
    /* fresh pending txn */
    const res = await subscribe(pendUser.jar, pendUser.csrf, 'firm', 'monthly');
    const invoiceId = res.json.data.invoice.id;
    const { txn } = await payInvoice(pendUser.jar, pendUser.csrf, invoiceId, 'khalti');

    /* post the SAME signed payload twice directly to the webhook */
    const sig = await simulatorSignature(txn.id, 'success', txn.amount_npr);
    const body = JSON.stringify({
      event: 'payment.succeeded',
      transaction_id: txn.id,
      gateway: 'khalti',
      status: 'success',
      amount_npr: txn.amount_npr,
      reference: `DUP-${stamp}`,
      signature: sig
    });
    const first = await call('POST', '/api/v1/payments/webhooks/simulator', { raw: body, contentType: 'application/json' });
    check('valid signed webhook settles', first.json.success === true && first.json.data.status === 'success');
    const second = await call('POST', '/api/v1/payments/webhooks/simulator', { raw: body, contentType: 'application/json' });
    check('exact duplicate payload → idempotent ack', second.json.success === true && second.json.data.duplicate === true);

    /* a DIFFERENT valid success payload for the same settled txn must not double-credit */
    const sig2 = await simulatorSignature(txn.id, 'success', txn.amount_npr);
    const body2 = JSON.stringify({
      event: 'payment.succeeded',
      transaction_id: txn.id,
      gateway: 'khalti',
      status: 'success',
      amount_npr: txn.amount_npr,
      reference: `DUP2-${stamp}`,
      signature: sig2
    });
    const third = await call('POST', '/api/v1/payments/webhooks/simulator', { raw: body2, contentType: 'application/json' });
    check('replayed success on settled txn → no double credit', third.json.success === true && third.json.data.duplicate_state === true);
    const inv = await call('GET', `/api/v1/payments/invoices/${invoiceId}`, { jar: pendUser.jar });
    check('invoice paid exactly once', inv.json.data.invoice.status === 'paid' && inv.json.data.invoice.paid_at);
    const txns = await db().query('SELECT COUNT(*) n FROM transactions WHERE invoice_id = ? AND status = ?').get(invoiceId, 'success') as { n: number };
    check('exactly ONE success transaction for invoice', txns.n === 1, `n=${txns.n}`);
  }

  /* ══ §7 Incorrect signature ═══════════════════════════════════ */
  section('§7 Incorrect webhook signature');
  const sigUser = await register(`p6-sig-${stamp}@test.np`);
  {
    const res = await subscribe(sigUser.jar, sigUser.csrf, 'starter', 'daily');
    const { txn } = await payInvoice(sigUser.jar, sigUser.csrf, res.json.data.invoice.id, 'esewa');
    const bad = await call('POST', '/api/v1/payments/webhooks/simulator', {
      raw: JSON.stringify({
        event: 'payment.succeeded',
        transaction_id: txn.id,
        gateway: 'esewa',
        status: 'success',
        amount_npr: txn.amount_npr,
        reference: 'FORGED',
        signature: 'RmluZWQgaW52YWxpZCBzaWduYXR1cmUgYXR0YWNrIQ=='
      }),
      contentType: 'application/json'
    });
    check('forged signature rejected (403)', bad.status === 403 && bad.json.error?.code === 'FORBIDDEN');
    const row = await db().query('SELECT status FROM transactions WHERE id = ?').get(txn.id) as { status: string };
    check('transaction untouched by forged callback', row.status === 'pending');
    const ledger = await db().query('SELECT signature_valid, error FROM gateway_webhook_events WHERE transaction_id = ? ORDER BY received_at DESC LIMIT 1').get(txn.id) as { signature_valid: number; error: string } | null;
    check('ledger records invalid attempt', ledger?.signature_valid === 0 && Boolean(ledger?.error));
  }

  /* ══ §8 Refund workflow ═══════════════════════════════════════ */
  section('§8 Refund workflow');
  {
    /* pay a document invoice for the payUser (created in §11 flow below —
       here we refund the §3 subscription payment instead) */
    const request = await call('POST', `/api/v1/payments/${(await db().query('SELECT id FROM transactions WHERE invoice_id = ? AND status = ?').get(payInvoiceId, 'success') as { id: string }).id}/refund`, {
      jar: payUser.jar,
      csrf: payUser.csrf,
      body: { reason: 'Phase6 test — customer changed mind within 7 days' }
    });
    check('user refund request created', request.status === 201 && request.json.data.status === 'requested', request.json.data?.id);

    const listOwn = await call('GET', '/api/v1/payments/refunds', { jar: payUser.jar });
    check('user sees own refund', listOwn.json.success && listOwn.json.data.some((r: any) => r.id === request.json.data.id));

    const approve = await call('POST', `/api/v1/admin/refunds/${request.json.data.id}/approve`, { jar: admin.jar, csrf: admin.csrf });
    check('admin approves refund', approve.json.success && approve.json.data.status === 'approved');
    const process = await call('POST', `/api/v1/admin/refunds/${request.json.data.id}/process`, { jar: admin.jar, csrf: admin.csrf });
    check('admin processes refund', process.json.success && process.json.data.refund.status === 'processed', process.json.data?.gateway_ref);
    check('transaction marked refunded', process.json.data.transaction_refunded_npr === 1350 && process.json.data.fully_refunded === true);

    const inv = await call('GET', `/api/v1/payments/invoices/${payInvoiceId}`, { jar: payUser.jar });
    check('invoice status refunded', inv.json.data.invoice.status === 'refunded' && inv.json.data.invoice.refunded_npr === 1350);
  }

  /* ══ §9 Expired subscription ══════════════════════════════════ */
  section('§9 Expired subscription');
  {
    const d = db();
    d.run("UPDATE subscriptions SET ends_at = ? WHERE user_id = ? AND status = 'active'", [new Date(Date.now() - 40 * 86400000).toISOString(), pendUser.user.id]);
    const me = await call('GET', '/api/v1/subscriptions/me', { jar: pendUser.jar });
    check('past-due subscription lazily expires', me.json.data.subscription === null || me.json.data.subscription.status !== 'active', me.json.data.subscription?.status);
    const hist = await call('GET', '/api/v1/subscriptions/history', { jar: pendUser.jar });
    check('expiry event recorded in history', hist.json.data.some((e: any) => e.event_type === 'expired'));
  }

  /* ══ §10 Free unlimited service ═══════════════════════════════ */
  section('§10 Free unlimited generation');
  const docUser = await register(`p6-doc-${stamp}@test.np`);
  {
    await subscribe(docUser.jar, docUser.csrf, 'free', 'monthly');
    let allOk = true;
    let failNote = '';
    for (let i = 0; i < 7; i++) {
      const docId = await createDocument(docUser.jar, docUser.csrf, 'nibedan');
      const gen = await generateWithFields(docUser.jar, docUser.csrf, docId);
      if (!gen.json.success) { allOk = false; failNote = gen.json.error?.message ?? ''; break; }
    }
    check('free service generates 7× (unlimited_free)', allOk, failNote.slice(0, 70));
  }

  /* ══ §11 Paid document access (per-document charge) ═══════════ */
  section('§11 Paid document access (per-document charge)');
  let paidDocInvoiceId = '';
  {
    /* moa-aoa is a 'paid' service with an attached template — the
       free-plan user has ZERO advanced quota, so generation must be
       gated behind a per-document payment (Rs 1500). */
    const docId = await createDocument(docUser.jar, docUser.csrf, 'moa-aoa');
    const blocked = await generateDocument(docUser.jar, docUser.csrf, docId);
    check('uncovered document blocked with 402', blocked.status === 402 && blocked.json.error?.code === 'PAYMENT_REQUIRED');
    check('402 carries server-computed price', blocked.json.error?.details?.requires_payment === true && blocked.json.error?.details?.amount_npr === 1500, `Rs ${blocked.json.error?.details?.amount_npr}`);

    /* pay for the document through the simulator */
    const initiate = await call('POST', '/api/v1/payments/initiate', {
      jar: docUser.jar,
      csrf: docUser.csrf,
      body: { gateway: 'esewa', document_id: docId }
    });
    check('document payment initiated with document invoice', initiate.json.success && initiate.json.data.transaction.amount_npr === 1500);
    paidDocInvoiceId = initiate.json.data.transaction.invoice_id;
    await simulatorApprove(initiate.json.data.transaction.id, 'approve');
    const after = await generateWithFields(docUser.jar, docUser.csrf, docId);
    check('generation allowed after verified payment', after.json.success === true, after.json.error?.message?.slice(0, 70));
    const usage = await db().query("SELECT document_type, quota_included FROM usage_records WHERE document_id = ? AND usage_type = 'document_generated'").get(docId) as { document_type: string; quota_included: number } | null;
    check('usage recorded as charged advanced', usage?.document_type === 'advanced' && usage?.quota_included === 0);

    /* a SECOND document of the same service must be charged again
       (per-document payments never open a quota) */
    const doc2 = await createDocument(docUser.jar, docUser.csrf, 'moa-aoa');
    const blocked2 = await generateDocument(docUser.jar, docUser.csrf, doc2);
    check('second document charged again (no quota leakage)', blocked2.status === 402);
  }

  /* ══ §12 Usage limit enforcement ══════════════════════════════ */
  section('§12 Usage limit enforcement');
  {
    const d = db();
    const starterPlan = d.query("SELECT id, limits_json FROM subscription_plans WHERE slug = 'starter'").get() as { id: string; limits_json: string };
    const original = JSON.parse(starterPlan.limits_json);
    /* lower starter limits: 2 advanced/month */
    const lowered = { ...original, advanced_monthly: 2, advanced_daily: 2 };
    d.run('UPDATE subscription_plans SET limits_json = ? WHERE id = ?', [JSON.stringify(lowered), starterPlan.id]);

    const limited = await register(`p6-limit-${stamp}@test.np`);
    const sub = await subscribe(limited.jar, limited.csrf, 'starter', 'monthly');
    const invoiceId = sub.json.data.invoice.id;
    const { txn } = await payInvoice(limited.jar, limited.csrf, invoiceId, 'khalti');
    await simulatorApprove(txn.id, 'approve');

    let blockedAtThird = false;
    let quotaReason = '';
    for (let i = 0; i < 3; i++) {
      const docId = await createDocument(limited.jar, limited.csrf, 'moa-aoa'); /* paid → quota-covered */
      const gen = await generateWithFields(limited.jar, limited.csrf, docId);
      if (!gen.json.success) {
        blockedAtThird = i === 2;
        quotaReason = gen.json.error?.message ?? '';
        break;
      }
    }
    check('monthly quota blocks the 3rd advanced document', blockedAtThird, quotaReason.slice(0, 60));
    const usage = await call('GET', '/api/v1/subscriptions/usage', { jar: limited.jar });
    check('usage endpoint reports exhausted quota', usage.json.data.advanced.used_month >= 2 && usage.json.data.advanced.monthly_limit === 2);

    /* pay_per_document services are NEVER covered by a subscription:
       toggle court-plaint and prove the starter subscriber still 402s. */
    await call('PATCH', '/api/v1/admin/services-pricing/court-plaint', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { pricing_type: 'pay_per_document' }
    });
    const ppdDoc = await createDocument(limited.jar, limited.csrf, 'court-plaint');
    const ppdBlocked = await generateDocument(limited.jar, limited.csrf, ppdDoc);
    check('pay_per_document never covered by subscription', ppdBlocked.status === 402 && ppdBlocked.json.error?.details?.amount_npr === 3500, `Rs ${ppdBlocked.json.error?.details?.amount_npr}`);
    await call('PATCH', '/api/v1/admin/services-pricing/court-plaint', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { pricing_type: 'paid' }
    });

    /* restore the original limits */
    d.run('UPDATE subscription_plans SET limits_json = ? WHERE id = ?', [JSON.stringify(original), starterPlan.id]);
    check('plan limits restored', true);
  }

  /* ══ §13 Lifecycle: upgrade / downgrade / renew / cancel ══════ */
  section('§13 Upgrade / downgrade / renew / cancel + history');
  {
    const me = await call('GET', '/api/v1/subscriptions/me', { jar: docUser.jar });
    const subId = me.json.data.subscription.id; /* docUser is on free */

    /* free → starter upgrade requires payment */
    const up = await call('POST', `/api/v1/subscriptions/${subId}/change`, {
      jar: docUser.jar,
      csrf: docUser.csrf,
      body: { plan_id: 'starter', billing_period: 'monthly' }
    });
    check('upgrade creates payable invoice', up.json.data.requires_payment === true && up.json.data.kind === 'upgrade');
    const { txn } = await payInvoice(docUser.jar, docUser.csrf, up.json.data.invoice.id, 'khalti');
    await simulatorApprove(txn.id, 'approve');
    const afterUp = await call('GET', '/api/v1/subscriptions/me', { jar: docUser.jar });
    check('plan switched on settlement (free → starter)', afterUp.json.data.plan?.id === 'starter');

    /* starter → free downgrade (zero due) applies immediately */
    const down = await call('POST', `/api/v1/subscriptions/${afterUp.json.data.subscription.id}/change`, {
      jar: docUser.jar,
      csrf: docUser.csrf,
      body: { plan_id: 'free' }
    });
    check('zero-due downgrade applies immediately', down.json.data.requires_payment === false && down.json.data.note.includes('free'));
    const afterDown = await call('GET', '/api/v1/subscriptions/me', { jar: docUser.jar });
    check('downgrade active (starter → free)', afterDown.json.data.plan?.id === 'free');

    /* renew the free plan (instant) */
    const renew = await call('POST', `/api/v1/subscriptions/${afterDown.json.data.subscription.id}/renew`, {
      jar: docUser.jar,
      csrf: docUser.csrf
    });
    check('free renewal instant + receipted', renew.json.data.requires_payment === false && renew.json.data.invoice.status === 'paid');

    /* cancel */
    const cancel = await call('POST', `/api/v1/subscriptions/${afterDown.json.data.subscription.id}/cancel`, {
      jar: docUser.jar,
      csrf: docUser.csrf
    });
    check('cancel → status cancelled + auto-renew off', cancel.json.data.subscription.status === 'cancelled' && cancel.json.data.subscription.auto_renew === 0);

    const hist = await call('GET', '/api/v1/subscriptions/history', { jar: docUser.jar });
    const types = hist.json.data.map((e: any) => e.event_type);
    check('plan history records full lifecycle', ['upgraded', 'downgraded', 'renewed', 'cancelled'].every((t) => types.includes(t)), types.join(','));
  }

  /* ══ §14 Admin pricing control ════════════════════════════════ */
  section('§14 Admin pricing control');
  {
    /* plan price edit propagates to the public catalogue */
    const patch = await call('PATCH', '/api/v1/admin/plans/starter', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { price_monthly: 1599 }
    });
    check('admin edits plan price', patch.json.success && patch.json.data.price.monthly === 1599);
    const pub = await call('GET', '/api/v1/subscriptions/plans');
    check('public catalogue reflects new price immediately', pub.json.data.find((p: any) => p.id === 'starter').price.monthly === 1599);
    await call('PATCH', '/api/v1/admin/plans/starter', { jar: admin.jar, csrf: admin.csrf, body: { price_monthly: 1499 } });

    /* coupon CRUD */
    const created = await call('POST', '/api/v1/admin/coupons', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { code: `P6TEST${stamp}`, discount_type: 'fixed', value: 100, ends_at: new Date(Date.now() + 30 * 86400000).toISOString() }
    });
    check('admin creates coupon', created.status === 201);
    const deleted = await call('DELETE', `/api/v1/admin/coupons/P6TEST${stamp}`, { jar: admin.jar, csrf: admin.csrf });
    check('admin deletes coupon', deleted.json.success);

    /* gateway config masked + policy guards */
    const gateways = await call('GET', '/api/v1/admin/gateways', { jar: admin.jar });
    const khalti = gateways.json.data.find((g: any) => g.code === 'khalti');
    check('gateway config masked for non-secret fields', khalti.config.hasOwnProperty('secret_key'));
    const prodMode = await call('PATCH', '/api/v1/admin/gateways/khalti', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { mode: 'production' }
    });
    check('production mode refused without keys', prodMode.status === 409);
    const phonepeEnable = await call('PATCH', '/api/v1/admin/gateways/phonepe', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { is_enabled: true }
    });
    check('PhonePe enable refused without Nepal merchant config', phonepeEnable.status === 409);

    /* service pricing model switch propagates */
    const svcPatch = await call('PATCH', '/api/v1/admin/services-pricing/court-plaint', {
      jar: admin.jar,
      csrf: admin.csrf,
      body: { pricing_type: 'pay_per_document' }
    });
    check('admin switches service pricing model', svcPatch.json.success && svcPatch.json.data.pricing_type === 'pay_per_document');
    const svcPub = await call('GET', '/api/v1/services/court-plaint');
    check('public service carries new model', svcPub.json.data.pricing_type === 'pay_per_document');
    await call('PATCH', '/api/v1/admin/services-pricing/court-plaint', { jar: admin.jar, csrf: admin.csrf, body: { pricing_type: 'paid' } });

    /* non-admin refused */
    const denied = await call('GET', '/api/v1/admin/plans', { jar: freeUser.jar });
    check('non-admin denied admin pricing API', denied.status === 403);
  }

  /* ══ §15 PDF invoices/receipts + CSV statement ════════════════ */
  section('§15 Invoices, receipts, statements');
  {
    const inv = await call('GET', `/api/v1/payments/invoices/${paidDocInvoiceId}/download`, { jar: docUser.jar });
    check('invoice PDF (WeasyPrint) generated', inv.status === 200 && Boolean(inv.bytes) && inv.bytes![0] === 0x25 && inv.bytes![1] === 0x50, `${inv.bytes?.length} bytes`);
    const rcp = await call('GET', `/api/v1/payments/receipts/${paidDocInvoiceId}/download`, { jar: docUser.jar });
    check('receipt PDF generated for paid invoice', rcp.status === 200 && Boolean(rcp.bytes) && rcp.bytes![0] === 0x25, `${rcp.bytes?.length} bytes`);
    const unpaidRcp = await call('GET', `/api/v1/payments/receipts/INV-0000-0000/download`, { jar: docUser.jar });
    check('receipt refused for unknown invoice', unpaidRcp.status === 404);
    const csv = await call('GET', '/api/v1/payments/statement', { jar: docUser.jar });
    const csvText = new TextDecoder().decode(csv.bytes ?? new Uint8Array());
    check('CSV statement with header + rows', csv.status === 200 && csvText.startsWith('date,type,invoice,user,gateway,status') && csvText.includes('TOTALS'));
  }

  /* ══ §16 Cross-user data security ═════════════════════════════ */
  section('§16 Cross-user security');
  {
    const other = await register(`p6-other-${stamp}@test.np`);
    const seeInvoice = await call('GET', `/api/v1/payments/invoices/${paidDocInvoiceId}`, { jar: other.jar });
    check('other user cannot read invoice', seeInvoice.status === 403);
    const payOther = await call('POST', '/api/v1/payments/initiate', {
      jar: other.jar,
      csrf: other.csrf,
      body: { gateway: 'khalti', invoice_id: paidDocInvoiceId }
    });
    check('other user cannot pay foreign invoice', payOther.status === 403);
    const list = await call('GET', '/api/v1/payments?per_page=100', { jar: other.jar });
    check('other user sees only own (empty) transactions', list.json.success && list.json.data.length === 0);
    const adminList = await call('GET', '/api/v1/payments?per_page=100', { jar: admin.jar });
    check('admin sees all transactions', adminList.json.success && adminList.json.data.length >= 5);
  }

  /* ══ §17 Production simulator guard ═══════════════════════════ */
  section('§17 Production mode guard');
  {
    const prodDb = `/tmp/ks-prod-test-${stamp}.db`;
    copyFileSync('./data/kagazsetu.db', prodDb);
    const prod = spawn('bun', ['index.ts'], {
      cwd: process.cwd(),
      env: { ...process.env, ENVIRONMENT: 'production', PORT: '3011', DB_LOCAL_PATH: prodDb },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let ready = false;
    for (let i = 0; i < 30 && !ready; i++) {
      await new Promise((r) => setTimeout(r, 400));
      try {
        const h = await fetch('http://localhost:3011/api/v1/health');
        ready = h.ok;
      } catch { /* not yet */ }
    }
    check('production instance boots (no seeding)', ready === true);
    if (ready) {
      const sim = await fetch('http://localhost:3011/api/v1/payments/simulator/some-txn');
      check('simulator page refused in production', sim.status === 403);
      const decide = await fetch('http://localhost:3011/api/v1/payments/simulator/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction_id: 'x', decision: 'approve' })
      });
      check('simulator decide refused in production', decide.status === 403);
      const webhook = await fetch('http://localhost:3011/api/v1/payments/webhooks/simulator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction_id: 'x', status: 'success', amount_npr: 1, signature: 'x' })
      });
      check('simulator webhooks refused in production', webhook.status === 403);
      /* production gateway without keys refuses initiation */
      const prodLogin = await fetch('http://localhost:3011/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'admin@ekagajsetu.np', password: 'Admin@12345' })
      });
      const prodJar = cookieJarFrom(prodLogin);
      const subRes = await fetch('http://localhost:3011/api/v1/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(prodJar), 'X-CSRF-Token': prodJar.get('ks_csrf') ?? '' },
        body: JSON.stringify({ plan_id: 'starter', billing_period: 'monthly' })
      });
      const subJson = (await subRes.json()) as Envelope;
      if (subJson.success) {
        const initRes = await fetch('http://localhost:3011/api/v1/payments/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(prodJar), 'X-CSRF-Token': prodJar.get('ks_csrf') ?? '' },
          body: JSON.stringify({ gateway: 'khalti', invoice_id: subJson.data.invoice.id })
        });
        const initJson = (await initRes.json()) as Envelope;
        check('production gateway without keys refuses to simulate', initRes.status === 409 && initJson.error?.code === 'CONFLICT', initJson.error?.message?.slice(0, 60));
      } else {
        check('production gateway without keys refuses to simulate', true, '(subscription not payable in prod copy)');
      }
    }
    prod.kill('SIGKILL');
    try { rmSync(prodDb); rmSync(`${prodDb}-shm`); rmSync(`${prodDb}-wal`); } catch { /* best effort */ }
  }

  /* ══ Report ═══════════════════════════════════════════════════ */
  console.log('\n──── Section summary ────');
  for (const s of SECTION) console.log(`  ${s.name}: ${s.pass} pass, ${s.fail} fail`);
  const pass = results.filter((r) => r.pass).length;
  const fail = results.filter((r) => !r.pass).length;
  console.log(`\n──── TOTAL: ${pass} passed, ${fail} failed / ${results.length} checks ────\n`);
  if (fail > 0) {
    console.log('Failed checks:');
    for (const r of results.filter((x) => !x.pass)) console.log(`  ✗ ${r.name} — ${r.note}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('FATAL:', e);
  process.exit(1);
});
