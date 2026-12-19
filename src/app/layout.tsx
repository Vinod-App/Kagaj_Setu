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
    if (lang === "ne") document.documentElement.lang = "ne";
  } catch (e) {}
})();`;

export const metadata: Metadata = {
  title: "One Platform for Every Government Paper",
  description:
    "eKagajSetu | कागज सेतु — Nepal's smart government & legal document platform. Learn government processes, generate official Nepali documents in minutes, export PDF/DOCX and submit to OCR, IRD, Courts and Ward offices.",
  keywords: [
    "eKagajSetu",
    "Nepal government documents",
    "company registration Nepal",
    "OCR",
    "IRD",
    "legal documents",
    "PDF DOCX",
  ],
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/logo.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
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
        {children}
        <Toaster />
      </body>
    </html>
  );
}
