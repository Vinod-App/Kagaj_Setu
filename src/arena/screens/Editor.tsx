"use client";
/* ══════════════════════════════════════════════════════════════
   DOCUMENT EDITOR — Phase 4 §7
   Edit the generated document before exporting: rich text (bold /
   italic / underline), font size & family, alignment, paragraph
   spacing, page margins, undo/redo, autosave, version history —
   with a live A4 preview. Visual identity follows the preserved
   Arena AI wizard (same cards, buttons, type scale, A4 shell).

   MASTER-DOCX DOCUMENTS (e.g. प्रा.लि. कम्पनी दर्ता निवेदन) have
   no block content — every copy renders from the official Word
   master. Their edit mode is the dynamic form + the server-
   rendered official PDF document view (same engine the wizard
   uses), so the document is always visible while editing.
   ══════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { DocPreview } from "@/arena/components/doc-preview";
import { PdfCanvasPreview } from "@/arena/components/pdf-canvas-preview";
import { DocxCanvasPreview } from "@/arena/components/docx-canvas-preview";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import {
  useDocument, useDocumentContent, useSaveContent, useGenerateDocument, useDocumentFiles,
  useRestoreVersion, downloadDocFile, fetchMasterPreviewAny, saveDocumentData, useCompanyProfile,
} from "@/lib/api/doc-hooks";
import { useTemplate } from "@/lib/api/doc-hooks";
import { DynField, soleFounderRow, type Lang } from "@/arena/screens/Wizard";
import { isFieldVisible, type BlockStyle, type RenderedDocument, type ResolvedBlock, type FormData } from "@/lib/doc-engine";

/* blocks whose text the editor can edit */
type EditableBlock = Extract<ResolvedBlock, { text?: string } | { html?: string } | { items?: string[] }>;
const isEditable = (b: ResolvedBlock): b is EditableBlock =>
  ["title", "subtitle", "subject", "salutation", "paragraph", "numbered", "declaration"].includes(b.type);

const blockText = (b: EditableBlock): string => {
  if (b.type === "paragraph") return b.html;
  if (b.type === "numbered") return b.items.map((i, n) => `${n + 1}. ${i}`).join("<br/>");
  return b.text;
};

const applyText = (b: EditableBlock, html: string): ResolvedBlock => {
  if (b.type === "paragraph") return { ...b, html };
  if (b.type === "numbered") {
    const items = html.split(/<br\s*\/?>/i).map((s) => s.replace(/^\s*\d+[.、]\s*/, "").trim()).filter((s) => s !== "");
    return { ...b, items };
  }
  return { ...b, text: html } as ResolvedBlock;
};

const TOOL_BTN = "flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)] disabled:pointer-events-none disabled:opacity-40";

export default function Editor() {
  const { route, p, lang, toast, navigate } = useApp();
  const docId = route.parts[2] ?? null;
  const docQ = useDocument(docId);
  const doc = docQ.data ?? null;
  const saveContent = useSaveContent();
  const generate = useGenerateDocument();
  const restore = useRestoreVersion();
  const { data: files } = useDocumentFiles(docId);

  /* ── master-DOCX detection: the template spec carries masterDocx ── */
  const tplQ = useTemplate(doc?.template?.code ?? null);
  const spec = tplQ.data?.spec ?? null;
  const isMaster = !!spec?.masterDocx;

  /* company vault profile — powers the shareholder-name arrangement
     (import from vault / save to vault) while editing the form.
     Older drafts carry the vault pick inside field_data (company
     field) rather than on the document row — used as a fallback
     below, once formData is loaded. */
  const docCompanyId = doc?.company_id ?? null;

  /* ── content state (RenderedDocument clone — block documents) ── */
  const [content, setContent] = useState<RenderedDocument | null>(null);
  const [remount, setRemount] = useState(0);
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [histOpen, setHistOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const historyRef = useRef<RenderedDocument[]>([]);
  const futureRef = useRef<RenderedDocument[]>([]);
  const dirtyRef = useRef(false);

  const contentQ = useDocumentContent(docId);

  /* hydrate editor state from the server-resolved content once */
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current || !contentQ.data) return;
    loaded.current = true;
    setContent(contentQ.data);
    historyRef.current = [];
    futureRef.current = [];
  }, [contentQ.data]);

  const reloadContent = async () => {
    loaded.current = false;
    setContent(null);
    await contentQ.refetch();
  };

  /* ── master mode: form data (loaded from the current version) ── */
  const [formData, setFormData] = useState<FormData>({});
  const formLoaded = useRef(false);
  const formDirty = useRef(false);

  useEffect(() => {
    if (formLoaded.current || !isMaster || !doc?.versions) return;
    const current = doc.versions.find((v) => v.version_no === doc.current_version_no) ?? doc.versions[doc.versions.length - 1];
    if (current?.field_data && Object.keys(current.field_data).length > 0) setFormData(current.field_data);
    formLoaded.current = true;
  }, [isMaster, doc]);

  const setField = useCallback((key: string, value: unknown) => {
    formDirty.current = true;
    setFormData((d) => {
      const next: FormData = { ...d, [key]: value };
      /* single-company (एकल) mode: the sole-founder / sole-witness
         fields print only through the one synced shareholders row —
         rebuild it atomically with the edit so the founder table
         (and its witness column) never lags behind the form */
      const isSoleKey =
        key.startsWith("sole_founder_") || key.startsWith("sole_witness_");
      if (isSoleKey && String(d.entity_mode ?? "") === "single") {
        const row = soleFounderRow(next);
        if (row) next.shareholders = [row];
      }
      /* fiscal-year packs: editing the single audit_fiscal_year text
         field replaces the multi-year selection with just that year
         so generation/preview never expand a stale year list */
      if (key === "audit_fiscal_year") {
        const v = String(value ?? "").trim();
        next.audit_fiscal_years = v ? [v] : [];
      }
      return next;
    });
  }, []);

  /* company for the vault sync: the document row first, then the
     company field inside the loaded form data (older drafts) */
  const formCompanyId = typeof formData.company === "string" && formData.company.trim() !== "" ? formData.company : null;
  const companyId = docCompanyId ?? formCompanyId;
  const profileQ = useCompanyProfile(companyId);
  const profile = profileQ.data ?? null;

  /* master form autosave (debounced — same cadence as the wizard) */
  useEffect(() => {
    if (!isMaster || !docId || !formDirty.current) return;
    const timer = setTimeout(async () => {
      setSaveState("saving");
      try {
        await saveDocumentData(docId, formData);
        formDirty.current = false;
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [formData, isMaster, docId]);

  /* ── master mode: official PDF document view (live) ──
     renders from the R2 master DOCX with the CURRENT form data —
     exactly what generation produces, fonts and layout included. */
  const [masterUrl, setMasterUrl] = useState<string | null>(null);
  const [masterDocxUrl, setMasterDocxUrl] = useState<string | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterError, setMasterError] = useState<string>("");
  const masterUrlRef = useRef<string | null>(null);
  const masterDocxUrlRef = useRef<string | null>(null);
  const masterSeq = useRef(0);

  const masterReady = useMemo(() => {
    if (!spec?.masterDocx) return false;
    for (const b of spec.masterDocx.bindings) {
      const v = formData[b.fromField];
      if (b.repeatMode === "founderList") {
        if (!Array.isArray(v) || v.length === 0) return false;
        const col = b.founderNameColumn ?? "name_ne";
        if (!v.every((row) => String((row as Record<string, unknown>)?.[col] ?? "").trim() !== "")) return false;
      } else if (typeof v !== "string" || v.trim() === "") {
        return false;
      }
    }
    return true;
  }, [spec, formData]);

  useEffect(() => {
    if (!isMaster || !docId || !masterReady) return;
    const seq = ++masterSeq.current;
    const timer = setTimeout(async () => {
      setMasterBusy(true);
      setMasterError("");
      try {
        const preview = await fetchMasterPreviewAny(docId, formData);
        if (seq !== masterSeq.current) {
          URL.revokeObjectURL(preview.url);
          return;
        }
        if (preview.kind === "pdf") {
          if (masterUrlRef.current) URL.revokeObjectURL(masterUrlRef.current);
          if (masterDocxUrlRef.current) { URL.revokeObjectURL(masterDocxUrlRef.current); masterDocxUrlRef.current = null; }
          masterUrlRef.current = preview.url;
          setMasterUrl(preview.url);
          setMasterDocxUrl(null);
        } else {
          if (masterDocxUrlRef.current) URL.revokeObjectURL(masterDocxUrlRef.current);
          if (masterUrlRef.current) { URL.revokeObjectURL(masterUrlRef.current); masterUrlRef.current = null; }
          masterDocxUrlRef.current = preview.url;
          setMasterDocxUrl(preview.url);
          setMasterUrl(null);
        }
      } catch (e) {
        if (seq !== masterSeq.current) return;
        setMasterError(e instanceof Error ? e.message : "Preview failed");
      } finally {
        if (seq === masterSeq.current) setMasterBusy(false);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [isMaster, docId, masterReady, formData]);

  useEffect(() => () => {
    if (masterUrlRef.current) URL.revokeObjectURL(masterUrlRef.current);
    if (masterDocxUrlRef.current) URL.revokeObjectURL(masterDocxUrlRef.current);
  }, []);

  /* master visible fields (company picker is wizard-only, like the wizard's own list) */
  const masterFields = useMemo(
    () => (spec ? spec.fields.filter((f) => f.type !== "company" && isFieldVisible(f, formData)) : []),
    [spec, formData],
  );

  /* ── autosave (debounced — block content) ── */
  useEffect(() => {
    if (!content || !dirtyRef.current || !docId) return;
    const timer = setTimeout(async () => {
      setSaveState("saving");
      try {
        await saveContent.mutateAsync({ id: docId, content, changelog: "Editor save" });
        setSaveState("saved");
        dirtyRef.current = false;
      } catch {
        setSaveState("error");
      }
    }, 1400);
    return () => clearTimeout(timer);
  }, [content, docId, saveContent]);

  const update = useCallback((mutator: (draft: RenderedDocument) => void) => {
    setContent((prev) => {
      if (!prev) return prev;
      const next: RenderedDocument = JSON.parse(JSON.stringify(prev));
      mutator(next);
      historyRef.current = [...historyRef.current.slice(-24), prev];
      futureRef.current = [];
      dirtyRef.current = true;
      return next;
    });
  }, []);

  const undo = () => {
    if (historyRef.current.length === 0 || !content) return;
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, content];
    setContent(prev);
    dirtyRef.current = true;
    setRemount((r) => r + 1);
  };
  const redo = () => {
    if (futureRef.current.length === 0 || !content) return;
    const next = futureRef.current[futureRef.current.length - 1];
    futureRef.current = futureRef.current.slice(0, -1);
    historyRef.current = [...historyRef.current, content];
    setContent(next);
    dirtyRef.current = true;
    setRemount((r) => r + 1);
  };

  /* ── formatting toolbar ── */
  const exec = (cmd: string, value?: string) => {
    document.execCommand(cmd, false, value);
    commitSelected();
  };

  const commitSelected = useCallback(() => {
    if (selIdx === null || !content) return;
    const el = document.querySelector<HTMLElement>(`[data-block-idx="${selIdx}"]`);
    if (!el) return;
    const block = content.blocks[selIdx] as ResolvedBlock;
    if (!isEditable(block)) return;
    const updated = applyText(block, el.innerHTML);
    update((draft) => { draft.blocks[selIdx] = updated; });
  }, [selIdx, content, update]);

  const styleSelected = (patch: Partial<BlockStyle>) => {
    if (selIdx === null || !content) return;
    update((draft) => {
      const b = draft.blocks[selIdx] as ResolvedBlock & { style?: BlockStyle };
      b.style = { ...(b.style ?? {}), ...patch };
    });
  };

  const selected = selIdx !== null && content ? (content.blocks[selIdx] as ResolvedBlock & { style?: BlockStyle }) : null;
  const selStyle = selected?.style;

  const exportDoc = async (format: "pdf" | "docx" | "both") => {
    if (!docId) return;
    setExporting(true);
    try {
      if (isMaster) {
        /* persist the form data first so generation uses the edits */
        if (formDirty.current) {
          await saveDocumentData(docId, formData);
          formDirty.current = false;
        }
      } else if (content && dirtyRef.current) {
        await saveContent.mutateAsync({ id: docId, content, changelog: "Pre-export save" });
        dirtyRef.current = false;
      }
      const result = await generate.mutateAsync({ id: docId, format });
      if (result.warnings?.length) {
        toast(p("DOCX तयार — PDF यस सर्वरमा उपलब्ध छैन", "DOCX ready — PDF is not available on this server"), "warn");
      } else {
        toast(p("फाइल तयार — डाउनलोड सुरु", "File ready — download started"), "ok");
      }
      const first = result.files[0];
      if (first) void downloadDocFile(first.download_url, first.file_name);
    } catch (e) {
      const err = e as { status?: number; details?: { amount_npr?: number } };
      if (err?.status === 402) {
        toast(p("भुक्तानी बाँकी छ — विजार्डबाट भुक्तानी गर्नुहोस्", "Payment pending — pay from the wizard"), "warn");
      } else {
        toast(e instanceof Error ? e.message : p("निर्यात असफल", "Export failed"), "warn");
      }
    } finally {
      setExporting(false);
    }
  };

  const margins = content?.page.margins;
  const setMargin = (key: "top" | "right" | "bottom" | "left", value: number) => {
    if (!content) return;
    update((draft) => { draft.page.margins[key] = value; });
  };

  const filesList = files ?? [];

  /* ════════════════════════════════════════════════════════════
     RENDER
     ════════════════════════════════════════════════════════════ */
  if (!docId) return null;

  const docTitle = lang === "ne" ? (doc?.template?.title?.ne ?? doc?.title) : (doc?.template?.title?.en ?? doc?.title);

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("कागजात सम्पादक", "Document editor")}</p>
          <h1 className="mt-1 font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {docTitle}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            {doc?.doc_number && <span className="font-mono">{doc.doc_number}</span>}
            <Badge tone={doc?.status === "generated" ? "ok" : "muted"}>{doc?.status ?? "draft"}</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />v{doc?.current_version_no ?? 1}</span>
            {isMaster && (
              <Badge tone="brand"><Icon n="file-badge" className="h-3 w-3" />{p("आधिकारिक मूल ढाँचा", "Official master form")}</Badge>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11px] font-semibold">
            <span className={cn("h-1.5 w-1.5 rounded-full", saveState === "saving" ? "bg-[var(--warn)] anim-blink" : saveState === "saved" ? "bg-[var(--success)]" : saveState === "error" ? "bg-[var(--crimson)]" : "bg-[var(--ks-muted)]")} />
            <span className="text-[var(--ks-muted)]">
              {saveState === "saving" ? p("सुरक्षित गर्दै…", "Saving…") : saveState === "saved" ? p("स्वतः सुरक्षित", "Autosaved") : saveState === "error" ? p("असफल", "Save failed") : p("परिवर्तन पर्खँदै", "Awaiting changes")}
            </span>
          </div>
          <Btn size="sm" variant="outline" icon="history" onClick={() => setHistOpen((h) => !h)}>{p("संस्करण", "Versions")}</Btn>
          <Btn size="sm" variant="primary" icon="file-text" disabled={exporting} onClick={() => void exportDoc("pdf")}>{exporting ? "…" : "PDF"}</Btn>
          <Btn size="sm" variant="soft" icon="pen" disabled={exporting} onClick={() => void exportDoc("docx")}>DOCX</Btn>
          <Btn size="sm" variant="ghost" icon="chevron" className="[&_svg]:rotate-90" onClick={() => navigate("/app/documents")}>{p("मेरा कागजात", "My docs")}</Btn>
        </div>
      </div>

      {/* toolbar (block documents only) */}
      {!isMaster && (
        <Card className="p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button className={TOOL_BTN} onClick={undo} disabled={historyRef.current.length === 0} aria-label="Undo"><Icon n="undo" className="h-3.5 w-3.5" /></button>
            <button className={TOOL_BTN} onClick={redo} disabled={futureRef.current.length === 0} aria-label="Redo"><Icon n="redo" className="h-3.5 w-3.5" /></button>
            <span className="mx-1 h-6 w-px bg-[var(--line)]" />
            <button className={TOOL_BTN} onClick={() => exec("bold")} aria-label="Bold"><Icon n="bold" className="h-3.5 w-3.5" /></button>
            <button className={TOOL_BTN} onClick={() => exec("italic")} aria-label="Italic"><Icon n="italic" className="h-3.5 w-3.5" /></button>
            <button className={TOOL_BTN} onClick={() => exec("underline")} aria-label="Underline"><Icon n="underline" className="h-3.5 w-3.5" /></button>
            <span className="mx-1 h-6 w-px bg-[var(--line)]" />
            <select className={cn(inputCls, "h-8 w-[86px] px-2 py-0 text-[11.5px]")} value={selStyle?.fontSizePt ?? ""} onChange={(e) => styleSelected({ fontSizePt: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{p("आकार", "Size")}</option>
              {[9, 10, 11, 11.5, 12, 13, 14, 16, 18].map((s) => <option key={s} value={s}>{s} pt</option>)}
            </select>
            <select className={cn(inputCls, "h-8 w-[96px] px-2 py-0 text-[11.5px]")} value={selStyle?.fontFamily ?? ""} onChange={(e) => styleSelected({ fontFamily: (e.target.value || undefined) as BlockStyle["fontFamily"] })}>
              <option value="">{p("फन्ट", "Font")}</option>
              <option value="serif">Serif (नेपाली)</option>
              <option value="sans">Sans</option>
              <option value="mono">Mono</option>
            </select>
            <span className="mx-1 h-6 w-px bg-[var(--line)]" />
            <button className={cn(TOOL_BTN, selStyle?.align === "left" && "border-[var(--brand)] text-[var(--brand-fg)]")} onClick={() => styleSelected({ align: "left" })} aria-label="Align left"><Icon n="align-left" className="h-3.5 w-3.5" /></button>
            <button className={cn(TOOL_BTN, selStyle?.align === "center" && "border-[var(--brand)] text-[var(--brand-fg)]")} onClick={() => styleSelected({ align: "center" })} aria-label="Align center"><Icon n="align-center" className="h-3.5 w-3.5" /></button>
            <button className={cn(TOOL_BTN, selStyle?.align === "right" && "border-[var(--brand)] text-[var(--brand-fg)]")} onClick={() => styleSelected({ align: "right" })} aria-label="Align right"><Icon n="align-right" className="h-3.5 w-3.5" /></button>
            <button className={cn(TOOL_BTN, selStyle?.align === "justify" && "border-[var(--brand)] text-[var(--brand-fg)]")} onClick={() => styleSelected({ align: "justify" })} aria-label="Justify"><Icon n="align-justify" className="h-3.5 w-3.5" /></button>
            <span className="mx-1 h-6 w-px bg-[var(--line)]" />
            <select className={cn(inputCls, "h-8 w-[92px] px-2 py-0 text-[11.5px]")} value={selStyle?.lineHeight ?? ""} onChange={(e) => styleSelected({ lineHeight: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{p("तानाबीच", "Spacing")}</option>
              {[1.3, 1.5, 1.8, 2, 2.2].map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
            <span className="ml-auto flex items-center gap-2 text-[11px] text-[var(--ks-muted)]">
              {p("पृष्ठ सीमामार्जित (मिमी)", "Page margins (mm)")}
              {margins && (["top", "right", "bottom", "left"] as const).map((k) => (
                <input key={k} type="number" min={10} max={40} value={margins[k]}
                  onChange={(e) => setMargin(k, Number(e.target.value))}
                  aria-label={`${k} margin`}
                  className="w-14 rounded-lg border border-[var(--line)] bg-[var(--field)] px-1.5 py-1 text-center font-mono text-[11px] text-[var(--ink)] outline-none focus:border-[color-mix(in_srgb,var(--brand)_55%,var(--line))]" />
              ))}
            </span>
          </div>
          <p className="mt-2 text-[10.5px] text-[var(--ks-muted)]">
            {p("खण्डमा क्लिक गरी लेख्नुहोस् · टूलबारले छानिएको खण्डलाई ढाँचा दिन्छ", "Click a block to edit · the toolbar formats the selected block")}
          </p>
        </Card>
      )}

      {/* master notice */}
      {isMaster && (
        <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] p-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Icon n="file-badge" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
            <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-[var(--ink)]">
              {p(
                "यो कागजात आधिकारिक मूल ढाँचाबाट बन्छ — फारमका विवरण मिलाउँदा दायाँपट्टि त्यसै मूल कागजातको प्रत्यक्ष दृश्य अद्यावधिक हुन्छ।",
                "This document renders from the official master form — as you adjust the form details, the live official document view on the right updates itself.",
              )}
            </p>
          </div>
        </div>
      )}

      {/* version history */}
      {histOpen && (
        <Card className="p-5 anim-fade">
          <p className="font-display text-[13px] font-extrabold text-[var(--ink)]">{p("संस्करण इतिहास", "Version history")}</p>
          <ul className="mt-3 space-y-2">
            {(doc?.versions ?? []).slice().reverse().map((v) => (
              <li key={v.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5">
                <span className={cn("rounded-lg px-2 py-1 font-mono text-[10.5px] font-bold",
                  v.version_no === doc?.current_version_no ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "bg-[var(--panel-solid)] text-[var(--ks-muted)]")}>v{v.version_no}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{v.version_no === doc?.current_version_no ? p("हालको", "Current") : p("पुरानो", "Previous")}</p>
                  <p className="text-[10.5px] text-[var(--ks-muted)]">{new Date(v.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}</p>
                </div>
                {v.version_no !== doc?.current_version_no && (
                  <Btn size="sm" variant="ghost" onClick={async () => {
                    if (!docId) return;
                    await restore.mutateAsync({ id: docId, versionNo: v.version_no });
                    toast(p("फर्काइयो — पुनः लोड हुँदै", "Restored — reloading"), "info");
                    if (isMaster) {
                      /* reload form data from the restored version */
                      const fresh = await docQ.refetch();
                      const nd = fresh.data;
                      const cur = nd?.versions?.find((x) => x.version_no === nd.current_version_no);
                      setFormData(cur?.field_data ?? {});
                      formDirty.current = false;
                      setSaveState("idle");
                    } else {
                      await reloadContent();
                    }
                  }}>{p("रिस्टोर", "Restore")}</Btn>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* split: edit side + document view — master documents edit the
          dynamic form; block documents edit resolved blocks */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr] xl:items-start">
        {isMaster ? (
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Badge tone="admin"><Icon n="file-edit" className="h-3 w-3" />{p("निवेदन विवरण", "Form details")}</Badge>
              <span className="text-[11px] text-[var(--ks-muted)]">{p("परिवर्तन स्वतः सुरक्षित हुन्छ", "Changes autosave")}</span>
            </div>
            <div className="max-h-[72vh] overflow-y-auto thin-scroll pr-1">
              {tplQ.isLoading || docQ.isLoading ? (
                <div className="flex min-h-[300px] items-center justify-center text-[12.5px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</div>
              ) : spec ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {masterFields.map((f) => (
                    <DynField key={f.key} f={f} data={formData} set={setField} lang={lang as Lang} profile={profile} companyId={companyId} />
                  ))}
                </div>
              ) : (
                <div className="flex min-h-[300px] items-center justify-center text-center text-[12.5px] text-[var(--ks-muted)]">
                  {p("ढाँचा भेटिएन।", "Template not found.")}
                </div>
              )}
            </div>
          </Card>
        ) : (
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Badge tone="admin"><Icon n="file-edit" className="h-3 w-3" />{p("सम्पादनयोग्य सामग्री", "Editable content")}</Badge>
              <span className="text-[11px] text-[var(--ks-muted)]">{selIdx !== null ? p(`खण्ड ${selIdx + 1} छानिएको`, `Block ${selIdx + 1} selected`) : p("खण्ड छान्नुहोस्", "Select a block")}</span>
            </div>
            <div className="max-h-[72vh] space-y-2 overflow-y-auto thin-scroll pr-1">
              {content ? content.blocks.map((b, i) => {
                const editable = isEditable(b);
                const base = "rounded-xl px-3 py-2.5 text-[13px] leading-relaxed transition-all";
                const state = selIdx === i
                  ? "border-[color-mix(in_srgb,var(--brand)_50%,transparent)] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
                  : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_28%,var(--line))]";
                const style: React.CSSProperties = {
                  textAlign: (b as { style?: BlockStyle }).style?.align ?? (b.type === "paragraph" ? b.align : undefined),
                  fontSize: (b as { style?: BlockStyle }).style?.fontSizePt ? `${(b as { style?: BlockStyle }).style!.fontSizePt! * 1.25}px` : undefined,
                  lineHeight: (b as { style?: BlockStyle }).style?.lineHeight,
                  fontWeight: (b as { style?: BlockStyle }).style?.bold || (b.type === "title" || b.type === "subject" || b.type === "salutation") ? 700 : undefined,
                };
                return (
                  <div key={`${i}-${remount}`} className="group relative">
                    <span className="absolute -left-1 top-2 hidden -translate-x-full rounded-md bg-[var(--panel-solid)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--ks-muted)] shadow group-hover:block">{i + 1}</span>
                    {editable ? (
                      <div
                        data-block-idx={i}
                        contentEditable
                        suppressContentEditableWarning
                        spellCheck={false}
                        onFocus={() => setSelIdx(i)}
                        onBlur={commitSelected}
                        onKeyUp={(e) => { if (e.key === "Escape") (e.target as HTMLElement).blur(); }}
                        onInput={() => { /* live preview refresh handled on blur + below */ }}
                        className={cn(base, state, "cursor-text outline-none")}
                        style={style}
                        dangerouslySetInnerHTML={{ __html: blockText(b as EditableBlock) }}
                      />
                    ) : (
                      <div
                        onFocus={() => setSelIdx(i)}
                        tabIndex={0}
                        className={cn(base, state, "cursor-default opacity-90")}
                        style={style}
                      >
                        {b.type === "spacer" ? <span className="text-[10px] uppercase tracking-widest text-[var(--ks-muted)]">· · ·</span>
                          : b.type === "pageBreak" ? <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--ks-muted)]">— पृष्ठ विभाजन / page break —</span>
                          : b.type === "divider" ? <span className="block h-px bg-[var(--line-strong)]" />
                          : b.type === "signatures" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{p("हस्ताक्षर क्षेत्र", "Signature area")} · {b.slots.map((s) => s.name).filter(Boolean).join(" / ")}</span>
                          : b.type === "witnesses" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{p("साक्षी क्षेत्र", "Witness area")} · {b.slots.map((s) => [s.name, s.address].filter(Boolean).join(" · ")).filter(Boolean).join(" / ")}</span>
                          : b.type === "meta" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{b.rows.map((r) => `${r.label ?? ""} ${r.text}`.trim()).filter(Boolean).join(" · ")}</span>
                          : b.type === "fieldTable" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{b.rows.map((r) => `${r.label}: ${r.text}`).join(" · ")}</span>
                          : b.type === "repeatTable" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{p("तालिका", "Table")} · {b.columns.map((c) => c.label).join(" | ")} ({b.rows.length} {p("पंक्ति", "rows")})</span>
                          : b.type === "annexList" ? <span className="text-[11.5px] text-[var(--ks-muted)]">{b.title}: {b.items.join(" · ")}</span>
                          : null}
                      </div>
                    )}
                  </div>
                );
              }) : (
                <div className="flex min-h-[300px] items-center justify-center text-[12.5px] text-[var(--ks-muted)]">
                  {docQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कागजात सामग्री उपलब्ध छैन — पहिले विजार्डबाट बनाउनुहोस्।", "No content — generate the document from the wizard first.")}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* document view */}
        <div className="xl:sticky xl:top-20">
          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2">
              {isMaster ? (
                <Badge tone="brand"><span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] anim-blink" />{p("मूल कागजात दृश्य", "Official document view")}</Badge>
              ) : (
                <Badge tone="brand"><span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] anim-blink" />{p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}</Badge>
              )}
              <span className="text-[11px] text-[var(--ks-muted)]">A4 · {p("प्रिन्ट-मिल्दो", "print-faithful")}</span>
            </div>
            {isMaster ? (
              <div className="flex max-h-[72vh] min-h-[420px] flex-col overflow-hidden rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] p-3">
                {masterUrl ? (
                  <PdfCanvasPreview
                    url={masterUrl}
                    title={docTitle}
                    className="min-h-0 flex-1"
                  />
                ) : masterDocxUrl ? (
                  <DocxCanvasPreview url={masterDocxUrl} title={docTitle} className="min-h-0 flex-1" downloadName={(docTitle || "document") + ".docx"} />
                ) : masterError ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                    <Icon n="warn" className="h-5 w-5 text-[var(--warn-fg)]" />
                    <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{masterError}</p>
                    <p className="text-[11.5px] text-[var(--ks-muted)]">{p("विवरण पूरा गरेर पुनः प्रयास गर्नुहोस्।", "Complete the details and it will retry automatically.")}</p>
                  </div>
                ) : masterReady ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
                    <p className="text-[12px] text-[var(--ks-muted)]">{p("मूल ढाँचाबाट कागजात बनाइँदै…", "Rendering the official document…")}</p>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                    <Icon n="landmark" className="h-5 w-5 text-[var(--brand-fg)]" />
                    <p className="text-[12.5px] text-[var(--ks-muted)]">{p("आवश्यक विवरण भर्दा मूल ढाँचाको कागजात दृश्य यहाँ देखिन्छ।", "Fill the required details — the official document view appears here.")}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="max-h-[72vh] overflow-y-auto thin-scroll rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] p-3">
                {content ? <DocPreview doc={content} /> : (
                  <div className="flex min-h-[420px] items-center justify-center text-[12.5px] text-[var(--ks-muted)]">…</div>
                )}
              </div>
            )}
            {filesList.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {filesList.map((f) => (
                  <button key={f.id} onClick={() => void downloadDocFile(f.download_url, f.file_name)}
                    className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2 text-[12px] font-semibold text-[var(--ink)] transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]">
                    <Icon n="file-down" className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                    {f.format.toUpperCase()} · {(f.size_bytes / 1024).toFixed(0)} KB
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
