import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ensureApiService } from "@/lib/ensure-api-service";

/* Pre-paint theme resolution — identical to the original Arena index.html
   inline script (localStorage > prefers-color-scheme, default dark). */
const THEME_INIT = `(function () {
  try {
    var saved = localStorage.getItem("ks-theme");
    var prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    var theme = saved === "light" || saved === "dark" ? saved : prefersLight ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    var lang = localStorage.getItem("ks-lang");
    try {
      var q = new URLSearchParams(window.location.search).get("lang");
      if (q === "ne" || q === "en") lang = q;
    } catch (e2) {}
    if (lang === "ne") document.documentElement.lang = "ne";
  } catch (e) {}
})();`;

export const SITE_URL = "https://ekagajsetu.com";
const SITE_NAME = "eKagajSetu";
const SITE_TITLE = "eKagajSetu — Nepal Government & Legal Document Platform";
const SITE_DESCRIPTION =
  "eKagajSetu (कागज सेतु) is Nepal's bilingual platform for government and legal documents. Learn official processes, generate company registration, MOA/AOA, applications, declarations and court papers in statutory Nepali formats with Bikram Sambat dates, then export PDF/DOCX for OCR, IRD, courts and ward offices.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "eKagajSetu",
    "कागज सेतु",
    "Nepal government documents",
    "company registration Nepal",
    "MOA AOA Nepal",
    "OCR Nepal",
    "IRD Nepal",
    "ward office application",
    "court documents Nepal",
    "legal documents Nepal",
    "Bikram Sambat dates",
    "PDF DOCX",
    "ekagajsetu.com",
  ],
  authors: [{ name: "eKagajSetu", url: SITE_URL }],
  creator: "eKagajSetu",
  publisher: "eKagajSetu",
  category: "Business & Legal Documents",
  alternates: {
    canonical: "/",
    languages: {
      "en-NP": "/",
      "ne-NP": "/?lang=ne",
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_NP",
    alternateLocale: ["ne_NP"],
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "eKagajSetu — Nepal Government & Legal Document Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
      { url: "/logo.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.svg",
    apple: "/apple-touch-icon.png",
  },
  /* Search Console / Bing verification — set GitHub repository
     variables GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION
     (mapped in deploy-web.yml) and re-run the deploy workflow.
     Empty values render no meta tag. See docs/SEARCH_CONSOLE.md. */
  verification: {
    google: (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? "").trim() || undefined,
    other: {
      ...((process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ?? "").trim()
        ? { "msvalidate.01": (process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ?? "").trim() }
        : {}),
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070b18",
};

/* Structured data (static, truthful, no invented ratings/reviews/articles). */
function structuredData() {
  const orgId = `${SITE_URL}/#organization`;
  const siteId = `${SITE_URL}/#website`;
  const pageId = `${SITE_URL}/#webpage`;
  const appId = `${SITE_URL}/#software`;
  const serviceId = `${SITE_URL}/#service`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu", "eKagaj Setu"],
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/apple-touch-icon.png`,
          width: 180,
          height: 180,
        },
        image: `${SITE_URL}/og-image.png`,
        description:
          "eKagajSetu is a Nepali/English SaaS that helps individuals, companies, lawyers and professionals prepare government and legal documents in official Nepali formats.",
        areaServed: {
          "@type": "Country",
          name: "Nepal",
        },
      },
      {
        "@type": "WebSite",
        "@id": siteId,
        url: SITE_URL,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu"],
        description: SITE_DESCRIPTION,
        inLanguage: ["en-NP", "ne-NP"],
        publisher: { "@id": orgId },
      },
      {
        "@type": "WebPage",
        "@id": pageId,
        url: SITE_URL,
        name: SITE_TITLE,
        description: SITE_DESCRIPTION,
        isPartOf: { "@id": siteId },
        about: [{ "@id": orgId }, { "@id": serviceId }],
        inLanguage: ["en-NP", "ne-NP"],
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${SITE_URL}/og-image.png`,
          width: 1200,
          height: 630,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}/#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${SITE_URL}/`,
          },
        ],
      },
      {
        "@type": "SoftwareApplication",
        "@id": appId,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu"],
        url: SITE_URL,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any modern web browser",
        description:
          "Bilingual web application for drafting Nepal government and legal documents with statutory Nepali formats, Bikram Sambat dates and PDF/DOCX export.",
        inLanguage: ["en-NP", "ne-NP"],
        publisher: { "@id": orgId },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "NPR",
          description:
            "A free plan is available with one free document every day; paid plans cover additional documents and features.",
          url: SITE_URL,
        },
        featureList: [
          "Government process guides in Nepali and English",
          "Statutory document drafts with Bikram Sambat dates",
          "PDF and DOCX export",
          "Document numbering per office",
          "Secure account with optional two-factor authentication",
        ],
      },
      {
        "@type": "Service",
        "@id": serviceId,
        name: "Nepal government and legal document preparation",
        serviceType: "Government and legal document drafting platform",
        provider: { "@id": orgId },
        areaServed: {
          "@type": "Country",
          name: "Nepal",
        },
        description:
          "Online preparation of applications, company registration documents (MOA/AOA), name and address changes, certified copies, declarations and court documents for submission to Nepali government offices, courts, OCR, IRD and ward offices.",
        url: SITE_URL,
      },
    ],
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  /* Server render side-effect: revive the API mini-service if it
     is down (idempotent port probe — no-op when already serving). */
  void ensureApiService();
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className="antialiased">
        {/* Google Fonts — same families & weights as the approved design.
            App Router: this root layout wraps the single "/" route, so the
            pages/_document rule does not apply here. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router root layout, single route */}
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@300;400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()) }}
        />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
