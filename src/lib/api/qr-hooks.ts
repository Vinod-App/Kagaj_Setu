"use client";
/* ══════════════════════════════════════════════════════════════
   Phase 3 — Khalti QR manual payment hooks.

   User side: active QR configuration shown on payment screens,
   Transaction ID submission (multipart, optional payment screenshot)
   and the payer's submission status.

   Admin side: QR upload / replace / (de)activate + instructions +
   receiver info, the Payment Verification queue (list + detail) and
   the Verify / Reject decisions (only authorized admins).

   A payment is successful ONLY when an admin manually verifies that
   the submitted Transaction ID and amount match the money received.
   ══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api, apiUrl, type PaginationMeta } from "./client";

const STALE_TIME = 30 * 1000;

/* ── Shared types ───────────────────────────────────────────── */

export interface QrPaymentSettings {
  id: string;
  title: string;
  image_url: string;
  image_name: string | null;
  instructions: { en: string; ne: string };
  receiver: { name: string; account: string; note: string };
  supported_apps: string[];
  screenshot_required: boolean;
}

export interface QrConfig {
  enabled: boolean;
  settings: QrPaymentSettings | null;
}

/** Manual columns present on every transaction row (migration 0017). */
export interface ManualTxnFields {
  gateway: string;
  gateway_txn_ref: string | null;
  manual_submitted_at: string | null;
  manual_paid_at: string | null;
  manual_proof_key: string | null;
  manual_proof_name: string | null;
  manual_reject_reason: string | null;
  manual_verified_by: string | null;
  manual_verified_at: string | null;
}

export type ManualSubmissionState = "awaiting_submission" | "pending_verification" | "verified" | "rejected";

/* ── User side ──────────────────────────────────────────────── */

/** Active admin-uploaded Khalti QR + instructions for payment screens. */
export function usePaymentQr(enabled = true) {
  const q = useQuery({
    queryKey: ["qr-payments", "config"],
    queryFn: async () => (await api.get<QrConfig>("/payments/qr")).data,
    enabled,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { qr: q.data ?? { enabled: false, settings: null }, isLoading: q.isPending, refetch: q.refetch };
}

/** Full URL of the active QR image (adds the sandbox gateway port). */
export function qrImageUrl(): string {
  return apiUrl("/payments/qr/image");
}

/** Initiate a manual QR payment for an invoice, document or one-time
 *  service-card purchase (dedicated generator screens).
 *  Server-computed amounts only — the payer can never set a price. */
export function useInitiateManualPayment() {
  return useMutation({
    mutationFn: async (input: { invoice_id?: string; document_id?: string; service_slug?: string; idempotency_key?: string }) =>
      (await api.post<{ transaction: { id: string; status: string; amount_npr: number } & ManualTxnFields; manual: boolean; payment_url: string | null }>("/payments/initiate", {
        gateway: "manual",
        ...input,
      })).data,
  });
}

export interface ManualSubmitResult {
  transaction: { id: string; status: string } & ManualTxnFields;
  status: "pending_verification";
  message: { en: string; ne: string };
}

/** Submit the payer's Transaction ID (+ optional paid date + screenshot).
 *  Always multipart — the api.upload path lets the browser set the
 *  multipart boundary (Content-Type must never be forced to JSON). */
export function useSubmitManualPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { txnId: string; transactionId: string; paidAt?: string; proof?: File }) => {
      const fd = new FormData();
      fd.append("transaction_id", input.transactionId);
      if (input.paidAt) fd.append("paid_at", input.paidAt);
      if (input.proof) fd.append("proof", input.proof);
      return (await api.upload<ManualSubmitResult>(`/payments/manual/${input.txnId}/submit`, fd)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["qr-payments"] });
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

/** The payer's submission status for one manual payment request. */
export function useManualPaymentStatus(txnId: string | null) {
  const q = useQuery({
    queryKey: ["qr-payments", "status", txnId],
    queryFn: async () =>
      (await api.get<{ transaction: { id: string; status: string; amount_npr: number } & ManualTxnFields; invoice: unknown | null; status: ManualSubmissionState }>(`/payments/manual/${txnId}`)).data,
    enabled: !!txnId,
    staleTime: 10 * 1000,
    retry: 1,
  });
  return { data: q.data, isLoading: q.isPending, refetch: q.refetch };
}

/* ── Admin side ────────────────────────────────────────────── */

export interface AdminQrSettings {
  id: string;
  title: string;
  is_active: boolean;
  image_url: string;
  image_name: string | null;
  image_size: number;
  instructions: { en: string; ne: string };
  receiver: { name: string; account: string; note: string };
  supported_apps: string[];
  screenshot_required: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string | null;
}

export function useAdminQrSettings() {
  const q = useQuery({
    queryKey: ["qr-payments", "admin", "settings"],
    queryFn: async () => (await api.get<{ active: AdminQrSettings | null; history: AdminQrSettings[] }>("/admin/payments/qr")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { active: q.data?.active ?? null, history: q.data?.history ?? [], isLoading: q.isPending, refetch: q.refetch };
}

export interface QrUploadInput {
  file: File;
  title?: string;
  instructions_en?: string;
  instructions_ne?: string;
  receiver_name?: string;
  receiver_account?: string;
  receiver_note?: string;
  supported_apps?: string[];
  screenshot_required?: boolean;
  activate?: boolean;
}

/** Upload / replace the Khalti QR image + payment instructions. */
export function useUploadQr() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: QrUploadInput) => {
      const fd = new FormData();
      fd.append("file", input.file);
      if (input.title) fd.append("title", input.title);
      if (input.instructions_en) fd.append("instructions_en", input.instructions_en);
      if (input.instructions_ne) fd.append("instructions_ne", input.instructions_ne);
      if (input.receiver_name) fd.append("receiver_name", input.receiver_name);
      if (input.receiver_account) fd.append("receiver_account", input.receiver_account);
      if (input.receiver_note) fd.append("receiver_note", input.receiver_note);
      if (input.supported_apps?.length) fd.append("supported_apps", JSON.stringify(input.supported_apps));
      fd.append("screenshot_required", input.screenshot_required ? "1" : "0");
      fd.append("activate", input.activate === false ? "0" : "1");
      /* multipart via api.upload — never force a JSON Content-Type */
      return (await api.upload<{ settings: AdminQrSettings; activated: boolean }>("/admin/payments/qr", fd)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["qr-payments"] });
    },
  });
}

export interface QrSettingsPatch {
  title?: string;
  instructions_en?: string;
  instructions_ne?: string;
  receiver_name?: string;
  receiver_account?: string;
  receiver_note?: string;
  supported_apps?: string[];
  screenshot_required?: boolean;
  activate?: boolean;
  is_active?: boolean;
}

export function useUpdateQrSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; data: QrSettingsPatch }) =>
      (await api.patch<{ settings: AdminQrSettings }>(`/admin/payments/qr/${input.id}`, input.data)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["qr-payments"] });
    },
  });
}

/* ── Admin Payment Verification queue ───────────────────────── */

export interface VerificationItem {
  id: string;
  user_id: string;
  user: { name: string; email: string; phone: string | null };
  company_name: string | null;
  payment_type: "subscription" | "document";
  type_label: string;
  item_name: { en: string; ne: string } | null;
  item_slug: string | null;
  service_name: { en: string; ne: string } | null;
  plan_name: { en: string; ne: string } | null;
  billing_period: string | null;
  invoice_id: string | null;
  invoice_no: string | null;
  document_id: string | null;
  expected_amount_npr: number;
  submitted_txn_id: string | null;
  submitted_at: string | null;
  paid_at: string | null;
  proof_url: string | null;
  proof_name: string | null;
  status: "pending" | "success" | "failed" | "refunded";
  submitted: boolean;
  reject_reason: string | null;
  verified_by: string | null;
  verified_by_email: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface VerificationStats {
  pending: number;
  verified: number;
  rejected: number;
  pending_amount_npr: number;
}

export function useAdminVerifications(filter?: { status?: string; type?: string; submitted?: boolean }) {
  const q = useQuery({
    queryKey: ["qr-payments", "admin", "verifications", filter?.status ?? "all", filter?.type ?? "all", filter?.submitted ? "1" : "0"],
    queryFn: async () => {
      const res = await api.get<{ items: VerificationItem[]; stats: VerificationStats }>("/admin/payments/verifications", {
        per_page: 100,
        status: filter?.status && filter.status !== "all" ? filter.status : undefined,
        type: filter?.type && filter.type !== "all" ? filter.type : undefined,
        submitted: filter?.submitted ? "1" : undefined,
      });
      return res.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
    retry: 1,
  });
  return { items: q.data?.items ?? [], stats: q.data?.stats ?? { pending: 0, verified: 0, rejected: 0, pending_amount_npr: 0 }, isLoading: q.isPending, refetch: q.refetch };
}

export function useVerificationDetail(id: string | null) {
  const q = useQuery({
    queryKey: ["qr-payments", "admin", "verification", id],
    queryFn: async () =>
      (await api.get<{ payment: VerificationItem; invoice: { invoice_no: string; total_npr: number; status: string; line_items: Array<{ label: string; amount_npr: number }> } | null }>(`/admin/payments/verifications/${id}`)).data,
    enabled: !!id,
    staleTime: 10 * 1000,
    retry: 1,
  });
  return { payment: q.data?.payment ?? null, invoice: q.data?.invoice ?? null, isLoading: q.isPending, refetch: q.refetch };
}

/** Admin VERIFY decision — settles the payment: activates the Daily /
 *  Monthly subscription or releases the purchased document. */
export function useVerifyPaymentRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; note?: string }) =>
      (await api.post<{ transaction: { id: string; status: string }; changed: boolean; note: string }>(`/admin/payments/verifications/${input.id}/verify`, { note: input.note })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["qr-payments"] });
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}

/** Admin REJECT decision — fails the payment with a reason; the user
 *  is notified with the rejection message + reason. */
export function useRejectPaymentRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason: string }) =>
      (await api.post<{ transaction: { id: string; status: string }; changed: boolean; note: string }>(`/admin/payments/verifications/${input.id}/reject`, { reason: input.reason })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["qr-payments"] });
      void qc.invalidateQueries({ queryKey: ["phase6"] });
    },
  });
}
