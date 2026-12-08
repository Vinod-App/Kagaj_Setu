/* ═══════════════════════════════════════════════════════════════
   lib/service-generation-gate.ts — Phase 2 billing gate for the
   visitor-driven per-service generator endpoints
   (POST /<service>/generate — the dedicated generator screens).

   These endpoints render a document straight from the submitted
   form payload without a generated_documents row. Before this
   gate existed they were completely open — no auth, no quota, no
   watermark, no payment — which bypassed the entire Phase 1–3
   billing model. The gate applies the SAME rules as the document
   pipeline (/documents/:id/generate):

     1. requireAuth (applied by the route) — a valid login.
     2. checkServiceEntitlement — active subscribers generate
        inside their plan quota (Daily 5 / Monthly 150, both Free
        and Paid cards, no per-document fee); Free-tier users get
        the 1-document-per-Nepal-day free window with the
        KagajSetu watermark.
     3. One-time service purchase — a VERIFIED (admin-settled)
        purchase of this service card unlocks exactly ONE further
        generation of it (the purchase is consumed by the first
        successful generation after it settled).
     4. Atomic quota reservation — the reservation re-checks the
        quota window inside the same SQL statement, so parallel
        generations can never exceed the plan limit.
     5. PAYMENT_REQUIRED (402) responses carry the same details
        shape the Wizard paywall consumes (requires_payment,
        amount_npr, service_slug), so the frontend can open the
        Khalti QR purchase panel.

   Usage:
     const gate = await openServiceGenerationGate(c, 'court-plaint');
     let bytes: Uint8Array;
     try {
       bytes = await gate.markBytes(await buildXDocx(payload));
       await gate.finish();          // quota consumed, purchase consumed
     } catch (e) {
       await gate.fail();            // failed render — never consumes quota
       throw e;
     }
   ═══════════════════════════════════════════════════════════════ */
import type { Context } from 'hono';
import type { AppEnv, D1Database } from '../types';
import { AppError } from './errors';
import {
  checkServiceEntitlement,
  confirmGenerationReservation,
  releaseGenerationReservation,
  reserveGenerationSlot,
  type ServicePricingRow
} from './billing';
import { injectDocxTextWatermark } from './engine/watermark';

export interface ServiceGenerationGate {
  /** True when the Free-tier output must carry the watermark. */
  watermark: boolean;
  /** Mark the rendered bytes with the KagajSetu watermark when the
   *  tier requires it. Never throws — on an unrecognizable package
   *  the original bytes are returned untouched. */
  markBytes(bytes: Uint8Array): Promise<Uint8Array>;
  /** Successful generation — confirms the quota reservation (the
   *  slot is permanently consumed; a one-time service purchase is
   *  considered consumed from this moment too). */
  finish(): Promise<void>;
  /** Failed render — releases the reservation; never consumes quota
   *  and never consumes a one-time purchase. */
  fail(): Promise<void>;
}

/** Find a settled (admin-verified) one-time purchase of this service
 *  card that has not been consumed by a generation yet. */
async function findUnconsumedServicePurchase(
  db: D1Database,
  userId: string,
  serviceId: string | null,
  serviceSlug: string
): Promise<boolean> {
  if (!serviceId) return false;
  const row = await db
    .prepare(
      `SELECT t.id AS txn_id
         FROM transactions t
         JOIN invoices i ON i.id = t.invoice_id
        WHERE t.user_id = ? AND t.status = 'success' AND i.kind = 'document'
          AND i.line_items_json LIKE ?
          AND NOT EXISTS (
            SELECT 1 FROM usage_records u
             WHERE u.user_id = ? AND u.service_id = ?
               AND u.usage_type = 'document_generated'
               AND u.created_at >= COALESCE(t.verified_at, t.updated_at)
          )
        ORDER BY t.created_at DESC LIMIT 1`
    )
    .bind(userId, `%"service_slug":"${serviceSlug}"%`, userId, serviceId)
    .first<{ txn_id: string }>();
  return Boolean(row);
}

/**
 * Open the billing gate for a per-service generation. Throws the
 * same AppError shapes the document pipeline throws (PAYMENT_REQUIRED
 * → HTTP 402 with frontend-ready details) when the user may not
 * generate; returns the gate handle on success.
 */
export async function openServiceGenerationGate(
  c: Context<AppEnv>,
  serviceSlug: string
): Promise<ServiceGenerationGate> {
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');
  const db = c.env.DB;

  const svc = await db
    .prepare('SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE slug = ?')
    .bind(serviceSlug)
    .first<ServicePricingRow>();
  /* Services whose generator exists but carry no service card are
   * treated as free-tier documents (1/day + watermark) — fail-safe. */
  const service: ServicePricingRow = svc ?? {
    id: '',
    slug: serviceSlug,
    is_free: 1,
    price_npr: 0,
    pricing_type: 'free',
    unlimited_free: 0
  };

  const entitlement = await checkServiceEntitlement(db, user.id, service);

  if (!entitlement.allowed) {
    if (entitlement.requiresPayment) {
      /* A verified one-time purchase of this service card unlocks one
       * generation without a further charge (§5 one-time document
       * payment — released only after admin verification). */
      const purchased = await findUnconsumedServicePurchase(db, user.id, service.id, service.slug);
      if (!purchased) {
        throw new AppError('PAYMENT_REQUIRED', entitlement.reason, {
          details: {
            requires_payment: true,
            amount_npr: entitlement.priceNpr,
            service_slug: service.slug,
            pricing_type: service.pricing_type
          }
        });
      }
      /* Purchased — generate without watermark and without the
       * plan-quota guard (the purchase itself was the consideration).
       * The confirmed usage record this gate writes is what CONSUMES
       * the one-time purchase (a later generation finds no
       * unconsumed purchase left). */
      return makeGate(db, user.id, service.id, service.slug, {
        watermark: false,
        documentType: entitlement.documentType,
        guard: null
      });
    }
    /* subscribe_required / quota_exceeded / free_limit_reached */
    throw new AppError('PAYMENT_REQUIRED', entitlement.reason, {
      details: {
        requires_payment: false,
        action: entitlement.reasonCode === 'subscribe_required' ? 'subscribe' : 'upgrade',
        service_slug: service.slug,
        pricing_type: service.pricing_type
      }
    });
  }

  return makeGate(db, user.id, service.id, service.slug, {
    watermark: entitlement.watermark,
    documentType: entitlement.documentType,
    guard: entitlement.quotaWindow ?? null
  });
}

function makeGate(
  db: D1Database,
  userId: string,
  serviceId: string | null,
  serviceSlug: string,
  opts: { watermark: boolean; documentType: 'free' | 'advanced'; guard: Parameters<typeof reserveGenerationSlot>[1]['guard'] }
): ServiceGenerationGate {
  let reservationId: string | null | undefined;
  let opened = false;

  const open = async (): Promise<void> => {
    if (opened) return;
    reservationId = await reserveGenerationSlot(db, {
      userId,
      serviceId,
      documentId: null,
      documentType: opts.documentType,
      guard: opts.guard
    });
    if (reservationId === null) {
      throw new AppError(
        'PAYMENT_REQUIRED',
        `Quota reached — a concurrent request just consumed the last document slot in your plan window. Already-generated documents remain yours to re-download; retry later or upgrade your plan.`,
        {
          details: {
            requires_payment: false,
            action: 'upgrade',
            service_slug: serviceSlug
          }
        }
      );
    }
    opened = true;
  };

  return {
    get watermark() {
      return opts.watermark;
    },
    async markBytes(bytes) {
      await open();
      if (!opts.watermark) return bytes;
      try {
        return await injectDocxTextWatermark(bytes);
      } catch {
        return bytes; /* unrecognizable package — never break the render */
      }
    },
    async finish() {
      if (reservationId) {
        await confirmGenerationReservation(db, reservationId).catch(() => undefined);
        reservationId = null;
      }
    },
    async fail() {
      if (reservationId) {
        await releaseGenerationReservation(db, reservationId).catch(() => undefined);
        reservationId = null;
      }
    }
  };
}
