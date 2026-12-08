"use client";
/* ══════════════════════════════════════════════════════════════
   PAN/VAT Registration (स्थायी लेखा नम्बर / भ्याट दर्ता) —
   dedicated visitor-driven auto-generator for the official
   three-document PAN/VAT Registration pack:

     कागजात १ — संचालक समितिको बैठक / एकल संचालकको निर्णय
                (माइन्युट) with the उपस्थिति attendance table,
                प्रस्तावहरु and निर्णय नं. १ / २
     कागजात २ — आन्तरिक राजस्व कार्यालय निवेदन पत्र with the
                पत्र संख्या / चलानी नं. box and संलग्न कागजातहरु
     कागजात ३ — अख्तियारनामा तथा स्व–घोषणा पत्र with the
                लोकेसन नक्सा (Location Map) block

   • Registration type selector — PAN / VAT / PAN & VAT
   • Dynamic directors (उपस्थिति) list with add/remove rows
   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/pan-vat-registration/generate → downloadable .docx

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
type RegKey = "pan" | "vat" | "pan-vat";

interface Director {
  name: string;
  role: string;
  shares: string;
}

interface PanVatForm {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  company_reg_date: string;
  contact_no: string;
  /* fiscal year, dispatch & dates */
  fiscal_year: string;
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* PAN / VAT & tax office details */
  submission_no: string;
  business_nature: string;
  tax_officer_designation: string;
  tax_office_name: string;
  tax_office_address: string;
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* location map (लोकेसन नक्सा) */
  district: string;
  municipality: string;
  ward_no: string;
  tole_street: string;
  landmark: string;
  /* संलग्न कागजात — newline separated */
  enclosure_list: string;
}

/* ── the registration types (full Nepali labels) ─────────────── */
const REG_TYPES: Record<RegKey, { ne: string; en: string; label: string; icon: string; dNe: string; dEn: string }> = {
  pan: {
    ne: "स्थायी लेखा नम्बर (PAN)",
    en: "PAN",
    label: "स्थायी लेखा नम्बर (PAN)",
    icon: "hash",
    dNe: "कारोबार हुने सबै कम्पनी / फर्मलाई चाहिने आधारभूत लेखा नम्बर ।",
    dEn: "The basic permanent account number every trading company / firm needs.",
  },
  vat: {
    ne: "मूल्य अभिवृद्धि कर (VAT)",
    en: "VAT",
    label: "मूल्य अभिवृद्धि कर (VAT)",
    icon: "receipt",
    dNe: "कारोबार सीमा पुगेका वा तोकिएका व्यवसायलाई अनिवार्य ।",
    dEn: "Mandatory once turnover crosses the threshold, or for notified businesses.",
  },
  "pan-vat": {
    ne: "PAN तथा VAT दुवै",
    en: "PAN & VAT",
    label: "स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT)",
    icon: "bank",
    dNe: "एउटै निवेदनमा दर्ता गरी दुवै प्रमाणपत्र लिने ।",
    dEn: "Register for both certificates through a single application.",
  },
};

/* ── defaults ───────────────────────────────────────────────── */
const DEFAULT_ENCLOSURES = [
  "अनलाइन आवेदन फाराम (Submission Form) को प्रिन्ट प्रति – १ थान ।",
  "कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र तथा नियमावलीको प्रमाणित प्रतिलिपि – १/१ थान ।",
  "PAN / VAT दर्ता गर्ने सम्बन्धी संचालक समितिको निर्णय (माइन्युट) को प्रतिलिपि – १ थान ।",
  "घरबहाल सम्झौता पत्र, घरधनीको नागरिकता तथा लालपुर्जा / कर तिरेको रसिदको प्रतिलिपि – १/१ थान ।",
  "अख्तियारप्राप्त व्यक्ति / संचालकको नेपाली नागरिकताको प्रमाणपत्र र पासपोर्ट साइजको फोटो – २ प्रति ।",
  "व्यवसाय सञ्चालन हुने स्थानको स्पष्ट लोकेसन नक्सा (Location Map) – १ थान ।",
];

/* current BS fiscal year tag, e.g. २०८२/८३ */
function currentFiscalYear(): string {
  const t = todayBs();
  const start = t.month >= 4 ? t.year : t.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, "0")}`);
}

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ══════════════════════════════════════════════════════════════
   Txt / Area / Paper / Section (and the three preview papers)
   were previously defined INSIDE the screen component. A
   component re-created on every render is a NEW type to React's
   reconciler, so every keystroke unmounted and remounted every
   input — the caret vanished and typing felt broken. They now
   live at module scope (one stable identity for the whole
   session); the inputs read the live form binding through
   PVFormCtx and the preview papers read a PvView snapshot, so
   every call site stays byte-for-byte unchanged. */
const PVFormCtx = createContext<{
  data: PanVatForm;
  set: (patch: Partial<PanVatForm>) => void;
  issueFor: (key: keyof PanVatForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof PanVatForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(PVFormCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`pv-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<PanVatForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

function Area({ k, ph, rows = 3, className }: { k: keyof PanVatForm; ph?: string; rows?: number; className?: string }) {
  const { data, set, issueFor } = useContext(PVFormCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`pv-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<PanVatForm>)}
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
const SIGN_DOTS = "..............................................";

/* snapshot the three stable preview papers read */
interface PvView {
  data: PanVatForm;
  directors: Director[];
  regType: string;
  meetingDateForMinute: string;
  subLine: string;
  enclosures: string[];
}

/* ── the letterhead every preview page carries ──────────────── */
function Letterhead({ v }: { v: PvView }) {
  const { data } = v;
  return (
    <>
      <p className="text-center font-bold leading-snug" style={{ fontSize: 13.5 }}>{orDots(data.company_name)}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{`रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}`}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>
        {`कम्पनी दर्ता नं. ${orDots(data.reg_number)}${data.contact_no.trim() ? ` | सम्पर्क नं.ः ${data.contact_no.trim()}` : ""}`}
      </p>
      <div className="mt-1 border-b border-black" />
    </>
  );
}

/* ── preview 1 — माइन्युट ──────────────────────────────────── */
function MinutePaper({ v }: { v: PvView }) {
  const { data, directors, regType, meetingDateForMinute } = v;
  const hasAttendance = directors.some((d) => d.name.trim() || d.role.trim() || d.shares.trim());
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold leading-snug" style={{ fontSize: 12 }}>संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)</p>
      <p className="mt-[2px] text-center font-bold" style={{ fontSize: 10 }}>(स्थायी लेखा नम्बर - PAN तथा मूल्य अभिवृद्धि कर - VAT दर्ता एवं अख्तियारी प्रदान गर्ने सम्बन्धी)</p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${meetingDateForMinute} गते का दिन यस ${orDots(data.company_name)} का ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(data.registered_address)} मा बैठक बसी कम्पनीको व्यवसायिक कारोबार सञ्चालन गर्नको लागि आन्तरिक राजस्व विभाग अन्तर्गत ${orDots(data.tax_office_name)} बाट स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) प्रमाणपत्र लिने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}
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
                  <td className="border border-black px-1 py-[3px] text-center">{devDigit(i)}</td>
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
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`१. यस कम्पनीको नाममा ${orDots(data.tax_office_name)} बाट स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) दर्ता गरी प्रमाणपत्र लिने सम्बन्धमा ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>२. स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) दर्ता प्रयोजनको लागि अनलाइन आवेदन फाराम (Submission No.) भर्ने, आवश्यक निवेदन, घरबहाल सम्झौता, नक्सा तथा प्रमाण कागजात पेश गर्ने र प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
      <p className="mt-1.5 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता नं. ${orDots(data.reg_number)} मा दर्ता भएको यस ${orDots(data.company_name)} को प्रबन्धपत्र तथा नियमावलीमा उल्लेखित उद्देश्य बमोजिम व्यवसाय सञ्चालन गर्न आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम ${orDots(data.tax_office_name)} मा ${regType} दर्ता गरी प्रमाणपत्र लिने निर्णय सर्वसम्मतले पारित गरियो ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा ${regType} दर्ताको लागि आन्तरिक राजस्व विभागको पोर्टलमा अनलाइन फाराम भर्ने, सम्बन्धित कर कार्यालयमा उपस्थित भई निवेदन, सनाखत, घरबहाल सम्झौता, कार्यालयको लोकेसन नक्सा लगायतका कागजातहरुमा सहीछाप गरी पेश गर्ने र प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>अन्य छलफलको विषय नभएकोले बैठक समापन गरियो ।</p>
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

/* ── preview 2 — IRD निवेदन ───────────────────────────────── */
function LetterPaper({ v }: { v: PvView }) {
  const { data, regType, subLine, enclosures } = v;
  return (
    <div>
      <Letterhead v={v} />
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="w-[55%] border border-black px-1.5 py-1">{`पत्र संख्याः ${data.fiscal_year.trim() || "………"}`}</td>
            <td className="border border-black px-1.5 py-1">{`मितिः ${data.application_date.trim() || "………"}`}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-1">{`चलानी नं.ः ${data.dispatch_no.trim() || "………"}`}</td>
            <td className="border border-black px-1.5 py-1" />
          </tr>
        </tbody>
      </table>
      <div className="mt-2" style={{ fontSize: 10.5 }}>
        {data.tax_officer_designation.trim() && <p>{`श्रीमान् ${withComma(data.tax_officer_designation)}`}</p>}
        {data.tax_office_name.trim() && <p>{withComma(data.tax_office_name)}</p>}
        {data.tax_office_address.trim() && <p>{`${data.tax_office_address.trim()} ।`}</p>}
      </div>
      <p className="mt-2 text-center font-bold" style={{ fontSize: 11 }}>{`विषयः ${regType} दर्ता गरी प्रमाणपत्र उपलब्ध गराई पाऊँ भन्ने बारे ।`}</p>
      <p className="mt-1.5" style={{ fontSize: 10.5 }}>महोदय,</p>
      <div className="mt-1 space-y-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p>{`उपर्युक्त सम्बन्धमा नेपाल सरकार, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता नं. ${orDots(data.reg_number)}${data.company_reg_date.trim() ? ` (मिति ${data.company_reg_date.trim()})` : ""} मा दर्ता भई ${orDots(data.registered_address)} मा कार्यालय स्थापना गरी ${orDots(data.business_nature)} सम्बन्धी व्यवसाय सञ्चालन गर्न गइरहेको यस ${orDots(data.company_name)} लाई आन्तरिक राजस्व विभागको अनलाइन प्रणाली मार्फत आवेदन${subLine} पेश गरिएको व्यहोरा अनुरोध छ ।`}</p>
        <p>{`तसर्थ, आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ को प्रचलित व्यवस्था बमोजिम आवश्यक सम्पूर्ण कागजातहरु यसै निवेदन साथ संलग्न राखी पेश गरेको हुँदा यस कम्पनीको नाममा ${regType} दर्ता गरी प्रमाणपत्र उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`}</p>
      </div>
      {enclosures.length > 0 && (
        <div className="mt-2" style={{ fontSize: 10.5 }}>
          <p className="font-bold">संलग्न कागजातहरुः</p>
          <div className="mt-0.5 space-y-[2px]" style={{ fontSize: 10 }}>
            {enclosures.map((e, i) => <p key={i}>{`${devDigit(i)}. ${e}`}</p>)}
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
          <p>{`सम्पर्क नं.ः ${orDots(data.contact_no)}`}</p>
        </div>
      </div>
    </div>
  );
}

/* ── preview 3 — अख्तियारनामा तथा स्व–घोषणा ─────────────── */
function AuthorityPaper({ v }: { v: PvView }) {
  const { data, regType, subLine } = v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 12 }}>अख्तियारनामा तथा स्व–घोषणा पत्र</p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, ठेगानाः ${orDots(data.registered_address)}) को मिति ${orDots(data.meeting_date)} को बैठकको निर्णयानुसार ${orDots(data.tax_office_name)} मा ${regType} दर्ता प्रयोजनको लागि अनलाइन आवेदन${subLine} पेश गर्न, आवश्यक कागजातमा सहीछाप गर्न, सनाखत गर्न तथा प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}${data.contact_no.trim() ? `, सम्पर्क नं. ${data.contact_no.trim()}` : ""}) लाई अख्तियारी दिइएको व्यहोरा प्रमाणित गर्दछु । साथै निवेदन साथ पेश गरिएका सम्पूर्ण विवरण तथा कागजातहरु ठीक साँचो रहेको व्यहोरा समेत स्व–घोषणा गर्दछु ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>कार्यालय / व्यवसाय स्थलको लोकेसन नक्सा (Location Map):</p>
      <div className="mt-1 border border-black">
        <div className="grid grid-cols-3 divide-x divide-black" style={{ fontSize: 9.5 }}>
          <div className="px-1.5 py-1">{`जिल्लाः ${orDots(data.district)}`}</div>
          <div className="px-1.5 py-1">{`नगरपालिका / गा.पा.ः ${orDots(data.municipality)}`}</div>
          <div className="px-1.5 py-1">{`वडा नं.ः ${orDots(data.ward_no)}`}</div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-black border-t border-black" style={{ fontSize: 9.5 }}>
          <div className="px-1.5 py-1">{`टोल / मार्गः ${orDots(data.tole_street)}`}</div>
          <div className="px-1.5 py-1">{`नजिकको चिनिने स्थान (Landmark): ${orDots(data.landmark)}`}</div>
        </div>
        <div className="border-t border-black px-2 py-2 text-center" style={{ fontSize: 9.5 }}>
          <p className="font-bold">[ उत्तर ↑ ]</p>
          <p className="mt-1 text-[8.5px]">...................................................................................................</p>
          <p className="font-bold">{`मुख्य सडक / चोक ---> ${orDots(data.landmark)} ---> ${orDots(data.company_name)} (${orDots(data.registered_address)})`}</p>
          <p className="mt-1 text-[8.5px]">...................................................................................................</p>
          <p className="mt-1">(यहाँ हातले वा नक्सा स्केच कोरी मुख्य बाटो र नजिकको चिनिने स्थान स्पष्ट देखाउनुहोस्)</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div>
          <p>अख्तियार पाउनेको दस्तखतः</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.authorized_person_name)}`}</p>
          <p>{`ना.प्र.नं.ः ${orDots(data.authorized_person_cit_no)}`}</p>
        </div>
        <div className="text-right">
          <p>अख्तियारी दिने / प्रमाणित गर्ने,</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.chairperson_name)}`}</p>
          <p>{`पदः ${orDots(data.chairperson_role)}`}</p>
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
export default function PanVatRegistration({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, lang, toast , openServicePaywall} = useApp();

  const [regKey, setRegKey] = useState<RegKey>("pan-vat");
  const [data, setData] = useState<PanVatForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    company_reg_date: "",
    contact_no: "",
    fiscal_year: currentFiscalYear(),
    dispatch_no: "",
    meeting_date: formatBsFull(todayBs()),
    application_date: formatBsFull(todayBs()),
    submission_no: "",
    business_nature: "",
    tax_officer_designation: "",
    tax_office_name: "",
    tax_office_address: "",
    chairperson_name: "",
    chairperson_role: "",
    authorized_person_name: "",
    authorized_person_role: "",
    authorized_person_cit_no: "",
    district: "",
    municipality: "",
    ward_no: "",
    tole_street: "",
    landmark: "",
    enclosure_list: DEFAULT_ENCLOSURES.join("\n"),
  }));
  const [directors, setDirectors] = useState<Director[]>([
    { name: "", role: "", shares: "" },
    { name: "", role: "", shares: "" },
  ]);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  const set = (patch: Partial<PanVatForm>) => setData((d) => ({ ...d, ...patch }));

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
    const list: { key: keyof PanVatForm; msg: string }[] = [];
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिष्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Company registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्षको नाम आवश्यक छ", "Chairperson name is required") });
    if (!data.authorized_person_name.trim()) list.push({ key: "authorized_person_name", msg: p("अख्तियारप्राप्त व्यक्तिको नाम आवश्यक छ", "Authorized person's name is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof PanVatForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    if (issues.length > 0) {
      setShowErrors(true);
      toast(issues[0].msg, "warn");
      document.getElementById(`pv-${String(issues[0].key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/pan-vat-registration/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({
          registration_type: REG_TYPES[regKey].label,
          ...data,
          directors,
        }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "pan-vat", amount: j402.error.details.amount_npr ?? 0, title: "PAN / VAT Registration", titleNe: "स्थायी लेखा नम्बर / भ्याट दर्ता" });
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
      const name = m ? decodeURIComponent(m[1]) : "PAN_VAT_Registration.docx";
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
  const regType = REG_TYPES[regKey].label;
  const meetingDateForMinute = data.meeting_date.trim().replace(/\s*गते\s*$/, "") || "………";
  const subLine = data.submission_no.trim() ? ` (Submission No.: ${data.submission_no.trim()})` : "";
  const enclosures = data.enclosure_list
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

  /* snapshot handed to the stable module-level preview papers */
  const view: PvView = { data, directors, regType, meetingDateForMinute, subLine, enclosures };

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps */
  return (
    <PVFormCtx.Provider value={{ data, set, issueFor }}>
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
            {p("स्थायी लेखा नम्बर / भ्याट दर्ता", "PAN / VAT Registration")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("आन्तरिक राजस्व विभाग", "IRD")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("३ कागजातको प्याक", "3-document pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("६ मिनेट", "6 min")}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
            {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
          </Btn>
        </div>
      </div>

      {/* 1 — registration type */}
      <Card className="p-4 sm:p-5" grad>
        <p className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          <Icon n="type" className="h-4 w-4 text-[var(--brand-fg)]" />
          {p("दर्ताको प्रकार", "Registration type")}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(REG_TYPES) as RegKey[]).map((k) => {
            const o = REG_TYPES[k];
            return (
              <button
                key={k}
                onClick={() => { setRegKey(k); setResult(null); }}
                aria-pressed={regKey === k}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300",
                  regKey === k
                    ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_16px_34px_-20px_var(--shadow-a)]"
                    : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:shadow-[0_18px_40px_-22px_var(--shadow-a)]"
                )}
              >
                <span className="pointer-events-none absolute -right-8 -top-8 h-[64px] w-[64px] rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-20 grad-fill" />
                <span className="flex items-start gap-3">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all duration-300",
                    regKey === k
                      ? "grad-fill border-transparent text-white shadow-[0_10px_22px_-10px_var(--shadow-a)]"
                      : "border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] text-[var(--brand-fg)] group-hover:grad-fill group-hover:border-transparent group-hover:text-white")}>
                    <Icon n={o.icon} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-bold leading-snug text-[var(--ink)]">{o.ne}</span>
                    <span className="mt-0.5 block text-[10.5px] font-medium text-[var(--ks-muted)]">{o.en}</span>
                    <span className="mt-1 block text-[11px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? o.dEn : o.dNe}</span>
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
              <Field label={p("कम्पनी दर्ता मिति", "Company registration date")}>
                <Txt k="company_reg_date" ph="२०८१ साल मंसिर १५ गते" />
              </Field>
              <Field label={p("सम्पर्क नं.", "Contact no.")}>
                <Txt k="contact_no" ph="९८………" />
              </Field>
              <Field label={p("व्यवसायको प्रकृति", "Business nature")}>
                <Txt k="business_nature" ph="सफ्टवेयर विकास / व्यापार / उत्पादन …" />
              </Field>
            </div>
          </Section>

          {/* 3 — dates & letter numbers */}
          <Section icon="calendar-check" title={p("मिति तथा पत्र नम्बर", "Dates & letter numbers")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("बैठक / निर्णय मिति", "Meeting date")}
                hint={p("माइन्युटको सुरुमा 'आज मिति … गते का दिन' भनी छपाई हुन्छ ।", "Prints as “आज मिति … गते का दिन” in the minute.")}>
                <Txt k="meeting_date" ph="२०८२ साल मंसिर २ गते" />
              </Field>
              <Field label={p("निवेदन मिति", "Application date")}>
                <Txt k="application_date" ph="२०८२ साल मंसिर ३ गते" />
              </Field>
              <Field label={p("पत्र संख्या (आर्थिक वर्ष)", "Letter no. (fiscal year)")}>
                <Txt k="fiscal_year" ph="२०८२/८३" />
              </Field>
              <Field label={p("चलानी नं.", "Dispatch no.")}>
                <Txt k="dispatch_no" ph="११" />
              </Field>
              <Field label={p("IRD अनलाइन Submission नं.", "IRD online submission no.")}>
                <Txt k="submission_no" ph="५५-६६-७७" />
              </Field>
            </div>
          </Section>

          {/* 4 — tax office */}
          <Section icon="landmark" title={p("कर कार्यालयको विवरण", "Tax office details")}>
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
            </div>
          </Section>

          {/* 5 — attendance (उपस्थिति) */}
          <Section icon="users" title={p("उपस्थिति (संचालक / शेयरधनी)", "Attendance (directors / shareholders)")}
            sub={p("बैठकमा उपस्थित सबै संचालक वा शेयरधनी थप्नुहोस् — सि.नं. र दस्तखत कोठा स्वतः तयार हुन्छन् ।", "Add every director / shareholder present — the सि.नं. and signature columns are built in.")}>
            <div className="space-y-2.5">
              {directors.map((d, i) => (
                <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-2.5 sm:grid-cols-[auto_1fr_1fr_1fr_auto]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg grad-fill text-[12px] font-bold text-white">{devDigit(i)}</span>
                  <input
                    value={d.name}
                    onChange={(e) => setDir(i, { name: e.target.value })}
                    placeholder={p("नाम", "Name")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i)} नं. संचालकको नाम`, `Director ${i + 1} name`)}
                  />
                  <input
                    value={d.role}
                    onChange={(e) => setDir(i, { role: e.target.value })}
                    placeholder={p("पद / हैसियत", "Role")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i)} नं. संचालकको पद`, `Director ${i + 1} role`)}
                  />
                  <input
                    value={d.shares}
                    onChange={(e) => setDir(i, { shares: e.target.value })}
                    placeholder={p("शेयर / विवरण", "Shares / details")}
                    className={cn(inputCls, "bg-[var(--panel-solid)]")}
                    aria-label={p(`${devDigit(i)} नं. संचालकको शेयर`, `Director ${i + 1} shares`)}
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

          {/* 6 — chairperson & authorized person */}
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

          {/* 7 — location map */}
          <Section icon="map-pin" title={p("लोकेसन नक्सा (Location Map)", "Location map details")}
            sub={p("अख्तियारनामाको नक्सा खण्डमा छपाई हुने ठेगाना विवरण ।", "Printed inside the authority letter's map block.")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("जिल्ला", "District")}>
                <Txt k="district" ph="काठमाडौँ" />
              </Field>
              <Field label={p("नगरपालिका / गा.पा.", "Municipality / rural municipality")}>
                <Txt k="municipality" ph="काठमाडौँ महानगरपालिका" />
              </Field>
              <Field label={p("वडा नं.", "Ward no.")}>
                <Txt k="ward_no" ph="१०" />
              </Field>
              <Field label={p("टोल / मार्ग", "Tole / street")}>
                <Txt k="tole_street" ph="बानेश्वर, चक्रपथ" />
              </Field>
              <Field label={p("नजिकको चिनिने स्थान (Landmark)", "Nearest landmark")}>
                <Txt k="landmark" ph="बानेश्वर चोक" />
              </Field>
            </div>
          </Section>

          {/* 8 — enclosures */}
          <Section icon="clipboard-check" title={p("संलग्न कागजातहरु", "Enclosures")}
            sub={p("हरेक लाइन एउटा कागजात — आधिकारिक सूची पहिले नै भरिएको छ, आवश्यकताअनुसार बदल्न सकिन्छ ।", "One document per line — the official list is pre-filled; edit as needed.")}>
            <Area k="enclosure_list" rows={7} />
          </Section>

          {/* generate row (bottom of form) */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
            <div>
              <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                {p("सबै भयो? अब ३ कागजातको प्याक बनाउनुहोस् ।", "All set? Generate your 3-document pack.")}
              </p>
              <p className="text-[11px] text-[var(--ks-muted)]">
                {p("माइन्युट + निवेदन + अख्तियारनामा — Kalimati फन्टमा एउटै .docx मा ।", "Minute + application + authority letter — one .docx in Kalimati font.")}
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
              <Paper label={p("कागजात ३ — अख्तियारनामा", "Document 3 — Authority letter")}>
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
    </PVFormCtx.Provider>
  );
}
