/* Server-rendered public content for SEO + first paint.
 *
 * These components are rendered in the server HTML for /, /service/:slug
 * and /page/:slug. After hydration the original hash-routed SPA takes
 * over unchanged, so auth, wizard and document workflows are untouched.
 * All content is visible to users (progressive enhancement) — never
 * hidden or cloaked text.
 */
import type { ReactNode } from "react";
import { CATEGORIES, FAQS, OFFICES, type Bi } from "@/arena/lib/data";
import {
  PAGE_META,
  PUBLIC_PAGE_SLUGS,
  SITE_URL,
  type SeoCmsPage,
  type SeoService,
} from "@/lib/seo/catalog";
import { hidePublicPhone } from "@/arena/lib/public-contact";

type Lang = "en" | "ne";

function pick(bi: Bi | string | null | undefined, lang: Lang): string {
  if (!bi) return "";
  if (typeof bi === "string") return bi;
  return (lang === "ne" ? bi.ne || bi.en : bi.en || bi.ne) || "";
}

function secondary(bi: Bi | null | undefined, lang: Lang): string {
  if (!bi) return "";
  const a = pick(bi, lang);
  const b = lang === "ne" ? bi.en : bi.ne;
  return b && b !== a ? b : "";
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}|\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const PAGE_LINKS = [
  "about",
  "blog",
  "faq",
  "citizen-charter",
  "support",
  "terms",
  "privacy",
  "refund",
  "data",
  "careers",
  "partners",
  "press",
].filter((s) => PUBLIC_PAGE_SLUGS.includes(s));

function SeoShell({
  lang,
  path,
  children,
}: {
  lang: Lang;
  path: string;
  children: ReactNode;
}) {
  const otherHref =
    lang === "ne"
      ? path
      : path.includes("?")
        ? `${path}&lang=ne`
        : `${path}?lang=ne`;
  const copy =
    lang === "ne"
      ? {
          services: "सेवाहरू",
          pages: "जानकारी",
          login: "लगइन",
          register: "निःशुल्क दर्ता",
          switchLang: "English",
          footerNote:
            "eKagajSetu — नेपालका सरकारी तथा कानुनी कागजात आधिकारिक ढाँचामा तयार गर्ने द्विभाषी मञ्च।",
        }
      : {
          services: "Services",
          pages: "Resources",
          login: "Login",
          register: "Register Free",
          switchLang: "नेपाली",
          footerNote:
            "eKagajSetu — Nepal's bilingual platform for preparing government and legal documents in official formats.",
        };
  return (
    <div
      className="min-h-screen"
      lang={lang === "ne" ? "ne" : "en"}
      style={{ background: "var(--bg)", color: "var(--ink)" }}
    >
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex w-[min(1180px,calc(100%-2rem))] flex-wrap items-center gap-4 py-4">
          <a
            href="/"
            className="font-display text-[18px] font-extrabold tracking-tight text-[var(--ink)]"
            aria-label="eKagajSetu home"
          >
            eKagajSetu <span lang="ne">कागज सेतु</span>
          </a>
          <nav
            aria-label={lang === "ne" ? "मुख्य मेनु" : "Primary"}
            className="ml-auto flex flex-wrap items-center gap-3 text-[13px] font-semibold"
          >
            <a className="hover:text-[var(--brand-fg)]" href="/#services">
              {copy.services}
            </a>
            <a className="hover:text-[var(--brand-fg)]" href="/page/about">
              {copy.pages}
            </a>
            <a
              className="hover:text-[var(--brand-fg)]"
              href={otherHref}
              hrefLang={lang === "ne" ? "en" : "ne"}
              lang={lang === "ne" ? "en" : "ne"}
            >
              {copy.switchLang}
            </a>
            <a className="hover:text-[var(--brand-fg)]" href="/#/auth">
              {copy.login}
            </a>
            <a
              className="rounded-lg px-3 py-1.5 text-white"
              style={{ background: "var(--brand)" }}
              href="/#/auth?mode=register"
            >
              {copy.register}
            </a>
          </nav>
        </div>
      </header>

      {children}

      <footer className="mt-12 border-t border-[var(--line)]">
        <div className="mx-auto grid w-[min(1180px,calc(100%-2rem))] gap-6 py-8 sm:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <p className="font-display text-[15px] font-extrabold">
              eKagajSetu <span lang="ne">कागज सेतु</span>
            </p>
            <p className="mt-2 max-w-md text-[12px] leading-relaxed text-[var(--ks-muted)]">
              {copy.footerNote}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
              {copy.pages}
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-1 text-[12px]">
              {PAGE_LINKS.map((slug) => (
                <li key={slug}>
                  <a className="hover:text-[var(--brand-fg)]" href={`/page/${slug}`}>
                    {pick(PAGE_META[slug]?.title, lang) || slug}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
              {lang === "ne" ? "सेवाहरू" : "Popular services"}
            </p>
            <ul className="mt-2 space-y-1 text-[12px]">
              {[
                "company-registration",
                "address-change",
                "capital-change",
                "pan-vat",
                "tax-return",
                "prati-lipi",
              ].map((slug) => (
                <li key={slug}>
                  <a className="hover:text-[var(--brand-fg)]" href={`/service/${slug}`}>
                    {slug
                      .split("-")
                      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                      .join(" ")}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="border-t border-[var(--line)] py-4 text-center text-[11px] text-[var(--ks-muted)]">
          © {new Date().getFullYear()} eKagajSetu · {SITE_URL.replace("https://", "")}
        </div>
      </footer>
    </div>
  );
}

export function SeoHome({
  services,
  lang,
}: {
  services: SeoService[];
  lang: Lang;
}) {
  const t =
    lang === "ne"
      ? {
          h1: "सरकारी प्रक्रिया सिक्नुहोस्। मिनेटमै आधिकारिक कागजात तयार गर्नुहोस्।",
          lead: "कम्पनी दर्ता, नाम परिवर्तन, प्रतिलिपि, निवेदन, अदालती कागजात र कर फाइल — सही नेपाली कानुनी ढाँचामा, वि.सं. मितिसहित, PDF/DOCX मा निर्यात गर्न मिल्ने।",
          start: "निःशुल्क सुरु गर्नुहोस्",
          browse: "सेवा हेर्नुहोस्",
          servicesTitle: "सेवा तथा कागजातका वर्गहरू",
          servicesSub: `${services.length} सरकारी तथा कानुनी कागजात सेवाहरू — प्रत्येकको छुट्टै विस्तृत पृष्ठ, आवश्यक कागजात र प्रक्रिया निर्देशिकासहित।`,
          howTitle: "यो कसरी काम गर्छ",
          how: [
            ["१", "सेवा छान्नुहोस्", "आवश्यक कागजातको पृष्ठबाट सेवा छानी आवश्यक विवरण भर्नुहोस्।"],
            ["२", "सही ढाँचामा तयार", "कानुनी ढाँचा, वि.सं. मिति र नेपाली अङ्कसहित कागजात स्वतः तयार हुन्छ।"],
            ["३", "पूर्वावलोकन र निर्यात", "A4 पृष्ठमा जाँच गरी PDF वा DOCX मा निर्यात गरेर सम्बन्धित कार्यालयमा पेश गर्नुहोस्।"],
          ],
          officesTitle: "समर्थित सरकारी कार्यालयहरू",
          faqTitle: "बारम्बार सोधिने प्रश्न",
          resourcesTitle: "उपयोगी जानकारी तथा नीतिहरू",
          view: "विस्तृत हेर्नुहोस्",
        }
      : {
          h1: "Learn government processes. Generate official documents in minutes.",
          lead: "Company registration, name changes, certified copies, applications, court documents and tax filings — in the correct Nepali legal format with Bikram Sambat dates, exported as PDF/DOCX.",
          start: "Start Free",
          browse: "Browse services",
          servicesTitle: "Services & document categories",
          servicesSub: `${services.length} government and legal document services — each with its own detailed landing page, requirements and process guide.`,
          howTitle: "How it works",
          how: [
            ["1", "Choose a service", "Open the document page and enter the required company or personal details."],
            ["2", "Draft in the official format", "The document is prepared with the statutory Nepali wording, BS dates and Devanagari numerals."],
            ["3", "Preview and export", "Review the A4 preview, export PDF or DOCX and file it at the concerned office."],
          ],
          officesTitle: "Supported government offices",
          faqTitle: "Frequently asked questions",
          resourcesTitle: "Useful information & policies",
          view: "View details",
        };

  const grouped = new Map<string, SeoService[]>();
  for (const s of services) {
    const x = grouped.get(s.cat) ?? [];
    x.push(s);
    grouped.set(s.cat, x);
  }
  const catLabel = (id: string) =>
    pick(CATEGORIES.find((c) => c.id === id)?.label, lang) || id;

  return (
    <SeoShell lang={lang} path="/">
      <main className="mx-auto w-[min(1180px,calc(100%-2rem))] py-12 sm:py-16">
        <section className="max-w-4xl">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--brand-fg)]">
            {lang === "ne" ? "नेपालका लागि निर्मित" : "Built for Nepal"}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3.6rem)] font-extrabold leading-[1.06] tracking-tight">
            {t.h1}
          </h1>
          <p className="mt-5 max-w-3xl text-[15px] leading-relaxed text-[var(--ink-soft)]">
            {t.lead}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              className="rounded-xl px-5 py-3 text-[13px] font-bold text-white"
              style={{ background: "var(--brand)" }}
              href="/#/auth?mode=register"
            >
              {t.start}
            </a>
            <a
              className="rounded-xl border border-[var(--line)] px-5 py-3 text-[13px] font-bold"
              href="#services"
            >
              {t.browse}
            </a>
          </div>
        </section>

        <section id="services" className="mt-14">
          <h2 className="font-display text-[clamp(1.5rem,3vw,2.2rem)] font-extrabold tracking-tight">
            {t.servicesTitle}
          </h2>
          <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-[var(--ks-muted)]">
            {t.servicesSub}
          </p>
          <div className="mt-7 space-y-9">
            {Array.from(grouped.entries()).map(([cat, list]) => (
              <div key={cat}>
                <h3 className="font-display text-[16px] font-extrabold">
                  {catLabel(cat)}{" "}
                  <span className="text-[12px] font-semibold text-[var(--ks-muted)]">
                    ({list.length})
                  </span>
                </h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((s) => (
                    <li
                      key={s.slug}
                      className="rounded-2xl border border-[var(--line)] p-4"
                      style={{ background: "var(--panel-solid, var(--panel))" }}
                    >
                      <a
                        className="font-display text-[14px] font-extrabold text-[var(--ink)] hover:text-[var(--brand-fg)]"
                        href={`/service/${s.slug}`}
                      >
                        {pick(s.title, lang)}
                      </a>
                      {secondary(s.title, lang) && (
                        <p
                          className="mt-0.5 text-[11.5px] font-semibold text-[var(--ks-muted)]"
                          lang={lang === "ne" ? "en" : "ne"}
                        >
                          {secondary(s.title, lang)}
                        </p>
                      )}
                      <p className="mt-2 text-[12px] leading-relaxed text-[var(--ink-soft)]">
                        {pick(s.desc, lang)}
                      </p>
                      <p className="mt-2 text-[11px] text-[var(--ks-muted)]">
                        {s.office} · {s.free ? (lang === "ne" ? "निःशुल्क" : "Free") : `रु ${s.price}`} · {s.mins} {lang === "ne" ? "मिनेट" : "min"}
                      </p>
                      <a
                        className="mt-2 inline-block text-[11.5px] font-bold text-[var(--brand-fg)]"
                        href={`/service/${s.slug}`}
                      >
                        {t.view} →
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(1.5rem,3vw,2.2rem)] font-extrabold tracking-tight">
            {t.howTitle}
          </h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {t.how.map(([n, title, body]) => (
              <li
                key={n}
                className="rounded-2xl border border-[var(--line)] p-5"
                style={{ background: "var(--panel-solid, var(--panel))" }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg font-display text-[14px] font-extrabold text-white" style={{ background: "var(--brand)" }}>
                  {n}
                </span>
                <h3 className="mt-3 font-display text-[15px] font-extrabold">{title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(1.5rem,3vw,2.2rem)] font-extrabold tracking-tight">
            {t.officesTitle}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {OFFICES.map((o) => (
              <li key={o.short} className="rounded-xl border border-[var(--line)] p-4">
                <p className="font-display text-[13.5px] font-extrabold">{pick(o.name, lang)}</p>
                <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{pick(o.note, lang)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(1.5rem,3vw,2.2rem)] font-extrabold tracking-tight">
            {t.faqTitle}
          </h2>
          <div className="mt-5 space-y-3">
            {FAQS.map((f, i) => (
              <details
                key={i}
                className="rounded-xl border border-[var(--line)] p-4"
                style={{ background: "var(--panel-solid, var(--panel))" }}
              >
                <summary className="cursor-pointer font-display text-[14px] font-extrabold">
                  {pick(f.q, lang)}
                </summary>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                  {pick(f.a, lang)}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(1.5rem,3vw,2.2rem)] font-extrabold tracking-tight">
            {t.resourcesTitle}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PAGE_LINKS.map((slug) => (
              <li key={slug} className="rounded-xl border border-[var(--line)] p-4">
                <a
                  className="font-display text-[14px] font-extrabold hover:text-[var(--brand-fg)]"
                  href={`/page/${slug}`}
                >
                  {pick(PAGE_META[slug]?.title, lang) || slug}
                </a>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-soft)]">
                  {PAGE_META[slug]?.description ?? ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </SeoShell>
  );
}

export function SeoServicePage({
  service,
  lang,
}: {
  service: SeoService;
  lang: Lang;
}) {
  const heading = pick(service.title, lang);
  const altHeading = secondary(service.title, lang);
  const desc = pick(service.desc, lang);
  const altDesc = secondary(service.desc, lang);
  const labels =
    lang === "ne"
      ? {
          home: "गृहपृष्ठ",
          services: "सेवाहरू",
          purpose: "यस कागजातको प्रयोजन",
          eligibility: "योग्यता",
          requirements: "आवश्यक जानकारी तथा कागजात",
          attachments: "संलग्न गर्नुपर्ने कागजात",
          steps: "प्रक्रिया",
          faq: "बारम्बार सोधिने प्रश्न",
          related: "सम्बन्धित सेवाहरू",
          start: "कागजात तयार गर्न सुरु गर्नुहोस्",
          other: "अन्य उपयोगी पृष्ठ",
          office: "कार्यालय",
          time: "समय",
          price: "शुल्क",
          free: "निःशुल्क",
        }
      : {
          home: "Home",
          services: "Services",
          purpose: "Purpose of this document",
          eligibility: "Eligibility",
          requirements: "Required information & documents",
          attachments: "Attachments to include",
          steps: "How it works",
          faq: "Frequently asked questions",
          related: "Related services",
          start: "Start generating this document",
          other: "Other useful pages",
          office: "Office",
          time: "Time",
          price: "Price",
          free: "Free",
        };
  const startHref = `/#/auth?mode=login&next=${encodeURIComponent(`/app/wizard?svc=${service.slug}`)}`;

  return (
    <SeoShell lang={lang} path={`/service/${service.slug}`}>
      <main className="mx-auto w-[min(1180px,calc(100%-2rem))] py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-[12px] text-[var(--ks-muted)]">
          <a className="hover:text-[var(--brand-fg)]" href="/">
            {labels.home}
          </a>
          <span className="mx-2">/</span>
          <a className="hover:text-[var(--brand-fg)]" href="/#services">
            {labels.services}
          </a>
          <span className="mx-2">/</span>
          <span className="font-semibold text-[var(--ink)]">{heading}</span>
        </nav>

        <article className="mt-5">
          <header
            className="rounded-3xl border border-[var(--line)] p-6 sm:p-8"
            style={{ background: "var(--panel-solid, var(--panel))" }}
          >
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
              <span className="rounded-full px-2.5 py-1 text-white" style={{ background: "var(--brand)" }}>
                {service.office}
              </span>
              <span className="rounded-full border border-[var(--line)] px-2.5 py-1">
                {service.free ? labels.free : `रु ${service.price}`}
              </span>
              <span className="rounded-full border border-[var(--line)] px-2.5 py-1">
                {service.mins} {lang === "ne" ? "मिनेट" : "min"}
              </span>
            </div>
            <h1 className="mt-4 font-display text-[clamp(1.9rem,4.5vw,3rem)] font-extrabold leading-[1.08] tracking-tight">
              {heading}
            </h1>
            {altHeading && (
              <p
                className="mt-1.5 font-display text-[15px] font-semibold text-[var(--brand-fg)]"
                lang={lang === "ne" ? "en" : "ne"}
              >
                {altHeading}
              </p>
            )}
            <p className="mt-4 max-w-3xl text-[14.5px] leading-relaxed text-[var(--ink-soft)]">
              {desc}
            </p>
            {altDesc && (
              <p
                className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-[var(--ks-muted)]"
                lang={lang === "ne" ? "en" : "ne"}
              >
                {altDesc}
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="rounded-xl px-5 py-3 text-[13px] font-bold text-white"
                style={{ background: "var(--brand)" }}
                href={startHref}
              >
                {labels.start}
              </a>
              <a
                className="rounded-xl border border-[var(--line)] px-5 py-3 text-[13px] font-bold"
                href="/#services"
              >
                {labels.services}
              </a>
            </div>
          </header>

          <div className="mt-7 grid gap-6 lg:grid-cols-[1.45fr_.85fr]">
            <div className="space-y-6">
              {(service.purpose || service.eligibility) && (
                <section className="grid gap-4 sm:grid-cols-2">
                  {service.purpose && (
                    <div
                      className="rounded-2xl border border-[var(--line)] p-5"
                      style={{ background: "var(--panel-solid, var(--panel))" }}
                    >
                      <h2 className="font-display text-[15px] font-extrabold">{labels.purpose}</h2>
                      <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                        {pick(service.purpose, lang)}
                      </p>
                      {secondary(service.purpose, lang) && (
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]" lang={lang === "ne" ? "en" : "ne"}>
                          {secondary(service.purpose, lang)}
                        </p>
                      )}
                    </div>
                  )}
                  {service.eligibility && (
                    <div
                      className="rounded-2xl border border-[var(--line)] p-5"
                      style={{ background: "var(--panel-solid, var(--panel))" }}
                    >
                      <h2 className="font-display text-[15px] font-extrabold">{labels.eligibility}</h2>
                      <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                        {pick(service.eligibility, lang)}
                      </p>
                      {secondary(service.eligibility, lang) && (
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]" lang={lang === "ne" ? "en" : "ne"}>
                          {secondary(service.eligibility, lang)}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              )}

              {service.requirements.length > 0 && (
                <section
                  className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  <h2 className="font-display text-[17px] font-extrabold">{labels.requirements}</h2>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                    {service.requirements.map((r, i) => (
                      <li key={i}>
                        {pick(r, lang)}
                        {secondary(r, lang) && (
                          <span className="block text-[11.5px] text-[var(--ks-muted)]" lang={lang === "ne" ? "en" : "ne"}>
                            {secondary(r, lang)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {service.attachments.length > 0 && (
                <section
                  className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  <h2 className="font-display text-[17px] font-extrabold">{labels.attachments}</h2>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                    {service.attachments.map((r, i) => (
                      <li key={i}>
                        {pick(r, lang)}
                        {secondary(r, lang) && (
                          <span className="block text-[11.5px] text-[var(--ks-muted)]" lang={lang === "ne" ? "en" : "ne"}>
                            {secondary(r, lang)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {service.steps.length > 0 && (
                <section
                  className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  <h2 className="font-display text-[17px] font-extrabold">{labels.steps}</h2>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                    {service.steps.map((s, i) => (
                      <li key={i}>
                        {pick(s, lang)}
                        {secondary(s, lang) && (
                          <span className="block text-[11.5px] text-[var(--ks-muted)]" lang={lang === "ne" ? "en" : "ne"}>
                            {secondary(s, lang)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {service.faq.length > 0 && (
                <section
                  className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  <h2 className="font-display text-[17px] font-extrabold">{labels.faq}</h2>
                  <div className="mt-3 space-y-3">
                    {service.faq.map((f, i) => (
                      <details key={i} className="rounded-xl border border-[var(--line)] p-3.5">
                        <summary className="cursor-pointer font-display text-[13.5px] font-extrabold">
                          {pick(f.q, lang)}
                        </summary>
                        <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                          {pick(f.a, lang)}
                        </p>
                      </details>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="space-y-6">
              <section
                className="rounded-2xl border border-[var(--line)] p-5"
                style={{ background: "var(--panel-solid, var(--panel))" }}
              >
                <dl className="space-y-3 text-[12.5px]">
                  <div>
                    <dt className="font-bold text-[var(--ks-muted)]">{labels.office}</dt>
                    <dd className="mt-0.5 font-semibold">{service.office}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-[var(--ks-muted)]">{labels.time}</dt>
                    <dd className="mt-0.5 font-semibold">
                      {service.mins} {lang === "ne" ? "मिनेट" : "min"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-[var(--ks-muted)]">{labels.price}</dt>
                    <dd className="mt-0.5 font-semibold">
                      {service.free ? labels.free : `रु ${service.price}`}
                    </dd>
                  </div>
                </dl>
              </section>

              {service.related.length > 0 && (
                <section
                  className="rounded-2xl border border-[var(--line)] p-5"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  <h2 className="font-display text-[15px] font-extrabold">{labels.related}</h2>
                  <ul className="mt-2.5 space-y-2 text-[12.5px]">
                    {service.related.map((r) => (
                      <li key={r.slug}>
                        <a className="font-semibold hover:text-[var(--brand-fg)]" href={`/service/${r.slug}`}>
                          {pick(r.title, lang) || r.slug}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section
                className="rounded-2xl border border-[var(--line)] p-5"
                style={{ background: "var(--panel-solid, var(--panel))" }}
              >
                <h2 className="font-display text-[15px] font-extrabold">{labels.other}</h2>
                <ul className="mt-2.5 space-y-2 text-[12.5px]">
                  {["about", "faq", "blog", "terms", "privacy", "support"].map((slug) => (
                    <li key={slug}>
                      <a className="hover:text-[var(--brand-fg)]" href={`/page/${slug}`}>
                        {pick(PAGE_META[slug]?.title, lang) || slug}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        </article>
      </main>
    </SeoShell>
  );
}

interface RawSectionData {
  cat?: unknown;
  title?: unknown;
  excerpt?: unknown;
  read?: unknown;
  date?: unknown;
  q?: unknown;
  a?: unknown;
  body?: unknown;
}

function asBiText(v: unknown): Bi | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { en?: unknown; ne?: unknown };
  if (typeof o.en !== "string" && typeof o.ne !== "string") return null;
  return {
    en: typeof o.en === "string" ? o.en : "",
    ne: typeof o.ne === "string" ? o.ne : "",
  };
}

export function SeoCmsPageView({
  page,
  lang,
}: {
  page: SeoCmsPage;
  lang: Lang;
}) {
  const heading = pick(page.title, lang);
  const altHeading = secondary(page.title, lang);
  const description = page.seoDescription ?? `${heading} — eKagajSetu`;
  const labels =
    lang === "ne"
      ? {
          home: "गृहपृष्ठ",
          related: "सम्बन्धित सेवाहरू",
          services: "सेवाहरू हेर्नुहोस्",
        }
      : {
          home: "Home",
          related: "Explore services",
          services: "Browse all services",
        };

  return (
    <SeoShell lang={lang} path={`/page/${page.slug}`}>
      <main className="mx-auto w-[min(960px,calc(100%-2rem))] py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-[12px] text-[var(--ks-muted)]">
          <a className="hover:text-[var(--brand-fg)]" href="/">
            {labels.home}
          </a>
          <span className="mx-2">/</span>
          <span className="font-semibold text-[var(--ink)]">{heading}</span>
        </nav>

        <article className="mt-5">
          <header>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-[var(--brand-fg)]">
              eKagajSetu <span lang="ne">कागज सेतु</span>
            </p>
            <h1 className="mt-2 font-display text-[clamp(1.9rem,4.5vw,3rem)] font-extrabold leading-[1.08] tracking-tight">
              {heading}
            </h1>
            {altHeading && (
              <p className="mt-1.5 font-display text-[15px] font-semibold text-[var(--brand-fg)]" lang={lang === "ne" ? "en" : "ne"}>
                {altHeading}
              </p>
            )}
            <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-[var(--ink-soft)]">
              {description}
            </p>
          </header>

          <div className="mt-8 space-y-5">
            {page.sections.length === 0 && (
              <section
                className="rounded-2xl border border-[var(--line)] p-6 text-[13.5px] leading-relaxed text-[var(--ink-soft)]"
                style={{ background: "var(--panel-solid, var(--panel))" }}
              >
                <p>
                  {lang === "ne"
                    ? "यस पृष्ठमा eKagajSetu का सेवा, नीति र सम्पर्क विवरण उपलब्ध छन्। सेवा सूची हेर्न तलका लिङ्कहरू प्रयोग गर्नुहोस्।"
                    : "This page covers eKagajSetu's services, policies and contact details. Use the links below to explore the service catalogue or contact support."}
                </p>
              </section>
            )}
            {page.sections.map((section) => {
              const data = (section.data ?? {}) as RawSectionData;
              const postTitle = asBiText(data.title);
              const postCat = asBiText(data.cat);
              const postExcerpt = asBiText(data.excerpt);
              const postDate = asBiText(data.date);
              const faqQ = asBiText(data.q);
              const faqA = asBiText(data.a);
              const body = section.body ?? asBiText(data.body);
              const sectionTitle = section.title ?? postTitle ?? faqQ ?? null;
              const altLang = lang === "ne" ? "en" : "ne";

              if (postTitle && postExcerpt) {
                const altExcerpt = secondary(postExcerpt, lang);
                return (
                  <section
                    key={section.id}
                    className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                    style={{ background: "var(--panel-solid, var(--panel))" }}
                  >
                    {postCat && (
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-fg)]">
                        {pick(postCat, lang)}
                      </p>
                    )}
                    <h2 className="mt-1.5 font-display text-[18px] font-extrabold">
                      {hidePublicPhone(pick(postTitle, lang))}
                    </h2>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-soft)]">
                      {hidePublicPhone(pick(postExcerpt, lang))}
                    </p>
                    {altExcerpt && (
                      <p className="mt-2 text-[12px] leading-relaxed text-[var(--ks-muted)]" lang={altLang}>
                        {hidePublicPhone(altExcerpt)}
                      </p>
                    )}
                    {((typeof data.read === "string" && data.read) || postDate) && (
                      <p className="mt-2 text-[11.5px] text-[var(--ks-muted)]">
                        {postDate ? pick(postDate, lang) : ""}
                        {postDate && typeof data.read === "string" && data.read ? " · " : ""}
                        {typeof data.read === "string" ? data.read : ""}
                      </p>
                    )}
                  </section>
                );
              }

              if (faqQ && faqA) {
                const altAnswer = secondary(faqA, lang);
                return (
                  <section
                    key={section.id}
                    className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                    style={{ background: "var(--panel-solid, var(--panel))" }}
                  >
                    <h2 className="font-display text-[16px] font-extrabold">
                      {hidePublicPhone(pick(faqQ, lang))}
                    </h2>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-soft)]">
                      {hidePublicPhone(pick(faqA, lang))}
                    </p>
                    {altAnswer && (
                      <p className="mt-2 text-[12px] leading-relaxed text-[var(--ks-muted)]" lang={altLang}>
                        {hidePublicPhone(altAnswer)}
                      </p>
                    )}
                  </section>
                );
              }

              const altBody = secondary(body, lang);
              return (
                <section
                  key={section.id}
                  className="rounded-2xl border border-[var(--line)] p-5 sm:p-6"
                  style={{ background: "var(--panel-solid, var(--panel))" }}
                >
                  {sectionTitle && (
                    <h2 className="font-display text-[18px] font-extrabold">
                      {hidePublicPhone(pick(sectionTitle, lang))}
                    </h2>
                  )}
                  {body && (
                    <div className="mt-3 space-y-3 text-[13.5px] leading-relaxed text-[var(--ink-soft)]">
                      {splitParagraphs(pick(body, lang)).map((p, i) => (
                        <p key={i}>{hidePublicPhone(p)}</p>
                      ))}
                    </div>
                  )}
                  {altBody && (
                    <div
                      className="mt-3 space-y-2 border-t border-[var(--line)] pt-3 text-[12px] leading-relaxed text-[var(--ks-muted)]"
                      lang={altLang}
                    >
                      {splitParagraphs(altBody).map((p, i) => (
                        <p key={i}>{hidePublicPhone(p)}</p>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <section
            className="mt-8 rounded-2xl border border-[var(--line)] p-5"
            style={{ background: "var(--panel-solid, var(--panel))" }}
          >
            <h2 className="font-display text-[15px] font-extrabold">{labels.related}</h2>
            <div className="mt-2.5 flex flex-wrap gap-2 text-[12.5px] font-semibold">
              {[
                ["company-registration", "Company Registration"],
                ["address-change", "Address Change"],
                ["capital-change", "Share Capital Increase"],
                ["pan-vat", "PAN / VAT Registration"],
                ["tax-return", "Tax Return Pack"],
                ["prati-lipi", "Certified Copy"],
              ].map(([slug, label]) => (
                <a
                  key={slug}
                  className="rounded-lg border border-[var(--line)] px-3 py-1.5 hover:text-[var(--brand-fg)]"
                  href={`/service/${slug}`}
                >
                  {label}
                </a>
              ))}
            </div>
            <a className="mt-3 inline-block text-[12.5px] font-bold text-[var(--brand-fg)]" href="/#services">
              {labels.services} →
            </a>
          </section>
        </article>
      </main>
    </SeoShell>
  );
}

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
