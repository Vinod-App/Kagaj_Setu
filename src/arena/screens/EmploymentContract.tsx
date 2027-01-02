"use client";
/* ══════════════════════════════════════════════════════════════
   Employment Service Contract Pack — Complete 6-Page Reconstruction
     • Page 1: नियुक्ति पत्र (Appointment Letter)
     • Page 2: रोजगार करारनामा (Employment Contract — दफा ११)
     • Page 3: Joining KYC तथा गोपनीयता कबुलियतनामा (NDA)
     • Page 4: Confirmation Letter + Experience & Relieving Letter
     • Pages 5–6: रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र (Navy #1E3A8A)
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";

const DRAFT_KEY = "ks:draft:employment-contract:v2";
const DOCS_KEY = "ks:docs:employment-contract:v2";
const KALIMATI_FONT = "'Kalimati', 'Noto Sans Devanagari', 'Mangal', sans-serif";

export interface EmploymentContractForm {
  contract_date: string;
  contract_place: string;
  company_name_np: string;
  company_reg_no: string;
  company_pan: string;
  company_address: string;
  company_phone: string;
  company_rep_name: string;
  company_rep_designation: string;

  employee_name: string;
  employee_father_name: string;
  employee_citizenship_no: string;
  employee_citizenship_district: string;
  employee_address: string;
  employee_phone: string;
  employee_email: string;

  department: string;
  job_title: string;
  job_level: string;
  employment_type: string;
  work_location: string;
  start_date: string;
  probation_months: string;
  working_hours: string;
  duties_note: string;

  basic_salary: string;
  allowances: string;
  gross_salary: string;
  pay_day: string;
  notice_days: string;
  witness_1_name: string;
  witness_1_addr: string;
  witness_2_name: string;
  witness_2_addr: string;

  // Pages 1–4 fields
  fiscal_year: string;
  dispatch_no: string;
  issue_date: string;
  contract_no: string;
  contract_duration: string;
  daily_hours: string;
  weekly_hours: string;
  weekly_off: string;
  benefits_summary: string;
  employee_pan: string;
  employee_ssf: string;
  employee_dob: string;
  employee_temp_address: string;
  employee_spouse: string;
  employee_education: string;
  employee_experience: string;
  bank_name: string;
  bank_account_no: string;
  emergency_contact_name: string;
  emergency_relation: string;
  emergency_phone: string;
  confirmation_date: string;
  relieving_date: string;
  conduct_remark: string;
}

export interface SavedEmploymentDoc {
  id: string;
  title: string;
  company_name_np: string;
  employee_name: string;
  status: "draft" | "generated";
  updated_at: string;
  data: EmploymentContractForm;
}

function safeRead<T>(key: string, fb: T): T {
  if (typeof window === "undefined") return fb;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fb;
  } catch {
    return fb;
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

export function listSavedEmploymentDocs(): SavedEmploymentDoc[] {
  return safeRead<SavedEmploymentDoc[]>(DOCS_KEY, []);
}

export function upsertSavedEmploymentDoc(doc: SavedEmploymentDoc): void {
  const all = listSavedEmploymentDocs().filter((d) => d.id !== doc.id);
  safeWrite(DOCS_KEY, [doc, ...all]);
}

export function deleteSavedEmploymentDoc(id: string): void {
  safeWrite(DOCS_KEY, listSavedEmploymentDocs().filter((d) => d.id !== id));
}

function defaultForm(): EmploymentContractForm {
  return {
    contract_date: "२०८३ साल पुस १८ गते",
    contract_place: "काठमाडौं",
    company_name_np: "",
    company_reg_no: "",
    company_pan: "",
    company_address: "",
    company_phone: "",
    company_rep_name: "",
    company_rep_designation: "प्रबन्ध निर्देशक",

    employee_name: "",
    employee_father_name: "",
    employee_citizenship_no: "",
    employee_citizenship_district: "",
    employee_address: "",
    employee_phone: "",
    employee_email: "",

    department: "",
    job_title: "",
    job_level: "",
    employment_type: "पूर्णकालीन (स्थायी/नियमित)",
    work_location: "काठमाडौं कार्यालय",
    start_date: "२०८३ साल माघ १ गते",
    probation_months: "६",
    working_hours: "आइतबार–शुक्रबार बिहान १०:०० देखि बेलुका ५:०० बजेसम्म",
    duties_note: "कम्पनीको कार्यविवरण तथा विभागीय प्रमुखको निर्देशन बमोजिमका कार्यहरू।",

    basic_salary: "",
    allowances: "",
    gross_salary: "",
    pay_day: "प्रत्येक अंग्रेजी/नेपाली महिनाको मसान्त वा अर्को महिनाको ५ गतेभित्र",
    notice_days: "३०",
    witness_1_name: "",
    witness_1_addr: "",
    witness_2_name: "",
    witness_2_addr: "",

    fiscal_year: "२०८३/८४",
    dispatch_no: "",
    issue_date: "",
    contract_no: "",
    contract_duration: "नियमित / अनिश्चितकालीन",
    daily_hours: "८",
    weekly_hours: "४८",
    weekly_off: "शनिबार",
    benefits_summary: "श्रम ऐन, २०७४ तथा सामाजिक सुरक्षा कोष (SSF) बमोजिम",
    employee_pan: "",
    employee_ssf: "",
    employee_dob: "",
    employee_temp_address: "",
    employee_spouse: "",
    employee_education: "",
    employee_experience: "",
    bank_name: "",
    bank_account_no: "",
    emergency_contact_name: "",
    emergency_relation: "",
    emergency_phone: "",
    confirmation_date: "",
    relieving_date: "",
    conduct_remark: "उत्कृष्ट र सन्तोषजनक",
  };
}

const show = (s: string | undefined, fb = "............") => (s && s.trim() ? s.trim() : fb);
const parseNum = (s: string) => {
  const n = Number(String(s || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

type PageTab = "all" | "p1" | "p2" | "p3" | "p4" | "p5";

function EmploymentPreview({ form, tab }: { form: EmploymentContractForm; tab: PageTab }) {
  const issueDate = form.issue_date?.trim() || form.contract_date;
  const joinDate = form.start_date?.trim() || form.contract_date;
  const probText = form.probation_months ? `${form.probation_months} महिना` : "............";
  const benefits = form.benefits_summary?.trim() || "श्रम ऐन, २०७४ तथा सामाजिक सुरक्षा कोष (SSF) बमोजिम";

  const showLetterhead = () => (
    <div className="border-b-4 border-double border-black pb-2 text-center">
      <div className="text-[18px] font-bold">{show(form.company_name_np)}</div>
      <div className="text-[10.5px]">रजिष्टर्ड कार्यालयः {show(form.company_address)}</div>
      <div className="text-[9.5px]">
        कम्पनी दर्ता नं. {show(form.company_reg_no)} | स्थायी लेखा नं. (PAN): {show(form.company_pan)} | सम्पर्क: {show(form.company_phone)}
      </div>
    </div>
  );

  const pageBox = "mx-auto w-[794px] space-y-3 bg-white p-10 text-[10.5px] leading-[1.6] text-[#111827] shadow-lg";

  return (
    <div className="space-y-5" style={{ fontFamily: KALIMATI_FONT }}>
      {/* PAGE 1: Appointment Letter */}
      {(tab === "all" || tab === "p1") && (
        <div className={pageBox}>
          {showLetterhead()}
          <div className="text-center text-[10px] font-semibold">
            पत्र संख्याः {show(form.fiscal_year, "२०८३/८४")} &nbsp;|&nbsp; चलानी नं.ः {show(form.dispatch_no)} &nbsp;|&nbsp; मितिः {show(issueDate)}
          </div>
          <div>
            <div>श्री {show(form.employee_name)},</div>
            <div>ठेगानाः {show(form.employee_address)}</div>
            <div>ना.प्र.नं.ः {show(form.employee_citizenship_no)} | सम्पर्कः {show(form.employee_phone)}</div>
          </div>
          <div className="text-center font-bold underline">विषयः {show(form.job_title)} पदमा नियुक्ति गरिएको बारे ।</div>
          <p className="text-justify">
            महोदय,<br />
            उपर्युक्त सम्बन्धमा यस {show(form.company_name_np)} को रिक्त रहेको {show(form.job_title)} पदमा (विभागः {show(form.department)}, रोजगारीको किसिमः {show(form.employment_type)}) तपाईंलाई श्रम ऐन, 2074 तथा कम्पनीको प्रचलित कर्मचारी सेवा शर्त नियमावलीको अधीनमा रही मिति {show(joinDate)} गते देखि लागू हुने गरी नियुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।
          </p>
          <table className="w-full border-collapse border border-black text-[10px]">
            <tbody>
              {[
                ["पद तथा तह / विभाग", `${show(form.job_title)} (${show(form.job_level, "—")}) — ${show(form.department)}`],
                ["नियुक्ति प्रकार तथा परीक्षणकाल", `${show(form.employment_type)} | परीक्षणकालः ${probText}`],
                ["कार्यस्थल (Work Location)", show(form.work_location)],
                ["मासिक पारिश्रमिक तथा सुविधा", `आधारभूत तलब रु. ${show(form.basic_salary)} + भत्ता रु. ${show(form.allowances)} (जम्मा मासिक रु. ${show(form.gross_salary)})`],
                ["दशैं खर्च / संचय कोष / SSF", benefits],
              ].map(([k, val]) => (
                <tr key={k}>
                  <td className="w-[38%] border border-black bg-[#f3f4f6] p-1.5 font-bold">{k}</td>
                  <td className="border border-black p-1.5">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-justify">
            तपाईंले मिति {show(joinDate)} गते भित्र आवश्यक शैक्षिक योग्यता, नागरिकता, पान (PAN) प्रमाणपत्र तथा निरोगिताको प्रमाणपत्र सहित उपस्थित भई रोजगार करारनामा (Employment Contract) मा सहीछाप गरी कार्यभार सम्हाल्नुहुन अनुरोध छ । सफल कार्यकालको शुभकामना व्यक्त गर्दछौं ।
          </p>
          <div className="grid grid-cols-2 gap-8 pt-6 text-[10px]">
            <div>
              <div className="mb-8 font-bold">नियुक्ति बुझिलिने कर्मचारीः</div>
              <div>........................................</div>
              <div>नामः {show(form.employee_name)}</div>
              <div>मितिः {show(joinDate)}</div>
            </div>
            <div>
              <div className="mb-8 font-bold">कम्पनीको तर्फबाट (रोजगारदाता):</div>
              <div>........................................</div>
              <div>नामः {show(form.company_rep_name)}</div>
              <div>पदः {show(form.company_rep_designation)} (छाप)</div>
            </div>
          </div>
        </div>
      )}

      {/* PAGE 2: Sec 11 Employment Contract */}
      {(tab === "all" || tab === "p2") && (
        <div className={pageBox}>
          <div className="text-center">
            <div className="text-[14px] font-bold underline">रोजगार करारनामा (Employment Contract)</div>
            <div className="text-[10px] font-semibold">(नेपालको श्रम ऐन, 2074 को दफा 11 तथा श्रम नियमावली, 2075 बमोजिम तयार गरिएको)</div>
            <div className="text-[10px] font-semibold">
              करार नं.ः {show(form.contract_no)} | मितिः {show(form.contract_date)} | स्थानः {show(form.contract_place)}
            </div>
          </div>
          <p className="text-justify">
            आज मिति {show(form.contract_date)} गते का दिन {show(form.contract_place)} मा देहायका रोजगारदाता र श्रमिक/कर्मचारीबीच श्रम ऐन, 2074 बमोजिम सेवा शर्त, पारिश्रमिक, कामको समय तथा दायित्व निर्धारण गर्न यो रोजगार करारनामा गरिएको छः
          </p>
          <table className="w-full border-collapse border border-black text-[10px]">
            <tbody>
              <tr>
                <td className="w-[34%] border border-black bg-[#f3f4f6] p-1.5 text-center font-bold">प्रथम पक्ष (रोजगारदाता)</td>
                <td className="border border-black p-1.5">
                  संस्था/कम्पनीः {show(form.company_name_np)} | ठेगानाः {show(form.company_address)}<br />
                  दर्ता नं.ः {show(form.company_reg_no)} | PAN: {show(form.company_pan)} | प्रतिनिधिः {show(form.company_rep_name)} ({show(form.company_rep_designation)})
                </td>
              </tr>
              <tr>
                <td className="border border-black bg-[#f3f4f6] p-1.5 text-center font-bold">दोस्रो पक्ष (कर्मचारी)</td>
                <td className="border border-black p-1.5">
                  नामः {show(form.employee_name)} | बाबु/पतिको नामः {show(form.employee_father_name)}<br />
                  ठेगानाः {show(form.employee_address)} | ना.प्र.नं.ः {show(form.employee_citizenship_no)} | PAN: {show(form.employee_pan)} | फोनः {show(form.employee_phone)}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="font-bold underline">करारका शर्त तथा व्यवस्थाहरूः</div>
          <div className="space-y-1 text-justify">
            <p>1. पद, कार्यविवरण र कार्यस्थलः दोस्रो पक्षले {show(form.job_title)} पदमा रही {show(form.work_location)} मा कार्य सम्पादन गर्नेछ । पद अनुसारको मुख्य जिम्मेवारीः {show(form.duties_note)} ।</p>
            <p>2. करार अवधि र परीक्षणकालः यो करार मिति {show(joinDate)} देखि लागू हुनेछ ({show(form.employment_type)} — अवधिः {show(form.contract_duration)}) । सुरुको {probText} परीक्षणकाल रहनेछ ।</p>
            <p>3. काम गर्ने समय र बिदाः दैनिक {show(form.daily_hours, "८")} घण्टा (साप्ताहिक {show(form.weekly_hours, "४८")} घण्टा) काम गर्नुपर्नेछ । साप्ताहिक बिदा {show(form.weekly_off, "शनिबार")} रहनेछ र घरबिदा, बिरामी बिदा तथा सार्वजनिक बिदा श्रम ऐन, 2074 बमोजिम हुनेछ ।</p>
            <p>4. पारिश्रमिक, भत्ता र सामाजिक सुरक्षाः मासिक आधारभूत तलब रु. {show(form.basic_salary)}, भत्ता रु. {show(form.allowances)} (जम्मा रु. {show(form.gross_salary)}) प्रत्येक महिना भुक्तानी गरिनेछ । {benefits} र आयकर कानून बमोजिम कट्टी हुनेछ ।</p>
            <p>5. आचरण, गोपनीयता र नन-कम्पिटः दोस्रो पक्षले कम्पनीको व्यावसायिक सूचना, ग्राहक विवरण र सफ्टवेयर/डाटा गोप्य राख्नेछ । अन्यत्र दोहोरो रोजगारी वा प्रतिस्पर्धी कार्य गर्न पाइने छैन ।</p>
            <p>6. करार अन्त्य र सूचना अवधिः राजीनामा दिन वा सेवा अन्त्य गर्न श्रम ऐन, 2074 को दफा 144 बमोजिम {show(form.notice_days)} दिनको अग्रिम लिखित सूचना दिनुपर्नेछ ।</p>
            <p>7. विवाद समाधानः आपसी छलफलबाट विवाद समाधान नभए प्रचलित श्रम ऐन, 2074 तथा नेपाल कानून बमोजिम हुनेछ ।</p>
          </div>
          <div className="grid grid-cols-2 gap-8 pt-4 text-[10px]">
            <div>
              <div className="mb-8 font-bold">प्रथम पक्ष (रोजगारदाता) को सहीछापः</div>
              <div>........................................</div>
              <div>नामः {show(form.company_rep_name)} ({show(form.company_name_np)} - छाप)</div>
            </div>
            <div>
              <div className="mb-8 font-bold">दोस्रो पक्ष (कर्मचारी) को सहीछापः</div>
              <div>........................................</div>
              <div>नामः {show(form.employee_name)} | मितिः {show(form.contract_date)}</div>
            </div>
          </div>
          <div className="pt-2 text-[10px]">
            <strong>साक्षीहरूः</strong> (1) {show(form.witness_1_name)} ({show(form.witness_1_addr)}) | (2) {show(form.witness_2_name)} ({show(form.witness_2_addr)})
          </div>
        </div>
      )}

      {/* PAGE 3: Joining KYC & NDA */}
      {(tab === "all" || tab === "p3") && (
        <div className={pageBox}>
          {showLetterhead()}
          <div className="text-center text-[12px] font-bold underline">कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)</div>
          <table className="w-full border-collapse border border-black text-[10px]">
            <tbody>
              {[
                ["कर्मचारीको पूरा नाम / जन्म मिति", `${show(form.employee_name)} | जन्म मितिः ${show(form.employee_dob)}`],
                ["स्थायी तथा हालको ठेगाना", `स्थायीः ${show(form.employee_address)} | हालः ${show(form.employee_temp_address, form.employee_address)}`],
                ["ना.प्र.नं. / PAN नं. / SSF नं.", `ना.प्र.नं.ः ${show(form.employee_citizenship_no)} | PAN: ${show(form.employee_pan)} | SSF: ${show(form.employee_ssf)}`],
                ["बाबु/आमा तथा पति/पत्नीको नाम", `बाबुः ${show(form.employee_father_name)} | अन्यः ${show(form.employee_spouse, "—")}`],
                ["शैक्षिक योग्यता तथा अनुभव", `${show(form.employee_education)} | अनुभवः ${show(form.employee_experience)}`],
                ["बैंक खाता विवरण (तलब भुक्तानी)", `बैंकः ${show(form.bank_name)} | खाता नं.ः ${show(form.bank_account_no)}`],
                ["आपतकालीन सम्पर्क व्यक्ति", `${show(form.emergency_contact_name)} (${show(form.emergency_relation, "—")}) — फोनः ${show(form.emergency_phone)}`],
                ["कार्यभार सम्हालेको मिति र समय", `मितिः ${show(joinDate)} | समयः बिहान 10:00 बजे`],
              ].map(([k, val]) => (
                <tr key={k}>
                  <td className="w-[40%] border border-black bg-[#f3f4f6] p-1.5 font-bold">{k}</td>
                  <td className="border border-black p-1.5">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="font-bold underline">गोपनीयता तथा आचारसंहिता कबुलियतनामा (Non-Disclosure &amp; Code of Conduct):</div>
          <p className="text-justify">
            म {show(form.employee_name)} यस {show(form.company_name_np)} मा {show(form.job_title)} पदमा कार्यरत रहँदा तथा सेवाबाट अलग भएपछि समेत कम्पनीको गोप्य सूचना, ग्राहक सूची, वित्तीय विवरण, पासवर्ड, सफ्टवेयर कोड तथा बौद्धिक सम्पत्ति तेस्रो पक्षलाई नदिने र दुरुपयोग नगर्ने कबुल गर्दछु । माथि उल्लिखित व्यक्तिगत विवरण सत्य र दुरुस्त छन्; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरिदिएँ ।
          </p>
          <div className="grid grid-cols-2 gap-8 pt-6 text-[10px]">
            <div>
              <div className="mb-8 font-bold">कर्मचारीको सहीछाप (दायाँ/बायाँ औंठा छाप सहित):</div>
              <div>........................................</div>
              <div>नामः {show(form.employee_name)} | मितिः {show(joinDate)}</div>
            </div>
            <div>
              <div className="mb-8 font-bold">प्रमाणित गर्ने (HR / प्रशासन प्रमुख):</div>
              <div>........................................</div>
              <div>नामः {show(form.company_rep_name)} ({show(form.company_name_np)} - छाप)</div>
            </div>
          </div>
        </div>
      )}

      {/* PAGE 4: Confirmation + Experience & Relieving */}
      {(tab === "all" || tab === "p4") && (
        <div className={pageBox}>
          {showLetterhead()}
          <div className="text-center text-[12px] font-bold underline">खण्ड (क): परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र (Confirmation Letter)</div>
          <p className="text-justify">
            मिति {show(form.confirmation_date)} — श्री {show(form.employee_name)} ({show(form.job_title)}, {show(form.department)}) ले मिति {show(joinDate)} देखि {probText} को परीक्षणकाल सन्तोषजनक रूपमा सम्पन्न गर्नुभएकोले मिति {show(form.confirmation_date)} देखि लागू हुने गरी सेवा निरन्तरता (Confirmation) प्रदान गरिएको व्यहोरा जानकारी गराइन्छ । करारका अन्य शर्त तथा सुविधा यथावत् रहनेछन् ।
          </p>
          <div className="grid grid-cols-2 gap-8 pt-4 text-[10px]">
            <div>
              <div className="mb-8 font-bold">बुझिलिने कर्मचारीः</div>
              <div>........................................</div>
              <div>नामः {show(form.employee_name)}</div>
            </div>
            <div>
              <div className="mb-8 font-bold">अधिकृत हस्ताक्षरकर्ताः</div>
              <div>........................................</div>
              <div>नामः {show(form.company_rep_name)} ({show(form.company_rep_designation)})</div>
            </div>
          </div>
          <hr className="my-5 border-black" />
          <div className="text-center">
            <div className="text-[12px] font-bold underline">खण्ड (ख): अनुभव तथा कार्यमुक्ति प्रमाणपत्र (Experience &amp; Relieving Letter)</div>
            <div>विषयः अनुभव तथा कार्यमुक्ति प्रमाणपत्र ।</div>
          </div>
          <p className="text-justify">
            प्रमाणित गरिन्छ कि श्री {show(form.employee_name)} (ठेगानाः {show(form.employee_address)}, ना.प्र.नं.ः {show(form.employee_citizenship_no)}) यस {show(form.company_name_np)} मा मिति {show(joinDate)} देखि मिति {show(form.relieving_date)} सम्म {show(form.job_title)} पदमा कार्यरत रहनुभएको थियो । कार्यरत रहँदा उहाँको कार्यसम्पादन, इमान्दारिता र आचरण {show(form.conduct_remark, "उत्कृष्ट र सन्तोषजनक")} रहेको र कम्पनीसँगको सम्पूर्ण हिसाब तथा जिन्सी सामान फर्स्यौट भइसकेकोले यो अनुभव तथा कार्यमुक्ति प्रमाणपत्र प्रदान गरिएको छ । उहाँको उज्ज्वल भविष्यको कामना गर्दछौं ।
          </p>
          <div className="grid grid-cols-2 gap-8 pt-6 text-[10px]">
            <div className="pt-8 font-bold">(कम्पनीको छाप)</div>
            <div>
              <div className="mb-8 font-bold">प्रमाणित गर्ने,</div>
              <div>........................................</div>
              <div>नामः {show(form.company_rep_name)}</div>
              <div>पदः {show(form.company_rep_designation)} | मितिः {show(form.relieving_date)}</div>
            </div>
          </div>
        </div>
      )}

      {/* PAGES 5–6: Navy #1E3A8A Service Contract */}
      {(tab === "all" || tab === "p5") && (
        <div className={pageBox}>
          <div className="bg-[#1E3A8A] px-6 py-4 text-center text-white">
            <div className="text-[17px] font-bold">रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र</div>
            <div className="mt-0.5 text-[10.5px] italic text-[#e2e8f0]">(श्रम ऐन, २०७४ तथा प्रचलित नेपाल कानून बमोजिम)</div>
          </div>
          <div className="text-right text-[10.5px]">
            <strong>मिति :</strong> {show(form.contract_date)} <span className="mx-2 text-slate-400">|</span> <strong>स्थान :</strong> {show(form.contract_place)}
          </div>
          <div>
            <h2 className="mb-1.5 border-b-2 border-[#1E3A8A] pb-0.5 text-[12px] font-bold text-[#1E3A8A]">पक्षहरूको विवरण</h2>
            <table className="w-full border-collapse border border-[#cbd5e1] text-[10px]">
              <tbody>
                <tr>
                  <td className="w-[34%] border border-[#cbd5e1] bg-[#EFF6FF] p-2 font-bold text-[#1E3A8A] align-top">पहिलो पक्ष (रोजगारदाता / कम्पनी)</td>
                  <td className="border border-[#cbd5e1] p-2">
                    कम्पनीको नाम : {show(form.company_name_np)}<br />
                    दर्ता नं. : {show(form.company_reg_no)} | प्यान/भ्याट नं. : {show(form.company_pan)}<br />
                    ठेगाना : {show(form.company_address)}<br />
                    प्रतिनिधि : {show(form.company_rep_name)} ({show(form.company_rep_designation)})
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#cbd5e1] bg-[#EFF6FF] p-2 font-bold text-[#1E3A8A] align-top">दोस्रो पक्ष (कर्मचारी)</td>
                  <td className="border border-[#cbd5e1] p-2">
                    पूरा नाम, थर : {show(form.employee_name)}<br />
                    बाबु/बाजेको नाम : {show(form.employee_father_name)}<br />
                    नागरिकता नं. र जिल्ला : {show(form.employee_citizenship_no)} ({show(form.employee_citizenship_district)})<br />
                    ठेगाना : {show(form.employee_address)}<br />
                    सम्पर्क फोन / इमेल : {show(form.employee_phone)} / {show(form.employee_email)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-justify text-[10px]">
            माथि उल्लिखित पहिलो पक्ष ({show(form.company_name_np)}), यसपछि &quot;कम्पनी&quot; भनिने) र दोस्रो पक्ष ({show(form.employee_name)}, यसपछि &quot;कर्मचारी&quot; भनिने) बीच आपसी सहमति तथा श्रम ऐन, २०७४ र श्रम नियमावली, २०७५ को अधीनमा रही देहायका सेवा शर्तहरूमा यो सम्झौता गरिएको छ :
          </p>
          <div className="space-y-1.5 text-justify text-[10px]">
            <p><strong className="text-[#1E3A8A]">1. पद, विभाग र कार्यस्थल :</strong> कर्मचारीलाई {show(form.department)} विभाग अन्तर्गत {show(form.job_title)} पदमा नियुक्त गरिएको छ । रोजगारीको प्रकृति {show(form.employment_type)} हुनेछ । कर्मचारीको मुख्य कार्यस्थल {show(form.work_location)} रहनेछ; तर कम्पनीको आवश्यकता अनुसार नेपालभित्र वा प्रचलित कानून बमोजिम अन्य शाखा/स्थानमा सरुवा वा काजमा खटाउन सकिनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">2. नियुक्ति मिति र परीक्षणकाल :</strong> यो सम्झौता मिति {show(form.start_date)} देखि लागू हुनेछ । कर्मचारीको नियुक्ति {show(form.probation_months)} महिनाको परीक्षणकालको अधीनमा रहनेछ । परीक्षणकालमा कार्यसम्पादन सन्तोषजनक नभएमा कम्पनीले सूचना दिई सेवा समाप्त गर्न सक्नेछ । परीक्षणकाल सफलतापूर्वक पूरा भएपछि सेवा स्थायी/नियमित मानिनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">3. कामको समय, हाजिरी र अतिरिक्त समय (ओभरटाइम) :</strong> कर्मचारीको नियमित कामको समय {show(form.working_hours)} हुनेछ । कम्पनीको हाजिरी प्रणाली अनुसार समयमै उपस्थित हुनु पर्नेछ । तोकिएको समयभन्दा बढी काम गर्नु परेमा श्रम ऐन, २०७४ बमोजिम अतिरिक्त समयको पारिश्रमिक वा सट्टा बिदा प्रदान गरिनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">4. पारिश्रमिक, भत्ता र भुक्तानी :</strong> कर्मचारीको मासिक आधारभूत पारिश्रमिक {show(form.basic_salary)}, भत्ता/सुविधा {show(form.allowances)} गरी जम्मा मासिक पारिश्रमिक {show(form.gross_salary)} हुनेछ । पारिश्रमिक {show(form.pay_day)} कर्मचारीको बैंक खातामा जम्मा गरिनेछ । प्रचलित कानून बमोजिम लाग्ने आयकर, सामाजिक सुरक्षा कोष (SSF) वा अन्य कट्टाहरू नियमानुसार कट्टा गरिनेछन् ।</p>
            <p><strong className="text-[#1E3A8A]">5. बिदा तथा अन्य सुविधा :</strong> कर्मचारीले श्रम ऐन, २०७४ तथा कम्पनीको कर्मचारी विनियमावली बमोजिम घर बिदा, बिरामी बिदा, प्रसूति/पितृत्व बिदा, किरिया बिदा र सार्वजनिक बिदाहरू पाउनेछन् । चाडपर्व खर्च, सञ्चय कोष/सामाजिक सुरक्षा योजना तथा उपदान सम्बन्धी व्यवस्था प्रचलित कानून बमोजिम लागू हुनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">6. काम, कर्तव्य र जिम्मेवारी :</strong> कर्मचारीले आफ्नो पदको विवरण, कम्पनीको नीति, निर्देशन तथा कार्यविवरण बमोजिम इमान्दारी, निष्ठा र व्यावसायिक दक्षताका साथ काम गर्नु पर्नेछ । कम्पनीको हित विपरीत हुने कुनै पनि कार्य गर्न पाइने छैन । विवरण : {show(form.duties_note)}</p>
            <p><strong className="text-[#1E3A8A]">7. गोपनीयता तथा बौद्धिक सम्पत्ति :</strong> सेवा अवधिमा वा सेवा समाप्त भएपछि समेत कर्मचारीले कम्पनीका व्यापारिक रहस्य, ग्राहक/सेवाग्राही विवरण, वित्तीय तथ्याङ्क, सफ्टवेयर, कागजात र गोप्य सूचना तेस्रो पक्षलाई दिन वा दुरुपयोग गर्न पाउने छैनन् । सेवा अवधिमा कर्मचारीले तयार पारेका प्रतिवेदन, दस्तावेज, डिजाइन वा प्रणालीको सर्वाधिकार कम्पनीमा रहनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">8. स्वार्थको द्वन्द्व र अन्य रोजगारी :</strong> कम्पनीको पूर्व लिखित स्वीकृति बिना कर्मचारीले प्रत्यक्ष वा अप्रत्यक्ष रूपमा प्रतिस्पर्धी संस्थामा काम गर्न, लगानी गर्न वा अन्य रोजगारी/पेशा व्यवसाय गर्न पाउने छैनन् ।</p>
            <p><strong className="text-[#1E3A8A]">9. अनुशासन र आचारसंहिता :</strong> कर्मचारीले कम्पनीको आचारसंहिता, सूचना प्रविधि सुरक्षा नीति तथा अनुशासन पूर्ण रूपमा पालना गर्नु पर्नेछ । अनुशासन उल्लङ्घन भएमा प्रचलित कानून बमोजिम नसिहत, तलब रोक्का, निलम्बन वा सेवाबाट हटाउने कारबाही हुन सक्नेछ ।</p>
            <p><strong className="text-[#1E3A8A]">10. सम्झौता अन्त्य र पूर्व सूचना :</strong> कुनै पक्षले यो सम्झौता अन्त्य गर्न चाहेमा कम्तीमा {show(form.notice_days)} दिनको लिखित पूर्व सूचना दिनु पर्नेछ । सूचना अवधि नदिएमा सो अवधिको पारिश्रमिक बराबरको रकम भुक्तानी वा कट्टा गर्न सकिनेछ । तर गम्भीर कसूर वा कानून विपरीतको कार्य प्रमाणित भएमा पूर्व सूचना बिना नै सेवा समाप्त गर्न सकिनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">11. विवाद समाधान र लागू हुने कानून :</strong> यो सम्झौताको व्याख्या वा कार्यान्वयनमा कुनै विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ । समाधान नभएमा श्रम ऐन, २०७४, श्रम नियमावली, २०७५ तथा प्रचलित नेपाल कानून बमोजिम हुनेछ ।</p>
            <p><strong className="text-[#1E3A8A]">12. संशोधन र पूर्ण सम्झौता :</strong> यो सम्झौतामा कुनै संशोधन वा थपघट गर्नु परेमा दुवै पक्षको लिखित सहमति आवश्यक हुनेछ । यस सम्झौतामा उल्लेख नभएका विषयमा कम्पनीको विनियमावली र प्रचलित कानून लागू हुनेछ ।</p>
          </div>
          <p className="text-justify text-[10px]">
            हामी दुवै पक्षले माथि उल्लिखित शर्तहरू राम्ररी पढी, बुझी र स्वीकार गरी साक्षीहरूको रोहबरमा यो सम्झौतापत्रमा सहीछाप गरेका छौं ।
          </p>
          <table className="w-full border-collapse border border-[#cbd5e1] text-[10px]">
            <thead>
              <tr>
                <th className="w-1/2 border border-[#cbd5e1] bg-[#EFF6FF] p-1.5 text-center font-bold text-[#1E3A8A]">पहिलो पक्ष (कम्पनी / रोजगारदाता)</th>
                <th className="w-1/2 border border-[#cbd5e1] bg-[#EFF6FF] p-1.5 text-center font-bold text-[#1E3A8A]">दोस्रो पक्ष (कर्मचारी)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-[#cbd5e1] p-2">नाम : {show(form.company_rep_name)}<br />पद : {show(form.company_rep_designation)}<br />दस्तखत : ....................<br />कम्पनीको छाप :</td>
                <td className="border border-[#cbd5e1] p-2">नाम : {show(form.employee_name)}<br />पद : {show(form.job_title)}<br />दस्तखत : ....................<br />मिति : {show(form.contract_date)}</td>
              </tr>
            </tbody>
          </table>
          <div>
            <h3 className="mb-1 border-b-2 border-[#1E3A8A] pb-0.5 text-[11.5px] font-bold text-[#1E3A8A]">साक्षीहरू :</h3>
            <table className="w-full border-collapse border border-[#cbd5e1] text-[10px]">
              <tbody>
                <tr>
                  <td className="w-1/2 border border-[#cbd5e1] p-2">1. नाम, थर : {show(form.witness_1_name)}<br />ठेगाना : {show(form.witness_1_addr)}<br />दस्तखत : ....................</td>
                  <td className="w-1/2 border border-[#cbd5e1] p-2">2. नाम, थर : {show(form.witness_2_name)}<br />ठेगाना : {show(form.witness_2_addr)}<br />दस्तखत : ....................</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const STEPS = [
  { id: 1, ne: "रोजगारदाता", en: "Employer" },
  { id: 2, ne: "कर्मचारी", en: "Employee" },
  { id: 3, ne: "पद र कर्तव्य", en: "Role & Duties" },
  { id: 4, ne: "तलब र साक्षी", en: "Pay & Witnesses" },
  { id: 5, ne: "KYC र पत्रहरू", en: "KYC & Letters" },
];

export default function EmploymentContract({
  onExit,
  initialDocId,
  initialMode = "edit",
}: {
  onExit: () => void;
  initialDocId?: string | null;
  initialMode?: "view" | "edit";
}) {
  const { p, toast } = useApp();
  const [docId] = useState<string>(() => initialDocId || `emp-${Date.now()}`);
  const [form, setForm] = useState<EmploymentContractForm>(() => {
    if (initialDocId) {
      const found = listSavedEmploymentDocs().find((d) => d.id === initialDocId);
      if (found) return { ...defaultForm(), ...found.data };
    }
    const draft = safeRead<Partial<EmploymentContractForm> | null>(DRAFT_KEY, null);
    return draft ? { ...defaultForm(), ...draft } : defaultForm();
  });
  const [step, setStep] = useState<number>(initialDocId || initialMode === "view" ? 1 : 0);
  const [showPreview, setShowPreview] = useState(true);
  const [pageTab, setPageTab] = useState<PageTab>("all");
  const [zoom, setZoom] = useState(0.76);
  const [screenFit, setScreenFit] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const previewWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!screenFit || !previewWrapRef.current) return;
    const fit = () => {
      const w = previewWrapRef.current?.clientWidth ?? 640;
      setZoom(Number(Math.max(0.45, Math.min(1.05, (w - 32) / 794)).toFixed(2)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [screenFit, showPreview]);

  const set = <K extends keyof EmploymentContractForm>(k: K, v: EmploymentContractForm[K]) => {
    setForm((prev) => ({ ...prev, [k]: v }));
  };

  const setSalaryPart = (k: "basic_salary" | "allowances", v: string) => {
    setForm((prev) => {
      const next = { ...prev, [k]: v };
      const sum = parseNum(next.basic_salary) + parseNum(next.allowances);
      return { ...next, gross_salary: sum > 0 ? `रु. ${sum.toLocaleString("en-IN")}/–` : next.gross_salary };
    });
  };

  const saveDraft = (status: "draft" | "generated" = "draft") => {
    safeWrite(DRAFT_KEY, form);
    upsertSavedEmploymentDoc({
      id: docId,
      title: `${form.employee_name || "कर्मचारी"} — रोजगार सम्झौता प्याक`,
      company_name_np: form.company_name_np || "कम्पनी",
      employee_name: form.employee_name || "कर्मचारी",
      status,
      updated_at: new Date().toISOString(),
      data: form,
    });
    if (status === "draft") toast(p("ड्राफ्ट सुरक्षित भयो।", "Draft saved."), "ok");
  };

  const generateDocx = async () => {
    if (!form.company_name_np.trim() || !form.employee_name.trim()) {
      toast(p("कृपया कम्पनी र कर्मचारीको नाम भर्नुहोस्।", "Please enter both company and employee names."), "warn");
      setStep(!form.company_name_np.trim() ? 1 : 2);
      return;
    }
    setDownloading(true);
    try {
      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/employment-contract/generate"), {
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
      a.download = "employment-service-contract-pack.docx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      saveDraft("generated");
      toast(p("६-पृष्ठको .docx सफलतापूर्वक डाउनलोड भयो।", "6-page .docx generated and downloaded."), "ok");
    } catch (e) {
      toast(p(`डाउनलोड असफल: ${(e as Error).message}`, `Download failed: ${(e as Error).message}`), "warn");
    } finally {
      setDownloading(false);
    }
  };

  const previewPane = (
    <div className="flex h-full min-h-[540px] flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {([
            ["all", p("सबै (६)", "All (6)")],
            ["p1", p("नियुक्ति", "P1 Appt")],
            ["p2", p("करार दफा ११", "P2 Sec.11")],
            ["p3", p("KYC/NDA", "P3 KYC")],
            ["p4", p("पुष्टि/अनुभव", "P4 Letters")],
            ["p5", p("सेवा सम्झौता", "P5–6 Full")],
          ] as const).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPageTab(id)}
              className={cn(
                "rounded-lg px-2 py-1 text-[10.5px] font-bold transition-colors",
                pageTab === id ? "bg-[#1E3A8A] text-white" : "border border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
              )}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { setScreenFit(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold">−</button>
          <button type="button" onClick={() => { setScreenFit(false); setZoom(1); }} className="rounded-lg border border-[var(--line)] px-2 py-1 font-mono text-[11px] font-bold">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => { setScreenFit(false); setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold">+</button>
          <button type="button" onClick={() => setScreenFit((f) => !f)} className={cn("rounded-lg border px-2 py-1 text-[11px] font-bold", screenFit ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]" : "border-[var(--line)] text-[var(--ks-muted)]")}>
            {p("फिट", "Fit")}
          </button>
        </div>
      </div>
      <div ref={previewWrapRef} className="flex-1 overflow-auto bg-[#e2e8f0] p-4">
        <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${794 * zoom}px` }}>
          <EmploymentPreview form={form} tab={pageTab} />
        </div>
      </div>
    </div>
  );

  if (initialMode === "view") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-extrabold text-[var(--ink)]">{form.employee_name || p("रोजगार सम्झौता प्याक", "Employment Service Contract Pack")}</h1>
            <p className="text-[12px] text-[var(--ks-muted)]">{p("पूर्ण ६-पृष्ठ · श्रम ऐन, २०७४ · Kalimati · A4", "Complete 6-Page Pack · Labor Act 2074 · Kalimati · A4")}</p>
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
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A8A] text-white">
            <Icon n="briefcase" className="h-6 w-6" />
          </span>
          <div>
            <Badge tone="brand">{p("पूर्ण ६-पृष्ठ प्याक · श्रम ऐन, २०७४", "Complete 6-Page Pack · Labor Act 2074")}</Badge>
            <h1 className="mt-1.5 font-display text-[22px] font-extrabold text-[var(--ink)]">
              {p("Employment Service Contract (पूर्ण रोजगार प्याक)", "Employment Service Contract Pack")}
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ks-muted)]">
              {p(
                "संलग्न MS Word फाइलका सबै ६ पृष्ठहरू (नियुक्ति पत्र, दफा ११ करारनामा, Joining KYC & NDA, परीक्षणकाल पुष्टि/अनुभव-कार्यमुक्ति पत्र, र Navy #1E3A8A १२-दफा सेवा सम्झौतापत्र) जस्ताको तस्तै पुनर्निर्माण गरिएका छन्।",
                "Includes all 6 reconstructed pages matching the uploaded MS Word files: Appointment Letter, Sec. 11 Contract, Joining KYC & NDA, Confirmation + Experience/Relieving Letters, and the Navy #1E3A8A 12-Clause Service Contract."
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <Btn variant="ghost" onClick={onExit}>{p("सबै सेवामा फर्कनुहोस्", "Back to Services")}</Btn>
          <Btn variant="primary" icon="arrow-right" onClick={() => setStep(1)}>{p("अर्को", "Next")}</Btn>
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
            <h1 className="font-display text-[17px] font-extrabold text-[var(--ink)]">{p("Employment Service Contract (६ पृष्ठ)", "Employment Service Contract (6 Pages)")}</h1>
            <p className="text-[11px] text-[var(--ks-muted)]">{p("श्रम ऐन, २०७४ · Kalimati · Navy #1E3A8A", "Labor Act 2074 · Kalimati · Navy #1E3A8A")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="outline" icon="eye" onClick={() => setShowPreview((s) => !s)}>{showPreview ? p("प्रिभ्यू लुकाउनुहोस्", "Hide Preview") : p("प्रिभ्यू देखाउनुहोस्", "Show Preview")}</Btn>
          <Btn size="sm" variant="soft" icon="save" onClick={() => saveDraft("draft")}>{p("ड्राफ्ट सुरक्षित", "Save Draft")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={cn(
              "rounded-xl border px-3 py-2 text-left transition-all",
              step === s.id ? "border-transparent bg-[#1E3A8A] text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
            )}
          >
            <span className="block text-[10px] font-bold opacity-80">Step {s.id}</span>
            <span className="block truncate text-[11.5px] font-bold">{p(s.ne, s.en)}</span>
          </button>
        ))}
      </div>

      <div className={cn("grid gap-4", showPreview ? "lg:grid-cols-[minmax(360px,1fr)_minmax(420px,1.15fr)]" : "grid-cols-1")}>
        <Card className="space-y-4 p-5">
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("सम्झौता मिति", "Contract Date")}><input className={inputCls} value={form.contract_date} onChange={(e) => set("contract_date", e.target.value)} /></Field>
              <Field label={p("स्थान", "Contract Place")}><input className={inputCls} value={form.contract_place} onChange={(e) => set("contract_place", e.target.value)} /></Field>
              <Field label={p("कम्पनीको नाम (नेपाली) *", "Company Name (Nepali) *")} className="sm:col-span-2"><input className={inputCls} value={form.company_name_np} onChange={(e) => set("company_name_np", e.target.value)} /></Field>
              <Field label={p("दर्ता नं.", "Registration No.")}><input className={inputCls} value={form.company_reg_no} onChange={(e) => set("company_reg_no", e.target.value)} /></Field>
              <Field label={p("प्यान / भ्याट नं.", "PAN / VAT No.")}><input className={inputCls} value={form.company_pan} onChange={(e) => set("company_pan", e.target.value)} /></Field>
              <Field label={p("कम्पनीको ठेगाना", "Company Address")}><input className={inputCls} value={form.company_address} onChange={(e) => set("company_address", e.target.value)} /></Field>
              <Field label={p("कम्पनी सम्पर्क फोन", "Company Phone")}><input className={inputCls} value={form.company_phone} onChange={(e) => set("company_phone", e.target.value)} /></Field>
              <Field label={p("प्रतिनिधिको नाम", "Representative Name")}><input className={inputCls} value={form.company_rep_name} onChange={(e) => set("company_rep_name", e.target.value)} /></Field>
              <Field label={p("पद", "Designation")}><input className={inputCls} value={form.company_rep_designation} onChange={(e) => set("company_rep_designation", e.target.value)} /></Field>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("कर्मचारीको पूरा नाम, थर *", "Employee Full Name *")} className="sm:col-span-2"><input className={inputCls} value={form.employee_name} onChange={(e) => set("employee_name", e.target.value)} /></Field>
              <Field label={p("बाबु / बाजेको नाम", "Father / Grandfather Name")} className="sm:col-span-2"><input className={inputCls} value={form.employee_father_name} onChange={(e) => set("employee_father_name", e.target.value)} /></Field>
              <Field label={p("नागरिकता नं.", "Citizenship No.")}><input className={inputCls} value={form.employee_citizenship_no} onChange={(e) => set("employee_citizenship_no", e.target.value)} /></Field>
              <Field label={p("जारी जिल्ला", "Issuing District")}><input className={inputCls} value={form.employee_citizenship_district} onChange={(e) => set("employee_citizenship_district", e.target.value)} /></Field>
              <Field label={p("स्थायी ठेगाना", "Permanent Address")} className="sm:col-span-2"><input className={inputCls} value={form.employee_address} onChange={(e) => set("employee_address", e.target.value)} /></Field>
              <Field label={p("सम्पर्क फोन", "Phone")}><input className={inputCls} value={form.employee_phone} onChange={(e) => set("employee_phone", e.target.value)} /></Field>
              <Field label={p("इमेल", "Email")}><input className={inputCls} value={form.employee_email} onChange={(e) => set("employee_email", e.target.value)} /></Field>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("विभाग", "Department")}><input className={inputCls} value={form.department} onChange={(e) => set("department", e.target.value)} /></Field>
              <Field label={p("पद", "Job Title")}><input className={inputCls} value={form.job_title} onChange={(e) => set("job_title", e.target.value)} /></Field>
              <Field label={p("तह / लेवल", "Job Level")}><input className={inputCls} value={form.job_level} onChange={(e) => set("job_level", e.target.value)} /></Field>
              <Field label={p("रोजगारीको प्रकृति", "Employment Type")}><input className={inputCls} value={form.employment_type} onChange={(e) => set("employment_type", e.target.value)} /></Field>
              <Field label={p("कार्यस्थल", "Work Location")}><input className={inputCls} value={form.work_location} onChange={(e) => set("work_location", e.target.value)} /></Field>
              <Field label={p("नियुक्ति मिति", "Start / Joining Date")}><input className={inputCls} value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
              <Field label={p("परीक्षणकाल (महिना)", "Probation (Months)")}><input className={inputCls} value={form.probation_months} onChange={(e) => set("probation_months", e.target.value)} /></Field>
              <Field label={p("करार अवधि", "Contract Duration")}><input className={inputCls} value={form.contract_duration} onChange={(e) => set("contract_duration", e.target.value)} /></Field>
              <Field label={p("कामको समय", "Working Hours")} className="sm:col-span-2"><input className={inputCls} value={form.working_hours} onChange={(e) => set("working_hours", e.target.value)} /></Field>
              <Field label={p("काम, कर्तव्य र जिम्मेवारी", "Duties Note")} className="sm:col-span-2"><textarea className={inputCls} rows={3} value={form.duties_note} onChange={(e) => set("duties_note", e.target.value)} /></Field>
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("आधारभूत तलब", "Basic Salary")}><input className={inputCls} value={form.basic_salary} onChange={(e) => setSalaryPart("basic_salary", e.target.value)} placeholder="रु. २५,०००" /></Field>
              <Field label={p("भत्ता / सुविधा", "Allowances")}><input className={inputCls} value={form.allowances} onChange={(e) => setSalaryPart("allowances", e.target.value)} placeholder="रु. १०,०००" /></Field>
              <Field label={p("जम्मा मासिक पारिश्रमिक", "Gross Salary")}><input className={inputCls} value={form.gross_salary} onChange={(e) => set("gross_salary", e.target.value)} /></Field>
              <Field label={p("पूर्व सूचना अवधि (दिन)", "Notice Days")}><input className={inputCls} value={form.notice_days} onChange={(e) => set("notice_days", e.target.value)} /></Field>
              <Field label={p("भुक्तानी दिन / मिति", "Pay Day")} className="sm:col-span-2"><input className={inputCls} value={form.pay_day} onChange={(e) => set("pay_day", e.target.value)} /></Field>
              <Field label={p("दशैं खर्च / संचय कोष / SSF", "Benefits Summary")} className="sm:col-span-2"><input className={inputCls} value={form.benefits_summary} onChange={(e) => set("benefits_summary", e.target.value)} /></Field>
              <Field label={p("साक्षी १ — नाम, थर", "Witness 1 Name")}><input className={inputCls} value={form.witness_1_name} onChange={(e) => set("witness_1_name", e.target.value)} /></Field>
              <Field label={p("साक्षी १ — ठेगाना", "Witness 1 Address")}><input className={inputCls} value={form.witness_1_addr} onChange={(e) => set("witness_1_addr", e.target.value)} /></Field>
              <Field label={p("साक्षी २ — नाम, थर", "Witness 2 Name")}><input className={inputCls} value={form.witness_2_name} onChange={(e) => set("witness_2_name", e.target.value)} /></Field>
              <Field label={p("साक्षी २ — ठेगाना", "Witness 2 Address")}><input className={inputCls} value={form.witness_2_addr} onChange={(e) => set("witness_2_addr", e.target.value)} /></Field>
            </div>
          )}

          {step === 5 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={p("आर्थिक वर्ष", "Fiscal Year")}><input className={inputCls} value={form.fiscal_year} onChange={(e) => set("fiscal_year", e.target.value)} /></Field>
              <Field label={p("चलानी नं.", "Dispatch No.")}><input className={inputCls} value={form.dispatch_no} onChange={(e) => set("dispatch_no", e.target.value)} /></Field>
              <Field label={p("नियुक्ति पत्र मिति", "Issue Date")}><input className={inputCls} value={form.issue_date} onChange={(e) => set("issue_date", e.target.value)} /></Field>
              <Field label={p("करार नं.", "Contract No.")}><input className={inputCls} value={form.contract_no} onChange={(e) => set("contract_no", e.target.value)} /></Field>
              <Field label={p("कर्मचारी PAN नं.", "Employee PAN")}><input className={inputCls} value={form.employee_pan} onChange={(e) => set("employee_pan", e.target.value)} /></Field>
              <Field label={p("SSF नं.", "Employee SSF")}><input className={inputCls} value={form.employee_ssf} onChange={(e) => set("employee_ssf", e.target.value)} /></Field>
              <Field label={p("जन्म मिति", "Date of Birth")}><input className={inputCls} value={form.employee_dob} onChange={(e) => set("employee_dob", e.target.value)} /></Field>
              <Field label={p("हालको ठेगाना", "Temporary Address")}><input className={inputCls} value={form.employee_temp_address} onChange={(e) => set("employee_temp_address", e.target.value)} /></Field>
              <Field label={p("पति/पत्नीको नाम", "Spouse Name")}><input className={inputCls} value={form.employee_spouse} onChange={(e) => set("employee_spouse", e.target.value)} /></Field>
              <Field label={p("शैक्षिक योग्यता", "Education")}><input className={inputCls} value={form.employee_education} onChange={(e) => set("employee_education", e.target.value)} /></Field>
              <Field label={p("कार्य अनुभव", "Experience")}><input className={inputCls} value={form.employee_experience} onChange={(e) => set("employee_experience", e.target.value)} /></Field>
              <Field label={p("बैंकको नाम", "Bank Name")}><input className={inputCls} value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} /></Field>
              <Field label={p("बैंक खाता नं.", "Bank Account No.")}><input className={inputCls} value={form.bank_account_no} onChange={(e) => set("bank_account_no", e.target.value)} /></Field>
              <Field label={p("आपतकालीन सम्पर्क व्यक्ति", "Emergency Contact")}><input className={inputCls} value={form.emergency_contact_name} onChange={(e) => set("emergency_contact_name", e.target.value)} /></Field>
              <Field label={p("नाता", "Relation")}><input className={inputCls} value={form.emergency_relation} onChange={(e) => set("emergency_relation", e.target.value)} /></Field>
              <Field label={p("आपतकालीन फोन", "Emergency Phone")}><input className={inputCls} value={form.emergency_phone} onChange={(e) => set("emergency_phone", e.target.value)} /></Field>
              <Field label={p("दैनिक घण्टा / साप्ताहिक", "Daily / Weekly Hours")}>
                <div className="flex gap-2">
                  <input className={inputCls} placeholder="8" value={form.daily_hours} onChange={(e) => set("daily_hours", e.target.value)} />
                  <input className={inputCls} placeholder="48" value={form.weekly_hours} onChange={(e) => set("weekly_hours", e.target.value)} />
                </div>
              </Field>
              <Field label={p("साप्ताहिक बिदा", "Weekly Off")}><input className={inputCls} value={form.weekly_off} onChange={(e) => set("weekly_off", e.target.value)} /></Field>
              <Field label={p("स्थायी पुष्टि मिति", "Confirmation Date")}><input className={inputCls} value={form.confirmation_date} onChange={(e) => set("confirmation_date", e.target.value)} /></Field>
              <Field label={p("कार्यमुक्ति मिति", "Relieving Date")}><input className={inputCls} value={form.relieving_date} onChange={(e) => set("relieving_date", e.target.value)} /></Field>
              <Field label={p("आचरण टिप्पणी", "Conduct Remark")} className="sm:col-span-2"><input className={inputCls} value={form.conduct_remark} onChange={(e) => set("conduct_remark", e.target.value)} /></Field>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn variant="outline" icon="arrow-left" onClick={() => setStep((s) => Math.max(0, s - 1))}>{p("पछाडि", "Back")}</Btn>
            <div className="flex items-center gap-2">
              <Btn variant="soft" icon="save" onClick={() => saveDraft("draft")}>{p("ड्राफ्ट सुरक्षित", "Save Draft")}</Btn>
              {step < 5 ? (
                <Btn variant="primary" icon="arrow-right" onClick={() => setStep((s) => Math.min(5, s + 1))}>{p("अर्को", "Next")}</Btn>
              ) : (
                <Btn variant="primary" icon="download" onClick={generateDocx} disabled={downloading}>
                  {downloading ? p("तयार हुँदै…", "Generating…") : "Generate & Download .docx"}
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
