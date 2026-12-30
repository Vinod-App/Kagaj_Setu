"use client";
/* ═══════════════════════════════════════════════════════════════
   Public to Private Conversion (पब्लिकबाट प्राइभेट कम्पनीमा परिणत)
   Dedicated 4-step wizard + Intro screen + Live 3-page A4 preview
   + Import Company + Save Draft + Kalimati .docx download.

   Matches Public_to_Private_Conversion_Template-v2.docx /
   Public_to_Private_Conversion_Pack-v2.docx (Companies Act 2063,
   Section 14 & Section 21).

   Self-contained screen: does NOT touch any other service card,
   route, wizard step, template, or existing function.
   ═══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { asRecordArray, asText } from "@/arena/lib/bespoke-services";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { useMyCompanies, useCompanyProfile, useDocument, saveDocumentData } from "@/lib/api/doc-hooks";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ── Font stack (Kalimati first, matching the generated .docx) ── */
const PREVIEW_FONT =
  "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

const DRAFT_KEY = "ks:draft:public-to-private:v1";
const PAPER_W = 680; /* A4 preview base width in px */

/* ── Types ──────────────────────────────────────────────────── */
interface ShareholderRow {
  id: string;
  name: string; /* शेयरधनीको नाम, थर */
  role: string; /* पद (Role — NOT share count) */
}

interface ClauseRow {
  id: string;
  locked?: boolean;
  label?: string;
  old_text: string;
  new_text: string;
  reason: string;
}

interface P2pForm {
  /* Step 1 — Company & Filing Metadata */
  old_company_name: string;
  new_company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  ocr_address: string;
  fiscal_year: string;
  dispatch_no: string;
  app_date: string;
  /* Step 2 — EGM & Capital Details */
  egm_date: string;
  egm_time: string;
  shareholder_count: string;
  paid_capital: string;
  old_capital_clause: string;
  new_capital_clause: string;
  chairperson_name: string;
  chairperson_role: string;
  /* Step 3 — Attending Shareholders / Officers (Role, NOT share count) */
  shareholders: ShareholderRow[];
  /* Step 4 — Optional custom rows added to the comparative tables */
  moa_custom: ClauseRow[];
  aoa_custom: ClauseRow[];
  /* Optional overrides for the 3 standard MOA/AOA rows */
  moa_old_1?: string;
  moa_new_1?: string;
  moa_reason_1?: string;
  moa_old_4?: string;
  moa_new_4?: string;
  moa_reason_4?: string;
  moa_old_6?: string;
  moa_new_6?: string;
  moa_reason_6?: string;
  aoa_old_1?: string;
  aoa_new_1?: string;
  aoa_reason_1?: string;
  aoa_old_4?: string;
  aoa_new_4?: string;
  aoa_reason_4?: string;
  aoa_old_20?: string;
  aoa_new_20?: string;
  aoa_reason_20?: string;
}

let _rowUid = 0;
const uid = () => `p2p_${++_rowUid}`;

function defaultForm(): P2pForm {
  const today = formatBsFull(todayBs());
  return {
    old_company_name: "",
    new_company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    ocr_address: "त्रिपुरेश्वर, काठमाडौं",
    fiscal_year: "२०८३/८४",
    dispatch_no: "",
    app_date: today,
    egm_date: today,
    egm_time: "बिहान ११:००",
    shareholder_count: "",
    paid_capital: "",
    old_capital_clause: "",
    new_capital_clause: "",
    chairperson_name: "",
    chairperson_role: "अध्यक्ष",
    shareholders: [
      { id: uid(), name: "", role: "अध्यक्ष" },
      { id: uid(), name: "", role: "संचालक" },
      { id: uid(), name: "", role: "शेयरधनी" },
    ],
    moa_custom: [],
    aoa_custom: [],
  };
}

function suggestPrivateName(oldName: string): string {
  const trimmed = oldName.trim();
  if (!trimmed) return "";
  if (/प्रा\.?\s*लि\.?|प्राइभेट लिमिटेड|Pvt\.?\s*Ltd\.?/i.test(trimmed)) return trimmed;
  if (/पब्लिक लिमिटेड/i.test(trimmed)) {
    return trimmed.replace(/पब्लिक लिमिटेड/gi, "प्राइभेट लिमिटेड");
  }
  if (/Public\s*Limited/i.test(trimmed)) {
    return trimmed.replace(/Public\s*Limited/gi, "Private Limited");
  }
  if (/लिमिटेड$/i.test(trimmed)) {
    return trimmed.replace(/लिमिटेड$/i, "प्राइभेट लिमिटेड");
  }
  if (/लि\.?$/i.test(trimmed)) {
    return trimmed.replace(/लि\.?$/i, "प्रा.लि.");
  }
  return `${trimmed} प्रा.लि.`;
}

const orDots = (v: string | undefined | null) => (v && v.trim() ? v.trim() : "………");

function buildMoaRows(f: P2pForm) {
  const oldName = orDots(f.old_company_name);
  const newName = orDots(f.new_company_name);
  const standard = [
    {
      id: "moa-1",
      label: "दफा १ (कम्पनीको नाम)",
      old_text:
        f.moa_old_1 ?? `दफा 1 (कम्पनीको नाम): यस कम्पनीको नाम '${oldName}' रहनेछ ।`,
      new_text:
        f.moa_new_1 ?? `दफा 1 (कम्पनीको नाम): यस कम्पनीको नाम '${newName}' रहनेछ ।`,
      reason:
        f.moa_reason_1 ?? `पब्लिक लिमिटेड कम्पनीबाट प्राइभेट लिमिटेड कम्पनीमा परिणत भएकोले ।`,
    },
    {
      id: "moa-4",
      label: "दफा ४ (कम्पनीको प्रकार)",
      old_text:
        f.moa_old_4 ?? `दफा 4 (कम्पनीको प्रकार): यो कम्पनी एक पब्लिक लिमिटेड कम्पनी हुनेछ ।`,
      new_text:
        f.moa_new_4 ?? `दफा 4 (कम्पनीको प्रकार): यो कम्पनी एक प्राइभेट लिमिटेड कम्पनी हुनेछ ।`,
      reason:
        f.moa_reason_4 ?? `कम्पनी ऐन, 2063 को दफा 14 बमोजिम परिणत गरिएकोले ।`,
    },
    {
      id: "moa-6",
      label: "दफा ६ (शेयर पूँजी)",
      old_text:
        f.moa_old_6 ?? `दफा 6 (शेयर पूँजी): ${orDots(f.old_capital_clause)}`,
      new_text:
        f.moa_new_6 ?? `दफा 6 (शेयर पूँजी): ${orDots(f.new_capital_clause)}`,
      reason:
        f.moa_reason_6 ?? `प्राइभेट कम्पनीको पूँजी संरचना अनुरुप अद्यावधिक गर्न ।`,
    },
  ];
  return [
    ...standard,
    ...f.moa_custom.map((r, i) => ({
      id: r.id,
      label: `थप दफा ${toNepaliDigits(i + 1)}`,
      old_text: r.old_text,
      new_text: r.new_text,
      reason: r.reason,
    })),
  ];
}

function buildAoaRows(f: P2pForm) {
  const oldName = orDots(f.old_company_name);
  const newName = orDots(f.new_company_name);
  const standard = [
    {
      id: "aoa-1",
      label: "नियम १ (नाम)",
      old_text:
        f.aoa_old_1 ?? `नियम 1 (नाम): यस कम्पनीको नाम '${oldName}' रहनेछ ।`,
      new_text:
        f.aoa_new_1 ?? `नियम 1 (नाम): यस कम्पनीको नाम '${newName}' रहनेछ ।`,
      reason: f.aoa_reason_1 ?? `पब्लिकबाट प्राइभेटमा परिणत भएकोले ।`,
    },
    {
      id: "aoa-4",
      label: "नियम ४ (शेयरधनीको संख्या र हस्तान्तरण)",
      old_text:
        f.aoa_old_4 ??
        `नियम 4 (शेयरधनीको संख्या र हस्तान्तरण): पब्लिक कम्पनीको रुपमा शेयर सार्वजनिक रुपमा खरिद बिक्री हुन सक्नेछ र शेयरधनीको अधिकतम संख्या तोकिने छैन ।`,
      new_text:
        f.aoa_new_4 ??
        `नियम 4 (शेयरधनीको संख्या र हस्तान्तरण): शेयरधनीको अधिकतम संख्या प्रचलित ऐन बमोजिम 101 जनामा सीमित हुनेछ र संचालक समितिको स्वीकृति बिना शेयर हस्तान्तरण गर्न पाइने छैन ।`,
      reason:
        f.aoa_reason_4 ??
        `कम्पनी ऐन, 2063 को दफा 9 बमोजिम प्राइभेट कम्पनीको कानूनी शर्त समावेश गर्न ।`,
    },
    {
      id: "aoa-20",
      label: "नियम २० (संचालक समिति)",
      old_text:
        f.aoa_old_20 ??
        `नियम 20 (संचालक समिति): कम्तीमा 3 जना र बढीमा 11 जना संचालक रहनेछन् (कम्तीमा 1 जना स्वतन्त्र संचालक सहित) ।`,
      new_text:
        f.aoa_new_20 ??
        `नियम 20 (संचालक समिति): नियमावलीमा तोकिए बमोजिम 1 जना देखि 11 जनासम्म संचालक रहनेछन् ।`,
      reason:
        f.aoa_reason_20 ?? `प्राइभेट कम्पनीको संचालक समिति संरचना अनुरुप मिलाउन ।`,
    },
  ];
  return [
    ...standard,
    ...f.aoa_custom.map((r, i) => ({
      id: r.id,
      label: `थप नियम ${toNepaliDigits(i + 1)}`,
      old_text: r.old_text,
      new_text: r.new_text,
      reason: r.reason,
    })),
  ];
}

/* Rebuild the editable form from a saved document's field_data payload.
   Standard MOA/AOA rows that still equal their derived defaults stay
   automatic; edited/overridden ones are restored as explicit overrides. */
function hydrateP2p(raw: Record<string, unknown>): P2pForm {
  const next = defaultForm();
  next.old_company_name = asText(raw.old_company_name);
  next.new_company_name = asText(raw.new_company_name);
  next.registered_address = asText(raw.registered_address);
  next.reg_number = asText(raw.reg_number);
  next.pan_number = asText(raw.pan_number);
  next.contact_no = asText(raw.contact_no);
  next.ocr_address = asText(raw.ocr_address) || next.ocr_address;
  next.fiscal_year = asText(raw.fiscal_year) || next.fiscal_year;
  next.dispatch_no = asText(raw.dispatch_no);
  next.app_date = asText(raw.app_date) || next.app_date;
  next.egm_date = asText(raw.egm_date) || next.egm_date;
  next.egm_time = asText(raw.egm_time) || next.egm_time;
  next.shareholder_count = asText(raw.shareholder_count);
  next.paid_capital = asText(raw.paid_capital);
  next.old_capital_clause = asText(raw.old_capital_clause);
  next.new_capital_clause = asText(raw.new_capital_clause);
  next.chairperson_name = asText(raw.chairperson_name);
  next.chairperson_role = asText(raw.chairperson_role) || next.chairperson_role;

  const shRaw = asRecordArray(raw.shareholders);
  if (shRaw.length >= 1) {
    next.shareholders = shRaw.map((r) => ({
      id: uid(),
      name: asText(r.name),
      role: asText(r.role),
    }));
  }

  const moaRows = asRecordArray(raw.moa_rows).map((r) => ({
    old_text: asText(r.old_text),
    new_text: asText(r.new_text),
    reason: asText(r.reason),
  }));
  const aoaRows = asRecordArray(raw.aoa_rows).map((r) => ({
    old_text: asText(r.old_text),
    new_text: asText(r.new_text),
    reason: asText(r.reason),
  }));

  next.moa_custom = [];
  next.aoa_custom = [];
  const defaultMoa = buildMoaRows(next);
  const defaultAoa = buildAoaRows(next);
  const target = next as unknown as Record<string, string | undefined>;
  (["1", "4", "6"] as const).forEach((key, i) => {
    const row = moaRows[i];
    const def = defaultMoa[i];
    if (
      row &&
      (row.old_text.trim() !== def.old_text.trim() ||
        row.new_text.trim() !== def.new_text.trim() ||
        row.reason.trim() !== def.reason.trim())
    ) {
      target[`moa_old_${key}`] = row.old_text;
      target[`moa_new_${key}`] = row.new_text;
      target[`moa_reason_${key}`] = row.reason;
    }
  });
  (["1", "4", "20"] as const).forEach((key, i) => {
    const row = aoaRows[i];
    const def = defaultAoa[i];
    if (
      row &&
      (row.old_text.trim() !== def.old_text.trim() ||
        row.new_text.trim() !== def.new_text.trim() ||
        row.reason.trim() !== def.reason.trim())
    ) {
      target[`aoa_old_${key}`] = row.old_text;
      target[`aoa_new_${key}`] = row.new_text;
      target[`aoa_reason_${key}`] = row.reason;
    }
  });
  next.moa_custom = moaRows.slice(3).map((r) => ({ id: uid(), ...r }));
  next.aoa_custom = aoaRows.slice(3).map((r) => ({ id: uid(), ...r }));
  return next;
}

/* ── Import Company Panel ───────────────────────────────────── */
function ImportCompanyBar({
  selectedId,
  onSelect,
  onImport,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  onImport: (patch: Partial<P2pForm>) => void;
}) {
  const { p, navigate, toast } = useApp();
  const { data: companies = [] } = useMyCompanies();
  const { data: profile, isFetching } = useCompanyProfile(selectedId || null);

  const handleApply = () => {
    if (!profile) return;
    const c = profile.company;
    const oldName = (c.name_ne ?? "").trim() || (c.name_en ?? "").trim();
    const addr = [
      c.street_address,
      c.municipality,
      c.ward_no != null ? `वडा ${toNepaliDigits(c.ward_no)}` : null,
      c.district,
    ]
      .filter((x) => (x ?? "").toString().trim() !== "")
      .join(", ");

    const directors = profile.directors ?? [];
    const shareholders = profile.shareholders ?? [];
    const firstDir = directors[0];
    const chairName =
      (firstDir?.full_name ?? "").trim() ||
      (shareholders[0]?.full_name ?? "").trim();
    const chairRole = (firstDir?.position ?? "").trim() || "अध्यक्ष";
    const contactNo = String(firstDir?.phone ?? "").trim();

    /* Build attendance rows strictly with Name + Role (NEVER share count) */
    const importedRows: ShareholderRow[] = [];
    const seen = new Set<string>();
    for (const d of directors) {
      const nm = (d.full_name ?? "").trim();
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      importedRows.push({
        id: uid(),
        name: nm,
        role: (d.position ?? "").trim() || "संचालक",
      });
    }
    for (const sh of shareholders) {
      const nm = (sh.full_name ?? "").trim();
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      importedRows.push({ id: uid(), name: nm, role: "शेयरधनी" });
    }
    while (importedRows.length < 3) {
      importedRows.push({
        id: uid(),
        name: "",
        role: importedRows.length === 0 ? "अध्यक्ष" : importedRows.length === 1 ? "संचालक" : "शेयरधनी",
      });
    }

    const paidCapRaw =
      c.paid_up_capital != null ? String(c.paid_up_capital) : "";

    onImport({
      ...(oldName ? { old_company_name: oldName } : {}),
      ...(oldName ? { new_company_name: suggestPrivateName(oldName) } : {}),
      ...(addr ? { registered_address: addr } : {}),
      ...(c.registration_no ? { reg_number: c.registration_no.trim() } : {}),
      ...(c.pan_vat_no ? { pan_number: c.pan_vat_no.trim() } : {}),
      ...(contactNo ? { contact_no: contactNo } : {}),
      ocr_address: "त्रिपुरेश्वर, काठमाडौं",
      ...(paidCapRaw ? { paid_capital: paidCapRaw } : {}),
      ...(shareholders.length > 0
        ? { shareholder_count: toNepaliDigits(shareholders.length) }
        : {}),
      ...(chairName ? { chairperson_name: chairName } : {}),
      ...(chairRole ? { chairperson_role: chairRole } : {}),
      shareholders: importedRows,
    });
    toast(
      p(
        "कम्पनीको विवरण आयात भयो — सबै फिल्ड आवश्यक परेमा सम्पादन गर्न सकिन्छ।",
        "Company details imported — every field can still be edited manually."
      ),
      "ok"
    );
  };

  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon n="building" className="h-4 w-4 text-[var(--brand-fg)]" />
          <p className="text-[12.5px] font-bold text-[var(--ink)]">
            {p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
          </p>
        </div>
        <Btn size="sm" variant="ghost" icon="plus" onClick={() => navigate("/app/companies")}>
          {p("नयाँ कम्पनी थप्नुहोस्", "Add company")}
        </Btn>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <select
          className={cn(inputCls, "min-w-[220px] flex-1")}
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
          aria-label="Import Company"
        >
          <option value="">
            {companies.length > 0
              ? p("भल्टबाट कम्पनी छान्नुहोस्…", "Select a saved company…")
              : p("कुनै सुरक्षित कम्पनी भेटिएन", "No saved companies found")}
          </option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {(c.name_ne || c.name_en) + (c.registration_no ? ` — ${c.registration_no}` : "")}
            </option>
          ))}
        </select>
        <Btn
          size="sm"
          variant="primary"
          icon="download"
          disabled={!selectedId || !profile || isFetching}
          onClick={handleApply}
        >
          {isFetching
            ? p("लोड हुँदै…", "Loading…")
            : p("विवरण भर्नुहोस्", "Import Company")}
        </Btn>
      </div>
    </div>
  );
}

/* ── Shared Preview Letterhead ───────────────────────────────── */
function PreviewLetterhead({ f }: { f: P2pForm }) {
  return (
    <div className="mb-4 border-b-2 border-double border-black pb-2 text-center">
      <div className="text-[18px] font-bold leading-snug text-black">
        {orDots(f.old_company_name)}
      </div>
      <div className="mt-0.5 text-[10.5px] text-black">
        (नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)
      </div>
      <div className="mt-0.5 text-[11.5px] font-semibold text-black">
        ठेगानाः {orDots(f.registered_address)}
      </div>
      <div className="mt-0.5 text-[10.5px] text-black">
        कम्पनी दर्ता नं. {orDots(f.reg_number)} | स्थायी लेखा नं. (PAN): {orDots(f.pan_number)} | सम्पर्कः {orDots(f.contact_no)}
      </div>
    </div>
  );
}

function PreviewSignature({
  heading,
  date,
  f,
}: {
  heading: string;
  date: string;
  f: P2pForm;
}) {
  return (
    <div className="mt-8 grid grid-cols-2 gap-6 text-[11.5px] text-black">
      <div className="pt-8">
        <div>..........................................</div>
        <div className="mt-1 font-bold">(कम्पनीको छाप)</div>
      </div>
      <div className="pl-6">
        <div className="font-bold">{heading}</div>
        <div className="mt-7">..........................................</div>
        <div className="mt-1 font-bold">नामः {orDots(f.chairperson_name)}</div>
        <div>पदः {orDots(f.chairperson_role || "अध्यक्ष")}</div>
        <div>मितिः {orDots(date)}</div>
      </div>
    </div>
  );
}

/* ── Live Preview Paper Wrapper ─────────────────────────────── */
function Paper({
  children,
  pageNo,
}: {
  children: React.ReactNode;
  pageNo: number;
}) {
  return (
    <div
      data-p2p-page={pageNo}
      className="mx-auto mb-6 bg-white p-10 text-black shadow-[0_8px_30px_rgba(0,0,0,0.16)] ring-1 ring-black/10"
      style={{
        width: `${PAPER_W}px`,
        minHeight: "940px",
        fontFamily: PREVIEW_FONT,
        lineHeight: 1.65,
      }}
    >
      {children}
    </div>
  );
}

/* ── Page 1 Preview (CAMIS Application) ─────────────────────── */
function PreviewPage1({ f }: { f: P2pForm }) {
  const ocr = orDots(f.ocr_address || "त्रिपुरेश्वर, काठमाडौं");
  const oldName = orDots(f.old_company_name);
  const newName = orDots(f.new_company_name);
  return (
    <Paper pageNo={1}>
      <PreviewLetterhead f={f} />
      <div className="mb-5 text-right text-[11.5px] font-semibold">
        पत्र संख्याः {orDots(f.fiscal_year || "२०८३/८४")} | चलानी नं.ः {orDots(f.dispatch_no)} | मितिः {orDots(f.app_date)}
      </div>
      <div className="mb-5 text-[12px] font-bold leading-relaxed">
        <div>श्रीमान् रजिष्ट्रारज्यू,</div>
        <div>कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),</div>
        <div>{ocr} ।</div>
      </div>
      <div className="mb-5 text-center text-[13px] font-bold underline underline-offset-4">
        विषयः पब्लिक लिमिटेड कम्पनीलाई प्राइभेट लिमिटेड कम्पनीमा परिणत गरी पाऊँ भन्ने बारे ।
      </div>
      <div className="mb-2 text-[12px]">महोदय,</div>
      <p className="mb-5 text-justify text-[12px] leading-[1.85]">
        उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, {ocr} मा दर्ता नं. {orDots(f.reg_number)} मा दर्ता भई सञ्चालनमा रहेको यस{" "}
        {oldName} (ठेगानाः {orDots(f.registered_address)}) को हाल कायम शेयरधनी संख्या {orDots(f.shareholder_count)} जना रहेको र कम्पनी ऐन, 2063 को दफा 14(1) बमोजिम पब्लिक कम्पनीलाई प्राइभेट कम्पनीमा परिणत गर्न आवश्यक कानूनी शर्त पूरा भएकोले मिति {orDots(f.egm_date)} मा बसेको विशेष साधारण सभाबाट विशेष प्रस्ताव पारित गरी &apos;{oldName}&apos; लाई &apos;{newName}&apos; मा परिणत गर्ने निर्णय गरिएको हुँदा कम्पनी ऐन, 2063 को दफा 14(2) बमोजिम परिणत गरी संशोधित प्रबन्धपत्र तथा नियमावली अभिलेखन र प्रमाणपत्र प्रदान गरिदिनुहुन देहायका कागजातहरु सहित सादर निवेदन गर्दछु ।
      </p>
      <div className="mb-2 text-[12px] font-bold underline underline-offset-2">
        संलग्न कागजातहरुः
      </div>
      <ol className="list-decimal space-y-1.5 pl-6 text-[11.5px] leading-relaxed">
        <li>पब्लिक कम्पनीबाट प्राइभेट कम्पनीमा परिणत गर्ने सम्बन्धी विशेष साधारण सभाको माइन्युटको प्रमाणित प्रतिलिपि - 1 थान ।</li>
        <li>संशोधित प्रबन्धपत्र र नियमावलीको महलवारी (तिनमहले) तुलनात्मक विवरण - 1/1 थान ।</li>
        <li>संशोधित प्रबन्धपत्र र नियमावलीको अद्यावधिक पाठ (प्रत्येक पृष्ठमा हस्ताक्षर सहित) - 2/2 प्रति ।</li>
        <li>अद्यावधिक शेयरवालाको दर्ता किताब (दफा 46) / शेयर लगत प्रमाणित प्रतिलिपि - 1 थान ।</li>
        <li>साहु/ऋणदाताको कुनै दाबी वा आपत्ति नरहेको संचालक समितिको उद्घोषण पत्र - 1 थान ।</li>
        <li>तोकिएको दस्तुर भुक्तानी गरेको भौचर / अनलाइन रसिद - 1 थान ।</li>
      </ol>
      <PreviewSignature heading="निवेदक / अख्तियारप्राप्त व्यक्ति," date={f.app_date} f={f} />
    </Paper>
  );
}

/* ── Page 2 Preview (EGM Minute — Role, NOT share count) ────── */
function PreviewPage2({ f }: { f: P2pForm }) {
  const oldName = orDots(f.old_company_name);
  const newName = orDots(f.new_company_name);
  const chairName = orDots(f.chairperson_name);
  const chairRole = orDots(f.chairperson_role || "अध्यक्ष");
  const ocr = orDots(f.ocr_address || "त्रिपुरेश्वर, काठमाडौं");
  return (
    <Paper pageNo={2}>
      <PreviewLetterhead f={f} />
      <div className="mb-1 text-center text-[14px] font-bold underline underline-offset-4">
        विशेष साधारण सभाको निर्णय (माइन्युट)
      </div>
      <div className="mb-4 text-center text-[11.5px] font-bold">
        (कम्पनी ऐन, 2063 को दफा 14 बमोजिम पब्लिक कम्पनीलाई प्राइभेट कम्पनीमा परिणत गर्ने विशेष प्रस्ताव)
      </div>
      <p className="mb-3 text-justify text-[11.5px] leading-[1.8]">
        आज मिति {orDots(f.egm_date)} गते समय {orDots(f.egm_time)} बजे यस {oldName} (दर्ता नं. {orDots(f.reg_number)}) को रजिष्टर्ड कार्यालय {orDots(f.registered_address)} मा {chairRole} श्री {chairName} को अध्यक्षतामा गणपूरक संख्या पुग्ने देहायका शेयरधनीहरुको उपस्थितिमा बसेको विशेष साधारण सभामा निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत (विशेष प्रस्तावको रुपमा) निर्णय पारित गरियोः
      </p>
      <div className="mb-1.5 text-[11.5px] font-bold">
        उपस्थित शेयरधनीहरुको विवरण (संक्षिप्त):
      </div>
      <table className="mb-4 w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[10%] border border-black px-2 py-1.5 text-center font-bold">क्र.सं.</th>
            <th className="w-[45%] border border-black px-2 py-1.5 text-center font-bold">शेयरधनीको नाम, थर</th>
            <th className="w-[22%] border border-black px-2 py-1.5 text-center font-bold">पद</th>
            <th className="w-[23%] border border-black px-2 py-1.5 text-center font-bold">दस्तखत</th>
          </tr>
        </thead>
        <tbody>
          {f.shareholders.map((sh, i) => (
            <tr key={sh.id}>
              <td className="border border-black px-2 py-1.5 text-center">{i + 1}.</td>
              <td className="border border-black px-2 py-1.5">{orDots(sh.name)}</td>
              <td className="border border-black px-2 py-1.5 text-center">{orDots(sh.role)}</td>
              <td className="border border-black px-2 py-1.5 text-center">...............</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-3 text-[11.5px] leading-[1.75]">
        <div>
          <div className="font-bold">प्रस्ताव नं. 1 — पब्लिक लिमिटेडबाट प्राइभेट लिमिटेड कम्पनीमा परिणत गर्ने बारेः</div>
          <p className="text-justify">
            यस {oldName} को शेयरधनी संख्या {orDots(f.shareholder_count)} जना रहेको, चुक्ता पूँजी रु. {orDots(f.paid_capital)}/- रहेको र कम्पनीको व्यावसायिक व्यवस्थापनलाई छरितो एवं प्रभावकारी बनाउन कम्पनी ऐन, 2063 को दफा 14(1) बमोजिम पब्लिक लिमिटेड कम्पनीबाट प्राइभेट लिमिटेड कम्पनीमा परिणत गरी कम्पनीको नाम &apos;{newName}&apos; कायम गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरियो ।
          </p>
        </div>
        <div>
          <div className="font-bold">प्रस्ताव नं. 2 — प्रबन्धपत्र र नियमावली संशोधन गर्ने बारेः</div>
          <p className="text-justify">
            पब्लिक कम्पनीबाट प्राइभेट कम्पनीमा परिणत भएपश्चात् कम्पनीको नामको अन्त्यमा &apos;प्राइभेट लिमिटेड&apos; राख्ने, शेयर हस्तान्तरणमा बन्देज तथा शेयरधनीको अधिकतम संख्या सम्बन्धी व्यवस्था प्राइभेट कम्पनी अनुरुप हुने गरी संलग्न तिनमहले (महलवारी) तुलनात्मक तालिका बमोजिम प्रबन्धपत्र तथा नियमावली संशोधन गर्ने विशेष प्रस्ताव पारित गरियो ।
          </p>
        </div>
        <div>
          <div className="font-bold">प्रस्ताव नं. 3 — अख्तियारी प्रदान गर्ने बारेः</div>
          <p className="text-justify">
            उपर्युक्त निर्णयहरु कम्पनी ऐन, 2063 को दफा 14 र दफा 21 बमोजिम अभिलेखन तथा स्वीकृतिको लागि कम्पनी रजिष्ट्रारको कार्यालय, {ocr} को CAMIS अनलाइन प्रणाली मार्फत निवेदन, माइन्युट, तिनमहले विवरण तथा संशोधित प्रबन्धपत्र/नियमावली पेश गर्न र आवश्यक दस्तखत एवं पत्राचार गर्न {chairRole} श्री {chairName} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।
          </p>
        </div>
      </div>

      <PreviewSignature heading="निर्णय प्रमाणित गर्ने," date={f.egm_date} f={f} />
    </Paper>
  );
}

/* ── Page 3 Preview (तिनमहले MOA & AOA Comparative Tables) ───── */
function PreviewPage3({ f }: { f: P2pForm }) {
  const moaRows = buildMoaRows(f);
  const aoaRows = buildAoaRows(f);

  const renderTable = (rows: ReturnType<typeof buildMoaRows>) => (
    <table className="w-full border-collapse border border-black text-[10.5px] leading-[1.55]">
      <thead>
        <tr className="bg-[#F1F5F9]">
          <th className="w-[35%] border border-black px-2 py-1.5 text-center font-bold">साबिकको व्यवस्था</th>
          <th className="w-[36%] border border-black px-2 py-1.5 text-center font-bold">संशोधन गरिएको व्यवस्था</th>
          <th className="w-[29%] border border-black px-2 py-1.5 text-center font-bold">संशोधन गर्नुपर्नाको कारण</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="border border-black px-2 py-1.5 align-top">{orDots(r.old_text)}</td>
            <td className="border border-black px-2 py-1.5 align-top">{orDots(r.new_text)}</td>
            <td className="border border-black px-2 py-1.5 align-top">{orDots(r.reason)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <Paper pageNo={3}>
      <PreviewLetterhead f={f} />
      <div className="mb-1 text-center text-[14px] font-bold underline underline-offset-4">
        प्रबन्धपत्र तथा नियमावली संशोधनको तिनमहले (महलवारी) विवरण
      </div>
      <div className="mb-4 text-center text-[11.5px] font-bold">
        (कम्पनी ऐन, 2063 को दफा 14 तथा दफा 21 बमोजिम)
      </div>

      <div className="mb-1.5 text-[11.5px] font-bold">
        क) प्रबन्धपत्र (Memorandum of Association - MOA) संशोधनः
      </div>
      <div className="mb-5">{renderTable(moaRows)}</div>

      <div className="mb-1.5 text-[11.5px] font-bold">
        ख) नियमावली (Articles of Association - AOA) संशोधनः
      </div>
      <div className="mb-4">{renderTable(aoaRows)}</div>

      <PreviewSignature heading="प्रमाणित गर्ने," date={f.egm_date} f={f} />
    </Paper>
  );
}

/* ── Main Exported Component ────────────────────────────────── */
const STEP_TITLES = [
  { ne: "कम्पनी र निवेदन विवरण", en: "Company & Filing Metadata", icon: "building" },
  { ne: "सभा र पूँजी विवरण", en: "EGM & Capital Details", icon: "calendar" },
  { ne: "उपस्थित शेयरधनी / पदाधिकारी", en: "Attendance (Role, NOT Share Count)", icon: "users" },
  { ne: "तिनमहले संशोधन तालिका", en: "MOA & AOA Comparative Tables", icon: "file-text" },
];

export default function PublicToPrivate({
  onExit,
  docId,
}: {
  onExit: () => void;
  docId?: string | null;
}) {
  const { p, toast } = useApp();
  const qc = useQueryClient();
  const [currentDocId, setCurrentDocId] = useState<string | null>(docId ?? null);
  const [showIntro, setShowIntro] = useState(!docId);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<P2pForm>(() => defaultForm());
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [generating, setGenerating] = useState(false);
  const docQ = useDocument(currentDocId);
  const loadedDocRef = useRef<string | null>(null);

  /* Live Preview controls */
  const [showPreview, setShowPreview] = useState(true);
  const [pageView, setPageView] = useState<"all" | 1 | 2 | 3>("all");
  const [zoom, setZoom] = useState(0.85);
  const [fitScreen, setFitScreen] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  /* Reset when the ?doc= param changes; a saved document skips the intro */
  useEffect(() => {
    setCurrentDocId(docId ?? null);
    loadedDocRef.current = null;
    setShowIntro(!docId);
    setStep(0);
  }, [docId]);

  /* Load a saved document from My Documents into the editable form */
  useEffect(() => {
    const d = docQ.data;
    if (!d || loadedDocRef.current === d.id || !currentDocId) return;
    const ver =
      d.versions?.find((v) => v.version_no === d.current_version_no) ??
      d.versions?.[d.versions.length - 1];
    if (ver?.field_data) setForm(hydrateP2p(ver.field_data as Record<string, unknown>));
    if (d.company_id) setSelectedCompanyId(d.company_id);
    loadedDocRef.current = d.id;
    setShowIntro(false);
  }, [docQ.data, currentDocId]);

  /* Load saved local draft once when creating a new document */
  useEffect(() => {
    if (docId) return;
    const base = defaultForm();
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<P2pForm>;
        setForm({
          ...base,
          ...parsed,
          shareholders:
            Array.isArray(parsed.shareholders) && parsed.shareholders.length >= 3
              ? parsed.shareholders
              : base.shareholders,
        });
        return;
      }
    } catch {
      /* ignore corrupt draft */
    }
    setForm(base);
  }, [docId]);

  /* Compute Screen-Fit scale from container width */
  useEffect(() => {
    if (!fitScreen || !showPreview) return;
    const el = previewContainerRef.current;
    if (!el) return;
    const compute = () => {
      const avail = Math.max(280, el.clientWidth - 32);
      const next = Math.min(1.25, Math.max(0.38, avail / PAPER_W));
      setZoom(Number(next.toFixed(2)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitScreen, showPreview, showIntro]);

  const set = (patch: Partial<P2pForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const moaPreviewRows = useMemo(() => buildMoaRows(form), [form]);
  const aoaPreviewRows = useMemo(() => buildAoaRows(form), [form]);

  const buildPayload = () => ({
    old_company_name: form.old_company_name.trim(),
    new_company_name: form.new_company_name.trim(),
    registered_address: form.registered_address.trim(),
    reg_number: form.reg_number.trim(),
    pan_number: form.pan_number.trim(),
    contact_no: form.contact_no.trim(),
    ocr_address: form.ocr_address.trim() || "त्रिपुरेश्वर, काठमाडौं",
    fiscal_year: form.fiscal_year.trim() || "२०८३/८४",
    dispatch_no: form.dispatch_no.trim(),
    app_date: form.app_date.trim(),
    egm_date: form.egm_date.trim(),
    egm_time: form.egm_time.trim(),
    shareholder_count: form.shareholder_count.trim(),
    paid_capital: form.paid_capital.trim(),
    old_capital_clause: form.old_capital_clause.trim(),
    new_capital_clause: form.new_capital_clause.trim(),
    chairperson_name: form.chairperson_name.trim(),
    chairperson_role: form.chairperson_role.trim() || "अध्यक्ष",
    shareholders: form.shareholders.map((r) => ({ name: r.name.trim(), role: r.role.trim() })),
    moa_rows: moaPreviewRows.map((r) => ({
      old_text: r.old_text.trim(),
      new_text: r.new_text.trim(),
      reason: r.reason.trim(),
    })),
    aoa_rows: aoaPreviewRows.map((r) => ({
      old_text: r.old_text.trim(),
      new_text: r.new_text.trim(),
      reason: r.reason.trim(),
    })),
  });

  const documentTitle = () => {
    const nm = form.new_company_name.trim() || form.old_company_name.trim();
    return nm ? `Public to Private Conversion — ${nm}` : "Public to Private Conversion";
  };

  const saveDraft = async () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      /* ignore storage errors */
    }
    if (!currentDocId) {
      toast(p("ड्राफ्ट सुरक्षित गरियो।", "Draft saved locally."), "ok");
      return;
    }
    try {
      await saveDocumentData(
        currentDocId,
        buildPayload(),
        documentTitle(),
        selectedCompanyId || undefined
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["my-documents"] }),
        qc.invalidateQueries({ queryKey: ["document", currentDocId] }),
      ]);
      toast(p("ड्राफ्ट सुरक्षित गरियो।", "Draft saved."), "ok");
    } catch {
      toast(p("ड्राफ्ट सुरक्षित गर्न सकिएन।", "Could not save draft."), "warn");
    }
  };

  const generateDocx = async () => {
    if (!form.old_company_name.trim() || !form.new_company_name.trim() || !form.reg_number.trim() || !form.chairperson_name.trim()) {
      toast(
        p(
          "कृपया पुरानो/नयाँ कम्पनीको नाम, दर्ता नं., र अध्यक्षको नाम भर्नुहोस्।",
          "Please fill old/new company name, registration no., and chairperson name."
        ),
        "warn"
      );
      return;
    }

    setGenerating(true);
    try {
      const payload = buildPayload();
      const requestBody = {
        ...payload,
        ...(currentDocId ? { document_id: currentDocId } : {}),
        ...(selectedCompanyId ? { company_id: selectedCompanyId } : {}),
      };

      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/public-to-private/generate"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const msg = err?.error?.message || `HTTP ${res.status}`;
        toast(p(`कागजात तयार गर्न सकिएन: ${msg}`, `Failed to generate document: ${msg}`), "warn");
        return;
      }

      const savedDoc = res.headers.get("X-Document-Id");
      if (savedDoc) {
        loadedDocRef.current = savedDoc;
        setCurrentDocId(savedDoc);
        void qc.invalidateQueries({ queryKey: ["my-documents"] });
        void qc.invalidateQueries({ queryKey: ["document", savedDoc] });
        void qc.invalidateQueries({ queryKey: ["document-files", savedDoc] });
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeReg = form.reg_number.trim().replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, "_");
      a.download = `Public_to_Private_Conversion_Pack_${safeReg || "doc"}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(p("DOCX फाइल डाउनलोड भयो।", ".docx downloaded successfully."), "ok");
    } catch {
      toast(p("नेटवर्क त्रुटि — फेरि प्रयास गर्नुहोस्।", "Network error — please try again."), "warn");
    } finally {
      setGenerating(false);
    }
  };

  /* ── Intro / Card Screen (clicking Next opens the 4-step wizard) ── */
  if (showIntro) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={onExit}>
            {p("सबै सेवामा फर्कनुहोस्", "Back to All Services")}
          </Btn>
          <Badge tone="ok">{p("कम्पनी ऐन २०६३ · दफा १४ & २१", "Companies Act 2063 · §14 & §21")}</Badge>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl grad-fill text-white">
                <Icon n="building" className="h-6 w-6" />
              </span>
              <div>
                <h1 className="font-display text-[clamp(1.35rem,2.6vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
                  {p("पब्लिकबाट प्राइभेट कम्पनीमा परिणत", "Public to Private Conversion")}
                </h1>
                <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
                  {p(
                    "कम्पनी ऐन, २०६३ को दफा १४ तथा दफा २१ बमोजिम पब्लिक लिमिटेड कम्पनीलाई प्राइभेट लिमिटेड कम्पनीमा परिणत गर्ने पूरा ३-पृष्ठको आधिकारिक CAMIS प्याक (Kalimati युनिकोड फन्टमा .docx डाउनलोड र प्रत्यक्ष पूर्वावलोकनसहित)।",
                    "Official 3-page CAMIS conversion pack (Companies Act 2063, Section 14 & Section 21) in Nepali Unicode with Kalimati font, live A4 preview, Import Company, and downloadable .docx."
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { n: "१", t: p("CAMIS निवेदन पत्र", "CAMIS Application"), d: p("लेटरहेड, दफा १४(१)/(२) निवेदन र संलग्न १–६", "Letterhead, §14(1)/(2) petition & 6 enclosures") },
              { n: "२", t: p("विशेष साधारण सभा माइन्युट", "EGM Minute"), d: p("पद (Role) सहित उपस्थिति तालिका र प्रस्ताव १–३", "Role-based attendance table & Resolutions 1–3") },
              { n: "३", t: p("तिनमहले तुलनात्मक विवरण", "Comparative Tables"), d: p("प्रबन्धपत्र (MOA) र नियमावली (AOA) संशोधन तालिका", "Three-column MOA & AOA amendment tables") },
            ].map((item) => (
              <div key={item.n} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                <div className="text-[11px] font-bold text-[var(--brand-fg)]">{p(`पृष्ठ ${item.n}`, `Page ${item.n}`)}</div>
                <div className="mt-1 font-display text-[13.5px] font-extrabold text-[var(--ink)]">{item.t}</div>
                <div className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{item.d}</div>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <ImportCompanyBar
              selectedId={selectedCompanyId}
              onSelect={setSelectedCompanyId}
              onImport={(patch) => set(patch)}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
            <span className="text-[12px] text-[var(--ks-muted)]">
              {p("चरणहरूः ४ · फन्टः Kalimati (.docx)", "4 steps · Font: Kalimati (.docx)")}
            </span>
            <Btn variant="primary" iconRight="arrow" onClick={() => { setShowIntro(false); setStep(0); }}>
              {p("अर्को चरण (Next)", "Next")}
            </Btn>
          </div>
        </Card>
      </div>
    );
  }

  /* ── Step-Wise Form Wizard + Live Preview ───────────────────── */
  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={() => setShowIntro(true)}>
            {p("परिचय", "Intro")}
          </Btn>
          <div>
            <h1 className="font-display text-[16px] font-extrabold text-[var(--ink)]">
              {p("पब्लिकबाट प्राइभेट कम्पनीमा परिणत", "Public to Private Conversion")}
            </h1>
            <p className="text-[11.5px] text-[var(--ks-muted)]">
              {p("कम्पनी ऐन, २०६३ · दफा १४ & २१ · Kalimati", "Companies Act 2063 · §14 & §21 · Kalimati")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" variant="ghost" icon={showPreview ? "eye-off" : "eye"} onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? p("पूर्वावलोकन लुकाउनुहोस्", "Hide Preview") : p("पूर्वावलोकन देखाउनुहोस्", "Show Preview")}
          </Btn>
          <Btn size="sm" variant="ghost" icon="save" onClick={() => void saveDraft()}>
            {p("ड्राफ्ट सुरक्षित", "Save Draft")}
          </Btn>
        </div>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEP_TITLES.map((st, idx) => (
          <button
            key={idx}
            onClick={() => setStep(idx)}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all",
              step === idx
                ? "grad-fill border-transparent text-white shadow-sm"
                : "border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--brand)]"
            )}
          >
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold", step === idx ? "bg-white/20" : "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]")}>
              {idx + 1}
            </span>
            <span className="min-w-0 truncate text-[12px] font-bold">{p(st.ne, st.en)}</span>
          </button>
        ))}
      </div>

      {/* Main Split Grid */}
      <div className={cn("grid gap-5", showPreview ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]" : "grid-cols-1")}>
        {/* Left: Form Step */}
        <Card className="space-y-4 p-5">
          {step === 0 && (
            <div className="space-y-4">
              <ImportCompanyBar
                selectedId={selectedCompanyId}
                onSelect={setSelectedCompanyId}
                onImport={(patch) => set(patch)}
              />
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label={p("साबिक कम्पनीको नाम (old_company_name)", "Old Company Name *")}>
                  <input
                    className={inputCls}
                    value={form.old_company_name}
                    onChange={(e) => set({ old_company_name: e.target.value })}
                    placeholder="उदा. हिमालयन ट्रेडिङ पब्लिक लिमिटेड"
                  />
                </Field>
                <Field label={p("प्रस्तावित नयाँ नाम (new_company_name)", "New Company Name *")}>
                  <input
                    className={inputCls}
                    value={form.new_company_name}
                    onChange={(e) => set({ new_company_name: e.target.value })}
                    placeholder="उदा. हिमालयन ट्रेडिङ प्राइभेट लिमिटेड"
                  />
                </Field>
                <Field label={p("रजिष्टर्ड ठेगाना (registered_address)", "Registered Address")}>
                  <input
                    className={inputCls}
                    value={form.registered_address}
                    onChange={(e) => set({ registered_address: e.target.value })}
                    placeholder="काठमाडौं-१०, बानेश्वर"
                  />
                </Field>
                <Field label={p("कम्पनी दर्ता नं. (reg_number)", "Registration No. *")}>
                  <input
                    className={inputCls}
                    value={form.reg_number}
                    onChange={(e) => set({ reg_number: e.target.value })}
                    placeholder="उदा. १२३४५६/०७८/०७९"
                  />
                </Field>
                <Field label={p("स्थायी लेखा नं. / PAN (pan_number)", "PAN Number")}>
                  <input
                    className={inputCls}
                    value={form.pan_number}
                    onChange={(e) => set({ pan_number: e.target.value })}
                    placeholder="६०१२३४५६७"
                  />
                </Field>
                <Field label={p("सम्पर्क नं. (contact_no)", "Contact No.")}>
                  <input
                    className={inputCls}
                    value={form.contact_no}
                    onChange={(e) => set({ contact_no: e.target.value })}
                    placeholder="९८XXXXXXXX"
                  />
                </Field>
                <Field label={p("OCR ठेगाना (ocr_address)", "OCR Address")}>
                  <input
                    className={inputCls}
                    value={form.ocr_address}
                    onChange={(e) => set({ ocr_address: e.target.value })}
                  />
                </Field>
                <Field label={p("पत्र संख्या / आ.व. (fiscal_year)", "Fiscal Year")}>
                  <input
                    className={inputCls}
                    value={form.fiscal_year}
                    onChange={(e) => set({ fiscal_year: e.target.value })}
                  />
                </Field>
                <Field label={p("चलानी नं. (dispatch_no)", "Dispatch No.")}>
                  <input
                    className={inputCls}
                    value={form.dispatch_no}
                    onChange={(e) => set({ dispatch_no: e.target.value })}
                    placeholder="०१/२०८३"
                  />
                </Field>
                <Field label={p("निवेदन मिति (app_date)", "Application Date (BS)")}>
                  <input
                    className={inputCls}
                    value={form.app_date}
                    onChange={(e) => set({ app_date: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label={p("विशेष साधारण सभाको मिति (egm_date)", "EGM Date (BS)")}>
                <input className={inputCls} value={form.egm_date} onChange={(e) => set({ egm_date: e.target.value })} />
              </Field>
              <Field label={p("सभाको समय (egm_time)", "EGM Time")}>
                <input className={inputCls} value={form.egm_time} onChange={(e) => set({ egm_time: e.target.value })} placeholder="बिहान ११:००" />
              </Field>
              <Field label={p("शेयरधनी संख्या (shareholder_count)", "Shareholder Count")}>
                <input className={inputCls} value={form.shareholder_count} onChange={(e) => set({ shareholder_count: e.target.value })} placeholder="उदा. ८" />
              </Field>
              <Field label={p("चुक्ता पूँजी रु. (paid_capital)", "Paid-up Capital (NPR)")}>
                <input className={inputCls} value={form.paid_capital} onChange={(e) => set({ paid_capital: e.target.value })} placeholder="उदा. १,००,००,०००" />
              </Field>
              <Field label={p("अध्यक्ष / प्रमाणितकर्ताको नाम (chairperson_name)", "Chairperson Name *")}>
                <input className={inputCls} value={form.chairperson_name} onChange={(e) => set({ chairperson_name: e.target.value })} />
              </Field>
              <Field label={p("अध्यक्षको पद (chairperson_role)", "Chairperson Role")}>
                <input className={inputCls} value={form.chairperson_role} onChange={(e) => set({ chairperson_role: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={p("साबिकको पूँजी दफा (old_capital_clause)", "Old Capital Clause (दफा ६)")}>
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={form.old_capital_clause}
                    onChange={(e) => set({ old_capital_clause: e.target.value })}
                    placeholder="कम्पनीको अधिकृत पूँजी रु. ... जारी पूँजी रु. ... चुक्ता पूँजी रु. ... रहनेछ ।"
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label={p("संशोधित पूँजी दफा (new_capital_clause)", "New Capital Clause (दफा ६)")}>
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={form.new_capital_clause}
                    onChange={(e) => set({ new_capital_clause: e.target.value })}
                    placeholder="प्राइभेट कम्पनीको अधिकृत पूँजी रु. ... जारी पूँजी रु. ... चुक्ता पूँजी रु. ... रहनेछ ।"
                  />
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">
                    {p("उपस्थित शेयरधनी / पदाधिकारी तालिका", "Attending Shareholders / Officers")}
                  </h2>
                  <p className="text-[11.5px] text-[var(--ks-muted)]">
                    {p("नोटः यस माइन्युट तालिकामा कित्ता संख्या होइन, केवल पद (Role) मात्र प्रयोग हुन्छ।", "Note: Minute Page 2 strictly uses Role (पद), never share count (कित्ता).")}
                  </p>
                </div>
                <Btn
                  size="sm"
                  variant="ghost"
                  icon="plus"
                  onClick={() =>
                    set({ shareholders: [...form.shareholders, { id: uid(), name: "", role: "शेयरधनी" }] })
                  }
                >
                  {p("पंक्ति थप्नुहोस्", "Add Row")}
                </Btn>
              </div>

              <div className="space-y-2">
                {form.shareholders.map((sh, idx) => (
                  <div key={sh.id} className="grid grid-cols-[36px_1fr_1fr_auto] items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-2.5">
                    <span className="text-center text-[12px] font-bold text-[var(--ks-muted)]">{idx + 1}.</span>
                    <input
                      className={inputCls}
                      value={sh.name}
                      onChange={(e) => {
                        const next = [...form.shareholders];
                        next[idx] = { ...next[idx], name: e.target.value };
                        set({ shareholders: next });
                      }}
                      placeholder={p("शेयरधनीको नाम, थर", "Shareholder Name")}
                    />
                    <input
                      className={inputCls}
                      value={sh.role}
                      onChange={(e) => {
                        const next = [...form.shareholders];
                        next[idx] = { ...next[idx], role: e.target.value };
                        set({ shareholders: next });
                      }}
                      placeholder={p("पद (अध्यक्ष / संचालक / शेयरधनी)", "Role")}
                    />
                    <button
                      type="button"
                      disabled={form.shareholders.length <= 3}
                      onClick={() =>
                        set({ shareholders: form.shareholders.filter((_, i) => i !== idx) })
                      }
                      className="rounded-lg border border-[var(--line)] p-2 text-[var(--ks-muted)] hover:text-[var(--crimson-fg)] disabled:opacity-35"
                      title={p("हटाउनुहोस्", "Remove")}
                    >
                      <Icon n="trash" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              {/* MOA Table Editor */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">
                    {p("क) प्रबन्धपत्र (MOA) — तिनमहले तालिका", "A) MOA Three-Column Table")}
                  </h2>
                  <Btn
                    size="sm"
                    variant="ghost"
                    icon="plus"
                    onClick={() =>
                      set({
                        moa_custom: [
                          ...form.moa_custom,
                          { id: uid(), old_text: "", new_text: "", reason: "" },
                        ],
                      })
                    }
                  >
                    {p("थप दफा", "Add Custom Row")}
                  </Btn>
                </div>
                {([
                  { key: "1", label: "दफा १ (कम्पनीको नाम)", oldVal: moaPreviewRows[0].old_text, newVal: moaPreviewRows[0].new_text, reasonVal: moaPreviewRows[0].reason },
                  { key: "4", label: "दफा ४ (कम्पनीको प्रकार)", oldVal: moaPreviewRows[1].old_text, newVal: moaPreviewRows[1].new_text, reasonVal: moaPreviewRows[1].reason },
                  { key: "6", label: "दफा ६ (शेयर पूँजी)", oldVal: moaPreviewRows[2].old_text, newVal: moaPreviewRows[2].new_text, reasonVal: moaPreviewRows[2].reason },
                ] as const).map((item) => (
                  <div key={item.key} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="text-[11.5px] font-bold text-[var(--brand-fg)]">{item.label}</div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <textarea rows={3} className={inputCls} value={item.oldVal} onChange={(e) => set({ [`moa_old_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="साबिकको व्यवस्था" />
                      <textarea rows={3} className={inputCls} value={item.newVal} onChange={(e) => set({ [`moa_new_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="संशोधन गरिएको व्यवस्था" />
                      <textarea rows={3} className={inputCls} value={item.reasonVal} onChange={(e) => set({ [`moa_reason_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="संशोधन गर्नुपर्नाको कारण" />
                    </div>
                  </div>
                ))}
                {form.moa_custom.map((r, idx) => (
                  <div key={r.id} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-bold text-[var(--brand-fg)]">थप दफा {toNepaliDigits(idx + 1)}</span>
                      <button type="button" onClick={() => set({ moa_custom: form.moa_custom.filter((_, i) => i !== idx) })} className="text-[11px] text-[var(--crimson-fg)] hover:underline">
                        {p("हटाउनुहोस्", "Remove")}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <textarea rows={2} className={inputCls} value={r.old_text} onChange={(e) => { const next = [...form.moa_custom]; next[idx] = { ...next[idx], old_text: e.target.value }; set({ moa_custom: next }); }} placeholder="साबिकको व्यवस्था" />
                      <textarea rows={2} className={inputCls} value={r.new_text} onChange={(e) => { const next = [...form.moa_custom]; next[idx] = { ...next[idx], new_text: e.target.value }; set({ moa_custom: next }); }} placeholder="संशोधन गरिएको व्यवस्था" />
                      <textarea rows={2} className={inputCls} value={r.reason} onChange={(e) => { const next = [...form.moa_custom]; next[idx] = { ...next[idx], reason: e.target.value }; set({ moa_custom: next }); }} placeholder="संशोधन गर्नुपर्नाको कारण" />
                    </div>
                  </div>
                ))}
              </div>

              {/* AOA Table Editor */}
              <div className="space-y-3 border-t border-[var(--line)] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">
                    {p("ख) नियमावली (AOA) — तिनमहले तालिका", "B) AOA Three-Column Table")}
                  </h2>
                  <Btn
                    size="sm"
                    variant="ghost"
                    icon="plus"
                    onClick={() =>
                      set({
                        aoa_custom: [
                          ...form.aoa_custom,
                          { id: uid(), old_text: "", new_text: "", reason: "" },
                        ],
                      })
                    }
                  >
                    {p("थप नियम", "Add Custom Row")}
                  </Btn>
                </div>
                {([
                  { key: "1", label: "नियम १ (नाम)", oldVal: aoaPreviewRows[0].old_text, newVal: aoaPreviewRows[0].new_text, reasonVal: aoaPreviewRows[0].reason },
                  { key: "4", label: "नियम ४ (शेयरधनीको संख्या र हस्तान्तरण)", oldVal: aoaPreviewRows[1].old_text, newVal: aoaPreviewRows[1].new_text, reasonVal: aoaPreviewRows[1].reason },
                  { key: "20", label: "नियम २० (संचालक समिति)", oldVal: aoaPreviewRows[2].old_text, newVal: aoaPreviewRows[2].new_text, reasonVal: aoaPreviewRows[2].reason },
                ] as const).map((item) => (
                  <div key={item.key} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="text-[11.5px] font-bold text-[var(--brand-fg)]">{item.label}</div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <textarea rows={3} className={inputCls} value={item.oldVal} onChange={(e) => set({ [`aoa_old_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="साबिकको व्यवस्था" />
                      <textarea rows={3} className={inputCls} value={item.newVal} onChange={(e) => set({ [`aoa_new_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="संशोधन गरिएको व्यवस्था" />
                      <textarea rows={3} className={inputCls} value={item.reasonVal} onChange={(e) => set({ [`aoa_reason_${item.key}`]: e.target.value } as Partial<P2pForm>)} placeholder="संशोधन गर्नुपर्नाको कारण" />
                    </div>
                  </div>
                ))}
                {form.aoa_custom.map((r, idx) => (
                  <div key={r.id} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-bold text-[var(--brand-fg)]">थप नियम {toNepaliDigits(idx + 1)}</span>
                      <button type="button" onClick={() => set({ aoa_custom: form.aoa_custom.filter((_, i) => i !== idx) })} className="text-[11px] text-[var(--crimson-fg)] hover:underline">
                        {p("हटाउनुहोस्", "Remove")}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <textarea rows={2} className={inputCls} value={r.old_text} onChange={(e) => { const next = [...form.aoa_custom]; next[idx] = { ...next[idx], old_text: e.target.value }; set({ aoa_custom: next }); }} placeholder="साबिकको व्यवस्था" />
                      <textarea rows={2} className={inputCls} value={r.new_text} onChange={(e) => { const next = [...form.aoa_custom]; next[idx] = { ...next[idx], new_text: e.target.value }; set({ aoa_custom: next }); }} placeholder="संशोधन गरिएको व्यवस्था" />
                      <textarea rows={2} className={inputCls} value={r.reason} onChange={(e) => { const next = [...form.aoa_custom]; next[idx] = { ...next[idx], reason: e.target.value }; set({ aoa_custom: next }); }} placeholder="संशोधन गर्नुपर्नाको कारण" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer Back / Next / Save / Download Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn size="sm" variant="ghost" icon="arrow-left" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {p("अघिल्लो (Back)", "Back")}
            </Btn>
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" variant="ghost" icon="save" onClick={() => void saveDraft()}>
                {p("ड्राफ्ट सुरक्षित", "Save Draft")}
              </Btn>
              {step < STEP_TITLES.length - 1 ? (
                <Btn size="sm" variant="primary" iconRight="arrow" onClick={() => setStep((s) => Math.min(STEP_TITLES.length - 1, s + 1))}>
                  {p("अर्को (Next)", "Next")}
                </Btn>
              ) : (
                <Btn size="sm" variant="primary" icon="download" disabled={generating} onClick={() => void generateDocx()}>
                  {generating ? p("बन्दैछ…", "Generating…") : p("डाउनलोड .docx", "Generate & Download .docx")}
                </Btn>
              )}
            </div>
          </div>
        </Card>

        {/* Right: Live Preview Pane with Zoom & Screen-Fit Controls */}
        {showPreview && (
          <Card className="flex flex-col overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2.5">
              {/* Page Switcher */}
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 1, label: p("पृष्ठ १", "Page 1") },
                  { id: 2, label: p("पृष्ठ २", "Page 2") },
                  { id: 3, label: p("पृष्ठ ३", "Page 3") },
                  { id: "all", label: p("सबै पृष्ठ", "All Pages") },
                ] as const).map((tab) => (
                  <button
                    key={String(tab.id)}
                    onClick={() => setPageView(tab.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition-all",
                      pageView === tab.id
                        ? "grad-fill text-white"
                        : "border border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Zoom & Screen-Fit Toolbar */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => { setFitScreen(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]"
                  title="Zoom Out"
                >
                  −
                </button>
                <button
                  onClick={() => { setFitScreen(false); setZoom(1); }}
                  className="min-w-[50px] rounded-lg border border-[var(--line)] px-2 py-1 text-center font-mono text-[11px] font-bold hover:border-[var(--brand)]"
                  title="Reset 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  onClick={() => { setFitScreen(false); setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2)))); }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]"
                  title="Zoom In"
                >
                  +
                </button>
                <button
                  onClick={() => setFitScreen((v) => !v)}
                  className={cn(
                    "ml-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold",
                    fitScreen
                      ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]"
                      : "border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                  )}
                  title="Screen Fit"
                >
                  {p("स्क्रिन फिट", "Screen Fit")}
                </button>
              </div>
            </div>

            <div
              ref={previewContainerRef}
              className="max-h-[78vh] flex-1 overflow-auto bg-[color-mix(in_srgb,var(--ink)_6%,var(--bg))] p-4"
            >
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: "top center",
                  width: `${PAPER_W}px`,
                  margin: "0 auto",
                }}
              >
                {(pageView === "all" || pageView === 1) && <PreviewPage1 f={form} />}
                {(pageView === "all" || pageView === 2) && <PreviewPage2 f={form} />}
                {(pageView === "all" || pageView === 3) && <PreviewPage3 f={form} />}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
