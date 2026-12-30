"use client";
/* ═══════════════════════════════════════════════════════════════
   Company Merger (कम्पनी गाभ्ने / मर्ज गर्ने)
   Dedicated 4-step wizard + Intro screen + Live 5-page A4 preview
   + Import Company (Acquirer / any Target Company)
   + Save Draft + My Document saved records (View / Edit / Delete)
   + Kalimati .docx download.

   Matches Company_Merger_Template-v2.docx /
   Company_Merger_Pack-v2.docx (Companies Act 2063 & Section 51(1)).

   Self-contained screen: does NOT touch any other service card,
   route, wizard step, template, DB schema, or existing function.
   ═══════════════════════════════════════════════════════════════ */
import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { useMyCompanies, useCompanyProfile } from "@/lib/api/doc-hooks";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull } from "@/lib/doc-engine";

const PREVIEW_FONT =
  "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

const DRAFT_KEY = "ks:draft:company-merger:v1";
export const MERGER_DOCS_KEY = "ks:docs:company-merger:v1";
const PAPER_W = 680;
const MAX_TARGETS = 20;

export interface MergerTarget {
  name: string;
  address: string;
  reg_no: string;
  rep_name: string;
  rep_role: string;
}

export interface MergerForm {
  /* Step 1 — Acquirer & Target Companies Metadata */
  acquirer_name: string;
  acquirer_address: string;
  acquirer_reg_no: string;
  acquirer_pan: string;
  acquirer_contact: string;
  targets: MergerTarget[];
  ocr_address: string;
  fiscal_year: string;
  dispatch_no: string;
  app_date: string;
  audit_fy: string;
  next_fy: string;
  /* Step 2 — Joint Board Meeting & Attorney Details */
  attorney_name: string;
  chairperson_name: string;
  chairperson_role: string;
  joint_venue: string;
  joint_date: string;
  joint_time: string;
  /* Step 3 — Board Meeting, AGM/EGM & Merger Special Resolution */
  board_date: string;
  board_time: string;
  agm_date: string;
  agm_time: string;
  agm_venue: string;
  auditor_name: string;
  merger_agreement_date: string;
  swap_ratio: string;
  /* Step 4 — Section 51(1) Particulars */
  auth_capital: string;
  auth_shares: string;
  issued_capital: string;
  paid_capital: string;
  per_share_val: string;
  collected_amount: string;
  pending_amount: string;
  loan_investment_note: string;
}

export interface SavedMergerDoc {
  id: string;
  title: string;
  acquirer_name: string;
  status: "draft" | "generated";
  updated_at: string;
  data: MergerForm;
}

export function listSavedMergerDocs(): SavedMergerDoc[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MERGER_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((d: Record<string, unknown>) => ({
      ...d,
      data: normalizeMergerForm(d.data),
      title: typeof d.title === "string" && d.title ? d.title : "Company Merger",
      acquirer_name:
        (typeof d.acquirer_name === "string" && d.acquirer_name ? d.acquirer_name : "") ||
        normalizeMergerForm(d.data).acquirer_name ||
        "—",
    })) as SavedMergerDoc[];
  } catch {
    return [];
  }
}

export function upsertSavedMergerDoc(doc: SavedMergerDoc): void {
  try {
    const list = listSavedMergerDocs().filter((d) => d.id !== doc.id);
    localStorage.setItem(MERGER_DOCS_KEY, JSON.stringify([doc, ...list]));
  } catch {
    /* ignore storage quota errors */
  }
}

export function deleteSavedMergerDoc(id: string): void {
  try {
    const list = listSavedMergerDocs().filter((d) => d.id !== id);
    localStorage.setItem(MERGER_DOCS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

const emptyTarget = (): MergerTarget => ({
  name: "",
  address: "",
  reg_no: "",
  rep_name: "",
  rep_role: "",
});

function defaultForm(): MergerForm {
  const today = formatBsFull(todayBs());
  return {
    acquirer_name: "",
    acquirer_address: "",
    acquirer_reg_no: "",
    acquirer_pan: "",
    acquirer_contact: "",
    targets: [emptyTarget(), emptyTarget()],
    ocr_address: "त्रिपुरेश्वर, काठमाडौं",
    fiscal_year: "२०८३/८४",
    dispatch_no: "",
    app_date: today,
    audit_fy: "०८२/०८३",
    next_fy: "२०८३/०८४",
    attorney_name: "",
    chairperson_name: "",
    chairperson_role: "संचालक अध्यक्ष",
    joint_venue: "",
    joint_date: today,
    joint_time: "बिहान ११:००",
    board_date: today,
    board_time: "दिउँसो १:००",
    agm_date: today,
    agm_time: "बिहान ११:००",
    agm_venue: "",
    auditor_name: "",
    merger_agreement_date: today,
    swap_ratio: "१:१ (एक बराबर एक)",
    auth_capital: "",
    auth_shares: "",
    issued_capital: "",
    paid_capital: "",
    per_share_val: "रू. १००/–",
    collected_amount: "",
    pending_amount: "छैन",
    loan_investment_note: "लेखापरीक्षण प्रतिवेदनमा उल्लेख भए बमोजिम",
  };
}

const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

function normalizeTarget(raw: unknown): MergerTarget {
  const t = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    name: str(t.name),
    address: str(t.address),
    reg_no: str(t.reg_no),
    rep_name: str(t.rep_name),
    rep_role: str(t.rep_role),
  };
}

/* Normalizes both the new `targets[]` shape and older saved drafts that
   stored target_1_* / target_2_* and t1_rep_* / t2_rep_* flat fields. */
function normalizeMergerForm(raw: unknown): MergerForm {
  const base = defaultForm();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const next: MergerForm = { ...base, targets: [emptyTarget(), emptyTarget()] };
  for (const key of Object.keys(base) as (keyof MergerForm)[]) {
    if (key === "targets") continue;
    if (typeof r[key] === "string") {
      (next as unknown as Record<string, unknown>)[key] = r[key];
    }
  }
  const rawTargets = Array.isArray(r.targets) ? r.targets : null;
  if (rawTargets && rawTargets.length > 0) {
    next.targets = rawTargets.slice(0, MAX_TARGETS).map(normalizeTarget);
  } else if (
    r.target_1_name !== undefined ||
    r.target_1_address !== undefined ||
    r.target_1_reg_no !== undefined ||
    r.target_2_name !== undefined ||
    r.target_2_address !== undefined ||
    r.target_2_reg_no !== undefined ||
    r.t1_rep_name !== undefined ||
    r.t2_rep_name !== undefined
  ) {
    next.targets = [
      {
        name: str(r.target_1_name),
        address: str(r.target_1_address),
        reg_no: str(r.target_1_reg_no),
        rep_name: str(r.t1_rep_name),
        rep_role: str(r.t1_rep_role),
      },
      {
        name: str(r.target_2_name),
        address: str(r.target_2_address),
        reg_no: str(r.target_2_reg_no),
        rep_name: str(r.t2_rep_name),
        rep_role: str(r.t2_rep_role),
      },
    ];
  }
  if (next.targets.length === 0) next.targets = [emptyTarget()];
  return next;
}

const hasAnyTargetValue = (t: MergerTarget): boolean =>
  [t.name, t.address, t.reg_no, t.rep_name, t.rep_role].some((v) => v.trim() !== "");

/* Keeps the first two entries (for backward-compatible 2-target output)
   and drops completely blank extra rows the user added but never filled. */
function activeTargets(targets: MergerTarget[]): MergerTarget[] {
  const list = targets.length > 0 ? targets : [emptyTarget()];
  const kept = list.filter((t, i) => i < 2 || hasAnyTargetValue(t));
  return kept.length > 0 ? kept : [emptyTarget()];
}

const orDots = (v: string | undefined | null) => (v && v.trim() ? v.trim() : "………");

function joinNe(list: string[]): string {
  const items = list.filter((x) => x !== undefined && x !== null);
  if (items.length === 0) return "………";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} र ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} र ${items[items.length - 1]}`;
}

/* ── Import Company Panel (Acquirer / any Target Company) ───── */
function ImportCompanyBar({
  targetCount,
  onAcquirer,
  onTarget,
}: {
  targetCount: number;
  onAcquirer: (patch: Partial<MergerForm>) => void;
  onTarget: (index: number, patch: Partial<MergerTarget>) => void;
}) {
  const { p, navigate, toast } = useApp();
  const { data: companies = [] } = useMyCompanies();
  const [selectedId, setSelectedId] = useState("");
  const [role, setRole] = useState<string>("acquirer");
  const { data: profile, isFetching } = useCompanyProfile(selectedId || null);
  const count = Math.max(1, targetCount);
  const roleTargetIndex = role.startsWith("target:") ? Number(role.slice(7)) : -1;
  const validRole =
    role === "acquirer" || (Number.isInteger(roleTargetIndex) && roleTargetIndex >= 0 && roleTargetIndex < count)
      ? role
      : "acquirer";

  const handleApply = () => {
    if (!profile) return;
    const c = profile.company;
    const name = (c.name_ne ?? "").trim() || (c.name_en ?? "").trim();
    const addr = [
      c.street_address,
      c.municipality,
      c.ward_no != null ? `वडा ${c.ward_no}` : null,
      c.district,
    ]
      .filter((x) => (x ?? "").toString().trim() !== "")
      .join(", ");
    const firstDir = (profile.directors ?? [])[0];
    const dirName = (firstDir?.full_name ?? "").trim();
    const dirRole = (firstDir?.position ?? "").trim();
    const contact = String(firstDir?.phone ?? "").trim();

    if (validRole === "acquirer") {
      onAcquirer({
        ...(name ? { acquirer_name: name } : {}),
        ...(addr ? { acquirer_address: addr } : {}),
        ...(c.registration_no ? { acquirer_reg_no: c.registration_no.trim() } : {}),
        ...(c.pan_vat_no ? { acquirer_pan: c.pan_vat_no.trim() } : {}),
        ...(contact ? { acquirer_contact: contact } : {}),
        ocr_address: "त्रिपुरेश्वर, काठमाडौं",
        ...(dirName ? { chairperson_name: dirName } : {}),
        ...(dirRole ? { chairperson_role: dirRole } : {}),
        ...(c.authorized_capital != null ? { auth_capital: `रू. ${Number(c.authorized_capital).toLocaleString("en-IN")}` } : {}),
        ...(c.issued_capital != null ? { issued_capital: `रू. ${Number(c.issued_capital).toLocaleString("en-IN")}` } : {}),
        ...(c.paid_up_capital != null
          ? {
              paid_capital: `रू. ${Number(c.paid_up_capital).toLocaleString("en-IN")}`,
              collected_amount: `रू. ${Number(c.paid_up_capital).toLocaleString("en-IN")}`,
            }
          : {}),
      });
    } else {
      const index = Number(validRole.slice(7));
      onTarget(index, {
        ...(name ? { name } : {}),
        ...(addr ? { address: addr } : {}),
        ...(c.registration_no ? { reg_no: c.registration_no.trim() } : {}),
        ...(dirName ? { rep_name: dirName } : {}),
        ...(dirRole ? { rep_role: dirRole } : {}),
      });
    }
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
          className={cn(inputCls, "w-auto min-w-[160px]")}
          value={validRole}
          onChange={(e) => setRole(e.target.value)}
          aria-label="Import Target Role"
        >
          <option value="acquirer">{p("गाभ्ने कम्पनी (Acquirer)", "Acquirer Company")}</option>
          {Array.from({ length: count }, (_, i) => (
            <option key={i} value={`target:${i}`}>
              {p(`गाभिने कम्पनी ${i + 1} (Target ${i + 1})`, `Target Company ${i + 1}`)}
            </option>
          ))}
        </select>
        <select
          className={cn(inputCls, "min-w-[200px] flex-1")}
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          aria-label="Import Company"
        >
          <option value="">
            {companies.length > 0
              ? p("भल्टबाट कम्पनी छान्नुहोस्…", "Select a saved company…")
              : p("कुनै सुरक्षित कम्पनी भेटिएन", "No saved companies found")}
          </option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {(c.name_ne || c.name_en) + (c.registration_no ? ` — ${c.registration_no}` : "")}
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

/* ── Shared Preview Helpers ─────────────────────────────────── */
function Paper({ children, pageNo }: { children: React.ReactNode; pageNo: number }) {
  return (
    <div
      data-merger-page={pageNo}
      className="mx-auto mb-6 bg-white p-10 text-black shadow-[0_8px_30px_rgba(0,0,0,0.16)] ring-1 ring-black/10"
      style={{
        width: `${PAPER_W}px`,
        minHeight: "940px",
        fontFamily: PREVIEW_FONT,
        lineHeight: 1.65,
      }}
    >
      {children}
    </div>
  );
}

function LetterheadFull({ f }: { f: MergerForm }) {
  return (
    <div className="mb-4 border-b-2 border-double border-black pb-2 text-center">
      <div className="text-[18px] font-bold text-black">{orDots(f.acquirer_name)}</div>
      <div className="text-[10.5px] text-black">
        (नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)
      </div>
      <div className="text-[10.5px] text-black">
        ठेगानाः {orDots(f.acquirer_address)} | दर्ता नं. {orDots(f.acquirer_reg_no)} | PAN: {orDots(f.acquirer_pan)} | सम्पर्कः {orDots(f.acquirer_contact)}
      </div>
    </div>
  );
}

function LetterheadCompact({ f }: { f: MergerForm }) {
  return (
    <div className="mb-4 border-b-2 border-double border-black pb-2 text-center">
      <div className="text-[17px] font-bold text-black">{orDots(f.acquirer_name)}</div>
      <div className="text-[10.5px] text-black">
        (नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)
      </div>
      <div className="text-[11px] font-semibold text-black">
        ठेगानाः {orDots(f.acquirer_address)} | दर्ता नं. {orDots(f.acquirer_reg_no)}
      </div>
    </div>
  );
}

function SignatureBlock({
  heading,
  date,
  f,
  extra,
}: {
  heading: string;
  date?: string;
  f: MergerForm;
  extra?: string;
}) {
  return (
    <div className="mt-8 grid grid-cols-2 gap-6 text-[11.5px] text-black">
      <div className="pt-8">
        <div>..........................................</div>
        <div className="mt-1 font-bold">(कम्पनीहरूको छाप)</div>
      </div>
      <div className="pl-6">
        <div className="font-bold">{heading}</div>
        <div className="mt-7">..........................................</div>
        <div className="mt-1 font-bold">नामः {orDots(f.chairperson_name)}</div>
        <div>पदः {orDots(f.chairperson_role || "संचालक अध्यक्ष")}</div>
        {date && <div>मितिः {orDots(date)}</div>}
        {extra && <div className="font-bold">{extra}</div>}
      </div>
    </div>
  );
}

/* ── Page 1 Preview (Merger Application) ────────────────────── */
function PreviewPage1({ f }: { f: MergerForm }) {
  const acq = orDots(f.acquirer_name);
  const targets = activeTargets(f.targets);
  const targetClauses = targets.map(
    (t) =>
      `${orDots(t.address)} स्थित रजिष्टर्ड कार्यालय रहेको ${orDots(t.name)} (दर्ता नं. ${orDots(t.reg_no)})`
  );
  const targetClauseText =
    targetClauses.length <= 1
      ? targetClauses[0]
      : `${targetClauses.slice(0, -1).join(", ")} तथा ${targetClauses[targetClauses.length - 1]}`;
  const ocr = orDots(f.ocr_address || "त्रिपुरेश्वर, काठमाडौं");
  const auditFy = orDots(f.audit_fy || "०८२/०८३");
  return (
    <Paper pageNo={1}>
      <LetterheadFull f={f} />
      <div className="mb-4 text-right text-[11.5px] font-semibold">
        पत्र संख्याः {orDots(f.fiscal_year || "२०८३/८४")} | चलानी नं.ः {orDots(f.dispatch_no)} | मितिः {orDots(f.app_date)}
      </div>
      <div className="mb-4 text-[12px] font-bold leading-relaxed">
        <div>श्रीमान् रजिष्ट्रारज्यू,</div>
        <div>कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),</div>
        <div>{ocr} ।</div>
      </div>
      <div className="mb-4 text-center text-[13px] font-bold underline underline-offset-4">
        विषयः कम्पनी गाभ्ने (मर्ज गर्ने) सम्बन्धमा ।
      </div>
      <div className="mb-2 text-[12px]">महोदय,</div>
      <p className="mb-4 text-justify text-[11.5px] leading-[1.85]">
        उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, {ocr} मा दर्ता नं. {orDots(f.acquirer_reg_no)} मा दर्ता भई सञ्चालनमा रहेको {acq} (ठेगानाः {orDots(f.acquirer_address)}) को मिति {orDots(f.agm_date)} मा सम्पन्न वार्षिक/विशेष साधारण सभाको विशेष निर्णयले {targetClauseText} लाई यस {acq} (दर्ता नं. {orDots(f.acquirer_reg_no)}) मा गाभ्ने र मिति {orDots(f.agm_date)} कै साधारण सभाको विशेष निर्णयले ती गाभिने कम्पनीहरु यस कम्पनीमा गाभिने निर्णय भएकोले कम्पनी ऐन, 2063 बमोजिम आवश्यक कागजातहरु सहित यो निवेदन पेश गरेको छु । निवेदन माग बमोजिम गरि पाऊँ । साथै उक्त कार्य गर्नको लागि यस कम्पनीहरु/गाभिने कम्पनीहरुको तर्फबाट हामी आफैं उपस्थित भई गाभ्ने र गाभिने कार्य गर्नु पर्नेमा कार्य व्यस्तताका कारण उपस्थित हुन असमर्थ भएकोले पेश गरेको कागजात बमोजिमको कार्य गर्न {orDots(f.attorney_name)} लाई अख्तियारी दिई पठाएका छौं । निजले पेश गरेको कागजात बमोजिम कम्पनी गाभ्ने कार्य गरेमा हाम्रो मन्जुर छ, पछि उजुर बाजुर गर्ने छैनौं भनी राजी खुशीका साथ सही गरी पेश गरेको छु ।
      </p>
      <div className="mb-1.5 text-[12px] font-bold underline">संलग्न कागजातहरुः</div>
      <ol className="list-decimal space-y-1 pl-6 text-[11px] leading-relaxed">
        <li>वार्षिक/विशेष साधारण सभाको निर्णयको प्रमाणित प्रतिलिपि (गाभ्ने तथा गाभिने सम्पूर्ण कम्पनीको) - 1/1 थान ।</li>
        <li>गाभ्ने कम्पनी तथा गाभिने कम्पनी बीच भएको मर्जर/गाभ्ने सम्झौता पत्र - 1 थान ।</li>
        <li>आ.व. {auditFy} को वार्षिक साधारण सभाको प्रतिलिपि (सम्पूर्ण कम्पनीको) - 1/1 थान ।</li>
        <li>आ.व. {auditFy} को लेखापरीक्षण प्रतिवेदन (सम्पूर्ण कम्पनीको) - 1/1 थान ।</li>
        <li>कम्पनी ऐन, 2063 को दफा 51 बमोजिमको विवरण (सम्पूर्ण कम्पनीको) - 1/1 थान ।</li>
        <li>संचालक समितिको संयुक्त बैठकको निर्णय तथा अख्तियारनामा - 1/1 थान ।</li>
      </ol>
      <SignatureBlock heading="भवदीय," f={f} extra={`${acq} / गाभिने कम्पनीहरु`} />
    </Paper>
  );
}

/* ── Page 2 Preview (Joint Board Meeting) ───────────────────── */
function PreviewPage2({ f }: { f: MergerForm }) {
  const acq = orDots(f.acquirer_name);
  const targets = activeTargets(f.targets);
  const targetNames = targets.map((t) => orDots(t.name));
  const allNames = joinNe([acq, ...targetNames]);
  const targetNamesText = joinNe(
    targetNames.length > 0 ? targetNames : ["………"]
  );
  const registeredCompanies = joinNe([
    `दर्ता नं. ${orDots(f.acquirer_reg_no)} मा दर्ता भएको ${acq}`,
    ...targets.map((t) => `दर्ता नं. ${orDots(t.reg_no)} मा दर्ता भएको ${orDots(t.name)}`),
  ]);
  const chairName = orDots(f.chairperson_name);
  const chairRole = orDots(f.chairperson_role || "संचालक अध्यक्ष");
  const attendanceRows = [
    { name: acq, rep: `${chairName} (${chairRole})` },
    ...targets.map((t) => ({
      name: orDots(t.name),
      rep: `${orDots(t.rep_name)} (${orDots(t.rep_role)})`,
    })),
  ];
  return (
    <Paper pageNo={2}>
      <div className="mb-4 text-center">
        <div className="text-[14px] font-bold">{allNames} को</div>
        <div className="text-[14px] font-bold underline underline-offset-4">संचालक समितिको संयुक्त बैठक</div>
      </div>
      <p className="mb-2 text-[11.5px]">
        यस {acq} को {chairRole} श्री {chairName} ज्यूको अध्यक्षतामा देहायको स्थान, मिति र समयमा संयुक्त बैठक बस्यो ।
      </p>
      <div className="mb-3 text-[11.5px] font-bold">
        स्थानः {orDots(f.joint_venue)} | मितिः {orDots(f.joint_date)} | समयः {orDots(f.joint_time)}
      </div>
      <div className="mb-1.5 text-[11.5px] font-bold underline">उपस्थितिः</div>
      <table className="mb-4 w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[10%] border border-black px-2 py-1.5 text-center font-bold">क्र.सं.</th>
            <th className="w-[35%] border border-black px-2 py-1.5 text-center font-bold">कम्पनीको नाम</th>
            <th className="w-[33%] border border-black px-2 py-1.5 text-center font-bold">उपस्थित पदाधिकारीको नाम, पद</th>
            <th className="w-[22%] border border-black px-2 py-1.5 text-center font-bold">दस्तखत</th>
          </tr>
        </thead>
        <tbody>
          {attendanceRows.map((row, i) => (
            <tr key={i}>
              <td className="border border-black px-2 py-1.5 text-center">{i + 1}.</td>
              <td className="border border-black px-2 py-1.5">{row.name}</td>
              <td className="border border-black px-2 py-1.5">{row.rep}</td>
              <td className="border border-black px-2 py-1.5 text-center">...............</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mb-1 text-[11.5px] font-bold underline">छलफलका विषयहरुः</div>
      <ol className="mb-3 list-decimal space-y-1 pl-6 text-[11.5px]">
        <li>{acq} मा {targetNamesText} लाई गाभ्ने (मर्ज गर्ने) सम्बन्धमा ।</li>
        <li>विविध ।</li>
      </ol>
      <div className="mb-1 text-[11.5px] font-bold underline">पारित निर्णयहरुः</div>
      <p className="mb-2 text-justify text-[11.5px] leading-[1.8]">
        निर्णय नं. 1 — प्रस्ताव नं. 1 माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालयमा {registeredCompanies} गरी सबै कम्पनीको उद्देश्य एकै प्रकृतिको भएको हुँदा संयुक्त बैठक बसी {acq} मा गाभ्ने सहमति भयो । सो प्रयोजनका लागि आ-आफ्नो कम्पनीको वार्षिक/विशेष साधारण सभा बोलाई प्रस्ताव अनुमोदन गर्ने सर्वसम्मतिबाट निर्णय गरियो ।
      </p>
      <p className="text-[11.5px]">निर्णय नं. 2 — छलफलका लागि अन्य विषय नभएको हुँदा बैठक समाप्त गरियो ।</p>
      <SignatureBlock heading="प्रमाणित गर्ने," date={f.joint_date} f={f} />
    </Paper>
  );
}

/* ── Page 3 Preview (Board Meeting) ─────────────────────────── */
function PreviewPage3({ f }: { f: MergerForm }) {
  const acq = orDots(f.acquirer_name);
  const targets = activeTargets(f.targets);
  const targetNames = joinNe(targets.map((t) => orDots(t.name)));
  const chairName = orDots(f.chairperson_name);
  const chairRole = orDots(f.chairperson_role || "संचालक अध्यक्ष");
  const auditFy = orDots(f.audit_fy || "०८२/०८३");
  const nextFy = orDots(f.next_fy || "२०८३/०८४");
  return (
    <Paper pageNo={3}>
      <LetterheadCompact f={f} />
      <div className="mb-4 text-center text-[14px] font-bold underline underline-offset-4">
        संचालक समितिको बैठक
      </div>
      <p className="mb-2 text-justify text-[11.5px] leading-[1.8]">
        यस {acq} को {chairRole} श्री {chairName} ज्यूको अध्यक्षतामा रजिष्टर्ड कार्यालय {orDots(f.acquirer_address)} मा मिति {orDots(f.board_date)} समय {orDots(f.board_time)} बजे बैठक बस्यो ।
      </p>
      <div className="mb-2 text-[11.5px] font-bold">उपस्थितिः श्री {chairName} – {chairRole}</div>
      <div className="mb-2 text-[11.5px]">छलफलका विषयहरुः 1. वार्षिक/विशेष साधारण सभा बोलाउने बारे । 2. विविध ।</div>
      <p className="mb-3 text-justify text-[11.5px] leading-[1.8]">
        निर्णय नं. 1 — यस कम्पनीको साधारण सभा मिति {orDots(f.agm_date)} समय {orDots(f.agm_time)} बजे स्थान {orDots(f.agm_venue)} मा गर्ने गरी सम्पूर्ण शेयरधनीहरुलाई सूचना दिने निर्णय गरियो ।
      </p>
      <div className="mb-1.5 text-[11.5px] font-bold underline">प्रस्तावहरुः</div>
      <ol className="list-decimal space-y-1.5 pl-6 text-[11.5px]">
        <li>अध्यक्ष ज्यूबाट प्रस्तुत प्रतिवेदन माथि छलफल तथा पारित गर्ने ।</li>
        <li>आ.व. {auditFy} को लेखापरीक्षण प्रतिवेदन सहितको वासलात छलफल तथा पारित गर्ने ।</li>
        <li>आ.व. {nextFy} को लागि लेखापरीक्षकको नियुक्ति तथा पारिश्रमिक तोक्ने बारे ।</li>
        <li>यस कम्पनीमा {targetNames} लाई गाभ्ने (मर्ज गर्ने) सम्बन्धी विशेष प्रस्ताव ।</li>
        <li>कम्पनी गाभ्ने सम्बन्धी कार्य गर्न अख्तियारी दिने बारे ।</li>
        <li>विविध ।</li>
      </ol>
      <SignatureBlock heading="प्रमाणित गर्ने," date={f.board_date} f={f} />
    </Paper>
  );
}

/* ── Page 4 Preview (AGM / EGM Minute) ──────────────────────── */
function PreviewPage4({ f }: { f: MergerForm }) {
  const acq = orDots(f.acquirer_name);
  const targets = activeTargets(f.targets);
  const targetNamesList = targets.map((t) => orDots(t.name));
  const targetNames = joinNe(targetNamesList);
  const allNames = joinNe([acq, ...targetNamesList]);
  const chairName = orDots(f.chairperson_name);
  const chairRole = orDots(f.chairperson_role || "संचालक अध्यक्ष");
  const auditFy = orDots(f.audit_fy || "०८२/०८३");
  const nextFy = orDots(f.next_fy || "२०८३/०८४");
  return (
    <Paper pageNo={4}>
      <LetterheadCompact f={f} />
      <div className="mb-4 text-center text-[14px] font-bold underline underline-offset-4">
        वार्षिक / विशेष साधारण सभाको निर्णय
      </div>
      <p className="mb-2 text-justify text-[11.5px] leading-[1.8]">
        यस {acq} को {chairRole} श्री {chairName} ज्यूको अध्यक्षतामा मिति {orDots(f.agm_date)} समय {orDots(f.agm_time)} बजे स्थान {orDots(f.agm_venue)} मा साधारण सभा सम्पन्न भयो ।
      </p>
      <p className="mb-3 text-justify text-[11.5px]">
        सभाको वैधानिकताः प्रबन्धपत्र तथा नियमावली अनुसार सूचना जारी भई गणपूरक संख्या पुगेकोले सभा वैधानिक घोषित गरियो ।
      </p>
      <div className="space-y-2 text-[11.5px] leading-[1.8]">
        <div className="font-bold">निर्णय नं. 1 — वार्षिक प्रतिवेदन पारित ।</div>
        <div className="font-bold">निर्णय नं. 2 — आ.व. {auditFy} को लेखापरीक्षण प्रतिवेदन तथा वासलात पारित ।</div>
        <div className="font-bold">निर्णय नं. 3 — आ.व. {nextFy} को लेखापरीक्षक नियुक्ति (लेखापरीक्षकः {orDots(f.auditor_name)}) ।</div>
        <div>
          <div className="font-bold">निर्णय नं. 4 — कम्पनी गाभ्ने (मर्ज गर्ने) सम्बन्धी विशेष प्रस्तावः</div>
          <p className="text-justify">
            यस {allNames} को उद्देश्य एकै प्रकृतिको रहेको र प्रशासनिक तथा अन्य खर्च बचत हुने हुँदा {acq} मा {targetNames} लाई गाभ्ने (मर्ज गर्ने) निर्णय गरियो । गाभिने कम्पनीका कर्मचारीलाई पूर्ववत सेवा सुविधा सहित स्थानान्तरण गर्ने, मिति {orDots(f.merger_agreement_date)} को सम्झौता अनुसार {orDots(f.swap_ratio || "१:१ (एक बराबर एक)")} शेयर आदानप्रदान अनुपात कायम गर्ने र सम्पूर्ण दायित्व {acq} मा गाभ्ने विशेष प्रस्ताव पारित गरियो ।
          </p>
        </div>
        <div>
          <div className="font-bold">निर्णय नं. 5 — अख्तियारी प्रदान गर्ने बारेः</div>
          <p className="text-justify">
            कम्पनी गाभ्ने सम्बन्धी सम्पूर्ण कार्य गर्न {chairRole} श्री {chairName} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो । अन्य विषय नभएकोले सभा विसर्जन गरियो ।
          </p>
        </div>
      </div>
      <SignatureBlock heading="प्रमाणित गर्ने," date={f.agm_date} f={f} />
    </Paper>
  );
}

/* ── Page 5 Preview (Section 51(1) Return) ──────────────────── */
function PreviewPage5({ f }: { f: MergerForm }) {
  const auditFy = orDots(f.audit_fy || "०८२/०८३");
  const ocr = orDots(f.ocr_address || "त्रिपुरेश्वर, काठमाडौं");
  return (
    <Paper pageNo={5}>
      <LetterheadCompact f={f} />
      <div className="mb-3 text-[12px] font-bold">श्रीमान् रजिष्ट्रारज्यू, कम्पनी रजिष्ट्रारको कार्यालय, {ocr} ।</div>
      <div className="mb-5 text-center text-[13px] font-bold underline underline-offset-4">
        विषयः कम्पनी ऐन, 2063 को दफा 51(1) बमोजिमको लगत (आ.व. {auditFy}) ।
      </div>
      <div className="space-y-2.5 pl-4 text-[12px] leading-relaxed">
        <div>क) अधिकृत पूँजी र शेयर संख्याः {orDots(f.auth_capital)} ({orDots(f.auth_shares)} कित्ता)</div>
        <div>ख) जारी शेयर पूँजीः {orDots(f.issued_capital)}</div>
        <div>ग) चुक्ता पूँजीः {orDots(f.paid_capital)}</div>
        <div>घ) प्रति शेयर माग भएको रकमः {orDots(f.per_share_val || "रू. १००/–")}</div>
        <div>ङ) किस्ता असुल भएको रकमः {orDots(f.collected_amount)}</div>
        <div>च) असुल हुन बाँकी रकमः {orDots(f.pending_amount || "छैन")}</div>
        <div>छ/ज/झ) ऋण, जमानत तथा लगानीः {orDots(f.loan_investment_note || "लेखापरीक्षण प्रतिवेदनमा उल्लेख भए बमोजिम")}</div>
        <div>ञ) बहालवाला संचालकः श्री {orDots(f.chairperson_name)} ({orDots(f.chairperson_role || "संचालक अध्यक्ष")})</div>
      </div>
      <SignatureBlock heading="भवदीय," date={f.app_date} f={f} />
    </Paper>
  );
}

const STEP_TITLES = [
  { ne: "गाभ्ने र गाभिने कम्पनी", en: "Acquirer & Target Companies", icon: "building" },
  { ne: "संयुक्त बैठक र अख्तियारवाला", en: "Joint Board & Attorney", icon: "users" },
  { ne: "बोर्ड र साधारण सभा निर्णय", en: "Board, AGM/EGM & Swap Ratio", icon: "calendar" },
  { ne: "दफा ५१(१) बमोजिमको लगत", en: "Section 51(1) Particulars", icon: "file-text" },
];

export default function CompanyMerger({
  onExit,
  initialDocId,
  initialMode,
}: {
  onExit: () => void;
  initialDocId?: string | null;
  initialMode?: "view" | "edit" | null;
}) {
  const { p, toast } = useApp();
  const [docId, setDocId] = useState<string>(initialDocId || `cm_${Date.now()}`);
  const [viewOnly, setViewOnly] = useState(initialMode === "view");
  const [showIntro, setShowIntro] = useState(!initialDocId);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<MergerForm>(() => defaultForm());
  const [generating, setGenerating] = useState(false);

  const [showPreview, setShowPreview] = useState(true);
  const [pageView, setPageView] = useState<"all" | 1 | 2 | 3 | 4 | 5>("all");
  const [zoom, setZoom] = useState(0.85);
  const [fitScreen, setFitScreen] = useState(true);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialDocId) {
      const existing = listSavedMergerDocs().find((d) => d.id === initialDocId);
      if (existing) {
        setDocId(existing.id);
        setForm(normalizeMergerForm(existing.data));
        setShowIntro(false);
        return;
      }
    }
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        setForm(normalizeMergerForm(JSON.parse(raw)));
      }
    } catch {
      /* ignore */
    }
  }, [initialDocId]);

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
  }, [fitScreen, showPreview, showIntro, viewOnly]);

  const set = (patch: Partial<MergerForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const updateTarget = (index: number, patch: Partial<MergerTarget>) => {
    setForm((prev) => ({
      ...prev,
      targets: prev.targets.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }));
  };

  const addTarget = () => {
    if (form.targets.length >= MAX_TARGETS) {
      toast(
        p(`अधिकतम ${MAX_TARGETS} कम्पनी थप्न सकिन्छ।`, `You can add up to ${MAX_TARGETS} target companies.`),
        "warn"
      );
      return;
    }
    setForm((prev) => ({ ...prev, targets: [...prev.targets, emptyTarget()] }));
  };

  const removeTarget = (index: number) => {
    if (index <= 0) return;
    setForm((prev) =>
      prev.targets.length <= 1
        ? prev
        : { ...prev, targets: prev.targets.filter((_, i) => i !== index) }
    );
  };

  const persistRecord = (status: "draft" | "generated") => {
    upsertSavedMergerDoc({
      id: docId,
      title: form.acquirer_name.trim()
        ? `Company Merger — ${form.acquirer_name.trim()}`
        : "Company Merger",
      acquirer_name: form.acquirer_name.trim() || "—",
      status,
      updated_at: new Date().toISOString(),
      data: { ...form, targets: activeTargets(form.targets) },
    });
  };

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      persistRecord("draft");
      toast(p("ड्राफ्ट सुरक्षित गरियो (My Document मा उपलब्ध)।", "Draft saved to My Documents."), "ok");
    } catch {
      toast(p("ड्राफ्ट सुरक्षित गर्न सकिएन।", "Could not save draft."), "warn");
    }
  };

  const generateDocx = async () => {
    const firstTargetName = form.targets[0]?.name.trim() ?? "";
    if (!form.acquirer_name.trim() || !form.acquirer_reg_no.trim() || !firstTargetName || !form.chairperson_name.trim()) {
      toast(
        p(
          "कृपया गाभ्ने कम्पनीको नाम/दर्ता नं., कम्तीमा एउटा गाभिने कम्पनीको नाम र अध्यक्षको नाम भर्नुहोस्।",
          "Please fill Acquirer Name/Reg. No., at least one Target Company Name, and Chairperson Name."
        ),
        "warn"
      );
      return;
    }

    setGenerating(true);
    try {
      const csrf = readCsrfCookie();
      const payload = { ...form, targets: activeTargets(form.targets) };
      const res = await fetch(apiUrl("/company-merger/generate"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const msg = err?.error?.message || `HTTP ${res.status}`;
        toast(p(`कागजात तयार गर्न सकिएन: ${msg}`, `Failed to generate document: ${msg}`), "warn");
        return;
      }

      persistRecord("generated");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeReg = form.acquirer_reg_no.trim().replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, "_");
      a.download = `Company_Merger_Pack_${safeReg || "doc"}.docx`;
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

  /* ── Shared Preview Card ────────────────────────────────────── */
  const previewCard = (
    <Card className="flex flex-col overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {([1, 2, 3, 4, 5, "all"] as const).map((tab) => (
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
            {p("स्क्रिन फिट", "Screen Fit")}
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
        </div>
      </div>
    </Card>
  );

  /* ── Read-Only View Mode (from My Document → View) ──────────── */
  if (viewOnly) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Btn size="sm" variant="ghost" icon="arrow-left" onClick={onExit}>
              {p("फर्कनुहोस्", "Back")}
            </Btn>
            <div>
              <h1 className="font-display text-[16px] font-extrabold text-[var(--ink)]">
                {p("कम्पनी गाभ्ने / मर्ज गर्ने — पूर्वावलोकन", "Company Merger — View")}
              </h1>
              <p className="text-[11.5px] text-[var(--ks-muted)]">{form.acquirer_name || "—"}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" variant="ghost" icon="pen" onClick={() => setViewOnly(false)}>
              {p("सम्पादन गर्नुहोस्", "Edit")}
            </Btn>
            <Btn size="sm" variant="primary" icon="download" disabled={generating} onClick={() => void generateDocx()}>
              {generating ? p("बन्दैछ…", "Generating…") : p("डाउनलोड .docx", "Download .docx")}
            </Btn>
          </div>
        </div>
        {previewCard}
      </div>
    );
  }

  /* ── Intro Screen ───────────────────────────────────────────── */
  if (showIntro) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Btn size="sm" variant="ghost" icon="arrow-left" onClick={onExit}>
            {p("सबै सेवामा फर्कनुहोस्", "Back to All Services")}
          </Btn>
          <Badge tone="ok">{p("कम्पनी ऐन २०६३ · मर्जर & दफा ५१(१)", "Companies Act 2063 · Merger & §51(1)")}</Badge>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl grad-fill text-white">
              <Icon n="layers" className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-[clamp(1.35rem,2.6vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
                {p("कम्पनी गाभ्ने / मर्ज गर्ने", "Company Merger")}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
                {p(
                  "कम्पनी ऐन, २०६३ तथा दफा ५१(१) बमोजिम पूरा ५-पृष्ठको आधिकारिक CAMIS मर्जर प्याक (Kalimati युनिकोड फन्टमा .docx डाउनलोड, प्रत्यक्ष पूर्वावलोकन र Import Company सहित)।",
                  "Complete 5-page Nepali Unicode CAMIS merger pack (Kalimati font, Companies Act 2063 & Section 51(1)) with Acquirer/Target Import Company, live A4 preview, and downloadable .docx."
                )}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-5">
            {[
              { n: "१", t: "निवेदन पत्र" },
              { n: "२", t: "संयुक्त बोर्ड बैठक" },
              { n: "३", t: "संचालक बैठक" },
              { n: "४", t: "साधारण सभा निर्णय" },
              { n: "५", t: "दफा ५१(१) लगत" },
            ].map((item) => (
              <div key={item.n} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 text-center">
                <div className="text-[11px] font-bold text-[var(--brand-fg)]">पृष्ठ {item.n}</div>
                <div className="mt-1 text-[12px] font-bold text-[var(--ink)]">{item.t}</div>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <ImportCompanyBar
              targetCount={form.targets.length}
              onAcquirer={(patch) => set(patch)}
              onTarget={updateTarget}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
            <span className="text-[12px] text-[var(--ks-muted)]">
              {p("चरणहरूः ४ · पृष्ठः ५ · फन्टः Kalimati (.docx)", "4 steps · 5 pages · Font: Kalimati (.docx)")}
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
              {p("कम्पनी गाभ्ने / मर्ज गर्ने", "Company Merger")}
            </h1>
            <p className="text-[11.5px] text-[var(--ks-muted)]">
              {p("कम्पनी ऐन, २०६३ · मर्जर & दफा ५१(१) · Kalimati", "Companies Act 2063 · Merger & §51(1) · Kalimati")}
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
                targetCount={form.targets.length}
                onAcquirer={(patch) => set(patch)}
                onTarget={updateTarget}
              />
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Acquirer Name * (acquirer_name)">
                  <input className={inputCls} value={form.acquirer_name} onChange={(e) => set({ acquirer_name: e.target.value })} />
                </Field>
                <Field label="Acquirer Address (acquirer_address)">
                  <input className={inputCls} value={form.acquirer_address} onChange={(e) => set({ acquirer_address: e.target.value })} />
                </Field>
                <Field label="Acquirer Reg. No. * (acquirer_reg_no)">
                  <input className={inputCls} value={form.acquirer_reg_no} onChange={(e) => set({ acquirer_reg_no: e.target.value })} />
                </Field>
                <Field label="Acquirer PAN (acquirer_pan)">
                  <input className={inputCls} value={form.acquirer_pan} onChange={(e) => set({ acquirer_pan: e.target.value })} />
                </Field>
                <Field label="Acquirer Contact (acquirer_contact)">
                  <input className={inputCls} value={form.acquirer_contact} onChange={(e) => set({ acquirer_contact: e.target.value })} />
                </Field>
                <Field label="OCR Address (ocr_address)">
                  <input className={inputCls} value={form.ocr_address} onChange={(e) => set({ ocr_address: e.target.value })} />
                </Field>
              </div>

              {/* Dynamic list of target companies — add/remove as many as needed */}
              <div className="space-y-3 rounded-xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[12.5px] font-bold text-[var(--ink)]">
                      {p("गाभिने कम्पनीहरू (Target Companies)", "Target Companies to Merge")}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ks-muted)]">
                      {p(
                        "जति धेरै कम्पनी गाभ्नुपर्ने हो, त्यति नै थप्न सकिन्छ — पहिलो कम्पनी अनिवार्य, बाँकी ऐच्छिक।",
                        "Add as many companies to merge as you need — the first is required, the rest are optional."
                      )}
                    </p>
                  </div>
                  <Badge tone="muted">
                    {form.targets.length} {p("कम्पनी", "companies")}
                  </Badge>
                </div>

                {form.targets.map((t, idx) => (
                  <div key={idx} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[12px] font-bold text-[var(--brand-fg)]">
                        {p(`गाभिने कम्पनी ${idx + 1}`, `Target Company ${idx + 1}`)}
                        {idx === 0 ? " *" : ""}
                      </p>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => removeTarget(idx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-semibold text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_55%,var(--line))] hover:text-[var(--crimson-fg)]"
                          aria-label={`remove-target-${idx + 1}`}
                        >
                          <Icon n="trash" className="h-3 w-3" />
                          {p("हटाउनुहोस्", "Remove")}
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={`Target Company ${idx + 1} Name${idx === 0 ? " *" : ""}`}>
                        <input
                          className={inputCls}
                          aria-label={`target-${idx + 1}-name`}
                          value={t.name}
                          onChange={(e) => updateTarget(idx, { name: e.target.value })}
                        />
                      </Field>
                      <Field label={`Target ${idx + 1} Address`}>
                        <input
                          className={inputCls}
                          aria-label={`target-${idx + 1}-address`}
                          value={t.address}
                          onChange={(e) => updateTarget(idx, { address: e.target.value })}
                        />
                      </Field>
                      <Field label={`Target ${idx + 1} Reg. No.`}>
                        <input
                          className={inputCls}
                          aria-label={`target-${idx + 1}-reg-no`}
                          value={t.reg_no}
                          onChange={(e) => updateTarget(idx, { reg_no: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>
                ))}

                <Btn
                  size="sm"
                  variant="outline"
                  icon="plus"
                  disabled={form.targets.length >= MAX_TARGETS}
                  onClick={addTarget}
                >
                  {p("अर्को कम्पनी थप्नुहोस्", "Add another company to merge")}
                </Btn>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Fiscal Year (fiscal_year)">
                  <input className={inputCls} value={form.fiscal_year} onChange={(e) => set({ fiscal_year: e.target.value })} />
                </Field>
                <Field label="Dispatch No. (dispatch_no)">
                  <input className={inputCls} value={form.dispatch_no} onChange={(e) => set({ dispatch_no: e.target.value })} />
                </Field>
                <Field label="Application Date (app_date)">
                  <input className={inputCls} value={form.app_date} onChange={(e) => set({ app_date: e.target.value })} />
                </Field>
                <Field label="Audit FY (audit_fy)">
                  <input className={inputCls} value={form.audit_fy} onChange={(e) => set({ audit_fy: e.target.value })} />
                </Field>
                <Field label="Next FY (next_fy)">
                  <input className={inputCls} value={form.next_fy} onChange={(e) => set({ next_fy: e.target.value })} />
                </Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Attorney Name (attorney_name)">
                <input className={inputCls} value={form.attorney_name} onChange={(e) => set({ attorney_name: e.target.value })} />
              </Field>
              <Field label="Chairperson Name * (chairperson_name)">
                <input className={inputCls} value={form.chairperson_name} onChange={(e) => set({ chairperson_name: e.target.value })} />
              </Field>
              <Field label="Chairperson Role (chairperson_role)">
                <input className={inputCls} value={form.chairperson_role} onChange={(e) => set({ chairperson_role: e.target.value })} />
              </Field>
              {form.targets.map((t, idx) => (
                <Fragment key={idx}>
                  <Field label={`Target ${idx + 1} Rep Name${t.name ? ` — ${t.name}` : ""}`}>
                    <input
                      className={inputCls}
                      aria-label={`target-${idx + 1}-rep-name`}
                      value={t.rep_name}
                      onChange={(e) => updateTarget(idx, { rep_name: e.target.value })}
                    />
                  </Field>
                  <Field label={`Target ${idx + 1} Rep Role`}>
                    <input
                      className={inputCls}
                      aria-label={`target-${idx + 1}-rep-role`}
                      value={t.rep_role}
                      onChange={(e) => updateTarget(idx, { rep_role: e.target.value })}
                    />
                  </Field>
                </Fragment>
              ))}
              <Field label="Joint Meeting Venue (joint_venue)">
                <input className={inputCls} value={form.joint_venue} onChange={(e) => set({ joint_venue: e.target.value })} />
              </Field>
              <Field label="Joint Meeting Date (joint_date)">
                <input className={inputCls} value={form.joint_date} onChange={(e) => set({ joint_date: e.target.value })} />
              </Field>
              <Field label="Joint Meeting Time (joint_time)">
                <input className={inputCls} value={form.joint_time} onChange={(e) => set({ joint_time: e.target.value })} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Board Meeting Date (board_date)">
                <input className={inputCls} value={form.board_date} onChange={(e) => set({ board_date: e.target.value })} />
              </Field>
              <Field label="Board Meeting Time (board_time)">
                <input className={inputCls} value={form.board_time} onChange={(e) => set({ board_time: e.target.value })} />
              </Field>
              <Field label="AGM/EGM Date (agm_date)">
                <input className={inputCls} value={form.agm_date} onChange={(e) => set({ agm_date: e.target.value })} />
              </Field>
              <Field label="AGM/EGM Time (agm_time)">
                <input className={inputCls} value={form.agm_time} onChange={(e) => set({ agm_time: e.target.value })} />
              </Field>
              <Field label="AGM/EGM Venue (agm_venue)">
                <input className={inputCls} value={form.agm_venue} onChange={(e) => set({ agm_venue: e.target.value })} />
              </Field>
              <Field label="Auditor Name (auditor_name)">
                <input className={inputCls} value={form.auditor_name} onChange={(e) => set({ auditor_name: e.target.value })} />
              </Field>
              <Field label="Merger Agreement Date (merger_agreement_date)">
                <input className={inputCls} value={form.merger_agreement_date} onChange={(e) => set({ merger_agreement_date: e.target.value })} />
              </Field>
              <Field label="Swap Ratio (swap_ratio)">
                <input className={inputCls} value={form.swap_ratio} onChange={(e) => set({ swap_ratio: e.target.value })} />
              </Field>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Authorized Capital (auth_capital)">
                <input className={inputCls} value={form.auth_capital} onChange={(e) => set({ auth_capital: e.target.value })} />
              </Field>
              <Field label="Authorized Shares (auth_shares)">
                <input className={inputCls} value={form.auth_shares} onChange={(e) => set({ auth_shares: e.target.value })} />
              </Field>
              <Field label="Issued Capital (issued_capital)">
                <input className={inputCls} value={form.issued_capital} onChange={(e) => set({ issued_capital: e.target.value })} />
              </Field>
              <Field label="Paid-up Capital (paid_capital)">
                <input className={inputCls} value={form.paid_capital} onChange={(e) => set({ paid_capital: e.target.value })} />
              </Field>
              <Field label="Per Share Value (per_share_val)">
                <input className={inputCls} value={form.per_share_val} onChange={(e) => set({ per_share_val: e.target.value })} />
              </Field>
              <Field label="Collected Amount (collected_amount)">
                <input className={inputCls} value={form.collected_amount} onChange={(e) => set({ collected_amount: e.target.value })} />
              </Field>
              <Field label="Pending Amount (pending_amount)">
                <input className={inputCls} value={form.pending_amount} onChange={(e) => set({ pending_amount: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Loan / Guarantee / Investment Note (loan_investment_note)">
                  <textarea rows={3} className={inputCls} value={form.loan_investment_note} onChange={(e) => set({ loan_investment_note: e.target.value })} />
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

        {showPreview && previewCard}
      </div>
    </div>
  );
}
