"use client";
/* ══════════════════════════════════════════════════════════════
   App shell state: theme · language (EN | ने) · hash router · toasts
   Convertible to Next.js: split into providers + `usePathname`.
   ══════════════════════════════════════════════════════════════ */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { ServicePaywallHost, type ServicePaywallRequest } from "@/arena/components/service-paywall";

/* ── Static bilingual dictionary (English | नेपाली) ───────────── */
export const DICT = {
  // nav
  "nav.services": ["Services", "सेवाहरू"],
  "nav.categories": ["Document Categories", "कागजात वर्ग"],
  "nav.process": ["Process Guide", "प्रक्रिया निर्देशिका"],
  "nav.charter": ["Citizen Charter", "नागरिक वडापत्र"],
  "nav.pricing": ["Pricing", "मूल्य"],
  "nav.blog": ["Blog", "ब्लग"],
  "nav.support": ["Support", "सहायता"],
  "nav.login": ["Login", "लगइन"],
  "nav.register": ["Register Free", "निःशुल्क दर्ता"],
  "nav.dashboard": ["Dashboard", "ड्यासबोर्ड"],
  "nav.console": ["Admin Console", "प्रशासन कन्सोल"],
  "nav.admin": ["Admin", "प्रशासन"],
  "nav.mobile": ["Mobile App", "मोबाइल एप"],

  // hero
  "hero.eyebrow": ["GovTech · Built for Nepal", "गभटेक · नेपालका लागि निर्मित"],
  "hero.title1": ["Learn Government Processes.", "सरकारी प्रक्रिया सिक्नुहोस्।"],
  "hero.title2": ["Generate Official Documents in Minutes.", "मिनेटमै आधिकारिक कागजात बनाउनुहोस्।"],
  "hero.sub": [
    "Company registration, name change, certified copies, applications, court documents and tax filings — in correct Nepali legal format, exported as PDF/DOCX.",
    "कागज सेतु — कम्पनी दर्ता, नाम परिवर्तन, प्रतिलिपि, निवेदन, अदालती कागजात र कर फाइल: सबै नेपाली कानुनी ढाँचामा, PDF/DOCX मा निर्यात गर्नुहोस्।",
  ],
  "hero.search": ["Search: कम्पनी दर्ता, ठेगाना परिवर्तन, प्रतिलिपि…", "खोज्नुहोस्: कम्पनी दर्ता, ठेगाना परिवर्तन, प्रतिलिपि…"],
  "hero.cta1": ["Start Free — निःशुल्क सुरु", "निःशुल्क सुरु गर्नुहोस्"],
  "hero.cta2": ["Watch Demo", "डेमो हेर्नुहोस्"],
  "hero.stat1": ["Documents Generated", "कागजात उत्पादन"],
  "hero.stat2": ["Companies Served", "सेवा लिएका कम्पनी"],
  "hero.stat3": ["Offices Supported", "समर्थित कार्यालय"],
  "hero.stat4": ["Avg. generation time", "औसत समय"],

  // sections
  "sec.offices": ["Supported Offices", "समर्थित कार्यालयहरू"],
  "sec.officesSub": [
    "Documents formatted for the exact portal and counter they will be filed at.",
    "जसरी जुन कार्यालय वा पोर्टलमा बुझाउने हो, ठ्याक्कै त्यही ढाँचामा।",
  ],
  "sec.services": ["Services & Document Categories", "सेवा तथा कागजात वर्ग"],
  "sec.servicesSub": [
    "23 government and legal document services. Free plans cover the everyday filings.",
    "२३ सरकारी तथा कानुनी कागजात सेवा। दैनिक प्रयोगका कागजात निःशुल्क।",
  ],
  "sec.how": ["How it works", "यो कसरी काम गर्छ"],
  "sec.pricing": ["Pricing", "मूल्य योजना"],
  "sec.testimonials": ["Trusted across Nepal", "नेपालभर विश्वास"],
  "sec.blog": ["Guides & Updates", "निर्देशिका तथा अपडेट"],
  "sec.faq": ["Frequently asked questions", "बारम्बार सोधिने प्रश्न"],
  "sec.payments": ["Pay your way", "तपाईंको सुविधा अनुसार भुक्तानी"],

  // generic
  "g.free": ["FREE", "निःशुल्क"],
  "g.paid": ["PAID", "शुल्क"],
  "g.details": ["View Details", "विवरण हेर्नुहोस्"],
  "g.generate": ["Generate Document", "कागजात बनाउनुहोस्"],
  "g.all": ["All", "सबै"],
  "g.minutes": ["min", "मिनेट"],
  "g.step": ["Step", "चरण"],
  "g.next": ["Next", "अर्को"],
  "g.back": ["Back", "पछाडि"],
  "g.export": ["Export PDF", "PDF निर्यात"],
  "g.docx": ["DOCX", "DOCX"],
  "g.print": ["Print", "प्रिन्ट"],
  "g.save": ["Save Draft", "ड्राफ्ट सुरक्षित"],
  "g.preview": ["Live Preview", "प्रत्यक्ष पूर्वावलोकन"],
  "g.upgrade": ["Upgrade", "अपग्रेड"],
  "g.search": ["Search", "खोज"],
  "g.required": ["Required information", "आवश्यक जानकारी"],
  "g.process": ["Process timeline", "प्रक्रिया समयरेखा"],
  "g.related": ["Related services", "सम्बन्धित सेवाहरू"],
  "g.getStarted": ["Get started", "सुरु गर्नुहोस्"],
} as const;

export type Lang = "en" | "ne";
export type DictKey = keyof typeof DICT;

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (k: DictKey) => string;
  /** pick between an english / nepali pair coming from content data */
  p: <T,>(en: T, ne: T) => T;
  theme: "light" | "dark";
  setTheme: (t: "light" | "dark") => void;
  toggleTheme: () => void;
  route: Route;
  navigate: (to: string) => void;
  loggedIn: boolean;
  setLoggedIn: (v: boolean) => void;
  toast: (msg: string, kind?: Toast["kind"]) => void;
  toasts: Toast[];
  dismiss: (id: number) => void;
  /* Shared one-time service-card purchase paywall (Phase 2/3):
     dedicated generator screens call this when their /generate
     endpoint answers 402 requires_payment — the global ServicePaywall
     modal (Khalti QR purchase flow) mounts from the provider. */
  openServicePaywall: (request: ServicePaywallRequest) => void;
  closeServicePaywall: () => void;
};

export type Toast = { id: number; msg: string; kind: "ok" | "info" | "warn" };
export type Route = { path: string; parts: string[]; query: URLSearchParams };
export type { ServicePaywallRequest };

const AppCtx = createContext<Ctx | null>(null);

function parseRouteString(raw: string, search = ""): Route {
  const [path, qs] = raw.split("?");
  const clean = path === "" ? "/" : path;
  return {
    path: clean,
    parts: clean.split("/").filter(Boolean),
    query: new URLSearchParams(qs || search),
  };
}

function parseHash(): Route {
  const hash = window.location.hash.replace(/^#/, "");
  if (hash) return parseRouteString(hash);
  /* Clean path aliases for indexable public URLs served by the Next
     routes /service/[slug] and /page/[slug] (listed in sitemap.xml).
     Internal navigation stays hash-routed, so an incoming path is only
     used when the URL has no hash. */
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const search = window.location.search.replace(/^\?/, "");
  if (pathname.startsWith("/service/") || pathname.startsWith("/page/")) {
    return parseRouteString(pathname, search);
  }
  return parseRouteString("/", search);
}

export function AppProvider({ children }: { children: ReactNode }) {
  /* ── theme: respects prefers-color-scheme, persists in localStorage ── */
  const [theme, setThemeState] = useState<"light" | "dark">(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("ks-theme") : null;
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  });
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ks-theme", theme);
  }, [theme]);
  const setTheme = useCallback((t: "light" | "dark") => setThemeState(t), []);
  const toggleTheme = useCallback(
    () => setThemeState((p) => (p === "dark" ? "light" : "dark")),
    []
  );

  /* ── language ── */
  const [lang, setLangState] = useState<Lang>(() => {
    /* ?lang=ne / ?lang=en lets search engines and shared links request a
       language directly (mirrors the hreflang alternates in metadata). */
    try {
      const q = new URLSearchParams(window.location.search).get("lang");
      if (q === "ne" || q === "en") return q;
    } catch {
      /* ignore */
    }
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("ks-lang") : null;
    return saved === "ne" ? "ne" : "en";
  });
  useEffect(() => {
    localStorage.setItem("ks-lang", lang);
    document.documentElement.lang = lang === "ne" ? "ne" : "en";
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    if (typeof window === "undefined") return;
    /* On public clean-path pages the language is part of the canonical
       URL contract (?lang=ne / clean English). Reflect the switch in the
       address bar with a real navigation so server-rendered metadata,
       canonical and hreflang stay in sync with the visible language. */
    const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
    const isPublicPath =
      pathname === "/" ||
      pathname.startsWith("/service/") ||
      pathname.startsWith("/page/");
    if (!isPublicPath || window.location.hash) return;
    const url = new URL(window.location.href);
    const current = url.searchParams.get("lang");
    if (l === "ne") {
      if (current === "ne") return;
      url.searchParams.set("lang", "ne");
    } else {
      if (!current) return;
      url.searchParams.delete("lang");
    }
    const qs = url.searchParams.toString();
    window.location.assign(`${url.pathname}${qs ? `?${qs}` : ""}`);
  }, []);
  const toggleLang = useCallback(
    () => setLang(lang === "en" ? "ne" : "en"),
    [lang, setLang],
  );
  const t = useCallback((k: DictKey) => DICT[k][lang === "ne" ? 1 : 0], [lang]);
  /* Bilingual picker. The codebase convention (1300+ call sites) is
     p(nepali, english) — Nepali first. Phase 8: the implementation now
     matches how the code is actually written. */
  const p = useCallback(<T,>(ne: T, en: T) => (lang === "ne" ? ne : en), [lang]);

  /* ── hash router ── */
  const [route, setRoute] = useState<Route>(() => parseHash());
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  /* Legacy public hash URLs (#/service/..., #/page/...) are promoted
     to their clean canonical routes so the server-rendered metadata
     and canonical tag always match the address bar. */
  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const [rawPath, rawQs] = hash.split("?");
    const cleanPath = rawPath.replace(/\/+$/, "");
    if (cleanPath.startsWith("/service/") || cleanPath.startsWith("/page/")) {
      window.location.replace(`${cleanPath}${rawQs ? `?${rawQs}` : ""}`);
    }
  }, []);

  /* Keep private hash-routed areas out of search indexes. The public
     landing screen stays indexable; auth/dashboard/admin/account/mobile
     views switch the robots meta tag to noindex,nofollow. */
  useEffect(() => {
    const head = route.parts[0] ?? "";
    const isPrivate = ["admin", "app", "auth", "account", "mobile"].includes(head);
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (isPrivate) {
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "robots");
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", "noindex, nofollow");
    } else if (meta) {
      meta.setAttribute("content", "index, follow");
    }
  }, [route.path, route.parts]);
  const navigate = useCallback((to: string) => {
    if (to.startsWith("#")) {
      const el = document.querySelector(to);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const target = to.startsWith("/") ? to : `/${to}`;
    const [rawPath] = target.split("?");
    const cleanPath = rawPath.replace(/\/+$/, "") || "/";
    const isPublic =
      cleanPath === "/" ||
      cleanPath.startsWith("/service/") ||
      cleanPath.startsWith("/page/");

    /* Public pages use real clean-path navigations so Next renders
       the matching server metadata/canonical/JSON-LD. Private app
       screens (auth, dashboard, admin) stay on the hash router. */
    if (isPublic) {
      const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
      const targetSearch = target.includes("?") ? target.slice(target.indexOf("?") + 1) : "";
      const currentSearch = window.location.search.replace(/^\?/, "");
      if (cleanPath === currentPath && targetSearch === currentSearch && !window.location.hash) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      window.location.assign(target);
      return;
    }

    if (parseHash().path === target) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    window.location.hash = target;
    window.scrollTo({ top: 0 });
  }, []);
  const prevPath = useRef(route.path);
  useEffect(() => {
    if (prevPath.current !== route.path) {
      prevPath.current = route.path;
      window.scrollTo({ top: 0 });
    }
  }, [route.path]);

  /* ── auth state (Phase 2: cookie sessions) ──
     Optimistic hint only — a non-credential flag so the navbar
     doesn't flash logged-out while <AuthBridge> validates the real
     HTTP-only session cookie against /api/v1/auth/me. No tokens
     are ever stored in localStorage. */
  const [loggedIn, setLoggedIn] = useState<boolean>(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("ks-session-hint") === "1";
    } catch {
      return false;
    }
  });

  /* ── toasts ── */
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((p) => [...p, { id, msg, kind }]);
    window.setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3800);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((p) => p.filter((x) => x.id !== id)), []);

  /* ── shared service-card purchase paywall (Phase 2/3) ── */
  const [servicePaywall, setServicePaywall] = useState<ServicePaywallRequest | null>(null);
  const openServicePaywall = useCallback((request: ServicePaywallRequest) => setServicePaywall(request), []);
  const closeServicePaywall = useCallback(() => setServicePaywall(null), []);

  const value = useMemo<Ctx>(
    () => ({
      lang, setLang, toggleLang, t, p,
      theme, setTheme, toggleTheme,
      route, navigate,
      loggedIn, setLoggedIn,
      toast, toasts, dismiss,
      openServicePaywall, closeServicePaywall,
    }),
    [lang, setLang, toggleLang, t, p, theme, setTheme, toggleTheme, route, navigate, loggedIn, toast, toasts, dismiss, openServicePaywall, closeServicePaywall]
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <ServicePaywallHost
        request={servicePaywall}
        onClose={closeServicePaywall}
        lang={lang}
        toast={toast}
        p={p}
      />
    </AppCtx.Provider>
  );
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp must be used inside <AppProvider>");
  return c;
}
