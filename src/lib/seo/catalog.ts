/* Server-side public SEO catalog.
 *
 * Combines the bundled content dictionary with the live public API so
 * server-rendered service and CMS pages work for every service — not
 * only the 28 bundled ones — while still rendering useful content if
 * the API is briefly unavailable.
 */
import { cache } from "react";
import { SERVICES, type Bi, type Service } from "@/arena/lib/data";
import { sortServiceCards } from "@/arena/lib/service-order";
import { fetchPublicApi } from "./server-api";

export const SITE_URL = "https://ekagajsetu.com";
export const SITE_NAME = "eKagajSetu";

export interface SeoFaq {
  q: Bi;
  a: Bi;
}

export interface SeoRelated {
  slug: string;
  title: Bi;
}

export interface SeoService {
  slug: string;
  cat: string;
  icon: string;
  title: Bi;
  desc: Bi;
  office: string;
  free: boolean;
  price: number;
  mins: number;
  docs: number;
  tag?: Bi;
  requirements: Bi[];
  steps: Bi[];
  faq: SeoFaq[];
  purpose: Bi | null;
  eligibility: Bi | null;
  attachments: Bi[];
  related: SeoRelated[];
  updatedAt: string | null;
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
}

interface ApiBi {
  en?: unknown;
  ne?: unknown;
}

interface ApiServiceRow {
  slug?: unknown;
  cat?: unknown;
  icon?: unknown;
  title?: unknown;
  desc?: unknown;
  office?: unknown;
  free?: unknown;
  price?: unknown;
  mins?: unknown;
  docs?: unknown;
  tag?: unknown;
  requirements?: unknown;
  steps?: unknown;
  faq?: unknown;
  purpose?: unknown;
  eligibility?: unknown;
  attachments?: unknown;
  related?: unknown;
  related_services?: unknown;
  is_active?: unknown;
  updated_at?: unknown;
}

export interface SeoCmsSection {
  id: string;
  title: Bi | null;
  body: Bi | null;
  data: unknown;
}

export interface SeoCmsPage {
  slug: string;
  title: Bi;
  seoTitle: string | null;
  seoDescription: string | null;
  schemaType: string | null;
  updatedAt: string | null;
  sections: SeoCmsSection[];
}

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function asBi(value: unknown): Bi | null {
  if (!value || typeof value !== "object") return null;
  const o = value as ApiBi;
  if (typeof o.en === "string" || typeof o.ne === "string") {
    return { en: typeof o.en === "string" ? o.en : "", ne: typeof o.ne === "string" ? o.ne : "" };
  }
  return null;
}

function biList(value: unknown): Bi[] {
  if (!Array.isArray(value)) return [];
  const out: Bi[] = [];
  for (const item of value) {
    const bi = asBi(item);
    if (bi && (bi.en || bi.ne)) out.push(bi);
  }
  return out;
}

function faqList(value: unknown): SeoFaq[] {
  if (!Array.isArray(value)) return [];
  const out: SeoFaq[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const o = item as { q?: unknown; a?: unknown };
    const q = asBi(o.q);
    const a = asBi(o.a);
    if (q && a && (q.en || q.ne) && (a.en || a.ne)) out.push({ q, a });
  }
  return out;
}

function fromStatic(s: Service): SeoService {
  return {
    slug: s.slug,
    cat: s.cat,
    icon: s.icon,
    title: s.title,
    desc: s.desc,
    office: s.office,
    free: s.free,
    price: s.price,
    mins: s.mins,
    docs: s.docs,
    tag: s.tag,
    requirements: s.requirements ?? [],
    steps: s.steps ?? [],
    faq: s.faq ?? [],
    purpose: s.purpose ?? null,
    eligibility: s.eligibility ?? null,
    attachments: s.attachments ?? [],
    related: [],
    updatedAt: null,
  };
}

function mergeService(staticSvc: Service | undefined, row: ApiServiceRow): SeoService | null {
  const base = staticSvc ? fromStatic(staticSvc) : null;
  const rawShopping = row.free;
  const free = rawShopping === true || rawShopping === 1 || rawShopping === "1";
  const price = Number.isFinite(Number(row.price)) ? Number(row.price) : base?.price ?? 0;
  const slug = typeof row.slug === "string" && row.slug ? row.slug : base?.slug;
  if (!slug) return null;

  const title = asBi(row.title) ?? base?.title ?? {
    en: titleFromSlug(slug),
    ne: titleFromSlug(slug),
  };
  const desc = asBi(row.desc) ?? base?.desc ?? {
    en: `Prepare the ${title.en} document in official Nepali format with eKagajSetu.`,
    ne: `eKagajSetu मार्फत आधिकारिक नेपाली ढाँचामा ${title.ne} कागजात तयार गर्नुहोस्।`,
  };

  let related: SeoRelated[] = [];
  if (Array.isArray(row.related_services)) {
    for (const r of row.related_services) {
      if (!r || typeof r !== "object") continue;
      const o = r as { slug?: unknown; title?: unknown };
      if (typeof o.slug === "string" && o.slug) {
        const t = asBi(o.title) ?? { en: titleFromSlug(o.slug), ne: titleFromSlug(o.slug) };
        related.push({ slug: o.slug, title: t });
      }
    }
  }
  if (related.length === 0 && Array.isArray(row.related)) {
    for (const r of row.related) {
      if (typeof r === "string" && r) {
        const staticRel = SERVICES.find((x) => x.slug === r);
        related.push({
          slug: r,
          title: staticRel?.title ?? { en: titleFromSlug(r), ne: titleFromSlug(r) },
        });
      }
    }
  }
  if (related.length === 0 && base) {
    related = SERVICES.filter((s) => s.cat === base.cat && s.slug !== slug)
      .slice(0, 4)
      .map((s) => ({ slug: s.slug, title: s.title }));
  }

  return {
    slug,
    cat: typeof row.cat === "string" ? row.cat : base?.cat ?? "company",
    icon: typeof row.icon === "string" ? row.icon : base?.icon ?? "file-text",
    title,
    desc,
    office: typeof row.office === "string" && row.office ? row.office : base?.office ?? "Government office",
    free,
    price,
    mins: Number.isFinite(Number(row.mins)) ? Number(row.mins) : base?.mins ?? 5,
    docs: Number.isFinite(Number(row.docs)) ? Number(row.docs) : base?.docs ?? 0,
    tag: asBi(row.tag) ?? base?.tag,
    requirements: biList(row.requirements).length ? biList(row.requirements) : base?.requirements ?? [],
    steps: biList(row.steps).length ? biList(row.steps) : base?.steps ?? [],
    faq: faqList(row.faq).length ? faqList(row.faq) : base?.faq ?? [],
    purpose: asBi(row.purpose) ?? base?.purpose ?? null,
    eligibility: asBi(row.eligibility) ?? base?.eligibility ?? null,
    attachments: biList(row.attachments).length ? biList(row.attachments) : base?.attachments ?? [],
    related,
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : base?.updatedAt ?? null,
  };
}

/** Resolve one service for metadata + server HTML. */
export const getServiceSeo = cache(async (slug: string): Promise<SeoService | null> => {
  const staticSvc = SERVICES.find((s) => s.slug === slug);
  const res = await fetchPublicApi<ApiEnvelope<ApiServiceRow>>(
    `/api/v1/services/${encodeURIComponent(slug)}`,
  );
  const row = res?.data;
  if (row) {
    if (row.is_active === false || row.is_active === 0) return null;
    return mergeService(staticSvc, row);
  }
  return staticSvc ? fromStatic(staticSvc) : null;
});

/** Public service catalogue (live API first, bundled catalogue fallback). */
export const getAllServicesSeo = cache(async (): Promise<SeoService[]> => {
  const res = await fetchPublicApi<ApiEnvelope<ApiServiceRow[]>>(
    "/api/v1/services?per_page=100",
  );
  const rows = Array.isArray(res?.data) ? res!.data : [];
  const mapped: SeoService[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.is_active === false || row.is_active === 0) continue;
    const slug = typeof row.slug === "string" ? row.slug : "";
    if (!slug || seen.has(slug)) continue;
    const svc = mergeService(SERVICES.find((s) => s.slug === slug), row);
    if (svc) {
      mapped.push(svc);
      seen.add(slug);
    }
  }
  for (const s of SERVICES) {
    if (!seen.has(s.slug)) {
      mapped.push(fromStatic(s));
      seen.add(s.slug);
    }
  }
  return sortServiceCards(mapped);
});

/** All active public service slugs (used by sitemap + internal links). */
export const getPublicServiceSlugs = cache(async (): Promise<string[]> => {
  const services = await getAllServicesSeo();
  return services.map((s) => s.slug);
});

/* Static fallback metadata for the published CMS pages. The live API
 * normally supplies the body sections; this keeps metadata useful if
 * the API is briefly unreachable. */
export const PAGE_META: Record<string, { title: string; description: string }> = {
  about: {
    title: "About us",
    description:
      "eKagajSetu is a Nepal-based bilingual document automation platform by Shree Laxmi Prem Associates Pvt. Ltd., Chabahil-07, Kathmandu.",
  },
  blog: {
    title: "Blog",
    description: "Guides and updates on Nepali government and legal documentation from eKagajSetu.",
  },
  careers: {
    title: "Careers",
    description: "Build Nepal's legal-tech future with the eKagajSetu team.",
  },
  partners: {
    title: "Partner advocates",
    description: "The eKagajSetu Partner Advocates Programme for Nepali legal professionals.",
  },
  press: {
    title: "Press kit",
    description: "eKagajSetu brand facts, boilerplate and media contact information.",
  },
  terms: {
    title: "Terms of service",
    description: "Terms of Service for using eKagajSetu documents and services.",
  },
  privacy: {
    title: "Privacy policy",
    description: "How eKagajSetu collects, uses and protects your information.",
  },
  refund: {
    title: "Refund policy",
    description: "Refund policy for eKagajSetu plans and paid services.",
  },
  data: {
    title: "Data residency (Nepal)",
    description: "Where eKagajSetu stores your data and our Nepal data-residency commitment.",
  },
  support: {
    title: "Support",
    description: "Contact the eKagajSetu help desk for product, billing and legal-policy support.",
  },
  "citizen-charter": {
    title: "Citizen Charter",
    description: "eKagajSetu Citizen Charter — our service commitments and standards.",
  },
  faq: {
    title: "Frequently Asked Questions",
    description: "Answers to common questions about eKagajSetu documents, pricing and accounts.",
  },
};

export const PUBLIC_PAGE_SLUGS = Object.keys(PAGE_META);

interface ApiCmsPage {
  page?: {
    slug?: unknown;
    title?: unknown;
    status?: unknown;
    seo_title?: unknown;
    seo_description?: unknown;
    schema_type?: unknown;
    updated_at?: unknown;
  };
  sections?: unknown;
}

function parseCmsPage(raw: ApiCmsPage | undefined | null): SeoCmsPage | null {
  const p = raw?.page;
  if (!p || typeof p.slug !== "string" || !p.slug) return null;
  if (p.status && p.status !== "published") return null;
  const fallback = PAGE_META[p.slug];
  const title = asBi(p.title) ?? {
    en: fallback?.title ?? titleFromSlug(p.slug),
    ne: fallback?.title ?? titleFromSlug(p.slug),
  };
  const sections: SeoCmsSection[] = [];
  if (Array.isArray(raw?.sections)) {
    for (const sec of raw!.sections) {
      if (!sec || typeof sec !== "object") continue;
      const o = sec as Record<string, unknown>;
      sections.push({
        id: typeof o.id === "string" ? o.id : `section-${sections.length}`,
        title: asBi(o.title),
        body: asBi(o.body),
        data: o.data,
      });
    }
  }
  return {
    slug: p.slug,
    title,
    seoTitle: typeof p.seo_title === "string" && p.seo_title.trim() ? p.seo_title.trim() : null,
    seoDescription:
      typeof p.seo_description === "string" && p.seo_description.trim()
        ? p.seo_description.trim()
        : null,
    schemaType: typeof p.schema_type === "string" ? p.schema_type : null,
    updatedAt: typeof p.updated_at === "string" ? p.updated_at : null,
    sections,
  };
}

/** Resolve a published CMS page for metadata + server HTML. */
export const getCmsPageSeo = cache(async (slug: string): Promise<SeoCmsPage | null> => {
  const res = await fetchPublicApi<ApiEnvelope<ApiCmsPage>>(
    `/api/v1/cms/pages/${encodeURIComponent(slug)}`,
  );
  const live = parseCmsPage(res?.data);
  if (live) return live;

  const fallback = PAGE_META[slug];
  if (!fallback) return null;
  return {
    slug,
    title: { en: fallback.title, ne: fallback.title },
    seoTitle: null,
    seoDescription: fallback.description,
    schemaType: null,
    updatedAt: null,
    sections: [],
  };
});

/** Public CMS pages available for sitemap + internal links. */
export const getPublicCmsPages = cache(async (): Promise<SeoCmsPage[]> => {
  const res = await fetchPublicApi<ApiEnvelope<Array<Record<string, unknown>>>>(
    "/api/v1/cms/pages",
  );
  const rows = Array.isArray(res?.data) ? res!.data : [];
  const pages: SeoCmsPage[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const slug = typeof row.slug === "string" ? row.slug : "";
    if (!slug || slug === "home" || seen.has(slug)) continue;
    if (row.status && row.status !== "published") continue;
    const fallback = PAGE_META[slug];
    const title = asBi(row.title) ?? {
      en: fallback?.title ?? titleFromSlug(slug),
      ne: fallback?.title ?? titleFromSlug(slug),
    };
    pages.push({
      slug,
      title,
      seoTitle:
        typeof row.seo_title === "string" && row.seo_title.trim() ? row.seo_title.trim() : null,
      seoDescription:
        typeof row.seo_description === "string" && row.seo_description.trim()
          ? row.seo_description.trim()
          : null,
      schemaType: typeof row.schema_type === "string" ? row.schema_type : null,
      updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
      sections: [],
    });
    seen.add(slug);
  }
  for (const slug of PUBLIC_PAGE_SLUGS) {
    if (seen.has(slug)) continue;
    const fallback = PAGE_META[slug];
    pages.push({
      slug,
      title: { en: fallback.title, ne: fallback.title },
      seoTitle: null,
      seoDescription: fallback.description,
      schemaType: null,
      updatedAt: null,
      sections: [],
    });
    seen.add(slug);
  }
  return pages;
});
