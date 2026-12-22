"use client";
/* ═══════════════════════════════════════════════════════════════
   Liquidation / De-registration (परिसमापन / खारेजी) — dedicated
   visitor-driven auto-generator for the official CAMIS Company
   Liquidation / De-registration suite, built as a 5-step wizard
   format process (स्टेपर + प्रगति पट्टी):

     चरण १ — कम्पनी तथा खारेजी विवरण          (company letterhead,
                                              filing, liquidation
                                              reason, board /
                                              liquidator / EGM /
                                              CAMIS metadata)
     चरण २ — संचालकहरुको विवरण / उपस्थिति     (dynamic directors
                                              list — name + position
                                              ONLY, printed in the
                                              board-minute tables
                                              and the Declaration
                                              of Solvency signatory
                                              table)
     चरण ३ — शेयरधनी, लिक्विडेटर तथा
              लेखापरीक्षकको विवरण             (dynamic EGM
                                              shareholders with
                                              serial + kitta, the
                                              liquidator and the
                                              auditor details)
     चरण ४ — शोधक्षमता, अन्तिम प्रतिवेदन
              तथा कर कार्यालय विवरण            (Declaration of
                                              Solvency figures,
                                              the liquidator's
                                              final report rows
                                              and the IRO tax
                                              clearance / PAN
                                              cancellation fields)
     चरण ५ — समीक्षा र डाउनलोड               (review groups,
                                              pending-issue
                                              control + generate
                                              the .docx)

   The generated pack mirrors the CAMIS Company Liquidation /
   De-registration Dynamic Template — संचालक समितिको बैठक आह्वान,
   संचालक समितिको बैठकको निर्णय (माइन्युट) with the
   संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
   संचालकको पद, संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति
   माइन्युट), विशेष साधारण सभाको निर्णय (माइन्युट) with the EGM
   shareholder attendance table, शोधक्षमताको घोषणापत्र (Declaration
   of Solvency — दफा १२७), लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन
   (दफा १३३/१३४), कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
   निवेदन पत्र and आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता)
   निवेदन.

   • Live A4 preview mirrors the Kalimati .docx page for page,
     with Zoom In / Zoom Out (percentage) and Screen Fit
     (Fit to Screen / Fit Width) controls on the preview pane.
   • POST /api/v1/liquidation-deregistration/generate → .docx download
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { CompanyVaultPicker, mergeVaultValues } from "@/arena/components/company-vault-picker";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ═══════════════════════════════════════════════════════════════
   Types — the form contract (mirrors the CAMIS Liquidation
   template's {{placeholders}}; the arrays drive the attendance
   and shareholder tables)
   ═══════════════════════════════════════════════════════════════ */
interface DirectorRow { id: string; name: string; role: string; }

interface ShareholderRow { id: string; sn: string; name: string; kitta: string; }

type ScalarKey =
  /* step १ — company, filing & liquidation metadata */
  | "company_name" | "registered_address" | "reg_number" | "company_reg_date"
  | "pan_number" | "contact_no" | "fiscal_year" | "contract_place"
  | "applicable_section" | "liquidation_reason"
  | "notice_dispatch_no" | "notice_date"
  | "board_meeting_date" | "board_meeting_time"
  | "liquidator_appt_date" | "liquidator_appt_time"
  | "egm_date" | "egm_time"
  | "camis_dispatch_no" | "camis_app_date"
  | "chairperson_name" | "chairperson_role"
  /* step ३ — liquidator & auditor */
  | "liquidator_name" | "liquidator_address" | "liquidator_id" | "liquidator_fee"
  | "auditor_name" | "auditor_ican"
  /* step ४ — solvency, final report & IRO */
  | "solvency_as_of_date" | "total_assets" | "total_liabilities" | "debt_status_text"
  | "solvency_date" | "public_notice_date" | "newspaper_name"
  | "realized_assets" | "settled_liabilities" | "liquidation_expenses"
  | "surplus_distributed" | "final_report_date"
  | "iro_office_name" | "iro_office_address" | "iro_dispatch_no"
  | "iro_app_date" | "tax_clearance_date";

interface LqForm extends Record<ScalarKey, string> {
  directors: DirectorRow[];
  shareholders: ShareholderRow[];
}

type ListKey = "directors" | "shareholders";

/* stable row ids — new rows mount, existing rows never remount
   (the typing fix carries over to the dynamic party lists) */
let _uid = 0;
const uid = () => `q${++_uid}`;

const emptyDirector = (): DirectorRow => ({ id: uid(), name: "", role: "" });
const emptyShareholder = (sn: string): ShareholderRow => ({ id: uid(), sn, name: "", kitta: "" });

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कम्पनी तथा खारेजी विवरण", en: "Company & Liquidation", icon: "building" },
  { ne: "संचालकहरुको उपस्थिति", en: "Directors' Attendance", icon: "users" },
  { ne: "शेयरधनी, लिक्विडेटर र लेखापरीक्षक", en: "Shareholders, Liquidator & Auditor", icon: "user-check" },
  { ne: "शोधक्षमता, प्रतिवेदन र कर कार्यालय", en: "Solvency, Report & IRO", icon: "wallet" },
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
   Txt / RowTxt / Section / Paper, the eight preview papers,
   the StepperBar and the review widgets all live at module scope
   (one stable identity for the whole session); the inputs read
   the live form binding through LqCtx and the preview papers read
   an LqView snapshot, so keystrokes only re-render — they never
   remount, and the caret never jumps or vanishes. */
const LqCtx = createContext<{
  data: LqForm;
  set: (patch: Partial<LqForm>) => void;
  setRows: (key: ListKey, rows: LqForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(LqCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`lq-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<LqForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (liquidation reason) ──────────────── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(LqCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`lq-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<LqForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── bound dynamic-row input (directors / shareholders) —
       keyed by stable row id ─────────────────────────────────── */
function RowTxt({ list, rowId, field, ph, className }: {
  list: ListKey; rowId: string; field: string; ph?: string; className?: string;
}) {
  const { data, setRows, issueFor } = useContext(LqCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`lq-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as LqForm[ListKey])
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

interface LqView { v: LqViewData; }
interface LqViewData extends Record<ScalarKey, string> {
  directors: DirectorRow[];
  shareholders: ShareholderRow[];
}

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

/* ── the CAMIS 4-line letterhead (name / ministry / address /
       reg-PAN-contact) with the template's double rule ────────── */
function Letterhead({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 15 }}>{orDots(d.company_name)}</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 9.5 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 10 }}>{`ठेगानाः ${orDots(d.registered_address)}`}</p>
      <p className="mt-0.5" style={{ fontSize: 9 }}>
        {`कम्पनी दर्ता नं. ${orDots(d.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)} | सम्पर्कः ${orDots(d.contact_no)}`}
      </p>
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
    </div>
  );
}

/* ── centered heading (bold + underlined) + optional sub-line ── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── justified body paragraph (preview) ──────────────────────── */
const Body = ({ children, mt = true }: { children: React.ReactNode; mt?: boolean }) => (
  <p className={cn("text-justify", mt && "mt-2")} style={{ fontSize: 10, lineHeight: 1.65 }}>{children}</p>
);

/* ── the संचालकहरुको उपस्थिति table — संचालकको नाम and
       संचालकको पद ONLY, exactly as the CAMIS template prints it ── */
function DirectorsAttendanceTable({ v }: { v: LqView }) {
  return (
    <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <tbody>
        <tr>
          <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको नाम</td>
          <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको पद</td>
        </tr>
        {v.v.directors.map((dr) => (
          <tr key={dr.id}>
            <td className="border border-black px-1.5 py-[3px]">{orDots(dr.name)}</td>
            <td className="border border-black px-1.5 py-[3px]">{orDots(dr.role)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ═══ preview १ — संचालक समितिको बैठक आह्वान ══════════════════ */
function BoardCallPaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.notice_dispatch_no)}  |  मितिः ${orDots(d.notice_date)}`}
      </p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>संचालक समितिको बैठक आह्वान सम्बन्धी सूचना</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् संचालकज्यूहरु,</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{`${orDots(d.company_name)}, ${orDots(d.registered_address)} ।`}</p>
      <Body>
        {`कम्पनी ऐन, २०६३ को परिच्छेद १० (दफा १२६–१३५) वा दफा १३६ बमोजिम यस कम्पनीको खारेजी / दर्ता खारेजी (Liquidation / De-registration), शोधक्षमताको घोषणापत्र (Declaration of Solvency), लिक्विडेटर र लेखापरीक्षक नियुक्ति तथा विशेष साधारण सभा आह्वान गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>बैठक बस्ने विवरणः</p>
      <p style={{ fontSize: 10 }}>{`• बैठक मितिः ${orDots(d.board_meeting_date)}`}</p>
      <p style={{ fontSize: 10 }}>{`• समयः ${orDots(d.board_meeting_time)}`}</p>
      <p style={{ fontSize: 10 }}>{`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(d.registered_address)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>छलफलका विषयहरु (Agenda):</p>
      <p style={{ fontSize: 10 }}>१. कम्पनी स्वेच्छिक खारेजी (Voluntary Liquidation) वा दफा १३६ बमोजिम दर्ता खारेजी (De-registration) प्रक्रिया अगाडि बढाउने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>२. कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम शोधक्षमताको घोषणापत्र (Declaration of Solvency) स्वीकृत गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>३. कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न विशेष साधारण सभा (EGM) आह्वान गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>४. लिक्विडेटर नियुक्ति, कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा CAMIS प्रणालीमा निवेदन पेश गर्ने अख्तियारी सम्बन्धमा ।</p>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "बैठक आह्वान गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview २ — संचालक समितिको बैठकको निर्णय (माइन्युट) ══════
   संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद — exactly as the CAMIS template prints it. */
function BoardMinutePaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="संचालक समितिको बैठकको निर्णय (माइन्युट)" sub="(कम्पनी खारेजी / दर्ता खारेजी प्रक्रिया तथा विशेष साधारण सभा आह्वान सम्बन्धी)" />
      <Body>
        {`आज मिति ${orDots(d.board_meeting_date)} गते समय ${orDots(d.board_meeting_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संचालकहरुको उपस्थितिः</p>
      <DirectorsAttendanceTable v={v} />
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <Body>
        {`प्रस्ताव नं. १ (कम्पनी खारेजी गर्ने सम्बन्धी): यस ${orDots(d.company_name)} को ${orDots(d.liquidation_reason)} भएकोले कम्पनी ऐन, २०६३ को ${orDots(d.applicable_section)} बमोजिम कम्पनीलाई खारेजी / दर्ता खारेजी (Liquidation / De-registration) मा लैजाने निर्णय पारित गरियो ।`}
      </Body>
      <Body>
        प्रस्ताव नं. २ (शोधक्षमताको घोषणापत्र स्वीकृति): कम्पनीले तिर्नुपर्ने कुनै ऋण, साहुको दाबी वा सरकारी बक्यौता नरहेको वा भएमा तिर्न सक्ने क्षमता रहेको व्यहोरा प्रमाणित गर्दै कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुको शोधक्षमताको घोषणापत्र (Declaration of Solvency) स्वीकृत गरियो ।
      </Body>
      <Body>
        {`प्रस्ताव नं. ३ (विशेष साधारण सभा आह्वान तथा अख्तियारी): कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न मिति ${orDots(d.egm_date)} गते विशेष साधारण सभा बोलाउने तथा आन्तरिक राजस्व कार्यालयबाट खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र लिन र कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा आवश्यक निवेदन एवं कागजात पेश गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.board_meeting_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ३ — लिक्विडेटर नियुक्ति माइन्युट (दफा १२८) ═══════ */
function LiquidatorMinutePaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति माइन्युट)" sub="(कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम लिक्विडेटर नियुक्ति तथा काम, कर्तव्य र अधिकार तोक्ने सम्बन्धी)" />
      <Body>
        {`आज मिति ${orDots(d.liquidator_appt_date)} गते समय ${orDots(d.liquidator_appt_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) कार्य सम्पन्न गर्न लिक्विडेटर (Liquidator) नियुक्ति गर्ने विषयमा छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संचालकहरुको उपस्थितिः</p>
      <DirectorsAttendanceTable v={v} />
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>लिक्विडेटर नियुक्ति सम्बन्धी निर्णयहरुः</p>
      <Body>
        {`प्रस्ताव नं. १ (लिक्विडेटर नियुक्ति): यस ${orDots(d.company_name)} को खारेजी / दर्ता खारेजी प्रक्रिया व्यवस्थित रुपमा सम्पन्न गर्न कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम लिक्विडेटर (Liquidator) पदमा श्री ${orDots(d.liquidator_name)} (ठेगानाः ${orDots(d.liquidator_address)}, इजाजत/ना.प्र.नं.ः ${orDots(d.liquidator_id)}) लाई मिति ${orDots(d.liquidator_appt_date)} देखि लागू हुने गरी नियुक्त गर्ने निर्णय पारित गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. २ (पारिश्रमिक तथा अवधि): नियुक्त लिक्विडेटर श्री ${orDots(d.liquidator_name)} को पारिश्रमिक तथा खारेजी व्यवस्थापन खर्च रू. ${orDots(d.liquidator_fee)}/– तोक्ने र खारेजी कार्य सम्पन्न नहुँदासम्मको अवधि कायम रहने निर्णय गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. ३ (काम, कर्तव्य, अधिकार तथा CAMIS अख्तियारी): कम्पनीको चल–अचल सम्पत्ति तथा हिसाबकिताब बुझिलिने, सार्वजनिक सूचना प्रकाशित गर्ने, साहु/कर्मचारी तथा कर कार्यालयसँग हिसाब फर्स्यौट गर्ने, अन्तिम खारेजी प्रतिवेदन तयार गर्ने तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा आवश्यक कागजात पेश गर्ने सम्पूर्ण अख्तियारी लिक्विडेटर श्री ${orDots(d.liquidator_name)} लाई प्रदान गर्ने निर्णय गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.liquidator_appt_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ४ — विशेष साधारण सभाको निर्णय (माइन्युट) ════════ */
function EgmMinutePaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="विशेष साधारण सभाको निर्णय (माइन्युट)" sub="(कम्पनी ऐन, २०६३ को दफा १२६ / दफा १३६ बमोजिम कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव)" />
      <Body>
        {`आज मिति ${orDots(d.egm_date)} गते समय ${orDots(d.egm_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा कम्पनीका सम्पूर्ण शेयरधनीहरुको उपस्थितिमा देहाय बमोजिमका विशेष प्रस्तावहरु सर्वसम्मत रुपमा पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>उपस्थित शेयरधनीहरुको विवरणः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[10%] border border-black px-1.5 py-[3px] text-center font-bold">क्र.सं.</td>
            <td className="w-[44%] border border-black px-1.5 py-[3px] text-center font-bold">शेयरधनीको नाम</td>
            <td className="w-[24%] border border-black px-1.5 py-[3px] text-center font-bold">शेयर संख्या (कित्ता)</td>
            <td className="w-[22%] border border-black px-1.5 py-[3px] text-center font-bold">दस्तखत</td>
          </tr>
          {d.shareholders.map((sh) => (
            <tr key={sh.id}>
              <td className="border border-black px-1.5 py-[3px] text-center">{orDots(sh.sn)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(sh.name)}</td>
              <td className="border border-black px-1.5 py-[3px] text-center">{orDots(sh.kitta)}</td>
              <td className="border border-black px-1.5 py-[3px]"></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>पारित विशेष प्रस्तावहरुः</p>
      <Body>
        {`विशेष प्रस्ताव नं. १ (कम्पनी खारेजी / दर्ता खारेजी गर्ने): यस ${orDots(d.company_name)} ले ${orDots(d.liquidation_reason)} भएकोले आजैका मिति ${orDots(d.egm_date)} देखि लागू हुने गरी कम्पनी ऐन, २०६३ को ${orDots(d.applicable_section)} बमोजिम कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्ने विशेष प्रस्ताव सर्वसम्मत पारित गरियो ।`}
      </Body>
      <Body>
        {`विशेष प्रस्ताव नं. २ (लिक्विडेटर तथा लेखापरीक्षक नियुक्ति अनुमोदन): कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम कम्पनी खारेजी कार्य सम्पन्न गर्न लिक्विडेटर (Liquidator) पदमा श्री ${orDots(d.liquidator_name)} (ठेगानाः ${orDots(d.liquidator_address)}, इजाजत/ना.प्र.नं.ः ${orDots(d.liquidator_id)}) लाई पारिश्रमिक रू. ${orDots(d.liquidator_fee)}/– तोकी नियुक्त गर्ने तथा खारेजी अवधिभरको लेखापरीक्षण गर्न लेखापरीक्षक श्री ${orDots(d.auditor_name)} (ICAN नं. ${orDots(d.auditor_ican)}) लाई नियुक्त गर्ने निर्णय पारित गरियो ।`}
      </Body>
      <Body>
        {`विशेष प्रस्ताव नं. ३ (अख्तियारी प्रदान): उपर्युक्त निर्णयहरु अनुसार आन्तरिक राजस्व कार्यालयबाट स्थायी लेखा नं. (PAN) खारेजी एवं कर चुक्ता प्रमाणपत्र लिन तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा निवेदन, शोधक्षमताको घोषणापत्र, प्रतिवेदन र आवश्यक कागजातहरु पेश गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} एवं लिक्विडेटर श्री ${orDots(d.liquidator_name)} लाई संयुक्त वा छुट्टाछुट्टै अख्तियारी प्रदान गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.egm_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ५ — शोधक्षमताको घोषणापत्र (दफा १२७) ════════════ */
function SolvencyPaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="शोधक्षमताको घोषणापत्र (Declaration of Solvency)" sub="(कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुले गरेको लिखित घोषणा)" />
      <Body>
        {`हामी तपसिलमा दस्तखत गर्ने ${orDots(d.company_name)} (कम्पनी दर्ता नं. ${orDots(d.reg_number)}, PAN नं. ${orDots(d.pan_number)}, रजिष्टर्ड कार्यालयः ${orDots(d.registered_address)}) का संचालकहरुले कम्पनीको सम्पूर्ण हिसाबकिताब, सम्पत्ति तथा दायित्वको यथार्थ जाँचबुझ गरी कम्पनी ऐन, २०६३ को दफा १२७ को उपदफा (१) बमोजिम देहाय बमोजिमको लिखित घोषणा गर्दछौंः`}
      </Body>
      <Body>
        {`१. यस कम्पनीको मिति ${orDots(d.solvency_as_of_date)} सम्मको वासलात तथा वित्तीय विवरण अनुसार कुल सम्पत्ति रू. ${orDots(d.total_assets)}/– र कुल दायित्व रू. ${orDots(d.total_liabilities)}/– रहेको छ ।`}
      </Body>
      <Body>
        {`२. यस कम्पनी उपर कुनै बैंक, वित्तीय संस्था, साहु–महाजन, कर्मचारी वा नेपाल सरकारको कर/राजस्व लगायत कुनै किसिमको तिर्नुपर्ने ऋण तथा दायित्व ${orDots(d.debt_status_text)} ।`}
      </Body>
      <Body>
        ३. यदि कम्पनी उपर कुनै दायित्व वा दाबी प्रमाणित भएमा कम्पनी खारेजीको प्रस्ताव पारित भएको मितिले एक (१) वर्षभित्र कम्पनीको सम्पत्तिबाट वा आवश्यक परेमा हामी संचालकहरुले व्यक्तिगत रुपमा समेत शतप्रतिशत चुक्ता गर्न पूर्ण रुपमा सक्षम छौं ।
      </Body>
      <Body>
        ४. माथि उल्लिखित व्यहोरा ठीक साँचो छ; झुटो ठहरे कम्पनी ऐन, २०६३ तथा प्रचलित नेपाल कानून बमोजिम सहुँला बुझाउँला भनी राजीखुशीसाथ सहीछाप गरी यो शोधक्षमताको घोषणापत्र पेश गरेका छौं ।
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>घोषणा गर्ने संचालकहरुको विवरण तथा सहीछापः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[10%] border border-black px-1.5 py-[3px] text-center font-bold">क्र.सं.</td>
            <td className="w-[34%] border border-black px-1.5 py-[3px] text-center font-bold">संचालकको नाम</td>
            <td className="w-[28%] border border-black px-1.5 py-[3px] text-center font-bold">संचालकको पद</td>
            <td className="w-[28%] border border-black px-1.5 py-[3px] text-center font-bold">दस्तखत / औंठा छाप</td>
          </tr>
          {d.directors.map((dr, i) => (
            <tr key={dr.id}>
              <td className="border border-black px-1.5 py-[3px] text-center">{`${i + 1}.`}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.name)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.role)}</td>
              <td className="border border-black px-1.5 py-[3px]"></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-center font-bold" style={{ fontSize: 10 }}>
        {`घोषणा मितिः ${orDots(d.solvency_date)}  |  स्थानः ${orDots(d.contract_place)}`}
      </p>
    </div>
  );
}

/* ═══ preview ६ — लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन ═════════ */
function FinalReportPaper({ v }: { v: LqView }) {
  const d = v.v;
  const rows: [string, string][] = [
    ["१. सार्वजनिक सूचना प्रकाशन विवरण", `मिति ${orDots(d.public_notice_date)} को राष्ट्रिय दैनिक '${orDots(d.newspaper_name)}' पत्रिकामा सूचना प्रकाशित गरिएको; कुनै दाबी/विरोध नपरेको ।`],
    ["२. सम्पत्ति असुली तथा नगद मौज्दात", `कम्पनीको नाममा रहेको चल/अचल सम्पत्ति रू. ${orDots(d.realized_assets)}/– असुल/फर्स्यौट गरिएको ।`],
    ["३. साहु तथा सरकारी दायित्व भुक्तानी", `कर्मचारी, साहु तथा कर दायित्व रू. ${orDots(d.settled_liabilities)}/– पूर्ण रुपमा फर्स्यौट गरिएको ।`],
    ["४. आन्तरिक राजस्व कार्यालय (PAN) स्थिति", `कर कार्यालय ${orDots(d.iro_office_name)} बाट मिति ${orDots(d.tax_clearance_date)} मा कर चुक्ता / PAN खारेजी प्रमाणपत्र प्राप्त भएको ।`],
    ["५. खारेजी खर्च तथा पारिश्रमिक", `लिक्विडेटर तथा लेखापरीक्षण खर्च रू. ${orDots(d.liquidation_expenses)}/– कट्टा गरिएको ।`],
    ["६. शेयरधनीलाई फिर्ता बाँकी रकम", `बाँकी खुद रकम रू. ${orDots(d.surplus_distributed)}/– शेयरधनीहरुलाई दामासाहीले फिर्ता वितरण गरिएको ।`],
  ];
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (Liquidator's Final Report)" sub="(कम्पनी ऐन, २०६३ को दफा १३३ तथा दफा १३४ बमोजिम तयार गरिएको)" />
      <Body>
        {`यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}, PAN नं. ${orDots(d.pan_number)}) को मिति ${orDots(d.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार नियुक्त लिक्विडेटर म ${orDots(d.liquidator_name)} ले कम्पनी ऐन, २०६३ को परिच्छेद १० बमोजिम कम्पनीको खारेजी कार्य सम्पन्न गरी देहाय बमोजिमको अन्तिम प्रतिवेदन पेश गरेको छुः`}
      </Body>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          {rows.map(([label, text]) => (
            <tr key={label}>
              <td className="w-[34%] border border-black px-1.5 py-[4px] font-bold" style={{ background: "#F1F5F9" }}>{label}</td>
              <td className="w-[66%] border border-black px-1.5 py-[4px] text-justify">{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Body>
        उपर्युक्त बमोजिम कम्पनीको सम्पूर्ण कारोबार, सम्पत्ति, दायित्व तथा कर हिसाब फर्स्यौट भइसकेको र कम्पनीको नाममा कुनै चल–अचल सम्पत्ति वा दायित्व बाँकी नरहेकोले कम्पनी ऐन, २०६३ को दफा १३५ बमोजिम कम्पनीको दर्ता किताबबाट नाम कट्टा गरी कम्पनी खारेज गरिदिनुहुन प्रमाणित गर्दछु ।
      </Body>
      <SignPair
        left={{
          head: "कम्पनीको तर्फबाट प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, "(छाप)"],
        }}
        right={{
          head: "प्रतिवेदन पेश गर्ने लिक्विडेटर,",
          lines: [`नामः ${orDots(d.liquidator_name)}`, `ठेगानाः ${orDots(d.liquidator_address)}`, `मितिः ${orDots(d.final_report_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ७ — CAMIS मा पेश गर्ने निवेदन पत्र ═══════════════ */
function CamisApplicationPaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.camis_dispatch_no)}  |  मितिः ${orDots(d.camis_app_date)}`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् रजिष्ट्रारज्यू,</p>
      <p style={{ fontSize: 10.5 }}>कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),</p>
      <p style={{ fontSize: 10.5 }}>त्रिपुरेश्वर, काठमाडौं ।</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>
        विषयः कम्पनी खारेजी / दर्ता खारेजी (Company Liquidation / De-registration) गरी दर्ता किताबबाट नाम कट्टा गरिपाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा मिति ${orDots(d.company_reg_date)} मा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} (ठेगानाः ${orDots(d.registered_address)}) को ${orDots(d.liquidation_reason)} भएकोले मिति ${orDots(d.egm_date)} को विशेष साधारण सभाको निर्णय तथा कम्पनी ऐन, २०६३ को ${orDots(d.applicable_section)} बमोजिम कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्नुपर्ने भएको छ ।`}
      </Body>
      <Body>
        {`कम्पनीको सम्पूर्ण हिसाबकिताब फर्स्यौट भई आन्तरिक राजस्व कार्यालय ${orDots(d.iro_office_name)} बाट मिति ${orDots(d.tax_clearance_date)} मा खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र समेत प्राप्त भइसकेकोले आवश्यक सम्पूर्ण कागजातहरु यसै निवेदन साथ CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको छ । नियमानुसार लाग्ने खारेजी दस्तुर बुझाउन तयार रहेकोले कम्पनीको दर्ता खारेज गरी दर्ता किताबबाट नाम कट्टा गरिदिनुहुन सादर अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. संचालक समितिको बैठक आह्वान, कम्पनी खारेजी तथा लिक्विडेटर नियुक्ति सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. कम्पनी खारेजी सम्बन्धी विशेष साधारण सभाको निर्णय (माइन्युट) – १ थान ।</p>
      <p style={{ fontSize: 10 }}>३. कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुको शोधक्षमताको घोषणापत्र – १ थान ।</p>
      <p style={{ fontSize: 10 }}>४. लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन तथा अन्तिम लेखापरीक्षण प्रतिवेदन (वासलात/नाफा नोक्सान) – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>५. आन्तरिक राजस्व कार्यालयबाट जारी कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा पत्रिका सूचना – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>६. निवेदक/संचालक तथा लिक्विडेटरको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निवेदक / अधिकृत हस्ताक्षरकर्ता,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name), `सम्पर्क नं.ः ${orDots(d.contact_no)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ८ — आन्तरिक राजस्व कार्यालय निवेदन ═══════════════ */
function IroApplicationPaper({ v }: { v: LqView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.iro_dispatch_no)}  |  मितिः ${orDots(d.iro_app_date)}`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् प्रमुख कर अधिकृतज्यू,</p>
      <p style={{ fontSize: 10.5 }}>{`${orDots(d.iro_office_name)},`}</p>
      <p style={{ fontSize: 10.5 }}>{`${orDots(d.iro_office_address)} ।`}</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>
        विषयः कम्पनी खारेजी (Liquidation) प्रयोजनको लागि कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा स्थायी लेखा नं. (PAN) खारेज गरिपाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(d.company_name)} (कम्पनी दर्ता नं. ${orDots(d.reg_number)}, स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)}, ठेगानाः ${orDots(d.registered_address)}) को मिति ${orDots(d.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्ने निर्णय भएको छ । कम्पनीको सुरु दर्ता मिति ${orDots(d.company_reg_date)} देखि खारेजी मिति ${orDots(d.egm_date)} सम्मको सम्पूर्ण आय विवरण (Income Tax Return), मूल्य अभिवृद्धि कर (VAT) तथा अग्रिम कर कट्टी (TDS) विवरण दाखिला गरी तिर्नुपर्ने सम्पूर्ण कर राजस्व चुक्ता गरिसकिएकोले कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्नको लागि खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) प्रदान गरी स्थायी लेखा नं. (PAN) खारेज गरिदिनुहुन सादर निवेदन गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. कम्पनी खारेजी सम्बन्धी संचालक समिति, लिक्विडेटर नियुक्ति तथा विशेष साधारण सभाको माइन्युट – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. खारेजी मितिसम्मको लेखापरीक्षण प्रतिवेदन (Final Audit Report) तथा कर दाखिला भौचर – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>३. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा सक्कल PAN प्रमाणपत्र – १/१ थान ।</p>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निवेदक,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name)],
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
                    /* a pill never shrinks below circle + label — the nowrap
                       label would otherwise paint outside its background */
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
                      /* mobile: label only on the active chip — keeps the row compact;
                         sm and up every chip keeps its full label like before */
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
export default function LiquidationDeregistration({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<LqForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    company_reg_date: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: "२०८२/०८३",
    contract_place: "",
    applicable_section: "",
    liquidation_reason: "",
    notice_dispatch_no: "",
    notice_date: formatBsFull(todayBs()),
    board_meeting_date: formatBsFull(todayBs()),
    board_meeting_time: "बिहान ११:०० बजे",
    liquidator_appt_date: formatBsFull(todayBs()),
    liquidator_appt_time: "बिहान ११:०० बजे",
    egm_date: formatBsFull(todayBs()),
    egm_time: "बिहान १२:०० बजे",
    camis_dispatch_no: "",
    camis_app_date: formatBsFull(todayBs()),
    chairperson_name: "",
    chairperson_role: "अध्यक्ष",
    liquidator_name: "",
    liquidator_address: "",
    liquidator_id: "",
    liquidator_fee: "",
    auditor_name: "",
    auditor_ican: "",
    solvency_as_of_date: "",
    total_assets: "",
    total_liabilities: "",
    debt_status_text: "नरहेको छ",
    solvency_date: formatBsFull(todayBs()),
    public_notice_date: "",
    newspaper_name: "",
    realized_assets: "",
    settled_liabilities: "",
    liquidation_expenses: "",
    surplus_distributed: "",
    final_report_date: formatBsFull(todayBs()),
    iro_office_name: "",
    iro_office_address: "",
    iro_dispatch_no: "",
    iro_app_date: formatBsFull(todayBs()),
    tax_clearance_date: "",
    directors: [emptyDirector()],
    shareholders: [emptyShareholder("१")],
  }));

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

  /* ── live preview zoom & screen-fit state ─────────────────── */
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<"custom" | "width" | "screen">("custom");
  const paneRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<LqForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: LqForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators ─────────────────────────────────── */
  const addDirector = () => setRows("directors", [...data.directors, emptyDirector()]);
  const addShareholder = () =>
    setRows("shareholders", [...data.shareholders, emptyShareholder(devDigit(data.shareholders.length + 1))]);

  /* ── validation (per-step + full) ─────────────────────────── */
  const stepIssues = useMemo<{ key: string; msg: string }[]>(() => {
    const list: { key: string; msg: string }[] = [];
    /* चरण १ — company & filing */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्ष / हस्ताक्षरकर्ताको नाम आवश्यक छ", "Chairperson / signatory name is required") });
    /* चरण २ — directors */
    if (!data.directors.some((d) => d.name.trim()))
      list.push({ key: `directors:${data.directors[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक संचालकको नाम आवश्यक छ", "At least one director name is required") });
    /* चरण ३ — shareholders & liquidator */
    if (!data.shareholders.some((s) => s.name.trim()))
      list.push({ key: `shareholders:${data.shareholders[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक शेयरधनीको नाम आवश्यक छ", "At least one shareholder name is required") });
    if (!data.liquidator_name.trim())
      list.push({ key: "liquidator_name", msg: p("लिक्विडेटरको नाम आवश्यक छ", "Liquidator name is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key.startsWith("directors:")) return 2;
    if (key.startsWith("shareholders:")) return 3;
    if (key === "liquidator_name" || key.startsWith("liquidator_") || key.startsWith("auditor_")) return 3;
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
    document.getElementById(`lq-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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
        "company_name", "registered_address", "reg_number", "company_reg_date",
        "pan_number", "contact_no", "fiscal_year", "contract_place",
        "applicable_section", "liquidation_reason",
        "notice_dispatch_no", "notice_date",
        "board_meeting_date", "board_meeting_time",
        "liquidator_appt_date", "liquidator_appt_time",
        "egm_date", "egm_time",
        "camis_dispatch_no", "camis_app_date",
        "chairperson_name", "chairperson_role",
        "liquidator_name", "liquidator_address", "liquidator_id", "liquidator_fee",
        "auditor_name", "auditor_ican",
        "solvency_as_of_date", "total_assets", "total_liabilities", "debt_status_text",
        "solvency_date", "public_notice_date", "newspaper_name",
        "realized_assets", "settled_liabilities", "liquidation_expenses",
        "surplus_distributed", "final_report_date",
        "iro_office_name", "iro_office_address", "iro_dispatch_no",
        "iro_app_date", "tax_clearance_date",
      ];
      const payload: Record<string, unknown> = {};
      for (const k of scalarKeys) payload[k] = data[k];
      payload.directors = data.directors.map(({ id: _id, ...r }) => r);
      payload.shareholders = data.shareholders.map(({ id: _id, ...r }) => r);

      const res = await fetch(apiUrl("/liquidation-deregistration/generate"), {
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
          openServicePaywall({ slug: "liquidation", amount: j402.error.details.amount_npr ?? 0, title: "Liquidation / Deregistration", titleNe: "परिसमापन / खारेजी" });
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
      const name = m ? decodeURIComponent(m[1]) : "Liquidation_Deregistration_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("खारेजी प्याक तयार भयो — डाउनलोड सुरु भयो", "Liquidation pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: LqView = {
    v: {
      ...data,
    },
  };
  const paperCount = 8;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the documents this service prints (step १ overview + labels) */
  const packDocs: [string, string][] = [
    [p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), p("पत्र संख्या / चलानी + मिति, समय, स्थान + एजेन्डा १–४", "Letter ref / dispatch + date, time, venue + agenda 1–4")],
    [p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), p("संचालकहरुको उपस्थिति (नाम + पद) तालिका + प्रस्ताव १–३", "Directors' attendance (name + position) table + proposals 1–3")],
    [p("लिक्विडेटर नियुक्ति माइन्युट", "Liquidator appointment minute"), p("दफा १२८ बमोजिम — नियुक्ति, पारिश्रमिक र अधिकार", "Per §128 — appointment, fee and powers")],
    [p("विशेष साधारण सभाको निर्णय (माइन्युट)", "EGM minute"), p("उपस्थित शेयरधनी तालिका (क्र.सं. / नाम / कित्ता) + प्रस्ताव १–३", "EGM shareholder table (sn / name / kitta) + proposals 1–3")],
    [p("शोधक्षमताको घोषणापत्र (दफा १२७)", "Declaration of Solvency (§127)"), p("सम्पत्ति–दायित्व घोषणा + संचालक सहीछाप तालिका", "Assets–liabilities declaration + directors' signature table")],
    [p("लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४)", "Liquidator's final report (§133/134)"), p("६-लाइन प्रतिवेदन तालिका + दफा १३५ नाम कट्टा अनुरोध", "6-row report table + §135 strike-off request")],
    [p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), p("दर्ता खारेजी निवेदन + संलग्न सूची १–६", "Strike-off application + attachments 1–6")],
    [p("आन्तरिक राजस्व कार्यालय निवेदन (PAN खारेजी / कर चुक्ता)", "IRO application (PAN cancellation / tax clearance)"), p("कर चुक्ता प्रमाणपत्र तथा PAN खारेज निवेदन + संलग्न १–३", "Tax clearance & PAN cancellation application + attachments 1–3")],
  ];

  /* the eight preview pages — one per CAMIS document */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), el: <BoardCallPaper v={view} /> },
    { label: p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), el: <BoardMinutePaper v={view} /> },
    { label: p("लिक्विडेटर नियुक्ति माइन्युट", "Liquidator appointment minute"), el: <LiquidatorMinutePaper v={view} /> },
    { label: p("विशेष साधारण सभाको निर्णय (माइन्युट)", "EGM minute"), el: <EgmMinutePaper v={view} /> },
    { label: p("शोधक्षमताको घोषणापत्र (दफा १२७)", "Declaration of Solvency (§127)"), el: <SolvencyPaper v={view} /> },
    { label: p("लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन", "Liquidator's final report"), el: <FinalReportPaper v={view} /> },
    { label: p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), el: <CamisApplicationPaper v={view} /> },
    { label: p("आन्तरिक राजस्व कार्यालय निवेदन", "IRO application"), el: <IroApplicationPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <LqCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes lqStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.lq-step-anim{animation:lqStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.lq-step-anim{animation:none}}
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
            {p("कम्पनी खारेजी / दर्ता खारेजी प्याक", "Liquidation / De-registration Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("खारेजी प्याक", "Liquidation pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("९ मिनेट", "9 min")}</span>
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
          <div key={step} className="lq-step-anim space-y-4">

            {/* ═══ चरण १ — कम्पनी तथा खारेजी विवरण ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("यो प्याकमा के-के हुन्छ?", "What's inside this pack?")}
                  sub={p("कम्पनी ऐन, २०६३ को परिच्छेद १० (दफा १२६–१३५) वा दफा १३६ बमोजिमको पूरा खारेजी प्याक ।", "The complete Companies Act 2063 §126–135 / §136 liquidation suite.")}>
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

                <Section icon="building" title={p("कम्पनी तथा दर्ता विवरण", "Company & Registration Details")}
                  sub={p("हरेक पृष्ठको लेटरहेड यहीँबाट छापिन्छ ।", "Feeds the letterhead printed on every page of the pack.")}>
                  <div className="mb-3">
                    <CompanyVaultPicker
                      value={vaultCompanyId}
                      onChange={setVaultCompanyId}
                      onFill={(v) => setData((d) => mergeVaultValues(d, v, lastVaultAuto.current))}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कम्पनीको नाम", "Company name")} required>
                      <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
                    </Field>
                    <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")}>
                      <Txt k="registered_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                    </Field>
                    <Field label={p("कम्पनी दर्ता नं.", "Registration no.")} required>
                      <Txt k="reg_number" ph="२५४५६७/०७८/०७९" />
                    </Field>
                    <Field label={p("कम्पनी दर्ता मिति", "Company registration date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="company_reg_date" ph="२०७८ साल असार १५" />
                    </Field>
                    <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                      <Txt k="pan_number" ph="६०१२३४५६७" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Contact no.")}>
                      <Txt k="contact_no" ph="०१-४४६६७७ / ९८४१२३४५६७" />
                    </Field>
                    <Field label={p("आर्थिक वर्ष (पत्र संख्या)", "Fiscal year (letter ref.)")}>
                      <Txt k="fiscal_year" ph="२०८२/०८३" />
                    </Field>
                  </div>
                </Section>

                <Section icon="shield-x" title={p("खारेजी तथा बैठक / सभा विवरण", "Liquidation, Board & EGM Details")}
                  sub={p("बैठक आह्वान, माइन्युट, लिक्विडेटर नियुक्ति र EGM मा छापिन्छ ।", "Prints in the meeting call, minutes, liquidator appointment and the EGM.")}>
                  <Field label={p("लागू हुने दफा / परिच्छेद", "Applicable section")}
                    hint={p("जस्तैः परिच्छेद १० को दफा १२६ (स्वेच्छिक खारेजी) वा दफा १३६ (दर्ता खारेजी) ।", "e.g. §126 (voluntary liquidation) or §136 (de-registration).")}>
                    <Txt k="applicable_section" ph="दफा १२६" />
                  </Field>
                  <Field label={p("खारेजी गर्नुपर्ने कारण", "Liquidation reason")}>
                    <Area k="liquidation_reason" ph="व्यवसाय सञ्चालन गर्न नसक्ने आर्थिक अवस्था र संचालकहरुको सहमति भएकोले" rows={2} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सूचना चलानी नं.", "Notice dispatch no.")}>
                      <Txt k="notice_dispatch_no" ph="११२३" />
                    </Field>
                    <Field label={p("सूचना मिति", "Notice date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="notice_date" ph="२०८२ साल मंसिर १०" />
                    </Field>
                    <Field label={p("बैठक मिति", "Board meeting date")}>
                      <Txt k="board_meeting_date" ph="२०८२ साल मंसिर १५" />
                    </Field>
                    <Field label={p("बैठक समय", "Board meeting time")}>
                      <Txt k="board_meeting_time" ph="बिहान ११:०० बजे" />
                    </Field>
                    <Field label={p("लिक्विडेटर नियुक्ति बैठक मिति", "Liquidator appointment meeting date")}>
                      <Txt k="liquidator_appt_date" ph="२०८२ साल मंसिर १८" />
                    </Field>
                    <Field label={p("लिक्विडेटर नियुक्ति बैठक समय", "Liquidator appointment meeting time")}>
                      <Txt k="liquidator_appt_time" ph="बिहान ११:०० बजे" />
                    </Field>
                    <Field label={p("विशेष साधारण सभा (EGM) मिति", "EGM date")}>
                      <Txt k="egm_date" ph="२०८२ साल पुस ५" />
                    </Field>
                    <Field label={p("विशेष साधारण सभा (EGM) समय", "EGM time")}>
                      <Txt k="egm_time" ph="बिहान १२:०० बजे" />
                    </Field>
                  </div>
                </Section>

                <Section icon="file-badge" title={p("अध्यक्ष तथा फाइलिङ विवरण", "Chairperson & Filing Details")}
                  sub={p("सबै माइन्युट र निवेदनको हस्ताक्षर ब्लक तथा घोषणापत्रको स्थान ।", "The signature blocks on every minute/application and the declaration place.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको नाम", "Chairperson / signatory name")} required>
                      <Txt k="chairperson_name" ph="नेहा शर्मा" />
                    </Field>
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको पद", "Chairperson / signatory role")}>
                      <Txt k="chairperson_role" ph="अध्यक्ष" />
                    </Field>
                    <Field label={p("स्थान (घोषणापत्र)", "Place (declaration)")}
                      hint={p("शोधक्षमताको घोषणापत्रमा छापिन्छ ।", "Prints on the Declaration of Solvency.")}>
                      <Txt k="contract_place" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("CAMIS चलानी नं.", "CAMIS dispatch no.")}>
                      <Txt k="camis_dispatch_no" ph="११४५" />
                    </Field>
                    <Field label={p("CAMIS निवेदन मिति", "CAMIS application date")}>
                      <Txt k="camis_app_date" ph="२०८२ साल पुस ७" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — संचालकहरुको उपस्थिति ═══ */}
            {step === 2 && (
              <Section icon="users" title={p("संचालकहरुको विवरण / उपस्थिति", "Board of Directors Details & Attendance")}
                sub={p("बोर्ड माइन्युटको उपस्थिति तालिकामा संचालकको नाम र पद मात्र छापिन्छ; शोधक्षमताको घोषणापत्रको सहीछाप तालिकामा पनि यही सूची जान्छ ।", "The board minutes' attendance table prints ONLY each director's name and position; the same list feeds the Declaration of Solvency signature table.")}>
                <div className="space-y-3">
                  {data.directors.map((dr, i) => (
                    <RowCard key={dr.id} no={i + 1} title={p(`संचालक ${devDigit(i + 1)}`, `Director ${i + 1}`)}
                      onRemove={() => setRows("directors", data.directors.filter((r) => r.id !== dr.id))}
                      canRemove={data.directors.length > 1}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("संचालकको नाम", "Director name")} required>
                          <RowTxt list="directors" rowId={dr.id} field="name" ph="राम बहादुर थापा" />
                        </Field>
                        <Field label={p("संचालकको पद", "Director position")}>
                          <RowTxt list="directors" rowId={dr.id} field="role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
                        </Field>
                      </div>
                    </RowCard>
                  ))}
                  <AddRowBtn label={p("संचालक थप्नुहोस्", "+ Add Director")} onClick={addDirector} />
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — शेयरधनी, लिक्विडेटर तथा लेखापरीक्षक ═══ */}
            {step === 3 && (
              <>
                <Section icon="user-check" title={p("उपस्थित शेयरधनीहरुको विवरण", "Shareholders Present at the EGM")}
                  sub={p("विशेष साधारण सभाको उपस्थिति तालिकामा क्र.सं., नाम र शेयर कित्ता छापिन्छ ।", "The EGM attendance table prints each shareholder's serial, name and share kitta.")}>
                  <div className="space-y-3">
                    {data.shareholders.map((sh, i) => (
                      <RowCard key={sh.id} no={i + 1} title={p(`शेयरधनी ${devDigit(i + 1)}`, `Shareholder ${i + 1}`)}
                        onRemove={() => setRows("shareholders", data.shareholders.filter((r) => r.id !== sh.id))}
                        canRemove={data.shareholders.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Field label={p("क्र.सं.", "Serial no.")}>
                            <RowTxt list="shareholders" rowId={sh.id} field="sn" ph="१" />
                          </Field>
                          <Field label={p("शेयरधनीको नाम", "Shareholder name")} required>
                            <RowTxt list="shareholders" rowId={sh.id} field="name" ph="नेहा शर्मा" />
                          </Field>
                          <Field label={p("शेयर संख्या (कित्ता)", "Share kitta")}>
                            <RowTxt list="shareholders" rowId={sh.id} field="kitta" ph="५,०००" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("शेयरधनी थप्नुहोस्", "+ Add Shareholder")} onClick={addShareholder} />
                  </div>
                </Section>

                <Section icon="shield-check" title={p("लिक्विडेटर तथा लेखापरीक्षकको विवरण", "Liquidator & Auditor Details")}
                  sub={p("लिक्विडेटर नियुक्ति माइन्युट, EGM माइन्युट र अन्तिम प्रतिवेदनमा छापिन्छ ।", "Prints in the liquidator appointment minute, the EGM minute and the final report.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("लिक्विडेटरको नाम", "Liquidator name")} required>
                      <Txt k="liquidator_name" ph="विकास श्रेष्ठ" />
                    </Field>
                    <Field label={p("लिक्विडेटरको ठेगाना", "Liquidator address")}>
                      <Txt k="liquidator_address" ph="काठमाडौं-१०, बानेश्वर" />
                    </Field>
                    <Field label={p("इजाजत / ना.प्र.नं.", "License / citizenship ID")}>
                      <Txt k="liquidator_id" ph="६७-०१-७९-०५६७८" />
                    </Field>
                    <Field label={p("पारिश्रमिक (रू.)", "Liquidator fee (Rs.)")}>
                      <Txt k="liquidator_fee" ph="५०,०००" />
                    </Field>
                    <Field label={p("लेखापरीक्षकको नाम", "Auditor name")}>
                      <Txt k="auditor_name" ph="CA सुनिता श्रेष्ठ" />
                    </Field>
                    <Field label={p("लेखापरीक्षकको ICAN नं.", "Auditor ICAN no.")}>
                      <Txt k="auditor_ican" ph="५४३२" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — शोधक्षमता, अन्तिम प्रतिवेदन तथा कर कार्यालय ═══ */}
            {step === 4 && (
              <>
                <Section icon="scale" title={p("शोधक्षमताको घोषणापत्र (दफा १२७)", "Declaration of Solvency (§127)")}
                  sub={p("सम्पत्ति–दायित्व विवरण घोषणापत्रका बुँदा १–२ मा छापिन्छ ।", "The assets–liabilities figures print in declaration clauses 1–2.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("वासलात मिति (सम्मको)", "Balance sheet as-of date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="solvency_as_of_date" ph="२०८२ साल असार मसान्त" />
                    </Field>
                    <Field label={p("घोषणा मिति", "Solvency declaration date")}>
                      <Txt k="solvency_date" ph="२०८२ साल मंसिर १५" />
                    </Field>
                    <Field label={p("कुल सम्पत्ति (रू.)", "Total assets (Rs.)")}>
                      <Txt k="total_assets" ph="२५,००,०००" />
                    </Field>
                    <Field label={p("कुल दायित्व (रू.)", "Total liabilities (Rs.)")}>
                      <Txt k="total_liabilities" ph="५,००,०००" />
                    </Field>
                    <Field label={p("ऋण / दायित्वको अवस्था", "Debt status text")} className="sm:col-span-2"
                      hint={p("बुँदा २ को वाक्य पूरा हुने गरी भर्नुहोस् ।", "Completes the clause-2 sentence.")}>
                      <Txt k="debt_status_text" ph="नरहेको छ" />
                    </Field>
                  </div>
                </Section>

                <Section icon="notebook" title={p("लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४)", "Liquidator's Final Report (§133/134)")}
                  sub={p("६-लाइन प्रतिवेदन तालिकामा छापिन्छ ।", "Prints in the 6-row final report table.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सार्वजनिक सूचना मिति", "Public notice date")}>
                      <Txt k="public_notice_date" ph="२०८२ साल पुस १०" />
                    </Field>
                    <Field label={p("पत्रिकाको नाम", "Newspaper name")}>
                      <Txt k="newspaper_name" ph="गोरखापत्र" />
                    </Field>
                    <Field label={p("असुल भएको सम्पत्ति (रू.)", "Realized assets (Rs.)")}>
                      <Txt k="realized_assets" ph="२५,००,०००" />
                    </Field>
                    <Field label={p("फर्स्यौट दायित्व (रू.)", "Settled liabilities (Rs.)")}>
                      <Txt k="settled_liabilities" ph="५,००,०००" />
                    </Field>
                    <Field label={p("खारेजी खर्च (रू.)", "Liquidation expenses (Rs.)")}>
                      <Txt k="liquidation_expenses" ph="१,५०,०००" />
                    </Field>
                    <Field label={p("शेयरधनीलाई फिर्ता रकम (रू.)", "Surplus distributed (Rs.)")}>
                      <Txt k="surplus_distributed" ph="१८,५०,०००" />
                    </Field>
                    <Field label={p("प्रतिवेदन मिति", "Final report date")}>
                      <Txt k="final_report_date" ph="२०८२ साल माघ ५" />
                    </Field>
                  </div>
                </Section>

                <Section icon="landmark" title={p("आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता)", "Tax Office (IRO — PAN cancellation / tax clearance)")}
                  sub={p("कर चुक्ता निवेदन, अन्तिम प्रतिवेदन र CAMIS निवेदनमा छापिन्छ ।", "Prints in the IRO application, the final report and the CAMIS application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कार्यालयको नाम", "IRO office name")}>
                      <Txt k="iro_office_name" ph="आन्तरिक राजस्व कार्यालय, काठमाडौं महानगरपालिका-१०" />
                    </Field>
                    <Field label={p("कार्यालयको ठेगाना", "IRO office address")}>
                      <Txt k="iro_office_address" ph="काठमाडौं, टिकुना मार्ग" />
                    </Field>
                    <Field label={p("चलानी नं.", "IRO dispatch no.")}>
                      <Txt k="iro_dispatch_no" ph="११३०" />
                    </Field>
                    <Field label={p("निवेदन मिति", "IRO application date")}>
                      <Txt k="iro_app_date" ph="२०८२ साल पुस ३" />
                    </Field>
                    <Field label={p("कर चुक्ता प्रमाणपत्र मिति", "Tax clearance date")}>
                      <Txt k="tax_clearance_date" ph="२०८२ साल पुस २०" />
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
                  <ReviewGroup icon="building" title={p("कम्पनी र खारेजी विवरण", "Company & liquidation")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), data.company_name],
                      [p("दर्ता / PAN", "Reg. / PAN"), `${data.reg_number} · ${data.pan_number}`],
                      [p("अध्यक्ष (पद)", "Chairperson (role)"), `${data.chairperson_name} (${data.chairperson_role})`],
                      [p("लागू दफा", "Applicable section"), data.applicable_section],
                      [p("खारेजी कारण", "Liquidation reason"), data.liquidation_reason],
                      [p("बैठक / EGM मिति", "Board / EGM date"), `${data.board_meeting_date} · ${data.egm_date}`],
                    ]} />
                  <ReviewGroup icon="users" title={p("संचालकहरुको उपस्थिति", "Directors' attendance")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("संचालक संख्या", "Directors"), `${devDigit(data.directors.length)} ${p("जना", "total")}`],
                      ...data.directors.slice(0, 4).map((d, i): [string, string] => [
                        `${p("संचालक", "Director")} ${devDigit(i + 1)}`,
                        `${d.name || "………"}${d.role ? ` (${d.role})` : ""}`,
                      ]),
                    ]} />
                  <ReviewGroup icon="user-check" title={p("शेयरधनी, लिक्विडेटर र लेखापरीक्षक", "Shareholders, liquidator & auditor")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("शेयरधनी संख्या", "Shareholders"), `${devDigit(data.shareholders.length)} ${p("जना", "total")}`],
                      ...data.shareholders.slice(0, 3).map((s, i): [string, string] => [
                        `${p("शेयरधनी", "Shareholder")} ${devDigit(i + 1)}`,
                        `${s.name || "………"} — ${s.kitta || "………"} ${p("कित्ता", "kitta")}`,
                      ]),
                      [p("लिक्विडेटर", "Liquidator"), data.liquidator_name],
                      [p("पारिश्रमिक (रू.)", "Fee (Rs.)"), data.liquidator_fee],
                      [p("लेखापरीक्षक (ICAN)", "Auditor (ICAN)"), `${data.auditor_name} · ${data.auditor_ican}`],
                    ]} />
                  <ReviewGroup icon="wallet" title={p("शोधक्षमता, प्रतिवेदन र कर कार्यालय", "Solvency, report & IRO")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("सम्पत्ति / दायित्व (रू.)", "Assets / liabilities (Rs.)"), `${data.total_assets || "………"} · ${data.total_liabilities || "………"}`],
                      [p("घोषणा मिति (स्थान)", "Solvency date (place)"), `${data.solvency_date} · ${data.contract_place}`],
                      [p("असुल सम्पत्ति (रू.)", "Realized assets (Rs.)"), data.realized_assets],
                      [p("फिर्ता रकम (रू.)", "Surplus (Rs.)"), data.surplus_distributed],
                      [p("कर कार्यालय", "IRO office"), data.iro_office_name],
                      [p("कर चुक्ता मिति", "Tax clearance date"), data.tax_clearance_date],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको खारेजी प्याक बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page liquidation pack.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("बैठक आह्वान + बोर्ड माइन्युट + लिक्विडेटर नियुक्ति माइन्युट + EGM माइन्युट + शोधक्षमताको घोषणापत्र (दफा १२७) + अन्तिम प्रतिवेदन (दफा १३३/१३४) + CAMIS निवेदन + कर कार्यालय निवेदन — Kalimati फन्टमा एउटै .docx मा ।",
                        "Board call + board minute + liquidator appointment minute + EGM minute + Declaration of Solvency (§127) + final report (§133/134) + CAMIS application + IRO application — one .docx in Kalimati font.")}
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
                      {p("खारेजी प्याक तयार भयो", "Liquidation pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </LqCtx.Provider>
  );
}
