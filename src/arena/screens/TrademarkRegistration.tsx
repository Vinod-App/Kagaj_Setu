"use client";
/* ══════════════════════════════════════════════════════════════
   Trademark Registration (ट्रेडमार्क दर्ता प्याक) —
   dedicated visitor-driven auto-generator for the official
   three-document Trademark Registration pack:

     कागजात १ — संचालक समितिको बैठक / एकल संचालकको निर्णय
                (माइन्युट) — पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२
                बमोजिम — with the उपस्थिति attendance table,
                प्रस्ताव १–२ and निर्णय नं. १–२
     कागजात २ — उद्योग विभाग (ट्रेडमार्क शाखा) निवेदन पत्र with the
                पत्र संख्या / चलानी नं. box, the trademark
                specification table and संलग्न कागजातहरु
     कागजात ३ — ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा
                स्व–घोषणा पत्र with the shaded specimen box

   • Mark-type quick-pick chips + the dynamic उपस्थिति directors list
   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/trademark-registration/generate → downloadable .docx
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { CompanyVaultPicker, mergeVaultValues } from "@/arena/components/company-vault-picker";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
interface Director {
  name: string;
  role: string;
  shares: string;
}

interface TrademarkForm {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* fiscal year (पत्र संख्या), dispatch & dates */
  fiscal_year: string;
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* trademark & classification details */
  trademark_name: string;
  trademark_type: string;
  trademark_class: string;
  goods_services_class: string;
  mark_color_style: string;
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* संलग्न कागजात — newline separated ({{…}} tokens auto-fill) */
  enclosure_list: string;
}

/* ── mark-type quick picks (fills the trademark_type field) ──── */
const MARK_TYPES = [
  "शब्द चिन्ह (Word Mark)",
  "चित्रात्मक चिन्ह (Device / Logo)",
  "शब्द + चित्र (Combination Mark)",
  "त्रि–आयामिक चिन्ह (3-D Mark)",
  "ध्वनि चिन्ह (Sound Mark)",
];

/* ── defaults ───────────────────────────────────────────────── */
/* the official six annexes of the Trademark Registration pack */
const DEFAULT_ENCLOSURES = [
  "१. ट्रेडमार्कको नमुना चित्र / लोगो (Specimen / Mark Label) – ४ प्रति ।",
  "२. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।",
  "३. ट्रेडमार्क दर्ता गर्ने सम्बन्धी संचालक समितिको निर्णय (माइन्युट) तथा अख्तियारनामा – १/१ थान ।",
  "४. अख्तियारप्राप्त व्यक्तिको नेपाली नागरिकताको प्रमाणपत्रको प्रतिलिपि – १ थान ।",
  "५. निर्धारित दर्ता दस्तुर / राजस्व भौचर तथा तोकिएको आवेदन फाराम ।",
  "६. विदेशी / अन्तर्राष्ट्रिय ट्रेडमार्क भएमा मूल देशको दर्ता प्रमाणपत्र वा प्राथमिकता (Priority) कागजात (लागू हुने अवस्थामा) ।",
];

/* current BS fiscal year tag, e.g. २०८२/८३ — the पत्र संख्या year */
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
   live at module scope (one stable identity for the whole
   session); the inputs read the live form binding through
   TMFormCtx and the preview papers read a TmView snapshot,
   so keystrokes only re-render — they never remount, and the
   caret never jumps or vanishes. */
const TMFormCtx = createContext<{
  data: TrademarkForm;
  set: (patch: Partial<TrademarkForm>) => void;
  issueFor: (key: keyof TrademarkForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof TrademarkForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(TMFormCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`tm-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<TrademarkForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

function Area({ k, ph, rows = 3, className }: { k: keyof TrademarkForm; ph?: string; rows?: number; className?: string }) {
  const { data, set, issueFor } = useContext(TMFormCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`tm-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<TrademarkForm>)}
      placeholder={ph}
      rows={rows}
      aria-invalid={!!issue}
      className={cn(inputCls, "thin-scroll resize-y bg-[var(--panel)] leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const markName = (v: string) => `«${v.trim() || "………"}»`;
const devDigit = (n: number) => "०१२३४५६७८९"[n] ?? String(n);
const SIGN_DOTS = "..............................................";

/* snapshot the three stable preview papers read */
interface TmView {
  data: TrademarkForm;
  directors: Director[];
  meetingDateForMinute: string;
  enclosures: string[];
}

/* substitute {{token}} placeholders in the enclosure lines */
function applyTokens(text: string, d: TrademarkForm): string {
  const map: Record<string, string> = {
    company_name: d.company_name.trim(),
    registered_address: d.registered_address.trim(),
    reg_number: d.reg_number.trim(),
    pan_number: d.pan_number.trim(),
    contact_no: d.contact_no.trim(),
    fiscal_year: d.fiscal_year.trim(),
    dispatch_no: d.dispatch_no.trim(),
    meeting_date: d.meeting_date.trim(),
    application_date: d.application_date.trim(),
    trademark_name: d.trademark_name.trim(),
    trademark_type: d.trademark_type.trim(),
    trademark_class: d.trademark_class.trim(),
    goods_services_class: d.goods_services_class.trim(),
    mark_color_style: d.mark_color_style.trim(),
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

/* ── the letterhead every preview page carries (double rule,
     like the official template) ─────────────────────────────── */
function Letterhead({ v }: { v: TmView }) {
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

/* ── preview 1 — माइन्युट ──────────────────────────────────── */
function MinutePaper({ v }: { v: TmView }) {
  const { data, directors, meetingDateForMinute } = v;
  const hasAttendance = directors.some((d) => d.name.trim() || d.role.trim() || d.shares.trim());
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)</p>
      <p className="mt-[2px] text-center font-bold" style={{ fontSize: 10 }}>(पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ बमोजिम ट्रेडमार्क दर्ता एवं अख्तियारी प्रदान गर्ने सम्बन्धी)</p>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`आज मिति ${meetingDateForMinute} गते का दिन यस ${orDots(data.company_name)} का ${orDots(data.chairperson_role)} श्री ${orDots(data.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(data.registered_address)} मा बैठक बसी कम्पनीको वस्तु तथा सेवाको पहिचान र व्यावसायिक संरक्षणका लागि उद्योग विभाग अन्तर्गत ट्रेडमार्क शाखा, त्रिपुरेश्वर, काठमाडौंमा ट्रेडमार्क (Trade Mark) दर्ता गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>उपस्थितिः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <thead>
          <tr>
            {["सि.नं.", "संचालक / शेयरधनीको नाम", "पद / हैसियत", "शेयर संख्या / विवरण", "दस्तखत"].map((h) => (
              <th key={h} className="border border-black px-1 py-[3px] text-center font-bold" style={{ background: "#E2E8F0" }}>{h}</th>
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
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`१. यस कम्पनीको नाममा ट्रेडमार्क नाम ${markName(data.trademark_name)} (Class / वर्ग नं. ${orDots(data.trademark_class)}) उद्योग विभाग, ट्रेडमार्क शाखामा दर्ता गरी प्रमाणपत्र लिने सम्बन्धमा ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>२. ट्रेडमार्क दर्ता प्रयोजनको लागि आवश्यक आवेदन फाराम, नमुना चित्र (Specimen/Logo), वर्गीकरण (Class) विवरण तथा कागजातहरुमा सहीछाप गरी पेश गर्ने, राजस्व बुझाउने र प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      <p className="text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ बमोजिम यस ${orDots(data.company_name)} को नाममा ट्रेडमार्क नाम ${markName(data.trademark_name)} (ट्रेडमार्क प्रकारः ${orDots(data.trademark_type)}, वर्ग / Class नं. ${orDots(data.trademark_class)}, समेटिने वस्तु तथा सेवाः ${orDots(data.goods_services_class)}) उद्योग विभाग, ट्रेडमार्क शाखामा दर्ता गर्न प्रक्रिया अघि बढाउने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}</p>
      <p className="mt-[2px] text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>{`निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा ट्रेडमार्क दर्ताको लागि उद्योग विभागमा निवेदन पेश गर्ने, आवश्यक रकम / राजस्व दाखिला गर्ने, कागजातहरु सच्याउने वा थपघट गर्ने, सनाखत गर्ने तथा ट्रेडमार्क दर्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`}</p>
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

/* ── preview 2 — उद्योग विभाग (ट्रेडमार्क शाखा) निवेदन ────────── */
function LetterPaper({ v }: { v: TmView }) {
  const { data, enclosures } = v;
  return (
    <div>
      <Letterhead v={v} />
      <table className="mt-1.5 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-1 align-middle">
              <p>{`पत्र संख्याः ${data.fiscal_year.trim() || "………"}`}</p>
              <p>{`चलानी नं.ः ${data.dispatch_no.trim() || "………"}`}</p>
            </td>
            <td className="border border-black px-1.5 py-1 align-middle">{`मितिः ${data.application_date.trim() || "………"}`}</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2" style={{ fontSize: 10.5 }}>
        <p>श्रीमान् महानिर्देशकज्यू,</p>
        <p>उद्योग विभाग (ट्रेडमार्क शाखा),</p>
        <p>त्रिपुरेश्वर, काठमाडौं ।</p>
      </div>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11.5 }}>{`विषयः ट्रेडमार्क ${markName(data.trademark_name)} (Class ${orDots(data.trademark_class)}) दर्ता गरी पाउँ भन्ने बारे ।`}</p>
      <p className="mt-1.5" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ को दफा १६ तथा १८ बमोजिम यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, रजिष्टर्ड कार्यालयः ${orDots(data.registered_address)}) को तर्फबाट हाम्रो कम्पनीले उत्पादन/प्रयोग/सञ्चालन गर्ने वस्तु तथा सेवामा छुट्टै पहिचान कायम गर्न ${markName(data.trademark_name)} नामक ट्रेडमार्क दर्ता गराउन यो निवेदन पेश गरेका छौं ।`}
      </p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          {[
            ["ट्रेडमार्कको नाम / शब्द (Trade Mark Name)", markName(data.trademark_name)],
            ["ट्रेडमार्कको प्रकार (Mark Type)", orDots(data.trademark_type)],
            ["अन्तर्राष्ट्रिय वर्गीकरण (Class / वर्ग नं.)", `Class ${orDots(data.trademark_class)}`],
            ["प्रयोग हुने वस्तु तथा सेवाको विवरण", orDots(data.goods_services_class)],
            ["निवेदक / स्वामित्व दाबीकर्ता संस्था", `${orDots(data.company_name)} (${orDots(data.registered_address)})`],
            ["अख्तियारप्राप्त व्यक्ति / प्रतिनिधि", `${orDots(data.authorized_person_name)} (${orDots(data.authorized_person_role)})`],
          ].map(([label, value], i) => (
            <tr key={i}>
              <td className="border border-black px-1.5 py-[3px] font-bold" style={{ width: "40%" }}>{label}</td>
              <td className="border border-black px-1.5 py-[3px]">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        तसर्थ, प्रस्तावित ट्रेडमार्क अन्य कसैको दर्ता भएको वा मिल्दोजुल्दो नभएको व्यहोरा जाँचबुझ गरी नियमानुसार ट्रेडमार्क दर्ता प्रमाणपत्र उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।
      </p>
      {enclosures.length > 0 && (
        <div className="mt-2" style={{ fontSize: 10.5 }}>
          <p className="font-bold">संलग्न कागजातहरुः</p>
          <div className="mt-0.5 space-y-[2px]" style={{ fontSize: 10 }}>
            {enclosures.map((e, i) => <p key={i}>{applyTokens(e, data)}</p>)}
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

/* ── preview 3 — ट्रेडमार्क नमुना, अख्तियारनामा तथा स्व–घोषणा ── */
function SpecimenPaper({ v }: { v: TmView }) {
  const { data } = v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा स्व–घोषणा पत्र</p>
      {/* the shaded specimen box */}
      <div className="mt-2 border border-black px-3 py-4 text-center" style={{ background: "#E2E8F0" }}>
        <p className="font-bold" style={{ fontSize: 10 }}>
          {`प्रस्तावित ट्रेडमार्कको नमुना (Mark Specimen) — नामः ${markName(data.trademark_name)} | Class: ${orDots(data.trademark_class)}`}
        </p>
        <p className="mt-4 font-bold" style={{ fontSize: 10.5 }}>[ यहाँ ट्रेडमार्कको स्पष्ट लोगो / चिन्ह / नमुना टाँस्नुहोस् वा प्रिन्ट गर्नुहोस् ]</p>
        <p className="mt-4 text-left font-bold" style={{ fontSize: 10.5 }}>{`ट्रेडमार्कः ${markName(data.trademark_name)}`}</p>
        <p className="mt-0.5 text-left font-bold" style={{ fontSize: 10.5 }}>{`रङ / शैली विवरणः ${orDots(data.mark_color_style)}`}</p>
      </div>
      <p className="mt-2 font-bold underline" style={{ fontSize: 11 }}>स्व–घोषणा तथा अख्तियारनामा (Self-Declaration & Power of Authority):</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`यस ${orDots(data.company_name)} (कम्पनी दर्ता नं. ${orDots(data.reg_number)}, ठेगानाः ${orDots(data.registered_address)}) को मिति ${orDots(data.meeting_date)} को बैठकको निर्णयानुसार ट्रेडमार्क ${markName(data.trademark_name)} (Class ${orDots(data.trademark_class)}) उद्योग विभागमा दर्ता गर्न, आवश्यक कागजातमा सहीछाप गर्न तथा प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(data.authorized_person_role)} श्री ${orDots(data.authorized_person_name)} (नागरिकता नं. ${orDots(data.authorized_person_cit_no)}) लाई अख्तियारी प्रदान गरिएको छ । साथै यो ट्रेडमार्क हाम्रो कम्पनीको मौलिक सिर्जना/प्रयोगमा रहेको र यसबाट कुनै तेस्रो पक्षको प्रचलित कानून वा बौद्धिक सम्पत्ति अधिकार हनन भएमा वा दाबी विरोध पर्न आएमा प्रचलित कानून बमोजिम जवाफदेही रहने व्यहोरा स्व–घोषणा गर्दछु ।`}
      </p>
      <div className="mt-5 grid grid-cols-2 gap-4 font-bold" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        <div>
          <p>अख्तियार पाउनेको दस्तखतः</p>
          <p className="mt-2">{SIGN_DOTS}</p>
          <p className="mt-1">{`नामः ${orDots(data.authorized_person_name)}`}</p>
          <p>{`ना.प्र.नं.ः ${orDots(data.authorized_person_cit_no)}`}</p>
        </div>
        <div className="text-right">
          <p>अख्तियारी दिने / स्व–घोषणा गर्ने,</p>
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
export default function TrademarkRegistration({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<TrademarkForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: currentFiscalYear(),
    dispatch_no: "",
    meeting_date: formatBsFull(todayBs()),
    application_date: formatBsFull(todayBs()),
    trademark_name: "",
    trademark_type: "",
    trademark_class: "",
    goods_services_class: "",
    mark_color_style: "",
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
  /* company vault selection (kept out of the printable form data) */
  const [vaultCompanyId, setVaultCompanyId] = useState("");
  const lastVaultAuto = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  const set = (patch: Partial<TrademarkForm>) => setData((d) => ({ ...d, ...patch }));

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
    const list: { key: keyof TrademarkForm; msg: string }[] = [];
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिष्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Company registration no. is required") });
    if (!data.trademark_name.trim()) list.push({ key: "trademark_name", msg: p("ट्रेडमार्कको नाम आवश्यक छ", "Trade mark name is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्षको नाम आवश्यक छ", "Chairperson name is required") });
    if (!data.authorized_person_name.trim()) list.push({ key: "authorized_person_name", msg: p("अख्तियारप्राप्त व्यक्तिको नाम आवश्यक छ", "Authorized person's name is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof TrademarkForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    if (issues.length > 0) {
      setShowErrors(true);
      toast(issues[0].msg, "warn");
      document.getElementById(`tm-${String(issues[0].key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/trademark-registration/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({
          ...data,
          directors,
        }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "trademark", amount: j402.error.details.amount_npr ?? 0, title: "Trademark Registration", titleNe: "ट्रेडमार्क दर्ता" });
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
      const name = m ? decodeURIComponent(m[1]) : "Trademark_Registration_Pack.docx";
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
  const meetingDateForMinute = data.meeting_date.trim().replace(/\s*गते\s*$/, "") || "………";
  const enclosures = data.enclosure_list
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

  /* snapshot handed to the stable module-level preview papers */
  const view: TmView = { data, directors, meetingDateForMinute, enclosures };

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps */
  return (
    <TMFormCtx.Provider value={{ data, set, issueFor }}>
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
            {p("ट्रेडमार्क दर्ता प्याक", "Trademark Registration Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("उद्योग विभाग (ट्रेडमार्क शाखा)", "DOI — Trade Mark Branch")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("३ कागजातको प्याक", "3-document pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("१४ मिनेट", "14 min")}</span>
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
          {/* 1 — company & registration metadata */}
          <Section icon="building" title={p("कम्पनी तथा दर्ता विवरण", "Company & registration metadata")}>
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

          {/* 2 — fiscal year, dispatch & dates */}
          <Section icon="calendar-check" title={p("पत्र संख्या, चलानी तथा मिति", "Letter no., dispatch & dates")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("पत्र संख्या (आर्थिक वर्ष)", "Letter no. (fiscal year)")}
                hint={p("निवेदनको 'पत्र संख्याः' मा छपाई हुन्छ ।", "Prints as the application letter's पत्र संख्या.")}>
                <Txt k="fiscal_year" ph="२०८२/८३" />
              </Field>
              <Field label={p("चलानी नं.", "Dispatch no.")}>
                <Txt k="dispatch_no" ph="११" />
              </Field>
              <Field label={p("बैठकको मिति", "Meeting date")}
                hint={p("माइन्युटमा 'आज मिति … गते का दिन' भनी छपाई हुन्छ ।", "Prints as “आज मिति … गते का दिन” in the minute.")}>
                <Txt k="meeting_date" ph="२०८२ साल असार २५ गते" />
              </Field>
              <Field label={p("निवेदन मिति", "Application date")}>
                <Txt k="application_date" ph="२०८२ साल असार २६ गते" />
              </Field>
            </div>
          </Section>

          {/* 3 — trademark & classification details */}
          <Section icon="badge" title={p("ट्रेडमार्क तथा वर्गीकरण विवरण", "Trademark & classification details")}
            sub={p("माइन्युटको निर्णय, निवेदनको विवरण तालिका र नमुना बक्समा छपाई हुन्छ ।", "Prints in the minute's resolution, the letter's specification table and the specimen box.")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("ट्रेडमार्कको नाम", "Trade mark name")} required>
                <Txt k="trademark_name" ph="NEHA TECH / नेहा टेक" />
              </Field>
              <Field label={p("वर्ग नं. (Class)", "International class")}
                hint={p("नाइस वर्गीकरण १–४५ — जस्तैः ९ (खाना/पेय), २५ (लत्ताकपडा), ३५ (व्यापार), ४२ (सफ्टवेयर) ।", "Nice classification 1–45.")}>
                <Txt k="trademark_class" ph="९" />
              </Field>
            </div>
            <Field label={p("ट्रेडमार्कको प्रकार", "Mark type")}
              hint={p("तलका छिटो छनोटबाट पनि छान्न सकिन्छ ।", "Or pick from the quick chips below.")}>
              <Txt k="trademark_type" ph="शब्द चिन्ह (Word Mark)" />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {MARK_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => set({ trademark_type: t })}
                  aria-pressed={data.trademark_type === t}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200",
                    data.trademark_type === t
                      ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-fg)]"
                      : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:text-[var(--ink)]"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
            <Field label={p("समेटिने वस्तु तथा सेवाको विवरण", "Goods & services description")}>
              <Area k="goods_services_class" rows={2} ph="विद्युतीय तथा इलेक्ट्रोनिक उपकरण, सफ्टवेयर तथा सम्बन्धित सेवाहरू" />
            </Field>
            <Field label={p("रङ / शैली विवरण", "Mark colour / style details")}
              hint={p("नमुना बक्समा 'रङ / शैली विवरण' भनी छपाई हुन्छ ।", "Prints in the specimen box.")}>
              <Txt k="mark_color_style" ph="निलो रङसहित सेतो शब्द, बोल्ड फन्ट" />
            </Field>
          </Section>

          {/* 4 — attendance (उपस्थिति) */}
          <Section icon="users" title={p("उपस्थिति (संचालक / शेयरधनी)", "Attendance (directors / shareholders)")}
            sub={p("बैठकमा उपस्थित सबै संचालक वा शेयरधनी थप्नुहोस् — सि.नं. र दस्तखत कोठा स्वतः तयार हुन्छन् ।", "Add every director / shareholder present — the सि.नं. and signature columns are built in.")}>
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

          {/* 5 — chairperson & authorized person */}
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

          {/* 6 — enclosures */}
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
                {p("माइन्युट + निवेदन + नमुना / स्व–घोषणा — Kalimati फन्टमा एउटै .docx मा ।", "Minute + application + specimen / declaration — one .docx in Kalimati font.")}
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
              <Paper label={p("कागजात २ — उद्योग विभाग निवेदन", "Document 2 — DOI application letter")}>
                <LetterPaper v={view} />
              </Paper>
              <Paper label={p("कागजात ३ — नमुना, अख्तियारनामा तथा स्व–घोषणा", "Document 3 — Specimen, authority & self-declaration")}>
                <SpecimenPaper v={view} />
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
    </TMFormCtx.Provider>
  );
}
