"use client";
/* ═══════════════════════════════════════════════════════════════
   Non Profit Company (मुनाफा वितरण नगर्ने कम्पनी)
   Dedicated workflow inside Private Company MOA & AOA → Company Setup.

   Matches Non_Profit_Company_Full_Template.docx /
   Non_Profit_Company_Full_Pack.docx (Companies Act 2063 Sections
   18(6), 20(4), and 4(1) · Nepali Unicode · Kalimati font).

   Exports:
     • default NonProfitCompany       — 4-step wizard + live 3-part preview
     • NonProfitAdminPanel            — Admin Console controls scoped here
     • getNpcConfig / saveNpcConfig   — Isolated config store
     • listNpcRecords / deleteNpcRecord — Isolated record store
   ═══════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, Table, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";

const PREVIEW_FONT =
  "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

const CONFIG_KEY = "ks:config:non-profit-company:v1";
const DRAFT_KEY = "ks:draft:non-profit-company:v1";
const RECORDS_KEY = "ks:docs:non-profit-company:v1";
const PAPER_W = 680;

/* ── Default Objectives & Activities (exact template wording) ── */
export const DEFAULT_OBJECTIVES: string[] = [
  "क) विद्यालयको पहुँच बाहिर रहेका तथा विद्यालय गएर पनि बीचैमा पढाइ छाडेका विद्यार्थीहरुको पहिचान गरी तिनीहरुको समस्या पहिल्याई समस्याको समाधान गर्ने र अध्ययन कार्यलाई निरन्तरता दिने कार्यमा सहयोग गरी विद्यालय छाड्ने दरमा कमी ल्याउने ।",
  "ख) गरिब, जेहेन्दार तथा असहाय विद्यार्थीहरुको लागि छात्रवृत्ति, पाठ्यपुस्तक तथा विद्यालय पोशाक प्रदान गरी विद्यालय तह तथा उच्च तहसम्मको शिक्षा हासिल गर्न सहयोग गर्ने ।",
  "ग) पठन पाठनको लागि आवश्यक पर्ने विद्यालयको भवन निर्माण गर्ने कार्यमा आर्थिक तथा प्राविधिक सहयोग उपलब्ध गराउने ।",
  "घ) विद्यालयलाई आवश्यक पर्ने शैक्षिक, खेलकुद तथा प्रयोगशालाका सामग्रीहरु उपलब्ध गराई गुणस्तरीय शिक्षा प्रदान गर्न सहयोग गर्ने ।",
  "ङ) राष्ट्रिय तथा अन्तर्राष्ट्रिय स्तरमा शैक्षिक गोष्ठी, मेला तथा अन्तरक्रिया कार्यक्रमको आयोजना गरी शिक्षा क्षेत्रमा विकास भएका नयाँ एवं नवीनतम प्रविधिहरु भित्र्याई शैक्षिक क्रियाकलापहरु सञ्चालन गर्न सहयोगी भूमिका खेल्ने ।",
];

export const DEFAULT_ACTIVITIES: string[] = [
  "(क) कम्पनीलाई आवश्यक पर्ने जग्गा, भवन, सवारी साधन र आवश्यक उपकरण खरिद गर्ने वा भाडामा लिई प्रयोग गर्ने तथा कम्पनीलाई आवश्यक नपर्ने कम्पनीको नाममा रहेका जग्गा, सवारी साधन तथा उपकरणहरु बिक्री गर्ने ।",
  "(ख) कम्पनीलाई आवश्यक पर्ने कर्मचारी नियुक्त गर्ने तथा तिनको सेवाका शर्तहरु निर्धारण गर्ने ।",
  "(ग) कम्पनीमा लगानी भएको शेयरको रकम तथा त्यसबाट आर्जित रकम बैंकमा जम्मा गरी बैंक खाता संचालन गर्ने ।",
  "(घ) कम्पनीलाई आवश्यक पर्ने रकम बैंक वा वित्तीय संस्थाबाट धितो राखी वा नराखी कर्जा लिने ।",
  "(ङ) राष्ट्रिय तथा अन्तर्राष्ट्रिय पत्रपत्रिका, रेडियो, टेलिभिजन, वेबसाइट लगायत विभिन्न संचार माध्यमहरुबाट कम्पनीले गर्ने कार्यहरुको बारेमा प्रचार प्रसार गर्ने ।",
  "(च) उल्लेखित उद्देश्यहरु हासिल गर्न स्वदेश वा विदेशमा शाखा/उपशाखा खोल्न वा आवश्यकता अनुसार सम्बन्धित निकायबाट प्राप्त हुन सक्ने सहयोगको नियमानुसार माग गर्ने ।",
  "(छ) नेपाल सरकार तथा अन्य निकायबाट प्राप्त हुने सहयोगको नियमानुसार माग गर्ने ।",
  "(ज) अन्य आवश्यक कुराहरु :",
  "(1) कम्पनीको नाममा विभिन्न प्रकारका बिलहरु जस्तै बिल अफ एक्सचेन्ज, लेटर अफ क्रेडिट, ड्राफ्ट, नेगोसिएबल र ट्रान्सफरएबल बिलहरु तथा ग्यारेण्टी स्वीकृत गर्न, जारी गर्न तथा दरपिठ गर्न सक्नेछ ।",
  "(2) चुस्त प्रशासनिक व्यवस्थापन गर्न, अनुशासन कायम गर्न, आर्थिक सुशासन कायम गर्न, विभिन्न प्रकारका कोषहरुको व्यवस्था गरी सञ्चालन गर्न, नियम, विनियमहरु बनाउन र लागू गर्न सक्नेछ ।",
  "(3) स्वदेशी तथा विदेशी कम्पनीहरुबाट समय-समयमा हुने शैक्षिक प्रदर्शनीहरुमा सहभागी हुने र यस्ता कार्यक्रमहरु आयोजना तथा व्यवस्थापन गर्ने ।",
  "(4) कम्पनीको जायजेथाहरुको बीमा गराउने ।",
  "(5) कम्पनीको उद्देश्यसँग मिल्दोजुल्दो उद्देश्य भएका स्वदेशी तथा विदेशी कम्पनी, व्यक्ति, फर्म, उद्योग, योजना, परियोजना वा संघसंस्थाहरुसँग संयुक्त भई कार्य गर्ने ।",
  "(6) सरकारी तथा गैरसरकारी संघसंस्था, कम्पनीसँग समन्वय र सहभागितामा कम्पनीले विभिन्न कार्यहरु गर्नेछ ।",
];

/* ── Types & Isolated Store Helpers ─────────────────────────── */
export interface NpcConfig {
  enabled: boolean;
  ocr_address: string;
  initial_capital: string;
  membership_fee: string;
  board_count: string;
  board_tenure: string;
  drafter_name: string;
  drafter_license: string;
  legal_boilerplate_note: string;
}

export const DEFAULT_NPC_CONFIG: NpcConfig = {
  enabled: true,
  ocr_address: "त्रिपुरेश्वर, काठमाडौं",
  initial_capital: "रू. २५,००,०००/–",
  membership_fee: "रू. १०,०००/–",
  board_count: "५",
  board_tenure: "४",
  drafter_name: "",
  drafter_license: "",
  legal_boilerplate_note: "",
};

export function getNpcConfig(): NpcConfig {
  if (typeof window === "undefined") return DEFAULT_NPC_CONFIG;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_NPC_CONFIG;
    return { ...DEFAULT_NPC_CONFIG, ...(JSON.parse(raw) as Partial<NpcConfig>) };
  } catch {
    return DEFAULT_NPC_CONFIG;
  }
}

export function saveNpcConfig(cfg: NpcConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

export interface NpcFounderRow {
  name: string;
  addr: string;
  phone: string;
  father: string;
  id: string;
  witness_name: string;
  witness_address: string;
  witness_citizenship: string;
}

export interface NpcForm {
  company_name_np: string;
  company_name_en: string;
  registered_address: string;
  ocr_address: string;
  app_date: string;
  initial_capital: string;
  membership_fee: string;
  board_count: string;
  board_tenure: string;
  b1: string;
  b2: string;
  b3: string;
  b4: string;
  b5: string;
  objectives: string[];
  activities: string[];
  founders: NpcFounderRow[];
  drafter_name: string;
  drafter_license: string;
  draft_date: string;
  legal_boilerplate_note: string;
}

export interface NpcRecord {
  id: string;
  company_name_np: string;
  company_name_en: string;
  status: "draft" | "generated";
  updated_at: string;
  data: NpcForm;
}

export function listNpcRecords(): NpcRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertNpcRecord(rec: NpcRecord): void {
  try {
    const list = listNpcRecords().filter((r) => r.id !== rec.id);
    localStorage.setItem(RECORDS_KEY, JSON.stringify([rec, ...list]));
  } catch {
    /* ignore */
  }
}

export function deleteNpcRecord(id: string): void {
  try {
    const list = listNpcRecords().filter((r) => r.id !== id);
    localStorage.setItem(RECORDS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function emptyFounder(): NpcFounderRow {
  return {
    name: "",
    addr: "",
    phone: "",
    father: "",
    id: "",
    witness_name: "",
    witness_address: "",
    witness_citizenship: "",
  };
}

function defaultForm(): NpcForm {
  const cfg = getNpcConfig();
  const today = formatBsFull(todayBs());
  return {
    company_name_np: "",
    company_name_en: "",
    registered_address: "",
    ocr_address: cfg.ocr_address,
    app_date: today,
    initial_capital: cfg.initial_capital,
    membership_fee: cfg.membership_fee,
    board_count: cfg.board_count,
    board_tenure: cfg.board_tenure,
    b1: "",
    b2: "",
    b3: "",
    b4: "",
    b5: "",
    objectives: [...DEFAULT_OBJECTIVES],
    activities: [...DEFAULT_ACTIVITIES],
    founders: [emptyFounder(), emptyFounder(), emptyFounder(), emptyFounder(), emptyFounder()],
    drafter_name: cfg.drafter_name,
    drafter_license: cfg.drafter_license,
    draft_date: today,
    legal_boilerplate_note: cfg.legal_boilerplate_note,
  };
}

const orDots = (v: string | undefined | null) => (v && v.trim() ? v.trim() : "………");

/* ── Preview Paper Wrapper ──────────────────────────────────── */
function Paper({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <div
      data-npc-section={id}
      className="mx-auto mb-6 bg-white p-9 text-[11px] leading-[1.65] text-black shadow-[0_8px_30px_rgba(0,0,0,0.16)] ring-1 ring-black/10"
      style={{ width: `${PAPER_W}px`, minHeight: "940px", fontFamily: PREVIEW_FONT }}
    >
      {children}
    </div>
  );
}

/* ── Preview Part 1: प्रबन्धपत्र (दफा १८(६)) ─────────────────── */
function PreviewMoa({ f }: { f: NpcForm }) {
  const nameNp = orDots(f.company_name_np);
  const nameEn = orDots(f.company_name_en);
  const addr = orDots(f.registered_address);
  return (
    <Paper id="moa">
      <div className="mb-4 text-center">
        <div className="text-[12px] font-bold">दफा 18 को उपदफा (6) सँग सम्बन्धित</div>
        <div className="text-[12px] font-bold">कम्पनी ऐन, 2063 अन्तर्गत संस्थापित</div>
        <div className="text-[12px] font-bold">(मुनाफा वितरण नगर्ने कम्पनी)</div>
        <div className="mt-1 text-[15px] font-bold">{nameNp} को</div>
        <div className="text-[15px] font-bold underline underline-offset-4">प्रबन्धपत्र</div>
      </div>

      <div className="space-y-2 text-justify">
        <p><b>1. कम्पनीको नाम :</b> यस कम्पनीको नाम {nameNp} हुनेछ । यसलाई अंग्रेजीमा {nameEn} भनिनेछ ।</p>
        <p><b>2. कम्पनीको रजिष्टर्ड कार्यालय :</b> यस कम्पनीको रजिष्टर्ड कार्यालय {addr} मा रहने छ ।</p>
        <p><b>3. कम्पनीले गर्ने व्यवसाय वा कारोबारको प्रकृति :-</b> कम्पनी मुनाफा रहित, जनहितकारी, सामाजिक प्रकृतिको सेवामूलक हुनेछ ।</p>
        <div>
          <p><b>4. कम्पनीको उद्देश्य :</b> यसका उद्देश्यहरु देहाय बमोजिम हुनेछन् :-</p>
          <div className="space-y-1 pl-5">
            {f.objectives.map((line, i) => <p key={i}>{line}</p>)}
            <p>2) कम्पनीले उपदफा (1) बमोजिमको उद्देश्य प्रचलित कानून बमोजिम सम्बन्धित निकायबाट अनुमति वा इजाजत प्राप्त गर्नुपर्ने भएमा सो प्राप्त गरी मात्र कार्यान्वयन गर्नेछ ।</p>
            <p>3) उपदफा (1) मा उल्लिखित उद्देश्यको सम्बन्धमा अनुमति वा इजाजत प्राप्त गरेको 15 दिनभित्र त्यस्तो अनुमति वा इजाजत पत्रको प्रतिलिपि कार्यालयमा पेश गरिनेछ ।</p>
          </div>
        </div>
        <div>
          <p><b>5. कम्पनीको उद्देश्य प्राप्त गर्न गरिने कामहरु :</b> यस कम्पनीले दफा 3 बमोजिमका उद्देश्य प्राप्त गर्न देहायका कामहरु गर्नेछ :-</p>
          <div className="space-y-1 pl-5">
            {f.activities.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        </div>
        <p><b>6. कम्पनीको प्रारम्भिक पूँजी रकम :</b> कम्पनी संचालनार्थ प्रारम्भिक पूँजी रकम हाल {orDots(f.initial_capital)} आवश्यक देखिएको छ । उक्त रकम दाताहरु एवं संचालकहरुको सहयोगबाट प्राप्त गरिनेछ ।</p>
        <div>
          <p><b>7. कम्पनीको लागि शेयर पूँजी आवश्यक नपर्ने :</b></p>
          <div className="space-y-0.5 pl-5">
            <p>1) यो कम्पनी संस्थापना गर्दा कुनै शेयर पूँजी आवश्यक पर्ने छैन । तर कम्पनीले आफ्ना सदस्यहरुबाट कुनै किसिमको सदस्यता शुल्क र कसैबाट कुनै दान वा अनुदान प्राप्त गर्न सक्नेछ ।</p>
            <p>2) कम्पनीको सदस्य बन्ने व्यक्तिहरुले एकमुष्ट {orDots(f.membership_fee)} कम्पनीलाई बुझाउनु पर्नेछ ।</p>
            <p>3) कम्पनीका सदस्यहरुबाट प्राप्त एकमुष्ट रकम, अनुदान रकम वा स्थापना शुल्क बापतको रकम छुट्टै कोषमा गरिनेछ र सो रकम कम्पनीको पूँजी हुनेछ । यस्तो रकम कम्पनीको नियमित कारोबारको सिलसिलामा वा कम्पनीको उद्देश्य हासिल गर्न खर्च गर्न सकिनेछ ।</p>
            <p>4) कम्पनीको उद्देश्य परिपूर्ति गर्न छुट्टै अक्षय कोषको स्थापना संचालन गर्न सकिनेछ ।</p>
          </div>
        </div>
        <div>
          <p><b>8. मुनाफा वितरण गर्न नपाउने :</b></p>
          <div className="space-y-0.5 pl-5">
            <p>1) कम्पनीको आर्जन गरेको मुनाफाबाट लाभांश, बोनस वा अन्य कुनै रकम यसका सदस्य वा कर्मचारीलाई वितरण गरिने छैन ।</p>
            <p>2) कम्पनीले आर्जन गरेको मुनाफा कम्पनीले पूँजी वृद्धि गर्न वा कम्पनीको उद्देश्य प्राप्तिका लागि मात्र खर्च गरिनेछ ।</p>
          </div>
        </div>
        <div>
          <p><b>9. कम्पनीको सदस्यता प्राप्ति र नवीकरण :</b></p>
          <div className="space-y-0.5 pl-5">
            <p><b>9.1</b> सदस्यको योग्यताः क) नेपाली नागरिक हुनु पर्ने । ख) 16 वर्ष पूरा गरेको हुनु पर्ने । ग) नैतिक पतन हुने फौजदारी मुद्दामा अदालतबाट सजाय नपाएको हुनु पर्ने । घ) मानसिक सन्तुलन नगुमाएको हुनु पर्ने । ङ) सार्वजनिक सम्पत्ति हिनामिना गरेको नठहरेको हुनु पर्ने ।</p>
            <p><b>9.2</b> सदस्यहरुको किसिमः क) संस्थापक सदस्य, ख) आजीवन सदस्य, ग) मानार्थ सदस्य (मताधिकार र शुल्क नलाग्ने) ।</p>
            <p><b>9.3</b> सदस्यता प्राप्त गर्न सक्नेः दफा 9(1) बमोजिमको योग्यता भएको व्यक्तिले तोकिएको प्रक्रिया तथा शुल्क लिई सदस्यता प्रदान गर्न सक्नेछ ।</p>
            <p><b>9.4</b> नवीकरण गरी राख्नु नपर्नेः एकमुष्ट रकम बुझाई आजीवन सदस्य मात्र लिन सक्ने भएकोले नवीकरण गर्ने व्यवस्था गरिएको छैन ।</p>
          </div>
        </div>
        <p><b>10. सदस्यता हस्तान्तरण नहुने :</b> कम्पनी सदस्यता कुनै किसिमले हस्तान्तरण हुने छैन ।</p>
        <p><b>11. सदस्यता समाप्त हुने अवस्था :</b> क) राजीनामा दिएमा, ख) मृत्यु भएमा, ग) संगठित संस्था खारेज/गाभिएमा, घ) दामासाहीमा परेमा, ङ) कानून बमोजिम अयोग्य भएमा, च) दफा 9(1) बमोजिम अयोग्यता ठहर भएमा ।</p>
        <p><b>12. दायित्व सीमित हुने :</b> कुनै सदस्यले लिखित रूपमा स्वीकार गरेको अवस्था बाहेक कम्पनीको ऋण वा दायित्वमा यसको सदस्य जिम्मेवार हुनेछैन ।</p>
        <div>
          <p><b>13. अन्य आवश्यक कुराहरु :</b></p>
          <div className="space-y-0.5 pl-5">
            <p>1) कम्पनीको संस्थापन पूर्व र संस्थापना गर्दा लागेको खर्च कम्पनीको नाममा आर्जित सम्पत्तिबाट भुक्तानी गरिनेछ ।</p>
            <p>2) कारोबार शुरु गर्दाको अवस्थामा संस्थापकले सदस्यता बापत बुझाउनु पर्ने रकम तत्काल बुझाउनु पर्नेछ ।</p>
            <p>3) संस्थापक वा अन्य व्यक्तिबाट सम्पत्ति धितो जमानतमा राखी व्यवसाय संचालन गर्न सक्नेछ ।</p>
            <p>4) सम्पूर्ण संचालक समितिको पूर्ण बैठकको निर्णयद्वारा विशेष सहुलियत वा अधिकार पाउन सक्नेछ ।</p>
            <p>5) कम्पनीको छुट्टै छाप हुनेछ र कागजपत्र सोही छापले प्रमाणित गरिनेछ ।</p>
            <p>6) दैनिक कार्य संचालनको लागि प्रचलित कानूनसँग नबाझिने गरी विनियम बनाई लागू गर्न सक्नेछ ।</p>
            <p>7) यस प्रबन्धपत्रमा नपरेका कुराहरु कम्पनी ऐन, 2063 अनुसार हुनेछ ।</p>
          </div>
        </div>
        <p><b>14. कम्पनीको प्रकृति अनुरुप कुनै थप व्यवस्था गर्ने भए :</b> हाल सो सम्बन्धमा व्यवस्था गरिएको छैन ।</p>
        <p><b>15. प्रबन्धपत्रमा संशोधन भएमा लागू हुने अवस्था :</b> कम्पनी ऐनको दफा 83 बमोजिम प्रस्ताव पारित गरी कार्यालयबाट अभिलेख भएपछि मात्र संशोधन मानिनेछ ।</p>
        <p><b>16. प्रबन्धपत्र बाझिएको हदसम्म अमान्य हुने :</b> कम्पनी ऐन, 2063 वा अन्य प्रचलित कानूनसँग बाझिएमा बाझिएको हदसम्म स्वतः बदर हुनेछ ।</p>
        <p><b>17. संस्थापकहरुको विवरण र उद्घोषण :</b> हामी &quot;{nameNp}&quot; का संस्थापकहरुले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम संचालन गर्न मञ्जुर गरेका छौं । यो प्रबन्धपत्रमा लेखिएका कुरा साँचो हो, झुट्टा ठहरे कानून बमोजिम सहँला बुझाउँला भनी सहीछाप गरेका छौं ।</p>
      </div>

      <table className="mt-4 w-full border-collapse border border-black text-[9.5px] leading-snug">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[26%] border border-black px-1.5 py-1 text-center font-bold">संस्थापकको नाम, ठेगाना र सहिछाप</th>
            <th className="w-[16%] border border-black px-1.5 py-1 text-center font-bold">बाबु/पतिको नाम</th>
            <th className="w-[18%] border border-black px-1.5 py-1 text-center font-bold">नागरिकता नं. र जिल्ला / राहदानी नं.</th>
            <th className="w-[24%] border border-black px-1.5 py-1 text-center font-bold">साक्षीको नाम, थर, ठेगाना र सहिछाप</th>
            <th className="w-[16%] border border-black px-1.5 py-1 text-center font-bold">साक्षीको नागरिकता नं. र जिल्ला</th>
          </tr>
        </thead>
        <tbody>
          {f.founders.map((row, idx) => (
            <tr key={idx}>
              <td className="border border-black px-1.5 py-1 align-top">
                <div>नाम : {orDots(row.name)}</div>
                <div>ठेगाना : {orDots(row.addr)}</div>
                <div>फोन नं. : {orDots(row.phone)}</div>
                <div>दस्तखत : ............</div>
              </td>
              <td className="border border-black px-1.5 py-1 text-center align-top">{orDots(row.father)}</td>
              <td className="border border-black px-1.5 py-1 text-center align-top">{orDots(row.id)}</td>
              <td className="border border-black px-1.5 py-1 align-top">
                <div>नाम : {orDots(row.witness_name)}</div>
                <div>ठेगाना : {orDots(row.witness_address)}</div>
                <div>दस्तखत : ............</div>
              </td>
              <td className="border border-black px-1.5 py-1 text-center align-top">{orDots(row.witness_citizenship)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 text-[11px]">
        <div className="font-bold">मस्यौदाकार : अधिवक्ता {orDots(f.drafter_name)} &nbsp;&nbsp; प्र.प.नं. {orDots(f.drafter_license)}</div>
        <div>इति संवत् {orDots(f.draft_date)} शुभम् ।</div>
        {f.legal_boilerplate_note?.trim() && <div className="mt-2 italic">{f.legal_boilerplate_note}</div>}
      </div>
    </Paper>
  );
}

/* ── Preview Part 2: नियमावली (दफा २०(४)) ──────────────────── */
function PreviewAoa({ f }: { f: NpcForm }) {
  const nameNp = orDots(f.company_name_np);
  const nameEn = orDots(f.company_name_en);
  return (
    <Paper id="aoa">
      <div className="mb-4 text-center">
        <div className="text-[12px] font-bold">दफा 20 को उपदफा (4) सँग सम्बन्धित</div>
        <div className="text-[12px] font-bold">कम्पनी ऐन, 2063 अन्तर्गत संस्थापित</div>
        <div className="text-[12px] font-bold">(मुनाफा वितरण नगर्ने कम्पनी)</div>
        <div className="mt-1 text-[15px] font-bold">{nameNp} को</div>
        <div className="text-[15px] font-bold underline underline-offset-4">नियमावली</div>
      </div>

      <div className="space-y-1.5 text-justify text-[10.5px]">
        <div className="pt-1 text-center text-[11.5px] font-bold">परिच्छेद 1 — प्रारम्भिक</div>
        <p><b>1. कम्पनीको नाम :</b> {nameNp} (अंग्रेजीमा {nameEn}) ।</p>
        <p><b>2. कम्पनीको रजिष्टर्ड कार्यालय रहने ठेगाना :</b> {orDots(f.registered_address)} ।</p>
        <p><b>3. परिभाषा :</b> क) ऐन — कम्पनी ऐन, 2063; ख) कार्यालय — कम्पनी रजिष्ट्रारको कार्यालय; ग) कम्पनी — &quot;{nameNp}&quot;; घ) संचालक समिति; ङ) सभा; च) विनियम; छ) पदाधिकारी ।</p>
        <p><b>4. कम्पनीको उद्देश्य :</b> प्रबन्धपत्रको दफा 4 मा उल्लेख भए बमोजिम हुनेछ ।</p>

        <div className="pt-2 text-center text-[11.5px] font-bold">परिच्छेद 2 — साधारण सभा</div>
        <p><b>5. सभा बोलाउने तरिका र सूचना :</b> क) वार्षिक साधारण सभा, ख) विशेष साधारण सभा । प्रथम सभा 1 वर्ष भित्र, त्यसपछि आ.व. समाप्त भएको 6 महिना भित्र । वार्षिक 21 दिन, विशेष 7 दिन अगावै सूचना । नबोलाएमा 51% संचालकले बोलाउन सक्ने; गणपूरक नपुगेमा 15 दिनको म्याद दिई पुनः सभा ।</p>
        <p><b>6. साधारण सभाको कार्यविधि :</b> अध्यक्षता अध्यक्षले; बहुमत निर्णय; विशेष प्रस्तावमा 75% मत; निर्णायक मत; सूचना बाहिरको विषयमा 75% स्वीकृति आवश्यक ।</p>
        <p><b>7. अन्य विषय :</b> सर्वसम्मत सहमति भएमा नयाँ प्रस्ताव प्रस्तुत गर्न सकिने ।</p>
        <p><b>8. विशेष प्रस्ताव :</b> विनियम तर्जुमा गरी विशेष प्रस्तावबाट पारित गरी लागू गर्न सकिने ।</p>
        <p><b>9. विशेष साधारण सभा :</b> ऐन बमोजिम बोलाउन सक्नेछ ।</p>
        <p><b>10. गणपूरक संख्या :</b> कुल सदस्यहरुको 67% भन्दा बढी; पुनः बोलाइएको सभामा 51% ।</p>
        <p><b>11. मतदान :</b> एक सदस्य एक मत ।</p>
        <p><b>12. निर्णय अभिलेख :</b> छुट्टै अभिलेख राखी अध्यक्ष तथा कम्पनी सचिवले हस्ताक्षर गरी रजिष्टर्ड कार्यालयमा राख्ने ।</p>

        <div className="pt-2 text-center text-[11.5px] font-bold">परिच्छेद 3 — संचालक समिति</div>
        <p><b>13. गठन, संख्या र कार्यकाल :</b> वार्षिक साधारण सभाबाट निर्वाचन; <b>{orDots(f.board_count)}</b> जनाको समिति; कार्यकाल <b>{orDots(f.board_tenure)}</b> वर्ष । प्रथम संचालक समिति : क) {orDots(f.b1)} ख) {orDots(f.b2)} ग) {orDots(f.b3)} घ) {orDots(f.b4)} ङ) {orDots(f.b5)} ।</p>
        <p><b>14. पुनः नियुक्ति :</b> संचालकहरु पुनः नियुक्त हुन सक्नेछन् ।</p>
        <p><b>15. पारिश्रमिक/भत्ता :</b> नियमित तलब सुविधा लिन पाइने छैन ।</p>
        <p><b>16. योग्यता :</b> सदस्यता प्राप्त व्यक्ति मात्र संचालक हुन सक्नेछन् ।</p>
        <p><b>17. काम, कर्तव्य र अधिकार :</b> क) संचालन/रेखदेख/व्यवस्थापन, ख) स्रोत जुटाउने, ग) उद्देश्य कार्यान्वयन, घ) कार्यक्रम निश्चित गर्ने, ङ) विनियम बनाउने, च) सल्लाहकार नियुक्त गर्ने ।</p>
        <p><b>18. अधिकार प्रत्यायोजन :</b> निर्णय गरी प्रत्यायोजन गर्न सकिने ।</p>
        <p><b>19. प्रबन्ध संचालक :</b> 1 जना नियुक्त गर्न सकिने । 19.1 योग्यता/अधिकार प्रबन्धपत्र/नियमावली तथा ऐन बमोजिम ।</p>
        <p><b>20. प्रमुख कार्यकारी अधिकृत :</b> प्रबन्ध संचालकको व्यवस्था भएकोले अन्य व्यवस्था गरिएको छैन ।</p>
        <p><b>21. बैठक बोलाउने :</b> अध्यक्षको निर्देशनमा कम्पनी सचिवले बोलाउनेछ ।</p>
        <p><b>22. बैठक कार्यविधि :</b> आवश्यकता अनुसार वा 25% मागमा 15 दिन भित्र; लिखित/विद्युतीय सूचना; 51% गणपूरक; अध्यक्षको अध्यक्षता; बहुमत/निर्णायक मत; असहमति राय; सर्वसम्मत लिखित सहमति ।</p>
        <p><b>23. निर्णय अभिलेख :</b> माइन्युटमा कम्तीमा 51% उपस्थित संचालकको सही; विद्युतीय अभिलेख; निरीक्षण व्यवस्था ।</p>
        <p><b>24. आचार संहिता :</b> कारोबार शुरु गरेको 1 वर्ष भित्र साधारण सभाबाट लागू गर्ने ।</p>

        <div className="pt-2 text-center text-[11.5px] font-bold">परिच्छेद 4 — हिसाब किताब, लेखा तथा लेखापरीक्षण</div>
        <p><b>25. खर्च सम्बन्धी व्यवस्था :</b> पूँजीगत अवस्था, आम्दानी, स्वीकृत आधार र नातेदार नियुक्तिमा साधारण सभाको पूर्व स्वीकृति तथा 35 दिन भित्र जानकारी ।</p>
        <p><b>26. लेखापरीक्षण समिति :</b> लेखा मापदण्ड, दैनिक अद्यावधिक, वार्षिक लेखापरीक्षण, नियुक्ति भएको 15 दिन भित्र जानकारी, समाज कल्याण परिषद् र कम्पनी रजिष्ट्रारको कार्यालयमा वार्षिक प्रतिवेदन बुझाउने ।</p>

        <div className="pt-2 text-center text-[11.5px] font-bold">परिच्छेद 5 — विविध</div>
        <p><b>27. सूचना :</b> विद्युतीय वा अन्य माध्यमबाट दिन सकिने ।</p>
        <p><b>28. कम्पनी सचिव :</b> योग्यता पुगेको व्यक्ति नियुक्त गर्न सकिने ।</p>
        <p><b>29. कम्पनीको छाप :</b> प्रबन्ध संचालकको जिम्मामा रहने; अनधिकृत प्रयोगबाट दायित्व भए असुल उपर गरिने ।</p>
        <p><b>30. प्रतिलिपि दस्तुर :</b> रु. 10/- र प्रति पृष्ठ रु. 5/- ।</p>
        <p><b>31. ऋण लिने वा दिने व्यवस्था :</b> साधारण सभालाई मात्र अधिकार ।</p>
        <p><b>32. कम्पनी गाभ्ने :</b> दफा 3(1) को कम्पनीसँग गाभिने छैन; समान उद्देश्य भएको मुनाफा वितरण नगर्ने कम्पनी बीच विशेष प्रस्तावबाट गाभ्न सकिने ।</p>
        <p><b>33. खारेजी :</b> विशेष प्रस्तावबाट लिक्विडेटर तथा लेखापरीक्षक नियुक्त गरी खारेजी ।</p>
        <p><b>34. खारेजी र जायजेथा :</b> विघटन हुँदा दायित्व भुक्तानी गरी बाँकी जायजेथा नेपाल सरकारको हुनेछ ।</p>
        <p><b>35. विशेष व्यवस्था :</b> हाल कुनै व्यवस्था नभएको ।</p>
        <p><b>36. अन्य आवश्यक कुराहरु :</b> आ.व. श्रावण 1–आषाढ मसान्त; योजना; विनियम; वैदेशिक सहयोगमा समाज कल्याण ऐन 2049 को दफा 16 बमोजिम पूर्व स्वीकृति; सल्लाहकार/उपसमिति ।</p>
        <p><b>37. नियमावली संशोधन :</b> विशेष प्रस्ताव पारित गरी कार्यालयबाट अभिलेख भएपछि लागू ।</p>
        <p><b>38. बाझिएको हदसम्म निष्क्रिय :</b> ऐन, कानून वा प्रबन्धपत्रसँग बाझिएमा स्वतः बदर ।</p>
        <p><b>39. संस्थापकहरुको विवरण र उद्घोषण :</b> हामी &quot;{nameNp}&quot; का संस्थापकहरुले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम संचालन गर्न मञ्जुर गरेका छौं ।</p>
      </div>

      <table className="mt-3 w-full border-collapse border border-black text-[9px] leading-snug">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[24%] border border-black px-1 py-1 text-center font-bold">संस्थापकको नाम, ठेगाना र सहिछाप</th>
            <th className="w-[14%] border border-black px-1 py-1 text-center font-bold">बाबु/पतिको नाम</th>
            <th className="w-[15%] border border-black px-1 py-1 text-center font-bold">नागरिकता नं. र जिल्ला / राहदानी नं.</th>
            <th className="w-[12%] border border-black px-1 py-1 text-center font-bold">साक्षीको सहिछाप</th>
            <th className="w-[21%] border border-black px-1 py-1 text-center font-bold">साक्षीको नाम, थर, ठेगाना</th>
            <th className="w-[14%] border border-black px-1 py-1 text-center font-bold">साक्षीको नागरिकता नं. र जिल्ला</th>
          </tr>
        </thead>
        <tbody>
          {f.founders.map((row, idx) => (
            <tr key={idx}>
              <td className="border border-black px-1 py-1 align-top">
                <div>नाम : {orDots(row.name)}</div>
                <div>ठेगाना : {orDots(row.addr)}</div>
                <div>फोन नं. : {orDots(row.phone)}</div>
                <div>दस्तखत : ............</div>
              </td>
              <td className="border border-black px-1 py-1 text-center align-top">{orDots(row.father)}</td>
              <td className="border border-black px-1 py-1 text-center align-top">{orDots(row.id)}</td>
              <td className="border border-black px-1 py-1 text-center align-top">............</td>
              <td className="border border-black px-1 py-1 align-top">
                <div>नाम : {orDots(row.witness_name)}</div>
                <div>ठेगाना : {orDots(row.witness_address)}</div>
              </td>
              <td className="border border-black px-1 py-1 text-center align-top">{orDots(row.witness_citizenship)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 text-[11px]">
        <div className="font-bold">मस्यौदाकार : अधिवक्ता {orDots(f.drafter_name)} &nbsp;&nbsp; प्र.प.नं. {orDots(f.drafter_license)}</div>
        <div>इति संवत् {orDots(f.draft_date)} शुभम् ।</div>
      </div>
    </Paper>
  );
}

/* ── Preview Part 3: संस्थापना निवेदन (दफा ४(१)) ─────────────── */
function PreviewApplication({ f }: { f: NpcForm }) {
  const rows: Array<[NpcFounderRow | undefined, NpcFounderRow | undefined, number]> = [];
  for (let i = 0; i < f.founders.length; i += 2) {
    rows.push([f.founders[i], f.founders[i + 1], i]);
  }
  return (
    <Paper id="app">
      <div className="text-[12.5px] font-bold leading-relaxed">
        <div>श्रीमान् रजिष्ट्रारज्यू,</div>
        <div>कम्पनी रजिष्ट्रारको कार्यालय,</div>
        <div>{orDots(f.ocr_address)} ।</div>
      </div>
      <div className="mt-4 text-right text-[12px] font-bold">मिति : {orDots(f.app_date)}</div>
      <div className="my-5 text-center text-[13.5px] font-bold underline underline-offset-4">
        विषय : मुनाफा वितरण नगर्ने कम्पनी संस्थापना गरी पाऊँ ।
      </div>
      <div className="mb-2 text-[12px]">महोदय,</div>
      <p className="mb-5 text-justify text-[12px] leading-[1.85]">
        हामीलाई &quot;{orDots(f.company_name_np)}&quot; नामको मुनाफा वितरण नगर्ने कम्पनी संस्थापना गर्ने इच्छा भएको हुँदा कम्पनी ऐन, 2063 को दफा 4 को उपदफा (1) बमोजिम कम्पनी संस्थापना गर्न तपसिल बमोजिमका कागजातहरु संलग्न राखी यो निवेदन पेश गरेका छौं । उक्त कम्पनी हाम्रो नाममा दर्ता गरी पाऊँ । हामी संचालकहरु कालोसूचीमा नपरेको जानकारी गराउँछौं ।
      </p>
      <div className="mb-1 text-[12px] font-bold underline">तपसिल :</div>
      <ol className="mb-5 list-decimal space-y-1 pl-6 text-[12px]">
        <li>प्रबन्धपत्र तथा नियमावली,</li>
        <li>संस्थापकहरुको नागरिकताको प्रमाणपत्रको प्रतिलिपि,</li>
        <li>उपर्युक्त व्यहोरा साँचो छ, झुट्टा ठहरे कानून बमोजिम सहँला बुझाउँला ।</li>
      </ol>
      <div className="mb-2 text-[12px] font-bold underline">निवेदकहरु :</div>
      <table className="w-full border-collapse border border-black text-[11px]">
        <tbody>
          {rows.map(([left, right, base]) => (
            <tr key={base}>
              <td className="w-1/2 border border-black px-3 py-2 align-top">
                {left && (
                  <>
                    <div>{base + 1}. नाम : {orDots(left.name)}</div>
                    <div>ठेगाना : {orDots(left.addr)}</div>
                    <div>फोन नं. : {orDots(left.phone)}</div>
                    <div>दस्तखत : ............</div>
                  </>
                )}
              </td>
              <td className="w-1/2 border border-black px-3 py-2 align-top">
                {right ? (
                  <>
                    <div>{base + 2}. नाम : {orDots(right.name)}</div>
                    <div>ठेगाना : {orDots(right.addr)}</div>
                    <div>फोन नं. : {orDots(right.phone)}</div>
                    <div>दस्तखत : ............</div>
                  </>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Paper>
  );
}

/* ── Main Exported Wizard Component ─────────────────────────── */
const STEP_TITLES = [
  { ne: "कम्पनी पहिचान र पूँजी", en: "Identity & Capital", icon: "building" },
  { ne: "उद्देश्य र कामहरु", en: "Objectives & Activities", icon: "file-text" },
  { ne: "संस्थापक र साक्षी तालिका", en: "Founders & Witnesses", icon: "users" },
  { ne: "मस्यौदाकार र प्रमाणिकरण", en: "Drafter & Execution", icon: "pen" },
];

export default function NonProfitCompany({
  onExit,
  initialDocId,
}: {
  onExit: () => void;
  initialDocId?: string | null;
}) {
  const { p, toast } = useApp();
  const [recordId, setRecordId] = useState<string>(initialDocId || `npc_${Date.now()}`);
  const [showIntro, setShowIntro] = useState(!initialDocId);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<NpcForm>(() => defaultForm());
  const [generating, setGenerating] = useState(false);

  const [showPreview, setShowPreview] = useState(true);
  const [sectionView, setSectionView] = useState<"all" | "moa" | "aoa" | "app">("all");
  const [zoom, setZoom] = useState(0.85);
  const [fitScreen, setFitScreen] = useState(true);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialDocId) {
      const existing = listNpcRecords().find((r) => r.id === initialDocId);
      if (existing) {
        setRecordId(existing.id);
        setForm({ ...defaultForm(), ...existing.data });
        setShowIntro(false);
        return;
      }
    }
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<NpcForm>;
        setForm((prev) => ({
          ...prev,
          ...parsed,
          founders:
            Array.isArray(parsed.founders) && parsed.founders.length >= 5
              ? parsed.founders
              : prev.founders,
        }));
      }
    } catch {
      /* ignore */
    }
  }, [initialDocId]);

  useEffect(() => {
    if (!fitScreen || !showPreview) return;
    const el = previewRef.current;
    if (!el) return;
    const compute = () => {
      const avail = Math.max(280, el.clientWidth - 32);
      setZoom(Number(Math.min(1.25, Math.max(0.38, avail / PAPER_W)).toFixed(2)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitScreen, showPreview, showIntro]);

  const set = (patch: Partial<NpcForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const persistRecord = (status: "draft" | "generated") => {
    upsertNpcRecord({
      id: recordId,
      company_name_np: form.company_name_np.trim() || "मुनाफा वितरण नगर्ने कम्पनी",
      company_name_en: form.company_name_en.trim() || "Non Profit Company",
      status,
      updated_at: new Date().toISOString(),
      data: form,
    });
  };

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      persistRecord("draft");
      toast(p("ड्राफ्ट सुरक्षित गरियो।", "Draft saved."), "ok");
    } catch {
      toast(p("ड्राफ्ट सुरक्षित गर्न सकिएन।", "Could not save draft."), "warn");
    }
  };

  const generateDocx = async () => {
    if (!form.company_name_np.trim() || !form.company_name_en.trim()) {
      toast(
        p("कृपया कम्पनीको नेपाली र अंग्रेजी दुवै नाम भर्नुहोस्।", "Please enter both Nepali and English company names."),
        "warn"
      );
      return;
    }
    setGenerating(true);
    try {
      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/non-profit-company/generate"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast(p(`डाउनलोड असफल: ${err?.error?.message || res.status}`, `Generation failed: ${err?.error?.message || res.status}`), "warn");
        return;
      }
      persistRecord("generated");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safe = form.company_name_en.trim().replace(/[^a-zA-Z0-9_-]+/g, "_");
      a.download = `Non_Profit_Company_Full_Pack_${safe || "doc"}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(p("DOCX फाइल डाउनलोड भयो।", ".docx downloaded successfully."), "ok");
    } catch {
      toast(p("नेटवर्क त्रुटि — फेरि प्रयास गर्नुहोस्।", "Network error — please try again."), "warn");
    } finally {
      setGenerating(false);
    }
  };

  if (showIntro) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={onExit}>
            {p("फर्कनुहोस्", "Back")}
          </Btn>
          <Badge tone="ok">{p("कम्पनी ऐन २०६३ · दफा १८(६), २०(४), ४(१)", "Companies Act 2063 · §18(6), §20(4), §4(1)")}</Badge>
        </div>
        <Card className="p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl grad-fill text-white">
              <Icon n="handshake" className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-[clamp(1.35rem,2.6vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
                {p("मुनाफा वितरण नगर्ने कम्पनी", "Non Profit Company")}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
                {p(
                  "कम्पनी ऐन, २०६३ को दफा १८(६), २०(४) र ४(१) बमोजिम पूरा प्रबन्धपत्र (दफा १–१७), नियमावली (परिच्छेद १–५, नियम १–३९) र संस्थापना निवेदन (Kalimati युनिकोड फन्टमा .docx डाउनलोड र प्रत्यक्ष पूर्वावलोकनसहित)।",
                  "Complete Non Profit Company registration pack (MOA §18(6), AOA §20(4), Application §4(1)) in Nepali Unicode with Kalimati font, live preview, and downloadable .docx."
                )}
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { n: "१", t: p("प्रबन्धपत्र (दफा १८(६))", "MOA (§18(6))"), d: p("दफा १–१७, उद्देश्य/काम, १५-दिने इजाजत शर्त र संस्थापक तालिका", "Sections 1–17, objectives/activities & founders table") },
              { n: "२", t: p("नियमावली (दफा २०(४))", "AOA (§20(4))"), d: p("परिच्छेद १–५, नियम १–३९, समाज कल्याण परिषद् र विघटन व्यवस्था", "Chapters 1–5, Rules 1–39 & founders table") },
              { n: "३", t: p("संस्थापना निवेदन (दफा ४(१))", "Application (§4(1))"), d: p("OCR निवेदन, तपसिल १–३ र ५ निवेदक दस्तखत तालिका", "OCR petition, list 1–3 & 5-founder signature grid") },
            ].map((item) => (
              <div key={item.n} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                <div className="text-[11px] font-bold text-[var(--brand-fg)]">{p(`भाग ${item.n}`, `Part ${item.n}`)}</div>
                <div className="mt-1 font-display text-[13.5px] font-extrabold text-[var(--ink)]">{item.t}</div>
                <div className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{item.d}</div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
            <span className="text-[12px] text-[var(--ks-muted)]">{p("चरणहरूः ४ · फन्टः Kalimati (.docx)", "4 steps · Font: Kalimati (.docx)")}</span>
            <Btn variant="primary" iconRight="arrow" onClick={() => { setShowIntro(false); setStep(0); }}>
              {p("अर्को चरण (Next)", "Next")}
            </Btn>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={() => setShowIntro(true)}>
            {p("परिचय", "Intro")}
          </Btn>
          <div>
            <h1 className="font-display text-[16px] font-extrabold text-[var(--ink)]">
              {p("मुनाफा वितरण नगर्ने कम्पनी", "Non Profit Company")}
            </h1>
            <p className="text-[11.5px] text-[var(--ks-muted)]">
              {p("दफा १८(६), २०(४), ४(१) · Kalimati", "§18(6), §20(4), §4(1) · Kalimati")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" variant="ghost" icon={showPreview ? "eye-off" : "eye"} onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? p("पूर्वावलोकन लुकाउनुहोस्", "Hide Preview") : p("पूर्वावलोकन देखाउनुहोस्", "Show Preview")}
          </Btn>
          <Btn size="sm" variant="ghost" icon="save" onClick={saveDraft}>
            {p("ड्राफ्ट सुरक्षित", "Save Draft")}
          </Btn>
        </div>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEP_TITLES.map((st, idx) => (
          <button
            key={idx}
            onClick={() => setStep(idx)}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all",
              step === idx ? "grad-fill border-transparent text-white shadow-sm" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--brand)]"
            )}
          >
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold", step === idx ? "bg-white/20" : "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]")}>
              {idx + 1}
            </span>
            <span className="min-w-0 truncate text-[12px] font-bold">{p(st.ne, st.en)}</span>
          </button>
        ))}
      </div>

      <div className={cn("grid gap-5", showPreview ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]" : "grid-cols-1")}>
        <Card className="space-y-4 p-5">
          {step === 0 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="कम्पनीको नाम (नेपालीमा) * (company_name_np)">
                <input className={inputCls} value={form.company_name_np} onChange={(e) => set({ company_name_np: e.target.value })} />
              </Field>
              <Field label="Company Name (English) * (company_name_en)">
                <input className={inputCls} value={form.company_name_en} onChange={(e) => set({ company_name_en: e.target.value })} />
              </Field>
              <Field label="रजिष्टर्ड कार्यालय (registered_address)">
                <input className={inputCls} value={form.registered_address} onChange={(e) => set({ registered_address: e.target.value })} />
              </Field>
              <Field label="OCR ठेगाना (ocr_address)">
                <input className={inputCls} value={form.ocr_address} onChange={(e) => set({ ocr_address: e.target.value })} />
              </Field>
              <Field label="निवेदन मिति (app_date)">
                <input className={inputCls} value={form.app_date} onChange={(e) => set({ app_date: e.target.value })} />
              </Field>
              <Field label="प्रारम्भिक पूँजी (initial_capital)">
                <input className={inputCls} value={form.initial_capital} onChange={(e) => set({ initial_capital: e.target.value })} />
              </Field>
              <Field label="सदस्यता शुल्क (membership_fee)">
                <input className={inputCls} value={form.membership_fee} onChange={(e) => set({ membership_fee: e.target.value })} />
              </Field>
              <Field label="संचालक संख्या (board_count)">
                <input className={inputCls} value={form.board_count} onChange={(e) => set({ board_count: e.target.value })} />
              </Field>
              <Field label="कार्यकाल वर्ष (board_tenure)">
                <input className={inputCls} value={form.board_tenure} onChange={(e) => set({ board_tenure: e.target.value })} />
              </Field>
              <div className="sm:col-span-2 grid gap-2 sm:grid-cols-5">
                {(["b1", "b2", "b3", "b4", "b5"] as const).map((k, idx) => (
                  <Field key={k} label={`प्रथम संचालक ${toNepaliDigits(idx + 1)} (${k})`}>
                    <input className={inputCls} value={form[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<NpcForm>)} />
                  </Field>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[13.5px] font-extrabold text-[var(--ink)]">
                    प्रबन्धपत्र दफा ४ — उद्देश्यहरु (क–ङ + थप)
                  </h2>
                  <Btn size="sm" variant="ghost" icon="plus" onClick={() => set({ objectives: [...form.objectives, ""] })}>
                    {p("उद्देश्य थप्नुहोस्", "Add Objective")}
                  </Btn>
                </div>
                {form.objectives.map((val, idx) => (
                  <div key={idx} className="flex gap-2">
                    <textarea
                      rows={2}
                      className={cn(inputCls, "flex-1")}
                      value={val}
                      onChange={(e) => {
                        const next = [...form.objectives];
                        next[idx] = e.target.value;
                        set({ objectives: next });
                      }}
                    />
                    {form.objectives.length > 1 && (
                      <button type="button" onClick={() => set({ objectives: form.objectives.filter((_, i) => i !== idx) })} className="rounded-lg border border-[var(--line)] px-2 text-[var(--ks-muted)] hover:text-[var(--crimson-fg)]">
                        <Icon n="trash" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <p className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-2.5 text-[11px] text-[var(--ks-muted)]">
                  <b>अनिवार्य दफा ४(३):</b> अनुमति वा इजाजत प्राप्त गरेको 15 दिनभित्र त्यस्तो अनुमति वा इजाजत पत्रको प्रतिलिपि कार्यालयमा पेश गरिनेछ । (स्वतः समावेश)
                </p>
              </div>
              <div className="space-y-2 border-t border-[var(--line)] pt-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[13.5px] font-extrabold text-[var(--ink)]">
                    प्रबन्धपत्र दफा ५ — कामहरु ((क)–(ज) र (1)–(6))
                  </h2>
                  <Btn size="sm" variant="ghost" icon="plus" onClick={() => set({ activities: [...form.activities, ""] })}>
                    {p("काम थप्नुहोस्", "Add Activity")}
                  </Btn>
                </div>
                {form.activities.map((val, idx) => (
                  <div key={idx} className="flex gap-2">
                    <textarea
                      rows={2}
                      className={cn(inputCls, "flex-1")}
                      value={val}
                      onChange={(e) => {
                        const next = [...form.activities];
                        next[idx] = e.target.value;
                        set({ activities: next });
                      }}
                    />
                    {form.activities.length > 1 && (
                      <button type="button" onClick={() => set({ activities: form.activities.filter((_, i) => i !== idx) })} className="rounded-lg border border-[var(--line)] px-2 text-[var(--ks-muted)] hover:text-[var(--crimson-fg)]">
                        <Icon n="trash" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-[13.5px] font-extrabold text-[var(--ink)]">
                    ५ संस्थापक र साक्षी तालिका (f1–f5 / w1–w5)
                  </h2>
                  <p className="text-[11px] text-[var(--ks-muted)]">
                    MOA दफा १७, AOA नियम ३९ र निवेदन दफा ४(१) मा स्वतः भरिन्छ ।
                  </p>
                </div>
              </div>
              {form.founders.map((row, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                  <div className="text-[11.5px] font-bold text-[var(--brand-fg)]">संस्थापक {toNepaliDigits(idx + 1)} (f{idx + 1} / w{idx + 1})</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input className={inputCls} value={row.name} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], name: e.target.value }; set({ founders: next }); }} placeholder="संस्थापकको नाम" />
                    <input className={inputCls} value={row.addr} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], addr: e.target.value }; set({ founders: next }); }} placeholder="ठेगाना" />
                    <input className={inputCls} value={row.phone} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], phone: e.target.value }; set({ founders: next }); }} placeholder="फोन नं." />
                    <input className={inputCls} value={row.father} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], father: e.target.value }; set({ founders: next }); }} placeholder="बाबु/पतिको नाम" />
                    <input className={inputCls} value={row.id} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], id: e.target.value }; set({ founders: next }); }} placeholder="नागरिकता नं. र जिल्ला / राहदानी नं." />
                    <input className={inputCls} value={row.witness_name} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], witness_name: e.target.value }; set({ founders: next }); }} placeholder="साक्षीको नाम" />
                    <input className={inputCls} value={row.witness_address} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], witness_address: e.target.value }; set({ founders: next }); }} placeholder="साक्षीको ठेगाना" />
                    <input className={inputCls} value={row.witness_citizenship} onChange={(e) => { const next = [...form.founders]; next[idx] = { ...next[idx], witness_citizenship: e.target.value }; set({ founders: next }); }} placeholder="साक्षीको नागरिकता नं. र जिल्ला" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="मस्यौदाकार अधिवक्ताको नाम (drafter_name)">
                <input className={inputCls} value={form.drafter_name} onChange={(e) => set({ drafter_name: e.target.value })} />
              </Field>
              <Field label="प्र.प.नं. (drafter_license)">
                <input className={inputCls} value={form.drafter_license} onChange={(e) => set({ drafter_license: e.target.value })} />
              </Field>
              <Field label="इति संवत् / मिति (draft_date)">
                <input className={inputCls} value={form.draft_date} onChange={(e) => set({ draft_date: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="कानूनी नोट / टिप्पणी (वैकल्पिक)">
                  <textarea rows={3} className={inputCls} value={form.legal_boilerplate_note} onChange={(e) => set({ legal_boilerplate_note: e.target.value })} />
                </Field>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn size="sm" variant="ghost" icon="arrow-left" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {p("अघिल्लो (Back)", "Back")}
            </Btn>
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" variant="ghost" icon="save" onClick={saveDraft}>
                {p("ड्राफ्ट सुरक्षित", "Save Draft")}
              </Btn>
              {step < STEP_TITLES.length - 1 ? (
                <Btn size="sm" variant="primary" iconRight="arrow" onClick={() => setStep((s) => Math.min(STEP_TITLES.length - 1, s + 1))}>
                  {p("अर्को (Next)", "Next")}
                </Btn>
              ) : (
                <Btn size="sm" variant="primary" icon="download" disabled={generating} onClick={() => void generateDocx()}>
                  {generating ? p("बन्दैछ…", "Generating…") : p("डाउनलोड .docx", "Generate & Download .docx")}
                </Btn>
              )}
            </div>
          </div>
        </Card>

        {showPreview && (
          <Card className="flex flex-col overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: "moa", label: "MOA" },
                  { id: "aoa", label: "AOA" },
                  { id: "app", label: p("निवेदन", "Application") },
                  { id: "all", label: p("सबै", "All Pages") },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setSectionView(tab.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all",
                      sectionView === tab.id ? "grad-fill text-white" : "border border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => { setFitScreen(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]" title="Zoom Out">−</button>
                <button onClick={() => { setFitScreen(false); setZoom(1); }} className="min-w-[50px] rounded-lg border border-[var(--line)] px-2 py-1 text-center font-mono text-[11px] font-bold hover:border-[var(--brand)]" title="Reset 100%">{Math.round(zoom * 100)}%</button>
                <button onClick={() => { setFitScreen(false); setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]" title="Zoom In">+</button>
                <button onClick={() => setFitScreen((v) => !v)} className={cn("ml-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold", fitScreen ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]" : "border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]")} title="Screen Fit">
                  {p("स्क्रिन फिट", "Screen Fit")}
                </button>
              </div>
            </div>
            <div ref={previewRef} className="max-h-[78vh] flex-1 overflow-auto bg-[color-mix(in_srgb,var(--ink)_6%,var(--bg))] p-4">
              <div style={{ transform: `scale(${zoom})`, transformOrigin: "top center", width: `${PAPER_W}px`, margin: "0 auto" }}>
                {(sectionView === "all" || sectionView === "moa") && <PreviewMoa f={form} />}
                {(sectionView === "all" || sectionView === "aoa") && <PreviewAoa f={form} />}
                {(sectionView === "all" || sectionView === "app") && <PreviewApplication f={form} />}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

/* ── Admin Console Controls (scoped strictly to Non Profit Company) ── */
export function NonProfitAdminPanel() {
  const { p, toast, navigate } = useApp();
  const [cfg, setCfg] = useState<NpcConfig>(() => getNpcConfig());
  const [records, setRecords] = useState<NpcRecord[]>(() => listNpcRecords());

  const save = () => {
    saveNpcConfig(cfg);
    toast(p("Non Profit Company सेटिङ सुरक्षित भयो।", "Non Profit Company settings saved."), "ok");
  };

  return (
    <Card className="space-y-4 border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">
            {p("मुनाफा वितरण नगर्ने कम्पनी (Company Setup)", "Non Profit Company (Company Setup)")}
          </h3>
          <p className="text-[11.5px] text-[var(--ks-muted)]">
            {p(
              "Private Company MOA & AOA (प्रवन्धपत्र / नियमावली) भित्र देखिने कार्ड र डिफल्ट मानहरू",
              "Scoped strictly inside Private Company MOA & AOA → Company Setup"
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = { ...cfg, enabled: !cfg.enabled };
            setCfg(next);
            saveNpcConfig(next);
            toast(next.enabled ? p("कार्ड सक्षम गरियो।", "Card enabled.") : p("कार्ड लुकाइयो।", "Card hidden."), "ok");
          }}
          className={cn("relative h-6 w-11 rounded-full transition-colors", cfg.enabled ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")}
          aria-label="Toggle Non Profit Company card"
        >
          <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", cfg.enabled ? "left-[22px]" : "left-0.5")} />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="ocr_address">
          <input className={inputCls} value={cfg.ocr_address} onChange={(e) => setCfg({ ...cfg, ocr_address: e.target.value })} />
        </Field>
        <Field label="initial_capital">
          <input className={inputCls} value={cfg.initial_capital} onChange={(e) => setCfg({ ...cfg, initial_capital: e.target.value })} />
        </Field>
        <Field label="membership_fee">
          <input className={inputCls} value={cfg.membership_fee} onChange={(e) => setCfg({ ...cfg, membership_fee: e.target.value })} />
        </Field>
        <Field label="board_count">
          <input className={inputCls} value={cfg.board_count} onChange={(e) => setCfg({ ...cfg, board_count: e.target.value })} />
        </Field>
        <Field label="board_tenure">
          <input className={inputCls} value={cfg.board_tenure} onChange={(e) => setCfg({ ...cfg, board_tenure: e.target.value })} />
        </Field>
        <Field label="drafter_name">
          <input className={inputCls} value={cfg.drafter_name} onChange={(e) => setCfg({ ...cfg, drafter_name: e.target.value })} />
        </Field>
        <Field label="drafter_license">
          <input className={inputCls} value={cfg.drafter_license} onChange={(e) => setCfg({ ...cfg, drafter_license: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="legal_boilerplate_note">
            <input className={inputCls} value={cfg.legal_boilerplate_note} onChange={(e) => setCfg({ ...cfg, legal_boilerplate_note: e.target.value })} />
          </Field>
        </div>
      </div>

      <div className="flex justify-end">
        <Btn size="sm" variant="primary" icon="save" onClick={save}>
          {p("डिफल्ट सुरक्षित", "Save Defaults")}
        </Btn>
      </div>

      <div className="border-t border-[var(--line)] pt-4">
        <p className="mb-2 text-[12px] font-bold text-[var(--ink)]">
          {p("सुरक्षित / तयार गरिएका अभिलेखहरू", "Submitted / Generated Records")} ({records.length})
        </p>
        <Table head={[p("कम्पनी", "Company"), p("स्थिति", "Status"), p("मिति", "Updated"), ""]}>
          {records.map((r) => (
            <tr key={r.id} className="border-b border-[var(--line)] last:border-0">
              <td className="px-3 py-2 text-[12px]">
                <div className="font-semibold text-[var(--ink)]">{r.company_name_np}</div>
                <div className="text-[10.5px] text-[var(--ks-muted)]">{r.company_name_en}</div>
              </td>
              <td className="px-3 py-2">
                <Badge tone={r.status === "generated" ? "ok" : "muted"}>{r.status}</Badge>
              </td>
              <td className="px-3 py-2 text-[11px] text-[var(--ks-muted)]">
                {new Date(r.updated_at).toLocaleDateString()}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => navigate(`/app/wizard?svc=company-registration&mode=non-profit&doc=${r.id}`)}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:border-[var(--admin)] hover:text-[var(--admin-fg)]"
                    title="View / Edit"
                  >
                    <Icon n="pen" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(p("यो अभिलेख मेटाउने?", "Delete this record?"))) {
                        deleteNpcRecord(r.id);
                        setRecords(listNpcRecords());
                        toast(p("अभिलेख मेटाइयो।", "Record deleted."), "ok");
                      }
                    }}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]"
                    title="Delete"
                  >
                    <Icon n="trash" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {records.length === 0 && (
            <tr>
              <td colSpan={4} className="px-3 py-4 text-center text-[11.5px] text-[var(--ks-muted)]">
                {p("अहिलेसम्म कुनै अभिलेख छैन।", "No Non Profit Company records yet.")}
              </td>
            </tr>
          )}
        </Table>
      </div>
    </Card>
  );
}
