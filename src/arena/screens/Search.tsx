"use client";
/* ══════════════════════════════════════════════════════════════
   SEARCH — database-backed service search (Phase 3 §6)
   Bilingual (NE/EN) full-text over titles, descriptions, office
   names and category labels, with category / office / free-paid
   filters and popularity / recency sorting — all executed by
   GET /api/v1/services on the API's SQLite engine.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { sortServiceCards } from "@/arena/lib/service-order";
import { useCategories, useOffices, usePortalSearch } from "@/lib/api/hooks";
import { Badge, Btn, Card, Icon, Reveal, SectionHead, Tabs } from "@/arena/components/ui";
import { Footer, Navbar, Page } from "@/arena/components/chrome";

type SortId = "" | "-popularity" | "-created_at" | "price_npr";

export default function Search() {
  const { route, navigate, t, p, lang } = useApp();
  const initialQ = route.query.get("q") ?? "";
  const [q, setQ] = useState(initialQ);
  const [submitted, setSubmitted] = useState(initialQ);
  const [cat, setCat] = useState("all");
  const [office, setOffice] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const [sort, setSort] = useState<SortId>("");

  /* keep the URL shareable: #/search?q=… */
  useEffect(() => {
    setQ(initialQ);
    setSubmitted(initialQ);
  }, [initialQ]);

  const { categories } = useCategories();
  const { offices } = useOffices();
  const search = usePortalSearch({
    q: submitted || undefined,
    category: cat === "all" ? undefined : cat,
    office: office || undefined,
    free: onlyFree ? true : undefined,
    sort: (sort || undefined) as undefined,
  });
  const rawResults = search.data?.services ?? [];
  const results = sort ? rawResults : sortServiceCards(rawResults);
  const total = search.data?.meta?.total ?? results.length;

  const submit = () => {
    setSubmitted(q.trim());
    navigate(`/search?q=${encodeURIComponent(q.trim())}`,);
  };

  return (
    <Page id="search">
      <Navbar />
      <main className="relative z-10 pt-28 sm:pt-32">
        <div className="mx-auto w-[min(1440px,calc(100%-2rem))] pb-16">
          <SectionHead align="center" eyebrow={p("खोज", "Search")}
            title={<>{p("सेवा खोज्नुहोस्", "Find your")} <span className="grad-text">{p("सरकारी कागजात", "government document")}</span></>}
            sub={p("नेपाली वा अंग्रेजी जुन भाषामा पनि लेख्नुहोस् — शीर्षक, विवरण, कार्यालय र वर्ग सबै खोजिन्छ।",
              "Type in Nepali or English — titles, descriptions, offices and categories are all searched.")} />

          {/* search bar */}
          <Reveal d={60}>
            <div className="mx-auto mt-8 max-w-3xl">
              <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3">
                <Icon n="search" className="h-[18px] w-[18px] shrink-0 text-[var(--ks-muted)]" />
                <input value={q} onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
                  placeholder={t("hero.search")} aria-label={t("g.search")}
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--ink)] outline-none placeholder:text-[color-mix(in_srgb,var(--ks-muted)_80%,transparent)]" />
                <Btn size="sm" variant="primary" iconRight="arrow" onClick={submit}>{p("खोज्नुहोस्", "Search")}</Btn>
              </div>
            </div>
          </Reveal>

          {/* filters */}
          <Reveal d={100}>
            <div className="mt-6 space-y-3">
              <Tabs items={categories.map((c) => ({
                id: c.id, icon: c.icon, label: p(c.label.ne, c.label.en),
              }))} active={cat} onChange={setCat} />
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-xs">
                  <Icon n="landmark" className="h-4 w-4 text-[var(--ks-muted)]" />
                  <select value={office} onChange={(e) => setOffice(e.target.value)}
                    className="w-full bg-transparent text-[13px] text-[var(--ink)] outline-none"
                    aria-label={p("कार्यालय फिल्टर", "Office filter")}>
                    <option value="">{p("सबै कार्यालय", "All offices")}</option>
                    {offices.map((o) => (
                      <option key={o.short} value={o.short}>{lang === "ne" ? o.name.ne : o.name.en}</option>
                    ))}
                  </select>
                </div>
                <button onClick={() => setOnlyFree((f) => !f)}
                  className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-all duration-300",
                    onlyFree ? "border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]" : "border-[var(--line)] bg-[var(--field)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                  <span className={cn("flex h-4 w-4 items-center justify-center rounded-[5px] border transition-colors", onlyFree ? "border-[var(--success)] bg-[var(--success)]" : "border-[var(--line-strong)]")}>
                    {onlyFree && <Icon n="check" className="h-3 w-3 text-white" sw={3} />}
                  </span>
                  {p("निःशुल्क मात्र", "Free only")}
                </button>
                <Tabs size="sm" items={[
                  { id: "", label: p("प्रासंगिकता", "Relevance") },
                  { id: "-popularity", label: p("लोकप्रियता", "Popularity") },
                  { id: "-created_at", label: p("हालसालै थपिएको", "Recently added") },
                  { id: "price_npr", label: p("मूल्य", "Price") },
                ]} active={sort} onChange={(v) => setSort(v as SortId)} />
                <span className="ml-auto text-[12px] text-[var(--ks-muted)]">
                  {search.isFetching ? p("खोज्दै…", "Searching…") : `${total} ${p("नतिजा", "results")}`}
                </span>
              </div>
            </div>
          </Reveal>

          {/* results */}
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {search.isPending && results.length === 0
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
              : results.map((s, i) => (
                  <Reveal key={s.slug} d={(i % 4) * 60}>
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
                        <span className="relative inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--line)] py-2 font-display text-[12px] font-bold text-[var(--ink-soft)] transition-all duration-300 group-hover:grad-fill group-hover:border-transparent group-hover:text-white" style={{ marginTop: "auto", paddingTop: 16 }}>
                          {t("g.details")}<Icon n="arrow" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                        </span>
                      </Card>
                    </article>
                  </Reveal>
                ))}
          </div>

          {/* empty state */}
          {!search.isPending && results.length === 0 && (
            <Reveal>
              <Card className="mx-auto mt-8 max-w-lg p-10 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--ks-muted)_12%,transparent)] text-[var(--ks-muted)]">
                  <Icon n="search" className="h-6 w-6" />
                </span>
                <h2 className="mt-4 font-display text-[18px] font-extrabold text-[var(--ink)]">
                  {submitted ? p("कुनै सेवा भेटिएन", "No matching services") : p("खोज सुरु गर्नुहोस्", "Start searching")}
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--ks-muted)]">
                  {submitted
                    ? p(`'${submitted}' का लागि कुनै नतिजा भेटिएन। अर्को शब्द वा कार्यालयको नामले प्रयास गर्नुहोस्।`, `Nothing matched “${submitted}”. Try another word or an office name.`)
                    : p("माथिको बाकसमा सेवाको नाम लेख्नुहोस् — जस्तै 'कम्पनी दर्ता' वा 'court'।", "Type a service name above — e.g. 'कम्पनी दर्ता' or 'court'.")}
                </p>
                <Btn className="mt-5" variant="soft" icon="grid" onClick={() => { navigate("/"); window.setTimeout(() => document.getElementById("services")?.scrollIntoView({ behavior: "smooth" }), 140); }}>
                  {p("सबै सेवा हेर्नुहोस्", "Browse all services")}
                </Btn>
              </Card>
            </Reveal>
          )}
        </div>
      </main>
      <Footer />
    </Page>
  );
}
