"use client";
/* ══════════════════════════════════════════════════════════════
   PAGE VIEW — renders any admin-created CMS page (#/page/:slug).
   Published pages are public; drafts/archived pages render only
   for admins via ?preview=1 (the API enforces this too).
   ══════════════════════════════════════════════════════════════ */
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { useCmsPage } from "@/lib/api/hooks";
import { Badge, Btn, Card, Icon, Reveal, SectionHead, Skeleton } from "@/arena/components/ui";
import { Footer, Navbar, Page } from "@/arena/components/chrome";

interface GenericSection {
  title: { en: string; ne: string } | null;
  body: { en: string; ne: string } | null;
}

export default function PageView() {
  const { route, navigate, p, lang, toast } = useApp();
  const slug = route.parts[1] ?? "";
  const preview = route.query.get("preview") === "1";
  const page = useCmsPage(slug || null, preview);

  if (page.isError) {
    return (
      <Page id="page">
        <Navbar />
        <main className="relative z-10 flex min-h-[70vh] items-center justify-center px-4 pt-24">
          <Card className="w-full max-w-md p-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson-fg)]">
              <Icon n="warn" className="h-6 w-6" />
            </span>
            <h1 className="mt-4 font-display text-[20px] font-extrabold text-[var(--ink)]">{p("पृष्ठ भेटिएन", "Page not found")}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--ks-muted)]">
              {p(`'${slug}' पृष्ठ अझै सिर्जना गरिएको छैन वा प्रकाशित छैन।`, `The page '${slug}' has not been created yet, or it is not published.`)}
            </p>
            <Btn className="mt-5" onClick={() => navigate("/")}>{p("गृहपृष्ठ फर्कनुहोस्", "Back to home")}</Btn>
          </Card>
        </main>
        <Footer />
      </Page>
    );
  }

  const data = page.data;
  const title = data ? (lang === "ne" ? data.page.title.ne : data.page.title.en) : "";
  const isDraft = data?.page.status === "draft";

  return (
    <Page id="page">
      <Navbar />
      <main className="relative z-10 pt-28 sm:pt-32">
        <div className="mx-auto w-[min(960px,calc(100%-2rem))] pb-16">
          {page.isPending ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-2/3 rounded-xl" />
              <Skeleton className="h-4 w-1/2 rounded" />
              <Skeleton className="h-40 w-full rounded-2xl" />
            </div>
          ) : data ? (
            <>
              <Reveal>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => navigate("/")} className="text-[12px] text-[var(--ks-muted)] transition-colors hover:text-[var(--brand-fg)]">{p("गृहपृष्ठ", "Home")}</button>
                  <Icon n="chevron" className="h-3 w-3 -rotate-90 text-[var(--ks-muted)]" />
                  <span className="text-[12px] font-semibold text-[var(--ink)]">{title}</span>
                  {isDraft && preview && (
                    <Badge tone="warn">{p("मस्यौदा पूर्वावलोकन", "Draft preview")}</Badge>
                  )}
                </div>
              </Reveal>
              <Reveal d={60}>
                <SectionHead eyebrow={p("कागज सेतु", "eKagajSetu")} title={title} />
              </Reveal>
              <div className="mt-8 space-y-5">
                {data.sections.length === 0 && (
                  <Card className="p-8 text-center text-[13px] text-[var(--ks-muted)]">
                    {p("यो पृष्ठ खाली छ — प्रशासन प्यानलबाट खण्ड थप्नुहोस्।", "This page is empty — add sections from the admin panel.")}
                  </Card>
                )}
                {data.sections.map((s, i) => {
                  const body = (s.data ?? {}) as GenericSection;
                  const sectionTitle = s.title ?? (body as { title?: { en: string; ne: string } }).title ?? null;
                  const sectionBody = s.body ?? (body as { body?: { en: string; ne: string } }).body ?? null;
                  return (
                    <Reveal key={s.id} d={i * 70}>
                      <Card className="p-6 sm:p-8">
                        {sectionTitle && (
                          <h2 className="font-display text-[19px] font-extrabold text-[var(--ink)]">
                            {lang === "ne" ? sectionTitle.ne : sectionTitle.en}
                          </h2>
                        )}
                        {sectionBody ? (
                          <div className="mt-4 space-y-3 text-[14px] leading-relaxed text-[var(--ink-soft)]">
                            {(lang === "ne" ? sectionBody.ne : sectionBody.en).split(/\n{2,}|\n/).filter(Boolean).map((para, j) => (
                              <p key={j}>{para}</p>
                            ))}
                            <p className="text-[12px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? sectionBody.en : sectionBody.ne}</p>
                          </div>
                        ) : !sectionTitle ? (
                          <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--line)] bg-[var(--field)] p-4 font-mono text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                            {JSON.stringify(s.data, null, 2)}
                          </pre>
                        ) : null}
                      </Card>
                    </Reveal>
                  );
                })}
              </div>
              {isDraft && (
                <p className="mt-6 text-center text-[11.5px] text-[var(--ks-muted)]">
                  {p("यो मस्यौदा केवल प्रशासकले देख्न सक्नुहुन्छ।", "This draft is visible to administrators only.")}
                </p>
              )}
            </>
          ) : null}
        </div>
      </main>
      <Footer />
    </Page>
  );
}
