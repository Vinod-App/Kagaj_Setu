"use client";
/* ══════════════════════════════════════════════════════════════
   Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)
   Companies Act 2063 — Schedule-15 (AOA), Schedule-11 (MOA),
   and Schedule-1 (Incorporation Application).

   Strictly isolated:
   - Own localStorage keys (ks:config/draft/docs:public-company-moa-aoa:v1)
   - Own API endpoint (/api/v1/public-company-moa-aoa/generate)
   - Kalimati Unicode preview & .docx fidelity
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";

const CONFIG_KEY = "ks:config:public-company-moa-aoa:v1";
const DRAFT_KEY = "ks:draft:public-company-moa-aoa:v1";
const DOCS_KEY = "ks:docs:public-company-moa-aoa:v1";
const KALIMATI_FONT = "'Kalimati', 'Noto Sans Devanagari', 'Mangal', sans-serif";
const NEPALI_KHA = ["क", "ख", "ग", "घ", "ङ", "च", "छ", "ज", "झ", "ञ", "ट", "ठ"];

export interface PublicCompanyFounder {
  name: string;
  addr: string;
  phone: string;
  email: string;
  father: string;
  id: string;
  shares: string;
  witness_name: string;
  witness_addr: string;
  witness_id: string;
}

export interface PublicCompanyForm {
  company_name_np: string;
  company_name_en: string;
  district: string;
  muni_ward: string;
  nature_of_business: string;
  ocr_address: string;
  app_date: string;
  draft_bs: string;

  authorized_capital: string;
  share_par_value: string;
  auth_ordinary_shares: string;
  auth_preference_shares: string;
  issued_capital: string;
  issued_ordinary_shares: string;
  issued_preference_shares: string;
  paid_up_capital: string;
  public_ordinary_pct: string;
  public_preference_pct: string;
  share_class_a: string;
  share_class_b: string;
  rule_8_variation: string;
  pref_share_details: string;
  min_founder_shares: string;
  share_cert_signers: string;
  buyback_details: string;
  debenture_details: string;
  inspection_notice_days: string;
  restrict_a: string;
  restrict_b: string;
  restrict_c: string;

  obj_a: string;
  obj_b: string;
  obj_c: string;
  obj_d: string;
  moa_12_extra: string;
  agm_first_months: string;
  agm_next_months: string;
  agm_notice_days: string;
  egm_notice_days: string;
  adjourned_agm_days: string;
  adjourned_pub_days: string;
  rule_20_other: string;
  rule_21_special: string;
  quorum_pct: string;
  quorum_count: string;

  board_total_count: string;
  board_independent_count: string;
  board_tenure_years: string;
  min_director_shares: string;
  board_members: string[];
  rule_30_reappoint: string;
  rule_31_special: string;
  rule_33_duties: string;
  rule_37_caller: string;
  rule_41_audit_comm: string;
  copy_fee_doc: string;
  copy_fee_agm: string;
  copy_fee_board: string;
  copy_fee_share_cert: string;
  copy_fee_reg: string;
  rule_49_special_biz: string;
  rule_50_other: string;

  founders: PublicCompanyFounder[];
}

export interface PublicCompanyConfig {
  enabled: boolean;
  ocr_address: string;
  share_par_value: string;
  agm_first_months: string;
  agm_next_months: string;
  agm_notice_days: string;
  egm_notice_days: string;
  quorum_pct: string;
  quorum_count: string;
  board_total_count: string;
  board_independent_count: string;
  board_tenure_years: string;
  copy_fee_doc: string;
  copy_fee_agm: string;
  copy_fee_board: string;
  copy_fee_share_cert: string;
  copy_fee_reg: string;
}

export interface SavedPublicCompanyDoc {
  id: string;
  title: string;
  company_name_np: string;
  company_name_en: string;
  status: "draft" | "generated";
  updated_at: string;
  data: PublicCompanyForm;
}

const DEFAULT_CONFIG: PublicCompanyConfig = {
  enabled: true,
  ocr_address: "त्रिपुरेश्वर, काठमाडौं",
  share_par_value: "१००",
  agm_first_months: "१२",
  agm_next_months: "६",
  agm_notice_days: "२१",
  egm_notice_days: "१५",
  quorum_pct: "५१",
  quorum_count: "३",
  board_total_count: "७",
  board_independent_count: "१",
  board_tenure_years: "४",
  copy_fee_doc: "५००",
  copy_fee_agm: "५०",
  copy_fee_board: "५०",
  copy_fee_share_cert: "१००",
  copy_fee_reg: "५०",
};

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, val: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

export function getPublicCompanyConfig(): PublicCompanyConfig {
  return { ...DEFAULT_CONFIG, ...safeRead<Partial<PublicCompanyConfig>>(CONFIG_KEY, {}) };
}

export function savePublicCompanyConfig(cfg: PublicCompanyConfig): void {
  safeWrite(CONFIG_KEY, cfg);
}

export function listSavedPublicCompanyDocs(): SavedPublicCompanyDoc[] {
  return safeRead<SavedPublicCompanyDoc[]>(DOCS_KEY, []);
}

export function upsertSavedPublicCompanyDoc(doc: SavedPublicCompanyDoc): void {
  const all = listSavedPublicCompanyDocs().filter((d) => d.id !== doc.id);
  safeWrite(DOCS_KEY, [doc, ...all]);
}

export function deleteSavedPublicCompanyDoc(id: string): void {
  safeWrite(DOCS_KEY, listSavedPublicCompanyDocs().filter((d) => d.id !== id));
}

function emptyFounder(): PublicCompanyFounder {
  return {
    name: "",
    addr: "",
    phone: "",
    email: "",
    father: "",
    id: "",
    shares: "",
    witness_name: "",
    witness_addr: "",
    witness_id: "",
  };
}

function defaultForm(cfg = getPublicCompanyConfig()): PublicCompanyForm {
  return {
    company_name_np: "",
    company_name_en: "",
    district: "काठमाडौं",
    muni_ward: "",
    nature_of_business: "",
    ocr_address: cfg.ocr_address,
    app_date: "२०८३ साल पुस १७ गते",
    draft_bs: "२०८३ साल पुस १७ गते रोज ... शुभम्",

    authorized_capital: "",
    share_par_value: cfg.share_par_value,
    auth_ordinary_shares: "",
    auth_preference_shares: "०",
    issued_capital: "",
    issued_ordinary_shares: "",
    issued_preference_shares: "०",
    paid_up_capital: "",
    public_ordinary_pct: "३०",
    public_preference_pct: "०",
    share_class_a: "साधारण शेयर (एक शेयर एक मत)",
    share_class_b: "अग्राधिकार शेयर (ऐन बमोजिम)",
    rule_8_variation: "सम्बन्धित वर्गका कम्तीमा ७५ प्रतिशत शेयरधनीहरूको लिखित स्वीकृति वा विशेष प्रस्ताव आवश्यक हुनेछ।",
    pref_share_details: "जारी हुने अवस्था आएमा साधारण सभाको विशेष प्रस्तावद्वारा ऐन बमोजिम निर्धारण गरिनेछ।",
    min_founder_shares: "१००",
    share_cert_signers: "कम्तीमा एक जना सञ्चालक र प्रमुख कार्यकारी अधिकृत वा कम्पनी सचिव",
    buyback_details: "कम्पनी ऐन, २०६३ को दफा ६१ बमोजिम विशेष प्रस्ताव पारित गरी खरिद गर्न सकिनेछ।",
    debenture_details: "कम्पनी ऐन, २०६३ बमोजिम जारी पूँजी पूर्ण चुक्ता भएपछि मात्र डिबेञ्चर जारी गर्न सकिनेछ।",
    inspection_notice_days: "७",
    restrict_a: "ऐनमा उल्लेख भए बाहेक अन्य बन्देज छैन।",
    restrict_b: "सूचीकृत भएपछि प्रचलित धितोपत्र कानून बमोजिम हुनेछ।",
    restrict_c: "संस्थापक शेयर लक-इन अवधि प्रचलित कानून बमोजिम रहनेछ।",

    obj_a: "",
    obj_b: "",
    obj_c: "",
    obj_d: "",
    moa_12_extra: "प्रचलित कानून बमोजिम आवश्यक पर्ने अतिरिक्त व्यवस्थाहरू।",
    agm_first_months: cfg.agm_first_months,
    agm_next_months: cfg.agm_next_months,
    agm_notice_days: cfg.agm_notice_days,
    egm_notice_days: cfg.egm_notice_days,
    adjourned_agm_days: "७",
    adjourned_pub_days: "७",
    rule_20_other: "साधारण सभाले आवश्यक ठानेका अन्य विषयहरू।",
    rule_21_special: "कम्पनी ऐन, २०६३ को दफा ८३ बमोजिमका विषयहरू।",
    quorum_pct: cfg.quorum_pct,
    quorum_count: cfg.quorum_count,

    board_total_count: cfg.board_total_count,
    board_independent_count: cfg.board_independent_count,
    board_tenure_years: cfg.board_tenure_years,
    min_director_shares: "१००",
    board_members: ["", "", "", ""],
    rule_30_reappoint: "पुनः नियुक्त वा निर्वाचित हुन सक्नेछ।",
    rule_31_special: "ऐन र निर्वाचन निर्देशिका बमोजिम हुनेछ।",
    rule_33_duties: "कम्पनीको नीतिगत निर्णय, बजेट स्वीकृति र संस्थागत सुशासन कायम गर्ने।",
    rule_37_caller: "सञ्चालक समितिको अध्यक्ष वा अध्यक्षको निर्देशनमा कम्पनी सचिवले बोलाउनेछ।",
    rule_41_audit_comm: "कम्पनी ऐन, २०६३ को दफा १६४ बमोजिम कम्तीमा ३ सदस्यीय लेखापरीक्षण समिति गठन गरिनेछ।",
    copy_fee_doc: cfg.copy_fee_doc,
    copy_fee_agm: cfg.copy_fee_agm,
    copy_fee_board: cfg.copy_fee_board,
    copy_fee_share_cert: cfg.copy_fee_share_cert,
    copy_fee_reg: cfg.copy_fee_reg,
    rule_49_special_biz: "सम्बन्धित नियमनकारी निकायको निर्देशन बमोजिम लागू हुनेछ।",
    rule_50_other: "प्रचलित कानून बमोजिम हुने।",

    founders: [emptyFounder(), emptyFounder(), emptyFounder(), emptyFounder()],
  };
}

const valOrDot = (s: string | undefined, fb = "............") => (s && s.trim() ? s.trim() : fb);

function PublicCompanyPreview({
  form,
  section,
}: {
  form: PublicCompanyForm;
  section: "aoa" | "moa" | "app" | "all";
}) {
  const showAoa = section === "all" || section === "aoa";
  const showMoa = section === "all" || section === "moa";
  const showApp = section === "all" || section === "app";
  const boardText = (form.board_members.length ? form.board_members : ["", "", "", ""])
    .map((m, i) => `(${NEPALI_KHA[i] ?? i + 1}) ${valOrDot(m)}`)
    .join(" ");

  const renderFoundersTable = () => (
    <table className="mt-3 w-full border-collapse border border-black text-[9.5px] leading-snug">
      <thead>
        <tr className="bg-[#f0f0f0]">
          <th className="w-[25%] border border-black p-1.5 text-center">संस्थापकको नाम, ठेगाना र सहिछाप</th>
          <th className="w-[13%] border border-black p-1.5 text-center">बाबु/पतिको नाम</th>
          <th className="w-[16%] border border-black p-1.5 text-center">नागरिकता नं. र जिल्ला / विदेशी भए राहदानी नं.</th>
          <th className="w-[12%] border border-black p-1.5 text-center">लिन कबुल गरेको शेयर संख्या</th>
          <th className="w-[21%] border border-black p-1.5 text-center">साक्षीको नाम, थर, ठेगाना र सहिछाप</th>
          <th className="w-[13%] border border-black p-1.5 text-center">साक्षीको नागरिकता नं. र जिल्ला</th>
        </tr>
      </thead>
      <tbody>
        {form.founders.map((f, i) => (
          <tr key={i} className="align-top">
            <td className="border border-black p-1.5">
              <div>द. ...............</div>
              <div>नाम : {valOrDot(f.name)}</div>
              <div>ठेगाना : {valOrDot(f.addr)}</div>
              <div>फोन/फ्याक्स : {valOrDot(f.phone)}</div>
              <div>इमेल/पो.ब.नं. : {valOrDot(f.email)}</div>
              <div>बा. .... दा. ....</div>
            </td>
            <td className="border border-black p-1.5 text-center">{valOrDot(f.father)}</td>
            <td className="border border-black p-1.5 text-center">{valOrDot(f.id)}</td>
            <td className="border border-black p-1.5 text-center">{valOrDot(f.shares)}</td>
            <td className="border border-black p-1.5">
              <div>द. ...............</div>
              <div>नाम : {valOrDot(f.witness_name)}</div>
              <div>ठेगाना : {valOrDot(f.witness_addr)}</div>
              <div>बा. .... दा. ....</div>
            </td>
            <td className="border border-black p-1.5 text-center">{valOrDot(f.witness_id)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div
      className="mx-auto w-[794px] space-y-6 bg-white p-10 text-[11px] leading-[1.6] text-black shadow-lg"
      style={{ fontFamily: KALIMATI_FONT }}
    >
      {showAoa && (
        <section className="space-y-1.5 text-justify">
          <div className="mb-3 text-center">
            <p className="font-bold">अनुसूची-15</p>
            <p className="font-bold">(दफा 20 को उपदफा (4) सँग सम्बन्धित)</p>
            <p>पब्लिक लिमिटेड कम्पनीको नियमावलीको ढाँचा</p>
            <p>कम्पनी ऐन, 2063 अन्तर्गत संस्थापित</p>
            <h2 className="mt-1.5 text-[14.5px] font-bold">
              {valOrDot(form.company_name_np)} पब्लिक लिमिटेड कम्पनीको नियमावली
            </h2>
          </div>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 1 : प्रारम्भिक</h3>
          <p><strong>1. कम्पनीको नाम :</strong> यस कम्पनीको नाम {valOrDot(form.company_name_np)} हुनेछ । जसलाई अंग्रेजीमा {valOrDot(form.company_name_en)} भनिनेछ ।</p>
          <p><strong>2. कम्पनीको रजिष्टर्ड कार्यालय :</strong> यस कम्पनीको रजिष्टर्ड कार्यालय {valOrDot(form.district)} जिल्ला {valOrDot(form.muni_ward)} मा रहनेछ ।</p>
          <p><strong>3. परिभाषा :</strong> विषय वा प्रसङ्गले अर्को अर्थ नलागेमा यस नियमावलीमा; (क) "ऐन" भन्नाले कम्पनी ऐन, 2063 सम्झनु पर्छ । (ख) "कार्यालय" भन्नाले कम्पनी रजिष्ट्रारको कार्यालय सम्झनु पर्छ । (ग) "कम्पनी" भन्नाले {valOrDot(form.company_name_np)} लिमिटेड सम्झनु पर्छ । (घ) "पदाधिकारी" भन्नाले कम्पनीको सञ्चालक, कार्यकारी प्रमुख, प्रबन्धक, कम्पनी सचिव, लिक्वीडेटर वा विभागीय जिम्मेवारी लिने कुनै कर्मचारी समेत सम्झनु पर्छ । (ङ) "सभा" भन्नाले कम्पनीको साधारण सभा सम्झनु पर्छ ।</p>
          <p><strong>4. कम्पनीको उद्देश्य :</strong> कम्पनीको उद्देश्य प्रबन्धपत्रको दफा 4 मा उल्लेख भए बमोजिम हुनेछ ।</p>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 2 : शेयर पूँजी तथा ऋण</h3>
          <p><strong>5. शेयरको अंकित मूल्य :</strong> यस कम्पनीको शेयरको अंकित मूल्य रु. {valOrDot(form.share_par_value, "१००")} हुनेछ ।</p>
          <p><strong>6. शेयरमा लियन रहने कुरा :</strong> शेयरधनीहरूले कम्पनीलाई तिर्न बाँकी रहेको शेयर वापतको रकम वा कम्पनीलाई कानून बमोजिम बुझाउनु पर्ने बाँकी रकम बापत निजहरुका नाममा दर्ता भएको शेयर र सो बापत बाँडिने लाभांशमा कम्पनीको लियन वा दावी रहनेछ ।</p>
          <p><strong>7. विभिन्न वर्गका शेयरहरु :</strong> (क) {valOrDot(form.share_class_a)} (ख) {valOrDot(form.share_class_b)} ।</p>
          <p><strong>8. अधिकारमा हेरफेर :</strong> {valOrDot(form.rule_8_variation)}</p>
          <p><strong>9. अग्राधिकार शेयर :</strong> (क)–(ञ) ऐन बमोजिम खुलाइनेछ । विवरण : {valOrDot(form.pref_share_details)}</p>
          <p><strong>10. संस्थापकले लिनु पर्ने शेयर :</strong> कम्पनीको संस्थापक हुन {valOrDot(form.min_founder_shares, "१००")} कित्ता शेयर लिएको हुनु पर्नेछ ।</p>
          <p><strong>11. भुक्तानीको माग तथा शेयर जफत :</strong> कम्पनीले आवश्यकतानुसार शेयर वापतको रकमको भुक्तानी माग गर्नेछ । अन्य कुरा ऐन बमोजिम हुनेछ ।</p>
          <p><strong>12. शेयर बिक्री वा धितोबन्धक :</strong> (1) चल सम्पत्ति सरह बिक्री वा धितोबन्धक राख्न सक्नेछ । (2) दाखिल खारेज ऐन बमोजिम हुनेछ ।</p>
          <p><strong>13. शेयरको प्रमाण पत्र :</strong> दस्तखत गर्ने पदाधिकारीहरू : {valOrDot(form.share_cert_signers)}</p>
          <p><strong>14. शेयर पूँजी हेरफेर :</strong> साधारण सभाबाट प्रस्ताव पारित गरी ऐन बमोजिम हेरफेर गर्न सकिनेछ ।</p>
          <p><strong>15. आफ्नो शेयर आफैले खरिद :</strong> {valOrDot(form.buyback_details)}</p>
          <p><strong>16. ऋण वा डिबेञ्चर :</strong> जारी पूँजी पूर्ण चुक्ता नभएसम्म डिबेञ्चर उठाउन सक्ने छैन । विवरण : {valOrDot(form.debenture_details)}</p>
          <p><strong>17. दर्ता किताबको निरीक्षण :</strong> सूचना पाटीमा {valOrDot(form.inspection_notice_days, "७")} दिन अगावै सूचना टाँस गरी वर्षमा ४५ दिनमा नबढाई एक पटकमा बढीमा ३० दिन बन्द गर्न सक्नेछ ।</p>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 3 : साधारण सभा</h3>
          <p><strong>18. साधारण सभा :</strong> (1) वार्षिक / विशेष साधारण सभा । (2) प्रथम वार्षिक साधारण सभा कारोबार स्वीकृति पाएको {valOrDot(form.agm_first_months, "१२")} महिनाभित्र र पछिल्ला आर्थिक वर्ष समाप्त भएको {valOrDot(form.agm_next_months, "६")} महिनाभित्र । (3) वार्षिक कम्तीमा {valOrDot(form.agm_notice_days, "२१")} दिन र विशेष कम्तीमा {valOrDot(form.egm_notice_days, "१५")} दिन अगावै सूचना । (6) गणपूरक संख्या नपुगेमा कम्तीमा {valOrDot(form.adjourned_agm_days, "७")} दिनको म्याद दिई {valOrDot(form.adjourned_pub_days, "७")} दिन अघि राष्ट्रिय दैनिकमा प्रकाशन गरिनेछ ।</p>
          <p><strong>19. साधारण सभाको कार्यविधि :</strong> (1)–(10) अध्यक्ष, गणपूरक संख्या, विशेष प्रस्ताव ७५%, निर्णायक मत, कार्यविधि ।</p>
          <p><strong>20. साधारण सभामा पेश गर्ने अन्य विषय :</strong> {valOrDot(form.rule_20_other)}</p>
          <p><strong>21. विशेष प्रस्ताव :</strong> {valOrDot(form.rule_21_special)}</p>
          <p><strong>22. विशेष साधारण सभा :</strong> ऐन बमोजिम बोलाउन सकिनेछ ।</p>
          <p><strong>23. गणपूरक संख्या :</strong> कुल शेयर संख्याको कम्तीमा {valOrDot(form.quorum_pct, "५१")} प्रतिशत प्रतिनिधित्व हुने गरी कम्तीमा {valOrDot(form.quorum_count, "३")} जना शेयरधनीहरू उपस्थित हुनुपर्नेछ । पुनः बोलाइएको सभामा २५% शेयर र कम्तीमा ३ जना शेयरधनी ।</p>
          <p><strong>24. प्रोक्सी मत :</strong> (1)–(5) ऐन बमोजिम प्रतिनिधि नियुक्त गर्न सकिनेछ ।</p>
          <p><strong>25. मतदान :</strong> (1)–(5) प्रत्येक शेयर वापत एक मत अधिकार हुनेछ ।</p>
          <p><strong>26. निर्णय विवरणको अभिलेख :</strong> (1)–(2) छुट्टै अभिलेख राखी कार्यालय समयमा निरीक्षण गर्न दिइनेछ ।</p>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 4 : सञ्चालक समिति</h3>
          <p><strong>27. सञ्चालक समितिको गठन :</strong> कुल {valOrDot(form.board_total_count, "७")} जना ({valOrDot(form.board_independent_count, "१")} स्वतन्त्र), कार्यकाल {valOrDot(form.board_tenure_years, "४")} वर्ष । प्रथम सञ्चालक समिति : {boardText} ।</p>
          <p><strong>28. न्यूनतम शेयर संख्या :</strong> {valOrDot(form.min_director_shares, "१००")} कित्ता (स्वतन्त्र/संस्थागत प्रतिनिधि बाहेक) ।</p>
          <p><strong>29. स्वतन्त्र र व्यवसायिक सञ्चालक :</strong> (1)–(4) योग्यता र तीन गुणा बढी नाम पेश गरी नियुक्ति ।</p>
          <p><strong>30. पुनः नियुक्ति :</strong> {valOrDot(form.rule_30_reappoint)}</p>
          <p><strong>31. नियुक्ति सम्बन्धी खास व्यवस्था :</strong> {valOrDot(form.rule_31_special)}</p>
          <p><strong>32. पारिश्रमिक, भत्ता र सुविधा :</strong> (1)–(3) साधारण सभाले तोके बमोजिम हुनेछ ।</p>
          <p><strong>33. काम कर्तव्य र अधिकारहरु :</strong> {valOrDot(form.rule_33_duties)}</p>
          <p><strong>34. अधिकार प्रत्यायोजन :</strong> (1)–(2) विषय र उपसमिति खुलाइनेछ ।</p>
          <p><strong>35. प्रबन्ध सञ्चालक :</strong> (1)–(3) नियुक्ति, कर्तव्य र करार ।</p>
          <p><strong>36. प्रमुख कार्यकारी अधिकृत :</strong> (1)–(3) नियुक्ति, कर्तव्य र करार ।</p>
          <p><strong>37. बैठक कसले बोलाउने :</strong> {valOrDot(form.rule_37_caller)}</p>
          <p><strong>38. बैठक कार्यविधि :</strong> (1)–(8) २५% मागमा १५ दिनभित्र, ५१% गणपूरक संख्या, बहुमत र निर्णायक मत ।</p>
          <p><strong>39. निर्णयको अभिलेख :</strong> (1)–(3) कम्तीमा ५१% उपस्थित सञ्चालकको सही ।</p>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 5 : हिसाबकिताब, लेखा तथा लेखापरीक्षण</h3>
          <p><strong>40. हिसाबकिताब, लेखा र लेखापरीक्षण :</strong> (1)–(6) लेखा मापदण्ड अनुरुप, लेखापरीक्षक नियुक्ति १५ दिनभित्र जानकारी ।</p>
          <p><strong>41. लेखापरीक्षण समिति :</strong> {valOrDot(form.rule_41_audit_comm)}</p>

          <h3 className="pt-2 text-center font-bold">परिच्छेद - 6 : विविध</h3>
          <p><strong>42. लाभांश :</strong> ४५ दिनभित्र वितरण, नगरेमा १०% ब्याज ।</p>
          <p><strong>43. सूचना :</strong> विद्युतीय वा अन्य माध्यमबाट ।</p>
          <p><strong>44. कम्पनी सचिव :</strong> नियुक्ति, पदावधि, सेवा शर्त र कर्तव्य ।</p>
          <p><strong>45. कम्पनीको छाप :</strong> (1)–(2) जिम्मा र अनधिकृत प्रयोग दायित्व ।</p>
          <p><strong>46. प्रतिलिपि दस्तुर :</strong> (1) प्रमुख लिखत रु. {valOrDot(form.copy_fee_doc, "५००")} । (2) साधारण सभा निर्णय प्रति पृष्ठ रु. {valOrDot(form.copy_fee_agm, "५०")} । (3) सञ्चालक समिति निर्णय प्रति पृष्ठ रु. {valOrDot(form.copy_fee_board, "५०")} । (4) शेयर प्रमाणपत्र रु. {valOrDot(form.copy_fee_share_cert, "१००")} । (5) दर्ता किताब प्रति पृष्ठ रु. {valOrDot(form.copy_fee_reg, "५०")} ।</p>
          <p><strong>47. कम्पनी गाभिने कुरा :</strong> (1)–(2) विशेष प्रस्ताव पारित गरी ऐन बमोजिम ।</p>
          <p><strong>48. कम्पनीको खारेजी :</strong> (1)–(3) विशेष प्रस्ताव पारित गरी खारेजी ।</p>
          <p><strong>49. खास व्यवसायको विशेष व्यवस्था :</strong> {valOrDot(form.rule_49_special_biz)}</p>
          <p><strong>50. अन्य आवश्यक कुराहरु :</strong> {valOrDot(form.rule_50_other)}</p>
          <p><strong>51. संशोधन लागू हुने अवस्था :</strong> कार्यालयमा अभिलेख भएपछि मात्र मान्य ।</p>
          <p><strong>52. बाझिएको हदसम्म अमान्य :</strong> ऐन वा प्रबन्धपत्रसँग बाझिएमा स्वतः बदर ।</p>
          <p><strong>53. संस्थापक उद्घोषण :</strong> हामी {valOrDot(form.company_name_np)} लि. का संस्थापकहरूले उल्लेखित व्यहोरा ठीक साँचो भएको उद्घोषण गर्दछौं ।</p>

          {renderFoundersTable()}
          <p className="pt-2">इति संवत् {valOrDot(form.draft_bs)} शुभम् ।</p>
        </section>
      )}

      {showAoa && (showMoa || showApp) && <hr className="border-t-2 border-dashed border-gray-400" />}

      {showMoa && (
        <section className="space-y-1.5 text-justify">
          <div className="mb-3 text-center">
            <p className="font-bold">अनुसूची-11</p>
            <p className="font-bold">(दफा 18 को उपदफा (6) सँग सम्बन्धित)</p>
            <p>पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्रको ढाँचा</p>
            <p>कम्पनी ऐन, 2063 अन्तर्गत संस्थापित</p>
            <h2 className="mt-1.5 text-[14.5px] font-bold">
              {valOrDot(form.company_name_np)} पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्र
            </h2>
          </div>

          <p><strong>1. कम्पनीको नाम :</strong> {valOrDot(form.company_name_np)} ({valOrDot(form.company_name_en)}) ।</p>
          <p><strong>2. रजिष्टर्ड कार्यालय :</strong> {valOrDot(form.district)} जिल्ला {valOrDot(form.muni_ward)} ।</p>
          <p><strong>3. व्यवसाय वा कारोबारको प्रकृति :</strong> {valOrDot(form.nature_of_business)} ।</p>
          <p><strong>4. कम्पनीको उद्देश्य :</strong> (1) (क) {valOrDot(form.obj_a)} (ख) {valOrDot(form.obj_b)} (ग) {valOrDot(form.obj_c)} (घ) {valOrDot(form.obj_d)} । (2) अनुमति प्राप्त भएपछि मात्र कार्यान्वयन । (3) १५ दिनभित्र प्रतिलिपि कार्यालयमा पेश गरिनेछ ।</p>
          <p><strong>5. कामहरू :</strong> (क)–(ङ) जग्गा/उपकरण, कर्मचारी, बैंक खाता, कर्जा, शेयर/डिबेञ्चर ।</p>
          <p><strong>6. पूँजीको संरचना :</strong> (क) अधिकृत पूँजी रु. {valOrDot(form.authorized_capital)} (प्रतिशेयर रु. {valOrDot(form.share_par_value, "१००")}) — {valOrDot(form.auth_ordinary_shares)} साधारण र {valOrDot(form.auth_preference_shares)} अग्राधिकार शेयर । (ख) जारी पूँजी रु. {valOrDot(form.issued_capital)} — {valOrDot(form.issued_ordinary_shares)} साधारण र {valOrDot(form.issued_preference_shares)} अग्राधिकार शेयर । (ग) चुक्ता कबुल पूँजी रु. {valOrDot(form.paid_up_capital)} । (घ) सर्वसाधारणको लागि {valOrDot(form.public_ordinary_pct)}% साधारण र {valOrDot(form.public_preference_pct)}% अग्राधिकार शेयर छुट्याइएको छ ।</p>
          <p><strong>7. शेयरको किसिम :</strong> (1)–(3) साधारण/अग्राधिकार शेयर विवरण ।</p>
          <p><strong>8. शेयर हस्तान्तरण बन्देज :</strong> (क) {valOrDot(form.restrict_a)} (ख) {valOrDot(form.restrict_b)} (ग) {valOrDot(form.restrict_c)} ।</p>
          <p><strong>9. शेयर रकम भुक्तानी :</strong> (1)–(3) सञ्चालक समितिको निर्णय र नियमावली बमोजिम ।</p>
          <p><strong>10. दायित्व सीमित हुने :</strong> खरिद गरेको/कबुल गरेको अंकित मूल्यसम्म मात्र सीमित ।</p>
          <p><strong>11. अन्य आवश्यक कुराहरु :</strong> (1)–(5) संस्थापना खर्च, नगद बाहेक शेयर, सम्पत्ति प्राप्ति, विशेष सहूलियत, हस्तान्तरण बन्देज ।</p>
          <p><strong>12. अतिरिक्त व्यवस्था :</strong> {valOrDot(form.moa_12_extra)}</p>
          <p><strong>13. संशोधन लागू हुने अवस्था :</strong> विशेष प्रस्ताव पारित गरी अभिलेख भएपछि ।</p>
          <p><strong>14. बाझिएको हदसम्म अमान्य :</strong> ऐनसँग बाझिएमा स्वतः बदर ।</p>
          <p><strong>15. संस्थापक उद्घोषण :</strong> हामी {valOrDot(form.company_name_np)} लि. का संस्थापकहरूले उल्लेखित व्यहोरा ठीक साँचो भएको उद्घोषण गर्दछौं ।</p>

          {renderFoundersTable()}
          <p className="pt-2">इति संवत् {valOrDot(form.draft_bs)} शुभम् ।</p>
        </section>
      )}

      {showMoa && showApp && <hr className="border-t-2 border-dashed border-gray-400" />}

      {showApp && (
        <section className="space-y-2 text-justify">
          <div className="mb-3 text-center">
            <p className="font-bold">अनुसूची-1</p>
            <p className="font-bold">(दफा 4 को उपदफा (1) सँग सम्बन्धित)</p>
            <p>कम्पनी संस्थापना गर्नको लागि दिने निवेदनको ढाँचा</p>
          </div>

          <div className="text-left">
            <p>श्रीमान् रजिष्ट्रारज्यू,</p>
            <p>कम्पनी रजिष्ट्रारको कार्यालय,</p>
            <p className="font-bold">{valOrDot(form.ocr_address, "त्रिपुरेश्वर, काठमाडौं")} ।</p>
          </div>
          <p className="text-right font-bold">मिति : {valOrDot(form.app_date)}</p>
          <p className="py-1 text-center font-bold underline">विषय : कम्पनी संस्थापना गरी पाऊँ ।</p>

          <p>महोदय,</p>
          <p>
            हामीलाई {valOrDot(form.company_name_np)} ({valOrDot(form.company_name_en)}) नामको पब्लिक लिमिटेड कम्पनी संस्थापना गर्ने इच्छा भएको हुँदा कम्पनी ऐन, 2063 को दफा 4 को उपदफा (1) बमोजिम कम्पनी संस्थापना गर्न तपसिल बमोजिमका कागजातहरू संलग्न राखी यो निवेदन पेश गरेका छौं । उक्त कम्पनी हाम्रो नाममा दर्ता गरी पाऊँ ।
          </p>
          <div className="space-y-0.5 text-left">
            <p className="font-semibold">तपसिल :</p>
            <p>1. प्रबन्धपत्र तथा नियमावली प्रत्येकको दुई/दुई प्रति,</p>
            <p>2. संस्थापकहरू नेपाली नागरिक भएमा संस्थापकहरूको नागरिकताको प्रमाणपत्रको प्रतिलिपि,</p>
            <p>3. पब्लिक लिमिटेड कम्पनीको हकमा संस्थापना अघि संस्थापकहरूबीच कुनै सम्झौता भएको भए सोको प्रतिलिपि,</p>
            <p>4. प्राइभेट लिमिटेड कम्पनीको हकमा संस्थापकहरूबीच कुनै सर्वसम्मत सम्झौता भएको भए सोको प्रतिलिपि,</p>
            <p>5. कम्पनी संस्थापना गर्नेबारे सम्बन्धित निकायको पूर्व स्वीकृति वा इजाजतपत्र (चाहिने भएमा मात्र),</p>
            <p>6. संस्थापक संगठित संस्था भए : (क) दर्ता प्रमाणपत्र, (ख) सञ्चालक समितिको निर्णय, (ग) संस्थापना प्रमाणपत्र र प्रमुख लिखत, (घ) प्रतिनिधित्व नियुक्ति लिखत,</p>
            <p>7. विदेशी लगानी हुने भए : (क) अनुमति पत्र, (ख) राहदानी प्रतिलिपि, (ग) विदेशी संगठित संस्थाको प्रमाणपत्र र प्रमुख लिखत,</p>
            <p>8. म/हामीले सरकारी वा सार्वजनिक संस्थानहरूलाई बुझाउनु पर्ने बाँकी बक्यौता छैन,</p>
            <p>9. उपर्युक्त व्यहोरा ठीक साँचो छ, झुट्टा ठहरे कानून बमोजिम सहुँला बुझाउँला ।</p>
          </div>

          <p className="pt-2 font-bold">निवेदकहरु (प्रत्येक संस्थापकको विवरण) :</p>
          <div className="grid grid-cols-2 border border-black text-[10px]">
            {form.founders.map((f, i) => (
              <div key={i} className="border border-black p-2 text-left">
                <div>{i + 1}. दस्तखत : ........................</div>
                <div>नाम, थर : {valOrDot(f.name)}</div>
                <div>स्थायी/हाल ठेगाना : {valOrDot(f.addr)}</div>
                <div>टेलिफोन/मोबाइल : {valOrDot(f.phone)}</div>
                <div>फ्याक्स/पो.ब.नं./इमेल : {valOrDot(f.email)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const STEPS = [
  { id: 1, ne: "परिचय र कार्यालय", en: "Identity & Office" },
  { id: 2, ne: "पूँजी, शेयर र डिबेञ्चर", en: "Capital & Shares" },
  { id: 3, ne: "उद्देश्य, सभा र गणपूरक", en: "Objectives & Meetings" },
  { id: 4, ne: "सञ्चालक, लेखा र दस्तुर", en: "Board, Audit & Fees" },
  { id: 5, ne: "संस्थापक र साक्षी", en: "Founders & Witnesses" },
];

export default function PublicCompanyMoaAoa({
  onExit,
  initialDocId,
  initialMode = "edit",
}: {
  onExit: () => void;
  initialDocId?: string | null;
  initialMode?: "view" | "edit";
}) {
  const { p, toast } = useApp();
  const [docId] = useState<string>(() => initialDocId || `pc-${Date.now()}`);
  const [form, setForm] = useState<PublicCompanyForm>(() => {
    if (initialDocId) {
      const found = listSavedPublicCompanyDocs().find((d) => d.id === initialDocId);
      if (found) return found.data;
    }
    const draft = safeRead<PublicCompanyForm | null>(DRAFT_KEY, null);
    return draft ?? defaultForm();
  });
  const [step, setStep] = useState<number>(initialDocId || initialMode === "view" ? 1 : 0);
  const [showPreview, setShowPreview] = useState(true);
  const [previewSection, setPreviewSection] = useState<"aoa" | "moa" | "app" | "all">("all");
  const [zoom, setZoom] = useState(0.78);
  const [screenFit, setScreenFit] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const previewWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!screenFit || !previewWrapRef.current) return;
    const update = () => {
      const w = previewWrapRef.current?.clientWidth ?? 640;
      const fitted = Math.max(0.45, Math.min(1.1, (w - 32) / 794));
      setZoom(Number(fitted.toFixed(2)));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [screenFit, showPreview]);

  const set = <K extends keyof PublicCompanyForm>(key: K, val: PublicCompanyForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const setFounder = (idx: number, key: keyof PublicCompanyFounder, val: string) => {
    setForm((prev) => ({
      ...prev,
      founders: prev.founders.map((f, i) => (i === idx ? { ...f, [key]: val } : f)),
    }));
  };

  const saveDraft = (status: "draft" | "generated" = "draft") => {
    safeWrite(DRAFT_KEY, form);
    upsertSavedPublicCompanyDoc({
      id: docId,
      title: `${form.company_name_np || "पब्लिक कम्पनी"} — प्रवन्धपत्र / नियमावली`,
      company_name_np: form.company_name_np || "नाम उल्लेख नभएको",
      company_name_en: form.company_name_en || "Public Company",
      status,
      updated_at: new Date().toISOString(),
      data: form,
    });
    if (status === "draft") {
      toast(p("ड्राफ्ट सुरक्षित भयो।", "Draft saved."), "ok");
    }
  };

  const generateDocx = async () => {
    if (!form.company_name_np.trim() || !form.company_name_en.trim()) {
      toast(p("कृपया कम्पनीको नेपाली र अंग्रेजी नाम भर्नुहोस्।", "Please enter both Nepali and English company names."), "warn");
      setStep(1);
      return;
    }
    setDownloading(true);
    try {
      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/public-company-moa-aoa/generate"), {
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
        throw new Error(err?.error?.message ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(form.company_name_en || "public-company").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-moa-aoa.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      saveDraft("generated");
      toast(p(".docx सफलतापूर्वक डाउनलोड भयो।", ".docx generated and downloaded."), "ok");
    } catch (e) {
      toast(p(`डाउनलोड असफल: ${(e as Error).message}`, `Download failed: ${(e as Error).message}`), "warn");
    } finally {
      setDownloading(false);
    }
  };

  const isViewOnly = initialMode === "view";

  const previewPane = useMemo(
    () => (
      <div className="flex h-full min-h-[540px] flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
          <div className="flex flex-wrap gap-1">
            {([
              ["aoa", p("अनुसूची-१५", "Sch-15")],
              ["moa", p("अनुसूची-११", "Sch-11")],
              ["app", p("अनुसूची-१", "Sch-1")],
              ["all", p("सबै", "All")],
            ] as const).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreviewSection(id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors",
                  previewSection === id
                    ? "grad-fill text-white"
                    : "border border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => { setScreenFit(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }}
              className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold text-[var(--ink)]"
              aria-label="Zoom out"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => { setScreenFit(false); setZoom(1); }}
              className="rounded-lg border border-[var(--line)] px-2 py-1 font-mono text-[11px] font-bold text-[var(--ink)]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => { setScreenFit(false); setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2)))); }}
              className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold text-[var(--ink)]"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setScreenFit((f) => !f)}
              className={cn(
                "rounded-lg border px-2 py-1 text-[11px] font-bold",
                screenFit ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]" : "border-[var(--line)] text-[var(--ks-muted)]"
              )}
            >
              {p("फिट", "Screen Fit")}
            </button>
          </div>
        </div>
        <div ref={previewWrapRef} className="flex-1 overflow-auto bg-[#eceae3] p-4">
          <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${794 * zoom}px` }}>
            <PublicCompanyPreview form={form} section={previewSection} />
          </div>
        </div>
      </div>
    ),
    [form, previewSection, zoom, screenFit, p]
  );

  if (isViewOnly) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-extrabold text-[var(--ink)]">
              {form.company_name_np || p("पब्लिक कम्पनी प्रवन्धपत्र / नियमावली", "Public Company MOA & AOA")}
            </h1>
            <p className="text-[12px] text-[var(--ks-muted)]">
              {p("अनुसूची-१५, अनुसूची-११ र अनुसूची-१ · Kalimati युनिकोड", "Schedule-15, Schedule-11 & Schedule-1 · Kalimati Unicode")}
            </p>
          </div>
          <div className="flex gap-2">
            <Btn variant="outline" onClick={onExit}>{p("फर्किनुहोस्", "Back")}</Btn>
            <Btn variant="primary" icon="download" onClick={generateDocx} disabled={downloading}>
              {downloading ? p("तयार हुँदै…", "Generating…") : p("डाउनलोड .docx", "Download .docx")}
            </Btn>
          </div>
        </div>
        {previewPane}
      </div>
    );
  }

  if (step === 0) {
    return (
      <Card className="mx-auto max-w-3xl space-y-5 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl grad-fill text-white">
            <Icon n="building" className="h-6 w-6" />
          </span>
          <div>
            <Badge tone="brand">{p("कम्पनी ऐन, २०६३ · अनुसूची-१५, ११ र १", "Companies Act 2063 · Sch. 15, 11 & 1")}</Badge>
            <h1 className="mt-1.5 font-display text-[22px] font-extrabold text-[var(--ink)]">
              {p("पब्लिक कम्पनी प्रवन्धपत्र / नियमावली (Public Company MOA & AOA)", "Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)")}
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ks-muted)]">
              {p(
                "कम्पनी ऐन, २०६३ को दफा २०(४), १८(६) र ४(१) बमोजिम पब्लिक लिमिटेड कम्पनीको पूर्ण नियमावली (नियम १–५३), प्रबन्धपत्र (दफा १–१५) र संस्थापना निवेदन (तपसिल १–९) Kalimati फन्टमा तयार गरी .docx डाउनलोड गर्नुहोस्।",
                "Generate the complete statutory Public Limited Company pack in Kalimati Unicode: Schedule-15 AOA (Rules 1–53), Schedule-11 MOA (Sections 1–15), and Schedule-1 Incorporation Application."
              )}
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { t: p("अनुसूची-१५ (नियमावली)", "Schedule-15 (AOA)"), d: p("परिच्छेद १–६ · नियम १–५३", "Chapters 1–6 · Rules 1–53") },
            { t: p("अनुसूची-११ (प्रबन्धपत्र)", "Schedule-11 (MOA)"), d: p("दफा १–१५ · पूँजी संरचना", "Sections 1–15 · Capital") },
            { t: p("अनुसूची-१ (निवेदन)", "Schedule-1 (Application)"), d: p("तपसिल १–९ · निवेदक ग्रिड", "Items 1–9 · Signatories") },
          ].map((x) => (
            <div key={x.t} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
              <p className="text-[12.5px] font-bold text-[var(--ink)]">{x.t}</p>
              <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">{x.d}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between pt-2">
          <Btn variant="ghost" onClick={onExit}>{p("सबै सेवामा फर्कनुहोस्", "Back to Services")}</Btn>
          <Btn variant="primary" icon="arrow-right" onClick={() => setStep(1)}>{p("अर्को (फारम खोल्नुहोस्)", "Next")}</Btn>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={() => setStep(0)}>{p("परिचय", "Intro")}</Btn>
          <div>
            <h1 className="font-display text-[17px] font-extrabold text-[var(--ink)]">
              {p("Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)", "Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)")}
            </h1>
            <p className="text-[11px] text-[var(--ks-muted)]">{p("अनुसूची-१५, ११ र १ · Kalimati युनिकोड", "Schedule-15, 11 & 1 · Kalimati Unicode")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="outline" icon="eye" onClick={() => setShowPreview((s) => !s)}>
            {showPreview ? p("प्रिभ्यू लुकाउनुहोस्", "Hide Preview") : p("प्रिभ्यू देखाउनुहोस्", "Show Preview")}
          </Btn>
          <Btn size="sm" variant="soft" icon="save" onClick={() => saveDraft("draft")}>
            {p("ड्राफ्ट सुरक्षित", "Save Draft")}
          </Btn>
        </div>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={cn(
              "rounded-xl border px-3 py-2 text-left transition-all",
              step === s.id
                ? "grad-fill border-transparent text-white"
                : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
            )}
          >
            <span className="block text-[10px] font-bold opacity-80">{s.id}</span>
            <span className="block truncate text-[11.5px] font-bold">{p(s.ne, s.en)}</span>
          </button>
        ))}
      </div>

      <div className={cn("grid gap-4", showPreview ? "lg:grid-cols-[minmax(360px,1fr)_minmax(420px,1.15fr)]" : "grid-cols-1")}>
        <Card className="space-y-4 p-5">
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("कम्पनीको नाम (नेपाली) *", "Company Name (Nepali) *")}>
                <input className={inputCls} value={form.company_name_np} onChange={(e) => set("company_name_np", e.target.value)} placeholder="एभरेष्ट हाइड्रो पावर लिमिटेड" />
              </Field>
              <Field label={p("कम्पनीको नाम (अंग्रेजी) *", "Company Name (English) *")}>
                <input className={inputCls} value={form.company_name_en} onChange={(e) => set("company_name_en", e.target.value)} placeholder="Everest Hydro Power Limited" />
              </Field>
              <Field label={p("जिल्ला", "District")}>
                <input className={inputCls} value={form.district} onChange={(e) => set("district", e.target.value)} />
              </Field>
              <Field label={p("नगरपालिका / वडा नं.", "Municipality / Ward")}>
                <input className={inputCls} value={form.muni_ward} onChange={(e) => set("muni_ward", e.target.value)} placeholder="काठमाडौं महानगरपालिका वडा नं. १०" />
              </Field>
              <Field label={p("व्यवसाय वा कारोबारको प्रकृति", "Nature of Business")} className="sm:col-span-2">
                <input className={inputCls} value={form.nature_of_business} onChange={(e) => set("nature_of_business", e.target.value)} />
              </Field>
              <Field label={p("OCR ठेगाना", "OCR Address")}>
                <input className={inputCls} value={form.ocr_address} onChange={(e) => set("ocr_address", e.target.value)} />
              </Field>
              <Field label={p("निवेदन मिति (वि.सं.)", "Application Date (BS)")}>
                <input className={inputCls} value={form.app_date} onChange={(e) => set("app_date", e.target.value)} />
              </Field>
              <Field label={p("इति संवत् (Draft BS)", "Draft BS Date")} className="sm:col-span-2">
                <input className={inputCls} value={form.draft_bs} onChange={(e) => set("draft_bs", e.target.value)} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("अधिकृत पूँजी (रु.)", "Authorized Capital")}><input className={inputCls} value={form.authorized_capital} onChange={(e) => set("authorized_capital", e.target.value)} /></Field>
              <Field label={p("प्रतिशेयर अंकित मूल्य (रु.)", "Share Par Value")}><input className={inputCls} value={form.share_par_value} onChange={(e) => set("share_par_value", e.target.value)} /></Field>
              <Field label={p("अधिकृत साधारण शेयर संख्या", "Auth. Ordinary Shares")}><input className={inputCls} value={form.auth_ordinary_shares} onChange={(e) => set("auth_ordinary_shares", e.target.value)} /></Field>
              <Field label={p("अधिकृत अग्राधिकार शेयर संख्या", "Auth. Preference Shares")}><input className={inputCls} value={form.auth_preference_shares} onChange={(e) => set("auth_preference_shares", e.target.value)} /></Field>
              <Field label={p("जारी पूँजी (रु.)", "Issued Capital")}><input className={inputCls} value={form.issued_capital} onChange={(e) => set("issued_capital", e.target.value)} /></Field>
              <Field label={p("चुक्ता कबुल पूँजी (रु.)", "Paid-Up Capital")}><input className={inputCls} value={form.paid_up_capital} onChange={(e) => set("paid_up_capital", e.target.value)} /></Field>
              <Field label={p("जारी साधारण शेयर संख्या", "Issued Ordinary Shares")}><input className={inputCls} value={form.issued_ordinary_shares} onChange={(e) => set("issued_ordinary_shares", e.target.value)} /></Field>
              <Field label={p("जारी अग्राधिकार शेयर संख्या", "Issued Preference Shares")}><input className={inputCls} value={form.issued_preference_shares} onChange={(e) => set("issued_preference_shares", e.target.value)} /></Field>
              <Field label={p("सर्वसाधारण साधारण शेयर %", "Public Ordinary %")}><input className={inputCls} value={form.public_ordinary_pct} onChange={(e) => set("public_ordinary_pct", e.target.value)} /></Field>
              <Field label={p("सर्वसाधारण अग्राधिकार शेयर %", "Public Preference %")}><input className={inputCls} value={form.public_preference_pct} onChange={(e) => set("public_preference_pct", e.target.value)} /></Field>
              <Field label={p("शेयर वर्ग (क)", "Share Class A")}><input className={inputCls} value={form.share_class_a} onChange={(e) => set("share_class_a", e.target.value)} /></Field>
              <Field label={p("शेयर वर्ग (ख)", "Share Class B")}><input className={inputCls} value={form.share_class_b} onChange={(e) => set("share_class_b", e.target.value)} /></Field>
              <Field label={p("नियम ८ (अधिकार हेरफेर)", "Rule 8 Variation")} className="sm:col-span-2"><input className={inputCls} value={form.rule_8_variation} onChange={(e) => set("rule_8_variation", e.target.value)} /></Field>
              <Field label={p("अग्राधिकार शेयर विवरण (नियम ९)", "Preference Share Details")} className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.pref_share_details} onChange={(e) => set("pref_share_details", e.target.value)} /></Field>
              <Field label={p("न्यूनतम संस्थापक शेयर (नियम १०)", "Min Founder Shares")}><input className={inputCls} value={form.min_founder_shares} onChange={(e) => set("min_founder_shares", e.target.value)} /></Field>
              <Field label={p("दर्ता निरीक्षण सूचना दिन (नियम १७)", "Inspection Notice Days")}><input className={inputCls} value={form.inspection_notice_days} onChange={(e) => set("inspection_notice_days", e.target.value)} /></Field>
              <Field label={p("प्रमाणपत्र हस्ताक्षरकर्ता (नियम १३)", "Share Cert Signers")} className="sm:col-span-2"><input className={inputCls} value={form.share_cert_signers} onChange={(e) => set("share_cert_signers", e.target.value)} /></Field>
              <Field label={p("बाइब्याक विवरण (नियम १५)", "Buyback Details")} className="sm:col-span-2"><input className={inputCls} value={form.buyback_details} onChange={(e) => set("buyback_details", e.target.value)} /></Field>
              <Field label={p("डिबेञ्चर विवरण (नियम १६)", "Debenture Details")} className="sm:col-span-2"><input className={inputCls} value={form.debenture_details} onChange={(e) => set("debenture_details", e.target.value)} /></Field>
              <Field label={p("हस्तान्तरण बन्देज (क)", "Restrict A")}><input className={inputCls} value={form.restrict_a} onChange={(e) => set("restrict_a", e.target.value)} /></Field>
              <Field label={p("हस्तान्तरण बन्देज (ख)", "Restrict B")}><input className={inputCls} value={form.restrict_b} onChange={(e) => set("restrict_b", e.target.value)} /></Field>
              <Field label={p("हस्तान्तरण बन्देज (ग)", "Restrict C")} className="sm:col-span-2"><input className={inputCls} value={form.restrict_c} onChange={(e) => set("restrict_c", e.target.value)} /></Field>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("उद्देश्य (क)", "Objective A")} className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.obj_a} onChange={(e) => set("obj_a", e.target.value)} /></Field>
              <Field label={p("उद्देश्य (ख)", "Objective B")} className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.obj_b} onChange={(e) => set("obj_b", e.target.value)} /></Field>
              <Field label={p("उद्देश्य (ग)", "Objective C")} className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.obj_c} onChange={(e) => set("obj_c", e.target.value)} /></Field>
              <Field label={p("उद्देश्य (घ)", "Objective D")} className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.obj_d} onChange={(e) => set("obj_d", e.target.value)} /></Field>
              <Field label={p("प्रबन्धपत्र दफा १२ (थप व्यवस्था)", "MOA Section 12 Extra")} className="sm:col-span-2"><input className={inputCls} value={form.moa_12_extra} onChange={(e) => set("moa_12_extra", e.target.value)} /></Field>
              <Field label={p("प्रथम AGM (महिना)", "First AGM (Months)")}><input className={inputCls} value={form.agm_first_months} onChange={(e) => set("agm_first_months", e.target.value)} /></Field>
              <Field label={p("पछिल्लो AGM (महिना)", "Next AGM (Months)")}><input className={inputCls} value={form.agm_next_months} onChange={(e) => set("agm_next_months", e.target.value)} /></Field>
              <Field label={p("AGM सूचना (दिन)", "AGM Notice (Days)")}><input className={inputCls} value={form.agm_notice_days} onChange={(e) => set("agm_notice_days", e.target.value)} /></Field>
              <Field label={p("EGM सूचना (दिन)", "EGM Notice (Days)")}><input className={inputCls} value={form.egm_notice_days} onChange={(e) => set("egm_notice_days", e.target.value)} /></Field>
              <Field label={p("स्थगित सभा म्याद (दिन)", "Adjourned AGM Days")}><input className={inputCls} value={form.adjourned_agm_days} onChange={(e) => set("adjourned_agm_days", e.target.value)} /></Field>
              <Field label={p("स्थगित सूचना प्रकाशन (दिन)", "Adjourned Pub Days")}><input className={inputCls} value={form.adjourned_pub_days} onChange={(e) => set("adjourned_pub_days", e.target.value)} /></Field>
              <Field label={p("गणपूरक शेयर %", "Quorum %")}><input className={inputCls} value={form.quorum_pct} onChange={(e) => set("quorum_pct", e.target.value)} /></Field>
              <Field label={p("गणपूरक शेयरधनी संख्या", "Quorum Count")}><input className={inputCls} value={form.quorum_count} onChange={(e) => set("quorum_count", e.target.value)} /></Field>
              <Field label={p("नियम २० (अन्य विषय)", "Rule 20 Other")} className="sm:col-span-2"><input className={inputCls} value={form.rule_20_other} onChange={(e) => set("rule_20_other", e.target.value)} /></Field>
              <Field label={p("नियम २१ (विशेष प्रस्ताव)", "Rule 21 Special")} className="sm:col-span-2"><input className={inputCls} value={form.rule_21_special} onChange={(e) => set("rule_21_special", e.target.value)} /></Field>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={p("कुल सञ्चालक संख्या", "Total Board Count")}><input className={inputCls} value={form.board_total_count} onChange={(e) => set("board_total_count", e.target.value)} /></Field>
                <Field label={p("स्वतन्त्र सञ्चालक संख्या", "Independent Directors")}><input className={inputCls} value={form.board_independent_count} onChange={(e) => set("board_independent_count", e.target.value)} /></Field>
                <Field label={p("कार्यकाल (वर्ष)", "Board Tenure (Years)")}><input className={inputCls} value={form.board_tenure_years} onChange={(e) => set("board_tenure_years", e.target.value)} /></Field>
                <Field label={p("न्यूनतम सञ्चालक शेयर", "Min Director Shares")}><input className={inputCls} value={form.min_director_shares} onChange={(e) => set("min_director_shares", e.target.value)} /></Field>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[var(--ink)]">{p("प्रथम सञ्चालक समिति (b1–b4+)", "First Board Members")}</span>
                  <Btn size="sm" variant="soft" icon="plus" onClick={() => set("board_members", [...form.board_members, ""])}>{p("थप्नुहोस्", "Add")}</Btn>
                </div>
                {form.board_members.map((m, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className={inputCls}
                      value={m}
                      placeholder={`(${NEPALI_KHA[i] ?? i + 1}) सञ्चालकको नाम`}
                      onChange={(e) => set("board_members", form.board_members.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    {form.board_members.length > 1 && (
                      <button type="button" onClick={() => set("board_members", form.board_members.filter((_, j) => j !== i))} className="rounded-lg border border-[var(--line)] p-2 text-[var(--crimson-fg)]">
                        <Icon n="close" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={p("नियम ३० (पुनः नियुक्ति)", "Rule 30 Reappoint")}><input className={inputCls} value={form.rule_30_reappoint} onChange={(e) => set("rule_30_reappoint", e.target.value)} /></Field>
                <Field label={p("नियम ३१ (विशेष व्यवस्था)", "Rule 31 Special")}><input className={inputCls} value={form.rule_31_special} onChange={(e) => set("rule_31_special", e.target.value)} /></Field>
                <Field label={p("नियम ३३ (काम कर्तव्य)", "Rule 33 Duties")} className="sm:col-span-2"><input className={inputCls} value={form.rule_33_duties} onChange={(e) => set("rule_33_duties", e.target.value)} /></Field>
                <Field label={p("नियम ३७ (बैठक बोलाउने)", "Rule 37 Caller")} className="sm:col-span-2"><input className={inputCls} value={form.rule_37_caller} onChange={(e) => set("rule_37_caller", e.target.value)} /></Field>
                <Field label={p("नियम ४१ (लेखापरीक्षण समिति)", "Rule 41 Audit Committee")} className="sm:col-span-2"><input className={inputCls} value={form.rule_41_audit_comm} onChange={(e) => set("rule_41_audit_comm", e.target.value)} /></Field>
                <Field label={p("प्रमुख लिखत दस्तुर (रु.)", "Doc Copy Fee")}><input className={inputCls} value={form.copy_fee_doc} onChange={(e) => set("copy_fee_doc", e.target.value)} /></Field>
                <Field label={p("AGM निर्णय प्रति पृष्ठ (रु.)", "AGM Copy Fee")}><input className={inputCls} value={form.copy_fee_agm} onChange={(e) => set("copy_fee_agm", e.target.value)} /></Field>
                <Field label={p("बोर्ड निर्णय प्रति पृष्ठ (रु.)", "Board Copy Fee")}><input className={inputCls} value={form.copy_fee_board} onChange={(e) => set("copy_fee_board", e.target.value)} /></Field>
                <Field label={p("शेयर प्रमाणपत्र दस्तुर (रु.)", "Share Cert Fee")}><input className={inputCls} value={form.copy_fee_share_cert} onChange={(e) => set("copy_fee_share_cert", e.target.value)} /></Field>
                <Field label={p("दर्ता किताब प्रति पृष्ठ (रु.)", "Register Copy Fee")}><input className={inputCls} value={form.copy_fee_reg} onChange={(e) => set("copy_fee_reg", e.target.value)} /></Field>
                <Field label={p("नियम ४९ (खास व्यवसाय)", "Rule 49 Special Biz")}><input className={inputCls} value={form.rule_49_special_biz} onChange={(e) => set("rule_49_special_biz", e.target.value)} /></Field>
                <Field label={p("नियम ५० (अन्य कुराहरु)", "Rule 50 Other")} className="sm:col-span-2"><input className={inputCls} value={form.rule_50_other} onChange={(e) => set("rule_50_other", e.target.value)} /></Field>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[12.5px] font-bold text-[var(--ink)]">{p("संस्थापक र साक्षी विवरण (अनुसूची-१५/११/१)", "Founders & Witnesses")}</p>
                <Btn size="sm" variant="soft" icon="plus" onClick={() => set("founders", [...form.founders, emptyFounder()])}>{p("संस्थापक थप्नुहोस्", "Add Founder")}</Btn>
              </div>
              {form.founders.map((f, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold text-[var(--brand-fg)]">{p(`संस्थापक ${i + 1}`, `Founder ${i + 1}`)}</span>
                    {form.founders.length > 1 && (
                      <button type="button" onClick={() => set("founders", form.founders.filter((_, j) => j !== i))} className="text-[11px] font-bold text-[var(--crimson-fg)]">
                        {p("हटाउनुहोस्", "Remove")}
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input className={inputCls} placeholder={p("नाम, थर", "Full Name")} value={f.name} onChange={(e) => setFounder(i, "name", e.target.value)} />
                    <input className={inputCls} placeholder={p("ठेगाना", "Address")} value={f.addr} onChange={(e) => setFounder(i, "addr", e.target.value)} />
                    <input className={inputCls} placeholder={p("फोन / मोबाइल", "Phone")} value={f.phone} onChange={(e) => setFounder(i, "phone", e.target.value)} />
                    <input className={inputCls} placeholder={p("इमेल / पो.ब.नं.", "Email / PO Box")} value={f.email} onChange={(e) => setFounder(i, "email", e.target.value)} />
                    <input className={inputCls} placeholder={p("बाबु / पतिको नाम", "Father / Spouse")} value={f.father} onChange={(e) => setFounder(i, "father", e.target.value)} />
                    <input className={inputCls} placeholder={p("नागरिकता / राहदानी नं.", "Citizenship / Passport")} value={f.id} onChange={(e) => setFounder(i, "id", e.target.value)} />
                    <input className={inputCls} placeholder={p("कबुल शेयर संख्या", "Subscribed Shares")} value={f.shares} onChange={(e) => setFounder(i, "shares", e.target.value)} />
                    <input className={inputCls} placeholder={p("साक्षीको नाम", "Witness Name")} value={f.witness_name} onChange={(e) => setFounder(i, "witness_name", e.target.value)} />
                    <input className={inputCls} placeholder={p("साक्षीको ठेगाना", "Witness Address")} value={f.witness_addr} onChange={(e) => setFounder(i, "witness_addr", e.target.value)} />
                    <input className={inputCls} placeholder={p("साक्षीको नागरिकता नं.", "Witness ID")} value={f.witness_id} onChange={(e) => setFounder(i, "witness_id", e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn variant="outline" icon="arrow-left" onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {p("पछाडि", "Back")}
            </Btn>
            <div className="flex items-center gap-2">
              <Btn variant="soft" icon="save" onClick={() => saveDraft("draft")}>
                {p("ड्राफ्ट सुरक्षित", "Save Draft")}
              </Btn>
              {step < 5 ? (
                <Btn variant="primary" icon="arrow-right" onClick={() => setStep((s) => Math.min(5, s + 1))}>
                  {p("अर्को", "Next")}
                </Btn>
              ) : (
                <Btn variant="primary" icon="download" onClick={generateDocx} disabled={downloading}>
                  {downloading ? p("तयार हुँदै…", "Generating…") : p("Generate & Download .docx", "Generate & Download .docx")}
                </Btn>
              )}
            </div>
          </div>
        </Card>

        {showPreview && previewPane}
      </div>
    </div>
  );
}

/* ── ADMIN CONSOLE PANEL (STRICTLY SCOPED) ───────────────────── */
export function PublicCompanyAdminPanel() {
  const { p, toast, navigate } = useApp();
  const [cfg, setCfg] = useState<PublicCompanyConfig>(() => getPublicCompanyConfig());
  const [docs, setDocs] = useState<SavedPublicCompanyDoc[]>(() => listSavedPublicCompanyDocs());

  const save = () => {
    savePublicCompanyConfig(cfg);
    toast(p("पब्लिक कम्पनी सेटिङ सुरक्षित भयो।", "Public Company defaults saved."), "ok");
  };

  const removeDoc = (id: string) => {
    if (!window.confirm(p("यो रेकर्ड मेटाउने?", "Delete this record?"))) return;
    deleteSavedPublicCompanyDoc(id);
    setDocs(listSavedPublicCompanyDocs());
    toast(p("रेकर्ड मेटाइयो।", "Record deleted."), "ok");
  };

  return (
    <Card className="space-y-4 border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">
            {p("Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)", "Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)")}
          </h3>
          <p className="text-[11.5px] text-[var(--ks-muted)]">
            {p("पोर्टल/ड्यासबोर्ड देखिने अवस्था, डिफल्ट मानहरू र सुरक्षित रेकर्ड व्यवस्थापन।", "Portal/Dashboard visibility toggle, statutory defaults, and saved records.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11.5px] font-semibold text-[var(--ks-muted)]">{cfg.enabled ? p("सक्रिय", "Enabled") : p("लुकाइएको", "Hidden")}</span>
          <button
            type="button"
            onClick={() => {
              const next = { ...cfg, enabled: !cfg.enabled };
              setCfg(next);
              savePublicCompanyConfig(next);
              toast(next.enabled ? p("कार्ड सक्रिय भयो।", "Card enabled.") : p("कार्ड लुकाइयो।", "Card hidden."), "ok");
            }}
            className={cn("relative h-5 w-9 rounded-full transition-colors", cfg.enabled ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")}
            aria-label="Toggle Public Company card"
          >
            <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: cfg.enabled ? 18 : 2 }} />
          </button>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        <Field label={p("OCR ठेगाना", "OCR Address")}><input className={inputCls} value={cfg.ocr_address} onChange={(e) => setCfg({ ...cfg, ocr_address: e.target.value })} /></Field>
        <Field label={p("शेयर अंकित मूल्य", "Share Par Value")}><input className={inputCls} value={cfg.share_par_value} onChange={(e) => setCfg({ ...cfg, share_par_value: e.target.value })} /></Field>
        <Field label={p("प्रथम AGM (महिना)", "First AGM Months")}><input className={inputCls} value={cfg.agm_first_months} onChange={(e) => setCfg({ ...cfg, agm_first_months: e.target.value })} /></Field>
        <Field label={p("पछिल्लो AGM (महिना)", "Next AGM Months")}><input className={inputCls} value={cfg.agm_next_months} onChange={(e) => setCfg({ ...cfg, agm_next_months: e.target.value })} /></Field>
        <Field label={p("AGM सूचना दिन", "AGM Notice Days")}><input className={inputCls} value={cfg.agm_notice_days} onChange={(e) => setCfg({ ...cfg, agm_notice_days: e.target.value })} /></Field>
        <Field label={p("EGM सूचना दिन", "EGM Notice Days")}><input className={inputCls} value={cfg.egm_notice_days} onChange={(e) => setCfg({ ...cfg, egm_notice_days: e.target.value })} /></Field>
        <Field label={p("गणपूरक %", "Quorum %")}><input className={inputCls} value={cfg.quorum_pct} onChange={(e) => setCfg({ ...cfg, quorum_pct: e.target.value })} /></Field>
        <Field label={p("गणपूरक संख्या", "Quorum Count")}><input className={inputCls} value={cfg.quorum_count} onChange={(e) => setCfg({ ...cfg, quorum_count: e.target.value })} /></Field>
        <Field label={p("बोर्ड कुल संख्या", "Board Total")}><input className={inputCls} value={cfg.board_total_count} onChange={(e) => setCfg({ ...cfg, board_total_count: e.target.value })} /></Field>
        <Field label={p("स्वतन्त्र सञ्चालक", "Independent Dir.")}><input className={inputCls} value={cfg.board_independent_count} onChange={(e) => setCfg({ ...cfg, board_independent_count: e.target.value })} /></Field>
        <Field label={p("कार्यकाल (वर्ष)", "Tenure (Years)")}><input className={inputCls} value={cfg.board_tenure_years} onChange={(e) => setCfg({ ...cfg, board_tenure_years: e.target.value })} /></Field>
        <Field label={p("प्रमुख लिखत शुल्क", "Doc Copy Fee")}><input className={inputCls} value={cfg.copy_fee_doc} onChange={(e) => setCfg({ ...cfg, copy_fee_doc: e.target.value })} /></Field>
        <Field label={p("AGM प्रतिलिपि शुल्क", "AGM Copy Fee")}><input className={inputCls} value={cfg.copy_fee_agm} onChange={(e) => setCfg({ ...cfg, copy_fee_agm: e.target.value })} /></Field>
        <Field label={p("बोर्ड प्रतिलिपि शुल्क", "Board Copy Fee")}><input className={inputCls} value={cfg.copy_fee_board} onChange={(e) => setCfg({ ...cfg, copy_fee_board: e.target.value })} /></Field>
        <Field label={p("शेयर प्रमाणपत्र शुल्क", "Share Cert Fee")}><input className={inputCls} value={cfg.copy_fee_share_cert} onChange={(e) => setCfg({ ...cfg, copy_fee_share_cert: e.target.value })} /></Field>
        <Field label={p("दर्ता किताब शुल्क", "Register Copy Fee")}><input className={inputCls} value={cfg.copy_fee_reg} onChange={(e) => setCfg({ ...cfg, copy_fee_reg: e.target.value })} /></Field>
      </div>
      <div className="flex justify-end">
        <Btn size="sm" variant="primary" icon="save" onClick={save}>{p("डिफल्ट सुरक्षित गर्नुहोस्", "Save Defaults")}</Btn>
      </div>

      {docs.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[var(--panel)] text-[10.5px] uppercase text-[var(--ks-muted)]">
              <tr>
                <th className="px-3 py-2">{p("कम्पनी", "Company")}</th>
                <th className="px-3 py-2">{p("स्थिति", "Status")}</th>
                <th className="px-3 py-2 text-right">{p("कार्य", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className="border-t border-[var(--line)]">
                  <td className="px-3 py-2 font-semibold text-[var(--ink)]">{d.title}</td>
                  <td className="px-3 py-2"><Badge tone={d.status === "generated" ? "free" : "muted"}>{d.status}</Badge></td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-1.5">
                      <Btn size="sm" variant="ghost" icon="eye" onClick={() => navigate(`/app/wizard?svc=public-company-moa-aoa&doc=${d.id}&mode=view`)}>{p("हेर्नुहोस्", "View")}</Btn>
                      <Btn size="sm" variant="ghost" icon="pen" onClick={() => navigate(`/app/wizard?svc=public-company-moa-aoa&doc=${d.id}&mode=edit`)}>{p("सम्पादन", "Edit")}</Btn>
                      <Btn size="sm" variant="ghost" icon="trash" onClick={() => removeDoc(d.id)}>{p("मेटाउनुहोस्", "Delete")}</Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
