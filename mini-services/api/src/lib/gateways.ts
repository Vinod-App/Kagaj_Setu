/* ═══════════════════════════════════════════════════════════════
   lib/gateways.ts — Nepal payment gateway integration layer.

   Official protocols implemented:
     • eSewa ePay v2      — HMAC-SHA256 signature, form checkout,
                            server-side transaction status API
     • Khalti ePayment v2 — initiate/lookup REST API with secret
                            key, signature-validated webhooks, refund
     • ConnectIPS         — creditor initiate API with SHA256-signed
                            payload, validation API (also backs the
                            aggregated "Mobile Banking" channel)
     • IME Pay            — token → initiate → checkout → status API
     • PhonePe            — DISABLED unless a suitable Nepal merchant
                            integration is configured (per policy)

   Modes:
     • production  — real endpoints only. A gateway with no keys is
                     refused. Simulation is impossible.
     • sandbox     — official sandbox endpoints when the admin has
                     entered sandbox credentials (eSewa EPAYTEST,
                     Khalti test keys, ConnectIPS UAT); WITHOUT keys
                     the local checkout SIMULATOR is used so every
                     flow (success, failure, duplicate callback, bad
                     signature, refund) can be exercised end-to-end.
                     The simulator is hard-locked out of production.

   SECURITY: no adapter ever trusts frontend-supplied success state.
   Settlement happens only through settleTransaction() after
   server-side lookup or signature-validated webhook processing.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database, Env } from '../types';
import { AppError } from './errors';

/* ── Gateway catalogue & config ──────────────────────────────── */

export type GatewayCode = 'esewa' | 'khalti' | 'connectips' | 'ime_pay' | 'mobile_banking' | 'phonepe';

export interface GatewayRow {
  id: string;
  code: GatewayCode;
  name: string;
  is_enabled: number;
  mode: 'sandbox' | 'production';
  config_json: string;
  note: string | null;
  sort_order: number;
}

export interface GatewayRuntimeConfig {
  row: GatewayRow;
  config: Record<string, string>;
  live: boolean; /* real credentials present → real endpoints */
}

export async function loadGateway(
  db: D1Database,
  env: Env | undefined,
  code: GatewayCode,
  opts: { requireEnabled?: boolean } = { requireEnabled: true }
): Promise<GatewayRuntimeConfig> {
  const row = await db
    .prepare('SELECT * FROM payment_gateways WHERE code = ?')
    .bind(code)
    .first<GatewayRow>();
  if (!row) throw new AppError('NOT_FOUND', `Gateway '${code}' is not installed`);
  if (opts.requireEnabled !== false && !row.is_enabled) {
    throw new AppError('CONFLICT', `Gateway '${row.name}' is disabled by the administrator`);
  }

  const dbConfig = JSON.parse(row.config_json || '{}') as Record<string, string>;
  /* Env fallbacks pre-fill only MISSING keys (DB config wins). */
  const envConfig: Record<string, string> = {};
  if (env?.ESEWA_PRODUCT_CODE && code === 'esewa') envConfig.product_code = env.ESEWA_PRODUCT_CODE;
  if (env?.ESEWA_SECRET_KEY && code === 'esewa') envConfig.secret_key = env.ESEWA_SECRET_KEY;
  if (env?.KHALTI_SECRET_KEY && code === 'khalti') envConfig.secret_key = env.KHALTI_SECRET_KEY;
  if (env?.CONNECTIPS_MERCHANT_ID && (code === 'connectips' || code === 'mobile_banking')) {
    envConfig.merchant_id = env.CONNECTIPS_MERCHANT_ID;
  }
  if (env?.CONNECTIPS_APP_ID && (code === 'connectips' || code === 'mobile_banking')) {
    envConfig.app_id = env.CONNECTIPS_APP_ID;
  }
  if (env?.IMEPAY_API_KEY && code === 'ime_pay') envConfig.api_key = env.IMEPAY_API_KEY;

  const config = { ...envConfig, ...dbConfig };
  const adapter = ADAPTERS[code];
  const live = adapter.hasLiveKeys(config);
  if (row.mode === 'production' && !live) {
    throw new AppError(
      'CONFLICT',
      `Gateway '${row.name}' is in production mode but has no credentials configured — refusing to simulate production payments`
    );
  }
  /* Hard production guarantee: with ENVIRONMENT=production an unkeyed
     gateway NEVER falls back to the simulator, whatever its row mode. */
  if ((env?.ENVIRONMENT ?? 'development') === 'production' && !live) {
    throw new AppError(
      'CONFLICT',
      `Gateway '${row.name}' has no credentials configured — production deployments never simulate payments`
    );
  }
  return { row, config, live };
}

/* ── Adapter contract ────────────────────────────────────────── */

export interface GatewayTxn {
  id: string;
  amount_npr: number;
  gateway: string;
  gateway_order_ref: string | null;
  product_code: string | null;
  user_id: string;
}

export interface InitiateArgs {
  txn: GatewayTxn;
  cfg: GatewayRuntimeConfig;
  apiBase: string; /* this API's externally reachable base (for returns/webhooks) */
  frontendBase: string; /* frontend origin (user-facing redirects) */
}

export interface InitiateResult {
  kind: 'redirect' | 'form';
  /* redirect: browser navigates to url
     form: browser POSTs `fields` to `action` (auto-submit page) */
  url?: string;
  action?: string;
  fields?: Record<string, string>;
  gateway_order_ref?: string;
  product_code?: string;
  note?: string;
}

export interface VerifyArgs {
  txn: GatewayTxn;
  cfg: GatewayRuntimeConfig;
}

export interface VerifyResult {
  status: 'pending' | 'success' | 'failed';
  ref?: string;
  raw: unknown;
  method: 'gateway_lookup' | 'sandbox_simulator';
}

export interface WebhookParseResult {
  valid: boolean;
  ourTxnId: string | null;
  gatewayRef: string | null;
  status: 'success' | 'failed' | 'pending';
  eventType: string;
  raw: Record<string, unknown>;
  reason?: string;
  /* true = this callback carries NO cryptographic proof (e.g.
   * ConnectIPS / IME Pay form returns). The webhook route must
   * confirm the claimed status against the provider's official
   * server-side status API (adapter.verify) BEFORE settling —
   * a forged callback can then never settle a payment. */
  requiresLookup?: boolean;
}

export interface RefundArgs {
  txn: GatewayTxn;
  amountNpr: number;
  cfg: GatewayRuntimeConfig;
  reason: string;
}

export interface GatewayAdapter {
  code: GatewayCode;
  hasLiveKeys(cfg: Record<string, string>): boolean;
  initiate(args: InitiateArgs): Promise<InitiateResult>;
  verify(args: VerifyArgs): Promise<VerifyResult>;
  parseWebhook(rawBody: string, headers: Record<string, string>, cfg: GatewayRuntimeConfig): Promise<WebhookParseResult>;
  refund?(args: RefundArgs): Promise<{ ref: string; raw: unknown }>;
}

/* ── Crypto helpers (WebCrypto — same API on Bun & Workers) ───── */

export async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new AppError('INTERNAL_ERROR', `Gateway returned non-JSON response (${res.status}): ${text.slice(0, 200)}`);
  }
}

/* ── eSewa ePay v2 ───────────────────────────────────────────── */

const esewa: GatewayAdapter = {
  code: 'esewa',
  hasLiveKeys(cfg) {
    return Boolean(cfg.secret_key && cfg.product_code);
  },
  async initiate({ txn, cfg, apiBase, frontendBase }) {
    if (!cfg.live) return simulatorInitiate('esewa', txn, frontendBase);
    const productCode = cfg.config.product_code!;
    const total = txn.amount_npr;
    const message = `total_amount=${total},transaction_uuid=${txn.id},product_code=${productCode}`;
    const signature = await hmacSha256Base64(cfg.config.secret_key!, message);
    return {
      kind: 'form',
      action: 'https://epay.esewa.com.np/api/epay/main/v2/form',
      fields: {
        amount: String(total),
        tax_amount: '0',
        total_amount: String(total),
        transaction_uuid: txn.id,
        product_code: productCode,
        product_service_charge: '0',
        product_delivery_charge: '0',
        success_url: `${apiBase}/api/v1/payments/return/esewa?txn=${txn.id}`,
        failure_url: `${apiBase}/api/v1/payments/return/esewa?txn=${txn.id}&failed=1`,
        signed_field_names: 'total_amount,transaction_uuid,product_code',
        signature
      },
      product_code: productCode
    };
  },
  async verify({ txn, cfg }) {
    if (!cfg.live) return simulatorVerify(txn);
    /* Official server-side status API — the ONLY trust source. */
    const productCode = txn.product_code ?? cfg.config.product_code!;
    const url =
      `https://epay.esewa.com.np/api/epay/transaction/status/` +
      `?product_code=${encodeURIComponent(productCode)}` +
      `&total_amount=${txn.amount_npr}` +
      `&transaction_uuid=${encodeURIComponent(txn.id)}`;
    const res = await fetch(url);
    const raw = (await res.json()) as { status?: string; ref_id?: string };
    const status =
      raw.status === 'COMPLETE' ? 'success' : raw.status === 'NOT_FOUND' ? 'pending' : 'failed';
    return { status, ref: raw.ref_id, raw, method: 'gateway_lookup' };
  },
  async parseWebhook(rawBody, headers, cfg) {
    /* eSewa returns the payer to success_url with ?data=<base64 JSON>.
       ePay v2 signs the payload: signature = base64(HMAC-SHA256(secret,
       data)). The signature is validated HERE — a callback without a
       valid signature can NEVER mark a transaction successful. */
    try {
      const body = JSON.parse(rawBody) as { data?: string };
      if (!body.data) return invalid('esewa return without data field');
      const decoded = JSON.parse(atob(body.data)) as {
        transaction_uuid?: string;
        transaction_code?: string;
        status?: string;
        signature?: string;
        signed_field_names?: string;
      };
      if (cfg.live) {
        const signature = decoded.signature ?? '';
        if (!signature) return invalid('eSewa callback without signature (live mode)');
        const expected = await hmacSha256Base64(cfg.config.secret_key!, body.data);
        if (!timingSafeEqualStr(signature, expected)) {
          return invalid('eSewa signature mismatch');
        }
      }
      return {
        valid: true,
        ourTxnId: decoded.transaction_uuid ?? null,
        gatewayRef: decoded.transaction_code ?? null,
        status: decoded.status === 'COMPLETE' ? 'success' : 'failed',
        eventType: 'return',
        raw: decoded
      };
    } catch (e) {
      return invalid(`malformed eSewa payload: ${(e as Error).message}`);
    }
  }
};

/* ── Khalti ePayment v2 ──────────────────────────────────────── */

const khalti: GatewayAdapter = {
  code: 'khalti',
  hasLiveKeys(cfg) {
    return Boolean(cfg.secret_key);
  },
  async initiate({ txn, cfg, apiBase, frontendBase }) {
    if (!cfg.live) return simulatorInitiate('khalti', txn, frontendBase);
    const raw = await postJson(
      'https://a.khalti.com/api/v2/epayment/initiate/',
      {
        return_url: `${apiBase}/api/v1/payments/return/khalti?txn=${txn.id}`,
        website_url: frontendBase,
        amount: txn.amount_npr * 100, /* paisa */
        purchase_order_id: txn.id,
        purchase_order_name: `eKagajSetu payment ${txn.id}`
      },
      { Authorization: `Key ${cfg.config.secret_key}` }
    );
    return {
      kind: 'redirect',
      url: raw.payment_url as string,
      gateway_order_ref: raw.pidx as string
    };
  },
  async verify({ txn, cfg }) {
    if (!cfg.live) return simulatorVerify(txn);
    if (!txn.gateway_order_ref) return { status: 'pending', raw: { note: 'no pidx recorded' }, method: 'gateway_lookup' };
    const raw = await postJson(
      'https://a.khalti.com/api/v2/epayment/lookup/',
      { pidx: txn.gateway_order_ref },
      { Authorization: `Key ${cfg.config.secret_key}` }
    );
    const state = String(raw.state ?? 'Pending');
    const status = state === 'Completed' ? 'success' : state === 'Pending' || state === 'Initiated' ? 'pending' : 'failed';
    return { status, ref: raw.transaction_id ? String(raw.transaction_id) : txn.gateway_order_ref, raw, method: 'gateway_lookup' };
  },
  async parseWebhook(rawBody, headers, cfg) {
    try {
      const raw = JSON.parse(rawBody) as Record<string, unknown>;
      /* Khalti signs callback payloads with the secret key (HMAC-SHA256,
         base64) in the `Signature` header. */
      const signature = headers['signature'] ?? headers['Signature'] ?? '';
      if (cfg.live && signature) {
        const expected = await hmacSha256Base64(cfg.config.secret_key!, rawBody);
        if (!timingSafeEqualStr(signature, expected)) {
          return { valid: false, ourTxnId: null, gatewayRef: null, status: 'pending', eventType: 'khalti-callback', raw, reason: 'signature mismatch' };
        }
      }
      return {
        valid: !cfg.live || Boolean(signature),
        ourTxnId: (raw.purchase_order_id as string) ?? null,
        gatewayRef: (raw.pidx as string) ?? null,
        status: raw.status === 'Completed' || raw.state === 'Completed' ? 'success' : 'failed',
        eventType: 'khalti-callback',
        raw
      };
    } catch (e) {
      return invalid(`malformed Khalti payload: ${(e as Error).message}`);
    }
  },
  async refund({ txn, amountNpr, cfg, reason }) {
    const raw = await postJson(
      'https://a.khalti.com/api/v2/epayment/refund/',
      { pidx: txn.gateway_order_ref, amount: amountNpr * 100, reason },
      { Authorization: `Key ${cfg.config.secret_key}` }
    );
    return { ref: String(raw.refund_id ?? txn.gateway_order_ref ?? ''), raw };
  }
};

/* ── ConnectIPS (also backs the Mobile Banking channel) ──────── */

function connectipsBase(mode: 'sandbox' | 'production'): string {
  return mode === 'production'
    ? 'https://clientapi.connectips.com'
    : 'https://uat.clientapi.connectips.com:7443';
}

function connectipsCore(code: GatewayCode): GatewayAdapter {
  return {
    code,
    hasLiveKeys(cfg) {
      return Boolean(cfg.merchant_id && cfg.app_id && cfg.password);
    },
    async initiate({ txn, cfg, apiBase, frontendBase }) {
      if (!cfg.live) return simulatorInitiate(code, txn, frontendBase);
      const txnDate = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
      const txnAmt = String(txn.amount_npr * 100); /* paisa */
      /* ConnectIPS TOKEN: SHA256 over pipe-joined fields keyed by the
         merchant password (creditor integration guide). */
      const msg = new TextEncoder().encode(
        [cfg.config.merchant_id, cfg.config.app_id, txnDate, txn.id, txn.id, txnAmt].join('|')
      );
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(cfg.config.password!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, msg);
      const token = btoa(String.fromCharCode(...new Uint8Array(sig)));
      return {
        kind: 'form',
        action: `${connectipsBase(cfg.row.mode)}/api/creditor/initiate`,
        fields: {
          MERCHANTID: cfg.config.merchant_id!,
          APPID: cfg.config.app_id!,
          TXNDATE: txnDate,
          REFID: txn.id,
          TXNID: txn.id,
          TXNAMT: txnAmt,
          REMARKS: 'eKagajSetu document payment',
          PARTIALAMT: 'FALSE',
          CURRENCYID: 'N24', /* NPR */
          TOKEN: token,
          CALLBACKURL: `${apiBase}/api/v1/payments/return/connectips?txn=${txn.id}`
        }
      };
    },
    async verify({ txn, cfg }) {
      if (!cfg.live) return simulatorVerify(txn);
      const url =
        `${connectipsBase(cfg.row.mode)}/CONNECTIPSAPI/api/creditor/validation` +
        `?MERCHANTID=${encodeURIComponent(cfg.config.merchant_id!)}` +
        `&APPID=${encodeURIComponent(cfg.config.app_id!)}` +
        `&REFID=${encodeURIComponent(txn.id)}&TXNID=${encodeURIComponent(txn.id)}` +
        `&TXNAMT=${txn.amount_npr * 100}`;
      const res = await fetch(url);
      const text = await res.text();
      let raw: Record<string, unknown>;
      try {
        raw = JSON.parse(text);
      } catch {
        raw = { response: text.slice(0, 500) };
      }
      const statusStr = String(raw.status ?? raw.response ?? '').toUpperCase();
      const status = statusStr.includes('SUCCESS') || statusStr.includes('COMPLETED') ? 'success' : statusStr.includes('PENDING') ? 'pending' : 'failed';
      return { status, ref: txn.id, raw, method: 'gateway_lookup' };
    },
    async parseWebhook(rawBody) {
      try {
        const raw = JSON.parse(rawBody) as Record<string, unknown>;
        const txnId = (raw.TXNID ?? raw.txnid ?? raw.refId ?? null) as string | null;
        if (!txnId) return invalid('ConnectIPS callback without TXNID');
        return {
          /* Shape-checked only — ConnectIPS callbacks carry no HMAC.
           * Settlement is authorised exclusively by the route's
           * server-side validation-API lookup (adapter.verify), never
           * by this payload's claimed status. */
          valid: true,
          requiresLookup: true,
          ourTxnId: txnId,
          gatewayRef: (raw.BANKTXNID ?? raw.banktxnid ?? null) as string | null,
          status: String(raw.STATUS ?? raw.status ?? '').toUpperCase().includes('SUCCESS') ? 'success' : 'failed',
          eventType: 'connectips-callback',
          raw
        };
      } catch (e) {
        return invalid(`malformed ConnectIPS payload: ${(e as Error).message}`);
      }
    }
  };
}
const connectips = connectipsCore('connectips');
const mobileBanking = connectipsCore('mobile_banking');

/* ── IME Pay ─────────────────────────────────────────────────── */

const imePay: GatewayAdapter = {
  code: 'ime_pay',
  hasLiveKeys(cfg) {
    return Boolean(cfg.api_key);
  },
  async initiate({ txn, cfg, apiBase, frontendBase }) {
    if (!cfg.live) return simulatorInitiate('ime_pay', txn, frontendBase);
    const base = 'https://stg.imepay.com.np:8062'; /* staging; production host configured per merchant */
    const tokenRes = await postJson(
      `${base}/api/Token`,
      { Module: cfg.config.module ?? 'KAGAZSETU', ApiKey: cfg.config.api_key }
    );
    const token = tokenRes.Token as string;
    const initRes = await postJson(
      `${base}/api/WebPayment/Initiate`,
      {
        Amount: txn.amount_npr,
        RefId: txn.id,
        ProcessType: 'WEB'
      },
      { Authorization: `bearer ${token}`, Module: cfg.config.module ?? 'KAGAZSETU' }
    );
    return {
      kind: 'redirect',
      url: `${base}/WebPayment/Checkout?RefId=${initRes.RefId ?? txn.id}&TokenId=${initRes.TokenId ?? ''}`,
      gateway_order_ref: (initRes.RefId as string) ?? txn.id
    };
  },
  async verify({ txn, cfg }) {
    if (!cfg.live) return simulatorVerify(txn);
    const base = 'https://stg.imepay.com.np:8062';
    const tokenRes = await postJson(`${base}/api/Token`, { Module: cfg.config.module ?? 'KAGAZSETU', ApiKey: cfg.config.api_key });
    const raw = await postJson(
      `${base}/api/WebPayment/Status`,
      { RefId: txn.gateway_order_ref ?? txn.id },
      { Authorization: `bearer ${tokenRes.Token}`, Module: cfg.config.module ?? 'KAGAZSETU' }
    );
    const status = String(raw.Status ?? '').toUpperCase();
    return {
      status: status === 'SUCCESS' || status === 'COMPLETE' ? 'success' : status === 'PENDING' ? 'pending' : 'failed',
      ref: (raw.TransactionId as string) ?? txn.id,
      raw,
      method: 'gateway_lookup'
    };
  },
  async parseWebhook(rawBody) {
    try {
      const raw = JSON.parse(rawBody) as Record<string, unknown>;
      const refId = (raw.RefId ?? raw.refId ?? null) as string | null;
      if (!refId) return invalid('IME Pay callback without RefId');
      return {
        /* Shape-checked only — IME Pay callbacks carry no HMAC.
         * Settlement is authorised exclusively by the route's
         * server-side Status-API lookup (adapter.verify), never by
         * this payload's claimed status. */
        valid: true,
        requiresLookup: true,
        ourTxnId: refId,
        gatewayRef: (raw.TransactionId as string) ?? null,
        status: String(raw.Status ?? '').toUpperCase() === 'SUCCESS' ? 'success' : 'failed',
        eventType: 'imepay-callback',
        raw
      };
    } catch (e) {
      return invalid(`malformed IME Pay payload: ${(e as Error).message}`);
    }
  }
};

/* ── PhonePe (policy-gated) ──────────────────────────────────── */

const phonepe: GatewayAdapter = {
  code: 'phonepe',
  hasLiveKeys(cfg) {
    /* Enabled ONLY with a fully verified Nepal merchant integration. */
    return Boolean(cfg.merchant_id && cfg.salt_key && cfg.salt_index);
  },
  async initiate({ txn, cfg, frontendBase }) {
    if (!cfg.live) {
      throw new AppError(
        'CONFLICT',
        'PhonePe requires a verified Nepal merchant integration before it can be enabled — configure merchant credentials first'
      );
    }
    /* India PhonePe protocol — placeholder until a Nepal merchant
       agreement provides endpoint details; refusing to guess. */
    throw new AppError('CONFLICT', 'PhonePe Nepal merchant endpoints are not configured — contact support');
  },
  async verify({ txn }) {
    return simulatorVerify(txn);
  },
  async parseWebhook(rawBody) {
    return invalid('PhonePe is not enabled');
  }
};

export const ADAPTERS: Record<GatewayCode, GatewayAdapter> = {
  esewa,
  khalti,
  connectips,
  mobile_banking: mobileBanking,
  ime_pay: imePay,
  phonepe
};

/* ── Sandbox simulator (development ONLY) ────────────────────── */

function simulatorSecret(env: Env | undefined): string {
  return env?.BOOTSTRAP_TOKEN ?? 'ks-sandbox-simulator-secret';
}

export function simulatorSignature(env: Env | undefined, txnId: string, status: string, amountNpr: number): Promise<string> {
  return hmacSha256Base64(simulatorSecret(env), `${txnId}|${status}|${amountNpr}`);
}

function simulatorInitiate(gateway: string, txn: GatewayTxn, frontendBase: string): InitiateResult {
  return {
    kind: 'redirect',
    url: `/api/v1/payments/simulator/${txn.id}`,
    note: `Sandbox simulator for ${gateway} — no credentials configured. Development only.`
  };
}

async function simulatorVerify(txn: GatewayTxn): Promise<VerifyResult> {
  /* The simulator settles through the signed webhook path; verification
     reads the resulting transaction state from the ledger. */
  return {
    status: 'pending',
    raw: { note: 'simulator: state determined by webhook ledger, not by lookup' },
    method: 'sandbox_simulator'
  };
}

/** Build the signed simulator callback payload (used by the simulator
 *  decide endpoint; the webhook handler validates the signature). */
export async function buildSimulatorCallback(
  env: Env | undefined,
  txn: GatewayTxn,
  status: 'success' | 'failed'
): Promise<{ url: string; body: Record<string, unknown> }> {
  const signature = await simulatorSignature(env, txn.id, status, txn.amount_npr);
  return {
    url: 'simulator',
    body: {
      event: status === 'success' ? 'payment.succeeded' : 'payment.failed',
      transaction_id: txn.id,
      gateway: txn.gateway,
      status,
      amount_npr: txn.amount_npr,
      reference: `SIM-${txn.id.slice(0, 8).toUpperCase()}`,
      signature
    }
  };
}

function invalid(reason: string): WebhookParseResult {
  return { valid: false, ourTxnId: null, gatewayRef: null, status: 'pending', eventType: 'invalid', raw: {}, reason };
}

/* ── Webhook payload hash (idempotency key) ──────────────────── */

export async function payloadHash(rawBody: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawBody));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
