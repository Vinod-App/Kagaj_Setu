"use client";
/* ═══════════════════════════════════════════════════════════════
   Empowerment Contract (सशक्तिकरण करारनामा) — dedicated
   visitor-driven auto-generator for the official empowerment
   suite, built as a 6-step wizard format process (स्टेपर +
   प्रगति पट्टी):

     चरण १ — करार र कार्यक्रम   (contract & program metadata +
                                empowerment scope / participant goal
                                + the four-document pack overview)
     चरण २ — पहिलो पक्ष        (provider organization details)
     चरण ३ — दोस्रो पक्ष       (participant / group + guardian
                                & emergency contact)
     चरण ४ — सहयोग र शर्त      (support package, financial terms,
                                duration, worksite & notice days)
     चरण ५ — प्रगति र फर्स्यौट (progress / completion outcomes,
                                settlement details + witnesses)
     चरण ६ — समीक्षा र नियन्त्रण (review groups, pending-issue
                                control + generate the .docx)

   The generated pack itself stays the official four-document
   suite (Empowerment_Contract_Dynamic_Template_v2.docx):

     पृष्ठ १ — सशक्तिकरण करारनामा (Empowerment Contract): centered
                heading + double rule, करार नं./मिति/स्थान line,
                opening paragraph, the पहिलो पक्ष / दोस्रो पक्ष /
                करार अवधि party block table, करारका मुख्य शर्तहरु
                १.–५., two-column signature/stamp blocks and the
                साक्षी block
     पृष्ठ २ — सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम:
                program / करार सन्दर्भ line, participant details
                table, मञ्जुरी तथा कबुलियतनामा consent block and
                the participant / organizer signature pair
     पृष्ठ ३ — सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता
                प्रमाणिकरण: करार नं./मूल्यांकन मिति/अवस्था line,
                the 4-row milestone evaluation table, प्रमाणिकरण
                block and the participant / officer signature pair
     पृष्ठ ४ — सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट
                सहमति पत्र: opening paragraph, clauses १.–३. and
                the two-party signature/stamp pair

   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/empowerment-contract/generate → .docx download
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
interface EcForm {
  /* contract & program metadata */
  contract_no: string;
  contract_date: string;
  contract_place: string;
  program_name: string;
  /* first party (पहिलो पक्ष — सशक्तिकरण प्रदायक) */
  party1_name: string;
  party1_address: string;
  party1_rep: string;
  party1_role: string;
  party1_id: string;
  party1_phone: string;
  /* second party (दोस्रो पक्ष — सशक्तिकरण प्राप्तकर्ता / सहभागी) */
  party2_name: string;
  party2_address: string;
  party2_id: string;
  party2_phone: string;
  party2_email: string;
  guardian_name: string;
  guardian_phone: string;
  /* scope, terms, duration & witnesses */
  empowerment_scope: string;
  participant_goal: string;
  support_package: string;
  financial_terms: string;
  start_date: string;
  end_date: string;
  duration: string;
  worksite_address: string;
  notice_days: string;
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* progress report, completion & settlement */
  review_date: string;
  milestone_status: string;
  skill_outcome: string;
  resource_outcome: string;
  impact_outcome: string;
  compliance_outcome: string;
  settlement_date: string;
  settlement_status: string;
  settlement_details: string;
}

/* ═══════════════════════════════════════════════════════════════
   The 6-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "करार र कार्यक्रम", en: "Contract & Program", icon: "handshake" },
  { ne: "पहिलो पक्ष", en: "First Party (Provider)", icon: "building" },
  { ne: "दोस्रो पक्ष", en: "Second Party (Participant)", icon: "user-check" },
  { ne: "सहयोग र शर्त", en: "Support & Terms", icon: "package" },
  { ne: "प्रगति र फर्स्यौट", en: "Progress & Settlement", icon: "target" },
  { ne: "समीक्षा र नियन्त्रण", en: "Review & Control", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* per-step required keys — "Next" validates only the current step;
   the final generate validates everything */
const STEP_REQUIRED: (keyof EcForm)[][] = [
  ["contract_no", "contract_date", "contract_place", "program_name", "empowerment_scope"],
  ["party1_name", "party1_rep", "party1_phone"],
  ["party2_name", "party2_address", "party2_phone"],
  ["start_date", "end_date", "duration"],
  [],
  [],
];
const stepForKey = (key: keyof EcForm): number =>
  STEP_REQUIRED.findIndex((keys) => keys.includes(key)) + 1;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area / Section / Paper, the four preview papers, the
   StepperBar and the review widgets all live at module scope (one
   stable identity for the whole session); the inputs read the
   live form binding through EcCtx and the preview papers read an
   EcView snapshot, so keystrokes only re-render — they never
   remount, and the caret never jumps or vanishes. Step switches
   swap whole step panels (never the inputs mid-keystroke), so the
   fix holds through the wizard. */
const EcCtx = createContext<{
  data: EcForm;
  set: (patch: Partial<EcForm>) => void;
  issueFor: (key: keyof EcForm) => string | undefined;
} | null>(null);

/* ── bound input (module scope ⇒ no remount, caret survives) ─── */
function Txt({ k, ph, className }: { k: keyof EcForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(EcCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`ec-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<EcForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound textarea for the longer clause / outcome texts ────── */
function Area({ k, ph, rows = 3 }: { k: keyof EcForm; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(EcCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`ec-${String(k)}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<EcForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const SIGN_DOTS = "..............................................";

/* snapshot the four stable preview papers read */
interface EcView {
  data: EcForm;
}

/* ── bordered label/value table row set (preview) ────────────── */
function LvTable({ rows }: { rows: [string, string][] }) {
  return (
    <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={i}>
            <td className="w-[38%] border border-black px-1.5 py-[3px] font-bold" style={{ background: "#F1F5F9" }}>{label}</td>
            <td className="w-[62%] border border-black px-1.5 py-[3px]">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── bordered party-block table (label cell + multi-line value) ── */
function BlockTable({ rows }: { rows: [string, string[]][] }) {
  return (
    <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <tbody>
        {rows.map(([label, lines], i) => (
          <tr key={i}>
            <td className="w-[26%] border border-black px-1.5 py-[5px] align-middle font-bold" style={{ background: "#F1F5F9" }}>{label}</td>
            <td className="w-[74%] border border-black px-1.5 py-[5px]">
              {lines.map((l, j) => (
                <p key={j} className={j > 0 ? "mt-[3px]" : ""}>{l}</p>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── the 4-row milestone evaluation table (3 cols + header) ──── */
function MilestoneTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <thead>
        <tr>
          {["क्र.सं.", "सशक्तिकरण क्रियाकलाप / सूचक", "प्राप्त उपलब्धि / अवस्था"].map((h, i) => (
            <th key={h} className={cn("border border-black px-1.5 py-[4px] font-bold", i === 0 && "w-[10%]", i === 1 && "w-[46%]", i === 2 && "w-[44%]")} style={{ background: "#F1F5F9" }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([no, activity, outcome], i) => (
          <tr key={i}>
            <td className="border border-black px-1.5 py-[4px] text-center">{no}</td>
            <td className="border border-black px-1.5 py-[4px]">{activity}</td>
            <td className="border border-black px-1.5 py-[4px]">{outcome}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── one side of a signature pair (module scope ⇒ stable) ───── */
function SignSide({ head, lines }: { head: string; lines: string[] }) {
  return (
    <div className="font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
      <p>{head}</p>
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

/* ── centered heading (bold + underlined) + sub-line + the
       template's double horizontal rule ──────────────────────── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 13 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
    </>
  );
}

/* ── preview १ — सशक्तिकरण करारनामा ─────────────────────────── */
function ContractPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="सशक्तिकरण करारनामा"
        sub="(Empowerment Contract — क्षमता विकास, सीप हस्तान्तरण, आर्थिक/सामाजिक सशक्तिकरण एवं सहकार्य सम्झौता)"
      />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10.5 }}>
        {`करार नं.ः ${orDots(d.contract_no)}  |  मितिः ${orDots(d.contract_date)}  |  स्थानः ${orDots(d.contract_place)}`}
      </p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(d.contract_date)} गते का दिन ${orDots(d.contract_place)} मा देहाय बमोजिमका दुई पक्षहरुबीच ${orDots(d.empowerment_scope)} सम्बन्धी क्षमता अभिवृद्धि, सीप तालिम, स्रोत/पहुँच विस्तार वा सशक्तिकरण कार्यक्रम सञ्चालन गर्न यो सशक्तिकरण करारनामा (Empowerment Contract) गरिएको छः`}
      </p>

      <BlockTable rows={[
        ["पहिलो पक्ष\n(सशक्तिकरण प्रदायक)", [
          `नाम / संस्थाः ${orDots(d.party1_name)}  |  ठेगानाः ${orDots(d.party1_address)}`,
          `प्रतिनिधि / पदः ${orDots(d.party1_rep)} (${orDots(d.party1_role)})`,
          `दर्ता/PAN/ना.प्र.नं.ः ${orDots(d.party1_id)}  |  सम्पर्कः ${orDots(d.party1_phone)}`,
        ]],
        ["दोस्रो पक्ष\n(सशक्तिकरण प्राप्तकर्ता)", [
          `नाम / समूहः ${orDots(d.party2_name)}  |  ठेगानाः ${orDots(d.party2_address)}`,
          `ना.प्र.नं. / दर्ता नं.ः ${orDots(d.party2_id)}  |  सम्पर्कः ${orDots(d.party2_phone)}`,
          `कार्यक्रम / क्षेत्रः ${orDots(d.empowerment_scope)}`,
        ]],
        ["करार अवधि तथा स्थान", [
          `सुरु मितिः ${orDots(d.start_date)}  |  समाप्ति मितिः ${orDots(d.end_date)}  |  अवधिः ${orDots(d.duration)}`,
          `कार्यस्थलः ${orDots(d.worksite_address)}`,
        ]],
      ]} />

      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>करारका मुख्य शर्तहरुः</p>
      <div className="mt-1 space-y-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p><b>{`१. उद्देश्य तथा दायराः `}</b>{`दोस्रो पक्षको ${orDots(d.empowerment_scope)} सम्बन्धी क्षमता, सीप र आत्मनिर्भरता बढाउन पहिलो पक्षले ${orDots(d.support_package)} उपलब्ध गराउने र दोस्रो पक्षले सो अवसरको सदुपयोग गर्नेछ ।`}</p>
        <p><b>२. आर्थिक / स्रोत सहयोग तथा भुक्तानीः </b>{orDots(d.financial_terms)}</p>
        <p><b>३. गोपनीयता, नैतिकता तथा सुरक्षाः </b>दुवै पक्षले आदानप्रदान हुने सूचना गोप्य राख्ने, भेदभाव/शोषण नगर्ने र प्रचलित नेपाल कानूनको पालना गर्नेछन् ।</p>
        <p><b>{`४. अनुगमन तथा समाप्तिः `}</b>{`अवधि (${orDots(d.start_date)} देखि ${orDots(d.end_date)}) भित्र प्रगति समीक्षा गरिनेछ । शर्त उल्लंघन भएमा ${orDots(d.notice_days)} दिनको लिखित सूचना दिई करार संशोधन वा अन्त्य गर्न सकिनेछ ।`}</p>
        <p><b>५. विवाद समाधानः </b>आपसी छलफल र मेलमिलापबाट विवाद समाधान गरिनेछ; नभए प्रचलित नेपाल कानून बमोजिम हुनेछ ।</p>
      </div>

      <SignPair
        left={{
          head: "पहिलो पक्षको सहीछापः",
          lines: [`नामः ${orDots(d.party1_rep)}`, `${orDots(d.party1_name)} (छाप)`],
        }}
        right={{
          head: "दोस्रो पक्षको सहीछापः",
          lines: [`नामः ${orDots(d.party2_name)}`, `मितिः ${orDots(d.contract_date)}`],
        }}
      />

      <div className="mt-6 grid grid-cols-2 gap-6 font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
        <div>
          <p>साक्षी (१)ः</p>
          <p className="mt-1">{`नामः ${orDots(d.witness_1_name)}`}</p>
          <p>{`ठेगानाः ${orDots(d.witness_1_address)}`}</p>
          <p className="mt-1">{`दस्तखतः ${".............................."}`}</p>
        </div>
        <div>
          <p>साक्षी (२)ः</p>
          <p className="mt-1">{`नामः ${orDots(d.witness_2_name)}`}</p>
          <p>{`ठेगानाः ${orDots(d.witness_2_address)}`}</p>
          <p className="mt-1">{`दस्तखतः ${".............................."}`}</p>
        </div>
      </div>
    </div>
  );
}

/* ── preview २ — सहभागिता तथा मञ्जुरीनामा फारम ──────────────── */
function ConsentPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम"
        sub="(Empowerment Program Enrollment & Consent Form)"
      />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10.5 }}>
        {`कार्यक्रम / परियोजनाको नामः ${orDots(d.program_name)}  |  करार सन्दर्भ नं.ः ${orDots(d.contract_no)}`}
      </p>

      <LvTable rows={[
        ["सहभागी / प्राप्तकर्ताको पूरा नाम", orDots(d.party2_name)],
        ["स्थायी तथा अस्थायी ठेगाना", `${orDots(d.party2_address)}  |  कार्यस्थलः ${orDots(d.worksite_address)}`],
        ["ना.प्र.नं. / पहिचान पत्र नं.", orDots(d.party2_id)],
        ["सम्पर्क फोन / इमेल", `${orDots(d.party2_phone)}  |  ${orDots(d.party2_email)}`],
        ["संरक्षक / आपत्कालीन सम्पर्क", `${orDots(d.guardian_name)} (${orDots(d.guardian_phone)})`],
        ["सशक्तिकरण क्षेत्र र अपेक्षा", `${orDots(d.empowerment_scope)} — ${orDots(d.participant_goal)}`],
      ]} />

      <p className="mt-2.5 font-bold underline" style={{ fontSize: 10.5 }}>मञ्जुरी तथा कबुलियतनामाः</p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`म ${orDots(d.party2_name)} यस ${orDots(d.program_name)} अन्तर्गतको सशक्तिकरण करारनामाका सम्पूर्ण शर्त, तालिम/स्रोत उपयोग नियम तथा आचारसंहिता पूर्ण रुपमा बुझी राजीखुशीले सहभागी हुन मञ्जुर गर्दछु । प्रदान गरिएको सामग्री, तालिम वा सहयोगको सही सदुपयोग गर्ने र कार्यक्रमको प्रगति अनुगमनमा सत्यतथ्य विवरण उपलब्ध गराउने प्रतिबद्धता व्यक्त गर्दछु ।`}
      </p>
      <SignPair
        left={{
          head: "सहभागी / प्राप्तकर्ताको दस्तखतः",
          lines: [`नामः ${orDots(d.party2_name)}`, `मितिः ${orDots(d.contract_date)}`],
        }}
        right={{
          head: "आयोजक / प्रदायक संस्थाको तर्फबाटः",
          lines: [`नामः ${orDots(d.party1_rep)}`, `${orDots(d.party1_name)} (छाप)`],
        }}
      />
    </div>
  );
}

/* ── preview ३ — प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण ──── */
function ProgressPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण"
        sub="(Empowerment Progress Report & Milestone / Completion Certificate)"
      />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10.5 }}>
        {`करार नं.ः ${orDots(d.contract_no)}  |  मूल्यांकन मितिः ${orDots(d.review_date)}  |  अवस्थाः ${orDots(d.milestone_status)}`}
      </p>

      <MilestoneTable rows={[
        ["१", "सीप विकास / तालिम तथा ज्ञान हस्तान्तरण", orDots(d.skill_outcome)],
        ["२", "आर्थिक / स्रोत / उपकरण वा पहुँच सहयोग उपयोग", orDots(d.resource_outcome)],
        ["३", "आत्मनिर्भरता / आयआर्जन वा नेतृत्व क्षमता सुधार", orDots(d.impact_outcome)],
        ["४", "अभिलेख, प्रतिवेदन तथा अनुपालन अवस्था", orDots(d.compliance_outcome)],
      ]} />

      <p className="mt-2.5 font-bold underline" style={{ fontSize: 10.5 }}>प्रमाणिकरणः</p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त करार नं. ${orDots(d.contract_no)} बमोजिम ${orDots(d.party2_name)} संग सम्पन्न गरिएको सशक्तिकरण कार्यक्रमको मूल्यांकन/समीक्षा मिति ${orDots(d.review_date)} मा गरि विवरण सत्य र दुरुस्त रहेको प्रमाणित गरिन्छ ।`}
      </p>
      <SignPair
        left={{
          head: "प्राप्तकर्ता / सहभागीको सहीछापः",
          lines: [`नामः ${orDots(d.party2_name)}`],
        }}
        right={{
          head: "प्रमाणित गर्ने अधिकारीः",
          lines: [`नामः ${orDots(d.party1_rep)}`, `पदः ${orDots(d.party1_role)} (${orDots(d.party1_name)})`],
        }}
      />
    </div>
  );
}

/* ── preview ४ — संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र ────── */
function SettlementPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र"
        sub="(Empowerment Contract Amendment / Termination & Settlement Agreement)"
      />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(d.settlement_date)} गते का दिन करार नं. ${orDots(d.contract_no)} (मितिः ${orDots(d.contract_date)}) बमोजिम सम्पन्न सशक्तिकरण करारनामाको सम्बन्धमा पहिलो पक्ष ${orDots(d.party1_name)} र दोस्रो पक्ष ${orDots(d.party2_name)} बीच देहाय बमोजिमको सहमति भई आपसी फर्स्यौट गरिएको छः`}
      </p>
      <div className="mt-1.5 space-y-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p><b>१. करारको अवस्थाः </b>{`करार अवधि (${orDots(d.start_date)} देखि ${orDots(d.end_date)}) ${orDots(d.settlement_status)} भएको छ ।`}</p>
        <p><b>२. आर्थिक / सामग्री फर्स्यौटः </b>{orDots(d.settlement_details)}</p>
        <p><b>३. बाँकी दाबी नरहनेः </b>उल्लिखित शर्त तथा फर्स्यौट बमोजिम दुवै पक्षबीच करार सम्बन्धी कुनै बाँकी हिसाब, दायित्व वा दाबी नरहने गरी यो सहमति पत्रमा सहीछाप गरियो ।</p>
      </div>
      <SignPair
        left={{
          head: "पहिलो पक्षको सहीछापः",
          lines: [`नामः ${orDots(d.party1_rep)}`, `${orDots(d.party1_name)} (छाप)`],
        }}
        right={{
          head: "दोस्रो पक्षको सहीछापः",
          lines: [`नामः ${orDots(d.party2_name)}`, `मितिः ${orDots(d.settlement_date)}`],
        }}
      />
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
   StepperBar — the 6-pill format process:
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
      {/* प्रगति — progress bar row */}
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
   Component — the 6-step wizard
   ═══════════════════════════════════════════════════════════════ */
export default function EmpowermentContract({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<EcForm>(() => ({
    contract_no: "",
    contract_date: formatBsFull(todayBs()),
    contract_place: "",
    program_name: "",
    party1_name: "",
    party1_address: "",
    party1_rep: "",
    party1_role: "कार्यक्रम संयोजक",
    party1_id: "",
    party1_phone: "",
    party2_name: "",
    party2_address: "",
    party2_id: "",
    party2_phone: "",
    party2_email: "",
    guardian_name: "",
    guardian_phone: "",
    empowerment_scope: "सीप विकास तथा आय आर्जन",
    participant_goal: "",
    support_package: "तालिम, सामग्री तथा प्रारम्भिक सहयोग",
    financial_terms: "कार्यक्रम अवधिभर चरणबद्ध रुपमा निःशुल्क सहयोग उपलब्ध गराइने ।",
    start_date: formatBsFull(todayBs()),
    end_date: "",
    duration: "१ वर्ष",
    worksite_address: "",
    notice_days: "१५",
    witness_1_name: "",
    witness_1_address: "",
    witness_2_name: "",
    witness_2_address: "",
    review_date: formatBsFull(todayBs()),
    milestone_status: "सम्पन्न",
    skill_outcome: "",
    resource_outcome: "",
    impact_outcome: "",
    compliance_outcome: "",
    settlement_date: formatBsFull(todayBs()),
    settlement_status: "सफलतापूर्वक सम्पन्न",
    settlement_details: "कुनै बाँकी भुक्तानी वा सामग्री दायित्व नरहने गरी आपसी सहमतिमा फर्स्यौट ।",
  }));

  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  /* ── wizard state (the format process) ────────────────────── */
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const stepperRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<EcForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof EcForm; msg: string }[] = [];
    if (!data.contract_no.trim()) list.push({ key: "contract_no", msg: p("करार नं. आवश्यक छ", "Contract no. is required") });
    if (!data.contract_date.trim()) list.push({ key: "contract_date", msg: p("करार मिति आवश्यक छ", "Contract date is required") });
    if (!data.contract_place.trim()) list.push({ key: "contract_place", msg: p("करार स्थान आवश्यक छ", "Contract place is required") });
    if (!data.program_name.trim()) list.push({ key: "program_name", msg: p("कार्यक्रमको नाम आवश्यक छ", "Program name is required") });
    if (!data.empowerment_scope.trim()) list.push({ key: "empowerment_scope", msg: p("सशक्तिकरण क्षेत्र आवश्यक छ", "Empowerment scope is required") });
    if (!data.party1_name.trim()) list.push({ key: "party1_name", msg: p("पहिलो पक्षको नाम / संस्था आवश्यक छ", "First party name is required") });
    if (!data.party1_rep.trim()) list.push({ key: "party1_rep", msg: p("पहिलो पक्षको प्रतिनिधि आवश्यक छ", "First party representative is required") });
    if (!data.party1_phone.trim()) list.push({ key: "party1_phone", msg: p("पहिलो पक्षको सम्पर्क नं. आवश्यक छ", "First party phone is required") });
    if (!data.party2_name.trim()) list.push({ key: "party2_name", msg: p("दोस्रो पक्षको नाम / समूह आवश्यक छ", "Second party name is required") });
    if (!data.party2_address.trim()) list.push({ key: "party2_address", msg: p("दोस्रो पक्षको ठेगाना आवश्यक छ", "Second party address is required") });
    if (!data.party2_phone.trim()) list.push({ key: "party2_phone", msg: p("दोस्रो पक्षको सम्पर्क नं. आवश्यक छ", "Second party phone is required") });
    if (!data.start_date.trim()) list.push({ key: "start_date", msg: p("सुरु मिति आवश्यक छ", "Start date is required") });
    if (!data.end_date.trim()) list.push({ key: "end_date", msg: p("समाप्ति मिति आवश्यक छ", "End date is required") });
    if (!data.duration.trim()) list.push({ key: "duration", msg: p("अवधि आवश्यक छ", "Duration is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof EcForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── wizard navigation ────────────────────────────────────── */
  const goTo = (n: number) => {
    const clamped = Math.max(1, Math.min(STEP_COUNT, n));
    setStep(clamped);
    setMaxStep((m) => Math.max(m, clamped));
    /* bring the stepper + fresh step panel into view (Navbar-safe) */
    stepperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const back = () => goTo(step - 1);

  const reveal = (key: keyof EcForm) => {
    document.getElementById(`ec-${String(key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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
      const res = await fetch(apiUrl("/empowerment-contract/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify(data),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "empowerment-contract", amount: j402.error.details.amount_npr ?? 0, title: "Empowerment Contract", titleNe: "सशक्तिकरण करारनामा" });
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
      const name = m ? decodeURIComponent(m[1]) : "Empowerment_Contract_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("४ कागजातको प्याक तयार भयो — डाउनलोड सुरु भयो", "4-document pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: EcView = { data };
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the four documents this service prints (step १ overview + review) */
  const packDocs: [string, string][] = [
    [p("पृष्ठ १", "Page 1"), p("सशक्तिकरण करारनामा (Empowerment Contract)", "Empowerment contract")],
    [p("पृष्ठ २", "Page 2"), p("कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम", "Program enrollment & consent form")],
    [p("पृष्ठ ३", "Page 3"), p("प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण", "Progress report & completion certificate")],
    [p("पृष्ठ ४", "Page 4"), p("करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र", "Amendment / termination & settlement agreement")],
  ];

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps. Step switches swap whole
     step panels (never the focused input mid-keystroke). */
  return (
    <EcCtx.Provider value={{ data, set, issueFor }}>
      <style>{`
@keyframes ecStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.ec-step-anim{animation:ecStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.ec-step-anim{animation:none}}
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
            {p("सशक्तिकरण करारनामा प्याक", "Empowerment Contract Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("सशक्तिकरण प्याक", "Empowerment pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("४ पृष्ठको प्याक", "4-page pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("७ मिनेट", "7 min")}</span>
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
          <div key={step} className="ec-step-anim space-y-4">

            {/* ═══ चरण १ — करार र कार्यक्रम ═══ */}
            {step === 1 && (
              <Section icon="handshake" title={p("करार र कार्यक्रम", "Contract & Program")}
                sub={p("यो सेवाबाट के बन्छ — करार र कार्यक्रमको विवरणसँगै ।", "What this service produces — with the contract & program details.")}>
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
                  <Icon n="sparkles" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                  {p("क्षमता विकास, सीप हस्तान्तरण, आर्थिक/सामाजिक सशक्तिकरण एवं सहकार्य सम्झौताको पूरा ४-पृष्ठको आधिकारिक प्याक ।", "The complete official 4-page suite for capacity building, skill transfer, economic/social empowerment & cooperation.")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("करार नं.", "Contract no.")} required>
                    <Txt k="contract_no" ph="सशि-करार-२०८२-०१" />
                  </Field>
                  <Field label={p("करार मिति", "Contract date")} required
                    hint={p("वि.सं. मा भर्नुहोस् — जस्तोः २०८२ साल मंसिर १५", "Enter in BS — e.g. २०८२ साल मंसिर १५")}>
                    <Txt k="contract_date" ph="२०८२ साल मंसिर १५" />
                  </Field>
                  <Field label={p("करार स्थान", "Contract place")} required>
                    <Txt k="contract_place" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                  </Field>
                  <Field label={p("कार्यक्रम / परियोजनाको नाम", "Program / project name")} required>
                    <Txt k="program_name" ph="महिला सीप विकास कार्यक्रम २०८२" />
                  </Field>
                  <Field label={p("सशक्तिकरण क्षेत्र (Scope)", "Empowerment scope")} required
                    className="sm:col-span-2"
                    hint={p("जस्तोः सीप विकास तथा आय आर्जन / तालिम / पहुँच विस्तार", "e.g. skill development & income generation / training / access expansion")}>
                    <Txt k="empowerment_scope" ph="सीप विकास तथा आय आर्जन" />
                  </Field>
                  <Field label={p("सहभागीको अपेक्षा / लक्ष्य", "Participant goal")} className="sm:col-span-2"
                    hint={p("मञ्जुरीनामा फारममा छापिन्छ ।", "Prints in the enrollment & consent form.")}>
                    <Txt k="participant_goal" ph="सिलाई-बुनाई तालिम लिई आफ्नै सानो उद्यम सुरु गर्ने" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण २ — पहिलो पक्ष ═══ */}
            {step === 2 && (
              <Section icon="building" title={p("पहिलो पक्ष — सशक्तिकरण प्रदायक", "First Party — Provider")}
                sub={p("करारनामाको पक्ष तालिकामा छपाई हुन्छ ।", "Prints in the contract's party table.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("संस्था / समूहको नाम", "Organization name")} required>
                    <Txt k="party1_name" ph="नमस्ते सामाजिक संस्था / उज्ज्वल तालिम केन्द्र" />
                  </Field>
                  <Field label={p("सम्पर्क नं.", "Phone")} required>
                    <Txt k="party1_phone" ph="०१-४४५५६६ / ९८४१२३४५६७" />
                  </Field>
                  <Field label={p("ठेगाना", "Address")} className="sm:col-span-2">
                    <Txt k="party1_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                  </Field>
                  <Field label={p("अख्तियारप्राप्त प्रतिनिधिको नाम", "Authorized representative")} required>
                    <Txt k="party1_rep" ph="सरिता अधिकारी" />
                  </Field>
                  <Field label={p("प्रतिनिधिको पद", "Designation / role")}>
                    <Txt k="party1_role" ph="कार्यक्रम संयोजक" />
                  </Field>
                  <Field label={p("दर्ता / PAN / ना.प्र.नं.", "Registration / PAN / citizenship no.")}
                    className="sm:col-span-2">
                    <Txt k="party1_id" ph="दर्ता नं. ५६७८९ / PAN ३०१२३४५६" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — दोस्रो पक्ष ═══ */}
            {step === 3 && (
              <Section icon="user-check" title={p("दोस्रो पक्ष — सशक्तिकरण प्राप्तकर्ता / सहभागी", "Second Party — Participant")}
                sub={p("करारनामा र मञ्जुरीनामा फारम दुवैमा छपाई हुन्छ ।", "Prints in both the contract and the consent form.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("सहभागी / समूहको नाम", "Participant / group name")} required>
                    <Txt k="party2_name" ph="गीता तामाङ / उज्ज्वल महिला समूह" />
                  </Field>
                  <Field label={p("सम्पर्क नं.", "Phone")} required>
                    <Txt k="party2_phone" ph="९८५१२३४५६७" />
                  </Field>
                  <Field label={p("ठेगाना", "Address")} required className="sm:col-span-2">
                    <Txt k="party2_address" ph="ललितपुर महानगरपालिका-५, जावलाखेल" />
                  </Field>
                  <Field label={p("ना.प्र.नं. / दर्ता नं.", "Citizenship / registration no.")}>
                    <Txt k="party2_id" ph="६७-०१-७९-०५६७८" />
                  </Field>
                  <Field label={p("इमेल", "Email")}>
                    <Txt k="party2_email" ph="geeta@gmail.com" />
                  </Field>
                  <Field label={p("संरक्षक / आपत्कालीन सम्पर्कको नाम", "Guardian / emergency contact name")}>
                    <Txt k="guardian_name" ph="राम बहादुर तामाङ (श्रीमान्)" />
                  </Field>
                  <Field label={p("संरक्षकको सम्पर्क नं.", "Guardian phone")}>
                    <Txt k="guardian_phone" ph="९८४१२३४५६७" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ४ — सहयोग र शर्त ═══ */}
            {step === 4 && (
              <>
                <Section icon="package" title={p("सहयोग प्याकेज तथा आर्थिक शर्त", "Support package & financial terms")}
                  sub={p("करारका दफा १. र २. मा छपाई हुन्छ ।", "Prints in the contract's clauses 1 & 2.")}>
                  <Field label={p("सहयोग प्याकेज (के उपलब्ध गराइन्छ)", "Support package (what is provided)")}>
                    <Area k="support_package" ph="३ महिनाको सिलाई-बुनाई तालिम, कच्चा पदार्थ तथा उपकरण सहयोग" rows={2} />
                  </Field>
                  <Field label={p("आर्थिक / स्रोत सहयोग तथा भुक्तानी शर्त", "Financial / resource terms & payment")}
                    hint={p("रकम, किस्ता, सामग्री फिर्ता वा अन्य शर्त स्पष्ट लेख्नुहोस् ।", "State amounts, instalments, material return or other terms clearly.")}>
                    <Area k="financial_terms" ph="तालिम निःशुल्क; उपकरण अनुदानका रुपमा; कार्यक्रम सम्पन्नपछि उत्पादन बिक्रीबाट १०% कोषमा जम्मा गर्ने ।" />
                  </Field>
                </Section>

                <Section icon="calendar-check" title={p("अवधि, कार्यस्थल तथा सूचना शर्त", "Duration, worksite & notice terms")}
                  sub={p("पक्ष तालिका र दफा ४. मा छपाई हुन्छ ।", "Prints in the party table and clause 4.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सुरु मिति", "Start date")} required>
                      <Txt k="start_date" ph="२०८२ साल मंसिर २०" />
                    </Field>
                    <Field label={p("समाप्ति मिति", "End date")} required>
                      <Txt k="end_date" ph="२०८३ साल मंसिर १९" />
                    </Field>
                    <Field label={p("अवधि", "Duration")} required>
                      <Txt k="duration" ph="१ वर्ष" />
                    </Field>
                    <Field label={p("पूर्व सूचना दिनुपर्ने दिन", "Termination notice days")}
                      hint={p("शर्त उल्लंघन भएमा यति दिनको लिखित सूचना ।", "Days' written notice on condition breach.")}>
                      <Txt k="notice_days" ph="१५" />
                    </Field>
                    <Field label={p("कार्यस्थलको ठेगाना", "Worksite address")} className="sm:col-span-2">
                      <Txt k="worksite_address" ph="ललितपुर-५, जावलाखेल स्थित तालिम हल" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — प्रगति, सम्पन्नता, फर्स्यौट र साक्षी ═══ */}
            {step === 5 && (
              <>
                <Section icon="target" title={p("प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण", "Progress report & completion certificate")}
                  sub={p("पृष्ठ ३ को मूल्यांकन तालिकामा छपाई हुन्छ ।", "Prints in page 3's milestone evaluation table.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("मूल्यांकन / समीक्षा मिति", "Review / evaluation date")}>
                      <Txt k="review_date" ph="२०८३ साल मंसिर १०" />
                    </Field>
                    <Field label={p("माइलस्टोन अवस्था", "Milestone status")}>
                      <Txt k="milestone_status" ph="सम्पन्न / ८०% सम्पन्न" />
                    </Field>
                  </div>
                  <Field label={p("१. सीप विकास / तालिम उपलब्धि", "1. Skill / training outcome")}>
                    <Area k="skill_outcome" ph="३ महिनाको तालिम सम्पन्न; २० जना प्रमाणपत्र प्राप्त" rows={2} />
                  </Field>
                  <Field label={p("२. आर्थिक / स्रोत / उपकरण उपयोग", "2. Resource / equipment utilization")}>
                    <Area k="resource_outcome" ph="५ वटा सिलाई मेसिनको पूर्ण उपयोग; कच्चा पदार्थबाट उत्पादन सुरु" rows={2} />
                  </Field>
                  <Field label={p("३. आत्मनिर्भरता / आयआर्जन / नेतृत्व सुधार", "3. Self-reliance / income / leadership impact")}>
                    <Area k="impact_outcome" ph="मासिक औसत रू. ८,००० आय आर्जन सुरु; समूहको नेतृत्व क्षमता बढेको" rows={2} />
                  </Field>
                  <Field label={p("४. अभिलेख, प्रतिवेदन तथा अनुपालन अवस्था", "4. Records, reporting & compliance")}>
                    <Area k="compliance_outcome" ph="उपस्थिति तथा उत्पादन अभिलेख नियमित; प्रतिवेदन समयमै पेश" rows={2} />
                  </Field>
                </Section>

                <Section icon="file-badge" title={p("करार संशोधन / समाप्ति तथा फर्स्यौट", "Amendment / termination & settlement")}
                  sub={p("पृष्ठ ४ को सहमति पत्रमा छपाई हुन्छ ।", "Prints in page 4's settlement agreement.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("फर्स्यौट / सहमति मिति", "Settlement date")}>
                      <Txt k="settlement_date" ph="२०८३ साल मंसिर १५" />
                    </Field>
                    <Field label={p("करारको अवस्था", "Settlement status")}>
                      <Txt k="settlement_status" ph="सफलतापूर्वक सम्पन्न / आपसी सहमतिमा समाप्त" />
                    </Field>
                  </div>
                  <Field label={p("आर्थिक / सामग्री फर्स्यौट विवरण", "Financial / material settlement details")}>
                    <Area k="settlement_details" ph="उपकरण समूहको नाममा हस्तान्तरण; कुनै बाँकी भुक्तानी नरहने ।" />
                  </Field>
                </Section>

                <Section icon="users" title={p("साक्षीहरू", "Witnesses")}
                  sub={p("करारनामाको अन्त्यमा दुई साक्षी खण्ड छापिन्छ ।", "Two witness blocks print at the end of the contract.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("साक्षी १ को नाम", "Witness 1 name")}>
                      <Txt k="witness_1_name" ph="गोपाल श्रेष्ठ" />
                    </Field>
                    <Field label={p("साक्षी १ को ठेगाना", "Witness 1 address")}>
                      <Txt k="witness_1_address" ph="ललितपुर-५, जावलाखेल" />
                    </Field>
                    <Field label={p("साक्षी २ को नाम", "Witness 2 name")}>
                      <Txt k="witness_2_name" ph="नभिना गुरुङ" />
                    </Field>
                    <Field label={p("साक्षी २ को ठेगाना", "Witness 2 address")}>
                      <Txt k="witness_2_address" ph="काठमाडौं-१०, बानेश्वर" />
                    </Field>
                  </div>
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
                  <ReviewGroup icon="handshake" title={p("करार र कार्यक्रम", "Contract & program")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("करार नं.", "Contract no."), data.contract_no],
                      [p("मिति / स्थान", "Date / place"), `${data.contract_date} · ${data.contract_place}`],
                      [p("कार्यक्रम", "Program"), data.program_name],
                      [p("क्षेत्र", "Scope"), data.empowerment_scope],
                      [p("सहभागीको लक्ष्य", "Participant goal"), data.participant_goal],
                    ]} />
                  <ReviewGroup icon="building" title={p("पहिलो पक्ष (प्रदायक)", "First party (provider)")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("संस्था", "Organization"), data.party1_name],
                      [p("प्रतिनिधि (पद)", "Representative (role)"), `${data.party1_rep} (${data.party1_role})`],
                      [p("सम्पर्क", "Phone"), data.party1_phone],
                      [p("दर्ता / PAN", "Reg. / PAN"), data.party1_id],
                    ]} />
                  <ReviewGroup icon="user-check" title={p("दोस्रो पक्ष (सहभागी)", "Second party (participant)")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("नाम / समूह", "Name / group"), data.party2_name],
                      [p("ठेगाना", "Address"), data.party2_address],
                      [p("सम्पर्क / इमेल", "Phone / email"), `${data.party2_phone} · ${data.party2_email}`],
                      [p("ना.प्र. / दर्ता नं.", "Citizenship / reg."), data.party2_id],
                      [p("संरक्षक", "Guardian"), `${data.guardian_name} (${data.guardian_phone})`],
                    ]} />
                  <ReviewGroup icon="package" title={p("सहयोग र शर्त", "Support & terms")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("सहयोग प्याकेज", "Support package"), data.support_package],
                      [p("अवधि (सुरु–अन्त्य)", "Duration (start–end)"), `${data.duration} · ${data.start_date} – ${data.end_date}`],
                      [p("कार्यस्थल", "Worksite"), data.worksite_address],
                      [p("पूर्व सूचना", "Notice days"), `${data.notice_days} ${p("दिन", "days")}`],
                    ]} />
                  <ReviewGroup icon="target" title={p("प्रगति र सम्पन्नता", "Progress & completion")} stepNo={5} onGo={goTo}
                    rows={[
                      [p("मूल्यांकन मिति", "Review date"), data.review_date],
                      [p("अवस्था", "Status"), data.milestone_status],
                      [p("सीप उपलब्धि", "Skill outcome"), data.skill_outcome],
                      [p("प्रभाव", "Impact"), data.impact_outcome],
                    ]} />
                  <ReviewGroup icon="file-badge" title={p("फर्स्यौट र साक्षी", "Settlement & witnesses")} stepNo={5} onGo={goTo}
                    rows={[
                      [p("फर्स्यौट मिति", "Settlement date"), data.settlement_date],
                      [p("अवस्था", "Status"), data.settlement_status],
                      [p("फर्स्यौट विवरण", "Settlement details"), data.settlement_details],
                      [p("साक्षी १ / २", "Witness 1 / 2"), `${data.witness_1_name} · ${data.witness_2_name}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p("सबै भयो? अब ४ कागजातको सशक्तिकरण प्याक बनाउनुहोस् ।", "All set? Generate your 4-document empowerment pack.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("सशक्तिकरण करारनामा + सहभागिता तथा मञ्जुरीनामा फारम + प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण + संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र — Kalimati फन्टमा एउटै .docx मा ।",
                        "Empowerment contract + enrollment & consent form + progress report & completion certificate + amendment / termination & settlement agreement — one .docx in Kalimati font.")}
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

        {/* ── right: live preview (four pages) ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">{`A4 · Kalimati ×${toNepaliDigits("4")}`}</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] space-y-5 overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <Paper label={p("पृष्ठ १ — सशक्तिकरण करारनामा", "Page 1 — Empowerment contract")}>
                <ContractPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ २ — सहभागिता तथा मञ्जुरीनामा फारम", "Page 2 — Enrollment & consent form")}>
                <ConsentPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ३ — प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण", "Page 3 — Progress report & completion certificate")}>
                <ProgressPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ४ — संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र", "Page 4 — Amendment / termination & settlement")}>
                <SettlementPaper v={view} />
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
                      {p("४ कागजातको प्याक तयार भयो", "4-document pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </EcCtx.Provider>
  );
}
