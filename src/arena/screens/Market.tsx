"use client";
/* ══════════════════════════════════════════════════════════════
   PUBLIC PORTAL — part 2: Pricing · Payments · Testimonials ·
   Blog · Citizen Charter · App download · FAQ · CTA
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { PAYMENTS, TESTIMONIALS, bi } from "@/arena/lib/data";
import { usePlans, useCmsContent, useTestimonials, submitContactMessage } from "@/lib/api/hooks";
import {
  planQuotaBi,
  planValidityBi,
  planSeatsBi,
  planHasWatermark,
  planHasDocx,
} from "@/lib/plan-display";
import { useBillingOverview } from "@/lib/api/phase6-hooks";
import { useAuthStore } from "@/lib/api/auth-store";
import { Accordion, Badge, Btn, Card, Icon, Meter, Reveal, SectionHead, inputCls } from "@/arena/components/ui";

/* ── Bottom CTA Watch Demo video link ───────────────────────── */
const WATCH_DEMO_URL = "https://www.facebook.com/share/v/1EJc9EDzBX/";

/* ── Pricing ──────────────────────────────────────────────────
   Three-plan model: Free (1 doc/day) · Daily (NPR 1,000, 5 docs)
   · Monthly (NPR 14,000, 150 docs). Weekly / yearly tiers were
   removed — every price, quota and validity comes from the DB.
   Pay-per-document stays a separate payment method. */
export function Pricing({ embedded = true }: { embedded?: boolean }) {
  const { p, lang, navigate, toast, loggedIn } = useApp();
  /* Console isolation: an active session picks plans in its own console —
     visitors in /app/billing; staff never subscribe so they stay in /admin. */
  const isStaff = useAuthStore((s) => (s.user?.roles ?? []).some((r) => r !== "customer"));
  const { plans } = usePlans();
  /* Current-plan chip (only fetched for signed-in, non-staff visitors). */
  const { overview } = useBillingOverview(loggedIn && !isStaff);
  const [payPerDoc, setPayPerDoc] = useState(false);

  /* Each plan carries exactly ONE billing period: Daily is priced
     per day, Monthly per month, Free is free. No period toggle. */
  type PlanRow = (typeof plans)[number];
  const priceOf = (plan: PlanRow) =>
    plan.id === "free" ? 0 : plan.price.daily > 0 ? plan.price.daily : plan.price.monthly;
  const periodLabel = (plan: PlanRow) =>
    plan.id === "free" ? null : plan.price.daily > 0 ? p("दिन", "day") : p("महिना", "month");
  const quotaText = (plan: PlanRow) => {
    const q = planQuotaBi(plan);
    return p(q.ne, q.en);
  };
  const validityText = (plan: PlanRow) => {
    const v = planValidityBi(plan);
    return p(v.ne, v.en);
  };
  const currentPlanId = overview.plan?.id ?? null;
  const highlightIdx = plans.findIndex((pl) => pl.highlight);
  const check = "✔";
  const cross = "✕";
  /* Comparison rows are built from the SAME live plan payload as the
     cards (quota, validity, seats, watermark, DOCX) — nothing hardcoded. */
  const compareRows: Array<{ f: ReturnType<typeof bi>; v: string[] }> = [
    { f: bi("निःशुल्क कागजात / दिन", "Documents included"), v: plans.map((pl) => quotaText(pl)) },
    { f: bi("समावेश सेवा", "Included services"), v: plans.map((pl) => pl.id === "free" ? p("निःशुल्क सेवा कार्ड", "Free cards") : p("सबै सेवा कार्ड", "All cards")) },
    { f: bi("शुल्क लाग्ने सेवा कार्ड", "Paid service cards"), v: plans.map((pl) => pl.id === "free" ? cross : check) },
    { f: bi("वाटरमार्क", "Watermark"), v: plans.map((pl) => planHasWatermark(pl) ? check : cross) },
    { f: bi("PDF निर्यात", "PDF export"), v: plans.map(() => check) },
    { f: bi("DOCX निर्यात", "DOCX export"), v: plans.map((pl) => planHasDocx(pl) ? check : cross) },
    { f: bi("प्रति-कागजात थप शुल्क", "Extra per-document charge"), v: plans.map((pl) => pl.id === "free" ? "—" : p("✕ (कोटा भित्र)", "✕ (within quota)")) },
    { f: bi("सदस्यता म्याद", "Subscription validity"), v: plans.map((pl) => validityText(pl)) },
    { f: bi("कोटा रिसेट", "Quota reset"), v: plans.map((pl) => pl.id === "monthly" ? p("नयाँ अवधि", "New period") : p("दैनिक (NPT)", "Daily (NPT)")) },
    { f: bi("प्रयोगकर्ता सिट", "User seats"), v: plans.map((pl) => { const s = planSeatsBi(pl); return p(s.ne, s.en); }) },
  ];

  return (
    <section id="pricing" className={cn("relative scroll-mt-28", embedded && "mt-28")}>
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <SectionHead align="center" eyebrow={p("मूल्य योजना", "Pricing")}
          title={<>{p("दिनको एक कागजात", "One document every day,")} <span className="grad-text">{p("निःशुल्क", "free")}</span></>}
          sub={p("निःशुल्क योजनामा दिनको एउटा कागजात। थप चाहिए दैनिक वा मासिक सदस्यता लिनुहोस् — कामको चाप अनुसार। सदस्यता नचाहिने हो भने कागजात प्रति तिर्ने छुट्टै विकल्प पनि छ।", "The Free plan covers one document every day. Need more? Take a Daily or Monthly subscription that matches your workload — or pay per document without any subscription.")} />

        {/* pay-per-doc note */}
        <Reveal d={80}>
          <div className="mt-8 flex flex-col items-center gap-4">
            <button onClick={() => setPayPerDoc((v) => !v)}
              className={cn("flex items-center gap-2 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition-all",
                payPerDoc ? "border-[color-mix(in_srgb,var(--crimson)_45%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson-fg)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
              <span className={cn("relative h-4 w-7 rounded-full transition-colors", payPerDoc ? "bg-[var(--crimson)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")}>
                <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all duration-300", payPerDoc ? "left-3.5" : "left-0.5")} />
              </span>
              {p("सदस्यता नचाहिने? कागजात प्रति मात्र तिर्नुहोस्", "No subscription? Pay per document only")}
            </button>
          </div>
        </Reveal>

        {/* plans — exactly three: Free · Daily · Monthly */}
        <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan, i) => {
            const hi = plan.highlight;
            const amt = priceOf(plan);
            const isCurrent = loggedIn && currentPlanId === plan.id;
            return (
              <Reveal key={plan.id} d={i * 90}>
                <div className={cn("relative flex h-full flex-col rounded-2xl", hi && "xl:-mt-4 xl:mb-4")}>
                  {hi && (
                    <span className="absolute -top-3 left-1/2 z-20 -translate-x-1/2 rounded-full grad-fill px-3 py-1 font-display text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-[0_10px_24px_-10px_var(--shadow-a)]">
                      {p(plan.badge!.ne, plan.badge!.en)}
                    </span>
                  )}
                  <Card grad={hi} hover className={cn("flex h-full flex-col overflow-hidden p-6", hi && "shadow-[0_40px_80px_-40px_var(--shadow-a)]")}>
                    {hi && <span className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full blur-3xl opacity-40 grad-fill" />}
                    <div className="relative flex items-center justify-between">
                      <h3 className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p(plan.name.ne, plan.name.en)}</h3>
                      <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", hi ? "grad-fill text-white" : "border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)]")}>
                        <Icon n={plan.id === "free" ? "sparkles" : plan.id === "daily" ? "timer" : "calendar-check"} className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="relative mt-1.5 text-[12px] leading-snug text-[var(--ks-muted)]">{p(plan.tagline.ne, plan.tagline.en)}</p>

                    <div className="relative mt-5 flex items-end gap-1.5">
                      <span className="font-display text-[clamp(1.9rem,4vw,2.5rem)] font-extrabold leading-none tracking-tight text-[var(--ink)]">
                        {amt === 0 ? p("निःशुल्क", "Free") : <><span className="text-[0.55em] font-bold align-top">रु </span>{amt.toLocaleString("en-IN")}</>}
                      </span>
                      {amt > 0 && periodLabel(plan) && <span className="pb-1 text-[12px] font-medium text-[var(--ks-muted)]">/ {periodLabel(plan)}</span>}
                    </div>

                    <div className="relative mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("कोटा", "Quota")}</span>
                        <span className="rounded-md border border-[var(--line)] bg-[var(--panel-solid)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--brand-fg)]">{validityText(plan)}</span>
                      </div>
                      <p className="mt-1.5 font-display text-[13px] font-bold text-[var(--ink)]">{quotaText(plan)}</p>
                    </div>

                    <ul className="relative mt-5 flex-1 space-y-2.5">
                      {plan.features.map((f) => (
                        <li key={f.en} className="flex gap-2.5 text-[12.5px] leading-snug text-[var(--ink-soft)]">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[var(--success-fg)]">
                            <Icon n="check" className="h-2.5 w-2.5" sw={3.4} />
                          </span>
                          {lang === "ne" ? f.ne : f.en}
                        </li>
                      ))}
                      {plan.excluded.map((f) => (
                        <li key={f.en} className="flex gap-2.5 text-[12.5px] leading-snug text-[color-mix(in_srgb,var(--ks-muted)_75%,transparent)] line-through decoration-[var(--ks-muted)]/50">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_14%,transparent)] text-[var(--ks-muted)]">
                            <Icon n="close" className="h-2.5 w-2.5" sw={3.4} />
                          </span>
                          {lang === "ne" ? f.ne : f.en}
                        </li>
                      ))}
                    </ul>

                    {isCurrent && (
                      <div className="relative mt-4">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--success)_14%,transparent)] px-3 py-1 text-[11px] font-bold text-[var(--success-fg)]">
                          <Icon n="check" className="h-3 w-3" sw={3} /> {p("तपाईंको हालको योजना", "Your current plan")}
                        </span>
                      </div>
                    )}

                    <Btn className="relative mt-6 w-full" variant={hi ? "primary" : "outline"} iconRight="arrow"
                      onClick={() => {
                        if (!loggedIn) { navigate("/auth?mode=register"); return; }
                        toast(p(`${p(plan.name.ne, plan.name.en)} योजना चयन गरियो`, `${p(plan.name.ne, plan.name.en)} plan selected`), "info");
                        navigate(isStaff ? "/admin" : "/app/billing");
                      }}>
                      {plan.id === "free" ? p("निःशुल्क सुरु", "Start free") : p("योजना लिनुहोस्", "Choose plan")}
                    </Btn>
                  </Card>
                </div>
              </Reveal>
            );
          })}
        </div>

        {/* pay per document strip */}
        <Reveal d={60}>
          <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_5%,var(--panel))] px-5 py-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--crimson)] text-white"><Icon n="file-badge" className="h-[18px] w-[18px]" /></span>
            <div className="min-w-[220px] flex-1">
              <p className="font-display text-[14px] font-bold text-[var(--ink)]">{p("एक पटक मात्र कागजात चाहियो?", "Only need one document?")}</p>
              <p className="text-[12.5px] text-[var(--ks-muted)]">{p("कुनै सदस्यता बिना नै — कागजात प्रति तिर्ने छुट्टै भुक्तानी विधि। सेवा कार्डबाटै मूल्य देखिन्छ।", "No subscription needed — pay per document as a separate method. Prices are shown on each service card.")}</p>
            </div>
            <Btn variant="crimson" size="sm" iconRight="arrow" onClick={() => navigate("/search")}>{p("सेवा हेर्नुहोस्", "Browse services")}</Btn>
          </div>
        </Reveal>

        {/* comparison table */}
        <Reveal d={80}>
          <div className="mt-12 overflow-hidden rounded-2xl">
            <Card className="overflow-hidden p-0">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
                <h3 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("विस्तृत तुलना", "Detailed comparison")}</h3>
                <Badge tone="muted">{p("सबै मूल्यमा कर समावेश", "All prices tax inclusive")}</Badge>
              </div>
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--panel)]">
                      <th className="px-5 py-3.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("विशेषता", "Feature")}</th>
                      {plans.map((pl) => (
                        <th key={pl.id} className={cn("px-4 py-3.5 text-center font-display text-[12.5px] font-extrabold", pl.highlight ? "text-[var(--brand-fg)]" : "text-[var(--ink)]")}>
                          {p(pl.name.ne, pl.name.en)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {compareRows.map((r, i) => (
                      <tr key={r.f.en} className={cn("border-b border-[var(--line)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]", i % 2 && "bg-[color-mix(in_srgb,var(--ks-muted)_4%,transparent)]")}>
                        <td className="px-5 py-3 text-[12.5px] font-medium text-[var(--ink-soft)]">{lang === "ne" ? r.f.ne : r.f.en}</td>
                        {r.v.map((v, j) => (
                          <td key={j} className="px-4 py-3 text-center text-[12.5px]">
                            {v === "✔" ? <Icon n="check" className="mx-auto h-4 w-4 text-[var(--success-fg)]" sw={2.6} />
                              : v === "✕" ? <Icon n="close" className="mx-auto h-3.5 w-3.5 text-[color-mix(in_srgb,var(--ks-muted)_60%,transparent)]" />
                              : <span className={cn("font-semibold", j === highlightIdx && "text-[var(--brand-fg)]")}>{v}</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Benefits: before / after the bridge ────────────────────── */
export function Benefits() {
  const { p, lang } = useApp();
  const rows = [
    {
      icon: "shield-check", t: bi("Statutory accuracy, not guesswork", "ऐन अनुसारको ढाँचा, अनुमान होइन"),
      d: bi("Every draft is validated against the Companies Act 2063 and Muluki Civil Procedure Code 2074 before you export.", "निर्यात गर्नुअघि हरेक मस्यौदा कम्पनी ऐन २०६३ र मुलुकी देवानी कार्यविधि २०७४ सँग जाँचिन्छ।"),
      m: bi("९७.४% पहिलो पटकमै स्वीकृत", "97.4% accepted first time"), c: "var(--success)",
    },
    {
      icon: "type", t: bi("Draft in either language", "दुवै भाषामा मस्यौदा"),
      d: bi("Type in English, get Devanagari hints for legal terms, and export the same document bilingually.", "अंग्रेजीमा टाइप गर्नुहोस्, कानुनी शब्दको देवनागरी सुझाव पाउनुहोस्, दुवै भाषामा निर्यात गर्नुहोस्।"),
      m: bi("२ भाषा · १ कागजात", "2 languages · 1 document"), c: "var(--brand)",
    },
    {
      icon: "calendar-check", t: bi("Deadlines on the BS calendar", "वि.सं. पात्रोमा म्याद"),
      d: bi("AGM, VAT, renewal and audit dates are tracked in Bikram Sambat and pushed to you before they lapse.", "एजीएम, भ्याट, नवीकरण र अडिटका मिति वि.सं. मै ट्र्याक भई ढिलो हुनुअघि नै सूचना आउँछ।"),
      m: bi("औसत ११ दिन अघि सूचना", "Alerts avg. 11 days early"), c: "var(--warn)",
    },
    {
      icon: "lock", t: bi("Your papers stay in Nepal", "तपाईंका कागजात नेपालमै"),
      d: bi("AES-256 encryption, Nepal-based data centre, and export or delete everything whenever you like.", "एईएस-२५६ इनक्रिप्शन, नेपालमै डाटा सेन्टर, र जहिले पनि निर्यात वा मेटाउने स्वतन्त्रता।"),
      m: bi("", ""), c: "var(--crimson)",
    },
  ];
  return (
    <section className="mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-14">
          <div>
            <SectionHead eyebrow={p("किन कागज सेतु", "Why eKagajSetu")}
              title={<>{p("कागजको काम", "The paperwork was never")} <span className="grad-text">{p("गाह्रो थिएन", "the hard part")}</span></>}
              sub={p("गाह्रो त सही ढाँचा, सही कार्यालय र सही मिति खोज्ने क्रममा थियो। हामीले तीनवटै हटायौं।", "Finding the right format, the right office and the right deadline was. We removed all three.")} />
            <div className="mt-8 space-y-3">
              {rows.map((r, i) => (
                <Reveal key={r.t.en} d={i * 90}>
                  <div className="group flex gap-4 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 backdrop-blur transition-all duration-400 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] sm:p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-400 group-hover:scale-105"
                      style={{ background: `color-mix(in srgb, ${r.c} 14%, transparent)`, color: r.c }}>
                      <Icon n={r.icon} className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-[14.5px] font-bold leading-tight text-[var(--ink)]">{lang === "ne" ? r.t.ne : r.t.en}</h3>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? r.d.ne : r.d.en}</p>
                      {(lang === "ne" ? r.m.ne : r.m.en) && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: r.c }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.c }} />{lang === "ne" ? r.m.ne : r.m.en}
                        </p>
                      )}
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>

          {/* before / after */}
          <Reveal d={120}>
            <div className="lg:sticky lg:top-28">
              <Card grad className="relative overflow-hidden p-6 sm:p-7">
                <span className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full blur-3xl opacity-25 grad-fill" />
                <div className="relative">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">
                    {p("एउटै काम: कम्पनीको ठेगाना परिवर्तन", "Same task: changing a company address")}
                  </p>

                  <div className="mt-5 rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)] p-5">
                    <p className="flex items-center gap-2 font-display text-[12.5px] font-extrabold uppercase tracking-[0.12em] text-[var(--crimson-fg)]">
                      <Icon n="close" className="h-4 w-4" sw={2.4} />{p("पुरानो तरिका", "The old way")}
                    </p>
                    <ul className="mt-3.5 space-y-2.5">
                      {[
                        bi("ढाँचा खोज्न ३ वटा कार्यालय धाउनुपर्ने", "Visit 3 offices to find the format"),
                        bi("मध्यस्थलाई रु ४,५००–८,०००", "Pay an agent Rs 4,500–8,000"),
                        bi("औसत ९–१४ दिन", "Average 9–14 days"),
                        bi("म्याद चुक्दा थाहै नहुने", "No idea when a deadline lapses"),
                      ].map((x, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[12.5px] leading-snug text-[var(--ink-soft)]">
                          <span className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--crimson)_16%,transparent)] text-[var(--crimson-fg)]">
                            <Icon n="close" className="h-2.5 w-2.5" sw={3} />
                          </span>
                          {lang === "ne" ? x.ne : x.en}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="relative my-4 flex items-center justify-center">
                    <span className="h-px flex-1 bg-[var(--line)]" />
                    <span className="mx-3 flex h-9 w-9 items-center justify-center rounded-full grad-fill text-white shadow-[0_10px_24px_-10px_var(--shadow-a)] anim-float">
                      <Icon n="arrow" className="h-4 w-4 rotate-90" />
                    </span>
                    <span className="h-px flex-1 bg-[var(--line)]" />
                  </div>

                  <div className="rounded-2xl border border-[color-mix(in_srgb,var(--success)_38%,var(--line))] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] p-5">
                    <p className="flex items-center gap-2 font-display text-[12.5px] font-extrabold uppercase tracking-[0.12em] text-[var(--success-fg)]">
                      <Icon n="check" className="h-4 w-4" sw={2.4} />{p("कागज सेतुसँग", "With eKagajSetu")}
                    </p>
                    <ul className="mt-3.5 space-y-2.5">
                      {[
                        bi("घरबाटै ५ मिनेटमा निर्णय + निवेदन", "Minute + application from home in 5 min"),
                        bi("निःशुल्क — सरकारी दस्तुर मात्र", "Free — government fee only"),
                        bi("कुन पोर्टलमा पेश गर्ने भन्ने गाइड", "A guide to exactly where to file"),
                        bi("म्यादको पुश सूचना (वि.सं. मा)", "Deadline alerts on the BS calendar"),
                      ].map((x, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[12.5px] leading-snug text-[var(--ink-soft)]">
                          <span className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[var(--success-fg)]">
                            <Icon n="check" className="h-2.5 w-2.5" sw={3} />
                          </span>
                          {lang === "ne" ? x.ne : x.en}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--line)]">
                    {[["94%", p("समय बचत", "time saved")], ["रु 0", p("मध्यस्थ शुल्क", "agent fees")], ["5 मिनेट", p("तयार हुने समय", "to generate")]].map(([v, l], i) => (
                      <div key={i} className="bg-[color-mix(in_srgb,var(--panel-solid)_86%,transparent)] px-3 py-3.5 text-center backdrop-blur">
                        <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">{v}</p>
                        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--ks-muted)]">{l}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── Payment methods ────────────────────────────────────────── */
export function Payments() {
  const { t, p, lang } = useApp();
  return (
    <section className="mt-24">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <Reveal>
          <Card className="relative overflow-hidden p-6 sm:p-9">
            <span className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full blur-3xl opacity-30 grad-fill" />
            <span className="pointer-events-none absolute -bottom-28 right-0 h-64 w-64 rounded-full blur-3xl opacity-25" style={{ background: "radial-gradient(circle, rgba(220,20,60,.5), transparent 70%)" }} />
            <div className="relative grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
              <div>
                <SectionHead eyebrow={p("भुक्तानी", "Payments")} title={<>{t("sec.payments")}</>}
                  sub={p("नेपालमै सबैभन्दा बढी प्रयोग हुने वालेट, मोबाइल बैंकिङ र नेटवर्कबाट सेकेन्डमै भुक्तानी। असफल भुक्तानी ३ कार्य दिनभित्र फिर्ता।",
                    "Pay in seconds from Nepal's most used wallets, mobile banking and the national payment network. Failed payments refunded within 3 working days.")} />
                <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                  {[
                    bi("PCI-DSS compliant gateway", "पिसीआई-डीएसएस अनुपालित गेटवे"),
                    bi("Digital invoice with PAN", "प्यानसहितको डिजिटल इनभ्वाइस"),
                    bi("Auto-retry on failed payments", "असफल भुक्तानी स्वतः पुनः प्रयास"),
                    bi("Nepali Rupees only — no FX fees", "नेपाली रुपैयाँ मात्र — कुनै विदेशी शुल्क छैन"),
                  ].map((f) => (
                    <li key={f.en} className="flex items-center gap-2 text-[12.5px] text-[var(--ink-soft)]">
                      <Icon n="check" className="h-4 w-4 shrink-0 text-[var(--success-fg)]" sw={2.4} />{lang === "ne" ? f.ne : f.en}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {PAYMENTS.map((pm, i) => (
                  <Reveal key={pm.name} d={i * 60}>
                    <div className="group relative flex h-full flex-col items-start gap-2 rounded-2xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_80%,transparent)] p-4 backdrop-blur transition-all duration-400 hover:-translate-y-1.5"
                      style={{ boxShadow: "0 18px 40px -30px rgba(4,8,24,.9)" }}>
                      <span className="absolute inset-x-0 top-0 h-0.5 rounded-t-2xl opacity-60 transition-opacity group-hover:opacity-100" style={{ background: pm.color }} />
                      <span className="font-display text-[16px] font-extrabold tracking-tight transition-transform duration-400 group-hover:scale-105" style={{ color: pm.color }}>{pm.name}</span>
                      <span className="text-[11px] text-[var(--ks-muted)]">{lang === "ne" ? pm.note.ne : pm.note.en}</span>
                      <span className="mt-auto flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--success-fg)] opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        <Icon n="shield-check" className="h-3 w-3" />{p("जडित", "Connected")}
                      </span>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </Card>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Testimonials (CMS-managed, database-backed) ────────────── */
export function Testimonials() {
  const { t, p, lang } = useApp();
  const { testimonials } = useTestimonials();
  /* DB rows replace the bundled set; the static list is the fallback. */
  const list = useMemo(() => {
    const rows = testimonials.map((ts) => ({
      quote: ts.quote,
      name: ts.name,
      role: ts.role ?? bi("", ""),
      initials: ts.initials ?? ts.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase(),
      rating: Math.min(5, Math.max(1, ts.rating))
    }));
    return rows.length > 0 ? rows : TESTIMONIALS;
  }, [testimonials]);
  const [active, setActive] = useState(0);
  const safeActive = Math.min(active, list.length - 1);
  if (list.length === 0) return null;
  return (
    <section className="mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <SectionHead eyebrow={p("प्रशंसा", "Testimonials")} title={t("sec.testimonials")}
          sub={p("सातै प्रदेशका चार्टर्ड एकाउन्टेन्ट, अधिवक्ता, वडा सचिव र उद्यमीहरूको भनाइ।", "Chartered accountants, advocates, ward secretaries and founders across all seven provinces.")} />

        <div className="mt-10 grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          {/* featured quote */}
          <Reveal>
            <Card grad className="relative h-full overflow-hidden p-7 sm:p-9">
              <span className="pointer-events-none absolute -right-8 -top-10 select-none font-display text-[180px] font-extrabold leading-none text-[color-mix(in_srgb,var(--brand)_12%,transparent)]">“</span>
              <div className="relative">
                <div className="flex gap-1">
                  {Array.from({ length: list[safeActive].rating }).map((_, i) => (
                    <svg key={i} viewBox="0 0 24 24" className="h-4 w-4 fill-[var(--warn)]"><path d="M12 2l3 6.9 7.5.7-5.6 5 1.6 7.4L12 18.3 5.5 22l1.6-7.4-5.6-5 7.5-.7L12 2z" /></svg>
                  ))}
                </div>
                <blockquote className="mt-5 font-display text-[clamp(1.05rem,2.3vw,1.5rem)] font-semibold leading-[1.45] tracking-tight text-[var(--ink)]">
                  {lang === "ne" ? list[safeActive].quote.ne : list[safeActive].quote.en}
                </blockquote>
                <div className="mt-7 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full grad-fill font-display text-[13px] font-extrabold text-white">{list[safeActive].initials}</span>
                  <div>
                    <p className="font-display text-[13.5px] font-bold text-[var(--ink)]">{list[safeActive].name}</p>
                    <p className="text-[11.5px] text-[var(--ks-muted)]">{p(list[safeActive].role.ne, list[safeActive].role.en)}</p>
                  </div>
                  <div className="ml-auto flex gap-1.5">
                    {list.map((_, i) => (
                      <button key={i} onClick={() => setActive(i)} aria-label={`Testimonial ${i + 1}`}
                        className={cn("h-1.5 rounded-full transition-all duration-400", i === safeActive ? "w-7 grad-fill" : "w-1.5 bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)] hover:bg-[var(--brand)]")} />
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          </Reveal>

          {/* small quotes list */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            {list.filter((_, i) => i !== safeActive).slice(0, 3).map((ts, i) => (
              <Reveal key={ts.name} d={i * 90}>
                <Card hover className="h-full p-5">
                  <p className="line-clamp-3 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">{lang === "ne" ? ts.quote.ne : ts.quote.en}</p>
                  <div className="mt-4 flex items-center gap-2.5 border-t border-[var(--line)] pt-3.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel)] font-display text-[11px] font-bold text-[var(--brand-fg)]">{ts.initials}</span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-[12px] font-bold text-[var(--ink)]">{ts.name}</p>
                      <p className="truncate text-[10.5px] text-[var(--ks-muted)]">{p(ts.role.ne, ts.role.en)}</p>
                    </div>
                  </div>
                </Card>
              </Reveal>
            ))}
          </div>
        </div>

        {/* stat band */}
        <Reveal d={80}>
          <div className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
            {[
              [bi("४.९ / ५ औसत रेटिङ", "4.9 / 5 average rating"), bi("२,१४० समीक्षा", "2,140 reviews")],
              [bi("९७.४% भुक्तानी सफल", "97.4% payment success"), bi("खल्ती · ईसेवा · आईपीएस", "Khalti · eSewa · IPS")],
              [bi("७७ जिल्ला", "77 districts"), bi("सबै प्रदेशमा प्रयोग", "Used in every province")],
              [bi("< ७ मिनेट", "< 7 minutes"), bi("औसत कागजात समय", "average doc time")],
            ].map(([a, b], i) => (
              <div key={i} className="bg-[color-mix(in_srgb,var(--panel-solid)_80%,transparent)] px-5 py-4 backdrop-blur">
                <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">{lang === "ne" ? a.ne : a.en}</p>
                <p className="mt-0.5 text-[11.5px] text-[var(--ks-muted)]">{lang === "ne" ? b.ne : b.en}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Citizen charter preview ────────────────────────────────── */
export function CitizenCharter() {
  const { t, p, lang, toast } = useApp();
  const { charter } = useCmsContent();
  return (
    <section id="charter" className="mt-28 scroll-mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <div className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
          <div>
            <SectionHead eyebrow={p("नागरिक वडापत्र", "Citizen charter")} title={t("nav.charter")}
              sub={p("सरकारी कार्यालयले तोकेको सेवा, दस्तुर र समयसीमा — हामी प्रत्येक कागजातको गाइडमा यही वडापत्र देखाउँछौं।",
                "The services, fees and timelines each office officially commits to — shown inside every document guide.")} />
            <Reveal d={100}>
              <div className="mt-7 space-y-3">
                {[
                  [bi("गुनासो सुनुवाइ", "Grievance handling"), bi("७ दिनभित्र", "Within 7 days")],
                  [bi("सूचनाको हक", "Right to information"), bi("१५ दिन", "15 days")],
                  [bi("अपाङ्गता मैत्री काउन्टर", "Disability-friendly counter"), bi("सबै कार्यालयमा", "All offices")],
                ].map(([a, b], i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 backdrop-blur">
                    <Icon n="info" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                    <span className="flex-1 text-[12.5px] font-medium text-[var(--ink-soft)]">{lang === "ne" ? a.ne : a.en}</span>
                    <span className="font-display text-[12px] font-bold text-[var(--ink)]">{lang === "ne" ? b.ne : b.en}</span>
                  </div>
                ))}
                <Btn variant="soft" size="sm" iconRight="arrow" onClick={() => toast(p("पूरा वडापत्र चाँडै प्रकाशन हुनेछ", "Full charter publishing soon"), "info")}>
                  {p("पूरा वडापत्र हेर्नुहोस्", "View the full charter")}
                </Btn>
              </div>
            </Reveal>
          </div>

          <Reveal d={80}>
            <Card className="overflow-hidden p-0">
              <div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl grad-fill text-white"><Icon n="landmark" className="h-4 w-4" /></span>
                <div>
                  <p className="font-display text-[13.5px] font-extrabold text-[var(--ink)]">{p("कम्पनी रजिस्ट्रारको कार्यालय", "Office of the Company Registrar")}</p>
                  <p className="text-[11px] text-[var(--ks-muted)]">{p("त्रिपुरेश्वर, काठमाडौँ · अद्यावधिक २०८२ मंसिर", "Tripureshwor, Kathmandu · updated Mangsir 2082")}</p>
                </div>
                <Badge tone="free" className="ml-auto">{p("आधिकारिक", "Official")}</Badge>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {charter.map((c, i) => (
                  <div key={i} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]">
                    <span className="w-6 font-mono text-[10.5px] text-[var(--ks-muted)]">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">{lang === "ne" ? c.s.ne : c.s.en}</span>
                      <span className="block truncate text-[11px] text-[var(--ks-muted)]">{lang === "ne" ? c.s.en : c.s.ne}</span>
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-soft)]">
                      <Icon n="timer" className="h-3 w-3 text-[var(--brand-fg)]" />{lang === "ne" ? c.t.ne : c.t.en}
                    </span>
                    <span className="w-24 text-right font-display text-[12px] font-bold text-[var(--ink)] transition-colors group-hover:text-[var(--brand-fg)]">
                      {typeof c.f === "string" ? c.f : lang === "ne" ? c.f.ne : c.f.en}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── Blog preview ───────────────────────────────────────────── */
export function Blog() {
  const { t, p, lang, toast } = useApp();
  const { posts } = useCmsContent();
  const tone: Record<string, string> = {
    brand: "linear-gradient(135deg, rgba(47,91,255,.85), rgba(124,58,237,.7))",
    warn: "linear-gradient(135deg, rgba(245,158,11,.85), rgba(220,20,60,.6))",
    crimson: "linear-gradient(135deg, rgba(220,20,60,.85), rgba(124,58,237,.55))",
  };
  return (
    <section id="blog" className="mt-28 scroll-mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead eyebrow={p("ब्लग", "Blog")} title={t("sec.blog")}
            sub={p("सूचना, दस्तुर परिवर्तन र म्यादका चेतावनी — सरल नेपालीमा।", "Circulars, fee changes and deadline alerts explained in plain Nepali.")} />
          <Reveal d={80}>
            <Btn variant="outline" size="sm" iconRight="arrow" onClick={() => toast(p("सबै लेख सूची चाँडै", "Full archive coming soon"), "info")}>{p("सबै लेख", "All posts")}</Btn>
          </Reveal>
        </div>

        <div className="mt-9 grid gap-5 md:grid-cols-3">
          {posts.map((post, i) => (
            <Reveal key={post.title.en} d={i * 100}>
              <article className="group h-full cursor-pointer" onClick={() => toast(p("लेख पृष्ठ यही प्रोटोटाइपमा जोडिनेछ", "Article page will be wired in this prototype"), "info")}>
                <Card hover className="flex h-full flex-col overflow-hidden p-0">
                  <div className="relative h-36 overflow-hidden" style={{ background: tone[post.tone] }}>
                    <svg viewBox="0 0 400 160" className="absolute inset-0 h-full w-full opacity-30 transition-transform duration-700 group-hover:scale-110">
                      <path d="M0 120c60-40 100 20 160-20s80-60 140-30 100 20 100 20v70H0z" fill="rgba(255,255,255,.35)" />
                      <circle cx="320" cy="40" r="26" fill="rgba(255,255,255,.25)" />
                      {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={40 + k * 62} y={100 - (k % 2) * 16} width="30" height={44 + (k % 2) * 16} rx="3" fill="rgba(255,255,255,.22)" />)}
                    </svg>
                    <span className="absolute left-4 top-4 rounded-full bg-black/25 px-2.5 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">
                      {lang === "ne" ? post.cat.ne : post.cat.en}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-[15px] font-bold leading-snug text-[var(--ink)] transition-colors group-hover:text-[var(--brand-fg)]">
                      {lang === "ne" ? post.title.ne : post.title.en}
                    </h3>
                    <p className="mt-2.5 flex-1 text-[12.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? post.excerpt.ne : post.excerpt.en}</p>
                    <div className="mt-4 flex items-center gap-2 border-t border-[var(--line)] pt-3.5 text-[11px] text-[var(--ks-muted)]">
                      <Icon n="timer" className="h-3.5 w-3.5" />{post.read}
                      <span className="h-1 w-1 rounded-full bg-[var(--ks-muted)]" />
                      <span>{lang === "ne" ? post.date.ne : post.date.en}</span>
                      <Icon n="arrow" className="ml-auto h-3.5 w-3.5 text-[var(--brand-fg)] opacity-0 transition-all duration-300 group-hover:translate-x-1 group-hover:opacity-100" />
                    </div>
                  </div>
                </Card>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── App download ───────────────────────────────────────────── */
function PhoneMini() {
  const { p, lang, theme } = useApp();
  return (
    <div className="relative mx-auto w-[262px]">
      <div className="absolute -inset-6 rounded-[48px] blur-3xl opacity-45 grad-fill" />
      <div className="relative rounded-[38px] border border-[var(--line-strong)] bg-[#0a0e1c] p-2.5 shadow-[0_50px_90px_-40px_rgba(4,8,24,.95)]">
        <div className="overflow-hidden rounded-[30px]" style={{ background: theme === "dark" ? "#0b1224" : "#f2f5fc" }}>
          <div className="relative flex h-[440px] flex-col">
            <div className="absolute left-1/2 top-2 h-5 w-24 -translate-x-1/2 rounded-full bg-[#0a0e1c]" />
            <div className="px-4 pb-3 pt-9">
              <p className="text-[10px] text-[var(--ks-muted)]">{p("नमस्ते, विशाल 👋", "Namaste, Bishal 👋")}</p>
              <p className="mt-0.5 font-display text-[14px] font-extrabold text-[var(--ink)]">{p("आज के बनाउने?", "What shall we draft?")}</p>
            </div>
            <div className="mx-4 flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2">
              <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
              <span className="text-[10.5px] text-[var(--ks-muted)]">{p("प्रतिलिपि खोज्नुहोस्…", "Search प्रतिलिपि…")}</span>
            </div>
            <div className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="relative h-11 w-11">
                <svg viewBox="0 0 44 44" className="-rotate-90">
                  <circle cx="22" cy="22" r="17" fill="none" stroke="color-mix(in srgb, var(--ks-muted) 25%, transparent)" strokeWidth="5" />
                  <circle cx="22" cy="22" r="17" fill="none" stroke="var(--brand)" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 17} strokeDashoffset={2 * Math.PI * 17 * 0.28} />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-display text-[10px] font-extrabold text-[var(--ink)]">72%</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-bold text-[var(--ink)]">{p("कोटा बाँकी", "Quota left")}</p>
                <p className="text-[9.5px] text-[var(--ks-muted)]">312 / 400 {p("कागजात", "docs")}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 px-4">
              {[["building", "कम्पनी"], ["receipt", "कर"], ["scale", "अदालत"], ["home", "वडा"]].map(([ic, lb], i) => (
                <div key={i} className="flex flex-col items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] py-2">
                  <Icon n={ic} className="h-4 w-4 text-[var(--brand-fg)]" />
                  <span className="text-[8.5px] font-medium text-[var(--ks-muted)]">{lang === "ne" ? lb : lb}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex-1 space-y-2 px-4">
              {[["scroll", "प्रवन्धपत्र तयार", "8 मिनेट"], ["copy", "प्रतिलिपि निवेदन", "3 मिनेट"], ["notebook", "बैठक निर्णय", "5 मिनेट"]].map(([ic, t1, t2], i) => (
                <div key={i} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg grad-fill text-white"><Icon n={ic} className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-bold text-[var(--ink)]">{t1}</p>
                    <p className="text-[8.5px] text-[var(--ks-muted)]">{t2}</p>
                  </div>
                  <Icon n="chevron" className="h-3 w-3 -rotate-90 text-[var(--ks-muted)]" />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-around border-t border-[var(--line)] bg-[var(--panel-solid)] px-2 py-2.5">
              {["home", "grid", "sparkles", "file-text", "users"].map((ic, i) => (
                <span key={ic} className={cn("flex h-8 w-8 items-center justify-center rounded-full", i === 0 ? "grad-fill text-white" : "text-[var(--ks-muted)]", i === 2 && "-mt-5 h-11 w-11 shadow-[0_10px_24px_-10px_var(--shadow-a)]")}>
                  <Icon n={ic} className={i === 2 ? "h-5 w-5" : "h-4 w-4"} />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppDownload() {
  const { p, lang, toast } = useApp();
  return (
    <section className="mt-28">
      <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
        <Card className="relative overflow-hidden p-7 sm:p-12">
          <span className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full blur-3xl opacity-30 grad-fill" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_.85fr]">
            <div>
              <SectionHead eyebrow={p("मोबाइल एप", "Mobile app")} title={<>{p("कागज सेतु", "eKagajSetu")} <span className="grad-text">{p("खल्तीमा", "in your pocket")}</span></>}
                sub={p("वडा कार्यालयको लाइनमा बस्दा पनि निवेदन तयार पार्नुहोस्। अफलाइन ड्राफ्ट, बायोमेट्रिक लगइन र म्याद सूचनासहित।",
                  "Draft an application even while waiting at the ward office. Offline drafts, biometric login and deadline alerts included.")} />
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  bi("Offline drafting — sync when you get signal", "अफलाइन ड्राफ्टिङ — नेटवर्क आएपछि सिंक"),
                  bi("Biometric / face login", "बायोमेट्रिक / फेस लगइन"),
                  bi("Push alerts for AGM, VAT & renewal deadlines", "एजीएम, भ्याट र नवीकरण म्यादको पुश सूचना"),
                  bi("Scan & upload citizenship with camera OCR", "क्यामेरा ओसिआरबाट नागरिकता स्क्यान"),
                ].map((f, i) => (
                  <Reveal key={f.en} d={i * 70}>
                    <li className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-3 text-[12.5px] leading-snug text-[var(--ink-soft)] backdrop-blur">
                      <Icon n="check" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success-fg)]" sw={2.4} />
                      {lang === "ne" ? f.ne : f.en}
                    </li>
                  </Reveal>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {[["Google Play", "M3 20.5V3.5c0-.6.7-.9 1.2-.6l14 8.5c.5.3.5.9 0 1.2l-14 8.5c-.5.3-1.2 0-1.2-.6z"],
                ["App Store", "M17.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2-1.1 2.8-2.3.9-1.3 1.2-2.6 1.2-2.6s-2.4-.9-2.4-3.8zM15.4 5.9c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.2 1.9-1 3 1 .1 2.1-.5 2.8-1.4z"]].map(([n, d]) => (
                  <button key={n} onClick={() => toast(p("एप डाउनलोड लिंक चाँडै उपलब्ध हुनेछ", "App download link coming soon"), "info")}
                    className="group flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] px-4 py-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))]">
                    <svg viewBox="0 0 24 24" className="h-6 w-6 fill-[var(--ink)] transition-colors group-hover:fill-[var(--brand)]"><path d={d} /></svg>
                    <span className="text-left">
                      <span className="block text-[9.5px] uppercase tracking-wider text-[var(--ks-muted)]">{p("डाउनलोड", "Download on")}</span>
                      <span className="block font-display text-[13px] font-bold text-[var(--ink)]">{n}</span>
                    </span>
                  </button>
                ))}
                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[var(--line)] bg-white p-1.5" title="Scan to install">
                  <svg viewBox="0 0 40 40" className="h-full w-full">
                    {Array.from({ length: 64 }).map((_, i) => {
                      const on = (i * 7 + ((i % 5) * 13)) % 3 < 1.4;
                      return on ? <rect key={i} x={(i % 8) * 5} y={Math.floor(i / 8) * 5} width="5" height="5" fill="#0a0f22" /> : null;
                    })}
                  </svg>
                </div>
              </div>
            </div>
            <Reveal d={120}><PhoneMini /></Reveal>
          </div>
        </Card>
      </div>
    </section>
  );
}

/* ── Contact form (public — POST /api/v1/cms/contact) ───────── */
function ContactCard() {
  const { p, lang, toast } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (name.trim().length < 2 || !email.includes("@") || subject.trim().length < 3 || message.trim().length < 10) {
      toast(p("कृपया सबै अनिवार्य फिल्ड भर्नुहोस् (सन्देश कम्तीमा १० अक्षर)।", "Please fill every field (message at least 10 characters)."), "warn");
      return;
    }
    setBusy(true);
    try {
      await submitContactMessage({ name: name.trim(), email: email.trim(), subject: subject.trim(), message: message.trim(), locale: lang });
      toast(p("सन्देश प्राप्त भयो — हामी १ कार्य दिनभित्र जवाफ दिन्छौं।", "Message received — we reply within one working day."), "ok");
      setName(""); setEmail(""); setSubject(""); setMessage("");
    } catch {
      toast(p("पठाउन असफल — केही क्षणपछि पुनः प्रयास गर्नुहोस्।", "Could not send — please try again in a moment."), "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 backdrop-blur">
      <p className="flex items-center gap-2 font-display text-[13.5px] font-bold text-[var(--ink)]">
        <Icon n="handshake" className="h-4 w-4 text-[var(--brand-fg)]" />
        {p("हामीलाई सिधै लेख्नुहोस्", "Write to us directly")}
      </p>
      <div className="mt-3.5 space-y-2.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)}
            placeholder={p("तपाईंको नाम", "Your name")} aria-label={p("नाम", "Name")} />
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com.np" aria-label="Email" />
        </div>
        <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)}
          placeholder={p("विषय", "Subject")} aria-label={p("विषय", "Subject")} />
        <textarea className={cn(inputCls, "min-h-[86px] resize-y")} value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder={p("तपाईंको प्रश्न वा सुझाव…", "Your question or suggestion…")} aria-label={p("सन्देश", "Message")} />
        <Btn size="sm" variant="primary" iconRight="arrow" disabled={busy} onClick={submit}>
          {busy ? p("पठाउँदै…", "Sending…") : p("सन्देश पठाउनुहोस्", "Send message")}
        </Btn>
      </div>
    </div>
  );
}

/* ── FAQ + final CTA ────────────────────────────────────────── */
export function FaqCta() {
  const { t, p, lang, navigate, loggedIn } = useApp();
  const { faqs } = useCmsContent();
  const items = useMemo(() => faqs.map((f) => ({ q: lang === "ne" ? f.q.ne : f.q.en, a: lang === "ne" ? f.a.ne : f.a.en })), [lang, faqs]);
  return (
    <>
      <section id="faq" className="mt-28 scroll-mt-28">
        <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
          <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr]">
            <div>
              <SectionHead eyebrow="FAQ" title={t("sec.faq")} sub={p("थप प्रश्न? support@ekagajsetu.com मा लेख्नुहोस्।", "More questions? Write to support@ekagajsetu.com.")} />
              <Reveal d={100}>
                <div className="mt-7 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 backdrop-blur">
                  <p className="font-display text-[13.5px] font-bold text-[var(--ink)]">{p("मानिसहरूलाई जवाफ चाहिएको", "People also asked")}</p>
                  <ul className="mt-3 space-y-2">
                    {[bi("के कागज सेतु सरकारी निकाय हो?", "Is eKagajSetu a government body?"),
                    bi("निःशुल्क योजनामा सीमा छ?", "Are there limits on the free plan?"),
                    bi("अदालती कागजात मान्य हुन्छ?", "Are court documents valid?")].map((q) => (
                      <li key={q.en}>
                        <button onClick={() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth" })}
                          className="group flex w-full items-center gap-2 text-left text-[12.5px] text-[var(--ks-muted)] transition-colors hover:text-[var(--brand-fg)]">
                          <span className="h-1 w-1 rounded-full bg-[var(--brand)] transition-all group-hover:w-3" />
                          {lang === "ne" ? q.ne : q.en}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <ContactCard />
              </Reveal>
            </div>
            <Reveal d={80}><Accordion items={items} /></Reveal>
          </div>
        </div>
      </section>

      {/* final CTA */}
      <section className="mt-28">
        <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl grad-border-anim p-[1px]">
              <div className="relative overflow-hidden rounded-3xl px-6 py-14 text-center sm:px-12"
                style={{ background: "linear-gradient(140deg, color-mix(in srgb, var(--brand) 22%, var(--panel-solid)), color-mix(in srgb, var(--brand-2) 16%, var(--panel-solid)) 55%, color-mix(in srgb, var(--brand-3) 14%, var(--panel-solid)))" }}>
                <span className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Cpath d='M0 30h60M30 0v60' stroke='%23fff' stroke-width='.6'/%3E%3C/svg%3E\")" }} />
                <span className="anim-float pointer-events-none absolute -left-10 top-10 h-24 w-24 rounded-full blur-2xl" style={{ background: "radial-gradient(circle, rgba(220,20,60,.55), transparent 70%)" }} />
                <span className="anim-float pointer-events-none absolute -right-6 bottom-8 h-32 w-32 rounded-full blur-2xl" style={{ background: "radial-gradient(circle, rgba(6,182,212,.5), transparent 70%)", animationDelay: "-4s" }} />
                <div className="relative">
                  <Badge tone="brand">{p("अहिले नै सुरु गर्नुहोस्", "Start today")}</Badge>
                  <h2 className="mx-auto mt-5 max-w-3xl font-display text-[clamp(1.8rem,4.6vw,3.1rem)] font-extrabold leading-[1.06] tracking-tight text-[var(--ink)]">
                    {p("सरकारी झन्झट आजै अन्त्य गर्नुहोस्।", "End the paperwork runaround today.")}
                  </h2>
                  <p className="mx-auto mt-4 max-w-xl text-[14.5px] leading-relaxed text-[var(--ink-soft)]">
                    {p("पहिलो तीन कागजात निःशुल्क। कार्ड चाहिँदैन, ९० सेकेन्डमा खाता खुल्छ।", "Your first three documents are free. No card required — account opens in 90 seconds.")}
                  </p>
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <Btn size="lg" variant="primary" iconRight="arrow" className="sheen" onClick={() => navigate(loggedIn ? "/app/wizard" : "/auth?mode=register")}>{t("hero.cta1")}</Btn>
                    <Btn size="lg" variant="outline" icon="play" onClick={() => window.open(WATCH_DEMO_URL, "_blank", "noopener,noreferrer")}>{t("hero.cta2")}</Btn>
                  </div>
                  <p className="mt-6 text-[11.5px] text-[var(--ks-muted)]">
                    {p("१२,४८० कम्पनी · ७७ जिल्ला · नेपालमै डाटा भण्डारण", "12,480 companies · 77 districts · data stored in Nepal")}
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}

/* ── Assembled lower sections ───────────────────────────────── */
export function MarketSections() {
  return (
    <>
      <Benefits />
      <Pricing />
      <Payments />
      <Testimonials />
      <CitizenCharter />
      <Blog />
      <AppDownload />
      <FaqCta />
    </>
  );
}
