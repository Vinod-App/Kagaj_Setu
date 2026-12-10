"use client";
/* ═══════════════════════════════════════════════════════════════
   व्यवसाय / एकल स्वामित्व दर्ता (Business / Sole Proprietorship
   Registration) — dedicated visitor-driven auto-generator for the
   Private Firm Registration Act, 2014 (प्राइभेट फर्म रजिष्ट्रेशन
   ऐन, २०१४) / Rules, 2034, Civil Code, 2074 and Income Tax / VAT
   laws document pack.

   Clicking the 'Business / Sole Proprietorship Registration' card
   and 'Next' links and generates the COMPLETE five-document set:

   १. प्राइभेट फर्म दर्ता दरखास्त फाराम — with the 11-row
      specification table (क्र.सं. / विवरण), the right/left
      ल्याप्चे (thumbprint) boxes and the proprietor signature
      block.
   २. परिवारको मञ्जुरीनामा पत्र — with the consent giver details,
      thumbprint boxes and signature block.
   ३. वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र — with the
      three enclosures.
   ४. घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि) — under
      मुलुकी देवानी संहिता, २०७४ with clauses १–६ and the
      landlord / proprietor / witness signature blocks.
   ५. आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT)
      दर्ता निवेदन तथा कबुलियतनामा — with the taxpayer
      declaration / undertaking and the enclosures.

   • चरण १ — registering office, firm details & proprietor details
              (Import Company selector at the top)
   • चरण २ — family consent, ward recommendation & commercial rent
              agreement details
   • चरण ३ — IRD (PAN / VAT) registration & final review
   • Live A4 preview (the 5-document pack) with Zoom In / Zoom Out
     and Screen Fit (Fit to Screen / Fit Width) controls, Kalimati
     rendering
   • POST /api/v1/sole-proprietorship/generate → downloadable .docx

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
   Sole_Proprietorship_Business_Registration_Template)
   ═══════════════════════════════════════════════════════════════ */
type TaxRegType = "PAN" | "VAT";

type ScalarKey =
  /* चरण १ — registering office, firm details & proprietor details */
  | "application_date" | "registering_officer_title" | "registering_office_name" | "registering_office_address"
  | "firm_name_np" | "firm_name_en" | "firm_district" | "firm_municipality" | "firm_ward" | "firm_tole" | "firm_contact"
  | "business_objectives" | "firm_capital" | "firm_capital_words"
  | "proprietor_name" | "proprietor_perm_address" | "proprietor_citizenship_no"
  | "citizenship_district" | "citizenship_date" | "father_or_spouse_name" | "grandfather_name"
  /* चरण २ — family consent, ward recommendation & commercial rent */
  | "consent_giver_name" | "consent_giver_relation" | "consent_giver_citizenship"
  | "landlord_name" | "landlord_address" | "landlord_citizenship" | "landlord_contact"
  | "property_kitta_no" | "rented_portion" | "rent_agreement_date" | "rent_from_date" | "rent_to_date"
  | "rent_duration" | "monthly_rent_amount" | "monthly_rent_words" | "rent_payment_day"
  | "witness_1_name" | "witness_1_address" | "witness_2_name" | "witness_2_address"
  /* चरण ३ — IRD (PAN / VAT) registration */
  | "ird_office_location" | "firm_reg_no" | "firm_reg_date" | "ird_submission_no" | "proprietor_personal_pan";

interface SpForm extends Record<ScalarKey, string> {
  tax_reg_type: TaxRegType;
}

/* ═══════════════════════════════════════════════════════════════
   The 3-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कार्यालय, फर्म तथा स्वामीको विवरण", en: "Office, Firm & Proprietor", icon: "building" },
  { ne: "मञ्जुरी, वडा सिफारिस तथा बहाल सम्झौता", en: "Consent, Ward & Lease", icon: "handshake" },
  { ne: "कर (PAN / VAT) दर्ता तथा पुनरावलोकन", en: "IRD PAN/VAT & Review", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ═══════════════════════════════════════════════════════════════
   The five documents the pack links — shown on step 1 and in the
   preview pane labels so the visitor always sees what is linked.
   ═══════════════════════════════════════════════════════════════ */
const PACK_DOCS: { ne: string; en: string; icon: string }[] = [
  { ne: "प्राइभेट फर्म दर्ता दरखास्त फाराम (११-पंक्ति तालिका, ल्याप्चे बाकस)", en: "Firm registration application (11-row table, thumbprints)", icon: "file-text" },
  { ne: "परिवारको मञ्जुरीनामा पत्र", en: "Family consent letter", icon: "users" },
  { ne: "वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र", en: "Ward recommendation application", icon: "home" },
  { ne: "घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि)", en: "Commercial lease agreement", icon: "handshake" },
  { ne: "आन्तरिक राजस्व (PAN / VAT) दर्ता निवेदन तथा कबुलियतनामा", en: "IRD PAN/VAT registration & undertaking", icon: "receipt" },
];

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════ */
const SpCtx = createContext<{
  data: SpForm;
  set: (patch: Partial<SpForm>) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(SpCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`sp-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<SpForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar select (tax registration type) ─────────────── */
function TaxSel() {
  const { data, set, issueFor } = useContext(SpCtx)!;
  const issue = issueFor("tax_reg_type");
  return (
    <select
      id="sp-tax_reg_type"
      value={data.tax_reg_type}
      onChange={(e) => set({ tax_reg_type: e.target.value as TaxRegType })}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    >
      <option value="PAN">PAN (स्थायी लेखा नम्बर)</option>
      <option value="VAT">VAT (मूल्य अभिवृद्धि कर)</option>
    </select>
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => (v ?? "").toString().trim() || "………";
const SIGN_DOTS = "..............................................";

interface SpView { v: SpForm; }

/* ── centered document heading + act sub-line + double rule ──── */
function PrevHeading({ main, sub }: { main: string; sub: string }) {
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 12.5 }}>{main}</p>
      <p className="mt-[2px] font-bold" style={{ fontSize: 9.5 }}>{sub}</p>
      <div className="mx-auto mt-1.5 w-full" style={{ borderBottom: "3px double #000" }} />
    </div>
  );
}

/* ── मितिः line (right) ─────────────────────────────────────── */
const PrevDate = ({ d }: { d: string }) => (
  <p className="mt-1.5 text-right font-bold" style={{ fontSize: 9.5 }}>{`मितिः ${orDots(d)}`}</p>
);

/* ── addressee lines (श्रीमान् …) ───────────────────────────── */
const PrevAddressee = ({ lines }: { lines: string[] }) => (
  <div className="mt-1">
    {lines.map((l, i) => (
      <p key={i} className={cn(i === 0 && "font-bold")} style={{ fontSize: 9.5, lineHeight: 1.55 }}>{l}</p>
    ))}
  </div>
);

/* ── विषय line (bold) ───────────────────────────────────────── */
const PrevSubject = ({ t }: { t: string }) => (
  <p className="mt-1 font-bold" style={{ fontSize: 10 }}>{`विषयः ${t}`}</p>
);

/* ── justified body paragraph (preview) ──────────────────────── */
const Body = ({ children, mt = true }: { children: React.ReactNode; mt?: boolean }) => (
  <p className={cn("text-justify", mt && "mt-1.5")} style={{ fontSize: 9.5, lineHeight: 1.6 }}>{children}</p>
);

/* ── ल्याप्चे (thumbprint) boxes — right / left ─────────────── */
function ThumbRow() {
  return (
    <div className="mt-2">
      <p className="font-bold" style={{ fontSize: 9.5 }}>ल्याप्चे सहीछापः</p>
      <div className="mt-1 grid grid-cols-2 gap-3">
        {["दायाँ", "बायाँ"].map((side) => (
          <div key={side} className="flex flex-col items-center justify-center rounded-[3px] border border-black py-5">
            <p className="font-bold" style={{ fontSize: 9 }}>{side}</p>
            <p style={{ fontSize: 9 }} className="mt-4">(ल्याप्चे)</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── one signature block (bold lines) ───────────────────────── */
function SignBlock({ head, lines, mt = true }: { head: string; lines: string[]; mt?: boolean }) {
  return (
    <div className={cn("font-bold leading-relaxed", mt && "mt-4")} style={{ fontSize: 9.5 }}>
      {head && <p>{head}</p>}
      <p className="mt-1">दस्तखतः {SIGN_DOTS}</p>
      {lines.map((l, i) => (
        <p key={i} className="mt-0.5">{l}</p>
      ))}
    </div>
  );
}

/* ── two-column signature pair (lease doc) ───────────────────── */
function SignPair({ left, right }: { left: { head: string; lines: string[] }; right: { head: string; lines: string[] } }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-6">
      <SignBlock mt={false} head={left.head} lines={left.lines} />
      <SignBlock mt={false} head={right.head} lines={right.lines} />
    </div>
  );
}

/* ── witness line (lease doc) ───────────────────────────────── */
const WitnessPrev = ({ v }: { v: SpView }) => {
  const d = v.v;
  return (
    <p className="mt-3" style={{ fontSize: 9.5 }}>
      {`साक्षीहरुः १. ${d.witness_1_name?.trim() ? d.witness_1_name.trim() : SIGN_DOTS} (ठेगानाः ${orDots(d.witness_1_address)})   २. ${d.witness_2_name?.trim() ? d.witness_2_name.trim() : SIGN_DOTS} (ठेगानाः ${orDots(d.witness_2_address)})`}
    </p>
  );
};

/* ═══ preview — पृष्ठ १: प्राइभेट फर्म दर्ता दरखास्त फाराम ═══
   The official firm registration application with the 11-row
   specification table, the right/left thumbprint boxes and the
   proprietor signature block. */
function FirmApplicationPaper({ v }: { v: SpView }) {
  const d = v.v;
  const rows: [string, string][] = [
    ["प्रस्तावित फर्मको नाम (नेपालीमा)", orDots(d.firm_name_np)],
    ["प्रस्तावित फर्मको नाम (अंग्रेजीमा)", orDots(d.firm_name_en)],
    ["फर्म रहने ठेगाना", `${orDots(d.firm_district)} जिल्ला, ${orDots(d.firm_municipality)} वडा नं. ${orDots(d.firm_ward)}, ${orDots(d.firm_tole)} (सम्पर्कः ${orDots(d.firm_contact)})`],
    ["व्यवसायको उद्देश्य / प्रकृति", orDots(d.business_objectives)],
    ["फर्मको कुल पूँजी (रू.)", `रू. ${orDots(d.firm_capital)}/– (अक्षरेपीः ${orDots(d.firm_capital_words)})`],
    ["प्रोप्राइटरको पूरा नाम, थर", orDots(d.proprietor_name)],
    ["प्रोप्राइटरको स्थायी ठेगाना", orDots(d.proprietor_perm_address)],
    ["नागरिकता नं. र जारी जिल्ला/मिति", `ना.प्र.नं. ${orDots(d.proprietor_citizenship_no)}, जारी जिल्लाः ${orDots(d.citizenship_district)}, मितिः ${orDots(d.citizenship_date)}`],
    ["बाबु / पतिको नाम", orDots(d.father_or_spouse_name)],
    ["बाजे / ससुराको नाम", orDots(d.grandfather_name)],
    ["संलग्न कागजातहरु", "नागरिकता प्रतिलिपि, पासपोर्ट साइज फोटो, घरबहाल सम्झौता / लालपुर्जा, मञ्जुरीनामा तथा वडा सिफारिस"],
  ];
  return (
    <div>
      <PrevHeading
        main="प्राइभेट फर्म दर्ता दरखास्त फाराम"
        sub="(प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा नियमावली, २०३४ बमोजिम)"
      />
      <PrevDate d={d.application_date} />
      <PrevAddressee
        lines={[
          `श्रीमान् ${orDots(d.registering_officer_title)},`,
          `${orDots(d.registering_office_name)},`,
          `${orDots(d.registering_office_address)} ।`,
        ]}
      />
      <PrevSubject t="प्राइभेट फर्म (एकल स्वामित्व व्यवसाय) दर्ता गरिपाउँ ।" />
      <Body>
        {`महोदय, म तपसिल बमोजिमको विवरण भएको प्राइभेट फर्म (एकल स्वामित्व व्यवसाय) संचालन गर्न इच्छुक भएकोले प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा प्रचलित कानून बमोजिम नियमानुसारको दस्तुर र आवश्यक कागजातहरु संलग्न गरी यो दरखास्त पेश गरेको छु । मेरो नाममा फर्म दर्ता गरी दर्ता प्रमाणपत्र उपलब्ध गराइदिनुहुन अनुरोध गर्दछु ।`}
      </Body>
      <table className="mt-2 w-full border-collapse">
        <tbody>
          <tr>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9, width: "9%" }}>क्र.सं.</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9, width: "33%" }}>विवरण</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>जानकारी</th>
          </tr>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="border border-black px-1.5 py-[3px] text-center" style={{ fontSize: 9 }}>{devDigit(i + 1)}.</td>
              <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{r[0]}</td>
              <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{r[1]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ThumbRow />
      <SignBlock
        head="दरखास्तवाल / प्रोप्राइटरको,"
        lines={[
          `नामः ${orDots(d.proprietor_name)}`,
          `सम्पर्क नं.ः ${orDots(d.firm_contact)}`,
          `मितिः ${orDots(d.application_date)}`,
        ]}
      />
    </div>
  );
}

/* ═══ preview — पृष्ठ २: परिवारको मञ्जुरीनामा पत्र ═══ */
function FamilyConsentPaper({ v }: { v: SpView }) {
  const d = v.v;
  return (
    <div>
      <PrevHeading
        main="परिवारको मञ्जुरीनामा पत्र"
        sub="(प्राइभेट फर्म रजिष्ट्रेशन नियमावली, २०३४ बमोजिम)"
      />
      <PrevDate d={d.application_date} />
      <PrevAddressee
        lines={[
          `श्रीमान् ${orDots(d.registering_officer_title)},`,
          `${orDots(d.registering_office_name)}, ${orDots(d.registering_office_address)} ।`,
        ]}
      />
      <PrevSubject t="प्राइभेट फर्म दर्ता गर्न मञ्जुरी दिएको बारे ।" />
      <Body>
        {`महोदय, उपर्युक्त सम्बन्धमा मेरो एकाघर सगोलको ${orDots(d.consent_giver_relation)} श्री ${orDots(d.proprietor_name)} (ना.प्र.नं. ${orDots(d.proprietor_citizenship_no)}) ले ${orDots(d.firm_district)} जिल्ला, ${orDots(d.firm_municipality)} वडा नं. ${orDots(d.firm_ward)} मा रू. ${orDots(d.firm_capital)}/– पूँजी लगानी गरी '${orDots(d.firm_name_np)}' नामक प्राइभेट फर्म दर्ता गरी ${orDots(d.business_objectives)} सम्बन्धी व्यवसाय संचालन गर्न तहाँ कार्यालयमा दरखास्त पेश गर्नुभएकोमा सो फर्म दर्ता गरी व्यवसाय संचालन गर्न मेरो पूर्ण मञ्जुरी रहेको व्यहोरा प्रमाणित गर्दछु । भविष्यमा यस फर्मको कारोबार र दायित्वको सम्बन्धमा मेरो कुनै उजुरबाजुर रहने छैन भनी सहीछाप गरिदिएँ ।`}
      </Body>
      <ThumbRow />
      <SignBlock
        head="मञ्जुरीनामा दिनेको,"
        lines={[
          `नामः ${orDots(d.consent_giver_name)}`,
          `नाताः ${orDots(d.consent_giver_relation)}`,
          `नागरिकता नं.ः ${orDots(d.consent_giver_citizenship)}`,
          `ठेगानाः ${orDots(d.proprietor_perm_address)}`,
          `मितिः ${orDots(d.application_date)}`,
        ]}
      />
    </div>
  );
}

/* ═══ preview — पृष्ठ ३: वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र ═══ */
function WardRecommendationPaper({ v }: { v: SpView }) {
  const d = v.v;
  return (
    <div>
      <PrevHeading
        main="वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र"
        sub="(व्यवसाय / प्राइभेट फर्म दर्ताका लागि वडा तहबाट सिफारिस लिन बुझाइने निवेदन)"
      />
      <PrevDate d={d.application_date} />
      <PrevAddressee
        lines={[
          "श्रीमान् वडा अध्यक्षज्यू,",
          `${orDots(d.firm_municipality)},`,
          `${orDots(d.firm_ward)} नं. वडा कार्यालय, ${orDots(d.firm_district)} ।`,
        ]}
      />
      <PrevSubject t="व्यवसाय / प्राइभेट फर्म दर्ता सिफारिस गरिपाउँ ।" />
      <Body>
        {`महोदय, उपर्युक्त सम्बन्धमा म निवेदक ${orDots(d.proprietor_perm_address)} स्थायी ठेगाना भई हाल यस वडा नं. ${orDots(d.firm_ward)}, ${orDots(d.firm_tole)} स्थित श्री ${orDots(d.landlord_name)} को घर/कोठा (कित्ता नं. ${orDots(d.property_kitta_no)}) बहालमा लिई / आफ्नै घरजग्गामा '${orDots(d.firm_name_np)}' नामक प्राइभेट फर्म दर्ता गरी ${orDots(d.business_objectives)} व्यवसाय संचालन गर्न लागेको छु ।`}
      </Body>
      <Body>
        {`तसर्थ, आवश्यक कागजातहरु (नागरिकता प्रमाणपत्रको प्रतिलिपि, घरबहाल सम्झौता/लालपुर्जाको प्रतिलिपि तथा मञ्जुरीनामा) संलग्न गरी यो निवेदन पेश गरेको छु । नियमानुसार लाग्ने शुल्क बुझी ${orDots(d.registering_office_name)} तथा आन्तरिक राजस्व कार्यालयमा व्यवसाय दर्ता गर्नका लागि सिफारिस उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5, lineHeight: 1.6 }}>
        {"संलग्न कागजातहरुः"}
        <span className="font-normal">{" १. नागरिकता प्रतिलिपि – १ थान   २. घरबहाल सम्झौता / लालपुर्जा – १ थान   ३. चालु आ.व. को मालपोत/बहाल कर रसिद"}</span>
      </p>
      <SignBlock
        head="निवेदक,"
        lines={[
          `नामः ${orDots(d.proprietor_name)}`,
          `प्रोप्राइटर, ${orDots(d.firm_name_np)}`,
          `सम्पर्क नं.ः ${orDots(d.firm_contact)}`,
        ]}
      />
    </div>
  );
}

/* ═══ preview — पृष्ठ ४: घरबहाल सम्झौता पत्र (व्यावसायिक) ═══ */
function CommercialLeasePaper({ v }: { v: SpView }) {
  const d = v.v;
  return (
    <div>
      <PrevHeading
        main="घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि)"
        sub="(मुलुकी देवानी संहिता, २०७४ को भाग–४ परिच्छेद–९ बमोजिम)"
      />
      <Body>
        {`लिखितम् ${orDots(d.landlord_address)} बस्ने नागरिकता नं. ${orDots(d.landlord_citizenship)} भएको श्री ${orDots(d.landlord_name)} (यसपछि 'प्रथम पक्ष / घरधनी' भनिएको) तथा ${orDots(d.proprietor_perm_address)} बस्ने नागरिकता नं. ${orDots(d.proprietor_citizenship_no)} भएको '${orDots(d.firm_name_np)}' का प्रोप्राइटर श्री ${orDots(d.proprietor_name)} (यसपछि 'दोस्रो पक्ष / बहालवाला' भनिएको) बीच प्रथम पक्षको हकभोगमा रहेको ${orDots(d.firm_district)} जिल्ला, ${orDots(d.firm_municipality)} वडा नं. ${orDots(d.firm_ward)}, ${orDots(d.firm_tole)} स्थित कित्ता नं. ${orDots(d.property_kitta_no)} को घरको ${orDots(d.rented_portion)} व्यावसायिक प्रयोजनको लागि बहालमा लिने–दिने सम्बन्धमा आज मिति ${orDots(d.rent_agreement_date)} गते निम्न शर्तहरु मञ्जुर गरी यो घरबहाल सम्झौता सम्पन्न गरियोः`}
      </Body>
      <Body>{`१. बहाल अवधिः यो घरबहाल सम्झौता मिति ${orDots(d.rent_from_date)} देखि मिति ${orDots(d.rent_to_date)} सम्म (${orDots(d.rent_duration)}) लागू रहनेछ । आपसी सहमतिमा नवीकरण गर्न सकिनेछ ।`}</Body>
      <Body>{`२. मासिक बहाल रकम र भुक्तानीः मासिक घरबहाल रकम रू. ${orDots(d.monthly_rent_amount)}/– (अक्षरेपीः ${orDots(d.monthly_rent_words)}) कायम गरिएको छ । दोस्रो पक्षले प्रत्येक महिनाको ${orDots(d.rent_payment_day)} गतेभित्र बहाल रकम भुक्तानी गर्नेछ र प्रचलित कानून बमोजिम घरबहाल कर स्थानीय तहमा दाखिला गरिनेछ ।`}</Body>
      <Body>३. बिजुली, पानी र सरसफाई महसुलः बहालमा लिएको भागमा खपत हुने बिजुली, खानेपानी, इन्टरनेट तथा फोहोरमैला महसुल दोस्रो पक्षले समयमै भुक्तानी गर्नुपर्नेछ ।</Body>
      <Body>४. संरचना परिवर्तन र मर्मत सम्भारः घरधनीको लिखित सहमति बिना घरको मूल संरचना भत्काउन वा हेरफेर गर्न पाइने छैन । सानातिना मर्मत दोस्रो पक्षले गर्नेछ ।</Body>
      <Body>{`५. व्यवसाय दर्ता तथा संचालन मञ्जुरीः बहालमा लिएको उक्त स्थानमा दोस्रो पक्षले '${orDots(d.firm_name_np)}' दर्ता गरी कानूनी रुपमा व्यवसाय संचालन गर्न घरधनीको पूर्ण मञ्जुरी रहेको छ ।`}</Body>
      <Body>६. सम्झौता भङ्ग र सूचनाः बहाल अवधि समाप्त हुनुअगावै खाली गर्नुपरेमा वा खाली गराउनुपरेमा कम्तीमा ३५ (पैँतीस) दिन अगावै लिखित सूचना दिनुपर्नेछ ।</Body>
      <SignPair
        left={{
          head: "प्रथम पक्ष (घरधनी) को सहीछापः",
          lines: [
            `नामः ${orDots(d.landlord_name)}`,
            `ना.प्र.नं.ः ${orDots(d.landlord_citizenship)}`,
            `सम्पर्क नं.ः ${orDots(d.landlord_contact)}`,
          ],
        }}
        right={{
          head: "दोस्रो पक्ष (बहालवाला / प्रोप्राइटर) को सहीछापः",
          lines: [
            `नामः ${orDots(d.proprietor_name)}`,
            `फर्मः ${orDots(d.firm_name_np)}`,
            `सम्पर्क नं.ः ${orDots(d.firm_contact)}`,
          ],
        }}
      />
      <WitnessPrev v={v} />
    </div>
  );
}

/* ═══ preview — पृष्ठ ५: आन्तरिक राजस्व (PAN / VAT) निवेदन तथा कबुलियतनामा ═══ */
function IrdPanVatPaper({ v }: { v: SpView }) {
  const d = v.v;
  return (
    <div>
      <PrevHeading
        main="आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT) दर्ता निवेदन तथा कबुलियतनामा"
        sub="(आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम)"
      />
      <PrevDate d={d.application_date} />
      <PrevAddressee
        lines={[
          "श्रीमान् प्रमुख कर अधिकृतज्यू,",
          `आन्तरिक राजस्व कार्यालय / करदाता सेवा कार्यालय, ${orDots(d.ird_office_location)} ।`,
        ]}
      />
      <PrevSubject t={`व्यवसायको स्थायी लेखा नम्बर (${orDots(d.tax_reg_type)}) दर्ता गरिपाउँ ।`} />
      <Body>
        {`महोदय, उपर्युक्त सम्बन्धमा ${orDots(d.registering_office_name)} मा दर्ता नं. ${orDots(d.firm_reg_no)} (मिति ${orDots(d.firm_reg_date)}) मा दर्ता भएको यस '${orDots(d.firm_name_np)}' (ठेगानाः ${orDots(d.firm_municipality)}-${orDots(d.firm_ward)}, ${orDots(d.firm_tole)}, ${orDots(d.firm_district)}) को ${orDots(d.business_objectives)} सम्बन्धी व्यवसायिक कारोबार संचालन गर्नका लागि ${orDots(d.tax_reg_type)} प्रमाणपत्र आवश्यक भएकोले अनलाइन प्रणाली (Taxpayer Portal) मार्फत सबमिसन नं. ${orDots(d.ird_submission_no)} बाट विवरण भरी आवश्यक कागजातहरु संलग्न राखी यो निवेदन पेश गरेको छु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>करदाताको स्वघोषणा / कबुलियतनामाः</p>
      <Body>१. यस व्यवसायबाट हुने सम्पूर्ण आय–व्यय तथा खरिद–बिक्रीको यथार्थ हिसाबकिताब प्रचलित आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम अद्यावधिक राख्नेछु ।</Body>
      <Body>२. प्रत्येक आर्थिक वर्ष समाप्त भएपछि तोकिएको म्यादभित्र आय विवरण (Tax Return) तथा कर रकम समयमै दाखिला गर्नेछु ।</Body>
      <Body>३. मैले पेश गरेको व्यवसायको ठेगाना, कारोबार विवरण तथा संलग्न कागजातहरु सत्य–तथ्य छन्; झुठा ठहरिएमा प्रचलित कर कानून बमोजिम सहुँला बुझाउँला ।</Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5, lineHeight: 1.6 }}>
        {"संलग्न कागजातहरुः"}
        <span className="font-normal">{" १. फर्म दर्ता प्रमाणपत्रको प्रतिलिपि   २. प्रोप्राइटरको नागरिकता प्रतिलिपि   ३. घरबहाल सम्झौता र व्यवसाय स्थलको नक्सा (Location Map)"}</span>
      </p>
      <SignBlock
        head="निवेदक / प्रोप्राइटर,"
        lines={[
          `नामः ${orDots(d.proprietor_name)}`,
          `फर्मः ${orDots(d.firm_name_np)}`,
          `व्यक्तिगत PAN नं.ः ${orDots(d.proprietor_personal_pan)}`,
          `सम्पर्क नं.ः ${orDots(d.firm_contact)}`,
        ]}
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

/* ═══════════════════════════════════════════════════════════════
   StepperBar — the 3-pill format process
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
   Component — the 3-step wizard (office & firm → consent & lease
   → IRD PAN/VAT & review)
   ═══════════════════════════════════════════════════════════════ */
export default function SoleProprietorship({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<SpForm>(() => {
    const bs = todayBs();
    return {
      /* चरण १ — registering office, firm details & proprietor details */
      application_date: formatBsFull(bs),
      registering_officer_title: "",
      registering_office_name: "",
      registering_office_address: "",
      firm_name_np: "",
      firm_name_en: "",
      firm_district: "",
      firm_municipality: "",
      firm_ward: "",
      firm_tole: "",
      firm_contact: "",
      business_objectives: "",
      firm_capital: "",
      firm_capital_words: "",
      proprietor_name: "",
      proprietor_perm_address: "",
      proprietor_citizenship_no: "",
      citizenship_district: "",
      citizenship_date: "",
      father_or_spouse_name: "",
      grandfather_name: "",
      /* चरण २ — family consent, ward recommendation & commercial rent */
      consent_giver_name: "",
      consent_giver_relation: "",
      consent_giver_citizenship: "",
      landlord_name: "",
      landlord_address: "",
      landlord_citizenship: "",
      landlord_contact: "",
      property_kitta_no: "",
      rented_portion: "",
      rent_agreement_date: formatBsFull(bs),
      rent_from_date: formatBsFull(bs),
      rent_to_date: "",
      rent_duration: "",
      monthly_rent_amount: "",
      monthly_rent_words: "",
      rent_payment_day: "",
      witness_1_name: "",
      witness_1_address: "",
      witness_2_name: "",
      witness_2_address: "",
      /* चरण ३ — IRD (PAN / VAT) registration */
      ird_office_location: "",
      tax_reg_type: "PAN",
      firm_reg_no: "",
      firm_reg_date: "",
      ird_submission_no: "",
      proprietor_personal_pan: "",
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

  const set = (patch: Partial<SpForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── Import Company: fill the firm identity & address (and the
       proprietor, only when empty) straight from the system
       records — every field stays manually editable afterwards */
  const applyCompanyImport = useCallback((profile: {
    company: {
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; municipality: string | null; ward_no: number | null;
      street_address: string | null; district?: string | null;
    };
    directors: { full_name: string; position: string | null }[];
  }) => {
    const c = profile.company;
    const dirs = profile.directors ?? [];
    setData((d) => ({
      ...d,
      firm_name_np: (c.name_ne || c.name_en) || d.firm_name_np,
      firm_name_en: c.name_en || d.firm_name_en,
      firm_district: c.district || d.firm_district,
      firm_municipality: c.municipality || d.firm_municipality,
      firm_ward: c.ward_no != null ? String(c.ward_no) : d.firm_ward,
      firm_tole: c.street_address || d.firm_tole,
      /* the proprietor defaults from the first director — never
         clobbering something already typed */
      proprietor_name: d.proprietor_name || dirs[0]?.full_name || "",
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
    /* चरण १ — registering office, firm & proprietor */
    if (!data.registering_officer_title.trim()) list.push({ key: "registering_officer_title", msg: p("दर्ता हुने अधिकारीको पद आवश्यक छ", "The registering officer's title is required") });
    if (!data.registering_office_name.trim()) list.push({ key: "registering_office_name", msg: p("दर्ता हुने कार्यालयको नाम आवश्यक छ", "The registering office name is required") });
    if (!data.firm_name_np.trim()) list.push({ key: "firm_name_np", msg: p("प्रस्तावित फर्मको नाम (नेपालीमा) आवश्यक छ", "The proposed firm name (Nepali) is required") });
    if (!data.firm_district.trim()) list.push({ key: "firm_district", msg: p("जिल्ला आवश्यक छ", "The district is required") });
    if (!data.firm_municipality.trim()) list.push({ key: "firm_municipality", msg: p("नगरपालिका / गाउँपालिका आवश्यक छ", "The municipality / rural municipality is required") });
    if (!data.firm_ward.trim()) list.push({ key: "firm_ward", msg: p("वडा नं. आवश्यक छ", "The ward no. is required") });
    if (!data.business_objectives.trim()) list.push({ key: "business_objectives", msg: p("व्यवसायको उद्देश्य / प्रकृति आवश्यक छ", "The business objectives are required") });
    if (!data.firm_capital.trim()) list.push({ key: "firm_capital", msg: p("फर्मको कुल पूँजी आवश्यक छ", "The firm capital is required") });
    if (!data.firm_capital_words.trim()) list.push({ key: "firm_capital_words", msg: p("पूँजी अक्षरेपी (शब्दमा) आवश्यक छ", "The capital in words is required") });
    if (!data.proprietor_name.trim()) list.push({ key: "proprietor_name", msg: p("प्रोप्राइटरको नाम आवश्यक छ", "The proprietor's name is required") });
    if (!data.proprietor_perm_address.trim()) list.push({ key: "proprietor_perm_address", msg: p("प्रोप्राइटरको स्थायी ठेगाना आवश्यक छ", "The proprietor's permanent address is required") });
    if (!data.proprietor_citizenship_no.trim()) list.push({ key: "proprietor_citizenship_no", msg: p("नागरिकता नं. आवश्यक छ", "The citizenship no. is required") });
    /* चरण २ — consent, ward & lease */
    if (!data.consent_giver_name.trim()) list.push({ key: "consent_giver_name", msg: p("मञ्जुरीनामा दिने व्यक्तिको नाम आवश्यक छ", "The consent giver's name is required") });
    if (!data.consent_giver_relation.trim()) list.push({ key: "consent_giver_relation", msg: p("मञ्जुरी दिने नाता आवश्यक छ", "The consent giver's relation is required") });
    if (!data.landlord_name.trim()) list.push({ key: "landlord_name", msg: p("घरधनीको नाम आवश्यक छ", "The landlord's name is required") });
    if (!data.property_kitta_no.trim()) list.push({ key: "property_kitta_no", msg: p("जग्गाको कित्ता नं. आवश्यक छ", "The property kitta no. is required") });
    if (!data.rented_portion.trim()) list.push({ key: "rented_portion", msg: p("बहाल लिने भाग आवश्यक छ", "The rented portion is required") });
    if (!data.rent_from_date.trim()) list.push({ key: "rent_from_date", msg: p("बहाल सुरु मिति आवश्यक छ", "The rent from date is required") });
    if (!data.rent_to_date.trim()) list.push({ key: "rent_to_date", msg: p("बहाल अन्त्य मिति आवश्यक छ", "The rent to date is required") });
    if (!data.monthly_rent_amount.trim()) list.push({ key: "monthly_rent_amount", msg: p("मासिक बहाल रकम आवश्यक छ", "The monthly rent amount is required") });
    if (!data.monthly_rent_words.trim()) list.push({ key: "monthly_rent_words", msg: p("बहाल रकम अक्षरेपी (शब्दमा) आवश्यक छ", "The monthly rent in words is required") });
    /* चरण ३ — IRD */
    if (!data.ird_office_location.trim()) list.push({ key: "ird_office_location", msg: p("आन्तरिक राजस्व / करदाता सेवा कार्यालयको स्थान आवश्यक छ", "The IRD / TSO office location is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (
      key.startsWith("consent_") || key.startsWith("landlord_") || key === "property_kitta_no" ||
      key === "rented_portion" || key.startsWith("rent_") || key.startsWith("monthly_rent")
    ) return 2;
    if (key.startsWith("ird_")) return 3;
    return 1;
  };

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
    document.getElementById(`sp-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = stepIssues.find((i) => stepForKey(i.key) === step);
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
        "application_date", "registering_officer_title", "registering_office_name", "registering_office_address",
        "firm_name_np", "firm_name_en", "firm_district", "firm_municipality", "firm_ward", "firm_tole", "firm_contact",
        "business_objectives", "firm_capital", "firm_capital_words",
        "proprietor_name", "proprietor_perm_address", "proprietor_citizenship_no",
        "citizenship_district", "citizenship_date", "father_or_spouse_name", "grandfather_name",
        "consent_giver_name", "consent_giver_relation", "consent_giver_citizenship",
        "landlord_name", "landlord_address", "landlord_citizenship", "landlord_contact",
        "property_kitta_no", "rented_portion", "rent_agreement_date", "rent_from_date", "rent_to_date",
        "rent_duration", "monthly_rent_amount", "monthly_rent_words", "rent_payment_day",
        "witness_1_name", "witness_1_address", "witness_2_name", "witness_2_address",
        "ird_office_location", "firm_reg_no", "firm_reg_date", "ird_submission_no", "proprietor_personal_pan",
      ];
      const payload: Record<string, unknown> = { tax_reg_type: data.tax_reg_type };
      for (const k of scalarKeys) payload[k] = data[k];

      const res = await fetch(apiUrl("/sole-proprietorship/generate"), {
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
          openServicePaywall({ slug: "business-registration", amount: j402.error.details.amount_npr ?? 0, title: "Business / Sole Proprietorship Registration", titleNe: "व्यवसाय / एकल स्वामित्व दर्ता" });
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
      const name = m ? decodeURIComponent(m[1]) : "Sole_Proprietorship_Registration.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("व्यवसाय / एकल स्वामित्व दर्ता प्याक तयार भयो — डाउनलोड सुरु भयो", "Sole Proprietorship pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: SpView = { v: { ...data } };
  const paperCount = 5;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the preview pages — the COMPLETE five-document pack */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("पृष्ठ १ — दरखास्त फाराम (तालिका तथा ल्याप्चे)", "Page 1 — application (table & thumbprints)"), el: <FirmApplicationPaper v={view} /> },
    { label: p("पृष्ठ २ — परिवारको मञ्जुरीनामा", "Page 2 — family consent"), el: <FamilyConsentPaper v={view} /> },
    { label: p("पृष्ठ ३ — वडा सिफारिस निवेदन", "Page 3 — ward recommendation"), el: <WardRecommendationPaper v={view} /> },
    { label: p("पृष्ठ ४ — घरबहाल सम्झौता (व्यावसायिक)", "Page 4 — commercial lease"), el: <CommercialLeasePaper v={view} /> },
    { label: p("पृष्ठ ५ — आन्तरिक राजस्व (PAN / VAT) निवेदन", "Page 5 — IRD PAN/VAT application"), el: <IrdPanVatPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <SpCtx.Provider value={{ data, set, issueFor }}>
      <style>{`
@keyframes spStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.sp-step-anim{animation:spStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.sp-step-anim{animation:none}}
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
            {p("व्यवसाय / एकल स्वामित्व दर्ता प्याक (Sole Proprietorship)", "Business / Sole Proprietorship Registration Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("पूरा ५-कागजात प्याक", "Complete 5-document pack")}</Badge>
            <Badge tone="brand">{p("प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४", "Private Firm Registration Act, 2014")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("९ मिनेट", "9 min")}</span>
          </p>
        </div>
      </div>

      {/* the 3-step format process — stepper + प्रगति bar */}
      <div ref={stepperRef} className="scroll-mt-24">
        <Card className="p-4 sm:p-5">
          <StepperBar step={step} maxStep={maxStep} onGo={goTo} />
        </Card>
      </div>

      {/* step panel + live preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the current step ── */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <div key={step} className="sp-step-anim space-y-4">

            {/* ═══ चरण १ — कार्यालय, फर्म तथा स्वामीको विवरण ═══ */}
            {step === 1 && (
              <>
                {/* Import Company — auto-fill from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनी/व्यवसायबाट फर्मको नाम र ठेगाना (जिल्ला, नगरपालिका, वडा, टोल) स्वतः भरिन्छ — स्वामीको नाम भने खाली भएमा मात्र भरिन्छ; सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Auto-fills the firm's name & address (district, municipality, ward, tole) from your saved records — the proprietor only fills when empty. Everything stays editable.")}>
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
                        {p("आयातले फर्मका विवरण फेरबदल गर्छ; स्वामीको नाम भने खाली भएमा मात्र भर्छ ।",
                          "Import overwrites the firm fields; the proprietor name only fills when empty.")}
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

                <Section icon="home" title={p("दर्ता हुने कार्यालयको विवरण", "Registering Office Details")}
                  sub={p("दरखास्त फाराम, मञ्जुरीनामा तथा सिफारिस निवेदन सबै यही कार्यालयलाई सम्बोधित हुन्छन् ।", "Feeds the addressee block of the application, consent and IRD letters.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("दरखास्त मिति", "Application date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="application_date" ph="२०८२ साल मंसिर ५ गते" />
                    </Field>
                    <Field label={p("अधिकारीको पद", "Officer title")} required>
                      <Txt k="registering_officer_title" ph="मेयर / नगर प्रमुख / दर्ता अधिकृत" />
                    </Field>
                    <Field label={p("कार्यालयको नाम", "Office name")} required>
                      <Txt k="registering_office_name" ph="काठमाडौं महानगरपालिका, व्यवसाय दर्ता शाखा" />
                    </Field>
                    <Field label={p("कार्यालयको ठेगाना", "Office address")}>
                      <Txt k="registering_office_address" ph="काठमाडौं, नेपाल" />
                    </Field>
                  </div>
                </Section>

                <Section icon="store" title={p("फर्मको विवरण", "Firm Details")}
                  sub={p("दरखास्त फारामको तालिका (क्र.सं. १–३) र घरबहाल सम्झौताको स्थल यहीँबाट छापिन्छ ।", "Feeds spec-table rows 1–3 of the application and the lease premises.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("फर्मको नाम (नेपालीमा)", "Firm name (Nepali)")} required>
                      <Txt k="firm_name_np" ph="हिमालय किराना पसल" />
                    </Field>
                    <Field label={p("फर्मको नाम (अंग्रेजीमा)", "Firm name (English)")}>
                      <Txt k="firm_name_en" ph="Himalayan Kirana Store" />
                    </Field>
                    <Field label={p("जिल्ला", "District")} required>
                      <Txt k="firm_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("नगरपालिका / गाउँपालिका", "Municipality / Rural Municipality")} required>
                      <Txt k="firm_municipality" ph="कागेश्वरी मनाहरा नगरपालिका" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward no.")} required>
                      <Txt k="firm_ward" ph="९" />
                    </Field>
                    <Field label={p("टोल / बस्ती", "Tole")}>
                      <Txt k="firm_tole" ph="जर्कु" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Contact no.")}>
                      <Txt k="firm_contact" ph="९८४१२३४५६७" />
                    </Field>
                    <Field label={p("व्यवसायको उद्देश्य / प्रकृति", "Business objectives")} required>
                      <Txt k="business_objectives" ph="किराना तथा दैनिक उपभोग्य वस्तुको खुद्रा बिक्री" />
                    </Field>
                    <Field label={p("फर्मको कुल पूँजी (रू.)", "Firm capital (Rs.)")} required>
                      <Txt k="firm_capital" ph="५,००,०००" />
                    </Field>
                    <Field label={p("पूँजी अक्षरेपी (शब्दमा)", "Capital in words")} required>
                      <Txt k="firm_capital_words" ph="पाँच लाख रुपैयाँ मात्र" />
                    </Field>
                  </div>
                </Section>

                <Section icon="user" title={p("स्वामी (प्रोप्राइटर) को विवरण", "Proprietor Details")}
                  sub={p("तालिकाका पंक्ति ६–१० तथा हस्ताक्षर खण्डहरु यहीँबाट छापिन्छन् ।", "Feeds spec-table rows 6–10 and every signature block.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("प्रोप्राइटरको पूरा नाम, थर", "Proprietor full name")} required>
                      <Txt k="proprietor_name" ph="राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("स्थायी ठेगाना", "Permanent address")} required>
                      <Txt k="proprietor_perm_address" ph="काठमाडौं, कागेश्वरी-९, जर्कु" />
                    </Field>
                    <Field label={p("ना.प्र.नं.", "Citizenship no.")} required>
                      <Txt k="proprietor_citizenship_no" ph="६३-०१-७५-०१२३४" />
                    </Field>
                    <Field label={p("जारी जिल्ला", "Issue district")}>
                      <Txt k="citizenship_district" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("नागरिकता मिति", "Citizenship date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="citizenship_date" ph="२०७५ साल मंसिर १० गते" />
                    </Field>
                    <Field label={p("बाबु / पतिको नाम", "Father / spouse name")}>
                      <Txt k="father_or_spouse_name" ph="हरि बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("बाजे / ससुराको नाम", "Grandfather / father-in-law name")}>
                      <Txt k="grandfather_name" ph="गंगा बहादुर श्रेष्ठ" />
                    </Field>
                  </div>
                </Section>

                {/* the linked pack — always visible on step 1 */}
                <Section icon="layers" title={p("जोडिने कागजातहरु (पूरा प्याक)", "Linked documents (complete pack)")}
                  sub={p("अघि बढ्दा यी पाँच कागजात सबै एउटै .docx मा बन्छन् ।", "Proceeding links and generates all five documents into one .docx.")}>
                  <ul className="space-y-1.5">
                    {PACK_DOCS.map((doc, i) => (
                      <li key={doc.ne} className="flex items-start gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2">
                        <span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[9.5px] font-bold text-[var(--brand-fg)]">
                          {devDigit(i + 1)}
                        </span>
                        <span className="flex items-center gap-2">
                          <Icon n={doc.icon} className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                          <span className="text-[12px] font-semibold text-[var(--ink)]">{p(doc.ne, doc.en)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — मञ्जुरी, वडा सिफारिस तथा बहाल सम्झौता ═══ */}
            {step === 2 && (
              <>
                <Section icon="users" title={p("परिवारको मञ्जुरीनामा विवरण", "Family Consent Details")}
                  sub={p("परिवारको मञ्जुरीनामा पत्र यहीँबाट छापिन्छ — मञ्जुरी दिने व्यक्ति फर्म दर्ताको लागि सहमति दिने हो ।", "Feeds the family consent letter — the person granting consent to register the firm.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("मञ्जुरी दिने व्यक्तिको नाम", "Consent giver name")} required>
                      <Txt k="consent_giver_name" ph="हरि बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("नाता (सम्बन्ध)", "Relation")} required>
                      <Txt k="consent_giver_relation" ph="बाबु / श्रीमती / दाजु" />
                    </Field>
                    <Field label={p("मञ्जुरी दिने ना.प्र.नं.", "Consent giver citizenship no.")}>
                      <Txt k="consent_giver_citizenship" ph="२९-०१-४५-००९९८" />
                    </Field>
                  </div>
                </Section>

                <Section icon="home" title={p("घरबहाल (व्यावसायिक) सम्झौता विवरण", "Commercial Lease Details")}
                  sub={p("वडा सिफारिस निवेदन र घरबहाल सम्झौता पत्र — घरधनी तथा जग्गा विवरण यहीँबाट छापिन्छ ।", "Feeds the ward recommendation letter and the commercial lease agreement.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("घरधनीको नाम", "Landlord name")} required>
                      <Txt k="landlord_name" ph="श्याम के.सी." />
                    </Field>
                    <Field label={p("घरधनीको ठेगाना", "Landlord address")}>
                      <Txt k="landlord_address" ph="काठमाडौं, कागेश्वरी-९, जर्कु" />
                    </Field>
                    <Field label={p("घरधनीको ना.प्र.नं.", "Landlord citizenship no.")}>
                      <Txt k="landlord_citizenship" ph="३५-०१-६८-०४५६७" />
                    </Field>
                    <Field label={p("घरधनीको सम्पर्क नं.", "Landlord contact")}>
                      <Txt k="landlord_contact" ph="९८४५६७८९०१" />
                    </Field>
                    <Field label={p("जग्गाको कित्ता नं.", "Property kitta no.")} required>
                      <Txt k="property_kitta_no" ph="१२३४" />
                    </Field>
                    <Field label={p("बहाल लिने भाग", "Rented portion")} required>
                      <Txt k="rented_portion" ph="पहिलो तलाको एउटा कोठा" />
                    </Field>
                    <Field label={p("सम्झौता मिति", "Agreement date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="rent_agreement_date" ph="२०८२ साल मंसिर १ गते" />
                    </Field>
                    <Field label={p("बहाल सुरु मिति", "Rent from date")} required>
                      <Txt k="rent_from_date" ph="२०८२ साल मंसिर १ गते" />
                    </Field>
                    <Field label={p("बहाल अन्त्य मिति", "Rent to date")} required>
                      <Txt k="rent_to_date" ph="२०८३ साल मंसिर १ गते" />
                    </Field>
                    <Field label={p("बहाल अवधि (शब्दमा)", "Rent duration (in words)")}>
                      <Txt k="rent_duration" ph="एक वर्ष" />
                    </Field>
                    <Field label={p("मासिक बहाल (रू.)", "Monthly rent (Rs.)")} required>
                      <Txt k="monthly_rent_amount" ph="१५,०००" />
                    </Field>
                    <Field label={p("बहाल अक्षरेपी (शब्दमा)", "Monthly rent in words")} required>
                      <Txt k="monthly_rent_words" ph="पन्ध्र हजार रुपैयाँ मात्र" />
                    </Field>
                    <Field label={p("भुक्तानी गर्ने गते", "Payment day")}
                      hint={p("प्रत्येक महिनाको गते ।", "The day of each month.")}>
                      <Txt k="rent_payment_day" ph="१०" />
                    </Field>
                  </div>
                </Section>

                <Section icon="users" title={p("साक्षी विवरण (घरबहाल सम्झौताका लागि)", "Witness Details (lease)")}
                  sub={p("घरबहाल सम्झौताको साक्षी खण्डमा नाम र ठेगाना छापिन्छ — नाम खाली छोड्दा हस्ताक्षर गर्ने ठाउँ खाली नै रहन्छ ।", "Prints in the lease's witness block — leave the name blank to keep the signature space empty.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("साक्षी १ को नाम र थर", "Witness 1 name & surname")}>
                      <Txt k="witness_1_name" ph="राम कार्की" />
                    </Field>
                    <Field label={p("साक्षी १ को ठेगाना", "Witness 1 address")}>
                      <Txt k="witness_1_address" ph="काठमाडौं, बानेश्वर-९" />
                    </Field>
                    <Field label={p("साक्षी २ को नाम र थर", "Witness 2 name & surname")}>
                      <Txt k="witness_2_name" ph="श्याम श्रेष्ठ" />
                    </Field>
                    <Field label={p("साक्षी २ को ठेगाना", "Witness 2 address")}>
                      <Txt k="witness_2_address" ph="ललितपुर, सानेपा-२" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ३ — कर (PAN / VAT) दर्ता तथा अन्तिम पुनरावलोकन ═══ */}
            {step === 3 && (
              <>
                <Section icon="receipt" title={p("आन्तरिक राजस्व (PAN / VAT) दर्ता विवरण", "IRD (PAN / VAT) Registration Details")}
                  sub={p("आन्तरिक राजस्व कार्यालयको निवेदन तथा कबुलियतनामा यहीँबाट छापिन्छ ।", "Feeds the IRD application and taxpayer undertaking.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("IRD / TSO कार्यालयको स्थान", "IRD / TSO office location")} required>
                      <Txt k="ird_office_location" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("कर दर्ताको प्रकार", "Tax registration type")} required>
                      <TaxSel />
                    </Field>
                    <Field label={p("फर्म दर्ता नं.", "Firm registration no.")}>
                      <Txt k="firm_reg_no" ph="दर्ता नं. ४५६७८" />
                    </Field>
                    <Field label={p("फर्म दर्ता मिति", "Firm registration date")}>
                      <Txt k="firm_reg_date" ph="२०८२ साल मंसिर ३ गते" />
                    </Field>
                    <Field label={p("IRD पोर्टल सबमिसन नं.", "IRD portal submission no.")}>
                      <Txt k="ird_submission_no" ph="SUB-२०८२-९९८८" />
                    </Field>
                    <Field label={p("व्यक्तिगत PAN नं.", "Personal PAN no.")}>
                      <Txt k="proprietor_personal_pan" ph="६०१२३४५६७" />
                    </Field>
                  </div>
                </Section>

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
                      {p("सबै आवश्यक विवरण भरिएको छ — ५-कागजात प्याक बनाउन तयार ।", "All required details are in — ready to generate the 5-document pack.")}
                    </p>
                  </Card>
                )}

                {/* review groups */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ReviewGroup icon="home" title={p("कार्यालय तथा फर्म", "Office & firm")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("दर्ता कार्यालय", "Registering office"), `${data.registering_office_name} · ${data.registering_officer_title}`],
                      [p("फर्म", "Firm"), `${data.firm_name_np}${data.firm_name_en ? ` (${data.firm_name_en})` : ""}`],
                      [p("ठेगाना", "Address"), `${data.firm_district}, ${data.firm_municipality}-${data.firm_ward}${data.firm_tole ? `, ${data.firm_tole}` : ""}`],
                      [p("उद्देश्य", "Objectives"), data.business_objectives],
                      [p("पूँजी", "Capital"), `रू. ${data.firm_capital} (${data.firm_capital_words})`],
                      [p("दरखास्त मिति", "Application date"), data.application_date],
                    ]} />
                  <ReviewGroup icon="user" title={p("स्वामी (प्रोप्राइटर)", "Proprietor")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("नाम", "Name"), data.proprietor_name],
                      [p("स्थायी ठेगाना", "Permanent address"), data.proprietor_perm_address],
                      [p("ना.प्र.नं.", "Citizenship"), `${data.proprietor_citizenship_no}${data.citizenship_district ? ` · ${data.citizenship_district}` : ""}${data.citizenship_date ? ` · ${data.citizenship_date}` : ""}`],
                      [p("बाबु / पति", "Father / spouse"), data.father_or_spouse_name],
                      [p("बाजे / ससुरा", "Grandfather"), data.grandfather_name],
                    ]} />
                  <ReviewGroup icon="users" title={p("मञ्जुरीनामा", "Family consent")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("मञ्जुरी दिने", "Consent giver"), `${data.consent_giver_name} (${data.consent_giver_relation})`],
                      [p("ना.प्र.नं.", "Citizenship"), data.consent_giver_citizenship],
                    ]} />
                  <ReviewGroup icon="home" title={p("घरबहाल (व्यावसायिक)", "Commercial lease")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("घरधनी", "Landlord"), `${data.landlord_name}${data.landlord_contact ? ` · ${data.landlord_contact}` : ""}`],
                      [p("कित्ता / भाग", "Kitta / portion"), `${data.property_kitta_no} · ${data.rented_portion}`],
                      [p("अवधि", "Period"), `${data.rent_from_date} → ${data.rent_to_date}${data.rent_duration ? ` (${data.rent_duration})` : ""}`],
                      [p("मासिक बहाल", "Monthly rent"), `रू. ${data.monthly_rent_amount} (${data.monthly_rent_words})`],
                      [p("भुक्तानी गते", "Payment day"), data.rent_payment_day],
                      [p("साक्षी", "Witnesses"), `${data.witness_1_name || "………"} (${data.witness_1_address || "………"}) · ${data.witness_2_name || "………"} (${data.witness_2_address || "……"})`],
                    ]} />
                  <ReviewGroup icon="receipt" title={p("कर दर्ता (IRD)", "Tax registration (IRD)")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("कार्यालय", "Office"), data.ird_office_location],
                      [p("प्रकार", "Type"), data.tax_reg_type],
                      [p("फर्म दर्ता", "Firm registration"), `${data.firm_reg_no || "………"} · ${data.firm_reg_date || "………"}`],
                      [p("सबमिसन नं.", "Submission no."), data.ird_submission_no],
                      [p("व्यक्तिगत PAN", "Personal PAN"), data.proprietor_personal_pan],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p("सबै भयो? अब पूरा ५-कागजात प्याक बनाउनुहोस् ।", "All set? Generate your complete 5-document pack.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("दरखास्त फाराम (११-पंक्ति तालिका + ल्याप्चे) + मञ्जुरीनामा + वडा सिफारिस निवेदन + घरबहाल सम्झौता + IRD (PAN/VAT) निवेदन — केन्द्रित शीर्षक, Kalimati फन्टमा एउटै .docx मा ।",
                        "Application (11-row table + thumbprints) + consent + ward recommendation + commercial lease + IRD (PAN/VAT) application — centered headings, one .docx in Kalimati font.")}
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
                      {p("व्यवसाय / एकल स्वामित्व दर्ता प्याक तयार भयो", "Sole Proprietorship pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </SpCtx.Provider>
  );
}
