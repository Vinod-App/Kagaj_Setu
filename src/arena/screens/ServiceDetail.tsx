"use client";
/* ══════════════════════════════════════════════════════════════
   SERVICE DETAIL — public view (no login) with login-gated CTA
   Phase 3: full detail from /api/v1/services/:slug (purpose,
   eligibility, attachments, related services) + auth gate that
   preserves the selected service through login and back.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { useServices, useServiceDetail, type ServiceDetail as ServiceDetailType } from "@/lib/api/hooks";
import { SERVICES } from "@/arena/lib/data";
import { Accordion, Badge, Btn, Card, CountUp, Icon, Modal, Reveal, SectionHead } from "@/arena/components/ui";
import { CERTIFIED_DOC_TYPES, CertifiedDocPicker, parseDocIds } from "@/arena/components/certified-doc-picker";
import { Footer, Navbar, Page } from "@/arena/components/chrome";

function SampleDoc({ title }: { title: string }) {
  const { p } = useApp();
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[#f7f7f3] p-5 sm:p-7">
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[rgba(247,247,243,.55)] backdrop-blur-[3px]">
        <div className="relative -rotate-12">
          <div className="rounded-xl border-[3px] border-[var(--crimson)]/70 px-6 py-3 text-center">
            <p className="font-display text-[19px] font-extrabold uppercase tracking-[0.2em] text-[var(--crimson-fg)]/85">Sample</p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--crimson-fg)]/70">{p("नमूना · लगइन पछि पूर्ण", "Login to unlock")}</p>
          </div>
        </div>
      </div>
      <div className="select-none text-[#14171f] blur-[1.5px]">
        <p className="text-center text-[11px] font-medium">श्री ५ सरकार · कार्यालय रजिस्ट्रार, कम्पनी तथा संस्था</p>
        <h4 className="mt-3 text-center font-display text-[15px] font-extrabold">{title}</h4>
        <div className="mt-1 h-px w-full bg-[rgba(20,23,31,.25)]" />
        <p className="mt-3 text-[11px]">मिति: २०८२/०९/१५ &nbsp;&nbsp;&nbsp; पत्र संख्या: कासे/२०८२-८३/०४१२</p>
        <p className="mt-2 text-[11px] font-semibold">विषय: {title} सम्बन्धमा।</p>
        <p className="mt-1 text-[11px]">सम्बोधन: श्रीमान् कार्यालय प्रमुख ज्यू,</p>
        <div className="mt-3 space-y-2">
          {[100, 96, 98, 88, 94, 62].map((w, i) => (
            <div key={i} className="h-2 rounded-full bg-[rgba(20,23,31,.16)]" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-6 flex justify-between">
          <div className="space-y-1.5">
            <div className="h-2 w-24 rounded-full bg-[rgba(20,23,31,.16)]" />
            <div className="h-2 w-32 rounded-full bg-[rgba(20,23,31,.12)]" />
          </div>
          <div className="text-center">
            <div className="h-8 w-24 border-b border-dashed border-[rgba(20,23,31,.4)]" />
            <p className="mt-1 text-[9px]">निवेदकको हस्ताक्षर</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ServiceDetail() {
  const { route, navigate, t, p, lang, loggedIn, toast } = useApp();
  const slug = route.parts[1] ?? "company-registration";
  /* full detail (purpose · eligibility · attachments · related) with
     graceful fallback to the cached catalogue, then the static set */
  const detail = useServiceDetail(slug);
  const { services } = useServices();
  const svc: ServiceDetailType = useMemo(() => {
    if (detail.data) return detail.data;
    const staticSvc = SERVICES.find((s) => s.slug === slug);
    const fromList = services.find((s) => s.slug === slug);
    if (fromList) {
      return {
        ...fromList, id: fromList.slug, is_active: true,
        purpose: staticSvc?.purpose ?? null,
        eligibility: staticSvc?.eligibility ?? null,
        attachments: staticSvc?.attachments ?? [],
        related: [], related_services: [], created_at: "", updated_at: null
      };
    }
    const fallback = staticSvc ?? SERVICES[0];
    return {
      ...fallback, id: fallback.slug, is_active: true,
      purpose: fallback.purpose ?? null,
      eligibility: fallback.eligibility ?? null,
      attachments: fallback.attachments ?? [],
      related: [], related_services: [], created_at: "", updated_at: null
    };
  }, [detail.data, services, slug]);
  const [checks, setChecks] = useState<number[]>([0]);
  const [login, setLogin] = useState(false);
  const relatedFromApi = svc.related_services ?? [];
  const related = relatedFromApi.length > 0
    ? relatedFromApi
    : services.filter((s) => s.cat === svc.cat && s.slug !== svc.slug).slice(0, 3);
  /* dedup by slug — API related_services rows are separate object
     instances, so an identity check would let the same service in twice */
  const relatedSlugs = new Set(related.map((s) => s.slug));
  const extra = services.filter((s) => s.slug !== svc.slug && !relatedSlugs.has(s.slug)).slice(0, 3 - Math.min(3, related.length));
  const rel = [...related, ...extra].slice(0, 4);

  const toggle = (i: number) => setChecks((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));
  const ready = checks.length >= Math.min(3, svc.requirements.length);

  /* ── Certified Copy (प्रतिलिपि): document-type selection ──
     The card's professional selection step — which certified copy
     is needed (share register / registration certificate / MOA /
     AOA, one or several). The choice travels to the wizard through
     the ?docs= param, which survives the login redirect (`next`),
     so an unauthenticated visitor's temporary selection is never
     lost. */
  const isCertifiedCopy = svc.slug === "prati-lipi";
  const [docSel, setDocSel] = useState<string[]>(parseDocIds(route.query.get("docs")));
  const [docMulti, setDocMulti] = useState(parseDocIds(route.query.get("docs")).length > 1);
  const toggleDoc = (id: string) => {
    setDocSel((prev) => {
      if (docMulti) return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      return prev.includes(id) ? prev : [id];
    });
  };
  const setDocModeHere = (v: boolean) => {
    setDocMulti(v);
    if (!v) setDocSel((prev) => (prev.length > 1 ? prev.slice(0, 1) : prev));
  };

  /* Auth gate (Phase 3 §7): unauthenticated visitors are sent to
     login/register with the selected service preserved in `next`;
     after a successful login they land back in the document wizard. */
  const wizardHref = "/app/wizard?svc=" + svc.slug + (isCertifiedCopy && docSel.length > 0 ? "&docs=" + docSel.join(",") : "");
  const start = () => {
    if (!loggedIn) { setLogin(true); return; }
    navigate(wizardHref);
  };
  const goLogin = (register = false) => {
    setLogin(false);
    navigate(`/auth?mode=${register ? "register" : "login"}&next=${encodeURIComponent(wizardHref)}`);
  };

  return (
    <Page>
      <Navbar />
      <main className="relative z-10 pt-28 sm:pt-32">
        <div className="mx-auto w-[min(1440px,calc(100%-2rem))] pb-16">
          {/* breadcrumb */}
          <Reveal>
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
              <button onClick={() => navigate("/")} className="transition-colors hover:text-[var(--brand-fg)]">{p("गृहपृष्ठ", "Home")}</button>
              <Icon n="chevron" className="h-3 w-3 -rotate-90" />
              <button onClick={() => { navigate("/"); setTimeout(() => document.getElementById("services")?.scrollIntoView({ behavior: "smooth" }), 120); }} className="transition-colors hover:text-[var(--brand-fg)]">{t("nav.services")}</button>
              <Icon n="chevron" className="h-3 w-3 -rotate-90" />
              <span className="font-semibold text-[var(--ink)]">{lang === "ne" ? svc.title.ne : svc.title.en}</span>
            </nav>
          </Reveal>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.55fr_.95fr] lg:items-start">
            {/* ── left: content ── */}
            <div className="space-y-6">
              <Reveal>
                <Card className="relative overflow-hidden p-6 sm:p-8">
                  <span className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full blur-3xl opacity-25 grad-fill" />
                  <div className="relative flex flex-wrap items-start gap-5">
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl grad-fill text-white shadow-[0_18px_40px_-18px_var(--shadow-a)]">
                      <Icon n={svc.icon} className="h-7 w-7" />
                    </span>
                    <div className="min-w-[220px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={svc.free ? "free" : "paid"}>{svc.free ? t("g.free") : t("g.paid")}</Badge>
                        <Badge tone="brand"><Icon n="landmark" className="h-3 w-3" />{svc.office}</Badge>
                        {svc.tag && <Badge tone="risk">{p(svc.tag.ne, svc.tag.en)}</Badge>}
                      </div>
                      <h1 className="mt-3 font-display text-[clamp(1.5rem,3.6vw,2.3rem)] font-extrabold leading-[1.1] tracking-tight text-[var(--ink)]">
                        {lang === "ne" ? svc.title.ne : svc.title.en}
                      </h1>
                      <p className="mt-1.5 font-display text-[14px] font-semibold text-[var(--brand-fg)]">{lang === "ne" ? svc.title.en : svc.title.ne}</p>
                      <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-[var(--ink-soft)]">{lang === "ne" ? svc.desc.ne : svc.desc.en}</p>
                    </div>
                  </div>

                  <dl className="relative mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
                    {[
                      [p("समय", "Time"), `${svc.mins} ${t("g.minutes")}`, "timer"],
                      [p("शुल्क", "Price"), svc.free ? p("निःशुल्क", "Free") : `रु ${svc.price.toLocaleString("en-IN")}`, "wallet"],
                      [p("बनाइएको संख्या", "Generated"), "", "file-stack", svc.docs],
                      [p("कार्यालय", "Filed at"), svc.office, "landmark"],
                    ].map((row, i) => (
                      <div key={i} className="bg-[color-mix(in_srgb,var(--panel-solid)_80%,transparent)] px-4 py-3.5 backdrop-blur">
                        <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">
                          <Icon n={row[2] as string} className="h-3 w-3" />{row[0] as string}
                        </dt>
                        <dd className="mt-1.5 font-display text-[15px] font-extrabold text-[var(--ink)]">
                          {row[4] ? <CountUp to={row[4] as number} /> : (row[1] as string)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              </Reveal>

              {/* ── Certified Copy: document-type selection (the card's
                  professional selection step — one or several types;
                  Continue opens the wizard with the choice carried
                  through the ?docs= param) ── */}
              {isCertifiedCopy && (
                <Reveal d={20}>
                  <Card className="p-6 sm:p-7">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                        <Icon n="copy" className="h-5 w-5 text-[var(--brand-fg)]" />
                      </span>
                      <div>
                        <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">
                          {p("तपाईंलाई कुन कागजातको प्रमाणित प्रतिलिपि आवश्यक छ?", "Which document's certified copy do you need?")}
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                          {p(
                            "छनोटअनुसार निवेदनको विषय, कागजात तालिका र निर्णयको सूची बन्छ — नछानिएका कागजात कतै छापिँदैनन्।",
                            "The letter's subject, the document table and the decision list all follow your choice — unselected documents never print.",
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="mt-5">
                      <CertifiedDocPicker
                        selected={docSel}
                        multiple={docMulti}
                        onToggle={toggleDoc}
                        onMultipleChange={setDocModeHere}
                      />
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                        {docSel.length > 0
                          ? p(
                              `छानिएका कागजात: ${docSel.map((id) => {
                                const c = CERTIFIED_DOC_TYPES.find((x) => x.id === id);
                                return c ? (lang === "ne" ? c.title.ne : c.title.en) : "";
                              }).filter(Boolean).join(lang === "ne" ? " र " : " and ")}`,
                              `Selected: ${docSel.map((id) => {
                                const c = CERTIFIED_DOC_TYPES.find((x) => x.id === id);
                                return c ? (lang === "ne" ? c.title.ne : c.title.en) : "";
                              }).filter(Boolean).join(lang === "ne" ? " र " : " and ")}`,
                            )
                          : p("अगाडि बढ्न कम्तीमा एउटा कागजात छान्नुहोस्।", "Pick at least one document to continue.")}
                      </p>
                      <Btn variant="primary" icon="arrow" onClick={start}>
                        {p("अगाडि बढ्नुहोस्", "Continue")}
                      </Btn>
                    </div>
                  </Card>
                </Reveal>
              )}

              {/* purpose & eligibility (Phase 3 service detail) */}
              {(svc.purpose || svc.eligibility) && (
                <Reveal d={40}>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {svc.purpose && (
                      <Card className="h-full p-6">
                        <p className="flex items-center gap-2 font-display text-[14px] font-extrabold text-[var(--ink)]">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-fg)]"><Icon n="info" className="h-4 w-4" /></span>
                          {p("यस कागजातको प्रयोजन", "Purpose of this document")}
                        </p>
                        <p className="mt-3.5 text-[13px] leading-relaxed text-[var(--ink-soft)]">{lang === "ne" ? svc.purpose.ne : svc.purpose.en}</p>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? svc.purpose.en : svc.purpose.ne}</p>
                      </Card>
                    )}
                    {svc.eligibility && (
                      <Card className="h-full p-6">
                        <p className="flex items-center gap-2 font-display text-[14px] font-extrabold text-[var(--ink)]">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]"><Icon n="check" className="h-4 w-4" /></span>
                          {p("कसले आवेदन गर्न सक्छ", "Who can apply")}
                        </p>
                        <p className="mt-3.5 text-[13px] leading-relaxed text-[var(--ink-soft)]">{lang === "ne" ? svc.eligibility.ne : svc.eligibility.en}</p>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? svc.eligibility.en : svc.eligibility.ne}</p>
                      </Card>
                    )}
                  </div>
                </Reveal>
              )}

              {/* required info checklist */}
              <Reveal d={60}>
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{t("g.required")}</h2>
                    <span className="flex items-center gap-2 text-[11.5px] text-[var(--ks-muted)]">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_20%,transparent)]">
                        <span className="block h-full rounded-full grad-fill transition-all duration-500" style={{ width: `${(checks.length / svc.requirements.length) * 100}%` }} />
                      </span>
                      {checks.length}/{svc.requirements.length} {p("तयार", "ready")}
                    </span>
                  </div>
                  <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                    {svc.requirements.map((r, i) => {
                      const on = checks.includes(i);
                      return (
                        <li key={r.en}>
                          <button onClick={() => toggle(i)}
                            className={cn("group flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-all duration-300",
                              on ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)]" : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]")}>
                            <span className={cn("mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[6px] border transition-all duration-300",
                              on ? "border-[var(--success)] bg-[var(--success)]" : "border-[var(--line-strong)] group-hover:border-[var(--brand)]")} style={{ height: 18, width: 18 }}>
                              {on && <Icon n="check" className="h-3 w-3 text-white" sw={3.4} />}
                            </span>
                            <span className={cn("text-[12.5px] leading-snug transition-colors", on ? "text-[var(--ink-soft)]" : "text-[var(--ink-soft)]")}>
                              {lang === "ne" ? r.ne : r.en}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!ready && (
                    <p className="mt-4 flex items-center gap-2 text-[11.5px] text-[var(--ks-muted)]">
                      <Icon n="info" className="h-3.5 w-3.5" />{p("कम्तीमा ३ वटा कागजात हातमा हुनुपर्छ।", "Keep at least 3 of these documents ready before you start.")}
                    </p>
                  )}
                </Card>
              </Reveal>

              {/* required attachments (Phase 3 service detail) */}
              {svc.attachments.length > 0 && (
                <Reveal d={70}>
                  <Card className="p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{p("बुझाउनुपर्ने कागजात", "Required attachments")}</h2>
                      <Badge tone="muted">{svc.attachments.length} {p("वटा", "items")}</Badge>
                    </div>
                    <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      {svc.attachments.map((a) => (
                        <li key={a.en} className="flex items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)]">
                            <Icon n="copy" className="h-3.5 w-3.5" />
                          </span>
                          <span>
                            <span className="block text-[12.5px] font-semibold leading-snug text-[var(--ink)]">{lang === "ne" ? a.ne : a.en}</span>
                            <span className="mt-0.5 block text-[11px] text-[var(--ks-muted)]">{lang === "ne" ? a.en : a.ne}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </Reveal>
              )}

              {/* process timeline */}
              <Reveal d={80}>
                <Card className="p-6">
                  <h2 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{t("g.process")}</h2>
                  <ol className="relative mt-6 space-y-0">
                    <span className="absolute left-[15px] top-3 bottom-3 w-px bg-[var(--line)]" />
                    {svc.steps.map((s, i) => (
                      <li key={s.en} className="group relative flex gap-4 pb-6 last:pb-0">
                        <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel-solid)] font-display text-[11.5px] font-extrabold text-[var(--ks-muted)] transition-all duration-400 group-hover:grad-fill group-hover:border-transparent group-hover:text-white group-hover:shadow-[0_10px_24px_-10px_var(--shadow-a)]">
                          {i + 1}
                        </span>
                        <span className="flex-1 pt-1">
                          <span className="block text-[13.5px] font-semibold leading-snug text-[var(--ink)]">{lang === "ne" ? s.ne : s.en}</span>
                          <span className="mt-1 block text-[11.5px] text-[var(--ks-muted)]">{lang === "ne" ? s.en : s.ne}</span>
                        </span>
                        <span className="hidden shrink-0 self-center rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[9.5px] text-[var(--ks-muted)] sm:block">
                          {p(`चरण ${i + 1}`, `step ${i + 1}`)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Card>
              </Reveal>

              {/* sample preview */}
              <Reveal d={60}>
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{p("नमूना पूर्वावलोकन", "Sample preview")}</h2>
                      <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("ठ्याक्कै यही ढाँचामा तपाईंको विवरणसहित तयार हुन्छ।", "Your details are placed into exactly this statutory layout.")}</p>
                    </div>
                    <Badge tone="muted">A4 · {p("नेपाली ढाँचा", "Nepali format")}</Badge>
                  </div>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <SampleDoc title={lang === "ne" ? svc.title.ne : svc.title.en} />
                    <div className="space-y-3">
                      {[
                        [p("ऐन अनुसारको ढाँचा", "Statutory format"), p("कम्पनी ऐन २०६३ / मुलुकी देवानी कार्यविधि २०७४", "Companies Act 2063 / Muluki Civil Procedure Code 2074")],
                        [p("दुवै भाषामा निर्यात", "Bilingual export"), p("नेपाली PDF + अंग्रेजी DOCX", "Nepali PDF + English DOCX")],
                        [p("अदालत स्वीकार्य", "Court acceptable"), p("छाप, दस्तुर र हस्ताक्षर खण्डसहित", "With fee stamp, seal and signature blocks")],
                        [p("संस्करण इतिहास", "Version history"), p("हरेक सम्पादन सुरक्षित — ९० दिन", "Every edit saved for 90 days")],
                      ].map(([a, b], i) => (
                        <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]">
                          <p className="flex items-center gap-2 font-display text-[12.5px] font-bold text-[var(--ink)]">
                            <Icon n="check" className="h-4 w-4 text-[var(--success-fg)]" sw={2.4} />{a}
                          </p>
                          <p className="mt-1.5 pl-6 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{b}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              </Reveal>

              {/* FAQ */}
              <Reveal d={60}>
                <div>
                  <SectionHead eyebrow="FAQ" title={p("यस सेवा सम्बन्धी प्रश्न", "Questions about this service")} className="mb-5" />
                  <Accordion items={svc.faq.map((f) => ({ q: lang === "ne" ? f.q.ne : f.q.en, a: lang === "ne" ? f.a.ne : f.a.en }))} />
                </div>
              </Reveal>

              {/* related */}
              <Reveal d={60}>
                <div>
                  <h2 className="mb-4 font-display text-[17px] font-extrabold text-[var(--ink)]">{t("g.related")}</h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {rel.map((r) => (
                      <Card key={r.slug} hover className="group h-full cursor-pointer p-4" >
                        <div onClick={() => navigate(`/service/${r.slug}`)}>
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-300 group-hover:grad-fill group-hover:text-white">
                            <Icon n={r.icon} className="h-4 w-4" />
                          </span>
                          <p className="mt-3 font-display text-[12.5px] font-bold leading-snug text-[var(--ink)]">{lang === "ne" ? r.title.ne : r.title.en}</p>
                          <p className="mt-1.5 text-[11px] text-[var(--ks-muted)]">{r.office} · {r.mins} {t("g.minutes")} · {r.free ? p("निःशुल्क", "Free") : `रु ${r.price.toLocaleString("en-IN")}`}</p>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              </Reveal>
            </div>

            {/* ── right: sticky generate panel ── */}
            <div className="lg:sticky lg:top-24">
              <Reveal d={120}>
                <Card grad className="relative overflow-hidden p-6">
                  <span className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl opacity-30 grad-fill" />
                  <div className="relative">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("यो कागजात बनाउनुहोस्", "Generate this document")}</p>
                    <div className="mt-3 flex items-end gap-2">
                      <span className="font-display text-[2.4rem] font-extrabold leading-none tracking-tight text-[var(--ink)]">
                        {svc.free ? p("निःशुल्क", "Free") : <><span className="text-[0.5em] align-top">रु </span>{svc.price.toLocaleString("en-IN")}</>}
                      </span>
                      {!svc.free && <span className="pb-1.5 text-[11.5px] text-[var(--ks-muted)]">{p("प्रति कागजात", "per document")}</span>}
                    </div>
                    <p className="mt-1.5 text-[12px] text-[var(--ks-muted)]">
                      {p(`औसत तयार हुने समय ${svc.mins} मिनेट · सरकारी दस्तुर छुट्टै`, `Avg. ${svc.mins} min · government fees separate`)}
                    </p>

                    <div className="mt-5 space-y-2.5">
                      {[p("असीमित पुनः डाउनलोड (७ दिन)", "Unlimited re-download for 7 days"),
                      p("PDF + DOCX + प्रिन्ट", "PDF + DOCX + print"),
                      p("कुन पोर्टलमा पेश गर्ने भन्ने गाइड", "Submission guide for the right portal"),
                      p("संस्करण इतिहास र ड्राफ्ट सुरक्षा", "Version history & draft saving")].map((f) => (
                        <p key={f} className="flex items-center gap-2 text-[12.5px] text-[var(--ink-soft)]">
                          <Icon n="check" className="h-4 w-4 shrink-0 text-[var(--success-fg)]" sw={2.4} />{f}
                        </p>
                      ))}
                    </div>

                    <Btn className="mt-6 w-full" size="lg" variant="primary" iconRight="arrow" onClick={start}>
                      {svc.free ? p("निःशुल्क बनाउनुहोस्", "Generate free") : p("अहिले बनाउनुहोस्", "Generate now")}
                    </Btn>
                    <Btn className="mt-2.5 w-full" variant="outline" icon="play" onClick={() => toast(p("डेमो भिडियो छिट्टै", "Demo video coming shortly"), "info")}>
                      {p("९० सेकेन्डको डेमो", "Watch a 90-second demo")}
                    </Btn>

                    <div className="mt-5 flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]"><Icon n="scale" className="h-4 w-4" /></span>
                      <p className="text-[11.5px] leading-snug text-[var(--ks-muted)]">
                        {p("जटिल मुद्दा? साझेदार अधिवक्तासँग रु. १,५०० मा समीक्षा गराउनुहोस्।", "Complex matter? Get a partner advocate review for Rs 1,500.")}
                      </p>
                    </div>
                    {!loggedIn && (
                      <p className="mt-4 text-center text-[11px] text-[var(--ks-muted)]">
                        {p("लगइन गरेपछि मात्र जेनेरेट सुरु हुन्छ — ९० सेकेन्ड लाग्छ।", "Generation starts after login — takes 90 seconds.")}
                      </p>
                    )}
                  </div>
                </Card>
              </Reveal>

              {/* submission guide mini */}
              <Reveal d={200}>
                <Card className="mt-4 p-5">
                  <p className="flex items-center gap-2 font-display text-[13px] font-extrabold text-[var(--ink)]">
                    <Icon n="info" className="h-4 w-4 text-[var(--brand-fg)]" />{p("कहाँ पेश गर्ने?", "Where to submit?")}
                  </p>
                  <ol className="mt-3 space-y-2.5">
                    {[p(`${svc.office} अनलाइन पोर्टल`, `${svc.office} online portal`), p("जिल्ला प्रशासन / वडा काउन्टर (भौतिक)", "District / ward counter (physical)"), p("सम्बन्धित शाखा — अभिलेख", "Concerned desk — records")].map((s, i) => (
                      <li key={i} className="flex items-center gap-2.5 text-[12px] text-[var(--ink-soft)]">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] font-mono text-[9.5px] font-bold text-[var(--brand-fg)]">{i + 1}</span>
                        {s}
                      </li>
                    ))}
                  </ol>
                </Card>
              </Reveal>
            </div>
          </div>
        </div>
      </main>

      {/* sticky mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-[70] border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_92%,transparent)] p-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[12.5px] font-bold text-[var(--ink)]">{lang === "ne" ? svc.title.ne : svc.title.en}</p>
            <p className="text-[11px] text-[var(--ks-muted)]">{svc.free ? p("निःशुल्क", "Free") : `रु ${svc.price.toLocaleString("en-IN")}`} · {svc.mins} {t("g.minutes")}</p>
          </div>
          <Btn variant="primary" iconRight="arrow" onClick={start}>{t("g.generate")}</Btn>
        </div>
      </div>

      <Footer />

      {/* login gate */}
      <Modal open={login} onClose={() => setLogin(false)} title={p("लगइन गरेर कागजात बनाउनुहोस्", "Login to generate this document")}
        sub={p("निःशुल्क खाता — ९० सेकेन्ड", "Free account · 90 seconds")}>
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <p className="font-display text-[13px] font-bold text-[var(--ink)]">{lang === "ne" ? svc.title.ne : svc.title.en}</p>
            <p className="mt-1 text-[12px] text-[var(--ks-muted)]">
              {svc.free ? p("तपाईंको निःशुल्क योजनामा समावेश", "Included in your free plan") : p("मूल्य: रु ", "Price: Rs ") + svc.price.toLocaleString("en-IN")} · {svc.mins} {t("g.minutes")}
            </p>
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-snug text-[var(--brand-fg)]">
              <Icon n="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {p("लगइनपछि यही सेवाको विजार्डमा सिधै फर्किनुहुन्छ।", "After login you will return straight to this service's wizard.")}
            </p>
          </div>
          <Btn className="w-full" size="lg" variant="primary" iconRight="arrow" onClick={() => goLogin(true)}>
            {p("निःशुल्क खाता खोल्नुहोस्", "Create a free account")}
          </Btn>
          <Btn className="w-full" variant="outline" onClick={() => goLogin(false)}>{p("लगइन गर्नुहोस्", "I already have an account")}</Btn>
          <p className="text-center text-[11px] text-[var(--ks-muted)]">{p("लगइन गरेपछि तपाईंको ड्राफ्ट सुरक्षित रहन्छ।", "Your draft is saved once you log in.")}</p>
        </div>
      </Modal>
    </Page>
  );
}
