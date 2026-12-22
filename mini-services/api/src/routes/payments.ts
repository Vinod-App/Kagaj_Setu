/* ═══════════════════════════════════════════════════════════════
   /api/v1/payments — Phase 6 real payment gateway integration.

   Flow:
     1. POST /initiate        — server computes the amount from the
                                database (invoice / service pricing /
                                package), creates (or reuses, idempotent)
                                a pending transaction and returns the
                                hosted checkout URL.
     2. GET  /checkout/:id    — gateway bridge page: auto-submit form
                                to the real gateway (live mode) or the
                                sandbox simulator (development).
     3. Gateway auth →        POST /webhooks/:gateway (signed callback,
                                hash-idempotent) and/or the payer is
                                returned to GET /return/:gateway.
     4. POST /:id/verify      — SERVER-SIDE verification via the
                                gateway's official status API. The
                                frontend never asserts success.
     5. settleTransaction()   — the ONLY path that marks invoices paid,
                                issues receipts, activates pending
                                subscriptions and grants package credit.

   Plus: invoices (+ PDF), receipts (PDF), CSV statements, refunds,
   reconciliation and the public gateway catalogue.
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { Context } from 'hono';
import type { AppEnv, Env, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { parseJson, parseJsonBody } from '../lib/validation';
import { buildMeta, orderClause, parsePagination, parseSort } from '../lib/pagination';
import { canAccessAllRecords, hasPermission, requireAuth, requirePermission } from '../lib/auth';
import { uuid } from '../lib/ids';
import { renderPdf } from '../lib/engine/pdf-registry';
import { escapeHtml } from '../lib/engine/render';
import {
  ADAPTERS,
  buildSimulatorCallback,
  loadGateway,
  payloadHash,
  simulatorSignature,
  type GatewayCode,
  type GatewayRuntimeConfig,
  type GatewayTxn
} from '../lib/gateways';
import {
  checkServiceEntitlement,
  computePrice,
  failTransaction,
  nextReceiptNo,
  recordUsage,
  settleTransaction,
  type InvoiceRow,
  type LineItem,
  type ServicePricingRow
} from '../lib/billing';
import { logSecurityEvent } from '../lib/audit';
import { notifyUser } from '../lib/notify';
import { safeFileName, validateUpload, verifyUploadContent } from '../lib/storage';

const payments = new Hono<AppEnv>();

const PAYMENT_SORT_WHITELIST = ['created_at', 'amount_npr'] as const;
const INVOICE_SORT_WHITELIST = ['created_at', 'total_npr'] as const;

interface TransactionRow {
  id: string;
  user_id: string;
  subscription_id: string | null;
  invoice_id: string | null;
  document_id: string | null;
  gateway: string;
  gateway_txn_ref: string | null;
  gateway_order_ref: string | null;
  product_code: string | null;
  idempotency_key: string | null;
  amount_npr: number;
  currency: string;
  status: string;
  failure_reason: string | null;
  refunded_npr: number;
  verified_at: string | null;
  verification_method: string | null;
  raw_payload_json: string | null;
  checkout_payload_json: string | null;
  created_at: string;
  updated_at: string | null;
}

/** Phase 3 — transactions paid via the admin's Khalti QR carry the
 *  manual-verification lifecycle columns (migration 0017). */
interface ManualTxnRow extends TransactionRow {
  manual_submitted_at: string | null;
  manual_paid_at: string | null;
  manual_proof_key: string | null;
  manual_proof_name: string | null;
  manual_reject_reason: string | null;
  manual_verified_by: string | null;
  manual_verified_at: string | null;
}

export interface QrSettingsRow {
  id: string;
  title: string;
  is_active: number;
  qr_image_key: string;
  qr_image_name: string | null;
  qr_image_mime: string;
  qr_image_size: number;
  instructions_en: string | null;
  instructions_ne: string | null;
  receiver_name: string | null;
  receiver_account: string | null;
  receiver_note: string | null;
  supported_apps_json: string;
  screenshot_required: number;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string | null;
}

/** The ONE active admin-uploaded Khalti QR configuration (or null). */
export async function activeQrSettings(db: D1Database): Promise<QrSettingsRow | null> {
  return db
    .prepare('SELECT * FROM qr_payment_settings WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1')
    .first<QrSettingsRow>();
}

/** Phase 3 §5 — exact Pending-Verification copy (EN + NE). */
export const MANUAL_PENDING_MESSAGE = {
  en: 'Your payment is in the verification process. Please wait while our Admin verifies your transaction. If the verification takes longer than expected, Please Send your Transaction Id or Massge Whatsapp no. 9863194761.',
  ne: 'तपाईंको भुक्तानी प्रमाणीकरण प्रक्रियामा छ। कृपया केही समय पर्खनुहोस्। प्रमाणीकरणमा ढिलाइ भएमा कृपया आफ्नो Transaction Id वा म्यासेज WhatsApp नम्बर 9863194761 मा पठाउनुहोस्।'
};

/* ── Helpers ─────────────────────────────────────────────────── */

function selfBase(c: Context<AppEnv>): string {
  const env = c.env;
  if (env?.PUBLIC_BASE_URL) return env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const url = new URL(c.req.url);
  return `${url.protocol}//${url.host}`;
}

function frontendBase(c: Context<AppEnv>): string {
  const env = c.env;
  if (env?.FRONTEND_URL) return env.FRONTEND_URL.replace(/\/$/, '');
  const origin = c.req.header('origin');
  if (origin && origin !== 'null') return origin.replace(/\/$/, '');
  const referer = c.req.header('referer');
  if (referer) {
    try {
      const u = new URL(referer);
      return `${u.protocol}//${u.host}`;
    } catch {
      /* fall through */
    }
  }
  return 'http://localhost:3000';
}

function isDev(c: Context<AppEnv>): boolean {
  return (c.env?.ENVIRONMENT ?? 'development') !== 'production';
}

async function loadTxn(db: D1Database, id: string): Promise<TransactionRow> {
  const txn = await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(id).first<TransactionRow>();
  if (!txn) throw new AppError('NOT_FOUND', `Transaction '${id}' not found`);
  return txn;
}

function txnToGatewayTxn(txn: TransactionRow): GatewayTxn {
  return {
    id: txn.id,
    amount_npr: txn.amount_npr,
    gateway: txn.gateway,
    gateway_order_ref: txn.gateway_order_ref,
    product_code: txn.product_code,
    user_id: txn.user_id
  };
}

/** Shared verification path used by /verify, /return and /reconcile. */
async function verifyAndSettle(
  c: Context<AppEnv>,
  txn: TransactionRow,
  cfg: GatewayRuntimeConfig
): Promise<{ transaction: Record<string, unknown>; changed: boolean; status: string }> {
  const adapter = ADAPTERS[cfg.row.code as GatewayCode];
  const verification = await adapter.verify({ txn: txnToGatewayTxn(txn), cfg });
  if (verification.status === 'success') {
    const settled = await settleTransaction(c.env.DB, txn.id, {
      ref: verification.ref ?? `GW-${txn.id.slice(0, 8).toUpperCase()}`,
      method: verification.method,
      raw: verification.raw
    });
    return { transaction: settled.transaction, changed: settled.changed, status: 'success' };
  }
  if (verification.status === 'failed') {
    const failed = await failTransaction(c.env.DB, txn.id, 'Gateway reported failure', verification.raw);
    return { transaction: failed, changed: true, status: 'failed' };
  }
  const current = await loadTxn(c.env.DB, txn.id);
  return { transaction: current as unknown as Record<string, unknown>, changed: false, status: current.status };
}

/* ═══════════════════════════════════════════════════════════════
   1. Public gateway catalogue
   ═══════════════════════════════════════════════════════════════ */

payments.get('/gateways', async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM payment_gateways ORDER BY sort_order ASC')
      .all()
  ).results as Array<{
    code: string;
    name: string;
    is_enabled: number;
    mode: string;
    config_json: string;
    note: string | null;
  }>;
  return ok(
    c,
    rows.map((g) => {
      const config = JSON.parse(g.config_json || '{}') as Record<string, string>;
      const adapter = ADAPTERS[g.code as GatewayCode];
      return {
        id: g.code,
        name: g.name,
        enabled: g.is_enabled === 1,
        mode: g.mode,
        configured: adapter ? adapter.hasLiveKeys(config) : false,
        note: g.note
      };
    })
  );
});

/* ═══════════════════════════════════════════════════════════════
   1b. Khalti QR payment settings (Phase 3) — the active
   Admin-uploaded QR shown on every payment screen. Auth only:
   payment details are for logged-in payers, not the open web.
   ═══════════════════════════════════════════════════════════════ */

payments.get('/qr', requireAuth, async (c) => {
  const row = await activeQrSettings(c.env.DB);
  if (!row) {
    return ok(c, { enabled: false, settings: null });
  }
  return ok(c, {
    enabled: true,
    settings: {
      id: row.id,
      title: row.title,
      image_url: '/api/v1/payments/qr/image',
      image_name: row.qr_image_name,
      instructions: { en: row.instructions_en ?? '', ne: row.instructions_ne ?? '' },
      receiver: { name: row.receiver_name ?? '', account: row.receiver_account ?? '', note: row.receiver_note ?? '' },
      supported_apps: parseJson<string[]>(row.supported_apps_json, ['Khalti App', 'Mobile Banking', 'connectIPS', 'PhonePay', 'IME Pay']),
      screenshot_required: row.screenshot_required === 1
    }
  });
});

/* The active QR image, streamed from R2 storage exactly as the
   admin uploaded it — the system never fabricates a QR. */
payments.get('/qr/image', requireAuth, async (c) => {
  const row = await activeQrSettings(c.env.DB);
  if (!row) throw new AppError('NOT_FOUND', 'No active payment QR is configured — please contact the administrator');
  const object = await c.env.BUCKET.get(row.qr_image_key);
  if (!object) throw new AppError('NOT_FOUND', 'The payment QR image is missing from storage');
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': row.qr_image_mime || 'image/png',
      'Content-Disposition': `inline; filename="${row.qr_image_name ?? 'payment-qr.png'}"`,
      'Content-Length': String(row.qr_image_size > 0 ? row.qr_image_size : object.size),
      'Cache-Control': 'private, max-age=60',
      'X-API-Version': c.env?.API_VERSION ?? 'v1',
      'X-Request-Id': c.get('requestId') ?? '',
      'X-Content-Type-Options': 'nosniff'
    }
  });
});

/* ── Public pricing items (custom packages / document pricing) ── */

payments.get('/pricing-items', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT pi.id, pi.slug, pi.kind, pi.name_json, pi.desc_json, pi.price_npr, pi.limits_json
           FROM pricing_items pi
          WHERE pi.is_active = 1
          ORDER BY pi.sort_order ASC`
      )
      .all()
  ).results;
  return ok(
    c,
    rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      kind: r.kind,
      name: parseJson<{ en: string; ne: string }>(String(r.name_json ?? '{}'), { en: String(r.slug), ne: String(r.slug) }),
      desc: r.desc_json ? parseJson<{ en: string; ne: string }>(String(r.desc_json), { en: '', ne: '' }) : null,
      price_npr: r.price_npr as number,
      limits: parseJson<Record<string, number>>(String(r.limits_json ?? '{}'), {})
    }))
  );
});

/* ═══════════════════════════════════════════════════════════════
   2. Payment initiation (auth) — server-computed amounts only
   ═══════════════════════════════════════════════════════════════ */

const initiateSchema = z.object({
  /* 'manual' = Khalti QR manual payment (Phase 3): the user scans
     the admin-uploaded QR in their payment app, then submits their
     Transaction ID; an admin verifies it before settlement. */
  gateway: z.enum(['esewa', 'khalti', 'connectips', 'ime_pay', 'mobile_banking', 'phonepe', 'manual']),
  invoice_id: z.string().optional(),
  document_id: z.string().optional(),
  /* One-time PURCHASE of a service card (dedicated generator
     screens): settles against the service, not a stored document. */
  service_slug: z.string().min(2).max(80).optional(),
  pricing_item_id: z.string().optional(),
  coupon_code: z.string().max(60).optional(),
  idempotency_key: z.string().min(6).max(120).optional()
});

payments.post('/initiate', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, initiateSchema);
  const db = c.env.DB;
  const now = new Date().toISOString();

  if (!body.invoice_id && !body.document_id && !body.pricing_item_id && !body.service_slug) {
    throw new AppError('VALIDATION_ERROR', 'Provide invoice_id, document_id, service_slug or pricing_item_id to pay for');
  }

  /* Manual QR payments have no gateway adapter — availability is
     controlled by the admin-uploaded active QR configuration. */
  const isManual = body.gateway === 'manual';
  if (isManual) {
    const qr = await activeQrSettings(db);
    if (!qr) {
      throw new AppError('CONFLICT', 'QR payment is currently unavailable — no active payment QR is configured. Please choose another payment method.');
    }
  }
  const cfg = isManual ? null : await loadGateway(db, c.env, body.gateway as GatewayCode);

  /* Idempotency 1/2 — explicit key reuse. */
  if (body.idempotency_key) {
    const existing = await db
      .prepare('SELECT * FROM transactions WHERE idempotency_key = ?')
      .bind(body.idempotency_key)
      .first<TransactionRow>();
    if (existing) {
      if (existing.user_id !== user.id) {
        throw new AppError('FORBIDDEN', 'Idempotency key belongs to another user');
      }
      if (existing.status === 'pending') {
        return ok(c, { transaction: existing, payment_url: checkoutPath(existing.id), reused: true });
      }
      return ok(c, { transaction: existing, payment_url: null, reused: true, note: `Transaction already ${existing.status}` });
    }
  }

  /* Resolve what is being paid and compute the amount SERVER-SIDE. */
  let invoiceId: string | null = null;
  let amountNpr = 0;
  let subscriptionId: string | null = null;
  let documentId: string | null = null;
  let couponCode: string | null = null;
  let lineItems: LineItem[] = [];
  let invoiceKind: 'subscription' | 'renewal' | 'upgrade' | 'downgrade' | 'document' | 'package' = 'subscription';

  if (body.invoice_id) {
    const invoice = await db
      .prepare('SELECT * FROM invoices WHERE id = ? OR invoice_no = ?')
      .bind(body.invoice_id, body.invoice_id)
      .first<InvoiceRow>();
    if (!invoice) throw new AppError('NOT_FOUND', `Invoice '${body.invoice_id}' not found`);
    if (invoice.user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this invoice');
    }
    if (invoice.status !== 'unpaid' && invoice.status !== 'overdue') {
      throw new AppError('CONFLICT', `Invoice is '${invoice.status}' — only unpaid invoices can be paid`);
    }
    invoiceId = invoice.id;
    amountNpr = invoice.total_npr;
    subscriptionId = invoice.subscription_id;
    invoiceKind = invoice.kind;
  } else if (body.document_id) {
    /* Per-document payment: entitlement re-check gives the price. */
    const doc = await db
      .prepare('SELECT id, user_id, service_id FROM generated_documents WHERE id = ?')
      .bind(body.document_id)
      .first<{ id: string; user_id: string; service_id: string | null }>();
    if (!doc) throw new AppError('NOT_FOUND', `Document '${body.document_id}' not found`);
    if (doc.user_id !== user.id && !canAccessAllRecords(user)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this document');
    }
    documentId = doc.id;

    /* ── Phase 2 §7 — no duplicate document purchases ────────────
       A settled (verified) transaction for this document means the
       purchase already exists: never sell the same document twice. */
    const settled = await db
      .prepare(`SELECT id FROM transactions WHERE document_id = ? AND status = 'success' LIMIT 1`)
      .bind(doc.id)
      .first<{ id: string }>();
    if (settled) {
      throw new AppError('CONFLICT', 'This document is already purchased — re-generate and re-download it from your documents at no extra cost');
    }

    const service = doc.service_id
      ? ((await db
          .prepare('SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE id = ?')
          .bind(doc.service_id)
          .first<ServicePricingRow>()) ?? null)
      : null;
    const entitlement = service
      ? await checkServiceEntitlement(db, user.id, service)
      : null;
    if (entitlement?.allowed) {
      throw new AppError('CONFLICT', 'This document is already covered — no payment required');
    }
    amountNpr = entitlement?.priceNpr ?? service?.price_npr ?? 0;
    if (amountNpr <= 0) throw new AppError('CONFLICT', 'This document has no price configured');

    /* One open checkout per document: a PENDING transaction on an
       unpaid invoice for this document is reused instead of creating
       a second purchase session (§7 — payment verification must not
       create duplicate document purchases). */
    const openTxn = await db
      .prepare(
        `SELECT t.* FROM transactions t
           JOIN invoices i ON i.id = t.invoice_id
          WHERE t.document_id = ? AND t.user_id = ? AND t.gateway = ?
            AND t.status = 'pending' AND i.status IN ('unpaid', 'overdue')
          ORDER BY t.created_at DESC LIMIT 1`
      )
      .bind(doc.id, user.id, body.gateway)
      .first<TransactionRow>();
    if (openTxn) {
      return ok(c, { transaction: openTxn, payment_url: checkoutPath(openTxn.id), reused: true });
    }

    const breakdown = await computePrice(db, user.id, {
      amountNpr,
      serviceSlug: service?.slug ?? null,
      couponCode: body.coupon_code
    });
    couponCode = breakdown.coupon?.code ?? null;
    lineItems = [
      { label: `Document generation — ${service?.slug ?? doc.id}`, amount_npr: breakdown.subtotalNpr, kind: 'document', meta: { document_id: doc.id, service_slug: service?.slug } },
      ...(breakdown.couponDiscountNpr > 0 ? [{ label: `Coupon ${couponCode}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }] : []),
      ...(breakdown.discountNames.map((n) => ({ label: n, amount_npr: 0, kind: 'discount' as const, meta: { name: n } })))
    ];
    /* Create the document invoice now so payment links to it. */
    invoiceId = uuid();
    const { nextInvoiceNo } = await import('../lib/ids');
    await db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, issued_at, due_at, created_at)
         VALUES (?,?,NULL,?,?,?,?,?,?,?,?,?, 'unpaid', ?, ?, ?)`
      )
      .bind(
        invoiceId,
        user.id,
        await nextInvoiceNo(db),
        'document',
        JSON.stringify({ en: `Document payment — ${service?.slug ?? doc.id}`, ne: `कागजात भुक्तानी — ${service?.slug ?? doc.id}` }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr,
        breakdown.discountNpr,
        couponCode,
        0,
        breakdown.totalNpr,
        now,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        now
      )
      .run();
    amountNpr = breakdown.totalNpr;
    invoiceKind = 'document';
  } else if (body.service_slug) {
    /* ── One-time SERVICE CARD purchase (dedicated generator screens).
       The amount is the admin-configured service price, resolved
       SERVER-SIDE. An active subscriber is already covered inside
       the plan quota — never double-sell. */
    const service = await db
      .prepare('SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE slug = ?')
      .bind(body.service_slug)
      .first<ServicePricingRow>();
    if (!service) throw new AppError('NOT_FOUND', `Service '${body.service_slug}' not found`);

    const entitlement = await checkServiceEntitlement(db, user.id, service);
    if (entitlement.allowed && !entitlement.requiresPayment) {
      throw new AppError('CONFLICT', 'This service card is already covered — no payment required');
    }
    amountNpr = entitlement.priceNpr || service.price_npr;
    if (amountNpr <= 0) throw new AppError('CONFLICT', 'This service card has no price configured');

    /* No duplicate sales: an UNCONSUMED settled purchase of this
     * service already unlocks one generation — never sell it twice
     * (§7 mirrors the document double-purchase guard). */
    const settledPurchase = await db
      .prepare(
        `SELECT t.id FROM transactions t
           JOIN invoices i ON i.id = t.invoice_id
          WHERE t.user_id = ? AND t.status = 'success' AND i.kind = 'document'
            AND i.line_items_json LIKE ?
            AND NOT EXISTS (
              SELECT 1 FROM usage_records u
               WHERE u.user_id = ? AND u.service_id = ?
                 AND u.usage_type = 'document_generated'
                 AND u.created_at >= COALESCE(t.verified_at, t.updated_at)
            )
          LIMIT 1`
      )
      .bind(user.id, `%"service_slug":"${service.slug}"%`, user.id, service.id)
      .first<{ id: string }>();
    if (settledPurchase) {
      throw new AppError('CONFLICT', 'This service card is already purchased — generate your document at no extra cost');
    }

    /* One open checkout per service card: reuse a PENDING purchase
     * session instead of creating a second one. */
    const openServiceTxn = await db
      .prepare(
        `SELECT t.* FROM transactions t
           JOIN invoices i ON i.id = t.invoice_id
          WHERE t.user_id = ? AND t.gateway = ? AND t.status = 'pending'
            AND i.status IN ('unpaid', 'overdue') AND i.kind = 'document'
            AND i.line_items_json LIKE ?
          ORDER BY t.created_at DESC LIMIT 1`
      )
      .bind(user.id, body.gateway, `%"service_slug":"${service.slug}"%`)
      .first<TransactionRow>();
    if (openServiceTxn) {
      return ok(c, { transaction: openServiceTxn, payment_url: isManual ? null : checkoutPath(openServiceTxn.id), reused: true });
    }

    const breakdown = await computePrice(db, user.id, {
      amountNpr,
      serviceSlug: service.slug,
      couponCode: body.coupon_code
    });
    couponCode = breakdown.coupon?.code ?? null;
    lineItems = [
      { label: `Service card — ${service.slug}`, amount_npr: breakdown.subtotalNpr, kind: 'document', meta: { service_slug: service.slug } },
      ...(breakdown.couponDiscountNpr > 0 ? [{ label: `Coupon ${breakdown.coupon?.code}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }] : [])
    ];
    invoiceId = uuid();
    const { nextInvoiceNo } = await import('../lib/ids');
    await db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, issued_at, due_at, created_at)
         VALUES (?,?,NULL,?,?,?,?,?,?,?,?,?, 'unpaid', ?, ?, ?)`
      )
      .bind(
        invoiceId,
        user.id,
        await nextInvoiceNo(db),
        'document',
        JSON.stringify({ en: `Service card — ${service.slug}`, ne: `सेवा कार्ड — ${service.slug}` }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr,
        breakdown.discountNpr,
        breakdown.coupon?.code ?? null,
        0,
        breakdown.totalNpr,
        now,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        now
      )
      .run();
    amountNpr = breakdown.totalNpr;
    invoiceKind = 'document';
  } else if (body.pricing_item_id) {
    const item = await db
      .prepare('SELECT * FROM pricing_items WHERE id = ? OR slug = ?')
      .bind(body.pricing_item_id, body.pricing_item_id)
      .first<{ id: string; slug: string; kind: string; name_json: string; price_npr: number; limits_json: string; is_active: number }>();
    if (!item) throw new AppError('NOT_FOUND', `Pricing item '${body.pricing_item_id}' not found`);
    if (!item.is_active) throw new AppError('CONFLICT', 'This package is not available');

    const breakdown = await computePrice(db, user.id, { amountNpr: item.price_npr, couponCode: body.coupon_code });
    couponCode = breakdown.coupon?.code ?? null;
    const name = parseJson<{ en: string; ne: string }>(item.name_json, { en: item.slug, ne: item.slug });
    const quantity = parseJson<{ documents?: number }>(item.limits_json, {}).documents ?? 1;
    lineItems = [
      { label: name.en, label_ne: name.ne, amount_npr: breakdown.subtotalNpr, kind: 'package', meta: { quantity, pricing_item_slug: item.slug } },
      ...(breakdown.couponDiscountNpr > 0 ? [{ label: `Coupon ${couponCode}`, amount_npr: -breakdown.couponDiscountNpr, kind: 'discount' as const }] : [])
    ];
    invoiceId = uuid();
    const { nextInvoiceNo } = await import('../lib/ids');
    await db
      .prepare(
        `INSERT INTO invoices
           (id, user_id, subscription_id, invoice_no, kind, description_json, line_items_json,
            subtotal_npr, discount_npr, coupon_code, tax_npr, total_npr, status, issued_at, due_at, created_at)
         VALUES (?,?,NULL,?,?,?,?,?,?,?,?,?, 'unpaid', ?, ?, ?)`
      )
      .bind(
        invoiceId,
        user.id,
        await nextInvoiceNo(db),
        'package',
        JSON.stringify({ en: name.en, ne: name.ne }),
        JSON.stringify(lineItems),
        breakdown.subtotalNpr,
        breakdown.discountNpr,
        couponCode,
        0,
        breakdown.totalNpr,
        now,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        now
      )
      .run();
    amountNpr = breakdown.totalNpr;
    invoiceKind = 'package';
  }

  if (amountNpr <= 0) {
    throw new AppError('CONFLICT', 'Nothing to pay (amount is zero)');
  }

  /* Idempotency 2/2 — natural key: same unpaid invoice + gateway. */
  const duplicate = await db
    .prepare(
      `SELECT t.* FROM transactions t JOIN invoices i ON i.id = t.invoice_id
        WHERE t.user_id = ? AND t.invoice_id = ? AND t.gateway = ? AND t.status = 'pending'
        ORDER BY t.created_at DESC LIMIT 1`
    )
    .bind(user.id, invoiceId, body.gateway)
    .first<TransactionRow>();
  if (duplicate) {
    return ok(c, { transaction: duplicate, payment_url: checkoutPath(duplicate.id), reused: true });
  }

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO transactions
         (id, user_id, subscription_id, invoice_id, document_id, gateway, amount_npr, currency,
          status, idempotency_key, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?, 'NPR', 'pending', ?, ?, ?)`
    )
    .bind(id, user.id, subscriptionId, invoiceId, documentId, body.gateway, amountNpr, body.idempotency_key ?? null, now, now)
    .run();

  const transaction = await loadTxn(db, id);
  return ok(
    c,
    {
      transaction,
      payment_url: isManual ? null : checkoutPath(id),
      /* Manual QR payments never redirect to a hosted checkout — the
         payer scans the admin-uploaded QR and submits a Transaction
         ID from the payment screen instead. */
      manual: isManual || undefined,
      gateway_mode: cfg?.row.mode,
      live: cfg?.live
    },
    null,
    201
  );
});

function checkoutPath(txnId: string): string {
  return `/api/v1/payments/checkout/${txnId}`;
}

/* ═══════════════════════════════════════════════════════════════
   3. Checkout bridge — auto-submit form / redirect / simulator
   ═══════════════════════════════════════════════════════════════ */

payments.get('/checkout/:id', async (c) => {
  const txn = await loadTxn(c.env.DB, c.req.param('id'));
  if (txn.gateway === 'manual') {
    /* Manual QR payments have no hosted checkout — send the payer
       back to the billing screen where the QR panel lives. */
    return htmlPage(
      c,
      'Manual QR payment',
      `<div class="box"><p>This payment is made by scanning the Khalti QR inside the eKagajSetu app.</p>
       <p class="muted">Please return to the payment screen, scan the QR with your payment app and submit your Transaction ID for verification.</p>
       <p><a href="${escapeHtml(frontendBase(c) + '/#/app/billing?txn=' + encodeURIComponent(txn.id))}">Return to eKagajSetu</a></p></div>`
    );
  }
  if (txn.status !== 'pending') {
    return htmlPage(
      c,
      'Payment session ended',
      `<div class="box"><p>This payment session is <b>${escapeHtml(txn.status)}</b>.</p>
       <p><a href="${escapeHtml(frontendBase(c) + '/billing?txn=' + txn.id)}">Return to eKagajSetu</a></p></div>`
    );
  }
  const cfg = await loadGateway(c.env.DB, c.env, txn.gateway as GatewayCode);
  const adapter = ADAPTERS[cfg.row.code as GatewayCode];
  const result = await adapter.initiate({
    txn: txnToGatewayTxn(txn),
    cfg,
    apiBase: selfBase(c),
    frontendBase: frontendBase(c)
  });

  const port = new URL(c.req.url).searchParams.get('XTransformPort');
  const withPort = (path: string) => (port ? `${path}${path.includes('?') ? '&' : '?'}XTransformPort=${port}` : path);

  /* Persist order refs (pidx / product code) for verification. */
  if (result.gateway_order_ref || result.product_code) {
    await c.env.DB
      .prepare(`UPDATE transactions SET gateway_order_ref = COALESCE(?, gateway_order_ref), product_code = COALESCE(?, product_code), checkout_payload_json = ?, updated_at = ? WHERE id = ?`)
      .bind(
        result.gateway_order_ref ?? null,
        result.product_code ?? null,
        JSON.stringify(result),
        new Date().toISOString(),
        txn.id
      )
      .run();
  }

  if (result.kind === 'redirect') {
    if (result.url?.startsWith('/api/')) {
      return c.redirect(withPort(result.url));
    }
    return c.redirect(result.url!);
  }

  /* Auto-submitting form to the gateway. */
  const fields = Object.entries(result.fields ?? {})
    .map(([k, v]) => `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(String(v))}">`)
    .join('\n        ');
  return htmlPage(
    c,
    'Redirecting to payment gateway…',
    `<form id="gw" method="POST" action="${escapeHtml(result.action!)}">${fields}</form>
     <script>document.getElementById('gw').submit();</script>
     <noscript><button form="gw" type="submit">Continue to payment</button></noscript>`,
    200,
    false
  );
});

/* ═══════════════════════════════════════════════════════════════
   4. Sandbox simulator (development ONLY — never in production)
   ═══════════════════════════════════════════════════════════════ */

payments.get('/simulator/:id', async (c) => {
  if (!isDev(c)) throw new AppError('FORBIDDEN', 'The payment simulator is disabled in production');
  const txn = await loadTxn(c.env.DB, c.req.param('id'));
  if (txn.status !== 'pending') {
    return htmlPage(c, 'Simulator — session ended', `<div class="box"><p>Transaction status: <b>${escapeHtml(txn.status)}</b></p></div>`);
  }
  const gw = await c.env.DB
    .prepare('SELECT name FROM payment_gateways WHERE code = ?')
    .bind(txn.gateway)
    .first<{ name: string }>();
  const port = new URL(c.req.url).searchParams.get('XTransformPort');
  const decideUrl = port ? `/api/v1/payments/simulator/decide?XTransformPort=${port}` : '/api/v1/payments/simulator/decide';
  return htmlPage(
    c,
    `${gw?.name ?? txn.gateway} — Sandbox Simulator`,
    `
    <div class="box">
      <p class="muted">KAGAZSETU PAYMENT SANDBOX — development mode simulator.<br>
      No real money moves. Production deployments never serve this page.</p>
      <table>
        <tr><td>Gateway</td><td><b>${escapeHtml(gw?.name ?? txn.gateway)}</b></td></tr>
        <tr><td>Amount</td><td><b>रु ${txn.amount_npr.toLocaleString('en-IN')}</b></td></tr>
        <tr><td>Transaction</td><td><code>${escapeHtml(txn.id)}</code></td></tr>
      </table>
      <div class="btns">
        <button class="ok" onclick="decide('approve')">Approve payment</button>
        <button class="bad" onclick="decide('fail')">Fail payment</button>
        <button onclick="decide('pending')">Keep pending</button>
      </div>
      <p id="msg" class="muted"></p>
    </div>
    <script>
      async function decide(d) {
        document.getElementById('msg').textContent = 'Processing…';
        try {
          const res = await fetch(${JSON.stringify(decideUrl)}, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaction_id: ${JSON.stringify(txn.id)}, decision: d })
          });
          const json = await res.json();
          if (json && json.success && json.data && json.data.redirect) {
            window.location.href = json.data.redirect;
          } else {
            document.getElementById('msg').textContent = (json && json.error && json.error.message) || 'Simulator error';
          }
        } catch (e) {
          document.getElementById('msg').textContent = String(e);
        }
      }
    </script>`,
    200,
    false
  );
});

const decideSchema = z.object({
  transaction_id: z.string().min(1),
  decision: z.enum(['approve', 'fail', 'pending'])
});

payments.post('/simulator/decide', async (c) => {
  if (!isDev(c)) throw new AppError('FORBIDDEN', 'The payment simulator is disabled in production');
  const body = await parseJsonBody(c, decideSchema);
  const txn = await loadTxn(c.env.DB, body.transaction_id);
  if (txn.status !== 'pending') {
    return ok(c, { redirect: billingUrl(c, txn.id, txn.status), status: txn.status, note: 'already terminal' });
  }

  if (body.decision === 'pending') {
    return ok(c, { redirect: billingUrl(c, txn.id, 'pending'), status: 'pending' });
  }

  /* Route the decision through the SIGNED WEBHOOK path — the simulator
     exercises the exact production code (signature validation,
     idempotency ledger, settlement). */
  const callback = await buildSimulatorCallback(
    c.env,
    txnToGatewayTxn(txn),
    body.decision === 'approve' ? 'success' : 'failed'
  );
  const self = (c.env?.PUBLIC_BASE_URL ?? 'http://localhost:3001').replace(/\/$/, '');
  const res = await fetch(`${self}/api/v1/payments/webhooks/simulator`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(callback.body)
  });
  const json = (await res.json()) as { success: boolean; data?: { status?: string }; error?: { message?: string } };
  if (!json.success) {
    throw new AppError('INTERNAL_ERROR', `Simulator callback failed: ${json.error?.message ?? 'unknown'}`);
  }
  const final = await loadTxn(c.env.DB, txn.id);
  return ok(c, { redirect: billingUrl(c, txn.id, final.status), status: final.status });
});

function billingUrl(c: Context<AppEnv>, txnId: string, result: string): string {
  /* The frontend uses a hash router — the return must land on
     /#/app/billing with the txn params inside the hash. */
  return `${frontendBase(c)}/#/app/billing?txn=${encodeURIComponent(txnId)}&result=${encodeURIComponent(result)}`;
}

/* ═══════════════════════════════════════════════════════════════
   5. Webhooks — signed, hash-idempotent, public
   ═══════════════════════════════════════════════════════════════ */

payments.post('/webhooks/:gateway', async (c) => {
  const gateway = c.req.param('gateway');
  const rawBody = await c.req.text();
  const db = c.env.DB;
  const hash = await payloadHash(rawBody);

  /* Idempotency — exact duplicate payloads are acknowledged, not re-processed. */
  const seen = await db
    .prepare('SELECT * FROM gateway_webhook_events WHERE payload_hash = ?')
    .bind(hash)
    .first<{ id: string; transaction_id: string | null; status_after: string | null }>();
  if (seen) {
    return ok(c, { duplicate: true, transaction_id: seen.transaction_id, status: seen.status_after, note: 'payload already processed' });
  }

  let parsed: {
    valid: boolean;
    ourTxnId: string | null;
    gatewayRef: string | null;
    status: 'success' | 'failed' | 'pending';
    eventType: string;
    raw: Record<string, unknown>;
    reason?: string;
    requiresLookup?: boolean;
  };
  /* Kept for lookup-required callbacks (ConnectIPS / IME Pay): the
   * adapter's official server-side status API is the ONLY settlement
   * authority for unsigned callbacks. */
  let lookupAdapter: (typeof ADAPTERS)[GatewayCode] | null = null;
  let lookupCfg: Awaited<ReturnType<typeof loadGateway>> | null = null;

  if (gateway === 'simulator') {
    /* Dev simulator callback: HMAC over txn|status|amount with the
       simulator secret. In production this branch is unreachable. */
    if (!isDev(c)) {
      throw new AppError('FORBIDDEN', 'Simulator webhooks are disabled in production');
    }
    try {
      const raw = JSON.parse(rawBody) as {
        transaction_id?: string;
        status?: string;
        amount_npr?: number;
        signature?: string;
        reference?: string;
      };
      const expected = await simulatorSignature(c.env, raw.transaction_id ?? '', raw.status ?? '', raw.amount_npr ?? 0);
      const valid = Boolean(raw.signature) && raw.signature === expected;
      parsed = {
        valid,
        ourTxnId: raw.transaction_id ?? null,
        gatewayRef: raw.reference ?? null,
        status: raw.status === 'success' ? 'success' : raw.status === 'failed' ? 'failed' : 'pending',
        eventType: 'simulator-callback',
        raw,
        reason: valid ? undefined : 'signature mismatch'
      };
    } catch (e) {
      parsed = { valid: false, ourTxnId: null, gatewayRef: null, status: 'pending', eventType: 'simulator-callback', raw: {}, reason: `malformed: ${(e as Error).message}` };
    }
  } else {
    const adapter = ADAPTERS[gateway as GatewayCode];
    if (!adapter) throw new AppError('NOT_FOUND', `Unknown gateway '${gateway}'`);
    const headers: Record<string, string> = {};
    c.req.raw.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
    /* Webhooks arrive even when the admin temporarily disabled the
       gateway — load config without the enabled check. */
    const cfg = await loadGateway(db, c.env, gateway as GatewayCode, { requireEnabled: false });
    parsed = await adapter.parseWebhook(rawBody, headers, cfg);
    if (parsed.requiresLookup) {
      lookupAdapter = adapter;
      lookupCfg = cfg;
    }
  }

  /* Record every attempt (valid or not) in the ledger. */
  const eventId = uuid();
  let txn: TransactionRow | null = null;
  if (parsed.ourTxnId) {
    txn = await db
      .prepare('SELECT * FROM transactions WHERE id = ? OR (gateway_order_ref = ? AND gateway = ?)')
      .bind(parsed.ourTxnId, parsed.ourTxnId, gateway)
      .first<TransactionRow>();
  }
  const statusBefore = txn?.status ?? null;

  if (!parsed.valid) {
    await db
      .prepare(
        `INSERT INTO gateway_webhook_events (id, gateway, event_type, signature_valid, payload_hash, transaction_id, status_before, raw_body, error, received_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(eventId, gateway, parsed.eventType, 0, hash, txn?.id ?? null, statusBefore, rawBody.slice(0, 4000), parsed.reason ?? 'invalid', new Date().toISOString())
      .run();
    await logSecurityEvent(c.env.DB, {
      actorUserId: null,
      actorType: 'gateway',
      action: 'payments.webhook.signature_invalid',
      entityType: 'transaction',
      entityId: txn?.id ?? null,
      requestId: c.get('requestId') ?? null,
      context: { gateway, reason: parsed.reason, transaction_id: txn?.id ?? null }
    });
    throw new AppError('FORBIDDEN', `Webhook signature validation failed — ${parsed.reason ?? 'invalid payload'}`);
  }

  if (!txn) {
    await db
      .prepare(
        `INSERT INTO gateway_webhook_events (id, gateway, event_type, signature_valid, payload_hash, transaction_id, status_before, raw_body, error, received_at)
         VALUES (?,?,?,?,?,?,NULL,?,?,?)`
      )
      .bind(eventId, gateway, parsed.eventType, 1, hash, rawBody.slice(0, 4000), 'transaction not found', new Date().toISOString())
      .run();
    return ok(c, { accepted: true, note: 'signature valid but transaction not found', transaction_id: null });
  }

  if (txn.status !== 'pending') {
    await db
      .prepare(
        `INSERT INTO gateway_webhook_events (id, gateway, event_type, signature_valid, payload_hash, transaction_id, status_before, status_after, raw_body, processed_at, received_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(eventId, gateway, parsed.eventType, 1, hash, txn.id, statusBefore, txn.status, rawBody.slice(0, 4000), new Date().toISOString(), new Date().toISOString())
      .run();
    return ok(c, { accepted: true, duplicate_state: true, status: txn.status, note: `transaction already ${txn.status}` });
  }

  /* ── Settlement decision ────────────────────────────────────
     Signed callbacks (Khalti HMAC, eSewa HMAC, dev simulator) may
     settle directly. UNSIGNED callbacks (requiresLookup — ConnectIPS /
     Mobile Banking / IME Pay form returns) are settled ONLY after the
     provider's official server-side status API confirms success — a
     forged callback that merely claims SUCCESS can never activate a
     subscription or release a paid document. */
  let effectiveStatus = parsed.status;
  let settleRef = parsed.gatewayRef ?? `GW-${txn.id.slice(0, 8).toUpperCase()}`;
  let settleMethod: 'gateway_lookup' | 'gateway_signature' | 'sandbox_simulator' =
    gateway === 'simulator' ? 'sandbox_simulator' : 'gateway_signature';
  let lookupNote: string | undefined;

  if (parsed.requiresLookup && lookupAdapter && lookupCfg) {
    settleMethod = 'gateway_lookup';
    try {
      const lookup = await lookupAdapter.verify({ txn: txnToGatewayTxn(txn), cfg: lookupCfg });
      effectiveStatus = lookup.status;
      if (lookup.ref) settleRef = lookup.ref;
      lookupNote = `unsigned callback — confirmed via official status API (${lookup.status})`;
    } catch (e) {
      /* Lookup unreachable: NEVER settle on the claimed status alone. */
      effectiveStatus = 'pending';
      lookupNote = `unsigned callback — status API unreachable, left pending (${(e as Error).message.slice(0, 120)})`;
    }
  }

  let statusAfter = txn.status;
  if (effectiveStatus === 'success') {
    const settled = await settleTransaction(db, txn.id, {
      ref: settleRef,
      method: settleMethod,
      raw: parsed.raw
    });
    statusAfter = (settled.transaction as { status: string }).status;
  } else if (effectiveStatus === 'failed') {
    await failTransaction(db, txn.id, `Gateway reported failure (${parsed.eventType})`, parsed.raw);
    statusAfter = 'failed';
  }

  await db
    .prepare(
      `INSERT INTO gateway_webhook_events (id, gateway, event_type, signature_valid, payload_hash, transaction_id, status_before, status_after, raw_body, processed_at, received_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(eventId, gateway, parsed.eventType, 1, hash, txn.id, statusBefore, statusAfter, rawBody.slice(0, 4000), new Date().toISOString(), new Date().toISOString())
    .run();

  return ok(c, { accepted: true, transaction_id: txn.id, status: statusAfter, ...(lookupNote ? { note: lookupNote } : {}) });
});

/* ═══════════════════════════════════════════════════════════════
   6. Gateway return — server-side verification, then redirect
   ═══════════════════════════════════════════════════════════════ */

payments.get('/return/:gateway', async (c) => {
  const gateway = c.req.param('gateway');
  const txnId = c.req.query('txn');
  if (!txnId) throw new AppError('VALIDATION_ERROR', 'Missing txn parameter');
  const txn = await loadTxn(c.env.DB, txnId);

  if (txn.status === 'pending' && gateway !== 'simulator') {
    /* NEVER trust the redirect params — re-verify server-side. */
    try {
      const cfg = await loadGateway(c.env.DB, c.env, gateway as GatewayCode);
      await verifyAndSettle(c, txn, cfg);
    } catch {
      /* verification unreachable (sandbox without keys) — leave pending;
         the user can retry verification from the billing screen. */
    }
  }
  const final = await loadTxn(c.env.DB, txnId);
  return c.redirect(billingUrl(c, txnId, final.status));
});

/* ═══════════════════════════════════════════════════════════════
   7. Verification (auth) — the frontend's source of truth
   ═══════════════════════════════════════════════════════════════ */

payments.post('/:id/verify', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const txn = await loadTxn(c.env.DB, c.req.param('id'));
  if (txn.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this transaction');
  }

  /* Manual QR payments settle ONLY through an authorized admin's
     Verify decision (Payment Verification dashboard) — a user-side
     verify call never marks them successful. */
  if (txn.gateway !== 'manual' && txn.status === 'pending') {
    const cfg = await loadGateway(c.env.DB, c.env, txn.gateway as GatewayCode);
    await verifyAndSettle(c, txn, cfg);
  }

  const final = await loadTxn(c.env.DB, txn.id);
  const invoice = final.invoice_id
    ? ((await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(final.invoice_id).first<InvoiceRow>()) ?? null)
    : null;
  return ok(c, { transaction: final, invoice });
});

/* ── Admin reconciliation (payments.edit) ────────────────────── */

payments.post('/:id/reconcile', requireAuth, requirePermission('payments.edit'), async (c) => {
  const txn = await loadTxn(c.env.DB, c.req.param('id'));
  if (txn.status === 'pending') {
    const cfg = await loadGateway(c.env.DB, c.env, txn.gateway as GatewayCode);
    await verifyAndSettle(c, txn, cfg);
  }
  const final = await loadTxn(c.env.DB, txn.id);
  return ok(c, { transaction: final, note: txn.status === final.status ? 'no change' : `reconciled ${txn.status} → ${final.status}` });
});

/* ── ADMIN MANUAL VERIFICATION (Phase 2 §5) — payments.edit ────
   One-time service-card payments (and subscription purchases) that
   arrive through bank transfer / mobile banking counters cannot be
   auto-verified by a gateway webhook. An admin verifies the payment
   evidence here; only then does the settlement release the purchased
   document (generation stays blocked until the transaction is
   'success'). Idempotent: settling an already-successful transaction
   is a no-op; rejecting only affects pending sessions. */
const manualDecisionSchema = z.object({
  decision: z.enum(['verify', 'reject']),
  reference: z.string().max(120).optional(),
  note: z.string().max(500).optional()
});

payments.post('/:id/verify-manual', requireAuth, requirePermission('payments.edit'), async (c) => {
  const admin = c.get('user');
  if (!admin) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, manualDecisionSchema);
  const txn = await loadTxn(c.env.DB, c.req.param('id'));

  const ref = body.reference?.trim() || `MANUAL-${txn.id.slice(0, 8).toUpperCase()}`;
  const audit = {
    by_admin_id: admin.id,
    by_admin_email: admin.email ?? null,
    decision: body.decision,
    reference: ref,
    note: body.note ?? null,
    gateway: txn.gateway,
    amount_npr: txn.amount_npr,
    decided_at: new Date().toISOString()
  };

  if (txn.status !== 'pending') {
    if (txn.status === 'success') {
      /* Already settled — still route through settleTransaction: it
       * REPAIRS a partial settlement from an earlier crash (invoice
       * left unpaid / subscription never activated) before returning
       * the idempotent result. */
      const result = await settleTransaction(c.env.DB, txn.id, {
        ref: body.reference?.trim() || txn.gateway_txn_ref || `MANUAL-${txn.id.slice(0, 8).toUpperCase()}`,
        method: 'manual',
        raw: { ...audit, decision: 'reconcile-repair' }
      });
      return ok(c, {
        transaction: result.transaction,
        changed: false,
        repaired: (result as { repaired?: boolean }).repaired === true,
        note:
          (result as { repaired?: boolean }).repaired === true
            ? 'Payment was already settled — missing invoice/subscription effects have been repaired'
            : `Transaction already '${txn.status}' — nothing to ${body.decision}`
      });
    }
    return ok(c, {
      transaction: txn,
      changed: false,
      note: `Transaction already '${txn.status}' — nothing to ${body.decision}`
    });
  }

  if (body.decision === 'verify') {
    /* settles idempotently — activates subscriptions / releases the
       purchased document exactly once */
    const result = await settleTransaction(c.env.DB, txn.id, {
      ref,
      method: 'manual',
      raw: audit
    });
    return ok(c, {
      transaction: result.transaction,
      changed: result.changed,
      note: result.changed
        ? 'Payment verified by admin — purchased document released'
        : 'Payment was already settled'
    });
  }

  const failed = await failTransaction(c.env.DB, txn.id, body.note ? `Admin rejected: ${body.note}` : 'Admin rejected the payment evidence', audit);
  return ok(c, { transaction: failed, changed: true, note: 'Payment rejected by admin — purchase session closed' });
});

/* ═══════════════════════════════════════════════════════════════
   7b. Manual QR payment — Transaction ID submission (Phase 3 §4).
   After scanning the active Khalti QR and paying in the app, the
   payer submits their Transaction ID / reference number (plus an
   optional payment date and screenshot). The payment stays
   'pending' = Pending Verification until an authorized admin
   verifies it in the Payment Verification dashboard.
   Accepts multipart/form-data (with optional proof file) or JSON.
   ═══════════════════════════════════════════════════════════════ */

const PROOF_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf']);

async function loadManualTxn(db: D1Database, id: string): Promise<ManualTxnRow> {
  const txn = await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(id).first<ManualTxnRow>();
  if (!txn) throw new AppError('NOT_FOUND', `Transaction '${id}' not found`);
  return txn;
}

payments.post('/manual/:id/submit', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  const txn = await loadManualTxn(db, c.req.param('id'));
  if (txn.user_id !== user.id) {
    throw new AppError('FORBIDDEN', 'You do not have access to this payment');
  }
  if (txn.gateway !== 'manual') {
    throw new AppError('CONFLICT', 'This payment session is not a manual QR payment');
  }
  if (txn.status !== 'pending') {
    throw new AppError('CONFLICT', `This payment is already '${txn.status}' — nothing to submit`);
  }
  if (txn.manual_submitted_at) {
    throw new AppError('CONFLICT', 'Your Transaction ID is already submitted — this payment is in the verification queue');
  }

  const settings = await activeQrSettings(db);
  if (!settings) {
    throw new AppError('CONFLICT', 'QR payment is no longer available — please contact the administrator');
  }

  /* Parse the submission — multipart (with optional screenshot) or JSON. */
  let transactionId = '';
  let paidAt: string | null = null;
  let proofFile: File | null = null;

  const contentType = c.req.header('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    transactionId = String(form.get('transaction_id') ?? '').trim();
    const paidAtRaw = String(form.get('paid_at') ?? '').trim();
    if (paidAtRaw) {
      const d = new Date(paidAtRaw);
      if (Number.isNaN(d.getTime())) throw new AppError('VALIDATION_ERROR', 'Invalid payment date');
      paidAt = d.toISOString();
    }
    const file = form.get('proof');
    if (file instanceof File && file.size > 0) proofFile = file;
  } else {
    const body = await parseJsonBody(
      c,
      z.object({
        transaction_id: z.string().min(4, 'Transaction ID must be at least 4 characters').max(80),
        paid_at: z.string().max(30).optional()
      })
    );
    transactionId = body.transaction_id.trim();
    if (body.paid_at) {
      const d = new Date(body.paid_at);
      if (Number.isNaN(d.getTime())) throw new AppError('VALIDATION_ERROR', 'Invalid payment date');
      paidAt = d.toISOString();
    }
  }

  if (!transactionId || transactionId.length < 4) {
    throw new AppError('VALIDATION_ERROR', 'Transaction ID is required (at least 4 characters)');
  }
  if (settings.screenshot_required === 1 && !proofFile) {
    throw new AppError('VALIDATION_ERROR', 'A payment screenshot is required — please attach your payment confirmation');
  }

  /* A Transaction ID can never be reused for a different payment
     request (spec §4/§12) — gateway_txn_ref is UNIQUE in the DB. */
  const duplicate = await db
    .prepare('SELECT id, user_id FROM transactions WHERE gateway_txn_ref = ? AND id != ?')
    .bind(transactionId, txn.id)
    .first<{ id: string; user_id: string }>();
  if (duplicate) {
    throw new AppError('CONFLICT', 'This Transaction ID has already been used for another payment request');
  }

  /* Optional proof screenshot → R2 storage. */
  let proofKey: string | null = null;
  let proofName: string | null = null;
  if (proofFile) {
    const { ext, mime } = validateUpload(proofFile);
    if (!PROOF_EXTS.has(ext)) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', `Payment proof must be an image or PDF — allowed: ${[...PROOF_EXTS].join(', ')}`);
    }
    await verifyUploadContent(proofFile, ext);
    proofKey = `payments/proofs/${txn.id}/${uuid()}-${safeFileName(proofFile.name)}`;
    await c.env.BUCKET.put(proofKey, await proofFile.arrayBuffer(), { httpMetadata: { contentType: mime } });
    proofName = proofFile.name;
  }

  /* The guarded UPDATE makes double submissions impossible even under
     concurrent requests: only the first writer wins. A concurrent
     loser hits the gateway_txn_ref UNIQUE constraint — mapped to a
     clean 409 instead of a server error (spec §12). */
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE transactions
          SET gateway_txn_ref = ?, manual_submitted_at = ?, manual_paid_at = ?,
              manual_proof_key = ?, manual_proof_name = ?, updated_at = ?
        WHERE id = ? AND status = 'pending' AND manual_submitted_at IS NULL`
    )
    .bind(transactionId, now, paidAt, proofKey, proofName, now, txn.id)
    .run()
    .catch((e: Error) => {
      if (String(e?.message ?? e).includes('UNIQUE')) {
        throw new AppError('CONFLICT', 'This Transaction ID has already been used for another payment request');
      }
      throw e;
    });
  if (res.meta.changes === 0) {
    throw new AppError('CONFLICT', 'Transaction ID already submitted — this payment is already in the verification queue');
  }

  /* Pending-Verification notification (exact Phase 3 §5 copy). */
  await notifyUser(db, txn.user_id, {
    type: 'payment.manual.pending',
    title: { en: 'Payment submitted for verification', ne: 'भुक्तानी प्रमाणीकरणका लागि पेश भयो' },
    body: MANUAL_PENDING_MESSAGE,
    channels: ['in_app'],
    data: { transaction_id: txn.id, amount_npr: txn.amount_npr, invoice_id: txn.invoice_id, document_id: txn.document_id }
  });
  await logSecurityEvent(db, {
    actorUserId: user.id,
    action: 'payments.manual.submitted',
    entityType: 'transaction',
    entityId: txn.id,
    context: { gateway_txn_ref: transactionId, amount_npr: txn.amount_npr, proof: proofKey ? 'attached' : 'none' }
  });

  const final = await loadManualTxn(db, txn.id);
  return ok(
    c,
    {
      transaction: final,
      status: 'pending_verification',
      message: MANUAL_PENDING_MESSAGE
    },
    null,
    201
  );
});

/* ── GET /payments/manual/:id — submission status for the payer ──
   Powers the QR payment panel: pending (not submitted yet),
   pending_verification (submitted, awaiting admin), success
   (admin verified) or failed (admin rejected, with reason). */
payments.get('/manual/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const txn = await loadManualTxn(c.env.DB, c.req.param('id'));
  if (txn.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this payment');
  }
  const invoice = txn.invoice_id
    ? ((await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(txn.invoice_id).first<InvoiceRow>()) ?? null)
    : null;
  return ok(c, {
    transaction: txn,
    invoice,
    status:
      txn.status === 'success'
        ? 'verified'
        : txn.status === 'failed'
          ? 'rejected'
          : txn.manual_submitted_at
            ? 'pending_verification'
            : 'awaiting_submission'
  });
});

/* ── GET /payments/proof/:key — payment screenshot (owner/admin) ── */
payments.get('/proof/:key', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const key = decodeURIComponent(c.req.param('key'));
  const txn = await c.env.DB
    .prepare('SELECT id, user_id FROM transactions WHERE manual_proof_key = ?')
    .bind(key)
    .first<{ id: string; user_id: string }>();
  if (!txn) throw new AppError('NOT_FOUND', 'Payment proof not found');
  /* Payment proofs are visible to the owner and to the staff who work
   * the payment pipeline: super_admin / users.view (all records) plus
   * the payments.view / payments.edit permission holders (verification
   * dashboard operators — the proof screenshot is their evidence). */
  const paymentStaff = hasPermission(user, 'payments.view') || hasPermission(user, 'payments.edit');
  if (txn.user_id !== user.id && !canAccessAllRecords(user) && !paymentStaff) {
    throw new AppError('FORBIDDEN', 'You do not have access to this payment proof');
  }
  const object = await c.env.BUCKET.get(key);
  if (!object) throw new AppError('NOT_FOUND', 'Payment proof file is missing from storage');
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': `inline; filename="payment-proof"`,
      'Cache-Control': 'private, max-age=300',
      'X-API-Version': c.env?.API_VERSION ?? 'v1',
      'X-Request-Id': c.get('requestId') ?? '',
      'X-Content-Type-Options': 'nosniff'
    }
  });
});

/* ═══════════════════════════════════════════════════════════════
   8. Transactions & invoices
   ═══════════════════════════════════════════════════════════════ */

payments.get('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const sort = parseSort(c, PAYMENT_SORT_WHITELIST);
  const status = c.req.query('status');
  const gateway = c.req.query('gateway');

  const where: string[] = [canAccessAllRecords(user) ? '1=1' : 'user_id = ?'];
  const params: unknown[] = canAccessAllRecords(user) ? [] : [user.id];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (gateway) {
    where.push('gateway = ?');
    params.push(gateway);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM transactions WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;
  const order = orderClause(sort, 'ORDER BY created_at DESC');
  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM transactions WHERE ${whereSql} ${order} LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all<TransactionRow>()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

payments.get('/invoices', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const sort = parseSort(c, INVOICE_SORT_WHITELIST);
  const status = c.req.query('status');

  const where: string[] = [canAccessAllRecords(user) ? '1=1' : 'user_id = ?'];
  const params: unknown[] = canAccessAllRecords(user) ? [] : [user.id];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM invoices WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;
  const order = orderClause(sort, 'ORDER BY created_at DESC');
  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM invoices WHERE ${whereSql} ${order} LIMIT ? OFFSET ?`)
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;

  return ok(c, rows, buildMeta(p, total));
});

/* ── Invoice detail ──────────────────────────────────────────── */

payments.get('/invoices/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const invoice = await c.env.DB
    .prepare('SELECT * FROM invoices WHERE id = ? OR invoice_no = ?')
    .bind(c.req.param('id'), c.req.param('id'))
    .first<InvoiceRow>();
  if (!invoice) throw new AppError('NOT_FOUND', 'Invoice not found');
  if (invoice.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this invoice');
  }
  const [txns, userRow, subscription] = await Promise.all([
    c.env.DB.prepare('SELECT id, gateway, amount_npr, status, gateway_txn_ref, created_at, verified_at FROM transactions WHERE invoice_id = ? ORDER BY created_at DESC').bind(invoice.id).all(),
    c.env.DB.prepare('SELECT full_name, email FROM users WHERE id = ?').bind(invoice.user_id).first<{ full_name: string; email: string | null }>(),
    invoice.subscription_id
      ? c.env.DB.prepare('SELECT s.*, p.slug AS plan_slug FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE s.id = ?').bind(invoice.subscription_id).first()
      : Promise.resolve(null)
  ]);
  return ok(c, {
    invoice: { ...invoice, line_items: parseJson<LineItem[]>(invoice.line_items_json, []) },
    transactions: txns.results,
    user: userRow,
    subscription
  });
});

/* ── Invoice + receipt PDF documents ─────────────────────────── */

function money(n: number): string {
  return `रु ${n.toLocaleString('en-IN')}`;
}

async function invoicePdf(c: Context<AppEnv>, invoice: InvoiceRow, opts: { receipt: boolean }): Promise<Response> {
  const db = c.env.DB;
  const userRow = await db
    .prepare('SELECT full_name, email, phone FROM users WHERE id = ?')
    .bind(invoice.user_id)
    .first<{ full_name: string; email: string | null; phone: string | null }>();
  const lines = parseJson<LineItem[]>(invoice.line_items_json, []);
  const description = invoice.description_json ? parseJson<{ en: string; ne: string }>(invoice.description_json, { en: '', ne: '' }) : null;
  const txn = invoice.receipt_no
    ? await db
        .prepare('SELECT gateway, gateway_txn_ref, verified_at FROM transactions WHERE invoice_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1')
        .bind(invoice.id, 'success')
        .first<{ gateway: string; gateway_txn_ref: string | null; verified_at: string | null }>()
    : null;

  const rows = lines.length
    ? lines
        .map(
          (l) =>
            `<tr><td>${escapeHtml(l.label)}${l.label_ne ? ` — ${escapeHtml(l.label_ne)}` : ''}</td><td class="r">${money(l.amount_npr)}</td></tr>`
        )
        .join('')
    : `<tr><td>Subscription / services</td><td class="r">${money(invoice.subtotal_npr)}</td></tr>`;

  const stamp =
    opts.receipt && invoice.status === 'paid'
      ? `<div class="stamp">PAID / भुक्तानी भयो</div>`
      : invoice.status === 'refunded'
        ? `<div class="stamp refund">REFUNDED / फिर्ता</div>`
        : `<div class="stamp unpaid">UNPAID / बाँकी</div>`;

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${opts.receipt ? 'Receipt' : 'Invoice'} ${escapeHtml(invoice.invoice_no)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: 'Mukta', 'Noto Sans Devanagari', sans-serif; color: #14212b; font-size: 11pt; }
  h1 { font-size: 17pt; margin: 0; }
  .head { display: flex; justify-content: space-between; border-bottom: 2.5pt solid #0f766e; padding-bottom: 8pt; }
  .brand { color: #0f766e; font-weight: 800; font-size: 14pt; }
  .muted { color: #64748b; }
  table { width: 100%; border-collapse: collapse; margin-top: 12pt; }
  td, th { padding: 6pt 8pt; border-bottom: 0.6pt solid #d8e0e6; text-align: left; }
  .r { text-align: right; }
  .total { font-size: 13pt; font-weight: 800; border-top: 1.6pt solid #14212b; }
  .stamp { margin-top: 16pt; padding: 8pt 14pt; display: inline-block; border: 2.5pt solid #0f766e; color: #0f766e; font-weight: 800; letter-spacing: 2pt; transform: rotate(-4deg); }
  .stamp.unpaid { border-color: #b45309; color: #b45309; }
  .stamp.refund { border-color: #be123c; color: #be123c; }
  .kv td { border: none; padding: 2pt 8pt 2pt 0; }
</style></head>
<body>
  <div class="head">
    <div>
      <div class="brand">eKagajSetu कागजसेतु</div>
      <div class="muted">Government document automation · Nepal</div>
    </div>
    <div style="text-align:right">
      <h1>${opts.receipt ? 'PAYMENT RECEIPT / भुक्तानी रसिद' : 'TAX INVOICE / बिल'}</h1>
      <div class="muted">${escapeHtml(invoice.invoice_no)}${invoice.receipt_no && opts.receipt ? ` · Receipt ${escapeHtml(invoice.receipt_no)}` : ''}</div>
    </div>
  </div>
  <table class="kv">
    <tr><td class="muted">Billed to</td><td><b>${escapeHtml(userRow?.full_name ?? '—')}</b> · ${escapeHtml(userRow?.email ?? '—')}${userRow?.phone ? ` · ${escapeHtml(userRow.phone)}` : ''}</td></tr>
    <tr><td class="muted">Issued</td><td>${invoice.issued_at ? new Date(invoice.issued_at).toISOString().slice(0, 10) : '—'}</td></tr>
    ${opts.receipt && invoice.paid_at ? `<tr><td class="muted">Paid</td><td>${new Date(invoice.paid_at).toISOString().slice(0, 10)} · ${escapeHtml(txn?.gateway ?? '—')}${txn?.gateway_txn_ref ? ` · Ref ${escapeHtml(txn.gateway_txn_ref)}` : ''}</td></tr>` : ''}
    ${description ? `<tr><td class="muted">Description</td><td>${escapeHtml(description.en)}</td></tr>` : ''}
  </table>
  <table>
    <thead><tr><th>Item / विवरण</th><th class="r">Amount</th></tr></thead>
    <tbody>
      ${rows}
      <tr><td class="r">Subtotal</td><td class="r">${money(invoice.subtotal_npr)}</td></tr>
      ${invoice.discount_npr > 0 ? `<tr><td class="r">Discount${invoice.coupon_code ? ` (${escapeHtml(invoice.coupon_code)})` : ''}</td><td class="r">− ${money(invoice.discount_npr)}</td></tr>` : ''}
      <tr class="total"><td class="r">Total (VAT inclusive)</td><td class="r">${money(invoice.total_npr)}</td></tr>
      ${invoice.refunded_npr > 0 ? `<tr><td class="r">Refunded</td><td class="r">− ${money(invoice.refunded_npr)}</td></tr>` : ''}
    </tbody>
  </table>
  ${stamp}
  <p class="muted" style="margin-top:20pt">This is a computer-generated document from the eKagajSetu platform. / कागजसेतुबाट स्वचालित रूपमा उत्पादित।</p>
</body></html>`;

  const bytes = await renderPdf(html, c.env);
  const filename = `${opts.receipt ? 'receipt' : 'invoice'}-${invoice.invoice_no}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-API-Version': c.env?.API_VERSION ?? 'v1',
      'X-Request-Id': c.get('requestId') ?? '',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

payments.get('/invoices/:id/download', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const invoice = await c.env.DB
    .prepare('SELECT * FROM invoices WHERE id = ? OR invoice_no = ?')
    .bind(c.req.param('id'), c.req.param('id'))
    .first<InvoiceRow>();
  if (!invoice) throw new AppError('NOT_FOUND', 'Invoice not found');
  if (invoice.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this invoice');
  }
  return invoicePdf(c, invoice, { receipt: false });
});

payments.get('/receipts/:invoiceId/download', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const invoice = await c.env.DB
    .prepare('SELECT * FROM invoices WHERE id = ? OR invoice_no = ?')
    .bind(c.req.param('invoiceId'), c.req.param('invoiceId'))
    .first<InvoiceRow>();
  if (!invoice) throw new AppError('NOT_FOUND', 'Invoice not found');
  if (invoice.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this receipt');
  }
  if (invoice.status !== 'paid' && invoice.status !== 'refunded') {
    throw new AppError('CONFLICT', 'Receipts are only available for paid invoices');
  }
  return invoicePdf(c, invoice, { receipt: true });
});

/* ═══════════════════════════════════════════════════════════════
   9. CSV financial statement
   ═══════════════════════════════════════════════════════════════ */

payments.get('/statement', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;
  const from = c.req.query('from');
  const to = c.req.query('to');
  const all = canAccessAllRecords(user) && c.req.query('scope') === 'all';

  const where: string[] = [all ? '1=1' : 'user_id = ?'];
  const params: unknown[] = all ? [] : [user.id];
  if (from) {
    where.push('created_at >= ?');
    params.push(`${from}T00:00:00.000Z`);
  }
  if (to) {
    where.push('created_at <= ?');
    params.push(`${to}T23:59:59.999Z`);
  }
  const whereSql = where.join(' AND ');

  const txns = (
    await db
      .prepare(
        `SELECT t.*, i.invoice_no, i.kind AS invoice_kind, u.email AS user_email
           FROM transactions t
           LEFT JOIN invoices i ON i.id = t.invoice_id
           LEFT JOIN users u ON u.id = t.user_id
          WHERE ${whereSql.replace(/user_id/g, 't.user_id').replace(/created_at/g, 't.created_at')}
          ORDER BY t.created_at ASC`
      )
      .bind(...params)
      .all<{
        id: string;
        invoice_no: string | null;
        invoice_kind: string | null;
        user_email: string | null;
        gateway: string;
        amount_npr: number;
        status: string;
        refunded_npr: number;
        created_at: string;
      }>()
  ).results;

  const refundRows = (
    await db
      .prepare(
        `SELECT r.*, t.gateway, i.invoice_no, u.email AS user_email
           FROM refunds r
           JOIN transactions t ON t.id = r.transaction_id
           LEFT JOIN invoices i ON i.id = r.invoice_id
           LEFT JOIN users u ON u.id = r.user_id
          WHERE ${whereSql.replace(/user_id/g, 'r.user_id').replace(/created_at/g, 'r.created_at')}
          ORDER BY r.created_at ASC`
      )
      .bind(...params)
      .all<{
        id: string;
        invoice_no: string | null;
        user_email: string | null;
        gateway: string;
        amount_npr: number;
        status: string;
        created_at: string;
      }>()
  ).results;

  const csvLines: string[] = [];
  for (const t of txns) {
    csvLines.push(
      [t.created_at, 'payment', t.invoice_no ?? '', t.user_email ?? '', t.gateway, t.status, t.amount_npr, t.refunded_npr]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
  }
  for (const r of refundRows) {
    csvLines.push(
      [r.created_at, 'refund', r.invoice_no ?? '', r.user_email ?? '', r.gateway, r.status, r.amount_npr, 0]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
  }

  const header = 'date,type,invoice,user,gateway,status,amount_npr,refunded_npr';
  const totalPaid = txns.filter((t) => t.status === 'success').reduce((s, t) => s + t.amount_npr, 0);
  const totalRefunded = refundRows.filter((r) => r.status === 'processed').reduce((s, r) => s + r.amount_npr, 0);
  const summary = `"TOTALS",,,,,"collected=${totalPaid},refunded=${totalRefunded},net=${totalPaid - totalRefunded}"`;

  return new Response(`${header}\n${csvLines.join('\n')}\n${summary}\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ekagajsetu-statement-${new Date().toISOString().slice(0, 10)}.csv"`,
      'X-API-Version': c.env?.API_VERSION ?? 'v1',
      'X-Request-Id': c.get('requestId') ?? ''
    }
  });
});

/* ═══════════════════════════════════════════════════════════════
   10. Refunds
   ═══════════════════════════════════════════════════════════════ */

const refundRequestSchema = z.object({
  reason: z.string().min(3).max(500)
});

payments.post('/:id/refund', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, refundRequestSchema);
  const txn = await loadTxn(c.env.DB, c.req.param('id'));
  if (txn.user_id !== user.id && !canAccessAllRecords(user)) {
    throw new AppError('FORBIDDEN', 'You do not have access to this transaction');
  }
  if (txn.status !== 'success' && txn.status !== 'refunded') {
    throw new AppError('CONFLICT', 'Only successful transactions can be refunded');
  }
  const already = await c.env.DB
    .prepare(`SELECT COALESCE(SUM(amount_npr), 0) AS n FROM refunds WHERE transaction_id = ? AND status IN ('requested','approved','processed')`)
    .bind(txn.id)
    .first<{ n: number }>();
  if ((already?.n ?? 0) > 0) {
    throw new AppError('CONFLICT', 'A refund request already exists for this transaction');
  }
  const id = uuid();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO refunds (id, transaction_id, invoice_id, user_id, amount_npr, reason, status, requested_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?, 'requested', ?, ?, NULL)`
    )
    .bind(id, txn.id, txn.invoice_id, txn.user_id, txn.amount_npr, body.reason, user.id, now)
    .run();
  const refund = await c.env.DB.prepare('SELECT * FROM refunds WHERE id = ?').bind(id).first();
  return ok(c, refund, null, 201);
});

payments.get('/refunds', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const p = parsePagination(c);
  const status = c.req.query('status');
  const all = canAccessAllRecords(user);

  const where: string[] = [all ? '1=1' : 'r.user_id = ?'];
  const params: unknown[] = all ? [] : [user.id];
  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }
  const whereSql = where.join(' AND ');
  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM refunds r WHERE ${whereSql}`)
        .bind(...params)
        .first<{ n: number }>()
    )?.n ?? 0;
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT r.*, t.gateway, t.gateway_txn_ref, t.amount_npr AS txn_amount, i.invoice_no, u.email AS user_email, u.full_name AS user_name
           FROM refunds r
           JOIN transactions t ON t.id = r.transaction_id
           LEFT JOIN invoices i ON i.id = r.invoice_id
           LEFT JOIN users u ON u.id = r.user_id
          WHERE ${whereSql}
          ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(...params, p.perPage, p.offset)
      .all()
  ).results;
  return ok(c, rows, buildMeta(p, total));
});

/* ═══════════════════════════════════════════════════════════════
   11. Coupon validation (checkout preview)
   ═══════════════════════════════════════════════════════════════ */

const couponPreviewSchema = z.object({
  code: z.string().min(1).max(60),
  amount_npr: z.number().int().min(0).optional(),
  plan_id: z.string().optional(),
  service_id: z.string().optional()
});

payments.post('/coupons/validate', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const body = await parseJsonBody(c, couponPreviewSchema);

  let amount = body.amount_npr ?? 0;
  let planSlug: string | null = null;
  let serviceSlug: string | null = null;
  if (body.plan_id) {
    const plan = await c.env.DB
      .prepare('SELECT slug, price_monthly FROM subscription_plans WHERE id = ? OR slug = ?')
      .bind(body.plan_id, body.plan_id)
      .first<{ slug: string; price_monthly: number }>();
    if (plan) {
      planSlug = plan.slug;
      if (amount === 0) amount = plan.price_monthly;
    }
  }
  if (body.service_id) {
    const service = await c.env.DB
      .prepare('SELECT slug, price_npr FROM services WHERE id = ? OR slug = ?')
      .bind(body.service_id, body.service_id)
      .first<{ slug: string; price_npr: number }>();
    if (service) {
      serviceSlug = service.slug;
      if (amount === 0) amount = service.price_npr;
    }
  }

  const breakdown = await computePrice(c.env.DB, user.id, {
    amountNpr: amount,
    planSlug,
    serviceSlug,
    couponCode: body.code
  });
  return ok(c, {
    valid: true,
    code: body.code,
    discount_npr: breakdown.couponDiscountNpr,
    total_npr: breakdown.totalNpr,
    description: breakdown.coupon?.description ?? null
  });
});

/* ── Shared HTML page helper ─────────────────────────────────── */

function htmlPage(c: Context<AppEnv>, title: string, bodyHtml: string, status: 200 | 302 = 200, noindex = true): Response {
  return c.html(
    `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
${noindex ? '<meta name="robots" content="noindex">' : ''}
<style>
  body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; background:#f4f7f7; color:#14212b; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
  .box { background:#fff; border:1px solid #d8e0e6; border-radius:14px; padding:28px 30px; max-width:460px; width:92%; box-shadow:0 18px 50px -30px rgba(20,33,43,.35); }
  table { width:100%; border-collapse:collapse; margin:14px 0; }
  td { padding:6px 4px; border-bottom:1px solid #edf2f4; font-size:14px; }
  .muted { color:#64748b; font-size:12px; }
  .btns { display:flex; gap:10px; margin-top:16px; flex-wrap:wrap; }
  button { flex:1; padding:11px 14px; border-radius:10px; border:1px solid #cbd5dd; background:#fff; font-weight:700; cursor:pointer; font-size:13px; min-width:110px; }
  button.ok { background:#0f766e; border-color:#0f766e; color:#fff; }
  button.bad { background:#be123c; border-color:#be123c; color:#fff; }
  code { background:#f1f5f7; padding:2px 6px; border-radius:6px; font-size:11px; }
  a { color:#0f766e; font-weight:700; }
</style></head>
<body>${bodyHtml}</body></html>`,
    status
  );
}

export default payments;
