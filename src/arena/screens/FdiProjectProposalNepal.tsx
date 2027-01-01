"use client";
/* ══════════════════════════════════════════════════════════════
   FDI Project Proposal Nepal
   FITTA-compliant English A4 proposal (Times New Roman, Navy
   #1E3A8A headers, zebra rows, soft-blue #EFF6FF totals).

   Strictly isolated:
   - Own localStorage keys (ks:config/draft/docs:fdi-project-proposal:v1)
   - Own API endpoint (/api/v1/fdi-project-proposal/generate)
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";

const CONFIG_KEY = "ks:config:fdi-project-proposal:v1";
const DRAFT_KEY = "ks:draft:fdi-project-proposal:v1";
const DOCS_KEY = "ks:docs:fdi-project-proposal:v1";
const TIMES_FONT = "'Times New Roman', Georgia, serif";

export interface FdiMachineryRow {
  desc: string;
  src: string;
  qty: string;
  cost: string;
}

export interface FdiPnlYear {
  rev: string;
  cogs: string;
  gp: string;
  opex: string;
  dep: string;
  pbt: string;
  tax: string;
  npat: string;
}

export interface FdiForm {
  company_name: string;
  registered_address: string;
  project_site: string;
  industry_sector: string;
  industry_scale: string;
  submission_date: string;
  exec_overview: string;
  exec_objectives: string;
  exec_cost_summary: string;
  exec_fdi_amount: string;
  exec_employment: string;
  exec_benefits: string;

  fi_name: string;
  fi_country: string;
  fi_reg_no: string;
  fi_address: string;
  fi_contact: string;
  fi_activities: string;
  fi_share_pct: string;
  lp_name: string;
  lp_reg_no: string;
  lp_address: string;
  lp_share_pct: string;
  investor_capability: string;
  investor_track_record: string;

  desc_products: string;
  desc_capacity: string;
  desc_technology: string;
  desc_location: string;
  mkt_target: string;
  mkt_demand: string;
  mkt_plan: string;
  mkt_advantage: string;
  tech_process: string;
  tech_land_building: string;
  tech_raw_materials: string;
  tech_utilities: string;
  machinery: FdiMachineryRow[];
  m_total_cost: string;

  org_structure: string;
  hr_training: string;
  hr_mgr_np: string; hr_mgr_fn: string; hr_mgr_tot: string;
  hr_tech_np: string; hr_tech_fn: string; hr_tech_tot: string;
  hr_adm_np: string; hr_adm_fn: string; hr_adm_tot: string;
  hr_uns_np: string; hr_uns_fn: string; hr_uns_tot: string;
  hr_tot_np: string; hr_tot_fn: string; hr_tot_all: string;

  c_land_npr: string; c_land_usd: string; c_land_pct: string;
  c_bldg_npr: string; c_bldg_usd: string; c_bldg_pct: string;
  c_mach_npr: string; c_mach_usd: string; c_mach_pct: string;
  c_furn_npr: string; c_furn_usd: string; c_furn_pct: string;
  c_pre_npr: string; c_pre_usd: string; c_pre_pct: string;
  c_fix_npr: string; c_fix_usd: string; c_fix_pct: string;
  c_wc_npr: string; c_wc_usd: string; c_wc_pct: string;
  c_tot_npr: string; c_tot_usd: string;

  fin_fe_npr: string; fin_fe_usd: string; fin_fe_pct: string;
  fin_le_npr: string; fin_le_usd: string; fin_le_pct: string;
  fin_ln_npr: string; fin_ln_usd: string; fin_ln_pct: string;
  fin_tot_npr: string; fin_tot_usd: string;
  remit_phase1: string;
  remit_phase2: string;

  y1: FdiPnlYear;
  y2: FdiPnlYear;
  y3: FdiPnlYear;
  y4: FdiPnlYear;
  y5: FdiPnlYear;
  kpi_bep: string;
  kpi_payback: string;
  kpi_irr: string;
  kpi_roi: string;
  kpi_npv: string;
  kpi_de: string;

  env_waste: string;
  env_compliance: string;
  env_csr: string;
  imp_1: string; imp_2: string; imp_3: string;
  imp_4: string; imp_5: string; imp_6: string;
  sig_name: string;
  sig_designation: string;
  sig_date: string;
}

export interface FdiConfig {
  enabled: boolean;
  declaration_text: string;
  currency_note: string;
  imp_labels: string[];
}

export interface SavedFdiDoc {
  id: string;
  title: string;
  company_name: string;
  sector: string;
  status: "draft" | "generated";
  updated_at: string;
  data: FdiForm;
}

const DEFAULT_CONFIG: FdiConfig = {
  enabled: true,
  declaration_text:
    "We hereby declare that all information presented in this Project Proposal is true and accurate to the best of our knowledge. We commit to complying with all applicable laws and regulations of Nepal, including the Foreign Investment and Technology Transfer Act (FITTA), Companies Act, Industrial Enterprises Act, Labor Act, prevailing tax laws, and Nepal Rastra Bank (NRB) foreign exchange directives.",
  currency_note: "USD equivalents are indicative and subject to prevailing NRB exchange rates.",
  imp_labels: [
    "FDI Approval & Company Registration",
    "Capital Injection (via Nepal Rastra Bank)",
    "Site Acquisition / Lease & Setup",
    "Procurement & Installation of Machinery",
    "Recruitment & Staff Training",
    "Trial Run & Commercial Operation",
  ],
};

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

export function getFdiConfig(): FdiConfig {
  const saved = safeRead<Partial<FdiConfig>>(CONFIG_KEY, {});
  return {
    ...DEFAULT_CONFIG,
    ...saved,
    imp_labels: saved.imp_labels && saved.imp_labels.length === 6 ? saved.imp_labels : DEFAULT_CONFIG.imp_labels,
  };
}

export function saveFdiConfig(cfg: FdiConfig): void {
  safeWrite(CONFIG_KEY, cfg);
}

export function listSavedFdiDocs(): SavedFdiDoc[] {
  return safeRead<SavedFdiDoc[]>(DOCS_KEY, []);
}

export function upsertSavedFdiDoc(doc: SavedFdiDoc): void {
  const all = listSavedFdiDocs().filter((d) => d.id !== doc.id);
  safeWrite(DOCS_KEY, [doc, ...all]);
}

export function deleteSavedFdiDoc(id: string): void {
  safeWrite(DOCS_KEY, listSavedFdiDocs().filter((d) => d.id !== id));
}

const emptyYear = (): FdiPnlYear => ({ rev: "", cogs: "", gp: "", opex: "", dep: "", pbt: "", tax: "", npat: "" });

function defaultForm(): FdiForm {
  return {
    company_name: "",
    registered_address: "",
    project_site: "",
    industry_sector: "",
    industry_scale: "Medium",
    submission_date: new Date().toISOString().slice(0, 10),
    exec_overview: "",
    exec_objectives: "",
    exec_cost_summary: "",
    exec_fdi_amount: "",
    exec_employment: "",
    exec_benefits: "",

    fi_name: "",
    fi_country: "",
    fi_reg_no: "",
    fi_address: "",
    fi_contact: "",
    fi_activities: "",
    fi_share_pct: "100%",
    lp_name: "",
    lp_reg_no: "",
    lp_address: "",
    lp_share_pct: "0%",
    investor_capability: "",
    investor_track_record: "",

    desc_products: "",
    desc_capacity: "",
    desc_technology: "",
    desc_location: "",
    mkt_target: "",
    mkt_demand: "",
    mkt_plan: "",
    mkt_advantage: "",
    tech_process: "",
    tech_land_building: "",
    tech_raw_materials: "",
    tech_utilities: "",
    machinery: [
      { desc: "", src: "", qty: "", cost: "" },
      { desc: "", src: "", qty: "", cost: "" },
      { desc: "", src: "", qty: "", cost: "" },
    ],
    m_total_cost: "",

    org_structure: "",
    hr_training: "",
    hr_mgr_np: "0", hr_mgr_fn: "0", hr_mgr_tot: "0",
    hr_tech_np: "0", hr_tech_fn: "0", hr_tech_tot: "0",
    hr_adm_np: "0", hr_adm_fn: "0", hr_adm_tot: "0",
    hr_uns_np: "0", hr_uns_fn: "0", hr_uns_tot: "0",
    hr_tot_np: "0", hr_tot_fn: "0", hr_tot_all: "0",

    c_land_npr: "", c_land_usd: "", c_land_pct: "",
    c_bldg_npr: "", c_bldg_usd: "", c_bldg_pct: "",
    c_mach_npr: "", c_mach_usd: "", c_mach_pct: "",
    c_furn_npr: "", c_furn_usd: "", c_furn_pct: "",
    c_pre_npr: "", c_pre_usd: "", c_pre_pct: "",
    c_fix_npr: "", c_fix_usd: "", c_fix_pct: "",
    c_wc_npr: "", c_wc_usd: "", c_wc_pct: "",
    c_tot_npr: "", c_tot_usd: "",

    fin_fe_npr: "", fin_fe_usd: "", fin_fe_pct: "",
    fin_le_npr: "", fin_le_usd: "", fin_le_pct: "",
    fin_ln_npr: "", fin_ln_usd: "", fin_ln_pct: "",
    fin_tot_npr: "", fin_tot_usd: "",
    remit_phase1: "",
    remit_phase2: "",

    y1: emptyYear(),
    y2: emptyYear(),
    y3: emptyYear(),
    y4: emptyYear(),
    y5: emptyYear(),
    kpi_bep: "",
    kpi_payback: "",
    kpi_irr: "",
    kpi_roi: "",
    kpi_npv: "",
    kpi_de: "",

    env_waste: "",
    env_compliance: "",
    env_csr: "",
    imp_1: "Month 1–2",
    imp_2: "Month 2–4",
    imp_3: "Month 3–5",
    imp_4: "Month 4–8",
    imp_5: "Month 7–9",
    imp_6: "Month 10–12",
    sig_name: "",
    sig_designation: "",
    sig_date: new Date().toISOString().slice(0, 10),
  };
}

const num = (s: string) => {
  const n = Number(String(s || "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const show = (s: string | undefined) => (s && s.trim() ? s.trim() : "—");

function FdiPreview({ form, cfg }: { form: FdiForm; cfg: FdiConfig }) {
  const years = [form.y1, form.y2, form.y3, form.y4, form.y5];
  const impVals = [form.imp_1, form.imp_2, form.imp_3, form.imp_4, form.imp_5, form.imp_6];

  const secTitle = (id: string, text: string) => (
    <h2 id={id} className="mt-5 mb-2 border-b-2 border-[#1E3A8A] pb-1 text-[13px] font-bold text-[#1E3A8A]">
      {text}
    </h2>
  );
  const subTitle = (text: string) => (
    <h3 className="mt-3 mb-1.5 text-[11.5px] font-bold text-[#0F172A]">{text}</h3>
  );

  const thCls = "border border-[#cbd5e1] bg-[#1E3A8A] px-2 py-1.5 text-left font-bold text-white";
  const tdCls = "border border-[#cbd5e1] px-2 py-1";

  return (
    <div
      className="mx-auto w-[794px] bg-white p-10 text-[10.5px] leading-[1.5] text-[#111827] shadow-lg"
      style={{ fontFamily: TIMES_FONT }}
    >
      {/* Navy Banner */}
      <div id="fdi-sec-cover" className="bg-[#1E3A8A] px-6 py-5 text-center text-white">
        <div className="text-[22px] font-bold tracking-wide">PROJECT PROPOSAL</div>
        <div className="mt-1 text-[12px] text-[#e2e8f0]">For Foreign Direct Investment (FDI) Approval in Nepal</div>
      </div>
      <p className="mt-2 mb-4 text-center text-[10px] italic text-[#475569]">
        Submitted under the Foreign Investment and Technology Transfer Act (FITTA), Government of Nepal
      </p>

      {/* Project Particulars */}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[42%]")}>Project Particulars</th>
            <th className={thCls}>Details</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Proposed Name of the Company / Industry", form.company_name],
            ["Proposed Registered Office Address", form.registered_address],
            ["Proposed Project / Factory Site", form.project_site],
            ["Sector / Category of Industry", form.industry_sector],
            ["Scale of Industry", form.industry_scale],
            ["Date of Submission", form.submission_date],
          ].map(([k, val], i) => (
            <tr key={k} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{k}</td>
              <td className={tdCls}>{show(val)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {secTitle("fdi-sec-exec", "1. Executive Summary")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li><strong>Overview:</strong> {show(form.exec_overview)}</li>
        <li><strong>Objectives & Scope:</strong> {show(form.exec_objectives)}</li>
        <li><strong>Project Cost & Financing:</strong> {show(form.exec_cost_summary)}</li>
        <li><strong>Foreign Investment:</strong> {show(form.exec_fdi_amount)}</li>
        <li><strong>Employment Generation:</strong> {show(form.exec_employment)}</li>
        <li><strong>Economic & Social Benefits:</strong> {show(form.exec_benefits)}</li>
      </ul>

      {secTitle("fdi-sec-investor", "2. Background & Investor Profile")}
      {subTitle("2.1 Details of the Foreign Investor(s)")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr><th className={cn(thCls, "w-[42%]")}>Particulars</th><th className={thCls}>Details</th></tr>
        </thead>
        <tbody>
          {[
            ["Full Name / Corporate Name", form.fi_name],
            ["Nationality / Country of Incorporation", form.fi_country],
            ["Registration / Passport No.", form.fi_reg_no],
            ["Registered Address", form.fi_address],
            ["Contact Email & Phone", form.fi_contact],
            ["Major Business Activities", form.fi_activities],
            ["Proposed Shareholding (%)", form.fi_share_pct],
          ].map(([k, val], i) => (
            <tr key={k} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{k}</td><td className={tdCls}>{show(val)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {subTitle("2.2 Details of Local Partner(s) (If Joint Venture)")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr><th className={cn(thCls, "w-[42%]")}>Particulars</th><th className={thCls}>Details</th></tr>
        </thead>
        <tbody>
          {[
            ["Full Name / Corporate Name", form.lp_name],
            ["Citizenship / Registration No.", form.lp_reg_no],
            ["Address", form.lp_address],
            ["Proposed Shareholding (%)", form.lp_share_pct],
          ].map(([k, val], i) => (
            <tr key={k} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{k}</td><td className={tdCls}>{show(val)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {subTitle("2.3 Experience & Track Record")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li>{show(form.investor_capability)}</li>
        <li>{show(form.investor_track_record)}</li>
      </ul>

      {secTitle("fdi-sec-tech", "3. Project Description & Scope")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li><strong>Nature of Products / Services:</strong> {show(form.desc_products)}</li>
        <li><strong>Project Capacity:</strong> {show(form.desc_capacity)}</li>
        <li><strong>Technology & Innovation:</strong> {show(form.desc_technology)}</li>
        <li><strong>Location & Infrastructure:</strong> {show(form.desc_location)}</li>
      </ul>

      {secTitle("fdi-sec-mkt", "4. Market Analysis & Strategy")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li><strong>Target Market:</strong> {show(form.mkt_target)}</li>
        <li><strong>Demand & Supply Analysis:</strong> {show(form.mkt_demand)}</li>
        <li><strong>Marketing & Distribution Plan:</strong> {show(form.mkt_plan)}</li>
        <li><strong>Competitive Advantage:</strong> {show(form.mkt_advantage)}</li>
      </ul>

      {secTitle("fdi-sec-ops", "5. Technical Plan & Operations")}
      {subTitle("5.1 Production / Service Delivery Process")}
      <p>{show(form.tech_process)}</p>
      {subTitle("5.2 Land, Building & Civil Works")}
      <p>{show(form.tech_land_building)}</p>
      {subTitle("5.3 Machinery, Equipment & Tools")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[8%] text-center")}>S.N.</th>
            <th className={cn(thCls, "w-[38%]")}>Description</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Source</th>
            <th className={cn(thCls, "w-[12%] text-center")}>Qty</th>
            <th className={cn(thCls, "w-[22%] text-right")}>Est. Cost (NPR)</th>
          </tr>
        </thead>
        <tbody>
          {form.machinery.map((m, i) => (
            <tr key={i} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={cn(tdCls, "text-center")}>{i + 1}</td>
              <td className={tdCls}>{show(m.desc)}</td>
              <td className={cn(tdCls, "text-center")}>{show(m.src)}</td>
              <td className={cn(tdCls, "text-center")}>{show(m.qty)}</td>
              <td className={cn(tdCls, "text-right")}>{show(m.cost)}</td>
            </tr>
          ))}
          <tr className="bg-[#EFF6FF] font-bold">
            <td className={tdCls} />
            <td className={tdCls}>Total Estimated Cost</td>
            <td className={tdCls} />
            <td className={tdCls} />
            <td className={cn(tdCls, "text-right")}>{show(form.m_total_cost)}</td>
          </tr>
        </tbody>
      </table>
      {subTitle("5.4 Raw Materials & Utilities")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li><strong>Raw Materials:</strong> {show(form.tech_raw_materials)}</li>
        <li><strong>Utilities:</strong> {show(form.tech_utilities)}</li>
      </ul>

      {secTitle("fdi-sec-hr", "6. Organization, Management & Human Resource Plan")}
      <p className="mb-1.5"><strong>Management Structure:</strong> {show(form.org_structure)}</p>
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[40%]")}>Category</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Nepali Nationals</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Foreign Nationals</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Total</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Managerial / Executive", form.hr_mgr_np, form.hr_mgr_fn, form.hr_mgr_tot],
            ["Technical / Skilled", form.hr_tech_np, form.hr_tech_fn, form.hr_tech_tot],
            ["Administrative / Support", form.hr_adm_np, form.hr_adm_fn, form.hr_adm_tot],
            ["Unskilled / General", form.hr_uns_np, form.hr_uns_fn, form.hr_uns_tot],
          ].map(([cat, np, fn, tot], i) => (
            <tr key={String(cat)} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{cat}</td>
              <td className={cn(tdCls, "text-center")}>{np || "0"}</td>
              <td className={cn(tdCls, "text-center")}>{fn || "0"}</td>
              <td className={cn(tdCls, "text-center")}>{tot || "0"}</td>
            </tr>
          ))}
          <tr className="bg-[#EFF6FF] font-bold">
            <td className={tdCls}>Total Employment</td>
            <td className={cn(tdCls, "text-center")}>{form.hr_tot_np || "0"}</td>
            <td className={cn(tdCls, "text-center")}>{form.hr_tot_fn || "0"}</td>
            <td className={cn(tdCls, "text-center")}>{form.hr_tot_all || "0"}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-1.5"><strong>Skill & Knowledge Transfer:</strong> {show(form.hr_training)}</p>

      {secTitle("fdi-sec-fin", "7. Project Cost & Financing Plan")}
      {subTitle("7.1 Total Project Cost Breakdown")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[40%]")}>Capital Head</th>
            <th className={cn(thCls, "w-[22%] text-right")}>Amount (NPR)</th>
            <th className={cn(thCls, "w-[22%] text-right")}>Amount (USD Eq.)</th>
            <th className={cn(thCls, "w-[16%] text-center")}>% of Total</th>
          </tr>
        </thead>
        <tbody>
          {[
            { l: "Land & Land Development / Lease Deposit", n: form.c_land_npr, u: form.c_land_usd, p: form.c_land_pct },
            { l: "Building & Civil Construction / Renovation", n: form.c_bldg_npr, u: form.c_bldg_usd, p: form.c_bldg_pct },
            { l: "Machinery, Plant & Equipment", n: form.c_mach_npr, u: form.c_mach_usd, p: form.c_mach_pct },
            { l: "Office Furniture, Fixtures & Vehicles", n: form.c_furn_npr, u: form.c_furn_usd, p: form.c_furn_pct },
            { l: "Pre-operating & Registration Expenses", n: form.c_pre_npr, u: form.c_pre_usd, p: form.c_pre_pct },
            { l: "Subtotal Fixed Capital (A)", n: form.c_fix_npr, u: form.c_fix_usd, p: form.c_fix_pct, hi: true },
            { l: "Working Capital Reserve (3 months) (B)", n: form.c_wc_npr, u: form.c_wc_usd, p: form.c_wc_pct },
            { l: "Total Project Cost (A + B)", n: form.c_tot_npr, u: form.c_tot_usd, p: "100%", hi: true },
          ].map((r, i) => (
            <tr key={r.l} className={r.hi ? "bg-[#EFF6FF] font-bold" : i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{r.l}</td>
              <td className={cn(tdCls, "text-right")}>{show(r.n)}</td>
              <td className={cn(tdCls, "text-right")}>{show(r.u)}</td>
              <td className={cn(tdCls, "text-center")}>{show(r.p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {subTitle("7.2 Means of Financing")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[40%]")}>Source of Finance</th>
            <th className={cn(thCls, "w-[22%] text-right")}>Amount (NPR)</th>
            <th className={cn(thCls, "w-[22%] text-right")}>Amount (USD Eq.)</th>
            <th className={cn(thCls, "w-[16%] text-center")}>% Share</th>
          </tr>
        </thead>
        <tbody>
          {[
            { l: "Foreign Investor Equity", n: form.fin_fe_npr, u: form.fin_fe_usd, p: form.fin_fe_pct },
            { l: "Local Investor Equity (if JV)", n: form.fin_le_npr, u: form.fin_le_usd, p: form.fin_le_pct },
            { l: "Term Loan / Working Capital Loan", n: form.fin_ln_npr, u: form.fin_ln_usd, p: form.fin_ln_pct },
            { l: "Total Financing", n: form.fin_tot_npr, u: form.fin_tot_usd, p: "100%", hi: true },
          ].map((r, i) => (
            <tr key={r.l} className={r.hi ? "bg-[#EFF6FF] font-bold" : i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{r.l}</td>
              <td className={cn(tdCls, "text-right")}>{show(r.n)}</td>
              <td className={cn(tdCls, "text-right")}>{show(r.u)}</td>
              <td className={cn(tdCls, "text-center")}>{show(r.p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[9.5px] italic text-[#64748b]">Note: {cfg.currency_note}</p>

      {secTitle("fdi-sec-pnl", "8. Financial Projections (5 Years)")}
      {subTitle("8.1 Projected Profit & Loss Summary (in NPR)")}
      <table className="w-full border-collapse text-[9.5px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[30%]")}>Particulars</th>
            {["Year 1", "Year 2", "Year 3", "Year 4", "Year 5"].map((y) => (
              <th key={y} className={cn(thCls, "w-[14%] text-right")}>{y}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {([
            ["Total Revenue / Sales", "rev", true],
            ["Cost of Goods Sold / Direct Cost", "cogs", false],
            ["Gross Profit", "gp", false],
            ["Operating & Admin Expenses", "opex", false],
            ["Depreciation & Interest", "dep", false],
            ["Profit Before Tax (PBT)", "pbt", false],
            ["Corporate Income Tax", "tax", false],
            ["Net Profit After Tax (NPAT)", "npat", true],
          ] as Array<[string, keyof FdiPnlYear, boolean]>).map(([lbl, key, hi], i) => (
            <tr key={lbl} className={hi ? "bg-[#EFF6FF] font-bold" : i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{lbl}</td>
              {years.map((yr, yi) => (
                <td key={yi} className={cn(tdCls, "text-right")}>{show(yr[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {subTitle("8.2 Key Financial Indicators")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={cn(thCls, "w-[30%]")}>Indicator</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Value</th>
            <th className={cn(thCls, "w-[30%]")}>Indicator</th>
            <th className={cn(thCls, "w-[20%] text-center")}>Value</th>
          </tr>
        </thead>
        <tbody>
          <tr><td className={tdCls}>Break-Even Point (BEP)</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_bep)}</td><td className={tdCls}>Payback Period</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_payback)}</td></tr>
          <tr className="bg-[#f8fafc]"><td className={tdCls}>Internal Rate of Return (IRR)</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_irr)}</td><td className={tdCls}>Return on Investment (ROI)</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_roi)}</td></tr>
          <tr><td className={tdCls}>Net Present Value (NPV)</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_npv)}</td><td className={tdCls}>Debt-Equity Ratio</td><td className={cn(tdCls, "text-center")}>{show(form.kpi_de)}</td></tr>
        </tbody>
      </table>

      {secTitle("fdi-sec-env", "9. Environmental & Social Impact")}
      <ul className="list-disc space-y-0.5 pl-5">
        <li>{show(form.env_waste)}</li>
        <li>{show(form.env_compliance)}</li>
        <li>{show(form.env_csr)}</li>
      </ul>

      {secTitle("fdi-sec-imp", "10. Implementation Schedule")}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr><th className={cn(thCls, "w-[55%]")}>Phase / Activity</th><th className={thCls}>Estimated Timeline</th></tr>
        </thead>
        <tbody>
          {cfg.imp_labels.map((lbl, i) => (
            <tr key={lbl} className={i % 2 === 1 ? "bg-[#f8fafc]" : ""}>
              <td className={tdCls}>{lbl}</td><td className={tdCls}>{show(impVals[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {secTitle("fdi-sec-sig", "11. Conclusion & Declaration")}
      <p className="mb-8 text-justify">{cfg.declaration_text}</p>
      <div className="flex items-end justify-between">
        <div className="space-y-0.5">
          <div>Authorized Signatory Name: {show(form.sig_name)}</div>
          <div>Designation: {show(form.sig_designation)}</div>
          <div>Date: {show(form.sig_date)}</div>
        </div>
        <div className="w-[220px] border-t border-black pt-1 text-center text-[10px]">
          Signature & Company Stamp
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  { id: 1, title: "Particulars & Exec" },
  { id: 2, title: "Investor Profile" },
  { id: 3, title: "Market & Tech" },
  { id: 4, title: "Org & HR Plan" },
  { id: 5, title: "Cost & Financing" },
  { id: 6, title: "5-Year P&L & KPIs" },
  { id: 7, title: "ESG & Signatory" },
];

export default function FdiProjectProposalNepal({
  onExit,
  initialDocId,
  initialMode = "edit",
}: {
  onExit: () => void;
  initialDocId?: string | null;
  initialMode?: "view" | "edit";
}) {
  const { p, toast } = useApp();
  const cfg = useMemo(() => getFdiConfig(), []);
  const [docId] = useState<string>(() => initialDocId || `fdi-${Date.now()}`);
  const [form, setForm] = useState<FdiForm>(() => {
    if (initialDocId) {
      const found = listSavedFdiDocs().find((d) => d.id === initialDocId);
      if (found) return found.data;
    }
    return safeRead<FdiForm | null>(DRAFT_KEY, null) ?? defaultForm();
  });
  const [step, setStep] = useState<number>(initialDocId || initialMode === "view" ? 1 : 0);
  const [showPreview, setShowPreview] = useState(true);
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

  const set = <K extends keyof FdiForm>(k: K, v: FdiForm[K]) => setForm((prev) => ({ ...prev, [k]: v }));

  const updateHr = (field: "hr_mgr_np" | "hr_mgr_fn" | "hr_tech_np" | "hr_tech_fn" | "hr_adm_np" | "hr_adm_fn" | "hr_uns_np" | "hr_uns_fn", val: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: val };
      const mgrT = num(next.hr_mgr_np) + num(next.hr_mgr_fn);
      const techT = num(next.hr_tech_np) + num(next.hr_tech_fn);
      const admT = num(next.hr_adm_np) + num(next.hr_adm_fn);
      const unsT = num(next.hr_uns_np) + num(next.hr_uns_fn);
      const totNp = num(next.hr_mgr_np) + num(next.hr_tech_np) + num(next.hr_adm_np) + num(next.hr_uns_np);
      const totFn = num(next.hr_mgr_fn) + num(next.hr_tech_fn) + num(next.hr_adm_fn) + num(next.hr_uns_fn);
      return {
        ...next,
        hr_mgr_tot: String(mgrT),
        hr_tech_tot: String(techT),
        hr_adm_tot: String(admT),
        hr_uns_tot: String(unsT),
        hr_tot_np: String(totNp),
        hr_tot_fn: String(totFn),
        hr_tot_all: String(totNp + totFn),
      };
    });
  };

  const updateMachinery = (idx: number, key: keyof FdiMachineryRow, val: string) => {
    setForm((prev) => {
      const machinery = prev.machinery.map((m, i) => (i === idx ? { ...m, [key]: val } : m));
      const sum = machinery.reduce((acc, m) => acc + num(m.cost), 0);
      return { ...prev, machinery, m_total_cost: sum ? sum.toLocaleString("en-IN") : prev.m_total_cost };
    });
  };

  const setPnl = (yr: "y1" | "y2" | "y3" | "y4" | "y5", key: keyof FdiPnlYear, val: string) => {
    setForm((prev) => ({ ...prev, [yr]: { ...prev[yr], [key]: val } }));
  };

  const saveDraft = (status: "draft" | "generated" = "draft") => {
    safeWrite(DRAFT_KEY, form);
    upsertSavedFdiDoc({
      id: docId,
      title: `${form.company_name || "FDI Project"} — Project Proposal`,
      company_name: form.company_name || "Unnamed Company",
      sector: form.industry_sector || "General",
      status,
      updated_at: new Date().toISOString(),
      data: form,
    });
    if (status === "draft") toast(p("ड्राफ्ट सुरक्षित भयो।", "Draft saved."), "ok");
  };

  const generateDocx = async () => {
    if (!form.company_name.trim()) {
      toast(p("कृपया कम्पनीको नाम भर्नुहोस्।", "Please enter the proposed company name."), "warn");
      setStep(1);
      return;
    }
    setDownloading(true);
    try {
      const csrf = readCsrfCookie();
      const res = await fetch(apiUrl("/fdi-project-proposal/generate"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: JSON.stringify({
          ...form,
          imp_labels: cfg.imp_labels,
          declaration_text: cfg.declaration_text,
          currency_note: cfg.currency_note,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(form.company_name || "fdi-project").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fdi-proposal.docx`;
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

  const jumpTo = (id: string) => {
    previewWrapRef.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const previewPane = (
    <div className="flex h-full min-h-[560px] flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {[
            ["fdi-sec-cover", "Cover/Exec"],
            ["fdi-sec-investor", "Investor"],
            ["fdi-sec-ops", "Tech/HR"],
            ["fdi-sec-fin", "Financials"],
            ["fdi-sec-imp", "Schedule"],
          ].map(([id, lbl]) => (
            <button key={id} type="button" onClick={() => jumpTo(id)} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold text-[var(--ks-muted)] hover:text-[var(--ink)]">
              {lbl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { setScreenFit(false); setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold">−</button>
          <button type="button" onClick={() => { setScreenFit(false); setZoom(1); }} className="rounded-lg border border-[var(--line)] px-2 py-1 font-mono text-[11px] font-bold">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => { setScreenFit(false); setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2)))); }} className="rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold">+</button>
          <button type="button" onClick={() => setScreenFit((f) => !f)} className={cn("rounded-lg border px-2 py-1 text-[11px] font-bold", screenFit ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]" : "border-[var(--line)] text-[var(--ks-muted)]")}>
            Screen Fit
          </button>
        </div>
      </div>
      <div ref={previewWrapRef} className="flex-1 overflow-auto bg-[#e2e8f0] p-4">
        <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${794 * zoom}px` }}>
          <FdiPreview form={form} cfg={cfg} />
        </div>
      </div>
    </div>
  );

  if (initialMode === "view") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-extrabold text-[var(--ink)]">{form.company_name || "FDI Project Proposal Nepal"}</h1>
            <p className="text-[12px] text-[var(--ks-muted)]">FITTA, Government of Nepal · Times New Roman · A4</p>
          </div>
          <div className="flex gap-2">
            <Btn variant="outline" onClick={onExit}>Back</Btn>
            <Btn variant="primary" icon="download" onClick={generateDocx} disabled={downloading}>
              {downloading ? "Generating…" : "Download .docx"}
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
            <Icon n="globe" className="h-6 w-6" />
          </span>
          <div>
            <Badge tone="brand">FITTA · Government of Nepal · Times New Roman A4</Badge>
            <h1 className="mt-1.5 font-display text-[22px] font-extrabold text-[var(--ink)]">FDI Project Proposal Nepal</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ks-muted)]">
              Build a complete, DOI/IBN/NRB-ready Foreign Direct Investment Project Proposal matching the official Navy (#1E3A8A) A4 Word template across all 11 statutory sections.
            </p>
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3 text-[11.5px]">
          {["1. Executive Summary", "2. Investor Profile", "3–5. Scope, Market & Tech", "6. Organization & HR Matrix", "7. Cost & Financing Plan", "8–11. 5-Yr P&L, KPIs & Sign"].map((x) => (
            <div key={x} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 font-semibold text-[var(--ink)]">{x}</div>
          ))}
        </div>
        <div className="flex items-center justify-between pt-2">
          <Btn variant="ghost" onClick={onExit}>Back to Services</Btn>
          <Btn variant="primary" icon="arrow-right" onClick={() => setStep(1)}>Next</Btn>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={() => setStep(0)}>Intro</Btn>
          <div>
            <h1 className="font-display text-[17px] font-extrabold text-[var(--ink)]">FDI Project Proposal Nepal</h1>
            <p className="text-[11px] text-[var(--ks-muted)]">FITTA · Times New Roman · Navy #1E3A8A · A4</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="outline" icon="eye" onClick={() => setShowPreview((s) => !s)}>{showPreview ? "Hide Preview" : "Show Preview"}</Btn>
          <Btn size="sm" variant="soft" icon="save" onClick={() => saveDraft("draft")}>Save Draft</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={cn(
              "rounded-xl border px-2.5 py-2 text-left transition-all",
              step === s.id ? "border-transparent bg-[#1E3A8A] text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]"
            )}
          >
            <span className="block text-[9.5px] font-bold opacity-80">Step {s.id}</span>
            <span className="block truncate text-[11px] font-bold">{s.title}</span>
          </button>
        ))}
      </div>

      <div className={cn("grid gap-4", showPreview ? "lg:grid-cols-[minmax(360px,1fr)_minmax(420px,1.15fr)]" : "grid-cols-1")}>
        <Card className="space-y-4 p-5">
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Proposed Company / Industry Name *" className="sm:col-span-2"><input className={inputCls} value={form.company_name} onChange={(e) => set("company_name", e.target.value)} /></Field>
              <Field label="Registered Office Address"><input className={inputCls} value={form.registered_address} onChange={(e) => set("registered_address", e.target.value)} /></Field>
              <Field label="Project / Factory Site"><input className={inputCls} value={form.project_site} onChange={(e) => set("project_site", e.target.value)} /></Field>
              <Field label="Industry Sector / Category"><input className={inputCls} value={form.industry_sector} onChange={(e) => set("industry_sector", e.target.value)} /></Field>
              <Field label="Scale of Industry"><input className={inputCls} value={form.industry_scale} onChange={(e) => set("industry_scale", e.target.value)} /></Field>
              <Field label="Date of Submission"><input className={inputCls} value={form.submission_date} onChange={(e) => set("submission_date", e.target.value)} /></Field>
              <Field label="Foreign Investment Amount"><input className={inputCls} value={form.exec_fdi_amount} onChange={(e) => set("exec_fdi_amount", e.target.value)} /></Field>
              <Field label="Overview" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.exec_overview} onChange={(e) => set("exec_overview", e.target.value)} /></Field>
              <Field label="Objectives & Scope" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.exec_objectives} onChange={(e) => set("exec_objectives", e.target.value)} /></Field>
              <Field label="Project Cost & Financing Summary" className="sm:col-span-2"><input className={inputCls} value={form.exec_cost_summary} onChange={(e) => set("exec_cost_summary", e.target.value)} /></Field>
              <Field label="Employment Summary"><input className={inputCls} value={form.exec_employment} onChange={(e) => set("exec_employment", e.target.value)} /></Field>
              <Field label="Economic & Social Benefits"><input className={inputCls} value={form.exec_benefits} onChange={(e) => set("exec_benefits", e.target.value)} /></Field>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Foreign Investor Name" className="sm:col-span-2"><input className={inputCls} value={form.fi_name} onChange={(e) => set("fi_name", e.target.value)} /></Field>
              <Field label="Nationality / Country"><input className={inputCls} value={form.fi_country} onChange={(e) => set("fi_country", e.target.value)} /></Field>
              <Field label="Reg. / Passport No."><input className={inputCls} value={form.fi_reg_no} onChange={(e) => set("fi_reg_no", e.target.value)} /></Field>
              <Field label="Registered Address" className="sm:col-span-2"><input className={inputCls} value={form.fi_address} onChange={(e) => set("fi_address", e.target.value)} /></Field>
              <Field label="Contact Email & Phone"><input className={inputCls} value={form.fi_contact} onChange={(e) => set("fi_contact", e.target.value)} /></Field>
              <Field label="Proposed Shareholding (%)"><input className={inputCls} value={form.fi_share_pct} onChange={(e) => set("fi_share_pct", e.target.value)} /></Field>
              <Field label="Major Business Activities" className="sm:col-span-2"><input className={inputCls} value={form.fi_activities} onChange={(e) => set("fi_activities", e.target.value)} /></Field>
              <Field label="Local Partner Name (if JV)"><input className={inputCls} value={form.lp_name} onChange={(e) => set("lp_name", e.target.value)} /></Field>
              <Field label="Citizenship / Reg. No."><input className={inputCls} value={form.lp_reg_no} onChange={(e) => set("lp_reg_no", e.target.value)} /></Field>
              <Field label="Local Partner Address"><input className={inputCls} value={form.lp_address} onChange={(e) => set("lp_address", e.target.value)} /></Field>
              <Field label="Local Shareholding (%)"><input className={inputCls} value={form.lp_share_pct} onChange={(e) => set("lp_share_pct", e.target.value)} /></Field>
              <Field label="Investor Capability" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.investor_capability} onChange={(e) => set("investor_capability", e.target.value)} /></Field>
              <Field label="Track Record" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.investor_track_record} onChange={(e) => set("investor_track_record", e.target.value)} /></Field>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Products / Services" className="sm:col-span-2"><input className={inputCls} value={form.desc_products} onChange={(e) => set("desc_products", e.target.value)} /></Field>
                <Field label="Project Capacity"><input className={inputCls} value={form.desc_capacity} onChange={(e) => set("desc_capacity", e.target.value)} /></Field>
                <Field label="Technology & Innovation"><input className={inputCls} value={form.desc_technology} onChange={(e) => set("desc_technology", e.target.value)} /></Field>
                <Field label="Location & Infrastructure" className="sm:col-span-2"><input className={inputCls} value={form.desc_location} onChange={(e) => set("desc_location", e.target.value)} /></Field>
                <Field label="Target Market"><input className={inputCls} value={form.mkt_target} onChange={(e) => set("mkt_target", e.target.value)} /></Field>
                <Field label="Demand & Supply Analysis"><input className={inputCls} value={form.mkt_demand} onChange={(e) => set("mkt_demand", e.target.value)} /></Field>
                <Field label="Marketing Plan"><input className={inputCls} value={form.mkt_plan} onChange={(e) => set("mkt_plan", e.target.value)} /></Field>
                <Field label="Competitive Advantage"><input className={inputCls} value={form.mkt_advantage} onChange={(e) => set("mkt_advantage", e.target.value)} /></Field>
                <Field label="Production / Service Process" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.tech_process} onChange={(e) => set("tech_process", e.target.value)} /></Field>
                <Field label="Land, Building & Civil Works" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.tech_land_building} onChange={(e) => set("tech_land_building", e.target.value)} /></Field>
                <Field label="Raw Materials"><input className={inputCls} value={form.tech_raw_materials} onChange={(e) => set("tech_raw_materials", e.target.value)} /></Field>
                <Field label="Utilities"><input className={inputCls} value={form.tech_utilities} onChange={(e) => set("tech_utilities", e.target.value)} /></Field>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold">Machinery, Equipment & Tools</span>
                  <Btn size="sm" variant="soft" icon="plus" onClick={() => set("machinery", [...form.machinery, { desc: "", src: "", qty: "", cost: "" }])}>Add Row</Btn>
                </div>
                {form.machinery.map((m, i) => (
                  <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_0.7fr_1fr_auto]">
                    <input className={inputCls} placeholder="Description" value={m.desc} onChange={(e) => updateMachinery(i, "desc", e.target.value)} />
                    <input className={inputCls} placeholder="Source" value={m.src} onChange={(e) => updateMachinery(i, "src", e.target.value)} />
                    <input className={inputCls} placeholder="Qty" value={m.qty} onChange={(e) => updateMachinery(i, "qty", e.target.value)} />
                    <input className={inputCls} placeholder="Cost (NPR)" value={m.cost} onChange={(e) => updateMachinery(i, "cost", e.target.value)} />
                    {form.machinery.length > 1 && (
                      <button type="button" onClick={() => set("machinery", form.machinery.filter((_, j) => j !== i))} className="rounded-lg border border-[var(--line)] px-2 text-[var(--crimson-fg)]">
                        <Icon n="close" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <Field label="Total Machinery Cost (NPR)"><input className={inputCls} value={form.m_total_cost} onChange={(e) => set("m_total_cost", e.target.value)} /></Field>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <Field label="Management Structure"><textarea className={inputCls} rows={2} value={form.org_structure} onChange={(e) => set("org_structure", e.target.value)} /></Field>
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-[12px]">
                  <thead className="bg-[var(--panel)]">
                    <tr>
                      <th className="p-2 text-left">Category</th>
                      <th className="p-2 text-center">Nepali</th>
                      <th className="p-2 text-center">Foreign</th>
                      <th className="p-2 text-center">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {([
                      ["Managerial / Executive", "hr_mgr_np", "hr_mgr_fn", form.hr_mgr_tot],
                      ["Technical / Skilled", "hr_tech_np", "hr_tech_fn", form.hr_tech_tot],
                      ["Administrative / Support", "hr_adm_np", "hr_adm_fn", form.hr_adm_tot],
                      ["Unskilled / General", "hr_uns_np", "hr_uns_fn", form.hr_uns_tot],
                    ] as const).map(([lbl, npK, fnK, tot]) => (
                      <tr key={lbl} className="border-t border-[var(--line)]">
                        <td className="p-2 font-medium">{lbl}</td>
                        <td className="p-1.5"><input className={cn(inputCls, "text-center")} value={form[npK]} onChange={(e) => updateHr(npK, e.target.value)} /></td>
                        <td className="p-1.5"><input className={cn(inputCls, "text-center")} value={form[fnK]} onChange={(e) => updateHr(fnK, e.target.value)} /></td>
                        <td className="p-2 text-center font-bold">{tot}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-[var(--line)] bg-[#EFF6FF] font-bold text-[#1E3A8A]">
                      <td className="p-2">Total Employment</td>
                      <td className="p-2 text-center">{form.hr_tot_np}</td>
                      <td className="p-2 text-center">{form.hr_tot_fn}</td>
                      <td className="p-2 text-center">{form.hr_tot_all}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <Field label="Skill & Knowledge Transfer"><textarea className={inputCls} rows={2} value={form.hr_training} onChange={(e) => set("hr_training", e.target.value)} /></Field>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-[12px] font-bold">Total Project Cost Breakdown (NPR / USD / %)</p>
                {([
                  ["Land & Lease Deposit", "c_land_npr", "c_land_usd", "c_land_pct"],
                  ["Building & Civil Works", "c_bldg_npr", "c_bldg_usd", "c_bldg_pct"],
                  ["Machinery & Plant", "c_mach_npr", "c_mach_usd", "c_mach_pct"],
                  ["Furniture & Vehicles", "c_furn_npr", "c_furn_usd", "c_furn_pct"],
                  ["Pre-operating & Reg.", "c_pre_npr", "c_pre_usd", "c_pre_pct"],
                  ["Subtotal Fixed (A)", "c_fix_npr", "c_fix_usd", "c_fix_pct"],
                  ["Working Capital (B)", "c_wc_npr", "c_wc_usd", "c_wc_pct"],
                ] as const).map(([lbl, nK, uK, pK]) => (
                  <div key={lbl} className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_0.7fr] items-center">
                    <span className="text-[11.5px] font-medium">{lbl}</span>
                    <input className={inputCls} placeholder="NPR" value={form[nK]} onChange={(e) => set(nK, e.target.value)} />
                    <input className={inputCls} placeholder="USD" value={form[uK]} onChange={(e) => set(uK, e.target.value)} />
                    <input className={inputCls} placeholder="%" value={form[pK]} onChange={(e) => set(pK, e.target.value)} />
                  </div>
                ))}
                <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_0.7fr] items-center">
                  <span className="text-[11.5px] font-bold">Total Project Cost (A+B)</span>
                  <input className={inputCls} placeholder="NPR" value={form.c_tot_npr} onChange={(e) => set("c_tot_npr", e.target.value)} />
                  <input className={inputCls} placeholder="USD" value={form.c_tot_usd} onChange={(e) => set("c_tot_usd", e.target.value)} />
                  <span className="text-center text-[11.5px] font-bold">100%</span>
                </div>
              </div>
              <div className="space-y-2 border-t border-[var(--line)] pt-3">
                <p className="text-[12px] font-bold">Means of Financing</p>
                {([
                  ["Foreign Investor Equity", "fin_fe_npr", "fin_fe_usd", "fin_fe_pct"],
                  ["Local Investor Equity", "fin_le_npr", "fin_le_usd", "fin_le_pct"],
                  ["Term / WC Loan", "fin_ln_npr", "fin_ln_usd", "fin_ln_pct"],
                ] as const).map(([lbl, nK, uK, pK]) => (
                  <div key={lbl} className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_0.7fr] items-center">
                    <span className="text-[11.5px] font-medium">{lbl}</span>
                    <input className={inputCls} placeholder="NPR" value={form[nK]} onChange={(e) => set(nK, e.target.value)} />
                    <input className={inputCls} placeholder="USD" value={form[uK]} onChange={(e) => set(uK, e.target.value)} />
                    <input className={inputCls} placeholder="%" value={form[pK]} onChange={(e) => set(pK, e.target.value)} />
                  </div>
                ))}
                <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_0.7fr] items-center">
                  <span className="text-[11.5px] font-bold">Total Financing</span>
                  <input className={inputCls} placeholder="NPR" value={form.fin_tot_npr} onChange={(e) => set("fin_tot_npr", e.target.value)} />
                  <input className={inputCls} placeholder="USD" value={form.fin_tot_usd} onChange={(e) => set("fin_tot_usd", e.target.value)} />
                  <span className="text-center text-[11.5px] font-bold">100%</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 pt-2">
                  <Field label="Remittance Phase 1"><input className={inputCls} value={form.remit_phase1} onChange={(e) => set("remit_phase1", e.target.value)} /></Field>
                  <Field label="Remittance Phase 2"><input className={inputCls} value={form.remit_phase2} onChange={(e) => set("remit_phase2", e.target.value)} /></Field>
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full min-w-[560px] text-[11px]">
                  <thead className="bg-[var(--panel)]">
                    <tr>
                      <th className="p-2 text-left">P&amp;L Line</th>
                      {["Y1", "Y2", "Y3", "Y4", "Y5"].map((y) => <th key={y} className="p-2 text-center">{y}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {([
                      ["Revenue", "rev"],
                      ["COGS", "cogs"],
                      ["Gross Profit", "gp"],
                      ["OpEx", "opex"],
                      ["Dep & Int", "dep"],
                      ["PBT", "pbt"],
                      ["Tax", "tax"],
                      ["NPAT", "npat"],
                    ] as Array<[string, keyof FdiPnlYear]>).map(([lbl, key]) => (
                      <tr key={key} className="border-t border-[var(--line)]">
                        <td className="p-1.5 font-semibold">{lbl}</td>
                        {(["y1", "y2", "y3", "y4", "y5"] as const).map((yk) => (
                          <td key={yk} className="p-1">
                            <input className={cn(inputCls, "px-1.5 py-1 text-[11px]")} value={form[yk][key]} onChange={(e) => setPnl(yk, key, e.target.value)} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Break-Even Point (BEP)"><input className={inputCls} value={form.kpi_bep} onChange={(e) => set("kpi_bep", e.target.value)} /></Field>
                <Field label="Payback Period"><input className={inputCls} value={form.kpi_payback} onChange={(e) => set("kpi_payback", e.target.value)} /></Field>
                <Field label="IRR"><input className={inputCls} value={form.kpi_irr} onChange={(e) => set("kpi_irr", e.target.value)} /></Field>
                <Field label="ROI"><input className={inputCls} value={form.kpi_roi} onChange={(e) => set("kpi_roi", e.target.value)} /></Field>
                <Field label="NPV"><input className={inputCls} value={form.kpi_npv} onChange={(e) => set("kpi_npv", e.target.value)} /></Field>
                <Field label="Debt-Equity Ratio"><input className={inputCls} value={form.kpi_de} onChange={(e) => set("kpi_de", e.target.value)} /></Field>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-3">
              <Field label="Waste Management Plan"><textarea className={inputCls} rows={2} value={form.env_waste} onChange={(e) => set("env_waste", e.target.value)} /></Field>
              <Field label="Environmental Compliance"><textarea className={inputCls} rows={2} value={form.env_compliance} onChange={(e) => set("env_compliance", e.target.value)} /></Field>
              <Field label="CSR Initiatives"><textarea className={inputCls} rows={2} value={form.env_csr} onChange={(e) => set("env_csr", e.target.value)} /></Field>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["imp_1", "imp_2", "imp_3", "imp_4", "imp_5", "imp_6"] as const).map((k, i) => (
                  <Field key={k} label={cfg.imp_labels[i] ?? `Phase ${i + 1}`}>
                    <input className={inputCls} value={form[k]} onChange={(e) => set(k, e.target.value)} />
                  </Field>
                ))}
              </div>
              <div className="grid gap-3 border-t border-[var(--line)] pt-3 sm:grid-cols-3">
                <Field label="Signatory Name"><input className={inputCls} value={form.sig_name} onChange={(e) => set("sig_name", e.target.value)} /></Field>
                <Field label="Designation"><input className={inputCls} value={form.sig_designation} onChange={(e) => set("sig_designation", e.target.value)} /></Field>
                <Field label="Date"><input className={inputCls} value={form.sig_date} onChange={(e) => set("sig_date", e.target.value)} /></Field>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <Btn variant="outline" icon="arrow-left" onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Btn>
            <div className="flex items-center gap-2">
              <Btn variant="soft" icon="save" onClick={() => saveDraft("draft")}>Save Draft</Btn>
              {step < 7 ? (
                <Btn variant="primary" icon="arrow-right" onClick={() => setStep((s) => Math.min(7, s + 1))}>Next</Btn>
              ) : (
                <Btn variant="primary" icon="download" onClick={generateDocx} disabled={downloading}>
                  {downloading ? "Generating…" : "Generate & Download .docx"}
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
export function FdiProposalAdminPanel() {
  const { p, toast, navigate } = useApp();
  const [cfg, setCfg] = useState<FdiConfig>(() => getFdiConfig());
  const [docs, setDocs] = useState<SavedFdiDoc[]>(() => listSavedFdiDocs());

  const save = () => {
    saveFdiConfig(cfg);
    toast(p("FDI सेटिङ सुरक्षित भयो।", "FDI defaults saved."), "ok");
  };

  const removeDoc = (id: string) => {
    if (!window.confirm(p("यो रेकर्ड मेटाउने?", "Delete this FDI proposal record?"))) return;
    deleteSavedFdiDoc(id);
    setDocs(listSavedFdiDocs());
    toast(p("रेकर्ड मेटाइयो।", "Record deleted."), "ok");
  };

  return (
    <Card className="space-y-4 border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">FDI Project Proposal Nepal</h3>
          <p className="text-[11.5px] text-[var(--ks-muted)]">Visibility toggle, default declaration, implementation phases, currency note &amp; saved records.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11.5px] font-semibold text-[var(--ks-muted)]">{cfg.enabled ? "Enabled" : "Hidden"}</span>
          <button
            type="button"
            onClick={() => {
              const next = { ...cfg, enabled: !cfg.enabled };
              setCfg(next);
              saveFdiConfig(next);
              toast(next.enabled ? "FDI card enabled." : "FDI card hidden.", "ok");
            }}
            className={cn("relative h-5 w-9 rounded-full transition-colors", cfg.enabled ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")}
            aria-label="Toggle FDI Project Proposal card"
          >
            <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: cfg.enabled ? 18 : 2 }} />
          </button>
        </div>
      </div>

      <Field label="Default Declaration Text (Section 11)">
        <textarea className={inputCls} rows={3} value={cfg.declaration_text} onChange={(e) => setCfg({ ...cfg, declaration_text: e.target.value })} />
      </Field>
      <Field label="Default Currency Conversion Note">
        <input className={inputCls} value={cfg.currency_note} onChange={(e) => setCfg({ ...cfg, currency_note: e.target.value })} />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cfg.imp_labels.map((lbl, i) => (
          <Field key={i} label={`Phase ${i + 1} Label`}>
            <input
              className={inputCls}
              value={lbl}
              onChange={(e) => setCfg({ ...cfg, imp_labels: cfg.imp_labels.map((x, j) => (j === i ? e.target.value : x)) })}
            />
          </Field>
        ))}
      </div>
      <div className="flex justify-end">
        <Btn size="sm" variant="primary" icon="save" onClick={save}>Save FDI Defaults</Btn>
      </div>

      {docs.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[var(--panel)] text-[10.5px] uppercase text-[var(--ks-muted)]">
              <tr>
                <th className="px-3 py-2">Company / Proposal</th>
                <th className="px-3 py-2">Sector</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className="border-t border-[var(--line)]">
                  <td className="px-3 py-2 font-semibold text-[var(--ink)]">{d.title}</td>
                  <td className="px-3 py-2 text-[var(--ks-muted)]">{d.sector}</td>
                  <td className="px-3 py-2"><Badge tone={d.status === "generated" ? "free" : "muted"}>{d.status}</Badge></td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-1.5">
                      <Btn size="sm" variant="ghost" icon="eye" onClick={() => navigate(`/app/wizard?svc=fdi-project-proposal-nepal&doc=${d.id}&mode=view`)}>View</Btn>
                      <Btn size="sm" variant="ghost" icon="pen" onClick={() => navigate(`/app/wizard?svc=fdi-project-proposal-nepal&doc=${d.id}&mode=edit`)}>Edit</Btn>
                      <Btn size="sm" variant="ghost" icon="trash" onClick={() => removeDoc(d.id)}>Delete</Btn>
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
