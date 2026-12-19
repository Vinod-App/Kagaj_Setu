"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN / CMS — Phase 3 content management (database-backed)

   Blocks: Hero · Banner · Pages · FAQs · Blog · Citizen charter ·
   How-it-works guides · Testimonials · Media library (R2) ·
   Navigation · Footer & legal · SEO metadata · Contact inbox.

   Every mutation goes through /api/v1 (admin session + CSRF) and
   invalidates the React Query cache so the public portal picks up
   changes immediately. Nepali and English are edited independently.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import type { Bi } from "@/arena/lib/data";
import { bi } from "@/arena/lib/data";
import {
  Badge, Btn, Card, Icon, Modal, Reveal, Table, Tabs, inputCls, Field,
} from "@/arena/components/ui";
import {
  useAdminPages, useAdminPageSections, useAdminMedia, useAdminTestimonials,
  useAdminNav, useAdminSettings, useAdminContactMessages, useAdminSubscribers,
  useCreatePage, useUpdatePage, useDeletePage,
  useUpsertSection, useDeleteSection,
  useUploadMedia, useDeleteMedia, useUpdateMedia,
  useCreateTestimonial, useUpdateTestimonial, useDeleteTestimonial,
  useCreateNavItem, useUpdateNavItem, useDeleteNavItem,
  useUpdateSettings, useUpdateContactMessage,
  mediaSrc, type AdminPage, type MediaItem, type ContactMessage,
} from "@/lib/api/admin-hooks";
import type { CmsSection, HeroContent, HowStep } from "@/lib/api/hooks";

/* ── shared bits ────────────────────────────────────────────── */

export const CMS_BLOCKS = [
  { id: "hero", l: ["Hero text", "हिरो पाठ"], icon: "sparkles" },
  { id: "banner", l: ["Banners & announcements", "ब्यानर तथा सूचना"], icon: "info" },
  { id: "pages", l: ["Pages", "पृष्ठहरू"], icon: "file-text" },
  { id: "faq", l: ["FAQs", "बारम्बार प्रश्न"], icon: "file-text" },
  { id: "blog", l: ["Blog posts", "ब्लग लेख"], icon: "notebook" },
  { id: "charter", l: ["Citizen charter", "नागरिक वडापत्र"], icon: "landmark" },
  { id: "guide", l: ["How-it-works & tutorials", "प्रक्रिया निर्देशिका"], icon: "clipboard-check" },
  { id: "testimonials", l: ["Testimonials", "प्रशंसापत्र"], icon: "handshake" },
  { id: "media", l: ["Media library (R2)", "मिडिया पुस्तकालय"], icon: "file-stack" },
  { id: "nav", l: ["Navigation", "नेभिगेसन"], icon: "grid" },
  { id: "footer", l: ["Footer & legal", "फुटर तथा कानुनी"], icon: "scroll" },
  { id: "seo", l: ["SEO metadata", "एसईओ मेटाडाटा"], icon: "search" },
  { id: "contact", l: ["Contact inbox", "सम्पर्क प्राप्त"], icon: "inbox" },
];

/** Bilingual field: two inputs labelled नेपाली / English. */
function BiField({ label, value, onChange, textarea, hint, required }: {
  label: string;
  value: Bi;
  onChange: (v: Bi) => void;
  textarea?: boolean;
  hint?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint} required={required}>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["ne", "en"] as const).map((k) => (
          <div key={k} className="relative">
            <span className={cn("absolute left-2.5 top-2 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider",
              k === "ne" ? "bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson-fg)]" : "bg-[color-mix(in_srgb,var(--admin)_14%,transparent)] text-[var(--admin-fg)]")}>
              {k === "ne" ? "ने" : "EN"}
            </span>
            {textarea ? (
              <textarea className={cn(inputCls, "min-h-[76px] resize-y pl-14")} value={value[k]}
                onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
            ) : (
              <input className={cn(inputCls, "pl-14")} value={value[k]}
                onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
            )}
          </div>
        ))}
      </div>
    </Field>
  );
}

function SectionCard({ title, sub, children, actions }: { title: string; sub?: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{title}</h2>
          {sub && <p className="mt-0.5 text-[11.5px] text-[var(--ks-muted)]">{sub}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function EmptyRow({ label }: { label: string }) {
  return <p className="rounded-xl border border-dashed border-[var(--line)] px-4 py-8 text-center text-[12.5px] text-[var(--ks-muted)]">{label}</p>;
}

/* ── HERO ───────────────────────────────────────────────────── */

function HeroBlock() {
  const { p, toast } = useApp();
  const [tab, setTab] = useState<"ne" | "en">("ne");
  const sections = useAdminPageSections("home");
  const upsert = useUpsertSection();
  const updatePage = useUpdatePage();

  const heroSection = sections.data?.sections.find((s) => s.section_key === "hero");
  const hero = (heroSection?.data as HeroContent | undefined) ?? null;
  const homeStatus = sections.data?.page.status ?? "published";

  const [draft, setDraft] = useState<HeroContent | null>(null);
  const cur = draft ?? hero ?? {
    eyebrow: bi("", ""), title1: bi("", ""), title2a: bi("", ""), title2b: bi("", ""),
    sub: bi("", ""), sub2: bi("", ""), cta1: bi("", ""), cta2: bi("", "")
  };
  const setCur = (k: keyof HeroContent, v: string) => setDraft({ ...cur, [k]: { ...cur[k], [tab]: v } });

  const save = () => {
    if (!cur.eyebrow.ne && !cur.eyebrow.en) { toast(p("आइब्रो खाली छ।", "Eyebrow is empty."), "warn"); return; }
    upsert.mutate(
      { page: "home", key: "hero", data: cur },
      { onSuccess: () => { setDraft(null); toast(p("हिरो सामग्री सुरक्षित भयो।", "Hero content saved."), "ok"); } }
    );
  };

  return (
    <SectionCard title={p("हिरो खण्ड", "Hero section")}
      sub={p("पोर्टलको मुख्य शीर्षक, उपशीर्षक र सीटीए — दुवै भाषामा स्वतन्त्र रूपमा।", "Portal headline, subline and CTA — Nepali and English independently.")}
      actions={
        <div className="flex items-center gap-2">
          <Badge tone={homeStatus === "published" ? "ok" : "warn"}>
            {homeStatus === "published" ? p("प्रकाशित", "Published") : p("मस्यौदा", "Draft")}
          </Badge>
          <Btn size="sm" variant="outline"
            onClick={() => updatePage.mutate(
              { slug: "home", status: homeStatus === "published" ? "draft" : "published" },
              { onSuccess: () => toast(homeStatus === "published" ? p("होम पेज मस्यौदा बनाइयो — पोर्टलले डिफ़ल्ट पाठ देखाउँछ।", "Home set to draft — portal shows the default copy.") : p("होम पेज पुनः प्रकाशित।", "Home page re-published."), "ok") }
            )}>
            {homeStatus === "published" ? p("अप्रकाशित गर्नुहोस्", "Unpublish") : p("प्रकाशित गर्नुहोस्", "Publish")}
          </Btn>
        </div>
      }>
      <div className="flex items-center justify-between">
        <Tabs size="sm" items={[{ id: "ne", label: "नेपाली" }, { id: "en", label: "English" }]} active={tab} onChange={(v) => setTab(v as "ne" | "en")} />
        <Btn size="sm" variant="primary" icon="check" disabled={upsert.isPending} onClick={save}>
          {upsert.isPending ? p("सुरक्षित गर्दै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
        </Btn>
      </div>
      <div className="mt-5 space-y-4">
        <BiField label={p("आइब्रो", "Eyebrow")} value={cur.eyebrow} onChange={(v) => setDraft({ ...cur, eyebrow: v })} />
        <BiField label={p("मुख्य शीर्षक (पहिलो लाइन)", "Headline (first line)")} value={cur.title1} onChange={(v) => setDraft({ ...cur, title1: v })} textarea />
        <div className="grid gap-4 sm:grid-cols-2">
          <BiField label={p("दोस्रो लाइन — ग्रेडिएन्ट भाग", "Second line — gradient part")} value={cur.title2a} onChange={(v) => setDraft({ ...cur, title2a: v })} />
          <BiField label={p("दोस्रो लाइन — सादा भाग", "Second line — plain part")} value={cur.title2b} onChange={(v) => setDraft({ ...cur, title2b: v })} />
        </div>
        <BiField label={p("मुख्य उपशीर्षक", "Primary subline")} value={cur.sub} onChange={(v) => setDraft({ ...cur, sub: v })} textarea />
        <BiField label={p("द्वितीयक उपशीर्षक", "Secondary subline")} value={cur.sub2} onChange={(v) => setDraft({ ...cur, sub2: v })} textarea />
        <div className="grid gap-4 sm:grid-cols-2">
          <BiField label={p("प्राथमिक सीटीए", "Primary CTA")} value={cur.cta1} onChange={(v) => setDraft({ ...cur, cta1: v })} />
          <BiField label={p("द्वितीयक सीटीए", "Secondary CTA")} value={cur.cta2} onChange={(v) => setDraft({ ...cur, cta2: v })} />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--ks-muted)_6%,transparent)] p-4">
        <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}</p>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-fg)]">{cur.eyebrow.ne || cur.eyebrow.en || "—"}</p>
        <h3 className="mt-2 font-display text-[clamp(1.2rem,3vw,1.8rem)] font-extrabold leading-tight text-[var(--ink)]">
          {cur.title1.ne || cur.title1.en || "—"}
          <span className="mt-1 block"><span className="grad-text">{cur.title2a.ne || cur.title2a.en || ""}</span> {cur.title2b.ne || cur.title2b.en || ""}</span>
        </h3>
        <p className="mt-2 text-[12.5px] text-[var(--ks-muted)]">{cur.sub.ne || cur.sub.en || "—"}</p>
        <Btn size="sm" variant="primary" className="mt-3" iconRight="arrow">{cur.cta1.ne || cur.cta1.en || "—"}</Btn>
      </div>
    </SectionCard>
  );
}

/* ── BANNER ─────────────────────────────────────────────────── */

function BannerBlock() {
  const { p, toast } = useApp();
  const sections = useAdminPageSections("home");
  const upsert = useUpsertSection();
  const del = useDeleteSection();
  const banner = sections.data?.sections.find((s) => s.section_key === "banner");
  const data = (banner?.data as { message: Bi; href: string | null } | undefined) ?? null;
  const [draft, setDraft] = useState<{ message: Bi; href: string | null } | null>(null);
  const cur = draft ?? data ?? { message: bi("", ""), href: null };

  return (
    <SectionCard title={p("ब्यानर तथा सूचना", "Banners & announcements")}
      sub={p("पोर्टलको माथि देखिने साँघुरो सूचना पट्टी। खाली भएमा लुकेको छ।", "Slim announcement strip at the top of the portal. Hidden while empty.")}
      actions={
        <div className="flex gap-2">
          {data && (
            <Btn size="sm" variant="outline" icon="close" disabled={del.isPending}
              onClick={() => del.mutate({ page: "home", key: "banner" }, { onSuccess: () => toast(p("ब्यानर हटाइयो।", "Banner removed."), "ok") })}>
              {p("हटाउनुहोस्", "Remove")}
            </Btn>
          )}
          <Btn size="sm" variant="primary" icon="check" disabled={upsert.isPending}
            onClick={() => upsert.mutate({ page: "home", key: "banner", data: cur },
              { onSuccess: () => { setDraft(null); toast(p("ब्यानर सुरक्षित — पोर्टलमा देखिन्छ।", "Banner saved — visible on the portal."), "ok"); } })}>
            {p("सुरक्षित", "Save")}
          </Btn>
        </div>
      }>
      <div className="space-y-4">
        <BiField label={p("सूचना सन्देश", "Announcement message")} value={cur.message} onChange={(v) => setDraft({ ...cur, message: v })} />
        <Field label={p("लिंक (वैकल्पिक)", "Link (optional)")} hint={p("#सेक्सन वा /पृष्ठ — जस्तै #services वा /page/terms", "#section or /page — e.g. #services or /page/terms")}>
          <input className={inputCls} value={cur.href ?? ""} placeholder="#services"
            onChange={(e) => setDraft({ ...cur, href: e.target.value.trim() || null })} />
        </Field>
      </div>
    </SectionCard>
  );
}

/* ── PAGES ──────────────────────────────────────────────────── */

function PagesBlock() {
  const { p, lang, navigate, toast } = useApp();
  const pages = useAdminPages();
  const create = useCreatePage();
  const update = useUpdatePage();
  const del = useDeletePage();
  const [modal, setModal] = useState<"create" | AdminPage | null>(null);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState<Bi>(bi("", ""));
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDesc, setSeoDesc] = useState("");

  const openCreate = () => { setSlug(""); setTitle(bi("", "")); setSeoTitle(""); setSeoDesc(""); setModal("create"); };
  const openEdit = (pg: AdminPage) => { setSlug(pg.slug); setTitle(pg.title); setSeoTitle(pg.seo_title ?? ""); setSeoDesc(pg.seo_description ?? ""); setModal(pg); };

  const submit = () => {
    if (!slug || !title.ne || !title.en) { toast(p("slug र दुवै शीर्षक आवश्यक।", "Slug and both titles are required."), "warn"); return; }
    if (modal === "create") {
      create.mutate({ slug, title, status: "draft", seo_title: seoTitle || undefined, seo_description: seoDesc || undefined },
        { onSuccess: () => { setModal(null); toast(p("पृष्ठ सिर्जना भयो — खण्ड थप्न सकिन्छ।", "Page created — sections can be added now."), "ok"); } });
    } else if (modal) {
      update.mutate({ slug: modal.slug, title, seo_title: seoTitle || null, seo_description: seoDesc || null },
        { onSuccess: () => { setModal(null); toast(p("पृष्ठ अद्यावधिक भयो।", "Page updated."), "ok"); } });
    }
  };

  const list = pages.data ?? [];
  return (
    <SectionCard title={p("पृष्टहरू", "CMS pages")}
      sub={p("सिर्जना · सम्पादन · प्रकाशन · SEO · पूर्वावलोकन · मेटाइ", "Create · edit · publish · SEO · preview · delete")}
      actions={<Btn size="sm" variant="primary" icon="sparkles" onClick={openCreate}>{p("नयाँ पृष्ठ", "New page")}</Btn>}>
      <Table head={[p("पृष्ठ", "Page"), p("स्थिति", "Status"), p("खण्ड", "Sections"), p("अद्यावधिक", "Updated"), ""]}>
        {list.map((pg) => (
          <tr key={pg.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <td className="px-4 py-3">
              <span className="block text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? pg.title.ne : pg.title.en}</span>
              <span className="block font-mono text-[10px] text-[var(--ks-muted)]">/page/{pg.slug}</span>
            </td>
            <td className="px-4 py-3">
              <Badge tone={pg.status === "published" ? "ok" : pg.status === "draft" ? "warn" : "muted"}>
                {pg.status === "published" ? p("प्रकाशित", "Published") : pg.status === "draft" ? p("मस्यौदा", "Draft") : p("आर्काइभ", "Archived")}
              </Badge>
            </td>
            <td className="px-4 py-3 font-mono text-[11.5px] text-[var(--ks-muted)]">{pg.section_count ?? 0}</td>
            <td className="px-4 py-3 text-[11px] text-[var(--ks-muted)]">{pg.updated_at ? new Date(pg.updated_at).toLocaleDateString() : "—"}</td>
            <td className="px-4 py-3">
              <div className="flex items-center justify-end gap-1.5">
                <Btn size="sm" variant="soft" onClick={() => update.mutate({ slug: pg.slug, status: pg.status === "published" ? "draft" : "published" },
                  { onSuccess: () => toast(pg.status === "published" ? p("अप्रकाशित गरियो।", "Unpublished.") : p("प्रकाशित गरियो।", "Published."), "ok") })}>
                  {pg.status === "published" ? p("अप्रकाशित", "Unpublish") : p("प्रकाशित", "Publish")}
                </Btn>
                <button onClick={() => navigate(`/page/${pg.slug}?preview=1`)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label={p("पूर्वावलोकन", "Preview")}><Icon n="arrow" className="h-3.5 w-3.5" /></button>
                <button onClick={() => openEdit(pg)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label={p("सम्पादन", "Edit")}><Icon n="pen" className="h-3.5 w-3.5" /></button>
                {pg.slug !== "home" && (
                  <button onClick={() => { if (window.confirm(p(`'${pg.slug}' मेटाउने?`, `Delete '${pg.slug}'?`))) del.mutate(pg.slug, { onSuccess: () => toast(p("पृष्ठ मेटाइयो।", "Page deleted."), "ok") }); }}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label={p("मेटाउनुहोस्", "Delete")}><Icon n="close" className="h-3.5 w-3.5" /></button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>

      <Modal open={modal !== null} onClose={() => setModal(null)} wide
        title={modal === "create" ? p("नयाँ पृष्ठ सिर्जना", "Create a new page") : p("पृष्ठ सम्पादन", "Edit page")}
        sub={modal === "create" ? p("slug केबल अंग्रेजी अक्षर, नम्बर र ड्यास।", "Slug: lowercase letters, numbers and dashes only.") : undefined}>
        <div className="space-y-4">
          <Field label="Slug" hint="/page/<slug>">
            <input className={cn(inputCls, "font-mono")} value={slug} disabled={modal !== "create"}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="about" />
          </Field>
          <BiField label={p("शीर्षक", "Title")} value={title} onChange={setTitle} required />
          <Field label={p("एसईओ शीर्षक", "SEO title")} hint={p("६० अक्षरसम्म", "Up to 60 characters")}>
            <input className={inputCls} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} />
          </Field>
          <Field label={p("एसईओ विवरण", "Meta description")} hint={p("१५५ अक्षरसम्म", "Up to 155 characters")}>
            <textarea className={cn(inputCls, "min-h-[70px]")} value={seoDesc} onChange={(e) => setSeoDesc(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Btn variant="outline" onClick={() => setModal(null)}>{p("रद्द", "Cancel")}</Btn>
            <Btn variant="primary" icon="check" disabled={create.isPending || update.isPending} onClick={submit}>{p("सुरक्षित", "Save")}</Btn>
          </div>
        </div>
      </Modal>
    </SectionCard>
  );
}

/* ── SECTION LIST EDITOR (FAQ · Blog · Charter) ─────────────── */

type SectionKind = "faq" | "blog" | "charter";
const SECTION_PAGES: Record<SectionKind, { slug: string; title: [string, string] }> = {
  faq: { slug: "faq", title: ["FAQs", "बारम्बार सोधिने प्रश्न"] },
  blog: { slug: "blog", title: ["Blog posts", "ब्लग लेख"] },
  charter: { slug: "citizen-charter", title: ["Citizen charter", "नागरिक वडापत्र"] },
};

function SectionListBlock({ kind }: { kind: SectionKind }) {
  const { p, lang, toast } = useApp();
  const cfg = SECTION_PAGES[kind];
  const sections = useAdminPageSections(cfg.slug);
  const upsert = useUpsertSection();
  const patchSection = useUpsertSection();
  const del = useDeleteSection();
  const [editing, setEditing] = useState<{ key: string | null; data: Record<string, unknown> } | null>(null);

  const list = (sections.data?.sections ?? []).slice().sort((a, b) => a.sort_order - b.sort_order);

  const blankData = (): Record<string, unknown> => {
    if (kind === "faq") return { q: bi("", ""), a: bi("", "") };
    if (kind === "blog") return { cat: bi("", ""), title: bi("", ""), excerpt: bi("", ""), read: "5 min", date: bi("", ""), tone: "brand" };
    return { s: bi("", ""), t: bi("", ""), f: "Rs —" };
  };

  const openNew = () => setEditing({ key: null, data: blankData() });
  const openEdit = (s: CmsSection) => setEditing({ key: s.section_key, data: (s.data ?? {}) as Record<string, unknown> });

  const save = () => {
    if (!editing) return;
    const key = editing.key ?? `${kind}-${Date.now().toString(36)}`;
    const sortOrder = editing.key ? list.find((s) => s.section_key === editing.key)?.sort_order ?? list.length : list.length;
    upsert.mutate(
      { page: cfg.slug, key, data: editing.data, sort_order: sortOrder },
      { onSuccess: () => { setEditing(null); toast(p("सुरक्षित भयो — पोर्टलमा तुरुन्तै देखिन्छ।", "Saved — visible on the portal immediately."), "ok"); } }
    );
  };

  const setBi = (field: string, v: Bi) => setEditing((e) => (e ? { ...e, data: { ...e.data, [field]: v } } : e));
  const biVal = (field: string): Bi => (editing?.data[field] as Bi | undefined) ?? bi("", "");

  return (
    <SectionCard title={p(cfg.title[1], cfg.title[0])}
      sub={`${list.length} ${p("प्रविष्टि", "entries")} · ${p("पोर्टलमा सिधै प्रकाशित", "published straight to the portal")}`}
      actions={<Btn size="sm" variant="primary" icon="sparkles" onClick={openNew}>{p("नयाँ प्रविष्टि", "Add entry")}</Btn>}>
      {list.length === 0 && <EmptyRow label={p("कुनै प्रविष्टि छैन।", "No entries yet.")} />}
      <div className="space-y-2.5">
        {list.map((s) => {
          const d = (s.data ?? {}) as Record<string, unknown>;
          const asBi = (v: unknown): Bi => (typeof v === "object" && v !== null && "ne" in (v as Bi) ? (v as Bi) : bi(String(v ?? ""), String(v ?? "")));
          const primary = kind === "faq" ? asBi(d.q) : kind === "blog" ? asBi(d.title) : asBi(d.s);
          const secondary = kind === "faq" ? asBi(d.a) : kind === "blog" ? asBi(d.excerpt) : asBi(d.t);
          return (
            <div key={s.id} className={cn("rounded-xl border bg-[var(--panel)] p-4", s.is_active ? "border-[var(--line)]" : "border-dashed border-[var(--line)] opacity-60")}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block truncate font-display text-[12.5px] font-bold text-[var(--ink)]">{lang === "ne" ? primary.ne : primary.en}</span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-[var(--ks-muted)]">{lang === "ne" ? primary.en : primary.ne}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button onClick={() => patchSection.mutate({ page: cfg.slug, key: s.section_key, is_active: !s.is_active, sort_order: s.sort_order })}
                    className={cn("relative h-5 w-9 rounded-full transition-colors", s.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                    <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: s.is_active ? 18 : 2 }} />
                  </button>
                  <button onClick={() => openEdit(s)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                  <button onClick={() => { if (window.confirm(p("यो प्रविष्टि मेटाउने?", "Delete this entry?"))) del.mutate({ page: cfg.slug, key: s.section_key }); }}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? secondary.ne : secondary.en}</p>
            </div>
          );
        })}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} wide
        title={editing?.key ? p("प्रविष्टि सम्पादन", "Edit entry") : p("नयाँ प्रविष्टि", "New entry")}
        sub={p("दुवै भाषा छुट्टाछुट्टै सम्पादन गर्नुहोस्।", "Nepali and English are edited independently.")}>
        {editing && (
          <div className="space-y-4">
            {kind === "faq" && (
              <>
                <BiField label={p("प्रश्न", "Question")} value={biVal("q")} onChange={(v) => setBi("q", v)} required />
                <BiField label={p("उत्तर", "Answer")} value={biVal("a")} onChange={(v) => setBi("a", v)} textarea required />
              </>
            )}
            {kind === "blog" && (
              <>
                <BiField label={p("कोटि", "Category")} value={biVal("cat")} onChange={(v) => setBi("cat", v)} required />
                <BiField label={p("शीर्षक", "Title")} value={biVal("title")} onChange={(v) => setBi("title", v)} required />
                <BiField label={p("सारांश", "Excerpt")} value={biVal("excerpt")} onChange={(v) => setBi("excerpt", v)} textarea required />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={p("पढाइ समय", "Read time")}>
                    <input className={inputCls} value={String(editing.data.read ?? "")} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, read: e.target.value } })} placeholder="7 min" />
                  </Field>
                  <Field label={p("मिति", "Date")}>
                    <input className={inputCls} value={biVal("date").en} onChange={(e) => setBi("date", bi(e.target.value, biVal("date").ne))} placeholder="Dec 2025" />
                  </Field>
                  <Field label={p("रङ", "Tone")}>
                    <select className={inputCls} value={String(editing.data.tone ?? "brand")} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, tone: e.target.value } })}>
                      <option value="brand">brand</option><option value="warn">warn</option><option value="crimson">crimson</option>
                    </select>
                  </Field>
                </div>
              </>
            )}
            {kind === "charter" && (
              <>
                <BiField label={p("सेवा", "Service")} value={biVal("s")} onChange={(v) => setBi("s", v)} required />
                <BiField label={p("समय", "Time")} value={biVal("t")} onChange={(v) => setBi("t", v)} required />
                <Field label={p("दस्तुर", "Fee")}>
                  <input className={inputCls} value={typeof editing.data.f === "string" ? editing.data.f : biVal("f").en}
                    onChange={(e) => setEditing({ ...editing, data: { ...editing.data, f: e.target.value } })} placeholder="Rs 100 / पुँजी अनुसार" />
                </Field>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setEditing(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" icon="check" disabled={upsert.isPending} onClick={save}>{p("सुरक्षित", "Save")}</Btn>
            </div>
          </div>
        )}
      </Modal>
    </SectionCard>
  );
}

/* ── HOW-IT-WORKS / TUTORIALS ───────────────────────────────── */

function GuideBlock() {
  const { p, toast } = useApp();
  const sections = useAdminPageSections("home");
  const upsert = useUpsertSection();
  const howSection = sections.data?.sections.find((s) => s.section_key === "how");
  const parsed = (howSection?.data as { steps?: HowStep[] } | undefined)?.steps ?? [];
  const [steps, setSteps] = useState<HowStep[] | null>(null);
  const cur = steps ?? parsed;
  const dirty = steps !== null;

  const setStep = (i: number, patch: Partial<HowStep>) => setSteps(cur.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <SectionCard title={p("प्रक्रिया निर्देशिका चरणहरू", "How-it-works steps")}
      sub={p("पोर्टलको 'How it works' खण्डका चार चरण — आइकन, शीर्षक र विवरण।", "The four steps of the portal's How-it-works section.")}
      actions={
        <Btn size="sm" variant="primary" icon="check" disabled={upsert.isPending || !dirty}
          onClick={() => upsert.mutate({ page: "home", key: "how", data: { steps: cur } },
            { onSuccess: () => { setSteps(null); toast(p("चरणहरू सुरक्षित।", "Steps saved."), "ok"); } })}>
          {p("सुरक्षित", "Save")}
        </Btn>
      }>
      <div className="space-y-3">
        {cur.map((s, i) => (
          <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg grad-fill font-mono text-[10.5px] font-bold text-white">{s.n}</span>
              <Field label="">
                <select className={cn(inputCls, "w-40")} value={s.icon} onChange={(e) => setStep(i, { icon: e.target.value })}>
                  {["grid", "pen", "file-text", "arrow", "search", "users", "wallet", "timer", "badge", "handshake", "clipboard-check"].map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                </select>
              </Field>
              <div className="ml-auto font-mono text-[10px] text-[var(--ks-muted)]">step {i + 1}</div>
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <BiField label={p("शीर्षक", "Title")} value={s.t} onChange={(v) => setStep(i, { t: v })} />
              <BiField label={p("विवरण", "Description")} value={s.d} onChange={(v) => setStep(i, { d: v })} textarea />
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/* ── TESTIMONIALS ───────────────────────────────────────────── */

function TestimonialsBlock() {
  const { p, toast } = useApp();
  const list = useAdminTestimonials();
  const create = useCreateTestimonial();
  const update = useUpdateTestimonial();
  const del = useDeleteTestimonial();
  const [editing, setEditing] = useState<{ id: string | null; quote: Bi; name: string; role: Bi; rating: number } | null>(null);

  const rows = list.data ?? [];
  return (
    <SectionCard title={p("प्रशंसापत्र", "Testimonials")}
      sub={p("पोर्टलको 'Trusted across Nepal' खण्ड।", "The portal's testimonial section.")}
      actions={
        <Btn size="sm" variant="primary" icon="sparkles"
          onClick={() => setEditing({ id: null, quote: bi("", ""), name: "", role: bi("", ""), rating: 5 })}>
          {p("नयाँ", "Add")}
        </Btn>
      }>
      {rows.length === 0 && <EmptyRow label={p("कुनै प्रशंसापत्र छैन।", "No testimonials yet.")} />}
      <div className="space-y-2.5">
        {rows.map((ts) => (
          <div key={ts.id} className={cn("rounded-xl border bg-[var(--panel)] p-4", ts.is_active ? "border-[var(--line)]" : "border-dashed border-[var(--line)] opacity-60")}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-display text-[12.5px] font-bold text-[var(--ink)]">{ts.name} · {"★".repeat(ts.rating)}</p>
                <p className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--ks-muted)]">{ts.quote.en}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button onClick={() => update.mutate({ id: ts.id, is_active: !ts.is_active })}
                  className={cn("relative h-5 w-9 rounded-full transition-colors", ts.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                  <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: ts.is_active ? 18 : 2 }} />
                </button>
                <button onClick={() => setEditing({ id: ts.id, quote: ts.quote, name: ts.name, role: ts.role ?? bi("", ""), rating: ts.rating })}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                <button onClick={() => { if (window.confirm(p("मेटाउने?", "Delete?"))) del.mutate(ts.id); }}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} wide
        title={editing?.id ? p("सम्पादन", "Edit testimonial") : p("नयाँ प्रशंसापत्र", "New testimonial")}>
        {editing && (
          <div className="space-y-4">
            <BiField label={p("भनाइ", "Quote")} value={editing.quote} onChange={(v) => setEditing({ ...editing, quote: v })} textarea required />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={p("नाम", "Name")}>
                <input className={inputCls} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </Field>
              <Field label={p("रेटिङ", "Rating")}>
                <select className={inputCls} value={editing.rating} onChange={(e) => setEditing({ ...editing, rating: Number(e.target.value) })}>
                  {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{"★".repeat(r)}</option>)}
                </select>
              </Field>
            </div>
            <BiField label={p("भूमिका", "Role")} value={editing.role} onChange={(v) => setEditing({ ...editing, role: v })} />
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setEditing(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" icon="check" disabled={create.isPending || update.isPending}
                onClick={() => {
                  const payload = { quote: editing.quote, name: editing.name, role: editing.role, rating: editing.rating };
                  if (editing.id) update.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setEditing(null); toast(p("सुरक्षित।", "Saved."), "ok"); } });
                  else create.mutate(payload, { onSuccess: () => { setEditing(null); toast(p("थपियो।", "Added."), "ok"); } });
                }}>
                {p("सुरक्षित", "Save")}
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </SectionCard>
  );
}

/* ── MEDIA LIBRARY (R2) ─────────────────────────────────────── */

function MediaBlock() {
  const { p, toast } = useApp();
  const media = useAdminMedia();
  const upload = useUploadMedia();
  const del = useDeleteMedia();
  const update = useUpdateMedia();
  const fileRef = useRef<HTMLInputElement>(null);
  const [purpose, setPurpose] = useState("general");

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", purpose);
    upload.mutate(fd, {
      onSuccess: () => toast(p("अपलोड R2 मा सुरक्षित भयो।", "Uploaded and stored in R2."), "ok"),
      onError: (err) => toast(err.message, "warn"),
    });
  };

  const rows = media.data ?? [];
  return (
    <SectionCard title={p("मिडिया पुस्तकालय (R2)", "Media library (R2)")}
      sub={p("ब्यानर, हिरो र OG तस्बिरहरू। अपलोड Cloudflare R2 (स्थानीय विकासमा filesystem adapter) मा भण्डारण हुन्छ।", "Banners, hero and OG images. Uploads are stored in Cloudflare R2 (filesystem adapter in local dev).")}
      actions={
        <div className="flex items-center gap-2">
          <select className={cn(inputCls, "w-36")} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            {["general", "banner", "hero", "og", "blog"].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden"
            onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <Btn size="sm" variant="primary" icon="file-stack" disabled={upload.isPending}
            onClick={() => fileRef.current?.click()}>
            {upload.isPending ? p("अपलोड गर्दै…", "Uploading…") : p("तस्बिर अपलोड", "Upload image")}
          </Btn>
        </div>
      }>
      {rows.length === 0 && <EmptyRow label={p("कुनै मिडिया छैन — पहिलो तस्बिर अपलोड गर्नुहोस्।", "No media yet — upload the first image.")} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((m: MediaItem) => (
          <div key={m.id} className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]">
            <div className="relative h-28 bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)]">
              <img src={mediaSrc(m.url)} alt={m.alt_text ?? m.file_name} className="h-full w-full object-contain" />
              <span className="absolute right-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">{m.purpose}</span>
            </div>
            <div className="p-3">
              <p className="truncate font-mono text-[10.5px] text-[var(--ink-soft)]">{m.file_name}</p>
              <p className="mt-0.5 text-[10px] text-[var(--ks-muted)]">{(m.size_bytes / 1024).toFixed(0)} KB · {m.mime_type.replace("image/", "")}</p>
              <div className="mt-2 flex gap-1.5">
                <button onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}${mediaSrc(m.url)}`); toast(p("URL कपी भयो।", "URL copied."), "ok"); }}
                  className="flex-1 rounded-lg border border-[var(--line)] py-1 text-[10.5px] font-semibold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">{p("URL", "Copy URL")}</button>
                <button onClick={() => { const alt = window.prompt(p("Alt पाठ", "Alt text"), m.alt_text ?? ""); if (alt !== null) update.mutate({ id: m.id, alt_text: alt }); }}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Alt"><Icon n="pen" className="h-3 w-3" /></button>
                <button onClick={() => { if (window.confirm(p("R2 बाट मेटाउने?", "Delete from R2?"))) del.mutate(m.id, { onSuccess: () => toast(p("मेटाइयो।", "Deleted."), "ok") }); }}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3 w-3" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/* ── NAVIGATION ─────────────────────────────────────────────── */

const NAV_LOCATIONS: { id: string; l: [string, string] }[] = [
  { id: "header", l: ["Header menu", "हेडर मेनु"] },
  { id: "footer-company", l: ["Footer · Company", "फुटर · कम्पनी"] },
  { id: "footer-legal", l: ["Footer · Legal", "फुटर · कानुनी"] },
];

function NavBlock() {
  const { p, toast } = useApp();
  const nav = useAdminNav();
  const create = useCreateNavItem();
  const update = useUpdateNavItem();
  const del = useDeleteNavItem();
  const [editing, setEditing] = useState<{ id: string | null; location: string; label: Bi; href: string; sort_order: number } | null>(null);

  const rows = nav.data ?? [];
  const byLocation = (loc: string) => rows.filter((n) => n.location === loc).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <SectionCard title={p("नेभिगेसन व्यवस्थापन", "Navigation management")}
      sub={p("हेडर मेनु र फुटरका लिंक स्तम्भहरू।", "Header menu and footer link columns.")}
      actions={
        <Btn size="sm" variant="primary" icon="sparkles"
          onClick={() => setEditing({ id: null, location: "header", label: bi("", ""), href: "#", sort_order: 99 })}>
          {p("नयाँ लिंक", "Add link")}
        </Btn>
      }>
      <div className="grid gap-4 lg:grid-cols-3">
        {NAV_LOCATIONS.map((loc) => (
          <div key={loc.id} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
            <p className="mb-2.5 font-display text-[11.5px] font-extrabold uppercase tracking-[0.12em] text-[var(--ks-muted)]">{p(loc.l[1], loc.l[0])}</p>
            <ul className="space-y-1.5">
              {byLocation(loc.id).map((n) => (
                <li key={n.id} className={cn("flex items-center gap-2 rounded-lg border px-2.5 py-2", n.is_active ? "border-[var(--line)] bg-[var(--panel-solid)]" : "border-dashed border-[var(--line)] opacity-60")}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold text-[var(--ink)]">{n.label.en}</span>
                    <span className="block truncate font-mono text-[10px] text-[var(--ks-muted)]">{n.href}</span>
                  </span>
                  <button onClick={() => update.mutate({ id: n.id, is_active: !n.is_active })}
                    className={cn("relative h-4.5 w-8 shrink-0 rounded-full transition-colors", n.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} style={{ height: 18, width: 32 }} aria-label="toggle">
                    <span className="absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all" style={{ left: n.is_active ? 16 : 2 }} />
                  </button>
                  <button onClick={() => setEditing({ id: n.id, location: n.location, label: n.label, href: n.href, sort_order: n.sort_order })}
                    className="shrink-0 text-[var(--ks-muted)] transition-colors hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                  <button onClick={() => { if (window.confirm(p("मेटाउने?", "Delete?"))) del.mutate(n.id); }}
                    className="shrink-0 text-[var(--ks-muted)] transition-colors hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
                </li>
              ))}
              {byLocation(loc.id).length === 0 && <li className="px-2 py-3 text-center text-[11px] text-[var(--ks-muted)]">{p("खाली", "Empty")}</li>}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)}
        title={editing?.id ? p("लिंक सम्पादन", "Edit link") : p("नयाँ लिंक", "New link")}>
        {editing && (
          <div className="space-y-4">
            <Field label={p("स्थान", "Location")}>
              <select className={inputCls} value={editing.location} disabled={editing.id !== null}
                onChange={(e) => setEditing({ ...editing, location: e.target.value })}>
                {NAV_LOCATIONS.map((l) => <option key={l.id} value={l.id}>{l.l[0]}</option>)}
              </select>
            </Field>
            <BiField label={p("लेबल", "Label")} value={editing.label} onChange={(v) => setEditing({ ...editing, label: v })} required />
            <Field label="Href" hint={p("#सेक्सन वा /page/slug", "#section or /page/slug")}>
              <input className={cn(inputCls, "font-mono")} value={editing.href} onChange={(e) => setEditing({ ...editing, href: e.target.value })} placeholder="#pricing" />
            </Field>
            <Field label={p("क्रम", "Order")}>
              <input className={inputCls} type="number" min={0} value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setEditing(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" icon="check"
                onClick={() => {
                  const payload = { location: editing.location, label: editing.label, href: editing.href, sort_order: editing.sort_order };
                  if (editing.id) update.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setEditing(null); toast(p("सुरक्षित।", "Saved."), "ok"); } });
                  else create.mutate(payload, { onSuccess: () => { setEditing(null); toast(p("थपियो।", "Added."), "ok"); } });
                }}>
                {p("सुरक्षित", "Save")}
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </SectionCard>
  );
}

/* ── FOOTER & LEGAL (settings) ──────────────────────────────── */

function FooterBlock() {
  const { p, toast } = useApp();
  const settings = useAdminSettings();
  const update = useUpdateSettings();
  const s = settings.data ?? {};
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const cur = {
    footer_about: (draft?.footer_about as Bi) ?? (s.footer_about as Bi) ?? bi("", ""),
    footer_address: (draft?.footer_address as Bi) ?? (s.footer_address as Bi) ?? bi("", ""),
    footer_legal_note: (draft?.footer_legal_note as Bi) ?? (s.footer_legal_note as Bi) ?? bi("", ""),
    support_email: (draft?.support_email as string) ?? s.support_email ?? "",
    support_phone: (draft?.support_phone as string) ?? s.support_phone ?? "",
  };
  const set = (k: string, v: unknown) => setDraft({ ...draft, ...cur, [k]: v });

  return (
    <SectionCard title={p("फुटर तथा कानुनी", "Footer & legal")}
      sub={p("फुटरको परिचय, ठेगाना, कानुनी नोट र सम्पर्क विवरण।", "Footer about text, address, legal note and contact details.")}
      actions={
        <Btn size="sm" variant="primary" icon="check" disabled={update.isPending}
          onClick={() => update.mutate(cur as never, { onSuccess: () => { setDraft(null); toast(p("फुटर सेटिङ सुरक्षित।", "Footer settings saved."), "ok"); } })}>
          {p("सुरक्षित", "Save")}
        </Btn>
      }>
      <div className="space-y-4">
        <BiField label={p("फुटर परिचय", "Footer about")} value={cur.footer_about} onChange={(v) => set("footer_about", v)} textarea />
        <div className="grid gap-4 sm:grid-cols-2">
          <BiField label={p("ठेगाना", "Address")} value={cur.footer_address} onChange={(v) => set("footer_address", v)} />
          <BiField label={p("कानुनी नोट", "Legal note")} value={cur.footer_legal_note} onChange={(v) => set("footer_legal_note", v)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("समर्थन इमेल", "Support email")}>
            <input className={inputCls} value={cur.support_email} onChange={(e) => set("support_email", e.target.value)} />
          </Field>
          <Field label={p("समर्थन फोन", "Support phone")}>
            <input className={inputCls} value={cur.support_phone} onChange={(e) => set("support_phone", e.target.value)} />
          </Field>
        </div>
      </div>
    </SectionCard>
  );
}

/* ── SEO ────────────────────────────────────────────────────── */

function SeoBlock() {
  const { p, toast } = useApp();
  const pages = useAdminPages();
  const update = useUpdatePage();
  const home = (pages.data ?? []).find((pg) => pg.slug === "home");
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const cur = {
    seo_title: draft?.seo_title ?? home?.seo_title ?? "",
    seo_description: draft?.seo_description ?? home?.seo_description ?? "",
    og_image: draft?.og_image ?? home?.og_image ?? "",
    canonical_url: draft?.canonical_url ?? home?.canonical_url ?? "",
    schema_type: draft?.schema_type ?? home?.schema_type ?? "GovernmentService",
  };

  return (
    <SectionCard title={p("एसईओ मेटाडाटा — गृहपृष्ठ", "SEO metadata — home page")}
      sub={p("टाइटल ट्याग, मेटा विवरण, OG तस्बिर, क्यानोनिकल र स्किमा प्रकार। अन्य पृष्ठका एसईओ 'Pages' ब्लकबाट।", "Title tag, meta description, OG image, canonical and schema type. Other pages' SEO is edited in the Pages block.")}
      actions={
        <Btn size="sm" variant="primary" icon="check" disabled={update.isPending || !home}
          onClick={() => update.mutate({
            slug: "home",
            seo_title: cur.seo_title || null,
            seo_description: cur.seo_description || null,
            og_image: cur.og_image || null,
            canonical_url: cur.canonical_url || null,
            schema_type: cur.schema_type || null,
          }, { onSuccess: () => { setDraft(null); toast(p("एसईओ सुरक्षित।", "SEO saved."), "ok"); } })}>
          {p("सुरक्षित", "Save")}
        </Btn>
      }>
      <div className="space-y-4">
        <Field label="Title tag" hint={p("६० अक्षरसम्म", "Up to 60 characters")}>
          <input className={inputCls} value={cur.seo_title} onChange={(e) => setDraft({ ...cur, seo_title: e.target.value })} />
        </Field>
        <Field label="Meta description" hint={p("१५५ अक्षरसम्म", "Up to 155 characters")}>
          <textarea className={cn(inputCls, "min-h-[70px]")} value={cur.seo_description} onChange={(e) => setDraft({ ...cur, seo_description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="OG image" hint={p("मिडिया पुस्तकालयबाट URL कपी गर्नुहोस्", "Copy a URL from the media library")}>
            <input className={cn(inputCls, "font-mono")} value={cur.og_image} onChange={(e) => setDraft({ ...cur, og_image: e.target.value })} placeholder="/api/v1/cms/media/<id>/raw" />
          </Field>
          <Field label="Canonical URL">
            <input className={cn(inputCls, "font-mono")} value={cur.canonical_url} onChange={(e) => setDraft({ ...cur, canonical_url: e.target.value })} placeholder="https://ekagajsetu.np/" />
          </Field>
        </div>
        <Field label="Schema.org type">
          <select className={inputCls} value={cur.schema_type} onChange={(e) => setDraft({ ...cur, schema_type: e.target.value })}>
            {["GovernmentService", "LegalService", "SoftwareApplication"].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </Field>
      </div>
    </SectionCard>
  );
}

/* ── CONTACT INBOX ──────────────────────────────────────────── */

function ContactInboxBlock() {
  const { p } = useApp();
  const messages = useAdminContactMessages();
  const subscribers = useAdminSubscribers();
  const update = useUpdateContactMessage();
  const [openMsg, setOpenMsg] = useState<ContactMessage | null>(null);
  const rows = messages.data ?? [];

  return (
    <SectionCard title={p("सम्पर्क सन्देश", "Contact inbox")}
      sub={`${rows.length} ${p("सन्देश", "messages")} · ${subscribers.data?.length ?? 0} ${p("न्यूजलेटर सदस्य", "newsletter subscribers")}`}>
      {rows.length === 0 && <EmptyRow label={p("कुनै सन्देश छैन।", "No messages yet.")} />}
      {rows.length > 0 && (
        <Table head={[p("मिति", "Date"), p("पठाउने", "From"), p("विषय", "Subject"), p("स्थिति", "Status"), ""]}>
          {rows.map((m) => (
            <tr key={m.id} className={cn("cursor-pointer border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]", m.status === "new" && "font-semibold")}
              onClick={() => setOpenMsg(m)}>
              <td className="px-4 py-3 text-[11px] text-[var(--ks-muted)]">{new Date(m.created_at).toLocaleString()}</td>
              <td className="px-4 py-3">
                <span className="block text-[12px] text-[var(--ink)]">{m.name}</span>
                <span className="block font-mono text-[10px] text-[var(--ks-muted)]">{m.email}</span>
              </td>
              <td className="px-4 py-3 text-[12px] text-[var(--ink-soft)]">{m.subject}</td>
              <td className="px-4 py-3">
                <Badge tone={m.status === "new" ? "risk" : m.status === "read" ? "warn" : "ok"}>{m.status}</Badge>
              </td>
              <td className="px-4 py-3 text-right">
                {m.status !== "resolved" && (
                  <span onClick={(e) => e.stopPropagation()}>
                    <Btn size="sm" variant="soft" onClick={() => update.mutate({ id: m.id, status: m.status === "new" ? "read" : "resolved" })}>
                      {m.status === "new" ? p("पढियो", "Mark read") : p("समाधान", "Resolve")}
                    </Btn>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={openMsg !== null} onClose={() => setOpenMsg(null)} wide
        title={openMsg?.subject ?? ""} sub={openMsg ? `${openMsg.name} · ${openMsg.email}${openMsg.phone ? ` · ${openMsg.phone}` : ""}` : undefined}>
        {openMsg && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 text-[13px] leading-relaxed text-[var(--ink-soft)]">
              {openMsg.message}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Btn variant="outline" onClick={() => { update.mutate({ id: openMsg.id, status: "read" }); setOpenMsg(null); }}>{p("पढियो", "Mark read")}</Btn>
              <Btn variant="primary" icon="check" onClick={() => { update.mutate({ id: openMsg.id, status: "resolved" }); setOpenMsg(null); }}>{p("समाधान भयो", "Resolved")}</Btn>
            </div>
          </div>
        )}
      </Modal>
    </SectionCard>
  );
}

/* ── CmsPage shell ──────────────────────────────────────────── */

export function CmsPage() {
  const { p, lang, navigate } = useApp();
  const [block, setBlock] = useState("hero");

  const body = useMemo(() => {
    switch (block) {
      case "hero": return <HeroBlock />;
      case "banner": return <BannerBlock />;
      case "pages": return <PagesBlock />;
      case "faq": return <SectionListBlock kind="faq" />;
      case "blog": return <SectionListBlock kind="blog" />;
      case "charter": return <SectionListBlock kind="charter" />;
      case "guide": return <GuideBlock />;
      case "testimonials": return <TestimonialsBlock />;
      case "media": return <MediaBlock />;
      case "nav": return <NavBlock />;
      case "footer": return <FooterBlock />;
      case "seo": return <SeoBlock />;
      case "contact": return <ContactInboxBlock />;
      default: return <HeroBlock />;
    }
  }, [block]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सामग्री व्यवस्थापन", "Content management")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("दुवै भाषाका फिल्ड · प्रकाशन अवस्था · R2 मिडिया · तत्काल प्रभाव", "Bilingual fields · publish state · R2 media · instant effect")}</p>
        </div>
        <Btn size="sm" variant="outline" icon="arrow" onClick={() => navigate("/")}>{p("साइट हेर्नुहोस्", "View site")}</Btn>
      </div>

      <div className="grid gap-5 lg:grid-cols-[.72fr_1.28fr]">
        <Card className="h-fit p-3">
          <ul className="space-y-1">
            {CMS_BLOCKS.map((b) => (
              <li key={b.id}>
                <button onClick={() => setBlock(b.id)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-300",
                    block === b.id ? "text-white shadow-[0_14px_28px_-16px_rgba(245,158,11,.6)]" : "text-[var(--ink-soft)] hover:bg-[var(--panel)]")}
                  style={block === b.id ? { background: "linear-gradient(110deg, var(--admin), #ea580c)" } : undefined}>
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", block === b.id ? "bg-white/20" : "border border-[var(--line)] bg-[var(--panel)] text-[var(--admin-fg)]")}>
                    <Icon n={b.icon} className="h-4 w-4" />
                  </span>
                  <span className="flex-1 truncate font-display text-[12.5px] font-semibold">{lang === "ne" ? b.l[1] : b.l[0]}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Reveal key={block}>
          {body}
        </Reveal>
      </div>
    </div>
  );
}

export default CmsPage;
