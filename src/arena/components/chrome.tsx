"use client";
/* ══════════════════════════════════════════════════════════════
   Chrome: brand mark · sticky navbar · footer · prototype dock
   Phase 3: header nav + announcement banner come from the CMS,
   footer columns/settings from the database.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { useAuthStore } from "@/lib/api/auth-store";
import { Badge, Btn, Icon, LangToggle, ThemeToggle, Reveal } from "@/arena/components/ui";
import { PAYMENTS } from "@/arena/lib/data";
import { OfficeLoginDialog } from "@/arena/components/office-login";
import { useCmsNav, useHomeCms, useOffices, useSiteSettings, subscribeNewsletter } from "@/lib/api/hooks";

/* ── Brand mark: a paper bridge (कागज + सेतु) ───────────────── */
export function Logo({ size = 38, withWord = true, onClick }: { size?: number; withWord?: boolean; onClick?: () => void }) {
  const { navigate, lang } = useApp();
  return (
    <button onClick={onClick ?? (() => navigate("/"))} className="group flex items-center gap-2.5" aria-label="eKagajSetu home">
      <span className="relative" style={{ width: size, height: size }}>
        <span className="absolute inset-0 rounded-[12px] grad-fill shadow-[0_10px_26px_-10px_var(--shadow-a)] transition-transform duration-500 group-hover:scale-105" />
        <svg viewBox="0 0 40 40" width={size} height={size} className="relative" aria-hidden>
          {/* two document sheets */}
          <rect x="8" y="10" width="12" height="17" rx="2" fill="rgba(255,255,255,.24)" stroke="rgba(255,255,255,.85)" strokeWidth="1.1" />
          <rect x="20" y="13" width="12" height="17" rx="2" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.7)" strokeWidth="1.1" />
          <path d="M11 15h6M11 18.5h6M11 22h4" stroke="rgba(255,255,255,.9)" strokeWidth="1.1" strokeLinecap="round" />
          {/* bridge arch connecting them */}
          <path d="M6 31c6.5-11 21.5-11 28 0" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="20" cy="24.4" r="1.9" fill="#DC143C" stroke="rgba(255,255,255,.9)" strokeWidth=".7" />
        </svg>
        <span className="absolute -inset-1 rounded-[16px] opacity-0 blur-md transition-opacity duration-500 group-hover:opacity-100 grad-fill" style={{ zIndex: -1 }} />
      </span>
      {withWord && (
        <span className="text-left leading-none">
          <span className="block font-display text-[17px] font-extrabold tracking-tight text-[var(--ink)]">
            eKagaj<span className="grad-text">Setu</span>
          </span>
          <span className="mt-0.5 block text-[10.5px] font-medium tracking-wide text-[var(--ks-muted)]">
            {lang === "ne" ? "कागज सेतु · सरकारी कागजात मञ्च" : "Smart Gov & Legal Docs · Nepal"}
          </span>
        </span>
      )}
    </button>
  );
}

/* ── Navbar ─────────────────────────────────────────────────── */
const NAV = [
  { k: "nav.services" as const, to: "#services" },
  { k: "nav.categories" as const, to: "#categories" },
  { k: "nav.process" as const, to: "#how" },
  { k: "nav.charter" as const, to: "#charter" },
  { k: "nav.pricing" as const, to: "#pricing" },
  { k: "nav.blog" as const, to: "#blog" },
  { k: "nav.support" as const, to: "#faq" },
];

/* ── CMS announcement banner (page 'home', section 'banner') ── */
function AnnouncementBanner() {
  const { p, navigate, lang, route } = useApp();
  const { home } = useHomeCms();
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try { setDismissed(sessionStorage.getItem("ks-banner-dismissed") === "1"); } catch { setDismissed(false); }
  }, []);
  /* hidden on inner screens so it never disturbs app/admin layouts */
  if (!home.banner || dismissed || route.path !== "/") return null;
  const msg = lang === "ne" ? home.banner.message.ne : home.banner.message.en;
  return (
    <div className="relative z-[81]">
      <div className="mx-auto flex w-[min(1440px,calc(100%-1.5rem))] items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_10%,var(--panel-solid))] px-3.5 py-2 backdrop-blur">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--crimson)] text-white"><Icon n="sparkles" className="h-3 w-3" /></span>
        <button
          onClick={() => {
            const href = home.banner?.href;
            if (href && href.startsWith("/")) navigate(href);
            else document.getElementById("services")?.scrollIntoView({ behavior: "smooth" });
          }}
          className="min-w-0 flex-1 truncate text-left text-[12px] font-semibold text-[var(--ink-soft)] transition-colors hover:text-[var(--brand-fg)]">
          {msg}
        </button>
        <button onClick={() => { setDismissed(true); try { sessionStorage.setItem("ks-banner-dismissed", "1"); } catch { /* ignore */ } }}
          aria-label={p("बन्द गर्नुहोस्", "Dismiss")}
          className="shrink-0 rounded-lg p-1 text-[var(--ks-muted)] transition-colors hover:text-[var(--ink)]">
          <Icon n="close" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Navbar() {
  const { t, p, navigate, route, loggedIn } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  /* Console isolation: the navbar "Dashboard" button routes each session
     to its own console — staff to /admin, visitors to /app. Staff sessions
     are never taken to the visitor dashboard (and vice versa). */
  const isStaff = useAuthStore((s) => (s.user?.roles ?? []).some((r) => r !== "customer"));
  const dashboardHref = isStaff ? "/admin" : "/app";
  const dashboardLabel = isStaff ? t("nav.console") : t("nav.dashboard");
  /* Phase 3: navigation items come from the CMS (fallback: approved static list) */
  const { items: navItems } = useCmsNav("header");
  const nav = navItems.length > 0
    ? navItems.map((n) => ({ label: p(n.label.ne, n.label.en), to: n.href }))
    : NAV.map((n) => ({ label: t(n.k), to: n.to }));
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 18);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [route.path]);

  const go = (hash: string) => {
    if (hash.startsWith("/")) { navigate(hash); setOpen(false); return; }
    if (route.path !== "/") { navigate("/"); window.setTimeout(() => { document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120); }
    else document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setOpen(false);
  };

  return (
    <header className={cn("fixed inset-x-0 top-0 z-[80] transition-all duration-500", scrolled ? "py-2" : "py-3 sm:py-4")}>
      <div className="mx-auto w-[min(1440px,calc(100%-1.5rem))] space-y-2">
        <AnnouncementBanner />
        <nav className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-all duration-500 sm:px-4",
          scrolled ? "glass shadow-[0_20px_50px_-30px_rgba(6,10,30,.8)]" : "border border-transparent")}>
          <Logo />

          <ul className="ml-4 hidden items-center gap-0.5 xl:flex">
            {nav.map((n) => (
              <li key={n.to + n.label}>
                <button onClick={() => go(n.to)}
                  className="group relative rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]">
                  {n.label}
                  <span className="absolute inset-x-3 -bottom-0.5 h-px origin-left scale-x-0 bg-gradient-to-r from-[var(--brand)] to-[var(--brand-3)] transition-transform duration-300 group-hover:scale-x-100" />
                </button>
              </li>
            ))}
          </ul>

          <div className="ml-auto flex items-center gap-2">
            <LangToggle />
            <ThemeToggle />
            {/* Login / Register here is for VISITORS only — official staff
                sign in through the footer “Office” button (Admin Console). */}
            {loggedIn ? (
              <Btn size="sm" variant="primary" icon={isStaff ? "shield-check" : "grid"} onClick={() => navigate(dashboardHref)} className="hidden sm:inline-flex">{dashboardLabel}</Btn>
            ) : (
              <>
                <Btn size="sm" variant="ghost" onClick={() => navigate("/auth")} className="hidden sm:inline-flex">{t("nav.login")}</Btn>
                <Btn size="sm" variant="primary" iconRight="arrow" onClick={() => navigate("/auth?mode=register")} className="sheen hidden md:inline-flex">
                  {t("nav.register")}
                </Btn>
              </>
            )}
            <button onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] xl:hidden">
              <Icon n={open ? "close" : "menu"} className="h-4 w-4" />
            </button>
          </div>
        </nav>

        {/* mobile sheet */}
        <div className={cn("overflow-hidden transition-[max-height,opacity] duration-500 xl:hidden", open ? "max-h-[520px] opacity-100" : "max-h-0 opacity-0")}>
          <div className="glass mt-2 rounded-2xl p-3">
            <ul className="grid grid-cols-2 gap-1.5">
              {nav.map((n) => (
                <li key={n.to + n.label}>
                  <button onClick={() => go(n.to)} className="w-full rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-left text-[13px] font-medium text-[var(--ink-soft)]">{n.label}</button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              {loggedIn ? (
                /* signed in — one button straight to this session's own console
                   (staff → /admin, visitors → /app). Login/Register make no sense
                   for an active session: they only bounced users back to the
                   dashboard and looked like a broken login. */
                <Btn size="sm" variant="primary" icon={isStaff ? "shield-check" : "grid"} className="flex-1"
                  onClick={() => { navigate(dashboardHref); setOpen(false); }}>{dashboardLabel}</Btn>
              ) : (
                <>
                  <Btn size="sm" variant="outline" className="flex-1" onClick={() => { navigate("/auth"); setOpen(false); }}>{t("nav.login")}</Btn>
                  <Btn size="sm" variant="primary" className="flex-1" iconRight="arrow" onClick={() => { navigate("/auth?mode=register"); setOpen(false); }}>{t("nav.register")}</Btn>
                </>
              )}
            </div>
            <div className={cn("mt-2 grid gap-1.5", loggedIn ? "grid-cols-2" : "grid-cols-3")}>
              {(loggedIn
                ? ([["Mobile", "/mobile"], ["Home", "/"]] as [string, string][])
                : ([["Dashboard", "/app"], ["Mobile", "/mobile"], ["Home", "/"]] as [string, string][])
              ).map(([l, to]) => (
                <button key={to} onClick={() => { navigate(to); setOpen(false); }} className="rounded-xl border border-[var(--line)] px-2 py-2 text-[11.5px] font-semibold text-[var(--ks-muted)]">{l}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

/* ── Prototype dock: public screens only ───────────────────── */
export function ScreenDock() {
  const { navigate, route } = useApp();
  /* Dashboard & Admin are intentionally NOT here anymore — visitors
     reach the dashboard through the navbar Login, staff reach the
     Admin Console through the footer “Office” button. */
  const items = [
    { id: "portal", label: "Portal", path: "/", icon: "sparkles" },
    { id: "mobile", label: "Mobile", path: "/mobile", icon: "briefcase" },
  ];
  const active = items.find((i) => (i.path === "/" ? route.path === "/" : route.path.startsWith(i.path)));
  return (
    <div className="fixed bottom-4 left-1/2 z-[85] hidden -translate-x-1/2 md:block">
      <div className="glass flex items-center gap-1 rounded-full p-1.5 shadow-[0_24px_60px_-24px_rgba(4,8,20,.8)]">
        <span className="pl-2 pr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">Screens</span>
        {items.map((i) => (
          <button key={i.id} onClick={() => navigate(i.path)}
            className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all duration-300",
              active?.id === i.id ? "grad-fill text-white shadow-[0_10px_24px_-12px_var(--shadow-a)]" : "text-[var(--ks-muted)] hover:bg-[var(--panel)] hover:text-[var(--ink)]")}>
            <Icon n={i.icon} className="h-3.5 w-3.5" />
            {i.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── Footer ─────────────────────────────────────────────────── */
export function Footer() {
  const { t, navigate, route, toast, lang, p, loggedIn } = useApp();
  const [email, setEmail] = useState("");
  /* Office (staff) login dialog — opened directly from the footer */
  const [officeOpen, setOfficeOpen] = useState(false);
  const isStaff = useAuthStore((s) => s.roles.some((r) => r !== "customer"));
  /* Phase 3: offices, link columns, settings and the newsletter all
     come from the database (static content remains the fallback). */
  const { offices } = useOffices();
  const { items: companyItems } = useCmsNav("footer-company");
  const { items: legalItems } = useCmsNav("footer-legal");
  const { settings } = useSiteSettings();

  /* DB/CMS content may still carry the legacy brand spelling — normalize for display. */
  const brand = (v: string) => v
    .replace(/KagazSetu/g, "eKagajSetu")
    .replace(/kagazsetu/g, "ekagajsetu")
    .replace(/Kagaz Setu/g, "eKagaj Setu");
  const about = brand(settings.footer_about
    ? lang === "ne" ? settings.footer_about.ne : settings.footer_about.en
    : p("कागज सेतु — सरकारी प्रक्रिया र कागजातबीचको डिजिटाल पुल। कम्पनी रजिस्ट्रार, आन्तरिक राजस्व, अदालत र वडा कार्यालयका कागजात मिनेटमै तयार।",
      "eKagajSetu is the digital bridge between citizens and Nepal's government paperwork — OCR, IRD, courts and ward offices, in minutes."));
  const address = settings.footer_address
    ? lang === "ne" ? settings.footer_address.ne : settings.footer_address.en
    : p("चाबहिल-०७, काठमाडौँ", "Chabahil-07, Kathmandu");
  const legalNote = settings.footer_legal_note
    ? lang === "ne" ? settings.footer_legal_note.ne : settings.footer_legal_note.en
    : "";
  const supportEmail = brand(settings.support_email ?? "support@ekagajsetu.com");

  const companyLinks: [string, string][] = companyItems.length > 0
    ? companyItems.map((n) => [lang === "ne" ? n.label.ne : n.label.en, n.href])
    : ([["About us", "/page/about"], [t("nav.blog"), "/page/blog"], ["Careers", "/page/careers"],
      ["Partner advocates", "/page/partners"], ["Press kit", "/page/press"]] as [string, string][]).map(([l, to]) => [p(l === "About us" ? "हाम्रो बारे" : l === "Careers" ? "करियर" : l === "Partner advocates" ? "साझेदार अधिवक्ता" : l === "Press kit" ? "प्रेस किट" : "ब्लग", l), to]);
  const legalLinks: [string, string][] = legalItems.length > 0
    ? legalItems.map((n) => [lang === "ne" ? n.label.ne : n.label.en, n.href])
    : ([["Terms of service", "/page/terms"], ["Privacy policy", "/page/privacy"],
      ["Refund policy", "/page/refund"], ["Data residency (Nepal)", "/page/data"], [t("nav.support"), "/page/support"]] as [string, string][]).map(([l, to]) => [p(l === "Terms of service" ? "सेवाका सर्तहरू" : l === "Privacy policy" ? "गोपनीयता नीति" : l === "Refund policy" ? "रकम फिर्ता नीति" : l === "Data residency (Nepal)" ? "डाटा नेपालमै" : "सहायता", l), to]);

  const cols = [
    {
      h: p("मञ्च", "Platform"),
      links: [
        [t("nav.services"), "#services"], [t("nav.categories"), "#categories"], [t("nav.process"), "#how"],
        [t("nav.pricing"), "#pricing"], ["Document Wizard", "/app/wizard"], ["Process Tracker", "/app/tracker"],
      ] as [string, string][],
    },
    {
      h: p("सरकारी कार्यालय", "Government desks"),
      links: offices.slice(0, 6).map((o) => [lang === "ne" ? o.name.ne : o.name.en, "#offices"]) as [string, string][],
    },
    { h: p("कम्पनी", "Company"), links: companyLinks },
    { h: p("कानुनी तथा सहायता", "Legal & Support"), links: legalLinks },
  ];

  const subscribe = async () => {
    if (!email.includes("@")) { toast(p("मान्य इमेल लेख्नुहोस्", "Enter a valid email"), "warn"); return; }
    try {
      const res = await subscribeNewsletter(email.trim(), lang);
      toast(res.already
        ? p("यो इमेल पहिले नै सूचीमा छ।", "This email is already subscribed.")
        : p("धन्यवाद! सरकारी अपडेट पठाइनेछ।", "Thanks! Gov updates will reach your inbox."), "ok");
      setEmail("");
    } catch {
      toast(p("सदस्यता असफल — केही क्षणपछि पुनः प्रयास गर्नुहोस्।", "Subscription failed — please try again shortly."), "warn");
    }
  };

  return (
    <footer className="relative z-10 mt-auto border-t border-[var(--line)] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))] pt-14 pb-8">
        <div className="grid gap-10 lg:grid-cols-[1.35fr_2.6fr]">
          <div>
            <Logo size={44} />
            <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-[var(--ks-muted)]">{about}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge tone="free">ISO 27001 ready</Badge>
              <Badge tone="brand">{p("डाटा नेपालमै", "Data in Nepal")}</Badge>
              <Badge tone="muted">Nepal RAJSWA compliant</Badge>
            </div>
            <form className="mt-6 max-w-sm" onSubmit={(e) => { e.preventDefault(); void subscribe(); }}>
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("सरकारी अपडेट पाउनुहोस्", "Get government updates")}</span>
              <div className="flex gap-2">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com.np"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3.5 py-2.5 text-[13px] text-[var(--ink)] outline-none focus:border-[color-mix(in_srgb,var(--brand)_55%,var(--line))]" />
                <Btn size="sm" type="submit" variant="primary" iconRight="arrow">{p("सदस्यता", "Subscribe")}</Btn>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {cols.map((c) => (
              <div key={c.h}>
                <h4 className="mb-3.5 font-display text-[12px] font-extrabold uppercase tracking-[0.14em] text-[var(--ink)]">{c.h}</h4>
                <ul className="space-y-2.5">
                  {c.links.map(([l, to]) => (
                    <li key={l}>
                      <button onClick={() => {
                        if (to.startsWith("/")) { navigate(to); return; }
                        const scrollToHash = (): boolean => {
                          const el = document.querySelector(to);
                          if (el) { el.scrollIntoView({ behavior: "smooth" }); return true; }
                          return false;
                        };
                        if (scrollToHash()) return;
                        if (route.path !== "/") { navigate("/"); }
                        /* Portal sections render asynchronously — retry once
                           the page has painted, then explain if still absent. */
                        window.setTimeout(() => {
                          if (!scrollToHash()) {
                            toast(p("यो खण्ड अहिले उपलब्ध छैन।", "This section is not available right now."), "info");
                          }
                        }, 400);
                      }}
                        className="group flex items-center gap-1 text-left text-[12.5px] leading-snug text-[var(--ks-muted)] transition-colors hover:text-[var(--brand-fg)]">
                        <span className="h-px w-0 bg-[var(--brand)] transition-all duration-300 group-hover:w-3" />
                        {l}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 backdrop-blur">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{t("sec.payments")}</span>
          {PAYMENTS.map((pm) => (
            <span key={pm.name} className="rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] px-2.5 py-1.5 font-display text-[11.5px] font-bold transition-transform duration-300 hover:-translate-y-0.5"
              style={{ color: pm.color }}>{pm.name}</span>
          ))}
          <div className="ml-auto hidden items-center gap-2.5 sm:flex">
            <span className="text-[11.5px] text-[var(--ks-muted)]">
              {p("सम्पर्क", "Contact")}: {supportEmail}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-4 border-t border-[var(--line)] pt-6 sm:flex-row sm:items-center">
          <p className="text-[11.5px] text-[var(--ks-muted)]">
            Organize By Shree Laxmi Prem Associates Pvt. Ltd.
          </p>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {/* Office — staff entry to the Admin Console (users, portal content, ops).
                Not signed in as staff → dedicated office login dialog. */}
            <button onClick={() => { if (loggedIn && isStaff) navigate("/admin"); else setOfficeOpen(true); }}
              title={p("कार्यालय कर्मचारी — प्रशासन कन्सोल", "Office staff — Admin Console")}
              aria-label={p("कार्यालय कर्मचारी — प्रशासन कन्सोल लगइन", "Office staff — Admin Console login")}
              aria-haspopup="dialog"
              className="group flex items-center gap-1.5 rounded-lg border border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_8%,var(--panel-solid))] px-3 py-1.5 text-[11.5px] font-bold text-[var(--ink-soft)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--admin)_55%,var(--line))] hover:text-[var(--admin-fg)]">
              <Icon n="building" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-110" />
              {p("कार्यालय", "Office")}
              <span className="rounded-md bg-[color-mix(in_srgb,var(--admin)_16%,transparent)] px-1.5 py-px text-[9px] font-extrabold uppercase tracking-[0.1em] text-[var(--admin-fg)]">Admin</span>
            </button>
            {[["f", "M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14C17.17 2.1 15.97 2 14.57 2 11.6 2 9.5 3.82 9.5 7.16V9.5H7v4h2.5V22h4.5v-8.5z", "https://www.facebook.com/profile.php?id=61595501559804"],
            ["x", "M3 3h5.2l4 5.6L17.4 3H21l-6.9 8L21.4 21h-5.2l-4.3-6L6.2 21H2.6l7.4-8.6L3 3z", null],
            ["in", "M4.98 3.5A2.5 2.5 0 1 1 0 3.5a2.5 2.5 0 0 1 4.98 0zM.3 8.2h4.4V22H.3V8.2zm7.5 0h4.2v1.9h.06c.6-1.1 2-2.2 4.2-2.2 4.5 0 5.3 2.9 5.3 6.7V22h-4.4v-6.1c0-1.5 0-3.4-2.1-3.4s-2.4 1.6-2.4 3.3V22H7.8V8.2z", null],
            ["yt", "M21.6 7.2s-.2-1.4-.8-2c-.8-.8-1.7-.8-2.1-.9C15.7 4 12 4 12 4s-3.7 0-6.7.3c-.4.1-1.3.1-2.1.9-.6.6-.8 2-.8 2S2.2 8.8 2.2 10.5v1.6c0 1.6.2 3.3.2 3.3s.2 1.4.8 2c.8.8 1.8.8 2.2.9 1.6.1 6.6.2 6.6.2s3.7 0 6.7-.3c.4-.1 1.3-.1 2.1-.9.6-.6.8-2 .8-2s.2-1.6.2-3.3v-1.6c0-1.6-.2-3.2-.2-3.2zM10 14.6V8.9l5.6 2.9-5.6 2.8z", null]].map(([n, d, href]) => (
              <button key={n}
                onClick={() => { if (href) window.open(href, "_blank", "noopener,noreferrer"); else navigate("/"); }}
                aria-label={n === "f" ? "Facebook" : n === "x" ? "X (Twitter)" : n === "in" ? "LinkedIn" : "YouTube"}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor"><path d={d as string} /></svg>
              </button>
            ))}
            <span className="ml-2 text-[11.5px] text-[var(--ks-muted)]">{address}</span>
          </div>
        </div>
      </div>
      <OfficeLoginDialog open={officeOpen} onClose={() => setOfficeOpen(false)} />
    </footer>
  );
}

/* ── Page transition wrapper ────────────────────────────────── */
export function Page({ children, id }: { children: React.ReactNode; id?: string }) {
  const { route } = useApp();
  return (
    <div key={route.path + (id ?? "")} className="relative z-10 anim-fade">{children}</div>
  );
}

/* ── Reveal helpers used by pages ───────────────────────────── */
export { Reveal };
