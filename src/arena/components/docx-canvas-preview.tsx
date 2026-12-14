"use client";
/* ══════════════════════════════════════════════════════════════
   DOCX CANVAS PREVIEW — layout-preserving DOCX viewer for the
   Live Preview when a PDF bridge is unavailable (e.g. Cloudflare
   Workers Free). Renders the server-generated master DOCX in the
   browser with docx-preview so page size, margins, tables and
   page breaks match the Word document. Provides zoom / fit /
   expand controls like the PDF preview.
   ══════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Icon } from "@/arena/components/ui";

type ZoomMode = "page" | "width" | "custom";
const PAD = 20;
const MIN_PCT = 40;
const MAX_PCT = 250;
const NE_DIGITS = "०१२३४५६७८९";
const toNe = (n: number | string) => String(n).replace(/\d/g, (d) => NE_DIGITS[+d]);

export function DocxCanvasPreview({
  url,
  className,
  title,
  expandable = true,
  downloadName,
}: {
  url: string;
  className?: string;
  title?: string;
  expandable?: boolean;
  downloadName?: string;
}) {
  const { p, lang } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<ZoomMode>("page");
  const [customPct, setCustomPct] = useState(100);
  const [pct, setPct] = useState(100);
  const [pageCount, setPageCount] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [avail, setAvail] = useState({ w: 0, h: 0 });
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  const [contentH, setContentH] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setPageCount(0);
    setPageNo(1);
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Preview fetch failed (${res.status})`);
        const blob = await res.blob();
        if (cancelled) return;
        const host = hostRef.current;
        if (!host) return;
        host.innerHTML = "";
        const mod = await import("docx-preview");
        if (cancelled) return;
        await mod.renderAsync(blob, host, undefined, {
          className: "docx-preview",
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          experimental: false,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        });
        if (cancelled) return;
        const sections = Array.from(host.querySelectorAll("section.docx-preview")) as HTMLElement[];
        const first = sections[0];
        const w = first?.offsetWidth || 794;
        const h = first?.offsetHeight || 1123;
        for (const s of sections) {
          s.style.marginBottom = "16px";
          s.style.boxShadow = "0 18px 50px -18px rgba(15,23,42,.5)";
          s.style.marginLeft = "auto";
          s.style.marginRight = "auto";
        }
        const wrapper = host.querySelector(".docx-preview-wrapper") as HTMLElement | null;
        if (wrapper) {
          wrapper.style.padding = "0";
          wrapper.style.background = "transparent";
          wrapper.style.display = "block";
          wrapper.style.width = `${w}px`;
        }
        const totalH = wrapper?.offsetHeight || contentRef.current?.offsetHeight || (sections.length * (h + 16));
        setPageSize({ w, h });
        setContentH(totalH);
        setPageCount(sections.length || 1);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "DOCX preview failed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (hostRef.current) hostRef.current.innerHTML = "";
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(0, el.clientWidth - PAD * 2);
      const h = Math.max(0, el.clientHeight - PAD * 2);
      setAvail((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!pageSize.w || !avail.w) return;
    const fitWidth = avail.w / pageSize.w;
    const fitPage = Math.min(fitWidth, avail.h / pageSize.h);
    let scale = 1;
    if (mode === "page") scale = fitPage;
    else if (mode === "width") scale = fitWidth;
    else scale = fitWidth * (customPct / 100);
    scale = Math.max(0.2, Math.min(4, scale));
    setPct(Math.round((scale / fitWidth) * 100));
    const content = contentRef.current;
    const sizer = sizerRef.current;
    if (content && sizer) {
      content.style.transform = `scale(${scale})`;
      content.style.transformOrigin = "top left";
      const h = contentH || content.offsetHeight || pageSize.h;
      sizer.style.width = `${Math.ceil(pageSize.w * scale)}px`;
      sizer.style.height = `${Math.ceil(h * scale)}px`;
    }
  }, [pageSize, avail, mode, customPct, loading, contentH]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || pageCount <= 1) return;
    const onScroll = () => {
      const sections = hostRef.current?.querySelectorAll("section.docx-preview");
      if (!sections || sections.length === 0) return;
      const rect = el.getBoundingClientRect();
      let current = 1;
      sections.forEach((s, i) => {
        const r = (s as HTMLElement).getBoundingClientRect();
        if (r.top - rect.top <= rect.height * 0.4) current = i + 1;
      });
      setPageNo((n) => (n === current ? n : current));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [pageCount, loading]);

  const zoomBy = useCallback((delta: number) => {
    setCustomPct((c) => {
      const base = mode === "custom" ? c : pct;
      return Math.min(MAX_PCT, Math.max(MIN_PCT, base + delta));
    });
    setMode("custom");
  }, [mode, pct]);

  const download = useCallback(() => {
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName || "document.docx";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [url, downloadName]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const num = useCallback((n: number) => (lang === "ne" ? toNe(n) : String(n)), [lang]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1">
        <span className="min-w-[52px] text-center font-mono text-[10.5px] font-semibold text-[var(--ink)]">
          {pageCount > 1 ? `${p("पृष्ठ", "Page")} ${num(pageNo)} / ${num(pageCount)}` : p("DOCX", "DOCX")}
        </span>
      </div>
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
        <button onClick={() => zoomBy(-15)} aria-label={p("जुम घटाउनुहोस्", "Zoom out")} className="flex h-6 w-6 items-center justify-center rounded-md text-[13px] font-bold text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)]">−</button>
        <span className="min-w-[44px] text-center font-mono text-[10.5px] font-semibold text-[var(--ink)]">{num(pct)}%</span>
        <button onClick={() => zoomBy(15)} aria-label={p("जुम बढाउनुहोस्", "Zoom in")} className="flex h-6 w-6 items-center justify-center rounded-md text-[13px] font-bold text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)]">+</button>
      </div>
      <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
        <button onClick={() => setMode("page")} title={p("पूरा पृष्ठ", "Fit page")} className={cn("rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors", mode === "page" ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{p("पृष्ठ", "Fit page")}</button>
        <button onClick={() => setMode("width")} title={p("चौडाइ", "Fit width")} className={cn("rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors", mode === "width" ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{p("चौडाइ", "Fit width")}</button>
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <button onClick={download} title={p("DOCX डाउनलोड", "Download DOCX")} aria-label={p("DOCX डाउनलोड", "Download DOCX")} className="flex h-7 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 text-[10.5px] font-semibold text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]">
          <Icon n="file-down" className="h-3.5 w-3.5" /><span className="hidden sm:inline">DOCX</span>
        </button>
        {expandable && (
          <button onClick={() => setFull(true)} title={p("ठूलो पूर्वावलोकन", "Large preview")} aria-label={p("ठूलो पूर्वावलोकन", "Large preview")} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]">
            <Icon n="expand" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  const viewer = (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-2.5", className)}>
      {toolbar}
      <div ref={scrollRef} className="thin-scroll relative flex min-h-0 flex-1 flex-col overflow-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_9%,transparent)] p-5" role="document" aria-label={p("कागजातको पृष्ठ", "Document page")}>
        {error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <Icon n="warn" className="h-5 w-5 text-[var(--warn-fg)]" />
            <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{error}</p>
          </div>
        ) : (
          <>
            <div className="mx-auto my-auto flex min-w-full justify-center">
              <div ref={sizerRef} style={{ overflow: "hidden" }}>
                <div ref={contentRef} style={{ transformOrigin: "top left" }}>
                  <div ref={hostRef} />
                </div>
              </div>
            </div>
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--panel-solid)_72%,transparent)] backdrop-blur-[2px]">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
              </div>
            )}
          </>
        )}
      </div>
      {!loading && !error && (
        <p className="px-1 text-[10.5px] text-[var(--ks-muted)]">{p("PDF सर्वरमा उपलब्ध छैन — Word ढाँचाको प्रत्यक्ष पूर्वावलोकन (पृष्ठ/मार्जिन सहित)।", "PDF unavailable on this server — showing a layout-preserving Word preview (pages & margins).")}</p>
      )}
    </div>
  );

  return (
    <>
      {viewer}
      {full && (
        <div className="fixed inset-0 z-[97] flex items-center justify-center p-3 sm:p-6">
          <div className="absolute inset-0 cursor-pointer bg-black/70 backdrop-blur-sm anim-fade" onClick={() => setFull(false)} />
          <div className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3 shadow-2xl anim-sheet sm:p-4">
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <p className="min-w-0 flex-1 truncate font-display text-[13px] font-extrabold text-[var(--ink)]">{title ?? p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}</p>
              <button onClick={() => setFull(false)} aria-label={p("बन्द गर्नुहोस्", "Close")} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]">
                <Icon n="close" className="h-4 w-4" />
              </button>
            </div>
            <DocxCanvasPreview url={url} title={title} expandable={false} className="min-h-0" downloadName={downloadName} />
          </div>
        </div>
      )}
    </>
  );
}