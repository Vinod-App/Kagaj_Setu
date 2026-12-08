"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN — Company Objectives Library (उद्देश्य लाइब्रेरी)

   Admin-managed business-objective collections that visitors select
   in the company-registration wizard (प्रवन्धपत्र दफा ४). Categories
   (Hotel and Hospitality, IT and Software, …) each hold an ordered
   list of approved Nepali objective texts. Everything is stored in
   the database — publishing is the is_active flag.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { useApp } from "@/arena/lib/app";
import { cn } from "@/arena/utils/cn";
import { Badge, Btn, Card, Icon, inputCls } from "@/arena/components/ui";
import { toNepaliDigits } from "@/lib/doc-engine";
import {
  useAdminObjectiveLibrary,
  useCreateObjectiveCategory,
  useUpdateObjectiveCategory,
  useDeleteObjectiveCategory,
  useAddObjectiveItem,
  useUpdateObjectiveItem,
  useDeleteObjectiveItem,
  useReorderObjectiveItems,
  type ObjectiveCategory,
} from "@/lib/api/doc-hooks";

export function ObjectivesLibraryManager() {
  const { p, lang, toast } = useApp();
  const libQ = useAdminObjectiveLibrary();
  const cats: ObjectiveCategory[] = libQ.data ?? [];

  const createCat = useCreateObjectiveCategory();
  const updateCat = useUpdateObjectiveCategory();
  const deleteCat = useDeleteObjectiveCategory();
  const addItem = useAddObjectiveItem();
  const updateItem = useUpdateObjectiveItem();
  const deleteItem = useDeleteObjectiveItem();
  const reorder = useReorderObjectiveItems();

  const [openId, setOpenId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newCat, setNewCat] = useState({ slug: "", title_ne: "", title_en: "", allow_visitor_edit: true });
  const [newItems, setNewItems] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cats;
    return cats.filter((c) =>
      c.title.ne.includes(query.trim()) || c.title.en.toLowerCase().includes(q) ||
      c.items.some((i) => i.text.ne.includes(query.trim())));
  }, [cats, query]);

  const totalObjectives = cats.reduce((s, c) => s + c.items.length, 0);
  const activeCount = cats.filter((c) => c.is_active).length;

  const doCreate = async () => {
    if (!newCat.slug.trim() || !newCat.title_ne.trim() || !newCat.title_en.trim()) {
      toast(p("स्लग र दुवै शीर्षक आवश्यक छ", "Slug and both titles are required"), "warn");
      return;
    }
    try {
      await createCat.mutateAsync({
        slug: newCat.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
        title_ne: newCat.title_ne.trim(),
        title_en: newCat.title_en.trim(),
        allow_visitor_edit: newCat.allow_visitor_edit,
      });
      toast(p("वर्ग सिर्जना भयो", "Category created"), "ok");
      setNewCat({ slug: "", title_ne: "", title_en: "", allow_visitor_edit: true });
      setShowNew(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सिर्जना गर्न सकिएन", "Could not create"), "warn");
    }
  };

  const doAddItem = async (catId: string) => {
    const text = (newItems[catId] ?? "").trim();
    if (!text) return;
    try {
      await addItem.mutateAsync({ categoryId: catId, text_ne: text });
      setNewItems((m) => ({ ...m, [catId]: "" }));
      toast(p("उद्देश्य थपियो", "Objective added"), "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : p("थप्न सकिएन", "Could not add"), "warn");
    }
  };

  const moveItem = async (cat: ObjectiveCategory, idx: number, dir: -1 | 1) => {
    const ids = cat.items.map((i) => i.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    try {
      await reorder.mutateAsync({ categoryId: cat.id, item_ids: ids });
    } catch (e) {
      toast(e instanceof Error ? e.message : p("क्रम फेर्न सकिएन", "Could not reorder"), "warn");
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      {/* header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ks-muted)]">
            {p("कम्पनी दर्ता · व्यवस्थापन", "Company Registration · Administration")}
          </p>
          <h1 className="mt-1 font-display text-[26px] font-extrabold tracking-tight text-[var(--ink)]">
            {p("उद्देश्य लाइब्रेरी", "Objective Library")}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
            {p(
              "व्यवसायका वर्गअनुसार तयार उद्देश्य सङ्ग्रहहरू — आगन्तुकले 'प्रा.लि. कम्पनी दर्ता' विजार्डको दफा ४ मा यही सङ्ग्रहबाट उद्देश्य छान्छन्। सबै परिवर्तन डाटाबेसमा सुरक्षित हुन्छ।",
              "Ready-made objective collections per business category — visitors pick from these in the Pvt. Ltd. registration wizard (Clause 4). Every change is stored in the database."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            className={cn(inputCls, "h-10 w-48")}
            placeholder={p("खोज्नुहोस्…", "Search…")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Btn variant="primary" icon="plus" onClick={() => setShowNew((v) => !v)}>
            {p("नयाँ वर्ग", "New category")}
          </Btn>
        </div>
      </div>

      {/* stats */}
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("कुल वर्ग", "Categories")}</p>
          <p className="mt-1 font-mono text-[22px] font-extrabold text-[var(--ink)]">{toNepaliDigits(cats.length)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("प्रकाशित", "Published")}</p>
          <p className="mt-1 font-mono text-[22px] font-extrabold text-[var(--ok,var(--brand-fg))]">{toNepaliDigits(activeCount)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("कुल उद्देश्य", "Objectives")}</p>
          <p className="mt-1 font-mono text-[22px] font-extrabold text-[var(--ink)]">{toNepaliDigits(totalObjectives)}</p>
        </Card>
      </div>

      {/* new category form */}
      {showNew && (
        <Card className="mb-5 p-4">
          <p className="mb-3 text-[11.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("नयाँ व्यवसाय वर्ग", "New business category")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input className={inputCls} placeholder="slug (hotel, it-software…)" value={newCat.slug}
              onChange={(e) => setNewCat((c) => ({ ...c, slug: e.target.value }))} />
            <input className={inputCls} placeholder={p("शीर्षक (नेपाली) — होटल तथा आतिथ्य", "Title (Nepali)")} value={newCat.title_ne}
              onChange={(e) => setNewCat((c) => ({ ...c, title_ne: e.target.value }))} />
            <input className={inputCls} placeholder="Title (English) — Hotel and Hospitality" value={newCat.title_en}
              onChange={(e) => setNewCat((c) => ({ ...c, title_en: e.target.value }))} />
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[var(--ink)]">
            <input type="checkbox" className="h-4 w-4 accent-[var(--admin)]" checked={newCat.allow_visitor_edit}
              onChange={(e) => setNewCat((c) => ({ ...c, allow_visitor_edit: e.target.checked }))} />
            {p("आगन्तुकले छानेपछि उद्देश्य पाठ सम्पादन गर्न पाउने", "Visitors may edit the objective text after selecting")}
          </label>
          <div className="mt-3 flex gap-2">
            <Btn variant="primary" icon="check" onClick={doCreate} disabled={createCat.isPending}>{p("सिर्जना गर्नुहोस्", "Create")}</Btn>
            <Btn variant="ghost" onClick={() => setShowNew(false)}>{p("रद्द", "Cancel")}</Btn>
          </div>
        </Card>
      )}

      {/* categories */}
      {libQ.isLoading && <Card className="p-8 text-center text-[13px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</Card>}
      {libQ.isError && <Card className="p-8 text-center text-[13px] text-[var(--crimson-fg)]">{p("लाइब्रेरी लोड गर्न सकिएन", "Could not load the library")}</Card>}

      <div className="space-y-3">
        {filtered.map((cat) => {
          const open = openId === cat.id;
          return (
            <Card key={cat.id} className="overflow-hidden p-0">
              {/* category header */}
              <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                <button type="button" className="flex flex-1 items-center gap-2.5 text-left" onClick={() => setOpenId(open ? null : cat.id)}>
                  <Icon n="chevron" className={cn("h-3.5 w-3.5 shrink-0 text-[var(--ks-muted)] transition-transform", open && "rotate-90")} />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-[var(--ink)]">
                      {lang === "ne" ? cat.title.ne : cat.title.en}
                      <span className="ml-2 font-mono text-[10.5px] font-medium text-[var(--ks-muted)]">/{cat.slug}</span>
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p(`${toNepaliDigits(cat.items.length)} उद्देश्य`, `${cat.items.length} objectives`)}
                      {cat.allow_visitor_edit ? p(" · आगन्तुक सम्पादन योग्य", " · visitor-editable") : ""}
                    </p>
                  </div>
                </button>
                <Badge tone={cat.is_active ? "ok" : "warn"}>
                  {cat.is_active ? p("प्रकाशित", "Published") : p("निष्क्रिय", "Inactive")}
                </Badge>
                <Btn size="sm" variant="soft"
                  onClick={() => updateCat.mutate({ id: cat.id, is_active: !cat.is_active })}>
                  {cat.is_active ? p("निष्क्रिय बनाउनुहोस्", "Unpublish") : p("प्रकाशित गर्नुहोस्", "Publish")}
                </Btn>
                <Btn size="sm" variant="ghost" icon="close" aria-label="delete category"
                  onClick={() => {
                    if (confirm(p(`'${cat.title.ne}' र यसका ${toNepaliDigits(cat.items.length)} उद्देश्य मेटिन्छन् — पक्का?`, `Delete '${cat.title.en}' and its ${cat.items.length} objectives?`))) {
                      deleteCat.mutate(cat.id, { onError: (e) => toast(e instanceof Error ? e.message : "failed", "warn") });
                    }
                  }}>
                  <span className="sr-only">{p("मेट्नुहोस्", "Delete")}</span>
                </Btn>
              </div>

              {/* items */}
              {open && (
                <div className="border-t border-[var(--line)] px-4 py-3">
                  <div className="space-y-1.5">
                    {cat.items.map((item, i) => (
                      <div key={item.id} className="flex items-start gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2">
                        <span className="mt-1 inline-flex min-w-[30px] items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--admin)_10%,transparent)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--admin-fg)]">
                          {toNepaliDigits(i + 1)}
                        </span>
                        <textarea
                          className={cn(inputCls, "min-h-[42px] flex-1 resize-y border-0 bg-transparent px-1 py-1 text-[12.5px] leading-relaxed")}
                          rows={Math.min(3, Math.ceil(item.text.ne.length / 60))}
                          defaultValue={item.text.ne}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v && v !== item.text.ne) updateItem.mutate({ id: item.id, text_ne: v });
                          }}
                        />
                        <div className="flex flex-col gap-0.5">
                          <button type="button" aria-label="move up" disabled={i === 0} onClick={() => moveItem(cat, i, -1)}
                            className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--admin)_10%,transparent)] hover:text-[var(--admin-fg)] disabled:opacity-30">
                            <Icon n="chevron" className="h-3 w-3 -rotate-90" />
                          </button>
                          <button type="button" aria-label="move down" disabled={i === cat.items.length - 1} onClick={() => moveItem(cat, i, 1)}
                            className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--admin)_10%,transparent)] hover:text-[var(--admin-fg)] disabled:opacity-30">
                            <Icon n="chevron" className="h-3 w-3 rotate-90" />
                          </button>
                          <button type="button" aria-label="toggle active" onClick={() => updateItem.mutate({ id: item.id, is_active: !item.is_active })}
                            className={cn("rounded-md p-1 transition-colors hover:bg-[color-mix(in_srgb,var(--admin)_10%,transparent)]", item.is_active ? "text-[var(--ok,var(--brand-fg))]" : "text-[var(--ks-muted)]")}>
                            <Icon n={item.is_active ? "eye" : "eye-off"} className="h-3 w-3" />
                          </button>
                          <button type="button" aria-label="delete" onClick={() => deleteItem.mutate(item.id)}
                            className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] hover:text-[var(--crimson-fg)]">
                            <Icon n="close" className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {cat.items.length === 0 && (
                      <p className="py-3 text-center text-[12px] text-[var(--ks-muted)]">{p("यो वर्गमा अझै उद्देश्य छैनन्", "No objectives in this category yet")}</p>
                    )}
                  </div>

                  {/* add objective */}
                  <div className="mt-3 border-t border-dashed border-[var(--line)] pt-3">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
                      {p("नयाँ उद्देश्य थप्नुहोस् (नेपालीमा — '… गर्ने ।' भन्ने ढाँचामा)", "Add a new objective (Nepali, ending with '… गर्ने ।')")}
                    </p>
                    <div className="flex gap-2">
                      <textarea
                        className={cn(inputCls, "min-h-[52px] flex-1 resize-y text-[12.5px] leading-relaxed")}
                        placeholder={p("जस्तैः प्रचलित कानून बमोजिम … सञ्चालन गर्ने ।", "e.g. To operate … as permitted by law.")}
                        value={newItems[cat.id] ?? ""}
                        onChange={(e) => setNewItems((m) => ({ ...m, [cat.id]: e.target.value }))}
                      />
                      <Btn variant="primary" icon="plus" disabled={!(newItems[cat.id] ?? "").trim() || addItem.isPending}
                        onClick={() => doAddItem(cat.id)}>
                        {p("थप्नुहोस्", "Add")}
                      </Btn>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
        {filtered.length === 0 && !libQ.isLoading && (
          <Card className="p-8 text-center text-[13px] text-[var(--ks-muted)]">{p("कुनै वर्ग भेटिएन", "No categories found")}</Card>
        )}
      </div>
    </section>
  );
}
