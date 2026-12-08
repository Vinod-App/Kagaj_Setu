"use client";
/* ══════════════════════════════════════════════════════════════
   Annual Tax Return Pack (वार्षिक कर रिटर्न प्याक) —
   dedicated visitor-driven auto-generator for the official
   three-document Annual Tax Return Pack:

     कागजात १ — संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय
                (माइन्युट) with the उपस्थिति attendance table,
                प्रस्तावहरु १–३ and निर्णय नं. १ / २ carrying the
                audited figures
     कागजात २ — आन्तरिक राजस्व कार्यालय निवेदन पत्र with the
                पत्र संख्या / चलानी नं. box, the financial &
                tax summary table and संलग्न कागजातहरु
     कागजात ३ — वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा
                अख्तियारनामा पत्र

   • D-01 / D-03 return form type selector
   • Dynamic directors (उपस्थिति) list with add/remove rows
   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/tax-return-pack/generate → downloadable .docx
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
interface Director {
  name: string;
  role: string;
  shares: string;
}

interface TaxReturnForm {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* fiscal years, dispatch & dates */
  fiscal_year: string;
  current_fiscal_year: string;
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* tax office & auditor details */
  tax_officer_designation: string;
  tax_office_name: string;
  tax_office_address: string;
  auditor_firm: string;
  auditor_ican: string;
  /* tax return & financial summary */
  tax_submission_no: string;
  annual_turnover: string;
  net_profit_loss: string;
  taxable_income: string;
  income_tax_amount: string;
  tax_voucher_no: string;
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* संलग्न कागजात — newline separated ({{…}} tokens auto-fill) */
  enclosure_list: string;
}

/* ── the return form types visitors choose between ───────────── */
type FormKey = "d01" | "d03";

const RETURN_TYPES: Record<FormKey, { label: string; ne: string; en: string; icon: string; dNe: string; dEn: string }> = {
  d01: {
    label: "D-01",
    ne: "आय विवरण फाराम नं. D-01",
    en: "Income Tax Return — Form D-01",
    icon: "calculator",
    dNe: "आन्तरिक राजस्व विभागको अनलाइन प्रणालीमा दाखिला गरिने ढाँचा नं. D-01 को वार्षिक आय विवरण ।",
    dEn: "Annual income tax return filed as Form D-01 in the IRD online system.",
  },
  d03: {
    label: "D-03",
    ne: "आय विवरण फाराम नं. D-03",
    en: "Income Tax Return — Form D-03",
    icon: "receipt",
    dNe: "आन्तरिक राजस्व विभागको अनलाइन प्रणालीमा दाखिला गरिने ढाँचा नं. D-03 को वार्षिक आय विवरण ।",
    dEn: "Annual income tax return filed as Form D-03 in the IRD online system.",
  },
};

/* ── defaults ───────────────────────────────────────────────── */
/* the official five annexes — {{…}} tokens auto-fill from the form */
const DEFAULT_ENCLOSURES = [
  "१. अनलाइन आय विवरण ({{return_form_type}}) को प्रमाणित प्रति – १ थान ।",
  "२. लेखापरीक्षक {{auditor_firm}} द्वारा प्रमाणित आ.व. {{fiscal_year}} को लेखापरीक्षण प्रतिवेदन (Audited Report) – १ थान ।",
  "३. आयकर दाखिला गरेको बैंक भौचर तथा अग्रिम कर / E-TDS मिलान विवरण – १/१ थान ।",
  "४. वार्षिक आय विवरण स्वीकृत गर्ने संचालक समितिको निर्णय (माइन्युट) तथा अख्तियारनामा – १/१ थान ।",
  "५. अघिल्लो आर्थिक वर्षको कर चुक्ता प्रमाणपत्र तथा मूल्य अभिवृद्धि कर (VAT) विवरण रुजु पाना ।",
];

/* current BS fiscal year tag, e.g. २०८२/८३ — the पत्र संख्या year */
function currentFiscalYear(): string {
  const t = todayBs();
  const start = t.month >= 4 ? t.year : t.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, "0")}`);
}

/* the fiscal year just ended — the one being audited & returned */
function auditFiscalYear(): string {
  const t = todayBs();
  const start = (t.month >= 4 ? t.year : t.year - 1) - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, "0")}`);
}

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ══════════════════════════════════════════════════════════════
   Txt / Area / Paper / Section (and the three preview papers)
   live at module scope (one stable identity for the whole
   session); the inputs read the live form binding through
   ATRFormCtx and the preview papers read an AtrView snapshot,
   so keystrokes only re-render — they never remount, and the
   caret never jumps or vanishes. */
const ATRFormCtx = createContext<{
  data: TaxReturnForm;
  set: (patch: Partial<TaxReturnForm>) => void;
  issueFor: (key: keyof TaxReturnForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof TaxReturnForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(ATRFormCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`tr-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<TaxReturnForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

function Area({ k, ph, rows = 3, className }: { k: keyof TaxReturnForm; ph?: string; rows?: number; className?: string }) {
  const { data, set, issueFor } = useContext(ATRFormCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`tr-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<TaxReturnForm>)}
      placeholder={ph}
      rows={rows}
      aria-invalid={!!issue}
      className={cn(inputCls, "thin-scroll resize-y bg-[var(--panel)] leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const withComma = (v: string) => {
  const t = v.trim().replace(/[,\s]+$/, "");
  return t ? `${t},` : "";
};
const devDigit = (n: number) => "०१२३४५६७८९"[n] ?? String(n);
const npr = (v: string) => `रू. ${orDots(v)}।–`;
const SIGN_DOTS = "..............................................";

/* snapshot the three stable preview papers read */
interface AtrView {
  data: TaxReturnForm;
  directors: Director[];
  formType: string;
  meetingDateForMinute: string;
  enclosures: string[];
}

/* substitute {{token}} placeholders in the enclosure lines — the
   return form type lives in its own selector state, so it is
   handed in explicitly */
function applyTokens(text: string, d: TaxReturnForm, formType: string): string {
  const map: Record<string, string> = {
    company_name: d.company_name.trim(),
    registered_address: d.registered_address.trim(),
    reg_number: d.reg_number.trim(),
    pan_number: d.pan_number.trim(),
    contact_no: d.contact_no.trim(),
    fiscal_year: d.fiscal_year.trim(),
    current_fiscal_year: d.current_fiscal_year.trim(),
    dispatch_no: d.dispatch_no.trim(),
    meeting_date: d.meeting_date.trim(),
    application_date: d.application_date.trim(),
    tax_officer_designation: d.tax_officer_designation.trim(),
    tax_office_name: d.tax_office_name.trim(),
    tax_office_address: d.tax_office_address.trim(),
    auditor_firm: d.auditor_firm.trim(),
    auditor_ican: d.auditor_ican.trim(),
    return_form_type: formType,
    tax_submission_no: d.tax_submission_no.trim(),
    annual_turnover: d.annual_turnover.trim(),
    net_profit_loss: d.net_profit_loss.trim(),
    taxable_income: d.taxable_income.trim(),
    income_tax_amount: d.income_tax_amount.trim(),
    tax_voucher_no: d.tax_voucher_no.trim(),
    chairperson_name: d.chairperson_name.trim(),
    chairperson_role: d.chairperson_role.trim(),
    authorized_person_name: d.authorized_person_name.trim(),
    authorized_person_role: d.authorized_person_role.trim(),
    authorized_person_cit_no: d.authorized_person_cit_no.trim(),
  };
  return text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (whole, key: string) =>
    key in map && map[key] ? map[key] : whole
  );
}

/* ── the letterhead every preview page carries ──────────────── */
function Letterhead({ v }: { v: AtrView }) {
  const { data } = v;
  return (
    <>
      <p className="text-center font-bold leading-snug" style={{ fontSize: 13.5 }}>{orDots(data.company_name)}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{`रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}`}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>
        {`कम्पनी दर्ता नं. ${orDots(data.reg_number)} | स्थायी लेखा नं. (PAN/VAT): ${orDots(data.pan_number)} | सम्पर्कः ${orDots(data.contact_no)}`}
      </p>
      <div className="mt-1 border-b border-black" />
    </>
  );
}

/* ── preview 1 — माइन्युट ──────────────────────────────────── */
function MinutePaper({ v }: { v: AtrView }) {
  const { data, directors, meetingDateForMinute } = v;
  const fy = orDots(data.fiscal_year);
  const hasAttendance = directors.some((d) => d.name.trim() || d.role.trim() || d.shares.trim());
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold leading-snug" style={{ fontSize: 12 }}>संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय (माइन्युट)</p>
      <p className="mt-[2px] text-center font-bold" style={{ fontSize: 10 }}>{`(आर्थिक वर्ष ${fy} को लेखापरीक्षण प्रतिवेदन, वार्षिक आय विवरण - Income Tax Return तथा कर चुक्ता प्रमाणपत्र सम्बन्धी)`}</p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${meetingDateForMinute} गते का दिन यस ${orDots(data.company_name)} का ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(data.registered_address)} मा बैठक / सभा बसी आर्थिक वर्ष ${fy} को लेखापरीक्षण गरिएको वित्तीय विवरण (Audited Financial Statements) स्वीकृत गरी आयकर ऐन, २०५८ को दफा ९६ बमोजिम ${orDots(data.tax_office_name)} मा वार्षिक आय विवरण (Income Tax Return - D01/D03) दाखिला गर्ने तथा कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) लिने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>उपस्थितिः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <thead>
          <tr>
            {["सि.नं.", "संचालक / शेयरधनीको नाम", "पद / हैसियत", "शेयर संख्या / विवरण", "दस्तखत"].map((h) => (
              <th key={h} className="border border-black px-1 py-[3px] text-center font-bold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(hasAttendance
            ? directors.map((d, i) => (
                <tr key={i}>
                  <td className="border border-black px-1 py-[3px] text-center">{devDigit(i + 1)}</td>
                  <td className="border border-black px-1 py-[3px]">{d.name.trim()}</td>
                  <td className="border border-black px-1 py-[3px]">{d.role.trim()}</td>
                  <td className="border border-black px-1 py-[3px]">{d.shares.trim()}</td>
                  <td className="border border-black px-1 py-[3px]" />
                </tr>
              ))
            : [
                <tr key="blank">
                  {["", "", "", "", ""].map((_, i) => (
                    <td key={i} className="border border-black px-1 py-[3px]" />
                  ))}
                </tr>,
              ])}
        </tbody>
      </table>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>प्रस्तावहरुः</p>
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`१. लेखापरीक्षक ${orDots(data.auditor_firm)} (सदस्यता नं. ${orDots(data.auditor_ican)}) बाट लेखापरीक्षण गरिएको आर्थिक वर्ष ${fy} को वासलात, नाफा नोक्सान हिसाब, नगद प्रवाह विवरण तथा लेखा टिप्पणीहरु (Audited Financial Statements) अनुमोदन एवं स्वीकृत गर्ने सम्बन्धमा ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`२. आयकर ऐन, २०५८ को दफा ९६ बमोजिम आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (Income Tax Return) आन्तरिक राजस्व विभागको प्रणालीमा दाखिला गर्ने, निर्धारण भएको आयकर / अग्रिम कर मिलान गर्ने र ${orDots(data.tax_office_name)} बाट कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) लिने सम्बन्धमा ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>३. आय विवरण प्रमाणित गर्ने, कर कार्यालयमा निवेदन तथा कागजातहरु पेश गर्ने र कर चुक्ता प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा लेखापरीक्षक ${orDots(data.auditor_firm)} ले तयार पारेको आर्थिक वर्ष ${fy} को लेखापरीक्षण प्रतिवेदन (कुल कारोबार / बिक्री ${npr(data.annual_turnover)} तथा खुद नाफा / नोक्सान ${npr(data.net_profit_loss)}) तथा सोही बमोजिमको कर योग्य आय ${npr(data.taxable_income)} र लाग्ने आयकर ${npr(data.income_tax_amount)} सहितको वित्तीय विवरण सर्वसम्मत रुपमा स्वीकृत एवं अनुमोदन गरियो ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. २ः प्रस्ताव नं. २ र ३ माथि छलफल गर्दा आयकर ऐन, २०५८ को दफा ९६ बमोजिम आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (Return Type: ${orDots(v.formType)}, Submission No.: ${orDots(data.tax_submission_no)}) ${orDots(data.tax_office_name)} मा दाखिला गर्ने, ई–टिडिएस (E-TDS) तथा अग्रिम कर मिलान गर्ने, आवश्यक निवेदन, लेखापरीक्षण प्रतिवेदन तथा स्व–घोषणा पत्रमा सहीछाप गरी पेश गर्ने र कर चुक्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>अन्य छलफलको विषय नभएकोले बैठक / सभा समापन गरियो ।</p>
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div className="self-end">(कम्पनीको छाप)</div>
        <div className="text-right">
          <p>निर्णय प्रमाणित गर्ने,</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.chairperson_name)}`}</p>
          <p>{`पदः ${orDots(data.chairperson_role)}`}</p>
          <p>{orDots(data.company_name)}</p>
        </div>
      </div>
    </div>
  );
}

/* ── preview 2 — आन्तरिक राजस्व कार्यालय निवेदन ───────────── */
function LetterPaper({ v }: { v: AtrView }) {
  const { data, enclosures } = v;
  const fy = orDots(data.fiscal_year);
  return (
    <div>
      <Letterhead v={v} />
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-1 align-middle">
              <p>{`पत्र संख्याः ${data.current_fiscal_year.trim() || "………"}`}</p>
              <p>{`चलानी नं.ः ${data.dispatch_no.trim() || "………"}`}</p>
            </td>
            <td className="border border-black px-1.5 py-1 align-middle">{`मितिः ${data.application_date.trim() || "………"}`}</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2" style={{ fontSize: 10.5 }}>
        {data.tax_officer_designation.trim() && <p>{`श्रीमान् ${withComma(data.tax_officer_designation)}`}</p>}
        {data.tax_office_name.trim() && <p>{withComma(data.tax_office_name)}</p>}
        {data.tax_office_address.trim() && <p>{`${data.tax_office_address.trim()} ।`}</p>}
      </div>
      <p className="mt-2 text-center font-bold" style={{ fontSize: 11 }}>{`विषयः आ.व. ${fy} को वार्षिक आय विवरण दाखिला तथा कर चुक्ता प्रमाणपत्र उपलब्ध गराई पाउँ भन्ने बारे ।`}</p>
      <p className="mt-1.5" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा स्थायी लेखा नं. ${orDots(data.pan_number)} प्राप्त यस ${orDots(data.company_name)} को आर्थिक वर्ष ${fy} को लेखापरीक्षण कार्य सम्पन्न भई आयकर ऐन, २०५८ को दफा ९६ बमोजिम आन्तरिक राजस्व विभागको अनलाइन प्रणाली मार्फत वार्षिक आय विवरण (${orDots(v.formType)}, Submission No.: ${orDots(data.tax_submission_no)}) दाखिला गरिसकिएको व्यहोरा अनुरोध छ ।`}
      </p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ width: "58%" }}>{`विवरण (आर्थिक वर्ष ${fy})`}</td>
            <td className="border border-black px-1.5 py-[3px] text-center font-bold">रकम (रू.) / विवरण</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px]">कुल वार्षिक कारोबार / बिक्री आय (Annual Turnover)</td>
            <td className="border border-black px-1.5 py-[3px]">{npr(data.annual_turnover)}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px]">खुद नाफा / (नोक्सान) (Net Profit / Loss)</td>
            <td className="border border-black px-1.5 py-[3px]">{npr(data.net_profit_loss)}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px]">कर योग्य आय (Taxable Income)</td>
            <td className="border border-black px-1.5 py-[3px]">{npr(data.taxable_income)}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px]">दाखिला / मिलान गरिएको कुल आयकर (Total Tax Paid / Adjusted)</td>
            <td className="border border-black px-1.5 py-[3px]">{`${npr(data.income_tax_amount)} (भौचर नं.: ${orDots(data.tax_voucher_no)})`}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`तसर्थ, आय विवरण साथ संलग्न कागजातहरु जाँचबुझ गरी यस कम्पनीलाई आर्थिक वर्ष ${fy} को कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`}
      </p>
      {enclosures.length > 0 && (
        <div className="mt-2" style={{ fontSize: 10.5 }}>
          <p className="font-bold">संलग्न कागजातहरुः</p>
          <div className="mt-0.5 space-y-[2px]" style={{ fontSize: 10 }}>
            {enclosures.map((e, i) => <p key={i}>{applyTokens(e, data, v.formType)}</p>)}
          </div>
        </div>
      )}
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div className="self-end">(कम्पनीको छाप)</div>
        <div className="text-right">
          <p>निवेदक / अख्तियारप्राप्त,</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.authorized_person_name)}`}</p>
          <p>{`पदः ${orDots(data.authorized_person_role)}`}</p>
          <p>{orDots(data.company_name)}</p>
        </div>
      </div>
    </div>
  );
}

/* ── preview 3 — स्व–घोषणा तथा अख्तियारनामा ──────────────── */
function AuthorityPaper({ v }: { v: AtrView }) {
  const { data } = v;
  const fy = orDots(data.fiscal_year);
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 12 }}>वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा अख्तियारनामा पत्र</p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`यस ${orDots(data.company_name)} (स्थायी लेखा नं. ${orDots(data.pan_number)}, कम्पनी दर्ता नं. ${orDots(data.reg_number)}) को तर्फबाट मिति ${orDots(data.meeting_date)} को बैठकको निर्णयानुसार ${orDots(data.tax_office_name)} मा आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (${orDots(v.formType)}, Submission No.: ${orDots(data.tax_submission_no)}) दाखिला गर्न, आवश्यक कागजातमा सहीछाप गर्न, लेखापरीक्षण प्रतिवेदन पेश गर्न तथा कर चुक्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}, सम्पर्क नं. ${orDots(data.contact_no)}) लाई अख्तियारी प्रदान गरिएको छ ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>स्व–घोषणा (Self-Declaration):</p>
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`१. यस कम्पनीको आर्थिक वर्ष ${fy} को आय–व्यय, खरिद–बिक्री, मौज्दात तथा वासलात वास्तविक लेखा स्रेस्ता र लेखापरीक्षण प्रतिवेदन बमोजिम दुरुस्त रहेको छ ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>२. आयकर ऐन, २०५८ तथा प्रचलित आर्थिक ऐन बमोजिम कट्टी गर्नुपर्ने सम्पूर्ण अग्रिम कर (TDS) दाखिला एवं E-TDS रुजु भइसकेको छ तथा मूल्य अभिवृद्धि कर (VAT) विवरण नियमित रुपमा पेश गरिएको छ ।</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>३. अनलाइन आय विवरण (Self-Assessment Return) मा उल्लेखित सम्पूर्ण अंक, कर गणना तथा संलग्न प्रमाण कागजातहरु ठीक साँचो छन्; कुनै व्यहोरा झुट्टा वा फरक पर्न गएमा प्रचलित कर कानून बमोजिम सहुँला बुझाउँला भनी स्व–घोषणा गर्दछु ।</p>
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div>
          <p>अख्तियार पाउनेको दस्तखतः</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.authorized_person_name)}`}</p>
          <p>{`ना.प्र.नं.ः ${orDots(data.authorized_person_cit_no)}`}</p>
          <p>{`मितिः ${orDots(data.application_date)}`}</p>
        </div>
        <div className="text-right">
          <p>स्व–घोषणा एवं प्रमाणित गर्ने,</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.chairperson_name)}`}</p>
          <p>{`पदः ${orDots(data.chairperson_role)}`}</p>
          <p>{orDots(data.company_name)}</p>
          <p>(कम्पनीको छाप)</p>
        </div>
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

/* ══════════════════════════════════════════════════════════════
   Component
   ══════════════════════════════════════════════════════════════ */
export default function AnnualTaxReturnPack({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, lang, toast , openServicePaywall} = useApp();

  const [formKey, setFormKey] = useState<FormKey>("d03");
  const [data, setData] = useState<TaxReturnForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: auditFiscalYear(),
    current_fiscal_year: currentFiscalYear(),
    dispatch_no: "",
    meeting_date: formatBsFull(todayBs()),
    application_date: formatBsFull(todayBs()),
    tax_officer_designation: "",
    tax_office_name: "",
    tax_office_address: "",
    auditor_firm: "",
    auditor_ican: "",
    tax_submission_no: "",
    annual_turnover: "",
    net_profit_loss: "",
    taxable_income: "",
    income_tax_amount: "",
    tax_voucher_no: "",
    chairperson_name: "",
    chairperson_role: "",
    authorized_person_name: "",
    authorized_person_role: "",
    authorized_person_cit_no: "",
    enclosure_list: DEFAULT_ENCLOSURES.join("\n"),
  }));
  const [directors, setDirectors] = useState<Director[]>([
    { name: "", role: "", shares: "" },
    { name: "", role: "", shares: "" },
  ]);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  const set = (patch: Partial<TaxReturnForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── directors (उपस्थिति) rows ───────────────────────────── */
  const setDir = (i: number, patch: Partial<Director>) =>
    setDirectors((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addDir = (prefill?: Partial<Director>) =>
    setDirectors((rows) => (rows.length >= 12 ? rows : [...rows, { name: "", role: "", shares: "", ...prefill }]));
  const removeDir = (i: number) => setDirectors((rows) => rows.filter((_, idx) => idx !== i));

  /* quick-fill from the chairperson / authorized person */
  const addChairpersonRow = () => {
    const name = data.chairperson_name.trim();
    if (!name) {
      toast(p("पहिले अध्यक्षको नाम भर्नुहोस्", "Fill the chairperson name first"), "warn");
      return;
    }
    if (directors.some((r) => r.name.trim() === name)) {
      toast(p("अध्यक्ष उपस्थिति सूचीमा पहिले नै छ", "The chairperson is already in the attendance list"), "warn");
      return;
    }
    addDir({ name, role: data.chairperson_role.trim() || "अध्यक्ष" });
    toast(p("अध्यक्ष उपस्थिति सूचीमा थपियो", "Chairperson added to the attendance list"), "ok");
  };
  const addAuthorizedRow = () => {
    const name = data.authorized_person_name.trim();
    if (!name) {
      toast(p("पहिले अख्तियारप्राप्त व्यक्तिको नाम भर्नुहोस्", "Fill the authorized person's name first"), "warn");
      return;
    }
    if (directors.some((r) => r.name.trim() === name)) {
      toast(p("अख्तियारप्राप्त व्यक्ति उपस्थिति सूचीमा पहिले नै छ", "The authorized person is already in the attendance list"), "warn");
      return;
    }
    addDir({ name, role: data.authorized_person_role.trim() || "संचालक" });
    toast(p("अख्तियारप्राप्त व्यक्ति उपस्थिति सूचीमा थपियो", "Authorized person added to the attendance list"), "ok");
  };

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof TaxReturnForm; msg: string }[] = [];
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिष्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Company registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्षको नाम आवश्यक छ", "Chairperson name is required") });
    if (!data.authorized_person_name.trim()) list.push({ key: "authorized_person_name", msg: p("अख्तियारप्राप्त व्यक्तिको नाम आवश्यक छ", "Authorized person's name is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof TaxReturnForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    if (issues.length > 0) {
      setShowErrors(true);
      toast(issues[0].msg, "warn");
      document.getElementById(`tr-${String(issues[0].key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/tax-return-pack/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({
          return_form_type: RETURN_TYPES[formKey].label,
          ...data,
          directors,
        }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "tax-return", amount: j402.error.details.amount_npr ?? 0, title: "Annual Tax Return Pack", titleNe: "वार्षिक कर रिटर्न प्याक" });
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
      const name = m ? decodeURIComponent(m[1]) : "Annual_Tax_Return_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("३ वटा कागजात तयार भयो — डाउनलोड सुरु भयो", "All 3 documents ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* ── derived preview values (mirror of the server layout) ──── */
  const formType = RETURN_TYPES[formKey].label;
  const meetingDateForMinute = data.meeting_date.trim().replace(/\s*गते\s*$/, "") || "………";
  const enclosures = data.enclosure_list
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

  /* snapshot handed to the stable module-level preview papers */
  const view: AtrView = { data, directors, formType, meetingDateForMinute, enclosures };

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps */
  return (
    <ATRFormCtx.Provider value={{ data, set, issueFor }}>
    <div className="space-y-4 pb-16 xl:pb-0">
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
            {p("वार्षिक कर रिटर्न प्याक", "Annual Tax Return Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("आन्तरिक राजस्व विभाग", "IRD")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("३ कागजातको प्याक", "3-document pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("१५ मिनेट", "15 min")}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
            {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
          </Btn>
        </div>
      </div>

      {/* 1 — return form type */}
      <Card className="p-4 sm:p-5" grad>
        <p className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          <Icon n="type" className="h-4 w-4 text-[var(--brand-fg)]" />
          {p("आय विवरणको ढाँचा (फाराम किसिम)", "Return form type")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(RETURN_TYPES) as FormKey[]).map((k) => {
            const o = RETURN_TYPES[k];
            return (
              <button
                key={k}
                onClick={() => { setFormKey(k); setResult(null); }}
                aria-pressed={formKey === k}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300",
                  formKey === k
                    ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_16px_34px_-20px_var(--shadow-a)]"
                    : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:shadow-[0_18px_40px_-22px_var(--shadow-a)]"
                )}
              >
                <span className="pointer-events-none absolute -right-8 -top-8 h-[64px] w-[64px] rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-20 grad-fill" />
                <span className="flex items-start gap-3">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all duration-300",
                    formKey === k
                      ? "grad-fill border-transparent text-white shadow-[0_10px_22px_-10px_var(--shadow-a)]"
                      : "border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] text-[var(--brand-fg)] group-hover:grad-fill group-hover:border-transparent group-hover:text-white")}>
                    <Icon n={o.icon} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-bold leading-snug text-[var(--ink)]">{o.ne}</span>
                    <span className="mt-0.5 block text-[10.5px] font-medium text-[var(--ks-muted)]">{o.en}</span>
                    <span className="mt-1 block text-[11px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? o.dNe : o.dEn}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* form + preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the dynamic form ── */}
        <div className="space-y-4 xl:col-span-7">
          {/* 2 — company & registration metadata */}
          <Section icon="building" title={p("कम्पनी तथा दर्ता विवरण", "Company & registration metadata")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("कम्पनीको नाम", "Company name")} required>
                <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
              </Field>
              <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")} required>
                <Txt k="registered_address" ph="काठमाडौँ महानगरपालिका–१०, बानेश्वर" />
              </Field>
              <Field label={p("कम्पनी दर्ता नं.", "Company registration no.")} required>
                <Txt k="reg_number" ph="२३४५६ / २०८१/८२" />
              </Field>
              <Field label={p("स्थायी लेखा नं. (PAN/VAT)", "PAN / VAT no.")}>
                <Txt k="pan_number" ph="६०११२३४५६" />
              </Field>
              <Field label={p("सम्पर्क नं.", "Contact no.")}>
                <Txt k="contact_no" ph="९८………" />
              </Field>
            </div>
          </Section>

          {/* 3 — fiscal years & dates */}
          <Section icon="calendar-check" title={p("आर्थिक वर्ष तथा मिति", "Fiscal years & dates")}
            sub={p("लेखापरीक्षण गरिएको आर्थिक वर्ष र पत्र संख्याको चालु आर्थिक वर्ष फरक हुन्छन् ।", "The audited fiscal year and the letter-no. current fiscal year are different.")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("लेखापरीक्षण आर्थिक वर्ष", "Audit fiscal year")}
                hint={p("जुन आर्थिक वर्षको आय विवरण दाखिला गरिँदै छ ।", "The fiscal year whose return is being filed.")}>
                <Txt k="fiscal_year" ph="२०८१/८२" />
              </Field>
              <Field label={p("चालु आर्थिक वर्ष (पत्र संख्या)", "Current fiscal year (letter no.)")}
                hint={p("निवेदनको 'पत्र संख्याः' मा छपाई हुन्छ ।", "Prints as the application letter's पत्र संख्या.")}>
                <Txt k="current_fiscal_year" ph="२०८२/८३" />
              </Field>
              <Field label={p("बैठक / सभाको मिति", "Meeting date")}
                hint={p("माइन्युटमा 'आज मिति … गते का दिन' भनी छपाई हुन्छ ।", "Prints as “आज मिति … गते का दिन” in the minute.")}>
                <Txt k="meeting_date" ph="२०८२ साल असार २५ गते" />
              </Field>
              <Field label={p("निवेदन मिति", "Application date")}>
                <Txt k="application_date" ph="२०८२ साल असार २६ गते" />
              </Field>
              <Field label={p("चलानी नं.", "Dispatch no.")}>
                <Txt k="dispatch_no" ph="११" />
              </Field>
            </div>
          </Section>

          {/* 4 — tax office & auditor */}
          <Section icon="landmark" title={p("कर कार्यालय तथा लेखापरीक्षक", "Tax office & auditor")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("सम्बोधन गर्ने पद", "Tax officer designation")}>
                <Txt k="tax_officer_designation" ph="कार्यालय प्रमुखज्यू / कर अधिकृतज्यू" />
              </Field>
              <Field label={p("कर कार्यालयको नाम", "Tax office name")}>
                <Txt k="tax_office_name" ph="आन्तरिक राजस्व कार्यालय, काठमाडौँ" />
              </Field>
              <Field label={p("कर कार्यालयको ठेगाना", "Tax office address")}>
                <Txt k="tax_office_address" ph="काठमाडौँ" />
              </Field>
              <Field label={p("लेखापरीक्षक फर्म", "Auditor firm")}>
                <Txt k="auditor_firm" ph="एबीसी चार्टर्ड एकाउन्टेन्ट्स" />
              </Field>
              <Field label={p("ICAN सदस्यता नं.", "ICAN membership no.")}>
                <Txt k="auditor_ican" ph="४५६७" />
              </Field>
            </div>
          </Section>

          {/* 5 — tax return & financial summary */}
          <Section icon="calculator" title={p("आय विवरण तथा वित्तीय सारांश", "Tax return & financial summary")}
            sub={p("माइन्युटको निर्णय र निवेदनको सारांश तालिकामा छपाई हुन्छ ।", "Prints in the minute's resolution and the letter's summary table.")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("IRD दाखिला Submission नं.", "IRD submission no.")}>
                <Txt k="tax_submission_no" ph="५५-६६-७७" />
              </Field>
              <Field label={p("कर भुक्तानी भौचर नं.", "Tax voucher no.")}>
                <Txt k="tax_voucher_no" ph="४४३३" />
              </Field>
              <Field label={p("वार्षिक कारोबार (रू.)", "Annual turnover (Rs.)")}>
                <Txt k="annual_turnover" ph="१,२५,००,०००" />
              </Field>
              <Field label={p("खुद नाफा / नोक्सान (रू.)", "Net profit / loss (Rs.)")}>
                <Txt k="net_profit_loss" ph="२,५०,०००" />
              </Field>
              <Field label={p("कर योग्य आय (रू.)", "Taxable income (Rs.)")}>
                <Txt k="taxable_income" ph="२,६०,०००" />
              </Field>
              <Field label={p("आयकर रकम (रू.)", "Income tax amount (Rs.)")}>
                <Txt k="income_tax_amount" ph="७८,०००" />
              </Field>
            </div>
          </Section>

          {/* 6 — attendance (उपस्थिति) */}
          <Section icon="users" title={p("उपस्थिति (संचालक / शेयरधनी)", "Attendance (directors / shareholders)")}
            sub={p("बैठक / सभामा उपस्थित सबै संचालक वा शेयरधनी थप्नुहोस् — सि.नं. र दस्तखत कोठा स्वतः तयार हुन्छन् ।", "Add every director / shareholder present — the सि.नं. and signature columns are built in.")}>
            <div className="space-y-2.5">
              {directors.map((d, i) => (
                <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-2.5 sm:grid-cols-[auto_1fr_1fr_1fr_auto]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg grad-fill text-[12px] font-bold text-white">{devDigit(i + 1)}</span>
                  <input
                    value={d.name}
                    onChange={(e) => setDir(i, { name: e.target.value })}
                    placeholder={p("नाम", "Name")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i + 1)} नं. संचालकको नाम`, `Director ${i + 1} name`)}
                  />
                  <input
                    value={d.role}
                    onChange={(e) => setDir(i, { role: e.target.value })}
                    placeholder={p("पद / हैसियत", "Role")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i + 1)} नं. संचालकको पद`, `Director ${i + 1} role`)}
                  />
                  <input
                    value={d.shares}
                    onChange={(e) => setDir(i, { shares: e.target.value })}
                    placeholder={p("शेयर / विवरण", "Shares / details")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i + 1)} नं. संचालकको शेयर`, `Director ${i + 1} shares`)}
                  />
                  <button
                    onClick={() => removeDir(i)}
                    disabled={directors.length <= 1}
                    aria-label={p("पंक्ति हटाउनुहोस्", "Remove row")}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson)] disabled:opacity-40"
                  >
                    <Icon n="trash" className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" variant="soft" icon="plus" onClick={() => addDir()}>{p("पंक्ति थप्नुहोस्", "Add row")}</Btn>
              <Btn size="sm" variant="outline" icon="user-check" onClick={addChairpersonRow}>{p("अध्यक्ष थप्नुहोस्", "Add chairperson")}</Btn>
              <Btn size="sm" variant="outline" icon="badge" onClick={addAuthorizedRow}>{p("अख्तियारप्राप्त थप्नुहोस्", "Add authorized person")}</Btn>
            </div>
          </Section>

          {/* 7 — chairperson & authorized person */}
          <Section icon="user-check" title={p("अध्यक्ष तथा अख्तियारप्राप्त व्यक्ति", "Chairperson & authorized person")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("अध्यक्षको नाम", "Chairperson name")} required>
                <Txt k="chairperson_name" />
              </Field>
              <Field label={p("अध्यक्षको पद / हैसियत", "Chairperson role")}>
                <Txt k="chairperson_role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
              </Field>
              <Field label={p("अख्तियारप्राप्त व्यक्तिको नाम", "Authorized person name")} required>
                <Txt k="authorized_person_name" />
              </Field>
              <Field label={p("अख्तियारप्राप्त व्यक्तिको पद", "Authorized person role")}>
                <Txt k="authorized_person_role" ph="संचालक" />
              </Field>
              <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                <Txt k="authorized_person_cit_no" ph="६७-०१-७८-०१२३४" />
              </Field>
            </div>
          </Section>

          {/* 8 — enclosures */}
          <Section icon="clipboard-check" title={p("संलग्न कागजातहरु", "Enclosures")}
            sub={p("हरेक लाइन एउटा कागजात — आधिकारिक सूची पहिले नै भरिएको छ; {{...}} चिन्ह फर्मबाट स्वतः भरिन्छ ।", "One document per line — the official list is pre-filled; {{…}} tokens auto-fill from the form.")}>
            <Area k="enclosure_list" rows={7} />
          </Section>

          {/* generate row (bottom of form) */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
            <div>
              <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                {p("सबै भयो? अब ३ कागजातको प्याक बनाउनुहोस् ।", "All set? Generate your 3-document pack.")}
              </p>
              <p className="text-[11px] text-[var(--ks-muted)]">
                {p("माइन्युट + निवेदन + स्व–घोषणा — Kalimati फन्टमा एउटै .docx मा ।", "Minute + application + self-declaration — one .docx in Kalimati font.")}
              </p>
            </div>
            <Btn variant="primary" size="lg" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
              {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
            </Btn>
          </Card>
        </div>

        {/* ── right: live preview (3 pages) ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">A4 · Kalimati ×3</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] space-y-5 overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <Paper label={p("कागजात १ — माइन्युट", "Document 1 — Minute")}>
                <MinutePaper v={view} />
              </Paper>
              <Paper label={p("कागजात २ — निवेदन", "Document 2 — Application letter")}>
                <LetterPaper v={view} />
              </Paper>
              <Paper label={p("कागजात ३ — स्व–घोषणा तथा अख्तियारनामा", "Document 3 — Self-declaration & authority")}>
                <AuthorityPaper v={view} />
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
                      {p("३ कागजात तयार भयो", "3-document pack ready")} · {(result.size / 1024).toFixed(1)} KB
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

      {/* mobile sticky generate bar */}
      <div className="fixed inset-x-0 bottom-[68px] z-[65] flex items-center justify-between gap-3 border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_94%,transparent)] p-3 backdrop-blur-xl xl:hidden">
        <p className="text-[11.5px] font-semibold leading-snug text-[var(--ks-muted)]">
          {issues.length > 0
            ? p(`${issues.length} विवरण बाँकी`, `${issues.length} field${issues.length > 1 ? "s" : ""} pending`)
            : p("तयार छ", "Ready to generate")}
        </p>
        <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
          {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
        </Btn>
      </div>
    </div>
    </ATRFormCtx.Provider>
  );
}
