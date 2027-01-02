"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN / CATALOG — Phase 3 service, office and category management

   · Services: full Phase-3 detail editor (title, office, category,
     description, purpose, eligibility, required info, attachments,
     process steps, time, price, free/paid, related docs, FAQs,
     active/inactive) — create · edit · publish-toggle · delete.
   · Offices: the government office registry (add / edit / deactivate).
   · Categories: service category registry.
   All operations go through /api/v1 with admin session + CSRF and
   invalidate the public portal caches instantly.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import type { Bi } from "@/arena/lib/data";
import { bi } from "@/arena/lib/data";
import {
  Badge, Btn, Card, Icon, Modal, Reveal, Table, Tabs, inputCls, Field,
} from "@/arena/components/ui";
import {
  useAdminServices, useAdminOffices, useAdminCategories,
  useCreateService, useUpdateService, useDeleteService,
  useCreateOffice, useUpdateOffice, useDeleteOffice,
  useCreateCategory, useUpdateCategory, useDeleteCategory,
  type ServiceWriteInput,
} from "@/lib/api/admin-hooks";
import type { ServiceDetail } from "@/lib/api/hooks";
import { useServiceDetail } from "@/lib/api/hooks";
import { NonProfitAdminPanel, getNpcConfig, saveNpcConfig } from "@/arena/screens/NonProfitCompany";

/* ── bilingual list editor: one "नेपाली | English" per line ──── */

function biLines(list: Bi[] | undefined): string {
  return (list ?? []).map((x) => `${x.ne} | ${x.en}`).join("\n");
}
function parseBiLines(raw: string): Bi[] {
  return raw.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const [ne, en] = line.split("|");
    return bi((en ?? line).trim(), ne.trim());
  });
}

function BiLinesField({ label, value, onChange, hint }: { label: string; value: Bi[] | undefined; onChange: (v: Bi[]) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint ?? "एक लाइनमा: नेपाली | English"}>
      <textarea className={cn(inputCls, "min-h-[92px] resize-y font-mono text-[12px]")} value={biLines(value)}
        onChange={(e) => onChange(parseBiLines(e.target.value))} />
    </Field>
  );
}

function BiField({ label, value, onChange, textarea, required }: { label: string; value: Bi | null; onChange: (v: Bi | null) => void; textarea?: boolean; required?: boolean }) {
  const cur = value ?? bi("", "");
  return (
    <Field label={label}>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["ne", "en"] as const).map((k) => (
          <div key={k} className="relative">
            <span className={cn("absolute left-2.5 top-2 z-10 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider",
              k === "ne" ? "bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson-fg)]" : "bg-[color-mix(in_srgb,var(--admin)_14%,transparent)] text-[var(--admin-fg)]")}>
              {k === "ne" ? "ने" : "EN"}
            </span>
            {textarea ? (
              <textarea className={cn(inputCls, "min-h-[72px] resize-y pl-14")} value={cur[k]}
                onChange={(e) => onChange({ ...cur, [k]: e.target.value })} />
            ) : (
              <input className={cn(inputCls, "pl-14")} value={cur[k]}
                onChange={(e) => onChange({ ...cur, [k]: e.target.value })} />
            )}
          </div>
        ))}
      </div>
    </Field>
  );
}

/* ── SERVICE EDITOR ─────────────────────────────────────────── */

interface ServiceDraft {
  slug: string;
  cat: string;
  office: string;
  icon: string;
  title: Bi;
  desc: Bi;
  purpose: Bi | null;
  eligibility: Bi | null;
  tag: Bi | null;
  free: boolean;
  price: number;
  pricing_type: "free" | "paid" | "subscription_included" | "pay_per_document";
  unlimited_free: boolean;
  mins: number;
  docs: number;
  requirements: Bi[];
  attachments: Bi[];
  steps: Bi[];
  related: string[];
  faq: { q: Bi; a: Bi }[];
  is_active: boolean;
}

/* The admin LIST endpoint (/services) omits purpose / eligibility /
   attachments / related — only the detail endpoint carries them. The
   draft therefore defaults every optional field so a partially loaded
   row can never crash the editor. */
function toDraft(s: ServiceDetail): ServiceDraft {
  return {
    slug: s.slug, cat: s.cat, office: s.office, icon: s.icon,
    title: s.title, desc: s.desc,
    purpose: s.purpose ?? null, eligibility: s.eligibility ?? null, tag: s.tag ?? null,
    free: s.free,
    price: s.price,
    pricing_type: s.pricing_type ?? (s.free ? "free" : "paid"),
    unlimited_free: Boolean(s.unlimited_free),
    mins: s.mins ?? 10, docs: s.docs ?? 0,
    requirements: s.requirements ?? [], attachments: s.attachments ?? [], steps: s.steps ?? [],
    related: s.related ?? [], faq: s.faq ?? [], is_active: s.is_active,
  };
}

function ServiceEditor({ initial, onClose }: { initial: ServiceDraft | null; onClose: () => void }) {
  const { p, toast } = useApp();
  const offices = useAdminOffices();
  const categories = useAdminCategories();
  const create = useCreateService();
  const update = useUpdateService();
  const isNew = initial === null;
  const editingExisting = initial !== null;
  const blank: ServiceDraft = {
    slug: "", cat: "company", office: "OCR / CAMIS", icon: "file-text",
    title: bi("", ""), desc: bi("", ""), purpose: bi("", ""), eligibility: bi("", ""), tag: null,
    free: true, price: 0, pricing_type: "free", unlimited_free: false, mins: 10, docs: 0,
    requirements: [], attachments: [], steps: [], related: [], faq: [], is_active: true,
  };
  const [d, setD] = useState<ServiceDraft>(initial ?? blank);
  const set = <K extends keyof ServiceDraft>(k: K, v: ServiceDraft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const save = () => {
    if (!d.slug || !d.title.ne || !d.title.en || !d.desc.ne || !d.desc.en) {
      toast(p("slug, शीर्षक र विवरण दुवै भाषामा आवश्यक।", "Slug, title and description are required in both languages."), "warn");
      return;
    }
    const payload: ServiceWriteInput = {
      slug: d.slug, cat: d.cat, office: d.office, icon: d.icon,
      title: d.title, desc: d.desc,
      purpose: d.purpose && (d.purpose.ne || d.purpose.en) ? d.purpose : null,
      eligibility: d.eligibility && (d.eligibility.ne || d.eligibility.en) ? d.eligibility : null,
      tag: d.tag && (d.tag.ne || d.tag.en) ? d.tag : null,
      free: d.pricing_type === "free",
      price: d.pricing_type === "free" ? 0 : d.price,
      pricing_type: d.pricing_type,
      unlimited_free: d.unlimited_free,
      mins: d.mins, docs: d.docs,
      requirements: d.requirements, attachments: d.attachments, steps: d.steps,
      related: d.related, faq: d.faq, is_active: d.is_active,
    };
    const originalSlug = initial?.slug;
    if (initial && originalSlug) {
      update.mutate({ slug: originalSlug, ...payload },
        { onSuccess: () => { onClose(); toast(p("सेवा अद्यावधिक — पोर्टलमा तुरुन्तै।", "Service updated — live on the portal."), "ok"); } });
    } else {
      create.mutate(payload as never, { onSuccess: () => { onClose(); toast(p("नयाँ सेवा थपियो।", "Service created."), "ok"); } });
    }
  };

  return (
    <Modal open onClose={onClose} wide
      title={initial ? p("सेवा सम्पादन", "Edit service") : p("नयाँ सेवा", "New service")}
      sub={p("दस्तावेज़ सेवाको पूर विवरण — नेपाली र अंग्रेजी छुट्टाछुट्टै।", "Full document service detail — Nepali and English independently.")}>
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 thin-scroll">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Slug" hint="a-z, 0-9, -">
            <input className={cn(inputCls, "font-mono")} value={d.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
          </Field>
          <Field label={p("वर्ग", "Category")}>
            <select className={inputCls} value={d.cat} onChange={(e) => set("cat", e.target.value)}>
              {(categories.data ?? []).map((c) => <option key={c.db_id} value={c.slug}>{c.label.en}</option>)}
            </select>
          </Field>
          <Field label={p("कार्यालय", "Government office")}>
            <select className={inputCls} value={d.office} onChange={(e) => set("office", e.target.value)}>
              {(offices.data ?? []).map((o) => <option key={o.id} value={o.short}>{o.short}{o.is_active ? "" : " (inactive)"}</option>)}
            </select>
          </Field>
        </div>
        <BiField label={p("शीर्षक", "Title")} value={d.title} onChange={(v) => set("title", v ?? bi("", ""))} required />
        <BiField label={p("विवरण", "Description")} value={d.desc} onChange={(v) => set("desc", v ?? bi("", ""))} textarea required />
        <BiField label={p("प्रयोजन", "Purpose")} value={d.purpose} onChange={(v) => set("purpose", v)} textarea />
        <BiField label={p("योग्यता", "Eligibility")} value={d.eligibility} onChange={(v) => set("eligibility", v)} textarea />

        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={p("बिलिङ / सदस्यता नमुना", "Billing / Subscription model")}>
            <select
              className={inputCls}
              value={d.pricing_type}
              onChange={(e) => {
                const pt = e.target.value as ServiceDraft["pricing_type"];
                setD((prev) => ({
                  ...prev,
                  pricing_type: pt,
                  free: pt === "free",
                  price: pt === "free" ? 0 : prev.price,
                }));
              }}
            >
              <option value="free">{p("निःशुल्क (Free)", "Free")}</option>
              <option value="paid">{p("सदस्यता वा भुक्तानी (Sub or pay)", "Subscription or pay")}</option>
              <option value="subscription_included">{p("सदस्यता मात्र (Sub only)", "Subscription only")}</option>
              <option value="pay_per_document">{p("प्रति कागजात (Per doc)", "Pay per document")}</option>
            </select>
          </Field>
          <Field label={p("मूल्य (रु.)", "Price (Rs)")}>
            <input className={inputCls} type="number" min={0} disabled={d.pricing_type === "free"} value={d.price}
              onChange={(e) => set("price", Number(e.target.value) || 0)} />
          </Field>
          <Field label={p("असीमित निःशुल्क?", "Unlimited free?")}>
            <select className={inputCls} value={d.unlimited_free ? "1" : "0"} onChange={(e) => set("unlimited_free", e.target.value === "1")}>
              <option value="0">{p("होइन", "No")}</option>
              <option value="1">{p("हो (असीमित)", "Yes (unlimited)")}</option>
            </select>
          </Field>
          <Field label={p("समय (मिनेट)", "Time (min)")}>
            <input className={inputCls} type="number" min={1} value={d.mins} onChange={(e) => set("mins", Number(e.target.value) || 1)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("बनाइएको संख्या", "Generated count")}>
            <input className={inputCls} type="number" min={0} value={d.docs} onChange={(e) => set("docs", Number(e.target.value) || 0)} />
          </Field>
          <Field label={p("प्रकार", "Type")}>
            <div className="flex h-[38px] items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3">
              <Badge tone={d.pricing_type === "free" ? "free" : "paid"}>
                {d.pricing_type === "free" ? p("निःशुल्क", "Free") : p("शुल्क", "Paid")}
              </Badge>
              <span className="text-[11.5px] text-[var(--ks-muted)]">
                {d.pricing_type === "free"
                  ? p("निःशुल्क कोटामा उपलब्ध", "Available on free quota")
                  : d.pricing_type === "paid"
                    ? p("सदस्यता वा प्रति-कागजात खरिद", "Subscription or one-time purchase")
                    : d.pricing_type === "subscription_included"
                      ? p("सक्रिय सदस्यता मात्र", "Active subscription only")
                      : p("प्रति कागजात भुक्तानी मात्र", "Pay per document only")}
              </span>
            </div>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("आइकन", "Icon")}>
            <select className={inputCls} value={d.icon} onChange={(e) => set("icon", e.target.value)}>
              {["file-text", "building", "landmark", "receipt", "factory", "store", "scale", "home", "bank", "file-stack",
                "scroll", "type", "trending-up", "arrow-left-right", "shield-x", "copy", "file-badge", "notebook", "hash",
                "calculator", "badge", "user-check", "house", "lock", "briefcase", "clipboard-check", "calendar-check",
                "grid", "pen", "handshake", "timer", "wallet", "users"].map((ic) => <option key={ic} value={ic}>{ic}</option>)}
            </select>
          </Field>
          <Field label={p("सक्रिय?", "Active?")}>
            <select className={inputCls} value={d.is_active ? "1" : "0"} onChange={(e) => set("is_active", e.target.value === "1")}>
              <option value="1">{p("सक्रिय — पोर्टलमा देखिन्छ", "Active — visible on portal")}</option>
              <option value="0">{p("निष्क्रिय", "Inactive")}</option>
            </select>
          </Field>
        </div>

        <BiField label={p("ट्याग (वैकल्पिक)", "Tag (optional)")} value={d.tag} onChange={(v) => set("tag", v)} />

        <BiLinesField label={p("आवश्यक जानकारी", "Required information")} value={d.requirements} onChange={(v) => set("requirements", v)} />
        <BiLinesField label={p("बुझाउनुपर्ने कागजात", "Required attachments")} value={d.attachments} onChange={(v) => set("attachments", v)} />
        <BiLinesField label={p("प्रक्रिया चरणहरू", "Process steps")} value={d.steps} onChange={(v) => set("steps", v)} />
        <Field label={p("सम्बन्धित सेवा (slug हरू)", "Related services (slugs)")} hint="company-registration, share-transfer, …">
          <input className={cn(inputCls, "font-mono")} value={d.related.join(", ")}
            onChange={(e) => set("related", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />
        </Field>

        <Field label={p("सेवा सम्बन्धी प्रश्नहरू", "Service FAQs")}>
          <div className="space-y-2.5">
            {d.faq.map((f, i) => (
              <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">FAQ {i + 1}</span>
                  <button onClick={() => set("faq", d.faq.filter((_, j) => j !== i))} className="text-[var(--ks-muted)] transition-colors hover:text-[var(--crimson-fg)]" aria-label="Remove"><Icon n="close" className="h-3.5 w-3.5" /></button>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input className={inputCls} placeholder="प्रश्न (ने)" value={f.q.ne} onChange={(e) => set("faq", d.faq.map((x, j) => (j === i ? { ...x, q: { ...x.q, ne: e.target.value } } : x)))} />
                  <input className={inputCls} placeholder="Question (EN)" value={f.q.en} onChange={(e) => set("faq", d.faq.map((x, j) => (j === i ? { ...x, q: { ...x.q, en: e.target.value } } : x)))} />
                  <input className={inputCls} placeholder="उत्तर (ने)" value={f.a.ne} onChange={(e) => set("faq", d.faq.map((x, j) => (j === i ? { ...x, a: { ...x.a, ne: e.target.value } } : x)))} />
                  <input className={inputCls} placeholder="Answer (EN)" value={f.a.en} onChange={(e) => set("faq", d.faq.map((x, j) => (j === i ? { ...x, a: { ...x.a, en: e.target.value } } : x)))} />
                </div>
              </div>
            ))}
            <Btn size="sm" variant="soft" icon="sparkles" onClick={() => set("faq", [...d.faq, { q: bi("", ""), a: bi("", "") }])}>{p("प्रश्न थप्नुहोस्", "Add FAQ")}</Btn>
          </div>
        </Field>

        <div className="sticky bottom-0 flex justify-end gap-2 bg-[var(--panel-solid)] pt-2">
          <Btn variant="outline" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn variant="primary" icon="check" disabled={create.isPending || update.isPending} onClick={save}>{p("सुरक्षित", "Save")}</Btn>
        </div>
      </div>
      {/* silence unused warnings — flags kept for future use */}
      <span className={cn("hidden", String(isNew) && String(editingExisting) && "")} />
    </Modal>
  );
}

/* ── SERVICES TAB ───────────────────────────────────────────── */

/* editor intent: null → closed · "new" → blank draft · "edit" → the full
   detail row is fetched first (the list row is incomplete), then the
   editor opens with it — saving can never wipe detail-only fields. */
type EditState = { mode: "new" } | { mode: "edit"; slug: string } | null;

function ServicesTab() {
  const { p, lang, toast } = useApp();
  const services = useAdminServices();
  const categories = useAdminCategories();
  const update = useUpdateService();
  const del = useDeleteService();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [editing, setEditing] = useState<EditState>(null);
  const [npcOpen, setNpcOpen] = useState(false);
  const [npcEnabled, setNpcEnabled] = useState(() => getNpcConfig().enabled);
  /* full detail for the row being edited (purpose / eligibility /
     attachments / related only exist on this endpoint) */
  const detailQ = useServiceDetail(editing?.mode === "edit" ? editing.slug : null);

  const all = services.data ?? [];
  const list = useMemo(() => all.filter((s) =>
    (cat === "all" || s.cat === cat) &&
    (!q || s.title.en.toLowerCase().includes(q.toLowerCase()) || s.title.ne.includes(q) || s.slug.includes(q.toLowerCase()))
  ), [all, cat, q]);
  const npcTitle = p("मुनाफा वितरण नगर्ने कम्पनी (कम्पनी सेटअप)", "Non Profit Company (Company Setup)");
  const npcVisible =
    (cat === "all" || cat === "company") &&
    (!q || npcTitle.toLowerCase().includes(q.toLowerCase()) || "non-profit-company".includes(q.toLowerCase()) || npcTitle.includes(q.trim()));

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-xs">
          <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={p("सेवा खोज्नुहोस्…", "Search services…")} className="w-full bg-transparent text-[12.5px] outline-none" />
        </div>
        <Tabs size="sm" items={[{ id: "all", label: p("सबै", "All") }, ...(categories.data ?? []).filter((c) => c.slug !== "all").map((c) => ({ id: c.slug, label: c.label.en }))]} active={cat} onChange={setCat} />
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setEditing({ mode: "new" })}>{p("नयाँ सेवा", "New service")}</Btn>
      </div>
      <Table head={[p("सेवा", "Service"), p("वर्ग", "Category"), p("स्थिति", "Status"), p("प्रकार", "Type"), p("मूल्य", "Price"), p("विवरण", "Detail"), ""]}>
        {list.map((s) => {
          /* list rows may omit detail-only fields — never call .length on them raw */
          const detailBits = [
            s.purpose ? 1 : 0,
            s.eligibility ? 1 : 0,
            (s.attachments?.length ?? 0) > 0 ? 1 : 0,
            (s.related?.length ?? 0) > 0 ? 1 : 0,
          ].reduce((a, b) => a + b, 0);
          return (
            <tr key={s.slug} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)]", s.is_active ? "bg-[var(--panel)] text-[var(--admin-fg)]" : "bg-[var(--panel)] text-[var(--ks-muted)] opacity-50")}><Icon n={s.icon} className="h-3.5 w-3.5" /></span>
                  <span>
                    <span className={cn("block text-[12.5px] font-semibold", s.is_active ? "text-[var(--ink)]" : "text-[var(--ks-muted)]")}>{lang === "ne" ? s.title.ne : s.title.en}</span>
                    <span className="block font-mono text-[10px] text-[var(--ks-muted)]">{s.slug}</span>
                  </span>
                </div>
              </td>
              <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{s.cat}</td>
              <td className="px-4 py-3">
                <button onClick={() => update.mutate({ slug: s.slug, is_active: !s.is_active },
                  { onSuccess: () => toast(s.is_active ? p("सेवा निष्क्रिय — पोर्टलबाट हट्यो।", "Service deactivated — removed from portal.") : p("सेवा सक्रिय।", "Service activated."), s.is_active ? "warn" : "ok") })}
                  className={cn("relative h-5 w-9 rounded-full transition-colors", s.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                  <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: s.is_active ? 18 : 2 }} />
                </button>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-col items-start gap-1">
                  <button onClick={() => update.mutate({ slug: s.slug, free: !s.free, pricing_type: !s.free ? "free" : "paid" },
                    { onSuccess: () => toast(p("शुल्क अवस्था अद्यावधिक।", "Free/paid status updated."), "ok") })}>
                    <Badge tone={s.free ? "free" : "paid"}>{s.free ? p("निःशुल्क", "Free") : p("शुल्क", "Paid")}</Badge>
                  </button>
                  <span className="text-[10px] font-medium text-[var(--ks-muted)]">
                    {(s.pricing_type ?? (s.free ? "free" : "paid")) === "free"
                      ? (s.unlimited_free ? p("असीमित निःशुल्क", "Unlimited free") : p("निःशुल्क कोटा", "Free quota"))
                      : (s.pricing_type === "subscription_included"
                          ? p("सदस्यता मात्र", "Sub only")
                          : s.pricing_type === "pay_per_document"
                            ? p("प्रति कागजात", "Per doc")
                            : p("सदस्यता / भुक्तानी", "Sub or pay"))}
                  </span>
                </div>
              </td>
              <td className="px-4 py-3">
                <button onDoubleClick={() => { const v = window.prompt(p("नयाँ मूल्य (रु.)", "New price (Rs)"), String(s.price)); if (v !== null) update.mutate({ slug: s.slug, price: Number(v) || 0 }); }}
                  title={p("डबल-क्लिकले मूल्य सम्पादन", "Double-click to edit price")}
                  className="font-mono text-[12px] font-bold text-[var(--ink)]">
                  {s.free ? "—" : `रु ${s.price.toLocaleString("en-IN")}`}
                </button>
              </td>
              <td className="px-4 py-3">
                <span className="flex items-center gap-1" title={p("प्रयोजन · योग्यता · कागजात · सम्बन्धित", "purpose · eligibility · attachments · related")}>
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={cn("h-1.5 w-4 rounded-full", i < detailBits ? "bg-[var(--admin)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_22%,transparent)]")} />
                  ))}
                  <span className="ml-1 font-mono text-[10px] text-[var(--ks-muted)]">{detailBits}/4</span>
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1.5">
                  <button onClick={() => setEditing({ mode: "edit", slug: s.slug })} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                  <button onClick={() => { if (window.confirm(p(`'${s.slug}' मेटाउने?`, `Delete '${s.slug}'?`))) del.mutate(s.slug, { onSuccess: () => toast(p("सेवा मेटाइयो।", "Service deleted."), "ok") }); }}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
                </div>
              </td>
            </tr>
          );
        })}
        {npcVisible && (
          <tr className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <td className="px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)]", npcEnabled ? "bg-[var(--panel)] text-[var(--admin-fg)]" : "bg-[var(--panel)] text-[var(--ks-muted)] opacity-50")}><Icon n="building" className="h-3.5 w-3.5" /></span>
                <span>
                  <span className={cn("block text-[12.5px] font-semibold", npcEnabled ? "text-[var(--ink)]" : "text-[var(--ks-muted)]")}>{npcTitle}</span>
                  <span className="block font-mono text-[10px] text-[var(--ks-muted)]">company-registration · non-profit</span>
                </span>
              </div>
            </td>
            <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">company</td>
            <td className="px-4 py-3">
              <button onClick={() => {
                const next = { ...getNpcConfig(), enabled: !npcEnabled };
                saveNpcConfig(next);
                setNpcEnabled(next.enabled);
                toast(next.enabled ? p("कार्ड सक्षम गरियो।", "Card enabled.") : p("कार्ड लुकाइयो।", "Card hidden."), "ok");
              }}
                className={cn("relative h-5 w-9 rounded-full transition-colors", npcEnabled ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: npcEnabled ? 18 : 2 }} />
              </button>
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-col items-start gap-1">
                <Badge tone="muted">{p("सेटअप", "Setup")}</Badge>
                <span className="text-[10px] font-medium text-[var(--ks-muted)]">{p("कम्पनी सेटअप भित्र", "Inside Company Setup")}</span>
              </div>
            </td>
            <td className="px-4 py-3 font-mono text-[12px] font-bold text-[var(--ks-muted)]">—</td>
            <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">—</td>
            <td className="px-4 py-3">
              <div className="flex items-center justify-end gap-1.5">
                <button onClick={() => setNpcOpen(true)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
              </div>
            </td>
          </tr>
        )}
      </Table>
      {/* new service — blank draft; edit — opens once the FULL detail row
          (incl. purpose / eligibility / attachments / related) has loaded */}
      {editing?.mode === "new" && <ServiceEditor initial={null} onClose={() => setEditing(null)} />}
      {editing?.mode === "edit" && detailQ.data && (
        <ServiceEditor initial={toDraft(detailQ.data)} onClose={() => setEditing(null)} />
      )}
      {editing?.mode === "edit" && !detailQ.data && (
        <Modal open onClose={() => setEditing(null)} title={p("सेवा लोड हुँदै…", "Loading service…")}
          sub={p("पूर्ण विवरण डाटाबेसबाट लोड हुँदै…", "Fetching the full service detail from the database…")}>
          {detailQ.isError ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson-fg)]"><Icon n="warn" className="h-5 w-5" /></span>
              <p className="text-[13px] font-semibold text-[var(--ink)]">{p("सेवा विवरण लोड गर्न सकिएन।", "Could not load the service detail.")}</p>
              <div className="flex gap-2">
                <Btn variant="outline" onClick={() => setEditing(null)}>{p("बन्द", "Close")}</Btn>
                <Btn variant="primary" icon="arrow-left-right" onClick={() => void detailQ.refetch()}>{p("पुनः प्रयास", "Retry")}</Btn>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 py-6">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--admin)]" />
              <p className="text-[12.5px] text-[var(--ks-muted)]">{p("कृपया केही क्षण पर्खनुहोस्…", "One moment…")}</p>
            </div>
          )}
        </Modal>
      )}
      <Modal open={npcOpen} onClose={() => { setNpcOpen(false); setNpcEnabled(getNpcConfig().enabled); }}
        title={npcTitle}
        sub={p("पोर्टल/ड्यासबोर्ड देखिने अवस्था, डिफल्ट मानहरू र सुरक्षित रेकर्ड व्यवस्थापन।", "Portal/Dashboard visibility toggle, statutory defaults, and saved records.")} wide>
        <NonProfitAdminPanel />
      </Modal>
    </Card>
  );
}

/* ── OFFICES TAB ────────────────────────────────────────────── */

function OfficesTab() {
  const { p, lang, toast } = useApp();
  const offices = useAdminOffices();
  const create = useCreateOffice();
  const update = useUpdateOffice();
  const del = useDeleteOffice();
  const [editing, setEditing] = useState<{ id: string | null; name: Bi; short: string; office_type: string; icon: string; note: Bi | null; website: string | null } | null | undefined>(undefined);

  const rows = offices.data ?? [];
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <p className="text-[12.5px] text-[var(--ks-muted)]">{p("सरकारी कार्यालय दर्ता — नयाँ कार्यालय थप्नुहोस् वा सम्पादन गर्नुहोस्।", "Government office registry — add new offices or edit them.")}</p>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setEditing({ id: null, name: bi("", ""), short: "", office_type: "department", icon: "building", note: null, website: null })}>{p("नयाँ कार्यालय", "Add office")}</Btn>
      </div>
      <Table head={[p("कार्यालय", "Office"), p("कोड", "Code"), p("प्रकार", "Type"), p("स्थिति", "Status"), ""]}>
        {rows.map((o) => (
          <tr key={o.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <td className="px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--admin-fg)]"><Icon n={o.icon} className="h-3.5 w-3.5" /></span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? o.name.ne : o.name.en}</span>
                  <span className="block text-[10.5px] text-[var(--ks-muted)]">{lang === "ne" ? o.name.en : o.name.ne}</span>
                </span>
              </div>
            </td>
            <td className="px-4 py-3 font-mono text-[11px] text-[var(--ks-muted)]">{o.short}</td>
            <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{o.office_type}</td>
            <td className="px-4 py-3">
              <button onClick={() => update.mutate({ id: o.id, is_active: !o.is_active },
                { onSuccess: () => toast(o.is_active ? p("कार्यालय लुकाइयो।", "Office hidden.") : p("कार्यालय देखिन्छ।", "Office visible."), "ok") })}
                className={cn("relative h-5 w-9 rounded-full transition-colors", o.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: o.is_active ? 18 : 2 }} />
              </button>
            </td>
            <td className="px-4 py-3">
              <div className="flex items-center justify-end gap-1.5">
                <button onClick={() => setEditing({ id: o.id, name: o.name, short: o.short, office_type: o.office_type, icon: o.icon, note: o.note, website: o.website })}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                <button onClick={() => { if (window.confirm(p(`'${o.short}' मेटाउने? सेवाले प्रयोग गरिरहेको भए निष्क्रिय हुनेछ।`, `Delete '${o.short}'? It will be deactivated if services still use it.`))) del.mutate(o.id, { onSuccess: (res) => { const r = res.data as { deactivated?: boolean }; toast(r?.deactivated ? p("सेवाले प्रयोग गरिरहेकाले निष्क्रिय बनाइयो।", "Still referenced by services — deactivated instead.") : p("कार्यालय मेटाइयो।", "Office deleted."), "ok"); } }); }}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {editing !== undefined && editing !== null && (
        <Modal open onClose={() => setEditing(undefined)} title={editing.id ? p("कार्यालय सम्पादन", "Edit office") : p("नयाँ कार्यालय", "Add office")}>
          <div className="space-y-4">
            <BiField label={p("नाम", "Name")} value={editing.name} onChange={(v) => setEditing({ ...editing, name: v ?? bi("", "") })} required />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={p("छोटो कोड", "Short code")} hint="unique">
                <input className={cn(inputCls, "font-mono")} value={editing.short} disabled={editing.id !== null}
                  onChange={(e) => setEditing({ ...editing, short: e.target.value })} />
              </Field>
              <Field label={p("प्रकार", "Type")}>
                <select className={inputCls} value={editing.office_type} onChange={(e) => setEditing({ ...editing, office_type: e.target.value })}>
                  {["department", "court", "local", "bank", "other"].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label={p("आइकन", "Icon")}>
                <select className={inputCls} value={editing.icon} onChange={(e) => setEditing({ ...editing, icon: e.target.value })}>
                  {["building", "landmark", "receipt", "factory", "store", "scale", "home", "bank", "shield-check", "file-text"].map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                </select>
              </Field>
            </div>
            <BiField label={p("नोट (वैकल्पिक)", "Note (optional)")} value={editing.note} onChange={(v) => setEditing({ ...editing, note: v })} />
            <Field label={p("वेबसाइट (वैकल्पिक)", "Website (optional)")}>
              <input className={inputCls} value={editing.website ?? ""} onChange={(e) => setEditing({ ...editing, website: e.target.value || null })} placeholder="ocr.gov.np" />
            </Field>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setEditing(undefined)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" icon="check"
                onClick={() => {
                  const payload = { name: editing.name, short: editing.short, office_type: editing.office_type, icon: editing.icon, note: editing.note, website: editing.website };
                  if (editing.id) update.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setEditing(undefined); toast(p("सुरक्षित।", "Saved."), "ok"); } });
                  else create.mutate(payload, { onSuccess: () => { setEditing(undefined); toast(p("कार्यालय थपियो।", "Office added."), "ok"); } });
                }}>
                {p("सुरक्षित", "Save")}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ── CATEGORIES TAB ─────────────────────────────────────────── */

function CategoriesTab() {
  const { p, toast } = useApp();
  const categories = useAdminCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const del = useDeleteCategory();
  const [editing, setEditing] = useState<{ id: string | null; slug: string; label: Bi; icon: string } | null | undefined>(undefined);

  const rows = categories.data ?? [];
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <p className="text-[12.5px] text-[var(--ks-muted)]">{p("सेवा वर्गहरू — पोर्टलको फिल्टर ट्याबमा देखिन्छ।", "Service categories — shown as the portal's filter tabs.")}</p>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setEditing({ id: null, slug: "", label: bi("", ""), icon: "grid" })}>{p("नयाँ वर्ग", "Add category")}</Btn>
      </div>
      <Table head={[p("वर्ग", "Category"), "Slug", p("सेवा संख्या", "Services"), p("स्थिति", "Status"), ""]}>
        {rows.map((c) => (
          <tr key={c.db_id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <td className="px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--admin-fg)]"><Icon n={c.icon} className="h-3.5 w-3.5" /></span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-[var(--ink)]">{c.label.en}</span>
                  <span className="block text-[10.5px] text-[var(--ks-muted)]">{c.label.ne}</span>
                </span>
              </div>
            </td>
            <td className="px-4 py-3 font-mono text-[11px] text-[var(--ks-muted)]">{c.slug}</td>
            <td className="px-4 py-3 font-mono text-[11.5px] text-[var(--ink-soft)]">{c.service_count ?? 0}</td>
            <td className="px-4 py-3">
              <button onClick={() => update.mutate({ id: c.db_id, is_active: !c.is_active },
                { onSuccess: () => toast(c.is_active ? p("वर्ग लुकाइयो।", "Category hidden.") : p("वर्ग देखिन्छ।", "Category visible."), "ok") })}
                className={cn("relative h-5 w-9 rounded-full transition-colors", c.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
                <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: c.is_active ? 18 : 2 }} />
              </button>
            </td>
            <td className="px-4 py-3">
              <div className="flex items-center justify-end gap-1.5">
                <button onClick={() => setEditing({ id: c.db_id, slug: c.slug, label: c.label, icon: c.icon })}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="Edit"><Icon n="pen" className="h-3.5 w-3.5" /></button>
                <button onClick={() => { if (window.confirm(p(`'${c.slug}' मेटाउने?`, `Delete '${c.slug}'?`))) del.mutate(c.db_id, { onSuccess: (res) => { const r = res.data as { deactivated?: boolean }; toast(r?.deactivated ? p("सेवाले प्रयोग गरिरहेकाले निष्क्रिय बनाइयो।", "Referenced by services — deactivated instead.") : p("वर्ग मेटाइयो।", "Category deleted."), "ok"); } }); }}
                  className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]" aria-label="Delete"><Icon n="close" className="h-3.5 w-3.5" /></button>
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {editing !== undefined && editing !== null && (
        <Modal open onClose={() => setEditing(undefined)} title={editing.id ? p("वर्ग सम्पादन", "Edit category") : p("नयाँ वर्ग", "Add category")}>
          <div className="space-y-4">
            <Field label="Slug" hint="a-z, 0-9, -">
              <input className={cn(inputCls, "font-mono")} value={editing.slug} disabled={editing.id !== null}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} />
            </Field>
            <BiField label={p("लेबल", "Label")} value={editing.label} onChange={(v) => setEditing({ ...editing, label: v ?? bi("", "") })} required />
            <Field label={p("आइकन", "Icon")}>
              <select className={inputCls} value={editing.icon} onChange={(e) => setEditing({ ...editing, icon: e.target.value })}>
                {["grid", "building", "pen", "receipt", "scale", "handshake", "home", "badge"].map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </Field>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setEditing(undefined)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" icon="check"
                onClick={() => {
                  const payload = { slug: editing.slug, label: editing.label, icon: editing.icon };
                  if (editing.id) update.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setEditing(undefined); toast(p("सुरक्षित।", "Saved."), "ok"); } });
                  else create.mutate(payload, { onSuccess: () => { setEditing(undefined); toast(p("वर्ग थपियो।", "Category added."), "ok"); } });
                }}>
                {p("सुरक्षित", "Save")}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ── Services & Templates manager (Phase 3, DB-backed) ──────── */

export function ServicesManager() {
  const { p } = useApp();
  const [tab, setTab] = useState<"services" | "offices" | "categories">("services");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सेवा तथा वर्ग व्यवस्थापन", "Service & Catalogue Manager")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("सेवा · सरकारी कार्यालय · वर्ग — सबै डाटाबेसबाट, तुरुन्तै पोर्टलमा।", "Services · government offices · categories — all database-backed, live on the portal.")}</p>
        </div>
        <Tabs size="sm" items={[
          { id: "services", label: p("सेवाहरू", "Services"), icon: "grid" },
          { id: "offices", label: p("कार्यालयहरू", "Offices"), icon: "landmark" },
          { id: "categories", label: p("वर्गहरू", "Categories"), icon: "pen" },
        ]} active={tab} onChange={(v) => setTab(v as typeof tab)} />
      </div>

      <Reveal key={tab}>
        {tab === "services" && <ServicesTab />}
        {tab === "offices" && <OfficesTab />}
        {tab === "categories" && <CategoriesTab />}
      </Reveal>
    </div>
  );
}

export default ServicesManager;
