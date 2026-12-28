"use client";

import dynamic from "next/dynamic";

/* Client-only mount of the hash-routed eKagajSetu SPA. Shared by the
   root page and the public path routes (/service/[slug], /page/[slug])
   so every public URL renders the exact same app shell. */
const EKagajSetuApp = dynamic(() => import("@/components/kagaz-app"), {
  ssr: false,
  loading: () => (
    <div
      className="flex min-h-screen items-center justify-center"
      style={{ background: "var(--bg)" }}
      role="status"
      aria-label="Loading eKagajSetu"
    >
      <div className="skeleton h-12 w-48 rounded-xl" />
    </div>
  ),
});

export default function SiteApp() {
  return <EKagajSetuApp />;
}
