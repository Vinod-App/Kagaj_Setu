import type { MetadataRoute } from "next";
import { getAllServicesSeo, getPublicCmsPages } from "@/lib/seo/catalog";

/* eKagajSetu public sitemap.
 *
 * One canonical HTTPS URL per public page: the homepage, every active
 * public service landing page (/service/<slug>) and every published
 * public CMS page (/page/<slug>). The Nepali variant (?lang=ne) is
 * declared as an hreflang alternate, never as a duplicate <loc>.
 * Private areas (admin, app, auth, account, mobile, API, search) and
 * admin draft previews are excluded and disallowed in robots.txt.
 *
 * `lastmod` uses the content's real update timestamp from the public
 * API; when the API does not expose a timestamp it is omitted rather
 * than filled with request time or an invented date.
 */
const SITE_URL = "https://ekagajsetu.com";

/* Generated per request so admin-published services/CMS pages appear
   without waiting for a frontend rebuild. */
export const dynamic = "force-dynamic";

function validDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  /* Reject obviously invalid dates (epoch/placeholder values). */
  if (d.getUTCFullYear() < 2000) return null;
  return d;
}

function rankDate(dates: Array<Date | null>): Date | null {
  const valid = dates.filter((d): d is Date => Boolean(d));
  if (valid.length === 0) return null;
  return new Date(Math.max(...valid.map((d) => d.getTime())));
}

function entry(
  path: string,
  lastModified: Date | null,
  changeFrequency: "daily" | "weekly" | "monthly",
  priority: number,
): MetadataRoute.Sitemap[number] {
  const clean = path === "/" ? "/" : path.replace(/\/+$/, "");
  const enUrl = `${SITE_URL}${clean}`;
  const neUrl = `${SITE_URL}${clean}?lang=ne`;
  const out: MetadataRoute.Sitemap[number] = {
    url: enUrl,
    changeFrequency,
    priority,
    alternates: {
      languages: {
        "en-NP": enUrl,
        "ne-NP": neUrl,
        "x-default": enUrl,
      },
    },
  };
  if (lastModified) out.lastModified = lastModified;
  return out;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [services, pages] = await Promise.all([
    getAllServicesSeo(),
    getPublicCmsPages(),
  ]);

  const allDates = [
    ...services.map((s) => validDate(s.updatedAt)),
    ...pages.map((p) => validDate(p.updatedAt)),
  ];
  const homepageDate = rankDate(allDates);

  const entries: MetadataRoute.Sitemap = [
    entry("/", homepageDate, "weekly", 1),
    ...services.map((s) =>
      entry(
        `/service/${s.slug}`,
        validDate(s.updatedAt),
        "weekly",
        0.8,
      ),
    ),
    ...pages.map((p) =>
      entry(
        `/page/${p.slug}`,
        validDate(p.updatedAt),
        "monthly",
        0.6,
      ),
    ),
  ];

  /* Deduplicate <loc> URLs defensively (slug lists can overlap). */
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (seen.has(e.url)) return false;
    seen.add(e.url);
    return true;
  });
}
