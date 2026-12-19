/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Phase 7 admin API hooks
   Dashboard stats · user 360° · staff · roles · tickets ·
   notifications · reports/exports · settings · audit
   ═══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { api, apiUrl } from "./client";

const STALE_TIME = 30 * 1000;

/* ── shared types ───────────────────────────────────────────── */

export interface AdminStats {
  users: number;
  active_users: number;
  companies: number;
  services: number;
  documents: number;
  free_documents: number;
  paid_documents: number;
  transactions: number;
  subscriptions: number;
  active_subscriptions: number;
  pending_processes: number;
  support_tickets: number;
  revenue_npr_total: number;
  recent_users: { id: string; email: string | null; phone: string | null; full_name: string; status: string; created_at: string }[];
  recent_documents: { id: string; title: string; status: string; created_at: string; user_email: string | null }[];
  top_services: { slug: string; title: { en: string; ne: string }; docs: number }[];
  monthly: { month: string; users: number; documents: number; revenue_npr: number }[];
  plan_mix: { slug: string; n: number }[];
}

export interface StaffProfile {
  employee_code: string | null;
  department: string | null;
  designation: string | null;
  office_id: string | null;
  is_active: number;
}

export interface ApiStaffRow {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  status: string;
  locale: string;
  account_type: string;
  last_login_at: string | null;
  created_at: string;
  roles: string[];
  direct_permissions: string[];
  restricted_modules: string[];
  staff_profile: StaffProfile | null;
}

export interface UserProfilePayload {
  user: {
    id: string; email: string | null; phone: string | null; full_name: string;
    locale: string; account_type: string; status: string;
    email_verified_at: string | null; phone_verified_at: string | null;
    last_login_at: string | null; created_at: string; roles: string[];
  };
  staff_profile: StaffProfile | null;
  counts: {
    documents?: number; companies?: number; subscriptions?: number;
    transactions?: number; tickets?: number; lifetime_value_npr?: number;
  };
  documents: { id: string; title: string; doc_number: string | null; status: string; created_at: string }[];
  companies: { id: string; name_en: string; name_ne: string; company_type: string; status: string; created_at: string }[];
  subscriptions: { id: string; plan_slug: string; billing_period: string; status: string; starts_at: string | null; ends_at: string | null; auto_renew: number; created_at: string }[];
  transactions: { id: string; gateway: string; amount_npr: number; status: string; created_at: string }[];
  activity: { id: string; action: string; entity_type: string | null; entity_id: string | null; ip_address: string | null; created_at: string }[];
}

export interface ApiTicketRow {
  id: string;
  ticket_no: string;
  subject: string;
  description: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "pending" | "resolved" | "closed";
  assigned_to: string | null;
  assigned_email: string | null;
  assigned_name: string | null;
  user_email: string | null;
  user_name: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string | null;
  staff_replies?: number;
}

export interface TicketReply {
  id: string;
  is_staff: boolean;
  is_system: boolean;
  message: string;
  attachments: { url: string; name: string; size: number }[];
  created_at: string;
  author_name: string | null;
  author_email: string | null;
}

export interface NotificationTemplate {
  code: string;
  channel: "in_app" | "email" | "sms" | string;
  category: string;
  title: { en: string; ne: string };
  body: { en: string; ne: string };
  variables: string[];
  is_active: boolean;
  updated_at: string | null;
  created_at: string;
}

export interface OutboxItem {
  id: string;
  channel: string;
  type: string;
  title: { en: string; ne: string };
  delivery_status: string;
  error: string | null;
  created_at: string;
  read_at: string | null;
  user_email: string | null;
  user_name: string | null;
}

export interface ReportDefRow {
  type: string;
  title: { en: string; ne: string };
  description: { en: string; ne: string };
  permission: string;
  formats: string[];
}

export interface ReportPreview {
  type: string;
  title: { en: string; ne: string };
  from: string;
  to: string;
  columns: string[];
  labels: string[];
  rows: Record<string, unknown>[];
  summary: Record<string, unknown>;
  generated_at: string;
}

export interface SettingRow {
  key: string;
  value: unknown;
  type: string;
  description: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

/* ── helpers ────────────────────────────────────────────────── */

function useInvalidatingMutation<TInput, TOutput>(
  fn: (input: TInput) => Promise<TOutput>,
  keys: string[]
): UseMutationResult<TOutput, Error, TInput> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries();
      for (const key of keys) void qc.invalidateQueries({ queryKey: [key] });
    }
  });
}

/* ── dashboard stats ────────────────────────────────────────── */

export function useAdminStats(enabled = true) {
  return useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => (await api.get<AdminStats>("/admin/stats")).data,
    enabled,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/* ── users ──────────────────────────────────────────────────── */

export function useUserProfile(userId: string | null) {
  return useQuery({
    queryKey: ["admin", "user-profile", userId],
    queryFn: async () => (await api.get<UserProfilePayload>(`/admin/users/${userId}/profile`)).data,
    enabled: Boolean(userId),
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export const useSetUserStatus = () =>
  useInvalidatingMutation((input: { id: string; status: "active" | "suspended" | "deleted"; reason?: string; notify_user?: boolean }) =>
    api.patch(`/users/${input.id}`, {
      status: input.status,
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.notify_user !== undefined ? { notify_user: input.notify_user } : {})
    }), ["admin", "users"]);

/* ── staff ──────────────────────────────────────────────────── */

export interface StaffListParams {
  q?: string;
  role?: string;
  status?: string;
  page?: number;
  per_page?: number;
}

export function useAdminStaff(params: StaffListParams) {
  return useQuery({
    queryKey: ["admin", "staff", params],
    queryFn: () => api.get<ApiStaffRow[]>("/admin/staff", { per_page: params.per_page ?? 15, ...params }),
    placeholderData: (prev) => prev,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export interface StaffInput {
  email?: string;
  full_name?: string;
  password?: string;
  phone?: string;
  roles?: string[];
  department?: string | null;
  designation?: string | null;
  office_id?: string | null;
  permissions?: string[];
  restricted_modules?: string[];
  must_change_password?: boolean;
}

export const useCreateStaff = () =>
  useInvalidatingMutation((input: StaffInput) => api.post("/admin/staff", input), ["admin", "staff"]);

export const useUpdateStaff = () =>
  useInvalidatingMutation((input: { id: string; data: StaffInput & { status?: "active" | "suspended" | "deleted" } }) =>
    api.patch(`/admin/staff/${input.id}`, input.data), ["admin", "staff"]);

export const useResetStaffAccess = () =>
  useInvalidatingMutation((input: { id: string; new_password?: string }) =>
    api.post(`/admin/staff/${input.id}/reset-access`, {
      revoke_sessions: true,
      ...(input.new_password ? { new_password: input.new_password } : {})
    }), ["admin", "staff"]);

export function useStaffActivity(userId: string | null) {
  return useQuery({
    queryKey: ["admin", "staff-activity", userId],
    queryFn: async () => api.get<unknown[]>("/admin/staff/" + userId + "/activity", { per_page: 15 }),
    enabled: Boolean(userId),
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/* ── roles ──────────────────────────────────────────────────── */

export function useAdminRoles() {
  return useQuery({
    queryKey: ["admin", "roles"],
    queryFn: async () => (await api.get<unknown[]>("/admin/roles")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export const useSaveRolePermissions = () =>
  useInvalidatingMutation((input: { slug: string; permissions: string[] }) =>
    api.patch(`/admin/roles/${input.slug}/permissions`, { permissions: input.permissions }), ["admin", "roles"]);

export const useCreateRole = () =>
  useInvalidatingMutation((input: { slug: string; name_en: string; name_ne: string; description?: string; base_role?: string }) =>
    api.post("/admin/roles", input), ["admin", "roles"]);

/* ── support tickets ────────────────────────────────────────── */

export interface TicketListParams {
  scope?: "all";
  status?: string;
  priority?: string;
  q?: string;
  page?: number;
  per_page?: number;
}

export function useAdminTickets(params: TicketListParams) {
  return useQuery({
    queryKey: ["admin", "tickets", params],
    queryFn: () => api.get<ApiTicketRow[]>("/support/tickets", { per_page: params.per_page ?? 20, ...params }),
    placeholderData: (prev) => prev,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useTicket(idOrNo: string | null) {
  return useQuery({
    queryKey: ["admin", "ticket", idOrNo],
    queryFn: async () => (await api.get<{ ticket: ApiTicketRow; replies: TicketReply[] }>(`/support/tickets/${idOrNo}`)).data,
    enabled: Boolean(idOrNo),
    staleTime: 5_000,
    retry: 1,
  });
}

export const useCreateTicket = () =>
  useInvalidatingMutation((input: { subject: string; description?: string; priority?: string }) =>
    api.post("/support/tickets", input), ["admin", "tickets"]);

export const useReplyTicket = () =>
  useInvalidatingMutation((input: { ticketId: string; message: string; files?: File[] }) => {
    if (input.files && input.files.length > 0) {
      const form = new FormData();
      form.append("message", input.message);
      for (const f of input.files) form.append("files", f);
      return api.upload(`/support/tickets/${input.ticketId}/replies`, form);
    }
    return api.post(`/support/tickets/${input.ticketId}/replies`, { message: input.message });
  }, ["admin", "tickets", "admin", "ticket"]);

export const usePatchTicket = () =>
  useInvalidatingMutation((input: { ticketId: string; status?: string; priority?: string; assigned_to?: string | null }) =>
    api.patch(`/support/tickets/${input.ticketId}`, input), ["admin", "tickets"]);

/* ── notifications ──────────────────────────────────────────── */

export function useNotificationTemplates() {
  return useQuery({
    queryKey: ["admin", "notification-templates"],
    queryFn: async () => (await api.get<NotificationTemplate[]>("/admin/notifications/templates")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export const useSaveTemplate = () =>
  useInvalidatingMutation((input: {
    code: string;
    title_en?: string; title_ne?: string; body_en?: string; body_ne?: string;
    category?: string; is_active?: boolean;
  }) => api.patch(`/admin/notifications/templates/${input.code}`, input), ["admin", "notification-templates"]);

export function useAudiences() {
  return useQuery({
    queryKey: ["admin", "audiences"],
    queryFn: async () => (await api.get<Record<string, number>>("/admin/notifications/audiences")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export interface BroadcastResult {
  audience: string;
  recipients: number;
  channels: string[];
  rows: number;
}

export const useBroadcast = () =>
  useInvalidatingMutation((input: {
    title_ne: string; title_en: string; body_ne: string; body_en: string;
    audience: "all" | "paid" | "free" | "at_risk"; channels: string[]; category?: string;
  }) => api.post<BroadcastResult>("/admin/notifications/broadcast", input), ["admin", "notifications"]);

export interface DueDispatchResult { compliance_sent: number; process_sent: number; skipped: number }

export const useDispatchDue = () =>
  useInvalidatingMutation(() => api.post<DueDispatchResult>("/admin/notifications/dispatch-due", {}), ["admin", "notifications"]);

export function useNotificationOutbox(page = 1, channel?: string) {
  return useQuery({
    queryKey: ["admin", "notifications", "outbox", page, channel ?? "all"],
    queryFn: async () =>
      (await api.get<{ items: OutboxItem[]; delivery_stats: { channel: string; delivery_status: string; n: number }[] }>(
        "/admin/notifications/outbox",
        { per_page: 15, page, ...(channel && channel !== "all" ? { channel } : {}) }
      )).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/* ── reports ────────────────────────────────────────────────── */

export function useReportsCatalogue() {
  return useQuery({
    queryKey: ["admin", "reports", "catalogue"],
    queryFn: async () => (await api.get<ReportDefRow[]>("/admin/reports")).data,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useReportPreview(type: string | null, from: string, to: string) {
  return useQuery({
    queryKey: ["admin", "reports", "preview", type, from, to],
    queryFn: async () => (await api.get<ReportPreview>(`/admin/reports/${type}`, { from, to })).data,
    enabled: Boolean(type),
    staleTime: 15_000,
    retry: 1,
  });
}

export function reportDownloadUrl(type: string, from: string, to: string, format: "csv" | "xls" | "pdf"): string {
  return apiUrl(`/admin/reports/${type}`, { from, to, format });
}

/* ── settings ───────────────────────────────────────────────── */

export function useAdminSettingsAll() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => (await api.get<SettingRow[]>("/admin/settings")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export const useSaveSetting = () =>
  useInvalidatingMutation((input: { key: string; value: unknown }) =>
    api.patch(`/admin/settings/${input.key}`, { value: input.value }), ["admin", "settings"]);

export interface StorageStats {
  media_files: number;
  media_bytes: number;
  media_by_purpose: { purpose: string; n: number }[];
  document_files: number;
  process_attachments: number;
  company_documents: number;
}

export function useStorageStats() {
  return useQuery({
    queryKey: ["admin", "storage-stats"],
    queryFn: async () => (await api.get<StorageStats>("/admin/storage-stats")).data,
    staleTime: 60_000,
    retry: 1,
  });
}

export function backupDownloadUrl(): string {
  return apiUrl("/admin/backup");
}

export function auditExportUrl(params?: { entity_type?: string; action?: string; from?: string; to?: string }): string {
  return apiUrl("/admin/audit-logs/export", params);
}

/* ── audit logs (filterable) ────────────────────────────────── */

export interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  actor_type: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  request_id: string | null;
  created_at: string;
  actor_email: string | null;
}

export interface AuditListParams {
  entity_type?: string;
  action?: string;
  actor_user_id?: string;
  page?: number;
  per_page?: number;
}

export function useAdminAuditLogs(params: AuditListParams) {
  return useQuery({
    queryKey: ["admin", "audit-logs", params],
    queryFn: () => api.get<AuditLogRow[]>("/admin/audit-logs", { per_page: params.per_page ?? 20, ...params }),
    placeholderData: (prev) => prev,
    staleTime: STALE_TIME,
    retry: 1,
  });
}
