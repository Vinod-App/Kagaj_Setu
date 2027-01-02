"use client";
/* ══════════════════════════════════════════════════════════════
   PUBLIC PORTAL — part 1: Hero · Offices · Services · How it works
   Phase 3: hero, how-it-works, offices, services and popular
   documents are all hydrated from /api/v1 (CMS + catalogue) with
   the bundled dictionary as first-paint placeholder.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { COUNTERS, bi } from "@/arena/lib/data";
import { useServices, useOffices, useCategories, useHomeCms } from "@/lib/api/hooks";
import { SERVICES as STATIC_SERVICES } from "@/arena/lib/data";
import { sortServiceCards } from "@/arena/lib/service-order";
import { getPublicCompanyConfig } from "@/arena/screens/PublicCompanyMoaAoa";
import { getFdiConfig } from "@/arena/screens/FdiProjectProposalNepal";
import { Badge, Btn, Card, CountUp, Icon, Reveal, SectionHead, Tabs, useParallax } from "@/arena/components/ui";
import { Footer, Navbar, Page } from "@/arena/components/chrome";
import { MarketSections } from "@/arena/screens/Market";

/* ── Watch Demo video link ───────────────────────────────────── */
const WATCH_DEMO_URL = "https://www.facebook.com/share/v/1CDmxnRG1Z/";

/* ── Live activity feed (ambient proof of life) ─────────────── */
const ACTIVITY = [
  bi("Anjali (Lalitpur) generated a Share Transfer Deed", "अञ्जलि (ललितपुर) ले शेयर हस्तान्तरण सम्झौदा बनाइन्"),
  bi("Himalayan Trek Supplies filed the AGM notice at OCR", "हिमालयन ट्रेक सप्लाइजले एजीएम सूचना पेश गर्यो"),
  bi("Biratnagar ward office issued a प्रतिलिपि in 4 min", "विराटनगर वडाले ४ मिनेटमा प्रतिलिपि दियो"),
  bi("CA Sunita exported 12 VAT registration packs", "सीए सुनिताले १२ भ्याट प्याक निर्यात गरिन्"),
  bi("Prakash submitted a court plaint draft to District Court", "प्रकाशले जिल्ला अदालतमा फारिसी मस्यौदा पेश गरे"),
  bi("Birgunj Traders renewed the business registration", "वीरगन्ज ट्रेडर्सले व्यवसाय दर्ता नवीकरण गर्यो"),
];

function Ticker() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((p) => (p + 1) % ACTIVITY.length), 3200);
    return () => window.clearInterval(id);
  }, []);
  const { p } = useApp();
  return (
    <div className="inline-flex items-center gap-2.5 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 backdrop-blur">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-70" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--success)]" />
      </span>
      <div className="relative h-4 w-[min(58vw,420px)] overflow-hidden">
        {ACTIVITY.map((a, idx) => (
          <p key={idx} className={cn("absolute inset-0 truncate text-[11.5px] font-medium text-[var(--ks-muted)] transition-all duration-500",
            idx === i ? "translate-y-0 opacity-100" : idx === (i + 1) % ACTIVITY.length ? "translate-y-full opacity-0" : "-translate-y-full opacity-0")}>
            {p(a.ne, a.en)}
          </p>
        ))}
      </div>
    </div>
  );
}

/* ── Smart search bar ───────────────────────────────────────── */
function SmartSearch() {
  const { t, p, navigate } = useApp();
  const { services: rawServices } = useServices();
  const services = useMemo(() => {
    const extras = STATIC_SERVICES.filter(
      (x) =>
        (x.slug === "public-to-private" ||
          x.slug === "private-to-public" ||
          x.slug === "foreign-company-branch-liaison" ||
          x.slug === "company-merger" ||
          (x.slug === "public-company-moa-aoa" && getPublicCompanyConfig().enabled) ||
          (x.slug === "fdi-project-proposal-nepal" && getFdiConfig().enabled)) &&
        !rawServices.some((s) => s.slug === x.slug)
    );
    return sortServiceCards(extras.length ? [...rawServices, ...extras] : rawServices);
  }, [rawServices]);
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const [idx, setIdx] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = s
      ? services.filter((x) =>
          x.title.en.toLowerCase().includes(s) || x.title.ne.includes(q.trim()) ||
          x.office.toLowerCase().includes(s) || x.desc.en.toLowerCase().includes(s) ||
          x.cat.includes(s))
      : services.filter((x) => x.tag).concat(services.slice(0, 3)).slice(0, 5);
    return base.slice(0, 6);
  }, [q, services]);

  useEffect(() => {
    const on = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setFocus(false); };
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        (document.getElementById("ks-search") as HTMLInputElement | null)?.focus();
      }
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, []);

  const open = (slug: string) => { setFocus(false); navigate(`/service/${slug}`); };
  const searchAll = () => {
    const term = q.trim();
    if (!term) return;
    setFocus(false);
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  return (
    <div ref={wrap} className="relative w-full">
      <div className={cn("glass flex items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-300",
        focus && "border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] shadow-[0_24px_60px_-28px_var(--shadow-a)]")}>
        <Icon n="search" className="h-[18px] w-[18px] shrink-0 text-[var(--ks-muted)]" />
        <input id="ks-search" value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
          onFocus={() => setFocus(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
            if (e.key === "Enter") {
              if (results[idx]) open(results[idx].slug);
              else searchAll();
            }
          }}
          placeholder={t("hero.search")} aria-label={t("g.search")}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--ink)] outline-none placeholder:text-[color-mix(in_srgb,var(--ks-muted)_80%,transparent)]" />
        <kbd className="hidden shrink-0 rounded-md border border-[var(--line)] bg-[var(--panel)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ks-muted)] sm:block">⌘K</kbd>
        <Btn size="sm" variant="primary" onClick={() => (results[idx] ? open(results[idx].slug) : searchAll())}>{p("खोज्नुहोस्", "Search")}</Btn>
      </div>

      {focus && (
        <div className="glass absolute inset-x-0 top-[calc(100%+10px)] z-40 overflow-hidden rounded-2xl p-2 anim-sheet">
          <p className="px-2.5 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">
            {q ? p(`${results.length} नतिजा`, `${results.length} results`) : p("लोकप्रिय खोजी", "Popular searches")}
          </p>
          <ul className="max-h-[300px] overflow-y-auto thin-scroll">
            {results.map((s, i) => (
              <li key={s.slug}>
                <button onMouseEnter={() => setIdx(i)} onClick={() => open(s.slug)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors",
                    idx === i ? "bg-[color-mix(in_srgb,var(--brand)_14%,transparent)]" : "hover:bg-[var(--panel)]")}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl grad-fill text-white">
                    <Icon n={s.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[13px] font-semibold text-[var(--ink)]">{p(s.title.ne, s.title.en)}</span>
                    <span className="block truncate text-[11px] text-[var(--ks-muted)]">{s.office} · {s.mins} {t("g.minutes")} · {s.free ? t("g.free") : `Rs ${s.price.toLocaleString("en-IN")}`}</span>
                  </span>
                  <Icon n="arrow" className={cn("h-4 w-4 shrink-0 transition-transform", idx === i ? "translate-x-0 text-[var(--brand-fg)]" : "-translate-x-1 opacity-0")} />
                </button>
              </li>
            ))}
            {results.length === 0 && (
              <li className="px-3 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                {p("कुनै सेवा भेटिएन। 'कम्पनी' वा 'court' लेखेर हेर्नुहोस्।", "No service found. Try 'कम्पनी' or 'court'.")}
              </li>
            )}
          </ul>
          {q.trim() && (
            <button onClick={searchAll}
              className="mt-1 flex w-full items-center justify-between rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] px-3 py-2.5 text-left font-display text-[12px] font-bold text-[var(--brand-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_20%,transparent)]">
              <span>{p(`'${q.trim()}' का सबै नतिजा हेर्नुहोस्`, `Search all services for “${q.trim()}”`)}</span>
              <Icon n="arrow" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Floating document cards + stamp ────────────────────────── */
function HeroArt() {
  const { x, y } = useParallax(20);
  const { p, lang } = useApp();
  const [stamped, setStamped] = useState(false);
  useEffect(() => { const id = window.setTimeout(() => setStamped(true), 900); return () => window.clearTimeout(id); }, []);

  const cards = [
    {
      key: "moa", rot: -7, dx: -6, dy: 0, z: 3,
      head: bi("प्रवन्धपत्र", "Memorandum of Association"),
      meta: "OCR · CAMIS",
      lines: [bi("कम्पनीको नाम: हिमालयन ट्रेक सप्लाइज प्रा.लि.", "Company: Himalayan Trek Supplies Pvt. Ltd."), bi("दर्ता नं: OC-2078-07-01-04412", "Reg. No: OC-2078-07-01-04412"), bi("उद्देश्य: ट्रेकिङ सामग्री उत्पादन तथा बिक्री", "Object: Manufacture & sale of trekking gear")],
    },
    {
      key: "minute", rot: 6, dx: 10, dy: 12, z: 2,
      head: bi("सञ्चालक समितिको निर्णय", "Board Meeting Minute"),
      meta: bi("मिति: २०८२/०८/२८", "Date: 2082/08/28"),
      lines: [bi("१. ठेगाना परिवर्तनको प्रस्ताव पारित", "1. Address change resolution passed"), bi("२. नयाँ ठेगाना: पोखरा-४, कास्की", "2. New address: Pokhara-4, Kaski"), bi("३. सबै सञ्चालकको हस्ताक्षर", "3. Signed by all directors")],
    },
    {
      key: "app", rot: -2, dx: 22, dy: -14, z: 1,
      head: bi("निवेदन", "Application (निवेदन)"),
      meta: bi("जिल्ला प्रशासन कार्यालय", "District Administration Office"),
      lines: [bi("विषय: प्रतिलिपि उपलब्ध गराइपाऊँ", "Subject: Request for certified copy"), bi("निवेदक: विशाल गुरुङ", "Applicant: Bishal Gurung"), bi("नागरिकता नं: ४१-०७-०२-१४५८२", "Citizenship No: 41-07-02-14582")],
    },
  ];

  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[560px] sm:h-[520px] lg:h-[600px]">
      {/* glow plate */}
      <div className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[90px]"
        style={{ background: "radial-gradient(circle, rgba(47,91,255,.34), rgba(124,58,237,.22) 50%, transparent 72%)" }} />

      {cards.map((c, i) => (
        <div key={c.key} className="absolute" style={{
          left: `${2 + i * 10}%`, top: `${6 + i * 17}%`, width: "min(78%,330px)", zIndex: c.z,
          transform: `translate3d(${x * (0.5 + i * 0.35)}px, ${y * (0.5 + i * 0.35)}px, 0) rotate(${c.rot}deg)`,
          transition: "transform .5s cubic-bezier(.22,1,.36,1)",
        }}>
          <div className="anim-float" style={{ ["--r" as string]: "0deg", animationDelay: `${i * -2.4}s`, animationDuration: `${8 + i}s` }}>
            <div className="grad-border rounded-2xl p-[1px] shadow-[0_40px_80px_-40px_rgba(4,8,24,.9)]">
              <div className="rounded-2xl p-4 sm:p-5" style={{ background: "linear-gradient(155deg, color-mix(in srgb, var(--panel-solid) 92%, transparent), color-mix(in srgb, var(--panel-solid) 74%, transparent))", backdropFilter: "blur(18px)" }}>
                <div className="flex items-start justify-between gap-3 border-b border-dashed border-[var(--line-strong)] pb-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[13.5px] font-extrabold text-[var(--ink)]">{p(c.head.ne, c.head.en)}</p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--ks-muted)]">{typeof c.meta === "string" ? c.meta : p(c.meta.ne, c.meta.en)}</p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl grad-fill text-white shadow-[0_8px_20px_-8px_var(--shadow-a)]">
                    <Icon n={c.key === "moa" ? "scroll" : c.key === "minute" ? "notebook" : "file-text"} className="h-4 w-4" />
                  </span>
                </div>
                <ul className="mt-3 space-y-2">
                  {c.lines.map((l) => (
                    <li key={l.en} className="flex gap-2 text-[11.5px] leading-snug text-[var(--ink-soft)]">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--brand)]" />
                      <span className="line-clamp-2">{lang === "ne" ? l.ne : l.en}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3.5 flex items-center justify-between">
                  <span className="rounded-md bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] px-2 py-1 font-mono text-[9.5px] font-semibold text-[var(--brand-fg)]">PDF · A4</span>
                  <span className="flex -space-x-1.5">
                    {["#2f5bff", "#7c3aed", "#06b6d4"].map((col) => (
                      <span key={col} className="h-4 w-4 rounded-full border-2 border-[var(--panel-solid)]" style={{ background: col }} />
                    ))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* animated PDF approval stamp */}
      <div className={cn("absolute right-2 bottom-14 z-20 select-none", stamped && "anim-stamp")} style={{ opacity: stamped ? 1 : 0 }}>
        <svg width="132" height="132" viewBox="0 0 132 132" className="drop-shadow-[0_10px_24px_rgba(220,20,60,.35)]">
          <circle cx="66" cy="66" r="60" fill="none" stroke="#DC143C" strokeWidth="2.5" opacity=".85" />
          <circle cx="66" cy="66" r="50" fill="none" stroke="#DC143C" strokeWidth="1" strokeDasharray="5 5" opacity=".7" />
          <text x="66" y="46" textAnchor="middle" fill="#DC143C" fontSize="11" fontWeight="800" fontFamily="Plus Jakarta Sans">EKAGAJSETU</text>
          <text x="66" y="70" textAnchor="middle" fill="#DC143C" fontSize="17" fontWeight="800" fontFamily="Plus Jakarta Sans">APPROVED</text>
          <text x="66" y="88" textAnchor="middle" fill="#DC143C" fontSize="10" fontWeight="600" fontFamily="Noto Sans Devanagari">प्रमाणित · २०८२</text>
          <path d="M28 96h76" stroke="#DC143C" strokeWidth="1.5" opacity=".5" />
        </svg>
      </div>
    </div>
  );
}

/* ── HERO ───────────────────────────────────────────────────── */
export function Hero() {
  const { t, p, lang, navigate, loggedIn } = useApp();
  /* Phase 3: hero copy comes from the CMS (page 'home', section 'hero');
     the bundled dictionary remains the first-paint fallback. */
  const { home } = useHomeCms();
  const h = home.hero;
  const title1 = h ? p(h.title1.ne, h.title1.en) : t("hero.title1");
  const title2a = h ? p(h.title2a.ne, h.title2a.en) : p("आधिकारिक कागजात", "Generate Official Documents");
  const title2b = h ? p(h.title2b.ne, h.title2b.en) : p("मिनेटमै।", "in Minutes.");
  const sub = h ? p(h.sub.ne, h.sub.en) : t("hero.sub");
  const sub2 = h
    ? p(h.sub2.ne, h.sub2.en)
    : lang === "ne"
      ? "Company registration, amendments, certified copies, court filings and tax packs — drafted in the correct legal format, exported as PDF/DOCX."
      : "कागज सेतु — कम्पनी दर्ता, नाम परिवर्तन, प्रतिलिपि, निवेदन, अदालती कागजात र कर फाइल: सबै नेपाली कानुनी ढाँचामा, PDF/DOCX मा निर्यातसहित।";
  const cta1 = h ? p(h.cta1.ne, h.cta1.en) : t("hero.cta1");
  const cta2 = h ? p(h.cta2.ne, h.cta2.en) : t("hero.cta2");
  return (
    <section id="top" className="relative pt-28 sm:pt-32 lg:pt-36">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-6">
          {/* left column */}
          <div className="relative z-10">
            <Reveal><Ticker /></Reveal>

            <Reveal d={80}>
              <h1 className="mt-6 font-display text-[clamp(2.1rem,5.6vw,4.05rem)] font-extrabold leading-[1.03] tracking-[-0.03em] text-[var(--ink)]">
                {title1}
                <span className="mt-1.5 block">
                  <span className="grad-text">{title2a}</span>{" "}{title2b}
                </span>
              </h1>
            </Reveal>

            <Reveal d={160}>
              <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-[var(--ink-soft)] dark:text-[var(--ink-soft)]">
                {sub}
              </p>
              <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-[var(--ks-muted)]">
                {sub2}
              </p>
            </Reveal>

            <Reveal d={230}>
              <div className="mt-7 max-w-2xl"><SmartSearch /></div>
            </Reveal>

            <Reveal d={300}>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Btn size="lg" variant="primary" iconRight="arrow" className="sheen"
                  onClick={() => navigate(loggedIn ? "/app/wizard" : "/auth?mode=register")}>
                  {cta1}
                </Btn>
                <Btn size="lg" variant="outline" icon="play" onClick={() => window.open(WATCH_DEMO_URL, "_blank", "noopener,noreferrer")}>{cta2}</Btn>
                <span className="flex items-center gap-1.5 text-[12px] text-[var(--ks-muted)]">
                  <Icon n="check" className="h-4 w-4 text-[var(--success-fg)]" sw={2.2} />
                  {p("क्रेडिट कार्ड चाहिँदैन · दिनको १ निःशुल्क कागजात", "No credit card · 1 free document every day")}
                </span>
              </div>
            </Reveal>

            {/* trust counters */}
            <Reveal d={380}>
              <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
                {COUNTERS.map((c) => (
                  <div key={c.label} className="group bg-[color-mix(in_srgb,var(--panel-solid)_78%,transparent)] px-4 py-4 backdrop-blur transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,var(--panel-solid))]">
                    <Icon n={c.icon} className="mb-2 h-4 w-4 text-[var(--brand-fg)] transition-transform duration-300 group-hover:scale-110" />
                    <dd className="font-display text-[clamp(1.15rem,2.4vw,1.6rem)] font-extrabold leading-none text-[var(--ink)]">
                      <CountUp to={c.value} decimals={(c as { decimals?: number }).decimals ?? 0} suffix={c.suffix} />
                    </dd>
                    <dt className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ks-muted)]">{t(c.label)}</dt>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>

          {/* right column — floating document stack */}
          <Reveal d={200} className="relative z-10">
            <HeroArt />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── Supported offices marquee ──────────────────────────────── */
export function OfficesStrip() {
  const { t, p, lang } = useApp();
  const { offices } = useOffices();
  const row = [...offices, ...offices];
  return (
    <section id="offices" className="relative mt-20 scroll-mt-28 py-6">
      <div className="mx-auto mb-6 w-[min(1440px,calc(100%-2rem))]">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-[13px] font-extrabold uppercase tracking-[0.2em] text-[var(--ks-muted)]">{t("sec.offices")}</h3>
              <p className="mt-1 max-w-xl text-[13px] text-[var(--ks-muted)]">{t("sec.officesSub")}</p>
            </div>
            <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--brand-fg)]">
              <Icon n="landmark" className="h-3.5 w-3.5" />{p("७५३ कार्यालय · ७७ जिल्ला", "753 offices · 77 districts")}
            </span>
          </div>
        </Reveal>
      </div>
      <div className="relative overflow-hidden py-1" style={{ maskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)" }}>
        <div className="marquee-track flex w-max gap-3">
          {row.map((o, i) => (
            <div key={i} className="glass group flex w-[290px] shrink-0 items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-300 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-300 group-hover:grad-fill group-hover:text-white">
                <Icon n={o.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-[12.5px] font-bold text-[var(--ink)]">{lang === "ne" ? o.name.ne : o.name.en}</span>
                <span className="block truncate text-[10.5px] text-[var(--ks-muted)]">{o.short} · {lang === "ne" ? o.note.ne : o.note.en}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Services grid with category tabs + filters ─────────────── */
export function ServicesGrid() {
  const { t, p, lang, navigate } = useApp();
  const { services: rawServices } = useServices();
  const services = useMemo(() => {
    const extras = STATIC_SERVICES.filter(
      (x) =>
        (x.slug === "public-to-private" ||
          x.slug === "private-to-public" ||
          x.slug === "foreign-company-branch-liaison" ||
          x.slug === "company-merger" ||
          (x.slug === "public-company-moa-aoa" && getPublicCompanyConfig().enabled) ||
          (x.slug === "fdi-project-proposal-nepal" && getFdiConfig().enabled)) &&
        !rawServices.some((s) => s.slug === x.slug)
    );
    return sortServiceCards(extras.length ? [...rawServices, ...extras] : rawServices);
  }, [rawServices]);
  const { categories } = useCategories();
  const [cat, setCat] = useState("all");
  const [onlyFree, setOnlyFree] = useState(false);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);

  const list = useMemo(() => services.filter((s) =>
    (cat === "all" || s.cat === cat) && (!onlyFree || s.free) &&
    (!q || s.title.en.toLowerCase().includes(q.toLowerCase()) || s.title.ne.includes(q) || s.office.toLowerCase().includes(q.toLowerCase()))
  ), [cat, onlyFree, q, services]);

  const pick = (c: string) => {
    setCat(c); setLoading(true);
    window.setTimeout(() => setLoading(false), 420);
  };

  return (
    <section id="services" className="relative mt-24 scroll-mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <div id="categories" className="scroll-mt-28">
          <SectionHead eyebrow={p("२३ सेवाहरू", "23 services")} title={p("सबै सरकारी कागजात", "One Platform For Every Government Paper")} sub={p(t("sec.servicesSub"), t("sec.servicesSub"))} />
        </div>

        {/* filters */}
        <Reveal d={80}>
          <div className="mt-8 space-y-3">
            <Tabs items={categories.map((c) => ({
              id: c.id, icon: c.icon, label: p(c.label.ne, c.label.en),
              count: c.id === "all" ? services.length : services.filter((s) => s.cat === c.id).length,
            }))} active={cat} onChange={pick} />
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-xs">
                <Icon n="search" className="h-4 w-4 text-[var(--ks-muted)]" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={p("सेवा खोज्नुहोस्…", "Filter services…")}
                  className="w-full bg-transparent text-[13px] text-[var(--ink)] outline-none" />
              </div>
              <button onClick={() => setOnlyFree((f) => !f)}
                className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-all duration-300",
                  onlyFree ? "border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]" : "border-[var(--line)] bg-[var(--field)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                <span className={cn("flex h-4 w-4 items-center justify-center rounded-[5px] border transition-colors", onlyFree ? "border-[var(--success)] bg-[var(--success)]" : "border-[var(--line-strong)]")}>
                  {onlyFree && <Icon n="check" className="h-3 w-3 text-white" sw={3} />}
                </span>
                {p("निःशुल्क मात्र", "Free only")}
              </button>
              <span className="text-[12px] text-[var(--ks-muted)]">{list.length} {p("सेवा देखाइएको", "services shown")}</span>
            </div>
          </div>
        </Reveal>

        {/* grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <Card key={i} className="h-[228px] p-5">
                  <div className="skeleton h-10 w-10 rounded-xl" />
                  <div className="skeleton mt-4 h-4 w-3/4 rounded" />
                  <div className="skeleton mt-2 h-3 w-1/2 rounded" />
                  <div className="skeleton mt-6 h-3 w-full rounded" />
                  <div className="skeleton mt-2 h-3 w-4/5 rounded" />
                  <div className="skeleton mt-8 h-9 w-full rounded-full" />
                </Card>
              ))
            : list.map((s, i) => (
                <Reveal key={s.slug} d={(i % 4) * 70}>
                  <article className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl" onClick={() => navigate(`/service/${s.slug}`)}>
                    <Card hover className="flex h-full flex-col p-5">
                      <span className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100 grad-fill" />
                      <div className="relative flex items-start justify-between gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-400 group-hover:grad-fill group-hover:text-white group-hover:shadow-[0_12px_28px_-12px_var(--shadow-a)]">
                          <Icon n={s.icon} className="h-[19px] w-[19px]" />
                        </span>
                        <div className="flex flex-col items-end gap-1.5">
                          <Badge tone={s.free ? "free" : "paid"}>{s.free ? t("g.free") : t("g.paid")}</Badge>
                          {s.tag && <span className="rounded-md bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--crimson-fg)]">{p(s.tag.ne, s.tag.en)}</span>}
                        </div>
                      </div>

                      <h3 className="relative mt-4 font-display text-[15px] font-bold leading-snug text-[var(--ink)]">
                        {lang === "ne" ? s.title.ne : s.title.en}
                      </h3>
                      <p className="relative mt-1 text-[12px] font-medium text-[var(--brand-fg)]">{lang === "ne" ? s.title.en : s.title.ne}</p>
                      <p className="relative mt-2.5 line-clamp-2 text-[12.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? s.desc.ne : s.desc.en}</p>

                      <dl className="relative mt-4 flex items-center gap-3 border-t border-[var(--line)] pt-3.5 text-[11px] text-[var(--ks-muted)]">
                        <span className="flex items-center gap-1"><Icon n="landmark" className="h-3.5 w-3.5" />{s.office}</span>
                        <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{s.mins} {t("g.minutes")}</span>
                        <span className="ml-auto font-display text-[13px] font-extrabold text-[var(--ink)]">
                          {s.free ? p("निःशुल्क", "Free") : `Rs ${s.price.toLocaleString("en-IN")}`}
                        </span>
                      </dl>

                      <span className="relative mt-auto inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--line)] py-2 pt-2 font-display text-[12px] font-bold text-[var(--ink-soft)] transition-all duration-300 group-hover:grad-fill group-hover:border-transparent group-hover:text-white" style={{ marginTop: "auto", paddingTop: 16 }}>
                        {t("g.details")}<Icon n="arrow" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                      </span>
                    </Card>
                  </article>
                </Reveal>
              ))}
        </div>
      </div>
    </section>
  );
}

/* ── Popular documents (database-ranked by lifetime generated) ─ */
export function PopularDocs() {
  const { t, p, lang, navigate } = useApp();
  const { services: rawServices } = useServices();
  const services = useMemo(() => {
    const extras = STATIC_SERVICES.filter(
      (x) =>
        (x.slug === "public-to-private" ||
          x.slug === "private-to-public" ||
          x.slug === "foreign-company-branch-liaison" ||
          x.slug === "company-merger" ||
          (x.slug === "public-company-moa-aoa" && getPublicCompanyConfig().enabled) ||
          (x.slug === "fdi-project-proposal-nepal" && getFdiConfig().enabled)) &&
        !rawServices.some((s) => s.slug === x.slug)
    );
    return extras.length ? [...rawServices, ...extras] : rawServices;
  }, [rawServices]);
  const top = useMemo(
    () => [...services].sort((a, b) => (b.docs ?? 0) - (a.docs ?? 0)).slice(0, 6),
    [services]
  );
  if (top.length === 0) return null;
  return (
    <section id="popular" className="relative mt-20 scroll-mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-[13px] font-extrabold uppercase tracking-[0.2em] text-[var(--ks-muted)]">
                {p("लोकप्रिय कागजात", "Popular documents")}
              </h3>
              <p className="mt-1 max-w-xl text-[13px] text-[var(--ks-muted)]">
                {p("सबैभन्दा धेरै उत्पादन भएका कागजातहरू — अपडेट हुने क्रममा।", "The documents our users generate the most — ranked live from the catalogue.")}
              </p>
            </div>
            <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--brand-fg)]">
              <Icon n="file-stack" className="h-3.5 w-3.5" />
              {p("डाटाबेसबाट क्रमबद्ध", "Ranked from the database")}
            </span>
          </div>
        </Reveal>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {top.map((s, i) => (
            <Reveal key={s.slug} d={i * 60}>
              <Card hover className="group h-full cursor-pointer p-4" >
                <div onClick={() => navigate(`/service/${s.slug}`)}>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-300 group-hover:grad-fill group-hover:text-white">
                      <Icon n={s.icon} className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--ks-muted)]">#{i + 1}</span>
                  </div>
                  <p className="mt-3 line-clamp-2 font-display text-[12.5px] font-bold leading-snug text-[var(--ink)]">
                    {lang === "ne" ? s.title.ne : s.title.en}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1 truncate text-[10.5px] text-[var(--ks-muted)]">
                    <Icon n="landmark" className="h-3 w-3 shrink-0" />{s.office}
                  </p>
                  <p className="mt-2.5 flex items-center justify-between border-t border-[var(--line)] pt-2 text-[10.5px] text-[var(--ks-muted)]">
                    <span><CountUp to={s.docs} className="font-display font-extrabold text-[var(--ink)]" /> {p("पटक", "generated")}</span>
                    <Badge tone={s.free ? "free" : "paid"}>{s.free ? t("g.free") : `रु ${s.price.toLocaleString("en-IN")}`}</Badge>
                  </p>
                </div>
              </Card>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── How it works (CMS-managed steps — page 'home', section 'how') ── */
const HOW = [
  { n: "01", icon: "grid", t: bi("Choose the document", "कागजात छान्नुहोस्"), d: bi("23 services across OCR, IRD, courts, wards and banks — with the exact statutory format pre-loaded.", "कार्यालय, राजस्व, अदालत, वडा र बैंकका २३ सेवा — कानुनी ढाँचा पहिले नै तयार।") },
  { n: "02", icon: "pen", t: bi("Fill the guided wizard", "निर्देशित विजार्ड भर्नुहोस्"), d: bi("Smart autofill from your company vault, BS/AD date picker, Devanagari transliteration hints.", "कम्पनी भल्टबाट अटोफिल, वि.सं./ई.सं. मिति, देवनागरी ट्रान्सलिटरेशन सुझाव।") },
  { n: "03", icon: "file-text", t: bi("Preview & edit live", "प्रत्यक्ष हेर्नुहोस् र सम्पादन"), d: bi("Split-screen A4 preview in real Nepali legal format. Edit any clause inline, save versions.", "वास्तविक नेपाली कानुनी ढाँचामा A4 प्रीभ्यू। कुनै पनि धारा सम्पादन, संस्करण सुरक्षित।") },
  { n: "04", icon: "arrow", t: bi("Export & submit", "निर्यात गरी पेश गर्नुहोस्"), d: bi("PDF, DOCX or print. A submission guide tells you exactly which portal or counter to file at.", "PDF, DOCX वा प्रिन्ट। कुन पोर्टल/काउन्टरमा पेश गर्ने भन्ने मार्गनिर्देशनसहित।") },
];

export function HowItWorks() {
  const { p, navigate, loggedIn } = useApp();
  const { home } = useHomeCms();
  const steps = home.how ?? HOW;
  const ref = useRef<HTMLDivElement>(null);
  const [prog, setProg] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const on = () => {
      const r = el.getBoundingClientRect();
      const v = (window.innerHeight * 0.78 - r.top) / (r.height * 0.85);
      setProg(Math.max(0, Math.min(1, v)));
    };
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <section id="how" className="relative mt-28 scroll-mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <SectionHead eyebrow={p("प्रक्रिया निर्देशिका", "Process guide")}
          title={<>{p("अलमलिएको नागरिकदेखि", "From confused citizen to")} <span className="grad-text">{p("चार चरणमा पेशसम्म", "filed in four steps")}</span></>}
          sub={p("हरेक सेवाका साथ सरकारी प्रक्रियाको सरल व्याख्या — दस्तुर, समयसीमा र निर्णय गर्ने निकाय।", "Every service ships with a plain-language guide to the government process itself — fees, timelines and the office that decides.")} />

        <div ref={ref} className="relative mt-12">
          <div className="absolute left-[27px] top-2 hidden h-[calc(100%-1rem)] w-px bg-[var(--line)] lg:block" />
          <div className="absolute left-[27px] top-2 hidden w-px bg-gradient-to-b from-[var(--brand)] via-[var(--brand-2)] to-[var(--brand-3)] lg:block"
            style={{ height: `${prog * 100}%`, transition: "height .2s linear", boxShadow: "0 0 14px 2px var(--brand)" }} />

          <div className="grid gap-5 lg:grid-cols-4 lg:gap-6">
            {steps.map((s, i) => (
              <Reveal key={s.n} d={i * 110}>
                <div className="group relative h-full">
                  <Card hover className="relative h-full overflow-hidden p-5 lg:p-6">
                    <div className="flex items-center gap-3">
                      <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl grad-fill text-white shadow-[0_14px_30px_-14px_var(--shadow-a)] transition-transform duration-400 group-hover:scale-105 group-hover:rotate-3">
                        <Icon n={s.icon} className="h-5 w-5" />
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel-solid)] font-mono text-[9px] font-bold text-[var(--ks-muted)]">{s.n}</span>
                      </span>
                      <h3 className="font-display text-[15.5px] font-bold leading-tight text-[var(--ink)]">{p(s.t.ne, s.t.en)}</h3>
                    </div>
                    <p className="mt-4 text-[13px] leading-relaxed text-[var(--ks-muted)]">{p(s.d.ne, s.d.en)}</p>
                    <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_16%,transparent)]">
                      <div className="h-full rounded-full grad-fill transition-all duration-1000" style={{ width: prog > i / 4 ? "100%" : "0%", transitionDelay: `${i * 90}ms` }} />
                    </div>
                  </Card>
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        <Reveal d={120}>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[color-mix(in_srgb,var(--crimson)_28%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_7%,var(--panel))] px-5 py-4 backdrop-blur">
            <p className="flex items-center gap-3 text-[13.5px] font-medium text-[var(--ink-soft)]">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--crimson)] text-white"><Icon n="sparkles" className="h-4 w-4" /></span>
              {p("औसतमा प्रयोगकर्ताले पहिलो कागजात ६ मिनेट ३० सेकेन्डमा तयार पार्छन्।", "The average user finishes their first document in 6 minutes 30 seconds.")}
            </p>
            <Btn variant="crimson" size="sm" iconRight="arrow" onClick={() => navigate(loggedIn ? "/app/wizard" : "/auth")}>
              {p("अहिले नै बनाउनुहोस्", "Build one now")}
            </Btn>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Portal page (assembled) ────────────────────────────────── */
export default function Portal() {
  return (
    <Page>
      <Navbar />
      <Hero />
      <OfficesStrip />
      <ServicesGrid />
      <PopularDocs />
      <HowItWorks />
      <MarketSections />
      <Footer />
    </Page>
  );
}
