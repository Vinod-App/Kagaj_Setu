"use client";
/* ══════════════════════════════════════════════════════════════
   eKagajSetu — app entry & router
   Routes: / · /service/:slug · /auth · /app/* · /admin/* · /mobile
   (Map these 1:1 onto Next.js file-based routes later.)
   ══════════════════════════════════════════════════════════════ */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AppProvider, useApp } from "@/arena/lib/app";
import { Ambient, Icon, Toasts } from "@/arena/components/ui";
import { Navbar, Footer, ScreenDock } from "@/arena/components/chrome";
import Portal from "@/arena/screens/Portal";
import { AuthBridge } from "@/lib/api/auth-bridge";

/* ── Code splitting ─────────────────────────────────────────────
   Only the landing screen (Portal) ships in the initial bundle.
   Every other route lazy-loads on first navigation — the dashboard
   (Wizard + pdfjs), admin panel (8 managers) and editor no longer
   tax the first paint, which matters a lot through the preview
   tunnel. Chunks are compiled once by Turbopack and cached. */
const ServiceDetail = lazy(() => import("@/arena/screens/ServiceDetail"));
const Auth = lazy(() => import("@/arena/screens/Auth"));
const Dashboard = lazy(() => import("@/arena/screens/Dashboard"));
const Admin = lazy(() => import("@/arena/screens/Admin"));
const Mobile = lazy(() => import("@/arena/screens/Mobile"));
const Search = lazy(() => import("@/arena/screens/Search"));
const PageView = lazy(() => import("@/arena/screens/PageView"));

/** Minimal route-suspense fallback — matches the app shell bg so
 *  lazy chunk loads never flash white. */
function RouteFallback() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center" role="status" aria-label="Loading">
      <span className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--brand)]" />
    </div>
  );
}

/* reading-progress bar — updates the DOM directly in rAF so scrolling
   never re-renders the app shell */
function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
      if (barRef.current) barRef.current.style.width = `${pct}%`;
    };
    const on = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-[95] h-[2px] bg-transparent" aria-hidden>
      <div ref={barRef} className="h-full grad-fill transition-[width] duration-150 ease-out" style={{ width: "0%", boxShadow: "0 0 12px var(--brand)" }} />
    </div>
  );
}

function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 900);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top"
      className={`fixed bottom-24 right-4 z-[84] flex h-11 w-11 items-center justify-center rounded-full grad-fill text-white shadow-[0_16px_36px_-14px_var(--shadow-a)] transition-all duration-400 md:bottom-20 ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>
      <Icon n="chevron" className="h-4 w-4 rotate-180" />
    </button>
  );
}

function Routes() {
  const { route } = useApp();
  const [head, sub] = route.parts;

  if (head === undefined || head === "") return <Portal />;

  /* lazy routes — one spinner frame on first visit, then cached */
  return (
    <Suspense fallback={<RouteFallback />}>
      {head === "service" && sub ? <ServiceDetail />
        : head === "auth" ? <Auth />
        : head === "app" ? <Dashboard />
        : head === "admin" ? <Admin />
        : head === "mobile" ? <Mobile />
        : head === "search" ? <Search />
        : head === "page" && sub ? <PageView />
        : <Portal />}
    </Suspense>
  );
}

function Shell() {
  return (
    <>
      <ScrollProgress />
      <Ambient />
      <AuthBridge />
      <Routes />
      <ScreenDock />
      <BackToTop />
      <Toasts />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <div className="relative flex min-h-screen flex-col">
        <Shell />
      </div>
    </AppProvider>
  );
}

/* re-export chrome pieces for convenience when splitting into Next.js layouts */
export { Navbar, Footer };
