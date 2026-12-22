"use client";
/* ═══════════════════════════════════════════════════════════════
   Initial Information & Share Distribution (कम्पनी स्थापनाको
   जानकारी तथा शुरु शेयर बाँडफाँड) — dedicated visitor-driven
   auto-generator for the official CAMIS compliance pack, built
   as a 6-step wizard format process (स्टेपर + प्रगति पट्टी):

     चरण १ — सेवा र दर्ता    (service & filing metadata + the
                              six-document pack overview)
     चरण २ — कम्पनी सेटअप   (company, PAN, contact, par value)
     चरण ३ — पक्ष र विवरण   (chairperson, authorized person,
                              certifying person + auditor)
     चरण ४ — मुख्य सर्ती     (शेयरवालाको दर्ता किताब rows +
                              लगानीको श्रोत फारम rows)
     चरण ५ — मिति र हस्ताक्षर (all meeting/certifying dates +
                              the signature map)
     चरण ६ — समीक्षा र नियन्त्रण (review groups, pending-issue
                              control + generate the .docx)

   The generated pack itself stays the official CAMIS set:

     पृष्ठ १ — कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड
                माइन्युट with the शुरु शेयर बाँडफाँड विवरण
                (share allotment) table and निर्णयहरु (१) (२)
     पृष्ठ २ — लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय
                (कम्पनी ऐन, २०६३ दफा १११) with the auditor details
                table
     पृष्ठ ३ — संचालक समितिको बैठकको निर्णय (माइन्युट) with
                प्रस्ताव १/२ and निर्णय नं. १/२
     पृष्ठ ४ — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
                निवेदन पत्र with पत्र संख्या / चलानी row and the
                संलग्न कागजात १–५ list
     पृष्ठ ५ — शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) — the
                12-column register table with देखि / सम्म /
                जम्मा थान sub-headers and the जम्मा शेयर totals row
     पृष्ठ ६ — लगानीको श्रोत फारम with the 7-column investor
                table and प्रमाणित गर्नेको दस्तखत block

   • Dynamic शेयरधनी + लगानीकर्ता rows — add/edit/remove freely;
     कित्ता / चुक्ता / बाँकी / लगानी totals auto-sum in the preview
     and the .docx (Nepali-digit aware)
   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/initial-info-share/generate → downloadable .docx
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { CompanyVaultPicker, mergeVaultValues } from "@/arena/components/company-vault-picker";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits, toEnglishDigits, formatIndianNumber } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
interface ShareholderRow {
  name_address: string;
  father_husband: string;
  cit_district: string;
  kitta_from: string;
  kitta_to: string;
  total_kitta: string;
  paid_amount: string;
  unpaid_amount: string;
  reg_date: string;
  cancel_date: string;
  nominee_remarks: string;
}

interface InvestorRow {
  name: string;
  address_phone: string;
  security_type: string;
  invest_amount: string;
  source_of_fund: string;
  remarks: string;
}

interface IisForm {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  dispatch_no: string;
  /* dates */
  incorporation_date: string;
  incorporation_meeting_date: string;
  auditor_meeting_date: string;
  board_meeting_date: string;
  application_date: string;
  certifying_date: string;
  /* capital */
  par_value: string;
  /* chairperson */
  chairperson_name: string;
  chairperson_role: string;
  /* authorized person */
  authorized_name: string;
  authorized_role: string;
  authorized_cit_no: string;
  /* certifying authority */
  certifying_name: string;
  certifying_role: string;
  /* auditor (लेखापरीक्षक विवरण) */
  auditor_name: string;
  auditor_license_no: string;
  auditor_address: string;
  auditor_phone: string;
  auditor_remuneration: string;
}

/* ═══════════════════════════════════════════════════════════════
   The 6-step wizard format process (स्क्रिनसट अनुसारको ढाँचा)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "सेवा र दर्ता", en: "Service & Filing", icon: "file-stack" },
  { ne: "कम्पनी सेटअप", en: "Company Setup", icon: "building" },
  { ne: "पक्ष र विवरण", en: "Parties & Details", icon: "user-check" },
  { ne: "मुख्य सर्ती", en: "Main Terms", icon: "layers" },
  { ne: "मिति र हस्ताक्षर", en: "Dates & Signatures", icon: "pen" },
  { ne: "समीक्षा र नियन्त्रण", en: "Review & Control", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* per-step required keys — "Next" validates only the current step;
   the final generate validates everything (as before) */
const STEP_REQUIRED: (keyof IisForm | "shareholders")[][] = [
  [],
  ["company_name", "registered_address", "reg_number"],
  ["chairperson_name"],
  ["shareholders"],
  [],
  [],
];
const stepForKey = (key: keyof IisForm | "shareholders"): number =>
  STEP_REQUIRED.findIndex((keys) => keys.includes(key)) + 1;

/* ── defaults ───────────────────────────────────────────────── */
/* current BS fiscal year tag, e.g. २०८२/८३ — the पत्र संख्या year */
function currentFiscalYear(): string {
  const t = todayBs();
  const start = t.month >= 4 ? t.year : t.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, "0")}`);
}

const emptyShareholder = (): ShareholderRow => ({
  name_address: "", father_husband: "", cit_district: "",
  kitta_from: "", kitta_to: "", total_kitta: "",
  paid_amount: "", unpaid_amount: "", reg_date: "",
  cancel_date: "", nominee_remarks: ""
});

const emptyInvestor = (): InvestorRow => ({
  name: "", address_phone: "", security_type: "",
  invest_amount: "", source_of_fund: "", remarks: ""
});

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ── Nepali numeral helper for row badges ────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ── number parsing for the auto-summed totals ───────────────── */
function numOf(v: string): number | null {
  const raw = toEnglishDigits(v.trim()).replace(/[^\d.-]/g, "");
  if (raw === "" || raw === "-" || raw === ".") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
const fmtNpr = (n: number) => formatIndianNumber(n, true);

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area / ShRowEditor / InvRowEditor / Paper, the six
   preview papers, the StepperBar and the review widgets all live
   at module scope (one stable identity for the whole session);
   the inputs read the live form binding through IisCtx and the
   preview papers read an IisView snapshot, so keystrokes only
   re-render — they never remount, and the caret never jumps or
   vanishes. Step switches swap whole step panels (never the
   inputs mid-keystroke), so the fix holds through the wizard. */
const IisCtx = createContext<{
  data: IisForm;
  set: (patch: Partial<IisForm>) => void;
  sh: ShareholderRow[];
  setSh: (fn: (rows: ShareholderRow[]) => ShareholderRow[]) => void;
  inv: InvestorRow[];
  setInv: (fn: (rows: InvestorRow[]) => InvestorRow[]) => void;
  issueFor: (key: keyof IisForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof IisForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(IisCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`iis-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<IisForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── small labelled input for the dynamic row editors ────────── */
function RowField({ label, value, onChange, ph, className }: {
  label: string; value: string; onChange: (v: string) => void; ph?: string; className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-[10px] font-semibold leading-tight text-[var(--ks-muted)]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={ph}
        className={cn(inputCls, "bg-[var(--panel-solid)] !px-2.5 !py-1.5 text-[12px]")}
      />
    </label>
  );
}

/* ── one शेयरधनी row editor (दफा ४६ को उपदफा १) ─────────────────── */
function ShRowEditor({ i }: { i: number }) {
  const { sh, setSh } = useContext(IisCtx)!;
  const r = sh[i];
  const upd = (patch: Partial<ShareholderRow>) =>
    setSh((rows) => rows.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(i + 1)}</span>
          <span className="text-[11px] font-bold text-[var(--ink)]">
            {`शेयरधनी ${devDigit(i + 1)}`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setSh((rows) => rows.filter((_, idx) => idx !== i))}
          disabled={sh.length <= 1}
          aria-label="शेयरधनी पंक्ति हटाउनुहोस्"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson)] disabled:opacity-40"
        >
          <Icon n="trash" className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <RowField className="col-span-2 sm:col-span-1" label="नाम तथा ठेगाना" value={r.name_address} onChange={(v) => upd({ name_address: v })} ph="राम श्रेष्ठ, काठमाडौं-३२" />
        <RowField label="बाबु / पतिको नाम" value={r.father_husband} onChange={(v) => upd({ father_husband: v })} ph="लाल बहादुर श्रेष्ठ" />
        <RowField label="ना.प्र.नं. र जिल्ला" value={r.cit_district} onChange={(v) => upd({ cit_district: v })} ph="६७-०१-७८-०१२३४, काठमाडौं" />
        <RowField label="कि.नं. देखि" value={r.kitta_from} onChange={(v) => upd({ kitta_from: v })} ph="१" />
        <RowField label="कि.नं. सम्म" value={r.kitta_to} onChange={(v) => upd({ kitta_to: v })} ph="६००" />
        <RowField label="जम्मा थान" value={r.total_kitta} onChange={(v) => upd({ total_kitta: v })} ph="६००" />
        <RowField label="भुक्तानी भएको (रु)" value={r.paid_amount} onChange={(v) => upd({ paid_amount: v })} ph="६००००" />
        <RowField label="बाँकी (रु)" value={r.unpaid_amount} onChange={(v) => upd({ unpaid_amount: v })} ph="०" />
        <RowField label="नाम दर्ता मिति / किसिम" value={r.reg_date} onChange={(v) => upd({ reg_date: v })} ph="२०८१ साल भदौ २० (संस्थापक)" />
        <RowField label="खारेज मिति" value={r.cancel_date} onChange={(v) => upd({ cancel_date: v })} ph="—" />
        <RowField className="col-span-2 sm:col-span-1" label="हकदार / कैफियत" value={r.nominee_remarks} onChange={(v) => upd({ nominee_remarks: v })} ph="शेष हकदारको नाम" />
      </div>
    </div>
  );
}

/* ── one लगानीकर्ता row editor ───────────────────────────────── */
function InvRowEditor({ i }: { i: number }) {
  const { inv, setInv } = useContext(IisCtx)!;
  const r = inv[i];
  const upd = (patch: Partial<InvestorRow>) =>
    setInv((rows) => rows.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(i + 1)}</span>
          <span className="text-[11px] font-bold text-[var(--ink)]">{`लगानीकर्ता ${devDigit(i + 1)}`}</span>
        </span>
        <button
          type="button"
          onClick={() => setInv((rows) => rows.filter((_, idx) => idx !== i))}
          disabled={inv.length <= 1}
          aria-label="लगानीकर्ता पंक्ति हटाउनुहोस्"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson)] disabled:opacity-40"
        >
          <Icon n="trash" className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <RowField label="लगानीकर्ताको नाम" value={r.name} onChange={(v) => upd({ name: v })} ph="राम श्रेष्ठ" />
        <RowField className="col-span-2 sm:col-span-1" label="ठेगाना / फोन नं" value={r.address_phone} onChange={(v) => upd({ address_phone: v })} ph="काठमाडौं-३२ / ९८…" />
        <RowField label="धितोपत्रको किसिम" value={r.security_type} onChange={(v) => upd({ security_type: v })} ph="शेयर लगानी" />
        <RowField label="लगानी रकम (रु)" value={r.invest_amount} onChange={(v) => upd({ invest_amount: v })} ph="६००००" />
        <RowField className="col-span-2" label="लगानीको श्रोत" value={r.source_of_fund} onChange={(v) => upd({ source_of_fund: v })} ph="आफ्नै स्रोत / बैंक ऋण / बिक्री" />
        <RowField className="col-span-2 sm:col-span-1" label="कैफियत" value={r.remarks} onChange={(v) => upd({ remarks: v })} ph="—" />
      </div>
    </div>
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const rawOr = (v: string) => v.trim();
const SIGN_DOTS = "..............................................";

/* snapshot the six stable preview papers read */
interface IisView {
  data: IisForm;
  sh: ShareholderRow[];
  inv: InvestorRow[];
}

/* ── derived totals (mirror the .docx auto-sums) ─────────────── */
function shTotals(sh: ShareholderRow[]) {
  const rows = sh.filter((r) => r.name_address.trim() || r.total_kitta.trim() || r.paid_amount.trim());
  const sum = (key: keyof ShareholderRow) => rows.reduce((acc, r) => acc + (numOf(r[key]) ?? 0), 0);
  const any = (key: keyof ShareholderRow) => rows.some((r) => numOf(r[key]) !== null);
  return {
    rows,
    totalKitta: any("total_kitta") ? fmtNpr(sum("total_kitta")) : "………",
    totalPaid: any("paid_amount") ? fmtNpr(sum("paid_amount")) : "………",
    totalUnpaid: any("unpaid_amount") ? fmtNpr(sum("unpaid_amount")) : "………"
  };
}

function invTotals(inv: InvestorRow[]) {
  const rows = inv.filter((r) => r.name.trim() || r.invest_amount.trim() || r.source_of_fund.trim());
  const total = rows.reduce((acc, r) => acc + (numOf(r.invest_amount) ?? 0), 0);
  const anyAmount = rows.some((r) => numOf(r.invest_amount) !== null);
  return { rows, total: anyAmount ? fmtNpr(total) : "………" };
}

/* ── the letterhead every letter page carries (double rule,
     like the official template) ─────────────────────────────── */
function Letterhead({ v }: { v: IisView }) {
  const { data } = v;
  return (
    <>
      <p className="text-center font-bold leading-snug" style={{ fontSize: 15 }}>{orDots(data.company_name)}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9.5 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{`रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}`}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9.5 }}>
        {`कम्पनी दर्ता नं. ${orDots(data.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(data.pan_number)} | सम्पर्कः ${orDots(data.contact_no)}`}
      </p>
      <div className="mt-1" style={{ borderBottom: "3px double #000" }} />
    </>
  );
}

/* ── centered heading (bold + underlined) + sub-line ─────────── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 13 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── two-column certification block (stamp cell + sign lines) ── */
function CertBlock({ head, lines }: { head: string; lines: string[] }) {
  return (
    <div className="mt-5 grid grid-cols-[2fr_3fr] font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
      <div className="self-end">
        <p>/&nbsp;&nbsp;/</p>
        <p>(कम्पनीको छाप)</p>
      </div>
      <div className="text-left">
        <p>{head},</p>
        <p className="mt-1">/&nbsp;&nbsp;/</p>
        <p className="mt-2">{SIGN_DOTS}</p>
        {lines.map((l, i) => (
          <p key={i} className="mt-1">{l}</p>
        ))}
      </div>
    </div>
  );
}

/* ── preview १ — कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट ── */
function IncorporationPaper({ v }: { v: IisView }) {
  const { data } = v;
  const t = shTotals(v.sh);
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading
        main="कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट"
        sub="(कम्पनी ऐन, २०६३ बमोजिम कम्पनी स्थापना, कारोबार सुरुवात एवं शुरु शेयर बाँडफाँड सम्बन्धी निर्णय)"
      />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(data.incorporation_meeting_date)} गते का दिन यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, दर्ता मितिः ${orDots(data.incorporation_date)}, रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}) का ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा बसेको बैठकमा कम्पनी स्थापना भएको जानकारी अभिलेख गर्ने, कारोबार सञ्चालन सुरुवात गर्ने तथा प्रबन्धपत्र/नियमावली बमोजिम शुरु शेयर बाँडफाँड (Initial Share Allotment) र शेयर लगत कायम गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय पारित गरियोः`}
      </p>
      <p className="mt-2 font-bold underline" style={{ fontSize: 10.5 }}>
        {`शुरु शेयर बाँडफाँड विवरण (प्रति शेयर अंकित मूल्य रू. ${orDots(data.par_value)}।–):`}
      </p>
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <thead>
          <tr>
            {["सि.नं.", "शेयरधनीको पूरा नाम", "ठेगाना / ना.प्र.नं.", "शेयर कित्ता", "चुक्ता रकम (रू.)"].map((h) => (
              <th key={h} className="border border-black px-1.5 py-[3px] font-bold" style={{ background: "#F1F5F9" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(t.rows.length > 0 ? t.rows : [{ name_address: "", cit_district: "", total_kitta: "", paid_amount: "" } as ShareholderRow]).map((r, i) => (
            <tr key={i}>
              <td className="border border-black px-1.5 py-[3px] text-center">{devDigit(i + 1)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(r.name_address)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(r.cit_district)}</td>
              <td className="border border-black px-1.5 py-[3px] text-center">{orDots(r.total_kitta)}</td>
              <td className="border border-black px-1.5 py-[3px] text-right">{orDots(r.paid_amount)}</td>
            </tr>
          ))}
          <tr>
            <td className="border border-black px-1.5 py-[3px]" />
            <td colSpan={2} className="border border-black px-1.5 py-[3px] text-right font-bold" style={{ background: "#F1F5F9" }}>जम्मा (Total)</td>
            <td className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>{t.totalKitta}</td>
            <td className="border border-black px-1.5 py-[3px] text-right font-bold" style={{ background: "#F1F5F9" }}>{t.totalPaid}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`निर्णयहरुः (१) यस ${orDots(data.company_name)} कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा मिति ${orDots(data.incorporation_date)} मा दर्ता भई स्थापना भएको व्यहोरा जानकारीमा लिई CAMIS प्रणालीमा अभिलेख अद्यावधिक गर्ने । (२) प्रबन्धपत्र र नियमावली बमोजिम माथि तालिकामा उल्लेखित शेयरधनीहरुको नाममा कुल ${t.totalKitta} कित्ता शेयर (जम्मा चुक्ता पूँजी रू. ${t.totalPaid}।–) शुरु शेयर बाँडफाँड गरी शेयर लगत किताबमा जनाउने र आवश्यकता अनुसार शेयर प्रमाणपत्र जारी गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}
      </p>
      <CertBlock
        head="निर्णय प्रमाणित गर्ने"
        lines={[`नामः ${orDots(data.chairperson_name)}`, `पदः ${orDots(data.chairperson_role)}`, orDots(data.company_name)]}
      />
    </div>
  );
}

/* ── preview २ — लेखापरीक्षक (अडिटर) नियुक्ति ─────────────────── */
function AuditorPaper({ v }: { v: IisView }) {
  const { data } = v;
  const rows: [string, string, boolean?][] = [
    ["नियुक्त लेखापरीक्षक / फर्मको नाम", orDots(data.auditor_name), true],
    ["ICAN / दर्ता प्रमाणपत्र नं.", orDots(data.auditor_license_no)],
    ["लेखापरीक्षकको ठेगाना तथा सम्पर्क", `${orDots(data.auditor_address)}  |  सम्पर्कः ${orDots(data.auditor_phone)}`],
    ["नियुक्ति लागू हुने आर्थिक वर्ष", `आ.व. ${orDots(data.fiscal_year)}`],
    ["पारिश्रमिक / अन्य शर्त", orDots(data.auditor_remuneration)]
  ];
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading
        main="लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय"
        sub={`(कम्पनी ऐन, २०६३ को दफा १११ बमोजिम आ.व. ${orDots(data.fiscal_year)} को लेखापरीक्षक नियुक्ति सम्बन्धी)`}
      />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(data.auditor_meeting_date)} गते का दिन यस ${orDots(data.company_name)} को रजिष्टर्ड कार्यालय ${orDots(data.registered_address)} मा ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा बसेको बैठकले आर्थिक वर्ष ${orDots(data.fiscal_year)} को लेखापरीक्षण कार्य सम्पन्न गर्न कम्पनी ऐन, २०६३ को दफा १११ बमोजिम लेखापरीक्षक (Auditor) नियुक्ति गर्ने तथा सोको जानकारी कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने सम्बन्धमा देहाय बमोजिमको निर्णय गरियोः`}
      </p>
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          {rows.map(([label, value, bold], i) => (
            <tr key={i}>
              <td className="w-[38%] border border-black px-1.5 py-[3px] font-bold" style={{ background: "#F1F5F9" }}>{label}</td>
              <td className={cn("w-[62%] border border-black px-1.5 py-[3px]", (bold ?? false) && "font-bold")}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`निर्णयः माथि उल्लिखित लेखापरीक्षक ${orDots(data.auditor_name)} (लाइसेन्स/दर्ता नं. ${orDots(data.auditor_license_no)}) लाई आ.व. ${orDots(data.fiscal_year)} को लेखापरीक्षक पदमा नियुक्त गर्ने, सहमति पत्र लिने तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा समयमै जानकारी पेश गर्ने निर्णय पारित गरियो ।`}
      </p>
      <CertBlock
        head="निर्णय प्रमाणित गर्ने"
        lines={[`नामः ${orDots(data.chairperson_name)}`, `पदः ${orDots(data.chairperson_role)}`, orDots(data.company_name)]}
      />
    </div>
  );
}

/* ── preview ३ — संचालक समितिको बैठक निर्णय (माइन्युट) ────────── */
function BoardMinutePaper({ v }: { v: IisView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading
        main="संचालक समितिको बैठकको निर्णय (माइन्युट)"
        sub="(कम्पनी ऐन, २०६३ बमोजिम संचालक समितिको बैठक तथा CAMIS अभिलेख अद्यावधिक सम्बन्धी)"
      />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(data.board_meeting_date)} गते का दिन यस ${orDots(data.company_name)} को रजिष्टर्ड कार्यालय ${orDots(data.registered_address)} मा ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा संचालक समितिको बैठक बसी कम्पनीको वार्षिक विवरण, शेयर लगत, लेखापरीक्षक विवरण तथा CAMIS अनलाइन प्रणालीमा पेश गर्नुपर्ने विवरणहरु स्वीकृत गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियोः`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>प्रस्तावहरुः</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        {`१. आ.व. ${orDots(data.fiscal_year)} को वार्षिक विवरण, शेयर लगत तथा लेखापरीक्षक नियुक्ति विवरण स्वीकृत गर्ने सम्बन्धमा ।`}
      </p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        २. कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा आवश्यक विवरण/कागजात पेश गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        {`निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा यस ${orDots(data.company_name)} को आ.व. ${orDots(data.fiscal_year)} को वार्षिक विवरण, अद्यावधिक शेयर लगत तथा नियुक्त लेखापरीक्षक ${orDots(data.auditor_name)} को विवरण स्वीकृत गर्ने निर्णय गरियो ।`}
      </p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        {`निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा आवश्यक विवरण अपलोड/पेश गर्ने, सच्याउने वा प्रमाणिकरण गर्ने कार्यको लागि यस कम्पनीका ${orDots(data.authorized_role)} श्री ${orDots(data.authorized_name)} (ना.प्र.नं. ${orDots(data.authorized_cit_no)}) लाई अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा गरियो ।`}
      </p>
      <CertBlock
        head="निर्णय प्रमाणित गर्ने"
        lines={[`नामः ${orDots(data.chairperson_name)}`, `पदः ${orDots(data.chairperson_role)}`, orDots(data.company_name)]}
      />
    </div>
  );
}

/* ── preview ४ — CAMIS निवेदन पत्र ───────────────────────────── */
function CamisPaper({ v }: { v: IisView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="w-[62%] border border-black px-1.5 py-[3px] font-bold">
              {`पत्र संख्याः ${orDots(data.fiscal_year)} / चलानी नं.ः ${orDots(data.dispatch_no)}`}
            </td>
            <td className="w-[38%] border border-black px-1.5 py-[3px] text-right font-bold">
              {`मितिः ${orDots(data.application_date)}`}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2.5" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p className="font-bold">श्रीमान् रजिष्ट्रारज्यू,</p>
        <p>कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),</p>
        <p>त्रिपुरेश्वर, काठमाडौं ।</p>
      </div>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 10.5 }}>
        {`विषयः आ.व. ${orDots(data.fiscal_year)} को कम्पनी स्थापना/शेयर बाँडफाँड, अडिटर नियुक्ति तथा शेयर लगत विवरण CAMIS मा पेश गरिएको बारे ।`}
      </p>
      <p className="mt-1.5" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा कम्पनी ऐन, २०६३ को दफा ५१, ७८, ८० तथा १११ बमोजिम यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, दर्ता मितिः ${orDots(data.incorporation_date)}, रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}) को आ.व. ${orDots(data.fiscal_year)} सम्बन्धी कम्पनी स्थापना/शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्तिको जानकारी, संचालक समितिको निर्णय तथा अद्यावधिक शेयर लगत विवरण कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मार्फत पेश गरिएको व्यहोरा अनुरोध छ ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संलग्न विवरण तथा कागजातहरुः</p>
      <div className="mt-1 space-y-[2px]" style={{ fontSize: 10.5, lineHeight: 1.5 }}>
        <p>१. कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युटको प्रतिलिपि – १ थान ।</p>
        <p>२. लेखापरीक्षक (अडिटर) नियुक्तिको निर्णय तथा लेखापरीक्षकको सहमति पत्रको प्रतिलिपि – १/१ थान ।</p>
        <p>३. संचालक समितिको बैठकको निर्णय (माइन्युट) तथा अख्तियारी विवरण – १ थान ।</p>
        <p>४. अद्यावधिक शेयर लगत किताब / विवरण – १ थान ।</p>
        <p>५. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      </div>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        तसर्थ, CAMIS प्रणालीमा पेश गरिएका विवरणहरु अभिलेखमा जनाई नियमानुसार स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।
      </p>
      <CertBlock
        head="निवेदक / अख्तियारप्राप्त"
        lines={[`नामः ${orDots(data.authorized_name)}`, `पदः ${orDots(data.authorized_role)}`, orDots(data.company_name)]}
      />
    </div>
  );
}

/* ── preview ५ — शेयरवालाको दर्ता किताब (१२ महले) ─────────────── */
function RegisterPaper({ v }: { v: IisView }) {
  const { data } = v;
  const t = shTotals(v.sh);
  const border = "border border-black";
  const th = "border border-black px-[2px] py-[2px] text-center font-bold";
  const td = "border border-black px-[2px] py-[2px] align-top";
  return (
    <div>
      <p className="text-right font-bold" style={{ fontSize: 10.5 }}>दफा ४६ को उपदफा १ सँग सम्बन्धित</p>
      <p className="mt-1 text-center font-bold leading-snug" style={{ fontSize: 15 }}>{orDots(data.company_name)}</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{`(${orDots(data.reg_number)})`}</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{orDots(data.registered_address)}</p>
      <p className="mt-1.5 text-center font-bold underline" style={{ fontSize: 13 }}>शेयरवालाको दर्ता किताब</p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 7 }}>
        <thead>
          <tr style={{ background: "#F1F5F9" }}>
            <th rowSpan={2} className={th}>सि.नं.</th>
            <th rowSpan={2} className={th}>शेयरधनीको / डिविन्चरवालाको नाम तथा ठेगाना</th>
            <th rowSpan={2} className={th}>बाबु वा पतिको नाम</th>
            <th rowSpan={2} className={th}>ना.प्र.प.नं. र जिल्ला</th>
            <th colSpan={3} className={th}>शेयर संख्या कि. नं.</th>
            <th rowSpan={2} className={th}>भुक्तानी भएको रु</th>
            <th rowSpan={2} className={th}>भुक्तानी हुन बाँकी रु.</th>
            <th rowSpan={2} className={th}>शेयरधनीको रुपमा नाम दर्ता भएको मिति</th>
            <th rowSpan={2} className={th}>शेयरधनीको नाम खारेज भएको मिति</th>
            <th rowSpan={2} className={th}>शेयरधनीको शेषपछिको हकदार / कैफियत</th>
          </tr>
          <tr style={{ background: "#F1F5F9" }}>
            <th className={th}>देखि</th>
            <th className={th}>सम्म</th>
            <th className={th}>जम्मा थान</th>
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i}>
              <td className={cn(td, "text-center")}>{devDigit(i + 1)}</td>
              <td className={td}>{orDots(r.name_address)}</td>
              <td className={td}>{orDots(r.father_husband)}</td>
              <td className={td}>{orDots(r.cit_district)}</td>
              <td className={cn(td, "text-center")}>{rawOr(r.kitta_from) || "—"}</td>
              <td className={cn(td, "text-center")}>{rawOr(r.kitta_to) || "—"}</td>
              <td className={cn(td, "text-center")}>{rawOr(r.total_kitta) || "—"}</td>
              <td className={cn(td, "text-right")}>{rawOr(r.paid_amount) || "—"}</td>
              <td className={cn(td, "text-right")}>{rawOr(r.unpaid_amount) || "—"}</td>
              <td className={cn(td, "text-center")}>{rawOr(r.reg_date) || "—"}</td>
              <td className={cn(td, "text-center")}>{rawOr(r.cancel_date) || "—"}</td>
              <td className={td}>{rawOr(r.nominee_remarks) || "—"}</td>
            </tr>
          ))}
          {/* one blank spare row, official register style */}
          <tr>
            {Array.from({ length: 12 }).map((_, i) => (
              <td key={i} className={cn(td, "text-center")}>&nbsp;</td>
            ))}
          </tr>
          <tr style={{ background: "#F1F5F9" }}>
            <td colSpan={6} className={cn(td, "text-center font-bold")}>जम्मा शेयर</td>
            <td className={cn(td, "text-center font-bold")}>{t.totalKitta}</td>
            <td className={cn(td, "text-right font-bold")}>{t.totalPaid}</td>
            <td className={cn(td, "text-right font-bold")}>{t.totalUnpaid}</td>
            <td colSpan={3} className={td} />
          </tr>
        </tbody>
      </table>
      <CertBlock
        head="प्रमाणित गर्ने"
        lines={[`नामः ${orDots(data.certifying_name)}`, `दर्जाः ${orDots(data.certifying_role)}`, `मितिः ${orDots(data.certifying_date)}`]}
      />
    </div>
  );
}

/* ── preview ६ — लगानीको श्रोत फारम ───────────────────────────── */
function InvestPaper({ v }: { v: IisView }) {
  const { data } = v;
  const t = invTotals(v.inv);
  const th = "border border-black px-1 py-[3px] text-center font-bold";
  const td = "border border-black px-1 py-[3px] align-top";
  return (
    <div>
      <p className="text-center font-bold underline" style={{ fontSize: 13 }}>लगानीको श्रोत फारम</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>{`कम्पनीको नामः ${orDots(data.company_name)}`}</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 10.5 }}>{`ठेगानाः ${orDots(data.registered_address)}`}</p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 8.5 }}>
        <thead>
          <tr style={{ background: "#F1F5F9" }}>
            {["क्र स", "लगानीकर्ताको नाम", "स्थायी बसोवास ठेगाना / फोन नं", "धितोपत्रको किसिम", "लगानी रकम", "लगानीको श्रोत", "कैफियत"].map((h) => (
              <th key={h} className={th}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i}>
              <td className={cn(td, "text-center")}>{devDigit(i + 1)}</td>
              <td className={td}>{orDots(r.name)}</td>
              <td className={td}>{orDots(r.address_phone)}</td>
              <td className={td}>{orDots(r.security_type)}</td>
              <td className={cn(td, "text-right")}>{orDots(r.invest_amount)}</td>
              <td className={td}>{orDots(r.source_of_fund)}</td>
              <td className={td}>{rawOr(r.remarks) || "—"}</td>
            </tr>
          ))}
          <tr style={{ background: "#F1F5F9" }}>
            <td className={td} />
            <td colSpan={3} className={cn(td, "text-right font-bold")}>जम्मा लगानी रकम</td>
            <td className={cn(td, "text-right font-bold")}>{t.total}</td>
            <td className={td} />
            <td className={td} />
          </tr>
        </tbody>
      </table>
      <div className="mt-6 font-bold" style={{ fontSize: 9.5, lineHeight: 1.6 }}>
        <p>प्रमाणित गर्नेको दस्तखतः</p>
        <p className="mt-2">{SIGN_DOTS}</p>
        <p className="mt-1">{`नामः ${orDots(data.certifying_name)}`}</p>
        <p>{`दर्जाः ${orDots(data.certifying_role)}`}</p>
        <p>{`मितिः ${orDots(data.certifying_date)}`}</p>
        <p>कम्पनीको छापः ..............................</p>
      </div>
    </div>
  );
}

/* ── the A4 wrapper ─────────────────────────────────────── */
function Paper({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{label}</p>
      <div
        style={{ fontFamily: PREVIEW_FONT }}
        className="mx-auto w-full max-w-[560px] rounded-lg bg-white p-[7%] text-[#1a1a1a] shadow-[0_24px_60px_-30px_rgba(0,0,0,.45)]"
      >
        {children}
      </div>
    </div>
  );
}

/* ── section wrapper (module scope ⇒ stable identity) ───────── */
function Section({ icon, title, sub, children, className }: {
  icon: string; title: string; sub?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={cn("p-4 sm:p-5", className)}>
      <div className="mb-3.5 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]">
          <Icon n={icon} className="h-4 w-4" />
        </span>
        <div>
          <p className="font-display text-[13.5px] font-bold text-[var(--ink)]">{title}</p>
          {sub && <p className="text-[11px] text-[var(--ks-muted)]">{sub}</p>}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════════
   StepperBar — the 6-pill format process from the screenshot:
   completed = mint-green pill + check circle, active = purple→blue
   gradient pill + number circle, upcoming = quiet outline pill;
   green connectors across the completed path, gray afterwards;
   प्रगति + % progress bar with the blue gradient fill.
   ═══════════════════════════════════════════════════════════════ */
function StepperBar({ step, maxStep, onGo }: { step: number; maxStep: number; onGo: (n: number) => void }) {
  const { p , openServicePaywall} = useApp();
  const pct = Math.round((step / STEP_COUNT) * 100);
  return (
    <div>
      <nav aria-label={p("कागजात बनाउने चरणहरू", "Document generation steps")}>
        <ol className="thin-scroll -mx-1 flex min-w-[640px] items-center gap-1.5 overflow-x-auto px-1 pb-1">
          {STEP_META.map((s, i) => {
            const n = i + 1;
            const done = n < step;
            const active = n === step;
            const reachable = n <= maxStep;
            return (
              <li key={s.ne} className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => reachable && onGo(n)}
                  aria-current={active ? "step" : undefined}
                  title={p(s.ne, s.en)}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3 transition-all duration-300",
                    done && "border-emerald-300 bg-emerald-50 text-emerald-800",
                    active && "border-transparent bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-[0_10px_26px_-10px_rgba(124,58,237,.6)]",
                    !done && !active && "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)]",
                    reachable ? "cursor-pointer hover:-translate-y-px" : "cursor-not-allowed opacity-55"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                      done && "bg-emerald-600 text-white",
                      active && "bg-white/25 text-white",
                      !done && !active && "border border-[var(--line)] text-[var(--ks-muted)]"
                    )}
                  >
                    {done ? <Icon n="check" className="h-3.5 w-3.5" sw={2.6} /> : n}
                  </span>
                  <span className={cn("whitespace-nowrap text-[11.5px] leading-tight", active ? "font-bold" : "font-semibold")}>
                    {p(s.ne, s.en)}
                  </span>
                </button>
                {i < STEP_COUNT - 1 && (
                  <span
                    aria-hidden
                    className={cn(
                      "h-[3px] min-w-3 flex-1 rounded-full transition-colors duration-300",
                      n < step ? "bg-emerald-500" : "bg-[var(--line)]"
                    )}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      {/* प्रगति — progress bar row, exactly like the format screenshot */}
      <div className="mt-3.5 flex items-center gap-3">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          {p("प्रगति", "Progress")}
        </span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_18%,transparent)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          />
        </div>
        <span className="shrink-0 text-[12.5px] font-bold tabular-nums text-[var(--ink)]">{pct}%</span>
      </div>
    </div>
  );
}

/* ── review row (label → value) for the final समीक्षा step ────── */
function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-[var(--line)] py-1.5 last:border-b-0">
      <span className="shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--ks-muted)]">{label}</span>
      <span className="min-w-0 break-words text-right text-[12.5px] font-semibold text-[var(--ink)]">
        {value.trim() || "………"}
      </span>
    </div>
  );
}

/* ── one review group card with a "jump back & edit" control ── */
function ReviewGroup({ icon, title, stepNo, onGo, rows }: {
  icon: string; title: string; stepNo: number; onGo: (n: number) => void; rows: [string, string][];
}) {
  const { p , openServicePaywall} = useApp();
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]">
            <Icon n={icon} className="h-3.5 w-3.5" />
          </span>
          <p className="font-display text-[12.5px] font-bold text-[var(--ink)]">{title}</p>
        </span>
        <button
          type="button"
          onClick={() => onGo(stepNo)}
          className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
        >
          <Icon n="file-edit" className="h-3 w-3" />
          {p("सम्पादन", "Edit")}
        </button>
      </div>
      <div>{rows.map(([l, v]) => <ReviewRow key={l} label={l} value={v} />)}</div>
    </Card>
  );
}

/* ── signature map (who signs which page) — step ५ helper ────── */
function SigMapTable({ data }: { data: IisForm }) {
  const { p , openServicePaywall} = useApp();
  const rows: [string, string, string][] = [
    [p("पृष्ठ १–३ · निर्णय प्रमाणित गर्ने", "Pages 1–3 · certify the decisions"), `${data.chairperson_role.trim() || "………"} — ${data.chairperson_name.trim() || "………"}`],
    [p("पृष्ठ ४ · निवेदन पत्र (निवेदक)", "Page 4 · application letter (applicant)"), `${data.authorized_role.trim() || "………"} — ${data.authorized_name.trim() || "………"}`],
    [p("पृष्ठ ५–६ · दर्ता किताब र लगानी फारम", "Pages 5–6 · register book & investment form"), `${data.certifying_role.trim() || "………"} — ${data.certifying_name.trim() || "………"}`],
  ];
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)]">
      {rows.map(([where, who], i) => (
        <div key={i} className={cn("grid grid-cols-[1.2fr_1fr] gap-2 px-3 py-2.5", i > 0 && "border-t border-[var(--line)]", i % 2 === 0 && "bg-[color-mix(in_srgb,var(--ks-muted)_7%,transparent)]")}>
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)]">
            <Icon n="pen" className="h-3.5 w-3.5 shrink-0" />
            {where}
          </p>
          <p className="text-[12px] font-bold text-[var(--ink)]">{who}</p>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   Component — the 6-step wizard
   ═══════════════════════════════════════════════════════════════ */
export default function InitialInfoShare({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<IisForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: currentFiscalYear(),
    dispatch_no: "",
    incorporation_date: "",
    incorporation_meeting_date: formatBsFull(todayBs()),
    auditor_meeting_date: formatBsFull(todayBs()),
    board_meeting_date: formatBsFull(todayBs()),
    application_date: formatBsFull(todayBs()),
    certifying_date: formatBsFull(todayBs()),
    par_value: "",
    chairperson_name: "",
    chairperson_role: "अध्यक्ष",
    authorized_name: "",
    authorized_role: "संचालक",
    authorized_cit_no: "",
    certifying_name: "",
    certifying_role: "अध्यक्ष",
    auditor_name: "",
    auditor_license_no: "",
    auditor_address: "",
    auditor_phone: "",
    auditor_remuneration: "",
  }));

  const [sh, setSh] = useState<ShareholderRow[]>(() => [emptyShareholder(), emptyShareholder()]);
  const [inv, setInv] = useState<InvestorRow[]>(() => [emptyInvestor()]);

  const [showErrors, setShowErrors] = useState(false);
  /* company vault selection (kept out of the printable form data) */
  const [vaultCompanyId, setVaultCompanyId] = useState("");
  const lastVaultAuto = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  /* ── wizard state (the format process) ────────────────────── */
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const stepperRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<IisForm>) => setData((d) => ({ ...d, ...patch }));

  const addSh = () => setSh((rows) => (rows.length >= 20 ? rows : [...rows, emptyShareholder()]));
  const addInv = () => setInv((rows) => (rows.length >= 20 ? rows : [...rows, emptyInvestor()]));

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof IisForm | "shareholders"; msg: string }[] = [];
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिष्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Company registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्षको नाम आवश्यक छ", "Chairperson name is required") });
    if (!sh.some((r) => r.name_address.trim())) {
      list.push({ key: "shareholders", msg: p("कम्तीमा एक शेयरधनीको नाम भर्नुहोस्", "Enter at least one shareholder's name") });
    }
    return list;
  }, [data, sh, p]);

  const issueFor = (key: keyof IisForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);
  const shIssue = showErrors ? issues.find((i) => i.key === "shareholders")?.msg : undefined;

  /* ── totals for the form's live summary chips ─────────────── */
  const t = useMemo(() => shTotals(sh), [sh]);
  const ti = useMemo(() => invTotals(inv), [inv]);

  /* ── wizard navigation ────────────────────────────────────── */
  const goTo = (n: number) => {
    const clamped = Math.max(1, Math.min(STEP_COUNT, n));
    setStep(clamped);
    setMaxStep((m) => Math.max(m, clamped));
    /* bring the stepper + fresh step panel into view (Navbar-safe) */
    stepperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const back = () => goTo(step - 1);

  const reveal = (key: keyof IisForm | "shareholders") => {
    const el =
      key === "shareholders"
        ? document.getElementById("iis-shareholders")
        : document.getElementById(`iis-${String(key)}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = (STEP_REQUIRED[step - 1] ?? [])
      .map((k) => issues.find((i) => i.key === k))
      .find(Boolean);
    if (hit) {
      setShowErrors(true);
      toast(hit.msg, "warn");
      reveal(hit.key);
      return;
    }
    goTo(step + 1);
  };

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    setShowErrors(true);
    if (issues.length > 0) {
      toast(issues[0].msg, "warn");
      /* land the visitor on the step that owns the first issue */
      const ownerStep = stepForKey(issues[0].key) || step;
      if (ownerStep !== step) goTo(ownerStep);
      window.setTimeout(() => reveal(issues[0].key), 350);
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/initial-info-share/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({ ...data, shareholders: sh, investors: inv }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "initial-info-share", amount: j402.error.details.amount_npr ?? 0, title: "Initial Information & Share Distribution", titleNe: "कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड" });
          return;
        }
        /* non-payment 402 (quota / subscribe) — the generic error
           handler below shows the server's message */
      }
      if (!res.ok) {
        let msg = p("कागजात बनाउन सकिएन — पुनः प्रयास गर्नुहोस्", "Could not generate the pack — please try again");
        try {
          const j = await res.json();
          if (j?.error?.message) msg = j.error.message;
        } catch { /* binary error body — keep default message */ }
        toast(msg, "warn");
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") ?? "";
      const m = /filename\*=(?:UTF-8'')"?([^";]+)"?/.exec(cd) ?? /filename="([^";]+)"/.exec(cd);
      const name = m ? decodeURIComponent(m[1]) : "Initial_Info_Share_Distribution_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("६ कागजातको प्याक तयार भयो — डाउनलोड सुरु भयो", "6-document pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: IisView = { data, sh, inv };
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the six documents this service prints (step १ overview + review) */
  const packDocs: [string, string][] = [
    [p("पृष्ठ १", "Page 1"), p("कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट", "Incorporation & initial share allotment minute")],
    [p("पृष्ठ २", "Page 2"), p("लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय", "Auditor appointment info & decision")],
    [p("पृष्ठ ३", "Page 3"), p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute")],
    [p("पृष्ठ ४", "Page 4"), p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र", "Application letter to the Company Registrar (CAMIS)")],
    [p("पृष्ठ ५", "Page 5"), p("शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)", "Shareholder register book (Sec. 46(1))")],
    [p("पृष्ठ ६", "Page 6"), p("लगानीको श्रोत फारम", "Investment source form")],
  ];

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps. Step switches swap whole
     step panels (never the focused input mid-keystroke). */
  return (
    <IisCtx.Provider value={{ data, set, sh, setSh, inv, setInv, issueFor }}>
      <style>{`
@keyframes iisStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.iis-step-anim{animation:iisStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.iis-step-anim{animation:none}}
`}</style>
    <div className="space-y-4 pb-24 xl:pb-0">

      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" variant="outline" icon="chevron" className="[&>svg]:rotate-90" onClick={onExit}
              aria-label={p("सबै सेवामा फर्कनुहोस्", "Back to All Services")}>
              {p("सबै सेवामा फर्कनुहोस्", "Back to All Services")}
            </Btn>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">
              {p("स्वतः कागजात बनाउने", "Auto-generate your document pack")}
            </p>
          </div>
          <h1 className="mt-1 font-display text-[clamp(1.35rem,3vw,1.85rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {p("कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड (CAMIS प्याक)", "Initial Information & Share Distribution")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("CAMIS अनुपालन प्याक", "CAMIS compliance pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("६ पृष्ठको प्याक", "6-page pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("८ मिनेट", "8 min")}</span>
          </p>
        </div>
      </div>

      {/* the 6-step format process — stepper + प्रगति bar */}
      <div ref={stepperRef} className="scroll-mt-24">
        <Card className="p-4 sm:p-5">
          <StepperBar step={step} maxStep={maxStep} onGo={goTo} />
        </Card>
      </div>

      {/* step panel + live preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the current step ── */}
        <div className="space-y-4 xl:col-span-7">
          <div key={step} className="iis-step-anim space-y-4">

            {/* ═══ चरण १ — सेवा र दर्ता ═══ */}
            {step === 1 && (
              <>
                <Section icon="file-stack" title={p("सेवा र दर्ता", "Service & Filing")}
                  sub={p("यो सेवाबाट के बन्छ र कहाँ पेश गरिन्छ — निवेदनको दर्ता विवरणसँगै ।", "What this service produces and where it is filed — with the application's filing details.")}>
                  <div className="mb-3">
                    <CompanyVaultPicker
                      value={vaultCompanyId}
                      onChange={setVaultCompanyId}
                      onFill={(v) => setData((d) => mergeVaultValues(d, v, lastVaultAuto.current))}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {packDocs.map(([pg, doc], i) => (
                      <div key={doc} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(i + 1)}</span>
                        <div className="min-w-0">
                          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{pg}</p>
                          <p className="text-[12px] font-semibold leading-snug text-[var(--ink)]">{doc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] px-3 py-2 text-[11.5px] font-semibold text-[var(--ink-soft)]">
                    <Icon n="landmark" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                    {p("पेश गर्ने कार्यालयः कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर (CAMIS अनलाइन प्रणाली)", "Filed at: Office of the Company Registrar, Tripureshwor (CAMIS online system)")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("आर्थिक वर्ष (पत्र संख्या)", "Fiscal year (letter no.)")}
                      hint={p("निवेदन पत्रको 'पत्र संख्याः' मा छपाई हुन्छ ।", "Prints as the application letter's पत्र संख्या.")}>
                      <Txt k="fiscal_year" ph="२०८२/८३" />
                    </Field>
                    <Field label={p("चलानी नं.", "Dispatch no.")}
                      hint={p("निवेदन पत्रको 'चलानी नं.' मा ।", "The application letter's चलानी no.")}>
                      <Txt k="dispatch_no" ph="१५" />
                    </Field>
                    <Field label={p("निवेदन मिति", "Application date")}
                      hint={p("निवेदन पत्रको 'मितिः' मा ।", "The application letter's मिति.")}>
                      <Txt k="application_date" ph="२०८२ साल साउन ८" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — कम्पनी सेटअप ═══ */}
            {step === 2 && (
              <Section icon="building" title={p("कम्पनी सेटअप", "Company Setup")}
                sub={p("हरेक पृष्ठको लेटरहेडमा छपाई हुन्छ ।", "Prints on every page's letterhead.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("कम्पनीको नाम", "Company name")} required>
                    <Txt k="company_name" ph="हिमालय टेक प्रा. लि." />
                  </Field>
                  <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")} required>
                    <Txt k="registered_address" ph="काठमाडौं महानगरपालिका-३२, कालिमाटी" />
                  </Field>
                  <Field label={p("कम्पनी दर्ता नं.", "Company registration no.")} required>
                    <Txt k="reg_number" ph="२५०११/२०८१/८२" />
                  </Field>
                  <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                    <Txt k="pan_number" ph="६०१२३४५६७" />
                  </Field>
                  <Field label={p("सम्पर्क नं.", "Contact no.")}>
                    <Txt k="contact_no" ph="०१-४२३४५६७" />
                  </Field>
                  <Field label={p("कम्पनी दर्ता मिति", "Incorporation date")}
                    hint={p("माइन्युट र निवेदन पत्रमा 'दर्ता मितिः' भनी छपाई हुन्छ ।", "Prints as दर्ता मिति in the minute & application.")}>
                    <Txt k="incorporation_date" ph="२०८१ साल भदौ १५" />
                  </Field>
                  <Field label={p("प्रति शेयर अंकित मूल्य (रू.)", "Par value per share (Rs.)")}
                    hint={p("बाँडफाँड तालिकाको शीर्षकमा छपाई हुन्छ ।", "Prints in the allotment table caption.")}>
                    <Txt k="par_value" ph="१००" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — पक्ष र विवरण ═══ */}
            {step === 3 && (
              <>
                <Section icon="user-check" title={p("अध्यक्ष, अख्तियारप्राप्त तथा प्रमाणित गर्ने", "Chairperson, authorized & certifying persons")}
                  sub={p("बैठक अध्यक्षता, निवेदन हस्ताक्षर र प्रमाणित गर्ने पक्षहरू ।", "The meeting chair, the application signatory and the certifying parties.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("अध्यक्षको नाम", "Chairperson name")} required
                      hint={p("बैठक अध्यक्षता र निर्णय प्रमाणित गर्ने ।", "Chairs the meetings; certifies the decisions.")}>
                      <Txt k="chairperson_name" ph="राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("अध्यक्षको पद", "Chairperson role")}>
                      <Txt k="chairperson_role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
                    </Field>
                    <Field label={p("अख्तियारप्राप्त व्यक्तिको नाम", "Authorized person name")}
                      hint={p("निर्णय नं. २ र निवेदन पत्रको हस्ताक्षरमा ।", "Decision no. 2 + the application signature.")}>
                      <Txt k="authorized_name" ph="सीता श्रेष्ठा" />
                    </Field>
                    <Field label={p("अख्तियारप्राप्तको पद", "Authorized person role")}>
                      <Txt k="authorized_role" ph="संचालक" />
                    </Field>
                    <Field label={p("अख्तियारप्राप्तको ना.प्र.नं.", "Authorized person citizenship no.")}>
                      <Txt k="authorized_cit_no" ph="६७-०१-७९-०५६७८" />
                    </Field>
                    <Field label={p("प्रमाणित गर्नेको नाम", "Certifying name")}
                      hint={p("दर्ता किताब र लगानी फारम प्रमाणित गर्ने ।", "Certifies the register book & investment form.")}>
                      <Txt k="certifying_name" ph="राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("प्रमाणित गर्नेको दर्जा", "Certifying role")}>
                      <Txt k="certifying_role" ph="अध्यक्ष" />
                    </Field>
                  </div>
                </Section>

                <Section icon="badge" title={p("लेखापरीक्षक (अडिटर) विवरण", "Auditor details")}
                  sub={p("पृष्ठ २ को नियुक्ति तालिका र पृष्ठ ३ को निर्णय नं. १ मा छपाई हुन्छ ।", "Prints in page 2's appointment table and page 3's decision no. 1.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("लेखापरीक्षक / फर्मको नाम", "Auditor name / firm")}>
                      <Txt k="auditor_name" ph="शर्मा एण्ड कम्पनी, चार्टर्ड एकाउन्टेन्ट्स" />
                    </Field>
                    <Field label={p("आइक्यान / दर्ता प्रमाणपत्र नं.", "ICAN / licence no.")}>
                      <Txt k="auditor_license_no" ph="आइक्यान-१२३४" />
                    </Field>
                    <Field label={p("ठेगाना", "Address")}>
                      <Txt k="auditor_address" ph="काठमाडौं, न्यू बानेश्वर" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Phone")}>
                      <Txt k="auditor_phone" ph="९८४१२३४५६७" />
                    </Field>
                    <Field label={p("पारिश्रमिक / अन्य शर्त", "Remuneration / terms")} className="sm:col-span-2">
                      <Txt k="auditor_remuneration" ph="सम्झौता बमोजिम" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — मुख्य सर्ती (शेयर तथा लगानी तालिका) ═══ */}
            {step === 4 && (
              <>
                <div id="iis-shareholders" />
                <Section icon="users" title={p("शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)", "Shareholder register (Sec. 46(1))")}
                  sub={p("१२ महले तालिका — शेयरधनी थप्दै जानुहोस्; जम्मा स्वतः गणना हुन्छ ।", "The 12-column register — add shareholders freely; totals auto-sum.")}>
                  <div className="space-y-2.5">
                    {sh.map((_, i) => (
                      <ShRowEditor key={i} i={i} />
                    ))}
                  </div>
                  {shIssue && (
                    <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--crimson)]">
                      <Icon n="warn" className="h-3.5 w-3.5" />
                      {shIssue}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Btn size="sm" variant="soft" icon="plus" onClick={addSh}>{p("शेयरधनी थप्नुहोस्", "Add shareholder")}</Btn>
                    <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ks-muted)]">
                      <Badge tone="muted">{`जम्मा थानः ${t.totalKitta}`}</Badge>
                      <Badge tone="muted">{`चुक्ताः रू. ${t.totalPaid}`}</Badge>
                      <Badge tone="muted">{`बाँकीः रू. ${t.totalUnpaid}`}</Badge>
                    </span>
                  </div>
                </Section>

                <Section icon="wallet" title={p("लगानीको श्रोत फारम", "Investment source form")}
                  sub={p("लगानीकर्ता थप्दै जानुहोस् — जम्मा लगानी स्वतः गणना हुन्छ ।", "Add investors freely — the investment total auto-sums.")}>
                  <div className="space-y-2.5">
                    {inv.map((_, i) => (
                      <InvRowEditor key={i} i={i} />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Btn size="sm" variant="soft" icon="plus" onClick={addInv}>{p("लगानीकर्ता थप्नुहोस्", "Add investor")}</Btn>
                    <Badge tone="muted">{`जम्मा लगानीः रू. ${ti.total}`}</Badge>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — मिति र हस्ताक्षर ═══ */}
            {step === 5 && (
              <>
                <Section icon="calendar-check" title={p("बैठक तथा प्रमाणित मितिहरू", "Meeting & certification dates")}
                  sub={p("मितिहरू वि.सं. मा भर्नुहोस् — जस्तोः २०८२ साल साउन ५", "Enter dates in BS — e.g. २०८२ साल साउन ५")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("स्थापना बैठक मिति", "Incorporation meeting date")}
                      hint={p("पृष्ठ १ को 'आज मिति' मा ।", "Page 1's opening date.")}>
                      <Txt k="incorporation_meeting_date" ph="२०८१ साल भदौ २०" />
                    </Field>
                    <Field label={p("अडिटर नियुक्ति बैठक मिति", "Auditor meeting date")}
                      hint={p("पृष्ठ २ को 'आज मिति' मा ।", "Page 2's opening date.")}>
                      <Txt k="auditor_meeting_date" ph="२०८१ साल भदौ २०" />
                    </Field>
                    <Field label={p("संचालक समिति बैठक मिति", "Board meeting date")}
                      hint={p("पृष्ठ ३ को 'आज मिति' मा ।", "Page 3's opening date.")}>
                      <Txt k="board_meeting_date" ph="२०८२ साल साउन ५" />
                    </Field>
                    <Field label={p("प्रमाणित मिति", "Certifying date")}
                      hint={p("दर्ता किताब र लगानी फारमको प्रमाणित खण्डमा ।", "The register book & investment form certification.")}>
                      <Txt k="certifying_date" ph="२०८२ साल साउन ८" />
                    </Field>
                  </div>
                </Section>

                <Section icon="pen" title={p("हस्ताक्षर नियन्त्रण", "Signature control")}
                  sub={p("चरण ३ का पक्षहरू कुन पृष्ठमा हस्ताक्षर गर्छन् — छपाईमा यही बमोजिम देखिन्छ ।", "Which party signs which page — exactly as printed.")}>
                  <SigMapTable data={data} />
                </Section>
              </>
            )}

            {/* ═══ चरण ६ — समीक्षा र नियन्त्रण ═══ */}
            {step === 6 && (
              <>
                {/* pending issues control */}
                {issues.length > 0 ? (
                  <Card className="border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson)]">
                        <Icon n="warn" className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                          {p(`${toNepaliDigits(String(issues.length))} विवरण बाँकी छ`, `${issues.length} field${issues.length > 1 ? "s" : ""} still pending`)}
                        </p>
                        <p className="text-[11px] text-[var(--ks-muted)]">{p("जारी राख्नुअघि यी विवरणहरू पूरा गर्नुहोस् ।", "Complete these before generating the pack.")}</p>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {issues.map((it) => (
                        <li key={String(it.key)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2">
                          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink)]">
                            <Icon n="warn" className="h-3.5 w-3.5 text-[var(--crimson)]" />
                            {it.msg}
                          </span>
                          <Btn size="sm" variant="outline" icon="arrow" onClick={() => goTo(stepForKey(it.key) || step)}>
                            {p("जानुहोस्", "Go")}
                          </Btn>
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : (
                  <Card className="flex items-center gap-3 p-4" grad>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl grad-fill text-white">
                      <Icon n="check" className="h-4.5 w-4.5" sw={2.4} />
                    </span>
                    <p className="text-[12.5px] font-bold text-[var(--ink)]">
                      {p("सबै आवश्यक विवरण भरिएको छ — प्याक बनाउन तयार ।", "All required details are in — ready to generate the pack.")}
                    </p>
                  </Card>
                )}

                {/* review groups */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ReviewGroup icon="file-stack" title={p("सेवा र दर्ता", "Service & filing")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("आर्थिक वर्ष", "Fiscal year"), data.fiscal_year],
                      [p("चलानी नं.", "Dispatch no."), data.dispatch_no],
                      [p("निवेदन मिति", "Application date"), data.application_date],
                    ]} />
                  <ReviewGroup icon="building" title={p("कम्पनी सेटअप", "Company setup")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), data.company_name],
                      [p("ठेगाना", "Address"), data.registered_address],
                      [p("दर्ता नं. / PAN", "Reg. no. / PAN"), `${data.reg_number} / ${data.pan_number}`],
                      [p("दर्ता मिति", "Incorp. date"), data.incorporation_date],
                      [p("अंकित मूल्य", "Par value"), data.par_value],
                    ]} />
                  <ReviewGroup icon="user-check" title={p("पक्ष र लेखापरीक्षक", "Parties & auditor")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("अध्यक्ष", "Chairperson"), `${data.chairperson_name} (${data.chairperson_role})`],
                      [p("अख्तियारप्राप्त", "Authorized"), `${data.authorized_name} (${data.authorized_role})`],
                      [p("प्रमाणित गर्ने", "Certifying"), `${data.certifying_name} (${data.certifying_role})`],
                      [p("लेखापरीक्षक", "Auditor"), `${data.auditor_name} — ${data.auditor_license_no}`],
                    ]} />
                  <ReviewGroup icon="layers" title={p("शेयर तथा लगानी (मुख्य सर्ती)", "Shares & investment (main terms)")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("शेयरधनी", "Shareholders"), p(`${devDigit(t.rows.length)} जना`, `${t.rows.length} listed`)],
                      [p("जम्मा थान", "Total shares"), t.totalKitta],
                      [p("चुक्ता / बाँकी", "Paid / unpaid"), `रू. ${t.totalPaid} / रू. ${t.totalUnpaid}`],
                      [p("लगानीकर्ता", "Investors"), p(`${devDigit(ti.rows.length)} जना — रू. ${ti.total}`, `${ti.rows.length} — Rs. ${ti.total}`)],
                    ]} />
                  <ReviewGroup icon="pen" title={p("मिति र हस्ताक्षर", "Dates & signatures")} stepNo={5} onGo={goTo}
                    rows={[
                      [p("स्थापना बैठक", "Incorp. meeting"), data.incorporation_meeting_date],
                      [p("अडिटर बैठक", "Auditor meeting"), data.auditor_meeting_date],
                      [p("संचालक बैठक", "Board meeting"), data.board_meeting_date],
                      [p("प्रमाणित मिति", "Certifying date"), data.certifying_date],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p("सबै भयो? अब ६ कागजातको CAMIS प्याक बनाउनुहोस् ।", "All set? Generate your 6-document CAMIS pack.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("स्थापना माइन्युट + अडिटर नियुक्ति + संचालक समिति निर्णय + CAMIS निवेदन + दर्ता किताब + लगानी फारम — Kalimati फन्टमा एउटै .docx मा ।",
                        "Incorporation minute + auditor appointment + board minute + CAMIS application + share register + investment form — one .docx in Kalimati font.")}
                    </p>
                  </div>
                  <Btn variant="primary" size="lg" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
                    {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
                  </Btn>
                </Card>
              </>
            )}
          </div>

          {/* wizard navigation — Back / Next (or Generate on the last step) */}
          <div className="flex items-center justify-between gap-3">
            {step > 1 ? (
              <Btn variant="outline" icon="chevron" className="[&>svg]:rotate-90" onClick={back}
                aria-label={p("अघिल्लो चरण", "Previous step")}>
                {p("पछाडि", "Back")}
              </Btn>
            ) : (
              <span aria-hidden />
            )}
            <p className="hidden text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--ks-muted)] sm:block">
              {`${p("चरण", "Step")} ${devDigit(step)}/${devDigit(STEP_COUNT)} — ${p(cur.ne, cur.en)}`}
            </p>
            {step < STEP_COUNT ? (
              <Btn iconRight="arrow" onClick={next} aria-label={p("अर्को चरण", "Next step")}>
                {p("अर्को चरण", "Next step")}
              </Btn>
            ) : (
              <Btn icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
                {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
              </Btn>
            )}
          </div>
        </div>

        {/* ── right: live preview (six pages) ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">{`A4 · Kalimati ×${toNepaliDigits("6")}`}</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] space-y-5 overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <Paper label={p("पृष्ठ १ — स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट", "Page 1 — Incorporation & initial share allotment minute")}>
                <IncorporationPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ २ — लेखापरीक्षक नियुक्ति निर्णय", "Page 2 — Auditor appointment decision")}>
                <AuditorPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ३ — संचालक समितिको बैठक निर्णय", "Page 3 — Board meeting minute")}>
                <BoardMinutePaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ४ — CAMIS निवेदन पत्र", "Page 4 — CAMIS application letter")}>
                <CamisPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ५ — शेयरवालाको दर्ता किताब (दफा ४६)", "Page 5 — Shareholder register (Sec. 46(1))")}>
                <RegisterPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ६ — लगानीको श्रोत फारम", "Page 6 — Investment source form")}>
                <InvestPaper v={view} />
              </Paper>
            </div>
            <p className="text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
              {p("ब्राउजरले Kalimati नभएका ठाउँमा नेपाली फन्ट देखाउँछ — डाउनलोड गरिएको .docx भने Kalimati फन्टमै खोलिन्छ ।",
                "The browser falls back to a Devanagari font if Kalimati is absent — the downloaded .docx always carries Kalimati.")}
            </p>
            {/* generated result card */}
            {result && (
              <Card className="p-4" grad>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl grad-fill text-white shadow-[0_12px_26px_-12px_var(--shadow-a)]">
                    <Icon n="check" className="h-5 w-5" sw={2.4} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[13px] font-bold text-[var(--ink)]">{result.name}</p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("६ कागजातको प्याक तयार भयो", "6-document pack ready")} · {(result.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <Btn size="sm" variant="soft" icon="file-down"
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = result.url;
                      a.download = result.name;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      toast(p("डाउनलोड सुरु भयो", "Download started"), "ok");
                    }}>
                    {p("फेरि डाउनलोड", "Download again")}
                  </Btn>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* mobile sticky wizard bar — Back · step · Next/Generate */}
      <div className="fixed inset-x-0 bottom-[68px] z-[65] flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_94%,transparent)] p-3 backdrop-blur-xl xl:hidden">
        <Btn size="sm" variant="outline" icon="chevron" className="[&>svg]:rotate-90" disabled={step === 1} onClick={back}
          aria-label={p("अघिल्लो चरण", "Previous step")}>
          {p("पछाडि", "Back")}
        </Btn>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[11px] font-bold text-[var(--ink)]">
            {`${p("चरण", "Step")} ${devDigit(step)}/${devDigit(STEP_COUNT)} — ${p(cur.ne, cur.en)}`}
          </p>
          <div className="mx-auto mt-1 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ks-muted)_18%,transparent)]">
            <div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        {step < STEP_COUNT ? (
          <Btn size="sm" iconRight="arrow" onClick={next} aria-label={p("अर्को चरण", "Next step")}>
            {p("अर्को", "Next")}
          </Btn>
        ) : (
          <Btn size="sm" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
            {busy ? p("बनाइँदै…", "…") : p("बनाउनुहोस्", "Generate")}
          </Btn>
        )}
      </div>
    </div>
    </IisCtx.Provider>
  );
}
