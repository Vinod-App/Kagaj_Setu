"use client";
/* ══════════════════════════════════════════════════════════════
   COMPANY VAULT PICKER (shared by the bespoke service forms)

   The generic wizard shows this panel for spec-driven forms
   (`type: "company"`). Bespoke screens (liquidation / de-registration,
   MOA / AOA amendment, trademark, initial information & share
   distribution) keep their own form state, so they mount this
   component instead: it lists the visitor's companies, shows the
   selected profile summary and hands the identity values to the
   caller, which merges them into its own state without overwriting
   user edits.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from "react";
import { useApp } from "@/arena/lib/app";
import { useMyCompanies, useCompanyProfile } from "@/lib/api/doc-hooks";
import { Btn, Icon, inputCls } from "@/arena/components/ui";
import { cn } from "@/arena/utils/cn";
import { toNepaliDigits } from "@/lib/engine/nepali";

export interface CompanyVaultValues {
  company_name: string;
  company_name_en: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
}

/** Merge vault values into a form state NON-DESTRUCTIVELY: a field is
 *  filled only when it is empty or still holds the previous auto value,
 *  so user edits always win and switching the selected company refreshes
 *  untouched auto-filled fields. Keys absent from the form are ignored,
 *  which lets every screen share the same values object. */
export function mergeVaultValues<T extends object>(
  current: T,
  values: Partial<CompanyVaultValues>,
  lastAuto: Record<string, string>
): T {
  let changed = false;
  const next: Record<string, unknown> = { ...(current as Record<string, unknown>) };
  for (const [key, value] of Object.entries(values)) {
    const text = (value ?? "").trim();
    if (!text || !(key in next)) continue;
    const cur = String(next[key] ?? "").trim();
    if (cur === "" || cur === lastAuto[key]) {
      lastAuto[key] = text;
      if (cur !== text) {
        next[key] = text;
        changed = true;
      }
    }
  }
  return (changed ? (next as T) : current);
}

export function CompanyVaultPicker({
  value,
  onChange,
  onFill,
  className,
}: {
  /** selected company id (kept in screen-local state) */
  value: string;
  onChange: (id: string) => void;
  /** receives the selected company's identity values */
  onFill: (values: Partial<CompanyVaultValues>) => void;
  className?: string;
}) {
  const { p, navigate } = useApp();
  const { data: companies = [] } = useMyCompanies();
  const { data: profile } = useCompanyProfile(value || null);

  /* keep the latest callback without re-firing the fill effect */
  const fillRef = useRef(onFill);
  useEffect(() => {
    fillRef.current = onFill;
  }, [onFill]);

  useEffect(() => {
    if (!profile) return;
    const c = profile.company;
    const composed = [
      c.street_address,
      c.municipality,
      c.ward_no != null ? `${p("वडा", "Ward")} ${toNepaliDigits(c.ward_no)}` : null,
      c.district,
    ]
      .filter((x) => (x ?? "").toString().trim() !== "")
      .join(", ");
    const firstDirector = (profile.directors ?? [])[0];
    fillRef.current({
      company_name: (c.name_ne ?? "").trim() || (c.name_en ?? "").trim(),
      company_name_en: (c.name_en ?? "").trim(),
      registered_address: composed,
      reg_number: (c.registration_no ?? "").trim(),
      pan_number: (c.pan_vat_no ?? "").trim(),
      contact_no: String(firstDirector?.phone ?? "").trim(),
    });
  }, [profile, p]);

  return (
    <div
      data-company-vault-picker=""
      className={cn("rounded-xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] p-3", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Icon n="sparkles" className="h-4 w-4 text-[var(--brand-fg)]" />
          <p className="text-[12px] font-semibold text-[var(--ink)]">{p("भल्टबाट कम्पनी छान्नुहोस्", "Pick the company from your vault")}</p>
        </div>
        <Btn size="sm" variant="ghost" icon="building" onClick={() => navigate("/app/companies")}>{p("कम्पनी थप्नुहोस्", "Add company")}</Btn>
      </div>
      <select
        className={cn(inputCls, "mt-3")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={p("भल्टबाट कम्पनी छान्नुहोस्", "Pick the company from your vault")}
      >
        <option value="">{p("कम्पनी छान्नुहोस्…", "Select company…")}</option>
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name_en}{c.registration_no ? ` — ${c.registration_no}` : ""}
          </option>
        ))}
      </select>
      {value && profile && (
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11.5px] sm:grid-cols-4">
          {[
            [p("दर्ता नं.", "Reg. no."), profile.company.registration_no ?? "—"],
            ["PAN", profile.company.pan_vat_no ?? "—"],
            [p("ठेगाना", "Address"), [profile.company.municipality, profile.company.district].filter(Boolean).join(", ") || "—"],
            [p("शेयरधनी", "Shareholders"), toNepaliDigits(profile.shareholders.length)],
          ].map(([label, val], i) => (
            <p key={i}><span className="text-[var(--ks-muted)]">{label}: </span><span className="font-semibold text-[var(--ink)]">{val}</span></p>
          ))}
        </div>
      )}
    </div>
  );
}
