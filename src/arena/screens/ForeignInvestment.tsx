"use client";
/* ═══════════════════════════════════════════════════════════════
   विदेशी लगानी (Foreign Investment) — dedicated visitor-driven
   auto-generator for the official DOI Foreign Investment Approval
   (विदेशी लगानी स्वीकृति — FITTA, 2075) five-document pack:

     कागजात १ — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
                (पत्र संख्या line, FITTA 2075 convocation body,
                बैठक बस्ने विवरण bullets, छलफलका विषयहरु agenda १–४)
     कागजात २ — संचालक समितिको बैठकको निर्णय (माइन्युट) with the
                संचालकहरुको उपस्थिति table carrying ONLY
                संचालकको नाम and संचालकको पद + प्रस्ताव नं. १ / २ / ३
     कागजात ३ — विदेशी लगानीको विस्तृत विवरण (Foreign Investment
                Detail Sheet) — the 12-row label/value table
     कागजात ४ — विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र
                (points १–४ + the DUAL investor / company sign blocks)
     कागजात ५ — उद्योग विभाग, त्रिपुरेश्वरमा विदेशी लगानी स्वीकृतिको
                लागि निवेदन पत्र (विषय line + संलग्न कागजात १–५)

   • चरण १ — Company, meeting & DOI application metadata
              (Import Company selector at the top)
   • चरण २ — dynamic directors (उपस्थिति) list with add/remove rows
              (संचालकको नाम + संचालकको पद ONLY)
   • चरण ३ — foreign investor & investment details
   • चरण ४ — industry / project, capital & employment details
   • चरण ५ — review & generate
   • Live A4 preview (5 pages) with Zoom In / Zoom Out and Screen
     Fit (Fit to Screen / Fit Width) controls, Kalimati rendering
   • POST /api/v1/foreign-investment/generate → downloadable .docx

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { useMyCompanies, useCompanyProfile } from "@/lib/api/doc-hooks";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ═══════════════════════════════════════════════════════════════
   Types — the form contract (mirrors every {{placeholder}} of the
   DOI_Foreign_Investment_Approval_Template.docx; the directors
   array drives the संचालकहरुको उपस्थिति table)
   ═══════════════════════════════════════════════════════════════ */
interface DirectorRow {
  id: string;
  name: string;
  role: string;
}

type ScalarKey =
  /* चरण १ — company, meeting & DOI application metadata */
  | "company_name" | "registered_address" | "reg_number" | "pan_number" | "contact_no"
  | "fiscal_year" | "notice_dispatch_no" | "notice_date"
  | "board_meeting_date" | "board_meeting_time"
  | "doi_dispatch_no" | "doi_app_date"
  | "chairperson_name" | "chairperson_role"
  /* चरण ३ — foreign investor & investment details */
  | "foreign_investor_name" | "foreign_investor_country" | "foreign_investor_address"
  | "foreign_investor_id_no"
  | "fdi_amount_npr" | "fdi_amount_foreign_curr" | "fdi_amount_words"
  | "fdi_share_percent" | "fdi_mode" | "source_of_funds"
  /* चरण ४ — industry / project, capital & employment details */
  | "industry_name" | "industry_classification" | "industry_location"
  | "fixed_capital" | "working_capital" | "total_capital"
  | "estimated_employment";

interface FiForm extends Record<ScalarKey, string> {
  directors: DirectorRow[];
}

type ListKey = "directors";

/* stable row ids — new rows mount, existing rows never remount */
let _uid = 0;
const uid = () => `f${++_uid}`;

const emptyDirector = (): DirectorRow => ({ id: uid(), name: "", role: "" });

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कम्पनी तथा बैठक विवरण", en: "Company & Meeting", icon: "building" },
  { ne: "संचालकहरुको उपस्थिति", en: "Directors", icon: "users" },
  { ne: "विदेशी लगानीकर्ता तथा लगानी", en: "Investor & Investment", icon: "globe" },
  { ne: "उद्योग, पूँजी तथा रोजगारी", en: "Industry & Capital", icon: "factory" },
  { ne: "समीक्षा र डाउनलोड", en: "Review & Generate", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / RowTxt / Section / Paper, the five preview papers, the
   StepperBar and the review widgets all live at module scope (one
   stable identity for the whole session); the inputs read the live
   form binding through FiCtx and the preview papers read a FiView
   snapshot, so keystrokes only re-render — they never remount, and
   the caret never jumps or vanishes. */
const FiCtx = createContext<{
  data: FiForm;
  set: (patch: Partial<FiForm>) => void;
  setRows: (key: ListKey, rows: FiForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(FiCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`fi-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<FiForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (amount in words / source of funds…) ── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(FiCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`fi-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<FiForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── bound dynamic-row input (directors) — keyed by stable id ── */
function RowTxt({ list, rowId, field, ph, className }: {
  list: ListKey; rowId: string; field: string; ph?: string; className?: string;
}) {
  const { data, setRows, issueFor } = useContext(FiCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`fi-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as FiForm[ListKey])
      }
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => (v ?? "").toString().trim() || "………";
const SIGN_DOTS = "..............................................";

interface FiView { v: FiForm; }

/* ── one side of a signature pair (module scope ⇒ stable) ───── */
function SignSide({ head, lines }: { head: string; lines: string[] }) {
  return (
    <div className="font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
      {head && <p>{head}</p>}
      <p className="mt-1.5">/ &nbsp; /</p>
      <p className="mt-1">{SIGN_DOTS}</p>
      {lines.map((l, i) => (
        <p key={i} className="mt-0.5">{l}</p>
      ))}
    </div>
  );
}

/* ── two-column signature pair (preview) ─────────────────────── */
function SignPair({ left, right }: { left: { head: string; lines: string[] }; right: { head: string; lines: string[] } }) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-6">
      <SignSide head={left.head} lines={left.lines} />
      <SignSide head={right.head} lines={right.lines} />
    </div>
  );
}

/* ── the company letterhead (double rule, per the template) ──── */
function LetterheadPrev({ v }: { v: FiView }) {
  const d = v.v;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 13.5 }}>{orDots(d.company_name)}</p>
      <p style={{ fontSize: 9.5 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{`ठेगानाः ${orDots(d.registered_address)}`}</p>
      <p style={{ fontSize: 9.5 }}>
        {`कम्पनी दर्ता नं. ${orDots(d.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)} | सम्पर्कः ${orDots(d.contact_no)}`}
      </p>
      <div className="mx-auto mt-1.5 w-full" style={{ borderBottom: "3px double #000" }} />
    </div>
  );
}

/* ── पत्र संख्या single line (per template) ─────────────────── */
function DispatchPrev({ fiscal, dispatchNo, date }: { fiscal: string; dispatchNo: string; date: string }) {
  return (
    <p className="mt-1.5 font-bold" style={{ fontSize: 9.5 }}>
      {`पत्र संख्याः ${orDots(fiscal)}  |  चलानी नं.ः ${orDots(dispatchNo)}  |  मितिः ${orDots(date)}`}
    </p>
  );
}

/* ── centered heading (bold + underlined) + optional sub-line ── */
function CenteredHeading({ main, sub, mt = true }: { main: string; sub?: string; mt?: boolean }) {
  return (
    <>
      <p className={cn("text-center font-bold underline", mt && "mt-2")} style={{ fontSize: 12 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── justified body paragraph (preview) ──────────────────────── */
const Body = ({ children, mt = true }: { children: React.ReactNode; mt?: boolean }) => (
  <p className={cn("text-justify", mt && "mt-2")} style={{ fontSize: 9.5, lineHeight: 1.6 }}>{children}</p>
);

/* ═══ preview १ — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना ═══ */
function NoticePaper({ v }: { v: FiView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.notice_dispatch_no} date={d.notice_date} />
      <CenteredHeading main="संचालक समितिको बैठक आह्वान सम्बन्धी सूचना" />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>श्रीमान् संचालकज्यूहरु,</p>
      <p style={{ fontSize: 9.5 }}>{`${orDots(d.company_name)}, ${orDots(d.registered_address)} ।`}</p>
      <Body>
        {`विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA, 2075) तथा विदेशी लगानी तथा प्रविधि हस्तान्तरण नियमावली, २०७७ बमोजिम विदेशी लगानीकर्ता ${orDots(d.foreign_investor_name)} (${orDots(d.foreign_investor_country)}) बाट यस ${orDots(d.company_name)} / प्रस्तावित उद्योग '${orDots(d.industry_name)}' मा रू. ${orDots(d.fdi_amount_npr)}/– (अक्षरेपी ${orDots(d.fdi_amount_words)}) बराबरको विदेशी लगानी भित्र्याउन उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा स्वीकृतिको लागि निवेदन पेश गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>बैठक बस्ने विवरणः</p>
      <p className="mt-1" style={{ fontSize: 9.5 }}>{`• बैठक मितिः ${orDots(d.board_meeting_date)}`}</p>
      <p style={{ fontSize: 9.5 }}>{`• समयः ${orDots(d.board_meeting_time)}`}</p>
      <p style={{ fontSize: 9.5 }}>{`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(d.registered_address)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>छलफलका विषयहरु (Agenda):</p>
      <p className="mt-1" style={{ fontSize: 9.5 }}>{`१. विदेशी लगानीकर्ता ${orDots(d.foreign_investor_name)} (${orDots(d.foreign_investor_country)}) बाट रू. ${orDots(d.fdi_amount_npr)}/– (${orDots(d.fdi_share_percent)}) विदेशी लगानी स्वीकार गर्ने सम्बन्धमा ।`}</p>
      <p style={{ fontSize: 9.5 }}>२. संयुक्त लगानी सम्झौता (Joint Venture Agreement - JVA) तथा विदेशी लगानीको विस्तृत विवरण स्वीकृत गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 9.5 }}>३. उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा विदेशी लगानी स्वीकृतिको आवेदन पेश गर्ने र कागजात पेश गर्ने अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 9.5 }}>४. विविध ।</p>
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "बैठक आह्वान गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview २ — संचालक समितिको बैठकको निर्णय (माइन्युट) ═══ */
function MinutePaper({ v }: { v: FiView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="संचालक समितिको बैठकको निर्णय (माइन्युट)"
        sub="(विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानी स्वीकृतिको निर्णय सम्बन्धी)"
      />
      <Body>
        {`आज मिति ${orDots(d.board_meeting_date)} गते समय ${orDots(d.board_meeting_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिस्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>संचालकहरुको उपस्थितिः</p>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          <tr>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>संचालकको नाम</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>संचालकको पद</th>
          </tr>
          {d.directors.map((dr) => (
            <tr key={dr.id}>
              <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(dr.name)}</td>
              <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(dr.role)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>निर्णयहरुः</p>
      <Body>
        {`प्रस्ताव नं. १ (विदेशी लगानी स्वीकार गर्ने निर्णय): विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानीकर्ता ${orDots(d.foreign_investor_name)} (${orDots(d.foreign_investor_country)}, ठेगानाः ${orDots(d.foreign_investor_address)}) बाट रू. ${orDots(d.fdi_amount_npr)}/– (अक्षरेपी ${orDots(d.fdi_amount_words)}, कुल लगानीको ${orDots(d.fdi_share_percent)}) बराबरको विदेशी लगानी '${orDots(d.industry_name)}' / यस कम्पनीमा शेयर लगानी (${orDots(d.fdi_mode)}) मार्फत भित्र्याउने सर्वसम्मत निर्णय पारित गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. २ (संयुक्त लगानी सम्झौता तथा पूँजी विवरण स्वीकृति): विदेशी लगानीकर्तासँग गरिने संयुक्त लगानी सम्झौता (JVA) को मस्यौदा तथा कुल पूँजी रू. ${orDots(d.total_capital)}/– (स्थिर पूँजी रू. ${orDots(d.fixed_capital)}/– र चालु पूँजी रू. ${orDots(d.working_capital)}/–) को विवरण स्वीकृत गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. ३ (उद्योग विभाग अनलाइन प्रणाली अख्तियारी): उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणाली मार्फत विदेशी लगानी स्वीकृतिको निवेदन दर्ता गर्न, आवश्यक कागजात तथा पूँजीको स्रोत खुल्ने विवरण पेश गर्न र स्वीकृति पत्र बुझिलिन ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.board_meeting_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ३ — विदेशी लगानीको विस्तृत विवरण (Detail Sheet) ═ */
function DetailSheetPaper({ v }: { v: FiView }) {
  const d = v.v;
  const rows: [string, string][] = [
    ["१. विदेशी लगानीकर्ताको नाम", orDots(d.foreign_investor_name)],
    ["२. लगानीकर्ताको देश तथा ठेगाना", `${orDots(d.foreign_investor_country)} | ${orDots(d.foreign_investor_address)}`],
    ["३. पासपोर्ट / दर्ता प्रमाणपत्र नं.", orDots(d.foreign_investor_id_no)],
    ["४. विदेशी लगानीको रकम (ने.रू. / विदेशी मुद्रा)", `रू. ${orDots(d.fdi_amount_npr)}/– (${orDots(d.fdi_amount_foreign_curr)})`],
    ["५. विदेशी लगानीको हिस्सा (प्रतिशत)", orDots(d.fdi_share_percent)],
    ["६. विदेशी लगानी भित्र्याउने तरिका (Mode)", orDots(d.fdi_mode)],
    ["७. उद्योग / परियोजनाको नाम", orDots(d.industry_name)],
    ["८. उद्योगको वर्ग तथा क्षेत्र", orDots(d.industry_classification)],
    ["९. उद्योग रहने स्थान", orDots(d.industry_location)],
    ["१०. स्थिर पूँजी / चालु पूँजी / कुल पूँजी", `स्थिरः रू. ${orDots(d.fixed_capital)}/– | चालुः रू. ${orDots(d.working_capital)}/– | कुलः रू. ${orDots(d.total_capital)}/–`],
    ["११. अनुमानित रोजगारी (नेपाली / विदेशी)", orDots(d.estimated_employment)],
    ["१२. पूँजीको स्रोत (Source of Funds)", orDots(d.source_of_funds)],
  ];
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="विदेशी लगानीको विस्तृत विवरण (Foreign Investment Detail Sheet)"
        sub="(उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा प्रविष्ट गर्ने विवरण)"
      />
      <table className="mt-1 w-full border-collapse">
        <tbody>
          {rows.map(([label, value], i) => (
            <tr key={i}>
              <td className="w-[38%] border border-black px-1.5 py-[3px] font-bold align-top" style={{ fontSize: 9 }}>{label}</td>
              <td className="border border-black px-1.5 py-[3px] align-top" style={{ fontSize: 9 }}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.board_meeting_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ४ — विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र ═══ */
function DeclarationPaper({ v }: { v: FiView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र"
        sub="(विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ तथा नियमावली, २०७७ बमोजिम)"
      />
      <Body>
        {`म / हामी विदेशी लगानीकर्ता ${orDots(d.foreign_investor_name)} (${orDots(d.foreign_investor_country)}, ठेगानाः ${orDots(d.foreign_investor_address)}) तथा ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) नेपालमा '${orDots(d.industry_name)}' मा रू. ${orDots(d.fdi_amount_npr)}/– (${orDots(d.fdi_amount_foreign_curr)}) विदेशी लगानी स्वीकृतिको लागि उद्योग विभाग, त्रिपुरेश्वरमा निवेदन पेश गर्दा देहाय बमोजिमको स्वघोषणा तथा प्रतिबद्धता गर्दछौंः`}
      </Body>
      <Body>१. नेपालमा भित्र्याइने विदेशी लगानी रकम वैध स्रोतबाट आर्जित रहेको र सम्पत्ति शुद्धीकरण (मनी लउन्ड्रिङ) निवारण ऐन तथा प्रचलित कानून विपरीत कुनै गैरकानूनी स्रोतको नरहेको स्वघोषणा गर्दछौं ।</Body>
      <Body>२. विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५, विदेशी लगानी तथा प्रविधि हस्तान्तरण नियमावली, २०७७, औद्योगिक व्यवसाय ऐन, २०७६, श्रम ऐन, २०७४ तथा प्रचलित नेपाली कानूनका सम्पूर्ण व्यवस्थाहरु पूर्ण रुपमा पालना गर्नेछौं ।</Body>
      <Body>३. नेपाल राष्ट्र बैंकको प्रचलित विदेशी विनिमय सम्बन्धी कानून र कार्यविधि बमोजिम बैंकिङ च्यानल मार्फत मात्र विदेशी लगानी भित्र्याउने र लाभांश / लगानी फिर्ता (Repatriation) प्रक्रिया कानून बमोजिम गर्नेछौं ।</Body>
      <Body>४. पेश गरिएका सम्पूर्ण विवरण तथा कागजातहरु साँचो र सही छन्; कुनै व्यहोरा झुठा वा गलत ठहरिएमा प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछौं ।</Body>
      {/* the DUAL signature blocks — investor (left) + company side (right) */}
      <div className="mt-5 grid grid-cols-2 gap-6">
        <SignSide
          head="विदेशी लगानीकर्ता,"
          lines={[`नामः ${orDots(d.foreign_investor_name)}`, `देशः ${orDots(d.foreign_investor_country)}`]}
        />
        <SignSide
          head="कम्पनीको तर्फबाट,"
          lines={[`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.doi_app_date)}`]}
        />
      </div>
    </div>
  );
}

/* ═══ preview ५ — उद्योग विभाग, त्रिपुरेश्वर निवेदन पत्र ════════ */
function ApplicationPaper({ v }: { v: FiView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.doi_dispatch_no} date={d.doi_app_date} />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>श्रीमान् महानिर्देशकज्यू,</p>
      <p style={{ fontSize: 9.5 }}>उद्योग विभाग (विदेशी लगानी शाखा / अनलाइन प्रणाली),</p>
      <p style={{ fontSize: 9.5 }}>त्रिपुरेश्वर, काठमाडौं ।</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 10 }}>
        विषयः विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानी स्वीकृति (Foreign Investment Approval) गरिपाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} (ठेगानाः ${orDots(d.registered_address)}) मा विदेशी लगानीकर्ता ${orDots(d.foreign_investor_name)} (${orDots(d.foreign_investor_country)}, ठेगानाः ${orDots(d.foreign_investor_address)}) बाट '${orDots(d.industry_name)}' (${orDots(d.industry_classification)}) परियोजना/उद्योगमा रू. ${orDots(d.fdi_amount_npr)}/– (${orDots(d.fdi_amount_foreign_curr)}, ${orDots(d.fdi_share_percent)}) बराबरको विदेशी लगानी भित्र्याउन मिति ${orDots(d.board_meeting_date)} को संचालक समितिको बैठकबाट निर्णय भएको छ ।`}
      </Body>
      <Body>
        विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ तथा नियमावली, २०७७ बमोजिम उद्योग विभागको अनलाइन प्रणाली मार्फत आवश्यक सम्पूर्ण विवरण र कागजातहरु संलग्न गरी यो निवेदन पेश गरेका छौं । नियमानुसार लाग्ने शुल्क/दस्तुर बुझाउन तयार रहेकोले विदेशी लगानी स्वीकृति प्रदान गरिदिनुहुन सादर अनुरोध गर्दछु ।
      </Body>
      <p className="mt-1 font-bold" style={{ fontSize: 9.5 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 9 }}>१. विदेशी लगानी स्वीकार गर्ने निर्णय भएको संचालक समितिको बैठक आह्वान तथा माइन्युट – १/१ थान ।</p>
      <p style={{ fontSize: 9 }}>२. विदेशी लगानीको विस्तृत विवरण (Foreign Investment Detail Sheet) – १ थान ।</p>
      <p style={{ fontSize: 9 }}>३. विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र – १ थान ।</p>
      <p style={{ fontSize: 9 }}>४. संयुक्त लगानी सम्झौता (JVA) को प्रतिलिपि तथा विदेशी लगानीकर्ताको पासपोर्ट / कम्पनी दर्ता प्रमाणपत्र – १/१ थान ।</p>
      <p style={{ fontSize: 9 }}>५. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली, PAN प्रमाणपत्र तथा पूँजीको स्रोत खुल्ने कागजात – १/१ थान ।</p>
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "निवेदक / अधिकृत हस्ताक्षरकर्ता,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name), `सम्पर्क नं.ः ${orDots(d.contact_no)}`],
        }}
      />
    </div>
  );
}

/* ── one A4 preview paper (fixed width — the zoom anchor) ────── */
function Paper({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="w-full">
      <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{label}</p>
      <div
        style={{ fontFamily: PREVIEW_FONT }}
        className="mx-auto w-full rounded-lg bg-white p-[7%] text-[#1a1a1a] shadow-[0_24px_60px_-30px_rgba(0,0,0,.45)]"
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

/* ── dynamic row card header (number chip + title + remove) ─── */
function RowCard({ no, title, onRemove, canRemove, children }: {
  no: number; title: string; onRemove: () => void; canRemove: boolean; children: React.ReactNode;
}) {
  const { p , openServicePaywall} = useApp();
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel)_60%,transparent)] p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(no)}</span>
          <p className="font-display text-[12.5px] font-bold text-[var(--ink)]">{title}</p>
        </span>
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={p("हटाउनुहोस्", "Remove")}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_45%,var(--line))] hover:text-[var(--crimson)] disabled:pointer-events-none disabled:opacity-40"
        >
          <Icon n="trash" className="h-3.5 w-3.5" />
        </button>
      </div>
      {children}
    </div>
  );
}

/* ── "+ Add" row button ─────────────────────────────────────── */
function AddRowBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] px-3 py-2.5 text-[12px] font-bold text-[var(--brand-fg)] transition-all duration-300 hover:-translate-y-px hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)]"
    >
      <Icon n="plus" className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════
   StepperBar — the 5-pill format process
   ═══════════════════════════════════════════════════════════════ */
function StepperBar({ step, maxStep, onGo }: { step: number; maxStep: number; onGo: (n: number) => void }) {
  const { p , openServicePaywall} = useApp();
  const pct = Math.round((step / STEP_COUNT) * 100);
  return (
    <div>
      <nav aria-label={p("कागजात बनाउने चरणहरू", "Document generation steps")}>
        <ol className="thin-scroll -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
          {STEP_META.map((s, i) => {
            const n = i + 1;
            const done = n < step;
            const active = n === step;
            const reachable = n <= maxStep;
            return (
              <li key={s.ne} className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => reachable && onGo(n)}
                  aria-current={active ? "step" : undefined}
                  title={p(s.ne, s.en)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3 transition-all duration-300",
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
                  <span
                    className={cn(
                      "whitespace-nowrap text-[11.5px] leading-tight",
                      active ? "inline font-bold" : "hidden font-semibold sm:inline"
                    )}
                  >
                    {p(s.ne, s.en)}
                  </span>
                </button>
                {i < STEP_COUNT - 1 && (
                  <span
                    aria-hidden
                    className={cn(
                      "h-[3px] min-w-3 flex-1 hidden rounded-full transition-colors duration-300 sm:block",
                      n < step ? "bg-emerald-500" : "bg-[var(--line)]"
                    )}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>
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

/* ═══════════════════════════════════════════════════════════════
   Component — the 5-step wizard
   ═══════════════════════════════════════════════════════════════ */
export default function ForeignInvestment({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<FiForm>(() => {
    const bs = todayBs();
    return {
      /* चरण १ — company, meeting & DOI application metadata */
      company_name: "",
      registered_address: "",
      reg_number: "",
      pan_number: "",
      contact_no: "",
      fiscal_year: devDigit(bs.year),
      notice_dispatch_no: "",
      notice_date: formatBsFull(bs),
      board_meeting_date: formatBsFull(bs),
      board_meeting_time: "बिहान ११:०० बजे",
      doi_dispatch_no: "",
      doi_app_date: formatBsFull(bs),
      chairperson_name: "",
      chairperson_role: "अध्यक्ष",
      /* चरण २ — संचालकहरुको उपस्थिति */
      directors: [emptyDirector(), emptyDirector(), emptyDirector()],
      /* चरण ३ — foreign investor & investment details */
      foreign_investor_name: "",
      foreign_investor_country: "",
      foreign_investor_address: "",
      foreign_investor_id_no: "",
      fdi_amount_npr: "",
      fdi_amount_foreign_curr: "",
      fdi_amount_words: "",
      fdi_share_percent: "",
      fdi_mode: "",
      source_of_funds: "",
      /* चरण ४ — industry / project, capital & employment details */
      industry_name: "",
      industry_classification: "",
      industry_location: "",
      fixed_capital: "",
      working_capital: "",
      total_capital: "",
      estimated_employment: "",
    };
  });

  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  /* ── wizard state (the format process) ────────────────────── */
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const stepperRef = useRef<HTMLDivElement>(null);

  /* ── live preview zoom & screen-fit state ─────────────────── */
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<"custom" | "width" | "screen">("custom");
  const paneRef = useRef<HTMLDivElement>(null);

  /* ── Import Company state ─────────────────────────────────── */
  const companiesQ = useMyCompanies();
  const companies = companiesQ.data ?? [];
  const [selCompanyId, setSelCompanyId] = useState("");
  const [pendingImport, setPendingImport] = useState(false);
  const profileQ = useCompanyProfile(selCompanyId || null);

  const set = (patch: Partial<FiForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: FiForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators ─────────────────────────────────── */
  const addDirector = () => setRows("directors", [...data.directors, emptyDirector()]);

  /* ── Import Company: fill the company, chairperson and the
       संचालकहरुको उपस्थिति list straight from the system records —
       the investor / investment / industry fields stay untouched
       and everything remains editable afterwards ──────────────────── */
  const applyCompanyImport = useCallback((profile: {
    company: {
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; municipality: string | null; ward_no: number | null;
      street_address: string | null; district?: string | null; fiscal_year?: string | null;
    };
    directors: { full_name: string; position: string | null }[];
  }) => {
    const c = profile.company;
    const composedAddress = [
      c.municipality ? `${c.municipality}${c.ward_no != null ? `-${c.ward_no}` : ""}` : "",
      c.district && !c.municipality ? c.district : "",
      c.street_address ?? "",
    ].filter(Boolean).join(", ");
    const dirs = profile.directors ?? [];
    setData((d) => ({
      ...d,
      company_name: (c.name_ne || c.name_en) || d.company_name,
      registered_address: composedAddress || d.registered_address,
      reg_number: c.registration_no || d.reg_number,
      pan_number: c.pan_vat_no || d.pan_number,
      fiscal_year: c.fiscal_year || d.fiscal_year,
      /* chairperson defaults from the first director — never clobbering
         something the visitor already typed */
      chairperson_name: d.chairperson_name || dirs[0]?.full_name || "",
      chairperson_role: d.chairperson_role || dirs[0]?.position || "अध्यक्ष",
      /* the संचालकहरुको उपस्थिति table pre-fills from the directors */
      directors: dirs.length > 0
        ? dirs.map((x) => ({ id: uid(), name: x.full_name, role: x.position ?? "" }))
        : d.directors,
    }));
    toast(p("कम्पनी विवरण आयात भयो — अब मिलाउनुहोस्", "Company imported — review & edit anything"), "ok");
  }, [p, toast]);

  /* the import applies once the selected company's profile loads */
  useEffect(() => {
    if (!pendingImport || !profileQ.data) return;
    setPendingImport(false);
    applyCompanyImport(profileQ.data);
  }, [pendingImport, profileQ.data, applyCompanyImport]);

  const importCompany = () => {
    if (!selCompanyId) {
      toast(p("पहिले कम्पनी छान्नुहोस्", "Pick a company first"), "warn");
      return;
    }
    if (profileQ.data) {
      applyCompanyImport(profileQ.data);
      return;
    }
    setPendingImport(true);
  };

  /* ── validation (per-step + full) ─────────────────────────── */
  const stepIssues = useMemo<{ key: string; msg: string }[]>(() => {
    const list: { key: string; msg: string }[] = [];
    /* चरण १ — company & meeting */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिस्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्ष / हस्ताक्षरकर्ताको नाम आवश्यक छ", "Chairperson / signatory name is required") });
    /* चरण २ — directors */
    if (!data.directors.some((d) => d.name.trim()))
      list.push({ key: `directors:${data.directors[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक संचालकको नाम आवश्यक छ", "At least one director name is required") });
    /* चरण ३ — foreign investor */
    if (!data.foreign_investor_name.trim()) list.push({ key: "foreign_investor_name", msg: p("विदेशी लगानीकर्ताको नाम आवश्यक छ", "Foreign investor name is required") });
    /* चरण ४ — industry / project */
    if (!data.industry_name.trim()) list.push({ key: "industry_name", msg: p("उद्योग / परियोजनाको नाम आवश्यक छ", "Industry / project name is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key.startsWith("directors:")) return 2;
    if (key === "foreign_investor_name" || key.startsWith("foreign_investor_") || key.startsWith("fdi_") || key === "source_of_funds") return 3;
    if (key === "industry_name" || key === "industry_classification" || key === "industry_location"
      || key === "fixed_capital" || key === "working_capital" || key === "total_capital"
      || key === "estimated_employment") return 4;
    return 1;
  };
  /* the issue keys each step's "Next" validates */
  const stepOwns = (key: string, n: number) => stepForKey(key) === n;

  const issueFor = (key: string) => (showErrors ? stepIssues.find((i) => i.key === key)?.msg : undefined);

  /* ── wizard navigation ────────────────────────────────────── */
  const goTo = (n: number) => {
    const clamped = Math.max(1, Math.min(STEP_COUNT, n));
    setStep(clamped);
    setMaxStep((m) => Math.max(m, clamped));
    stepperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const back = () => goTo(step - 1);

  const reveal = (key: string) => {
    document.getElementById(`fi-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = stepIssues.find((i) => stepOwns(i.key, step));
    if (hit) {
      setShowErrors(true);
      toast(hit.msg, "warn");
      reveal(hit.key);
      return;
    }
    goTo(step + 1);
  };

  /* ── zoom & screen-fit controls ──────────────────────────── */
  const clampZoom = (z: number) => Math.min(2.5, Math.max(0.35, z));
  const fitWidthZoom = useCallback(() => {
    const el = paneRef.current;
    if (!el) return 1;
    return clampZoom((el.clientWidth - 26) / PAPER_W);
  }, []);
  const fitScreenZoom = useCallback(() => {
    const el = paneRef.current;
    if (!el) return 1;
    const wZ = (el.clientWidth - 26) / PAPER_W;
    const hZ = (el.clientHeight - 26) / (PAPER_W * 1.5);
    return clampZoom(Math.min(wZ, hZ));
  }, []);
  const applyFit = useCallback((mode: "width" | "screen") => {
    setFit(mode);
    setZoom(mode === "width" ? fitWidthZoom() : fitScreenZoom());
  }, [fitWidthZoom, fitScreenZoom]);

  const zoomIn = () => { setFit("custom"); setZoom((z) => clampZoom(+(z + 0.1).toFixed(2))); };
  const zoomOut = () => { setFit("custom"); setZoom((z) => clampZoom(+(z - 0.1).toFixed(2))); };
  const zoomReset = () => { setFit("custom"); setZoom(1); };

  /* narrow panes start fitted-to-width — applied ONCE on mount (a
     ref guard keeps later fit-mode changes untouched); the chosen
     fit mode re-applies on window resize */
  const autoFittedRef = useRef(false);
  useEffect(() => {
    if (autoFittedRef.current) return;
    autoFittedRef.current = true;
    const el = paneRef.current;
    if (el && el.clientWidth < PAPER_W + 44) applyFit("width");
  }, [applyFit]);

  useEffect(() => {
    const onResize = () => {
      if (fit !== "custom") setZoom(fit === "width" ? fitWidthZoom() : fitScreenZoom());
      else {
        const pe = paneRef.current;
        if (pe && pe.clientWidth < PAPER_W + 44) setZoom(fitWidthZoom());
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [fit, fitWidthZoom, fitScreenZoom]);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    setShowErrors(true);
    if (stepIssues.length > 0) {
      toast(stepIssues[0].msg, "warn");
      const ownerStep = stepForKey(stepIssues[0].key) || step;
      if (ownerStep !== step) goTo(ownerStep);
      window.setTimeout(() => reveal(stepIssues[0].key), 350);
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const scalarKeys: ScalarKey[] = [
        "company_name", "registered_address", "reg_number", "pan_number", "contact_no",
        "fiscal_year", "notice_dispatch_no", "notice_date",
        "board_meeting_date", "board_meeting_time",
        "doi_dispatch_no", "doi_app_date",
        "chairperson_name", "chairperson_role",
        "foreign_investor_name", "foreign_investor_country", "foreign_investor_address",
        "foreign_investor_id_no",
        "fdi_amount_npr", "fdi_amount_foreign_curr", "fdi_amount_words",
        "fdi_share_percent", "fdi_mode", "source_of_funds",
        "industry_name", "industry_classification", "industry_location",
        "fixed_capital", "working_capital", "total_capital",
        "estimated_employment",
      ];
      const payload: Record<string, unknown> = {};
      for (const k of scalarKeys) payload[k] = data[k];
      payload.directors = data.directors.map(({ id: _id, ...r }) => r);

      const res = await fetch(apiUrl("/foreign-investment/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify(payload),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "foreign-investment", amount: j402.error.details.amount_npr ?? 0, title: "Foreign Investment", titleNe: "विदेशी लगानी" });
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
      const name = m ? decodeURIComponent(m[1]) : "DOI_Foreign_Investment_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("विदेशी लगानी स्वीकृति प्याक तयार भयो — डाउनलोड सुरु भयो", "Foreign investment pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: FiView = { v: { ...data } };
  const paperCount = 5;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the documents this service prints (step १ overview + labels) */
  const packDocs: [string, string][] = [
    [p("संचालक समितिको बैठक आह्वान सूचना", "Board meeting notice"), p("पत्र संख्या / चलानी line + FITTA २०७५ body + छलफलका विषयहरु १–४", "Dispatch line + FITTA 2075 body + agenda 1–4")],
    [p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board minute"), p("संचालकहरुको उपस्थिति तालिका (नाम र पद मात्र) + प्रस्ताव नं. १ / २ / ३", "Attendance table (name & role only) + proposals 1–3")],
    [p("विदेशी लगानीको विस्तृत विवरण", "Foreign Investment Detail Sheet"), p("१२-पंक्ति label/value तालिका — लगानीकर्तादेखि पूँजीको स्रोतसम्म", "12-row label/value table — investor through source of funds")],
    [p("विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र", "Investor declaration & undertaking"), p("वैध स्रोत, FITTA पालना, राष्ट्र बैंक च्यानल बुँदा १–४ + दोहोरो हस्ताक्षर", "Legal source, FITTA compliance, NRB channel points 1–4 + dual signatures")],
    [p("उद्योग विभाग, त्रिपुरेश्वर निवेदन पत्र", "DOI Tripureshwor application"), p("महानिर्देशकज्यू समक्ष विषय + संलग्न कागजात १–५", "Subject to the DG + annexes 1–5")],
  ];

  /* the five preview pages — one per DOI document */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("बैठक आह्वान सूचना", "Meeting notice"), el: <NoticePaper v={view} /> },
    { label: p("बैठकको निर्णय (माइन्युट)", "Board minute"), el: <MinutePaper v={view} /> },
    { label: p("विदेशी लगानीको विस्तृत विवरण", "Detail Sheet"), el: <DetailSheetPaper v={view} /> },
    { label: p("स्वघोषणा तथा प्रतिबद्धता पत्र", "Declaration & undertaking"), el: <DeclarationPaper v={view} /> },
    { label: p("उद्योग विभाग निवेदन", "DOI application"), el: <ApplicationPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <FiCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes fiStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.fi-step-anim{animation:fiStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.fi-step-anim{animation:none}}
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
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[var(--ks-muted)]">
              {p("स्वतः कागजात बनाउने", "Auto-generate your document pack")}
            </p>
          </div>
          <h1 className="mt-1 font-display text-[clamp(1.35rem,3vw,1.85rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {p("विदेशी लगानी स्वीकृति प्याक", "Foreign Investment Approval Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("उद्योग विभाग, त्रिपुरेश्वर", "Department of Industry")}</Badge>
            <Badge tone="brand">{p("FITTA, २०७५", "FITTA, 2075")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("१० मिनेट", "10 min")}</span>
          </p>
        </div>
      </div>

      {/* the 5-step format process — stepper + प्रगति bar */}
      <div ref={stepperRef} className="scroll-mt-24">
        <Card className="p-4 sm:p-5">
          <StepperBar step={step} maxStep={maxStep} onGo={goTo} />
        </Card>
      </div>

      {/* step panel + live preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the current step ── */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <div key={step} className="fi-step-anim space-y-4">

            {/* ═══ चरण १ — कम्पनी, बैठक तथा DOI निवेदन विवरण ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("यो प्याकमा के-के हुन्छ?", "What's inside this pack?")}
                  sub={p("विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA) बमोजिमको पूरा विदेशी लगानी स्वीकृति प्याक ।", "The complete Foreign Investment Approval pack per the Foreign Investment and Technology Transfer Act, 2075 (FITTA).")}>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {packDocs.map(([doc, note], i) => (
                      <div key={doc} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(i + 1)}</span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold leading-snug text-[var(--ink)]">{doc}</p>
                          <p className="text-[10px] text-[var(--ks-muted)]">{note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>

                {/* Import Company — auto-fill from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनीबाट नाम, ठेगाना, दर्ता नं., PAN, अध्यक्ष र संचालकहरु स्वतः भरिन्छ — लगानीकर्ता, लगानी, उद्योग र पूँजीका विवरण भने आफैं भर्नुहोस्; सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Auto-fills the company, chairperson and directors from your saved records — the investor, investment, industry and capital fields stay yours to fill. Everything stays editable.")}>
                  {companies.length > 0 ? (
                    <>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                          aria-label={p("कम्पनी छान्नुहोस्", "Select company")}
                          value={selCompanyId}
                          onChange={(e) => setSelCompanyId(e.target.value)}
                          className={cn(inputCls, "bg-[var(--panel)] sm:flex-1")}
                        >
                          <option value="">{p("कम्पनी छान्नुहोस्…", "Choose a company…")}</option>
                          {companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name_ne || c.name_en}{c.registration_no ? ` · ${c.registration_no}` : ""}
                            </option>
                          ))}
                        </select>
                        <Btn
                          icon={profileQ.isFetching && pendingImport ? "timer" : "upload"}
                          disabled={profileQ.isFetching && pendingImport}
                          onClick={importCompany}
                          className="shrink-0"
                        >
                          {profileQ.isFetching && pendingImport
                            ? p("लोड हुँदै…", "Loading…")
                            : p("आयात गर्नुहोस्", "Import")}
                        </Btn>
                      </div>
                      <p className="text-[11px] text-[var(--ks-muted)]">
                        {p("आयातले कम्पनीका विवरण र संचालकहरुको उपस्थिति तालिका फेरबदल गर्छ; अध्यक्षको नाम भने खाली भएमा मात्र भर्छ ।",
                          "Import overwrites the company fields and the directors list; the chairperson only fills when empty.")}
                      </p>
                    </>
                  ) : (
                    <p className="text-[12px] text-[var(--ks-muted)]">
                      {p("खातामा थपिएको कम्पनी भेटिएन — तल म्यानुअल रुपमा भर्नुहोस्, वा ",
                        "No saved companies found — fill manually below, or ")}
                      <button type="button" onClick={() => navigate("/app/companies")} className="font-bold text-[var(--brand-fg)] underline underline-offset-2">
                        {p("मेरा कम्पनी", "My Companies")}
                      </button>
                      {p(" मा गएर थप्नुहोस् ।", " to add one.")}
                    </p>
                  )}
                </Section>

                <Section icon="building" title={p("कम्पनी तथा दर्ता विवरण", "Company & Registration Details")}
                  sub={p("हरेक पृष्ठको कम्पनी लेटरहेड (डबल रेखा) यहीँबाट छापिन्छ ।", "Feeds the double-rule letterhead printed on every page.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कम्पनीको नाम", "Company name")} required>
                      <Txt k="company_name" ph="नेपाल हिमालय उद्योग प्रा. लि." />
                    </Field>
                    <Field label={p("रजिस्टर्ड ठेगाना", "Registered address")} required>
                      <Txt k="registered_address" ph="काठमाडौं, कागेश्वरी-९, जर्कु" />
                    </Field>
                    <Field label={p("कम्पनी दर्ता नं.", "Registration no.")} required>
                      <Txt k="reg_number" ph="२५५५५/०७९/०८०" />
                    </Field>
                    <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                      <Txt k="pan_number" ph="६०२९८७६५४" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Contact no.")}>
                      <Txt k="contact_no" ph="०१-४९००१२३" />
                    </Field>
                    <Field label={p("साल (आ.व.)", "Fiscal year (साल)")}>
                      <Txt k="fiscal_year" ph="२०८२" />
                    </Field>
                  </div>
                </Section>

                <Section icon="timer" title={p("बैठक तथा DOI निवेदन मिति विवरण", "Meeting & DOI Application Dates")}
                  sub={p("बैठक आह्वान सूचना, माइन्युट र विभागको निवेदन पत्रमा छापिन्छ ।", "Prints in the meeting notice, the minute and the DOI application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सूचना चलानी नं.", "Notice dispatch no.")}>
                      <Txt k="notice_dispatch_no" ph="१२३" />
                    </Field>
                    <Field label={p("सूचना मिति", "Notice date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="notice_date" ph="२०८२ साल मंसिर २ गते" />
                    </Field>
                    <Field label={p("बैठक मिति", "Board meeting date")}>
                      <Txt k="board_meeting_date" ph="२०८२ साल मंसिर ९ गते" />
                    </Field>
                    <Field label={p("बैठक समय", "Board meeting time")}>
                      <Txt k="board_meeting_time" ph="बिहान ११:०० बजे" />
                    </Field>
                    <Field label={p("DOI निवेदन चलानी नं.", "DOI dispatch no.")}>
                      <Txt k="doi_dispatch_no" ph="१२४" />
                    </Field>
                    <Field label={p("DOI निवेदन मिति", "DOI application date")}>
                      <Txt k="doi_app_date" ph="२०८२ साल मंसिर १० गते" />
                    </Field>
                  </div>
                </Section>

                <Section icon="user-check" title={p("अध्यक्ष / हस्ताक्षरकर्ता", "Chairperson / Signatory")}
                  sub={p("हरेक कागजातको हस्ताक्षर खण्ड र अख्तियारी प्रस्तावमा छापिन्छ ।", "Feeds every signature block and the authorization proposal.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको नाम", "Chairperson / signatory name")} required>
                      <Txt k="chairperson_name" ph="राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("पद", "Role")}>
                      <Txt k="chairperson_role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — संचालकहरुको विवरण / उपस्थिति ═══ */}
            {step === 2 && (
              <Section icon="users" title={p("संचालकहरुको विवरण / उपस्थिति", "Board of Directors Details & Attendance")}
                sub={p("माइन्युटको संचालकहरुको उपस्थिति तालिकामा संचालकको नाम र संचालकको पद मात्र छापिन्छ । आयात गरेमा संचालकहरु स्वतः भरिएका हुन्छन् ।", "The minute's attendance table prints ONLY each director's name and position. Imported companies pre-fill this list.")}>
                <div className="space-y-3">
                  {data.directors.map((dr, i) => (
                    <RowCard key={dr.id} no={i + 1} title={p(`संचालक ${devDigit(i + 1)}`, `Director ${i + 1}`)}
                      onRemove={() => setRows("directors", data.directors.filter((r) => r.id !== dr.id))}
                      canRemove={data.directors.length > 1}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("संचालकको नाम", "Director name")} required>
                          <RowTxt list="directors" rowId={dr.id} field="name" ph="सीता शर्मा" />
                        </Field>
                        <Field label={p("संचालकको पद", "Director position")}>
                          <RowTxt list="directors" rowId={dr.id} field="role" ph="अध्यक्ष / संचालक / प्रबन्ध निर्देशक" />
                        </Field>
                      </div>
                    </RowCard>
                  ))}
                  <AddRowBtn label={p("संचालक थप्नुहोस्", "+ Add Director")} onClick={addDirector} />
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — विदेशी लगानीकर्ता तथा लगानीको विवरण ═══ */}
            {step === 3 && (
              <>
                <Section icon="globe" title={p("विदेशी लगानीकर्ताको विवरण", "Foreign Investor Details")}
                  sub={p("सूचना, माइन्युटको प्रस्ताव नं. १, विस्तृत विवरण तालिका र स्वघोषणा पत्रमा छापिन्छ ।", "Feeds the notice, minute proposal 1, the Detail Sheet and the declaration.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("विदेशी लगानीकर्ताको नाम", "Foreign investor name")} required>
                      <Txt k="foreign_investor_name" ph="Himalaya Global Ventures Pte. Ltd." />
                    </Field>
                    <Field label={p("लगानीकर्ताको देश", "Investor country")}>
                      <Txt k="foreign_investor_country" ph="सिङ्गापुर / Singapore" />
                    </Field>
                    <Field label={p("पासपोर्ट / दर्ता प्रमाणपत्र नं.", "Passport / registration ID no.")}>
                      <Txt k="foreign_investor_id_no" ph="सिङ्गापुर कम्पनी दर्ता नं. २०२४१२३४५K" />
                    </Field>
                    <Field label={p("लगानीकर्ताको ठेगाना", "Investor address")}>
                      <Txt k="foreign_investor_address" ph="८ राफल्स प्लेस, सिङ्गापुर" />
                    </Field>
                  </div>
                </Section>

                <Section icon="bank" title={p("विदेशी लगानीको विवरण", "Foreign Investment Details")}
                  sub={p("FITTA २०७५ का अनुसार रकम, हिस्सा र भित्र्याउने तरिका — विस्तृत विवरण तालिकाका पंक्ति ४–६ मा छापिन्छ ।", "The amount, share and mode per FITTA 2075 — Detail Sheet rows 4–6.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("FDI रकम (ने.रू.)", "FDI amount (NPR)")}>
                      <Txt k="fdi_amount_npr" ph="३,००,००,०००" />
                    </Field>
                    <Field label={p("FDI रकम (विदेशी मुद्रा)", "FDI amount (foreign currency)")}>
                      <Txt k="fdi_amount_foreign_curr" ph="USD २,२५,०००" />
                    </Field>
                    <Field label={p("FDI रकम अक्षरमा", "FDI amount in words")}>
                      <Txt k="fdi_amount_words" ph="तीन करोड रुपैयाँ" />
                    </Field>
                    <Field label={p("FDI हिस्सा (प्रतिशत)", "FDI share percentage")}>
                      <Txt k="fdi_share_percent" ph="५१%" />
                    </Field>
                    <Field label={p("लगानी भित्र्याउने तरिका (Mode)", "Investment mode")}
                      hint={p("जस्तैः शेयर लगानी / संयुक्त लगानी (JVA)", "e.g. share investment / joint venture (JVA)")}>
                      <Txt k="fdi_mode" ph="शेयर लगानी (Share Investment)" />
                    </Field>
                    <Field label={p("पूँजीको स्रोत (Source of Funds)", "Source of funds")}>
                      <Txt k="source_of_funds" ph="लगानीकर्ताको आफ्नै कोषबाट" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — उद्योग / परियोजना, पूँजी तथा रोजगारी ═══ */}
            {step === 4 && (
              <>
                <Section icon="factory" title={p("उद्योग / परियोजनाको विवरण", "Industry / Project Details")}
                  sub={p("विस्तृत विवरण तालिकाका पंक्ति ७–९ र निवेदन पत्रमा छापिन्छ ।", "Feeds Detail Sheet rows 7–9 and the DOI application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("उद्योग / परियोजनाको नाम", "Industry / project name")} required>
                      <Txt k="industry_name" ph="हिमालय फुड प्रोसेसिङ उद्योग" />
                    </Field>
                    <Field label={p("उद्योगको वर्ग तथा क्षेत्र", "Industry classification & sector")}
                      hint={p("जस्तैः उत्पादन (Manufacturing) / प्रशोधन (Processing) / सेवा (Service)", "e.g. Manufacturing / Processing / Service")}>
                      <Txt k="industry_classification" ph="उत्पादन तथा प्रशोधन उद्योग" />
                    </Field>
                    <Field label={p("उद्योग रहने स्थान (जिल्ला / पालिका / वडा)", "Industry location (district / palika / ward)")}>
                      <Txt k="industry_location" ph="काठमाडौं, कागेश्वरी-९, जर्कु" />
                    </Field>
                  </div>
                </Section>

                <Section icon="calculator" title={p("पूँजी तथा रोजगारी विवरण", "Capital & Employment Details")}
                  sub={p("माइन्युटको प्रस्ताव नं. २ र विस्तृत विवरण तालिकाका पंक्ति १०–११ मा छापिन्छ ।", "Feeds minute proposal 2 and Detail Sheet rows 10–11.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("स्थिर पूँजी (रू.)", "Fixed capital (NPR)")}>
                      <Txt k="fixed_capital" ph="५,००,००,०००" />
                    </Field>
                    <Field label={p("चालु पूँजी (रू.)", "Working capital (NPR)")}>
                      <Txt k="working_capital" ph="२,००,००,०००" />
                    </Field>
                    <Field label={p("कुल पूँजी (रू.)", "Total capital (NPR)")}>
                      <Txt k="total_capital" ph="७,००,००,०००" />
                    </Field>
                    <Field label={p("अनुमानित रोजगारी (नेपाली / विदेशी)", "Estimated employment (Nepali / foreign)")}>
                      <Txt k="estimated_employment" ph="६० / ३ जना" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — समीक्षा र डाउनलोड ═══ */}
            {step === 5 && (
              <>
                {/* pending issues control */}
                {stepIssues.length > 0 ? (
                  <Card className="border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] p-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson)]">
                        <Icon n="warn" className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                          {p(`${toNepaliDigits(String(stepIssues.length))} विवरण बाँकी छ`, `${stepIssues.length} field${stepIssues.length > 1 ? "s" : ""} still pending`)}
                        </p>
                        <p className="text-[11px] text-[var(--ks-muted)]">{p("जारी राख्नुअघि यी विवरणहरू पूरा गर्नुहोस् ।", "Complete these before generating the pack.")}</p>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {stepIssues.map((it) => (
                        <li key={it.key} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2">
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
                  <ReviewGroup icon="building" title={p("कम्पनी तथा बैठक", "Company & meeting")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), `${data.company_name} · ${data.reg_number}`],
                      [p("ठेगाना / सम्पर्क", "Address / contact"), `${data.registered_address} · ${data.contact_no || "………"}`],
                      [p("PAN / आ.व.", "PAN / FY"), `${data.pan_number || "………"} · ${data.fiscal_year}`],
                      [p("सूचना (चलानी / मिति)", "Notice (dispatch / date)"), `${data.notice_dispatch_no || "………"} · ${data.notice_date}`],
                      [p("बैठक (मिति / समय)", "Meeting (date / time)"), `${data.board_meeting_date} · ${data.board_meeting_time}`],
                      [p("DOI निवेदन (चलानी / मिति)", "DOI (dispatch / date)"), `${data.doi_dispatch_no || "………"} · ${data.doi_app_date}`],
                      [p("अध्यक्ष", "Chairperson"), `${data.chairperson_name} · ${data.chairperson_role}`],
                    ]} />
                  <ReviewGroup icon="users" title={p("संचालकहरुको उपस्थिति", "Directors attendance")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("संचालक संख्या", "Directors"), `${devDigit(data.directors.filter((d) => d.name.trim()).length)} ${p("जना", "total")}`],
                      ...data.directors.slice(0, 4).map((d, i): [string, string] => [
                        `${p("संचालक", "Director")} ${devDigit(i + 1)}`,
                        `${d.name || "………"} — ${d.role || "………"}`,
                      ]),
                      ...(data.directors.length > 4 ? [[p("अन्य संचालक", "More directors"), `${devDigit(data.directors.length - 4)} ${p("थप…", "more…")}`] as [string, string]] : []),
                    ]} />
                  <ReviewGroup icon="globe" title={p("विदेशी लगानीकर्ता तथा लगानी", "Foreign investor & investment")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("लगानीकर्ता", "Investor"), `${data.foreign_investor_name} · ${data.foreign_investor_country || "………"}`],
                      [p("ID नं.", "ID no."), data.foreign_investor_id_no],
                      [p("FDI रकम (ने.रू. / मुद्रा)", "FDI (NPR / currency)"), `रू. ${data.fdi_amount_npr || "………"} · ${data.fdi_amount_foreign_curr || "………"}`],
                      [p("अक्षरमा / हिस्सा", "In words / share %"), `${data.fdi_amount_words || "………"} · ${data.fdi_share_percent || "………"}`],
                      [p("तरिका / स्रोत", "Mode / source"), `${data.fdi_mode || "………"} · ${data.source_of_funds || "………"}`],
                    ]} />
                  <ReviewGroup icon="factory" title={p("उद्योग, पूँजी तथा रोजगारी", "Industry, capital & employment")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("उद्योग", "Industry"), `${data.industry_name} · ${data.industry_classification || "………"}`],
                      [p("स्थान", "Location"), data.industry_location],
                      [p("पूँजी (स्थिर / चालु / कुल)", "Capital (fixed / working / total)"), `रू. ${data.fixed_capital || "………"} / ${data.working_capital || "………"} / ${data.total_capital || "………"}`],
                      [p("अनुमानित रोजगारी", "Estimated employment"), data.estimated_employment],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको विदेशी लगानी स्वीकृति प्याक बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page foreign investment approval pack.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("बैठक आह्वान सूचना + माइन्युट (उपस्थिति तालिका) + विस्तृत विवरण + स्वघोषणा पत्र + उद्योग विभाग निवेदन — Kalimati फन्टमा एउटै .docx मा ।",
                        "Meeting notice + minute (attendance table) + detail sheet + declaration + DOI application — one .docx in Kalimati font.")}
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

        {/* ── right: live preview (with zoom & screen fit) ── */}
        <div className="min-w-0 xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">{`A4 · Kalimati ×${devDigit(paperCount)}`}</Badge>
            </div>

            {/* zoom & screen-fit controls */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-1.5">
              <div className="flex items-center overflow-hidden rounded-lg border border-[var(--line)]">
                <button type="button" onClick={zoomOut} aria-label={p("सानो बनाउनुहोस्", "Zoom out")}
                  title={p("सानो बनाउनुहोस् (Zoom Out)", "Zoom out")}
                  className="flex h-7 w-7 items-center justify-center text-[15px] font-bold text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] hover:text-[var(--brand-fg)]">
                  −
                </button>
                <button type="button" onClick={zoomReset} title={p("सामान्य साइज (१००%)", "Reset zoom (100%)")}
                  className="flex h-7 min-w-[52px] items-center justify-center border-x border-[var(--line)] text-[11.5px] font-bold tabular-nums text-[var(--ink)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)]">
                  {`${devDigit(Math.round(zoom * 100))}%`}
                </button>
                <button type="button" onClick={zoomIn} aria-label={p("ठूलो बनाउनुहोस्", "Zoom in")}
                  title={p("ठूलो बनाउनुहोस् (Zoom In)", "Zoom in")}
                  className="flex h-7 w-7 items-center justify-center text-[15px] font-bold text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] hover:text-[var(--brand-fg)]">
                  +
                </button>
              </div>
              <span aria-hidden className="h-5 w-px bg-[var(--line)]" />
              <button type="button" onClick={() => applyFit("screen")}
                title={p("पूरा पृष्ठ स्क्रिनमा मिलाउनुहोस्", "Fit the whole page on screen")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all duration-300",
                  fit === "screen"
                    ? "border-transparent grad-fill text-white"
                    : "border-[var(--line)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
                )}>
                <Icon n="expand" className="h-3.5 w-3.5" />
                {p("स्क्रिन मिलाउनुहोस्", "Fit to Screen")}
              </button>
              <button type="button" onClick={() => applyFit("width")}
                title={p("चौडाइ पूरा भर्नुहोस्", "Fit the page width")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all duration-300",
                  fit === "width"
                    ? "border-transparent grad-fill text-white"
                    : "border-[var(--line)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
                )}>
                <Icon n="monitor" className="h-3.5 w-3.5" />
                {p("चौडाइ मिलाउनुहोस्", "Fit Width")}
              </button>
            </div>

            {/* the zoomable papers pane */}
            <div ref={paneRef} className="thin-scroll max-h-[76vh] space-y-5 overflow-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <div style={{ zoom }} className="min-w-[620px] space-y-5">
                {previewPages.map((pg, i) => (
                  <Paper key={`${pg.label}-${i}`} label={`${p("पृष्ठ", "Page")} ${devDigit(i + 1)} — ${pg.label}`}>
                    {pg.el}
                  </Paper>
                ))}
              </div>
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
                      {p("विदेशी लगानी स्वीकृति प्याक तयार भयो", "Foreign investment pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </FiCtx.Provider>
  );
}
