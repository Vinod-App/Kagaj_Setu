"use client";
/* ══════════════════════════════════════════════════════════════
   DOCX HTML PREVIEW — Free-plan fallback for the Live Preview.

   Cloudflare Workers (Free) cannot run LibreOffice, so the server
   cannot produce the faithful PDF preview there. Instead the
   server renders the same master DOCX bytes (pure OOXML, always
   available) and the browser converts them to HTML with mammoth
   (see fetchMasterPreviewAny in lib/api/doc-hooks). The result is
   shown on an A4-like white page: layout is approximate vs. the
   printed Word file, but the live content preview works with no
   bridge and no paid plan. DOCX download remains the official
   output; a PDF preview appears automatically once a bridge /
   Containers renderer is configured.
   ══════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Icon } from "@/arena/components/ui";

export function DocxHtmlPreview({
  html,
  className,
  title,
}: {
  html: string;
  className?: string;
  title?: string;
}) {
  const { p } = useApp();
  const [full, setFull] = useState(false);

  const page = (
    <div
      className="docx-preview-content mx-auto w-full max-w-[820px] bg-white px-8 py-10 text-[14px] leading-[1.7] text-neutral-900 shadow-[0_18px_50px_-18px_rgba(15,23,42,.5)] [&_img]:max-w-full [&_p]:my-2 [&_table]:my-3 [&_table]:border-collapse [&_td]:border [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1"
      // mammoth output is generated from our own server-rendered DOCX
      // (auth-gated, nothing stored) — trusted in this preview context.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-2.5", className)}>
      <div className="flex items-center gap-2 px-0.5">
        <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[var(--ks-muted)]">
          {title ? `${title} · ` : ""}
          {p("DOCX पूर्वावलोकन (PDF सर्वरमा उपलब्ध छैन)", "DOCX preview (PDF not available on this server)")}
        </p>
        <button
          onClick={() => setFull(true)}
          aria-label={p("ठूलो हेर्नुहोस्", "Expand")}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-all hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
        >
          <Icon n="expand" className="h-4 w-4" />
        </button>
      </div>
      <div
        className="thin-scroll relative flex min-h-0 flex-1 flex-col overflow-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_9%,transparent)] p-5"
        role="document"
        aria-label={p("कागजात पृष्ठ", "Document page")}
      >
        <div className="mx-auto my-auto flex min-w-full w-max justify-center">{page}</div>
      </div>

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
            <div className="thin-scroll min-h-0 flex-1 overflow-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_9%,transparent)] p-5">
              {page}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
