/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — admin API hooks (Phase 3 CMS + catalogue management)
   Thin React Query wrappers over /api/v1 with automatic cache
   invalidation so every mutation refreshes the admin tables AND the
   public portal queries.
   ═══════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { api } from "./client";
import type { Bi } from "@/arena/lib/data";
import type {
  CmsPagePayload,
  FrontendTestimonial,
  NavItem,
  ServiceDetail,
  SiteSettings,
} from "./hooks";

const STALE_TIME = 30 * 1000;

/* ── shared types ───────────────────────────────────────────── */

export interface AdminPage {
  id: string;
  slug: string;
  title: Bi;
  status: "draft" | "published" | "archived" | string;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
  canonical_url: string | null;
  schema_type: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string | null;
  section_count?: number;
}

export interface MediaItem {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  alt_text: string | null;
  purpose: string;
  r2_key: string;
  url: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface AdminOffice {
  id: string;
  short: string;
  name: Bi;
  icon: string;
  note: Bi | null;
  office_type: string;
  website: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface AdminCategory {
  id: string;
  db_id: string;
  slug: string;
  label: Bi;
  icon: string;
  is_active: boolean;
  sort_order: number;
  service_count?: number;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: "new" | "read" | "resolved" | string;
  ip_address: string | null;
  created_at: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  locale: string;
  created_at: string;
}

/* ── queries ────────────────────────────────────────────────── */

export function useAdminPages() {
  return useQuery({
    queryKey: ["admin", "pages"],
    queryFn: async () => (await api.get<AdminPage[]>("/cms/pages")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminPageSections(slug: string | null) {
  return useQuery({
    queryKey: ["admin", "page", slug],
    queryFn: async () => (await api.get<CmsPagePayload>(`/cms/pages/${slug}`, { preview: 1 })).data,
    enabled: Boolean(slug),
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminMedia() {
  return useQuery({
    queryKey: ["admin", "media"],
    queryFn: async () => (await api.get<MediaItem[]>("/cms/media")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminTestimonials() {
  return useQuery({
    queryKey: ["admin", "testimonials"],
    queryFn: async () => (await api.get<(FrontendTestimonial & { id: string; is_active: boolean; sort_order: number })[]>("/cms/testimonials/all")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminNav() {
  return useQuery({
    queryKey: ["admin", "nav"],
    queryFn: async () => (await api.get<NavItem[]>("/cms/nav", { all: 1 })).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminOffices() {
  return useQuery({
    queryKey: ["admin", "offices"],
    queryFn: async () => (await api.get<AdminOffice[]>("/offices/all")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => (await api.get<AdminCategory[]>("/categories/all")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminServices() {
  return useQuery({
    queryKey: ["admin", "services"],
    queryFn: async () =>
      (await api.get<ServiceDetail[]>("/services", { per_page: 100, all: 1 })).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminContactMessages() {
  return useQuery({
    queryKey: ["admin", "contact"],
    queryFn: async () => (await api.get<ContactMessage[]>("/cms/contact-messages", { per_page: 50 })).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => (await api.get<SiteSettings>("/cms/settings")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

export function useAdminSubscribers() {
  return useQuery({
    queryKey: ["admin", "subscribers"],
    queryFn: async () => (await api.get<NewsletterSubscriber[]>("/cms/newsletter/subscribers")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/* ── mutations (auto-invalidate admin + public caches) ──────── */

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

/* pages */
export const useCreatePage = () =>
  useInvalidatingMutation((input: { slug: string; title: Bi; status?: string; seo_title?: string; seo_description?: string }) =>
    api.post("/cms/pages", input), ["admin", "cms"]);

export const useUpdatePage = () =>
  useInvalidatingMutation((input: { slug: string; title?: Bi; status?: string; seo_title?: string | null; seo_description?: string | null; og_image?: string | null; canonical_url?: string | null; schema_type?: string | null }) =>
    api.patch(`/cms/pages/${input.slug}`, input), ["admin", "cms"]);

export const useDeletePage = () =>
  useInvalidatingMutation((slug: string) => api.del(`/cms/pages/${slug}`), ["admin", "cms"]);

/* sections */
export const useUpsertSection = () =>
  useInvalidatingMutation((input: { page: string; key: string; data?: unknown; title?: Bi | null; body?: Bi | null; sort_order?: number; is_active?: boolean }) =>
    api.put(`/cms/pages/${input.page}/sections/${input.key}`, {
      data: input.data,
      title: input.title,
      body: input.body,
      sort_order: input.sort_order,
      is_active: input.is_active
    }), ["admin", "cms"]);

export const useDeleteSection = () =>
  useInvalidatingMutation((input: { page: string; key: string }) =>
    api.del(`/cms/pages/${input.page}/sections/${input.key}`), ["admin", "cms"]);

/* media */
export const useUploadMedia = () =>
  useInvalidatingMutation((formData: FormData) => api.upload<MediaItem>("/cms/media", formData), ["admin", "media"]);

export const useDeleteMedia = () =>
  useInvalidatingMutation((id: string) => api.del(`/cms/media/${id}`), ["admin", "media"]);

export const useUpdateMedia = () =>
  useInvalidatingMutation((input: { id: string; alt_text?: string | null; purpose?: string }) =>
    api.patch(`/cms/media/${input.id}`, input), ["admin", "media"]);

/* testimonials */
export const useCreateTestimonial = () =>
  useInvalidatingMutation((input: { quote: Bi; name: string; role?: Bi | null; initials?: string; rating?: number; is_active?: boolean }) =>
    api.post("/cms/testimonials", input), ["admin", "cms"]);

export const useUpdateTestimonial = () =>
  useInvalidatingMutation((input: { id: string; quote?: Bi; name?: string; role?: Bi | null; initials?: string; rating?: number; is_active?: boolean; sort_order?: number }) =>
    api.patch(`/cms/testimonials/${input.id}`, input), ["admin", "cms"]);

export const useDeleteTestimonial = () =>
  useInvalidatingMutation((id: string) => api.del(`/cms/testimonials/${id}`), ["admin", "cms"]);

/* navigation */
export const useCreateNavItem = () =>
  useInvalidatingMutation((input: { location: string; label: Bi; href: string; sort_order?: number; is_active?: boolean }) =>
    api.post("/cms/nav", input), ["admin", "cms", "nav"]);

export const useUpdateNavItem = () =>
  useInvalidatingMutation((input: { id: string; label?: Bi; href?: string; sort_order?: number; is_active?: boolean }) =>
    api.patch(`/cms/nav/${input.id}`, input), ["admin", "cms", "nav"]);

export const useDeleteNavItem = () =>
  useInvalidatingMutation((id: string) => api.del(`/cms/nav/${id}`), ["admin", "cms", "nav"]);

/* settings */
export const useUpdateSettings = () =>
  useInvalidatingMutation((input: Partial<SiteSettings>) => api.patch<SiteSettings>("/cms/settings", input), ["admin", "cms", "settings"]);

/* contact inbox */
export const useUpdateContactMessage = () =>
  useInvalidatingMutation((input: { id: string; status: "new" | "read" | "resolved" }) =>
    api.patch(`/cms/contact-messages/${input.id}`, { status: input.status }), ["admin", "contact"]);

/* offices */
export const useCreateOffice = () =>
  useInvalidatingMutation((input: { name: Bi; short: string; office_type?: string; icon?: string; note?: Bi | null; website?: string | null; is_active?: boolean }) =>
    api.post("/offices", input), ["admin", "offices", "offices"]);

export const useUpdateOffice = () =>
  useInvalidatingMutation((input: { id: string; name?: Bi; short?: string; office_type?: string; icon?: string; note?: Bi | null; website?: string | null; is_active?: boolean; sort_order?: number }) =>
    api.patch(`/offices/${input.id}`, input), ["admin", "offices", "offices"]);

export const useDeleteOffice = () =>
  useInvalidatingMutation((id: string) => api.del(`/offices/${id}`), ["admin", "offices", "offices"]);

/* categories */
export const useCreateCategory = () =>
  useInvalidatingMutation((input: { slug: string; label: Bi; icon?: string; is_active?: boolean }) =>
    api.post("/categories", input), ["admin", "categories", "categories"]);

export const useUpdateCategory = () =>
  useInvalidatingMutation((input: { id: string; slug?: string; label?: Bi; icon?: string; is_active?: boolean; sort_order?: number }) =>
    api.patch(`/categories/${input.id}`, input), ["admin", "categories", "categories"]);

export const useDeleteCategory = () =>
  useInvalidatingMutation((id: string) => api.del(`/categories/${id}`), ["admin", "categories", "categories"]);

/* services */
export interface ServiceWriteInput {
  slug?: string;
  cat?: string;
  office?: string;
  icon?: string | null;
  title?: Bi;
  desc?: Bi;
  purpose?: Bi | null;
  eligibility?: Bi | null;
  free?: boolean;
  price?: number;
  pricing_type?: "free" | "paid" | "subscription_included" | "pay_per_document";
  unlimited_free?: boolean;
  mins?: number | null;
  tag?: Bi | null;
  docs?: number;
  requirements?: Bi[];
  attachments?: Bi[];
  steps?: Bi[];
  related?: string[];
  faq?: { q: Bi; a: Bi }[];
  is_active?: boolean;
  sort_order?: number;
}

export const useCreateService = () =>
  useInvalidatingMutation((input: ServiceWriteInput & { slug: string; cat: string; office: string; title: Bi; desc: Bi }) =>
    api.post("/services", input), ["admin", "services", "services", "phase6"]);

export const useUpdateService = () =>
  useInvalidatingMutation((input: { slug: string } & ServiceWriteInput) =>
    api.patch(`/services/${input.slug}`, input), ["admin", "services", "services", "service", "phase6"]);

export const useDeleteService = () =>
  useInvalidatingMutation((slug: string) => api.del(`/services/${slug}`), ["admin", "services", "services", "phase6"]);

/* R2 media URL builder (goes through the sandbox gateway) */
export function mediaSrc(url: string): string {
  return `${url}?XTransformPort=${process.env.NEXT_PUBLIC_API_PORT ?? "3001"}`;
}
