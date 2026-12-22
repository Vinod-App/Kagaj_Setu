import type { MetadataRoute } from "next";

/* eKagajSetu exposes one public Next.js route (/, a hash-routed SPA).
   Hash fragments are not separate indexable URLs, so the sitemap lists
   the canonical public entry points only. Private areas (admin, dashboard,
   account, API) are intentionally excluded and disallowed in robots.txt. */
const SITE_URL = "https://ekagajsetu.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/?lang=ne`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.9,
      alternates: {
        languages: {
          "en-NP": `${SITE_URL}/`,
          "ne-NP": `${SITE_URL}/?lang=ne`,
        },
      },
    },
  ];
}
