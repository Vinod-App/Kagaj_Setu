"use client";
/* ══════════════════════════════════════════════════════════════
   सामान्य निवेदन (General Application) — dedicated visitor-driven
   auto-generator for the Universal All-Rounder Application format.

   • Application type selector — निवेदन पत्र (All-Rounder) or
     पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र (Job)
   • Sector presets (School / Government Office / Campus / Guardian /
     Private Job / Government Job / Other) auto-fill the opening
     salutation, recipient, subject and body — every line stays
     editable by the visitor
   • Live A4 preview mirrors the Kalimati .docx byte for byte
   • POST /api/v1/general-application/generate → downloadable .docx

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ══════════════════════════════════════════════════════════════ */
import { createContext, useContext, useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull } from "@/lib/doc-engine";

/* ── types ───────────────────────────────────────────────────── */
type Mode = "all-rounder" | "job";

interface GAForm {
  /* header & metadata */
  doc_header_title: string;
  ref_no: string;
  dispatch_no: string;
  application_date: string;
  through_or_cc: string;
  /* recipient & subject */
  recipient_designation: string;
  recipient_organization: string;
  recipient_address: string;
  opening_salutation: string;
  subject_line: string;
  /* all-rounder body & enclosures */
  body_paragraph_1: string;
  body_paragraph_2: string;
  body_paragraph_3: string;
  enclosure_1: string;
  enclosure_2: string;
  enclosure_3: string;
  /* job application fields */
  job_recipient_designation: string;
  applied_post: string;
  post_level: string;
  vacancy_notice_date: string;
  vacancy_source: string;
  advertisement_no: string;
  academic_qualification: string;
  work_experience: string;
  skills_and_training: string;
  job_enclosure_1: string;
  job_enclosure_2: string;
  job_enclosure_3: string;
  job_enclosure_4: string;
  /* applicant & signatory block */
  closing_salutation: string;
  left_footer_note: string;
  applicant_name: string;
  applicant_role_or_id: string;
  applicant_address: string;
  applicant_phone: string;
  applicant_email: string;
}

const EMPTY: GAForm = {
  doc_header_title: "निवेदन पत्र",
  ref_no: "",
  dispatch_no: "",
  application_date: "",
  through_or_cc: "",
  recipient_designation: "",
  recipient_organization: "",
  recipient_address: "",
  opening_salutation: "",
  subject_line: "",
  body_paragraph_1: "",
  body_paragraph_2: "",
  body_paragraph_3: "",
  enclosure_1: "",
  enclosure_2: "",
  enclosure_3: "",
  job_recipient_designation: "",
  applied_post: "",
  post_level: "",
  vacancy_notice_date: "",
  vacancy_source: "",
  advertisement_no: "",
  academic_qualification: "",
  work_experience: "",
  skills_and_training: "",
  job_enclosure_1: "",
  job_enclosure_2: "",
  job_enclosure_3: "",
  job_enclosure_4: "",
  closing_salutation: "भवदीय,",
  left_footer_note: "",
  applicant_name: "",
  applicant_role_or_id: "",
  applicant_address: "",
  applicant_phone: "",
  applicant_email: "",
};

/* ── the two official formats ────────────────────────────────── */
const HEADER_TITLE: Record<Mode, string> = {
  "all-rounder": "निवेदन पत्र",
  job: "पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र",
};

const JOB_ENCLOSURES = [
  "व्यक्तिगत विवरण (CV / Bio-Data) – १ प्रति ।",
  "नेपाली नागरिकताको प्रमाणपत्रको प्रमाणित प्रतिलिपि – १ प्रति ।",
  "शैक्षिक योग्यताका लब्धाङ्क पत्र (Transcript) तथा चारित्रिक प्रमाणपत्रहरुको प्रतिलिपि ।",
  "कार्य अनुभव तथा तालिम प्रमाणपत्रहरुको प्रतिलिपि र पासपोर्ट साइजको फोटो – २ प्रति ।",
];

/* ── sector presets ─────────────────────────────────────────── */
const SECTORS = [
  { key: "school", icon: "book", ne: "विद्यालय", en: "For School" },
  { key: "government-office", icon: "landmark", ne: "सरकारी कार्यालय", en: "Government Office" },
  { key: "campus", icon: "users", ne: "क्याम्पस", en: "Campus" },
  { key: "guardian", icon: "heart", ne: "अभिभावक", en: "Guardian" },
  { key: "private-job", icon: "briefcase", ne: "निजी क्षेत्रको रोजगारी", en: "Private Job" },
  { key: "government-job", icon: "badge", ne: "सरकारी सेवा / पदपूर्ति", en: "Government Job" },
  { key: "other", icon: "grid", ne: "अन्य क्षेत्र", en: "Other Sector" },
] as const;

type SectorKey = (typeof SECTORS)[number]["key"];

const LEGAL_P2 = "निवेदनसँग संलग्न विवरण तथा कागजातहरु ठीक साँचा छन् र कुनै विवरण झुट्टा ठहरेमा प्रचलित कानूनबमोजिम सहुँला बुझाउँला ।";
const LEGAL_P3 = "यसर्थ, उपर्युक्त विवरणको आधारमा आवश्यक कारबाही गरिपाऊँ भनी अनुरोध गर्दछु ।";

const SECTOR_PRESETS: Record<SectorKey, { allRounder: Partial<GAForm>; job: Partial<GAForm> }> = {
  school: {
    allRounder: {
      opening_salutation: "आदरणीय प्रधानाध्यापकज्यू",
      recipient_designation: "प्रधानाध्यापकज्यू",
      recipient_organization: "श्री ………………… विद्यालय",
      recipient_address: "…………………, जिल्ला",
      subject_line: "सन्तानको भर्ना / छुट्टी / सिफारिस सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… भएकोले तहाँ श्री ………………… विद्यालयमा अध्ययनरत / भर्ना हुने मेरो सन्तान ………………… को भर्ना / छुट्टी / सिफारिसका लागि यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "नागरिकताको प्रमाणित प्रतिलिपि",
      enclosure_2: "जन्म / भर्नासम्बन्धी प्रमाणपत्र",
      enclosure_3: "पासपोर्ट साइजको फोटो",
    },
    job: {
      job_recipient_designation: "प्रधानाध्यापकज्यू / व्यवस्थापन समितिज्यू",
      opening_salutation: "महोदय",
      recipient_organization: "श्री ………………… विद्यालय",
      recipient_address: "…………………, जिल्ला",
      vacancy_source: "विद्यालयको सूचना / राष्ट्रिय दैनिक पत्रिका",
    },
  },
  "government-office": {
    allRounder: {
      opening_salutation: "श्रीमान् कार्यालय प्रमुखज्यू",
      recipient_designation: "कार्यालय प्रमुखज्यू / वडा अध्यक्षज्यू / शाखा अधिकृतज्यू",
      recipient_organization: "श्री ………………… वडा कार्यालय / सरकारी कार्यालय",
      recipient_address: "…………………, जिल्ला",
      subject_line: "सिफारिस / प्रमाणित प्रतिलिपि / अनुसन्धान सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… , नागरिकता नं. …………… भएकोले तहाँ कार्यालयमा ………………… सम्बन्धमा यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "नागरिकताको प्रमाणित प्रतिलिपि",
      enclosure_2: "घर जग्गा जग्गाको लालपुर्जा / कित्ताको प्रतिलिपि (आवश्यक भएमा)",
      enclosure_3: "सम्बन्धित अन्य कागजात",
    },
    job: {
      job_recipient_designation: "कार्यालय प्रमुखज्यू / पदपूर्ति समितिज्यू",
      opening_salutation: "महोदय",
      recipient_organization: "श्री ………………… कार्यालय",
      recipient_address: "…………………, जिल्ला",
      vacancy_source: "गोर्खापत्र / राष्ट्रिय दैनिक पत्रिका",
    },
  },
  campus: {
    allRounder: {
      opening_salutation: "आदरणीय क्याम्पस प्रमुखज्यू",
      recipient_designation: "क्याम्पस प्रमुखज्यू",
      recipient_organization: "श्री ………………… क्याम्पस",
      recipient_address: "…………………, जिल्ला",
      subject_line: "भर्ना / आंशिक शुल्क न्छुट / स्थानान्तरण सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… , परीक्षा रोल नं. …………… , संकाय …………… भएकोले तहाँ क्याम्पसमा भर्ना / आंशिक शुल्क न्छुट / स्थानान्तरणका लागि यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "पूर्व शैक्षिक योग्यताका प्रमाणपत्रहरुको प्रतिलिपि",
      enclosure_2: "चारित्रिक प्रमाणपत्र",
      enclosure_3: "नागरिकताको प्रमाणित प्रतिलिपि",
    },
    job: {
      job_recipient_designation: "क्याम्पस प्रमुखज्यू / सेवा समितिज्यू",
      opening_salutation: "महोदय",
      recipient_organization: "श्री ………………… क्याम्पस",
      recipient_address: "…………………, जिल्ला",
      vacancy_source: "क्याम्पसको सूचना / पत्रिका",
    },
  },
  guardian: {
    allRounder: {
      opening_salutation: "आदरणीय अभिभावकज्यू",
      recipient_designation: "अभिभावकज्यू",
      recipient_organization: "………………… (संस्था / समिति)",
      recipient_address: "…………………",
      subject_line: "सन्तानको भर्ना / उपस्थिति / सूचना सम्बन्धमा ।",
      body_paragraph_1: "म ………………… का/की अभिभावक भएकोले मेरो सन्तान ………………… सम्बन्धी भर्ना / उपस्थिति / सूचना बारे यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "सन्तानको जन्मदर्ता प्रमाणपत्र",
      enclosure_2: "अभिभावकको नागरिकता प्रतिलिपि",
      enclosure_3: "",
    },
    job: {
      job_recipient_designation: "………………… (पद)",
      opening_salutation: "महोदय",
      recipient_organization: "………………… (संस्था)",
      recipient_address: "…………………",
      vacancy_source: "…………………",
    },
  },
  "private-job": {
    allRounder: {
      opening_salutation: "श्रीमान् ज्यू",
      recipient_designation: "मानव संसाधन प्रमुखज्यू / प्रबन्ध निर्देशकज्यू",
      recipient_organization: "………………… प्रा. लि. / कम्पनी",
      recipient_address: "…………………",
      subject_line: "………………… सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… भएकोले तहाँ संस्थामा ………………… सम्बन्धमा यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "नागरिकताको प्रमाणित प्रतिलिपि",
      enclosure_2: "",
      enclosure_3: "",
    },
    job: {
      job_recipient_designation: "मानव संसाधन प्रमुखज्यू / प्रबन्ध निर्देशकज्यू",
      opening_salutation: "महोदय",
      recipient_organization: "………………… प्रा. लि. / कम्पनी",
      recipient_address: "…………………",
      applied_post: "……… (आवेदन गर्ने पद)",
      post_level: "……… तह / श्रेणी",
      vacancy_source: "रोजगारी सम्बन्धी वेबसाइट / पत्रिका",
      advertisement_no: "………",
      academic_qualification: "……… (उत्तीर्ण गरेको तह / विषय)",
      work_experience: "……… वर्ष",
      skills_and_training: "………",
    },
  },
  "government-job": {
    allRounder: {
      opening_salutation: "श्रीमान् ज्यू",
      recipient_designation: "अध्यक्षज्यू / प्रमुखज्यू / पदपूर्ति समितिज्यू",
      recipient_organization: "श्री ………………… कार्यालय",
      recipient_address: "…………………",
      subject_line: "………………… सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… , नागरिकता नं. …………… भएकोले तहाँ कार्यालयमा ………………… सम्बन्धमा यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "नागरिकताको प्रमाणित प्रतिलिपि",
      enclosure_2: "",
      enclosure_3: "",
    },
    job: {
      job_recipient_designation: "अध्यक्षज्यू / प्रमुखज्यू / पदपूर्ति समितिज्यू",
      opening_salutation: "महोदय",
      recipient_organization: "लोक सेवा आयोग / श्री ………………… कार्यालय",
      recipient_address: "…………………",
      applied_post: "……… (आवेदन गर्ने पद)",
      post_level: "……… तह / श्रेणी",
      vacancy_source: "गोर्खापत्र / राष्ट्रिय दैनिक पत्रिका",
      advertisement_no: "………",
      academic_qualification: "……… (उत्तीर्ण गरेको तह / विषय)",
      work_experience: "……… वर्ष",
      skills_and_training: "………",
    },
  },
  other: {
    allRounder: {
      opening_salutation: "श्रीमान् ज्यू",
      recipient_designation: "………………… (पद)",
      recipient_organization: "………………… (संस्था / कार्यालय)",
      recipient_address: "…………………",
      subject_line: "………………… सम्बन्धमा ।",
      body_paragraph_1: "म निवेदक ………………… , बस्ने ठेगाना ………………… भएकोले ………………… सम्बन्धमा यो निवेदन पेश गर्दछु ।",
      body_paragraph_2: LEGAL_P2,
      body_paragraph_3: LEGAL_P3,
      enclosure_1: "",
      enclosure_2: "",
      enclosure_3: "",
    },
    job: {
      job_recipient_designation: "………………… (पद)",
      opening_salutation: "महोदय",
      recipient_organization: "………………… (संस्था / कार्यालय)",
      recipient_address: "…………………",
      vacancy_source: "…………………",
    },
  },
};

/* job sectors automatically switch the format to the job application */
const JOB_SECTORS: ReadonlySet<string> = new Set(["private-job", "government-job"]);

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* ══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ══════════════════════════════════════════════════════════════
   Txt / Area / Paper / Section were previously defined INSIDE the
   screen component. A component re-created on every render is a
   NEW type to React's reconciler, so every keystroke unmounted
   and remounted every input — the caret vanished and typing felt
   broken. They now live at module scope (one stable identity for
   the whole session) and read the live form binding through
   GAFormCtx, so every existing <Txt k="…"/> / <Area k="…"/> call
   site stays byte-for-byte unchanged. */
const GAFormCtx = createContext<{
  data: GAForm;
  set: (patch: Partial<GAForm>) => void;
  issueFor: (key: keyof GAForm) => string | undefined;
} | null>(null);

/* ── bound inputs (module scope ⇒ no remount, caret survives) ── */
function Txt({ k, ph, className }: { k: keyof GAForm; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(GAFormCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`ga-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<GAForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

function Area({ k, ph, rows = 3, className }: { k: keyof GAForm; ph?: string; rows?: number; className?: string }) {
  const { data, set, issueFor } = useContext(GAFormCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`ga-${String(k)}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<GAForm>)}
      placeholder={ph}
      rows={rows}
      aria-invalid={!!issue}
      className={cn(inputCls, "thin-scroll resize-y bg-[var(--panel)] leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers (mirror of the server layout) ─────── */
const devDigit = (n: number) => "०१२३४५६७८९"[n] ?? String(n);
const withComma = (v: string) => {
  const t = v.trim().replace(/[,\s]+$/, "");
  return t ? `${t},` : "";
};
const jobSubjectOf = (d: GAForm) =>
  `${d.applied_post.trim() || "………"} पदमा नियुक्ति / रोजगारीका लागि आवेदन पेश गरिएको बारे ।`;

/* ── the live A4 preview (Kalimati, exactly as the .docx) ────── */
function Paper({ compact, data, mode }: { compact?: boolean; data: GAForm; mode: Mode }) {
  const enclosures = mode === "job"
    ? [data.job_enclosure_1, data.job_enclosure_2, data.job_enclosure_3, data.job_enclosure_4].map((x) => x.trim()).filter(Boolean)
    : [data.enclosure_1, data.enclosure_2, data.enclosure_3].map((x) => x.trim()).filter(Boolean);
  const jobSubject = jobSubjectOf(data);
  const enclosureTitle = mode === "job" ? "आवेदन साथ संलग्न कागजातहरुः" : "संलग्न कागजात / प्रमाणहरुः";
  const heading = data.doc_header_title.trim() || HEADER_TITLE[mode];
  return (
    <div
      style={{ fontFamily: PREVIEW_FONT }}
      className={cn(
        "mx-auto w-full max-w-[560px] bg-white text-[#1a1a1a] shadow-[0_24px_60px_-30px_rgba(0,0,0,.45)]",
        compact ? "rounded-md p-[7%]" : "rounded-lg p-[9%]"
      )}
    >
      {/* centered heading */}
      <p className="text-center font-bold leading-snug" style={{ fontSize: compact ? 13 : 15 }}>{heading}</p>
      <div className="mt-2 space-y-[1px]" style={{ fontSize: 9.5 }}>
        {data.ref_no.trim() && <p>दर्ता / पत्र संख्या (संस्थागत भएमा)ः {data.ref_no.trim()}</p>}
        {data.dispatch_no.trim() && <p>चलानी नं. (संस्थागत भएमा)ः {data.dispatch_no.trim()}</p>}
      </div>
      {data.application_date.trim() && (
        <p className="mt-1 text-right font-bold" style={{ fontSize: 11 }}>{`मितिः ${data.application_date.trim()}`}</p>
      )}
      <div className="mt-2" style={{ fontSize: 11 }}>
        {(mode === "job" ? data.job_recipient_designation : data.recipient_designation).trim() && (
          <p>{`श्रीमान् ${(mode === "job" ? data.job_recipient_designation : data.recipient_designation).trim().replace(/[,\s]+$/, "")},`}</p>
        )}
        {data.recipient_organization.trim() && <p>{`${data.recipient_organization.trim()},`}</p>}
        {data.recipient_address.trim() && <p>{`${data.recipient_address.trim()} ।`}</p>}
        {mode === "all-rounder" && data.through_or_cc.trim() && (
          <p className="mt-1" style={{ fontSize: 9.5 }}>{`मार्फत / बोधार्थ (आवश्यक भएमा)ः ${data.through_or_cc.trim()}`}</p>
        )}
      </div>
      {/* centered subject */}
      <p className="mt-2 text-center font-bold" style={{ fontSize: 12 }}>
        {`विषयः ${mode === "job" ? jobSubject : (data.subject_line.trim() || "………")}`}
      </p>
      {(data.opening_salutation.trim() || mode === "job") && (
        <p className="mt-1" style={{ fontSize: 11 }}>{withComma(data.opening_salutation.trim() || "महोदय")}</p>
      )}
      {/* body */}
      <div className="mt-1 space-y-1 text-justify" style={{ fontSize: 11, lineHeight: 1.55 }}>
        {mode === "all-rounder" ? (
          [data.body_paragraph_1, data.body_paragraph_2, data.body_paragraph_3]
            .map((b) => b.trim())
            .filter(Boolean)
            .map((b, i) => <p key={i}>{b}</p>)
        ) : (
          <>
            <p>{`उपर्युक्त सम्बन्धमा तहाँ ${data.recipient_organization.trim() || "………"} द्वारा मिति ${data.vacancy_notice_date.trim() || "………"} मा ${data.vacancy_source.trim() || "………"} मार्फत प्रकाशित विज्ञापन (विज्ञापन नं. ${data.advertisement_no.trim() || "………"}) अनुसार रिक्त रहेको ${data.applied_post.trim() || "………"} (तह / श्रेणीः ${data.post_level.trim() || "………"}) पदको लागि म तपसिल बमोजिमको शैक्षिक योग्यता, अनुभव तथा सीप भएको योग्य नेपाली नागरिक भएको हुँदा उक्त पदमा रही इमान्दारीपूर्वक सेवा गर्ने अभिलाषा सहित यो आवेदन पत्र पेश गर्दछु ।`}</p>
            <p>{`मेरो शैक्षिक योग्यता ${data.academic_qualification.trim() || "………"}, कार्य अनुभव ${data.work_experience.trim() || "………"} तथा विशेष सीप/तालिम ${data.skills_and_training.trim() || "………"} रहेको व्यहोरा अनुरोध गर्दछु । मैले पेश गरेका सम्पूर्ण शैक्षिक तथा व्यक्तिगत विवरणहरु ठीक साँचो छन्; कुनै व्यहोरा झुट्टा ठहरेमा प्रचलित कानून बमोजिम सहुँला बुझाउँला ।`}</p>
            <p>{`अतः मेरो योग्यता, अनुभव र कार्यदक्षताको उचित मूल्याङ्कन गरी उक्त ${data.applied_post.trim() || "………"} पदमा छनोट तथा नियुक्त गरिदिनुहुन हार्दिक अनुरोध गर्दछु ।`}</p>
          </>
        )}
      </div>
      {/* enclosures */}
      {enclosures.length > 0 && (
        <div className="mt-2" style={{ fontSize: 11 }}>
          <p className="font-bold">{enclosureTitle}</p>
          <div className="mt-0.5 space-y-[1px]" style={{ fontSize: 10.5 }}>
            {enclosures.map((e, i) => <p key={i}>{`${devDigit(i)}. ${e}`}</p>)}
          </div>
        </div>
      )}
      {data.left_footer_note.trim() && (
        <p className="mt-2" style={{ fontSize: 9.5 }}>{data.left_footer_note.trim()}</p>
      )}
      {/* signature block */}
      <div className="mt-4 font-bold" style={{ fontSize: 10.5, lineHeight: 1.5 }}>
        <p>{data.closing_salutation.trim() || "भवदीय,"}</p>
        <p className="mt-2">..............................................</p>
        <p className="mt-1">{`नामः ${data.applicant_name.trim() || "………"}`}</p>
        {data.applicant_role_or_id.trim() && <p>{`पद / हैसियत (भएमा)ः ${data.applicant_role_or_id.trim()}`}</p>}
        {data.applicant_address.trim() && <p>{`ठेगानाः ${data.applicant_address.trim()}`}</p>}
        {data.applicant_phone.trim() && <p>{`सम्पर्क नं.ः ${data.applicant_phone.trim()}`}</p>}
        {data.applicant_email.trim() && <p>{`इमेलः ${data.applicant_email.trim()}`}</p>}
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
export default function GeneralApplication({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, lang, toast , openServicePaywall} = useApp();

  const [mode, setMode] = useState<Mode>("all-rounder");
  const [sector, setSector] = useState<SectorKey | "">("");
  const [data, setData] = useState<GAForm>(() => ({
    ...EMPTY,
    application_date: formatBsFull(todayBs()),
  }));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  const set = (patch: Partial<GAForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── mode switching ────────────────────────────────────────── */
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setResult(null);
    setData((d) => {
      const patch: Partial<GAForm> = {};
      /* swap the centered heading unless the visitor customized it */
      const heading = d.doc_header_title.trim();
      if (!heading || heading === HEADER_TITLE[mode]) patch.doc_header_title = HEADER_TITLE[next];
      if (next === "job") {
        if (!d.job_recipient_designation.trim()) patch.job_recipient_designation = d.recipient_designation;
        if (!d.opening_salutation.trim()) patch.opening_salutation = "महोदय";
        if (!d.job_enclosure_1.trim()) {
          patch.job_enclosure_1 = JOB_ENCLOSURES[0];
          patch.job_enclosure_2 = JOB_ENCLOSURES[1];
          patch.job_enclosure_3 = JOB_ENCLOSURES[2];
          patch.job_enclosure_4 = JOB_ENCLOSURES[3];
        }
      }
      return { ...d, ...patch };
    });
  };

  /* ── sector preset auto-fill ───────────────────────────────── */
  const applySector = (key: SectorKey) => {
    setSector(key);
    setResult(null);
    const preset = SECTOR_PRESETS[key];
    const nextMode: Mode = JOB_SECTORS.has(key) ? "job" : mode;
    if (nextMode !== mode) setMode(nextMode);

    setData((d) => {
      /* NB: preset keys are allRounder/job, the mode literals are
         'all-rounder'/'job' — pick explicitly, never by mode string */
      const chosen = nextMode === "job" ? preset.job : preset.allRounder;
      const patch: Partial<GAForm> = { ...chosen };
      if (nextMode === "job") {
        if (!patch.job_enclosure_1 && !d.job_enclosure_1) {
          patch.job_enclosure_1 = JOB_ENCLOSURES[0];
          patch.job_enclosure_2 = JOB_ENCLOSURES[1];
          patch.job_enclosure_3 = JOB_ENCLOSURES[2];
          patch.job_enclosure_4 = JOB_ENCLOSURES[3];
        }
        if (patch.job_recipient_designation && !d.recipient_designation.trim()) patch.recipient_designation = patch.job_recipient_designation;
      }
      /* the heading follows the format, unless customized */
      const heading = d.doc_header_title.trim();
      patch.doc_header_title = !heading || heading === HEADER_TITLE["all-rounder"] || heading === HEADER_TITLE.job
        ? HEADER_TITLE[nextMode]
        : d.doc_header_title;
      return { ...d, ...patch };
    });
    toast(
      p("क्षेत्र छानियो — सम्बोधन, विषय र निवेदनका वाक्यहरु स्वतः भरिए, तपाईं बदल्न सक्नुहुन्छ।", "Sector applied — salutation, recipient, subject and body auto-filled; edit anything you like."),
      "ok"
    );
  };

  /* ── validation ───────────────────────────────────────────── */
  const issues = useMemo(() => {
    const list: { key: keyof GAForm; msg: string }[] = [];
    if (!data.applicant_name.trim()) list.push({ key: "applicant_name", msg: p("निवेदकको नाम आवश्यक छ", "Applicant name is required") });
    if (mode === "all-rounder") {
      if (!data.subject_line.trim()) list.push({ key: "subject_line", msg: p("विषय राख्नुहोस्", "Subject is required") });
      if (!data.body_paragraph_1.trim()) list.push({ key: "body_paragraph_1", msg: p("निवेदनको मुख्य वाक्य लेख्नुहोस्", "The main paragraph is required") });
      if (!data.recipient_designation.trim()) list.push({ key: "recipient_designation", msg: p("सम्बोधन गर्ने पद आवश्यक छ", "Recipient designation is required") });
    } else {
      if (!data.applied_post.trim()) list.push({ key: "applied_post", msg: p("आवेदन गर्ने पद आवश्यक छ", "Applied post is required") });
      if (!data.job_recipient_designation.trim()) list.push({ key: "job_recipient_designation", msg: p("सम्बोधन गर्ने पद आवश्यक छ", "Recipient designation is required") });
    }
    return list;
  }, [data, mode, p]);

  const issueFor = (key: keyof GAForm) => (showErrors ? issues.find((i) => i.key === key)?.msg : undefined);

  /* ── generate & download ──────────────────────────────────── */
  const generate = async () => {
    if (issues.length > 0) {
      setShowErrors(true);
      toast(issues[0].msg, "warn");
      document.getElementById(`ga-${String(issues[0].key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      /* apiUrl() carries the sandbox gateway port (XTransformPort) and
         readCsrfCookie() double-submits the session's CSRF token — the
         same pattern the shared JSON client uses for mutations. */
      const res = await fetch(apiUrl("/general-application/generate"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": readCsrfCookie() },
        body: JSON.stringify({ mode, sector, ...data }),
      });
      /* ── Phase 2/3 billing gate response — one-time service-card
         purchase paywall (shared Khalti QR flow, mounts globally). */
      if (res.status === 402) {
        const j402 = await res.clone().json().catch(() => null);
        if (j402?.error?.details?.requires_payment) {
          openServicePaywall({ slug: "nibedan", amount: j402.error.details.amount_npr ?? 0, title: "General Application (निवेदन)", titleNe: "सामान्य निवेदन" });
          return;
        }
        /* non-payment 402 (quota / subscribe) — the generic error
           handler below shows the server's message */
      }
      if (!res.ok) {
        let msg = p("निवेदन बनाउन सकिएन — पुनः प्रयास गर्नुहोस्", "Could not generate the application — please try again");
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
      const name = m ? decodeURIComponent(m[1]) : mode === "job" ? "Rozgari_Aavedan.docx" : "Nivedan_Patra.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("कागजात तयार भयो — डाउनलोड सुरु भयो", "Document ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* job-mode subject line — shown in the form hint; the stable
     module-level Paper derives its own copy from jobSubjectOf() */
  const jobSubject = jobSubjectOf(data);

  /* ── render ───────────────────────────────────────────────── */
  /* the provider hands every stable module-level input its live
     form binding; the value object is rebuilt per render, which
     only re-renders the fields — the DOM inputs are never
     remounted, so the caret never jumps */
  return (
    <GAFormCtx.Provider value={{ data, set, issueFor }}>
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
              {p("स्वतः निवेदन बनाउने", "Auto-generate your application")}
            </p>
          </div>
          <h1 className="mt-1 font-display text-[clamp(1.35rem,3vw,1.85rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {p("सामान्य निवेदन पत्र", "General Application (निवेदन)")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="free">{p("निःशुल्क", "Free")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="file-text" className="h-3.5 w-3.5" />{p("कुनै पनि कार्यालयलाई", "For any office")}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("३ मिनेट", "3 min")}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="primary" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
            {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
          </Btn>
        </div>
      </div>

      {/* 1 — application type selector */}
      <Card className="p-4 sm:p-5" grad>
        <p className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          <Icon n="type" className="h-4 w-4 text-[var(--brand-fg)]" />
          {p("आवेदनको प्रकार", "Application type")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            {
              m: "all-rounder" as Mode, icon: "file-text",
              ne: "निवेदन पत्र", en: "All-Rounder Application",
              dNe: "सिफारिस, स्वीकृति, अनुरोध, सूचना — संस्थागत वा व्यक्तिगत कुनै पनि औपचारिक निवेदन ।",
              dEn: "Recommendations, approvals, requests, notices — any formal institutional or personal application.",
            },
            {
              m: "job" as Mode, icon: "briefcase",
              ne: "पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र", en: "Job Application",
              dNe: "निजी वा सरकारी पदपूर्ति / रिक्त पदका लागि औपचारिक आवेदन ।",
              dEn: "Formal application for private or government vacancy / recruitment.",
            },
          ]).map((o) => (
            <button
              key={o.m}
              onClick={() => switchMode(o.m)}
              aria-pressed={mode === o.m}
              className={cn(
                "group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300",
                mode === o.m
                  ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_16px_34px_-20px_var(--shadow-a)]"
                  : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:shadow-[0_18px_40px_-22px_var(--shadow-a)]"
              )}
            >
              <span className="pointer-events-none absolute -right-8 -top-8 h-[64px] w-[64px] rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-20 grad-fill" />
              <span className="flex items-start gap-3">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all duration-300",
                  mode === o.m
                    ? "grad-fill border-transparent text-white shadow-[0_10px_22px_-10px_var(--shadow-a)]"
                    : "border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] text-[var(--brand-fg)] group-hover:grad-fill group-hover:border-transparent group-hover:text-white")}>
                  <Icon n={o.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-bold leading-snug text-[var(--ink)]">{lang === "ne" ? o.ne : o.en}</span>
                  <span className="mt-0.5 block text-[10.5px] font-medium text-[var(--ks-muted)]">{lang === "ne" ? o.en : o.ne}</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? o.dNe : o.dEn}</span>
                </span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      {/* 2 — sector presets */}
      <Card className="p-4 sm:p-5">
        <p className="mb-1 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
          <Icon n="target" className="h-4 w-4 text-[var(--brand-fg)]" />
          {p("क्षेत्र / सन्दर्भ छान्नुहोस् (स्वतः भरिन्छ)", "Sector / context (auto-fills)")}
        </p>
        <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
          {p("क्षेत्र छान्दा सम्बोधन, कार्यालय, विषय र निवेदनका वाक्यहरु स्वतः भरिन्छन् — हरेक विवरण आफुअनुसार बदल्न सकिन्छ।",
            "Pick a sector to auto-fill the salutation, recipient, subject and body — every line stays fully editable.")}
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {SECTORS.map((s) => (
            <button
              key={s.key}
              onClick={() => applySector(s.key)}
              aria-pressed={sector === s.key}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-all duration-300",
                sector === s.key
                  ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_14px_30px_-18px_var(--shadow-a)]"
                  : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_40%,transparent)]"
              )}
            >
              <span className={cn("flex h-9 w-9 items-center justify-center rounded-lg border transition-all duration-300",
                sector === s.key ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] text-[var(--brand-fg)]")}>
                <Icon n={s.icon} className="h-4 w-4" />
              </span>
              <span className="text-[11.5px] font-bold leading-tight text-[var(--ink)]">{s.ne}</span>
              <span className="text-[9px] font-medium uppercase tracking-wide text-[var(--ks-muted)]">{s.en}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* form + preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the dynamic form ── */}
        <div className="space-y-4 xl:col-span-7">
          {/* 3 — header & metadata */}
          <Section icon="pen" title={p("पत्रको हेडर तथा मिति", "Header & metadata")}>
            <Field label={p("पत्रको शीर्षक (माथि बीचमा छपाई हुन्छ)", "Document header title (printed centered)")} required>
              <Txt k="doc_header_title" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("निवेदन मिति", "Application date")}>
                <Txt k="application_date" ph="२०८२ साल मंसिर २ गते" />
              </Field>
              <Field label={p("मार्फत / बोधार्थ (आवश्यक भएमा)", "Through / CC (if needed)")}>
                <Txt k="through_or_cc" />
              </Field>
              <Field label={p("दर्ता / पत्र संख्या (संस्थागत भएमा)", "Ref. no. (institutional)")}>
                <Txt k="ref_no" />
              </Field>
              <Field label={p("चलानी नं. (संस्थागत भएमा)", "Dispatch no. (institutional)")}>
                <Txt k="dispatch_no" />
              </Field>
            </div>
          </Section>

          {/* 4 — recipient & subject */}
          <Section icon="user-check" title={p("सम्बोधन तथा विषय", "Recipient & subject")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("सम्बोधन गर्ने पद", "Recipient designation")} required>
                {mode === "job" ? <Txt k="job_recipient_designation" ph="मानव संसाधन प्रमुखज्यू" /> : <Txt k="recipient_designation" ph="प्रधानाध्यापकज्यू" />}
              </Field>
              <Field label={p("कार्यालय / संस्थाको नाम", "Recipient organization")}>
                <Txt k="recipient_organization" ph="श्री ……… कार्यालय" />
              </Field>
              <Field label={p("ठेगाना", "Recipient address")}>
                <Txt k="recipient_address" />
              </Field>
              <Field label={p("सुरुको सम्बोधन", "Opening salutation")}>
                <Txt k="opening_salutation" ph="श्रीमान् ज्यू" />
              </Field>
            </div>
            {mode === "all-rounder" ? (
              <Field label={p("विषय", "Subject")} required hint={p("बीचमा छपाई हुने विषय पङ्क्ति ।", "Printed as the centered subject line.")}>
                <Txt k="subject_line" ph="……… सम्बन्धमा ।" />
              </Field>
            ) : (
              <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_25%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] p-3">
                <p className="text-[11px] font-bold text-[var(--brand-fg)]">{p("विषय (पद छानेपछि स्वतः तयार हुन्छ)", "Subject (auto-composed from the post)")}</p>
                <p className="mt-1 text-[12px] font-semibold text-[var(--ink)]">{jobSubject}</p>
              </div>
            )}
          </Section>

          {/* 5 — body (mode-aware) */}
          {mode === "all-rounder" ? (
            <Section icon="notebook" title={p("निवेदनको विवरण", "Application body")}
              sub={p("तीन अनुच्छेदसम्म — खाली अनुच्छेद छपाई हुँदैन।", "Up to three paragraphs — empty ones are skipped.")}>
              <Field label={p("पहिलो अनुच्छेद (मुख्य विषयवस्तु)", "Paragraph 1 (main content)")} required>
                <Area k="body_paragraph_1" rows={4} ph={lang === "ne" ? "म निवेदक ……… , बस्ने ठेगाना ……… भएकोले ……" : "I, the applicant, resident of …, hereby submit …"} />
              </Field>
              <Field label={p("दोस्रो अनुच्छेद (कानूनी पुष्टि)", "Paragraph 2 (legal assurance)")}>
                <Area k="body_paragraph_2" rows={3} />
              </Field>
              <Field label={p("तेस्रो अनुच्छेद (निवेदन / अनुरोध)", "Paragraph 3 (request)")}>
                <Area k="body_paragraph_3" rows={2} />
              </Field>
            </Section>
          ) : (
            <Section icon="notebook" title={p("आवेदनको विवरण", "Job application details")}
              sub={p("औपचारिक ढाँचाका वाक्यहरु यी विवरणबाट स्वतः तयार हुन्छन् ।", "The official sentences are composed from these details.")}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={p("आवेदन गर्ने पद", "Applied post")} required>
                  <Txt k="applied_post" ph="सफ्टवेयर इन्जिनियर / शिक्षक / ……" />
                </Field>
                <Field label={p("तह / श्रेणी", "Post level")}>
                  <Txt k="post_level" ph="……… तह" />
                </Field>
                <Field label={p("विज्ञापन प्रकाशित मिति", "Vacancy notice date")}>
                  <Txt k="vacancy_notice_date" ph="२०८२ साल ……… ……… गते" />
                </Field>
                <Field label={p("विज्ञापनको स्रोत", "Vacancy source")}>
                  <Txt k="vacancy_source" ph="गोर्खापत्र / कामज / ……" />
                </Field>
                <Field label={p("विज्ञापन नं.", "Advertisement no.")}>
                  <Txt k="advertisement_no" />
                </Field>
                <Field label={p("कार्य अनुभव", "Work experience")}>
                  <Txt k="work_experience" ph="……… वर्ष" />
                </Field>
              </div>
              <Field label={p("शैक्षिक योग्यता", "Academic qualification")}>
                <Area k="academic_qualification" rows={2} ph="……… (उत्तीर्ण गरेको तह / विषय)" />
              </Field>
              <Field label={p("विशेष सीप / तालिम", "Skills & training")}>
                <Area k="skills_and_training" rows={2} />
              </Field>
            </Section>
          )}

          {/* 6 — enclosures */}
          <Section icon="clipboard-check" title={p("संलग्न कागजात", "Enclosures")}
            sub={p("खाली लाइनहरु छपाई हुँदैनन्।", "Empty lines are skipped in the print.")}>
            {mode === "all-rounder" ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={p("१.", "1.")}><Txt k="enclosure_1" /></Field>
                <Field label={p("२.", "2.")}><Txt k="enclosure_2" /></Field>
                <Field label={p("३.", "3.")}><Txt k="enclosure_3" /></Field>
              </div>
            ) : (
              <div className="space-y-3">
                <Field label={p("१.", "1.")}><Txt k="job_enclosure_1" /></Field>
                <Field label={p("२.", "2.")}><Txt k="job_enclosure_2" /></Field>
                <Field label={p("३.", "3.")}><Txt k="job_enclosure_3" /></Field>
                <Field label={p("४.", "4.")}><Txt k="job_enclosure_4" /></Field>
              </div>
            )}
          </Section>

          {/* 7 — applicant & signatory */}
          <Section icon="users" title={p("निवेदक तथा हस्ताक्षर खण्ड", "Applicant & signature block")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("निवेदकको पूरा नाम", "Applicant full name")} required>
                <Txt k="applicant_name" />
              </Field>
              <Field label={p("पद / हैसियत (भएमा)", "Role / ID (if any)")}>
                <Txt k="applicant_role_or_id" />
              </Field>
              <Field label={p("ठेगाना", "Address")}>
                <Txt k="applicant_address" />
              </Field>
              <Field label={p("सम्पर्क नं.", "Phone")}>
                <Txt k="applicant_phone" ph="९८………" />
              </Field>
              <Field label={p("इमेल", "Email")}>
                <Txt k="applicant_email" ph="you@example.com" />
              </Field>
              <Field label={p("अन्तिम सम्बोधन", "Closing salutation")}>
                <Txt k="closing_salutation" ph="भवदीय, / सधैं भक्त," />
              </Field>
            </div>
            <Field label={p("पत्रको तल्लो कागजात-पङ्क्ति (ऐच्छिक)", "Left footer note (optional)")}
              hint={p("जस्तै: यो निवेदन आफ्नै ज्ञान तथा विवेकमा पेश गरेको हुँ ।", "e.g. a self-declaration line printed under the enclosures.")}>
              <Txt k="left_footer_note" />
            </Field>
          </Section>

          {/* generate row (bottom of form) */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
            <div>
              <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                {p("सबै भयो? अब कागजात बनाउनुहोस् ।", "All set? Generate your document.")}
              </p>
              <p className="text-[11px] text-[var(--ks-muted)]">
                {p("Kalimati फन्टमा A4 ढाँचाको .docx तुरुन्तै डाउनलोड हुन्छ ।", "An A4 .docx in Kalimati font downloads instantly.")}
              </p>
            </div>
            <Btn variant="primary" size="lg" icon={busy ? "timer" : "file-down"} disabled={busy} onClick={generate}>
              {busy ? p("बनाइँदै…", "Generating…") : p(".docx बनाउनुहोस्", "Generate .docx")}
            </Btn>
          </Card>
        </div>

        {/* ── right: live preview ── */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                <Icon n="eye" className="h-4 w-4 text-[var(--brand-fg)]" />
                {p("पूर्वावलोकन (असली छपाई जस्तै)", "Live preview (as printed)")}
              </p>
              <Badge tone="muted">A4 · Kalimati</Badge>
            </div>
            <div className="thin-scroll max-h-[74vh] overflow-y-auto rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_10%,transparent)] p-3">
              <Paper data={data} mode={mode} />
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
                      {p("कागजात तयार भयो", "Document ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </GAFormCtx.Provider>
  );
}
