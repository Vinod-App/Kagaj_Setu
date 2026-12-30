/* ══════════════════════════════════════════════════════════════
   eKagajSetu — server-state hooks (React Query)
   Every hook hydrates from /api/v1 and falls back to the bundled
   content dictionary (the approved prototype data) so the visual
   experience is never degraded when the API is unreachable.
   `placeholderData` guarantees an identical first paint — the API
   payload (seeded from the same source) replaces it silently.
   ══════════════════════════════════════════════════════════════ */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { api, type PaginationMeta } from "./client";
import {
  SERVICES,
  CATEGORIES,
  OFFICES,
  PLANS,
  POSTS,
  CHARTER,
  FAQS,
  bi,
  type Service,
  type Bi,
} from "@/arena/lib/data";

const STALE_TIME = 5 * 60 * 1000;

/* ── Types mirroring the API payloads ───────────────────────── */
export interface ApiHealth {
  status: "ok" | "degraded";
  version: string;
  environment: string;
  timestamp: string;
  checks: {
    database: { status: string; appliedMigrations: number; tableCount: number };
    storage: { status: string };
  };
}

interface ApiServiceRow {
  id: string;
  slug: string;
  cat: string;
  icon: string;
  title: Bi;
  office: string;
  desc: Bi;
  free: 0 | 1;
  price: number;
  pricing_type?: "free" | "paid" | "subscription_included" | "pay_per_document";
  unlimited_free?: 0 | 1 | boolean;
  mins: number;
  tag: Bi | null;
  docs: number;
  requirements: Bi[];
  steps: Bi[];
  faq: { q: Bi; a: Bi }[];
}

interface ApiOfficeRow {
  id: string;
  short: string;
  name: Bi;
  icon: string;
  note: Bi;
}

/** Static dictionary rows lack `id` — acceptable as placeholder-only data. */
type OfficeOrPlaceholder = ApiOfficeRow | (Omit<ApiOfficeRow, "id"> & { id?: string });

interface ApiCategoryRow {
  id: string;
  label: Bi;
  icon: string;
}

interface ApiPlanRow {
  id: string;
  name: Bi;
  tagline: Bi | null;
  badge: Bi | null;
  price: { daily: number; weekly: number; monthly: number; yearly: number };
  quota: Record<string, string>;
  limits?: Record<string, number> | null;
  unlimited_usage?: boolean;
  features: Bi[];
  excluded: Bi[];
  highlight: 0 | 1;
  duration_days?: number | null;
}

interface ApiCmsSection {
  id: string;
  section_key: string;
  data: unknown;
  sort_order: number;
}

interface ApiCmsPage {
  page: { id: string; slug: string; title: Bi; status: string };
  sections: ApiCmsSection[];
}

export type FrontendPlan = (typeof PLANS)[number];
export type FrontendPost = (typeof POSTS)[number];
export type FrontendCharterRow = (typeof CHARTER)[number];
export type FrontendFaq = (typeof FAQS)[number];

/* ── Mappers (API row -> exact frontend shape) ──────────────── */
function toService(r: ApiServiceRow): Service {
  return {
    slug: r.slug,
    cat: r.cat,
    icon: r.icon,
    title: r.title,
    office: r.office,
    desc: r.desc,
    free: r.free === 1,
    price: r.price,
    mins: r.mins,
    tag: r.tag ?? undefined,
    docs: r.docs,
    requirements: r.requirements,
    steps: r.steps,
    faq: r.faq,
  };
}

function toPlan(r: ApiPlanRow): FrontendPlan {
  return {
    id: r.id,
    name: r.name,
    price: r.price,
    quota: r.quota ?? {},
    durationDays: r.duration_days ?? null,
    limits: r.limits ?? {},
    unlimitedUsage: !!r.unlimited_usage,
    tagline: r.tagline ?? bi("", ""),
    highlight: r.highlight === 1,
    badge: r.badge ?? undefined,
    features: r.features,
    excluded: r.excluded,
  } as FrontendPlan;
}

/* ── Health ─────────────────────────────────────────────────── */
export function useHealth(): UseQueryResult<ApiHealth> {
  return useQuery({
    queryKey: ["health"],
    queryFn: async () => (await api.get<ApiHealth>("/health", undefined, { background: true })).data,
    refetchInterval: 60 * 1000,
    staleTime: 30 * 1000,
    retry: 1,
  });
}

/* ── Services ───────────────────────────────────────────────── */
export function useServices() {
  const q = useQuery({
    queryKey: ["services"],
    queryFn: async () => {
      const res = await api.get<ApiServiceRow[]>("/services", { per_page: 100 });
      return res.data.map(toService);
    },
    placeholderData: SERVICES,
    staleTime: STALE_TIME,
    retry: 1,
  });
  const services = q.data ?? SERVICES;
  return {
    services,
    total: services.length,
    isLoading: q.isPending,
    isLive: q.isSuccess,
    offline: q.isError,
    refetch: q.refetch,
  };
}

/* ── Offices ────────────────────────────────────────────────── */
export function useOffices() {
  const q = useQuery({
    queryKey: ["offices"],
    queryFn: async () => (await api.get<ApiOfficeRow[]>("/offices")).data as OfficeOrPlaceholder[],
    placeholderData: OFFICES as OfficeOrPlaceholder[],
    staleTime: STALE_TIME,
    retry: 1,
  });
  const offices = q.data ?? OFFICES;
  return { offices, isLoading: q.isPending, isLive: q.isSuccess, offline: q.isError };
}

/* ── Categories (API + the UI-only "all" pseudo-category) ───── */
const ALL_CATEGORY = CATEGORIES[0]; /* { id: "all", ... } — kept client-side by design */
export function useCategories() {
  const q = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const rows = (await api.get<ApiCategoryRow[]>("/categories")).data;
      return [ALL_CATEGORY, ...rows];
    },
    placeholderData: CATEGORIES,
    staleTime: STALE_TIME,
    retry: 1,
  });
  const categories = q.data ?? CATEGORIES;
  return { categories, isLoading: q.isPending, isLive: q.isSuccess, offline: q.isError };
}

/* ── Subscription plans ─────────────────────────────────────── */
export function usePlans() {
  const q = useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await api.get<ApiPlanRow[]>("/subscriptions/plans")).data.map(toPlan),
    placeholderData: PLANS,
    /* Prices, quotas and validity are admin-edited at any time: always
       refetch on mount/focus so the public portal never shows a stale
       plan configuration from the in-memory cache. */
    staleTime: 0,
    retry: 1,
  });
  const plans = q.data ?? PLANS;
  return { plans, isLoading: q.isPending, isLive: q.isSuccess, offline: q.isError };
}

/* ── CMS content (blog posts · citizen charter · FAQs) ──────── */
export function useCmsContent() {
  const blog = useQuery({
    queryKey: ["cms", "blog"],
    queryFn: async () => {
      const page = (await api.get<ApiCmsPage>("/cms/pages/blog")).data;
      return page.sections.map((s) => s.data as FrontendPost);
    },
    placeholderData: POSTS,
    staleTime: STALE_TIME,
    retry: 1,
  });

  const charter = useQuery({
    queryKey: ["cms", "citizen-charter"],
    queryFn: async () => {
      const page = (await api.get<ApiCmsPage>("/cms/pages/citizen-charter")).data;
      return page.sections.map((s) => s.data as FrontendCharterRow);
    },
    placeholderData: CHARTER,
    staleTime: STALE_TIME,
    retry: 1,
  });

  const faqs = useQuery({
    queryKey: ["cms", "faq"],
    queryFn: async () => {
      const page = (await api.get<ApiCmsPage>("/cms/pages/faq")).data;
      return page.sections.map((s) => s.data as FrontendFaq);
    },
    placeholderData: FAQS,
    staleTime: STALE_TIME,
    retry: 1,
  });

  return {
    posts: blog.data ?? POSTS,
    charter: charter.data ?? CHARTER,
    faqs: faqs.data ?? FAQS,
    isLoading: blog.isPending || charter.isPending || faqs.isPending,
    isLive: blog.isSuccess && charter.isSuccess && faqs.isSuccess,
    offline: blog.isError || charter.isError || faqs.isError,
  };
}

/* ── Pagination helper for future list screens ──────────────── */
export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta | null;
}

/* ═══════════════════════════════════════════════════════════════
   Phase 3 — dynamic public portal hooks
   Every hook keeps the bundled content dictionary as placeholder so
   the first paint is byte-identical to the approved design; the API
   payload replaces it silently when live.
   ═══════════════════════════════════════════════════════════════ */

/* ── Service detail (Phase 3 §5) ────────────────────────────── */

export interface ServiceDetail extends Service {
  id: string;
  is_active: boolean;
  pricing_type?: "free" | "paid" | "subscription_included" | "pay_per_document";
  unlimited_free?: boolean;
  purpose: Bi | null;
  eligibility: Bi | null;
  attachments: Bi[];
  related: string[];
  related_services: Service[];
  created_at: string;
  updated_at: string | null;
}

interface ApiServiceDetailRow extends Omit<ApiServiceRow, never> {
  is_active: 0 | 1;
  purpose: Bi | null;
  eligibility: Bi | null;
  attachments: Bi[];
  related: string[];
  related_services: ApiServiceRow[];
  created_at: string;
  updated_at: string | null;
}

function toServiceDetail(r: ApiServiceDetailRow): ServiceDetail {
  return {
    ...toService(r),
    id: r.id,
    is_active: r.is_active === 1,
    pricing_type: r.pricing_type ?? (r.free === 1 ? "free" : "paid"),
    unlimited_free: r.unlimited_free === 1 || r.unlimited_free === true,
    purpose: r.purpose,
    eligibility: r.eligibility,
    attachments: r.attachments ?? [],
    related: r.related ?? [],
    related_services: (r.related_services ?? []).map(toService),
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

export function useServiceDetail(slug: string | null) {
  return useQuery({
    queryKey: ["service", slug],
    queryFn: async () => toServiceDetail((await api.get<ApiServiceDetailRow>(`/services/${slug}`)).data),
    enabled: Boolean(slug),
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/* ── Testimonials ───────────────────────────────────────────── */

export interface FrontendTestimonial {
  quote: Bi;
  name: string;
  role: Bi | null;
  initials: string | null;
  rating: number;
}

export function useTestimonials() {
  const q = useQuery({
    queryKey: ["cms", "testimonials"],
    queryFn: async () => (await api.get<FrontendTestimonial[]>("/cms/testimonials")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { testimonials: q.data ?? [], isLive: q.isSuccess, offline: q.isError };
}

/* ── Home CMS content (hero · how-it-works · banner · SEO) ──── */

export interface HeroContent {
  eyebrow: Bi;
  title1: Bi;
  title2a: Bi;
  title2b: Bi;
  sub: Bi;
  sub2: Bi;
  cta1: Bi;
  cta2: Bi;
}
export interface HowStep { n: string; icon: string; t: Bi; d: Bi; }
export interface BannerContent { message: Bi; href: string | null; }

export interface HomeCms {
  status: string;
  hero: HeroContent | null;
  how: HowStep[] | null;
  banner: BannerContent | null;
  seo: {
    seo_title: string | null;
    seo_description: string | null;
    og_image: string | null;
    canonical_url: string | null;
    schema_type: string | null;
  } | null;
}

const EMPTY_HOME: HomeCms = { status: "published", hero: null, how: null, banner: null, seo: null };

export function useHomeCms() {
  const q = useQuery({
    queryKey: ["cms", "home"],
    queryFn: async () => {
      const page = (await api.get<ApiCmsPage>("/cms/pages/home")).data;
      const home: HomeCms = {
        status: page.page.status,
        hero: null,
        how: null,
        banner: null,
        seo: {
          seo_title: (page.page as { seo_title?: string | null }).seo_title ?? null,
          seo_description: (page.page as { seo_description?: string | null }).seo_description ?? null,
          og_image: (page.page as { og_image?: string | null }).og_image ?? null,
          canonical_url: (page.page as { canonical_url?: string | null }).canonical_url ?? null,
          schema_type: (page.page as { schema_type?: string | null }).schema_type ?? null
        }
      };
      for (const s of page.sections) {
        if (s.section_key === "hero" && s.data) home.hero = s.data as HeroContent;
        if (s.section_key === "how" && s.data) {
          const parsed = s.data as { steps?: HowStep[] };
          home.how = Array.isArray(parsed.steps) && parsed.steps.length > 0 ? parsed.steps : null;
        }
        if (s.section_key === "banner" && s.data) home.banner = s.data as BannerContent;
      }
      return home;
    },
    placeholderData: EMPTY_HOME,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { home: q.data ?? EMPTY_HOME, isLive: q.isSuccess, offline: q.isError };
}

/* ── Managed navigation ─────────────────────────────────────── */

export interface NavItem {
  id: string;
  location: string;
  label: Bi;
  href: string;
  sort_order: number;
  is_active: boolean;
}

export function useCmsNav(location: "header" | "footer-company" | "footer-legal") {
  const q = useQuery({
    queryKey: ["cms", "nav", location],
    queryFn: async () => (await api.get<NavItem[]>("/cms/nav", { location })).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { items: q.data ?? [], isLive: q.isSuccess, offline: q.isError };
}

/* ── Site settings (footer / contact) ───────────────────────── */

export interface SiteSettings {
  site_name?: string;
  support_email?: string;
  support_phone?: string;
  footer_about?: Bi;
  footer_address?: Bi;
  footer_legal_note?: Bi;
  contact_intro?: Bi;
}

export function useSiteSettings() {
  const q = useQuery({
    queryKey: ["cms", "settings"],
    queryFn: async () => (await api.get<SiteSettings>("/cms/settings")).data,
    staleTime: STALE_TIME,
    retry: 1,
  });
  return { settings: q.data ?? {}, isLive: q.isSuccess, offline: q.isError };
}

/* ── Database-backed portal search ──────────────────────────── */

export interface PortalSearchParams {
  q?: string;
  category?: string;
  office?: string;
  free?: boolean;
  sort?: "popularity" | "-popularity" | "created_at" | "-created_at" | "price_npr" | "-price_npr";
}

export function usePortalSearch(params: PortalSearchParams) {
  return useQuery({
    queryKey: ["search", params],
    queryFn: async () => {
      const res = await api.get<ApiServiceRow[]>("/services", {
        per_page: 100,
        q: params.q || undefined,
        category: params.category || undefined,
        office: params.office || undefined,
        free: params.free === undefined || params.free === null ? undefined : params.free ? 1 : 0,
        sort: params.sort
      });
      return { services: res.data.map(toService), meta: res.meta };
    },
    staleTime: 60 * 1000,
    retry: 1,
  });
}

/* ── Generic CMS page (admin-created pages) ─────────────────── */

export interface CmsSection {
  id: string;
  section_key: string;
  title: Bi | null;
  body: Bi | null;
  data: unknown;
  sort_order: number;
  is_active: boolean;
}

export interface CmsPagePayload {
  page: {
    id: string;
    slug: string;
    title: Bi;
    status: string;
    seo_title?: string | null;
    seo_description?: string | null;
    og_image?: string | null;
    canonical_url?: string | null;
    schema_type?: string | null;
    created_at?: string;
    updated_at?: string | null;
  };
  sections: CmsSection[];
}

export function useCmsPage(slug: string | null, preview = false) {
  return useQuery({
    queryKey: ["cms", "page", slug, preview],
    queryFn: async () => (await api.get<CmsPagePayload>(`/cms/pages/${slug}`, preview ? { preview: 1 } : undefined)).data,
    enabled: Boolean(slug),
    staleTime: 30 * 1000,
    retry: 0,
  });
}

/* ── Contact & newsletter (public mutations) ────────────────── */

export async function submitContactMessage(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  locale?: "en" | "ne";
}): Promise<{ received: boolean }> {
  return (await api.post<{ received: boolean }>("/cms/contact", input)).data;
}

export async function subscribeNewsletter(email: string, locale: "en" | "ne" = "en"): Promise<{ subscribed: boolean; already: boolean }> {
  return (await api.post<{ subscribed: boolean; already: boolean }>("/cms/newsletter", { email, locale })).data;
}
