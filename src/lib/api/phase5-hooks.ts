"use client";
/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Phase 5 API hooks

   Company vault (multiple companies, capital, archive), shareholders
   (soft remove + transfers + history), directors (history), document
   repository, government process tracking (milestones, notes,
   attachments, events), compliance (tasks, admin rules) and
   reminders — all on top of the cookie-session API client.
   ═══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./client";

/* ── Shapes ─────────────────────────────────────────────────── */
export interface CompanyStats {
  id: string;
  owner_user_id: string;
  name_en: string;
  name_ne: string | null;
  registration_no: string | null;
  pan_vat_no: string | null;
  company_type: string | null;
  province: string | null;
  district: string | null;
  municipality: string | null;
  ward_no: number | null;
  street_address: string | null;
  status: "active" | "archived";
  incorporated_at: string | null;
  authorized_capital: number | null;
  issued_capital: number | null;
  paid_up_capital: number | null;
  fiscal_year: string | null;
  created_at: string;
  updated_at: string | null;
  counts: { shareholders: number; directors: number; documents: number; processes: number };
  compliance: { overdue: number; due_soon: number; pending: number };
  process_progress: { process_id: string; title: string; status: string; done: number; total: number; current_milestone_no: number } | null;
  health: number;
  risk: "ok" | "warn" | "risk";
}

export interface CompanyInput {
  name_en: string;
  name_ne?: string;
  registration_no?: string;
  pan_vat_no?: string;
  company_type?: string;
  province?: string;
  district?: string;
  municipality?: string;
  ward_no?: number;
  street_address?: string;
  incorporated_at?: string;
  authorized_capital?: number;
  issued_capital?: number;
  paid_up_capital?: number;
  fiscal_year?: string;
}

export interface Shareholder {
  id: string;
  company_id: string;
  full_name: string;
  citizenship_no: string | null;
  address: string | null;
  share_percent: number | null;
  share_type: string | null;
  is_nominee: number;
  num_shares: number | null;
  share_value: number | null;
  share_certificate_ref: string | null;
  status: "active" | "removed";
  removed_at: string | null;
  removed_reason: string | null;
  created_at: string;
}

export interface ShareholderHistoryEntry {
  id: string;
  shareholder_id: string | null;
  event_type: "added" | "updated" | "removed" | "transferred_in" | "transferred_out";
  full_name: string;
  counterparty: string | null;
  num_shares: number | null;
  share_percent: number | null;
  share_value: number | null;
  share_certificate_ref: string | null;
  note: string | null;
  effective_date: string | null;
  recorded_by_name: string | null;
  created_at: string;
}

export interface Director {
  id: string;
  company_id: string;
  full_name: string;
  citizenship_no: string | null;
  position: string | null;
  appointment_date: string | null;
  resignation_date: string | null;
  removal_date: string | null;
  removal_reason: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  status: "active" | "removed";
  created_at: string;
}

export interface DirectorHistoryEntry {
  id: string;
  director_id: string | null;
  event_type: "appointed" | "updated" | "removed" | "resigned";
  full_name: string;
  position: string | null;
  note: string | null;
  effective_date: string | null;
  recorded_by_name: string | null;
  created_at: string;
}

export interface CompanyDocument {
  id: string;
  company_id: string;
  r2_key: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  doc_type: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface CompanyOverview {
  company: CompanyStats;
  counts: { shareholders: number; directors: number; documents: number; generated_documents: number; processes: number };
  shareholders: Shareholder[];
  directors: Director[];
  documents: CompanyDocument[];
  generated_documents: {
    id: string;
    title: string;
    status: string;
    doc_number: string | null;
    created_at: string;
    updated_at: string | null;
    template: { en: string; ne: string } | null;
  }[];
  compliance: {
    summary: { total: number; done: number; overdue: number; due_soon: number; pending: number };
    tasks: ComplianceTask[];
  };
  processes: ProcessSummary[];
  primary_process: ProcessSummary | null;
  health: number;
  risk: "ok" | "warn" | "risk";
}

export interface ProcessSummary {
  id: string;
  title: string;
  process_type: string;
  status: ProcessStatus;
  company_id: string | null;
  company_name: string | null;
  company_name_ne: string | null;
  responsible_user_id: string | null;
  responsible_name: string | null;
  deadline: string | null;
  current_milestone_no: number;
  current_milestone_title: string | null;
  current_milestone_title_ne: string | null;
  progress: { done: number; total: number };
  created_at: string;
  updated_at: string | null;
}

export type ProcessStatus = "not_started" | "in_progress" | "on_hold" | "correction_required" | "completed" | "cancelled";

export interface ProcessMilestone {
  id: string;
  milestone_no: number;
  title: string;
  title_ne: string | null;
  status: "pending" | "in_progress" | "done" | "skipped";
  due_date: string | null;
  completed_at: string | null;
  notes: string | null;
}

export interface ProcessDetail {
  id: string;
  title: string;
  process_type: string;
  status: ProcessStatus;
  company_id: string | null;
  company: { id: string; name_en: string; name_ne: string | null; registration_no: string | null } | null;
  responsible_user_id: string | null;
  responsible: { id: string; full_name: string; email: string } | null;
  deadline: string | null;
  current_milestone_no: number;
  created_at: string;
  updated_at: string | null;
  milestones: ProcessMilestone[];
  notes: { id: string; note: string; milestone_id: string | null; created_at: string; user_name: string | null }[];
  attachments: { id: string; milestone_id: string | null; file_name: string; mime_type: string; size_bytes: number; created_at: string; uploaded_by_name: string | null; download_url: string }[];
  events: { id: string; event_type: string; milestone_id: string | null; detail: Record<string, unknown>; created_at: string; user_name: string | null }[];
  progress: { done: number; total: number };
}

export interface ProcessTemplateInfo {
  type: string;
  label: { en: string; ne: string };
  milestones: { en: string; ne: string }[];
}

export interface ComplianceTask {
  id: string;
  company_id: string | null;
  company_name: string | null;
  company_name_ne: string | null;
  title: string;
  title_ne: string | null;
  category: string;
  due_date: string;
  status: "pending" | "done" | "skipped";
  reminder_days_before: number;
  completed_at: string | null;
  note: string | null;
  source: "manual" | "rule";
  days_left: number;
  state: "overdue" | "due_soon" | "upcoming" | "done" | "skipped";
  created_at: string;
}

export interface ComplianceRule {
  id: string;
  slug: string;
  title: { en: string; ne: string };
  description: { en: string; ne: string } | null;
  category: string;
  company_type: string | null;
  anchor: "fiscal_year_end" | "registration_anniversary" | "custom";
  offset_days: number;
  reminder_days: number[];
  is_active: number;
}

export interface Reminder {
  id: string;
  company_id: string | null;
  process_id: string | null;
  task_id: string | null;
  title: string;
  due_date: string | null;
  remind_at: string;
  status: "scheduled" | "sent" | "dismissed";
  company_name: string | null;
  process_title: string | null;
  task_title: string | null;
  created_at: string;
}

/* ── Companies ──────────────────────────────────────────────── */
export function useMyCompaniesWithStats(status: "active" | "archived" | "all" = "active") {
  return useQuery<CompanyStats[]>({
    queryKey: ["my-companies-stats", status],
    queryFn: async () => (await api.get<CompanyStats[]>("/companies", { with_stats: 1, status, per_page: 100 })).data,
    staleTime: 20_000,
  });
}

export function useCompanyOverview(companyId: string | null) {
  return useQuery<CompanyOverview | null>({
    queryKey: ["company-overview", companyId],
    queryFn: async () => (companyId ? (await api.get<CompanyOverview>(`/companies/${companyId}/overview`)).data : null),
    enabled: !!companyId,
    staleTime: 15_000,
  });
}

export function useCreateCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CompanyInput) => (await api.post<CompanyStats>("/companies", input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-companies-stats"] });
      void qc.invalidateQueries({ queryKey: ["my-companies"] });
      void qc.invalidateQueries({ queryKey: ["my-companies-count"] });
    },
  });
}

export function useUpdateCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<CompanyInput> & { status?: string } }) =>
      (await api.patch<CompanyStats>(`/companies/${id}`, input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-companies-stats"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useArchiveCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del<CompanyStats>(`/companies/${id}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-companies-stats"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useRestoreCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<CompanyStats>(`/companies/${id}/restore`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["my-companies-stats"] }),
  });
}

/* ── Shareholders ───────────────────────────────────────────── */
export interface ShareholderInput {
  full_name: string;
  citizenship_no?: string;
  address?: string;
  share_percent?: number;
  share_type?: string;
  is_nominee?: boolean;
  num_shares?: number;
  share_value?: number;
  share_certificate_ref?: string;
}

export function useAddShareholder(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ShareholderInput) => (await api.post(`/companies/${companyId}/shareholders`, input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company-overview", companyId] });
    },
  });
}

export function useUpdateShareholder(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sid, input }: { sid: string; input: Partial<ShareholderInput> }) =>
      (await api.patch(`/companies/${companyId}/shareholders/${sid}`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export function useRemoveShareholder(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sid, reason }: { sid: string; reason?: string }) =>
      (await api.del(`/companies/${companyId}/shareholders/${sid}${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export function useTransferShares(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      sid: string;
      to_name: string;
      to_citizenship_no?: string;
      num_shares: number;
      share_value?: number;
      share_certificate_ref?: string;
      effective_date?: string;
      note?: string;
    }) => {
      const { sid, ...body } = input;
      return (await api.post(`/companies/${companyId}/shareholders/${sid}/transfer`, body)).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company-overview", companyId] });
      void qc.invalidateQueries({ queryKey: ["shareholder-history", companyId] });
    },
  });
}

export function useShareholderHistory(companyId: string | null) {
  return useQuery<ShareholderHistoryEntry[]>({
    queryKey: ["shareholder-history", companyId],
    queryFn: async () => (companyId ? (await api.get<ShareholderHistoryEntry[]>(`/companies/${companyId}/shareholders/history`)).data : []),
    enabled: !!companyId,
  });
}

/* ── Directors ──────────────────────────────────────────────── */
export interface DirectorInput {
  full_name: string;
  citizenship_no?: string;
  position?: string;
  appointment_date?: string;
  resignation_date?: string;
  removal_date?: string;
  removal_reason?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export function useAddDirector(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: DirectorInput) => (await api.post(`/companies/${companyId}/directors`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export function useUpdateDirector(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ did, input }: { did: string; input: Partial<DirectorInput> }) =>
      (await api.patch(`/companies/${companyId}/directors/${did}`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export function useRemoveDirector(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ did, removal_date, reason }: { did: string; removal_date?: string; reason?: string }) =>
      (
        await api.del(
          `/companies/${companyId}/directors/${did}?removal_date=${encodeURIComponent(removal_date ?? "")}&reason=${encodeURIComponent(reason ?? "")}`
        )
      ).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export function useDirectorHistory(companyId: string | null) {
  return useQuery<DirectorHistoryEntry[]>({
    queryKey: ["director-history", companyId],
    queryFn: async () => (companyId ? (await api.get<DirectorHistoryEntry[]>(`/companies/${companyId}/directors/history`)).data : []),
    enabled: !!companyId,
  });
}

/* ── Company documents ──────────────────────────────────────── */
export function useUploadCompanyDocument(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, docType }: { file: File; docType: string }) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("doc_type", docType);
      return (await api.upload(`/companies/${companyId}/documents`, fd)).data;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-overview", companyId] }),
  });
}

export async function downloadCompanyFile(docId: string, fileName: string): Promise<void> {
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const res = await fetch(`/api/v1/companies/documents/${docId}/download?XTransformPort=${gatewayPort}`, { credentials: "include" });
  if (!res.ok) throw new ApiError("DOWNLOAD_FAILED", `Download failed (${res.status})`, res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

/* ── Government processes ───────────────────────────────────── */
export function useMyProcesses(filters: { status?: string; company_id?: string } = {}) {
  return useQuery<ProcessSummary[]>({
    queryKey: ["my-processes", filters],
    queryFn: async () => (await api.get<ProcessSummary[]>("/processes", { per_page: 100, ...filters })).data,
    staleTime: 10_000,
  });
}

export function useProcess(id: string | null) {
  return useQuery<ProcessDetail | null>({
    queryKey: ["process", id],
    queryFn: async () => (id ? (await api.get<ProcessDetail>(`/processes/${id}`)).data : null),
    enabled: !!id,
  });
}

export function useProcessTemplates() {
  return useQuery<ProcessTemplateInfo[]>({
    queryKey: ["process-templates"],
    queryFn: async () => (await api.get<ProcessTemplateInfo[]>("/processes/templates/list")).data,
    staleTime: 300_000,
  });
}

export function useCreateProcess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      process_type: string;
      company_id?: string;
      deadline?: string;
      responsible_email?: string;
      notes?: string;
    }) => (await api.post("/processes", input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-processes"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useUpdateProcess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<{ title: string; status: ProcessStatus; deadline: string | null; responsible_email: string | null; company_id: string | null }> }) =>
      (await api.patch(`/processes/${id}`, input)).data,
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: ["my-processes"] });
      void qc.invalidateQueries({ queryKey: ["process", vars.id] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useCancelProcess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del(`/processes/${id}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-processes"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useAddMilestone(processId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; title_ne?: string; due_date?: string }) =>
      (await api.post(`/processes/${processId}/milestones`, input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["process", processId] });
      void qc.invalidateQueries({ queryKey: ["my-processes"] });
    },
  });
}

export function useUpdateMilestone(processId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mid, input }: { mid: string; input: Partial<{ title: string; title_ne: string; status: string; due_date: string | null; notes: string | null }> }) =>
      (await api.patch(`/processes/${processId}/milestones/${mid}`, input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["process", processId] });
      void qc.invalidateQueries({ queryKey: ["my-processes"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useAddProcessNote(processId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { note: string; milestone_id?: string }) =>
      (await api.post(`/processes/${processId}/notes`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["process", processId] }),
  });
}

export function useUploadProcessAttachment(processId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, milestoneId }: { file: File; milestoneId?: string }) => {
      const fd = new FormData();
      fd.append("file", file);
      if (milestoneId) fd.append("milestone_id", milestoneId);
      return (await api.upload(`/processes/${processId}/attachments`, fd)).data;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["process", processId] }),
  });
}

export async function downloadProcessFile(attId: string, fileName: string): Promise<void> {
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const res = await fetch(`/api/v1/processes/attachments/${attId}/download?XTransformPort=${gatewayPort}`, { credentials: "include" });
  if (!res.ok) throw new ApiError("DOWNLOAD_FAILED", `Download failed (${res.status})`, res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

export function useAddProcessReminder(processId: string | null) {
  return useMutation({
    mutationFn: async (input: { title?: string; remind_at: string }) =>
      (await api.post(`/processes/${processId}/reminders`, input)).data,
  });
}

/* ── Compliance ─────────────────────────────────────────────── */
export function useComplianceTasks(filters: { company_id?: string; status?: string } = {}) {
  return useQuery<ComplianceTask[]>({
    queryKey: ["compliance-tasks", filters],
    queryFn: async () => (await api.get<ComplianceTask[]>("/compliance/tasks", { per_page: 100, ...filters })).data,
    staleTime: 15_000,
  });
}

export function useCreateComplianceTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { company_id?: string; title: string; title_ne?: string; category: string; due_date: string; reminder_days_before?: number }) =>
      (await api.post("/compliance/tasks", input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance-tasks"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useUpdateComplianceTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<{ title: string; due_date: string; status: string; note: string | null; reminder_days_before: number }> }) =>
      (await api.patch(`/compliance/tasks/${id}`, input)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance-tasks"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
      void qc.invalidateQueries({ queryKey: ["my-companies-stats"] });
    },
  });
}

export function useDeleteComplianceTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del(`/compliance/tasks/${id}`)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance-tasks"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

export function useGenerateComplianceTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (companyId: string) =>
      (await api.post<{ tasks_created: number; rules_evaluated: number }>("/compliance/generate", { company_id: companyId })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance-tasks"] });
      void qc.invalidateQueries({ queryKey: ["company-overview"] });
    },
  });
}

/* ── Admin: compliance rules ────────────────────────────────── */
export function useComplianceRules(all = false) {
  return useQuery<ComplianceRule[]>({
    queryKey: ["compliance-rules", all],
    queryFn: async () => (await api.get<ComplianceRule[]>("/compliance/rules", all ? { all: 1 } : undefined)).data,
    staleTime: 60_000,
  });
}

export function useSaveComplianceRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: Partial<ComplianceRule> & { reminder_days?: number[] } }) => {
      if (id) return (await api.patch(`/compliance/rules/${id}`, input)).data;
      return (await api.post("/compliance/rules", input)).data;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["compliance-rules"] }),
  });
}

export function useDeleteComplianceRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del(`/compliance/rules/${id}`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["compliance-rules"] }),
  });
}

/* ── Reminders ──────────────────────────────────────────────── */
export function useReminders() {
  return useQuery<Reminder[]>({
    queryKey: ["my-reminders"],
    queryFn: async () => (await api.get<Reminder[]>("/compliance/reminders")).data,
    staleTime: 20_000,
  });
}

export function useDismissReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.patch(`/compliance/reminders/${id}`, { status: "dismissed" })).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["my-reminders"] }),
  });
}
