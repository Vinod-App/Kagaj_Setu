"use client";
/* ═══════════════════════════════════════════════════════════════
   Power of Attorney (अख्तियारनामा) — dedicated visitor-driven
   auto-generator for the official Power of Attorney pack:

     पृष्ठ A — विशेष अख्तियारनामा (Special Power of Attorney)
                with the अख्तियारी दिने पक्ष + अख्तियारी पाउने
                वारिस party tables and क)–घ) clauses
     पृष्ठ B — सामान्य अख्तियारनामा (General Power of Attorney)
                with the board-meeting certification paragraph and
                the १–५ general-authority clauses
     पृष्ठ C — मञ्जुरीनामा तथा अख्तियारनामा पत्र (Consent Letter &
                Authorization for Specific Submission / Representation)
     पृष्ठ D — अख्तियारनामा खारेजीको सूचना / पत्र (Revocation of
                Power of Attorney) with the बोधार्थ block

   • Primary action selector — Create (अख्तियारनामा बनाउने / प्रदान
     गर्ने: creation pages ONLY, revocation page NEVER included) vs
     Revoke (अख्तियारनामा खारेज गर्ने / खारेजीको सूचना: revocation
     page ONLY, creation pages NEVER included)
   • Creation sub-type chips (Special / General / Consent / All)
   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/power-of-attorney/generate → downloadable .docx
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
type PoaAction = "create" | "revoke";

interface PageSel {
  special: boolean;
  general: boolean;
  consent: boolean;
}

interface PoaForm {
  /* company / organization & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* letter numbers & dates */
  fiscal_year: string;
  dispatch_no: string;
  issue_date: string;
  board_meeting_date: string;
  validity_period: string;
  previous_poa_date: string;
  revocation_date: string;
  /* grantor / principal (अख्तियारी दिने पक्ष) */
  grantor_name: string;
  grantor_role: string;
  grantor_cit_no: string;
  /* agent / attorney-in-fact (अख्तियारी पाउने वारिस / प्रतिनिधि) */
  agent_name: string;
  agent_role: string;
  agent_address: string;
  agent_cit_no: string;
  agent_phone: string;
  /* scope & target authority */
  target_office_or_entity: string;
  special_purpose_scope: string;
}

/* ── defaults ───────────────────────────────────────────────── */
/* current BS fiscal year tag, e.g. २०८२/८३ — the पत्र संख्या year */
function currentFiscalYear(): string {
  const t = todayBs();
  const start = t.month >= 4 ? t.year : t.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, "0")}`);
}

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area / Paper / Section (and the four preview papers)
   live at module scope (one stable identity for the whole
   session); the inputs read the live form binding through
   POAFormCtx and the preview papers read a PoaView snapshot,
   so keystrokes only re-render — they never remount, and the
   caret never jumps or vanishes. */
const POAFormCtx = createContext<{
  data: PoaForm;
  set: (patch: Partial<PoaForm>) => void;
  issueFor: (key: keyof PoaForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof PoaForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(POAFormCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`poa-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<PoaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

function Area({ k, ph, rows = 3, className }: { k: keyof PoaForm; ph?: string; rows?: number; className?: string }) {
  const { data, set, issueFor } = useContext(POAFormCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`poa-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<PoaForm>)}
      placeholder={ph}
      rows={rows}
      aria-invalid={!!issue}
      className={cn(inputCls, "thin-scroll resize-y bg-[var(--panel)] leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const SIGN_DOTS = "..............................................";

/* snapshot the four stable preview papers read */
interface PoaView {
  data: PoaForm;
}

/* ── the letterhead every preview page carries (double rule,
     like the official template) ─────────────────────────────── */
function Letterhead({ v }: { v: PoaView }) {
  const { data } = v;
  return (
    <>
      <p className="text-center font-bold leading-snug" style={{ fontSize: 15 }}>{orDots(data.company_name)}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-[2px] text-center font-semibold" style={{ fontSize: 10 }}>{`रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}`}</p>
      <p className="mt-[2px] text-center" style={{ fontSize: 9 }}>
        {`कम्पनी दर्ता नं. ${orDots(data.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(data.pan_number)} | सम्पर्कः ${orDots(data.contact_no)}`}
      </p>
      <div className="mt-1" style={{ borderBottom: "3px double #000" }} />
    </>
  );
}

/* ── centered heading (bold + underlined) + purpose sub-line ─── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── the right-aligned पत्र संख्या / चलानी नं. / मिति line ─────── */
function LetterNoLine({ v, date }: { v: PoaView; date: string }) {
  const { data } = v;
  return (
    <p className="mt-1 text-right font-semibold" style={{ fontSize: 9.5 }}>
      {`पत्र संख्याः ${data.fiscal_year.trim() || "………"} | चलानी नं.ः ${data.dispatch_no.trim() || "………"} | मितिः ${date.trim() || "………"}`}
    </p>
  );
}

/* ── two-column party table (shaded bold labels, like the docx) ── */
function PartyTable({ rows }: { rows: [string, string, boolean?][] }) {
  return (
    <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
      <tbody>
        {rows.map(([label, value, bold], i) => (
          <tr key={i}>
            <td className="w-1/2 border border-black px-1.5 py-[3px] font-bold" style={{ background: "#F1F5F9" }}>{label}</td>
            <td className={cn("w-1/2 border border-black px-1.5 py-[3px]", (bold ?? false) && "font-bold")}>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── dual signature block (two borderless columns, dots + lines) ── */
function SignBlock({ left, right }: { left: { head: string; lines: string[] }; right: { head: string; lines: string[] } }) {
  const col = (head: string, lines: string[], align: "left" | "right") => (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className="font-bold" style={{ fontSize: 9.5 }}>{head}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>{SIGN_DOTS}</p>
      {lines.map((l, i) => (
        <p key={i} className="mt-1 font-bold" style={{ fontSize: 9.5 }}>{l}</p>
      ))}
    </div>
  );
  return (
    <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ lineHeight: 1.5 }}>
      <div className="self-end">{col(left.head, left.lines, "left")}</div>
      <div>{col(right.head, right.lines, "right")}</div>
    </div>
  );
}

/* ── preview A — विशेष अख्तियारनामा (Special POA) ────────────── */
function SpecialPaper({ v }: { v: PoaView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="विशेष अख्तियारनामा (Special Power of Attorney)" sub="(तोकिएको विशेष कार्य, कार्यालय, बैंक वा निकायको कामकारबाही सम्पादन गर्ने प्रयोजनको लागि)" />
      <LetterNoLine v={v} date={data.issue_date} />
      <p className="mt-1.5 font-bold" style={{ fontSize: 10.5 }}>१. अख्तियारी दिने पक्ष (Principal / Grantor):</p>
      <PartyTable
        rows={[
          ["संस्था / व्यक्तिको नाम", `${orDots(data.company_name)} (दर्ता नं. ${orDots(data.reg_number)})`, true],
          ["ठेगाना", orDots(data.registered_address)],
          ["प्रतिनिधि / संचालकको नाम र पद", `${orDots(data.grantor_name)} (${orDots(data.grantor_role)})`, true],
          ["नागरिकता / परिचयपत्र नं.", orDots(data.grantor_cit_no)],
        ]}
      />
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>२. अख्तियारी पाउने वारिस / प्रतिनिधि (Attorney-in-Fact / Agent):</p>
      <PartyTable
        rows={[
          ["वारिस / प्रतिनिधिको पूरा नाम", orDots(data.agent_name), true],
          ["पद / नाता / विवरण", orDots(data.agent_role)],
          ["स्थायी / अस्थायी ठेगाना", orDots(data.agent_address)],
          ["नागरिकता नं. तथा सम्पर्क नं.", `${orDots(data.agent_cit_no)} | सम्पर्कः ${orDots(data.agent_phone)}`],
        ]}
      />
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त अख्तियारी दिने पक्षको तर्फबाट ${orDots(data.target_office_or_entity)} मा ${orDots(data.special_purpose_scope)} सम्बन्धी देहायका विशिष्ट कार्यहरु सम्पादन गर्नका लागि प्रचलित नेपाल कानून बमोजिम यो विशेष अख्तियारनामा प्रदान गरिएको छः`}
      </p>
      <div className="mt-1.5 space-y-[3px]" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        <p className="text-justify">{`क) ${orDots(data.target_office_or_entity)} मा आवश्यक निवेदन, विवरण, फाराम तथा प्रमाण कागजातहरु पेश गर्ने ।`}</p>
        <p className="text-justify">ख) तोकिएको कामकारबाही सिलसिलामा आवश्यक कागजातहरुमा सहीछाप गर्ने, सनाखत गर्ने तथा स्पष्टीकरण वा थप विवरण बुझाउने ।</p>
        <p className="text-justify">ग) सम्बन्धित निकायबाट जारी हुने प्रमाणपत्र, निर्णयको प्रतिलिपि, रसिद वा अन्य कागजातहरु बुझिलिने ।</p>
        <p className="text-justify">{`घ) यो विशेष अख्तियारनामाको अवधि मिति ${orDots(data.validity_period)} सम्म (वा तोकिएको कार्य सम्पन्न नभएसम्म) कायम रहनेछ ।`}</p>
      </div>
      <SignBlock
        left={{ head: "वारिस / अख्तियार पाउनेको दस्तखतः", lines: [`नामः ${orDots(data.agent_name)}`, `ना.प्र.नं.ः ${orDots(data.agent_cit_no)}`] }}
        right={{ head: "अख्तियारी दिनेको दस्तखतः", lines: [`नामः ${orDots(data.grantor_name)}`, `पदः ${orDots(data.grantor_role)}`, `${orDots(data.company_name)} (छाप)`] }}
      />
    </div>
  );
}

/* ── preview B — सामान्य अख्तियारनामा (General POA) ──────────── */
function GeneralPaper({ v }: { v: PoaView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="सामान्य अख्तियारनामा (General Power of Attorney)" sub="(दैनिक प्रशासन, सरकारी/गैरसरकारी निकाय, बैंक खाता तथा कानुनी कामकारबाही सम्पादन गर्ने प्रयोजनको लागि)" />
      <LetterNoLine v={v} date={data.issue_date} />
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}) को मिति ${orDots(data.board_meeting_date)} को बैठकको निर्णयानुसार / ${orDots(data.grantor_role)} ${orDots(data.grantor_name)} (ना.प्र.नं. ${orDots(data.grantor_cit_no)}) को हैसियतले देहाय बमोजिमका व्यक्तिलाई सामान्य अख्तियारनामा (General Power of Attorney) प्रदान गरिएको व्यहोरा प्रमाणित गर्दछुः`}
      </p>
      <p className="mt-1.5 font-bold" style={{ fontSize: 10.5 }}>अख्तियारी पाउने सामान्य वारिसको विवरण:</p>
      <PartyTable
        rows={[
          ["वारिसको पूरा नाम", orDots(data.agent_name), true],
          ["पद / हैसियत", orDots(data.agent_role)],
          ["ठेगाना", orDots(data.agent_address)],
          ["नागरिकता नं. तथा सम्पर्क नं.", `${orDots(data.agent_cit_no)} | सम्पर्कः ${orDots(data.agent_phone)}`],
        ]}
      />
      <div className="mt-2 space-y-[3px]" style={{ fontSize: 10.5, lineHeight: 1.55 }}>
        <p className="text-justify">१. प्रशासनिक तथा कार्यालय सञ्चालनः संस्था/कम्पनीको दैनिक प्रशासनिक कार्य सञ्चालन गर्ने, पत्राचार गर्ने, चलानी/दर्ता गर्ने तथा कार्यालयको तर्फबाट आवश्यक कागजातमा सहीछाप गर्ने ।</p>
        <p className="text-justify">२. सरकारी तथा नियामक निकायः कम्पनी रजिष्ट्रारको कार्यालय (OCR/CAMIS), आन्तरिक राजस्व कार्यालय (IRD), उद्योग विभाग, स्थानीय तह तथा अन्य सरकारी/गैरसरकारी निकायमा निवेदन, विवरण तथा कागजात पेश गर्ने र प्रमाणपत्र बुझिलिने ।</p>
        <p className="text-justify">३. बैंकिङ तथा आर्थिक कारोबारः संस्थाको नाममा बैंक खाता सञ्चालन गर्ने, चेक/रकम दाखिला वा भुक्तानी सम्बन्धी तोकिए बमोजिमको अख्तियारी प्रयोग गर्ने तथा राजस्व/कर दस्तुर बुझाउने ।</p>
        <p className="text-justify">४. कानुनी तथा करार सम्बन्धी कार्यः प्रचलित कानूनको अधीनमा रही सम्झौता/करारमा सहीछाप गर्ने तथा कानुनी प्रक्रियामा प्रतिनिधि भई कामकारबाही गर्ने ।</p>
        <p className="text-justify">{`५. वैधता तथा खारेजीः यो सामान्य अख्तियारनामा मिति ${orDots(data.validity_period)} सम्म वा लिखित रुपमा खारेज नगरिएसम्म बहाल रहनेछ । वारिसले यस अख्तियारनामाको सीमाभित्र रही गरेका कामकारबाही अख्तियारी दिने संस्थालाई मान्य हुनेछ ।`}</p>
      </div>
      <SignBlock
        left={{ head: "वारिसको दस्तखतः", lines: [`नामः ${orDots(data.agent_name)}`, `ना.प्र.नं.ः ${orDots(data.agent_cit_no)}`] }}
        right={{ head: "अख्तियारी दिने / प्रमाणित गर्ने,", lines: [`नामः ${orDots(data.grantor_name)}`, `पदः ${orDots(data.grantor_role)}`, `${orDots(data.company_name)} (छाप)`] }}
      />
    </div>
  );
}

/* ── preview C — मञ्जुरीनामा तथा अख्तियारनामा पत्र ───────────── */
function ConsentPaper({ v }: { v: PoaView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="मञ्जुरीनामा तथा अख्तियारनामा पत्र" sub="(Consent Letter & Authorization for Specific Submission / Representation)" />
      <p className="mt-1 text-right font-semibold" style={{ fontSize: 9.5 }}>{`मितिः ${data.issue_date.trim() || "………"}`}</p>
      <div className="mt-1.5" style={{ fontSize: 10.5 }}>
        <p>{`श्रीमान् ${orDots(data.target_office_or_entity)},`}</p>
      </div>
      <p className="mt-1.5 text-center font-bold underline" style={{ fontSize: 10.5 }}>विषयः मञ्जुरीनामा तथा अख्तियारनामा प्रदान गरिएको बारे ।</p>
      <p className="mt-1" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(data.company_name)} (दर्ता नं. ${orDots(data.reg_number)}, ठेगानाः ${orDots(data.registered_address)}) को तर्फबाट ${orDots(data.special_purpose_scope)} सम्बन्धी कार्यको लागि हाम्रो पूर्ण मञ्जुरी एवं सहमति रहेको छ ।`}
      </p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उक्त कार्यको सिलसिलामा यस संस्थाका तर्फबाट ${orDots(data.agent_role)} श्री ${orDots(data.agent_name)} (नागरिकता नं. ${orDots(data.agent_cit_no)}, ठेगानाः ${orDots(data.agent_address)}, सम्पर्क नं. ${orDots(data.agent_phone)}) लाई आवश्यक कागजात बुझाउन, सनाखत गर्न, मञ्जुरी जनाउन तथा सम्बन्धित कागजात/प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गरिएको व्यहोरा अनुरोध छ । निजले गर्नुभएको कामकारबाही यस संस्थालाई पूर्ण रुपमा मान्य हुनेछ ।`}
      </p>
      <SignBlock
        left={{ head: "अख्तियारप्राप्त व्यक्तिको दस्तखतः", lines: [`नामः ${orDots(data.agent_name)}`, `ना.प्र.नं.ः ${orDots(data.agent_cit_no)}`] }}
        right={{ head: "मञ्जुरी दिने / अख्तियारी प्रदान गर्ने,", lines: [`नामः ${orDots(data.grantor_name)}`, `पदः ${orDots(data.grantor_role)}`, orDots(data.company_name), "(कम्पनीको छाप)"] }}
      />
    </div>
  );
}

/* ── preview D — अख्तियारनामा खारेजीको सूचना / पत्र ───────────── */
function RevocationPaper({ v }: { v: PoaView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="अख्तियारनामा खारेजीको सूचना / पत्र" sub="(Revocation of Power of Attorney)" />
      <LetterNoLine v={v} date={data.revocation_date} />
      <div className="mt-1.5" style={{ fontSize: 10.5 }}>
        <p>{`श्रीमान् ${orDots(data.target_office_or_entity)},`}</p>
      </div>
      <p className="mt-1.5 text-center font-bold underline" style={{ fontSize: 10.5 }}>विषयः अख्तियारनामा खारेज गरिएको बारे ।</p>
      <p className="mt-1" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(data.company_name)} (दर्ता नं. ${orDots(data.reg_number)}, ठेगानाः ${orDots(data.registered_address)}) को तर्फबाट विगतमा मिति ${orDots(data.previous_poa_date)} मा श्री ${orDots(data.agent_name)} (नागरिकता नं. ${orDots(data.agent_cit_no)}, ठेगानाः ${orDots(data.agent_address)}) लाई प्रदान गरिएको अख्तियारनामा आज मिति ${orDots(data.revocation_date)} देखि लागू हुने गरी पूर्ण रुपमा खारेज गरिएको व्यहोरा जानकारी गराइन्छ ।`}
      </p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${orDots(data.revocation_date)} पछि निज ${orDots(data.agent_name)} ले यस संस्थाको नाममा कुनै पनि निवेदन, कागजात पेश गर्ने, सहीछाप गर्ने, रकम/कागजात बुझिलिने वा अन्य कुनै कामकारबाही गरेमा सो स्वतः अमान्य हुने व्यहोरा समेत सम्बन्धित सबैको जानकारीको लागि अनुरोध गर्दछु ।`}
      </p>
      {/* बोधार्थ / खारेज गर्ने अधिकारी block */}
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div className="self-end">
          <p>बोधार्थ / जानकारीः</p>
          <p className="mt-1">{`श्री ${orDots(data.agent_name)}`}</p>
          <p>{orDots(data.agent_address)}</p>
          <p>(अख्तियारनामा खारेज भएको जानकारी सहित)</p>
        </div>
        <div className="text-right">
          <p>खारेज गर्ने अधिकारी,</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.grantor_name)}`}</p>
          <p>{`पदः ${orDots(data.grantor_role)}`}</p>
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

/* ── the primary action card (module scope, no inputs inside) ── */
function ActionCard({ active, icon, titleNe, titleEn, subNe, subEn, badge, onClick }: {
  active: boolean;
  icon: string;
  titleNe: string;
  titleEn: string;
  subNe: string;
  subEn: string;
  badge: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200",
        active
          ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_10px_28px_-16px_var(--shadow-a)]"
          : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_40%,transparent)]"
      )}
    >
      <span className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
        active ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--ks-muted)_14%,transparent)] text-[var(--ks-muted)]"
      )}>
        <Icon n={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-display text-[13.5px] font-bold text-[var(--ink)]">{titleNe}</span>
          <Badge tone={active ? "brand" : "muted"}>{badge}</Badge>
        </span>
        <span className="mt-0.5 block text-[11px] font-medium text-[var(--ks-muted)]">{titleEn}</span>
        <span className="mt-1 block text-[11px] leading-relaxed text-[var(--ks-muted)]">
          <span className="font-semibold text-[var(--ink)]">{subNe}</span> — {subEn}
        </span>
      </span>
      <span className={cn(
        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
        active ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--line)] text-transparent"
      )}>
        <Icon n="check" className="h-3 w-3" sw={3} />
      </span>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════
   Component
   ═══════════════════════════════════════════════════════════════ */
export default function PowerOfAttorney({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<PoaForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: currentFiscalYear(),
    dispatch_no: "",
    issue_date: formatBsFull(todayBs()),
    board_meeting_date: formatBsFull(todayBs()),
    validity_period: "",
    previous_poa_date: "",
    revocation_date: formatBsFull(todayBs()),
    grantor_name: "",
    grantor_role: "",
    grantor_cit_no: "",
    agent_name: "",
    agent_role: "",
    agent_address: "",
    agent_cit_no: "",
    agent_phone: "",
    target_office_or_entity: "",
    special_purpose_scope: "",
  }));

  /* primary action — Create (creation pages only) vs Revoke
     (revocation page only) */
  const [action, setAction] = useState<PoaAction>("create");
  /* creation sub-type selection — honoured only when create */
  const [sel, setSel] = useState<PageSel>({ special: true, general: true, consent: true });

  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  const set = (patch: Partial<PoaForm>) => setData((d) => ({ ...d, ...patch }));

  const selCount = (sel.special ? 1 : 0) + (sel.general ? 1 : 0) + (sel.consent ? 1 : 0);
  const allSelected = selCount === 3;
  const pageCount = action === "create" ? selCount : 1;

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof PoaForm; msg: string }[] = [];
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनी / संस्थाको नाम आवश्यक छ", "Company / organization name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिष्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.grantor_name.trim()) list.push({ key: "grantor_name", msg: p("अख्तियारी दिने पक्षको नाम आवश्यक छ", "Grantor / principal name is required") });
    if (!data.agent_name.trim()) list.push({ key: "agent_name", msg: p("अख्तियारी पाउने व्यक्तिको नाम आवश्यक छ", "Agent / attorney name is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof PoaForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    setShowErrors(true);
    if (action === "create" && selCount === 0) {
      toast(p("कम्तीमा एउटा अख्तियारनामा पृष्ठ छान्नुहोस्", "Select at least one Power of Attorney page"), "warn");
      document.getElementById("poa-page-select")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (issues.length > 0) {
      toast(issues[0].msg, "warn");
      document.getElementById(`poa-${String(issues[0].key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/power-of-attorney/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({
          ...data,
          action,
          /* conditional page assembly — Create NEVER carries the
             revocation page; Revoke NEVER carries the creation pages */
          include_special_poa: action === "create" && sel.special,
          include_general_poa: action === "create" && sel.general,
          include_consent_letter: action === "create" && sel.consent,
        }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "power-of-attorney", amount: j402.error.details.amount_npr ?? 0, title: "Power of Attorney", titleNe: "अख्तियारनामा" });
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
      const name = m ? decodeURIComponent(m[1]) : "Power_of_Attorney.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(
        action === "create"
          ? p(`${toNepaliDigits(String(pageCount))} वटा कागजात तयार भयो — डाउनलोड सुरु भयो`, `${pageCount} document${pageCount > 1 ? "s" : ""} ready — download started`)
          : p("खारेजीको सूचना पत्र तयार भयो — डाउनलोड सुरु भयो", "Revocation letter ready — download started"),
        "ok"
      );
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: PoaView = { data };

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps */
  return (
    <POAFormCtx.Provider value={{ data, set, issueFor }}>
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
            {p("अख्तियारनामा (Power of Attorney)", "Power of Attorney Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{action === "create" ? p("बनाउने / प्रदान गर्ने", "Create") : p("खारेज गर्ने", "Revoke")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p(`${toNepaliDigits(String(pageCount))} पृष्ठको प्याक`, `${pageCount}-page pack`)}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("५ मिनेट", "5 min")}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
            {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
          </Btn>
        </div>
      </div>

      {/* form + preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the dynamic form ── */}
        <div className="space-y-4 xl:col-span-7">

          {/* 1 — primary action selector */}
          <Section icon="scale" title={p("अख्तियारनामा कार्य छान्नुहोस्", "Choose your Power of Attorney action")}
            sub={p("बनाउने छाँदा खारेजी पृष्ठ कहिल्यै जोडिँदैन; खारेज छाँदा बनाउने पृष्ठहरु कहिल्यै जोडिँदैनन् ।", "Create never includes the revocation page; Revoke never includes the creation pages.")}>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <ActionCard
                active={action === "create"}
                icon="pen"
                titleNe="अख्तियारनामा बनाउने / प्रदान गर्ने"
                titleEn="Create Power of Attorney"
                subNe="विशेष / सामान्य अख्तियारनामा वा मञ्जुरीनामा पत्र"
                subEn="Special POA, General POA and/or the Consent & Authorization letter — revocation page excluded."
                badge={p("बनाउने / प्रदान गर्ने", "Create")}
                onClick={() => setAction("create")}
              />
              <ActionCard
                active={action === "revoke"}
                icon="undo"
                titleNe="अख्तियारनामा खारेज गर्ने / खारेजीको सूचना"
                titleEn="Revoke Power of Attorney"
                subNe="अख्तियारनामा खारेजीको सूचना / पत्र मात्र"
                subEn="Only the Revocation of Power of Attorney notice — creation pages excluded."
                badge={p("खारेज गर्ने", "Revoke")}
                onClick={() => setAction("revoke")}
              />
            </div>
          </Section>

          {/* 2 — creation sub-type selection (Create only) */}
          {action === "create" && (
            <Section icon="file-stack" title={p("कुन कागजात बनाउने?", "Which creation pages?")}
              sub={p("एउटा वा सबै पृष्ठ छान्नुहोस् — खारेजीको सूचना पृष्ठ यसमा जोडिँदैन ।", "Pick one or all pages — the revocation notice is never included here.")}>
              <div id="poa-page-select" className="flex flex-wrap gap-1.5">
                {([
                  ["special", "विशेष अख्तियारनामा (Special POA)", "Special POA"],
                  ["general", "सामान्य अख्तियारनामा (General POA)", "General POA"],
                  ["consent", "मञ्जुरीनामा तथा अख्तियारनामा पत्र", "Consent & Authorization"],
                ] as const).map(([key, labelNe, labelEn]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSel((s) => ({ ...s, [key]: !s[key] }))}
                    aria-pressed={sel[key]}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all duration-200",
                      sel[key]
                        ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-fg)]"
                        : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:text-[var(--ink)]"
                    )}
                  >
                    {p(labelNe, labelEn)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSel({ special: true, general: true, consent: true })}
                  aria-pressed={allSelected}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-all duration-200",
                    allSelected
                      ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-fg)]"
                      : "border-dashed border-[color-mix(in_srgb,var(--brand)_45%,transparent)] bg-[var(--panel)] text-[var(--brand-fg)] hover:bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]"
                  )}
                >
                  {p("सबै पृष्ठ (All)", "All pages")}
                </button>
              </div>
              {showErrors && selCount === 0 && (
                <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--crimson)]">
                  <Icon n="warn" className="h-3.5 w-3.5" />
                  {p("कम्तीमा एउटा पृष्ठ छान्नुहोस् ।", "Select at least one page.")}
                </p>
              )}
              {selCount > 0 && (
                <p className="text-[11px] text-[var(--ks-muted)]">
                  {p(`छानिएकोः ${toNepaliDigits(String(selCount))} पृष्ठ — खारेजीको सूचना यस प्याकमा जोडिँदैन ।`, `Selected: ${selCount} page${selCount > 1 ? "s" : ""} — the revocation notice is excluded from this pack.`)}
                </p>
              )}
            </Section>
          )}

          {/* revoke-only notice */}
          {action === "revoke" && (
            <Card className="flex items-start gap-3 border-[color-mix(in_srgb,var(--crimson)_35%,transparent)] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson)]">
                <Icon n="undo" className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-[12.5px] font-bold text-[var(--ink)]">
                  {p("खारेजीको सूचना / पत्र मात्र बनाइनेछ", "Only the revocation notice will be generated")}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                  {p("विशेष अख्तियारनामा, सामान्य अख्तियारनामा र मञ्जुरीनामा तथा अख्तियारनामा पत्र बनाउने पृष्ठहरु खारेज कार्यमा जोडिँदैनन् । तलको विवरण खारेजीको सूचना पत्रमा प्रयोग हुन्छ ।",
                    "The Special POA, General POA and Consent & Authorization pages are never included with the revoke action. The details below feed the revocation notice.")}
                </p>
              </div>
            </Card>
          )}

          {/* 3 — company & registration metadata */}
          <Section icon="building" title={p("कम्पनी / संस्था तथा दर्ता विवरण", "Company / organization & registration metadata")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("कम्पनी / संस्थाको नाम", "Company / organization name")} required>
                <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
              </Field>
              <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")} required>
                <Txt k="registered_address" ph="काठमाडौँ महानगरपालिका–१०, बानेश्वर" />
              </Field>
              <Field label={p("कम्पनी दर्ता नं.", "Company registration no.")} required>
                <Txt k="reg_number" ph="२३४५६ / २०८१/८२" />
              </Field>
              <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                <Txt k="pan_number" ph="६०११२३४५६" />
              </Field>
              <Field label={p("सम्पर्क नं.", "Contact no.")}>
                <Txt k="contact_no" ph="९८………" />
              </Field>
            </div>
          </Section>

          {/* 4 — letter no., dispatch & dates */}
          <Section icon="calendar-check" title={p("पत्र संख्या, चलानी तथा मिति", "Letter no., dispatch & dates")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("पत्र संख्या (आर्थिक वर्ष)", "Letter no. (fiscal year)")}
                hint={p("दायाँपट्टि 'पत्र संख्याः' भनी छपाई हुन्छ ।", "Prints right-aligned as पत्र संख्या.")}>
                <Txt k="fiscal_year" ph="२०८२/८३" />
              </Field>
              <Field label={p("चलानी नं.", "Dispatch no.")}>
                <Txt k="dispatch_no" ph="११" />
              </Field>
              <Field label={p("मिति (Issue Date)", "Issue date")}
                hint={action === "create"
                  ? p("बनाउने पृष्ठहरुको 'मितिः' मा छपाई हुन्छ ।", "Prints as the मिति of the creation pages.")
                  : p("खारेजी छाँदा तलको 'खारेज मिति' प्रयोग हुन्छ ।", "When revoking, the revocation date below is used instead.")}>
                <Txt k="issue_date" ph="२०८२ साल असार २६ गते" />
              </Field>
              <Field label={p("बैठकको मिति", "Board meeting date")}
                hint={p("सामान्य अख्तियारनामाको प्रमाणित अनुच्छेदमा छपाई हुन्छ ।", "Prints in the General POA's certification paragraph.")}>
                <Txt k="board_meeting_date" ph="२०८२ साल असार २५ गते" />
              </Field>
              <Field label={p("वैधता अवधि", "Validity period")}
                hint={p("विशेष अख्तियारनामाको घ) र सामान्यको ५. मा छपाई हुन्छ ।", "Prints in the Special POA's clause घ) and the General POA's clause ५.")}>
                <Txt k="validity_period" ph="२०८३ साल असार २५ गते सम्म" />
              </Field>
            </div>
          </Section>

          {/* 5 — revocation details */}
          <Section icon="undo" title={p("खारेजी विवरण", "Revocation details")}
            sub={action === "revoke"
              ? p("यी विवरण खारेजीको सूचना / पत्रमा छपाई हुन्छन् ।", "These print on the revocation notice / letter.")
              : p("यी विवरण 'खारेज' कार्य छाँदा मात्र प्रयोग हुन्छन् ।", "Used only when the Revoke action is selected.")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("विगतको अख्तियारनामा मिति", "Previous POA date")}
                hint={p("विगतमा अख्तियारी दिइएको मिति ।", "The date the earlier POA was granted.")}>
                <Txt k="previous_poa_date" ph="२०८१ साल माघ १० गते" />
              </Field>
              <Field label={p("खारेज मिति", "Revocation date")}
                hint={p("खारेजी कार्य लागू हुने मिति ।", "The date the revocation takes effect.")}>
                <Txt k="revocation_date" ph="२०८२ साल साउन १ गते" />
              </Field>
            </div>
          </Section>

          {/* 6 — grantor / principal */}
          <Section icon="user-check" title={p("अख्तियारी दिने पक्ष (Grantor / Principal)", "Grantor / principal details")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("अख्तियारी दिने पक्षको नाम", "Grantor name")} required>
                <Txt k="grantor_name" ph="राम बहादुर श्रेष्ठ" />
              </Field>
              <Field label={p("पद / हैसियत", "Role / designation")}>
                <Txt k="grantor_role" ph="प्रबन्ध निर्देशक / अध्यक्ष" />
              </Field>
              <Field label={p("नागरिकता / परिचयपत्र नं.", "Citizenship / ID no.")}>
                <Txt k="grantor_cit_no" ph="६७-०१-७८-०१२३४" />
              </Field>
            </div>
          </Section>

          {/* 7 — agent / attorney-in-fact */}
          <Section icon="badge" title={p("अख्तियारी पाउने वारिस / प्रतिनिधि (Agent)", "Agent / attorney-in-fact details")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("अख्तियारी पाउने व्यक्तिको नाम", "Agent name")} required>
                <Txt k="agent_name" ph="सीता श्रेष्ठा" />
              </Field>
              <Field label={p("पद / नाता / विवरण", "Role / relation")}>
                <Txt k="agent_role" ph="संचालक" />
              </Field>
              <Field label={p("ठेगाना", "Address")}>
                <Txt k="agent_address" ph="ललितपुर महानगरपालिका–५" />
              </Field>
              <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                <Txt k="agent_cit_no" ph="६७-०१-७९-०५६७८" />
              </Field>
              <Field label={p("सम्पर्क नं.", "Phone")}>
                <Txt k="agent_phone" ph="९८५………" />
              </Field>
            </div>
          </Section>

          {/* 8 — scope & target authority */}
          <Section icon="scale" title={p("कार्यक्षेत्र तथा लक्षित निकाय", "Scope & target authority")}>
            <Field label={p("लक्षित कार्यालय / निकाय", "Target office / entity")}
              hint={p("श्रीमान् ______, विषय र प्रसंगमा छपाई हुन्छ ।", "Prints as the श्रीमान् recipient and inside the authority paragraphs.")}>
              <Txt k="target_office_or_entity" ph="कम्पनी रजिष्ट्रारको कार्यालय / नेपाल राष्ट्र बैंक" />
            </Field>
            <Field label={p("विशेष उद्देश्य / कार्यक्षेत्र", "Special purpose / scope")}
              hint={p("विशेष अख्तियारनामा र मञ्जुरीनामा पत्रको मुख्य प्रसंगमा छपाई हुन्छ ।", "Prints in the Special POA's and consent letter's main paragraphs.")}>
              <Area k="special_purpose_scope" rows={2} ph="कम्पनी दर्ता तथा नवीकरण सम्बन्धी कामकारबाही" />
            </Field>
          </Section>

          {/* generate row (bottom of form) */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
            <div>
              <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                {action === "create"
                  ? p(`सबै भयो? अब ${toNepaliDigits(String(pageCount))} पृष्ठको अख्तियारनामा प्याक बनाउनुहोस् ।`, `All set? Generate your ${pageCount}-page Power of Attorney pack.`)
                  : p("सबै भयो? अब खारेजीको सूचना / पत्र बनाउनुहोस् ।", "All set? Generate your revocation notice.")}
              </p>
              <p className="text-[11px] text-[var(--ks-muted)]">
                {action === "create"
                  ? p("विशेष + सामान्य + मञ्जुरीनामा पत्र (छाने अनुसार) — Kalimati फन्टमा एउटै .docx मा ।", "Special + General + Consent (as selected) — one .docx in Kalimati font.")
                  : p("अख्तियारनामा खारेजीको सूचना / पत्र — Kalimati फन्टमा ।", "Revocation of Power of Attorney notice — in Kalimati font.")}
              </p>
            </div>
            <Btn variant="primary" size="lg" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
              {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
            </Btn>
          </Card>
        </div>

        {/* ── right: live preview (conditional pages) ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">{`A4 · Kalimati ×${pageCount}`}</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] space-y-5 overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              {action === "create" ? (
                <>
                  {sel.special && (
                    <Paper label={p("पृष्ठ १ — विशेष अख्तियारनामा", "Page 1 — Special Power of Attorney")}>
                      <SpecialPaper v={view} />
                    </Paper>
                  )}
                  {sel.general && (
                    <Paper label={p("पृष्ठ २ — सामान्य अख्तियारनामा", "Page 2 — General Power of Attorney")}>
                      <GeneralPaper v={view} />
                    </Paper>
                  )}
                  {sel.consent && (
                    <Paper label={p("पृष्ठ ३ — मञ्जुरीनामा तथा अख्तियारनामा पत्र", "Page 3 — Consent & Authorization letter")}>
                      <ConsentPaper v={view} />
                    </Paper>
                  )}
                  {selCount === 0 && (
                    <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--panel)] p-6 text-center">
                      <p className="text-[12px] font-semibold text-[var(--ks-muted)]">
                        {p("माथिबाट कम्तीमा एउटा अख्तियारनामा पृष्ठ छान्नुहोस् ।", "Select at least one Power of Attorney page above.")}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <Paper label={p("अख्तियारनामा खारेजीको सूचना / पत्र", "Revocation of Power of Attorney")}>
                  <RevocationPaper v={view} />
                </Paper>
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
                      {action === "create"
                        ? p(`${toNepaliDigits(String(pageCount))} कागजात तयार भयो`, `${pageCount}-page pack ready`)
                        : p("खारेजी पत्र तयार भयो", "Revocation letter ready")} · {(result.size / 1024).toFixed(1)} KB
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
          {(action === "create" && selCount === 0) || issues.length > 0
            ? p(`${toNepaliDigits(String(issues.length + ((action === "create" && selCount === 0) ? 1 : 0)))} विवरण बाँकी`, `${issues.length + ((action === "create" && selCount === 0) ? 1 : 0)} field${issues.length > 1 ? "s" : ""} pending`)
            : p("तयार छ", "Ready to generate")}
        </p>
        <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
          {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
        </Btn>
      </div>
    </div>
    </POAFormCtx.Provider>
  );
}
