"use client";
/* ═══════════════════════════════════════════════════════════════
   Foreign Company Branch Liaison
   (विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता)
   Dedicated 4-step wizard + Intro screen + Live 6-page A4 preview
   + Import Company + Save Draft + Times New Roman .docx download.

   Matches Foreign_Company_Branch_Liaison_Template_v2_EN.docx /
   Foreign_Company_Branch_Liaison_Pack_v2_EN.docx (Companies Act
   2063, Section 154 & Chapter 16, CAMIS portal).

   Self-contained screen: does NOT touch any other service card,
   route, wizard step, template, or existing function.
   ═══════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { asRecordArray, asText } from "@/arena/lib/bespoke-services";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { useMyCompanies, useCompanyProfile, useDocument, saveDocumentData } from "@/lib/api/doc-hooks";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";

const PREVIEW_FONT = "'Times New Roman', Times, Georgia, serif";
const DRAFT_KEY = "ks:draft:foreign-company-branch-liaison:v1";
const PAPER_W = 680;

interface DirectorRow {
  id: string;
  d_name: string;
  d_addr: string;
  d_nat: string;
  d_designation: string;
}

interface FcForm {
  /* Step 1 — Parent Foreign Company & Filing Metadata */
  app_date: string;
  ocr_address: string;
  office_type: string;
  parent_company_name: string;
  home_country: string;
  parent_reg_no: string;
  parent_inc_date: string;
  parent_address: string;
  parent_auth_capital: string;
  parent_paid_capital: string;
  parent_core_objectives: string;
  /* Step 2 — Nepal Office, Representative & Commencement */
  nepal_office_address: string;
  commencement_date: string;
  nepal_objectives: string;
  rep_name: string;
  rep_address: string;
  rep_designation: string;
  rep_id_no: string;
  rep_contact: string;
  rep_email: string;
  /* Step 3 — Board Resolution & Power of Attorney (PoA) */
  board_meeting_date: string;
  board_meeting_venue: string;
  director_name: string;
  secretary_name: string;
  poa_date: string;
  /* Step 4 — Directors, Secretary & Key Officers Table */
  directors: DirectorRow[];
}

let _rowUid = 0;
const uid = () => `fcbl_${++_rowUid}`;

function todayIso(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function defaultForm(): FcForm {
  const today = todayIso();
  return {
    app_date: today,
    ocr_address: "Tripureshwor, Kathmandu, Nepal",
    office_type: "Branch / Liaison",
    parent_company_name: "",
    home_country: "",
    parent_reg_no: "",
    parent_inc_date: "",
    parent_address: "",
    parent_auth_capital: "",
    parent_paid_capital: "",
    parent_core_objectives: "",
    nepal_office_address: "",
    commencement_date: "",
    nepal_objectives: "",
    rep_name: "",
    rep_address: "",
    rep_designation: "Authorized Representative",
    rep_id_no: "",
    rep_contact: "",
    rep_email: "",
    board_meeting_date: today,
    board_meeting_venue: "",
    director_name: "",
    secretary_name: "",
    poa_date: today,
    directors: [
      { id: uid(), d_name: "", d_addr: "", d_nat: "", d_designation: "Chairperson / Director" },
      { id: uid(), d_name: "", d_addr: "", d_nat: "", d_designation: "Managing Director" },
      { id: uid(), d_name: "", d_addr: "", d_nat: "", d_designation: "Company Secretary" },
    ],
  };
}

const orDots = (v: string | undefined | null) => (v && v.trim() ? v.trim() : "....................");

/* Rebuild the editable form from a saved document's field_data payload. */
function hydrateFc(raw: Record<string, unknown>): FcForm {
  const next = defaultForm();
  next.app_date = asText(raw.app_date) || next.app_date;
  next.ocr_address = asText(raw.ocr_address) || next.ocr_address;
  next.office_type = asText(raw.office_type) || next.office_type;
  next.parent_company_name = asText(raw.parent_company_name);
  next.home_country = asText(raw.home_country);
  next.parent_reg_no = asText(raw.parent_reg_no);
  next.parent_inc_date = asText(raw.parent_inc_date);
  next.parent_address = asText(raw.parent_address);
  next.parent_auth_capital = asText(raw.parent_auth_capital);
  next.parent_paid_capital = asText(raw.parent_paid_capital);
  next.parent_core_objectives = asText(raw.parent_core_objectives);
  next.nepal_office_address = asText(raw.nepal_office_address);
  next.commencement_date = asText(raw.commencement_date);
  next.nepal_objectives = asText(raw.nepal_objectives);
  next.rep_name = asText(raw.rep_name);
  next.rep_address = asText(raw.rep_address);
  next.rep_designation = asText(raw.rep_designation) || next.rep_designation;
  next.rep_id_no = asText(raw.rep_id_no);
  next.rep_contact = asText(raw.rep_contact);
  next.rep_email = asText(raw.rep_email);
  next.board_meeting_date = asText(raw.board_meeting_date) || next.board_meeting_date;
  next.board_meeting_venue = asText(raw.board_meeting_venue);
  next.director_name = asText(raw.director_name);
  next.secretary_name = asText(raw.secretary_name);
  next.poa_date = asText(raw.poa_date) || next.poa_date;
  const dirsRaw = asRecordArray(raw.directors);
  if (dirsRaw.length >= 1) {
    next.directors = dirsRaw.map((d) => ({
      id: uid(),
      d_name: asText(d.d_name),
      d_addr: asText(d.d_addr),
      d_nat: asText(d.d_nat),
      d_designation: asText(d.d_designation),
    }));
  }
  return next;
}

/* ── Import Company Panel ───────────────────────────────────── */
function ImportCompanyBar({
  selectedId,
  onSelect,
  onImport,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  onImport: (patch: Partial<FcForm>) => void;
}) {
  const { p, navigate, toast } = useApp();
  const { data: companies = [] } = useMyCompanies();
  const { data: profile, isFetching } = useCompanyProfile(selectedId || null);

  const handleApply = () => {
    if (!profile) return;
    const c = profile.company;
    const addr = [
      c.street_address,
      c.municipality,
      c.ward_no != null ? `Ward ${c.ward_no}` : null,
      c.district,
    ]
      .filter((x) => (x ?? "").toString().trim() !== "")
      .join(", ");

    const dirs = profile.directors ?? [];
    const firstDir = dirs[0];
    const secondDir = dirs[1];
    const importedDirs: DirectorRow[] = dirs.map((d, idx) => ({
      id: uid(),
      d_name: (d.full_name ?? "").trim(),
      d_addr: (d.address ?? "").trim(),
      d_nat: "",
      d_designation:
        (d.position ?? "").trim() ||
        (idx === 0 ? "Chairperson / Director" : idx === 1 ? "Managing Director" : "Company Secretary"),
    }));
    while (importedDirs.length < 3) {
      const idx = importedDirs.length;
      importedDirs.push({
        id: uid(),
        d_name: "",
        d_addr: "",
        d_nat: "",
        d_designation: idx === 0 ? "Chairperson / Director" : idx === 1 ? "Managing Director" : "Company Secretary",
      });
    }

    onImport({
      ...((c.name_en || c.name_ne) ? { parent_company_name: (c.name_en || c.name_ne || "").trim() } : {}),
      ...(c.registration_no ? { parent_reg_no: c.registration_no.trim() } : {}),
      ...(addr ? { parent_address: addr, nepal_office_address: addr } : {}),
      ocr_address: "Tripureshwor, Kathmandu, Nepal",
      ...(c.authorized_capital != null ? { parent_auth_capital: `NPR ${Number(c.authorized_capital).toLocaleString("en-IN")}` } : {}),
      ...(c.paid_up_capital != null ? { parent_paid_capital: `NPR ${Number(c.paid_up_capital).toLocaleString("en-IN")}` } : {}),
      ...(firstDir?.full_name ? { director_name: firstDir.full_name.trim(), rep_name: firstDir.full_name.trim() } : {}),
      ...(firstDir?.address ? { rep_address: firstDir.address.trim() } : {}),
      ...(firstDir?.phone ? { rep_contact: String(firstDir.phone).trim() } : {}),
      ...(secondDir?.full_name ? { secretary_name: secondDir.full_name.trim() } : {}),
      directors: importedDirs,
    });
    toast(
      p(
        "कम्पनीको विवरण आयात भयो — सबै फिल्ड सम्पादन गर्न सकिन्छ।",
        "Company details imported — every field can still be edited manually."
      ),
      "ok"
    );
  };

  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon n="building" className="h-4 w-4 text-[var(--brand-fg)]" />
          <p className="text-[12.5px] font-bold text-[var(--ink)]">
            {p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
          </p>
        </div>
        <Btn size="sm" variant="ghost" icon="plus" onClick={() => navigate("/app/companies")}>
          {p("नयाँ कम्पनी थप्नुहोस्", "Add company")}
        </Btn>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <select
          className={cn(inputCls, "min-w-[220px] flex-1")}
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
          aria-label="Import Company"
        >
          <option value="">
            {companies.length > 0
              ? p("भल्टबाट कम्पनी छान्नुहोस्…", "Select a saved company…")
              : p("कुनै सुरक्षित कम्पनी भेटिएन", "No saved companies found")}
          </option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {(c.name_en || c.name_ne) + (c.registration_no ? ` — ${c.registration_no}` : "")}
            </option>
          ))}
        </select>
        <Btn
          size="sm"
          variant="primary"
          icon="download"
          disabled={!selectedId || !profile || isFetching}
          onClick={handleApply}
        >
          {isFetching ? p("लोड हुँदै…", "Loading…") : p("विवरण भर्नुहोस्", "Import Company")}
        </Btn>
      </div>
    </div>
  );
}

/* ── Live Preview Paper Wrapper & Shared Blocks ─────────────── */
function Paper({ children, pageNo }: { children: React.ReactNode; pageNo: number }) {
  return (
    <div
      data-fcbl-page={pageNo}
      className="mx-auto mb-6 bg-white p-10 text-black shadow-[0_8px_30px_rgba(0,0,0,0.16)] ring-1 ring-black/10"
      style={{
        width: `${PAPER_W}px`,
        minHeight: "940px",
        fontFamily: PREVIEW_FONT,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  );
}

function CertifiedAttested({ f, showDate }: { f: FcForm; showDate?: boolean }) {
  return (
    <div className="mt-10 grid grid-cols-2 gap-8 text-[12px] font-bold text-black">
      <div>
        <div>CERTIFIED TRUE COPY</div>
        <div className="mt-10 font-normal">..................................</div>
        <div className="mt-1">Name: {orDots(f.director_name)}</div>
        <div>Designation: Director / Chairperson</div>
        {showDate && <div>Date: {orDots(f.board_meeting_date)}</div>}
      </div>
      <div>
        <div>ATTESTED BY:</div>
        <div className="mt-10 font-normal">..................................</div>
        <div className="mt-1">Name: {orDots(f.secretary_name)}</div>
        <div>Designation: Company Secretary</div>
        <div>(Company Seal)</div>
      </div>
    </div>
  );
}

/* ── Page 1 Preview (Application Form) ──────────────────────── */
function PreviewPage1({ f }: { f: FcForm }) {
  const ocr = orDots(f.ocr_address || "Tripureshwor, Kathmandu, Nepal");
  const officeType = orDots(f.office_type || "Branch / Liaison");
  const parentName = orDots(f.parent_company_name);
  return (
    <Paper pageNo={1}>
      <div className="text-center">
        <div className="text-[13px] font-bold">SCHEDULE – APPLICATION FORM</div>
        <div className="text-[11px] italic">(Pursuant to Section 154 of the Companies Act, 2063 (2006) of Nepal)</div>
        <div className="mt-1 text-[15px] font-bold underline underline-offset-4">
          APPLICATION FOR REGISTRATION OF BRANCH / LIAISON OFFICE
        </div>
      </div>
      <div className="mt-5 text-right text-[11.5px] font-bold">Date: {orDots(f.app_date)}</div>
      <div className="mt-2 text-[11.5px] font-bold leading-snug">
        <div>To,</div>
        <div>The Registrar of Companies,</div>
        <div>Office of the Company Registrar (CAMIS Portal),</div>
        <div>{ocr}.</div>
      </div>
      <div className="my-4 text-center text-[13px] font-bold underline underline-offset-4">
        Subject: Application for Registration of {officeType} Office in Nepal.
      </div>
      <div className="text-[11.5px]">Dear Sir/Madam,</div>
      <p className="mt-1.5 text-justify text-[11.5px] leading-relaxed">
        We, the undersigned, on behalf of {parentName}, a company duly incorporated and existing under the laws of {orDots(f.home_country)} (Registration No.: {orDots(f.parent_reg_no)}), having its principal registered office at {orDots(f.parent_address)}, hereby submit this application pursuant to Section 154 of the Companies Act, 2063 (2006) of Nepal for the registration of a {officeType} Office in Nepal.
      </p>
      <div className="mt-3 text-[11.5px] font-bold underline">Particulars of the Foreign Company and Proposed Office in Nepal:</div>
      <ol className="mt-1 list-decimal space-y-0.5 pl-6 text-[10.5px] leading-snug">
        <li>Name of the Parent Foreign Company: {parentName}</li>
        <li>Country of Incorporation &amp; Registration No.: {orDots(f.home_country)} | Reg. No.: {orDots(f.parent_reg_no)}</li>
        <li>Date of Incorporation: {orDots(f.parent_inc_date)}</li>
        <li>Registered Office Address (Home Country): {orDots(f.parent_address)}</li>
        <li>Type of Office to be Registered in Nepal: {officeType} Office (Branch / Liaison)</li>
        <li>Proposed Address of Office in Nepal: {orDots(f.nepal_office_address)}</li>
        <li>Name &amp; Address of Authorized Representative in Nepal: {orDots(f.rep_name)}, {orDots(f.rep_address)}</li>
        <li>Proposed Commencement Date in Nepal: {orDots(f.commencement_date)}</li>
        <li>Primary Objective / Nature of Activities in Nepal: {orDots(f.nepal_objectives)}</li>
      </ol>
      <div className="mt-3 text-[11.5px] font-bold underline">Enclosures Submitted Herewith:</div>
      <ol className="mt-1 list-decimal space-y-0.5 pl-6 text-[10.5px] leading-snug">
        <li>Notarized copy of Certificate of Incorporation of the Foreign Company.</li>
        <li>Full Memorandum of Association (MOA) &amp; Articles of Association (AOA) (notarized copies with English translation if originally in another language).</li>
        <li>Certified copy of Board Resolution resolving to open a Branch/Liaison Office in Nepal.</li>
        <li>Power of Attorney (PoA) appointing the Authorized Representative in Nepal.</li>
        <li>Full particulars of Directors, Managing Director, and Company Secretary.</li>
        <li>Statutory Declaration of compliance with the prevailing laws of Nepal.</li>
        <li>Approval/Permission from the concerned Government authority (if applicable for Branch Office).</li>
        <li>Passport/Citizenship copy of the Authorized Representative residing in Nepal.</li>
      </ol>
      <div className="mt-8 grid grid-cols-2 gap-8 text-[11.5px] font-bold">
        <div className="pt-10">
          <div className="font-normal">..................................</div>
          <div className="mt-1">(Official Seal / Stamp of Parent Company)</div>
        </div>
        <div>
          <div>For and on behalf of {parentName}</div>
          <div className="mt-8 font-normal">..................................</div>
          <div className="mt-1">Authorized Signatory / Representative: {orDots(f.rep_name)}</div>
          <div>Designation: {orDots(f.rep_designation || "Authorized Representative")}</div>
          <div>Contact / Email: {orDots(f.rep_contact)} / {orDots(f.rep_email)}</div>
        </div>
      </div>
    </Paper>
  );
}

/* ── Page 2 Preview (Board Resolution) ──────────────────────── */
function PreviewPage2({ f }: { f: FcForm }) {
  const parentName = orDots(f.parent_company_name);
  const officeType = orDots(f.office_type || "Branch / Liaison");
  return (
    <Paper pageNo={2}>
      <div className="text-center">
        <div className="text-[16px] font-bold">{parentName.toUpperCase()}</div>
        <div className="text-[11px] italic">(Incorporated under the laws of {orDots(f.home_country)}) | Reg. No.: {orDots(f.parent_reg_no)}</div>
        <div className="text-[11.5px]">Registered Office: {orDots(f.parent_address)}</div>
      </div>
      <div className="my-5 text-center text-[15px] font-bold underline underline-offset-4">
        CERTIFIED TRUE COPY OF THE BOARD RESOLUTION
      </div>
      <p className="text-justify text-[12px] leading-relaxed">
        Passed at the meeting of the Board of Directors of {parentName} duly convened and held on {orDots(f.board_meeting_date)} at {orDots(f.board_meeting_venue)}.
      </p>
      <div className="mt-5 space-y-4 text-[12px] leading-relaxed">
        <div>
          <div className="font-bold">1. Opening of Branch / Liaison Office in Nepal:</div>
          <p className="pl-5 text-justify">
            &ldquo;RESOLVED THAT pursuant to the Memorandum and Articles of Association of the Company and Section 154 of the Companies Act, 2063 (2006) of Nepal, the Company hereby approves the establishment and registration of a {officeType} Office in Nepal located at {orDots(f.nepal_office_address)}, to carry out the activities described in the application.&rdquo;
          </p>
        </div>
        <div>
          <div className="font-bold">2. Appointment of Authorized Representative in Nepal:</div>
          <p className="pl-5 text-justify">
            &ldquo;RESOLVED FURTHER THAT Mr./Ms. {orDots(f.rep_name)}, holding Passport/Citizenship No. {orDots(f.rep_id_no)} and residing at {orDots(f.rep_address)}, be and is hereby appointed as the Authorized Representative / Country Representative of the Company in Nepal to manage day-to-day affairs, accept notices, and represent the Company before the Office of the Company Registrar (OCR), Inland Revenue Department (IRD), and other statutory authorities in Nepal.&rdquo;
          </p>
        </div>
        <div>
          <div className="font-bold">3. Execution of Documents and Filing:</div>
          <p className="pl-5 text-justify">
            &ldquo;RESOLVED FURTHER THAT the Authorized Representative be and is hereby empowered to execute, sign, verify, submit, and collect all necessary applications, declarations, affidavits, and statutory documents through the CAMIS portal of the Office of the Company Registrar, Nepal, and to do all such acts, deeds, and things as may be necessary to give effect to the above resolutions.&rdquo;
          </p>
        </div>
      </div>
      <CertifiedAttested f={f} showDate />
    </Paper>
  );
}

/* ── Page 3 Preview (Power of Attorney) ─────────────────────── */
function PreviewPage3({ f }: { f: FcForm }) {
  const parentName = orDots(f.parent_company_name);
  const officeType = orDots(f.office_type || "Branch / Liaison");
  return (
    <Paper pageNo={3}>
      <div className="mb-5 text-center text-[16px] font-bold underline underline-offset-4">
        POWER OF ATTORNEY
      </div>
      <p className="text-justify text-[12px] leading-relaxed">
        KNOW ALL MEN BY THESE PRESENTS that {parentName}, a company duly incorporated under the laws of {orDots(f.home_country)} (Reg. No.: {orDots(f.parent_reg_no)}), having its registered office at {orDots(f.parent_address)} (hereinafter referred to as the &ldquo;Principal&rdquo;), does hereby nominate, constitute, and appoint Mr./Ms. {orDots(f.rep_name)}, holding Passport/Citizenship No. {orDots(f.rep_id_no)}, residing at {orDots(f.rep_address)} (hereinafter referred to as the &ldquo;Attorney&rdquo;), as its true and lawful Attorney in Nepal to perform the following acts, deeds, and things on behalf of the Principal:
      </p>
      <ol className="mt-4 list-decimal space-y-2.5 pl-6 text-justify text-[12px] leading-relaxed">
        <li>To apply for, register, renew, and maintain the {officeType} Office of the Principal at the Office of the Company Registrar (OCR), Kathmandu, Nepal pursuant to Section 154 of the Companies Act, 2063 (2006).</li>
        <li>To sign, verify, execute, and file all statutory forms, declarations, MOA/AOA copies, and responses via OCR&apos;s CAMIS online portal.</li>
        <li>To accept service of any legal process, summons, notice, or statutory correspondence issued in Nepal on behalf of the Principal.</li>
        <li>To obtain Permanent Account Number (PAN), open and operate bank accounts in Nepal, execute office lease agreements, and employ local personnel as required.</li>
        <li>To represent the Principal before the Government of Nepal, Inland Revenue Department (IRD), Nepal Rastra Bank (NRB), Department of Industry (DOI), and local municipal authorities.</li>
      </ol>
      <p className="mt-4 text-justify text-[12px] leading-relaxed">
        The Principal hereby agrees to ratify and confirm all acts, deeds, and things lawfully done by the said Attorney by virtue of this Power of Attorney.
      </p>
      <p className="mt-4 text-[12px] font-bold">
        IN WITNESS WHEREOF, the Principal has caused this Power of Attorney to be executed on this {orDots(f.poa_date)}.
      </p>
      <div className="mt-8 grid grid-cols-2 gap-8 text-[12px] font-bold">
        <div>
          <div>For Principal ({parentName}):</div>
          <div className="mt-10 font-normal">..................................</div>
          <div className="mt-1">Name: {orDots(f.director_name)}</div>
          <div>Designation: Director / Authorized Signatory</div>
          <div>(Company Seal)</div>
        </div>
        <div>
          <div>Accepted by Attorney:</div>
          <div className="mt-10 font-normal">..................................</div>
          <div className="mt-1">Name: {orDots(f.rep_name)}</div>
          <div>ID/Passport No.: {orDots(f.rep_id_no)}</div>
          <div>Contact: {orDots(f.rep_contact)}</div>
        </div>
      </div>
    </Paper>
  );
}

/* ── Page 4 Preview (Memorandum of Association) ─────────────── */
function PreviewPage4({ f }: { f: FcForm }) {
  const parentName = orDots(f.parent_company_name);
  const officeType = orDots(f.office_type || "Branch / Liaison");
  return (
    <Paper pageNo={4}>
      <div className="text-center">
        <div className="text-[16px] font-bold underline underline-offset-4">MEMORANDUM OF ASSOCIATION (MOA)</div>
        <div className="mt-1 text-[13px] font-bold">OF {parentName.toUpperCase()}</div>
        <div className="text-[11px] italic">(Company Registration No.: {orDots(f.parent_reg_no)} | Incorporated in {orDots(f.home_country)})</div>
      </div>
      <div className="mt-5 space-y-3.5 text-[12px] leading-relaxed">
        <div>
          <div className="font-bold">1. Name of the Company:</div>
          <div className="pl-5">The name of the Company is &ldquo;{parentName}&rdquo;.</div>
        </div>
        <div>
          <div className="font-bold">2. Registered Office:</div>
          <div className="pl-5 text-justify">
            The principal registered office of the Company is situated at {orDots(f.parent_address)} in {orDots(f.home_country)}. The Company may establish branch, liaison, or representative offices outside its home country, including in Nepal ({orDots(f.nepal_office_address)}).
          </div>
        </div>
        <div>
          <div className="font-bold">3. Objectives of the Company:</div>
          <div className="pl-5">The main objects for which the Company is established are as follows:</div>
          <div className="space-y-1.5 pl-9 text-justify">
            <div>(a) {orDots(f.parent_core_objectives)}</div>
            <div>(b) To carry out permitted activities of the {officeType} Office in Nepal, namely: {orDots(f.nepal_objectives)}</div>
            <div>(c) To enter into agreements, contracts, and arrangements incidental or conducive to the attainment of the above objects in compliance with the laws of {orDots(f.home_country)} and Nepal.</div>
          </div>
        </div>
        <div>
          <div className="font-bold">4. Liability of Members:</div>
          <div className="pl-5 text-justify">
            The liability of the members/shareholders is limited to the unpaid amount, if any, on the shares respectively held by them.
          </div>
        </div>
        <div>
          <div className="font-bold">5. Share Capital:</div>
          <div className="pl-5 text-justify">
            The Authorized Share Capital of the Company is {orDots(f.parent_auth_capital)}, and the Paid-Up Share Capital is {orDots(f.parent_paid_capital)}.
          </div>
        </div>
        <div>
          <div className="font-bold">6. Nepal Operations Clause:</div>
          <div className="pl-5 text-justify">
            The {officeType} Office established in Nepal shall operate strictly under the authority granted by the Board of Directors and in compliance with Section 154 and Chapter 16 of the Companies Act, 2063 (2006) of Nepal.
          </div>
        </div>
      </div>
      <CertifiedAttested f={f} />
    </Paper>
  );
}

/* ── Page 5 Preview (Articles of Association) ───────────────── */
function PreviewPage5({ f }: { f: FcForm }) {
  const parentName = orDots(f.parent_company_name);
  const officeType = orDots(f.office_type || "Branch / Liaison");
  const articles = [
    ["1. Interpretation:", `In these Articles, "Company" means ${parentName}, "Board" means the Board of Directors of the Company, and "Nepal Office" means the ${officeType} Office registered in Nepal under Section 154 of the Companies Act, 2063.`],
    ["2. Share Capital and Transfer:", "The shares of the Company shall be issued, allotted, and transferred strictly in accordance with the corporate laws of the home country and Board resolutions."],
    ["3. Board of Directors:", "The business and affairs of the Company shall be managed by the Board of Directors, who may exercise all powers not expressly reserved to the General Meeting by statute or these Articles."],
    ["4. Establishment & Governance of Foreign Branch / Liaison Office:", "The Board may establish, regulate, and close branch or liaison offices in Nepal or elsewhere, appoint an Authorized Representative (Country Representative) via Power of Attorney, and define the scope of authority for local operations."],
    ["5. Accounts, Audit & Compliance in Nepal:", "The Nepal Office shall maintain separate books of accounts in compliance with Nepal Financial Reporting Standards (NFRS) / prevailing tax laws, get its annual accounts audited by a licensed auditor in Nepal, and file annual returns with OCR and IRD within the prescribed statutory period."],
    ["6. Bank Accounts & Signing Authority:", "Bank accounts of the Nepal Office shall be opened and operated under the joint or sole signature of the Authorized Representative or such other officers as designated by the Board Resolution."],
    ["7. Company Seal & Execution of Instruments:", "The Common Seal of the Company (or the official stamp of the Nepal Office) shall be kept in safe custody and affixed only pursuant to the authority of the Board or the Power of Attorney."],
  ];
  return (
    <Paper pageNo={5}>
      <div className="text-center">
        <div className="text-[16px] font-bold underline underline-offset-4">ARTICLES OF ASSOCIATION (AOA)</div>
        <div className="mt-1 text-[13px] font-bold">OF {parentName.toUpperCase()}</div>
        <div className="text-[11px] italic">(Internal Governance Regulations &amp; Foreign Office Administration)</div>
      </div>
      <div className="mt-5 space-y-3 text-[12px] leading-relaxed">
        {articles.map(([t, b]) => (
          <div key={t}>
            <div className="font-bold">{t}</div>
            <div className="pl-5 text-justify">{b}</div>
          </div>
        ))}
      </div>
      <CertifiedAttested f={f} />
    </Paper>
  );
}

/* ── Page 6 Preview (Directors Table + Statutory Declaration) ─ */
function PreviewPage6({ f }: { f: FcForm }) {
  const parentName = orDots(f.parent_company_name);
  const officeType = orDots(f.office_type || "Branch / Liaison");
  return (
    <Paper pageNo={6}>
      <div className="text-center">
        <div className="text-[15px] font-bold underline underline-offset-4">
          PARTICULARS OF DIRECTORS, SECRETARY &amp; KEY OFFICERS
        </div>
        <div className="mt-1 text-[11px] italic">
          (Pursuant to Section 154(2)(e) of the Companies Act, 2063 - {parentName})
        </div>
      </div>
      <table className="mt-4 w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[8%] border border-black px-2 py-1.5 text-center font-bold">S.N.</th>
            <th className="w-[24%] border border-black px-2 py-1.5 text-center font-bold">Full Name</th>
            <th className="w-[26%] border border-black px-2 py-1.5 text-center font-bold">Residential Address</th>
            <th className="w-[18%] border border-black px-2 py-1.5 text-center font-bold">Nationality</th>
            <th className="w-[24%] border border-black px-2 py-1.5 text-center font-bold">Designation</th>
          </tr>
        </thead>
        <tbody>
          {f.directors.map((d, i) => (
            <tr key={d.id}>
              <td className="border border-black px-2 py-1.5 text-center">{i + 1}.</td>
              <td className="border border-black px-2 py-1.5">{orDots(d.d_name)}</td>
              <td className="border border-black px-2 py-1.5">{orDots(d.d_addr)}</td>
              <td className="border border-black px-2 py-1.5 text-center">{orDots(d.d_nat)}</td>
              <td className="border border-black px-2 py-1.5 text-center">{orDots(d.d_designation)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 text-center text-[15px] font-bold underline underline-offset-4">
        STATUTORY DECLARATION OF COMPLIANCE
      </div>
      <p className="mt-3 text-justify text-[12px] leading-relaxed">
        I, {orDots(f.rep_name)}, the duly appointed Authorized Representative of {parentName}, hereby solemnly declare and affirm that:
      </p>
      <ol className="mt-2 list-decimal space-y-2 pl-6 text-justify text-[11.5px] leading-relaxed">
        <li>All statements, documents, certificates, MOA, AOA, and translations submitted with this application are true, complete, and correct copies of the originals.</li>
        <li>The proposed {officeType} Office shall strictly comply with the Companies Act, 2063 (2006), Income Tax Act, 2058, Labor Act, 2074, and all other prevailing laws of Nepal.</li>
        <li>In the case of a Liaison Office, the office shall NOT engage in any direct commercial, income-generating, or revenue-earning business activities in Nepal.</li>
        <li>The Office shall promptly notify the Office of the Company Registrar of any subsequent changes in its Charter/MOA/AOA, Directors, Authorized Representative, or registered address within the statutory timeframe.</li>
      </ol>
      <div className="mt-8 grid grid-cols-2 gap-8 text-[12px] font-bold">
        <div>
          <div>Date: {orDots(f.app_date)}</div>
          <div>Place: Kathmandu, Nepal</div>
        </div>
        <div>
          <div>Declared by:</div>
          <div className="mt-10 font-normal">..................................</div>
          <div className="mt-1">Name: {orDots(f.rep_name)}</div>
          <div>Authorized Representative</div>
          <div>Passport/Citizenship No.: {orDots(f.rep_id_no)}</div>
        </div>
      </div>
    </Paper>
  );
}

const STEP_TITLES = [
  { ne: "मुख्य कम्पनी र निवेदन", en: "Parent Company & Metadata", icon: "globe" },
  { ne: "नेपाल कार्यालय र प्रतिनिधि", en: "Nepal Office & Rep", icon: "building" },
  { ne: "बोर्ड निर्णय र वारेसनामा", en: "Board Resolution & PoA", icon: "file-text" },
  { ne: "संचालक तथा सचिव तालिका", en: "Directors & Officers", icon: "users" },
];

export default function ForeignCompanyBranchLiaison({
  onExit,
  docId,
}: {
  onExit: () => void;
  docId?: string | null;
}) {
  const { p, toast } = useApp();
  const qc = useQueryClient();
  const [currentDocId, setCurrentDocId] = useState<string | null>(docId ?? null);
  const [showIntro, setShowIntro] = useState(!docId);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FcForm>(() => defaultForm());
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [generating, setGenerating] = useState(false);
  const docQ = useDocument(currentDocId);
  const loadedDocRef = useRef<string | null>(null);

  const [showPreview, setShowPreview] = useState(true);
  const [pageView, setPageView] = useState<"all" | 1 | 2 | 3 | 4 | 5 | 6>("all");
  const [zoom, setZoom] = useState(0.85);
  const [fitScreen, setFitScreen] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  /* Reset when the ?doc= param changes; a saved document skips the intro */
  useEffect(() => {
    setCurrentDocId(docId ?? null);
    loadedDocRef.current = null;
    setShowIntro(!docId);
    setStep(0);
  }, [docId]);

  /* Load a saved document from My Documents into the editable form */
  useEffect(() => {
    const d = docQ.data;
    if (!d || loadedDocRef.current === d.id || !currentDocId) return;
    const ver =
      d.versions?.find((v) => v.version_no === d.current_version_no) ??
      d.versions?.[d.versions.length - 1];
    if (ver?.field_data) setForm(hydrateFc(ver.field_data as Record<string, unknown>));
    if (d.company_id) setSelectedCompanyId(d.company_id);
    loadedDocRef.current = d.id;
    setShowIntro(false);
  }, [docQ.data, currentDocId]);

  /* Load saved local draft once when creating a new document */
  useEffect(() => {
    if (docId) return;
    const base = defaultForm();
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FcForm>;
        setForm({
          ...base,
          ...parsed,
          directors:
            Array.isArray(parsed.directors) && parsed.directors.length >= 3
              ? parsed.directors
              : base.directors,
        });
        return;
      }
    } catch {
      /* ignore corrupt draft */
    }
    setForm(base);
  }, [docId]);

  useEffect(() => {
    if (!fitScreen || !showPreview) return;
    const el = previewContainerRef.current;
    if (!el) return;
    const compute = () => {
      const avail = Math.max(280, el.clientWidth - 32);
      const next = Math.min(1.25, Math.max(0.38, avail / PAPER_W));
      setZoom(Number(next.toFixed(2)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitScreen, showPreview, showIntro]);

  const set = (patch: Partial<FcForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const buildPayload = () => ({
    app_date: form.app_date.trim(),
    ocr_address: form.ocr_address.trim() || "Tripureshwor, Kathmandu, Nepal",
    office_type: form.office_type.trim() || "Branch / Liaison",
    parent_company_name: form.parent_company_name.trim(),
    home_country: form.home_country.trim(),
    parent_reg_no: form.parent_reg_no.trim(),
    parent_inc_date: form.parent_inc_date.trim(),
    parent_address: form.parent_address.trim(),
    parent_auth_capital: form.parent_auth_capital.trim(),
    parent_paid_capital: form.parent_paid_capital.trim(),
    parent_core_objectives: form.parent_core_objectives.trim(),
    nepal_office_address: form.nepal_office_address.trim(),
    commencement_date: form.commencement_date.trim(),
    nepal_objectives: form.nepal_objectives.trim(),
    rep_name: form.rep_name.trim(),
    rep_address: form.rep_address.trim(),
    rep_designation: form.rep_designation.trim() || "Authorized Representative",
    rep_id_no: form.rep_id_no.trim(),
    rep_contact: form.rep_contact.trim(),
    rep_email: form.rep_email.trim(),
    board_meeting_date: form.board_meeting_date.trim(),
    board_meeting_venue: form.board_meeting_venue.trim(),
    director_name: form.director_name.trim(),
    secretary_name: form.secretary_name.trim(),
    poa_date: form.poa_date.trim(),
    directors: form.directors.map((d) => ({
      d_name: d.d_name.trim(),
      d_addr: d.d_addr.trim(),
      d_nat: d.d_nat.trim(),
      d_designation: d.d_designation.trim(),
    })),
  });

  const documentTitle = () => {
    const nm = form.parent_company_name.trim();
    return nm ? `Foreign Company Branch Liaison — ${nm}` : "Foreign Company Branch Liaison";
  };

  const saveDraft = async () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      /* ignore storage errors */
    }
    if (!currentDocId) {
      toast(p("ड्राफ्ट सुरक्षित गरियो।", "Draft saved locally."), "ok");
      return;
    }
    try {
      await saveDocumentData(
        currentDocId,
        buildPayload(),
        documentTitle(),
        selectedCompanyId || undefined
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["my-documents"] }),
        qc.invalidateQueries({ queryKey: ["document", currentDocId] }),
      ]);
      toast(p("ड्राफ्ट सुरक्षित गरियो।", "Draft saved."), "ok");
    } catch {
      toast(p("ड्राफ्ट सुरक्षित गर्न सकिएन।", "Could not save draft."), "warn");
    }
  };

  const generateDocx = async () => {
    if (!form.parent_company_name.trim() || !form.home_country.trim() || !form.parent_reg_no.trim() || !form.rep_name.trim()) {
      toast(
        p(
          "कृपया मुख्य कम्पनीको नाम, देश, दर्ता नं., र प्रतिनिधिको नाम भर्नुहोस्।",
          "Please fill Parent Company Name, Home Country, Registration No., and Representative Name."
        ),
        "warn"
      );
      return;
    }

    setGenerating(true);
    try {
      const payload = buildPayload();
      const requestBody = {
        ...payload,
        ...(currentDocId ? { document_id: currentDocId } : {}),
        ...(selectedCompanyId ? { company_id: selectedCompanyId } : {}),
      };

      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/foreign-company-branch-liaison/generate"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const msg = err?.error?.message || `HTTP ${res.status}`;
        toast(p(`कागजात तयार गर्न सकिएन: ${msg}`, `Failed to generate document: ${msg}`), "warn");
        return;
      }

      const savedDoc = res.headers.get("X-Document-Id");
      if (savedDoc) {
        loadedDocRef.current = savedDoc;
        setCurrentDocId(savedDoc);
        void qc.invalidateQueries({ queryKey: ["my-documents"] });
        void qc.invalidateQueries({ queryKey: ["document", savedDoc] });
        void qc.invalidateQueries({ queryKey: ["document-files", savedDoc] });
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeReg = form.parent_reg_no.trim().replace(/[^a-zA-Z0-9_-]+/g, "_");
      a.download = `Foreign_Company_Branch_Liaison_Pack_${safeReg || "doc"}.docx`;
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

  /* ── Intro / Card Screen ───────────────────────────────────── */
  if (showIntro) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={onExit}>
            {p("सबै सेवामा फर्कनुहोस्", "Back to All Services")}
          </Btn>
          <Badge tone="ok">{p("कम्पनी ऐन २०६३ · दफा १५४ & परिच्छेद १६", "Companies Act 2063 · §154 & Ch. 16")}</Badge>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl grad-fill text-white">
              <Icon n="globe" className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-[clamp(1.35rem,2.6vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
                {p("विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता", "Foreign Company Branch Liaison")}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
                {p(
                  "कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ (CAMIS पोर्टल) बमोजिम पूरा ६-पृष्ठको अङ्ग्रेजी (Times New Roman) दर्ता प्याक — निवेदन, बोर्ड निर्णय, वारेसनामा, प्रबन्धपत्र, नियमावली र संचालक विवरण/उद्घोषण पत्र।",
                  "Complete 6-page English CAMIS registration pack (Times New Roman, Companies Act 2063 Section 154 & Chapter 16) with Import Company, live A4 preview, and downloadable .docx."
                )}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { n: "1", t: "Application Form", d: "Section 154 schedule, particulars 1–9 & 8 enclosures" },
              { n: "2", t: "Board Resolution", d: "Resolutions 1–3, Certified True Copy & Attested By" },
              { n: "3", t: "Power of Attorney", d: "Principal/Attorney clauses 1–5 & execution block" },
              { n: "4", t: "MOA", d: "Clauses 1–6 including Nepal Operations Clause" },
              { n: "5", t: "AOA", d: "Articles 1–7 (governance, NFRS audit, bank & seal)" },
              { n: "6", t: "Directors & Declaration", d: "Section 154(2)(e) table & Compliance Declaration" },
            ].map((item) => (
              <div key={item.n} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                <div className="text-[11px] font-bold text-[var(--brand-fg)]">Page {item.n}</div>
                <div className="mt-0.5 font-display text-[13px] font-extrabold text-[var(--ink)]">{item.t}</div>
                <div className="mt-1 text-[11px] text-[var(--ks-muted)]">{item.d}</div>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <ImportCompanyBar
              selectedId={selectedCompanyId}
              onSelect={setSelectedCompanyId}
              onImport={(patch) => set(patch)}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
            <span className="text-[12px] text-[var(--ks-muted)]">
              4 steps · 6 pages · Font: Times New Roman (.docx)
            </span>
            <Btn variant="primary" iconRight="arrow" onClick={() => { setShowIntro(false); setStep(0); }}>
              {p("अर्को चरण (Next)", "Next")}
            </Btn>
          </div>
        </Card>
      </div>
    );
  }

  /* ── Step-Wise Form Wizard + Live Preview ───────────────────── */
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={() => setShowIntro(true)}>
            {p("परिचय", "Intro")}
          </Btn>
          <div>
            <h1 className="font-display text-[16px] font-extrabold text-[var(--ink)]">
              Foreign Company Branch Liaison
            </h1>
            <p className="text-[11.5px] text-[var(--ks-muted)]">
              Companies Act 2063 · Section 154 &amp; Chapter 16 · Times New Roman
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" variant="ghost" icon={showPreview ? "eye-off" : "eye"} onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? p("पूर्वावलोकन लुकाउनुहोस्", "Hide Preview") : p("पूर्वावलोकन देखाउनुहोस्", "Show Preview")}
          </Btn>
          <Btn size="sm" variant="ghost" icon="save" onClick={() => void saveDraft()}>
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
              step === idx
                ? "grad-fill border-transparent text-white shadow-sm"
                : "border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--brand)]"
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
            <div className="space-y-4">
              <ImportCompanyBar
                selectedId={selectedCompanyId}
                onSelect={setSelectedCompanyId}
                onImport={(patch) => set(patch)}
              />
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Application Date (app_date)">
                  <input className={inputCls} value={form.app_date} onChange={(e) => set({ app_date: e.target.value })} placeholder="2026-12-29" />
                </Field>
                <Field label="OCR Address (ocr_address)">
                  <input className={inputCls} value={form.ocr_address} onChange={(e) => set({ ocr_address: e.target.value })} />
                </Field>
                <Field label="Office Type (office_type)">
                  <select className={inputCls} value={form.office_type} onChange={(e) => set({ office_type: e.target.value })}>
                    <option value="Branch / Liaison">Branch / Liaison</option>
                    <option value="Branch">Branch</option>
                    <option value="Liaison">Liaison</option>
                  </select>
                </Field>
                <Field label="Parent Company Name * (parent_company_name)">
                  <input className={inputCls} value={form.parent_company_name} onChange={(e) => set({ parent_company_name: e.target.value })} placeholder="Acme Global Holdings Ltd." />
                </Field>
                <Field label="Home Country * (home_country)">
                  <input className={inputCls} value={form.home_country} onChange={(e) => set({ home_country: e.target.value })} placeholder="Singapore" />
                </Field>
                <Field label="Parent Reg. No. * (parent_reg_no)">
                  <input className={inputCls} value={form.parent_reg_no} onChange={(e) => set({ parent_reg_no: e.target.value })} placeholder="UEN-201912345A" />
                </Field>
                <Field label="Incorporation Date (parent_inc_date)">
                  <input className={inputCls} value={form.parent_inc_date} onChange={(e) => set({ parent_inc_date: e.target.value })} placeholder="2019-05-14" />
                </Field>
                <Field label="Parent Registered Address (parent_address)">
                  <input className={inputCls} value={form.parent_address} onChange={(e) => set({ parent_address: e.target.value })} placeholder="10 Marina Blvd, Singapore" />
                </Field>
                <Field label="Authorized Capital (parent_auth_capital)">
                  <input className={inputCls} value={form.parent_auth_capital} onChange={(e) => set({ parent_auth_capital: e.target.value })} placeholder="USD 5,000,000" />
                </Field>
                <Field label="Paid-Up Capital (parent_paid_capital)">
                  <input className={inputCls} value={form.parent_paid_capital} onChange={(e) => set({ parent_paid_capital: e.target.value })} placeholder="USD 2,000,000" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Parent Core Objectives (parent_core_objectives)">
                    <textarea rows={3} className={inputCls} value={form.parent_core_objectives} onChange={(e) => set({ parent_core_objectives: e.target.value })} placeholder="To carry on software engineering, consulting, and international technology services..." />
                  </Field>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Nepal Office Address (nepal_office_address)">
                <input className={inputCls} value={form.nepal_office_address} onChange={(e) => set({ nepal_office_address: e.target.value })} placeholder="Lazimpat, Ward 2, Kathmandu, Nepal" />
              </Field>
              <Field label="Commencement Date (commencement_date)">
                <input className={inputCls} value={form.commencement_date} onChange={(e) => set({ commencement_date: e.target.value })} placeholder="2027-01-15" />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Nepal Office Objectives (nepal_objectives)">
                  <textarea rows={3} className={inputCls} value={form.nepal_objectives} onChange={(e) => set({ nepal_objectives: e.target.value })} placeholder="Market liaison, technical coordination, and client support activities in Nepal..." />
                </Field>
              </div>
              <Field label="Authorized Representative Name * (rep_name)">
                <input className={inputCls} value={form.rep_name} onChange={(e) => set({ rep_name: e.target.value })} />
              </Field>
              <Field label="Representative Designation (rep_designation)">
                <input className={inputCls} value={form.rep_designation} onChange={(e) => set({ rep_designation: e.target.value })} />
              </Field>
              <Field label="Representative Address (rep_address)">
                <input className={inputCls} value={form.rep_address} onChange={(e) => set({ rep_address: e.target.value })} />
              </Field>
              <Field label="Passport / Citizenship No. (rep_id_no)">
                <input className={inputCls} value={form.rep_id_no} onChange={(e) => set({ rep_id_no: e.target.value })} />
              </Field>
              <Field label="Representative Contact (rep_contact)">
                <input className={inputCls} value={form.rep_contact} onChange={(e) => set({ rep_contact: e.target.value })} placeholder="+977-98XXXXXXXX" />
              </Field>
              <Field label="Representative Email (rep_email)">
                <input className={inputCls} value={form.rep_email} onChange={(e) => set({ rep_email: e.target.value })} placeholder="rep@company.com" />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Board Meeting Date (board_meeting_date)">
                <input className={inputCls} value={form.board_meeting_date} onChange={(e) => set({ board_meeting_date: e.target.value })} />
              </Field>
              <Field label="Board Meeting Venue (board_meeting_venue)">
                <input className={inputCls} value={form.board_meeting_venue} onChange={(e) => set({ board_meeting_venue: e.target.value })} placeholder="Head Office, Singapore" />
              </Field>
              <Field label="Director / Chairperson Name (director_name)">
                <input className={inputCls} value={form.director_name} onChange={(e) => set({ director_name: e.target.value })} />
              </Field>
              <Field label="Company Secretary Name (secretary_name)">
                <input className={inputCls} value={form.secretary_name} onChange={(e) => set({ secretary_name: e.target.value })} />
              </Field>
              <Field label="Power of Attorney Execution Date (poa_date)">
                <input className={inputCls} value={form.poa_date} onChange={(e) => set({ poa_date: e.target.value })} />
              </Field>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">
                    Directors, Secretary &amp; Key Officers (Section 154(2)(e))
                  </h2>
                  <p className="text-[11.5px] text-[var(--ks-muted)]">
                    Minimum 3 rows (Chairperson / Director, Managing Director, Company Secretary).
                  </p>
                </div>
                <Btn
                  size="sm"
                  variant="ghost"
                  icon="plus"
                  onClick={() =>
                    set({
                      directors: [
                        ...form.directors,
                        { id: uid(), d_name: "", d_addr: "", d_nat: "", d_designation: "Director" },
                      ],
                    })
                  }
                >
                  Add Row
                </Btn>
              </div>
              <div className="space-y-2.5">
                {form.directors.map((d, idx) => (
                  <div key={d.id} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-bold text-[var(--brand-fg)]">Officer {idx + 1}</span>
                      <button
                        type="button"
                        disabled={form.directors.length <= 3}
                        onClick={() => set({ directors: form.directors.filter((_, i) => i !== idx) })}
                        className="text-[11px] text-[var(--crimson-fg)] hover:underline disabled:opacity-35"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={inputCls} value={d.d_name} onChange={(e) => { const next = [...form.directors]; next[idx] = { ...next[idx], d_name: e.target.value }; set({ directors: next }); }} placeholder="Full Name (d_name)" />
                      <input className={inputCls} value={d.d_addr} onChange={(e) => { const next = [...form.directors]; next[idx] = { ...next[idx], d_addr: e.target.value }; set({ directors: next }); }} placeholder="Residential Address (d_addr)" />
                      <input className={inputCls} value={d.d_nat} onChange={(e) => { const next = [...form.directors]; next[idx] = { ...next[idx], d_nat: e.target.value }; set({ directors: next }); }} placeholder="Nationality (d_nat)" />
                      <input className={inputCls} value={d.d_designation} onChange={(e) => { const next = [...form.directors]; next[idx] = { ...next[idx], d_designation: e.target.value }; set({ directors: next }); }} placeholder="Designation (d_designation)" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn size="sm" variant="ghost" icon="arrow-left" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {p("अघिल्लो (Back)", "Back")}
            </Btn>
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" variant="ghost" icon="save" onClick={() => void saveDraft()}>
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
                {([1, 2, 3, 4, 5, 6, "all"] as const).map((tab) => (
                  <button
                    key={String(tab)}
                    onClick={() => setPageView(tab)}
                    className={cn(
                      "rounded-lg px-2 py-1 text-[11px] font-bold transition-all",
                      pageView === tab
                        ? "grad-fill text-white"
                        : "border border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                    )}
                  >
                    {tab === "all" ? "All" : `P${tab}`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => { setFitScreen(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]"
                  title="Zoom Out"
                >
                  −
                </button>
                <button
                  onClick={() => { setFitScreen(false); setZoom(1); }}
                  className="min-w-[50px] rounded-lg border border-[var(--line)] px-2 py-1 text-center font-mono text-[11px] font-bold hover:border-[var(--brand)]"
                  title="Reset 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  onClick={() => { setFitScreen(false); setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2)))); }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[12px] font-bold hover:border-[var(--brand)]"
                  title="Zoom In"
                >
                  +
                </button>
                <button
                  onClick={() => setFitScreen((v) => !v)}
                  className={cn(
                    "ml-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold",
                    fitScreen
                      ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]"
                      : "border-[var(--line)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
                  )}
                  title="Screen Fit"
                >
                  Screen Fit
                </button>
              </div>
            </div>

            <div
              ref={previewContainerRef}
              className="max-h-[78vh] flex-1 overflow-auto bg-[color-mix(in_srgb,var(--ink)_6%,var(--bg))] p-4"
            >
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: "top center",
                  width: `${PAPER_W}px`,
                  margin: "0 auto",
                }}
              >
                {(pageView === "all" || pageView === 1) && <PreviewPage1 f={form} />}
                {(pageView === "all" || pageView === 2) && <PreviewPage2 f={form} />}
                {(pageView === "all" || pageView === 3) && <PreviewPage3 f={form} />}
                {(pageView === "all" || pageView === 4) && <PreviewPage4 f={form} />}
                {(pageView === "all" || pageView === 5) && <PreviewPage5 f={form} />}
                {(pageView === "all" || pageView === 6) && <PreviewPage6 f={form} />}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
