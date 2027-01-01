import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "./catalog";

export type SeoLang = "en" | "ne";

export function langFromParam(value: unknown): SeoLang {
  return value === "ne" ? "ne" : "en";
}

export function canonicalFor(path: string, lang: SeoLang): string {
  const clean = path === "/" ? "/" : path.replace(/\/+$/, "");
  return `${SITE_URL}${clean}${lang === "ne" ? "?lang=ne" : ""}`;
}

export function languageAlternates(path: string): Record<string, string> {
  const clean = path === "/" ? "/" : path.replace(/\/+$/, "");
  return {
    "en-NP": `${SITE_URL}${clean}`,
    "ne-NP": `${SITE_URL}${clean}?lang=ne`,
    "x-default": `${SITE_URL}${clean}`,
  };
}

export function buildPageMetadata({
  title,
  description,
  path,
  lang,
}: {
  title: string;
  description: string;
  path: string;
  lang: SeoLang;
}): Metadata {
  const absoluteTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const canonical = canonicalFor(path, lang);
  const ogImage = `${SITE_URL}/og-image.png`;
  return {
    title: { absolute: absoluteTitle },
    description,
    alternates: {
      canonical,
      languages: languageAlternates(path),
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: lang === "ne" ? "ne_NP" : "en_NP",
      alternateLocale: lang === "ne" ? ["en_NP"] : ["ne_NP"],
      url: canonical,
      title: absoluteTitle,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: absoluteTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: absoluteTitle,
      description,
      images: [ogImage],
    },
  };
}

export const NOT_FOUND_METADATA: Metadata = {
  title: `Page not found · ${SITE_NAME}`,
  robots: { index: false, follow: false },
};
