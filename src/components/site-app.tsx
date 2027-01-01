"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type ReactNode } from "react";

/* Client mount of the hash-routed eKagajSetu SPA. Shared by the
   root page and the public path routes (/service/[slug], /page/[slug])
   so every public URL renders the exact same app shell.
   The server-rendered `fallback` gives crawlers and first paint real,
   visible public content; once hydrated the original SPA takes over
   unchanged (auth, wizard, dashboard and admin flows are untouched). */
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

const subscribeHydration = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export default function SiteApp({ fallback }: { fallback?: ReactNode }) {
  /* false on the server + during hydration, true once hydrated. */
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    getClientHydrated,
    getServerHydrated,
  );
  if (!hydrated && fallback) return <>{fallback}</>;
  return <EKagajSetuApp />;
}
