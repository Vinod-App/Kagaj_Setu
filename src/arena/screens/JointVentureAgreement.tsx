"use client";
/* ═══════════════════════════════════════════════════════════════
   Joint Venture Agreement — dedicated visitor-driven
   auto-generator for the official agreement filed with the
   Department of Industry, Tripureswor, Kathmandu, Nepal under
   the Foreign Investment and Technology Transfer Act, 2075
   (2019) (FITTA) and the FITTA Rules, 2077 (2021):

     • Centered JOINT VENTURE AGREEMENT title banner + the
       italic submission subtitle line
     • The execution line + both party blocks
       (1. FOREIGN INVESTOR — PARTY OF THE FIRST PART,
       2. DOMESTIC / NEPALESE PARTY — PARTY OF THE SECOND PART)
       + the Party / Parties italic line
     • RECITALS with WHEREAS 1–3
     • ARTICLE 1 through ARTICLE 7 with their x.x clauses
     • ARTICLE 2 carries the Capital Structure & Shareholding
       comparison table (Particulars | Foreign Investor |
       Nepalese Party | Total / Remarks) with the dark-blue
       header band and zebra body rows
     • IN WITNESS WHEREOF + the dual party signature blocks
       + the two numbered witness lines

   • चरण १ — execution details, Nepalese party & foreign
              investor details (Import Company selector at
              the top — auto-fills the Nepalese Party)
   • चरण २ — industry / project scope, capital structure &
              shareholding details
   • चरण ३ — governance, technology transfer, term, dispute
              resolution & witnesses
   • चरण ४ — review & generate
   • Live A4 preview (3 pages, Georgia — exactly as the .docx
     prints) with Zoom In / Zoom Out and Screen Fit (Fit to
     Screen / Fit Width) controls
   • POST /api/v1/joint-venture/generate → downloadable .docx

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { useMyCompanies, useCompanyProfile } from "@/lib/api/doc-hooks";
import { toNepaliDigits } from "@/lib/doc-engine";

/* ═══════════════════════════════════════════════════════════════
   Types — the form contract (mirrors every placeholder of the
   Joint_Venture_Agreement_DOI_FDI.docx template)
   ═══════════════════════════════════════════════════════════════ */
type ScalarKey =
  /* चरण १ — execution, Nepalese party & foreign investor details */
  | "execution_date" | "execution_place"
  | "nepali_party_name" | "nepali_reg_no" | "nepali_pan_no" | "nepali_registered_address"
  | "nepali_rep_name" | "nepali_rep_designation"
  | "foreign_investor_name" | "foreign_investor_type" | "foreign_investor_country"
  | "foreign_investor_id_no" | "foreign_investor_address"
  | "foreign_investor_rep_name" | "foreign_investor_rep_designation"
  /* चरण २ — industry / project scope, capital structure & shareholding */
  | "industry_name" | "industry_classification" | "industry_location" | "business_scope"
  | "fdi_amount_npr" | "fdi_amount_foreign_curr" | "fdi_amount_words"
  | "fdi_share_percent" | "nepali_share_percent" | "fdi_mode" | "nepali_amount_npr"
  | "fdi_source_of_funds" | "nepali_source_of_funds"
  | "fixed_capital" | "working_capital" | "total_capital"
  /* चरण ३ — governance, technology transfer, term, dispute & witnesses */
  | "board_size" | "board_representation_terms" | "tech_transfer_terms"
  | "agreement_term" | "amicable_days" | "dispute_forum"
  | "witness_1_name" | "witness_1_address" | "witness_2_name" | "witness_2_address";

type JvForm = Record<ScalarKey, string>;

/* ═══════════════════════════════════════════════════════════════
   The 4-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "पक्ष तथा कार्यान्वयन विवरण", en: "Parties & Execution", icon: "handshake" },
  { ne: "परियोजना तथा पूँजी संरचना", en: "Project & Capital", icon: "factory" },
  { ne: "संचालन, अवधि र साक्षी", en: "Governance & Witnesses", icon: "user-check" },
  { ne: "समीक्षा र डाउनलोड", en: "Review & Generate", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Georgia first, like the .docx) ─────── */
const PREVIEW_FONT = "Georgia, 'Times New Roman', 'Nimbus Roman', serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── the template's palette (mirrors the .docx) ─────────────── */
const INK = "#0F172A";
const MUTED = "#475569";
const BRAND = "#1E3A8A";
const ZEBRA = "#F8FAFC";

/* ── Nepali numeral helper (UI chips only) ───────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ── today's date in the template's English long form ───────── */
const todayEn = () =>
  new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area, the three preview papers, the StepperBar and the
   review widgets all live at module scope (one stable identity
   for the whole session); the inputs read the live form binding
   through JvCtx and the preview papers read a JvView snapshot,
   so keystrokes only re-render — they never remount, and the
   caret never jumps or vanishes. */
const JvCtx = createContext<{
  data: JvForm;
  set: (patch: Partial<JvForm>) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(JvCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`jv-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<JvForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (scope, terms, source of funds…) ── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(JvCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`jv-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<JvForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => (v ?? "").toString().trim() || "………";

interface JvView { v: JvForm; }

/* ── centered title banner (per template) ────────────────────── */
function PrevTitle() {
  return (
    <>
      <p className="text-center font-bold" style={{ fontFamily: PREVIEW_FONT, fontSize: 17, color: INK, lineHeight: 1.35 }}>
        JOINT VENTURE AGREEMENT
      </p>
      <p className="mt-1 text-center italic" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: MUTED, lineHeight: 1.4 }}>
        (Submitted to the Department of Industry, Tripureswor, Kathmandu, Nepal under the Foreign
        Investment and Technology Transfer Act, 2075 (2019))
      </p>
    </>
  );
}

/* ── article / recitals heading (blue + rule, per template) ── */
function PrevArticleHead({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mt-3 font-bold"
      style={{ fontFamily: PREVIEW_FONT, fontSize: 11.5, color: BRAND, borderBottom: "1px solid #1E3A8A", paddingBottom: 2, lineHeight: 1.35 }}
    >
      {children}
    </p>
  );
}

/* ── justified body clause (per template) ────────────────────── */
const PrevClause = ({ children, indent = false, bold = false, italic = false, mt = true }: {
  children: React.ReactNode; indent?: boolean; bold?: boolean; italic?: boolean; mt?: boolean;
}) => (
  <p
    className={cn("text-justify", mt && "mt-2", indent && "ml-[21px]")}
    style={{ fontFamily: PREVIEW_FONT, fontSize: 10, color: INK, lineHeight: 1.55, fontWeight: bold ? 700 : 400, fontStyle: italic ? "italic" : "normal" }}
  >
    {children}
  </p>
);

/* ── party heading (blue bold, per template) ─────────────────── */
const PrevPartyHead = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-1 font-bold" style={{ fontFamily: PREVIEW_FONT, fontSize: 10.5, color: BRAND, lineHeight: 1.4 }}>
    {children}
  </p>
);

/* ═══ preview page १ — title, parties & recitals ═══ */
function PartiesPaper({ v }: { v: JvView }) {
  const d = v.v;
  return (
    <div>
      <PrevTitle />
      <PrevClause mt={false}>
        {`This Joint Venture Agreement (hereinafter referred to as the "Agreement") is made and executed on this ${orDots(d.execution_date)} at ${orDots(d.execution_place)}, Nepal, by and between:`}
      </PrevClause>
      <PrevPartyHead>1. FOREIGN INVESTOR (PARTY OF THE FIRST PART):</PrevPartyHead>
      <PrevClause indent>
        {`${orDots(d.foreign_investor_name)}, a ${orDots(d.foreign_investor_type)} established/incorporated under the laws of ${orDots(d.foreign_investor_country)}, holding Passport / Registration No. ${orDots(d.foreign_investor_id_no)}, having its registered/principal address at ${orDots(d.foreign_investor_address)}, represented herein by its duly authorized representative ${orDots(d.foreign_investor_rep_name)} (${orDots(d.foreign_investor_rep_designation)}) (hereinafter referred to as the "Foreign Investor");`}
      </PrevClause>
      <PrevPartyHead>2. DOMESTIC / NEPALESE PARTY OR JOINT VENTURE COMPANY (PARTY OF THE SECOND PART):</PrevPartyHead>
      <PrevClause indent>
        {`${orDots(d.nepali_party_name)}, registered with the Office of the Company Registrar, Tripureswor, Kathmandu, Nepal under Registration No. ${orDots(d.nepali_reg_no)} and holding Permanent Account Number (PAN) ${orDots(d.nepali_pan_no)}, having its registered office at ${orDots(d.nepali_registered_address)}, represented herein by its duly authorized signatory ${orDots(d.nepali_rep_name)} (${orDots(d.nepali_rep_designation)}) (hereinafter referred to as the "Nepalese Party" or "Joint Venture Enterprise", as applicable).`}
      </PrevClause>
      <PrevClause italic>
        The Foreign Investor and the Nepalese Party are hereinafter individually referred to as a &quot;Party&quot; and collectively as the &quot;Parties&quot;.
      </PrevClause>
      <PrevArticleHead>RECITALS</PrevArticleHead>
      <PrevClause indent>
        {`WHEREAS, the Nepalese Party is lawfully established and operating in Nepal and desires to establish, expand, or operate an industry/enterprise named "${orDots(d.industry_name)}" classified as ${orDots(d.industry_classification)} located at ${orDots(d.industry_location)} (hereinafter referred to as the "Project" or "Enterprise");`}
      </PrevClause>
      <PrevClause indent>
        {`WHEREAS, the Foreign Investor desires to make a foreign investment in Nepal in the Project/Enterprise in the amount of NPR ${orDots(d.fdi_amount_npr)} (${orDots(d.fdi_amount_foreign_curr)}, in words: ${orDots(d.fdi_amount_words)}), representing ${orDots(d.fdi_share_percent)} of the equity/investment through ${orDots(d.fdi_mode)}, in strict compliance with the Foreign Investment and Technology Transfer Act, 2075 (2019) ("FITTA"), the Foreign Investment and Technology Transfer Rules, 2077 (2021) ("FITTA Rules"), and the Industrial Enterprises Act, 2076 (2020);`}
      </PrevClause>
      <PrevClause indent>
        WHEREAS, the Parties wish to record their mutual rights, obligations, capital structure, governance, profit distribution, dispute resolution, and regulatory compliance commitments in this Agreement for submission to the Department of Industry (&quot;DOI&quot;), Tripureswor, Kathmandu, Nepal.
      </PrevClause>
    </div>
  );
}

/* ═══ preview page २ — Articles १–४ with the capital table ═══ */
function ArticlesPaper({ v }: { v: JvView }) {
  const d = v.v;
  const cellCls = "border border-[#94A3B8] px-1.5 py-[3px] align-top";
  const rows: [string, string, string, string][] = [
    ["Equity / Investment Share (%)", orDots(d.fdi_share_percent), orDots(d.nepali_share_percent), "100%"],
    ["Investment Amount (NPR)", `NPR ${orDots(d.fdi_amount_npr)}`, `NPR ${orDots(d.nepali_amount_npr)}`, `NPR ${orDots(d.total_capital)}`],
    ["Foreign Currency Equivalent", orDots(d.fdi_amount_foreign_curr), "N/A (Domestic)", orDots(d.fdi_mode)],
    ["Source of Funds", orDots(d.fdi_source_of_funds), orDots(d.nepali_source_of_funds), "Verified / Lawful"],
  ];
  return (
    <div>
      <PrevArticleHead>ARTICLE 1: PURPOSE AND SCOPE OF THE JOINT VENTURE</PrevArticleHead>
      <PrevClause>
        {`1.1 The primary purpose of this Joint Venture is to establish, develop, and operate "${orDots(d.industry_name)}" at ${orDots(d.industry_location)} for carrying out ${orDots(d.business_scope)}, subject to approval from the Department of Industry, Tripureswor, and compliance with all applicable laws of Nepal.`}
      </PrevClause>
      <PrevClause>
        1.2 Neither Party shall engage in any activity prohibited under the negative list of FITTA or contrary to the Memorandum of Association (MOA), Articles of Association (AOA), or approval conditions issued by the DOI.
      </PrevClause>

      <PrevArticleHead>ARTICLE 2: CAPITAL STRUCTURE, FOREIGN INVESTMENT &amp; SHAREHOLDING</PrevArticleHead>
      <table className="mt-2 w-full border-collapse" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: INK }}>
        <tbody>
          <tr>
            {["Particulars", "Foreign Investor", "Nepalese Party", "Total / Remarks"].map((h) => (
              <th key={h} className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold text-white" style={{ background: BRAND }}>
                {h}
              </th>
            ))}
          </tr>
          {rows.map((r, i) => (
            <tr key={r[0]}>
              {r.map((c, ci) => (
                <td
                  key={ci}
                  className={cellCls}
                  style={{ background: i % 2 === 0 ? ZEBRA : "#FFFFFF", fontWeight: ci === 0 ? 700 : 400 }}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <PrevClause>
        {`2.2 Project Capital Breakdown: Fixed Capital shall be NPR ${orDots(d.fixed_capital)}, Working Capital shall be NPR ${orDots(d.working_capital)}, making Total Capital NPR ${orDots(d.total_capital)}.`}
      </PrevClause>
      <PrevClause>
        2.3 All foreign investment funds shall be remitted into Nepal through an authorized commercial bank in Nepal in accordance with FITTA, FITTA Rules, and directives of Nepal Rastra Bank (NRB), and shares shall be allotted only after actual inflow of funds and recording with the Office of the Company Registrar and NRB.
      </PrevClause>

      <PrevArticleHead>ARTICLE 3: GOVERNANCE, BOARD OF DIRECTORS &amp; MANAGEMENT</PrevArticleHead>
      <PrevClause>
        {`3.1 The Board of Directors of the Enterprise shall consist of ${orDots(d.board_size)} directors, with representation proportional to shareholding/mutual agreement (${orDots(d.board_representation_terms)}), in compliance with the Companies Act, 2063 (2006) and FITTA.`}
      </PrevClause>
      <PrevClause>
        3.2 Day-to-day operations shall be managed in accordance with the Articles of Association and resolutions of the Board of Directors and General Meetings.
      </PrevClause>

      <PrevArticleHead>ARTICLE 4: OBLIGATIONS OF THE PARTIES &amp; TECHNOLOGY TRANSFER</PrevArticleHead>
      <PrevClause>
        {`4.1 Foreign Investor Obligations: The Foreign Investor shall bring in the approved foreign investment in a timely manner, provide lawful capital from a legitimate source free from money laundering or illegal origins, and support ${orDots(d.tech_transfer_terms)}.`}
      </PrevClause>
      <PrevClause>
        4.2 Nepalese Party Obligations: The Nepalese Party shall facilitate local approvals, land/site readiness, statutory filings, and corporate compliance in Nepal.
      </PrevClause>
    </div>
  );
}

/* ═══ preview page ३ — Articles ५–७, signatures & witnesses ═══ */
function ClosingPaper({ v }: { v: JvView }) {
  const d = v.v;
  const signBlock = (head: string, lines: string[]) => (
    <div className="font-bold" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: INK, lineHeight: 1.55 }}>
      <p>{head}</p>
      <p className="mt-1.5">_____________________________________</p>
      {lines.map((l, i) => (
        <p key={i} className={i === 0 ? "mt-1" : "mt-0.5"} style={{ fontWeight: 400 }}>{l}</p>
      ))}
    </div>
  );
  return (
    <div>
      <PrevArticleHead>ARTICLE 5: DIVIDENDS, REPATRIATION &amp; TAXATION</PrevArticleHead>
      <PrevClause>
        5.1 Net profits after corporate income tax, statutory reserves, and liabilities shall be distributed as dividends in proportion to each Party&apos;s paid-up shareholding.
      </PrevClause>
      <PrevClause>
        5.2 Repatriation of dividends, proceeds from sale of shares, or approved investment/royalty/technical fees by the Foreign Investor shall be governed by FITTA, FITTA Rules, Income Tax Act, 2058, and Nepal Rastra Bank foreign exchange regulations, subject to tax clearance and prior regulatory approval where required.
      </PrevClause>

      <PrevArticleHead>ARTICLE 6: TERM, TERMINATION, GOVERNING LAW &amp; DISPUTE RESOLUTION</PrevArticleHead>
      <PrevClause>
        {`6.1 Term & Termination: This Agreement shall come into force upon execution and approval by the Department of Industry and shall remain valid for ${orDots(d.agreement_term)}, unless terminated earlier by mutual written consent of the Parties and in accordance with applicable Nepalese law.`}
      </PrevClause>
      <PrevClause>
        {`6.2 Governing Law & Dispute Resolution: This Agreement shall be governed by and construed in accordance with the laws of Nepal. Any dispute arising out of or in connection with this Agreement shall first be settled amicably through mutual consultation within ${orDots(d.amicable_days)} days, failing which it shall be resolved through ${orDots(d.dispute_forum)} in accordance with the Arbitration Act, 2055 (1999) of Nepal or competent courts of Nepal.`}
      </PrevClause>

      <PrevArticleHead>ARTICLE 7: MISCELLANEOUS &amp; COUNTERPARTS</PrevArticleHead>
      <PrevClause>
        7.1 Any amendment to this Agreement shall be in writing signed by both Parties and, where required under FITTA, approved by the Department of Industry.
      </PrevClause>
      <PrevClause>
        7.2 This Agreement is executed in English (with Nepalese translation attached where required for official filing with the Department of Industry) in duplicate originals, each having equal legal effect.
      </PrevClause>

      <PrevClause bold>
        {`IN WITNESS WHEREOF, the Parties hereto have caused this Joint Venture Agreement to be executed by their duly authorized representatives on ${orDots(d.execution_date)} at ${orDots(d.execution_place)}, Nepal.`}
      </PrevClause>

      {/* the dual party signature blocks */}
      <div className="mt-4 grid grid-cols-2 gap-6">
        {signBlock("FOR AND ON BEHALF OF THE FOREIGN INVESTOR:", [
          `Name: ${orDots(d.foreign_investor_rep_name)}`,
          `Designation: ${orDots(d.foreign_investor_rep_designation)}`,
          `Entity: ${orDots(d.foreign_investor_name)}`,
          `Date: ${orDots(d.execution_date)}`,
        ])}
        {signBlock("FOR AND ON BEHALF OF THE NEPALESE PARTY:", [
          `Name: ${orDots(d.nepali_rep_name)}`,
          `Designation: ${orDots(d.nepali_rep_designation)}`,
          `Entity: ${orDots(d.nepali_party_name)}`,
          `Date: ${orDots(d.execution_date)}`,
        ])}
      </div>

      {/* the witness lines */}
      <p className="mt-4 font-bold" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: INK }}>WITNESSES:</p>
      <p className="mt-1" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: INK, lineHeight: 1.5 }}>
        {`1. Name: ${orDots(d.witness_1_name)}  |  Address: ${orDots(d.witness_1_address)}  |  Signature: ___________________`}
      </p>
      <p className="mt-1" style={{ fontFamily: PREVIEW_FONT, fontSize: 9.5, color: INK, lineHeight: 1.5 }}>
        {`2. Name: ${orDots(d.witness_2_name)}  |  Address: ${orDots(d.witness_2_address)}  |  Signature: ___________________`}
      </p>
    </div>
  );
}

/* ── one A4 preview paper (fixed width — the zoom anchor) ────── */
function Paper({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="w-full">
      <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{label}</p>
      <div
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
   Component — the 4-step wizard
   ═══════════════════════════════════════════════════════════════ */
export default function JointVentureAgreement({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate , openServicePaywall} = useApp();

  const [data, setData] = useState<JvForm>(() => ({
    /* चरण १ — execution, Nepalese party & foreign investor details */
    execution_date: todayEn(),
    execution_place: "Kathmandu",
    nepali_party_name: "",
    nepali_reg_no: "",
    nepali_pan_no: "",
    nepali_registered_address: "",
    nepali_rep_name: "",
    nepali_rep_designation: "Chairperson",
    foreign_investor_name: "",
    foreign_investor_type: "company / corporate entity",
    foreign_investor_country: "",
    foreign_investor_id_no: "",
    foreign_investor_address: "",
    foreign_investor_rep_name: "",
    foreign_investor_rep_designation: "Director",
    /* चरण २ — industry / project scope, capital structure & shareholding */
    industry_name: "",
    industry_classification: "",
    industry_location: "",
    business_scope: "",
    fdi_amount_npr: "",
    fdi_amount_foreign_curr: "",
    fdi_amount_words: "",
    fdi_share_percent: "",
    nepali_share_percent: "",
    fdi_mode: "Share Subscription / Share Purchase",
    nepali_amount_npr: "",
    fdi_source_of_funds: "",
    nepali_source_of_funds: "",
    fixed_capital: "",
    working_capital: "",
    total_capital: "",
    /* चरण ३ — governance, technology transfer, term, dispute & witnesses */
    board_size: "",
    board_representation_terms: "",
    tech_transfer_terms: "",
    agreement_term: "",
    amicable_days: "thirty (30)",
    dispute_forum: "",
    witness_1_name: "",
    witness_1_address: "",
    witness_2_name: "",
    witness_2_address: "",
  }));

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

  const set = (patch: Partial<JvForm>) => setData((d) => ({ ...d, ...patch }));

  /* ── Import Company: fill the Nepalese Party block straight
       from the system records — the execution, foreign investor,
       capital, governance and witness fields stay untouched and
       everything remains editable afterwards ──────────────────── */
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
      nepali_party_name: (c.name_ne || c.name_en) || d.nepali_party_name,
      nepali_reg_no: c.registration_no || d.nepali_reg_no,
      nepali_pan_no: c.pan_vat_no || d.nepali_pan_no,
      nepali_registered_address: composedAddress || d.nepali_registered_address,
      /* the authorized signatory defaults from the first director —
         never clobbering something the visitor already typed */
      nepali_rep_name: d.nepali_rep_name || dirs[0]?.full_name || "",
      nepali_rep_designation: d.nepali_rep_designation || dirs[0]?.position || "Chairperson",
    }));
    toast(p("नेपाली पक्षको विवरण आयात भयो — अब मिलाउनुहोस्", "Nepalese party imported — review & edit anything"), "ok");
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
    /* चरण १ — Nepalese party & foreign investor */
    if (!data.nepali_party_name.trim()) list.push({ key: "nepali_party_name", msg: p("नेपाली पक्ष / कम्पनीको नाम आवश्यक छ", "Nepalese party / company name is required") });
    if (!data.nepali_reg_no.trim()) list.push({ key: "nepali_reg_no", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Company registration no. is required") });
    if (!data.nepali_registered_address.trim()) list.push({ key: "nepali_registered_address", msg: p("नेपाली पक्षको ठेगाना आवश्यक छ", "Nepalese party registered address is required") });
    if (!data.nepali_rep_name.trim()) list.push({ key: "nepali_rep_name", msg: p("अधिकृत हस्ताक्षरकर्ताको नाम आवश्यक छ", "Authorized signatory name is required") });
    if (!data.foreign_investor_name.trim()) list.push({ key: "foreign_investor_name", msg: p("विदेशी लगानीकर्ताको नाम आवश्यक छ", "Foreign investor name is required") });
    if (!data.foreign_investor_rep_name.trim()) list.push({ key: "foreign_investor_rep_name", msg: p("विदेशी प्रतिनिधिको नाम आवश्यक छ", "Foreign investor representative name is required") });
    /* चरण २ — industry / project */
    if (!data.industry_name.trim()) list.push({ key: "industry_name", msg: p("उद्योग / परियोजनाको नाम आवश्यक छ", "Industry / project name is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key === "nepali_party_name" || key === "nepali_reg_no" || key === "nepali_pan_no"
      || key === "nepali_registered_address" || key === "nepali_rep_name" || key === "nepali_rep_designation"
      || key.startsWith("foreign_investor") || key === "execution_date" || key === "execution_place") return 1;
    if (key === "industry_name" || key === "industry_classification" || key === "industry_location"
      || key === "business_scope" || key.startsWith("fdi_") || key === "nepali_share_percent"
      || key === "nepali_amount_npr" || key === "nepali_source_of_funds"
      || key === "fixed_capital" || key === "working_capital" || key === "total_capital") return 2;
    return 3;
  };
  /* the issue keys each step's "Next" validates */
  const stepOwns = (key: string, n: number) => stepForKey(key) === n;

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
    document.getElementById(`jv-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* "Next" validates only the current step's required fields */
  const next = () => {
    const hit = stepIssues.find((i) => stepOwns(i.key, step));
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
      const res = await fetch(apiUrl("/joint-venture/generate"), {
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
          openServicePaywall({ slug: "joint-venture", amount: j402.error.details.amount_npr ?? 0, title: "Joint Venture Agreement", titleNe: "संयुक्त लगानी सम्झौता" });
          return;
        }
        /* non-payment 402 (quota / subscribe) — the generic error
           handler below shows the server's message */
      }
      if (!res.ok) {
        let msg = p("सम्झौता बनाउन सकिएन — पुनः प्रयास गर्नुहोस्", "Could not generate the agreement — please try again");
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
      const name = m ? decodeURIComponent(m[1]) : "Joint_Venture_Agreement.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("संयुक्त लगानी सम्झौता तयार भयो — डाउनलोड सुरु भयो", "Joint venture agreement ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: JvView = { v: { ...data } };
  const paperCount = 3;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the sections this agreement prints (step १ overview) */
  const packDocs: [string, string][] = [
    [p("शीर्षक ब्यानर र दुवै पक्ष", "Title banner & both parties"), p("JOINT VENTURE AGREEMENT शीर्षक, कार्यान्वयन मिति, विदेशी लगानीकर्ता र नेपाली पक्षका विवरण", "The title banner, execution line and both party blocks")],
    [p("RECITALS (WHEREAS १–३)", "Recitals (WHEREAS 1–3)"), p("परियोजना, लगानी र FITTA २०७५ / नियमावली २०७७ अनुपालननका आधारभूत वाक्यहरु", "The project, investment and FITTA / Rules compliance recitals")],
    [p("ARTICLE १–७", "Articles 1–7"), p("उद्देश्य, पूँजी संरचना तालिका, संचालन, दायित्व, लाभांश, अवधि र विविध धाराहरु", "Purpose, the capital structure table, governance, obligations, dividends, term & miscellaneous")],
    [p("हस्ताक्षर र साक्षी", "Signatures & witnesses"), p("दुवै पक्षका हस्ताक्षर खण्ड (नाम, पद, संस्था, मिति) र साक्षी पंक्ति १–२", "Dual party signature blocks (name, designation, entity, date) + witness lines 1–2")],
  ];

  /* the three preview pages — the agreement split across A4 sheets */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    { label: p("शीर्षक, पक्ष र RECITALS", "Title, parties & recitals"), el: <PartiesPaper v={view} /> },
    { label: p("ARTICLE १–४ (पूँजी तालिका)", "Articles 1–4 (capital table)"), el: <ArticlesPaper v={view} /> },
    { label: p("ARTICLE ५–७, हस्ताक्षर र साक्षी", "Articles 5–7, signatures & witnesses"), el: <ClosingPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <JvCtx.Provider value={{ data, set, issueFor }}>
      <style>{`
@keyframes jvStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.jv-step-anim{animation:jvStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.jv-step-anim{animation:none}}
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
              {p("स्वतः कागजात बनाउने", "Auto-generate your document")}
            </p>
          </div>
          <h1 className="mt-1 font-display text-[clamp(1.35rem,3vw,1.85rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {p("संयुक्त लगानी सम्झौता", "Joint Venture Agreement")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("उद्योग विभाग, त्रिपुरेश्वर", "Department of Industry")}</Badge>
            <Badge tone="brand">{p("FITTA, २०७५ · नियमावली, २०७७", "FITTA, 2075 · Rules, 2077")}</Badge>
            <Badge tone="muted">English · Georgia</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("१० मिनेट", "10 min")}</span>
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
          <div key={step} className="jv-step-anim space-y-4">

            {/* ═══ चरण १ — कार्यान्वयन, नेपाली पक्ष तथा विदेशी लगानीकर्ता ═══ */}
            {step === 1 && (
              <>
                <Section icon="layers" title={p("यो सम्झौतामा के-के हुन्छ?", "What's inside this agreement?")}
                  sub={p("उद्योग विभाग, त्रिपुरेश्वरमा FITTA २०७५ र नियमावली २०७७ बमोजिम पेश गर्ने पूर्ण अंग्रेजी संयुक्त लगानी सम्झौता ।", "The complete English Joint Venture Agreement for filing with the Department of Industry under FITTA, 2075 and the FITTA Rules, 2077.")}>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {packDocs.map(([doc, note], i) => (
                      <div key={doc} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg grad-fill text-[11px] font-bold text-white">{devDigit(i + 1)}</span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold leading-snug text-[var(--ink)]">{doc}</p>
                          <p className="text-[10px] text-[var(--ks-muted)]">{note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>

                {/* Import Company — auto-fill the Nepalese Party from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("तपाईंको खातामा भएको कम्पनीबाट नेपाली पक्षका विवरण स्वतः भरिन्छ — कार्यान्वयन, विदेशी लगानीकर्ता, पूँजी र साक्षीका विवरण भने आफैं भर्नुहोस्; सबै विवरण पछि जथाभावी मिलाउन मिल्छ ।", "Auto-fills the Nepalese Party block from your saved records — the execution, investor, capital and witness fields stay yours to fill. Everything stays editable.")}>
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
                        {p("आयातले नेपाली पक्षका विवरण फेरबदल गर्छ; अधिकृत हस्ताक्षरकर्ताको नाम भने खाली भएमा मात्र भर्छ ।",
                          "Import overwrites the Nepalese Party fields; the authorized signatory only fills when empty.")}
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

                <Section icon="pen" title={p("कार्यान्वयन विवरण", "Execution Details")}
                  sub={p("सम्झौता कार्यान्वयन हुने मिति र स्थान — शीर्षक पछाडिको भूमिका र हस्ताक्षर खण्डमा छापिन्छ ।", "When & where the agreement is executed — prints in the opening line and the signature blocks.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कार्यान्वयन मिति (Execution Date)", "Execution date")}
                      hint={p("अंग्रेजीमा भर्नुहोस् ।", "Enter in English (e.g. November 23, 2026).")}>
                      <Txt k="execution_date" ph="November 23, 2026" />
                    </Field>
                    <Field label={p("कार्यान्वयन स्थान (Execution Place)", "Execution place")}>
                      <Txt k="execution_place" ph="Kathmandu" />
                    </Field>
                  </div>
                </Section>

                <Section icon="building" title={p("नेपाली पक्ष / कम्पनी विवरण", "Nepalese Party / Company Details")}
                  sub={p("सम्झौताको दोस्रो पक्ष (PARTY OF THE SECOND PART) — दर्ता नं., PAN र ठेगाना सहित ।", "The second party of the agreement — registration no., PAN and registered address.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("नेपाली पक्ष / कम्पनीको नाम", "Nepalese party / company name")} required>
                      <Txt k="nepali_party_name" ph="Himalaya Nepal Industries Pvt. Ltd." />
                    </Field>
                    <Field label={p("कम्पनी दर्ता नं.", "Company registration no.")} required>
                      <Txt k="nepali_reg_no" ph="255555/079/080" />
                    </Field>
                    <Field label={p("PAN नं.", "PAN no.")}>
                      <Txt k="nepali_pan_no" ph="602987654" />
                    </Field>
                    <Field label={p("नेपालमा रहेको दर्ता ठेगाना", "Registered address in Nepal")} required>
                      <Txt k="nepali_registered_address" ph="Kageshwari-9, Jorku, Kathmandu" />
                    </Field>
                    <Field label={p("अधिकृत हस्ताक्षरकर्ताको नाम", "Authorized signatory name")} required>
                      <Txt k="nepali_rep_name" ph="Ram Bahadur Shrestha" />
                    </Field>
                    <Field label={p("अधिकृत हस्ताक्षरकर्ताको पद", "Authorized signatory designation")}>
                      <Txt k="nepali_rep_designation" ph="Chairperson / Managing Director" />
                    </Field>
                  </div>
                </Section>

                <Section icon="globe" title={p("विदेशी लगानीकर्ता विवरण", "Foreign Investor Details")}
                  sub={p("सम्झौताको पहिलो पक्ष (PARTY OF THE FIRST PART) — नाम, देश, दर्ता / पासपोर्ट नं. र ठेगाना सहित ।", "The first party of the agreement — name, country, registration / passport no. and address.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("विदेशी लगानीकर्ताको नाम", "Foreign investor name")} required>
                      <Txt k="foreign_investor_name" ph="Himalaya Global Ventures Pte. Ltd." />
                    </Field>
                    <Field label={p("संस्था / लगानीकर्ताको प्रकार", "Entity / investor type")}
                      hint={p("जस्तैः कम्पनी / संस्था / व्यक्ति", "e.g. company / corporate entity / individual")}>
                      <Txt k="foreign_investor_type" ph="company / corporate entity" />
                    </Field>
                    <Field label={p("दर्ता देश / राष्ट्रियता", "Country of incorporation / nationality")}>
                      <Txt k="foreign_investor_country" ph="Singapore" />
                    </Field>
                    <Field label={p("पासपोर्ट / दर्ता नं.", "Passport / registration no.")}>
                      <Txt k="foreign_investor_id_no" ph="202412345K" />
                    </Field>
                    <Field label={p("पूरा ठेगाना", "Full address")}>
                      <Txt k="foreign_investor_address" ph="8 Raffles Place, Singapore" />
                    </Field>
                    <Field label={p("अधिकृत प्रतिनिधिको नाम", "Authorized representative name")} required>
                      <Txt k="foreign_investor_rep_name" ph="John Doe" />
                    </Field>
                    <Field label={p("अधिकृत प्रतिनिधिको पद", "Authorized representative designation")}>
                      <Txt k="foreign_investor_rep_designation" ph="Director / Authorized Signatory" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — उद्योग / परियोजना, पूँजी संरचना तथा शेयरधनी ═══ */}
            {step === 2 && (
              <>
                <Section icon="factory" title={p("उद्योग / परियोजनाको क्षेत्र", "Industry / Project Scope")}
                  sub={p("RECITALS को WHEREAS १ र ARTICLE १ को खण्ड १.१ मा छापिन्छ ।", "Feeds the first WHEREAS recital and Article 1, clause 1.1.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("प्रस्तावित / रहेको उद्योगको नाम", "Proposed / existing industry name")} required>
                      <Txt k="industry_name" ph="Himalaya Food Processing Industry" />
                    </Field>
                    <Field label={p("उद्योगको वर्गीकरण", "Industry classification")}
                      hint={p("जस्तैः Manufacturing / Service / IT / Tourism / Agriculture", "e.g. Manufacturing / Service / IT / Tourism / Agriculture")}>
                      <Txt k="industry_classification" ph="Manufacturing / Processing Industry" />
                    </Field>
                    <Field label={p("उद्योग रहने स्थान", "Industry location")}>
                      <Txt k="industry_location" ph="Kathmandu, Kageshwari-9, Jorku, Nepal" />
                    </Field>
                    <Field label={p("व्यवसायको क्षेत्र (Business Scope)", "Business scope")}>
                      <Area k="business_scope" ph="food processing, packaging and distribution" rows={2} />
                    </Field>
                  </div>
                </Section>

                <Section icon="bank" title={p("विदेशी लगानी तथा शेयर विभाजन", "Foreign Investment & Shareholding")}
                  sub={p("WHEREAS २ र पूँजी संरचना तालिकाका पंक्ति १–३ मा छापिन्छ ।", "Feeds the second WHEREAS recital and capital table rows 1–3.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("FDI रकम (ने.रू.)", "FDI amount (NPR)")}>
                      <Txt k="fdi_amount_npr" ph="30,000,000" />
                    </Field>
                    <Field label={p("FDI रकम (विदेशी मुद्रा)", "FDI amount (foreign currency)")}>
                      <Txt k="fdi_amount_foreign_curr" ph="USD 225,000" />
                    </Field>
                    <Field label={p("FDI रकम अक्षरमा", "FDI amount in words")}>
                      <Txt k="fdi_amount_words" ph="Thirty million rupees only" />
                    </Field>
                    <Field label={p("विदेशी लगानीकर्ताको शेयर %", "Foreign investor share %")}>
                      <Txt k="fdi_share_percent" ph="51%" />
                    </Field>
                    <Field label={p("नेपाली पक्षको शेयर %", "Nepalese party share %")}>
                      <Txt k="nepali_share_percent" ph="49%" />
                    </Field>
                    <Field label={p("लगानीको तरिका (Mode)", "Investment mode")}
                      hint={p("जस्तैः Share Subscription / Share Purchase", "e.g. Share Subscription / Share Purchase")}>
                      <Txt k="fdi_mode" ph="Share Subscription / Share Purchase" />
                    </Field>
                    <Field label={p("विदेशी लगानीकर्ताको पूँजीको स्रोत", "Foreign investor source of funds")}>
                      <Txt k="fdi_source_of_funds" ph="Foreign Investor's Own Bank Account / Corporate Funds" />
                    </Field>
                  </div>
                </Section>

                <Section icon="calculator" title={p("नेपाली पक्षको लगानी तथा पूँजी विवरण", "Nepalese Party Investment & Capital")}
                  sub={p("पूँजी संरचना तालिकाका पंक्ति २ / ४ र खण्ड २.२ मा छापिन्छ ।", "Feeds capital table rows 2 / 4 and clause 2.2.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("नेपाली पक्षको लगानी रकम (ने.रू.)", "Nepalese party investment (NPR)")}>
                      <Txt k="nepali_amount_npr" ph="28,850,000" />
                    </Field>
                    <Field label={p("नेपाली पक्षको पूँजीको स्रोत", "Nepalese party source of funds")}>
                      <Txt k="nepali_source_of_funds" ph="Internal Accruals / Equity Capital" />
                    </Field>
                    <Field label={p("स्थिर पूँजी (ने.रू.)", "Fixed capital (NPR)")}>
                      <Txt k="fixed_capital" ph="50,000,000" />
                    </Field>
                    <Field label={p("चालु पूँजी (ने.रू.)", "Working capital (NPR)")}>
                      <Txt k="working_capital" ph="20,000,000" />
                    </Field>
                    <Field label={p("कुल पूँजी (ने.रू.)", "Total capital (NPR)")}>
                      <Txt k="total_capital" ph="70,000,000" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ३ — संचालन, प्रविधि हस्तान्तरण, अवधि, विवाद र साक्षी ═══ */}
            {step === 3 && (
              <>
                <Section icon="users" title={p("संचालन तथा संचालक समिति", "Governance & Board of Directors")}
                  sub={p("ARTICLE ३ को खण्ड ३.१ मा छापिन्छ ।", "Feeds Article 3, clause 3.1.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("संचालक समितिको आकार", "Board size")}>
                      <Txt k="board_size" ph="5" />
                    </Field>
                    <Field label={p("संचालक प्रतिनिधित्वका सर्तहरु", "Board representation terms")}
                      hint={p("जस्तैः ३ विदेशी लगानीकर्ता र २ नेपाली पक्षबाट", "e.g. 3 by Foreign Investor and 2 by Nepalese Party")}>
                      <Txt k="board_representation_terms" ph="3 directors nominated by Foreign Investor and 2 by Nepalese Party" />
                    </Field>
                  </div>
                </Section>

                <Section icon="globe" title={p("प्रविधि हस्तान्तरण तथा अवधि", "Technology Transfer & Term")}
                  sub={p("ARTICLE ४ को खण्ड ४.१ र ARTICLE ६ को खण्ड ६.१ मा छापिन्छ ।", "Feeds Article 4, clause 4.1 and Article 6, clause 6.1.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("प्रविधि हस्तान्तरणका सर्तहरु", "Technology transfer terms")}>
                      <Area k="tech_transfer_terms" ph="technical know-how, operational standards, and training as agreed" rows={2} />
                    </Field>
                    <Field label={p("सम्झौताको अवधि", "Agreement term")}
                      hint={p("जस्तैः दस (१०) वर्ष वा संस्था विघटन नभएसम्म", "e.g. ten (10) years or perpetual until dissolved")}>
                      <Txt k="agreement_term" ph="ten (10) years or perpetual until dissolved" />
                    </Field>
                  </div>
                </Section>

                <Section icon="scale" title={p("विवाद समाधान तथा साक्षी", "Dispute Resolution & Witnesses")}
                  sub={p("ARTICLE ६ को खण्ड ६.२ मा छापिन्छ; साक्षीहरु अन्तिम पृष्ठमा छापिन्छन् ।", "Feeds Article 6, clause 6.2; the witnesses print on the closing page.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("मैत्री समझदारीको अवधि (दिन)", "Amicable settlement days")}>
                      <Txt k="amicable_days" ph="thirty (30)" />
                    </Field>
                    <Field label={p("विवाद समाधानको माध्यम", "Dispute resolution forum")}
                      hint={p("जस्टिः काठमाडौंमा आर्बिट्रेशन", "e.g. arbitration in Kathmandu, Nepal")}>
                      <Txt k="dispute_forum" ph="arbitration in Kathmandu, Nepal" />
                    </Field>
                    <Field label={p("साक्षी १ को नाम", "Witness 1 name")}>
                      <Txt k="witness_1_name" ph="Sita Sharma" />
                    </Field>
                    <Field label={p("साक्षी १ को ठेगाना", "Witness 1 address")}>
                      <Txt k="witness_1_address" ph="Baneshwor, Kathmandu" />
                    </Field>
                    <Field label={p("साक्षी २ को नाम", "Witness 2 name")}>
                      <Txt k="witness_2_name" ph="Hari Gurung" />
                    </Field>
                    <Field label={p("साक्षी २ को ठेगाना", "Witness 2 address")}>
                      <Txt k="witness_2_address" ph="Lazimpat, Kathmandu" />
                    </Field>
                  </div>
                </Section>
              </>
            )}

            {/* ═══ चरण ४ — समीक्षा र डाउनलोड ═══ */}
            {step === 4 && (
              <>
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
                      {p("सबै आवश्यक विवरण भरिएको छ — सम्झौता बनाउन तयार ।", "All required details are in — ready to generate the agreement.")}
                    </p>
                  </Card>
                )}

                {/* review groups */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ReviewGroup icon="pen" title={p("कार्यान्वयन तथा नेपाली पक्ष", "Execution & Nepalese party")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कार्यान्वयन", "Execution"), `${data.execution_date} · ${data.execution_place}`],
                      [p("नेपाली पक्ष", "Nepalese party"), `${data.nepali_party_name} · ${data.nepali_reg_no}`],
                      [p("PAN / ठेगाना", "PAN / address"), `${data.nepali_pan_no || "………"} · ${data.nepali_registered_address}`],
                      [p("हस्ताक्षरकर्ता", "Signatory"), `${data.nepali_rep_name} · ${data.nepali_rep_designation}`],
                    ]} />
                  <ReviewGroup icon="globe" title={p("विदेशी लगानीकर्ता", "Foreign investor")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("लगानीकर्ता", "Investor"), `${data.foreign_investor_name} · ${data.foreign_investor_country || "………"}`],
                      [p("प्रकार / ID नं.", "Type / ID"), `${data.foreign_investor_type || "………"} · ${data.foreign_investor_id_no || "………"}`],
                      [p("ठेगाना", "Address"), data.foreign_investor_address],
                      [p("प्रतिनिधि", "Representative"), `${data.foreign_investor_rep_name} · ${data.foreign_investor_rep_designation}`],
                    ]} />
                  <ReviewGroup icon="factory" title={p("परियोजना तथा लगानी", "Project & investment")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("उद्योग", "Industry"), `${data.industry_name} · ${data.industry_classification || "………"}`],
                      [p("स्थान / क्षेत्र", "Location / scope"), `${data.industry_location || "………"}`],
                      [p("FDI रकम", "FDI amount"), `NPR ${data.fdi_amount_npr || "………"} · ${data.fdi_amount_foreign_curr || "………"}`],
                      [p("शेयर विभाजन", "Share split"), `${data.fdi_share_percent || "………"} / ${data.nepali_share_percent || "………"}`],
                      [p("पूँजी (स्थिर / चालु / कुल)", "Capital (fixed / working / total)"), `NPR ${data.fixed_capital || "………"} / ${data.working_capital || "………"} / ${data.total_capital || "………"}`],
                    ]} />
                  <ReviewGroup icon="scale" title={p("संचालन, अवधि र साक्षी", "Governance, term & witnesses")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("संचालक समिति", "Board"), `${data.board_size || "………"} · ${data.board_representation_terms || "………"}`],
                      [p("अवधि", "Term"), data.agreement_term],
                      [p("विवाद समाधान", "Dispute resolution"), `${data.amicable_days || "………"} दिन → ${data.dispute_forum || "………"}`],
                      [p("साक्षी १ / २", "Witness 1 / 2"), `${data.witness_1_name || "………"} · ${data.witness_2_name || "………"}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको संयुक्त लगानी सम्झौता बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page joint venture agreement.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("शीर्षक ब्यानर + दुवै पक्ष + RECITALS + ARTICLE १–७ + पूँजी तालिका + हस्ताक्षर र साक्षी — Georgia फन्टमा एउटै .docx मा ।",
                        "Title banner + both parties + recitals + Articles 1–7 + the capital table + signatures & witnesses — one .docx in Georgia font.")}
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
              <Badge tone="muted">{`A4 · Georgia ×${devDigit(paperCount)}`}</Badge>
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
              {p("पूर्वावलोकन छपाई जस्तै Georgia फन्टमा देखिन्छ — डाउनलोड गरिएको .docx पनि ठीक यही ढाँचामा खोलिन्छ ।",
                "The preview renders in the same Georgia typeface as the printed page — the downloaded .docx opens exactly like this.")}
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
                      {p("संयुक्त लगानी सम्झौता तयार भयो", "Joint venture agreement ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </JvCtx.Provider>
  );
}
