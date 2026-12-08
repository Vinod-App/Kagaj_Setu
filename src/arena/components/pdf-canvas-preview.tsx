"use client";
/* ══════════════════════════════════════════════════════════════
   PDF CANVAS PREVIEW — a controlled pdf.js viewer for the Live
   Preview panel. Replaces the raw <iframe> that delegated to the
   browser's built-in PDF chrome (annotation tools, pages sidebar,
   uncontrolled zoom) which clipped the A4 page at the right edge.

   Every page is rendered to a <canvas> at a scale WE compute:
   · "fit page" (default) — the WHOLE page is always visible,
     centered with generous padding on both sides;
   · "fit width" — page spans the box, vertical scroll;
   · custom zoom (40–400 %) with +/− steppers.

   The canvas sits centered inside a padded, neutral canvas area so
   the generated page never touches the box borders — a clear
   indent on the right (and left) at every zoom. An expander opens
   a near-fullscreen reading view that shows the full page large.
   ══════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Icon } from "@/arena/components/ui";

type ZoomMode = "page" | "width" | "custom";

/** padding inside the canvas area (p-5 → 20px per side) */
const PAD = 20;
const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

const NE_DIGITS = "०१२३४५६७८९";
const toNe = (n: number | string) => String(n).replace(/\d/g, (d) => NE_DIGITS[+d]);

let workerConfigured = false;
async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    workerConfigured = true;
  }
  return pdfjs;
}

export function PdfCanvasPreview({
  url,
  className,
  /** header label shown in the fullscreen view */
  title,
  /** show the fullscreen expander button (default true) */
  expandable = true,
}: {
  url: string;
  className?: string;
  title?: string;
  expandable?: boolean;
}) {
  const { p, lang } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [mode, setMode] = useState<ZoomMode>("page");
  const [customPct, setCustomPct] = useState(100);
  const [pct, setPct] = useState(100); /* displayed zoom % (relative to fit-width) */
  const [avail, setAvail] = useState({ w: 0, h: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);

  /* ── load the document from the (blob) URL ─────────────────── */
  useEffect(() => {
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    setLoading(true);
    setError("");
    setPdfDoc(null);
    setPageCount(0);
    setPageNo(1);
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        doc = await pdfjs.getDocument({ url, isEvalSupported: false }).promise;
        if (cancelled) { void doc.destroy(); return; }
        setPdfDoc(doc);
        setPageCount(doc.numPages);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "PDF load failed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      void doc?.destroy();
    };
  }, [url]);

  /* ── track the canvas-area size (ResizeObserver) ───────────── */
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

  /* keep page in range when a new document has fewer pages */
  useEffect(() => { if (pageCount > 0 && pageNo > pageCount) setPageNo(1); }, [pageCount, pageNo]);

  /* ── render the current page at the computed scale ─────────── */
  useEffect(() => {
    if (!pdfDoc || avail.w <= 0 || avail.h <= 0) return;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNo);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const fitWidthScale = avail.w / base.width;
        let scale: number;
        if (mode === "page") scale = Math.min(fitWidthScale, avail.h / base.height);
        else if (mode === "width") scale = fitWidthScale;
        else scale = fitWidthScale * (customPct / 100);
        scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.floor(viewport.width);
        const cssH = Math.floor(viewport.height);
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        renderTaskRef.current?.cancel();
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const task = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) setPct(Math.round((scale / fitWidthScale) * 100));
      } catch (e) {
        /* RenderingCancelledException is expected on re-renders */
        const name = (e as { name?: string })?.name ?? "";
        if (!cancelled && name !== "RenderingCancelledException") {
          setError(e instanceof Error ? e.message : "Render failed");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [pdfDoc, pageNo, avail, mode, customPct]);

  /* ── zoom steppers: enter custom mode seeded from the
        percentage currently shown, then step ─────────────────── */
  const zoomBy = useCallback((delta: number) => {
    setCustomPct((c) => {
      const base = mode === "custom" ? c : pct;
      return Math.min(400, Math.max(40, base + delta));
    });
    setMode("custom");
  }, [mode, pct]);

  const openNative = useCallback(() => { window.open(url, "_blank"); }, [url]);

  /* close the large preview with Escape */
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const num = useCallback((n: number) => (lang === "ne" ? toNe(n) : String(n)), [lang]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* page navigation */}
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
        <button
          onClick={() => setPageNo((n) => Math.max(1, n - 1))}
          disabled={pageNo <= 1}
          aria-label={p("अघिल्लो पृष्ठ", "Previous page")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)] disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <Icon n="chevron" className="h-3.5 w-3.5 rotate-90" />
        </button>
        <span className="min-w-[52px] text-center font-mono text-[10.5px] font-semibold text-[var(--ink)]">
          {num(pageNo)} / {num(Math.max(pageCount, 1))}
        </span>
        <button
          onClick={() => setPageNo((n) => Math.min(pageCount, n + 1))}
          disabled={pageNo >= pageCount}
          aria-label={p("अर्को पृष्ठ", "Next page")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)] disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <Icon n="chevron" className="h-3.5 w-3.5 -rotate-90" />
        </button>
      </div>

      {/* zoom steppers */}
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
        <button
          onClick={() => zoomBy(-15)}
          aria-label={p("जुम घटाउनुहोस्", "Zoom out")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[13px] font-bold text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)]"
        >
          −
        </button>
        <span className="min-w-[44px] text-center font-mono text-[10.5px] font-semibold text-[var(--ink)]">{num(pct)}%</span>
        <button
          onClick={() => zoomBy(15)}
          aria-label={p("जुम बढाउनुहोस्", "Zoom in")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[13px] font-bold text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] hover:text-[var(--ink)]"
        >
          +
        </button>
      </div>

      {/* fit modes */}
      <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
        <button
          onClick={() => setMode("page")}
          title={p("पूरा पृष्ठ देखाउनुहोस्", "Show the whole page")}
          className={cn("rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors",
            mode === "page" ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}
        >
          {p("पृष्ठ", "Fit page")}
        </button>
        <button
          onClick={() => setMode("width")}
          title={p("चौडाइ मिलाउनुहोस्", "Fit the page width")}
          className={cn("rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors",
            mode === "width" ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "text-[var(--ks-muted)] hover:text[var(--ink)]")}
        >
          {p("चौडाइ", "Fit width")}
        </button>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          onClick={openNative}
          title={p("नयाँ ट्याबमा खोल्नुहोस्", "Open in a new tab")}
          aria-label={p("नयाँ ट्याबमा खोल्नुहोस्", "Open in a new tab")}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]"
        >
          <Icon n="external" className="h-3.5 w-3.5" />
        </button>
        {expandable && (
          <button
            onClick={() => setFull(true)}
            title={p("ठूलो पूर्वावलोकन", "Large preview")}
            aria-label={p("ठूलो पूर्वावलोकन", "Large preview")}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]"
          >
            <Icon n="expand" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-2.5", className)}>
      {toolbar}
      {/* my-auto centers vertically when the page is small and never
          clips when tall; mx-auto + w-max + min-w-full centers
          horizontally without losing the left edge to overflow — the
          page keeps a clear indent on BOTH sides of the box */}
      <div
        ref={scrollRef}
        className="thin-scroll relative flex min-h-0 flex-1 flex-col overflow-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_9%,transparent)] p-5"
        role="document"
        aria-label={p("कागजातको पृष्ठ", "Document page")}
      >
        {error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <Icon n="warn" className="h-5 w-5 text-[var(--warn-fg)]" />
            <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{error}</p>
          </div>
        ) : (
          <>
            <div className="mx-auto my-auto flex min-w-full w-max justify-center">
              <canvas ref={canvasRef} className="rounded-md bg-white shadow-[0_18px_50px_-18px_rgba(15,23,42,.5)]" />
            </div>
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--panel-solid)_72%,transparent)] backdrop-blur-[2px]">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
              </div>
            )}
          </>
        )}
      </div>

      {/* large preview overlay — the whole page at reading size.
          A separate instance mounted only while open (stable — it is
          the same imported component, not an inline wrapper). */}
      {full && (
        <div className="fixed inset-0 z-[97] flex items-center justify-center p-3 sm:p-6">
          <div className="absolute inset-0 cursor-pointer bg-black/70 backdrop-blur-sm anim-fade" onClick={() => setFull(false)} />
          <div className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3 shadow-2xl anim-sheet sm:p-4">
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <p className="min-w-0 flex-1 truncate font-display text-[13px] font-extrabold text-[var(--ink)]">
                {title ?? p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}
              </p>
              <button
                onClick={() => setFull(false)}
                aria-label={p("बन्द गर्नुहोस्", "Close")}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]"
              >
                <Icon n="close" className="h-4 w-4" />
              </button>
            </div>
            <PdfCanvasPreview url={url} title={title} expandable={false} className="min-h-0" />
          </div>
        </div>
      )}
    </div>
  );
}
