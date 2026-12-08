"use client";
/* ══════════════════════════════════════════════════════════════
   CERTIFIED COPY — document-type picker (प्रमाणित प्रतिलिपि)

   The shared four-option selection surface of the Certified Copy
   service: शेयर लगत / कम्पनी दर्ता प्रमाणपत्र / प्रबन्धपत्र / नियमावली.
   Rendered by the public service-detail page (pre-wizard selection
   that survives the login redirect through the ?docs= URL param)
   and by the wizard's own "Document type" step. The card IDS are
   stable; the printed document VALUES live in the template spec's
   requested_documents dropdown (the wizard maps ids → spec values
   so the choice can never drift from what the engine prints).
   Visual language follows the existing Arena choice screens.
   ══════════════════════════════════════════════════════════════ */
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Icon } from "@/arena/components/ui";

export interface CertifiedDocType {
  id: string;
  icon: string;
  title: { ne: string; en: string };
  sub: { ne: string; en: string };
  desc: { ne: string; en: string };
}

export const CERTIFIED_DOC_TYPES: CertifiedDocType[] = [
  {
    id: "share_register",
    icon: "book",
    title: { ne: "शेयर लगत", en: "Share Register" },
    sub: { ne: "अद्यावधिक शेयर लगत", en: "Updated share register" },
    desc: {
      ne: "कम्पनीको अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि।",
      en: "Certified copy of the company's updated share register.",
    },
  },
  {
    id: "reg_certificate",
    icon: "file-badge",
    title: { ne: "कम्पनी दर्ता प्रमाणपत्र", en: "Company Registration Certificate" },
    sub: { ne: "दर्ता प्रमाणपत्र", en: "Registration certificate" },
    desc: {
      ne: "कम्पनीको दर्ता प्रमाणपत्रको प्रमाणित प्रतिलिपि।",
      en: "Certified copy of the company's registration certificate.",
    },
  },
  {
    id: "moa",
    icon: "scroll",
    title: { ne: "प्रबन्धपत्र", en: "Memorandum of Association (MOA)" },
    sub: { ne: "प्रबन्धपत्र (MOA)", en: "MOA" },
    desc: {
      ne: "कम्पनीको प्रबन्धपत्रको प्रमाणित प्रतिलिपि।",
      en: "Certified copy of the company's Memorandum of Association.",
    },
  },
  {
    id: "aoa",
    icon: "notebook",
    title: { ne: "नियमावली", en: "Articles of Association (AOA)" },
    sub: { ne: "नियमावली (AOA)", en: "AOA" },
    desc: {
      ne: "कम्पनीको नियमावलीको प्रमाणित प्रतिलिपि।",
      en: "Certified copy of the company's Articles of Association.",
    },
  },
];

/** "share_register,moa" → ["share_register", "moa"] (URL param helper) */
export function parseDocIds(param: string | null | undefined): string[] {
  if (!param) return [];
  return param.split(",").map((s) => s.trim()).filter(Boolean);
}

export function CertifiedDocPicker({ selected, multiple, onToggle, onMultipleChange, error, heading }: {
  /** selected card ids */
  selected: string[];
  /** multi-select mode (single when false) */
  multiple: boolean;
  /** card click — single mode: replace the selection; multiple: toggle */
  onToggle: (id: string) => void;
  /** multiple-documents mode switch (undefined hides the toggle) */
  onMultipleChange?: (v: boolean) => void;
  /** validation error rendered under the grid */
  error?: string | null;
  /** optional heading block above the grid */
  heading?: React.ReactNode;
}) {
  const { p, lang } = useApp();
  return (
    <div>
      {heading}
      <div className="grid gap-4 sm:grid-cols-2">
        {CERTIFIED_DOC_TYPES.map((d) => {
          const on = selected.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onToggle(d.id)}
              aria-pressed={on}
              className={cn(
                "group relative flex flex-col gap-3 rounded-2xl border p-4 text-left transition-all duration-300",
                on
                  ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_18px_38px_-22px_var(--shadow-a)]"
                  : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300",
                    on ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] text-[var(--brand-fg)]",
                  )}
                >
                  <Icon n={d.icon} className="h-5 w-5" />
                </span>
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full border transition-all",
                    on ? "border-transparent bg-[var(--brand)] text-white" : "border-[var(--line-strong)]",
                  )}
                >
                  {on && <Icon n="check" className="h-3 w-3" sw={3.4} />}
                </span>
              </span>
              <span>
                <span className="block font-display text-[14.5px] font-extrabold text-[var(--ink)]">
                  {lang === "ne" ? d.title.ne : d.title.en}
                </span>
                <span className="mt-0.5 block text-[11.5px] font-semibold text-[var(--ks-muted)]">
                  {lang === "ne" ? d.sub.ne : d.sub.en}
                </span>
              </span>
              <span className="text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                {lang === "ne" ? d.desc.ne : d.desc.en}
              </span>
              <span
                className={cn(
                  "mt-auto flex items-center gap-2 rounded-xl border px-3 py-2 text-[11.5px] font-bold transition-all duration-300",
                  on ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--bg)] text-[var(--ks-muted)] group-hover:text-[var(--ink)]",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-[6px] border",
                    on ? "border-white/70 bg-white/20" : "border-[var(--line-strong)]",
                  )}
                >
                  {on && <Icon n="check" className="h-2.5 w-2.5" sw={3.4} />}
                </span>
                {on
                  ? p(multiple ? "छानियो" : "छानियो — अर्को चरणमा जानुहोस्", multiple ? "Selected" : "Selected — continue to the next step")
                  : p("यो छान्नुहोस्", "Choose this")}
              </span>
            </button>
          );
        })}
      </div>

      {/* multiple-documents mode switch */}
      {onMultipleChange && (
        <button
          type="button"
          onClick={() => onMultipleChange(!multiple)}
          aria-pressed={multiple}
          className={cn(
            "mt-4 flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all",
            multiple
              ? "border-[color-mix(in_srgb,var(--success)_40%,var(--line))] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]"
              : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]",
          )}
        >
          <span
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-all",
              multiple ? "border-transparent bg-[var(--success)] text-white" : "border-[var(--line-strong)]",
            )}
          >
            {multiple && <Icon n="check" className="h-3 w-3" sw={3.2} />}
          </span>
          <span>
            <span className="block text-[12.5px] font-bold text-[var(--ink)]">
              {p("एकभन्दा बढी कागजातको प्रतिलिपि चाहिन्छ?", "Need certified copies of more than one document?")}
            </span>
            <span className="mt-0.5 block text-[11px] text-[var(--ks-muted)]">
              {multiple
                ? p("बहु छनोट मोड खुला छ — कागजातहरु एकै निवेदनमा माग गर्न सकिन्छ।", "Multi-select is on — request several documents in one application.")
                : p("खोल्दा एउटै निवेदनमा धेरै कागजात छान्न मिल्छ।", "Turn on to select several documents in the same application.")}
            </span>
          </span>
        </button>
      )}

      {error && (
        <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
          {error}
        </p>
      )}
    </div>
  );
}
