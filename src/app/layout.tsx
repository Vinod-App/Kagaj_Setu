import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ensureApiService } from "@/lib/ensure-api-service";
import { organizationWebsiteGraph } from "@/lib/seo/schema";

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
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationWebsiteGraph()).replace(/</g, "\\u003c"),
          }}
        />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
