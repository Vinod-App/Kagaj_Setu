/* ═══════════════════════════════════════════════════════════════
   Phase 6 — subscription, pricing & payment hooks.

   User side: gateway catalogue, billing overview (plan + usage),
   invoices, transactions, payment initiation → hosted checkout →
   server-side verification, subscription lifecycle mutations,
   coupon validation, refunds, downloadable statements.

   Admin side: plans / coupons / discounts / pricing-items / service
   pricing / gateway configuration CRUD, billing stats, refunds
   workflow, webhook ledger, reconciliation.

   Design rule: prices and limits ALWAYS come from the database —
   the bundled prototype dictionary is used only as first-paint
   placeholder data, exactly like every other hook in the app.
   ═══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api, apiUrl, type PaginationMeta } from "./client";
import { PAYMENTS, PLANS, type Bi } from "@/arena/lib/data";

const STALE_TIME = 60 * 1000;

/* ── Shared types ───────────────────────────────────────────── */

export type PricingType = "free" | "paid" | "subscription_included" | "pay_per_document";

export interface PaymentMethod {
  id: string;
  name: string;
  enabled: boolean;
  mode: "sandbox" | "production";
  configured: boolean;
  note: string | null;
}

export interface PlanLimits {
  advanced_monthly: number;
  advanced_daily: number;
  free_daily: number;
  seats: number;
  clients: number;
  pdf_daily: number;
  docx: number;
  /* Three-plan model: combined quota keys (-1/0 = not set). */
  total_daily?: number;
  total_period?: number;
  watermark?: number;
}

export interface BillingPlan {
  id: string;
  name: Bi;
  price: { daily: number; weekly: number; monthly: number; yearly: number };
  quota: Record<string, string>;
  limits: PlanLimits | null;
  unlimited_usage: boolean;
  duration_days: number | null;
  renewal_grace_days: number;
  trial_days: number;
  tagline: Bi;
  highlight: boolean;
  badge: Bi | null;
  features: Bi[];
  excluded: Bi[];
}

export interface BillingSubscription {
  id: string;
  plan_id: string;
  status: "pending_payment" | "active" | "expired" | "cancelled" | "past_due";
  billing_period: string;
  starts_at: string;
  ends_at: string | null;
  auto_renew: number;
  coupon_code: string | null;
  created_at: string;
}

export interface BillingUsage {
  plan_slug: string | null;
  plan_name: Bi | null;
  status: string | null;
  billing_period: string | null;
  starts_at: string | null;
  ends_at: string | null;
  auto_renew: boolean;
  unlimited: boolean;
  free: { used_today: number; daily_limit: number; reset_at?: string | null; exhausted?: boolean };
  advanced: { used_today: number; used_month: number; daily_limit: number; monthly_limit: number };
  package_credits: number;
  seats: number;
  clients: number;
  /* Three-plan model: combined quota across every service card,
     counted per purchased period from the subscription's quota
     anchor (Daily = 5 / Monthly = 150). */
  unified?: {
    active: boolean;
    used_today: number;
    daily_limit: number;
    used_period: number;
    period_limit: number;
    anchor_at?: string | null;
    reset_at?: string | null;
    exhausted?: boolean;
  };
  watermark?: boolean;
}

export interface BillingOverview {
  subscription: BillingSubscription | null;
  plan: BillingPlan | null;
  usage: BillingUsage | null;
  pending_invoice: { id: string; invoice_no: string; kind: string; total_npr: number; status: string; due_at: string | null } | null;
}

export interface BillingInvoice {
  id: string;
  invoice_no: string;
  kind: string;
  subtotal_npr: number;
  discount_npr: number;
  coupon_code: string | null;
  total_npr: number;
  status: "unpaid" | "paid" | "void" | "overdue" | "refunded";
  receipt_no: string | null;
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  refunded_npr: number;
  created_at: string;
  line_items?: Array<{ label: string; label_ne?: string; amount_npr: number; kind?: string }>;
}

export interface BillingTxn {
  id: string;
  gateway: string;
  amount_npr: number;
  status: "pending" | "success" | "failed" | "refunded";
  gateway_txn_ref: string | null;
  invoice_id: string | null;
  document_id: string | null;
  failure_reason: string | null;
  refunded_npr: number;
  verified_at: string | null;
  created_at: string;
}

/* ── Gateway brand colours (presentation only, keyed by code) ── */

export const GATEWAY_COLORS: Record<string, string> = {
  "Khalti QR": "#5C2D91",
  Khalti: "#5C2D91",
  eSewa: "#5bab00",
  "Connect IPS": "#e8380d",
  "Mobile Banking": "#0f766e",
  "IME Pay": "#0b6bcb",
  PhonePe: "#f43f5e",
};
export function gatewayColor(name: string): string {
  return GATEWAY_COLORS[name] ?? "var(--brand)";
}

/* ═══════════════════════════════════════════════════════════════
   User hooks
   ═══════════════════════════════════════════════════════════════ */

const PLACEHOLDER_METHODS = PAYMENTS.map((pm) => ({
  id: pm.name.toLowerCase().replace(/\s+/g, "_"),
  name: pm.name,
  enabled: true,
  mode: "sandbox" as const,
  configured: false,
  note: langNote(pm),
}));
function langNote(pm: { note: Bi }): string {
  return pm.note.en;
}

export function usePaymentMethods() {
  const q = useQuery({
    queryKey: ["phase6", "gateways"],
    queryFn: async () => (await api.get<PaymentMethod[]>("/payments/gateways")).data.filter((g) => g.enabled),
    placeholderData: PLACEHOLDER_METHODS,
    staleTime: STALE_TIME,
    retry: 1,
  });
  const methods = q.data ?? PLACEHOLDER_METHODS;
  return { methods, isLoading: q.isPending, isLive: q.isSuccess, offline: q.isError, refetch: q.refetch };
}

const EMPTY_OVERVIEW: BillingOverview = {
  subscription: null,
  plan: null,
  usage: null,
  pending_invoice: null,
};

export function useBillingOverview(enabled = true) {
  const q = useQuery({
    queryKey: ["phase6", "billing-overview"],
    queryFn: async () => (await api.get<BillingOverview>("/subscriptions/me")).data,
    enabled,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { overview: q.data ?? EMPTY_OVERVIEW, isLoading: q.isPending, isLive: q.isSuccess, refetch: q.refetch };
}

export function useBillingInvoices(status?: string) {
  const q = useQuery({
    queryKey: ["phase6", "invoices", status ?? "all"],
    queryFn: async () => {
      const res = await api.get<BillingInvoice[]>("/payments/invoices", { per_page: 50, status: status || undefined });
      return { items: res.data, meta: res.meta };
    },
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { invoices: q.data?.items ?? [], meta: (q.data?.meta ?? null) as PaginationMeta | null, isLoading: q.isPending, refetch: q.refetch };
}

export function useBillingTransactions(status?: string) {
  const q = useQuery({
    queryKey: ["phase6", "transactions", status ?? "all"],
    queryFn: async () => {
      const res = await api.get<BillingTxn[]>("/payments", { per_page: 50, status: status || undefined });
      return res.data;
    },
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { transactions: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSubscriptionHistory() {
  const q = useQuery({
    queryKey: ["phase6", "subscription-history"],
    queryFn: async () => {
      const res = await api.get<Array<{
        id: string;
        event_type: string;
        from_plan_slug: string | null;
        to_plan_slug: string | null;
        invoice_no: string | null;
        note: string | null;
        created_at: string;
      }>>("/subscriptions/history", { per_page: 30 });
      return res.data;
    },
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { history: q.data ?? [], isLoading: q.isPending };
}

/* ── Payment flow mutations ──────────────────────────────────── */

export interface InitiatePaymentInput {
  gateway: string;
  invoice_id?: string;
  document_id?: string;
  pricing_item_id?: string;
  coupon_code?: string;
  idempotency_key?: string;
}

export interface InitiatePaymentResult {
  transaction: BillingTxn;
  payment_url: string | null;
  reused?: boolean;
  gateway_mode?: string;
  live?: boolean;
}

/** Initiate a payment and navigate the browser to the hosted checkout. */
export function useInitiatePayment() {
  return useMutation({
    mutationFn: async (input: InitiatePaymentInput): Promise<InitiatePaymentResult> =>
      (await api.post<InitiatePaymentResult>("/payments/initiate", input)).data,
  });
}

/** Navigate to the gateway checkout (sandbox simulator or real gateway).
 *  `paymentUrl` is already a FULL path (/api/v1/…) — only the sandbox
 *  gateway port param is appended, never the API base again. */
export function goToCheckout(paymentUrl: string): void {
  if (/^https?:\/\//i.test(paymentUrl)) {
    window.location.href = paymentUrl;
    return;
  }
  const port = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const sep = paymentUrl.includes("?") ? "&" : "?";
  window.location.href = port ? `${paymentUrl}${sep}XTransformPort=${port}` : paymentUrl;
}

/** Server-side verification — the ONLY success source the UI trusts. */
export async function verifyPayment(txnId: string): Promise<{ transaction: BillingTxn; invoice: BillingInvoice | null }> {
  return (await api.post<{ transaction: BillingTxn; invoice: BillingInvoice | null }>(`/payments/${txnId}/verify`)).data;
}

export function useVerifyPayment() {
  return useMutation({ mutationFn: (txnId: string) => verifyPayment(txnId) });
}

/* ── Subscription lifecycle mutations ────────────────────────── */

export interface SubscribeResult {
  subscription: BillingSubscription;
  plan: BillingPlan;
  invoice: BillingInvoice;
  requires_payment: boolean;
}

export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { plan_id: string; billing_period: string; coupon_code?: string; auto_renew?: boolean }): Promise<SubscribeResult> =>
      (await api.post<SubscribeResult>("/subscriptions", input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
      void qc.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

export interface ChangePlanResult {
  subscription: BillingSubscription;
  invoice: BillingInvoice;
  kind: "upgrade" | "downgrade";
  credit_npr: number;
  due_npr: number;
  requires_payment: boolean;
  note: string;
}

export function useChangePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { subscriptionId: string; plan_id: string; billing_period?: string }): Promise<ChangePlanResult> =>
      (await api.post<ChangePlanResult>(`/subscriptions/${input.subscriptionId}/change`, {
        plan_id: input.plan_id,
        billing_period: input.billing_period
      })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

export function useRenewSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { subscriptionId: string; coupon_code?: string; auto_renew?: boolean }) =>
      (await api.post<{ subscription: BillingSubscription; invoice: BillingInvoice; requires_payment: boolean }>(`/subscriptions/${input.subscriptionId}/renew`, {
        coupon_code: input.coupon_code,
        auto_renew: input.auto_renew
      })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (subscriptionId: string) =>
      (await api.post<{ subscription: BillingSubscription }>(`/subscriptions/${subscriptionId}/cancel`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

export function useToggleAutoRenew() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { subscriptionId: string; auto_renew: boolean }) =>
      (await api.post<{ subscription: BillingSubscription }>(`/subscriptions/${input.subscriptionId}/renew`, { auto_renew: input.auto_renew })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

/* ── Coupons ─────────────────────────────────────────────────── */

export interface CouponPreview {
  valid: boolean;
  code: string;
  discount_npr: number;
  total_npr: number;
  description: string | null;
}

export function useValidateCoupon() {
  return useMutation({
    mutationFn: async (input: { code: string; amount_npr?: number; plan_id?: string; service_id?: string }): Promise<CouponPreview> =>
      (await api.post<CouponPreview>("/payments/coupons/validate", input)).data,
  });
}

/* ── Refunds (user requests) ─────────────────────────────────── */

export function useRequestRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { txnId: string; reason: string }) =>
      (await api.post(`/payments/${input.txnId}/refund`, { reason: input.reason })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

/* ── Downloads ───────────────────────────────────────────────── */

export function downloadInvoice(invoiceId: string): void {
  window.open(apiUrl(`/payments/invoices/${invoiceId}/download`), "_blank");
}
export function downloadReceipt(invoiceId: string): void {
  window.open(apiUrl(`/payments/receipts/${invoiceId}/download`), "_blank");
}
export function downloadStatement(scope: "own" | "all" = "own", from?: string, to?: string): void {
  window.open(apiUrl("/payments/statement", { scope: scope === "all" ? "all" : undefined, from, to }), "_blank");
}

/* ═══════════════════════════════════════════════════════════════
   Admin hooks
   ═══════════════════════════════════════════════════════════════ */

export interface AdminPlan extends BillingPlan {
  slug: string;
  name_json: Bi;
  is_active: boolean;
  unlimited_usage_flag: boolean;
  active_subscribers: number;
  auto_renew_default: boolean;
  sort_order: number;
}

export function useAdminPlans() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "plans"],
    queryFn: async () => (await api.get<AdminPlan[]>("/admin/plans")).data,
    placeholderData: PLANS.map((p) => ({
      id: p.id,
      slug: p.id,
      name: p.name,
      name_json: p.name,
      price: p.price,
      quota: p.quota,
      limits: null,
      unlimited_usage: false,
      unlimited_usage_flag: false,
      duration_days: null,
      renewal_grace_days: 0,
      trial_days: 0,
      tagline: p.tagline,
      highlight: p.highlight,
      badge: p.badge ?? null,
      features: p.features,
      excluded: p.excluded,
      is_active: true,
      active_subscribers: 0,
      auto_renew_default: true,
      sort_order: 0
    })),
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { plans: q.data ?? [], isLoading: q.isPending, isLive: q.isSuccess, refetch: q.refetch };
}

export interface PlanSaveInput {
  slug?: string;
  name_json?: Record<string, string>;
  tagline_json?: Record<string, string> | null;
  badge_json?: Record<string, string> | null;
  price_daily?: number;
  price_weekly?: number;
  price_monthly?: number;
  price_yearly?: number;
  quota_json?: Record<string, string> | null;
  features_json?: Array<Record<string, string>>;
  excluded_json?: Array<Record<string, string>>;
  highlight?: boolean;
  sort_order?: number;
  is_active?: boolean;
  duration_days?: number | null;
  unlimited_usage?: boolean;
  limits_json?: Record<string, number> | null;
  renewal_grace_days?: number;
  auto_renew_default?: boolean;
  trial_days?: number;
}

export function useSavePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { planId?: string; data: PlanSaveInput }) => {
      if (input.planId) {
        return (await api.patch(`/admin/plans/${input.planId}`, input.data)).data;
      }
      return (await api.post("/admin/plans", { slug: input.data.slug, name_json: input.data.name_json, price_daily: input.data.price_daily ?? 0, price_weekly: input.data.price_weekly ?? 0, price_monthly: input.data.price_monthly ?? 0, price_yearly: input.data.price_yearly ?? 0, ...input.data })).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "plans"] });
      void qc.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

export interface AdminCoupon {
  id: string;
  code: string;
  description: string | null;
  discount_type: "percent" | "fixed";
  value: number;
  max_redemptions: number | null;
  redeemed_count: number;
  per_user_limit: number;
  min_amount_npr: number;
  applies: string[];
  applies_json?: string[];
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export function useAdminCoupons() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "coupons"],
    queryFn: async () => (await api.get<AdminCoupon[]>("/admin/coupons", { per_page: 100 })).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { coupons: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSaveCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { couponId?: string; data: Partial<AdminCoupon> & { code?: string } }) => {
      if (input.couponId) return (await api.patch(`/admin/coupons/${input.couponId}`, input.data)).data;
      return (await api.post("/admin/coupons", input.data)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "coupons"] });
    },
  });
}

export function useDeleteCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (couponId: string) => (await api.del(`/admin/coupons/${couponId}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "coupons"] });
    },
  });
}

export interface AdminDiscount {
  id: string;
  name: string;
  type: "percent" | "fixed";
  value: number;
  scope: "all" | "plan" | "service";
  target_slug: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export function useAdminDiscounts() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "discounts"],
    queryFn: async () => (await api.get<AdminDiscount[]>("/admin/discounts")).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { discounts: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSaveDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { discountId?: string; data: Partial<AdminDiscount> & { name?: string } }) => {
      if (input.discountId) return (await api.patch(`/admin/discounts/${input.discountId}`, input.data)).data;
      return (await api.post("/admin/discounts", input.data)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "discounts"] });
    },
  });
}

export function useDeleteDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (discountId: string) => (await api.del(`/admin/discounts/${discountId}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "discounts"] });
    },
  });
}

export interface AdminPricingItem {
  id: string;
  slug: string;
  kind: "document" | "package";
  name: Bi;
  desc: Bi | null;
  service_slug: string | null;
  price_npr: number;
  limits: Record<string, number>;
  is_active: boolean;
  sort_order: number;
}

export function useAdminPricingItems() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "pricing-items"],
    queryFn: async () => (await api.get<AdminPricingItem[]>("/admin/pricing-items")).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { items: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSavePricingItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { itemId?: string; data: Record<string, unknown> }) => {
      if (input.itemId) return (await api.patch(`/admin/pricing-items/${input.itemId}`, input.data)).data;
      return (await api.post("/admin/pricing-items", input.data)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "pricing-items"] });
    },
  });
}

export function useDeletePricingItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => (await api.del(`/admin/pricing-items/${itemId}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "pricing-items"] });
    },
  });
}

export interface AdminServicePricing {
  id: string;
  slug: string;
  title: Bi;
  is_free: boolean;
  price_npr: number;
  pricing_type: PricingType;
  unlimited_free: boolean;
}

export function useAdminServicesPricing() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "services-pricing"],
    queryFn: async () => (await api.get<AdminServicePricing[]>("/admin/services-pricing")).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { services: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSaveServicePricing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { slug: string; data: { pricing_type?: PricingType; price_npr?: number; unlimited_free?: boolean } }) =>
      (await api.patch(`/admin/services-pricing/${input.slug}`, input.data)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "services-pricing"] });
      void qc.invalidateQueries({ queryKey: ["admin", "services"] });
      void qc.invalidateQueries({ queryKey: ["services"] });
      void qc.invalidateQueries({ queryKey: ["service"] });
    },
  });
}

export interface AdminGateway {
  id: string;
  code: string;
  name: string;
  is_enabled: boolean;
  mode: "sandbox" | "production";
  config: Record<string, string>;
  configured: boolean;
  note: string | null;
}

export function useAdminGateways() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "gateways"],
    queryFn: async () => (await api.get<AdminGateway[]>("/admin/gateways")).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { gateways: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useSaveGateway() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { code: string; data: { is_enabled?: boolean; mode?: "sandbox" | "production"; config?: Record<string, string>; note?: string | null } }) =>
      (await api.patch(`/admin/gateways/${input.code}`, input.data)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "gateways"] });
      void qc.invalidateQueries({ queryKey: ["phase6", "gateways"] });
    },
  });
}

export interface AdminBillingStats {
  collected_total_npr: number;
  collected_today_npr: number;
  success_count: number;
  failed_count: number;
  pending_count: number;
  refunds: { count: number; amount_npr: number };
  gateways: Array<{ gateway: string; n: number; collected: number; success_rate: number }>;
  active_subscriptions: number;
  monthly: Array<{ month: string; collected: number; n: number }>;
  plan_mix: Array<{ slug: string; n: number }>;
}

export function useAdminBillingStats() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "stats"],
    queryFn: async () => (await api.get<AdminBillingStats>("/admin/billing/stats")).data,
    staleTime: 30 * 1000,
    retry: 1,
  });
  return { stats: q.data ?? null, isLoading: q.isPending, refetch: q.refetch };
}

export function useAdminTransactions(gateway?: string, status?: string) {
  const q = useQuery({
    queryKey: ["phase6", "admin", "txns", gateway ?? "all", status ?? "all"],
    queryFn: async () => {
      const res = await api.get<Array<BillingTxn & { user_email?: string; user_name?: string; invoice_no?: string }>>("/payments", {
        per_page: 100,
        gateway: gateway || undefined,
        status: status || undefined
      });
      return res.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 20 * 1000,
    retry: 1,
  });
  return { transactions: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export interface AdminRefund {
  id: string;
  transaction_id: string;
  amount_npr: number;
  reason: string | null;
  status: "requested" | "approved" | "rejected" | "processed" | "failed";
  gateway: string;
  gateway_ref: string | null;
  invoice_no: string | null;
  user_email: string | null;
  user_name: string | null;
  created_at: string;
}

export function useAdminRefunds(status?: string) {
  const q = useQuery({
    queryKey: ["phase6", "admin", "refunds", status ?? "all"],
    queryFn: async () => (await api.get<AdminRefund[]>("/admin/refunds", { per_page: 100, status: status || undefined })).data,
    staleTime: 20 * 1000,
    retry: 1,
  });
  return { refunds: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export function useRefundAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { refundId: string; action: "approve" | "reject" | "process" }) => {
      if (input.action === "process") {
        return (await api.post(`/admin/refunds/${input.refundId}/process`)).data;
      }
      return (await api.post(`/admin/refunds/${input.refundId}/${input.action}`)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "refunds"] });
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "txns"] });
    },
  });
}

export function useReconcileTxn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (txnId: string) => (await api.post(`/payments/${txnId}/reconcile`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "txns"] });
    },
  });
}

/** Phase 2 — ADMIN MANUAL PAYMENT VERIFICATION.
 *  Settles (verify) or rejects a pending transaction as the admin's
 *  verified decision. Used for bank-transfer / mobile-banking payments
 *  that gateway webhooks cannot auto-verify; verifying releases the
 *  purchased document (generation stays blocked until then). */
export function useManualVerifyTxn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { txnId: string; decision: "verify" | "reject"; note?: string }) =>
      (await api.post<{ transaction: { id: string; status: string }; changed: boolean; note: string }>(`/payments/${input.txnId}/verify-manual`, {
        decision: input.decision,
        note: input.note,
      })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "txns"] });
      void qc.invalidateQueries({ queryKey: ["phase6", "admin", "stats"] });
    },
  });
}

export interface AdminWebhookEvent {
  id: string;
  gateway: string;
  event_type: string;
  signature_valid: number;
  transaction_id: string | null;
  status_before: string | null;
  status_after: string | null;
  error: string | null;
  received_at: string;
}

export function useAdminWebhookEvents() {
  const q = useQuery({
    queryKey: ["phase6", "admin", "webhook-events"],
    queryFn: async () => (await api.get<AdminWebhookEvent[]>("/admin/webhook-events", { per_page: 50 })).data,
    staleTime: 20 * 1000,
    retry: 1,
  });
  return { events: q.data ?? [], isLoading: q.isPending, refetch: q.refetch };
}

/* ── Pricing items (public packages catalogue) ───────────────── */

export interface PublicPricingItem {
  id: string;
  slug: string;
  kind: "document" | "package";
  name: Bi;
  desc: Bi | null;
  price_npr: number;
  limits: Record<string, number>;
}

export function usePricingPackages() {
  const q = useQuery({
    queryKey: ["phase6", "packages"],
    queryFn: async () => (await api.get<PublicPricingItem[]>("/payments/pricing-items")).data,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  return { packages: q.data ?? [], isLoading: q.isPending, isLive: q.isSuccess };
}
