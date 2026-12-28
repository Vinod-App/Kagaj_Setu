import type { MetadataRoute } from "next";

/* eKagajSetu public sitemap.

   The app is a single client-rendered SPA with clean Next.js path
   aliases for the public content pages:
     /                         landing (bilingual via ?lang=ne)
     /service/<slug>           public service detail
     /page/<slug>              published CMS pages (About, Terms, ...)

   Private areas (admin, app, auth, account, mobile, API) are excluded
   and disallowed in robots.txt. Service/CMS slugs are read from the
   live public API on each request (so newly published admin content
   appears automatically) with a static fallback if the API is
   unreachable. */
const SITE_URL = "https://ekagajsetu.com";

/* Generated per request so admin-published services/CMS pages appear
   without waiting for a frontend rebuild. */
export const dynamic = "force-dynamic";

const FALLBACK_SERVICE_SLUGS = [
  "company-registration",
  "address-change",
  "company-registration-application",
  "name-change",
  "capital-change",
  "share-transfer",
  "liquidation",
  "prati-lipi",
  "nibedan",
  "ghoshana-patra",
  "board-minute",
  "pan-vat",
  "tax-return",
  "trademark",
  "court-plaint",
  "power-of-attorney",
  "rent-agreement",
  "employment-contract",
  "labour-audit",
  "director-change",
];

const FALLBACK_PAGE_SLUGS = [
  "about",
  "blog",
  "careers",
  "partners",
  "press",
  "terms",
  "privacy",
  "refund",
  "data",
  "support",
  "citizen-charter",
  "faq",
];

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
}

/* Read public slugs from the API Worker through the Cloudflare service
   binding (`API`, see root wrangler.jsonc). Fetching the public hostname
   from inside the web Worker would be a same-zone self-subrequest, so the
   binding is used instead. Local/Node builds have no binding and fall
   back to the static slug lists below. */
async function fetchApiJson<T>(path: string, timeoutMs = 3000): Promise<T | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as {
      API?: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> };
    };
    const api = env.API;
    if (!api || typeof api.fetch !== "function") return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await api.fetch(
        new Request(`https://ekagajsetu.com${path}`, {
          headers: { Accept: "application/json" },
        }),
        { signal: controller.signal }
      );
      if (!res.ok) return null;
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function normaliseSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) return null;
  return slug;
}

async function getPublicSlugs(): Promise<{ services: string[]; pages: string[] }> {
  const [servicesRes, pagesRes] = await Promise.all([
    fetchApiJson<ApiEnvelope<Array<{ slug?: unknown; is_active?: unknown }>>>("/api/v1/services"),
    fetchApiJson<ApiEnvelope<Array<{ slug?: unknown; status?: unknown }>>>("/api/v1/cms/pages"),
  ]);

  const serviceList = Array.isArray(servicesRes?.data) ? servicesRes!.data : [];
  const pageList = Array.isArray(pagesRes?.data) ? pagesRes!.data : [];

  const services = serviceList
    .filter((s) => s && s.is_active !== false)
    .map((s) => normaliseSlug(s.slug))
    .filter((s): s is string => Boolean(s));

  const pages = pageList
    .filter((p) => p && (p.status === undefined || p.status === "published"))
    .map((p) => normaliseSlug(p.slug))
    .filter((s): s is string => Boolean(s) && s !== "home");

  return {
    services: services.length > 0 ? Array.from(new Set(services)) : FALLBACK_SERVICE_SLUGS,
    pages: pages.length > 0 ? Array.from(new Set(pages)) : FALLBACK_PAGE_SLUGS,
  };
}

function localizedEntries(
  path: string,
  lastModified: Date,
  changeFrequency: "daily" | "weekly" | "monthly",
  priority: number
): MetadataRoute.Sitemap {
  const cleanPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  const enUrl = `${SITE_URL}${cleanPath}`;
  const neUrl = `${SITE_URL}${cleanPath}?lang=ne`;
  const languages = {
    "en-NP": enUrl,
    "ne-NP": neUrl,
  };
  return [
    {
      url: enUrl,
      lastModified,
      changeFrequency,
      priority,
      alternates: { languages },
    },
    {
      url: neUrl,
      lastModified,
      changeFrequency,
      priority: Math.max(0.1, Number((priority - 0.1).toFixed(1))),
      alternates: { languages },
    },
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const { services, pages } = await getPublicSlugs();

  const entries: MetadataRoute.Sitemap = [
    ...localizedEntries("/", lastModified, "weekly", 1),
    ...services.flatMap((slug) =>
      localizedEntries(`/service/${slug}`, lastModified, "weekly", 0.8)
    ),
    ...pages.flatMap((slug) =>
      localizedEntries(`/page/${slug}`, lastModified, "monthly", 0.6)
    ),
  ];

  return entries;
}
