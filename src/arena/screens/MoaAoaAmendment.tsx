"use client";
/* ═══════════════════════════════════════════════════════════════
   MOA / AOA Amendment (प्रवन्धपत्र / नियमावली संशोधन) — dedicated
   visitor-driven auto-generator for the official CAMIS MOA & AOA
   Amendment suite, built as a 5-step wizard format process
   (स्टेपर + प्रगति पट्टी):

     चरण १ — कम्पनी, संशोधन क्षेत्र तथा सभा विवरण
                                    (company letterhead, amendment
                                    scope, board/EGM/CAMIS metadata)
     चरण २ — संचालकहरुको उपस्थिति   (dynamic directors list —
                                    name + position ONLY, printed
                                    in the board-minute table)
     चरण ३ — शेयरधनी तथा महलवारी संशोधन
                                    (dynamic EGM shareholders with
                                    serial + kitta, the dynamic MOA
                                    clause rows and the dynamic AOA
                                    / other-document clause rows)
     चरण ४ — अद्यावधिक पाठ तथा अन्य निकाय
                                    (Amended Text Sheet full clause
                                    texts + the other-office filing
                                    metadata)
     चरण ५ — समीक्षा र डाउनलोड      (review groups, pending-issue
                                    control + generate the .docx)

   The generated pack mirrors the CAMIS MOA / AOA Amendment Dynamic
   Template — eight documents:

     १. संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
     २. संचालक समितिको बैठकको निर्णय (माइन्युट) — संचालकहरुको
         उपस्थिति table carrying ONLY संचालकको नाम and संचालकको पद
     ३. विशेष साधारण सभाको निर्णय (माइन्युट) — उपस्थित शेयरधनी
         table (क्र.सं. / नाम / कित्ता / दस्तखत)
     ४. प्रबन्धपत्र (MOA) संशोधन विवरण — महलवारी तुलनात्मक तालिका
     ५. नियमावली (AOA) तथा अन्य विवरण संशोधन — तुलनात्मक तालिका
     ६. संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ
         (Amended Text Sheet)
     ७. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र
     ८. अन्य निकायमा अभिलेख अद्यावधिक निवेदन

   • Live A4 preview mirrors the Kalimati .docx page for page,
     with Zoom In / Zoom Out (percentage) and Screen Fit
     (Fit to Screen / Fit Width) controls on the preview pane.
   • POST /api/v1/moa-aoa-amendment/generate → .docx download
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
   Types — the form contract (mirrors the CAMIS template's
   {{placeholders}}; arrays drive the EGM / MOA / AOA tables)
   ═══════════════════════════════════════════════════════════════ */
interface DirectorRow { id: string; name: string; role: string; }

interface ShareholderRow {
  id: string;
  sn: string;      /* क्र.सं. */
  name: string;    /* शेयरधनीको नाम */
  kitta: string;   /* शेयर संख्या (कित्ता) */
}

interface ClauseRow {
  id: string;
  clause_no: string; /* दफा नं. */
  old_text: string;  /* साबिकको व्यवस्था */
  new_text: string;  /* संशोधन गरिएको व्यवस्था */
  reason: string;    /* संशोधन गर्नुपर्नाको कारण */
}

type ScalarKey =
  /* चरण १ — company, amendment scope & meeting metadata */
  | "company_name" | "registered_address" | "reg_number" | "pan_number" | "contact_no"
  | "fiscal_year" | "amendment_scope_label" | "overall_amendment_reason"
  | "notice_dispatch_no" | "notice_date" | "board_meeting_date" | "board_meeting_time"
  | "egm_date" | "egm_time" | "camis_dispatch_no" | "camis_app_date"
  | "chairperson_name" | "chairperson_role"
  /* चरण ४ — amended text sheet & other-office filing */
  | "amended_moa_full_clause" | "amended_aoa_full_clause"
  | "other_office_head" | "other_office_name" | "other_office_address"
  | "other_dispatch_no" | "other_app_date";

interface MaForm extends Record<ScalarKey, string> {
  directors: DirectorRow[];
  shareholders: ShareholderRow[];
  moa_rows: ClauseRow[];
  aoa_rows: ClauseRow[];
}

type ListKey = "directors" | "shareholders" | "moa_rows" | "aoa_rows";

/* stable row ids — new rows mount, existing rows never remount
   (the typing fix carries over to the dynamic lists) */
let _uid = 0;
const uid = () => `r${++_uid}`;

const emptyDirector = (): DirectorRow => ({ id: uid(), name: "", role: "" });
const emptyShareholder = (): ShareholderRow => ({ id: uid(), sn: "", name: "", kitta: "" });
const emptyClause = (): ClauseRow => ({ id: uid(), clause_no: "", old_text: "", new_text: "", reason: "" });

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कम्पनी, संशोधन क्षेत्र तथा सभा विवरण", en: "Company, Amendment Scope & Meeting", icon: "building" },
  { ne: "संचालकहरुको उपस्थिति", en: "Directors' Attendance", icon: "users" },
  { ne: "शेयरधनी तथा महलवारी संशोधन", en: "Shareholders & Clause Amendments", icon: "user-check" },
  { ne: "अद्यावधिक पाठ तथा अन्य निकाय", en: "Amended Text & Other Office", icon: "layers" },
  { ne: "समीक्षा र डाउनलोड", en: "Review & Generate", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ── quick picks for the amendment scope label ────────────────── */
const SCOPE_PICKS: string[] = [
  "प्रबन्धपत्र तथा नियमावली",
  "प्रबन्धपत्र (MOA)",
  "नियमावली (AOA)",
];

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area / RowTxt / Section / Paper, the eight preview papers,
   the StepperBar and the review widgets all live at module scope
   (one stable identity for the whole session); the inputs read
   the live form binding through MaCtx and the preview papers read
   an MaView snapshot, so keystrokes only re-render — they never
   remount, and the caret never jumps or vanishes. */
const MaCtx = createContext<{
  data: MaForm;
  set: (patch: Partial<MaForm>) => void;
  setRows: (key: ListKey, rows: MaForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(MaCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`ma-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<MaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (clause / amended texts) ─────────── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(MaCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`ma-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<MaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── bound dynamic-row input (directors / shareholders / moa /
       aoa rows) — keyed by stable row id ─────────────────────── */
function RowTxt({ list, rowId, field, ph, className }: {
  list: ListKey; rowId: string; field: string; ph?: string; className?: string;
}) {
  const { data, setRows, issueFor } = useContext(MaCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`ma-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as MaForm[ListKey])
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

interface MaView { v: MaViewData; }
interface MaViewData {
  company_name: string; registered_address: string; reg_number: string; pan_number: string;
  contact_no: string; fiscal_year: string; amendment_scope_label: string; overall_amendment_reason: string;
  notice_dispatch_no: string; notice_date: string; board_meeting_date: string; board_meeting_time: string;
  egm_date: string; egm_time: string; camis_dispatch_no: string; camis_app_date: string;
  chairperson_name: string; chairperson_role: string;
  amended_moa_full_clause: string; amended_aoa_full_clause: string;
  other_office_head: string; other_office_name: string; other_office_address: string;
  other_dispatch_no: string; other_app_date: string;
  directors: DirectorRow[]; shareholders: ShareholderRow[];
  moa_rows: ClauseRow[]; aoa_rows: ClauseRow[];
}

/* split a textarea's multi-line clause text into preview lines */
const clauseLines = (t: string): string[] =>
  (t ?? "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);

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
function Letterhead({ v }: { v: MaView }) {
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

/* ═══ preview १ — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना ═══ */
function BoardCallPaper({ v }: { v: MaView }) {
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
        {`कम्पनी ऐन, २०६३ को दफा २१ तथा यस कम्पनीको नियमावलीको व्यवस्था बमोजिम कम्पनीको प्रबन्धपत्र (MOA), नियमावली (AOA) तथा अन्य अभिलेख विवरण संशोधन गर्ने सम्बन्धी प्रस्ताव तयार गरी विशेष साधारण सभा (Extraordinary General Meeting - EGM) आह्वान गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>बैठक बस्ने विवरणः</p>
      <p style={{ fontSize: 10 }}>{`• बैठक मितिः ${orDots(d.board_meeting_date)}`}</p>
      <p style={{ fontSize: 10 }}>{`• समयः ${orDots(d.board_meeting_time)}`}</p>
      <p style={{ fontSize: 10 }}>{`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(d.registered_address)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>छलफलका विषयहरु (Agenda):</p>
      <p style={{ fontSize: 10 }}>{`१. कम्पनीको ${orDots(d.amendment_scope_label)} संशोधन गर्ने प्रस्ताव तयार गरी स्वीकृत गर्ने सम्बन्धमा ।`}</p>
      <p style={{ fontSize: 10 }}>२. संशोधित प्रबन्धपत्र / नियमावली विशेष प्रस्ताव मार्फत पारित गर्न विशेष साधारण सभा (EGM) आह्वान गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>३. कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा अभिलेखन एवं स्वीकृतिको लागि पेश गर्ने अख्तियारी सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>४. विविध ।</p>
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

/* ═══ preview २ — संचालक समितिको बैठकको निर्णय (माइन्युट) ═══
   संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद — exactly as the CAMIS template prints it. */
function BoardMinutePaper({ v }: { v: MaView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="संचालक समितिको बैठकको निर्णय (माइन्युट)" sub="(प्रबन्धपत्र / नियमावली संशोधन प्रस्ताव स्वीकृति तथा विशेष साधारण सभा आह्वान सम्बन्धी)" />
      <Body>
        {`आज मिति ${orDots(d.board_meeting_date)} गते समय ${orDots(d.board_meeting_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संचालकहरुको उपस्थितिः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको नाम</td>
            <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको पद</td>
          </tr>
          {d.directors.map((dr) => (
            <tr key={dr.id}>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.name)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.role)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <Body>
        {`प्रस्ताव नं. १ (प्रबन्धपत्र / नियमावली संशोधन प्रस्ताव सम्बन्धी): यस ${orDots(d.company_name)} को ${orDots(d.overall_amendment_reason)} भएकोले कम्पनी ऐन, २०६३ को दफा २१ बमोजिम कम्पनीको ${orDots(d.amendment_scope_label)} को सम्बन्धित दफाहरु संशोधन गर्ने मस्यौदा प्रस्ताव स्वीकृत गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. २ (विशेष साधारण सभा आह्वान गर्ने सम्बन्धी): उपर्युक्त बमोजिमको प्रबन्धपत्र / नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव पारित गर्न मिति ${orDots(d.egm_date)} गते समय ${orDots(d.egm_time)} बजे कम्पनीको रजिष्टर्ड कार्यालयमा विशेष साधारण सभा (EGM) बोलाउने र सोको सूचना शेयरधनीहरुलाई पठाउने निर्णय पारित गरियो ।`}
      </Body>
      <Body>
        {`प्रस्ताव नं. ३ (CAMIS अभिलेखन अख्तियारी): विशेष साधारण सभाबाट विशेष प्रस्ताव पारित भएपश्चात् संशोधित प्रबन्धपत्र, संशोधित नियमावली र अन्य आवश्यक कागजातहरु कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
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

/* ═══ preview ३ — विशेष साधारण सभाको निर्णय (माइन्युट) ═══════ */
function EgmMinutePaper({ v }: { v: MaView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="विशेष साधारण सभाको निर्णय (माइन्युट)" sub="(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम प्रबन्धपत्र / नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव)" />
      <Body>
        {`आज मिति ${orDots(d.egm_date)} गते समय ${orDots(d.egm_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा कम्पनीका सम्पूर्ण शेयरधनीहरुको उपस्थितिमा देहाय बमोजिमका विशेष प्रस्तावहरु सर्वसम्मत रुपमा पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>उपस्थित शेयरधनीहरुको विवरणः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[10%] border border-black px-1.5 py-[4px] text-center font-bold">क्र.सं.</td>
            <td className="w-[40%] border border-black px-1.5 py-[4px] text-center font-bold">शेयरधनीको नाम</td>
            <td className="w-[25%] border border-black px-1.5 py-[4px] text-center font-bold">शेयर संख्या (कित्ता)</td>
            <td className="w-[25%] border border-black px-1.5 py-[4px] text-center font-bold">दस्तखत</td>
          </tr>
          {d.shareholders.map((sh) => (
            <tr key={sh.id}>
              <td className="border border-black px-1.5 py-[4px] text-center">{orDots(sh.sn)}</td>
              <td className="border border-black px-1.5 py-[4px]">{orDots(sh.name)}</td>
              <td className="border border-black px-1.5 py-[4px] text-center">{orDots(sh.kitta)}</td>
              <td className="border border-black px-1.5 py-[4px]"></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>पारित विशेष प्रस्तावहरुः</p>
      <Body>
        {`विशेष प्रस्ताव नं. १ (प्रबन्धपत्र तथा नियमावली संशोधन गर्ने): यस ${orDots(d.company_name)} को ${orDots(d.overall_amendment_reason)} भएकोले संलग्न महलवारी संशोधन विवरण तालिकामा उल्लेख भए बमोजिम कम्पनीको ${orDots(d.amendment_scope_label)} का दफाहरु संशोधन गर्ने विशेष प्रस्ताव कम्पनी ऐन, २०६३ को दफा २१ बमोजिम सर्वसम्मत रुपमा पारित गरियो ।`}
      </Body>
      <Body>
        विशेष प्रस्ताव नं. २ (संशोधित प्रबन्धपत्र एवं नियमावलीको एकीकृत प्रति स्वीकृति): पारित संशोधनहरु समावेश गरी अद्यावधिक गरिएको संशोधित प्रबन्धपत्र (Amended MOA) तथा संशोधित नियमावली (Amended AOA) को एकीकृत पाठ स्वीकृत गरियो ।
      </Body>
      <Body>
        {`विशेष प्रस्ताव नं. ३ (अभिलेखन एवं स्वीकृतिको अख्तियारी): पारित विशेष प्रस्ताव अनुसार संशोधित प्रबन्धपत्र, नियमावली तथा अन्य आवश्यक कागजातहरु कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेखन एवं स्वीकृत गराउन र आवश्यक परेमा रजिष्ट्रारको निर्देशन बमोजिम सामान्य भाषिक परिमार्जन गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गरियो ।`}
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

/* ═══ preview ४ — प्रबन्धपत्र (MOA) संशोधन विवरण तालिका ══════ */
function MoaTablePaper({ v }: { v: MaView }) {
  const d = v.v;
  const rows = d.moa_rows.length > 0 ? d.moa_rows : [null];
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="प्रबन्धपत्र (Memorandum of Association - MOA) संशोधन विवरण" sub="(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम महलवारी तुलनात्मक तालिका)" />
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 9 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[14%] border border-black px-1.5 py-[4px] text-center font-bold">प्रबन्धपत्र दफा</td>
            <td className="w-[30%] border border-black px-1.5 py-[4px] text-center font-bold">साबिकको व्यवस्था</td>
            <td className="w-[30%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गरिएको व्यवस्था</td>
            <td className="w-[26%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गर्नुपर्नाको कारण</td>
          </tr>
          {rows.map((r, i) => (
            <tr key={r?.id ?? `blank-${i}`}>
              <td className="border border-black px-1.5 py-[5px] text-center">{r ? (r.clause_no.trim() ? `दफा ${r.clause_no.trim()}` : "………") : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.old_text) : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.new_text) : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.reason) : "………"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.egm_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ५ — नियमावली (AOA) तथा अन्य संशोधन तालिका ══════ */
function AoaTablePaper({ v }: { v: MaView }) {
  const d = v.v;
  const rows = d.aoa_rows.length > 0 ? d.aoa_rows : [null];
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="नियमावली (Articles of Association - AOA) तथा अन्य विवरण संशोधन" sub="(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम महलवारी तुलनात्मक तालिका)" />
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 9 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[14%] border border-black px-1.5 py-[4px] text-center font-bold">नियमावली / अभिलेख दफा</td>
            <td className="w-[30%] border border-black px-1.5 py-[4px] text-center font-bold">साबिकको व्यवस्था</td>
            <td className="w-[30%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गरिएको व्यवस्था</td>
            <td className="w-[26%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गर्नुपर्नाको कारण</td>
          </tr>
          {rows.map((r, i) => (
            <tr key={r?.id ?? `blank-${i}`}>
              <td className="border border-black px-1.5 py-[5px] text-center">{r ? (r.clause_no.trim() ? `दफा ${r.clause_no.trim()}` : "………") : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.old_text) : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.new_text) : "………"}</td>
              <td className="border border-black px-1.5 py-[5px] text-justify">{r ? orDots(r.reason) : "………"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.egm_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ६ — संशोधित प्रबन्धपत्र तथा नियमावलीको
       अद्यावधिक पाठ (Amended Text Sheet) ══════════════════════ */
function TextSheetPaper({ v }: { v: MaView }) {
  const d = v.v;
  const moaLines = clauseLines(d.amended_moa_full_clause);
  const aoaLines = clauseLines(d.amended_aoa_full_clause);
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended Text Sheet)" sub={`(विशेष साधारण सभा मिति ${orDots(d.egm_date)} बाट पारित भई लागू भएको)`} />
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>क) संशोधित प्रबन्धपत्र (Amended MOA) को अद्यावधिक दफाः</p>
      {moaLines.length > 0 ? (
        moaLines.map((l, i) => (
          <p key={`m-${i}`} className="text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>{l}</p>
        ))
      ) : (
        <p className="text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>………</p>
      )}
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>ख) संशोधित नियमावली (Amended AOA) को अद्यावधिक दफाः</p>
      {aoaLines.length > 0 ? (
        aoaLines.map((l, i) => (
          <p key={`a-${i}`} className="text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>{l}</p>
        ))
      ) : (
        <p className="text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>………</p>
      )}
      <Body>
        उपर्युक्त संशोधित दफाहरु मूल प्रबन्धपत्र तथा नियमावलीको अभिन्न अंग मानिनेछ भनी कम्पनीको छाप सहित प्रमाणित गर्दछौं ।
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.egm_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ७ — CAMIS मा पेश गर्ने निवेदन पत्र ═══════════════ */
function CamisApplicationPaper({ v }: { v: MaView }) {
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
        {`विषयः कम्पनीको ${orDots(d.amendment_scope_label)} संशोधन अभिलेखन एवं स्वीकृत गरिपाउँ भन्ने बारे ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} (ठेगानाः ${orDots(d.registered_address)}) को ${orDots(d.overall_amendment_reason)} भएकोले मिति ${orDots(d.egm_date)} को विशेष साधारण सभाबाट कम्पनी ऐन, २०६३ को दफा २१ बमोजिम कम्पनीको ${orDots(d.amendment_scope_label)} संशोधन गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरिएको छ । नियमावली/प्रबन्धपत्र संशोधन बापत लाग्ने दस्तुर बुझाउन तयार रहेकोले संलग्न कागजातहरु सहित CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको छ; अभिलेखमा जनाई संशोधित विवरण स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. संचालक समितिको बैठक आह्वान तथा संशोधन प्रस्ताव स्वीकृति सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. प्रबन्धपत्र / नियमावली संशोधन पारित गरिएको विशेष साधारण सभाको निर्णय (माइन्युट) – १ थान ।</p>
      <p style={{ fontSize: 10 }}>३. साबिकको व्यवस्था, संशोधित व्यवस्था र कारण खुल्ने महलवारी संशोधन विवरण तालिका – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>४. संशोधित प्रबन्धपत्र (Amended MOA) तथा संशोधित नियमावली (Amended AOA) को प्रति – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>५. अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक अभिलेख र निवेदकको नागरिकता प्रतिलिपि – १/१ थान ।</p>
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

/* ═══ preview ८ — अन्य निकायमा अभिलेख अद्यावधिक निवेदन ════════ */
function OtherOfficePaper({ v }: { v: MaView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.other_dispatch_no)}  |  मितिः ${orDots(d.other_app_date)}`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>{`श्री ${orDots(d.other_office_head)},`}</p>
      <p style={{ fontSize: 10.5 }}>{orDots(d.other_office_name)},</p>
      <p style={{ fontSize: 10.5 }}>{`${orDots(d.other_office_address)} ।`}</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>
        {`विषयः कम्पनीको संशोधित विवरण (${orDots(d.amendment_scope_label)}) अभिलेखमा अद्यावधिक गरिपाउँ भन्ने बारे ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} को मिति ${orDots(d.egm_date)} को विशेष साधारण सभाको निर्णय तथा कम्पनी रजिष्ट्रारको कार्यालयको स्वीकृति बमोजिम कम्पनीको ${orDots(d.amendment_scope_label)} संशोधन भई अद्यावधिक भएकोले तहाँ कार्यालय/निकायको अभिलेखमा समेत सोही बमोजिम संशोधित विवरण अद्यावधिक गरिदिनुहुन संलग्न प्रमाणित कागजातहरु सहित सादर अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. कम्पनी रजिष्ट्रारको कार्यालयबाट स्वीकृत पत्र तथा अभिलेख प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. संशोधित प्रबन्धपत्र / नियमावली तथा विशेष साधारण सभाको माइन्युटको प्रतिलिपि – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>३. कम्पनीको दर्ता प्रमाणपत्र तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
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
export default function MoaAoaAmendment({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<MaForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: "२०८२/०८३",
    amendment_scope_label: "प्रबन्धपत्र तथा नियमावली",
    overall_amendment_reason: "",
    notice_dispatch_no: "",
    notice_date: formatBsFull(todayBs()),
    board_meeting_date: formatBsFull(todayBs()),
    board_meeting_time: "बिहान ११:०० बजे",
    egm_date: formatBsFull(todayBs()),
    egm_time: "बिहान ११:०० बजे",
    camis_dispatch_no: "",
    camis_app_date: formatBsFull(todayBs()),
    chairperson_name: "",
    chairperson_role: "अध्यक्ष",
    amended_moa_full_clause: "",
    amended_aoa_full_clause: "",
    other_office_head: "",
    other_office_name: "",
    other_office_address: "",
    other_dispatch_no: "",
    other_app_date: formatBsFull(todayBs()),
    directors: [emptyDirector(), emptyDirector()],
    shareholders: [{ ...emptyShareholder(), sn: "१" }, { ...emptyShareholder(), sn: "२" }],
    moa_rows: [emptyClause()],
    aoa_rows: [emptyClause()],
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

  const set = (patch: Partial<MaForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: MaForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators (new rows carry the next serial) ── */
  const addDirector = () => setRows("directors", [...data.directors, emptyDirector()]);
  const addShareholder = () =>
    setRows("shareholders", [...data.shareholders, { ...emptyShareholder(), sn: devDigit(data.shareholders.length + 1) }]);
  const addMoaRow = () => setRows("moa_rows", [...data.moa_rows, emptyClause()]);
  const addAoaRow = () => setRows("aoa_rows", [...data.aoa_rows, emptyClause()]);

  /* derive the Amended Text Sheet from the comparative rows — an
     editable starting point: every MOA/AOA row contributes its
     "दफा नं.: new text" line (reason appended when present) */
  const fillTextSheetFromRows = () => {
    const moaLines = data.moa_rows
      .filter((r) => r.clause_no.trim() || r.new_text.trim())
      .map((r) => `दफा ${r.clause_no.trim() || "………"} : ${r.new_text.trim() || "………"}${r.reason.trim() ? ` (कारणः ${r.reason.trim()})` : ""}`);
    const aoaLines = data.aoa_rows
      .filter((r) => r.clause_no.trim() || r.new_text.trim())
      .map((r) => `दफा ${r.clause_no.trim() || "………"} : ${r.new_text.trim() || "………"}${r.reason.trim() ? ` (कारणः ${r.reason.trim()})` : ""}`);
    if (moaLines.length === 0 && aoaLines.length === 0) {
      toast(p("पहिले चरण ३ मा संशोधन दफाहरु भर्नुहोस् ।", "Fill the amendment clause rows in step 3 first."), "warn");
      return;
    }
    set({
      amended_moa_full_clause: moaLines.join("\n"),
      amended_aoa_full_clause: aoaLines.join("\n"),
    });
    toast(p("महलवारी तालिकाबाट अद्यावधिक पाठ भरियो — अब मिलाएर सम्पादन गर्नुहोस्", "Amended text derived from the clause tables — edit to fine-tune"), "ok");
  };

  /* ── validation (per-step + full) ─────────────────────────── */
  const stepIssues = useMemo<{ key: string; msg: string }[]>(() => {
    const list: { key: string; msg: string }[] = [];
    /* चरण १ — company, scope & meeting metadata */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.amendment_scope_label.trim()) list.push({ key: "amendment_scope_label", msg: p("संशोधन क्षेत्र आवश्यक छ", "Amendment scope is required") });
    if (!data.overall_amendment_reason.trim()) list.push({ key: "overall_amendment_reason", msg: p("संशोधन गर्नुपर्ने मुख्य कारण आवश्यक छ", "Overall amendment reason is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्ष / हस्ताक्षरकर्ताको नाम आवश्यक छ", "Chairperson / signatory name is required") });
    /* चरण २ — directors */
    if (!data.directors.some((d) => d.name.trim()))
      list.push({ key: `directors:${data.directors[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक संचालकको नाम आवश्यक छ", "At least one director name is required") });
    /* चरण ३ — shareholders + at least one amendment clause */
    if (!data.shareholders.some((s) => s.name.trim()))
      list.push({ key: `shareholders:${data.shareholders[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक शेयरधनीको नाम आवश्यक छ", "At least one shareholder name is required") });
    const hasMoa = data.moa_rows.some((r) => r.clause_no.trim() || r.old_text.trim() || r.new_text.trim());
    const hasAoa = data.aoa_rows.some((r) => r.clause_no.trim() || r.old_text.trim() || r.new_text.trim());
    if (!hasMoa && !hasAoa)
      list.push({ key: `moa_rows:${data.moa_rows[0]?.id ?? ""}:clause_no`, msg: p("कम्तीमा एउटा प्रबन्धपत्र वा नियमावली संशोधन दफा आवश्यक छ", "At least one MOA or AOA amendment clause is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key.startsWith("directors:")) return 2;
    if (key.startsWith("shareholders:") || key.startsWith("moa_rows:") || key.startsWith("aoa_rows:")) return 3;
    if (key.startsWith("amended_") || key.startsWith("other_")) return 4;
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
    document.getElementById(`ma-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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
      const payload = {
        company_name: data.company_name, registered_address: data.registered_address,
        reg_number: data.reg_number, pan_number: data.pan_number, contact_no: data.contact_no,
        fiscal_year: data.fiscal_year, amendment_scope_label: data.amendment_scope_label,
        overall_amendment_reason: data.overall_amendment_reason,
        notice_dispatch_no: data.notice_dispatch_no, notice_date: data.notice_date,
        board_meeting_date: data.board_meeting_date, board_meeting_time: data.board_meeting_time,
        egm_date: data.egm_date, egm_time: data.egm_time,
        camis_dispatch_no: data.camis_dispatch_no, camis_app_date: data.camis_app_date,
        chairperson_name: data.chairperson_name, chairperson_role: data.chairperson_role,
        amended_moa_full_clause: data.amended_moa_full_clause,
        amended_aoa_full_clause: data.amended_aoa_full_clause,
        other_office_head: data.other_office_head, other_office_name: data.other_office_name,
        other_office_address: data.other_office_address,
        other_dispatch_no: data.other_dispatch_no, other_app_date: data.other_app_date,
        directors: data.directors.map(({ id: _id, ...r }) => r),
        shareholders: data.shareholders.map(({ id: _id, ...r }) => r),
        moa_rows: data.moa_rows.map(({ id: _id, ...r }) => r),
        aoa_rows: data.aoa_rows.map(({ id: _id, ...r }) => r),
      };
      const res = await fetch(apiUrl("/moa-aoa-amendment/generate"), {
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
          openServicePaywall({ slug: "company-amendment", amount: j402.error.details.amount_npr ?? 0, title: "MOA & AOA Amendment", titleNe: "प्रवन्धपत्र / नियमावली संशोधन" });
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
      const name = m ? decodeURIComponent(m[1]) : "MOA_AOA_Amendment_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("प्रवन्धपत्र / नियमावली संशोधन प्याक तयार भयो — डाउनलोड सुरु भयो", "MOA / AOA amendment pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: MaView = {
    v: {
      company_name: data.company_name, registered_address: data.registered_address,
      reg_number: data.reg_number, pan_number: data.pan_number, contact_no: data.contact_no,
      fiscal_year: data.fiscal_year, amendment_scope_label: data.amendment_scope_label,
      overall_amendment_reason: data.overall_amendment_reason,
      notice_dispatch_no: data.notice_dispatch_no, notice_date: data.notice_date,
      board_meeting_date: data.board_meeting_date, board_meeting_time: data.board_meeting_time,
      egm_date: data.egm_date, egm_time: data.egm_time,
      camis_dispatch_no: data.camis_dispatch_no, camis_app_date: data.camis_app_date,
      chairperson_name: data.chairperson_name, chairperson_role: data.chairperson_role,
      amended_moa_full_clause: data.amended_moa_full_clause,
      amended_aoa_full_clause: data.amended_aoa_full_clause,
      other_office_head: data.other_office_head, other_office_name: data.other_office_name,
      other_office_address: data.other_office_address,
      other_dispatch_no: data.other_dispatch_no, other_app_date: data.other_app_date,
      directors: data.directors, shareholders: data.shareholders,
      moa_rows: data.moa_rows, aoa_rows: data.aoa_rows,
    },
  };
  const paperCount = 8;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the documents this service prints (step १ overview + labels) */
  const packDocs: [string, string][] = [
    [p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), p("मिति / समय / स्थान + एजेन्डा १–४", "Date / time / venue + agenda 1–4")],
    [p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), p("संचालकहरुको उपस्थिति (नाम + पद) तालिका + प्रस्ताव १–३", "Directors' attendance (name + position) table + proposals 1–3")],
    [p("विशेष साधारण सभाको निर्णय (माइन्युट)", "EGM minute"), p("उपस्थित शेयरधनी तालिका (क्र.सं. / नाम / कित्ता / दस्तखत) + विशेष प्रस्ताव १–३", "Shareholder attendance table (serial / name / kitta / signature) + special proposals 1–3")],
    [p("प्रबन्धपत्र (MOA) संशोधन विवरण", "MOA amendment details"), p("महलवारी तुलनात्मक तालिका — दफा / साविक / संशोधित / कारण", "Comparative table — clause / old / amended / reason")],
    [p("नियमावली (AOA) तथा अन्य विवरण संशोधन", "AOA & other amendments"), p("महलवारी तुलनात्मक तालिका — दफा / साविक / संशोधित / कारण", "Comparative table — clause / old / amended / reason")],
    [p("संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ", "Amended Text Sheet"), p("क) संशोधित MOA दफा + ख) संशोधित AOA दफा", "क) amended MOA clauses + ख) amended AOA clauses")],
    [p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), p("संलग्न सूची १–५ सहित", "With the attachments list 1–5")],
    [p("अन्य निकायमा अभिलेख अद्यावधिक निवेदन", "Other office update application"), p("संलग्न सूची १–३ सहित", "With the attachments list 1–3")],
  ];

  /* the ordered preview pages (the fixed 8-document suite) */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), el: <BoardCallPaper v={view} /> },
    { label: p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), el: <BoardMinutePaper v={view} /> },
    { label: p("विशेष साधारण सभाको निर्णय (माइन्युट)", "EGM minute"), el: <EgmMinutePaper v={view} /> },
    { label: p("प्रबन्धपत्र (MOA) संशोधन विवरण", "MOA amendment details"), el: <MoaTablePaper v={view} /> },
    { label: p("नियमावली (AOA) तथा अन्य विवरण संशोधन", "AOA & other amendments"), el: <AoaTablePaper v={view} /> },
    { label: p("संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended Text Sheet)", "Amended Text Sheet"), el: <TextSheetPaper v={view} /> },
    { label: p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), el: <CamisApplicationPaper v={view} /> },
    { label: p("अन्य निकायमा अभिलेख अद्यावधिक निवेदन", "Other office update application"), el: <OtherOfficePaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <MaCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes maStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.ma-step-anim{animation:maStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.ma-step-anim{animation:none}}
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
            {p("प्रवन्धपत्र / नियमावली संशोधन प्याक", "MOA / AOA Amendment Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("संशोधन प्याक", "Amendment pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("८ मिनेट", "8 min")}</span>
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
          <div key={step} className="ma-step-anim space-y-4">

            {/* ═══ चरण १ — कम्पनी, संशोधन क्षेत्र तथा सभा विवरण ═══ */}
            {step === 1 && (
              <>
                <Section icon="building" title={p("कम्पनी, संशोधन क्षेत्र तथा सभा विवरण", "Company, Amendment Scope & Meeting Metadata")}
                  sub={p("लेटरहेड, एजेन्डा, निर्णय र निवेदनहरुमा यहीँबाट छापिन्छ ।", "Feeds the letterheads, agenda, decisions and applications.")}>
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
                  <p className="flex items-start gap-1.5 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-[var(--ink-soft)]">
                    <Icon n="sparkles" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                    {p("कम्पनी ऐन, २०६३ को दफा २१ बमोजिमको पूरा संशोधन प्याक — बैठक आह्वानदेखि अन्य निकाय निवेदनसम्म एउटै .docx मा ।",
                      "The complete §21 amendment pack — from the board call notice to the other-office application, in one .docx.")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <CompanyVaultPicker
                        value={vaultCompanyId}
                        onChange={setVaultCompanyId}
                        onFill={(v) => setData((d) => mergeVaultValues(d, v, lastVaultAuto.current))}
                      />
                    </div>
                    <Field label={p("कम्पनीको नाम", "Company name")} required>
                      <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
                    </Field>
                    <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")}>
                      <Txt k="registered_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                    </Field>
                    <Field label={p("कम्पनी दर्ता नं.", "Registration no.")} required>
                      <Txt k="reg_number" ph="२५४५६७/०७८/०७९" />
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
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको नाम", "Chairperson / signatory name")} required>
                      <Txt k="chairperson_name" ph="नेहा शर्मा" />
                    </Field>
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको पद", "Chairperson / signatory role")}>
                      <Txt k="chairperson_role" ph="अध्यक्ष" />
                    </Field>
                  </div>
                </Section>

                <Section icon="pen" title={p("संशोधन क्षेत्र तथा कारण", "Amendment Scope & Reason")}
                  sub={p("बैठक आह्वानको एजेन्डा, निर्णयहरु र CAMIS निवेदनको विषयमा छापिन्छ ।", "Prints in the agenda, the resolutions and the CAMIS application subject.")}>
                  <Field label={p("संशोधन क्षेत्र (स्कोप)", "Amendment scope label")} required
                    hint={p("छिटो छान्न मिल्ने विकल्प तल छन् — वा आफैँ लेख्नुहोस् ।", "Quick picks below — or type your own.")}>
                    <Txt k="amendment_scope_label" ph="प्रबन्धपत्र तथा नियमावली" />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {SCOPE_PICKS.map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => set({ amendment_scope_label: sc })}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-all duration-300",
                          data.amendment_scope_label === sc
                            ? "border-transparent grad-fill text-white"
                            : "border-[var(--line)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
                        )}>
                        {sc}
                      </button>
                    ))}
                  </div>
                  <Field label={p("संशोधन गर्नुपर्ने मुख्य कारण", "Overall amendment reason")} required
                    hint={p("प्रस्ताव नं. १ र CAMIS निवेदनमा छापिन्छ ।", "Prints in proposal 1 and the CAMIS application.")}>
                    <Area k="overall_amendment_reason" ph="कम्पनीको कारोबार विस्तार गरी थप उद्देश्यहरु थप्नुपर्ने भएकोले" rows={2} />
                  </Field>
                </Section>

                <Section icon="calendar-check" title={p("बैठक, सभा तथा चलानी विवरण", "Board, EGM & Dispatch Details")}
                  sub={p("बैठक आह्वान, माइन्युटहरु र निवेदन पत्रहरुमा छापिन्छ ।", "Prints in the meeting call, minutes and applications.")}>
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
                    <Field label={p("विशेष साधारण सभा (EGM) मिति", "EGM date")}>
                      <Txt k="egm_date" ph="२०८२ साल पुस ५" />
                    </Field>
                    <Field label={p("विशेष साधारण सभा (EGM) समय", "EGM time")}>
                      <Txt k="egm_time" ph="बिहान ११:०० बजे" />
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
                sub={p("बोर्ड माइन्युटको उपस्थिति तालिकामा संचालकको नाम र पद मात्र छापिन्छ ।", "The board minute's attendance table prints ONLY each director's name and position.")}>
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

            {/* ═══ चरण ३ — शेयरधनी तथा महलवारी संशोधन विवरण ═══ */}
            {step === 3 && (
              <>
                <Section icon="user-check" title={p("उपस्थित शेयरधनीहरुको विवरण", "Attending Shareholders Details")}
                  sub={p("विशेष साधारण सभा माइन्युटको उपस्थिति तालिकामा छापिन्छ ।", "Prints in the EGM minute's attendance table.")}>
                  <div className="space-y-3">
                    {data.shareholders.map((sh, i) => (
                      <RowCard key={sh.id} no={i + 1} title={p(`शेयरधनी ${devDigit(i + 1)}`, `Shareholder ${i + 1}`)}
                        onRemove={() => setRows("shareholders", data.shareholders.filter((r) => r.id !== sh.id))}
                        canRemove={data.shareholders.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Field label={p("क्र.सं.", "Serial no.")}>
                            <RowTxt list="shareholders" rowId={sh.id} field="sn" ph={devDigit(i + 1)} />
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

                <Section icon="file-badge" title={p("प्रबन्धपत्र (MOA) संशोधन दफाहरु", "MOA Amendment Clauses")}
                  sub={p("प्रबन्धपत्र संशोधन विवरणको तुलनात्मक तालिकामा छापिन्छ ।", "Prints in the MOA comparative amendment table.")}>
                  <div className="space-y-3">
                    {data.moa_rows.map((r, i) => (
                      <RowCard key={r.id} no={i + 1} title={p(`MOA दफा ${devDigit(i + 1)}`, `MOA clause ${i + 1}`)}
                        onRemove={() => setRows("moa_rows", data.moa_rows.filter((x) => x.id !== r.id))}
                        canRemove={data.moa_rows.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={p("प्रबन्धपत्र दफा नं.", "MOA clause no.")} required>
                            <RowTxt list="moa_rows" rowId={r.id} field="clause_no" ph="४" />
                          </Field>
                          <Field label={p("संशोधन गर्नुपर्नाको कारण", "Amendment reason")}>
                            <RowTxt list="moa_rows" rowId={r.id} field="reason" ph="नयाँ कारोबार थप्नुपर्ने भएकोले" />
                          </Field>
                          <Field label={p("साबिकको व्यवस्था (पूरा पाठ)", "Old provision (full text)")} className="sm:col-span-2">
                            <RowTxt list="moa_rows" rowId={r.id} field="old_text" ph="कम्पनीको मुख्य उद्देश्य … हुनेछ ।" />
                          </Field>
                          <Field label={p("संशोधन गरिएको व्यवस्था (पूरा पाठ)", "Amended provision (full text)")} className="sm:col-span-2">
                            <RowTxt list="moa_rows" rowId={r.id} field="new_text" ph="कम्पनीको मुख्य उद्देश्य … र … हुनेछ ।" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("MOA दफा थप्नुहोस्", "+ Add MOA Clause")} onClick={addMoaRow} />
                  </div>
                </Section>

                <Section icon="notebook" title={p("नियमावली (AOA) तथा अन्य दस्तावेज संशोधन दफाहरु", "AOA / Other Document Amendment Clauses")}
                  sub={p("नियमावली संशोधन विवरणको तुलनात्मक तालिकामा छापिन्छ ।", "Prints in the AOA comparative amendment table.")}>
                  <div className="space-y-3">
                    {data.aoa_rows.map((r, i) => (
                      <RowCard key={r.id} no={i + 1} title={p(`AOA दफा ${devDigit(i + 1)}`, `AOA clause ${i + 1}`)}
                        onRemove={() => setRows("aoa_rows", data.aoa_rows.filter((x) => x.id !== r.id))}
                        canRemove={data.aoa_rows.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={p("नियमावली / अभिलेख दफा नं.", "AOA clause no.")}>
                            <RowTxt list="aoa_rows" rowId={r.id} field="clause_no" ph="१४" />
                          </Field>
                          <Field label={p("संशोधन गर्नुपर्नाको कारण", "Amendment reason")}>
                            <RowTxt list="aoa_rows" rowId={r.id} field="reason" ph="संचालक संख्या बढाउनुपर्ने भएकोले" />
                          </Field>
                          <Field label={p("साविकको व्यवस्था (पूरा पाठ)", "Old provision (full text)")} className="sm:col-span-2">
                            <RowTxt list="aoa_rows" rowId={r.id} field="old_text" ph="कम्पनीको संचालक संख्या … जना हुनेछ ।" />
                          </Field>
                          <Field label={p("संशोधन गरिएको व्यवस्था (पूरा पाठ)", "Amended provision (full text)")} className="sm:col-span-2">
                            <RowTxt list="aoa_rows" rowId={r.id} field="new_text" ph="कम्पनीको संचालक संख्या … देखि … जना हुनेछ ।" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("AOA दफा थप्नुहोस्", "+ Add AOA Clause")} onClick={addAoaRow} />
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — अद्यावधिक पाठ तथा अन्य निकाय विवरण ═══ */}
            {step === 4 && (
              <>
                <Section icon="layers" title={p("संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ", "Amended Text Sheet")}
                  sub={p("EGM माइन्युट र CAMIS निवेदनको संलग्न ४ मा जाने एकीकृत पाठ ।", "The consolidated text that travels with the EGM minute and CAMIS attachment 4.")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("चरण ३ का दफाहरुबाट एक क्लिकमा भर्न सकिन्छ ।", "Derivable from your step-3 clause rows in one click.")}
                    </p>
                    <Btn size="sm" variant="soft" icon="list-plus" onClick={fillTextSheetFromRows}>
                      {p("दफाहरुबाट भर्नुहोस्", "Fill from clauses")}
                    </Btn>
                  </div>
                  <Field label={p("क) संशोधित प्रबन्धपत्र (Amended MOA) को अद्यावधिक दफाहरु", "क) Amended MOA full clause text")}
                    hint={p("प्रत्येक दफा नयाँ लाइनमा लेख्नुहोस् ।", "One clause per line.")}>
                    <Area k="amended_moa_full_clause" ph={"दफा ४ : कम्पनीको मुख्य उद्देश्यहरु …\nदफा ५ : …"} rows={5} />
                  </Field>
                  <Field label={p("ख) संशोधित नियमावली (Amended AOA) को अद्यावधिक दफाहरु", "ख) Amended AOA full clause text")}
                    hint={p("प्रत्येक दफा नयाँ लाइनमा लेख्नुहोस् ।", "One clause per line.")}>
                    <Area k="amended_aoa_full_clause" ph={"दफा १४ : कम्पनीको संचालक संख्या …\nदफा १५ : …"} rows={5} />
                  </Field>
                </Section>

                <Section icon="landmark" title={p("अन्य निकायमा अभिलेख अद्यावधिक विवरण", "Other Office Filing Details")}
                  sub={p("अन्तिम निवेदन पत्र यस कार्यालय/निकायका लागि तयार हुन्छ ।", "The final application is addressed to this office / authority.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कार्यालय प्रमुख", "Other office head")}>
                      <Txt k="other_office_head" ph="आन्तरिक राजस्व कार्यालय प्रमुखज्यू" />
                    </Field>
                    <Field label={p("कार्यालय / निकायको नाम", "Other office name")}>
                      <Txt k="other_office_name" ph="आन्तरिक राजस्व कार्यालय, काठमाडौं" />
                    </Field>
                    <Field label={p("कार्यालय / निकायको ठेगाना", "Other office address")} className="sm:col-span-2">
                      <Txt k="other_office_address" ph="लगानखेल, ललितपुर" />
                    </Field>
                    <Field label={p("चलानी नं.", "Other office dispatch no.")}>
                      <Txt k="other_dispatch_no" ph="११६७" />
                    </Field>
                    <Field label={p("निवेदन मिति", "Other office application date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="other_app_date" ph="२०८२ साल पुस ९" />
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
                  <ReviewGroup icon="building" title={p("कम्पनी, स्कोप र सभा", "Company, scope & meetings")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), data.company_name],
                      [p("दर्ता / PAN", "Reg. / PAN"), `${data.reg_number} · ${data.pan_number}`],
                      [p("संशोधन क्षेत्र", "Amendment scope"), data.amendment_scope_label],
                      [p("अध्यक्ष (पद)", "Chairperson (role)"), `${data.chairperson_name} (${data.chairperson_role})`],
                      [p("बैठक / EGM मिति", "Board / EGM date"), `${data.board_meeting_date} · ${data.egm_date}`],
                      [p("CAMIS चलानी / मिति", "CAMIS dispatch / date"), `${data.camis_dispatch_no} · ${data.camis_app_date}`],
                    ]} />
                  <ReviewGroup icon="users" title={p("संचालकहरुको उपस्थिति", "Directors' attendance")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("संचालक संख्या", "Directors"), `${devDigit(data.directors.length)} ${p("जना", "total")}`],
                      ...data.directors.slice(0, 4).map((d, i): [string, string] => [
                        `${p("संचालक", "Director")} ${devDigit(i + 1)}`,
                        `${d.name || "………"}${d.role ? ` (${d.role})` : ""}`,
                      ]),
                    ]} />
                  <ReviewGroup icon="user-check" title={p("शेयरधनी र संशोधन दफा", "Shareholders & clauses")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("शेयरधनी संख्या", "Shareholders"), `${devDigit(data.shareholders.length)} ${p("जना", "total")}`],
                      ...data.shareholders.slice(0, 3).map((s, i): [string, string] => [
                        `${p("शेयरधनी", "Shareholder")} ${devDigit(i + 1)}`,
                        `${s.name || "………"} — ${s.kitta || "………"} ${p("कित्ता", "kitta")}`,
                      ]),
                      [p("MOA दफा", "MOA clauses"), `${devDigit(data.moa_rows.filter((r) => r.clause_no.trim() || r.new_text.trim()).length)} ${p("दफा", "clauses")}`],
                      [p("AOA दफा", "AOA clauses"), `${devDigit(data.aoa_rows.filter((r) => r.clause_no.trim() || r.new_text.trim()).length)} ${p("दफा", "clauses")}`],
                    ]} />
                  <ReviewGroup icon="layers" title={p("अद्यावधिक पाठ र अन्य निकाय", "Amended text & other office")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("MOA पाठ लाइन", "MOA text lines"), `${devDigit(clauseLines(data.amended_moa_full_clause).length)} ${p("लाइन", "lines")}`],
                      [p("AOA पाठ लाइन", "AOA text lines"), `${devDigit(clauseLines(data.amended_aoa_full_clause).length)} ${p("लाइन", "lines")}`],
                      [p("अन्य निकाय", "Other office"), data.other_office_name],
                      [p("चलानी / मिति", "Dispatch / date"), `${data.other_dispatch_no} · ${data.other_app_date}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको संशोधन प्याक बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page amendment pack.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("बैठक आह्वान + बोर्ड माइन्युट (संचालक उपस्थिति) + EGM माइन्युट (शेयरधनी तालिका) + MOA तालिका + AOA तालिका + अद्यावधिक पाठ + CAMIS निवेदन + अन्य निकाय निवेदन — Kalimati फन्टमा एउटै .docx मा ।",
                        "Board call + board minute (directors' attendance) + EGM minute (shareholder table) + MOA table + AOA table + amended text sheet + CAMIS application + other-office application — one .docx in Kalimati font.")}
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
                      {p("संशोधन प्याक तयार भयो", "Amendment pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </div>
    </MaCtx.Provider>
  );
}
