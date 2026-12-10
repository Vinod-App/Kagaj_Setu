"use client";
/* ═══════════════════════════════════════════════════════════════
   व्यवसायिक सम्झौता (Business Agreements — Supply / Distribution /
   Franchise) — dedicated visitor-driven auto-generator for the
   Civil Code, २०७४ (मुलुकी देवानी संहिता) and prevailing Nepali
   commercial law agreement pack.

   AGREEMENT TYPE SELECTION drives STRICT DOCUMENT LINKING — only
   the chosen type's document is ever linked, previewed or
   generated:

   Supply (आपूर्ति) — व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY
   AGREEMENT) with the Schedule of Goods/Services table (क्र.सं.,
   वस्तु / सेवाको विवरण, परिमाण / एकाई, दररेट / मूल्य (रू.)),
   duration, delivery timeline/location, VAT/TDS payment terms,
   quality/replacement clause, confidentiality/force majeure/
   dispute resolution and the dual party + witness signature
   blocks.

   Distribution (वितरण) — आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION
   AGREEMENT) with territory/exclusivity, duration, minimum sales
   target, distributor margin/commission, payment terms & security
   deposit, warehousing/MRP control, trademark/IP protection,
   termination/dispute resolution and the dual party + witness
   signature blocks.

   Franchise (फ्रेन्चाइज) — फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE
   AGREEMENT) with brand/SOP/outlet location rights, franchise
   term, initial franchise fee, monthly royalty % & marketing fee
   % due day, SOP/training/quality standards, inspection/audit
   rights, confidentiality/2-year non-compete/de-branding on
   termination, dispute resolution and the dual party + witness
   signature blocks.

   • चरण १ — agreement type selection (Supply / Distribution /
              Franchise)
   • चरण २ — first party / company, execution & second party
              details (Import Company selector at the top)
   • चरण ३ — agreement-specific terms & commercial details
   • चरण ४ — साक्षी विवरण तथा अन्तिम पुनरावलोकन (witnesses &
              final review)
   • Live A4 preview (type-filtered pages) with Zoom In / Zoom Out
     and Screen Fit (Fit to Screen / Fit Width) controls, Kalimati
     rendering
   • POST /api/v1/business-agreement/generate → downloadable .docx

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
   Business_Agreements_Supply_Distribution_Franchise_Template)
   ═══════════════════════════════════════════════════════════════ */
type AgreementType = "supply" | "distribution" | "franchise";

type ScalarKey =
  /* चरण २ — first party / company & execution details */
  | "company_name" | "registered_address" | "reg_number" | "pan_number" | "contact_no"
  | "agreement_date" | "execution_place"
  | "first_party_rep_name" | "first_party_rep_role" | "first_party_rep_citizenship"
  /* चरण २ — second party details */
  | "second_party_name" | "second_party_address" | "second_party_reg_no" | "second_party_pan_no"
  | "second_party_rep_name" | "second_party_rep_role" | "second_party_rep_citizenship"
  /* चरण ३ — common period fields */
  | "effective_from" | "effective_to"
  /* चरण ३ — Supply */
  | "agreement_duration"
  | "supply_item_1" | "supply_qty_1" | "supply_rate_1"
  | "supply_item_2" | "supply_qty_2" | "supply_rate_2"
  | "supply_item_3" | "supply_qty_3" | "supply_rate_3"
  | "delivery_days" | "delivery_location" | "payment_days"
  /* चरण ३ — Distribution */
  | "product_brand_name" | "distribution_territory" | "exclusivity_type"
  | "minimum_sales_target" | "distributor_margin" | "payment_terms_dist" | "security_deposit"
  /* चरण ३ — Franchise */
  | "franchise_term" | "franchise_brand_name" | "franchise_outlet_location"
  | "initial_franchise_fee" | "royalty_percent" | "marketing_fee_percent" | "royalty_due_day"
  /* चरण ४ — witnesses */
  | "witness_1_name" | "witness_1_address" | "witness_2_name" | "witness_2_address";

interface BaForm extends Record<ScalarKey, string> {
  atype: AgreementType | "";
}

/* ═══════════════════════════════════════════════════════════════
   The 4-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "सम्झौताको प्रकार", en: "Agreement Type", icon: "layers" },
  { ne: "पक्ष तथा निष्पादन विवरण", en: "Parties & Execution", icon: "handshake" },
  { ne: "सम्झौताका सर्त तथा व्यावसायिक विवरण", en: "Terms & Commercials", icon: "notebook" },
  { ne: "साक्षी तथा अन्तिम पुनरावलोकन", en: "Witnesses & Review", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ═══════════════════════════════════════════════════════════════
   The three agreement types — Supply (आपूर्ति) / Distribution
   (वितरण) / Franchise (फ्रेन्चाइज). Whichever card the visitor
   picks STRICTLY drives which document is linked, previewed and
   generated — the other types' documents are never rendered in
   that flow.
   ═══════════════════════════════════════════════════════════════ */
const TYPE_CARDS: {
  id: AgreementType;
  icon: string;
  title: { ne: string; en: string };
  sub: { ne: string; en: string };
  doc: { ne: string; en: string };
  highlights: { ne: string; en: string }[];
}[] = [
  {
    id: "supply",
    icon: "truck",
    title: { ne: "आपूर्ति सम्झौता (Supply)", en: "Supply Agreement" },
    sub: { ne: "आपूर्तिकर्ता र क्रेता बीचको वस्तु / सेवा आपूर्ति सम्झौता", en: "Supplier ↔ Buyer goods/services contract" },
    doc: {
      ne: "व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT)",
      en: "Commercial Supply Agreement letter",
    },
    highlights: [
      { ne: "वस्तु / सेवा तालिका (क्र.सं., विवरण, परिमाण, दररेट)", en: "Schedule of goods/services table" },
      { ne: "अवधि, डेलिभरी समय र स्थान", en: "Duration, delivery timeline & location" },
      { ne: "भुक्तानी तथा भ्याट / TDS कर कट्टी सर्त", en: "Payment & VAT/TDS terms" },
      { ne: "गुणस्तर / प्रतिस्थापन, गोपनीयता, काबु बाहिर, विवाद समाधान", en: "Quality/replacement, confidentiality, force majeure, disputes" },
      { ne: "दुवै पक्ष + साक्षी हस्ताक्षर खण्ड", en: "Dual party + witness signature blocks" },
    ],
  },
  {
    id: "distribution",
    icon: "store",
    title: { ne: "वितरक सम्झौता (Distribution)", en: "Distribution Agreement" },
    sub: { ne: "मुख्य कम्पनी र आधिकारिक वितरक बीचको सम्झौता", en: "Principal ↔ Authorized Distributor contract" },
    doc: {
      ne: "आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION AGREEMENT)",
      en: "Authorized Distributor Agreement letter",
    },
    highlights: [
      { ne: "कार्यक्षेत्र (Territory) र एकल अधिकार (Exclusivity)", en: "Territory & exclusivity" },
      { ne: "अवधि, न्यूनतम बिक्री लक्ष्य", en: "Duration, minimum sales target" },
      { ne: "वितरक मार्जिन, भुक्तानी सर्त र धरौटी", en: "Distributor margin, payment terms & security deposit" },
      { ne: "भण्डारण / MRP नियन्त्रण, ट्रेडमार्क संरक्षण, समापन / विवाद", en: "Warehousing/MRP, trademark/IP, termination/disputes" },
      { ne: "दुवै पक्ष + साक्षी हस्ताक्षर खण्ड", en: "Dual party + witness signature blocks" },
    ],
  },
  {
    id: "franchise",
    icon: "badge",
    title: { ne: "फ्रेन्चाइज सम्झौता (Franchise)", en: "Franchise Agreement" },
    sub: { ne: "फ्रेन्चाइजर र फ्रेन्चाइजी बीचको संचालन सम्झौता", en: "Franchisor ↔ Franchisee operating contract" },
    doc: {
      ne: "फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE AGREEMENT)",
      en: "Franchise Operation Agreement letter",
    },
    highlights: [
      { ne: "ब्राण्ड / SOP / आउटलेट स्थानको अधिकार", en: "Brand/SOP/outlet location rights" },
      { ne: "अवधि, प्रारम्भिक शुल्क, मासिक रोयल्टी % र मार्केटिङ शुल्क %", en: "Term, initial fee, monthly royalty % & marketing fee %" },
      { ne: "SOP / तालिम / गुणस्तर मापदण्ड र निरीक्षण अधिकार", en: "SOP/training/quality & inspection rights" },
      { ne: "गोपनीयता, २ वर्षे प्रतिस्पर्धा निषेध र डि-ब्राण्डिङ", en: "Confidentiality, 2-year non-compete & de-branding" },
      { ne: "दुवै पक्ष + साक्षी हस्ताक्षर खण्ड", en: "Dual party + witness signature blocks" },
    ],
  },
];

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════ */
const BaCtx = createContext<{
  data: BaForm;
  set: (patch: Partial<BaForm>) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(BaCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`ba-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<BaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar select (exclusivity presets) ──────────────── */
function Sel({ k, options, ph }: { k: ScalarKey; options: string[]; ph?: string }) {
  const { data, set, issueFor } = useContext(BaCtx)!;
  const issue = issueFor(k);
  return (
    <select
      id={`ba-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<BaForm>)}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    >
      <option value="">{ph ?? "छान्नुहोस्…"}</option>
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => (v ?? "").toString().trim() || "………";
const SIGN_DOTS = "..............................................";

interface BaView { v: BaForm; }

/* ── the company letterhead (double rule, per the template) ──── */
function LetterheadPrev({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 13.5 }}>{orDots(d.company_name)}</p>
      <p style={{ fontSize: 9.5 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिस्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{`ठेगानाः ${orDots(d.registered_address)}`}</p>
      <p style={{ fontSize: 9.5 }}>
        {`कम्पनी दर्ता नं. ${orDots(d.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)} | सम्पर्कः ${orDots(d.contact_no)}`}
      </p>
      <div className="mx-auto mt-1.5 w-full" style={{ borderBottom: "3px double #000" }} />
    </div>
  );
}

/* ── centered heading (bold) + the parenthesised sub-line ────── */
function CenteredHeading({ main, sub, mt = true }: { main: string; sub?: string; mt?: boolean }) {
  return (
    <>
      <p className={cn("text-center font-bold", mt && "mt-2")} style={{ fontSize: 12 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── justified body paragraph (preview) ──────────────────────── */
const Body = ({ children, mt = true }: { children: React.ReactNode; mt?: boolean }) => (
  <p className={cn("text-justify", mt && "mt-2")} style={{ fontSize: 9.5, lineHeight: 1.6 }}>{children}</p>
);

/* ── one side of a signature pair (module scope ⇒ stable) ───── */
function SignSide({ head, lines }: { head: string; lines: string[] }) {
  return (
    <div className="font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
      {head && <p>{head}</p>}
      <p className="mt-1.5">{SIGN_DOTS}</p>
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

/* ── witness line (per the template) ─────────────────────────── */
function WitnessPrev({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <p className="mt-4" style={{ fontSize: 9.5 }}>
      {`साक्षीहरुः १. ${d.witness_1_name?.trim() ? d.witness_1_name.trim() : SIGN_DOTS} (ठेगानाः ${orDots(d.witness_1_address)})   २. ${d.witness_2_name?.trim() ? d.witness_2_name.trim() : SIGN_DOTS} (ठेगानाः ${orDots(d.witness_2_address)})`}
    </p>
  );
}

/* ═══ preview — व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT) ═══
   Split into two A4 pages: page 1 carries the letterhead, the
   centered heading, the पक्ष intro and the Schedule of
   Goods/Services table; page 2 carries clauses २–६, the dual
   signature blocks and the witness line. */
function SupplyPaper1({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT)"
        sub="(मुलुकी देवानी संहिता, २०७४ तथा प्रचलित व्यावसायिक कानून बमोजिम तयार गरिएको)"
      />
      <Body>
        {`लिखितम् ${orDots(d.registered_address)} स्थित (दर्ता नं. ${orDots(d.reg_number)}, PAN नं. ${orDots(d.pan_number)}) को ${orDots(d.company_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.first_party_rep_role)} श्री ${orDots(d.first_party_rep_name)} (ना.प्र.नं. ${orDots(d.first_party_rep_citizenship)}) (यसपछि 'प्रथम पक्ष / आपूर्तिकर्ता (Supplier)' भनिएको) तथा ${orDots(d.second_party_address)} स्थित (दर्ता नं. ${orDots(d.second_party_reg_no)}, PAN नं. ${orDots(d.second_party_pan_no)}) को ${orDots(d.second_party_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.second_party_rep_role)} श्री ${orDots(d.second_party_rep_name)} (ना.प्र.नं. ${orDots(d.second_party_rep_citizenship)}) (यसपछि 'दोस्रो पक्ष / क्रेता (Buyer)' भनिएको) बीच देहायका वस्तु तथा सेवाहरु आपूर्ति गर्ने सम्बन्धमा आज मिति ${orDots(d.agreement_date)} गते ${orDots(d.execution_place)} मा निम्न शर्तहरु मञ्जुर गरी यो आपूर्ति सम्झौता (Supply Agreement) सम्पन्न गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 9.5 }}>१. आपूर्ति गरिने वस्तु / सेवा तथा दररेट विवरण (Schedule of Goods/Services):</p>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          <tr>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>क्र.सं.</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>वस्तु / सेवाको विवरण</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>परिमाण / एकाई</th>
            <th className="border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#E2E8F0", fontSize: 9 }}>दररेट / मूल्य (रू.)</th>
          </tr>
          {[1, 2, 3].map((n) => (
            <tr key={n}>
              <td className="border border-black px-1.5 py-[3px] text-center" style={{ fontSize: 9 }}>{devDigit(n)}.</td>
              <td className="border border-black px-1.5 py-[3px]" style={{ fontSize: 9 }}>{orDots(d[`supply_item_${n}` as ScalarKey])}</td>
              <td className="border border-black px-1.5 py-[3px] text-center" style={{ fontSize: 9 }}>{orDots(d[`supply_qty_${n}` as ScalarKey])}</td>
              <td className="border border-black px-1.5 py-[3px] text-center" style={{ fontSize: 9 }}>{orDots(d[`supply_rate_${n}` as ScalarKey])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SupplyPaper2({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <Body>
        {`२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(d.effective_from)} देखि मिति ${orDots(d.effective_to)} सम्म (${orDots(d.agreement_duration)}) लागू रहनेछ । आपसी सहमतिमा लिखित नवीकरण गर्न सकिनेछ ।`}
      </Body>
      <Body>
        {`३. डेलिभरी स्थान र समयः प्रथम पक्षले खरिद आदेश (Purchase Order) प्राप्त भएको ${orDots(d.delivery_days)} दिनभित्र ${orDots(d.delivery_location)} मा तोकिएको गुणस्तर र मापदण्ड बमोजिमका वस्तुहरु बुझाउनु पर्नेछ ।`}
      </Body>
      <Body>
        {`४. भुक्तानी तथा कर कट्टीः वस्तु बुझिलिएको र भ्याट बिल (Tax Invoice) पेश भएको ${orDots(d.payment_days)} दिनभित्र दोस्रो पक्षले प्रचलित कानून बमोजिम अग्रिम कर कट्टी (TDS) गरी भुक्तानी गर्नेछ ।`}
      </Body>
      <Body>
        ५. गुणस्तर र प्रतिस्थापनः आपूर्ति गरिएका वस्तु कमसल वा म्याद गुज्रेको पाइएमा प्रथम पक्षले आफ्नै खर्चमा तत्काल सट्टापट्टा (Replace) गरिदिनु पर्नेछ ।
      </Body>
      <Body>
        ६. गोपनीयता, काबु बाहिरको परिस्थिति र विवाद समाधानः दुवै पक्षले व्यापारिक गोपनीयता कायम राख्नेछन् । विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ; समाधान नभएमा प्रचलित नेपाली कानून बमोजिम मध्यस्थता वा सम्बन्धित अदालतबाट निरुपण हुनेछ ।
      </Body>
      <SignPair
        left={{
          head: "प्रथम पक्ष (आपूर्तिकर्ता) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.first_party_rep_name)}`,
            `पदः ${orDots(d.first_party_rep_role)}`,
            `संस्थाः ${orDots(d.company_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
        right={{
          head: "दोस्रो पक्ष (क्रेता) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.second_party_rep_name)}`,
            `पदः ${orDots(d.second_party_rep_role)}`,
            `संस्थाः ${orDots(d.second_party_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
      />
      <WitnessPrev v={v} />
    </div>
  );
}

/* ═══ preview — आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION
   AGREEMENT) ═══ — page 1: letterhead + heading + intro + clauses
   १–३; page 2: clauses ४–७ + signatures + witnesses. */
function DistributionPaper1({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION AGREEMENT)"
        sub="(उत्पादक / मुख्य आयातकर्ता र आधिकारिक वितरक बीचको व्यावसायिक सम्झौता)"
      />
      <Body>
        {`लिखितम् ${orDots(d.registered_address)} स्थित (दर्ता नं. ${orDots(d.reg_number)}, PAN नं. ${orDots(d.pan_number)}) को ${orDots(d.company_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.first_party_rep_role)} श्री ${orDots(d.first_party_rep_name)} (यसपछि 'प्रथम पक्ष / मुख्य कम्पनी (Principal)' भनिएको) तथा ${orDots(d.second_party_address)} स्थित (दर्ता नं. ${orDots(d.second_party_reg_no)}, PAN नं. ${orDots(d.second_party_pan_no)}) को ${orDots(d.second_party_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.second_party_rep_role)} श्री ${orDots(d.second_party_rep_name)} (यसपछि 'दोस्रो पक्ष / आधिकारिक वितरक (Authorized Distributor)' भनिएको) बीच देहायका शर्तहरु मञ्जुर गरी आज मिति ${orDots(d.agreement_date)} गते यो वितरक सम्झौता सम्पन्न गरियोः`}
      </Body>
      <Body>
        {`१. वितरक नियुक्ति र कार्यक्षेत्र (Territory): प्रथम पक्षले उत्पादित/आयातित '${orDots(d.product_brand_name)}' ब्राण्डका वस्तुहरुको बिक्री–वितरणका लागि दोस्रो पक्षलाई ${orDots(d.distribution_territory)} क्षेत्रको ${orDots(d.exclusivity_type)} आधिकारिक वितरक नियुक्ति गरेको छ ।`}
      </Body>
      <Body>
        {`२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(d.effective_from)} देखि मिति ${orDots(d.effective_to)} सम्म (${orDots(d.agreement_duration)}) कायम रहनेछ ।`}
      </Body>
      <Body>
        {`३. न्यूनतम बिक्री लक्ष्य (Minimum Sales Target): दोस्रो पक्षले प्रत्येक महिना / त्रैमासिक रुपमा न्यूनतम रू. ${orDots(d.minimum_sales_target)}/– बराबरको वस्तु खरिद तथा बिक्री–वितरण लक्ष्य पूरा गर्नुपर्नेछ ।`}
      </Body>
    </div>
  );
}

function DistributionPaper2({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <Body mt={false}>
        {`४. वितरक मार्जिन, मूल्य र भुक्तानीः प्रथम पक्षले तोकेको थोक/वितरक मूल्य सूची (Distributor Price List) अनुसार दोस्रो पक्षलाई ${orDots(d.distributor_margin)} कमिशन/मार्जिन प्राप्त हुनेछ । भुक्तानी ${orDots(d.payment_terms_dist)} बमोजिम हुनेछ र धरौटी बापत रू. ${orDots(d.security_deposit)}/– जम्मा रहनेछ ।`}
      </Body>
      <Body>
        ५. भण्डारण, प्रचार–प्रसार र मूल्य नियन्त्रणः दोस्रो पक्षले उचित गोदामको व्यवस्था गरी प्रथम पक्षले तोकेको अधिकतम खुद्रा मूल्य (MRP) भन्दा बढी मूल्यमा बिक्री गर्न पाउने छैन ।
      </Body>
      <Body>
        ६. ट्रेडमार्क तथा बौद्धिक सम्पत्तिः वस्तुको ट्रेडमार्क, लोगो तथा प्याकेजिङमा प्रथम पक्षको एकल स्वामित्व रहनेछ; दोस्रो पक्षले अनाधिकृत प्रयोग वा नक्कल गर्न पाउने छैन ।
      </Body>
      <Body>
        ७. सम्झौता भङ्ग र विवाद समाधानः शर्त उल्लंघन भएमा ३० दिनको लिखित सूचना दिई सम्झौता रद्द गर्न सकिनेछ । विवाद उत्पन्न भएमा आपसी सहमति वा प्रचलित नेपाली कानून बमोजिम समाधान गरिनेछ ।
      </Body>
      <SignPair
        left={{
          head: "प्रथम पक्ष (मुख्य कम्पनी) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.first_party_rep_name)}`,
            `पदः ${orDots(d.first_party_rep_role)}`,
            `संस्थाः ${orDots(d.company_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
        right={{
          head: "दोस्रो पक्ष (आधिकारिक वितरक) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.second_party_rep_name)}`,
            `पदः ${orDots(d.second_party_rep_role)}`,
            `संस्थाः ${orDots(d.second_party_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
      />
      <WitnessPrev v={v} />
    </div>
  );
}

/* ═══ preview — फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE
   AGREEMENT) ═══ — page 1: letterhead + heading + intro + clauses
   १–३; page 2: clauses ४–७ + signatures + witnesses. */
function FranchisePaper1({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <LetterheadPrev v={v} />
      <CenteredHeading
        main="फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE AGREEMENT)"
        sub="(ब्राण्ड, ट्रेडमार्क तथा व्यावसायिक प्रणाली प्रयोग सम्बन्धी सम्झौता)"
      />
      <Body>
        {`लिखितम् ${orDots(d.registered_address)} स्थित (दर्ता नं. ${orDots(d.reg_number)}, PAN नं. ${orDots(d.pan_number)}) को ${orDots(d.company_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.first_party_rep_role)} श्री ${orDots(d.first_party_rep_name)} (यसपछि 'प्रथम पक्ष / फ्रेन्चाइजर (Franchisor)' भनिएको) तथा ${orDots(d.second_party_address)} स्थित (दर्ता नं. ${orDots(d.second_party_reg_no)}, PAN नं. ${orDots(d.second_party_pan_no)}) को ${orDots(d.second_party_name)} को तर्फबाट अधिकारप्राप्त ${orDots(d.second_party_rep_role)} श्री ${orDots(d.second_party_rep_name)} (यसपछि 'दोस्रो पक्ष / फ्रेन्चाइजी (Franchisee)' भनिएको) बीच '${orDots(d.franchise_brand_name)}' ब्राण्डको आउटलेट/शाखा संचालन गर्ने सम्बन्धमा आज मिति ${orDots(d.agreement_date)} गते निम्न शर्तहरु मञ्जुर गरी यो फ्रेन्चाइज सम्झौता (Franchise Agreement) सम्पन्न गरियोः`}
      </Body>
      <Body>
        {`१. फ्रेन्चाइज अधिकार र आउटलेट स्थानः प्रथम पक्षले विकास गरेको '${orDots(d.franchise_brand_name)}' ब्राण्ड, ट्रेडमार्क, मेनु/सेवा प्रणाली तथा संचालन कार्यविधि (SOP) प्रयोग गरी ${orDots(d.franchise_outlet_location)} मा फ्रेन्चाइज आउटलेट संचालन गर्ने अधिकार दोस्रो पक्षलाई प्रदान गरिएको छ ।`}
      </Body>
      <Body>
        {`२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(d.effective_from)} देखि मिति ${orDots(d.effective_to)} सम्म (${orDots(d.franchise_term)}) लागू रहनेछ ।`}
      </Body>
      <Body>
        {`३. प्रारम्भिक फ्रेन्चाइज शुल्क र रोयल्टी (Franchise Fee & Royalty): दोस्रो पक्षले प्रारम्भिक फ्रेन्चाइज शुल्क बापत एकमुष्ट रू. ${orDots(d.initial_franchise_fee)}/– बुझाउनेछ र मासिक कुल बिक्री (Gross Sales) को ${orDots(d.royalty_percent)} रोयल्टी शुल्क तथा ${orDots(d.marketing_fee_percent)} मार्केटिङ शुल्क प्रत्येक महिनाको ${orDots(d.royalty_due_day)} गतेभित्र प्रथम पक्षलाई भुक्तानी गर्नेछ ।`}
      </Body>
    </div>
  );
}

function FranchisePaper2({ v }: { v: BaView }) {
  const d = v.v;
  return (
    <div>
      <Body mt={false}>
        ४. गुणस्तर मापदण्ड (SOP) र तालिमः प्रथम पक्षले कर्मचारी तालिम, सफ्टवेयर/मेनु प्रणाली तथा संचालन निर्देशिका उपलब्ध गराउनेछ । दोस्रो पक्षले प्रथम पक्षको गुणस्तर मापदण्ड, सजावट (Interior) र कच्चा पदार्थ सम्बन्धी नियम पूर्ण पालना गर्नुपर्नेछ ।
      </Body>
      <Body>
        ५. लेखापरीक्षण र निरीक्षण अधिकारः प्रथम पक्षले पूर्वसूचना दिई आउटलेटको गुणस्तर, सरसफाई र बिक्री अभिलेख निरीक्षण तथा लेखापरीक्षण गर्न सक्नेछ ।
      </Body>
      <Body>
        ६. गोपनीयता, प्रतिस्पर्धा निषेध र समाप्तिः सम्झौता अवधिभर र समाप्त भएको २ वर्षसम्म दोस्रो पक्षले प्रथम पक्षको व्यापारिक गोपनीयता भङ्ग गर्न वा सोही प्रकृतिको प्रतिस्पर्धी व्यवसाय संचालन गर्न पाउने छैन । सम्झौता समाप्त भएमा तत्काल ब्राण्ड नाम, साइनबोर्ड र ट्रेडमार्क हटाउनु पर्नेछ ।
      </Body>
      <Body>
        ७. प्रचलित कानून र विवाद समाधानः यो सम्झौता नेपालको प्रचलित कानून बमोजिम शासित हुनेछ । विवाद उत्पन्न भएमा आपसी छलफल वा मध्यस्थता ऐन, २०५५ बमोजिम समाधान गरिनेछ ।
      </Body>
      <SignPair
        left={{
          head: "प्रथम पक्ष (फ्रेन्चाइजर) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.first_party_rep_name)}`,
            `पदः ${orDots(d.first_party_rep_role)}`,
            `संस्थाः ${orDots(d.company_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
        right={{
          head: "दोस्रो पक्ष (फ्रेन्चाइजी) को तर्फबाटः",
          lines: [
            `नामः ${orDots(d.second_party_rep_name)}`,
            `पदः ${orDots(d.second_party_rep_role)}`,
            `संस्थाः ${orDots(d.second_party_name)}`,
            "(कम्पनीको छाप)",
          ],
        }}
      />
      <WitnessPrev v={v} />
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
   StepperBar — the 4-pill format process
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
   Component — the 4-step wizard (type → parties → terms →
   witnesses & review)
   ═══════════════════════════════════════════════════════════════ */
export default function BusinessAgreement({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<BaForm>(() => {
    const bs = todayBs();
    return {
      /* चरण १ — the agreement type (chosen on the first step) */
      atype: "",
      /* चरण २ — first party / company & execution details */
      company_name: "",
      registered_address: "",
      reg_number: "",
      pan_number: "",
      contact_no: "",
      agreement_date: formatBsFull(bs),
      execution_place: "",
      first_party_rep_name: "",
      first_party_rep_role: "प्रबन्ध निर्देशक",
      first_party_rep_citizenship: "",
      /* चरण २ — second party details */
      second_party_name: "",
      second_party_address: "",
      second_party_reg_no: "",
      second_party_pan_no: "",
      second_party_rep_name: "",
      second_party_rep_role: "प्रबन्ध निर्देशक",
      second_party_rep_citizenship: "",
      /* चरण ३ — common period fields */
      effective_from: formatBsFull(bs),
      effective_to: "",
      /* चरण ३ — Supply */
      agreement_duration: "",
      supply_item_1: "",
      supply_qty_1: "",
      supply_rate_1: "",
      supply_item_2: "",
      supply_qty_2: "",
      supply_rate_2: "",
      supply_item_3: "",
      supply_qty_3: "",
      supply_rate_3: "",
      delivery_days: "",
      delivery_location: "",
      payment_days: "",
      /* चरण ३ — Distribution */
      product_brand_name: "",
      distribution_territory: "",
      exclusivity_type: "",
      minimum_sales_target: "",
      distributor_margin: "",
      payment_terms_dist: "",
      security_deposit: "",
      /* चरण ३ — Franchise */
      franchise_term: "",
      franchise_brand_name: "",
      franchise_outlet_location: "",
      initial_franchise_fee: "",
      royalty_percent: "",
      marketing_fee_percent: "",
      royalty_due_day: "",
      /* चरण ४ — witnesses */
      witness_1_name: "",
      witness_1_address: "",
      witness_2_name: "",
      witness_2_address: "",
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

  const set = (patch: Partial<BaForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── Import Company: fill the first party (company) and its
       authorized representative straight from the system records —
       the second party fields stay untouched and everything
       remains editable afterwards ─────────────────────────────── */
  const applyCompanyImport = useCallback((profile: {
    company: {
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; municipality: string | null; ward_no: number | null;
      street_address: string | null; district?: string | null;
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
      /* the first party representative defaults from the first
         director — never clobbering something already typed */
      first_party_rep_name: d.first_party_rep_name || dirs[0]?.full_name || "",
      first_party_rep_role: d.first_party_rep_role || dirs[0]?.position || "प्रबन्ध निर्देशक",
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
    /* चरण १ — the agreement type */
    if (!data.atype) list.push({ key: "atype", msg: p("पहिले आपूर्ति, वितरण वा फ्रेन्चाइज मध्ये एक प्रकार छान्नुहोस्", "Pick Supply, Distribution or Franchise first") });
    /* चरण २ — parties */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("प्रथम पक्ष (कम्पनी) को नाम आवश्यक छ", "The first party (company) name is required") });
    if (!data.registered_address.trim()) list.push({ key: "registered_address", msg: p("रजिस्टर्ड ठेगाना आवश्यक छ", "Registered address is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.first_party_rep_name.trim()) list.push({ key: "first_party_rep_name", msg: p("प्रथम पक्षको अधिकृत प्रतिनिधिको नाम आवश्यक छ", "The first party representative's name is required") });
    if (!data.second_party_name.trim()) list.push({ key: "second_party_name", msg: p("दोस्रो पक्षको नाम आवश्यक छ", "The second party's name is required") });
    if (!data.second_party_address.trim()) list.push({ key: "second_party_address", msg: p("दोस्रो पक्षको ठेगाना आवश्यक छ", "The second party's address is required") });
    if (!data.second_party_rep_name.trim()) list.push({ key: "second_party_rep_name", msg: p("दोस्रो पक्षको अधिकृत प्रतिनिधिको नाम आवश्यक छ", "The second party representative's name is required") });
    /* चरण ३ — terms (type-specific essentials) */
    if (!data.effective_from.trim()) list.push({ key: "effective_from", msg: p("लागू मिति (Effective From) आवश्यक छ", "Effective From date is required") });
    if (!data.effective_to.trim()) list.push({ key: "effective_to", msg: p("अन्त्य मिति (Effective To) आवश्यक छ", "Effective To date is required") });
    if (data.atype === "supply") {
      if (!data.supply_item_1.trim()) list.push({ key: "supply_item_1", msg: p("कम्तीमा एक वस्तु / सेवाको विवरण आवश्यक छ", "At least one goods/services line is required") });
      if (!data.supply_qty_1.trim()) list.push({ key: "supply_qty_1", msg: p("पहिलो वस्तुको परिमाण / एकाई आवश्यक छ", "The first item's quantity/unit is required") });
      if (!data.supply_rate_1.trim()) list.push({ key: "supply_rate_1", msg: p("पहिलो वस्तुको दररेट / मूल्य आवश्यक छ", "The first item's rate is required") });
      if (!data.delivery_days.trim()) list.push({ key: "delivery_days", msg: p("डेलिभरी अवधि (दिन) आवश्यक छ", "Delivery days are required") });
      if (!data.delivery_location.trim()) list.push({ key: "delivery_location", msg: p("डेलिभरी स्थान आवश्यक छ", "Delivery location is required") });
      if (!data.payment_days.trim()) list.push({ key: "payment_days", msg: p("भुक्तानी अवधि (दिन) आवश्यक छ", "Payment days are required") });
    }
    if (data.atype === "distribution") {
      if (!data.product_brand_name.trim()) list.push({ key: "product_brand_name", msg: p("वस्तु / ब्राण्डको नाम आवश्यक छ", "The product/brand name is required") });
      if (!data.distribution_territory.trim()) list.push({ key: "distribution_territory", msg: p("वितरण क्षेत्र (Territory) आवश्यक छ", "The distribution territory is required") });
      if (!data.exclusivity_type.trim()) list.push({ key: "exclusivity_type", msg: p("एकल अधिकारको प्रकार छान्नुहोस्", "Pick the exclusivity type") });
    }
    if (data.atype === "franchise") {
      if (!data.franchise_brand_name.trim()) list.push({ key: "franchise_brand_name", msg: p("फ्रेन्चाइज ब्राण्डको नाम आवश्यक छ", "The franchise brand name is required") });
      if (!data.franchise_outlet_location.trim()) list.push({ key: "franchise_outlet_location", msg: p("आउटलेटको स्थान आवश्यक छ", "The outlet location is required") });
      if (!data.initial_franchise_fee.trim()) list.push({ key: "initial_franchise_fee", msg: p("प्रारम्भिक फ्रेन्चाइज शुल्क आवश्यक छ", "The initial franchise fee is required") });
    }
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key === "atype") return 1;
    if (
      key.startsWith("second_party") ||
      key.startsWith("company_") || key === "registered_address" || key === "reg_number" ||
      key === "pan_number" || key === "contact_no" || key === "agreement_date" || key === "execution_place" ||
      key.startsWith("first_party")
    ) return 2;
    return 3;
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
    document.getElementById(`ba-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = stepIssues.find((i) => stepForKey(i.key) === step);
    if (hit) {
      setShowErrors(true);
      toast(hit.msg, "warn");
      if (hit.key !== "atype") reveal(hit.key);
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
        "agreement_date", "execution_place",
        "first_party_rep_name", "first_party_rep_role", "first_party_rep_citizenship",
        "second_party_name", "second_party_address", "second_party_reg_no", "second_party_pan_no",
        "second_party_rep_name", "second_party_rep_role", "second_party_rep_citizenship",
        "effective_from", "effective_to",
        "agreement_duration",
        "supply_item_1", "supply_qty_1", "supply_rate_1",
        "supply_item_2", "supply_qty_2", "supply_rate_2",
        "supply_item_3", "supply_qty_3", "supply_rate_3",
        "delivery_days", "delivery_location", "payment_days",
        "product_brand_name", "distribution_territory", "exclusivity_type",
        "minimum_sales_target", "distributor_margin", "payment_terms_dist", "security_deposit",
        "franchise_term", "franchise_brand_name", "franchise_outlet_location",
        "initial_franchise_fee", "royalty_percent", "marketing_fee_percent", "royalty_due_day",
        "witness_1_name", "witness_1_address", "witness_2_name", "witness_2_address",
      ];
      const payload: Record<string, unknown> = { atype: data.atype };
      for (const k of scalarKeys) payload[k] = data[k];

      const res = await fetch(apiUrl("/business-agreement/generate"), {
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
          openServicePaywall({ slug: "business-agreements", amount: j402.error.details.amount_npr ?? 0, title: "Business Agreements", titleNe: "व्यावसायिक सम्झौता" });
          return;
        }
        /* non-payment 402 (quota / subscribe) — the generic error
           handler below shows the server's message */
      }
      if (!res.ok) {
        let msg = p("कागजात बनाउन सकिएन — पुनः प्रयास गर्नुहोस्", "Could not generate the agreement — please try again");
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
      const name = m ? decodeURIComponent(m[1]) : "Business_Agreement.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("व्यवसायिक सम्झौता पत्र तयार भयो — डाउनलोड सुरु भयो", "Business Agreement ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: BaView = { v: { ...data } };
  const paperCount = data.atype ? 2 : 0;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];
  const typeCard = TYPE_CARDS.find((t) => t.id === data.atype);

  /* the preview pages — STRICTLY the chosen type's document */
  const previewPages: { label: string; el: React.ReactNode }[] = data.atype === "supply"
    ? [
        { label: p("आपूर्ति सम्झौता — पृष्ठ १ (तालिकासहित)", "Supply agreement — page 1 (with schedule)"), el: <SupplyPaper1 v={view} /> },
        { label: p("आपूर्ति सम्झौता — पृष्ठ २ (सर्त तथा हस्ताक्षर)", "Supply agreement — page 2 (terms & signs)"), el: <SupplyPaper2 v={view} /> },
      ]
    : data.atype === "distribution"
      ? [
          { label: p("वितरक सम्झौता — पृष्ठ १", "Distribution agreement — page 1"), el: <DistributionPaper1 v={view} /> },
          { label: p("वितरक सम्झौता — पृष्ठ २ (सर्त तथा हस्ताक्षर)", "Distribution agreement — page 2 (terms & signs)"), el: <DistributionPaper2 v={view} /> },
        ]
      : data.atype === "franchise"
        ? [
            { label: p("फ्रेन्चाइज सम्झौता — पृष्ठ १", "Franchise agreement — page 1"), el: <FranchisePaper1 v={view} /> },
            { label: p("फ्रेन्चाइज सम्झौता — पृष्ठ २ (सर्त तथा हस्ताक्षर)", "Franchise agreement — page 2 (terms & signs)"), el: <FranchisePaper2 v={view} /> },
          ]
        : [];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <BaCtx.Provider value={{ data, set, issueFor }}>
      <style>{`
@keyframes baStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.ba-step-anim{animation:baStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.ba-step-anim{animation:none}}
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
            {p("व्यवसायिक सम्झौता प्याक (आपूर्ति / वितरण / फ्रेन्चाइज)", "Business Agreement Pack (Supply / Distribution / Franchise)")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("दुवै पक्षको व्यावसायिक सम्झौता", "Two-party commercial agreement")}</Badge>
            <Badge tone="brand">{p("मुलुकी देवानी संहिता, २०७४", "Civil Code, 2074")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            {data.atype ? (
              <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            ) : null}
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("८ मिनेट", "8 min")}</span>
          </p>
        </div>
      </div>

      {/* the 4-step format process — stepper + प्रगति bar */}
      <div ref={stepperRef} className="scroll-mt-24">
        <Card className="p-4 sm:p-5">
          <StepperBar step={step} maxStep={maxStep} onGo={goTo} />
        </Card>
      </div>

      {/* step panel + live preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the current step ── */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <div key={step} className="ba-step-anim space-y-4">

            {/* ═══ चरण १ — सम्झौताको प्रकार छान्नुहोस् ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("सम्झौताको प्रकार छान्नुहोस् — आपूर्ति, वितरण वा फ्रेन्चाइज", "Pick a type — Supply, Distribution or Franchise")}
                  sub={p("छानेको प्रकारअनुसारको कागजात मात्र जोडिन्छ र बनाइन्छ — अर्को प्रकारको कागजात कहिल्यै आउँदैन ।", "ONLY the chosen type's document is linked and generated — the other types' documents never appear.")}>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {TYPE_CARDS.map((t) => {
                      const selected = data.atype === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => set({ atype: t.id })}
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
                              <Icon n={t.icon} className="h-5 w-5" />
                            </span>
                            {selected && (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full grad-fill text-white">
                                <Icon n="check" className="h-3.5 w-3.5" sw={2.6} />
                              </span>
                            )}
                          </span>
                          <p className="mt-3 font-display text-[15px] font-extrabold text-[var(--ink)]">{p(t.title.ne, t.title.en)}</p>
                          <p className="mt-0.5 text-[11.5px] text-[var(--ks-muted)]">{p(t.sub.ne, t.sub.en)}</p>
                          <p className="mt-2 rounded-lg bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] px-2 py-1.5 text-[10.5px] font-bold leading-snug text-[var(--brand-fg)]">
                            {p(t.doc.ne, t.doc.en)}
                          </p>
                          <ul className="mt-2.5 space-y-1.5">
                            {t.highlights.map((h, i) => (
                              <li key={h.ne} className="flex items-start gap-2 text-[11px] leading-snug text-[var(--ink-soft,var(--ink))]">
                                <span className={cn(
                                  "mt-[1px] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md text-[9.5px] font-bold",
                                  selected ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]"
                                )}>{devDigit(i + 1)}</span>
                                {p(h.ne, h.en)}
                              </li>
                            ))}
                          </ul>
                        </button>
                      );
                    })}
                  </div>
                  {showErrors && !data.atype && (
                    <p className="rounded-lg border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
                      {p("अघि बढ्न आपूर्ति, वितरण वा फ्रेन्चाइज मध्ये एक प्रकार छान्नुहोस् ।", "Pick Supply, Distribution or Franchise before continuing.")}
                    </p>
                  )}
                </Section>

                {typeCard && (
                  <Section icon="badge" title={p("छानिएको प्रकार", "Selected type")}
                    sub={p("अर्को चरणमा दुवै पक्षको विवरण भरिन्छ । कुनै बेला फर्केर प्रकार फेर्न सकिन्छ ।", "Next: both parties' details. You can come back and switch the type anytime.")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{p(typeCard.title.ne, typeCard.title.en)}</Badge>
                      <span className="text-[12px] font-semibold text-[var(--ink)]">
                        {p("यो सम्झौता पत्र मात्र जोडिनेछ", "This agreement letter will be linked")}
                      </span>
                    </div>
                  </Section>
                )}
              </>
            )}

            {/* ═══ चरण २ — प्रथम पक्ष, निष्पादन तथा दोस्रो पक्ष विवरण ═══ */}
            {step === 2 && (
              <>
                {/* Import Company — auto-fill from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनीबाट प्रथम पक्षको नाम, ठेगाना, दर्ता नं., PAN र प्रतिनिधि स्वतः भरिन्छ — दोस्रो पक्षका विवरण भने आफैं भर्नुहोस्; सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Auto-fills the first party (company) and its representative from your saved records — the second party fields stay yours to fill. Everything stays editable.")}>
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
                        {p("आयातले प्रथम पक्षका विवरण फेरबदल गर्छ; प्रतिनिधिको नाम भने खाली भएमा मात्र भर्छ ।",
                          "Import overwrites the first party fields; the representative only fills when empty.")}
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

                <Section icon="building" title={p("प्रथम पक्ष (कम्पनी) को विवरण", "First Party (Company) Details")}
                  sub={p("सम्झौता पत्रको लेटरहेड (डबल रेखा) र 'प्रथम पक्ष' खण्ड यहीँबाट छापिन्छ ।", "Feeds the double-rule letterhead and the 'first party' block.")}>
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
                  </div>
                </Section>

                <Section icon="timer" title={p("निष्पादन तथा प्रथम पक्षको प्रतिनिधि", "Execution & First Party Representative")}
                  sub={p("सम्झौता मिति र स्थान, र प्रथम पक्षको अधिकृत प्रतिनिधि यहीँबाट छापिन्छ ।", "Feeds the agreement date/place and the first party's authorized representative.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सम्झौता मिति", "Agreement date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="agreement_date" ph="२०८२ साल मंसिर ९ गते" />
                    </Field>
                    <Field label={p("निष्पादन स्थान", "Execution place")}>
                      <Txt k="execution_place" ph="काठमाडौं" />
                    </Field>
                    <Field label={p("प्रतिनिधिको नाम", "Representative name")} required>
                      <Txt k="first_party_rep_name" ph="राम बहादुर श्रेष्ठ" />
                    </Field>
                    <Field label={p("प्रतिनिधिको पद", "Representative role")}>
                      <Txt k="first_party_rep_role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
                    </Field>
                    <Field label={p("प्रतिनिधिको ना.प्र.नं.", "Representative citizenship no.")}>
                      <Txt k="first_party_rep_citizenship" ph="६३-०१-७५-०१२३४" />
                    </Field>
                  </div>
                </Section>

                <Section icon="handshake" title={p("दोस्रो पक्षको विवरण", "Second Party Details")}
                  sub={p("आपूर्तिमा 'क्रेता', वितरणमा 'आधिकारिक वितरक', फ्रेन्चाइजमा 'फ्रेन्चाइजी' — छानेको प्रकारअनुसार परिचय छापिन्छ ।", "Printed as Buyer (Supply), Authorized Distributor (Distribution) or Franchisee (Franchise) per the chosen type.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("दोस्रो पक्षको नाम", "Second party name")} required>
                      <Txt k="second_party_name" ph="अन्सु मार्ट प्रा. लि." />
                    </Field>
                    <Field label={p("ठेगाना", "Address")} required>
                      <Txt k="second_party_address" ph="भक्तपुर, मध्यपुर-७" />
                    </Field>
                    <Field label={p("दर्ता नं.", "Registration no.")}>
                      <Txt k="second_party_reg_no" ph="३१२२/०८०/०८१" />
                    </Field>
                    <Field label={p("PAN नं.", "PAN no.")}>
                      <Txt k="second_party_pan_no" ph="६१३४५६७८९" />
                    </Field>
                    <Field label={p("प्रतिनिधिको नाम", "Representative name")} required>
                      <Txt k="second_party_rep_name" ph="सीता शर्मा" />
                    </Field>
                    <Field label={p("प्रतिनिधिको पद", "Representative role")}>
                      <Txt k="second_party_rep_role" ph="प्रबन्ध निर्देशक" />
                    </Field>
                    <Field label={p("प्रतिनिधिको ना.प्र.नं.", "Representative citizenship no.")}>
                      <Txt k="second_party_rep_citizenship" ph="५८-०१-७८-०४५६७" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ३ — सम्झौताका सर्त तथा व्यावसायिक विवरण ═══ */}
            {step === 3 && (
              <>
                {/* common period */}
                <Section icon="timer" title={p("सम्झौता अवधि", "Agreement Period")}
                  sub={p("छानेको सम्झौता प्रकारको धारा २ मा छापिन्छ ।", "Prints in clause 2 of the chosen agreement type.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("लागू मिति (Effective From)", "Effective From")} required>
                      <Txt k="effective_from" ph="२०८२ साल मंसिर १ गते" />
                    </Field>
                    <Field label={p("अन्त्य मिति (Effective To)", "Effective To")} required>
                      <Txt k="effective_to" ph="२०८३ साल मंसिर १ गते" />
                    </Field>
                  </div>
                </Section>

                {/* Supply-only terms */}
                {data.atype === "supply" && (
                  <>
                    <Section icon="truck" title={p("आपूर्ति विवरण (Supply Details)", "Supply Details")}
                      sub={p("तालिका (क्र.सं. / विवरण / परिमाण / दररेट) धारा १ मा छापिन्छ — कम्तीमा पहिलो पंक्ति आवश्यक ।", "Feeds the clause-1 schedule table — the first row is required.")}>
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel)_60%,transparent)] p-3.5">
                          <p className="mb-2.5 font-display text-[12.5px] font-bold text-[var(--ink)]">
                            {`${p("वस्तु / सेवा", "Item")} ${devDigit(n)}`}
                          </p>
                          <div className="grid gap-3 sm:grid-cols-3">
                            <Field label={p("वस्तु / सेवाको विवरण", "Goods / service description")} required={n === 1}>
                              <Txt k={`supply_item_${n}` as ScalarKey} ph="स्टेशनरी सामग्री (कागज, कलम)" />
                            </Field>
                            <Field label={p("परिमाण / एकाई", "Quantity / unit")} required={n === 1}>
                              <Txt k={`supply_qty_${n}` as ScalarKey} ph="१,००० थान" />
                            </Field>
                            <Field label={p("दररेट / मूल्य (रू.)", "Rate / price (Rs.)")} required={n === 1}>
                              <Txt k={`supply_rate_${n}` as ScalarKey} ph="५०,०००" />
                            </Field>
                          </div>
                        </div>
                      ))}
                    </Section>
                    <Section icon="map-pin" title={p("डेलिभरी तथा भुक्तानी", "Delivery & Payment")}
                      sub={p("धारा ३ र ४ मा छापिन्छ (भ्याट बिल / TDS सर्तसहित) ।", "Feeds clauses 3 and 4 (VAT bill / TDS terms).")}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("डेलिभरी अवधि (दिन)", "Delivery days")} required>
                          <Txt k="delivery_days" ph="१५" />
                        </Field>
                        <Field label={p("डेलिभरी स्थान", "Delivery location")} required>
                          <Txt k="delivery_location" ph="क्रेताको गोदाम, भक्तपुर" />
                        </Field>
                        <Field label={p("भुक्तानी अवधि (दिन)", "Payment days")} required>
                          <Txt k="payment_days" ph="३०" />
                        </Field>
                        <Field label={p("सम्झौता अवधि (शब्दमा)", "Duration (in words)")}>
                          <Txt k="agreement_duration" ph="एक वर्ष" />
                        </Field>
                      </div>
                    </Section>
                  </>
                )}

                {/* Distribution-only terms */}
                {data.atype === "distribution" && (
                  <Section icon="store" title={p("वितरण विवरण (Distribution Details)", "Distribution Details")}
                    sub={p("कार्यक्षेत्र, एकल अधिकार, बिक्री लक्ष्य, मार्जिन र धरौटी — धारा १, ३ र ४ मा छापिन्छ ।", "Feeds the territory, exclusivity, sales target, margin and deposit clauses 1, 3 and 4.")}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={p("वस्तु / ब्राण्डको नाम", "Product / brand name")} required>
                        <Txt k="product_brand_name" ph="हिमालयन नुडल्स" />
                      </Field>
                      <Field label={p("वितरण क्षेत्र (Territory)", "Distribution territory")} required>
                        <Txt k="distribution_territory" ph="भक्तपुर जिल्ला" />
                      </Field>
                      <Field label={p("एकल अधिकारको प्रकार (Exclusivity)", "Exclusivity type")} required>
                        <Sel
                          k="exclusivity_type"
                          ph={p("छान्नुहोस्…", "Choose…")}
                          options={["एकल (Exclusive)", "अ-एकल (Non-exclusive)", "बहु-वितरक (Multi-distributor)"]}
                        />
                      </Field>
                      <Field label={p("सम्झौता अवधि (शब्दमा)", "Duration (in words)")}>
                        <Txt k="agreement_duration" ph="दुई वर्ष" />
                      </Field>
                      <Field label={p("न्यूनतम बिक्री लक्ष्य (रू.)", "Minimum sales target (Rs.)")}>
                        <Txt k="minimum_sales_target" ph="५,००,०००" />
                      </Field>
                      <Field label={p("वितरक मार्जिन / कमिशन", "Distributor margin / commission")}>
                        <Txt k="distributor_margin" ph="१०%" />
                      </Field>
                      <Field label={p("भुक्तानी सर्त", "Payment terms")}>
                        <Txt k="payment_terms_dist" ph="३० दिनभित्र" />
                      </Field>
                      <Field label={p("धरौटी रकम (रू.)", "Security deposit (Rs.)")}>
                        <Txt k="security_deposit" ph="२,००,०००" />
                      </Field>
                    </div>
                  </Section>
                )}

                {/* Franchise-only terms */}
                {data.atype === "franchise" && (
                  <Section icon="badge" title={p("फ्रेन्चाइज विवरण (Franchise Details)", "Franchise Details")}
                    sub={p("ब्राण्ड, आउटलेट, शुल्क, रोयल्टी र मार्केटिङ शुल्क — धारा १, २ र ३ मा छापिन्छ ।", "Feeds the brand, outlet, fee, royalty and marketing fee clauses 1, 2 and 3.")}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={p("फ्रेन्चाइज ब्राण्डको नाम", "Franchise brand name")} required>
                        <Txt k="franchise_brand_name" ph="नेपाल चाउमिन हाउस" />
                      </Field>
                      <Field label={p("आउटलेटको स्थान", "Outlet location")} required>
                        <Txt k="franchise_outlet_location" ph="ललितपुर, लगनखेल" />
                      </Field>
                      <Field label={p("फ्रेन्चाइज अवधि (शब्दमा)", "Franchise term (in words)")}>
                        <Txt k="franchise_term" ph="पाँच वर्ष" />
                      </Field>
                      <Field label={p("प्रारम्भिक फ्रेन्चाइज शुल्क (रू.)", "Initial franchise fee (Rs.)")} required>
                        <Txt k="initial_franchise_fee" ph="१०,००,०००" />
                      </Field>
                      <Field label={p("मासिक रोयल्टी (%)", "Monthly royalty (%)")}>
                        <Txt k="royalty_percent" ph="५%" />
                      </Field>
                      <Field label={p("मार्केटिङ शुल्क (%)", "Marketing fee (%)")}>
                        <Txt k="marketing_fee_percent" ph="२%" />
                      </Field>
                      <Field label={p("रोयल्टी बुझाउने गते", "Royalty due day")}
                        hint={p("प्रत्येक महिनाको गते ।", "The day of each month.")}>
                        <Txt k="royalty_due_day" ph="१०" />
                      </Field>
                    </div>
                  </Section>
                )}

                {/* fallback — type not picked yet */}
                {!data.atype && (
                  <Section icon="layers" title={p("पहिले प्रकार छान्नुहोस्", "Pick a type first")}
                    sub={p("चरण १ मा फर्केर आपूर्ति, वितरण वा फ्रेन्चाइज छान्नुहोस् ।", "Go back to step 1 and pick Supply, Distribution or Franchise.")}>
                    <Btn variant="outline" icon="chevron" className="[&>svg]:rotate-90" onClick={() => goTo(1)}>
                      {p("चरण १ मा फर्कनुहोस्", "Back to step 1")}
                    </Btn>
                  </Section>
                )}
              </>
            )}

            {/* ═══ चरण ४ — साक्षी तथा अन्तिम पुनरावलोकन ═══ */}
            {step === 4 && (
              <>
                <Section icon="users" title={p("साक्षी विवरण (Witness Details)", "Witness Details")}
                  sub={p("सम्झौताको अन्तिम साक्षी खण्डमा नाम र ठेगाना छापिन्छ — नाम खाली छोड्दा हस्ताक्षर गर्ने ठाउँ खाली नै रहन्छ ।", "Prints in the witness block at the end of the agreement — leave the name blank to keep the signature space empty.")}>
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
                        <p className="text-[11px] text-[var(--ks-muted)]">{p("जारी राख्नुअघि यी विवरणहरू पूरा गर्नुहोस् ।", "Complete these before generating the agreement.")}</p>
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
                      {p("सबै आवश्यक विवरण भरिएको छ — सम्झौता पत्र बनाउन तयार ।", "All required details are in — ready to generate the agreement.")}
                    </p>
                  </Card>
                )}

                {/* review groups */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ReviewGroup icon="layers" title={p("प्रकार तथा अवधि", "Type & period")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("छानेको प्रकार", "Selected type"), typeCard ? p(typeCard.title.ne, typeCard.title.en) : "………"],
                      [p("जोडिने कागजात", "Linked document"), typeCard ? p(typeCard.doc.ne, typeCard.doc.en) : "………"],
                      [p("लागू मिति", "Effective from"), data.effective_from],
                      [p("अन्त्य मिति", "Effective to"), data.effective_to],
                      ...(data.atype === "supply"
                        ? ([[p("सम्झौता अवधि", "Duration"), data.agreement_duration]] as [string, string][])
                        : data.atype === "distribution"
                          ? ([[p("सम्झौता अवधि", "Duration"), data.agreement_duration]] as [string, string][])
                          : ([[p("फ्रेन्चाइज अवधि", "Franchise term"), data.franchise_term]] as [string, string][])),
                    ]} />
                  <ReviewGroup icon="handshake" title={p("प्रथम पक्ष", "First party")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), `${data.company_name} · ${data.reg_number}`],
                      [p("ठेगाना", "Address"), data.registered_address],
                      [p("PAN / सम्पर्क", "PAN / contact"), `${data.pan_number || "………"} · ${data.contact_no || "………"}`],
                      [p("प्रतिनिधि", "Representative"), `${data.first_party_rep_name} · ${data.first_party_rep_role}`],
                      [p("ना.प्र.नं.", "Citizenship no."), data.first_party_rep_citizenship],
                      [p("सम्झौता मिति / स्थान", "Agreement date / place"), `${data.agreement_date} · ${data.execution_place || "………"}`],
                    ]} />
                  <ReviewGroup icon="building" title={p("दोस्रो पक्ष", "Second party")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("नाम", "Name"), data.second_party_name],
                      [p("ठेगाना", "Address"), data.second_party_address],
                      [p("दर्ता / PAN", "Reg / PAN"), `${data.second_party_reg_no || "………"} · ${data.second_party_pan_no || "………"}`],
                      [p("प्रतिनिधि", "Representative"), `${data.second_party_rep_name} · ${data.second_party_rep_role}`],
                      [p("ना.प्र.नं.", "Citizenship no."), data.second_party_rep_citizenship],
                    ]} />

                  {/* type-specific review group */}
                  {data.atype === "supply" && (
                    <ReviewGroup icon="truck" title={p("आपूर्ति विवरण", "Supply details")} stepNo={3} onGo={goTo}
                      rows={[
                        ...([1, 2, 3] as const).map((n): [string, string] => [
                          `${p("वस्तु", "Item")} ${devDigit(n)}`,
                          `${data[`supply_item_${n}` as ScalarKey] || "………"} — ${data[`supply_qty_${n}` as ScalarKey] || "………"} · रू. ${data[`supply_rate_${n}` as ScalarKey] || "………"}`,
                        ]),
                        [p("डेलिभरी", "Delivery"), `${data.delivery_days || "………"} ${p("दिनभित्र", "days ·")} ${data.delivery_location || "………"}`],
                        [p("भुक्तानी", "Payment"), `${data.payment_days || "………"} ${p("दिनभित्र (TDS सहित)", "days (with TDS)")}`],
                      ]} />
                  )}
                  {data.atype === "distribution" && (
                    <ReviewGroup icon="store" title={p("वितरण विवरण", "Distribution details")} stepNo={3} onGo={goTo}
                      rows={[
                        [p("ब्राण्ड", "Brand"), data.product_brand_name],
                        [p("क्षेत्र", "Territory"), data.distribution_territory],
                        [p("एकल अधिकार", "Exclusivity"), data.exclusivity_type],
                        [p("न्यूनतम लक्ष्य", "Min. target"), `रू. ${data.minimum_sales_target || "………"}`],
                        [p("मार्जिन / भुक्तानी", "Margin / payment"), `${data.distributor_margin || "………"} · ${data.payment_terms_dist || "………"}`],
                        [p("धरौटी", "Deposit"), `रू. ${data.security_deposit || "………"}`],
                      ]} />
                  )}
                  {data.atype === "franchise" && (
                    <ReviewGroup icon="badge" title={p("फ्रेन्चाइज विवरण", "Franchise details")} stepNo={3} onGo={goTo}
                      rows={[
                        [p("ब्राण्ड", "Brand"), data.franchise_brand_name],
                        [p("आउटलेट स्थान", "Outlet location"), data.franchise_outlet_location],
                        [p("प्रारम्भिक शुल्क", "Initial fee"), `रू. ${data.initial_franchise_fee || "………"}`],
                        [p("रोयल्टी / मार्केटिङ", "Royalty / marketing"), `${data.royalty_percent || "………"} / ${data.marketing_fee_percent || "………"}`],
                        [p("बुझाउने गते", "Due day"), `${data.royalty_due_day || "………"} ${p("गते", "of each month")}`],
                      ]} />
                  )}

                  <ReviewGroup icon="users" title={p("साक्षीहरु", "Witnesses")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("साक्षी १", "Witness 1"), `${data.witness_1_name || "………"} · ${data.witness_1_address || "………"}`],
                      [p("साक्षी २", "Witness 2"), `${data.witness_2_name || "………"} · ${data.witness_2_address || "……"}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {data.atype
                        ? p(`सबै भयो? अब ${typeCard ? p(typeCard.title.ne, typeCard.title.en) : ""} पत्र बनाउनुहोस् ।`,
                            `All set? Generate your ${typeCard ? typeCard.title.en : "agreement"} letter.`)
                        : p("पहिले प्रकार छान्नुहोस् ।", "Pick a type first.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("लेटरहेड (डबल रेखा) + केन्द्रित शीर्षक + छानेको प्रकारका धारा तालिकासहित + दुवै पक्ष र साक्षीको हस्ताक्षर खण्ड — Kalimati फन्टमा एउटै .docx मा ।",
                        "Letterhead (double rule) + centered heading + the chosen type's clauses and tables + dual party & witness signature blocks — one .docx in Kalimati font.")}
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
              {data.atype
                ? <Badge tone="muted">{`A4 · Kalimati ×${devDigit(paperCount)}`}</Badge>
                : <Badge tone="muted">{p("प्रकार छान्दा पृष्ठहरु देखिन्छन्", "Pages appear once a type is picked")}</Badge>}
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
              {data.atype ? (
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
                    {p("प्रकार छान्नुहोस् — आपूर्ति, वितरण वा फ्रेन्चाइज", "Pick a type — Supply, Distribution or Franchise")}
                  </p>
                  <p className="max-w-[380px] text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                    {p("छानेको प्रकारको मात्र सम्झौता पत्र यहाँ लाइभ पूर्वावलोकनमा देखिन्छ र तही कागजात मात्र .docx मा बनाइन्छ ।",
                      "Only the chosen type's agreement appears in this live preview — and only that document is generated into the .docx.")}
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
                      {p("व्यवसायिक सम्झौता पत्र तयार भयो", "Business Agreement ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </BaCtx.Provider>
  );
}
