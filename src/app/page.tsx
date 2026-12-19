"use client";

import dynamic from "next/dynamic";

/* ══════════════════════════════════════════════════════════════
   eKagajSetu — Arena AI approved frontend, preserved 1:1.
   Rendered client-side (CSR) exactly like the original Vite app:
   hash-router SPA, no SSR of app state (localStorage / matchMedia).
   ══════════════════════════════════════════════════════════════ */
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

export default function Home() {
  return <EKagajSetuApp />;
}
