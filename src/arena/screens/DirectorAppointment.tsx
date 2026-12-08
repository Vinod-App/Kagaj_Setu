"use client";
/* ═══════════════════════════════════════════════════════════════
   संचालक नियुक्ति (Director Appointment & Change — संचालक गठन /
   संचालक हेरफेर, CAMIS) — dedicated visitor-driven auto-generator
   for the official Companies Act, 2063 (दफा ८६ तथा ८९) pack.

   MODE SELECTION drives STRICT DOCUMENT LINKING — only the chosen
   mode's documents are ever linked, previewed or generated:

   संचालक गठन (Formation) — ५ कागजात:
     कागजात १ — बैठक आह्वान सम्बन्धी सूचना (गठन कार्यसूची १–३)
     कागजात २ — बैठकको निर्णय (माइन्युट) with the
                 संचालकहरुको उपस्थिति table carrying ONLY
                 संचालकको नाम and संचालकको पद + गठन प्रस्ताव १–२
     कागजात ३ — नयाँ संचालक नियुक्ति पत्र (Appointment Letter)
     कागजात ४ — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
     कागजात ५ — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
                 गर्ने निवेदन पत्र (CAMIS — गठन)
     (राजीनामा स्वीकृत / पदमुक्त पत्र यो मोडमा कहिल्यै आउँदैन ।)

   संचालक हेरफेर (Change) — ६ कागजात:
     कागजात १ — बैठक आह्वान सम्बन्धी सूचना (हेरफेर कार्यसूची १–४)
     कागजात २ — बैठकको निर्णय (माइन्युट) with the
                 संचालकहरुको उपस्थिति table carrying ONLY
                 संचालकको नाम and संचालकको पद + हेरफेर प्रस्ताव १–३
     कागजात ३ — संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त
                 गरिएको पत्र (Removal / Relieving Letter)
     कागजात ४ — नयाँ संचालक नियुक्ति पत्र (Appointment Letter)
     कागजात ५ — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
     कागजात ६ — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
                 गर्ने निवेदन पत्र (CAMIS — हेरफेर)

   • चरण १ — mode selection (संचालक गठन / संचालक हेरफेर)
   • चरण २ — company, meeting & CAMIS metadata
              (Import Company selector at the top)
   • चरण ३ — dynamic directors (उपस्थिति) list with add/remove rows
              (संचालकको नाम + संचालकको पद ONLY)
   • चरण ४ — incoming & outgoing director details
              (नवनियुक्त तथा साविक संचालकको विवरण)
   • चरण ५ — review & generate
   • Live A4 preview (mode-filtered pages) with Zoom In / Zoom Out
     and Screen Fit (Fit to Screen / Fit Width) controls, Kalimati
     rendering
   • POST /api/v1/director-appointment/generate → downloadable .docx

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
   Director_Appointment_Change_CAMIS_Template; the directors array
   drives the संचालकहरुको उपस्थिति table)
   ═══════════════════════════════════════════════════════════════ */
type Mode = "formation" | "change";

interface DirectorRow {
  id: string;
  name: string;
  role: string;
}

type ScalarKey =
  /* चरण २ — company, meeting & CAMIS metadata */
  | "company_name" | "registered_address" | "reg_number" | "pan_number" | "contact_no"
  | "fiscal_year" | "notice_dispatch_no" | "notice_date"
  | "meeting_date" | "meeting_time" | "effective_date"
  | "camis_dispatch_no" | "camis_app_date"
  | "chairperson_name" | "chairperson_role"
  /* चरण ४ — नवनियुक्त (incoming) director */
  | "incoming_director_name" | "incoming_director_role" | "incoming_director_citizenship"
  | "incoming_director_address" | "incoming_director_contact" | "appt_dispatch_no"
  /* चरण ४ (हेरफेर) — साविक (outgoing) director */
  | "outgoing_director_name" | "outgoing_director_role" | "outgoing_director_citizenship"
  | "outgoing_director_address" | "director_change_reason" | "removal_dispatch_no";

interface DaForm extends Record<ScalarKey, string> {
  mode: Mode | "";
  directors: DirectorRow[];
}

type ListKey = "directors";

/* stable row ids — new rows mount, existing rows never remount */
let _uid = 0;
const uid = () => `da${++_uid}`;

const emptyDirector = (): DirectorRow => ({ id: uid(), name: "", role: "" });

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "मोड छान्नुहोस्", en: "Mode", icon: "layers" },
  { ne: "कम्पनी तथा बैठक विवरण", en: "Company & Meeting", icon: "building" },
  { ne: "संचालकहरुको उपस्थिति", en: "Directors", icon: "users" },
  { ne: "नवनियुक्त तथा साविक संचालक", en: "Directors Change", icon: "user-check" },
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
   The two modes — संचालक गठन (Formation) vs संचालक हेरफेर
   (Change). Whichever card the visitor picks STRICTLY drives which
   documents are linked, previewed and generated — the other mode's
   documents are never rendered in that flow.
   ═══════════════════════════════════════════════════════════════ */
const MODE_CARDS: {
  id: Mode;
  icon: string;
  title: { ne: string; en: string };
  sub: { ne: string; en: string };
  docs: { ne: string; en: string }[];
}[] = [
  {
    id: "formation",
    icon: "user-check",
    title: { ne: "संचालक गठन (Formation)", en: "Director Formation" },
    sub: { ne: "बोर्ड गठन / नयाँ संचालक नियुक्ति गर्ने", en: "Appoint a new director (initial / board formation)" },
    docs: [
      { ne: "बैठक आह्वान सम्बन्धी सूचना (गठन कार्यसूची)", en: "Meeting notice (formation agenda)" },
      { ne: "बैठकको निर्णय (माइन्युट) — उपस्थिति तालिका + गठन प्रस्ताव", en: "Board minute — attendance + formation resolution" },
      { ne: "नयाँ संचालक नियुक्ति पत्र (Appointment Letter)", en: "New Director Appointment Letter" },
      { ne: "मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र", en: "Consent & non-disqualification declaration" },
      { ne: "कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन (CAMIS)", en: "OCR/CAMIS filing application (formation)" },
    ],
  },
  {
    id: "change",
    icon: "arrow-left-right",
    title: { ne: "संचालक हेरफेर (Change)", en: "Director Change" },
    sub: { ne: "साविक संचालक हटाई नयाँ संचालक नियुक्त गर्ने", en: "Replace an existing director with a new one" },
    docs: [
      { ne: "बैठक आह्वान सम्बन्धी सूचना (हेरफेर कार्यसूची)", en: "Meeting notice (change agenda)" },
      { ne: "बैठकको निर्णय (माइन्युट) — उपस्थिति तालिका + हेरफेर प्रस्ताव", en: "Board minute — attendance + change resolutions" },
      { ne: "संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको पत्र", en: "Resignation accepted / relieving letter" },
      { ne: "नयाँ संचालक नियुक्ति पत्र (Appointment Letter)", en: "New Director Appointment Letter" },
      { ne: "मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र", en: "Consent & non-disqualification declaration" },
      { ne: "कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन (CAMIS)", en: "OCR/CAMIS filing application (change)" },
    ],
  },
];

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════ */
const DaCtx = createContext<{
  data: DaForm;
  set: (patch: Partial<DaForm>) => void;
  setRows: (key: ListKey, rows: DaForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(DaCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`da-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<DaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (change reason…) ─────────────────── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(DaCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`da-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<DaForm>)}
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
  const { data, setRows, issueFor } = useContext(DaCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`da-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as DaForm[ListKey])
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

interface DaView { v: DaForm; }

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
function LetterheadPrev({ v }: { v: DaView }) {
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

/* ── centered विषय line (bold, per the template) ────────────── */
const SubjectPrev = ({ text }: { text: string }) => (
  <p className="mt-2 text-center font-bold underline" style={{ fontSize: 10 }}>{text}</p>
);

/* ═══ preview १ — बैठक आह्वान सम्बन्धी सूचना ═══
   The agenda STRICTLY follows the chosen mode: संचालक गठन carries
   the formation agenda १–३, संचालक हेरफेर carries the change
   agenda १–४. */
function NoticePaper({ v }: { v: DaView }) {
  const d = v.v;
  const isFormation = d.mode === "formation";
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.notice_dispatch_no} date={d.notice_date} />
      <CenteredHeading main="बैठक आह्वान सम्बन्धी सूचना" />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>श्रीमान् संचालकज्यूहरु,</p>
      <p style={{ fontSize: 9.5 }}>{`${orDots(d.company_name)}, ${orDots(d.registered_address)} ।`}</p>
      <Body>
        {isFormation
          ? `कम्पनी ऐन, २०६३ तथा यस कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम यस कम्पनीको संचालक समितिमा नयाँ संचालक पदमा श्री ${orDots(d.incoming_director_name)} लाई नियुक्ति गर्ने लगायत संचालक गठन सम्बन्धी विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
          : `कम्पनी ऐन, २०६३ तथा यस कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम यस कम्पनीको संचालक समितिमा साविक संचालक श्री ${orDots(d.outgoing_director_name)} को पदबाट हट्ने/हेरफेर हुने तथा नयाँ संचालक पदमा श्री ${orDots(d.incoming_director_name)} लाई नियुक्ति गर्ने लगायत संचालक हेरफेर सम्बन्धी विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>बैठक बस्ने विवरणः</p>
      <p className="mt-1" style={{ fontSize: 9.5 }}>{`• बैठक मितिः ${orDots(d.meeting_date)}`}</p>
      <p style={{ fontSize: 9.5 }}>{`• समयः ${orDots(d.meeting_time)}`}</p>
      <p style={{ fontSize: 9.5 }}>{`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(d.registered_address)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>छलफलका विषयहरु (Agenda):</p>
      {isFormation ? (
        <>
          <p className="mt-1" style={{ fontSize: 9.5 }}>{`१. कम्पनी ऐन, २०६३ बमोजिम योग्यता पुगेका श्री ${orDots(d.incoming_director_name)} लाई नयाँ संचालक पदमा नियुक्ति गर्ने सम्बन्धमा ।`}</p>
          <p style={{ fontSize: 9.5 }}>२. कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा संचालक नियुक्तिको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
          <p style={{ fontSize: 9.5 }}>३. विविध ।</p>
        </>
      ) : (
        <>
          <p className="mt-1" style={{ fontSize: 9.5 }}>{`१. साविक संचालक श्री ${orDots(d.outgoing_director_name)} को संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त / हेरफेर गर्ने सम्बन्धमा ।`}</p>
          <p style={{ fontSize: 9.5 }}>{`२. कम्पनी ऐन, २०६३ बमोजिम योग्यता पुगेका श्री ${orDots(d.incoming_director_name)} लाई नयाँ संचालक पदमा नियुक्ति गर्ने सम्बन्धमा ।`}</p>
          <p style={{ fontSize: 9.5 }}>३. कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा संचालक नियुक्ति हेरफेरको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
          <p style={{ fontSize: 9.5 }}>४. विविध ।</p>
        </>
      )}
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

/* ═══ preview २ — बैठकको निर्णय (माइन्युट) ═══
   The संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद; the resolutions STRICTLY follow the chosen mode. */
function MinutePaper({ v }: { v: DaView }) {
  const d = v.v;
  const isFormation = d.mode === "formation";
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="बैठकको निर्णय (माइन्युट)"
        sub="(कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेर सम्बन्धी)"
      />
      <Body>
        {`आज मिति ${orDots(d.meeting_date)} गते समय ${orDots(d.meeting_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिस्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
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
      {isFormation ? (
        <>
          <Body>
            {`प्रस्ताव नं. १ (नयाँ संचालक नियुक्ति गर्ने निर्णय): कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेको र आवश्यक योग्यता पुगेको श्री ${orDots(d.incoming_director_name)} (नागरिकता नं. ${orDots(d.incoming_director_citizenship)}, ठेगानाः ${orDots(d.incoming_director_address)}) लाई मिति ${orDots(d.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(d.incoming_director_role)}' पदमा नियुक्ति गर्ने सर्वसम्मत निर्णय पारित गरियो ।`}
          </Body>
          <Body>
            {`प्रस्ताव नं. २ (CAMIS अनलाइन प्रणालीमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्तिको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेख अद्यावधिक गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
          </Body>
        </>
      ) : (
        <>
          <Body>
            {`प्रस्ताव नं. १ (साविक संचालक पदबाट हट्ने / हेरफेर गर्ने निर्णय): यस कम्पनीको ${orDots(d.outgoing_director_role)} पदमा कार्यरत श्री ${orDots(d.outgoing_director_name)} (नागरिकता नं. ${orDots(d.outgoing_director_citizenship)}, ठेगानाः ${orDots(d.outgoing_director_address)}) को ${orDots(d.director_change_reason)} मिति ${orDots(d.effective_date)} देखि लागू हुने गरी संचालक पदबाट हटाई/हेरफेर गरी सो पद रिक्त गर्ने सर्वसम्मत निर्णय पारित गरियो ।`}
          </Body>
          <Body>
            {`प्रस्ताव नं. २ (नयाँ संचालक नियुक्ति गर्ने निर्णय): कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेको र आवश्यक योग्यता पुगेको श्री ${orDots(d.incoming_director_name)} (नागरिकता नं. ${orDots(d.incoming_director_citizenship)}, ठेगानाः ${orDots(d.incoming_director_address)}) लाई मिति ${orDots(d.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(d.incoming_director_role)}' पदमा नियुक्ति गर्ने सर्वसम्मत निर्णय पारित गरियो ।`}
          </Body>
          <Body>
            {`प्रस्ताव नं. ३ (CAMIS अनलाइन प्रणालीमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेरको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेख अद्यावधिक गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
          </Body>
        </>
      )}
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.meeting_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ३ (हेरफेर मोड) — संचालक पदबाट राजीनामा स्वीकृत /
   पदमुक्त गरिएको पत्र ═══ */
function RemovalLetterPaper({ v }: { v: DaView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.removal_dispatch_no} date={d.meeting_date} />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>{`श्री ${orDots(d.outgoing_director_name)},`}</p>
      <p style={{ fontSize: 9.5 }}>{`ठेगानाः ${orDots(d.outgoing_director_address)},`}</p>
      <p style={{ fontSize: 9.5 }}>{`नागरिकता नं.ः ${orDots(d.outgoing_director_citizenship)} ।`}</p>
      <SubjectPrev text="विषयः संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको बारे ।" />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(d.company_name)} को मिति ${orDots(d.meeting_date)} मा बसेको बैठकको निर्णय अनुसार ${orDots(d.director_change_reason)} मिति ${orDots(d.effective_date)} देखि लागू हुने गरी तपाईंलाई यस कम्पनीको '${orDots(d.outgoing_director_role)}' पदबाट हटाइएको / पदमुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`}
      </Body>
      <Body>
        तपाईंको जिम्मामा रहेका कम्पनीका कागजात, अभिलेख वा जिन्सी सामानहरु भए कम्पनीको रजिस्टर्ड कार्यालयमा बुझाइदिनुहुन अनुरोध छ । तपाईंले हालसम्म संचालकको रुपमा पुर्‍याउनु भएको योगदानका लागि कम्पनी परिवारको तर्फबाट हार्दिक धन्यवाद ज्ञापन गर्दछौं ।
      </Body>
      <SignPair
        left={{
          head: "बुझिलिने,",
          lines: [`नामः ${orDots(d.outgoing_director_name)}`, `मितिः ${orDots(d.effective_date)}`],
        }}
        right={{
          head: "भवदीय,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name)],
        }}
      />
    </div>
  );
}

/* ═══ preview — नयाँ संचालक नियुक्ति पत्र (Appointment Letter) ═══ */
function AppointmentLetterPaper({ v }: { v: DaView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.appt_dispatch_no} date={d.meeting_date} />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>{`श्री ${orDots(d.incoming_director_name)},`}</p>
      <p style={{ fontSize: 9.5 }}>{`ठेगानाः ${orDots(d.incoming_director_address)},`}</p>
      <p style={{ fontSize: 9.5 }}>{`नागरिकता नं.ः ${orDots(d.incoming_director_citizenship)} ।`}</p>
      <SubjectPrev text="विषयः संचालक पदमा नियुक्ति गरिएको बारे ।" />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(d.company_name)} को मिति ${orDots(d.meeting_date)} मा बसेको बैठकको निर्णय अनुसार कम्पनी ऐन, २०६३ तथा कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम तपाईंलाई मिति ${orDots(d.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(d.incoming_director_role)}' पदमा नियुक्ति गरिएको व्यहोरा सहर्ष जानकारी गराइन्छ ।`}
      </Body>
      <Body>
        कम्पनी ऐन, २०६३, प्रबन्धपत्र तथा नियमावली बमोजिम संचालकको हैसियतले कम्पनीको हित, सुशासन र विकासका लागि सक्रिय भूमिका निर्वाह गर्नुहुनेछ भन्ने विश्वास लिएका छौं ।
      </Body>
      <SignPair
        left={{ head: "(कम्पनीको छाप)", lines: [] }}
        right={{
          head: "नियुक्ति प्रदान गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name)],
        }}
      />
    </div>
  );
}

/* ═══ preview — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
   (no letterhead — addressed to the board) ═══ */
function ConsentPaper({ v }: { v: DaView }) {
  const d = v.v;
  return (
    <div>
      <CenteredHeading main="मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र" mt={false} />
      <p className="mt-1 text-center font-bold" style={{ fontSize: 9.5 }}>(कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम संचालक पदमा नियुक्तिको लागि)</p>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>श्रीमान् संचालक समिति,</p>
      <p style={{ fontSize: 9.5 }}>{`${orDots(d.company_name)}, ${orDots(d.registered_address)} ।`}</p>
      <Body>
        {`म तपसिलमा दस्तखत गर्ने ${orDots(d.incoming_director_address)} बस्ने नागरिकता नं. ${orDots(d.incoming_director_citizenship)} भएको श्री ${orDots(d.incoming_director_name)} ले यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को मिति ${orDots(d.meeting_date)} को बैठकको निर्णय अनुसार मिति ${orDots(d.effective_date)} देखि लागू हुने गरी मलाई '${orDots(d.incoming_director_role)}' पदमा नियुक्त गरिएकोमा सो पद स्वीकार गरी कामकाज गर्न मेरो पूर्ण मञ्जुरी रहेको व्यहोरा अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>स्वघोषणाः</p>
      <Body>१. म कम्पनी ऐन, २०६३ को दफा ८९ बमोजिम संचालक पदमा नियुक्त हुन अयोग्य ठहरिएको छैन ।</Body>
      <Body>२. म यस कम्पनीको प्रबन्धपत्र, नियमावली तथा प्रचलित नेपाली कानून बमोजिम संचालकको कर्तव्य, अधिकार तथा जिम्मेवारी इमान्दारीपूर्वक पालना गर्नेछु ।</Body>
      <Body>३. उल्लिखित व्यहोरा साँचो र सही छ; कुनै व्यहोरा झुठा वा गलत ठहरिएमा प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछु ।</Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>नवनियुक्त संचालकको विवरणः</p>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          <tr>
            <td className="w-[38%] border border-black px-1.5 py-[3px] font-bold" style={{ fontSize: 9 }}>नाम</td>
            <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(d.incoming_director_name)}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px] font-bold" style={{ fontSize: 9 }}>नागरिकता नं.</td>
            <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(d.incoming_director_citizenship)}</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[3px] font-bold" style={{ fontSize: 9 }}>सम्पर्क नं.</td>
            <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(d.incoming_director_contact)}</td>
          </tr>
        </tbody>
      </table>
      <SignPair
        left={{ head: "", lines: [] }}
        right={{
          head: "मञ्जुरीनामा तथा स्वघोषणा गर्ने,",
          lines: [`दस्तखतः ${SIGN_DOTS.slice(0, 24)}`, `नामः ${orDots(d.incoming_director_name)}`, `मितिः ${orDots(d.effective_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ अन्तिम पृष्ठ — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा
   पेश गर्ने निवेदन पत्र (CAMIS अभिलेख) — the विषय, body and
   संलग्न कागजात list all STRICTLY follow the chosen mode ═══ */
function CamisPaper({ v }: { v: DaView }) {
  const d = v.v;
  const isFormation = d.mode === "formation";
  return (
    <div>
      <LetterheadPrev v={v} />
      <DispatchPrev fiscal={d.fiscal_year} dispatchNo={d.camis_dispatch_no} date={d.camis_app_date} />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>श्रीमान् रजिष्ट्रारज्यू,</p>
      <p style={{ fontSize: 9.5 }}>कम्पनी रजिष्ट्रारको कार्यालय,</p>
      <p style={{ fontSize: 9.5 }}>त्रिपुरेश्वर, काठमाडौं ।</p>
      <SubjectPrev text="विषयः कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेरको विवरण अद्यावधिक (CAMIS) गरिपाउँ ।" />
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>महोदय,</p>
      <Body>
        {isFormation
          ? `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} को मिति ${orDots(d.meeting_date)} मा बसेको बैठकको निर्णय अनुसार कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेका श्री ${orDots(d.incoming_director_name)} (ना.प्र.नं. ${orDots(d.incoming_director_citizenship)}, ठेगानाः ${orDots(d.incoming_director_address)}) लाई मिति ${orDots(d.effective_date)} देखि लागू हुने गरी नयाँ ${orDots(d.incoming_director_role)} पदमा नियुक्ति गरिएको छ ।`
          : `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(d.reg_number)} (PAN नं. ${orDots(d.pan_number)}) मा दर्ता रहेको यस ${orDots(d.company_name)} को मिति ${orDots(d.meeting_date)} मा बसेको बैठकको निर्णय अनुसार साविक ${orDots(d.outgoing_director_role)} श्री ${orDots(d.outgoing_director_name)} (ना.प्र.नं. ${orDots(d.outgoing_director_citizenship)}) लाई मिति ${orDots(d.effective_date)} देखि पदबाट हटाइ/हेरफेर गरी नयाँ ${orDots(d.incoming_director_role)} पदमा श्री ${orDots(d.incoming_director_name)} (ना.प्र.नं. ${orDots(d.incoming_director_citizenship)}, ठेगानाः ${orDots(d.incoming_director_address)}) लाई नियुक्ति गरिएको छ ।`}
      </Body>
      <Body>
        तसर्थ, कम्पनी ऐन, २०६३ तथा कम्पनी निर्देशिका बमोजिम आवश्यक कागजातहरु संलग्न गरी CAMIS अनलाइन प्रणाली मार्फत यो निवेदन पेश गरेको छु । नियमानुसार दस्तुर बुझी संचालक नियुक्ति हेरफेरको अभिलेख अद्यावधिक गरिदिनुहुन सादर अनुरोध गर्दछु ।
      </Body>
      <p className="mt-1 font-bold" style={{ fontSize: 9.5 }}>संलग्न कागजातहरुः</p>
      {isFormation ? (
        <>
          <p style={{ fontSize: 9 }}>१. संचालक नियुक्तिको निर्णय भएको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।</p>
          <p style={{ fontSize: 9 }}>२. नवनियुक्त संचालकको नियुक्ति पत्रको प्रतिलिपि – १/१ थान ।</p>
          <p style={{ fontSize: 9 }}>३. नवनियुक्त संचालकको मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र – १ थान ।</p>
          <p style={{ fontSize: 9 }}>४. नवनियुक्त संचालकको नागरिकता प्रमाणपत्रको प्रतिलिपि – १ थान ।</p>
          <p style={{ fontSize: 9 }}>५. अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक विवरणको प्रतिलिपि – १ थान ।</p>
        </>
      ) : (
        <>
          <p style={{ fontSize: 9 }}>१. संचालक नियुक्ति हेरफेरको निर्णय भएको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।</p>
          <p style={{ fontSize: 9 }}>२. साविक संचालक पदमुक्त/हटेको पत्र तथा नवनियुक्त संचालकको नियुक्ति पत्रको प्रतिलिपि – १/१ थान ।</p>
          <p style={{ fontSize: 9 }}>३. नवनियुक्त संचालकको मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र – १ थान ।</p>
          <p style={{ fontSize: 9 }}>४. नवनियुक्त संचालकको नागरिकता प्रमाणपत्रको प्रतिलिपि – १ थान ।</p>
          <p style={{ fontSize: 9 }}>५. अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक विवरणको प्रतिलिपि – १ थान ।</p>
        </>
      )}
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
   Component — the 5-step wizard (mode → company → directors →
   incoming & outgoing → review & generate)
   ═══════════════════════════════════════════════════════════════ */
export default function DirectorAppointment({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<DaForm>(() => {
    const bs = todayBs();
    return {
      /* चरण १ — mode (chosen on the first step) */
      mode: "",
      /* चरण २ — company, meeting & CAMIS metadata */
      company_name: "",
      registered_address: "",
      reg_number: "",
      pan_number: "",
      contact_no: "",
      fiscal_year: devDigit(bs.year),
      notice_dispatch_no: "",
      notice_date: formatBsFull(bs),
      meeting_date: formatBsFull(bs),
      meeting_time: "बिहान ११:०० बजे",
      effective_date: formatBsFull(bs),
      camis_dispatch_no: "",
      camis_app_date: formatBsFull(bs),
      chairperson_name: "",
      chairperson_role: "अध्यक्ष",
      /* चरण ३ — संचालकहरुको उपस्थिति */
      directors: [emptyDirector(), emptyDirector(), emptyDirector()],
      /* चरण ४ — नवनियुक्त (incoming) director */
      incoming_director_name: "",
      incoming_director_role: "संचालक",
      incoming_director_citizenship: "",
      incoming_director_address: "",
      incoming_director_contact: "",
      appt_dispatch_no: "",
      /* चरण ४ (हेरफेर) — साविक (outgoing) director */
      outgoing_director_name: "",
      outgoing_director_role: "संचालक",
      outgoing_director_citizenship: "",
      outgoing_director_address: "",
      director_change_reason: "",
      removal_dispatch_no: "",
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

  const set = (patch: Partial<DaForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: DaForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators ─────────────────────────────────── */
  const addDirector = () => setRows("directors", [...data.directors, emptyDirector()]);

  /* ── Import Company: fill the company, chairperson and the
       संचालकहरुको उपस्थिति list straight from the system records —
       the incoming / outgoing director fields stay untouched and
       everything remains editable afterwards ─────────────────── */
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
    /* चरण १ — mode */
    if (!data.mode) list.push({ key: "mode", msg: p("पहिले संचालक गठन वा संचालक हेरफेर मोड छान्नुहोस्", "Pick संचालक गठन or संचालक हेरफेर first") });
    /* चरण २ — company & meeting */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिस्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्ष / हस्ताक्षरकर्ताको नाम आवश्यक छ", "Chairperson / signatory name is required") });
    /* चरण ३ — directors */
    if (!data.directors.some((d) => d.name.trim()))
      list.push({ key: `directors:${data.directors[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक संचालकको नाम आवश्यक छ", "At least one director name is required") });
    /* चरण ४ — incoming director (both modes) + outgoing (हेरफेर) */
    if (!data.incoming_director_name.trim())
      list.push({ key: "incoming_director_name", msg: p("नवनियुक्त संचालकको नाम आवश्यक छ", "The incoming director's name is required") });
    if (data.mode === "change" && !data.outgoing_director_name.trim())
      list.push({ key: "outgoing_director_name", msg: p("हेरफेर मोडमा साविक संचालकको नाम आवश्यक छ", "In संचालक हेरफेर mode the outgoing director's name is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key === "mode") return 1;
    if (key.startsWith("directors:")) return 3;
    if (key.startsWith("incoming_director") || key === "appt_dispatch_no") return 4;
    if (key.startsWith("outgoing_director") || key === "director_change_reason" || key === "removal_dispatch_no") return 4;
    return 2;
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
    document.getElementById(`da-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = stepIssues.find((i) => stepOwns(i.key, step));
    if (hit) {
      setShowErrors(true);
      toast(hit.msg, "warn");
      if (hit.key !== "mode") reveal(hit.key);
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
        "meeting_date", "meeting_time", "effective_date",
        "camis_dispatch_no", "camis_app_date",
        "chairperson_name", "chairperson_role",
        "incoming_director_name", "incoming_director_role", "incoming_director_citizenship",
        "incoming_director_address", "incoming_director_contact", "appt_dispatch_no",
        "outgoing_director_name", "outgoing_director_role", "outgoing_director_citizenship",
        "outgoing_director_address", "director_change_reason", "removal_dispatch_no",
      ];
      const payload: Record<string, unknown> = { mode: data.mode };
      for (const k of scalarKeys) payload[k] = data[k];
      payload.directors = data.directors.map(({ id: _id, ...r }) => r);

      const res = await fetch(apiUrl("/director-appointment/generate"), {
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
          openServicePaywall({ slug: "director-appointment", amount: j402.error.details.amount_npr ?? 0, title: "Director Appointment", titleNe: "संचालक नियुक्ति" });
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
      const name = m ? decodeURIComponent(m[1]) : "Sanchalak_Niyukti_CAMIS_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("संचालक नियुक्ति (CAMIS) प्याक तयार भयो — डाउनलोड सुरु भयो", "Director Appointment (CAMIS) pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: DaView = { v: { ...data } };
  const isFormation = data.mode === "formation";
  const paperCount = data.mode ? (isFormation ? 5 : 6) : 0;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];
  const modeCard = MODE_CARDS.find((m) => m.id === data.mode);

  /* the preview pages — STRICTLY the chosen mode's documents */
  const previewPages: { label: string; el: React.ReactNode }[] = data.mode
    ? isFormation
      ? [
          { label: p("बैठक आह्वान सूचना (गठन)", "Meeting notice (formation)"), el: <NoticePaper v={view} /> },
          { label: p("बैठकको निर्णय (माइन्युट)", "Board minute"), el: <MinutePaper v={view} /> },
          { label: p("नयाँ संचालक नियुक्ति पत्र", "Appointment letter"), el: <AppointmentLetterPaper v={view} /> },
          { label: p("मञ्जुरीनामा तथा स्वघोषणा पत्र", "Consent & declaration"), el: <ConsentPaper v={view} /> },
          { label: p("कम्पनी रजिष्ट्रार निवेदन (CAMIS)", "OCR/CAMIS application"), el: <CamisPaper v={view} /> },
        ]
      : [
          { label: p("बैठक आह्वान सूचना (हेरफेर)", "Meeting notice (change)"), el: <NoticePaper v={view} /> },
          { label: p("बैठकको निर्णय (माइन्युट)", "Board minute"), el: <MinutePaper v={view} /> },
          { label: p("पदबाट राजीनामा स्वीकृत / पदमुक्त पत्र", "Resignation / relieving letter"), el: <RemovalLetterPaper v={view} /> },
          { label: p("नयाँ संचालक नियुक्ति पत्र", "Appointment letter"), el: <AppointmentLetterPaper v={view} /> },
          { label: p("मञ्जुरीनामा तथा स्वघोषणा पत्र", "Consent & declaration"), el: <ConsentPaper v={view} /> },
          { label: p("कम्पनी रजिष्ट्रार निवेदन (CAMIS)", "OCR/CAMIS application"), el: <CamisPaper v={view} /> },
        ]
    : [];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <DaCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes daStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.da-step-anim{animation:daStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.da-step-anim{animation:none}}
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
            {p("संचालक नियुक्ति प्याक (गठन / हेरफेर — CAMIS)", "Director Appointment & Change Pack (CAMIS)")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर", "Office of the Company Registrar")}</Badge>
            <Badge tone="brand">{p("कम्पनी ऐन, २०६३ — दफा ८६ र ८९", "Companies Act, 2063 — S.86 & 89")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            {data.mode ? (
              <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            ) : null}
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
          <div key={step} className="da-step-anim space-y-4">

            {/* ═══ चरण १ — मोड छान्नुहोस् (संचालक गठन / संचालक हेरफेर) ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("मोड छान्नुहोस् — संचालक गठन वा संचालक हेरफेर", "Pick a mode — Formation or Change")}
                  sub={p("छानेको मोडअनुसारका कागजातहरु मात्र जोडिन्छन् र बनाइन्छन् — अर्को मोडका कागजात कहिल्यै आउँदैनन् ।", "ONLY the chosen mode's documents are linked and generated — the other mode's documents never appear.")}>
                  <div className="grid gap-3 md:grid-cols-2">
                    {MODE_CARDS.map((m) => {
                      const selected = data.mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => set({ mode: m.id })}
                          aria-pressed={selected}
                          className={cn(
                            "rounded-2xl border p-4 text-left transition-all duration-300 hover:-translate-y-0.5",
                            selected
                              ? "border-transparent bg-gradient-to-br from-violet-600/10 to-blue-500/10 shadow-[0_18px_40px_-18px_var(--shadow-a)] ring-2 ring-[var(--brand)]"
                              : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))]"
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className={cn(
                              "flex h-10 w-10 items-center justify-center rounded-xl",
                              selected ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]"
                            )}>
                              <Icon n={m.icon} className="h-5 w-5" />
                            </span>
                            {selected && (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full grad-fill text-white">
                                <Icon n="check" className="h-3.5 w-3.5" sw={2.6} />
                              </span>
                            )}
                          </span>
                          <p className="mt-3 font-display text-[15px] font-extrabold text-[var(--ink)]">{p(m.title.ne, m.title.en)}</p>
                          <p className="mt-0.5 text-[11.5px] text-[var(--ks-muted)]">{p(m.sub.ne, m.sub.en)}</p>
                          <ul className="mt-3 space-y-1.5">
                            {m.docs.map((doc, i) => (
                              <li key={doc.ne} className="flex items-start gap-2 text-[11px] leading-snug text-[var(--ink-soft,var(--ink))]">
                                <span className={cn(
                                  "mt-[1px] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md text-[9.5px] font-bold",
                                  selected ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]"
                                )}>{devDigit(i + 1)}</span>
                                {p(doc.ne, doc.en)}
                              </li>
                            ))}
                          </ul>
                        </button>
                      );
                    })}
                  </div>
                  {showErrors && !data.mode && (
                    <p className="rounded-lg border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
                      {p("अघि बढ्न संचालक गठन वा संचालक हेरफेर मध्ये एक मोड छान्नुहोस् ।", "Pick संचालक गठन or संचालक हेरफेर before continuing.")}
                    </p>
                  )}
                </Section>

                {modeCard && (
                  <Section icon="badge" title={p("छानिएको मोड", "Selected mode")}
                    sub={p("अर्को चरणमा कम्पनी र बैठकको विवरण भरिन्छ । कुनै बेला फर्केर मोड फेर्न सकिन्छ ।", "Next: the company & meeting details. You can come back and switch the mode anytime.")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{p(modeCard.title.ne, modeCard.title.en)}</Badge>
                      <span className="text-[12px] font-semibold text-[var(--ink)]">
                        {`${devDigit(modeCard.docs.length)} ${p("कागजात जोडिनेछन्", "documents will be linked")}`}
                      </span>
                    </div>
                  </Section>
                )}
              </>
            )}

            {/* ═══ चरण २ — कम्पनी, बैठक तथा CAMIS विवरण ═══ */}
            {step === 2 && (
              <>
                {/* Import Company — auto-fill from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनीबाट नाम, ठेगाना, दर्ता नं., PAN, अध्यक्ष र संचालकहरु स्वतः भरिन्छ — नवनियुक्त तथा साविक संचालकका विवरण भने आफैं भर्नुहोस्; सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Auto-fills the company, chairperson and directors from your saved records — the incoming / outgoing director fields stay yours to fill. Everything stays editable.")}>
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

                <Section icon="timer" title={p("बैठक तथा CAMIS निवेदन मिति विवरण", "Meeting & CAMIS Filing Dates")}
                  sub={p("बैठक आह्वान सूचना, माइन्युट, नियुक्ति / पदमुक्त पत्र र कम्पनी रजिष्ट्रारको निवेदन पत्रमा छापिन्छ ।", "Prints in the notice, minute, the appointment / relieving letter and the OCR/CAMIS application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सूचना चलानी नं.", "Notice dispatch no.")}>
                      <Txt k="notice_dispatch_no" ph="१२३" />
                    </Field>
                    <Field label={p("सूचना मिति", "Notice date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="notice_date" ph="२०८२ साल मंसिर २ गते" />
                    </Field>
                    <Field label={p("बैठक मिति", "Meeting date")}>
                      <Txt k="meeting_date" ph="२०८२ साल मंसिर ९ गते" />
                    </Field>
                    <Field label={p("बैठक समय", "Meeting time")}>
                      <Txt k="meeting_time" ph="बिहान ११:०० बजे" />
                    </Field>
                    <Field label={p("लागू मिति (Effective date)", "Effective date")}
                      hint={p("नियुक्ति / हेरफेर लागू हुने मिति ।", "The date the appointment / change takes effect.")}>
                      <Txt k="effective_date" ph="२०८२ साल मंसिर १५ गते" />
                    </Field>
                    <Field label={p("CAMIS चलानी नं.", "CAMIS dispatch no.")}>
                      <Txt k="camis_dispatch_no" ph="१२७" />
                    </Field>
                    <Field label={p("CAMIS निवेदन मिति", "CAMIS application date")}>
                      <Txt k="camis_app_date" ph="२०८२ साल मंसिर १० गते" />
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

            {/* ═══ चरण ३ — संचालकहरुको विवरण / उपस्थिति ═══ */}
            {step === 3 && (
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

            {/* ═══ चरण ४ — नवनियुक्त तथा साविक संचालकको विवरण ═══ */}
            {step === 4 && (
              <>
                <Section icon="user-check" title={p("नवनियुक्त संचालकको विवरण (आगमनरत)", "Incoming Director Details")}
                  sub={p("बैठक आह्वान सूचना, माइन्युटको प्रस्ताव, नियुक्ति पत्र, मञ्जुरीनामा र CAMIS निवेदनमा छापिन्छ ।", "Feeds the notice agenda, the minute resolution, the appointment letter, the consent declaration and the CAMIS application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("नवनियुक्त संचालकको नाम", "Incoming director name")} required>
                      <Txt k="incoming_director_name" ph="हरि प्रसाद अधिकारी" />
                    </Field>
                    <Field label={p("पद (नियुक्त हुने)", "Role / position")}>
                      <Txt k="incoming_director_role" ph="संचालक / प्रबन्ध निर्देशक" />
                    </Field>
                    <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                      <Txt k="incoming_director_citizenship" ph="६३-०१-७५-०१२३४" />
                    </Field>
                    <Field label={p("ठेगाना", "Address")}>
                      <Txt k="incoming_director_address" ph="काठमाडौं, बुढानीलकण्ठ-८" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Contact no.")}>
                      <Txt k="incoming_director_contact" ph="९८४१२३४५६७" />
                    </Field>
                    <Field label={p("नियुक्ति पत्र चलानी नं.", "Appointment dispatch no.")}>
                      <Txt k="appt_dispatch_no" ph="१२४" />
                    </Field>
                  </div>
                </Section>

                {data.mode === "change" && (
                  <Section icon="arrow-left-right" title={p("साविक संचालकको विवरण (बहिर्गमनरत)", "Outgoing Director Details")}
                    sub={p("संचालक हेरफेर मोडमा मात्र — बैठक आह्वान सूचना, माइन्युटको प्रस्ताव नं. १, पदमुक्त पत्र र CAMIS निवेदनमा छापिन्छ ।", "संचालक हेरफेर mode only — feeds the notice agenda, minute resolution 1, the relieving letter and the CAMIS application.")}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={p("साविक संचालकको नाम", "Outgoing director name")} required>
                        <Txt k="outgoing_director_name" ph="श्याम कृष्ण श्रेष्ठ" />
                      </Field>
                      <Field label={p("पद (साविक)", "Role / position")}>
                        <Txt k="outgoing_director_role" ph="संचालक / प्रबन्ध निर्देशक" />
                      </Field>
                      <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                        <Txt k="outgoing_director_citizenship" ph="११-०१-७०-०४५६७" />
                      </Field>
                      <Field label={p("ठेगाना", "Address")}>
                        <Txt k="outgoing_director_address" ph="ललितपुर, गोदावरी-४" />
                      </Field>
                      <Field label={p("पदमुक्त पत्र चलानी नं.", "Removal dispatch no.")}>
                        <Txt k="removal_dispatch_no" ph="१२६" />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field label={p("हेरफेर / पदमुक्त गर्नुपर्ने कारण (Change / Removal Reason)", "Change / removal reason")}
                          hint={p("जस्तैः राजीनामा / पदावधि समाप्त / बैठकको निर्णय", "e.g. resignation / term expiry / board decision")}>
                          <Area k="director_change_reason" ph="स्वेच्छाले राजीनामा दिएकोले" rows={2} />
                        </Field>
                      </div>
                    </div>
                  </Section>
                )}

                {data.mode === "formation" && (
                  <Card className="flex items-start gap-3 p-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]">
                      <Icon n="info" className="h-4 w-4" />
                    </span>
                    <p className="text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                      {p("संचालक गठन मोडमा साविक संचालकको पदमुक्त पत्र जोडिँदैन — नयाँ संचालक नियुक्तिका ५ कागजात मात्र बनाइन्छन् । साविक संचालक पनि फेर्नुपर्ने भए चरण १ मा फर्केर 'संचालक हेरफेर' मोड छान्नुहोस् ।",
                        "In संचालक गठन mode no relieving letter is linked — only the 5 appointment documents are generated. If an outgoing director must also be replaced, go back to step 1 and pick संचालक हेरफेर.")}
                    </p>
                  </Card>
                )}

                {!data.mode && (
                  <Section icon="layers" title={p("पहिले मोड छान्नुहोस्", "Pick a mode first")}
                    sub={p("चरण १ मा फर्केर संचालक गठन वा संचालक हेरफेर मोड छान्नुहोस् ।", "Go back to step 1 and pick Formation or Change.")}>
                    <Btn variant="outline" icon="chevron" className="[&>svg]:rotate-90" onClick={() => goTo(1)}>
                      {p("चरण १ मा फर्कनुहोस्", "Back to step 1")}
                    </Btn>
                  </Section>
                )}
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
                  <ReviewGroup icon="layers" title={p("मोड", "Mode")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("छानेको मोड", "Selected mode"), isFormation ? p("संचालक गठन (Formation)", "Formation") : p("संचालक हेरफेर (Change)", "Change")],
                      [p("जोडिने कागजात", "Linked documents"), `${devDigit(paperCount)} ${p("कागजात", "documents")}`],
                    ]} />
                  <ReviewGroup icon="building" title={p("कम्पनी तथा बैठक", "Company & meeting")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), `${data.company_name} · ${data.reg_number}`],
                      [p("ठेगाना / सम्पर्क", "Address / contact"), `${data.registered_address} · ${data.contact_no || "………"}`],
                      [p("PAN / आ.व.", "PAN / FY"), `${data.pan_number || "………"} · ${data.fiscal_year}`],
                      [p("सूचना (चलानी / मिति)", "Notice (dispatch / date)"), `${data.notice_dispatch_no || "………"} · ${data.notice_date}`],
                      [p("बैठक (मिति / समय)", "Meeting (date / time)"), `${data.meeting_date} · ${data.meeting_time}`],
                      [p("लागू मिति", "Effective date"), data.effective_date],
                      [p("CAMIS (चलानी / मिति)", "CAMIS (dispatch / date)"), `${data.camis_dispatch_no || "………"} · ${data.camis_app_date}`],
                      [p("अध्यक्ष", "Chairperson"), `${data.chairperson_name} · ${data.chairperson_role}`],
                    ]} />
                  <ReviewGroup icon="users" title={p("संचालकहरुको उपस्थिति", "Directors attendance")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("संचालक संख्या", "Directors"), `${devDigit(data.directors.filter((d) => d.name.trim()).length)} ${p("जना", "total")}`],
                      ...data.directors.slice(0, 4).map((d, i): [string, string] => [
                        `${p("संचालक", "Director")} ${devDigit(i + 1)}`,
                        `${d.name || "………"} — ${d.role || "………"}`,
                      ]),
                      ...(data.directors.length > 4 ? [[p("अन्य संचालक", "More directors"), `${devDigit(data.directors.length - 4)} ${p("थप…", "more…")}`] as [string, string]] : []),
                    ]} />
                  <ReviewGroup icon="user-check" title={p("नवनियुक्त संचालक", "Incoming director")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("नाम", "Name"), data.incoming_director_name],
                      [p("पद", "Role"), data.incoming_director_role],
                      [p("नागरिकता नं.", "Citizenship no."), data.incoming_director_citizenship],
                      [p("ठेगाना / सम्पर्क", "Address / contact"), `${data.incoming_director_address} · ${data.incoming_director_contact || "………"}`],
                      [p("नियुक्ति पत्र चलानी", "Appointment dispatch"), data.appt_dispatch_no],
                    ]} />
                  {!isFormation && (
                    <ReviewGroup icon="arrow-left-right" title={p("साविक संचालक (हेरफेर)", "Outgoing director (change)")} stepNo={4} onGo={goTo}
                      rows={[
                        [p("नाम", "Name"), data.outgoing_director_name],
                        [p("पद", "Role"), data.outgoing_director_role],
                        [p("नागरिकता नं.", "Citizenship no."), data.outgoing_director_citizenship],
                        [p("ठेगाना", "Address"), data.outgoing_director_address],
                        [p("हेरफेरको कारण", "Change reason"), data.director_change_reason],
                        [p("पदमुक्त पत्र चलानी", "Removal dispatch"), data.removal_dispatch_no],
                      ]} />
                  )}
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {data.mode
                        ? p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको ${isFormation ? "संचालक गठन" : "संचालक हेरफेर"} प्याक बनाउनुहोस् ।`,
                            `All set? Generate your ${paperCount}-page ${isFormation ? "formation" : "change"} pack.`)
                        : p("पहिले मोड छान्नुहोस् ।", "Pick a mode first.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {isFormation
                        ? p("बैठक आह्वान सूचना + माइन्युट (उपस्थिति तालिका) + नयाँ संचालक नियुक्ति पत्र + मञ्जुरीनामा तथा स्वघोषणा पत्र + कम्पनी रजिष्ट्रार निवेदन (CAMIS) — Kalimati फन्टमा एउटै .docx मा ।",
                            "Meeting notice + minute (attendance table) + appointment letter + consent declaration + OCR/CAMIS application — one .docx in Kalimati font.")
                        : p("बैठक आह्वान सूचना + माइन्युट (उपस्थिति तालिका) + संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त पत्र + नयाँ संचालक नियुक्ति पत्र + मञ्जुरीनामा तथा स्वघोषणा पत्र + कम्पनी रजिष्ट्रार निवेदन (CAMIS) — Kalimati फन्टमा एउटै .docx मा ।",
                            "Meeting notice + minute (attendance table) + relieving letter + appointment letter + consent declaration + OCR/CAMIS application — one .docx in Kalimati font.")}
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
              {data.mode
                ? <Badge tone="muted">{`A4 · Kalimati ×${devDigit(paperCount)}`}</Badge>
                : <Badge tone="muted">{p("मोड छान्दा पृष्ठहरु देखिन्छन्", "Pages appear once a mode is picked")}</Badge>}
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
              {data.mode ? (
                <div style={{ zoom }} className="min-w-[620px] space-y-5">
                  {previewPages.map((pg, i) => (
                    <Paper key={`${pg.label}-${i}`} label={`${p("पृष्ठ", "Page")} ${devDigit(i + 1)} — ${pg.label}`}>
                      {pg.el}
                    </Paper>
                  ))}
                </div>
              ) : (
                <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--line)] p-6 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] text-[var(--brand-fg)]">
                    <Icon n="layers" className="h-6 w-6" />
                  </span>
                  <p className="text-[13px] font-bold text-[var(--ink)]">
                    {p("मोड छान्नुहोस् — संचालक गठन वा संचालक हेरफेर", "Pick a mode — Formation or Change")}
                  </p>
                  <p className="max-w-[380px] text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                    {p("छानेको मोडअनुसारका मात्र कागजातहरु यहाँ लाइभ पूर्वावलोकनमा देखिन्छन् र त्यही कागजातहरु मात्र .docx मा बनाइन्छन् ।",
                      "Only the chosen mode's documents appear in this live preview — and only those documents are generated into the .docx.")}
                  </p>
                </div>
              )}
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
                      {p("संचालक नियुक्ति प्याक तयार भयो", "Director Appointment pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </DaCtx.Provider>
  );
}
