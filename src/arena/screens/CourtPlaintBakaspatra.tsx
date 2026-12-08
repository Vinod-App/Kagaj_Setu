"use client";
/* ═══════════════════════════════════════════════════════════════
   Court Plaint & Bakaspatra (अदालती फारिसी / बकसपत्र) —
   dedicated visitor-driven auto-generator for the official Court
   Plaint & Bakaspatra suite, built as a 5-step wizard format
   process (स्टेपर + प्रगति पट्टी):

     चरण १ — अदालत, मुद्दा तथा फाइलिङ विवरण   (Import Company +
                                              court, case, malpot,
                                              bakaspatra-type,
                                              claim / fee, filing
                                              date & lawyer)
     चरण २ — वादी, प्रतिवादी तथा
              वारेसको विवरण                  (plaintiff, defendants
                                              १–२, वारेस (Power of
                                              Attorney) and
                                              witnesses १–२)
     चरण ३ — दाता, ग्रहीता तथा
              वडा सिफारिस विवरण              (bakaspatra donor /
                                              donee KYC, deed
                                              clauses and the ward
                                              recommendation
                                              fields)
     चरण ४ — तपसिल — जग्गाको विवरण          (dynamic land / kitta
                                              rows — serial,
                                              district/palika/ward,
                                              old VDC, sheet,
                                              kitta, area, four
                                              boundaries)
     चरण ५ — समीक्षा र डाउनलोड               (review groups,
                                              pending-issue
                                              control + generate
                                              the .docx)

   The generated pack mirrors the Court_Plaint_Bakaspatra_Dynamic_
   Template.docx — अदालतमा पेश गर्ने फिरादपत्र (with the
   वादी/प्रतिवादी party boxes, बुँदा १–७ and the तपसिल land
   schedule table), वारेसनामा पत्र (Power of Attorney — दफा १४४),
   अदालतमा पेश गर्ने प्रतिउत्तरपत्र (Written Statement), मालपोत
   कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift) and स्थानीय
   तह (वडा कार्यालय) को बकसपत्र सिफारिस तथा चारकिल्ला/नाता
   प्रमाणित निवेदन — every page carrying the right/left thumbprint
   (औंठाको छाप) boxes.

   • Import Company: a visitor with saved companies applies one to
     the chosen party role (वादी / प्रतिवादी १ / प्रतिवादी २ / दाता /
     ग्रहीता) and the company's directors pre-fill the वारेस and
     साक्षी names — every field stays editable afterwards.
   • Live A4 preview mirrors the Kalimati .docx page for page,
     with Zoom In / Zoom Out (percentage) and Screen Fit
     (Fit to Screen / Fit Width) controls on the preview pane.
   • POST /api/v1/court-plaint-bakaspatra/generate → .docx download
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { useMyCompanies, useCompanyProfile } from "@/lib/api/doc-hooks";
import { todayBs, formatBsFull, toNepaliDigits, BS_MONTHS_NE } from "@/lib/doc-engine";

/* ═══════════════════════════════════════════════════════════════
   Types — the form contract (mirrors every {{placeholder}} of the
   Court_Plaint_Bakaspatra_Dynamic_Template.docx; the properties
   array drives the two तपसिल land schedule tables)
   ═══════════════════════════════════════════════════════════════ */
interface PropertyRow {
  id: string;
  sn: string;
  local_level: string;
  old_vdc: string;
  sheet_no: string;
  kitta_no: string;
  area: string;
  four_boundaries: string;
}

type ScalarKey =
  /* step १ — court, case & filing metadata */
  | "court_name" | "court_address" | "fiscal_year" | "case_subject"
  | "case_reg_no" | "malpot_office_address"
  | "family_relationship" | "ancestor_name"
  | "deed_reg_date" | "deed_reg_no" | "bakaspatra_type" | "knowledge_date"
  | "dispute_specific_ground" | "claimed_share_ratio"
  | "claim_amount_numeric" | "claim_amount_words"
  | "court_fee_amount" | "reply_fee_amount"
  | "filing_year" | "filing_month" | "filing_day" | "filing_day_of_week" | "filing_date"
  | "lawyer_name" | "lawyer_bar_no"
  /* step २ — plaintiff, defendants, वारेस & witnesses */
  | "plaintiff_grandfather" | "plaintiff_father" | "plaintiff_district"
  | "plaintiff_local_level" | "plaintiff_ward" | "plaintiff_age"
  | "plaintiff_name" | "plaintiff_cit_no" | "plaintiff_phone"
  | "def1_district" | "def1_local_level" | "def1_ward" | "def1_father" | "def1_age" | "def1_name"
  | "def2_grandfather" | "def2_district" | "def2_local_level" | "def2_ward"
  | "def2_father" | "def2_age" | "def2_name" | "def2_cit_no"
  | "attorney_district" | "attorney_local_level" | "attorney_ward"
  | "attorney_father" | "attorney_age" | "attorney_name" | "attorney_cit_no" | "attorney_phone"
  | "wit1_district" | "wit1_address" | "wit1_age" | "wit1_name"
  | "wit2_district" | "wit2_address" | "wit2_age" | "wit2_name"
  /* step ३ — donor, donee & ward recommendation */
  | "donor_grandfather" | "donor_father" | "donor_district"
  | "donor_local_level" | "donor_ward" | "donor_age" | "donor_name"
  | "donor_cit_no" | "donor_cit_date" | "donor_cit_district" | "donor_pan" | "donor_phone"
  | "donor_donee_relation"
  | "donee_grandfather" | "donee_father" | "donee_district"
  | "donee_local_level" | "donee_ward" | "donee_age" | "donee_name"
  | "donee_cit_no" | "donee_cit_date" | "donee_cit_district"
  | "property_source_type" | "effective_clause_text"
  | "municipality_name" | "ward_no" | "ward_address" | "ward_app_date";

interface CpForm extends Record<ScalarKey, string> {
  properties: PropertyRow[];
}

type ListKey = "properties";

/* stable row ids — new rows mount, existing rows never remount */
let _uid = 0;
const uid = () => `p${++_uid}`;

const emptyProperty = (sn: string): PropertyRow => ({
  id: uid(), sn, local_level: "", old_vdc: "", sheet_no: "", kitta_no: "", area: "", four_boundaries: "",
});

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "अदालत तथा मुद्दा विवरण", en: "Court & Case", icon: "scale" },
  { ne: "वादी, प्रतिवादी तथा वारेस", en: "Parties & Attorney", icon: "users" },
  { ne: "दाता, ग्रहीता तथा वडा", en: "Donor, Donee & Ward", icon: "handshake" },
  { ne: "तपसिल — जग्गाको विवरण", en: "Land Schedule", icon: "map" },
  { ne: "समीक्षा र डाउनलोड", en: "Review & Generate", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* the Nepali weekday (रोज) for the इति line */
const NE_WEEKDAYS = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"];

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / RowTxt / Section / Paper, the five preview papers, the
   StepperBar and the review widgets all live at module scope (one
   stable identity for the whole session); the inputs read the live
   form binding through CpCtx and the preview papers read a CpView
   snapshot, so keystrokes only re-render — they never remount, and
   the caret never jumps or vanishes. */
const CpCtx = createContext<{
  data: CpForm;
  set: (patch: Partial<CpForm>) => void;
  setRows: (key: ListKey, rows: CpForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(CpCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`cp-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<CpForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (dispute ground / effective clause) ── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(CpCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`cp-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<CpForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── bound dynamic-row input (land / kitta rows) — keyed by
       stable row id ──────────────────────────────────────────── */
function RowTxt({ list, rowId, field, ph, className }: {
  list: ListKey; rowId: string; field: string; ph?: string; className?: string;
}) {
  const { data, setRows, issueFor } = useContext(CpCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`cp-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as CpForm[ListKey])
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

interface CpView { v: CpForm; }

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

/* ── the दायाँ (Right) / बायाँ (Left) औंठाको छाप boxes (preview) ── */
function ThumbBoxes() {
  const box = (label: string) => (
    <div className="border border-black px-1.5 py-2 text-center">
      <div aria-hidden className="h-10" />
      <p className="font-bold" style={{ fontSize: 9 }}>{label}</p>
    </div>
  );
  return (
    <div className="mt-3 grid grid-cols-2 border border-black">
      <div className="border-r border-black">{box("दायाँ (Right)")}</div>
      {box("बायाँ (Left)")}
    </div>
  );
}

/* ── the श्रीमान् न्यायाधीशज्यूको इजलास court header (preview) ── */
function CourtHeader({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 12 }}>श्रीमान् न्यायाधीशज्यूको इजलास</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 11 }}>{`${orDots(d.court_name)}, ${orDots(d.court_address)}`}</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 10.5 }}>{`साल ${orDots(d.fiscal_year)} को देवानी दायर नं. ${orDots(d.case_reg_no)}`}</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{`मुद्दाः ${orDots(d.case_subject)}`}</p>
    </div>
  );
}

/* ── the वादी / प्रतिवादी party boxes — the court plaint's bordered
       party block with the right-edge count column (preview) ──── */
function PartyRow({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <td className="w-[88%] border border-black px-1.5 py-[3px] text-justify align-middle" style={{ fontSize: 9 }}>{children}</td>
      <td className="w-[12%] border border-black px-1.5 py-[3px] text-center align-middle font-bold" style={{ fontSize: 9 }}>१</td>
    </tr>
  );
}

function PartyBox({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <table className="mt-2 w-full border-collapse">
      <tbody>
        <PartyRow>
          {`वादी (Plaintiff): ${orDots(d.plaintiff_grandfather)} को नाति/नातिनी, ${orDots(d.plaintiff_father)} को छोरा/छोरी, जिल्ला ${orDots(d.plaintiff_district)}, ${orDots(d.plaintiff_local_level)} वडा नं. ${orDots(d.plaintiff_ward)} बस्ने वर्ष ${orDots(d.plaintiff_age)} को ${orDots(d.plaintiff_name)} (ना.प्र.नं. ${orDots(d.plaintiff_cit_no)}, सम्पर्क नं. ${orDots(d.plaintiff_phone)})`}
        </PartyRow>
        <PartyRow>
          <span className="block">प्रतिवादी (Defendants):</span>
          <span className="block">{`१. जिल्ला ${orDots(d.def1_district)}, ${orDots(d.def1_local_level)} वडा नं. ${orDots(d.def1_ward)} बस्ने ${orDots(d.def1_father)} को छोरा/छोरी वर्ष ${orDots(d.def1_age)} को ${orDots(d.def1_name)}`}</span>
        </PartyRow>
        <PartyRow>
          {`१२. ${orDots(d.def2_grandfather)} को नाति/नातिनी, ${orDots(d.def2_father)} को छोरा/छोरी, जिल्ला ${orDots(d.def2_district)}, ${orDots(d.def2_local_level)} वडा नं. ${orDots(d.def2_ward)} बस्ने वर्ष ${orDots(d.def2_age)} को ${orDots(d.def2_name)} (ना.प्र.नं. ${orDots(d.def2_cit_no)})`}
        </PartyRow>
        <PartyRow>{`१३. मालपोत कार्यालय, ${orDots(d.malpot_office_address)}`}</PartyRow>
      </tbody>
    </table>
  );
}

/* ── the तपसिल 7-column land schedule table (preview) ────────── */
function LandTh({ children, w }: { children: React.ReactNode; w: string }) {
  return (
    <td className={`border border-black px-1 py-[3px] text-center font-bold ${w}`} style={{ background: "#E2E8F0", fontSize: 8.5 }}>{children}</td>
  );
}

function LandTd({ children, w, center }: { children: React.ReactNode; w: string; center?: boolean }) {
  return (
    <td className={`border border-black px-1 py-[3px] ${w} ${center ? "text-center" : ""}`} style={{ fontSize: 8.5 }}>{children}</td>
  );
}

function LandTable({ v }: { v: CpView }) {
  return (
    <table className="mt-1 w-full border-collapse">
      <tbody>
        <tr>
          <LandTh w="w-[8%]">क्र.सं.</LandTh>
          <LandTh w="w-[18%]">जिल्ला / पा. / वडा</LandTh>
          <LandTh w="w-[15%]">साविक गा.वि.स./वडा</LandTh>
          <LandTh w="w-[11%]">सिट नं.</LandTh>
          <LandTh w="w-[12%]">कित्ता नं.</LandTh>
          <LandTh w="w-[14%]">क्षेत्रफल (रो./बि.)</LandTh>
          <LandTh w="w-[22%]">कैफियत / चारकिल्ला</LandTh>
        </tr>
        {v.v.properties.map((r) => (
          <tr key={r.id}>
            <LandTd w="w-[8%]" center>{orDots(r.sn)}</LandTd>
            <LandTd w="w-[18%]">{orDots(r.local_level)}</LandTd>
            <LandTd w="w-[15%]">{orDots(r.old_vdc)}</LandTd>
            <LandTd w="w-[11%]" center>{orDots(r.sheet_no)}</LandTd>
            <LandTd w="w-[12%]" center>{orDots(r.kitta_no)}</LandTd>
            <LandTd w="w-[14%]" center>{orDots(r.area)}</LandTd>
            <LandTd w="w-[22%]">{orDots(r.four_boundaries)}</LandTd>
          </tr>
        ))}
      </tbody>
    </table>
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

/* ═══ preview १ — अदालतमा पेश गर्ने फिरादपत्र (Court Plaint) ═══ */
function CourtPlaintPaper({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <div>
      <CourtHeader v={v} />
      <PartyBox v={v} />
      <Body>म फिरादी निम्नलिखित व्यहोराको फिरादपत्र लिई श्रीमान् समक्ष उपस्थित भएको छुः</Body>
      <Body>
        {`१. (नाता तथा हकभोगको विवरण): म फिरादी र प्रतिवादी नं. १ तथा २ बीच ${orDots(d.family_relationship)} नाता सम्बन्ध रहेको छ । मूल पुर्खा स्व. ${orDots(d.ancestor_name)} का नाममा दर्ता स्रेस्ता कायम रहेको तपसिल बमोजिमको जग्गा सगोलको पैतृक / अंशबण्डा नभएको सम्पत्ति हो ।`}
      </Body>
      <Body>
        {`२. (विवादित बकसपत्र लिखतको विवरण): विपक्षी प्रतिवादी नं. १ ले म फिरादीको हक हिस्सा लाग्ने सगोलको पैतृक सम्पत्ति म फिरादीको मञ्जुरी बेगर गैरकानूनी तवरले प्रतिवादी नं. २ का नाममा मालपोत कार्यालय ${orDots(d.malpot_office_address)} बाट मिति ${orDots(d.deed_reg_date)} मा रजिष्ट्रेशन नं. ${orDots(d.deed_reg_no)} को ${orDots(d.bakaspatra_type)} (बकसपत्र) लिखत पारित गरी दिए/लिएको रहेछ । उक्त कार्य मिति ${orDots(d.knowledge_date)} मा नक्कल सारी हेर्दा मात्र थाहा जानकारी हुन आयो ।`}
      </Body>
      <Body>
        {`३. (कानूनी आधार तथा बदर हुनुपर्ने कारण): मुलुकी देवानी संहिता, २०७४ को परिच्छेद १० (बकसपत्र सम्बन्धी व्यवस्था, दफा ४०२–४१३) तथा परिच्छेद ११ (अंशबण्डा सम्बन्धी व्यवस्था) बमोजिम सगोलको अंसियारको मञ्जुरी बिना सम्पूर्ण पैतृक सम्पत्ति वा आफ्नो हकभन्दा बढी सम्पत्ति बकसपत्र दिन नपाउने स्पष्ट कानूनी व्यवस्था छ । साथै ${orDots(d.dispute_specific_ground)} भएकोले उक्त रजिष्ट्रेशन नं. ${orDots(d.deed_reg_no)} को बकसपत्र लिखत प्रारम्भदेखि नै बदरभागी छ ।`}
      </Body>
      <Body>
        {`४. (मागदाबी / फिराद जिकिर): अतः मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा ९५ बमोजिम हदम्याद भित्रै फिराद गर्न आएको छु । विपक्षीहरु बीच मिति ${orDots(d.deed_reg_date)} मा रजिष्ट्रेशन नं. ${orDots(d.deed_reg_no)} बाट पारित भएको बकसपत्र लिखत बदर गरी सो लिखतका आधारमा प्रतिवादी नं. २ का नाममा भएको दाखिल खारेज / नामसारी समेत बदर गरी तपसिलको जग्गामा म फिरादीको ${orDots(d.claimed_share_ratio)} हक कायम गरी दर्ता स्रेस्ता अद्यावधिक गरिदिनुहुन सादर अनुरोध गर्दछु ।`}
      </Body>
      <Body>
        {`५. (बिगो तथा कोर्ट फी विवरण): विवादित जग्गाको थैली / मूल्याङ्कन बिगो रू. ${orDots(d.claim_amount_numeric)}/– (अक्षरेपी ${orDots(d.claim_amount_words)}) कायम गरी मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा ६९ बमोजिम लाग्ने कोर्ट फी रू. ${orDots(d.court_fee_amount)}/– यसै फिरादपत्र साथ दाखिला गरेको छु ।`}
      </Body>
      <Body>
        ६. (प्रमाण तथा साक्षी विवरण): यस फिरादपत्रको व्यहोरा समर्थन गर्न मालपोत कार्यालयबाट प्रमाणित बकसपत्र लिखतको नक्कल, जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा), नागरिकता प्रमाणपत्र, नाता प्रमाणित पत्र तथा साक्षीहरुको नाम–ठेगाना यसै साथ संलग्न राखेको छु ।
      </Body>
      <Body>
        ७. माथि लेखिएको व्यहोरा ठीक साँचो छ; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरी पेश गरेको छु ।
      </Body>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>तपसिल (विवादित / बकसपत्र लिखतमा उल्लेखित जग्गाको विवरण)</p>
      <LandTable v={v} />
      <Body>
        {`इति संवत् ${orDots(d.filing_year)} साल ${orDots(d.filing_month)} महिना ${orDots(d.filing_day)} गते रोज ${orDots(d.filing_day_of_week)} शुभम् ।`}
      </Body>
      <Body>
        {`लेखनदास / कानून व्यवसायीको नाम र प्रमाणपत्र नं.: ${orDots(d.lawyer_name)} (बार नं. ${orDots(d.lawyer_bar_no)})`}
      </Body>
      <SignPair
        left={{
          head: "फिरादीको सहीछाप,",
          lines: [`नाम: ${orDots(d.plaintiff_name)}`, "(दायाँ / बायाँ औंठाको छाप तल)"],
        }}
        right={{ head: "", lines: [] }}
      />
      <ThumbBoxes />
    </div>
  );
}

/* ═══ preview २ — वारेसनामा पत्र (Power of Attorney — दफा १४४) ══ */
function PoaPaper({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <div>
      <CenteredHeading main="वारेसनामा पत्र (Power of Attorney)" sub="(मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा १४४ बमोजिम अदालतमा मुद्दा पैरवी गर्न दिइएको वारेसनामा)" />
      <Body>
        {`लिखितम् ${orDots(d.plaintiff_grandfather)} को नाति/नातिनी, ${orDots(d.plaintiff_father)} को छोरा/छोरी, जिल्ला ${orDots(d.plaintiff_district)}, ${orDots(d.plaintiff_local_level)} वडा नं. ${orDots(d.plaintiff_ward)} बस्ने वर्ष ${orDots(d.plaintiff_age)} को ${orDots(d.plaintiff_name)} (ना.प्र.नं. ${orDots(d.plaintiff_cit_no)}) आगे श्रीमान् न्यायाधीशज्यूको इजलास ${orDots(d.court_name)}, ${orDots(d.court_address)} मा म फिरादी भई प्रतिवादी ${orDots(d.def1_name)} समेत उपर दायर गरेको '${orDots(d.case_subject)}' मुद्दामा म आफैं प्रत्येक तारेखमा अदालतमा उपस्थित हुन नसक्ने भएकोले जिल्ला ${orDots(d.attorney_district)}, ${orDots(d.attorney_local_level)} वडा नं. ${orDots(d.attorney_ward)} बस्ने ${orDots(d.attorney_father)} को छोरा/छोरी वर्ष ${orDots(d.attorney_age)} को ${orDots(d.attorney_name)} (ना.प्र.नं. ${orDots(d.attorney_cit_no)}, सम्पर्क नं. ${orDots(d.attorney_phone)}) लाई मेरो तर्फबाट तारेख लिने, फिराद/निवेदन/प्रमाण पेश गर्ने, साक्षी बकाउने, मिलापत्र वा पुनरावेदन गर्ने समेतका सम्पूर्ण कानूनी काम–कारबाही गर्न मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा १४४ बमोजिम वारेस नियुक्त गरी यो वारेसनामा लेखी दिएँ । निज वारेसले मेरो तर्फबाट गरेका सम्पूर्ण काम–कारबाही म आफैंले गरे सरह मान्य हुनेछ भनी राजीखुशीसाथ सहीछाप गरेको छु ।`}
      </Body>
      <SignPair
        left={{
          head: "वारेस मुकरर गरी लिने (वारेस) को सहीछापः",
          lines: [`नाम: ${orDots(d.attorney_name)}`, `ठेगाना: ${orDots(d.attorney_local_level)}-${orDots(d.attorney_ward)}`],
        }}
        right={{
          head: "वारेस मुकरर गरी दिने (पक्ष) को सहीछापः",
          lines: [`नाम: ${orDots(d.plaintiff_name)}`, `मितिः ${orDots(d.filing_date)}`],
        }}
      />
      <p className="mt-3 font-bold" style={{ fontSize: 9.5 }}>साक्षीहरु (Witnesses):</p>
      <p className="mt-1" style={{ fontSize: 9 }}>
        {`१. जिल्ला ${orDots(d.wit1_district)}, ${orDots(d.wit1_address)} बस्ने वर्ष ${orDots(d.wit1_age)} को ${orDots(d.wit1_name)} (दस्तखत: ..........................)`}
      </p>
      <p className="mt-0.5" style={{ fontSize: 9 }}>
        {`२. जिल्ला ${orDots(d.wit2_district)}, ${orDots(d.wit2_address)} बस्ने वर्ष ${orDots(d.wit2_age)} को ${orDots(d.wit2_name)} (दस्तखत: ..........................)`}
      </p>
      <ThumbBoxes />
    </div>
  );
}

/* ═══ preview ३ — प्रतिउत्तरपत्र (Written Statement) ══════════ */
function WrittenStatementPaper({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <div>
      <CourtHeader v={v} />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10 }}>
        {`प्रतिवादी ${orDots(d.def2_grandfather)} को नाति/नातिनी, ${orDots(d.def2_father)} को छोरा/छोरी, जिल्ला ${orDots(d.def2_district)}, ${orDots(d.def2_local_level)} वडा नं. ${orDots(d.def2_ward)} बस्ने वर्ष ${orDots(d.def2_age)} को ${orDots(d.def2_name)} (ना.प्र.नं. ${orDots(d.def2_cit_no)}) को प्रतिउत्तरपत्र (Written Statement)`}
      </p>
      <Body>
        {`१. (फिराद दाबीको खण्डन): विपक्षी वादीले म प्रतिवादी समेत उपर मिति ${orDots(d.deed_reg_date)} को रजिष्ट्रेशन नं. ${orDots(d.deed_reg_no)} को बकसपत्र लिखत बदर गरिपाउँ भनी दायर गरेको फिरादपत्रको व्यहोरा सरासर झुठा, कपोलकल्पित तथा कानून विपरीत भएकोले अस्वीकार गर्दछु ।`}
      </Body>
      <Body>
        {`२. (कानूनी स्वामित्व तथा बकसपत्रको वैधता): विवादित जग्गा दाता ${orDots(d.def1_name)} को एकलौटी निजी आर्जन / बण्डा भई पाएको स्वआर्जनको सम्पत्ति हो । मुलुकी देवानी संहिता, २०७४ को दफा ४०२ र ४०४ बमोजिम आफ्नो निजी आर्जन वा बण्डा भई पाएको सम्पत्ति आफ्नो खुशीराजीले जसलाई पनि बकसपत्र दिन पाउने दाताको पूर्ण कानूनी अधिकार रहेको छ । सोही अधिकार प्रयोग गरी दाताले होस ठेगानमा रही मालपोत कार्यालय ${orDots(d.malpot_office_address)} बाट रीतपूर्वक रजिष्ट्रेशन पास गरी म प्रतिवादीलाई बकसपत्र दिनुभएको हो ।`}
      </Body>
      <Body>
        ३. (हदम्याद तथा भोगचलन): उक्त बकसपत्र पारित भएपश्चात् म प्रतिवादीको नाममा दाखिल खारेज भई जग्गाधनी प्रमाणपुर्जा समेत बनी मेरो शान्तिपूर्ण भोगचलन कायम छ । साथै वादीले हदम्याद नघाई बदनियतपूर्वक दायर गरेको फिराद खारेजभागी छ ।
      </Body>
      <Body>
        {`४. (प्रतिउत्तर जिकिर): अतः वादीको झुठा फिराद दाबी खारेज गरी मिति ${orDots(d.deed_reg_date)} को रजिष्ट्रेशन नं. ${orDots(d.deed_reg_no)} को बकसपत्र लिखत सदर कायम राखी म प्रतिवादीलाई झुठा मुद्दाको झन्झटबाट फुर्सद दिलाई पाउँ भनी प्रतिउत्तर फी रू. ${orDots(d.reply_fee_amount)}/– साथ पेश गरेको छु ।`}
      </Body>
      <Body>
        {`इति संवत् ${orDots(d.filing_year)} साल .................... महिना .......... गते रोज .......... शुभम् ।`}
      </Body>
      <SignPair
        left={{
          head: "प्रतिउत्तरवालाको दस्तखत:",
          lines: [`नाम: ${orDots(d.def2_name)}`, "(औंठाको छाप तल)"],
        }}
        right={{ head: "", lines: [] }}
      />
      <ThumbBoxes />
    </div>
  );
}

/* ═══ preview ४ — बकसपत्र लिखत (Deed of Gift) ═════════════════ */
function DeedOfGiftPaper({ v }: { v: CpView }) {
  const d = v.v;
  return (
    <div>
      <CenteredHeading main="मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift)" sub="(मुलुकी देवानी संहिता, २०७४ को परिच्छेद १०, दफा ४०२–४१३ तथा जग्गा (नापजाँच) ऐन बमोजिम)" />
      <Body>
        {`श्री मालपोत कार्यालय, ${orDots(d.malpot_office_address)} मार्फत रजिष्ट्रेशन पारित हुने गरी लिखत गरिदिएको बकसपत्रः`}
      </Body>
      <Body>
        {`१. (बकसपत्र दिने दाताको विवरण): ${orDots(d.donor_grandfather)} को नाति/नातिनी, ${orDots(d.donor_father)} को छोरा/छोरी, जिल्ला ${orDots(d.donor_district)}, ${orDots(d.donor_local_level)} वडा नं. ${orDots(d.donor_ward)} बस्ने वर्ष ${orDots(d.donor_age)} को ${orDots(d.donor_name)} (ना.प्र.नं. ${orDots(d.donor_cit_no)}, जारी मिति ${orDots(d.donor_cit_date)}, जारी जिल्ला ${orDots(d.donor_cit_district)}, PAN नं. ${orDots(d.donor_pan)}) आगे ।`}
      </Body>
      <Body>
        {`२. (बकसपत्र पाउने ग्रहीताको विवरण): मेरो ${orDots(d.donor_donee_relation)} नाता पर्ने ${orDots(d.donee_grandfather)} को नाति/नातिनी, ${orDots(d.donee_father)} को छोरा/छोरी, जिल्ला ${orDots(d.donee_district)}, ${orDots(d.donee_local_level)} वडा नं. ${orDots(d.donee_ward)} बस्ने वर्ष ${orDots(d.donee_age)} को ${orDots(d.donee_name)} (ना.प्र.नं. ${orDots(d.donee_cit_no)}, जारी मिति ${orDots(d.donee_cit_date)}, जारी जिल्ला ${orDots(d.donee_cit_district)}) लाई ।`}
      </Body>
      <Body>
        {`३. (बकसपत्रको प्रकृति तथा स्वामित्व): मेरा नाममा मालपोत कार्यालय ${orDots(d.malpot_office_address)} मा दर्ता स्रेस्ता कायम भई मेरो एकलौटी हकभोग चलनमा रहेको र मलाई ${orDots(d.property_source_type)} बाट प्राप्त भएको तपसिलमा लेखिएको जग्गा म दाताको कसैको करकाप, जालसाज वा दबाब बिना मेरो पूर्ण होस ठेगानमा रही स्वेच्छाले तपाइँ ग्रहीता ${orDots(d.donee_name)} ले मेरो सेवा–टहल तथा पालनपोषण गरे बापत / स्नेहपूर्वक ${orDots(d.bakaspatra_type)} (हालैको बकसपत्र / शेषपछिको बकसपत्र) गरी यो लिखत गरिदिएको छु ।`}
      </Body>
      <Body>
        {`४. (थैली / मूल्याङ्कन विवरण): उल्लिखित जग्गाको मालपोत कार्यालयबाट निर्धारित न्यूनतम मूल्याङ्कन अनुसार थैली बिगो रू. ${orDots(d.claim_amount_numeric)}/– (अक्षरेपी ${orDots(d.claim_amount_words)}) कायम गरी नियमानुसार लाग्ने रजिष्ट्रेशन दस्तुर दाखिला गरिएको छ ।`}
      </Body>
      <Body>
        {`५. (हक हस्तान्तरण तथा दायित्व): ${orDots(d.effective_clause_text)} यस जग्गामा अन्य कसैको हकदाबी, बैंक धितो वा रोक्का छैन; भएमा म दाता स्वयंले व्यहोर्नेछु भनी साक्षीहरुको रोहबरमा राजीखुशीसाथ सहीछाप गरी यो बकसपत्र लिखत मालपोत कार्यालय समक्ष पेश गरेको छु ।`}
      </Body>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>तपसिल (बकसपत्र दिइएको जग्गाको विवरण)</p>
      <LandTable v={v} />
      <SignPair
        left={{
          head: "बकसपत्र लिने (ग्रहीता) को सहीछापः",
          lines: [`नाम: ${orDots(d.donee_name)}`, "(दायाँ / बायाँ औंठाको छाप)"],
        }}
        right={{
          head: "बकसपत्र दिने (दाता) को सहीछापः",
          lines: [`नाम: ${orDots(d.donor_name)}`, "(दायाँ / बायाँ औंठाको छाप)"],
        }}
      />
      <p className="mt-3 font-bold" style={{ fontSize: 9.5 }}>साक्षीहरु (Witnesses) तथा लिखत लेख्ने:</p>
      <p className="mt-1" style={{ fontSize: 9 }}>
        {`१. साक्षी: जिल्ला ${orDots(d.wit1_district)}, ${orDots(d.wit1_address)} बस्ने वर्ष ${orDots(d.wit1_age)} को ${orDots(d.wit1_name)} (दस्तखत: ..........................)`}
      </p>
      <p className="mt-0.5" style={{ fontSize: 9 }}>
        {`२. साक्षी: जिल्ला ${orDots(d.wit2_district)}, ${orDots(d.wit2_address)} बस्ने वर्ष ${orDots(d.wit2_age)} को ${orDots(d.wit2_name)} (दस्तखत: ..........................)`}
      </p>
      <p className="mt-0.5" style={{ fontSize: 9 }}>
        {`३. लिखत मस्यौदा गर्ने: ${orDots(d.lawyer_name)} (प्रमाणपत्र नं. ${orDots(d.lawyer_bar_no)}) | मितिः ${orDots(d.deed_reg_date)}`}
      </p>
      <ThumbBoxes />
    </div>
  );
}

/* ═══ preview ५ — वडा कार्यालय बकसपत्र सिफारिस निवेदन ════════ */
function WardRecommendationPaper({ v }: { v: CpView }) {
  const d = v.v;
  const first = d.properties[0];
  return (
    <div>
      <p className="text-right font-bold" style={{ fontSize: 9.5 }}>{`मितिः ${orDots(d.ward_app_date)}`}</p>
      <p className="mt-1 font-bold" style={{ fontSize: 10 }}>श्रीमान् वडा अध्यक्षज्यू,</p>
      <p style={{ fontSize: 10 }}>{`${orDots(d.municipality_name)},`}</p>
      <p style={{ fontSize: 10 }}>{`${orDots(d.ward_no)} नं. वडा कार्यालय, ${orDots(d.ward_address)} ।`}</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 10 }}>
        विषयः बकसपत्र लिखत पारित प्रयोजनको लागि घर/बाटो, चारकिल्ला तथा नाता प्रमाणित सिफारिस गरिपाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा जिल्ला ${orDots(d.donor_district)}, ${orDots(d.municipality_name)} वडा नं. ${orDots(d.ward_no)} स्थायी ठेगाना भई बस्ने म निवेदक ${orDots(d.donor_name)} (ना.प्र.नं. ${orDots(d.donor_cit_no)}) का नाममा मालपोत कार्यालय ${orDots(d.malpot_office_address)} मा दर्ता स्रेस्ता कायम रहेको तहाँ वडा नं. ${orDots(d.ward_no)} अन्तर्गत पर्ने सिट नं. ${orDots(first?.sn === "" ? "" : first?.sheet_no ?? "")}, कित्ता नं. ${orDots(first?.kitta_no ?? "")}, क्षेत्रफल ${orDots(first?.area ?? "")} भएको जग्गा मेरो ${orDots(d.donor_donee_relation)} नाता पर्ने ${orDots(d.donee_name)} (ना.प्र.नं. ${orDots(d.donee_cit_no)}) लाई ${orDots(d.bakaspatra_type)} लिखत मार्फत रजिष्ट्रेशन पास गरी दिनुपर्ने भएको छ । चालु आ.व. ${orDots(d.fiscal_year)} सम्मको तिर्नुपर्ने सम्पूर्ण मालपोत / सम्पत्ति कर चुक्ता गरिसकेकोले मालपोत कार्यालय ${orDots(d.malpot_office_address)} मा पेश गर्न घर/बाटोको अवस्था, चारकिल्ला विवरण तथा दाता–ग्रहीता बीचको नाता प्रमाणित सिफारिस पत्र प्रदान गरिदिनुहुन आवश्यक कागजातहरु संलग्न राखी सादर अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 9 }}>१. जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा) र चालु आ.व. को मालपोत / सम्पत्ति कर तिरेको रसिद – १/१ थान ।</p>
      <p style={{ fontSize: 9 }}>२. बकसपत्र दिने दाता र लिने ग्रहीताको नेपाली नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      <p style={{ fontSize: 9 }}>३. नापि नक्सा / ट्रेस नक्सा र दाता–ग्रहीता बीचको नाता खुल्ने कागजातको प्रतिलिपि – १/१ थान ।</p>
      <SignPair
        left={{
          head: "निवेदक (दाता) को दस्तखत:",
          lines: [`नामः ${orDots(d.donor_name)}`, `ठेगानाः ${orDots(d.municipality_name)}-${orDots(d.ward_no)}`, `सम्पर्क नं.ः ${orDots(d.donor_phone)}`],
        }}
        right={{ head: "", lines: [] }}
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
type ImportRole = "plaintiff" | "def1" | "def2" | "donor" | "donee";

const ROLE_FIELDS: Record<ImportRole, {
  label: string; name: ScalarKey; local: ScalarKey; ward: ScalarKey; cit?: ScalarKey; district?: ScalarKey;
}> = {
  plaintiff: { label: "वादी", name: "plaintiff_name", local: "plaintiff_local_level", ward: "plaintiff_ward", cit: "plaintiff_cit_no", district: "plaintiff_district" },
  def1: { label: "प्रतिवादी नं. १", name: "def1_name", local: "def1_local_level", ward: "def1_ward", district: "def1_district" },
  def2: { label: "प्रतिवादी नं. २", name: "def2_name", local: "def2_local_level", ward: "def2_ward", cit: "def2_cit_no", district: "def2_district" },
  donor: { label: "दाता", name: "donor_name", local: "donor_local_level", ward: "donor_ward", cit: "donor_cit_no", district: "donor_district" },
  donee: { label: "ग्रहीता", name: "donee_name", local: "donee_local_level", ward: "donee_ward", cit: "donee_cit_no", district: "donee_district" },
};

export default function CourtPlaintBakaspatra({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<CpForm>(() => {
    const bs = todayBs();
    return {
      /* step १ defaults */
      court_name: "",
      court_address: "",
      fiscal_year: devDigit(bs.year),
      case_subject: "",
      case_reg_no: "",
      malpot_office_address: "",
      family_relationship: "बुबा–छोरा",
      ancestor_name: "",
      deed_reg_date: "",
      deed_reg_no: "",
      bakaspatra_type: "हालैको बकसपत्र",
      knowledge_date: "",
      dispute_specific_ground: "",
      claimed_share_ratio: "१/३ (एक तिहाइ)",
      claim_amount_numeric: "",
      claim_amount_words: "",
      court_fee_amount: "",
      reply_fee_amount: "",
      filing_year: devDigit(bs.year),
      filing_month: BS_MONTHS_NE[bs.month - 1] ?? "असार",
      filing_day: devDigit(bs.day),
      filing_day_of_week: NE_WEEKDAYS[new Date().getDay()],
      filing_date: formatBsFull(bs),
      lawyer_name: "",
      lawyer_bar_no: "",
      /* step २ */
      plaintiff_grandfather: "", plaintiff_father: "", plaintiff_district: "",
      plaintiff_local_level: "", plaintiff_ward: "", plaintiff_age: "",
      plaintiff_name: "", plaintiff_cit_no: "", plaintiff_phone: "",
      def1_district: "", def1_local_level: "", def1_ward: "", def1_father: "", def1_age: "", def1_name: "",
      def2_grandfather: "", def2_district: "", def2_local_level: "", def2_ward: "",
      def2_father: "", def2_age: "", def2_name: "", def2_cit_no: "",
      attorney_district: "", attorney_local_level: "", attorney_ward: "",
      attorney_father: "", attorney_age: "", attorney_name: "", attorney_cit_no: "", attorney_phone: "",
      wit1_district: "", wit1_address: "", wit1_age: "", wit1_name: "",
      wit2_district: "", wit2_address: "", wit2_age: "", wit2_name: "",
      /* step ३ */
      donor_grandfather: "", donor_father: "", donor_district: "",
      donor_local_level: "", donor_ward: "", donor_age: "", donor_name: "",
      donor_cit_no: "", donor_cit_date: "", donor_cit_district: "", donor_pan: "", donor_phone: "",
      donor_donee_relation: "छोरा",
      donee_grandfather: "", donee_father: "", donee_district: "",
      donee_local_level: "", donee_ward: "", donee_age: "", donee_name: "",
      donee_cit_no: "", donee_cit_date: "", donee_cit_district: "",
      property_source_type: "पैतृक सम्पत्तिबाट",
      effective_clause_text: "यो बकसपत्र लिखत दर्ता भएदेखि तत्काल लागू हुनेछ ।",
      municipality_name: "", ward_no: "", ward_address: "",
      ward_app_date: formatBsFull(bs),
      /* step ४ */
      properties: [emptyProperty("१")],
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
  const [importRole, setImportRole] = useState<ImportRole>("plaintiff");
  const [pendingImport, setPendingImport] = useState(false);
  const profileQ = useCompanyProfile(selCompanyId || null);

  const set = (patch: Partial<CpForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: CpForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators ─────────────────────────────────── */
  const addProperty = () =>
    setRows("properties", [...data.properties, emptyProperty(devDigit(data.properties.length + 1))]);

  /* ── Import Company: apply the picked company to the chosen
       party role and pre-fill the वारेस / साक्षी names from the
       company's directors — everything stays editable ────────── */
  const applyCompanyImport = useCallback((profile: {
    company: {
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; district: string | null; municipality: string | null;
      ward_no: number | null; street_address: string | null;
    };
    directors: { full_name: string; position: string | null }[];
  }) => {
    const c = profile.company;
    const f = ROLE_FIELDS[importRole];
    const cName = (c.name_ne || c.name_en) || "";
    const dirs = profile.directors ?? [];
    setData((d) => ({
      ...d,
      /* the chosen party role gets the company identity */
      [f.name]: cName || d[f.name],
      [f.local]: c.municipality || d[f.local],
      [f.ward]: c.ward_no != null ? devDigit(String(c.ward_no)) : d[f.ward],
      ...(f.cit ? { [f.cit]: c.registration_no || c.pan_vat_no || d[f.cit] } : {}),
      ...(f.district && c.district ? { [f.district]: c.district } : {}),
      /* directors pre-fill the वारेस and साक्षी names — only when
         empty, never clobbering what the visitor already typed */
      attorney_name: d.attorney_name || dirs[0]?.full_name || "",
      wit1_name: d.wit1_name || dirs[1]?.full_name || "",
      wit2_name: d.wit2_name || dirs[2]?.full_name || "",
    }));
    toast(
      p(`कम्पनी "${ROLE_FIELDS[importRole].label}" पक्षमा आयात भयो — अब मिलाउनुहोस्`, `Company applied to the ${ROLE_FIELDS[importRole].label} party — review & edit anything`),
      "ok"
    );
  }, [importRole, p, toast]);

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
    /* चरण १ — court & case */
    if (!data.court_name.trim()) list.push({ key: "court_name", msg: p("अदालतको नाम आवश्यक छ", "Court name is required") });
    if (!data.case_subject.trim()) list.push({ key: "case_subject", msg: p("मुद्दाको विषय आवश्यक छ", "Case subject is required") });
    /* चरण २ — plaintiff */
    if (!data.plaintiff_name.trim()) list.push({ key: "plaintiff_name", msg: p("वादीको नाम आवश्यक छ", "Plaintiff name is required") });
    /* चरण ३ — donor (the bakaspatra's core party) */
    if (!data.donor_name.trim()) list.push({ key: "donor_name", msg: p("दाताको नाम आवश्यक छ", "Donor name is required") });
    if (!data.donee_name.trim()) list.push({ key: "donee_name", msg: p("ग्रहीताको नाम आवश्यक छ", "Donee name is required") });
    /* चरण ४ — at least one kitta row */
    if (!data.properties.some((r) => r.kitta_no.trim() || r.local_level.trim()))
      list.push({ key: `properties:${data.properties[0]?.id ?? ""}:kitta_no`, msg: p("कम्तीमा एउटा जग्गाको कित्ता नं. वा ठेगाना आवश्यक छ", "At least one land row needs a kitta no. or address") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key.startsWith("properties:")) return 4;
    if (["plaintiff_name", "plaintiff_father", "plaintiff_district", "plaintiff_local_level", "plaintiff_ward",
      "plaintiff_age", "plaintiff_grandfather", "plaintiff_cit_no", "plaintiff_phone",
      "def1_name", "def2_name", "attorney_name", "wit1_name", "wit2_name"].includes(key)) return 2;
    if (["donor_name", "donee_name"].includes(key)) return 3;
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
    document.getElementById(`cp-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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
        "court_name", "court_address", "fiscal_year", "case_subject", "case_reg_no",
        "malpot_office_address", "family_relationship", "ancestor_name",
        "deed_reg_date", "deed_reg_no", "bakaspatra_type", "knowledge_date",
        "dispute_specific_ground", "claimed_share_ratio",
        "claim_amount_numeric", "claim_amount_words", "court_fee_amount", "reply_fee_amount",
        "filing_year", "filing_month", "filing_day", "filing_day_of_week", "filing_date",
        "lawyer_name", "lawyer_bar_no",
        "plaintiff_grandfather", "plaintiff_father", "plaintiff_district",
        "plaintiff_local_level", "plaintiff_ward", "plaintiff_age",
        "plaintiff_name", "plaintiff_cit_no", "plaintiff_phone",
        "def1_district", "def1_local_level", "def1_ward", "def1_father", "def1_age", "def1_name",
        "def2_grandfather", "def2_district", "def2_local_level", "def2_ward",
        "def2_father", "def2_age", "def2_name", "def2_cit_no",
        "attorney_district", "attorney_local_level", "attorney_ward",
        "attorney_father", "attorney_age", "attorney_name", "attorney_cit_no", "attorney_phone",
        "wit1_district", "wit1_address", "wit1_age", "wit1_name",
        "wit2_district", "wit2_address", "wit2_age", "wit2_name",
        "donor_grandfather", "donor_father", "donor_district",
        "donor_local_level", "donor_ward", "donor_age", "donor_name",
        "donor_cit_no", "donor_cit_date", "donor_cit_district", "donor_pan", "donor_phone",
        "donor_donee_relation",
        "donee_grandfather", "donee_father", "donee_district",
        "donee_local_level", "donee_ward", "donee_age", "donee_name",
        "donee_cit_no", "donee_cit_date", "donee_cit_district",
        "property_source_type", "effective_clause_text",
        "municipality_name", "ward_no", "ward_address", "ward_app_date",
      ];
      const payload: Record<string, unknown> = {};
      for (const k of scalarKeys) payload[k] = data[k];
      payload.properties = data.properties.map(({ id: _id, ...r }) => r);

      const res = await fetch(apiUrl("/court-plaint-bakaspatra/generate"), {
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
          openServicePaywall({ slug: "court-plaint", amount: j402.error.details.amount_npr ?? 0, title: "Court Plaint (फारिसी / बकसपत्र)", titleNe: "अदालती फारिसी / बकसपत्र" });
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
      const name = m ? decodeURIComponent(m[1]) : "Court_Plaint_Bakaspatra_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("फारिसी / बकसपत्र प्याक तयार भयो — डाउनलोड सुरु भयो", "Court pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: CpView = { v: { ...data } };
  const paperCount = 5;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the documents this service prints (step १ overview + labels) */
  const packDocs: [string, string][] = [
    [p("अदालतमा पेश गर्ने फिरादपत्र", "Court Plaint"), p("वादी / प्रतिवादी party box + बुँदा १–७ + तपसिल जग्गा तालिका + औंठाको छाप", "Plaintiff/defendant party boxes + clauses 1–7 + land schedule + thumbprint boxes")],
    [p("वारेसनामा पत्र (दफा १४४)", "Power of Attorney (§144)"), p("वारेस / पक्ष सहीछाप + साक्षी १–२ + औंठाको छाप", "Attorney/party signatures + witnesses 1–2 + thumbprint boxes")],
    [p("प्रतिउत्तरपत्र (Written Statement)", "Written Statement"), p("प्रतिवादीको खण्डन बुँदा १–४ + प्रतिउत्तर फी", "Defendant's reply clauses 1–4 + reply fee")],
    [p("बकसपत्र लिखत (Deed of Gift)", "Deed of Gift"), p("दाता / ग्रहीता बुँदा १–५ + तपसिल तालिका + साक्षी तथा लिखत लेख्ने", "Donor/donee clauses 1–5 + land schedule + witnesses & drafter")],
    [p("वडा कार्यालय सिफारिस निवेदन", "Ward recommendation"), p("चारकिल्ला / नाता प्रमाणित सिफारिस + संलग्न १–३", "Four-boundaries/relationship recommendation + attachments 1–3")],
  ];

  /* the five preview pages — one per court document */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("फिरादपत्र (Court Plaint)", "Court Plaint"), el: <CourtPlaintPaper v={view} /> },
    { label: p("वारेसनामा पत्र (दफा १४४)", "Power of Attorney (§144)"), el: <PoaPaper v={view} /> },
    { label: p("प्रतिउत्तरपत्र (Written Statement)", "Written Statement"), el: <WrittenStatementPaper v={view} /> },
    { label: p("बकसपत्र लिखत (Deed of Gift)", "Deed of Gift"), el: <DeedOfGiftPaper v={view} /> },
    { label: p("वडा कार्यालय निवेदन", "Ward recommendation"), el: <WardRecommendationPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <CpCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes cpStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.cp-step-anim{animation:cpStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.cp-step-anim{animation:none}}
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
            {p("अदालती फारिसी / बकसपत्र प्याक", "Court Plaint & Bakaspatra Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("फारिसी / बकसपत्र प्याक", "Court pack")}</Badge>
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
          <div key={step} className="cp-step-anim space-y-4">

            {/* ═══ चरण १ — अदालत तथा मुद्दा विवरण ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("यो प्याकमा के-के हुन्छ?", "What's inside this pack?")}
                  sub={p("मुलुकी देवानी संहिता, २०७४ (दफा ४०२–४१३) तथा कार्यविधि संहिता, २०७४ बमोजिमको पूरा फारिसी / बकसपत्र प्याक ।", "The complete Civil Code 2074 (§§402–413) + Civil Procedure Code 2074 court pack.")}>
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

                {/* Import Company — auto-fill a party from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनी छानी कुन पक्षमा लगाउने भन्नुहोस् — नाम, ठेगाना, वडा र दर्ता नं. स्वतः भरिन्छ; संचालकहरु वारेस तथा साक्षीको नाम भर्छन् । सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Pick a saved company and the party role it plays — the name, address, ward and reg. no. pre-fill; its directors pre-fill the attorney & witness names. Everything stays editable.")}>
                  {companies.length > 0 ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {Object.entries(ROLE_FIELDS).map(([role, f]) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => setImportRole(role as ImportRole)}
                            className={cn(
                              "flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all duration-300",
                              importRole === role
                                ? "border-transparent grad-fill text-white"
                                : "border-[var(--line)] text-[var(--ks-muted)] hover:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] hover:text-[var(--brand-fg)]"
                            )}
                          >
                            {p(f.label, role)}
                          </button>
                        ))}
                      </div>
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
                        {p("आयातले रोजिएको पक्षको नाम, नगरपालिका, वडा र दर्ता / PAN नं. फेरबदल गर्छ; वारेस तथा साक्षीका नाम भने खाली भएमा मात्र भर्छ ।",
                          "Import overwrites the chosen party's name, municipality, ward and reg./PAN no.; the attorney & witness names only fill when empty.")}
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

                <Section icon="scale" title={p("अदालत, मुद्दा तथा दर्ता विवरण", "Court, Case & Registration Details")}
                  sub={p("हरेक पृष्ठको अदालत हेडर र मुद्दाको विषय यहीँबाट छापिन्छ ।", "Feeds the court header and case subject printed on the plaint, POA and written statement.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("अदालतको नाम", "Court name")} required>
                      <Txt k="court_name" ph="काठमाडौं जिल्ला अदालत" />
                    </Field>
                    <Field label={p("अदालतको ठेगाना", "Court address")}>
                      <Txt k="court_address" ph="काठमाडौं, बबरमहल" />
                    </Field>
                    <Field label={p("साल (आ.व.)", "Fiscal year (साल)")}>
                      <Txt k="fiscal_year" ph="२०८२" />
                    </Field>
                    <Field label={p("मुद्दाको विषय", "Case subject")} required>
                      <Txt k="case_subject" ph="बकसपत्र बदर तथा अंश हक कायम" />
                    </Field>
                    <Field label={p("दायर नं.", "Case reg. no.")}>
                      <Txt k="case_reg_no" ph="१२३४" />
                    </Field>
                    <Field label={p("मालपोत कार्यालयको ठेगाना", "Malpot office address")}>
                      <Txt k="malpot_office_address" ph="काठमाडौं, दोंखो" />
                    </Field>
                  </div>
                </Section>

                <Section icon="shield-x" title={p("बकसपत्र विवाद तथा दाबी विवरण", "Bakaspatra Dispute & Claim Details")}
                  sub={p("फिरादपत्रका बुँदा १–५ र प्रतिउत्तरपत्रमा छापिन्छ ।", "Prints in the plaint clauses 1–5 and the written statement.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("बादी–प्रतिवादी नाता", "Family relationship")}
                      hint={p("बुँदा १ — नाता तथा हकभोगको विवरण ।", "Clause 1 — the relationship description.")}>
                      <Txt k="family_relationship" ph="बुबा–छोरा / दाजु–भाइ" />
                    </Field>
                    <Field label={p("मूल पुर्खाको नाम", "Ancestor name")}>
                      <Txt k="ancestor_name" ph="स्व. राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("लिखत दर्ता मिति", "Deed reg. date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="deed_reg_date" ph="२०८० साल असार १०" />
                    </Field>
                    <Field label={p("रजिष्ट्रेशन नं.", "Deed reg. no.")}>
                      <Txt k="deed_reg_no" ph="१२३४" />
                    </Field>
                    <Field label={p("बकसपत्रको प्रकार", "Bakaspatra type")}>
                      <Txt k="bakaspatra_type" ph="हालैको बकसपत्र / शेषपछिको बकसपत्र" />
                    </Field>
                    <Field label={p("थाहा भएको मिति", "Knowledge date")}
                      hint={p("बुँदा २ — नक्कल सारी हेर्दा थाहा भएको मिति ।", "Clause 2 — when the plaintiff learned of the deed.")}>
                      <Txt k="knowledge_date" ph="२०८२ साल जेठ ५" />
                    </Field>
                  </div>
                  <Field label={p("विवादको निश्चित आधार", "Dispute specific ground")}
                    hint={p("बुँदा ३ को वाक्य पूरा हुने गरी ।", "Completes the clause-3 sentence.")}>
                    <Area k="dispute_specific_ground" ph="अंसियारको मञ्जुरी नलिई एकलौटी रुपमा सम्पूर्ण पैतृक सम्पत्ति बकसपत्र गरिएको" rows={2} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("माग गरेको हक हिस्सा", "Claimed share ratio")}>
                      <Txt k="claimed_share_ratio" ph="१/३ (एक तिहाइ)" />
                    </Field>
                    <Field label={p("प्रतिउत्तर फी (रू.)", "Reply fee amount")}>
                      <Txt k="reply_fee_amount" ph="५००" />
                    </Field>
                    <Field label={p("बिगो रकम (अंकमा)", "Claim amount (numeric)")}>
                      <Txt k="claim_amount_numeric" ph="५,००,०००" />
                    </Field>
                    <Field label={p("बिगो रकम (अक्षरेमा)", "Claim amount (in words)")}>
                      <Txt k="claim_amount_words" ph="पाँच लाख रुपैयाँ" />
                    </Field>
                    <Field label={p("कोर्ट फी (रू.)", "Court fee amount")}>
                      <Txt k="court_fee_amount" ph="१,०००" />
                    </Field>
                  </div>
                </Section>

                <Section icon="notebook" title={p("इति, लेखनदास तथा फाइलिङ विवरण", "Filing, Lawyer & Drafting Details")}
                  sub={p("इति मिति, लेखनदास र वारेसनामाको मिति यहीँबाट छापिन्छ ।", "Feeds the इति date, the lawyer line and the POA date.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("संवत् साल", "Filing year (साल)")}>
                      <Txt k="filing_year" ph="२०८२" />
                    </Field>
                    <Field label={p("महिना", "Filing month")}>
                      <Txt k="filing_month" ph="असार" />
                    </Field>
                    <Field label={p("गते", "Filing day")}>
                      <Txt k="filing_day" ph="१५" />
                    </Field>
                    <Field label={p("रोज (बार)", "Filing day of week")}>
                      <Txt k="filing_day_of_week" ph="मंगलबार" />
                    </Field>
                    <Field label={p("वारेसनामा मिति", "POA date")}>
                      <Txt k="filing_date" ph="२०८२ साल असार १५" />
                    </Field>
                    <Field label={p("लेखनदास / अधिवक्ताको नाम", "Lawyer name")}>
                      <Txt k="lawyer_name" ph="अधिवक्ता राम कुमार शर्मा" />
                    </Field>
                    <Field label={p("प्रमाणपत्र / बार नं.", "Lawyer bar no.")}>
                      <Txt k="lawyer_bar_no" ph="९९९" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — वादी, प्रतिवादी तथा वारेस ═══ */}
            {step === 2 && (
              <>
                <Section icon="users" title={p("वादी (Plaintiff) को विवरण", "Plaintiff Details")}
                  sub={p("फिरादपत्रको party box, वारेसनामा र हस्ताक्षर ब्लकमा छापिन्छ ।", "Prints in the plaint party box, the POA and the signature blocks.")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("बाजेको नाम", "Grandfather")}>
                      <Txt k="plaintiff_grandfather" ph="हरि श्रेष्ठ" />
                    </Field>
                    <Field label={p("बुबाको नाम", "Father")}>
                      <Txt k="plaintiff_father" ph="श्याम श्रेष्ठ" />
                    </Field>
                    <Field label={p("जिल्ला", "District")}>
                      <Txt k="plaintiff_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("स्थानीय तह", "Local level")}>
                      <Txt k="plaintiff_local_level" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward")}>
                      <Txt k="plaintiff_ward" ph="१०" />
                    </Field>
                    <Field label={p("उमेर (वर्ष)", "Age")}>
                      <Txt k="plaintiff_age" ph="३५" />
                    </Field>
                    <Field label={p("वादीको नाम", "Plaintiff name")} required>
                      <Txt k="plaintiff_name" ph="गोपाल श्रेष्ठ" />
                    </Field>
                    <Field label={p("ना.प्र.नं.", "Citizenship no.")}>
                      <Txt k="plaintiff_cit_no" ph="११-०१-७५-१२३४५" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Phone")}>
                      <Txt k="plaintiff_phone" ph="९८४१२३४५६७" />
                    </Field>
                  </div>
                </Section>

                <Section icon="user-check" title={p("प्रतिवादीहरु (Defendants) को विवरण", "Defendants' Details")}
                  sub={p("प्रतिवादी नं. १ (दाता) र नं. २ (ग्रहीता) — party box र प्रतिउत्तरपत्रमा छापिन्छ ।", "Defendant 1 (the donor) and defendant 2 (the donee) — printed in the party box and the written statement.")}>
                  <div className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel)_60%,transparent)] p-3.5">
                    <p className="mb-3 font-display text-[12px] font-bold text-[var(--ink)]">{p("प्रतिवादी नं. १ (दाता)", "Defendant 1 (donor)")}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={p("जिल्ला", "District")}>
                        <Txt k="def1_district" ph="ललितपुर" />
                      </Field>
                      <Field label={p("स्थानीय तह", "Local level")}>
                        <Txt k="def1_local_level" ph="ललितपुर महानगरपालिका" />
                      </Field>
                      <Field label={p("वडा नं.", "Ward")}>
                        <Txt k="def1_ward" ph="५" />
                      </Field>
                      <Field label={p("बुबाको नाम", "Father")}>
                        <Txt k="def1_father" ph="कृष्ण श्रेष्ठ" />
                      </Field>
                      <Field label={p("उमेर (वर्ष)", "Age")}>
                        <Txt k="def1_age" ph="४०" />
                      </Field>
                      <Field label={p("प्रतिवादीको नाम", "Name")}>
                        <Txt k="def1_name" ph="हरि श्रेष्ठ" />
                      </Field>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel)_60%,transparent)] p-3.5">
                    <p className="mb-3 font-display text-[12px] font-bold text-[var(--ink)]">{p("प्रतिवादी नं. २ (ग्रहीता)", "Defendant 2 (donee)")}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={p("बाजेको नाम", "Grandfather")}>
                        <Txt k="def2_grandfather" ph="राम श्रेष्ठ" />
                      </Field>
                      <Field label={p("जिल्ला", "District")}>
                        <Txt k="def2_district" ph="ललितपुर" />
                      </Field>
                      <Field label={p("स्थानीय तह", "Local level")}>
                        <Txt k="def2_local_level" ph="ललितपुर महानगरपालिका" />
                      </Field>
                      <Field label={p("वडा नं.", "Ward")}>
                        <Txt k="def2_ward" ph="५" />
                      </Field>
                      <Field label={p("बुबाको नाम", "Father")}>
                        <Txt k="def2_father" ph="कृष्ण श्रेष्ठ" />
                      </Field>
                      <Field label={p("उमेर (वर्ष)", "Age")}>
                        <Txt k="def2_age" ph="३८" />
                      </Field>
                      <Field label={p("प्रतिवादीको नाम", "Name")}>
                        <Txt k="def2_name" ph="सीता श्रेष्ठ" />
                      </Field>
                      <Field label={p("ना.प्र.नं.", "Citizenship no.")}>
                        <Txt k="def2_cit_no" ph="२२-०१-७८-६७८९०" />
                      </Field>
                    </div>
                  </div>
                </Section>

                <Section icon="pen" title={p("वारेस (Power of Attorney) को विवरण", "Attorney (वारेस) Details")}
                  sub={p("दफा १४४ को वारेसनामा पत्रमा छापिन्छ ।", "Prints in the §144 Power of Attorney letter.")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("जिल्ला", "District")}>
                      <Txt k="attorney_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("स्थानीय तह", "Local level")}>
                      <Txt k="attorney_local_level" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward")}>
                      <Txt k="attorney_ward" ph="१०" />
                    </Field>
                    <Field label={p("बुबाको नाम", "Father")}>
                      <Txt k="attorney_father" ph="माधव श्रेष्ठ" />
                    </Field>
                    <Field label={p("उमेर (वर्ष)", "Age")}>
                      <Txt k="attorney_age" ph="४२" />
                    </Field>
                    <Field label={p("वारेसको नाम", "Attorney name")}>
                      <Txt k="attorney_name" ph="माधव श्रेष्ठ" />
                    </Field>
                    <Field label={p("ना.प्र.नं.", "Citizenship no.")}>
                      <Txt k="attorney_cit_no" ph="३३-०१-७०-१२३४५" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Phone")}>
                      <Txt k="attorney_phone" ph="९८४१२३४५६७" />
                    </Field>
                  </div>
                </Section>

                <Section icon="badge" title={p("साक्षीहरु (Witnesses) को विवरण", "Witnesses' Details")}
                  sub={p("वारेसनामा र बकसपत्र लिखतका साक्षी १–२ मा छापिन्छ ।", "Prints as witnesses 1–2 in the POA and the deed of gift.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-3">
                      <p className="font-display text-[12px] font-bold text-[var(--ink)]">{p("साक्षी १", "Witness 1")}</p>
                      <Field label={p("जिल्ला", "District")}>
                        <Txt k="wit1_district" ph="काठमाडौं" />
                      </Field>
                      <Field label={p("ठेगाना", "Address")}>
                        <Txt k="wit1_address" ph="कालीमाटी, काठमाडौं" />
                      </Field>
                      <Field label={p("उमेर (वर्ष)", "Age")}>
                        <Txt k="wit1_age" ph="५०" />
                      </Field>
                      <Field label={p("साक्षीको नाम", "Name")}>
                        <Txt k="wit1_name" ph="धुर्व कुमार श्रेष्ठ" />
                      </Field>
                    </div>
                    <div className="grid gap-3">
                      <p className="font-display text-[12px] font-bold text-[var(--ink)]">{p("साक्षी २", "Witness 2")}</p>
                      <Field label={p("जिल्ला", "District")}>
                        <Txt k="wit2_district" ph="काठमाडौं" />
                      </Field>
                      <Field label={p("ठेगाना", "Address")}>
                        <Txt k="wit2_address" ph="टेकु, काठमाडौं" />
                      </Field>
                      <Field label={p("उमेर (वर्ष)", "Age")}>
                        <Txt k="wit2_age" ph="४८" />
                      </Field>
                      <Field label={p("साक्षीको नाम", "Name")}>
                        <Txt k="wit2_name" ph="नवराज मानन्धर" />
                      </Field>
                    </div>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ३ — दाता, ग्रहीता तथा वडा सिफारिस ═══ */}
            {step === 3 && (
              <>
                <Section icon="handshake" title={p("बकसपत्र दिने दाताको विवरण", "Bakaspatra Donor's Details")}
                  sub={p("बकसपत्र लिखतको बुँदा १ र वडा निवेदनमा छापिन्छ ।", "Prints in the deed's clause 1 and the ward application.")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("बाजेको नाम", "Grandfather")}>
                      <Txt k="donor_grandfather" ph="हरि प्रसाद श्रेष्ठ" />
                    </Field>
                    <Field label={p("बुबाको नाम", "Father")}>
                      <Txt k="donor_father" ph="श्याम प्रसाद श्रेष्ठ" />
                    </Field>
                    <Field label={p("जिल्ला", "District")}>
                      <Txt k="donor_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("स्थानीय तह", "Local level")}>
                      <Txt k="donor_local_level" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward")}>
                      <Txt k="donor_ward" ph="१०" />
                    </Field>
                    <Field label={p("उमेर (वर्ष)", "Age")}>
                      <Txt k="donor_age" ph="७०" />
                    </Field>
                    <Field label={p("दाताको नाम", "Donor name")} required>
                      <Txt k="donor_name" ph="हरि प्रसाद श्रेष्ठ" />
                    </Field>
                    <Field label={p("ना.प्र.नं.", "Citizenship no.")}>
                      <Txt k="donor_cit_no" ph="४४-०१-६५-१२३४५" />
                    </Field>
                    <Field label={p("ना.प्र. जारी मिति", "Citizenship issue date")}>
                      <Txt k="donor_cit_date" ph="२०५० साल साउन १०" />
                    </Field>
                    <Field label={p("ना.प्र. जारी जिल्ला", "Citizenship issue district")}>
                      <Txt k="donor_cit_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("PAN नं.", "PAN no.")}>
                      <Txt k="donor_pan" ph="६०१२३४५६७" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Phone")}>
                      <Txt k="donor_phone" ph="९८४१२३४५६७" />
                    </Field>
                    <Field label={p("ग्रहीतासँगको नाता", "Relation to donee")}
                      hint={p("बुँदा २ — 'मेरो …… नाता पर्ने' वाक्य पूरा हुन्छ ।", "Completes the clause-2 'my relation …' sentence.")}>
                      <Txt k="donor_donee_relation" ph="छोरा / छोरी / नाति" />
                    </Field>
                  </div>
                </Section>

                <Section icon="heart" title={p("बकसपत्र पाउने ग्रहीताको विवरण", "Bakaspatra Donee's Details")}
                  sub={p("बकसपत्र लिखतको बुँदा २ र हस्ताक्षर ब्लकमा छापिन्छ ।", "Prints in the deed's clause 2 and the signature blocks.")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("बाजेको नाम", "Grandfather")}>
                      <Txt k="donee_grandfather" ph="हरि प्रसाद श्रेष्ठ" />
                    </Field>
                    <Field label={p("बुबाको नाम", "Father")}>
                      <Txt k="donee_father" ph="हरि प्रसाद श्रेष्ठ" />
                    </Field>
                    <Field label={p("जिल्ला", "District")}>
                      <Txt k="donee_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("स्थानीय तह", "Local level")}>
                      <Txt k="donee_local_level" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward")}>
                      <Txt k="donee_ward" ph="१०" />
                    </Field>
                    <Field label={p("उमेर (वर्ष)", "Age")}>
                      <Txt k="donee_age" ph="४०" />
                    </Field>
                    <Field label={p("ग्रहीताको नाम", "Donee name")} required>
                      <Txt k="donee_name" ph="गोपाल श्रेष्ठ" />
                    </Field>
                    <Field label={p("ना.प्र.नं.", "Citizenship no.")}>
                      <Txt k="donee_cit_no" ph="११-०१-७५-१२३४५" />
                    </Field>
                    <Field label={p("ना.प्र. जारी मिति", "Citizenship issue date")}>
                      <Txt k="donee_cit_date" ph="२०७० साल असार १५" />
                    </Field>
                    <Field label={p("ना.प्र. जारी जिल्ला", "Citizenship issue district")}>
                      <Txt k="donee_cit_district" ph="काठमाडौं" />
                    </Field>
                  </div>
                </Section>

                <Section icon="landmark" title={p("लिखत शर्त तथा वडा सिफारिस विवरण", "Deed Clauses & Ward Recommendation")}
                  sub={p("बकसपत्र लिखतका बुँदा ३ र ५ तथा वडा कार्यालय निवेदनमा छापिन्छ ।", "Prints in the deed clauses 3 & 5 and the ward office application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सम्पत्ति प्राप्तिको श्रोत", "Property source type")}
                      hint={p("बुँदा ३ — 'मलाई …… बाट प्राप्त भएको' वाक्य पूरा हुन्छ ।", "Completes the clause-3 'received through …' sentence.")}>
                      <Txt k="property_source_type" ph="पैतृक सम्पत्तिबाट / स्वआर्जनबाट / बण्डाबाट" />
                    </Field>
                    <Field label={p("वडा निवेदन मिति", "Ward application date")}>
                      <Txt k="ward_app_date" ph="२०८२ साल असार १५" />
                    </Field>
                  </div>
                  <Field label={p("लागू हुने शर्त (बुँदा ५)", "Effective clause text")}
                    hint={p("बुँदा ५ को सुरुमा जोडिन्छ ।", "Prepends to the clause-5 sentence.")}>
                    <Area k="effective_clause_text" ph="यो बकसपत्र लिखत दर्ता भएदेखि तत्काल लागू हुनेछ । / बाँचुन्जेल भोगचलन गर्न पाउने र स्वर्गवास पछि स्वतः स्वामित्व हुने गरी ।" rows={2} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={p("गाउँपालिका / नगरपालिका", "Municipality name")}>
                      <Txt k="municipality_name" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward no.")}>
                      <Txt k="ward_no" ph="१०" />
                    </Field>
                    <Field label={p("वडा कार्यालयको ठेगाना", "Ward address")}>
                      <Txt k="ward_address" ph="बानेश्वर, काठमाडौं" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — तपसिल: जग्गाको विवरण ═══ */}
            {step === 4 && (
              <Section icon="map" title={p("तपसिल — जग्गाको विवरण", "Land / Property Schedule Details")}
                sub={p("फिरादपत्र र बकसपत्र लिखतका तपसिल तालिकामा क्र.सं., जिल्ला/पा./वडा, साविक, सिट नं., कित्ता नं., क्षेत्रफल र चारकिल्ला छापिन्छ; वडा निवेदनले पहिलो लाइन प्रयोग गर्छ ।", "The तपसिल tables print each row's serial, district/palika/ward, old VDC, sheet, kitta, area and four boundaries; the ward application uses the first row.")}>
                <div className="space-y-3">
                  {data.properties.map((pr, i) => (
                    <RowCard key={pr.id} no={i + 1} title={p(`जग्गा / कित्ता ${devDigit(i + 1)}`, `Land / Kitta ${i + 1}`)}
                      onRemove={() => setRows("properties", data.properties.filter((r) => r.id !== pr.id))}
                      canRemove={data.properties.length > 1}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("क्र.सं.", "Serial no.")}>
                          <RowTxt list="properties" rowId={pr.id} field="sn" ph="१" />
                        </Field>
                        <Field label={p("जिल्ला / पा. / वडा", "District / Palika / Ward")} required>
                          <RowTxt list="properties" rowId={pr.id} field="local_level" ph="काठमाडौं-१०, बानेश्वर" />
                        </Field>
                        <Field label={p("साविक गा.वि.स. / वडा", "Old VDC / ward")}>
                          <RowTxt list="properties" rowId={pr.id} field="old_vdc" ph="९" />
                        </Field>
                        <Field label={p("सिट नं.", "Sheet no.")}>
                          <RowTxt list="properties" rowId={pr.id} field="sheet_no" ph="११" />
                        </Field>
                        <Field label={p("कित्ता नं.", "Kitta no.")} required>
                          <RowTxt list="properties" rowId={pr.id} field="kitta_no" ph="१२३" />
                        </Field>
                        <Field label={p("क्षेत्रफल (रो./बि.)", "Area (ropani/aana)")}>
                          <RowTxt list="properties" rowId={pr.id} field="area" ph="०-३-०" />
                        </Field>
                      </div>
                      <Field label={p("कैफियत / चारकिल्ला", "Remarks / four boundaries")}>
                        <RowTxt list="properties" rowId={pr.id} field="four_boundaries" ph="पूर्व: बाटो, पश्चिम: रामको जग्गा, उत्तर: खोला, दक्षिण: घर" />
                      </Field>
                    </RowCard>
                  ))}
                  <AddRowBtn label={p("जग्गा / कित्ता थप्नुहोस्", "+ Add Land / Kitta")} onClick={addProperty} />
                </div>
              </Section>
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
                  <ReviewGroup icon="scale" title={p("अदालत तथा मुद्दा", "Court & case")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("अदालत", "Court"), `${data.court_name} · ${data.court_address}`],
                      [p("मुद्दा (दायर नं.)", "Case (reg. no.)"), `${data.case_subject} · ${data.case_reg_no}`],
                      [p("बकसपत्र (रजि. नं.)", "Deed (reg. no.)"), `${data.bakaspatra_type} · ${data.deed_reg_no} · ${data.deed_reg_date}`],
                      [p("बिगो / कोर्ट फी", "Valuation / court fee"), `रू. ${data.claim_amount_numeric} / ${data.court_fee_amount}`],
                      [p("इति मिति", "Filing date"), `${data.filing_year} ${data.filing_month} ${data.filing_day} (${data.filing_day_of_week})`],
                      [p("लेखनदास (बार)", "Lawyer (bar)"), `${data.lawyer_name} · ${data.lawyer_bar_no}`],
                    ]} />
                  <ReviewGroup icon="users" title={p("वादी, प्रतिवादी तथा वारेस", "Parties & attorney")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("वादी", "Plaintiff"), data.plaintiff_name],
                      [p("प्रतिवादी १", "Defendant 1"), data.def1_name],
                      [p("प्रतिवादी २", "Defendant 2"), data.def2_name],
                      [p("वारेस", "Attorney"), data.attorney_name],
                      [p("साक्षी १–२", "Witnesses 1–2"), `${data.wit1_name || "………"} · ${data.wit2_name || "………"}`],
                    ]} />
                  <ReviewGroup icon="handshake" title={p("दाता, ग्रहीता तथा वडा", "Donor, donee & ward")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("दाता", "Donor"), `${data.donor_name} · ${data.donor_cit_no}`],
                      [p("ग्रहीता", "Donee"), `${data.donee_name} · ${data.donee_cit_no}`],
                      [p("दाता–ग्रहीता नाता", "Donor–donee relation"), data.donor_donee_relation],
                      [p("बकसपत्र प्रकार", "Bakaspatra type"), data.bakaspatra_type],
                      [p("वडा (मिति)", "Ward (date)"), `${data.municipality_name}-${data.ward_no} · ${data.ward_app_date}`],
                    ]} />
                  <ReviewGroup icon="map" title={p("तपसिल — जग्गा", "Land schedule")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("जग्गा / कित्ता संख्या", "Land / kitta rows"), `${devDigit(data.properties.length)} ${p("लाइन", "rows")}`],
                      ...data.properties.slice(0, 3).map((r, i): [string, string] => [
                        `${p("जग्गा", "Land")} ${devDigit(i + 1)}`,
                        `${r.local_level || "………"} — ${p("कित्ता", "kitta")} ${r.kitta_no || "………"}`,
                      ]),
                      ...(data.properties.length > 3 ? [[p("अन्य जग्गा", "More land"), `${devDigit(data.properties.length - 3)} ${p("थप…", "more…")}`] as [string, string]] : []),
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको फारिसी / बकसपत्र प्याक बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page court pack.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("फिरादपत्र + वारेसनामा पत्र (दफा १४४) + प्रतिउत्तरपत्र + बकसपत्र लिखत (Deed of Gift) + वडा कार्यालय सिफारिस निवेदन — Kalimati फन्टमा, अदालती बायाँ मार्जिनसहित एउटै .docx मा ।",
                        "Court plaint + POA (§144) + written statement + deed of gift + ward recommendation — one .docx in Kalimati font with the court-filing left margin.")}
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
                      {p("फारिसी / बकसपत्र प्याक तयार भयो", "Court pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </CpCtx.Provider>
  );
}
