"use client";
/* ═══════════════════════════════════════════════════════════════
   House Rent Agreement (घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र) —
   dedicated visitor-driven auto-generator for the official house
   rent pack, built as a 6-step wizard format process (स्टेपर +
   प्रगति पट्टी):

     चरण १ — सम्झौता र अवधि   (agreement dates & lease term + the
                                three-document pack overview)
     चरण २ — घरधनी विवरण     (landlord / lessor details)
     चरण ३ — बहालमा लिने पक्ष (tenant / lessee details)
     चरण ४ — सम्पत्ति र शर्त  (rented property + rent, deposit,
                                payment & notice terms)
     चरण ५ — साक्षी र हिसाब  (witnesses + monthly receipt &
                                lease-termination settlement)
     चरण ६ — समीक्षा र नियन्त्रण (review groups, pending-issue
                                control + generate the .docx)

   The generated pack itself stays the official three-document set:

     पृष्ठ १ — घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (मुलुकी देवानी
                संहिता, २०७४): landlord / tenant / property /
                financial tables, शर्त तथा बन्देज क)–ङ), party
                signature blocks and the two witness blocks
     पृष्ठ २ — घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन
                पत्र (वडा / नगरपालिका कार्यालय): विषय, महोदय body,
                संलग्न कागजात १–४ and both party signatures
     पृष्ठ ३ — घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली
                गर्ने सहमति पत्र: भाग (क) monthly rent receipt +
                भाग (ख) termination, deposit settlement & handover

   • Live A4 preview mirrors the Kalimati .docx page for page
   • POST /api/v1/rent-agreement/generate → downloadable .docx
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
interface RaForm {
  /* agreement dates & term */
  agreement_date: string;
  lease_start_date: string;
  lease_end_date: string;
  lease_duration: string;
  /* landlord / lessor (घरधनी / बहालमा दिने पक्ष) */
  landlord_name: string;
  landlord_address: string;
  landlord_cit_no: string;
  landlord_cit_district: string;
  landlord_phone: string;
  landlord_email: string;
  /* tenant / lessee (बहालमा लिने व्यक्ति / संस्था) */
  tenant_name: string;
  tenant_rep_name: string;
  tenant_rep_role: string;
  tenant_address: string;
  tenant_reg_pan: string;
  tenant_cit_no: string;
  tenant_phone: string;
  /* rented property (बहालमा दिइएको सम्पत्ति) */
  property_address: string;
  property_ward: string;
  property_municipality: string;
  kitta_no: string;
  rented_portion_desc: string;
  rent_purpose: string;
  /* rent, deposit, payment & notice terms */
  monthly_rent: string;
  monthly_rent_words: string;
  rent_tax_arrangement: string;
  utility_arrangement: string;
  security_deposit: string;
  deposit_terms: string;
  payment_due_day: string;
  payment_method: string;
  notice_days: string;
  /* witnesses (साक्षीहरू) */
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* receipt & handover / settlement */
  receipt_date: string;
  rent_month_year: string;
  handover_date: string;
  deducted_amount: string;
  refunded_amount: string;
}

/* ═══════════════════════════════════════════════════════════════
   The 6-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "सम्झौता र अवधि", en: "Agreement & Term", icon: "file-stack" },
  { ne: "घरधनी विवरण", en: "Landlord Details", icon: "house" },
  { ne: "बहालमा लिने पक्ष", en: "Tenant Details", icon: "user-check" },
  { ne: "सम्पत्ति र शर्त", en: "Property & Terms", icon: "map-pin" },
  { ne: "साक्षी र हिसाब", en: "Witnesses & Settlement", icon: "users" },
  { ne: "समीक्षा र नियन्त्रण", en: "Review & Control", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* per-step required keys — "Next" validates only the current step;
   the final generate validates everything */
const STEP_REQUIRED: (keyof RaForm)[][] = [
  ["agreement_date", "lease_start_date", "lease_end_date", "lease_duration"],
  ["landlord_name", "landlord_address", "landlord_phone"],
  ["tenant_name", "tenant_address", "tenant_phone"],
  ["property_address", "property_municipality", "rented_portion_desc", "monthly_rent", "rent_purpose"],
  [],
  [],
];
const stepForKey = (key: keyof RaForm): number =>
  STEP_REQUIRED.findIndex((keys) => keys.includes(key)) + 1;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Section / Paper, the three preview papers, the StepperBar
   and the review widgets all live at module scope (one stable
   identity for the whole session); the inputs read the live form
   binding through RaCtx and the preview papers read an RaView
   snapshot, so keystrokes only re-render — they never remount, and
   the caret never jumps or vanishes. Step switches swap whole step
   panels (never the inputs mid-keystroke), so the fix holds
   through the wizard. */
const RaCtx = createContext<{
  data: RaForm;
  set: (patch: Partial<RaForm>) => void;
  issueFor: (key: keyof RaForm) => string | undefined;
} | null>(null);

/* ── bound input (module scope ⇒ no remount, caret survives) ─── */
function Txt({ k, ph, className }: { k: keyof RaForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(RaCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`hra-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<RaForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => v.trim() || "………";
const rawOr = (v: string) => v.trim();
const SIGN_DOTS = "..............................................";

/* snapshot the three stable preview papers read */
interface RaView {
  data: RaForm;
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

/* ── centered heading (bold + underlined) + sub-line ─────────── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 13 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── preview १ — घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र ─────────── */
function AgreementPaper({ v }: { v: RaView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (House Rent Agreement)"
        sub="(मुलुकी देवानी संहिता, २०७४ तथा प्रचलित नेपाल कानून बमोजिम तयार गरिएको बहाल सम्झौता)"
      />
      <p className="mt-2 text-center font-bold" style={{ fontSize: 10.5 }}>
        {`सम्झौता मितिः ${orDots(d.agreement_date)}  |  अवधिः ${orDots(d.lease_start_date)} देखि ${orDots(d.lease_end_date)} सम्म (${orDots(d.lease_duration)})`}
      </p>

      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>१. घरधनी / बहालमा दिने पक्षको विवरण (Landlord / Lessor):</p>
      <LvTable rows={[
        ["घरधनीको पूरा नाम", orDots(d.landlord_name)],
        ["स्थायी / अस्थायी ठेगाना", orDots(d.landlord_address)],
        ["नागरिकता नं. तथा जारी जिल्ला", `${orDots(d.landlord_cit_no)} (${orDots(d.landlord_cit_district)})`],
        ["सम्पर्क नं. तथा इमेल", `${orDots(d.landlord_phone)}  |  ${orDots(d.landlord_email)}`],
      ]} />

      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>२. बहालमा लिने व्यक्ति / संस्थाको विवरण (Tenant / Lessee):</p>
      <LvTable rows={[
        ["बहालमा लिनेको नाम / संस्था", orDots(d.tenant_name)],
        ["प्रतिनिधि / संचालकको नाम (संस्था भए)", `${orDots(d.tenant_rep_name)} (${orDots(d.tenant_rep_role)})`],
        ["ठेगाना / दर्ता / PAN नं.", `${orDots(d.tenant_address)}  |  दर्ता/PAN: ${orDots(d.tenant_reg_pan)}`],
        ["नागरिकता नं. तथा सम्पर्क नं.", `${orDots(d.tenant_cit_no)}  |  सम्पर्कः ${orDots(d.tenant_phone)}`],
      ]} />

      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>३. बहालमा दिइएको घर / कोठा / फ्ल्याटको विवरण:</p>
      <LvTable rows={[
        ["बहाल सम्पत्ति रहेको ठेगाना", `${orDots(d.property_address)} (वडा नं. ${orDots(d.property_ward)}, ${orDots(d.property_municipality)})`],
        ["कित्ता नं. तथा क्षेत्रफल", `कि.नं. ${orDots(d.kitta_no)}  |  विवरण/कोठा संख्याः ${orDots(d.rented_portion_desc)}`],
        ["प्रयोग गर्ने प्रयोजन (Purpose)", orDots(d.rent_purpose)],
      ]} />

      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>४. मासिक बहाल रकम, धरौटी तथा भुक्तानी विवरण:</p>
      <LvTable rows={[
        ["मासिक बहाल रकम (Monthly Rent)", `रू. ${orDots(d.monthly_rent)}।– (${orDots(d.monthly_rent_words)})`],
        ["बहाल कर / सेवा शुल्क व्यवस्था", `${orDots(d.rent_tax_arrangement)}  |  पानी/बिजुली/फोहोरः ${orDots(d.utility_arrangement)}`],
        ["अग्रिम / धरौटी रकम (Security Deposit)", `रू. ${orDots(d.security_deposit)}।– (समायोजन/फिर्ताः ${orDots(d.deposit_terms)})`],
        ["बहाल बुझाउने समय तथा माध्यम", `प्रत्येक महिनाको ${orDots(d.payment_due_day)} गते भित्र  |  माध्यमः ${orDots(d.payment_method)}`],
      ]} />

      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>५. सम्झौताका मुख्य शर्त तथा बन्देजहरुः</p>
      <div className="mt-1 space-y-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p>{`क) बहालमा लिने पक्षले बहालमा लिएको घर/कोठा/फ्ल्याट ${orDots(d.rent_purpose)} प्रयोजनका लागि मात्र प्रयोग गर्नेछ र घरधनीको लिखित सहमति बिना उप–बहाल (Sub-let) मा दिन वा प्रयोजन परिवर्तन गर्न पाउने छैन ।`}</p>
        <p>{`ख) प्रत्येक महिनाको ${orDots(d.payment_due_day)} गते भित्र मासिक बहाल रकम बुझाउनुपर्नेछ । तोकिएको म्याद नाघेमा आपसी समझदारी वा प्रचलित कानून बमोजिम हुनेछ ।`}</p>
        <p>ग) बहालमा लिने पक्षले बहालमा लिएको संरचना, भित्ता, झ्याल–ढोका, सेनिटरी तथा विद्युतीय सामग्रीको सामान्य हेरचाह र सरसफाइ गर्नुपर्नेछ; असामान्य क्षति पुर्‍याएमा मर्मत वा क्षतिपूर्ति व्यहोर्नुपर्नेछ ।</p>
        <p>{`घ) सम्झौता अवधि समाप्त हुनुभन्दा कम्तीमा ${orDots(d.notice_days)} दिन अगावै लिखित पूर्व सूचना दिई सम्झौता नवीकरण वा खाली गर्न सकिनेछ । सम्झौता समाप्त भई घर/कोठा खाली बुझाउँदा धरौटी रकमबाट बक्यौता बहाल, बिजुली/पानी/फोहोर वा क्षति बापतको रकम कट्टा गरी बाँकी धरौटी रकम फिर्ता गरिनेछ ।`}</p>
        <p>ङ) यस सम्झौतामा उल्लेख नभएका कुराहरु मुलुकी देवानी संहिता, २०७४ तथा प्रचलित नेपाल कानून बमोजिम हुनेछ । सम्झौता सम्बन्धी कुनै विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ; समाधान नभए प्रचलित कानून बमोजिम हुनेछ ।</p>
      </div>

      <SignPair
        left={{
          head: "बहालमा लिनेको दस्तखतः",
          lines: [`नामः ${orDots(d.tenant_name)}`, `प्रतिनिधिः ${orDots(d.tenant_rep_name)}`, `मितिः ${orDots(d.agreement_date)}`],
        }}
        right={{
          head: "घरधनी / बहालमा दिनेको दस्तखतः",
          lines: [`नामः ${orDots(d.landlord_name)}`, `ना.प्र.नं.ः ${orDots(d.landlord_cit_no)}`, `मितिः ${orDots(d.agreement_date)}`],
        }}
      />

      <div className="mt-6 grid grid-cols-2 gap-6 font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
        <div>
          <p>साक्षी नं. १ः</p>
          <p className="mt-1">{`नामः ${orDots(d.witness_1_name)}`}</p>
          <p>{`ठेगानाः ${orDots(d.witness_1_address)}`}</p>
          <p className="mt-1">{`दस्तखतः ${".............................."}`}</p>
        </div>
        <div>
          <p>साक्षी नं. २ः</p>
          <p className="mt-1">{`नामः ${orDots(d.witness_2_name)}`}</p>
          <p>{`ठेगानाः ${orDots(d.witness_2_address)}`}</p>
          <p className="mt-1">{`दस्तखतः ${".............................."}`}</p>
        </div>
      </div>
    </div>
  );
}

/* ── preview २ — वडा दर्ता तथा बहाल कर सिफारिस निवेदन ─────────── */
function WardLetterPaper({ v }: { v: RaView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र"
        sub="(स्थानीय सरकार सञ्चालन ऐन, २०७४ बमोजिम वडा / नगरपालिका कार्यालयमा पेश गरिने निवेदन)"
      />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 10.5 }}>{`मितिः ${orDots(d.agreement_date)}`}</p>
      <div className="mt-1.5" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        <p className="font-bold">श्रीमान् वडा अध्यक्षज्यू / प्रमुख प्रशासकीय अधिकृतज्यू,</p>
        <p className="font-bold">{`${orDots(d.property_municipality)} – ${orDots(d.property_ward)} नं. वडा कार्यालय,`}</p>
        <p className="font-bold">{`${orDots(d.property_address)} ।`}</p>
      </div>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 10.5 }}>
        विषयः घर बहाल सम्झौता दर्ता तथा बहाल सम्बन्धी सिफारिस / प्रमाणित गरी पाउँ भन्ने बारे ।
      </p>
      <p className="mt-2" style={{ fontSize: 10.5 }}>महोदय,</p>
      <p className="mt-1 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उपर्युक्त सम्बन्धमा ${orDots(d.property_municipality)} वडा नं. ${orDots(d.property_ward)} (कि.नं. ${orDots(d.kitta_no)}, ठेगानाः ${orDots(d.property_address)}) मा रहेको घर/कोठा/फ्ल्याट (${orDots(d.rented_portion_desc)}) मिति ${orDots(d.lease_start_date)} देखि लागू हुने गरी मासिक रू. ${orDots(d.monthly_rent)}।– बहाल कायम रहने गरी घरधनी श्री ${orDots(d.landlord_name)} र बहालमा लिने ${orDots(d.tenant_name)} बीच मिति ${orDots(d.agreement_date)} मा लिखित घर बहाल सम्झौता सम्पन्न भएको व्यहोरा अनुरोध छ ।`}
      </p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`उक्त बहाल सम्झौता कार्यालयको अभिलेखमा दर्ता गरी ${orDots(d.rent_purpose)} प्रयोजनका लागि आवश्यक घर बहाल सम्झौता प्रमाणित / बहाल कर सम्बन्धी सिफारिस उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछौं ।`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संलग्न कागजातहरुः</p>
      <div className="mt-1 space-y-[2px]" style={{ fontSize: 10.5, lineHeight: 1.5 }}>
        <p>१. घरधनी र बहालमा लिने पक्ष बीच सम्पन्न घर बहाल सम्झौता पत्रको प्रतिलिपि – १ थान ।</p>
        <p>२. घरधनीको नेपाली नागरिकताको प्रमाणपत्र तथा जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा) को प्रतिलिपि – १/१ थान ।</p>
        <p>३. बहालमा लिने व्यक्तिको नागरिकता वा संस्थाको दर्ता प्रमाणपत्र / PAN प्रमाणपत्रको प्रतिलिपि – १ थान ।</p>
        <p>४. चालु आ.व. को मालपोत / सम्पत्ति कर तिरेको रसिदको प्रतिलिपि – १ थान ।</p>
      </div>
      <SignPair
        left={{
          head: "घरधनीको दस्तखतः",
          lines: [`नामः ${orDots(d.landlord_name)}`, `सम्पर्क नं.ः ${orDots(d.landlord_phone)}`],
        }}
        right={{
          head: "बहालमा लिनेको दस्तखतः",
          lines: [`नामः ${orDots(d.tenant_name)}`, `सम्पर्क नं.ः ${orDots(d.tenant_phone)}`],
        }}
      />
    </div>
  );
}

/* ── preview ३ — भरपाई, समाप्ति तथा खाली गर्ने सहमति पत्र ─────── */
function SettlementPaper({ v }: { v: RaView }) {
  const d = v.data;
  return (
    <div>
      <CenteredHeading
        main="घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने सहमति पत्र"
        sub="(मासिक बहाल भरपाई, धरौटी हिसाब मिलान तथा सम्झौता अन्त्य/नवीकरण प्रयोजनको लागि)"
      />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 10.5 }}>{`मितिः ${orDots(d.receipt_date)}`}</p>

      <p className="mt-2 font-bold underline" style={{ fontSize: 10.5 }}>भाग (क): मासिक घर बहाल बुझाई बुझेको भरपाई (Monthly Rent Receipt)</p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`श्री ${orDots(d.property_address)} स्थित घर/कोठा/फ्ल्याट (${orDots(d.rented_portion_desc)}) को मिति ${orDots(d.agreement_date)} को घर बहाल सम्झौता बमोजिम ${orDots(d.rent_month_year)} महिनाको मासिक बहाल रकम रू. ${orDots(d.monthly_rent)}।– (अक्षरेपी रू. ${orDots(d.monthly_rent_words)}) बहालमा लिने ${orDots(d.tenant_name)} बाट माध्यम (${orDots(d.payment_method)}) मार्फत आज मिति ${orDots(d.receipt_date)} मा घरधनी श्री ${orDots(d.landlord_name)} ले पूर्ण रुपमा बुझिलिएको भरपाई सहीछाप गरी दिएँ ।`}
      </p>
      <SignPair
        left={{
          head: "बहाल बुझाउनेको दस्तखतः",
          lines: [`नामः ${orDots(d.tenant_name)}`],
        }}
        right={{
          head: "बहाल बुझिलिने घरधनीको दस्तखतः",
          lines: [`नामः ${orDots(d.landlord_name)}`],
        }}
      />

      <p className="mt-5 font-bold underline" style={{ fontSize: 10.5 }}>भाग (ख): बहाल सम्झौता समाप्ति, धरौटी मिलान तथा खाली बुझाएको सहमति पत्र</p>
      <p className="mt-1.5 text-justify" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
        {`हामी घरधनी श्री ${orDots(d.landlord_name)} र बहालमा लिने ${orDots(d.tenant_name)} बीच मिति ${orDots(d.agreement_date)} मा सम्पन्न घर बहाल सम्झौता बमोजिम बहालमा लिइएको ${orDots(d.property_address)} स्थित ${orDots(d.rented_portion_desc)} आज मिति ${orDots(d.handover_date)} का दिन खाली गरी/बुझाइएको छ । यस अवधि सम्मको बहाल तथा उपयोग शुल्क हिसाब मिलान गर्दा धरौटी रकम रू. ${orDots(d.security_deposit)}।– मध्ये कट्टा भएको रकम रू. ${orDots(d.deducted_amount)}।– र फिर्ता भएको धरौटी रकम रू. ${orDots(d.refunded_amount)}।– बुझिलिएको / हिसाब चुक्ता भएको व्यहोरा दुवै पक्ष मञ्जुर गरी सहीछाप गर्दछौं ।`}
      </p>
      <SignPair
        left={{
          head: "खाली बुझाउने / धरौटी बुझ्नेको दस्तखतः",
          lines: [`नामः ${orDots(d.tenant_name)}`, `मितिः ${orDots(d.handover_date)}`],
        }}
        right={{
          head: "खाली बुझिलिने घरधनीको दस्तखतः",
          lines: [`नामः ${orDots(d.landlord_name)}`, `मितिः ${orDots(d.handover_date)}`],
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
export default function HouseRentAgreement({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast , openServicePaywall} = useApp();

  const [data, setData] = useState<RaForm>(() => ({
    agreement_date: formatBsFull(todayBs()),
    lease_start_date: formatBsFull(todayBs()),
    lease_end_date: "",
    lease_duration: "१ वर्ष",
    landlord_name: "",
    landlord_address: "",
    landlord_cit_no: "",
    landlord_cit_district: "",
    landlord_phone: "",
    landlord_email: "",
    tenant_name: "",
    tenant_rep_name: "",
    tenant_rep_role: "प्रतिनिधि / संचालक",
    tenant_address: "",
    tenant_reg_pan: "",
    tenant_cit_no: "",
    tenant_phone: "",
    property_address: "",
    property_ward: "",
    property_municipality: "",
    kitta_no: "",
    rented_portion_desc: "",
    rent_purpose: "बसोबास",
    monthly_rent: "",
    monthly_rent_words: "",
    rent_tax_arrangement: "बहाल कर बहालमा लिने पक्षले बुझाउने",
    utility_arrangement: "बहालमा लिने पक्षले आफ्नै खातामा तिर्ने",
    security_deposit: "",
    deposit_terms: "सम्झौता समाप्तिपछि बक्यौता कट्टा गरी फिर्ता",
    payment_due_day: "५",
    payment_method: "नगद / बैंक स्थानान्तरण",
    notice_days: "३०",
    witness_1_name: "",
    witness_1_address: "",
    witness_2_name: "",
    witness_2_address: "",
    receipt_date: formatBsFull(todayBs()),
    rent_month_year: "",
    handover_date: formatBsFull(todayBs()),
    deducted_amount: "",
    refunded_amount: "",
  }));

  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  /* ── wizard state (the format process) ────────────────────── */
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const stepperRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<RaForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof RaForm; msg: string }[] = [];
    if (!data.agreement_date.trim()) list.push({ key: "agreement_date", msg: p("सम्झौता मिति आवश्यक छ", "Agreement date is required") });
    if (!data.lease_start_date.trim()) list.push({ key: "lease_start_date", msg: p("बहाल सुरु मिति आवश्यक छ", "Lease start date is required") });
    if (!data.lease_end_date.trim()) list.push({ key: "lease_end_date", msg: p("बहाल अन्त्य मिति आवश्यक छ", "Lease end date is required") });
    if (!data.lease_duration.trim()) list.push({ key: "lease_duration", msg: p("बहाल अवधि आवश्यक छ", "Lease duration is required") });
    if (!data.landlord_name.trim()) list.push({ key: "landlord_name", msg: p("घरधनीको नाम आवश्यक छ", "Landlord name is required") });
    if (!data.landlord_address.trim()) list.push({ key: "landlord_address", msg: p("घरधनीको ठेगाना आवश्यक छ", "Landlord address is required") });
    if (!data.landlord_phone.trim()) list.push({ key: "landlord_phone", msg: p("घरधनीको सम्पर्क नं. आवश्यक छ", "Landlord phone is required") });
    if (!data.tenant_name.trim()) list.push({ key: "tenant_name", msg: p("बहालमा लिनेको नाम आवश्यक छ", "Tenant name is required") });
    if (!data.tenant_address.trim()) list.push({ key: "tenant_address", msg: p("बहालमा लिनेको ठेगाना आवश्यक छ", "Tenant address is required") });
    if (!data.tenant_phone.trim()) list.push({ key: "tenant_phone", msg: p("बहालमा लिनेको सम्पर्क नं. आवश्यक छ", "Tenant phone is required") });
    if (!data.property_address.trim()) list.push({ key: "property_address", msg: p("सम्पत्तिको ठेगाना आवश्यक छ", "Property address is required") });
    if (!data.property_municipality.trim()) list.push({ key: "property_municipality", msg: p("नगरपालिका / गाउँपालिकाको नाम आवश्यक छ", "Municipality is required") });
    if (!data.rented_portion_desc.trim()) list.push({ key: "rented_portion_desc", msg: p("बहालमा दिइएको भाग / कोठाको विवरण आवश्यक छ", "Rented portion description is required") });
    if (!data.monthly_rent.trim()) list.push({ key: "monthly_rent", msg: p("मासिक बहाल रकम आवश्यक छ", "Monthly rent is required") });
    if (!data.rent_purpose.trim()) list.push({ key: "rent_purpose", msg: p("बहाल प्रयोजन आवश्यक छ", "Rent purpose is required") });
    return list;
  }, [data, p]);

  const issueFor = (key: keyof RaForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── wizard navigation ────────────────────────────────────── */
  const goTo = (n: number) => {
    const clamped = Math.max(1, Math.min(STEP_COUNT, n));
    setStep(clamped);
    setMaxStep((m) => Math.max(m, clamped));
    /* bring the stepper + fresh step panel into view (Navbar-safe) */
    stepperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const back = () => goTo(step - 1);

  const reveal = (key: keyof RaForm) => {
    document.getElementById(`hra-${String(key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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
      const res = await fetch(apiUrl("/rent-agreement/generate"), {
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
          openServicePaywall({ slug: "rent-agreement", amount: j402.error.details.amount_npr ?? 0, title: "House Rent Agreement", titleNe: "घर भाडा सम्झौता" });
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
      const name = m ? decodeURIComponent(m[1]) : "House_Rent_Agreement_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("३ कागजातको प्याक तयार भयो — डाउनलोड सुरु भयो", "3-document pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: RaView = { data };
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the three documents this service prints (step १ overview + review) */
  const packDocs: [string, string][] = [
    [p("पृष्ठ १", "Page 1"), p("घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र", "House / room / flat rent agreement")],
    [p("पृष्ठ २", "Page 2"), p("घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र", "Ward registration & rent tax recommendation application")],
    [p("पृष्ठ ३", "Page 3"), p("घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने सहमति पत्र", "Rent receipt & lease termination / settlement consent")],
  ];

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps. Step switches swap whole
     step panels (never the focused input mid-keystroke). */
  return (
    <RaCtx.Provider value={{ data, set, issueFor }}>
      <style>{`
@keyframes hraStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.hra-step-anim{animation:hraStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.hra-step-anim{animation:none}}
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
            {p("घर / कोठा / फ्ल्याट बहाल सम्झौता प्याक", "House Rent Agreement Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("बहाल सम्झौता प्याक", "Rent agreement pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{p("३ पृष्ठको प्याक", "3-page pack")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("६ मिनेट", "6 min")}</span>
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
          <div key={step} className="hra-step-anim space-y-4">

            {/* ═══ चरण १ — सम्झौता र अवधि ═══ */}
            {step === 1 && (
              <Section icon="file-stack" title={p("सम्झौता र अवधि", "Agreement & Term")}
                sub={p("यो सेवाबाट के बन्छ — सम्झौताका मिति र अवधिसँगै ।", "What this service produces — with the agreement dates and term.")}>
                <div className="grid gap-2 sm:grid-cols-3">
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
                  <Icon n="landmark" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                  {p("पेश गर्ने कार्यालयः स्थानीय वडा / नगरपालिका कार्यालय (दर्ता तथा बहाल कर सिफारिस)", "Filed at: local ward / municipality office (registration & rent tax recommendation)")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("सम्झौता मिति", "Agreement date")} required
                    hint={p("वि.सं. मा भर्नुहोस् — जस्तोः २०८२ साल साउन ५", "Enter in BS — e.g. २०८२ साल साउन ५")}>
                    <Txt k="agreement_date" ph="२०८२ साल साउन ५" />
                  </Field>
                  <Field label={p("बहाल अवधि", "Lease duration")} required
                    hint={p("जस्तोः १ वर्ष / ६ महिना", "e.g. १ वर्ष / ६ महिना")}>
                    <Txt k="lease_duration" ph="१ वर्ष" />
                  </Field>
                  <Field label={p("बहाल सुरु मिति", "Lease start date")} required
                    hint={p("सम्झौता लागू हुने मिति ।", "The date the lease takes effect.")}>
                    <Txt k="lease_start_date" ph="२०८२ साल साउन ५" />
                  </Field>
                  <Field label={p("बहाल अन्त्य मिति", "Lease end date")} required
                    hint={p("सम्झौता समाप्त हुने मिति ।", "The date the lease ends.")}>
                    <Txt k="lease_end_date" ph="२०८३ साल साउन ४" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण २ — घरधनी विवरण ═══ */}
            {step === 2 && (
              <Section icon="house" title={p("घरधनी / बहालमा दिने पक्ष", "Landlord / Lessor")}
                sub={p("सम्झौता पत्रको खण्ड १ को तालिकामा छपाई हुन्छ ।", "Prints in the agreement's section 1 table.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("घरधनीको पूरा नाम", "Landlord full name")} required>
                    <Txt k="landlord_name" ph="हरि प्रसाद शर्मा" />
                  </Field>
                  <Field label={p("सम्पर्क नं.", "Phone")} required>
                    <Txt k="landlord_phone" ph="९८४१२३४५६७" />
                  </Field>
                  <Field label={p("स्थायी / अस्थायी ठेगाना", "Address")} required className="sm:col-span-2">
                    <Txt k="landlord_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                  </Field>
                  <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                    <Txt k="landlord_cit_no" ph="६७-०१-७८-०१२३४" />
                  </Field>
                  <Field label={p("नागरिकता जारी जिल्ला", "Citizenship issuing district")}>
                    <Txt k="landlord_cit_district" ph="काठमाडौं" />
                  </Field>
                  <Field label={p("इमेल", "Email")} className="sm:col-span-2">
                    <Txt k="landlord_email" ph="hari@gmail.com" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — बहालमा लिने पक्ष ═══ */}
            {step === 3 && (
              <Section icon="user-check" title={p("बहालमा लिने व्यक्ति / संस्था", "Tenant / Lessee")}
                sub={p("सम्झौता पत्रको खण्ड २ को तालिकामा छपाई हुन्छ ।", "Prints in the agreement's section 2 table.")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={p("बहालमा लिनेको नाम / संस्था", "Tenant name / organization")} required>
                    <Txt k="tenant_name" ph="सीता थापा / नेपाल टेक प्रा. लि." />
                  </Field>
                  <Field label={p("सम्पर्क नं.", "Phone")} required>
                    <Txt k="tenant_phone" ph="९८५१२३४५६७" />
                  </Field>
                  <Field label={p("ठेगाना", "Address")} required className="sm:col-span-2">
                    <Txt k="tenant_address" ph="ललितपुर महानगरपालिका-५, जावलाखेल" />
                  </Field>
                  <Field label={p("प्रतिनिधि / संचालकको नाम (संस्था भए)", "Representative name (if organization)")}>
                    <Txt k="tenant_rep_name" ph="राम बहादुर थापा" />
                  </Field>
                  <Field label={p("प्रतिनिधिको पद", "Representative role")}>
                    <Txt k="tenant_rep_role" ph="प्रतिनिधि / संचालक" />
                  </Field>
                  <Field label={p("दर्ता / PAN नं.", "Registration / PAN no.")}>
                    <Txt k="tenant_reg_pan" ph="६०१२३४५६७" />
                  </Field>
                  <Field label={p("नागरिकता नं.", "Citizenship no.")}>
                    <Txt k="tenant_cit_no" ph="६७-०१-७९-०५६७८" />
                  </Field>
                </div>
              </Section>
            )}

            {/* ═══ चरण ४ — सम्पत्ति र शर्त ═══ */}
            {step === 4 && (
              <>
                <Section icon="map-pin" title={p("बहालमा दिइएको घर / कोठा / फ्ल्याटको विवरण", "Rented property details")}
                  sub={p("सम्झौता पत्रको खण्ड ३ र वडा निवेदन पत्रमा छपाई हुन्छ ।", "Prints in the agreement's section 3 and the ward application letter.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सम्पत्ति रहेको ठेगाना", "Property address")} required className="sm:col-span-2">
                      <Txt k="property_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर, सुन्दरघारी" />
                    </Field>
                    <Field label={p("वडा नं.", "Ward no.")}>
                      <Txt k="property_ward" ph="१०" />
                    </Field>
                    <Field label={p("नगरपालिका / गाउँपालिका", "Municipality")} required>
                      <Txt k="property_municipality" ph="काठमाडौं महानगरपालिका" />
                    </Field>
                    <Field label={p("कित्ता नं.", "Kitta no.")}>
                      <Txt k="kitta_no" ph="१२३४" />
                    </Field>
                    <Field label={p("बहालमा दिइएको भाग / कोठा विवरण", "Rented portion / rooms description")} required>
                      <Txt k="rented_portion_desc" ph="२ कोठा, १ रसोई, १ बाथरुमको फ्ल्याट" />
                    </Field>
                    <Field label={p("प्रयोग गर्ने प्रयोजन", "Rent purpose")} required className="sm:col-span-2">
                      <Txt k="rent_purpose" ph="बसोबास / प्रयोगशाला / पसल" />
                    </Field>
                  </div>
                </Section>

                <Section icon="receipt" title={p("मासिक बहाल, धरौटी तथा भुक्तानी शर्त", "Rent, deposit & payment terms")}
                  sub={p("सम्झौता पत्रको खण्ड ४ र शर्त क)–घ) मा छपाई हुन्छ ।", "Prints in the agreement's section 4 and clauses क)–घ).")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("मासिक बहाल रकम (रू.)", "Monthly rent (Rs.)")} required>
                      <Txt k="monthly_rent" ph="१५,०००" />
                    </Field>
                    <Field label={p("मासिक बहाल रकम अक्षरमा", "Monthly rent in words")}>
                      <Txt k="monthly_rent_words" ph="पन्ध्र हजार मात्र" />
                    </Field>
                    <Field label={p("बहाल कर / सेवा शुल्क व्यवस्था", "Rent tax arrangement")}
                      hint={p("बहाल कर कसले बुझाउने — प्रचलित कानून बमोजिम ।", "Who pays the rent tax — as per prevailing law.")}>
                      <Txt k="rent_tax_arrangement" ph="बहाल कर बहालमा लिने पक्षले बुझाउने" />
                    </Field>
                    <Field label={p("पानी / बिजुली / फोहोर व्यवस्था", "Utility arrangement")}>
                      <Txt k="utility_arrangement" ph="बहालमा लिने पक्षले आफ्नै खातामा तिर्ने" />
                    </Field>
                    <Field label={p("अग्रिम / धरौटी रकम (रू.)", "Security deposit (Rs.)")}>
                      <Txt k="security_deposit" ph="४५,०००" />
                    </Field>
                    <Field label={p("धरौटी समायोजन / फिर्ता शर्त", "Deposit terms")}>
                      <Txt k="deposit_terms" ph="सम्झौता समाप्तिपछि बक्यौता कट्टा गरी फिर्ता" />
                    </Field>
                    <Field label={p("बहाल बुझाउने गते", "Payment due day")}
                      hint={p("प्रत्येक महिनाको यति गते भित्र ।", "By this day of each month.")}>
                      <Txt k="payment_due_day" ph="५" />
                    </Field>
                    <Field label={p("भुक्तानी माध्यम", "Payment method")}>
                      <Txt k="payment_method" ph="नगद / बैंक स्थानान्तरण" />
                    </Field>
                    <Field label={p("पूर्व सूचना दिनुपर्ने दिन", "Advance notice days")}
                      hint={p("सम्झौता नवीकरण वा खाली गर्न कम्तीमा यति दिन अगावै सूचना ।", "Minimum days' notice for renewal or vacating.")}>
                      <Txt k="notice_days" ph="३०" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — साक्षी, भरपाई र हिसाब मिलान ═══ */}
            {step === 5 && (
              <>
                <Section icon="users" title={p("साक्षीहरू", "Witnesses")}
                  sub={p("सम्झौता पत्रको अन्त्यमा दुई साक्षी खण्ड छापिन्छ ।", "Two witness blocks print at the end of the agreement.")}>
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

                <Section icon="receipt" title={p("मासिक भरपाई, समाप्ति र धरौटी मिलान", "Receipt, termination & settlement")}
                  sub={p("पृष्ठ ३ को भाग (क) र भाग (ख) मा छपाई हुन्छ ।", "Prints in page 3's part (क) and part (ख).")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("भरपाई मिति", "Receipt date")}
                      hint={p("मासिक बहाल बुझाई बुझेको मिति ।", "The date the monthly rent was received.")}>
                      <Txt k="receipt_date" ph="२०८२ साल भदौ ५" />
                    </Field>
                    <Field label={p("बहाल भुक्तानी गरिएको महिना / वर्ष", "Rent month/year")}>
                      <Txt k="rent_month_year" ph="२०८२ साउन" />
                    </Field>
                    <Field label={p("खाली / बुझाउने मिति", "Handover date")}
                      hint={p("सम्झौता समाप्त भई घर खाली बुझाएको मिति ।", "The date the property was vacated/handed over.")}>
                      <Txt k="handover_date" ph="२०८३ साल साउन ४" />
                    </Field>
                    <Field label={p("धरौटीबाट कट्टा भएको रकम (रू.)", "Deducted amount (Rs.)")}>
                      <Txt k="deducted_amount" ph="५,०००" />
                    </Field>
                    <Field label={p("फिर्ता भएको धरौटी रकम (रू.)", "Refunded deposit (Rs.)")}>
                      <Txt k="refunded_amount" ph="४०,०००" />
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
                  <ReviewGroup icon="file-stack" title={p("सम्झौता र अवधि", "Agreement & term")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("सम्झौता मिति", "Agreement date"), data.agreement_date],
                      [p("अवधि", "Duration"), data.lease_duration],
                      [p("सुरु – अन्त्य", "Start – end"), `${data.lease_start_date} – ${data.lease_end_date}`],
                    ]} />
                  <ReviewGroup icon="house" title={p("घरधनी", "Landlord")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("नाम", "Name"), data.landlord_name],
                      [p("ठेगाना", "Address"), data.landlord_address],
                      [p("सम्पर्क", "Phone"), data.landlord_phone],
                      [p("ना.प्र.नं. (जिल्ला)", "Citizenship (district)"), `${data.landlord_cit_no} (${data.landlord_cit_district})`],
                    ]} />
                  <ReviewGroup icon="user-check" title={p("बहालमा लिने पक्ष", "Tenant")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("नाम / संस्था", "Name / org"), data.tenant_name],
                      [p("ठेगाना", "Address"), data.tenant_address],
                      [p("सम्पर्क", "Phone"), data.tenant_phone],
                      [p("प्रतिनिधि", "Representative"), `${data.tenant_rep_name} (${data.tenant_rep_role})`],
                      [p("दर्ता / PAN", "Reg. / PAN"), data.tenant_reg_pan],
                    ]} />
                  <ReviewGroup icon="map-pin" title={p("सम्पत्ति", "Property")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("ठेगाना", "Address"), data.property_address],
                      [p("वडा / न.पा.", "Ward / municipality"), `${data.property_ward} / ${data.property_municipality}`],
                      [p("कि.नं.", "Kitta no."), data.kitta_no],
                      [p("बहाल भाग", "Rented portion"), data.rented_portion_desc],
                      [p("प्रयोजन", "Purpose"), data.rent_purpose],
                    ]} />
                  <ReviewGroup icon="receipt" title={p("बहाल, धरौटी र भुक्तानी", "Rent, deposit & payment")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("मासिक बहाल", "Monthly rent"), `रू. ${data.monthly_rent}`],
                      [p("अक्षरमा", "In words"), data.monthly_rent_words],
                      [p("धरौटी", "Deposit"), `रू. ${data.security_deposit}`],
                      [p("बुझाउने गते / माध्यम", "Due day / method"), `${data.payment_due_day} गते / ${data.payment_method}`],
                      [p("पूर्व सूचना", "Notice days"), `${data.notice_days} दिन`],
                    ]} />
                  <ReviewGroup icon="users" title={p("साक्षी, भरपाई र मिलान", "Witnesses, receipt & settlement")} stepNo={5} onGo={goTo}
                    rows={[
                      [p("साक्षी १", "Witness 1"), data.witness_1_name],
                      [p("साक्षी २", "Witness 2"), data.witness_2_name],
                      [p("भरपाई मिति (महिना)", "Receipt date (month)"), `${data.receipt_date} (${data.rent_month_year})`],
                      [p("खाली गर्ने मिति", "Handover date"), data.handover_date],
                      [p("कट्टा / फिर्ता", "Deducted / refunded"), `रू. ${data.deducted_amount} / रू. ${data.refunded_amount}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p("सबै भयो? अब ३ कागजातको बहाल सम्झौता प्याक बनाउनुहोस् ।", "All set? Generate your 3-document rent agreement pack.")}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("बहाल सम्झौता पत्र + वडा दर्ता/बहाल कर सिफारिस निवेदन + भरपाई तथा खाली गर्ने सहमति पत्र — Kalimati फन्टमा एउटै .docx मा ।",
                        "Rent agreement + ward registration/tax recommendation application + receipt & settlement consent — one .docx in Kalimati font.")}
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

        {/* ── right: live preview (three pages) ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">{`A4 · Kalimati ×${toNepaliDigits("3")}`}</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] space-y-5 overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <Paper label={p("पृष्ठ १ — घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र", "Page 1 — House rent agreement")}>
                <AgreementPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ २ — वडा दर्ता तथा बहाल कर सिफारिस निवेदन", "Page 2 — Ward registration & rent tax recommendation")}>
                <WardLetterPaper v={view} />
              </Paper>
              <Paper label={p("पृष्ठ ३ — भरपाई तथा खाली गर्ने सहमति पत्र", "Page 3 — Receipt & settlement consent")}>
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
                      {p("३ कागजातको प्याक तयार भयो", "3-document pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </RaCtx.Provider>
  );
}
