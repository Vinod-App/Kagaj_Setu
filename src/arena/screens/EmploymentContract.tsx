"use client";
/* ═══════════════════════════════════════════════════════════════
   Employment Contract (रोजगार सम्झौता) — dedicated visitor-driven
   auto-generator for the official 4-page Employment Contract
   suite, built as a 6-step wizard format process (स्टेपर +
   प्रगति पट्टी):

     चरण १ — कम्पनी र करार      (company letterhead, dispatch &
                                  contract metadata + the
                                  four-document pack overview)
     चरण २ — कर्मचारी विवरण    (employee personal, ID, bank &
                                  emergency — the Joining KYC)
     चरण ३ — पद र रोजगार शर्त  (job title, level, department,
                                  type, duties, location, joining
                                  date, duration & probation)
     चरण ४ — पारिश्रमिक र समय  (salary, allowances, benefits +
                                  daily/weekly hours & weekly off)
     चरण ५ — साक्षी र प्रमाणपत्र (two witnesses + confirmation /
                                  relieving & conduct remark)
     चरण ६ — समीक्षा र नियन्त्रण (review groups, pending-issue
                                  control + generate the .docx)

   The generated pack itself stays the official four-document
   suite (Employment_Contract_Pack_Dynamic_Template.docx):

     पृष्ठ १ — नियुक्ति पत्र (Appointment Letter): centered
                letterhead + double rule, पत्र संख्या / चलानी नं.
                / मिति line, श्री employee block, underlined विषय,
                महोदय body, the 5-row appointment summary table and
                the employee / employer signature pair
     पृष्ठ २ — रोजगार करारनामा (Employment Contract) — नेपालको श्रम
                ऐन, २०७४ को दफा ११ तथा श्रम नियमावली, २०७५ बमोजिम:
                centered heading + double rule, करार नं./मिति/स्थान
                line, opening paragraph, the प्रथम पक्ष (रोजगारदाता)
                / दोस्रो पक्ष (कर्मचारी) party table, the करारका शर्त
                १.–७. clauses, साक्षी line and the signature/stamp
                pair
     पृष्ठ ३ — कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता
                कबुलियतनामा (NDA): letterhead again, the 8-row KYC
                table, the गोपनीयता तथा आचारसंहिता कबुलियतनामा
                declaration and the thumbprint / HR pair
     पृष्ठ ४ — खण्ड (क) परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र र
                खण्ड (ख) अनुभव तथा कार्यमुक्ति प्रमाणपत्र

   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/employment-contract/generate → .docx download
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
  /* company, letterhead & contract metadata */
  company_name: string;
  company_address: string;
  reg_number: string;
  pan_number: string;
  company_phone: string;
  fiscal_year: string;
  dispatch_no: string;
  issue_date: string;
  contract_no: string;
  contract_date: string;
  contract_place: string;
  employer_rep: string;
  employer_role: string;
  /* employee personal, identification, bank & emergency (Joining KYC) */
  employee_name: string;
  employee_guardian: string;
  employee_spouse: string;
  employee_dob: string;
  employee_address: string;
  employee_temp_address: string;
  employee_cit_no: string;
  employee_pan: string;
  employee_ssf: string;
  employee_phone: string;
  employee_education: string;
  employee_experience: string;
  bank_name: string;
  bank_account_no: string;
  emergency_contact_name: string;
  emergency_relation: string;
  emergency_phone: string;
  /* role, terms, compensation, schedule & witnesses */
  job_title: string;
  job_level: string;
  department: string;
  employment_type: string;
  contract_duration: string;
  probation_period: string;
  joining_date: string;
  work_location: string;
  job_duties: string;
  daily_hours: string;
  weekly_hours: string;
  weekly_off: string;
  basic_salary: string;
  allowances: string;
  gross_salary: string;
  benefits_summary: string;
  notice_days: string;
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* confirmation & experience / relieving */
  confirmation_date: string;
  relieving_date: string;
  conduct_remark: string;
}

/* ═══════════════════════════════════════════════════════════════
   The 6-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कम्पनी र करार", en: "Company & Contract", icon: "building" },
  { ne: "कर्मचारी विवरण", en: "Employee (Joining KYC)", icon: "user-check" },
  { ne: "पद र रोजगार शर्त", en: "Role & Terms", icon: "briefcase" },
  { ne: "पारिश्रमिक र समय", en: "Pay & Schedule", icon: "banknote" },
  { ne: "साक्षी र प्रमाणपत्र", en: "Witnesses & Certificates", icon: "file-badge" },
  { ne: "समीक्षा र नियन्त्रण", en: "Review & Control", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* per-step required keys — "Next" validates only the current step;
   the final generate validates everything */
const STEP_REQUIRED: (keyof EcForm)[][] = [
  ["company_name", "employer_rep", "contract_no", "contract_date", "contract_place"],
  ["employee_name", "employee_address"],
  ["job_title", "joining_date"],
  [],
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

/* ── bound textarea for the longer duty / remark texts ───────── */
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

/* ── bordered block table: shaded label cell + multi-line value ── */
function BlockTable({ rows, labelWidth = 26 }: { rows: [string, string[]][]; labelWidth?: number }) {
  return (
    <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <tbody>
        {rows.map(([label, lines], i) => (
          <tr key={i}>
            <td className="border border-black px-1.5 py-[5px] align-middle font-bold" style={{ background: "#F1F5F9", width: `${labelWidth}%` }}>{label}</td>
            <td className="border border-black px-1.5 py-[5px]" style={{ width: `${100 - labelWidth}%` }}>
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

/* ── the company letterhead (name / office / reg-PAN-phone) with
       the template's double horizontal rule ──────────────────── */
function Letterhead({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 15 }}>{orDots(d.company_name)}</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 10 }}>{`रजिष्टर्ड कार्यालयः ${orDots(d.company_address)}`}</p>
      <p className="mt-0.5" style={{ fontSize: 9.5 }}>
        {`कम्पनी दर्ता नं. ${orDots(d.reg_number)}  |  स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)}  |  सम्पर्कः ${orDots(d.company_phone)}`}
      </p>
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
    </div>
  );
}

/* ── centered heading (bold + underlined) + optional sub-line +
       the template's double horizontal rule ──────────────────── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 13 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
    </>
  );
}

/* ── preview १ — नियुक्ति पत्र (Appointment Letter) ───────────── */
function AppointmentPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 10 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.dispatch_no)}  |  मितिः ${orDots(d.issue_date)}`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 11 }}>{`श्री ${orDots(d.employee_name)},`}</p>
      <p className="mt-0.5" style={{ fontSize: 10.5 }}>{`ठेगानाः ${orDots(d.employee_address)}`}</p>
      <p className="mt-0.5" style={{ fontSize: 10 }}>
        {`ना.प्र.नं.ः ${orDots(d.employee_cit_no)}  |  सम्पर्कः ${orDots(d.employee_phone)}`}
      </p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12 }}>
        {`विषयः ${orDots(d.job_title)} पदमा नियुक्ति गरिएको बारे ।`}
      </p>
      <p className="mt-2" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(d.company_name)} को रिक्त रहेको ${orDots(d.job_title)} पदमा (विभागः ${orDots(d.department)}, रोजगारीको किसिमः ${orDots(d.employment_type)}) तपाईंलाई श्रम ऐन, २०७४ तथा कम्पनीको प्रचलित कर्मचारी सेवा शर्त नियमावलीको अधीनमा रही मिति ${orDots(d.joining_date)} गते देखि लागू हुने गरी नियुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`}
      </p>
      <LvTable rows={[
        ["पद तथा तह / विभाग", `${orDots(d.job_title)} (${orDots(d.job_level)}) — ${orDots(d.department)}`],
        ["नियुक्ति प्रकार तथा परीक्षणकाल", `${orDots(d.employment_type)}  |  परीक्षणकालः ${orDots(d.probation_period)}`],
        ["कार्यस्थल (Work Location)", orDots(d.work_location)],
        ["मासिक पारिश्रमिक तथा सुविधा", `आधारभूत तलब रू. ${orDots(d.basic_salary)} + भत्ता रू. ${orDots(d.allowances)} (जम्मा मासिक रू. ${orDots(d.gross_salary)})`],
        ["दशैं खर्च / संचय कोष / SSF", orDots(d.benefits_summary)],
      ]} />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`तपाईंले मिति ${orDots(d.joining_date)} गते भित्र आवश्यक शैक्षिक योग्यता, नागरिकता, पान (PAN) प्रमाणपत्र तथा निरोगिताको प्रमाणपत्र सहित उपस्थित भई रोजगार करारनामा (Employment Contract) मा सहीछाप गरी कार्यभार सम्हाल्नुहुन अनुरोध छ । सफल कार्यकालको शुभकामना व्यक्त गर्दछौं ।`}
      </p>
      <SignPair
        left={{
          head: "नियुक्ति बुझिलिने कर्मचारीः",
          lines: [`नामः ${orDots(d.employee_name)}`, `मितिः ${orDots(d.joining_date)}`],
        }}
        right={{
          head: "कम्पनीको तर्फबाट (रोजगारदाता):",
          lines: [`नामः ${orDots(d.employer_rep)}`, `पदः ${orDots(d.employer_role)} (छाप)`],
        }}
      />
    </div>
  );
}

/* ── preview २ — रोजगार करारनामा (श्रम ऐन दफा ११) ─────────────── */
function ContractPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="रोजगार करारनामा (Employment Contract)"
        sub="(नेपालको श्रम ऐन, २०७४ को दफा ११ तथा श्रम नियमावली, २०७५ बमोजिम तयार गरिएको)"
      />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 9.5 }}>
        {`करार नं.ः ${orDots(d.contract_no)}  |  मितिः ${orDots(d.contract_date)}  |  स्थानः ${orDots(d.contract_place)}`}
      </p>
      <p className="mt-2 text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(d.contract_date)} गते का दिन ${orDots(d.contract_place)} मा देहायका रोजगारदाता र श्रमिक/कर्मचारीबीच श्रम ऐन, २०७४ बमोजिम सेवा शर्त, पारिश्रमिक, कामको समय तथा दायित्व निर्धारण गर्न यो रोजगार करारनामा गरिएको छः`}
      </p>

      <BlockTable rows={[
        ["प्रथम पक्ष (रोजगारदाता)", [
          `संस्था/कम्पनीः ${orDots(d.company_name)}  |  ठेगानाः ${orDots(d.company_address)}`,
          `दर्ता नं.ः ${orDots(d.reg_number)}  |  PAN: ${orDots(d.pan_number)}  |  प्रतिनिधिः ${orDots(d.employer_rep)} (${orDots(d.employer_role)})`,
        ]],
        ["दोस्रो पक्ष (कर्मचारी)", [
          `नामः ${orDots(d.employee_name)}  |  बाबु/पतिको नामः ${orDots(d.employee_guardian)}`,
          `ठेगानाः ${orDots(d.employee_address)}  |  ना.प्र.नं.ः ${orDots(d.employee_cit_no)}`,
          `PAN: ${orDots(d.employee_pan)}  |  फोनः ${orDots(d.employee_phone)}`,
        ]],
      ]} />

      <p className="mt-2.5 font-bold underline" style={{ fontSize: 10 }}>करारका शर्त तथा व्यवस्थाहरुः</p>
      <div className="mt-1 space-y-1 text-justify" style={{ fontSize: 9.5, lineHeight: 1.55 }}>
        <p>{`१. पद, कार्यविवरण र कार्यस्थलः दोस्रो पक्षले ${orDots(d.job_title)} पदमा रही ${orDots(d.work_location)} मा कार्य सम्पादन गर्नेछ । पद अनुसारको मुख्य जिम्मेवारीः ${orDots(d.job_duties)} ।`}</p>
        <p>{`२. करार अवधि र परीक्षणकालः यो करार मिति ${orDots(d.joining_date)} देखि लागू हुनेछ (${orDots(d.employment_type)} — अवधिः ${orDots(d.contract_duration)}) । सुरुको ${orDots(d.probation_period)} परीक्षणकाल रहनेछ ।`}</p>
        <p>{`३. काम गर्ने समय र बिदाः दैनिक ${orDots(d.daily_hours)} घण्टा (साप्ताहिक ${orDots(d.weekly_hours)} घण्टा) काम गर्नुपर्नेछ । साप्ताहिक बिदा ${orDots(d.weekly_off)} रहनेछ र घरबिदा, बिरामी बिदा तथा सार्वजनिक बिदा श्रम ऐन, २०७४ बमोजिम हुनेछ ।`}</p>
        <p>{`४. पारिश्रमिक, भत्ता र सामाजिक सुरक्षाः मासिक आधारभूत तलब रू. ${orDots(d.basic_salary)}, भत्ता रू. ${orDots(d.allowances)} (जम्मा रू. ${orDots(d.gross_salary)}) प्रत्येक महिना भुक्तानी गरिनेछ । ${orDots(d.benefits_summary)} र आयकर कानून बमोजिम कट्टी हुनेछ ।`}</p>
        <p>{`५. आचरण, गोपनीयता र नन–कम्पिटः दोस्रो पक्षले कम्पनीको व्यावसायिक सूचना, ग्राहक विवरण र सफ्टवेयर/डाटा गोप्य राख्नेछ । अन्यत्र दोहोरो रोजगारी वा प्रतिस्पर्धी कार्य गर्न पाइने छैन ।`}</p>
        <p>{`६. करार अन्त्य र सूचना अवधिः राजीनामा दिन वा सेवा अन्त्य गर्न श्रम ऐन, २०७४ को दफा १४४ बमोजिम ${orDots(d.notice_days)} दिनको अग्रिम लिखित सूचना दिनुपर्नेछ ।`}</p>
        <p>{`७. विवाद समाधानः आपसी छलफलबाट विवाद समाधान नभए प्रचलित श्रम ऐन, २०७४ तथा नेपाल कानून बमोजिम हुनेछ ।`}</p>
      </div>

      <p className="mt-2.5 font-bold" style={{ fontSize: 9.5 }}>
        {`साक्षीहरुः (१) ${orDots(d.witness_1_name)} (${orDots(d.witness_1_address)})   |   (२) ${orDots(d.witness_2_name)} (${orDots(d.witness_2_address)})`}
      </p>

      <SignPair
        left={{
          head: "प्रथम पक्ष (रोजगारदाता) को सहीछापः",
          lines: [`नामः ${orDots(d.employer_rep)} (${orDots(d.company_name)} - छाप)`],
        }}
        right={{
          head: "दोस्रो पक्ष (कर्मचारी) को सहीछापः",
          lines: [`नामः ${orDots(d.employee_name)}`, `मितिः ${orDots(d.contract_date)}`],
        }}
      />
    </div>
  );
}

/* ── preview ३ — Joining KYC तथा NDA ─────────────────────────── */
function KycPaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)" />
      <BlockTable labelWidth={32} rows={[
        ["कर्मचारीको पूरा नाम / जन्म मिति", [`${orDots(d.employee_name)}  |  जन्म मितिः ${orDots(d.employee_dob)}`]],
        ["स्थायी तथा हालको ठेगाना", [`स्थायीः ${orDots(d.employee_address)}`, `हालः ${orDots(d.employee_temp_address)}`]],
        ["ना.प्र.नं. / PAN नं. / SSF नं.", [`ना.प्र.नं.ः ${orDots(d.employee_cit_no)}  |  PAN: ${orDots(d.employee_pan)}  |  SSF: ${orDots(d.employee_ssf)}`]],
        ["बाबु/आमा तथा पति/पत्नीको नाम", [`बाबुः ${orDots(d.employee_guardian)}  |  अन्यः ${orDots(d.employee_spouse)}`]],
        ["शैक्षिक योग्यता तथा अनुभव", [`${orDots(d.employee_education)}  |  अनुभवः ${orDots(d.employee_experience)}`]],
        ["बैंक खाता विवरण (तलब भुक्तानी)", [`बैंकः ${orDots(d.bank_name)}  |  खाता नं.ः ${orDots(d.bank_account_no)}`]],
        ["आपत्कालीन सम्पर्क व्यक्ति", [`${orDots(d.emergency_contact_name)} (${orDots(d.emergency_relation)}) — फोनः ${orDots(d.emergency_phone)}`]],
        ["कार्यभार सम्हालेको मिति र समय", [`मितिः ${orDots(d.joining_date)}  |  समयः बिहान १०:०० बजे`]],
      ]} />

      <p className="mt-2.5 font-bold underline" style={{ fontSize: 10.5 }}>
        गोपनीयता तथा आचारसंहिता कबुलियतनामा (Non-Disclosure &amp; Code of Conduct):
      </p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>
        {`म ${orDots(d.employee_name)} यस ${orDots(d.company_name)} मा ${orDots(d.job_title)} पदमा कार्यरत रहँदा तथा सेवाबाट अलग भएपछि समेत कम्पनीको गोप्य सूचना, ग्राहक सूची, वित्तीय विवरण, पासवर्ड, सफ्टवेयर कोड तथा बौद्धिक सम्पत्ति तेस्रो पक्षलाई नदिने र दुरुपयोग नगर्ने कबुल गर्दछु । माथि उल्लिखित व्यक्तिगत विवरण सत्य र दुरुस्त छन्; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरिदिएँ ।`}
      </p>
      <SignPair
        left={{
          head: "कर्मचारीको सहीछाप (दायाँ/बायाँ औंठा छाप सहित):",
          lines: [`नामः ${orDots(d.employee_name)}`, `मितिः ${orDots(d.joining_date)}`],
        }}
        right={{
          head: "प्रमाणित गर्ने (HR / प्रशासन प्रमुख):",
          lines: [`नामः ${orDots(d.employer_rep)} (${orDots(d.company_name)} - छाप)`],
        }}
      />
    </div>
  );
}

/* ── preview ४ — सेवा निरन्तरता तथा कार्यमुक्ति प्रमाणपत्र ────── */
function CertificatePaper({ v }: { v: EcView }) {
  const d = v.data;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12 }}>
        खण्ड (क): परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र (Confirmation Letter)
      </p>
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
      <p className="mt-2 text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>
        {`मिति ${orDots(d.confirmation_date)} — श्री ${orDots(d.employee_name)} (${orDots(d.job_title)}, ${orDots(d.department)}) ले मिति ${orDots(d.joining_date)} देखि ${orDots(d.probation_period)} को परीक्षणकाल सन्तोषजनक रुपमा सम्पन्न गर्नुभएकोले मिति ${orDots(d.confirmation_date)} देखि लागू हुने गरी सेवा निरन्तरता (Confirmation) प्रदान गरिएको व्यहोरा जानकारी गराइन्छ । करारका अन्य शर्त तथा सुविधा यथावत् रहनेछन् ।`}
      </p>
      <SignPair
        left={{
          head: "बुझिलिने कर्मचारीः",
          lines: [`नामः ${orDots(d.employee_name)}`],
        }}
        right={{
          head: "अधिकृत हस्ताक्षरकर्ताः",
          lines: [`नामः ${orDots(d.employer_rep)} (${orDots(d.employer_role)})`],
        }}
      />

      <p className="mt-7 text-center font-bold underline" style={{ fontSize: 12 }}>
        खण्ड (ख): अनुभव तथा कार्यमुक्ति प्रमाणपत्र (Experience &amp; Relieving Letter)
      </p>
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10.5 }}>
        विषयः अनुभव तथा कार्यमुक्ति प्रमाणपत्र ।
      </p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10, lineHeight: 1.6 }}>
        {`प्रमाणित गरिन्छ कि श्री ${orDots(d.employee_name)} (ठेगानाः ${orDots(d.employee_address)}, ना.प्र.नं.ः ${orDots(d.employee_cit_no)}) यस ${orDots(d.company_name)} मा मिति ${orDots(d.joining_date)} देखि मिति ${orDots(d.relieving_date)} सम्म ${orDots(d.job_title)} पदमा कार्यरत रहनुभएको थियो । कार्यरत रहँदा उहाँको कार्यसम्पादन, इमान्दारिता र आचरण ${orDots(d.conduct_remark)} रहेको र कम्पनीसँगको सम्पूर्ण हिसाब तथा जिन्सी सामान फर्स्यौट भइसकेकोले यो अनुभव तथा कार्यमुक्ति प्रमाणपत्र प्रदान गरिएको छ । उहाँको उज्ज्वल भविष्यको कामना गर्दछौं ।`}
      </p>
      <SignPair
        left={{
          head: "",
          lines: ["(कम्पनीको छाप)"],
        }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.employer_rep)}`, `पदः ${orDots(d.employer_role)}  |  मितिः ${orDots(d.relieving_date)}`],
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
export default function EmploymentContract({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<EcForm>(() => ({
    company_name: "",
    company_address: "",
    reg_number: "",
    pan_number: "",
    company_phone: "",
    fiscal_year: "२०८२/०८३",
    dispatch_no: "",
    issue_date: formatBsFull(todayBs()),
    contract_no: "",
    contract_date: formatBsFull(todayBs()),
    contract_place: "",
    employer_rep: "",
    employer_role: "प्रबन्ध निर्देशक",
    employee_name: "",
    employee_guardian: "",
    employee_spouse: "",
    employee_dob: "",
    employee_address: "",
    employee_temp_address: "",
    employee_cit_no: "",
    employee_pan: "",
    employee_ssf: "",
    employee_phone: "",
    employee_education: "",
    employee_experience: "",
    bank_name: "",
    bank_account_no: "",
    emergency_contact_name: "",
    emergency_relation: "",
    emergency_phone: "",
    job_title: "",
    job_level: "",
    department: "",
    employment_type: "स्थायी (पूर्णकालीन)",
    contract_duration: "२ वर्ष",
    probation_period: "६ महिना",
    joining_date: formatBsFull(todayBs()),
    work_location: "",
    job_duties: "",
    daily_hours: "८",
    weekly_hours: "४८",
    weekly_off: "शनिबार",
    basic_salary: "",
    allowances: "",
    gross_salary: "",
    benefits_summary: "दशैं खर्च, सञ्चय कोष तथा SSF लाभ",
    notice_days: "३०",
    witness_1_name: "",
    witness_1_address: "",
    witness_2_name: "",
    witness_2_address: "",
    confirmation_date: "",
    relieving_date: "",
    conduct_remark: "अत्यन्तै सन्तोषजनक",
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
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.employer_rep.trim()) list.push({ key: "employer_rep", msg: p("रोजगारदाता प्रतिनिधिको नाम आवश्यक छ", "Employer representative is required") });
    if (!data.contract_no.trim()) list.push({ key: "contract_no", msg: p("करार नं. आवश्यक छ", "Contract no. is required") });
    if (!data.contract_date.trim()) list.push({ key: "contract_date", msg: p("करार मिति आवश्यक छ", "Contract date is required") });
    if (!data.contract_place.trim()) list.push({ key: "contract_place", msg: p("करार स्थान आवश्यक छ", "Contract place is required") });
    if (!data.employee_name.trim()) list.push({ key: "employee_name", msg: p("कर्मचारीको नाम आवश्यक छ", "Employee name is required") });
    if (!data.employee_address.trim()) list.push({ key: "employee_address", msg: p("कर्मचारीको ठेगाना आवश्यक छ", "Employee address is required") });
    if (!data.job_title.trim()) list.push({ key: "job_title", msg: p("पदको नाम आवश्यक छ", "Job title is required") });
    if (!data.joining_date.trim()) list.push({ key: "joining_date", msg: p("कार्यभार मिति आवश्यक छ", "Joining date is required") });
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
      const res = await fetch(apiUrl("/employment-contract/generate"), {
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
          openServicePaywall({ slug: "employment-contract", amount: j402.error.details.amount_npr ?? 0, title: "Employment Contract", titleNe: "रोजगार सम्झौता" });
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
      const name = m ? decodeURIComponent(m[1]) : "Employment_Contract_Pack.docx";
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
    [p("पृष्ठ १", "Page 1"), p("नियुक्ति पत्र (Appointment Letter)", "Appointment letter")],
    [p("पृष्ठ २", "Page 2"), p("रोजगार करारनामा — श्रम ऐन, २०७४ को दफा ११", "Employment contract — Labour Act 2074 §11")],
    [p("पृष्ठ ३", "Page 3"), p("कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा NDA", "Joining KYC & NDA")],
    [p("पृष्ठ ४", "Page 4"), p("सेवा निरन्तरता तथा अनुभव / कार्यमुक्ति प्रमाणपत्र", "Confirmation & relieving certificates")],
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
            {p("रोजगार सम्झौता प्याक", "Employment Contract Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("रोजगार प्याक", "Employment pack")}</Badge>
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

            {/* ═══ चरण १ — कम्पनी र करार ═══ */}
            {step === 1 && (
              <Section icon="building" title={p("कम्पनी, लेटरहेड र करार", "Company, Letterhead & Contract")}
                sub={p("यो सेवाबाट के बन्छ — कम्पनी लेटरहेड र करार विवरणसँगै ।", "What this service produces — with the company letterhead & contract details.")}>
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
                  {p("श्रम ऐन, २०७४ अनुसारको नियुक्ति पत्र, करारनामा, Joining KYC तथा NDA र सेवा प्रमाणपत्र — पूरा ४-पृष्ठको आधिकारिक प्याक ।", "The official 4-page Labour Act 2074 suite — appointment letter, contract, Joining KYC & NDA and service certificates.")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("कम्पनीको नाम", "Company name")} required>
                    <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
                  </Field>
                  <Field label={p("रजिष्टर्ड कार्यालय (ठेगाना)", "Registered office address")}>
                    <Txt k="company_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                  </Field>
                  <Field label={p("कम्पनी दर्ता नं.", "Registration no.")}>
                    <Txt k="reg_number" ph="२५४५६७/०७८/०७९" />
                  </Field>
                  <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                    <Txt k="pan_number" ph="६०१२३४५६७" />
                  </Field>
                  <Field label={p("कम्पनी सम्पर्क", "Company phone")}>
                    <Txt k="company_phone" ph="०१-४४६६७७ / ९८४१२३४५६७" />
                  </Field>
                  <Field label={p("आर्थिक वर्ष (पत्र संख्या)", "Fiscal year (letter ref.)")}>
                    <Txt k="fiscal_year" ph="२०८२/०८३" />
                  </Field>
                  <Field label={p("चलानी नं.", "Dispatch no.")}>
                    <Txt k="dispatch_no" ph="११२३" />
                  </Field>
                  <Field label={p("नियुक्ति पत्रको मिति", "Issue date")}
                    hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                    <Txt k="issue_date" ph="२०८२ साल मंसिर १०" />
                  </Field>
                  <Field label={p("करार नं.", "Contract no.")} required>
                    <Txt k="contract_no" ph="एनटीपी-करार-२०८२-०५" />
                  </Field>
                  <Field label={p("करार मिति", "Contract date")} required
                    hint={p("वि.सं. मा भर्नुहोस् — जस्तोः २०८२ साल मंसिर १५", "Enter in BS — e.g. २०८२ साल मंसिर १५")}>
                    <Txt k="contract_date" ph="२०८२ साल मंसिर १५" />
                  </Field>
                  <Field label={p("करार स्थान", "Contract place")} required>
                    <Txt k="contract_place" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                  </Field>
                  <Field label={p("रोजगारदाता प्रतिनिधि", "Employer representative")} required>
                    <Txt k="employer_rep" ph="नेहा शर्मा" />
                  </Field>
                  <Field label={p("प्रतिनिधिको पद", "Employer role / designation")}>
                    <Txt k="employer_role" ph="प्रबन्ध निर्देशक" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण २ — कर्मचारी विवरण (Joining KYC) ═══ */}
            {step === 2 && (
              <>
                <Section icon="user-check" title={p("कर्मचारी व्यक्तिगत विवरण", "Employee Personal Details")}
                  sub={p("नियुक्ति पत्र र करारनामामा छापिन्छ ।", "Prints in the appointment letter and the contract.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कर्मचारीको पूरा नाम", "Employee full name")} required>
                      <Txt k="employee_name" ph="राम बहादुर थापा" />
                    </Field>
                    <Field label={p("जन्म मिति", "Date of birth")}>
                      <Txt k="employee_dob" ph="२०५५ साल असार १५" />
                    </Field>
                    <Field label={p("बाबु / पतिको नाम", "Father / husband name")}>
                      <Txt k="employee_guardian" ph="हरि बहादुर थापा" />
                    </Field>
                    <Field label={p("पति / पत्नी वा अन्य", "Spouse / other")}>
                      <Txt k="employee_spouse" ph="सीता थापा" />
                    </Field>
                    <Field label={p("स्थायी ठेगाना", "Permanent address")} required className="sm:col-span-2">
                      <Txt k="employee_address" ph="ललितपुर महानगरपालिका-५, जावलाखेल" />
                    </Field>
                    <Field label={p("हालको ठेगाना", "Temporary address")} className="sm:col-span-2">
                      <Txt k="employee_temp_address" ph="काठमाडौं-१०, बानेश्वर (कोठा भाडामा)" />
                    </Field>
                    <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                      <Txt k="employee_cit_no" ph="६७-०१-७९-०५६७८" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Phone")}>
                      <Txt k="employee_phone" ph="९८५१२३४५६७" />
                    </Field>
                    <Field label={p("शैक्षिक योग्यता", "Education")}>
                      <Txt k="employee_education" ph="स्नातक (BIM)" />
                    </Field>
                    <Field label={p("अनुभव", "Experience")}>
                      <Txt k="employee_experience" ph="३ वर्ष वेब डेभेलपमेन्ट" />
                    </Field>
                  </div>
                </Section>

                <Section icon="wallet" title={p("PAN, SSF, बैंक तथा आपत्कालीन सम्पर्क", "PAN, SSF, Bank & Emergency")}
                  sub={p("Joining KYC फारमको तालिकामा छापिन्छ ।", "Prints in the Joining KYC table.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कर्मचारीको PAN", "Employee PAN")}>
                      <Txt k="employee_pan" ph="६०२३४५६७८" />
                    </Field>
                    <Field label={p("SSF नं.", "SSF no.")}>
                      <Txt k="employee_ssf" ph="SSF-४५६७८" />
                    </Field>
                    <Field label={p("बैंकको नाम", "Bank name")}>
                      <Txt k="bank_name" ph="निम्ब बैंक लि." />
                    </Field>
                    <Field label={p("खाता नं.", "Account no.")}>
                      <Txt k="bank_account_no" ph="१२३४५६७८९०" />
                    </Field>
                    <Field label={p("आपत्कालीन सम्पर्क व्यक्ति", "Emergency contact name")}>
                      <Txt k="emergency_contact_name" ph="सीता थापा" />
                    </Field>
                    <Field label={p("नाता", "Relation")}>
                      <Txt k="emergency_relation" ph="श्रीमती" />
                    </Field>
                    <Field label={p("आपत्कालीन सम्पर्क फोन", "Emergency phone")}>
                      <Txt k="emergency_phone" ph="९८४१२३४५६७" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ३ — पद र रोजगार शर्त ═══ */}
            {step === 3 && (
              <Section icon="briefcase" title={p("पद, रोजगार शर्त तथा कार्यविवरण", "Role, Terms & Duties")}
                sub={p("नियुक्ति पत्रको तालिका र करारका दफा १.–२. मा छापिन्छ ।", "Prints in the appointment table and contract clauses 1–2.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("पदको नाम", "Job title")} required>
                    <Txt k="job_title" ph="सफ्टवेयर डेभेलपर" />
                  </Field>
                  <Field label={p("तह / तर्फ", "Job level")}>
                    <Txt k="job_level" ph="तह ३" />
                  </Field>
                  <Field label={p("विभाग", "Department")}>
                    <Txt k="department" ph="सूचना प्रविधि विभाग" />
                  </Field>
                  <Field label={p("रोजगारीको किसिम", "Employment type")}>
                    <Txt k="employment_type" ph="स्थायी (पूर्णकालीन) / करार" />
                  </Field>
                  <Field label={p("कार्यभार सम्हालेको मिति", "Joining date")} required
                    hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                    <Txt k="joining_date" ph="२०८२ साल मंसिर १५" />
                  </Field>
                  <Field label={p("करार अवधि", "Contract duration")}>
                    <Txt k="contract_duration" ph="२ वर्ष" />
                  </Field>
                  <Field label={p("परीक्षणकाल", "Probation period")}>
                    <Txt k="probation_period" ph="६ महिना" />
                  </Field>
                  <Field label={p("कार्यस्थल", "Work location")}>
                    <Txt k="work_location" ph="काठमाडौं-१०, बानेश्वरस्थित मुख्य कार्यालय" />
                  </Field>
                  <Field label={p("मुख्य जिम्मेवारी / कार्यविवरण", "Main duties / job description")}
                    className="sm:col-span-2"
                    hint={p("करारको दफा १. मा छापिन्छ ।", "Prints in contract clause 1.")}>
                    <Area k="job_duties" ph="वेब एप्लिकेसन विकास, कोड समीक्षा र टिम समन्वयन" rows={2} />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ४ — पारिश्रमिक र कार्यसमय ═══ */}
            {step === 4 && (
              <>
                <Section icon="banknote" title={p("पारिश्रमिक, भत्ता र सुविधा", "Salary, Allowances & Benefits")}
                  sub={p("नियुक्ति पत्रको तालिका र करारको दफा ४. मा छापिन्छ ।", "Prints in the appointment table and contract clause 4.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("आधारभूत तलब (रू.)", "Basic salary (Rs.)")}>
                      <Txt k="basic_salary" ph="४५,०००" />
                    </Field>
                    <Field label={p("भत्ता (रू.)", "Allowances (Rs.)")}>
                      <Txt k="allowances" ph="८,०००" />
                    </Field>
                    <Field label={p("जम्मा तलब (रू.)", "Gross salary (Rs.)")}>
                      <Txt k="gross_salary" ph="५३,०००" />
                    </Field>
                    <Field label={p("सूचना अवधि (दिन)", "Notice days")}
                      hint={p("श्रम ऐन, २०७४ को दफा १४४ बमोजिम ।", "Per Labour Act 2074 §144.")}>
                      <Txt k="notice_days" ph="३०" />
                    </Field>
                    <Field label={p("दशैं खर्च / संचय कोष / SSF लाभ", "Festival / provident fund / SSF benefits")}
                      className="sm:col-span-2">
                      <Area k="benefits_summary" ph="दशैं खर्च, सञ्चय कोष तथा SSF रु. ५३,००० को आधारमा" rows={2} />
                    </Field>
                  </div>
                </Section>

                <Section icon="calendar-check" title={p("कार्यसमय तथा साप्ताहिक बिदा", "Working Hours & Weekly Off")}
                  sub={p("करारको दफा ३. मा छापिन्छ ।", "Prints in contract clause 3.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("दैनिक कार्यसमय (घण्टा)", "Daily hours")}>
                      <Txt k="daily_hours" ph="८" />
                    </Field>
                    <Field label={p("साप्ताहिक कार्यसमय (घण्टा)", "Weekly hours")}>
                      <Txt k="weekly_hours" ph="४८" />
                    </Field>
                    <Field label={p("साप्ताहिक बिदा", "Weekly off")}>
                      <Txt k="weekly_off" ph="शनिबार" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — साक्षी र प्रमाणपत्र ═══ */}
            {step === 5 && (
              <>
                <Section icon="file-badge" title={p("सेवा निरन्तरता तथा कार्यमुक्ति विवरण", "Confirmation & Relieving Details")}
                  sub={p("पृष्ठ ४ का खण्ड (क) र (ख) मा छापिन्छ ।", "Prints in page 4's sections (a) & (b).")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सेवा निरन्तरता (Confirmation) मिति", "Confirmation date")}>
                      <Txt k="confirmation_date" ph="२०८३ साल असार १५" />
                    </Field>
                    <Field label={p("कार्यमुक्ति मिति", "Relieving date")}>
                      <Txt k="relieving_date" ph="२०८४ साल मंसिर १४" />
                    </Field>
                    <Field label={p("आचरण / कार्यसम्पादन टिप्पणी", "Conduct / performance remark")}
                      className="sm:col-span-2">
                      <Txt k="conduct_remark" ph="अत्यन्तै सन्तोषजनक" />
                    </Field>
                  </div>
                </Section>

                <Section icon="users" title={p("साक्षीहरू", "Witnesses")}
                  sub={p("करारनामाको अन्त्यमा साक्षी हरुको लाइन छापिन्छ ।", "The witnesses line prints at the end of the contract.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("साक्षी १ को नाम", "Witness 1 name")}>
                      <Txt k="witness_1_name" ph="गोपाल श्रेष्ठ" />
                    </Field>
                    <Field label={p("साक्षी १ को ठेगाना", "Witness 1 address")}>
                      <Txt k="witness_1_address" ph="काठमाडौं-१०, बानेश्वर" />
                    </Field>
                    <Field label={p("साक्षी २ को नाम", "Witness 2 name")}>
                      <Txt k="witness_2_name" ph="नभिना गुरुङ" />
                    </Field>
                    <Field label={p("साक्षी २ को ठेगाना", "Witness 2 address")}>
                      <Txt k="witness_2_address" ph="ललितपुर-५, जावलाखेल" />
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
                  <ReviewGroup icon="building" title={p("कम्पनी र करार", "Company & contract")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), data.company_name],
                      [p("दर्ता / PAN", "Reg. / PAN"), `${data.reg_number} · ${data.pan_number}`],
                      [p("प्रतिनिधि (पद)", "Representative (role)"), `${data.employer_rep} (${data.employer_role})`],
                      [p("करार नं.", "Contract no."), data.contract_no],
                      [p("मिति / स्थान", "Date / place"), `${data.contract_date} · ${data.contract_place}`],
                    ]} />
                  <ReviewGroup icon="user-check" title={p("कर्मचारी (Joining KYC)", "Employee (Joining KYC)")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("नाम", "Name"), data.employee_name],
                      [p("ठेगाना", "Address"), data.employee_address],
                      [p("ना.प्र. / फोन", "Citizenship / phone"), `${data.employee_cit_no} · ${data.employee_phone}`],
                      [p("बैंक खाता", "Bank account"), `${data.bank_name} · ${data.bank_account_no}`],
                      [p("आपत्कालीन सम्पर्क", "Emergency contact"), `${data.emergency_contact_name} (${data.emergency_relation})`],
                    ]} />
                  <ReviewGroup icon="briefcase" title={p("पद र रोजगार शर्त", "Role & terms")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("पद (तह)", "Title (level)"), `${data.job_title} (${data.job_level})`],
                      [p("विभाग / किसिम", "Department / type"), `${data.department} · ${data.employment_type}`],
                      [p("कार्यभार मिति", "Joining date"), data.joining_date],
                      [p("अवधि / परीक्षणकाल", "Duration / probation"), `${data.contract_duration} · ${data.probation_period}`],
                      [p("कार्यस्थल", "Work location"), data.work_location],
                    ]} />
                  <ReviewGroup icon="banknote" title={p("पारिश्रमिक र समय", "Pay & schedule")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("आधारभूत + भत्ता", "Basic + allowances"), `${data.basic_salary} + ${data.allowances}`],
                      [p("जम्मा", "Gross"), data.gross_salary],
                      [p("समय / बिदा", "Hours / off"), `${data.daily_hours} घण्टा · बिदा ${data.weekly_off}`],
                      [p("सूचना अवधि", "Notice"), `${data.notice_days} ${p("दिन", "days")}`],
                    ]} />
                  <ReviewGroup icon="file-badge" title={p("प्रमाणपत्र र साक्षी", "Certificates & witnesses")} stepNo={5} onGo={goTo}
                    rows={[
                      [p("सेवा निरन्तरता मिति", "Confirmation date"), data.confirmation_date],
                      [p("कार्यमुक्ति मिति", "Relieving date"), data.relieving_date],
                      [p("आचरण टिप्पणी", "Conduct remark"), data.conduct_remark],
                      [p("साक्षी १ / २", "Witness 1 / 2"), `${data.witness_1_name} · ${data.witness_2_name}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p("सबै भयो? अब ४ कागजातको रोजगार प्याक बनाउनुहोस् ।", "All set? Generate your 4-document employment pack.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("नियुक्ति पत्र + रोजगार करारनामा (श्रम ऐन, २०७४ को दफा ११) + Joining KYC तथा NDA + सेवा निरन्तरता तथा कार्यमुक्ति प्रमाणपत्र — Kalimati फन्टमा एउटै .docx मा ।",
                        "Appointment letter + employment contract (Labour Act 2074 §11) + Joining KYC & NDA + confirmation & relieving certificates — one .docx in Kalimati font.")}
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
              <Paper label={p("पृष्ठ १ — नियुक्ति पत्र (Appointment Letter)", "Page 1 — Appointment letter")}>
                <AppointmentPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ २ — रोजगार करारनामा (श्रम ऐन, २०७४ को दफा ११)", "Page 2 — Employment contract (Labour Act §11)")}>
                <ContractPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ३ — Joining KYC तथा NDA", "Page 3 — Joining KYC & NDA")}>
                <KycPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ४ — सेवा निरन्तरता तथा कार्यमुक्ति प्रमाणपत्र", "Page 4 — Confirmation & relieving certificates")}>
                <CertificatePaper v={view} />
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
