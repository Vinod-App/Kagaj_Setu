"use client";
/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Phase 4 document engine API hooks

   Templates (dynamic specs), documents (drafts, autosave,
   generation, files), edited content, versions, attachments and
   real binary downloads through the sandbox gateway.
   ═══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiUrl, ApiError, readCsrfCookie } from "./client";
import type { FormData, RenderedDocument, TemplateSpec } from "@/lib/doc-engine";

/* ── Shapes ─────────────────────────────────────────────────── */
export interface TemplateSummary {
  id: string;
  service_id: string | null;
  code: string;
  title: { en: string; ne: string };
  description: { en: string; ne: string } | null;
  file_format: string;
  doc_type: string;
  is_active: number;
  status: "draft" | "reviewed" | "approved" | "archived" | null;
  version_no: number | null;
  created_at: string;
  updated_at: string | null;
}

export interface TemplateVersion {
  id: string;
  version_no: number;
  changelog: string | null;
  status: "draft" | "reviewed" | "approved" | "archived";
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
}

export interface TemplateDetail {
  template: {
    id: string;
    service_id: string | null;
    code: string;
    title: { en: string; ne: string };
    description: { en: string; ne: string } | null;
    file_format: string;
    doc_type: string;
    is_active: number;
    current_version_no: number;
    created_at: string;
    updated_at: string | null;
  };
  spec: TemplateSpec;
  status: "draft" | "reviewed" | "approved" | "archived";
  version: TemplateVersion;
  versions: TemplateVersion[];
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  company_id: string | null;
  company_name: string | null;
  service_id: string | null;
  service: { slug: string; title: { en: string; ne: string } | null } | null;
  template_id: string | null;
  template: { code: string; title: { en: string; ne: string } | null } | null;
  title: string;
  status: "draft" | "pending_payment" | "generating" | "generated" | "submitted" | "failed" | "archived";
  doc_number: string | null;
  fiscal_year: string | null;
  last_generated_at: string | null;
  current_version_no: number;
  created_at: string;
  updated_at: string | null;
  versions?: DocumentVersionRow[];
}

export interface DocumentVersionRow {
  id: string;
  document_id: string;
  version_no: number;
  field_data: FormData;
  created_by: string | null;
  created_at: string;
}

export interface DocumentFile {
  id: string;
  document_id: string;
  version_no: number;
  format: "pdf" | "docx";
  file_name: string;
  mime_type: string;
  size_bytes: number;
  doc_number: string | null;
  created_at: string;
  download_url: string;
}

export interface DocumentAttachment {
  id: string;
  document_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  attachment_type: string;
  created_at: string;
}

export interface MyCompany {
  id: string;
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
  /* capital structure + fiscal year (company profile) — used by the
     spec-driven autoFromCompany prefill (capital-change master) */
  authorized_capital?: number | null;
  issued_capital?: number | null;
  paid_up_capital?: number | null;
  fiscal_year?: string | null;
}

/* ── Templates ──────────────────────────────────────────────── */
export function useTemplates(status?: string) {
  return useQuery<TemplateSummary[]>({
    queryKey: ["templates", status ?? "all"],
    queryFn: async () => (await api.get<TemplateSummary[]>("/templates", status ? { status } : undefined)).data,
    staleTime: 60_000,
  });
}

export function useTemplate(code: string | null, opts?: { published?: boolean }) {
  const published = opts?.published === true;
  return useQuery<TemplateDetail | null>({
    queryKey: ["template", code, published ? "published" : "latest"],
    queryFn: async () =>
      code
        ? (await api.get<TemplateDetail>(`/templates/${code}`, published ? { published: 1 } : undefined)).data
        : null,
    enabled: !!code,
    staleTime: 60_000,
  });
}

export function useAdminSaveSpec() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, spec, changelog, doc_type, title }: { code: string; spec: unknown; changelog?: string; doc_type?: string; title?: { en: string; ne: string } }) =>
      (await api.put(`/templates/${code}/spec`, { spec, changelog, doc_type, title })).data,
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: ["template", vars.code] });
      void qc.invalidateQueries({ queryKey: ["templates"] });
    },
  });
}

export function useAdminCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { code: string; title: { en: string; ne: string }; description?: { en: string; ne: string }; service_id?: string; doc_type?: string; spec?: unknown }) =>
      (await api.post("/templates", input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

export function useAdminTemplateStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, status, changelog }: { code: string; status: "draft" | "reviewed" | "approved" | "archived"; changelog?: string }) =>
      (await api.post(`/templates/${code}/status`, { status, changelog })).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["templates"] });
      void qc.invalidateQueries({ queryKey: ["template"] });
    },
  });
}

/* ── Companies ──────────────────────────────────────────────── */
export function useMyCompanies() {
  return useQuery<MyCompany[]>({
    queryKey: ["my-companies"],
    queryFn: async () => (await api.get<MyCompany[]>("/companies", { per_page: 100 })).data,
    staleTime: 30_000,
  });
}

export interface CompanyShareholder {
  id: string;
  full_name: string;
  citizenship_no: string | null;
  address: string | null;
  share_percent: number | null;
  share_type: string | null;
}

export interface CompanyDirector {
  id: string;
  full_name: string;
  position: string | null;
  address: string | null;
  /** present when the vault carries it (SELECT * from company_directors) */
  phone?: string | null;
}

/** Full company profile (detail + shareholders + directors) for the render context. */
export function useCompanyProfile(companyId: string | null) {
  return useQuery<{
    company: MyCompany;
    shareholders: CompanyShareholder[];
    directors: CompanyDirector[];
  } | null>({
    queryKey: ["company-profile", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const company = (await api.get<MyCompany>(`/companies/${companyId}`)).data;
      const shareholders = (await api.get<CompanyShareholder[]>(`/companies/${companyId}/shareholders`)).data;
      const directors = (await api.get<CompanyDirector[]>(`/companies/${companyId}/directors`)).data;
      return { company, shareholders, directors };
    },
    enabled: !!companyId,
    staleTime: 30_000,
  });
}

/* ── Documents ──────────────────────────────────────────────── */
export function useMyDocuments(status?: string) {
  return useQuery<DocumentRecord[]>({
    queryKey: ["my-documents", status ?? "all"],
    queryFn: async () => (await api.get<DocumentRecord[]>("/documents", { per_page: 100, ...(status ? { status } : {}) })).data,
  });
}

export function useDocument(id: string | null) {
  return useQuery<DocumentRecord | null>({
    queryKey: ["document", id],
    queryFn: async () => (id ? (await api.get<DocumentRecord>(`/documents/${id}`)).data : null),
    enabled: !!id,
  });
}

export function useDocumentFiles(id: string | null) {
  return useQuery<DocumentFile[]>({
    queryKey: ["document-files", id],
    queryFn: async () => (id ? (await api.get<DocumentFile[]>(`/documents/${id}/files`)).data : []),
    enabled: !!id,
  });
}

export function useDocumentAttachments(id: string | null) {
  return useQuery<DocumentAttachment[]>({
    queryKey: ["document-attachments", id],
    queryFn: async () => (id ? (await api.get<DocumentAttachment[]>(`/documents/${id}/attachments`)).data : []),
    enabled: !!id,
  });
}

export function useCreateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { service_id: string; template_id?: string; company_id?: string; title?: string; field_data?: FormData }) =>
      (await api.post<DocumentRecord>("/documents", input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["my-documents"] }),
  });
}

/** Delete a document (draft or generated) — purges versions,
 *  files and attachments server-side, then refreshes the list. */
export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.del<{ deleted: boolean; id: string }>(`/documents/${id}`)).data,
    onSuccess: (_d, id) => {
      void qc.invalidateQueries({ queryKey: ["my-documents"] });
      void qc.removeQueries({ queryKey: ["document", id] });
      void qc.removeQueries({ queryKey: ["document-content", id] });
      void qc.removeQueries({ queryKey: ["document-files", id] });
    },
  });
}

/** Autosave — fires often, never invalidates (silent draft persistence).
 * company_id re-links a draft that was created before the visitor
 * picked their vault company. */
export function saveDocumentData(id: string, fieldData: FormData, title?: string, companyId?: string) {
  return api.put(`/documents/${id}/data`, {
    field_data: fieldData,
    ...(title ? { title } : {}),
    ...(companyId ? { company_id: companyId } : {}),
  });
}

export function useGenerateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, format }: { id: string; format: "pdf" | "docx" | "both" }) =>
      (
        await api.post<{ documentId: string; docNumber: string | null; status: string; files: { id: string; format: string; file_name: string; size_bytes: number; download_url: string }[]; warnings?: string[]; pdfAvailable?: boolean }>(
          `/documents/${id}/generate`,
          { format },
        )
      ).data,
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: ["document", vars.id] });
      void qc.invalidateQueries({ queryKey: ["my-documents"] });
      void qc.invalidateQueries({ queryKey: ["document-files", vars.id] });
    },
  });
}

/** Resolved content (RenderedDocument) for the editor. */
export function useDocumentContent(id: string | null) {
  return useQuery<RenderedDocument | null>({
    queryKey: ["document-content", id],
    queryFn: async () => (id ? (await api.get<RenderedDocument>(`/documents/${id}/content`)).data : null),
    enabled: !!id,
    staleTime: 0,
  });
}

export function useSaveContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content, changelog }: { id: string; content: RenderedDocument; changelog?: string }) =>
      (await api.put<{ saved: boolean; version_no: number }>(`/documents/${id}/content`, { content, changelog })).data,
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: ["document", vars.id] });
      void qc.invalidateQueries({ queryKey: ["my-documents"] });
    },
  });
}

export function useRestoreVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, versionNo }: { id: string; versionNo: number }) =>
      (await api.post(`/documents/${id}/versions/${versionNo}/restore`)).data,
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: ["document", vars.id] });
      void qc.invalidateQueries({ queryKey: ["my-documents"] });
    },
  });
}

export function useUploadAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file, attachmentType }: { id: string; file: File; attachmentType?: string }) => {
      const fd = new FormData();
      fd.append("file", file);
      if (attachmentType) fd.append("attachment_type", attachmentType);
      return (await api.upload(`/documents/${id}/attachments`, fd)).data;
    },
    onSuccess: (_d, vars) => void qc.invalidateQueries({ queryKey: ["document-attachments", vars.id] }),
  });
}

export function useDeleteAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ attId, docId }: { attId: string; docId: string }) => api.del(`/documents/attachments/${attId}`),
    onSuccess: (_d, vars) => void qc.invalidateQueries({ queryKey: ["document-attachments", vars.docId] }),
  });
}

/* ── Binary download (auth cookie + gateway port) ───────────── */
export async function downloadDocFile(url: string, fallbackName: string): Promise<void> {
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const sep = url.includes("?") ? "&" : "?";
  const res = await fetch(`${url}${sep}XTransformPort=${gatewayPort}`, { credentials: "include" });
  if (!res.ok) throw new ApiError("DOWNLOAD_FAILED", `Download failed (${res.status})`, res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

/* ── Official master-DOCX live preview ──────────────────────── */
/**
 * Renders the CURRENT form data through the official master Word
 * template on the server (run-level replacement + LibreOffice PDF
 * conversion — identical to what generation produces) and returns a
 * blob URL for an inline <iframe>/<object> preview. Nothing is
 * stored server-side. Caller must revoke the URL.
 */
export async function fetchMasterPreview(documentId: string, data: FormData, timeoutMs = 60_000): Promise<string> {
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`/api/v1/documents/${documentId}/preview-file?XTransformPort=${gatewayPort}`, {
      method: "POST",
      headers: {
        Accept: "application/pdf",
        "Content-Type": "application/json",
        ...(readCsrfCookie() ? { "X-CSRF-Token": readCsrfCookie() } : {}),
      },
      credentials: "include",
      signal: controller.signal,
      body: JSON.stringify({ data }),
    });
    if (!res.ok) {
      /* surface the API error envelope when present */
      let message = `Preview failed (${res.status})`;
      try {
        const json = (await res.json()) as { error?: { message?: string } };
        if (json?.error?.message) message = json.error.message;
      } catch { /* binary/error mismatch — keep default */ }
      throw new ApiError("PREVIEW_FAILED", message, res.status);
    }
    const blob = await res.blob();
    if (blob.size === 0) throw new ApiError("PREVIEW_FAILED", "Empty preview", 0);
    return URL.createObjectURL(blob);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") {
      throw new ApiError("TIMEOUT", "Preview render timed out", 408);
    }
    throw new ApiError("NETWORK_ERROR", "Cannot reach the preview renderer", 0, e);
  } finally {
    window.clearTimeout(timer);
  }
}

/* ── Master preview with Free-plan DOCX fallback ──────────────
   Cloudflare Workers (Free) has no LibreOffice PDF bridge, so
   /preview-file answers 501 PDF_UNAVAILABLE there. In that case
   fetch the same rendered document as DOCX (/preview-docx, pure
   server-side OOXML — always works) and render it in the browser
   with a layout-preserving DOCX renderer for the live preview.
   Locally / on a bridged deployment the faithful PDF path is unchanged. */
export type MasterPreview =
  | { kind: "pdf"; url: string }
  | { kind: "docx"; url: string; fileName?: string };

export async function fetchMasterPreviewAny(
  documentId: string,
  data: FormData,
  timeoutMs = 60_000
): Promise<MasterPreview> {
  try {
    const url = await fetchMasterPreview(documentId, data, timeoutMs);
    return { kind: "pdf", url };
  } catch (e) {
    /* Duck-type the error instead of `instanceof ApiError`: in the
       production (OpenNext/Turbopack) bundle the client module can
       be duplicated across chunks, which makes instanceof fail and
       silently skip this fallback — the preview then stays blank on
       Cloudflare even though /preview-docx works. Status 501,
       code PDF_UNAVAILABLE, or the server's message all qualify. */
    const err = e as { status?: unknown; code?: unknown; message?: unknown };
    const status = typeof err?.status === "number" ? err.status : undefined;
    const code = typeof err?.code === "string" ? err.code : undefined;
    const message = typeof err?.message === "string" ? err.message : "";
    const isPdfUnavailable =
      status === 501 ||
      code === "PDF_UNAVAILABLE" ||
      /not available in this runtime|PDF_BRIDGE_URL|conversion is not available/i.test(message);
    if (!isPdfUnavailable) throw e;
  }
  /* PDF unavailable → DOCX bytes (same-origin, CSRF). We return a blob
     URL so the preview component can render it with a layout-preserving
     DOCX viewer (page breaks, margins, tables) instead of lossy HTML. */
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const res = await fetch(`/api/v1/documents/${documentId}/preview-docx?XTransformPort=${gatewayPort}`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Type": "application/json",
      ...(readCsrfCookie() ? { "X-CSRF-Token": readCsrfCookie() } : {}),
    },
    credentials: "include",
    body: JSON.stringify({ data }),
  });
  if (!res.ok) {
    let message = `Preview failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) message = json.error.message;
    } catch { /* keep default */ }
    throw new ApiError("PREVIEW_FAILED", message, res.status);
  }
  const blob = await res.blob();
  if (blob.size === 0) throw new ApiError("PREVIEW_FAILED", "Empty preview", 0);
  return { kind: "docx", url: URL.createObjectURL(blob), fileName: "preview.docx" };
}

/* ── Share Transfer Deed live preview (official master DOCX) ──
   Renders the current dedicated form payload through the approved
   share-transfer master DOCX. /preview-file returns PDF; when the
   runtime has no PDF bridge (501 PDF_UNAVAILABLE) we fall back to
   the rendered DOCX so the in-browser viewer can display it. */
export async function fetchShareTransferPreviewAny(
  data: Record<string, unknown>,
  timeoutMs = 60_000
): Promise<MasterPreview> {
  const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const post = async (path: string, accept: string) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`/api/v1/share-transfer-deed/${path}?XTransformPort=${gatewayPort}`, {
        method: "POST",
        headers: {
          Accept: accept,
          "Content-Type": "application/json",
          ...(readCsrfCookie() ? { "X-CSRF-Token": readCsrfCookie() } : {}),
        },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        let message = `Preview failed (${res.status})`;
        let code: string | undefined;
        try {
          const json = (await res.json()) as { error?: { message?: string; code?: string } };
          if (json?.error?.message) message = json.error.message;
          if (json?.error?.code) code = json.error.code;
        } catch { /* keep default */ }
        throw new ApiError(code ?? "PREVIEW_FAILED", message, res.status);
      }
      const blob = await res.blob();
      if (blob.size === 0) throw new ApiError("PREVIEW_FAILED", "Empty preview", 0);
      return URL.createObjectURL(blob);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e instanceof DOMException && e.name === "AbortError") {
        throw new ApiError("TIMEOUT", "Preview render timed out", 408);
      }
      throw new ApiError("NETWORK_ERROR", "Cannot reach the preview renderer", 0, e);
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    const url = await post("preview-file", "application/pdf");
    return { kind: "pdf", url };
  } catch (e) {
    const err = e as { status?: unknown; code?: unknown; message?: unknown };
    const status = typeof err?.status === "number" ? err.status : undefined;
    const code = typeof err?.code === "string" ? err.code : undefined;
    const message = typeof err?.message === "string" ? err.message : "";
    const isPdfUnavailable =
      status === 501 ||
      code === "PDF_UNAVAILABLE" ||
      /not available in this runtime|PDF_BRIDGE_URL|conversion is not available/i.test(message);
    if (!isPdfUnavailable) throw e;
  }
  const url = await post(
    "preview-docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
  return { kind: "docx", url, fileName: "share-transfer-preview.docx" };
}

/* ── Payment flow (sandbox) ─────────────────────────────────── */
export function useInitiateDocumentPayment() {
  return useMutation({
    mutationFn: async ({ documentId, amountNpr, gateway }: { documentId: string; amountNpr: number; gateway: string }) =>
      (await api.post<{ transaction: { id: string; status: string }; payment_url: string | null; reused?: boolean }>("/payments/initiate", {
        gateway,
        amount_npr: amountNpr,
        document_id: documentId,
      })).data,
  });
}

export function useVerifyPayment() {
  return useMutation({
    mutationFn: async (txnId: string) =>
      (await api.post<{ transaction: { id: string; status: string } }>(`/payments/${txnId}/verify`)).data,
  });
}

/* ══════════════════════════════════════════════════════════════
   Official master-DOCX template management (admin)
   Binary endpoints reached with the admin session cookie.
   ══════════════════════════════════════════════════════════════ */

/** Download the original master .docx (admin). */
export async function downloadMasterDocx(code: string): Promise<void> {
  const url = apiUrl(`/templates/${encodeURIComponent(code)}/master-docx`);
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new ApiError("DOWNLOAD_FAILED", `Download failed (${res.status})`, res.status);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `${code}-master.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

/** Reference PDF rendered from the master bytes (admin) — returns a blob URL. */
export async function fetchMasterReferencePdf(code: string): Promise<string> {
  const url = apiUrl(`/templates/${encodeURIComponent(code)}/master-docx/reference`);
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    let message = `Reference PDF failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) message = json.error.message;
    } catch { /* keep default */ }
    throw new ApiError("REFERENCE_FAILED", message, res.status);
  }
  return URL.createObjectURL(await res.blob());
}

/** Upload an updated master .docx — validated server-side against the
 *  bindings BEFORE storing; creates a new DRAFT template version. */
export function useUploadMasterDocx() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, file, changelog }: { code: string; file: File; changelog?: string }) => {
      const fd = new FormData();
      fd.append("file", file);
      if (changelog) fd.append("changelog", changelog);
      return (await api.upload(`/templates/${encodeURIComponent(code)}/master-docx`, fd)).data as {
        template_id: string;
        version_no: number;
        status: string;
        master_r2_key: string;
        reference_r2_key: string | null;
        bindings_created?: number;
        message: string;
      };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["templates"] });
      void qc.invalidateQueries({ queryKey: ["template"] });
    },
  });
}

export interface MasterTestGenerateResult {
  template_code: string;
  master_version: string;
  founder_count: number;
  checks: {
    paragraph_count_master: number;
    paragraph_count_output: number;
    sect_pr_identical: boolean;
    styles_identical: boolean;
    replacements: { token: string; from: string; to: string }[];
  };
  docx_base64: string;
  pdf_base64: string | null;
  pdf_available: boolean;
}

/** Test-generate from the master with the built-in QA sample (admin). */
export function useMasterTestGenerate() {
  return useMutation({
    mutationFn: async (code: string) =>
      (await api.post<MasterTestGenerateResult>(`/templates/${encodeURIComponent(code)}/test-generate`, {})).data,
  });
}

/* ═══════════════════════════════════════════════════════════════
   Company Objectives Library (Admin-managed, DB-backed)
   ═══════════════════════════════════════════════════════════════ */

export interface ObjectiveItem {
  id: string;
  category_id: string;
  text: { ne: string; en: string };
  sort_order: number;
  is_active: boolean;
}

export interface ObjectiveCategory {
  id: string;
  slug: string;
  title: { ne: string; en: string };
  description: { ne: string; en: string };
  icon: string;
  sort_order: number;
  is_active: boolean;
  allow_visitor_edit: boolean;
  item_count?: number;
  items: ObjectiveItem[];
}

/** Visitor: active categories with their active objective items. */
export function useObjectiveLibrary() {
  return useQuery<ObjectiveCategory[]>({
    queryKey: ["objectives", "library"],
    queryFn: async () => (await api.get<ObjectiveCategory[]>("/objectives")).data,
    staleTime: 120_000,
  });
}

/** Admin: every category (incl. inactive) with all items. */
export function useAdminObjectiveLibrary() {
  return useQuery<ObjectiveCategory[]>({
    queryKey: ["objectives", "admin"],
    queryFn: async () => (await api.get<ObjectiveCategory[]>("/objectives/all")).data,
    staleTime: 30_000,
  });
}

export function useCreateObjectiveCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      slug: string; title_ne: string; title_en: string;
      description_ne?: string; description_en?: string; icon?: string;
      allow_visitor_edit?: boolean;
      items?: { text_ne: string; text_en?: string }[];
    }) => (await api.post("/objectives/categories", input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useUpdateObjectiveCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: {
      id: string; slug?: string; title_ne?: string; title_en?: string;
      description_ne?: string; description_en?: string; icon?: string;
      sort_order?: number; is_active?: boolean; allow_visitor_edit?: boolean;
    }) => (await api.patch(`/objectives/categories/${id}`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useDeleteObjectiveCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del(`/objectives/categories/${id}`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useAddObjectiveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, text_ne, text_en }: { categoryId: string; text_ne: string; text_en?: string }) =>
      (await api.post(`/objectives/categories/${categoryId}/items`, { text_ne, text_en })).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useUpdateObjectiveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: { id: string; text_ne?: string; text_en?: string; sort_order?: number; is_active?: boolean }) =>
      (await api.patch(`/objectives/items/${id}`, input)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useDeleteObjectiveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.del(`/objectives/items/${id}`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}

export function useReorderObjectiveItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, item_ids }: { categoryId: string; item_ids: string[] }) =>
      (await api.post(`/objectives/categories/${categoryId}/reorder`, { item_ids })).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["objectives"] }),
  });
}
