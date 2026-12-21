"use client";
/* ═══════════════════════════════════════════════════════════════
   Share Transfer Deed (शेयर हस्तान्तरण) — dedicated visitor-driven
   auto-generator for the official CAMIS Share Purchase & Sale
   suite, built as a 5-step wizard format process (स्टेपर +
   प्रगति पट्टी):

     चरण १ — कम्पनी विवरण          (company letterhead, filing,
                                    board/EGM/CAMIS metadata and
                                    the नियमावली amendment details)
     चरण २ — संचालकहरुको उपस्थिति   (dynamic directors list —
                                    name + position ONLY, printed
                                    in the board-minute table)
     चरण ३ — बेच्ने शेयरधनी         (dynamic sellers with kitta
                                    range, consideration & deed
                                    details)
     चरण ४ — किन्ने शेयरधनी र अन्य   (dynamic buyers, deed
                                    witnesses, the दफा ४६(१)
                                    updated share register rows
                                    with auto totals and the
                                    लगानीको श्रोत फारम rows)
     चरण ५ — समीक्षा र डाउनलोड      (review groups, pending-issue
                                    control + generate the .docx)

   The generated pack mirrors the CAMIS Share Purchase & Sale
   Dynamic Template — with the MULTI-SHAREHOLDER AUTO-GENERATION
   rule: when more than one shareholder sells or buys, an
   individual शेयर बिक्री निवेदन (per seller), दा.खा. निवेदन
   (per buyer) and शेयर बिक्री लिखत (per transfer pair) page is
   produced — plus the consolidated board-meeting call notice,
   board minute (संचालकहरुको उपस्थिति table with संचालकको नाम and
   संचालकको पद ONLY), नियमावली संशोधन EGM minute, CAMIS
   application, the अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को
   उपदफा १) and the लगानीको श्रोत फारम.

   • Live A4 preview mirrors the Kalimati .docx page for page,
     with Zoom In / Zoom Out (percentage) and Screen Fit
     (Fit to Screen / Fit Width) controls on the preview pane.
   • POST /api/v1/share-transfer-deed/generate → .docx download
   • Back button → All Services (both the Public Portal catalogue
     and the Visitor Dashboard's Generate Document picker)

   Self-contained screen: no other service card, wizard step,
   template or navigation flow is touched by anything here.
   ═══════════════════════════════════════════════════════════════ */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, inputCls } from "@/arena/components/ui";
import { apiUrl, readCsrfCookie } from "@/lib/api/client";
import { todayBs, formatBsFull, toNepaliDigits } from "@/lib/doc-engine";
import {
  useMyCompanies,
  useCompanyProfile,
  useTemplate,
  fetchShareTransferPreviewAny,
  type CompanyShareholder,
  type CompanyDirector,
} from "@/lib/api/doc-hooks";
import { PdfCanvasPreview } from "@/arena/components/pdf-canvas-preview";
import { DocxCanvasPreview } from "@/arena/components/docx-canvas-preview";

/* ═══════════════════════════════════════════════════════════════
   Types — the form contract (mirrors the CAMIS template's
   {{placeholders}}; arrays drive the multi-party pages)
   ═══════════════════════════════════════════════════════════════ */
interface DirectorRow { id: string; name: string; role: string; }

interface SellerRow {
  id: string;
  name: string; father: string; cit_no: string; cit_dist: string; address: string;
  age: string; phone: string;
  kitta_from: string; kitta_to: string; total_kitta: string; paid_amount: string;
  sale_amount: string; consideration_words: string;
  deed_date: string; deed_day: string; app_date: string;
}

interface BuyerRow {
  id: string;
  name: string; father: string; cit_no: string; cit_dist: string; address: string;
  age: string; phone: string; dakhil_app_date: string;
}

/* the vault shareholder row also carries num_shares / share_value (SELECT *) */
interface VaultShareholder extends CompanyShareholder {
  num_shares?: number | null;
  share_value?: number | null;
}

interface RegRow {
  id: string;
  name_address: string; father: string; cit_dist: string;
  kitta_from: string; kitta_to: string; total_kitta: string;
  paid: string; unpaid: string; reg_date: string; cancel_date: string; remarks: string;
}

interface InvRow {
  id: string;
  name: string; address_phone: string; security_type: string;
  amount: string; source: string; remarks: string;
}

type ScalarKey =
  | "company_name" | "registered_address" | "reg_number" | "pan_number" | "contact_no"
  | "fiscal_year" | "face_value"
  | "notice_dispatch_no" | "notice_date" | "board_meeting_date" | "board_meeting_time" | "egm_date"
  | "camis_dispatch_no" | "camis_app_date"
  | "chairperson_name" | "chairperson_role"
  | "moa_aoa_clause_no" | "old_clause_text" | "new_clause_text" | "amendment_reason"
  | "witness_1_name" | "witness_1_address" | "witness_2_name" | "witness_2_address";

interface StForm extends Record<ScalarKey, string> {
  directors: DirectorRow[];
  sellers: SellerRow[];
  buyers: BuyerRow[];
  register: RegRow[];
  invest: InvRow[];
}

type ListKey = "directors" | "sellers" | "buyers" | "register" | "invest";

/* stable row ids — new rows mount, existing rows never remount
   (the typing fix carries over to the dynamic party lists) */
let _uid = 0;
const uid = () => `r${++_uid}`;

const emptyDirector = (): DirectorRow => ({ id: uid(), name: "", role: "" });
const emptySeller = (): SellerRow => ({
  id: uid(), name: "", father: "", cit_no: "", cit_dist: "", address: "", age: "", phone: "",
  kitta_from: "", kitta_to: "", total_kitta: "", paid_amount: "",
  sale_amount: "", consideration_words: "", deed_date: formatBsFull(todayBs()), deed_day: "", app_date: formatBsFull(todayBs()),
});
const emptyBuyer = (): BuyerRow => ({
  id: uid(), name: "", father: "", cit_no: "", cit_dist: "", address: "", age: "",
  phone: "", dakhil_app_date: formatBsFull(todayBs()),
});
const emptyRegister = (): RegRow => ({
  id: uid(), name_address: "", father: "", cit_dist: "", kitta_from: "", kitta_to: "",
  total_kitta: "", paid: "", unpaid: "", reg_date: "", cancel_date: "", remarks: "",
});
const emptyInvest = (): InvRow => ({ id: uid(), name: "", address_phone: "", security_type: "", amount: "", source: "", remarks: "" });

/* ═══════════════════════════════════════════════════════════════
   The 5-step wizard format process (ढाँचा प्रक्रिया)
   ═══════════════════════════════════════════════════════════════ */
const STEP_META: { ne: string; en: string; icon: string }[] = [
  { ne: "कम्पनी विवरण", en: "Company & Filing", icon: "building" },
  { ne: "संचालकहरुको उपस्थिति", en: "Directors' Attendance", icon: "users" },
  { ne: "बेच्ने शेयरधनी", en: "Selling Shareholders", icon: "user-check" },
  { ne: "किन्ने शेयरधनी र अन्य", en: "Buyers, Register & Fund", icon: "layers" },
  { ne: "समीक्षा र डाउनलोड", en: "Review & Generate", icon: "clipboard-check" },
];
const STEP_COUNT = STEP_META.length;

/* ── preview font stack (Kalimati first, like the .docx) ─────── */
const PREVIEW_FONT = "Kalimati, 'Noto Sans Devanagari', 'Mangal', 'Devanagari Sangam MN', 'Nirmala UI', sans-serif";

/* fixed preview paper width (px) — the zoom / fit math anchor */
const PAPER_W = 620;

/* ── Nepali numeral helper ───────────────────────────────────── */
const devDigit = (n: number | string) => toNepaliDigits(String(n));

/* ── Nepali-digit aware number parsing + formatting (totals) ── */
const parseNum = (v: string): number | null => {
  const raw = String(v ?? "")
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .replace(/[^0-9.-]/g, "");
  if (raw === "" || raw === "-" || raw === ".") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};
const fmtNp = (n: number): string => toNepaliDigits(String(Math.round(n)));

/* ═══════════════════════════════════════════════════════════════
   Stable module-scope components — the typing fix
   ═══════════════════════════════════════════════════════════════
   Txt / Area / RowTxt / Section / Paper, the nine preview papers,
   the StepperBar and the review widgets all live at module scope
   (one stable identity for the whole session); the inputs read
   the live form binding through StCtx and the preview papers read
   an StView snapshot, so keystrokes only re-render — they never
   remount, and the caret never jumps or vanishes. */
const StCtx = createContext<{
  data: StForm;
  set: (patch: Partial<StForm>) => void;
  setRows: (key: ListKey, rows: StForm[ListKey]) => void;
  issueFor: (key: string) => string | undefined;
} | null>(null);

/* ── bound scalar input (module scope ⇒ no remount) ─────────── */
function Txt({ k, ph, className }: { k: ScalarKey; ph?: string; className?: string }) {
  const { data, set, issueFor } = useContext(StCtx)!;
  const issue = issueFor(k);
  return (
    <input
      id={`st-${k}`}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<StForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── bound scalar textarea (clause texts) ────────────────────── */
function Area({ k, ph, rows = 3 }: { k: ScalarKey; ph?: string; rows?: number }) {
  const { data, set, issueFor } = useContext(StCtx)!;
  const issue = issueFor(k);
  return (
    <textarea
      id={`st-${k}`}
      rows={rows}
      value={data[k]}
      onChange={(e) => set({ [k]: e.target.value } as Partial<StForm>)}
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)] resize-y leading-relaxed", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]")}
    />
  );
}

/* ── bound dynamic-row input (sellers / buyers / directors /
       register / invest) — keyed by stable row id ─────────────── */
function RowTxt({ list, rowId, field, ph, className }: {
  list: ListKey; rowId: string; field: string; ph?: string; className?: string;
}) {
  const { data, setRows, issueFor } = useContext(StCtx)!;
  const rows = data[list] as unknown as { id: string }[];
  const row = rows.find((r) => r.id === rowId);
  const value = row ? String((row as Record<string, string>)[field] ?? "") : "";
  const issue = issueFor(`${list}:${rowId}:${field}`);
  return (
    <input
      id={`st-${list}-${rowId}-${field}`}
      value={value}
      onChange={(e) =>
        setRows(list, rows.map((r) =>
          r.id === rowId ? ({ ...r, [field]: e.target.value } as { id: string }) : r
        ) as unknown as StForm[ListKey])
      }
      placeholder={ph}
      aria-invalid={!!issue}
      className={cn(inputCls, "bg-[var(--panel)]", issue && "border-[var(--crimson)] focus:border-[var(--crimson)]", className)}
    />
  );
}

/* ── pure preview helpers ─────────────────────────────────────── */
const orDots = (v: string) => (v ?? "").toString().trim() || "………";
const SIGN_DOTS = "..............................................";

interface StView { v: StViewData; }
interface StViewData {
  company_name: string; registered_address: string; reg_number: string; pan_number: string;
  contact_no: string; fiscal_year: string; face_value: string; notice_dispatch_no: string;
  notice_date: string; board_meeting_date: string; board_meeting_time: string; egm_date: string;
  camis_dispatch_no: string; camis_app_date: string; chairperson_name: string; chairperson_role: string;
  moa_aoa_clause_no: string; old_clause_text: string; new_clause_text: string; amendment_reason: string;
  witness_1_name: string; witness_1_address: string; witness_2_name: string; witness_2_address: string;
  directors: DirectorRow[]; sellers: SellerRow[]; buyers: BuyerRow[];
  register: RegRow[]; invest: InvRow[];
  total_kitta_all: string; total_paid_all: string; total_unpaid_all: string; total_invest_amount: string;
}
type StSeller = Omit<SellerRow, "id">;
type StBuyer = Omit<BuyerRow, "id">;

/* seller ↔ buyer transfer pairs — index-wise; a single seller
   selling to N buyers (or N sellers to one buyer) produces one
   deed per transfer item */
function makePairs(sellers: SellerRow[], buyers: BuyerRow[]): { seller: SellerRow; buyer: BuyerRow; i: number }[] {
  const n = Math.max(sellers.length, buyers.length);
  return Array.from({ length: n }, (_, i) => ({
    seller: sellers[Math.min(i, sellers.length - 1)],
    buyer: buyers[Math.min(i, buyers.length - 1)],
    i,
  }));
}

/* ── one side of a signature pair (module scope ⇒ stable) ───── */
function SignSide({ head, lines }: { head: string; lines: string[] }) {
  return (
    <div className="font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
      {head && <p>{head}</p>}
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

/* ── the CAMIS 4-line letterhead (name / ministry / address /
       reg-PAN-contact) with the template's double rule ────────── */
function Letterhead({ v }: { v: StView }) {
  const d = v.v;
  return (
    <div className="text-center">
      <p className="font-bold" style={{ fontSize: 15 }}>{orDots(d.company_name)}</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 9.5 }}>(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)</p>
      <p className="mt-0.5 font-bold" style={{ fontSize: 10 }}>{`ठेगानाः ${orDots(d.registered_address)}`}</p>
      <p className="mt-0.5" style={{ fontSize: 9 }}>
        {`कम्पनी दर्ता नं. ${orDots(d.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(d.pan_number)} | सम्पर्कः ${orDots(d.contact_no)}`}
      </p>
      <div className="mt-1.5 border-b-[3px] border-double border-black" />
    </div>
  );
}

/* ── centered heading (bold + underlined) + optional sub-line ── */
function CenteredHeading({ main, sub }: { main: string; sub?: string }) {
  return (
    <>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>{main}</p>
      {sub && <p className="mt-[2px] text-center font-bold" style={{ fontSize: 9.5 }}>{sub}</p>}
    </>
  );
}

/* ── justified body paragraph (preview) ──────────────────────── */
const Body = ({ children, mt = true }: { children: React.ReactNode; mt?: boolean }) => (
  <p className={cn("text-justify", mt && "mt-2")} style={{ fontSize: 10, lineHeight: 1.65 }}>{children}</p>
);

/* ═══ preview १ — शेयर बिक्री निवेदन (per seller) ═════════════ */
function SellerApprovalPaper({ v, seller, buyer }: { v: StView; seller: StSeller; buyer: StBuyer }) {
  const d = v.v;
  return (
    <div>
      <p className="text-right font-bold" style={{ fontSize: 10 }}>{`मितिः ${orDots(seller.app_date)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् संचालकज्यू / अध्यक्षज्यू,</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{orDots(d.company_name)},</p>
      <p style={{ fontSize: 10.5 }}>{orDots(d.registered_address)}</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11.5 }}>
        विषयः मेरो नामको शेयर बिक्री हस्तान्तरण गर्न स्वीकृति पाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा म निवेदक ${orDots(seller.name)} (बाबु/पतिको नामः ${orDots(seller.father)}, ना.प्र.प.नं.ः ${orDots(seller.cit_no)}, जिल्लाः ${orDots(seller.cit_dist)}, स्थायी ठेगानाः ${orDots(seller.address)}) को नाममा यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को संस्थापक शेयरमध्ये कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (प्रति कित्ता रू. ${orDots(d.face_value)}/– का दरले चुक्ता मूल्य रू. ${orDots(seller.paid_amount)}/–) शेयर कायम रहेकोमा मेरो व्यक्तिगत एवं घरायसी कारणले उक्त शेयर बिक्री गर्नुपर्ने भएकोले कम्पनी ऐन, २०६३ तथा कम्पनीको नियमावली बमोजिम खरीदकर्ता श्री ${orDots(buyer.name)} (ठेगानाः ${orDots(buyer.address)}, ना.प्र.प.नं.ः ${orDots(buyer.cit_no)}, जिल्लाः ${orDots(buyer.cit_dist)}) लाई रू. ${orDots(seller.sale_amount)}/– मा बिक्री हस्तान्तरण गर्न स्वीकृति प्रदान गरिदिनुहुन सादर निवेदन गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. शेयर बिक्रीकर्ता तथा खरीदकर्ताको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. सक्कल शेयर प्रमाणपत्रको प्रतिलिपि – १ थान ।</p>
      <SignPair
        left={{ head: "औंठा छापः", lines: ["[ दायाँ ]          [ बायाँ ]"] }}
        right={{
          head: "निवेदक (शेयर बिक्रीकर्ता),",
          lines: [`नामः ${orDots(seller.name)}`, `ठेगानाः ${orDots(seller.address)}`, `सम्पर्क नं.ः ${orDots(seller.phone)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview २ — दा.खा. निवेदन (per buyer) ═══════════════════ */
function DakhilKharejPaper({ v, seller, buyer }: { v: StView; seller: StSeller; buyer: StBuyer }) {
  const d = v.v;
  return (
    <div>
      <p className="text-right font-bold" style={{ fontSize: 10 }}>{`मितिः ${orDots(buyer.dakhil_app_date)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् संचालकज्यू / अध्यक्षज्यू,</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{orDots(d.company_name)},</p>
      <p style={{ fontSize: 10.5 }}>{orDots(d.registered_address)}</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11.5 }}>
        विषयः खरीद गरेको शेयर दाखिल खारेज (दा.खा.) गरी शेयरवालाको दर्ता किताबमा नाम दर्ता गरिपाउँ भन्ने बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) का शेयरधनी श्री ${orDots(seller.name)} को नाममा दर्ता कायम रहेको कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (भुक्तानी भएको रू. ${orDots(seller.paid_amount)}/–) शेयर मैले मिति ${orDots(seller.deed_date)} को शेयर बिक्री लिखत (हस्तान्तरण लिखत) मार्फत रू. ${orDots(seller.sale_amount)}/– मा खरीद गरिलिएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा कम्पनीको नियमावली बमोजिम बिक्रीकर्ताको नामबाट खारेज गरी म खरीदकर्ता ${orDots(buyer.name)} (बाबु/पतिको नामः ${orDots(buyer.father)}, ना.प्र.प.नं.ः ${orDots(buyer.cit_no)}, जिल्लाः ${orDots(buyer.cit_dist)}, ठेगानाः ${orDots(buyer.address)}) को नाममा दाखिल खारेज (दा.खा.) गरी शेयरवालाको दर्ता किताबमा अद्यावधिक गरिदिनुहुन र सोको विवरण CAMIS प्रणालीमा समेत अद्यावधिक गरिदिनुहुन सादर निवेदन गर्दछु ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. शेयर बिक्री लिखत (हस्तान्तरण लिखत) को सक्कल – १ थान ।</p>
      <p style={{ fontSize: 10 }}>२. खरीदकर्ताको नागरिकता प्रमाणपत्र तथा लगानीको श्रोत फारम – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>३. दा.खा. दस्तुर भुक्तानी रसिद – १ थान ।</p>
      <SignPair
        left={{ head: "औंठा छापः", lines: ["[ दायाँ ]          [ बायाँ ]"] }}
        right={{
          head: "निवेदक (शेयर खरीदकर्ता),",
          lines: [`नामः ${orDots(buyer.name)}`, `ठेगानाः ${orDots(buyer.address)}`, `सम्पर्क नं.ः ${orDots(buyer.phone)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ३ — शेयर बिक्री लिखत (per transfer pair) ════════ */
function DeedPaper({ v, seller, buyer }: { v: StView; seller: StSeller; buyer: StBuyer }) {
  const d = v.v;
  return (
    <div>
      <CenteredHeading main="शेयर बिक्री लिखत (हस्तान्तरण लिखत)" sub="(कम्पनी ऐन, २०६३ को दफा ४२ तथा कम्पनी नियमावली, २०६४ बमोजिम)" />
      <Body>
        {`लिखितम् धनीको नाम ${orDots(buyer.address)} बस्ने श्री ${orDots(buyer.father)} को छोरा/छोरी/पत्नी (ना.प्र.प.नं. ${orDots(buyer.cit_no)}, जिल्ला ${orDots(buyer.cit_dist)}) वर्ष ${orDots(buyer.age)} को श्री ${orDots(buyer.name)} (यसपछि "खरीदकर्ता" भनिएको) आगे ${orDots(seller.address)} बस्ने श्री ${orDots(seller.father)} को छोरा/छोरी/पत्नी (ना.प्र.प.नं. ${orDots(seller.cit_no)}, जिल्ला ${orDots(seller.cit_dist)}) वर्ष ${orDots(seller.age)} को श्री ${orDots(seller.name)} (यसपछि "बिक्रीकर्ता" भनिएको) ले यो शेयर बिक्री लिखत लेखी सहीछाप गरी दिएको व्यहोरा के छ भनेः`}
      </Body>
      <Body>
        {`कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर, काठमाडौंमा दर्ता नं. ${orDots(d.reg_number)} मा दर्ता रहेको ${orDots(d.company_name)} (ठेगानाः ${orDots(d.registered_address)}) मा म बिक्रीकर्ताको नाममा दर्ता कायम रहेको प्रति शेयर अंकित मूल्य रू. ${orDots(d.face_value)}/– दरको कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (चुक्ता पूँजी रू. ${orDots(seller.paid_amount)}/–) शेयर मेरो घर व्यवहार चलाउन रकमको आवश्यकता परेकोले आजका मितिमा तपाईं खरीदकर्ता श्री ${orDots(buyer.name)} लाई आपसी सहमतिमा जम्मा रू. ${orDots(seller.sale_amount)}/– (अक्षरेपीः ${orDots(seller.consideration_words)}) मा बिक्री गरी उक्त सम्पूर्ण बिक्री रकम नगद/बैंक मार्फत बुझिलिएँ ।`}
      </Body>
      <Body>
        {`आजका मितिदेखि उक्त कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता शेयरमा मेरो कुनै हक, स्वामित्व वा दाबी रहने छैन । कम्पनीको शेयरवालाको दर्ता किताब र CAMIS प्रणालीमा मेरो नाम खारेज गरी तपाईं खरीदकर्ताको नाममा दाखिल खारेज (दा.खा.) गरिदिनुभएमा मेरो पूर्ण मञ्जुरी छ भनी साक्षीहरुको रोहवरमा दुवै पक्षले राजीखुशीसाथ सहीछाप गरिदियौं ।`}
      </Body>
      <SignPair
        left={{
          head: "बिक्रीकर्ताको सहीछाप (दायाँ/बायाँ औंठा छाप):",
          lines: [`नामः ${orDots(seller.name)}`, `ना.प्र.नं.ः ${orDots(seller.cit_no)}`],
        }}
        right={{
          head: "खरीदकर्ताको सहीछाप (दायाँ/बायाँ औंठा छाप):",
          lines: [`नामः ${orDots(buyer.name)}`, `ना.प्र.नं.ः ${orDots(buyer.cit_no)}`],
        }}
      />
      <p className="mt-4 font-bold" style={{ fontSize: 10 }}>साक्षीहरुः</p>
      <p style={{ fontSize: 10 }}>{`१. नामः ${orDots(d.witness_1_name)}, ठेगानाः ${orDots(d.witness_1_address)} — सहीः ..............................`}</p>
      <p style={{ fontSize: 10 }}>{`२. नामः ${orDots(d.witness_2_name)}, ठेगानाः ${orDots(d.witness_2_address)} — सहीः ..............................`}</p>
      <p className="mt-3 text-center font-bold" style={{ fontSize: 11 }}>{`इति सम्वत् ${orDots(seller.deed_date)} गते रोज ${orDots(seller.deed_day)} शुभम् ।`}</p>
    </div>
  );
}

/* ═══ preview ४ — संचालक समितिको बैठक आह्वान ═════════════════ */
function BoardCallPaper({ v }: { v: StView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.notice_dispatch_no)}  |  मितिः ${orDots(d.notice_date)}`}
      </p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 12.5 }}>संचालक समितिको बैठक आह्वान सम्बन्धी सूचना</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् संचालकज्यूहरु,</p>
      <p className="font-bold" style={{ fontSize: 10.5 }}>{`${orDots(d.company_name)}, ${orDots(d.registered_address)} ।`}</p>
      <Body>
        कम्पनी ऐन, २०६३ तथा यस कम्पनीको नियमावलीको व्यवस्था बमोजिम शेयर बिक्री स्वीकृति, शेयर दाखिल खारेज (दा.खा.), शेयरवालाको दर्ता किताब अद्यावधिक तथा नियमावली संशोधन सम्बन्धी विशेष साधारण सभा बोलाउने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>बैठक बस्ने विवरणः</p>
      <p style={{ fontSize: 10 }}>{`• बैठक मितिः ${orDots(d.board_meeting_date)}`}</p>
      <p style={{ fontSize: 10 }}>{`• समयः ${orDots(d.board_meeting_time)}`}</p>
      <p style={{ fontSize: 10 }}>{`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(d.registered_address)}`}</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>छलफलका विषयहरु (Agenda):</p>
      <p style={{ fontSize: 10 }}>१. शेयरधनीको शेयर बिक्री स्वीकृति तथा खरीदकर्ताको नाममा शेयर दाखिल खारेज (दा.खा.) गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>२. शेयरवालाको दर्ता किताब (दफा ४६) र लगानीको श्रोत फारम स्वीकृत गरी CAMIS मा पेश गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>३. शेयर संरचना परिवर्तन अनुसार कम्पनीको नियमावली संशोधन गर्न विशेष साधारण सभा आह्वान गर्ने सम्बन्धमा ।</p>
      <p style={{ fontSize: 10 }}>४. विविध ।</p>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "बैठक आह्वान गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ५ — संचालक समितिको बैठकको निर्णय (माइन्युट) ═══
   संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद — exactly as the CAMIS template prints it. */
function BoardMinutePaper({ v }: { v: StView }) {
  const d = v.v;
  const pairs = makePairs(d.sellers, d.buyers);
  const multi = pairs.length > 1;
  const first = pairs[0];
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="संचालक समितिको बैठकको निर्णय (माइन्युट)" sub="(शेयर खरिद बिक्री स्वीकृति, दाखिल खारेज तथा CAMIS अद्यावधिक सम्बन्धी)" />
      <Body>
        {`आज मिति ${orDots(d.board_meeting_date)} गते समय ${orDots(d.board_meeting_time)} बजे यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>संचालकहरुको उपस्थितिः</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9.5 }}>
        <tbody>
          <tr>
            <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको नाम</td>
            <td className="w-1/2 border border-black px-1.5 py-[3px] text-center font-bold" style={{ background: "#F1F5F9" }}>संचालकको पद</td>
          </tr>
          {d.directors.map((dr) => (
            <tr key={dr.id}>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.name)}</td>
              <td className="border border-black px-1.5 py-[3px]">{orDots(dr.role)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 font-bold" style={{ fontSize: 10.5 }}>निर्णयहरुः</p>
      {!multi ? (
        <Body>
          {`प्रस्ताव नं. १ (शेयर बिक्री स्वीकृति तथा दाखिल खारेज सम्बन्धी): यस कम्पनीका शेयरधनी श्री ${orDots(first.seller.name)} ले आफ्नो नामको कित्ता नं. ${orDots(first.seller.kitta_from)} देखि ${orDots(first.seller.kitta_to)} सम्म जम्मा ${orDots(first.seller.total_kitta)} कित्ता (चुक्ता रू. ${orDots(first.seller.paid_amount)}/–) शेयर श्री ${orDots(first.buyer.name)} लाई बिक्री गर्न स्वीकृति माग गर्नुभएको र खरीदकर्ता श्री ${orDots(first.buyer.name)} ले मिति ${orDots(first.seller.deed_date)} को शेयर बिक्री लिखत सहित दाखिल खारेज (दा.खा.) गरिपाउँ भनी निवेदन पेश गर्नुभएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा नियमावली बमोजिम बिक्रीकर्ताको नामबाट खारेज गरी खरीदकर्ता श्री ${orDots(first.buyer.name)} को नाममा दाखिल खारेज (दा.खा.) गर्ने निर्णय पारित गरियो ।`}
        </Body>
      ) : (
        <>
          <Body>
            {`प्रस्ताव नं. १ (शेयर बिक्री स्वीकृति तथा दाखिल खारेज सम्बन्धी): यस कम्पनीका शेयरधनीहरुबाट देहाय बमोजिमका शेयर बिक्री स्वीकृति तथा दा.खा. निवेदनहरु पेश भएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा नियमावली बमोजिम देहायका सम्पूर्ण हस्तान्तरण विवरणअनुसार बिक्रीकर्ताको नामबाट खारेज गरी सम्बन्धित खरीदकर्ताका नाममा दाखिल खारेज (दा.खा.) गर्ने निर्णय पारित गरियोः`}
          </Body>
          <div className="mt-1 space-y-1 text-justify" style={{ fontSize: 9.5, lineHeight: 1.55 }}>
            {pairs.map((pr, i) => (
              <p key={pr.i}>{`${devDigit(i + 1)}. श्री ${orDots(pr.seller.name)} — कित्ता नं. ${orDots(pr.seller.kitta_from)} देखि ${orDots(pr.seller.kitta_to)} सम्म जम्मा ${orDots(pr.seller.total_kitta)} कित्ता (चुक्ता रू. ${orDots(pr.seller.paid_amount)}/–) → खरीदकर्ता श्री ${orDots(pr.buyer.name)} ।`}</p>
            ))}
          </div>
        </>
      )}
      <Body>
        प्रस्ताव नं. २ (शेयरवालाको दर्ता किताब तथा लगानीको श्रोत स्वीकृति): शेयर दाखिल खारेज भएपश्चात् अद्यावधिक गरिएको शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १ बमोजिम) तथा खरीदकर्ताको लगानीको श्रोत फारम स्वीकृत गर्ने निर्णय गरियो ।
      </Body>
      <Body>
        {`प्रस्ताव नं. ३ (नियमावली संशोधनको लागि विशेष साधारण सभा तथा अख्तियारी): शेयर स्वामित्व विवरण अद्यावधिक गर्न कम्पनीको नियमावली संशोधन गर्नुपर्ने भएकोले मिति ${orDots(d.egm_date)} गते विशेष साधारण सभा बोलाउने तथा कम्पनी रजिष्ट्रारको कार्यालयको CAMIS अनलाइन प्रणालीमा शेयर लगत, दा.खा. विवरण र नियमावली संशोधन पेश गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.board_meeting_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ६ — नियमावली संशोधन EGM माइन्युट ════════════════ */
function EgmMinutePaper({ v }: { v: StView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <CenteredHeading main="विशेष साधारण सभाको निर्णय (नियमावली संशोधन माइन्युट)" sub="(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव)" />
      <Body>
        {`आज मिति ${orDots(d.egm_date)} गते का दिन यस ${orDots(d.company_name)} को कार्यालय ${orDots(d.registered_address)} मा ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा शेयर खरिद बिक्री एवं दाखिल खारेज पश्चात् कायम हुन आएको शेयरधनीहरुको विवरण अनुसार कम्पनीको नियमावली, २०६४ को दफा ${orDots(d.moa_aoa_clause_no)} संशोधन गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरियो ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>नियमावली संशोधनको तुलनात्मक तालिका (महलवारी विवरण):</p>
      <table className="mt-1 w-full border-collapse" style={{ fontSize: 9 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className="w-[16%] border border-black px-1.5 py-[4px] text-center font-bold">नियमावली दफा</td>
            <td className="w-[28%] border border-black px-1.5 py-[4px] text-center font-bold">साबिकको व्यवस्था</td>
            <td className="w-[28%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गरिएको व्यवस्था</td>
            <td className="w-[28%] border border-black px-1.5 py-[4px] text-center font-bold">संशोधन गर्नुपर्नाको कारण</td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-[5px] text-center">{`दफा ${orDots(d.moa_aoa_clause_no)}`}</td>
            <td className="border border-black px-1.5 py-[5px] text-justify">{orDots(d.old_clause_text)}</td>
            <td className="border border-black px-1.5 py-[5px] text-justify">{orDots(d.new_clause_text)}</td>
            <td className="border border-black px-1.5 py-[5px] text-justify">{orDots(d.amendment_reason)}</td>
          </tr>
        </tbody>
      </table>
      <Body>
        {`उपर्युक्त बमोजिम संशोधित नियमावली कम्पनी ऐन, २०६३ को दफा २१ बमोजिम अभिलेखन एवं स्वीकृतिको लागि कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गर्न ${orDots(d.chairperson_role)} श्री ${orDots(d.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय पारित गरियो ।`}
      </Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निर्णय प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.egm_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ७ — CAMIS मा पेश गर्ने निवेदन पत्र ═══════════════ */
function CamisApplicationPaper({ v }: { v: StView }) {
  const d = v.v;
  return (
    <div>
      <Letterhead v={v} />
      <p className="mt-2 text-right font-bold" style={{ fontSize: 9.5 }}>
        {`पत्र संख्याः ${orDots(d.fiscal_year)}  |  चलानी नं.ः ${orDots(d.camis_dispatch_no)}  |  मितिः ${orDots(d.camis_app_date)}`}
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>श्रीमान् रजिष्ट्रारज्यू,</p>
      <p style={{ fontSize: 10.5 }}>कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),</p>
      <p style={{ fontSize: 10.5 }}>त्रिपुरेश्वर, काठमाडौं ।</p>
      <p className="mt-2 text-center font-bold underline" style={{ fontSize: 11 }}>
        विषयः शेयर खरिद बिक्री, दाखिल खारेज (दा.खा.), अद्यावधिक शेयर लगत, लगानीको श्रोत तथा नियमावली संशोधन CAMIS मा पेश गरिएको बारे ।
      </p>
      <p className="mt-2 font-bold" style={{ fontSize: 10.5 }}>महोदय,</p>
      <Body>
        {`उपर्युक्त सम्बन्धमा कम्पनी ऐन, २०६३ को दफा २१, ४२, ४६ तथा ५१ बमोजिम यस ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)}, ठेगानाः ${orDots(d.registered_address)}) का शेयरधनीको शेयर खरिद बिक्री हस्तान्तरण, दाखिल खारेज (दा.खा.), अद्यावधिक शेयरवालाको दर्ता किताब, खरीदकर्ताको लगानीको श्रोत फारम तथा नियमावली संशोधन सम्बन्धी निर्णयहरु CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको व्यहोरा अनुरोध छ ।`}
      </Body>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>संलग्न कागजातहरुः</p>
      <p style={{ fontSize: 10 }}>१. शेयर बिक्रीकर्ताको निवेदन तथा खरीदकर्ताको दाखिल खारेज (दा.खा.) निवेदन – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>२. सक्कल शेयर बिक्री लिखत (हस्तान्तरण लिखत) – १ थान ।</p>
      <p style={{ fontSize: 10 }}>३. संचालक समितिको बैठक आह्वान तथा शेयर दा.खा. सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>४. नियमावली संशोधन सम्बन्धी विशेष साधारण सभाको माइन्युट तथा संशोधन विवरण – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>५. अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६) तथा लगानीको श्रोत फारम – १/१ थान ।</p>
      <p style={{ fontSize: 10 }}>६. बिक्रीकर्ता तथा खरीदकर्ताको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।</p>
      <Body>तसर्थ, CAMIS प्रणालीमा पेश गरिएका विवरणहरु अभिलेखमा जनाई नियमानुसार स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।</Body>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "निवेदक / प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `पदः ${orDots(d.chairperson_role)}`, orDots(d.company_name)],
        }}
      />
    </div>
  );
}

/* ═══ preview ८ — अद्यावधिक शेयरवालाको दर्ता किताब ४६(१) ══════ */
function RegisterPaper({ v }: { v: StView }) {
  const d = v.v;
  const W = ["4.5%", "15%", "11%", "10%", "6%", "6%", "6.5%", "9.5%", "9.5%", "7.5%", "7.5%", "7%"];
  const hd = "border border-black px-[2px] py-[3px] text-center font-bold leading-[1.25]";
  const td = "border border-black px-[2px] py-[3px] leading-[1.25]";
  return (
    <div>
      <p className="text-right" style={{ fontSize: 9.5 }}>दफा ४६ को उपदफा १ सँग सम्बन्धित</p>
      <p className="mt-1 text-center font-bold" style={{ fontSize: 12 }}>{`${orDots(d.company_name)} (${orDots(d.reg_number)})`}</p>
      <p className="text-center font-bold" style={{ fontSize: 10 }}>{orDots(d.registered_address)}</p>
      <p className="text-center font-bold underline" style={{ fontSize: 12 }}>अद्यावधिक शेयरवालाको दर्ता किताब</p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 6.4 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className={hd} rowSpan={2}>सि.नं.</td>
            <td className={hd} rowSpan={2}>शेयरधनीको / डिविन्चरवालाको नाम तथा ठेगाना</td>
            <td className={hd} rowSpan={2}>बाबु वा पतिको नाम</td>
            <td className={hd} rowSpan={2}>ना.प्र.प.नं. र जिल्ला</td>
            <td className={hd} colSpan={3}>शेयर संख्या कि. नं.</td>
            <td className={hd} rowSpan={2}>भुक्तानी भएको रु</td>
            <td className={hd} rowSpan={2}>भुक्तानी हुन बाँकी रु.</td>
            <td className={hd} rowSpan={2}>शेयरधनीको रुपमा नाम दर्ता भएको मिति</td>
            <td className={hd} rowSpan={2}>शेयरधनीको नाम खारेज भएको मिति</td>
            <td className={hd} rowSpan={2}>शेयरधनीको शेषपछिको हकदार / कैफियत</td>
          </tr>
          <tr style={{ background: "#F1F5F9" }}>
            <td className={hd}>देखि</td>
            <td className={hd}>सम्म</td>
            <td className={hd}>जम्मा थान</td>
          </tr>
          {d.register.map((r, i) => (
            <tr key={r.id}>
              <td className={cn(td, "text-center")}>{devDigit(i + 1)}</td>
              <td className={td}>{orDots(r.name_address)}</td>
              <td className={td}>{orDots(r.father)}</td>
              <td className={td}>{orDots(r.cit_dist)}</td>
              <td className={cn(td, "text-center")}>{orDots(r.kitta_from)}</td>
              <td className={cn(td, "text-center")}>{orDots(r.kitta_to)}</td>
              <td className={cn(td, "text-center")}>{orDots(r.total_kitta)}</td>
              <td className={cn(td, "text-right")}>{orDots(r.paid)}</td>
              <td className={cn(td, "text-right")}>{orDots(r.unpaid)}</td>
              <td className={cn(td, "text-center")}>{orDots(r.reg_date)}</td>
              <td className={cn(td, "text-center")}>{orDots(r.cancel_date)}</td>
              <td className={td}>{orDots(r.remarks)}</td>
            </tr>
          ))}
          <tr style={{ background: "#F1F5F9" }}>
            <td className={cn(hd)} colSpan={6}>जम्मा कायम शेयर</td>
            <td className={cn(hd)}>{orDots(d.total_kitta_all)}</td>
            <td className={cn(hd)}>{orDots(d.total_paid_all)}</td>
            <td className={cn(hd)}>{orDots(d.total_unpaid_all)}</td>
            <td className={cn(hd)} colSpan={3}></td>
          </tr>
        </tbody>
      </table>
      <SignPair
        left={{ head: "", lines: ["(कम्पनीको छाप)"] }}
        right={{
          head: "प्रमाणित गर्ने,",
          lines: [`नामः ${orDots(d.chairperson_name)}`, `दर्जाः ${orDots(d.chairperson_role)}`, `मितिः ${orDots(d.camis_app_date)}`],
        }}
      />
    </div>
  );
}

/* ═══ preview ९ — लगानीको श्रोत फारम ══════════════════════════ */
function InvestFormPaper({ v }: { v: StView }) {
  const d = v.v;
  const hd = "border border-black px-1 py-[3px] text-center font-bold leading-[1.25]";
  const td = "border border-black px-1 py-[3px] leading-[1.3]";
  return (
    <div>
      <p className="text-center font-bold underline" style={{ fontSize: 12.5 }}>लगानीको श्रोत फारम</p>
      <p className="mt-2 font-bold" style={{ fontSize: 10 }}>{`कम्पनीको नामः ${orDots(d.company_name)} (दर्ता नं. ${orDots(d.reg_number)})`}</p>
      <p className="font-bold" style={{ fontSize: 10 }}>{`ठेगानाः ${orDots(d.registered_address)}`}</p>
      <table className="mt-2 w-full border-collapse" style={{ fontSize: 8.5 }}>
        <tbody>
          <tr style={{ background: "#F1F5F9" }}>
            <td className={cn(hd, "w-[6%]")}>क्र स</td>
            <td className={cn(hd, "w-[18%]")}>लगानीकर्ताको नाम</td>
            <td className={cn(hd, "w-[20%]")}>स्थायी बसोवास ठेगाना / फोन नं</td>
            <td className={cn(hd, "w-[13%]")}>धितोपत्रको किसिम</td>
            <td className={cn(hd, "w-[13%]")}>लगानी रकम</td>
            <td className={cn(hd, "w-[18%]")}>लगानीको श्रोत</td>
            <td className={cn(hd, "w-[12%]")}>कैफियत</td>
          </tr>
          {d.invest.map((r, i) => (
            <tr key={r.id}>
              <td className={cn(td, "text-center")}>{devDigit(i + 1)}</td>
              <td className={td}>{orDots(r.name)}</td>
              <td className={td}>{orDots(r.address_phone)}</td>
              <td className={td}>{orDots(r.security_type)}</td>
              <td className={cn(td, "text-right")}>{orDots(r.amount)}</td>
              <td className={td}>{orDots(r.source)}</td>
              <td className={td}>{orDots(r.remarks)}</td>
            </tr>
          ))}
          <tr style={{ background: "#F1F5F9" }}>
            <td className={cn(hd)} colSpan={4}>जम्मा लगानी रकम</td>
            <td className={cn(hd)}>{orDots(d.total_invest_amount)}</td>
            <td className={cn(hd)} colSpan={2}></td>
          </tr>
        </tbody>
      </table>
      <div className="mt-5 font-bold leading-relaxed" style={{ fontSize: 9.5 }}>
        <p>प्रमाणित गर्नेको दस्तखतः</p>
        <p className="mt-1.5">/ &nbsp; /</p>
        <p className="mt-1">{SIGN_DOTS}</p>
        <p className="mt-0.5">{`नामः ${orDots(d.chairperson_name)}`}</p>
        <p className="mt-0.5">{`दर्जाः ${orDots(d.chairperson_role)}`}</p>
        <p className="mt-0.5">{`मितिः ${orDots(d.camis_app_date)}`}</p>
        <p className="mt-0.5">कम्पनीको छापः ..............................</p>
      </div>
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

/* ── dynamic row card header (number chip + title + remove) ─── */
function RowCard({ no, title, onRemove, canRemove, children, tone = "brand" }: {
  no: number; title: string; onRemove: () => void; canRemove: boolean;
  children: React.ReactNode; tone?: "brand" | "admin";
}) {
  const { p , openServicePaywall} = useApp();
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--panel)_60%,transparent)] p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className={cn(
            "flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold text-white",
            tone === "brand" ? "grad-fill" : "bg-[var(--admin)]"
          )}>{devDigit(no)}</span>
          <p className="font-display text-[12.5px] font-bold text-[var(--ink)]">{title}</p>
        </span>
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={p("हटाउनुहोस्", "Remove")}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_45%,var(--line))] hover:text-[var(--crimson)] disabled:pointer-events-none disabled:opacity-40"
        >
          <Icon n="trash" className="h-3.5 w-3.5" />
        </button>
      </div>
      {children}
    </div>
  );
}

/* ── "+ Add" row button ─────────────────────────────────────── */
function AddRowBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] px-3 py-2.5 text-[12px] font-bold text-[var(--brand-fg)] transition-all duration-300 hover:-translate-y-px hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)]"
    >
      <Icon n="plus" className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════
   StepperBar — the 5-pill format process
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
                    /* a pill never shrinks below circle + label — the nowrap
                       label would otherwise paint outside its background */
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
                      /* mobile: label only on the active chip — keeps the row compact;
                         sm and up every chip keeps its full label like before */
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
   Component — the 5-step wizard
   ═══════════════════════════════════════════════════════════════ */
export default function ShareTransferDeed({
  onExit,
}: {
  onExit: () => void;
}) {
  const { p, toast, navigate, openServicePaywall} = useApp();

  const [data, setData] = useState<StForm>(() => ({
    company_name: "",
    registered_address: "",
    reg_number: "",
    pan_number: "",
    contact_no: "",
    fiscal_year: "२०८२/०८३",
    face_value: "१००",
    notice_dispatch_no: "",
    notice_date: formatBsFull(todayBs()),
    board_meeting_date: formatBsFull(todayBs()),
    board_meeting_time: "बिहान ११:०० बजे",
    egm_date: formatBsFull(todayBs()),
    camis_dispatch_no: "",
    camis_app_date: formatBsFull(todayBs()),
    chairperson_name: "",
    chairperson_role: "अध्यक्ष",
    moa_aoa_clause_no: "",
    old_clause_text: "",
    new_clause_text: "",
    amendment_reason: "",
    witness_1_name: "",
    witness_1_address: "",
    witness_2_name: "",
    witness_2_address: "",
    directors: [emptyDirector()],
    sellers: [emptySeller()],
    buyers: [emptyBuyer()],
    register: [emptyRegister(), emptyRegister()],
    invest: [emptyInvest()],
  }));

  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);

  /* ── wizard state (the format process) ────────────────────── */
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const stepperRef = useRef<HTMLDivElement>(null);

  /* ── approved official master template (Admin Console → Document
        Templates). When attached, the live preview and generation
        render FROM this master DOCX instead of the built-in layout. ── */
  const tplQ = useTemplate("share-transfer", { published: true });
  const masterSpec = tplQ.data?.status === "approved" ? (tplQ.data.spec?.masterDocx ?? null) : null;
  const isMaster = !!masterSpec;

  /* ── live preview zoom & screen-fit state ─────────────────── */
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<"custom" | "width" | "screen">("custom");
  const paneRef = useRef<HTMLDivElement>(null);

  /* ── official master preview state (server-rendered) ──────── */
  const [masterUrl, setMasterUrl] = useState<string | null>(null);
  const [masterDocxUrl, setMasterDocxUrl] = useState<string | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterError, setMasterError] = useState("");
  const [previewRetry, setPreviewRetry] = useState(0);
  const masterUrlRef = useRef<string | null>(null);
  const masterDocxUrlRef = useRef<string | null>(null);
  const masterSeq = useRef(0);

  /* ── Import Company state ─────────────────────────────────── */
  const companiesQ = useMyCompanies();
  const companies = companiesQ.data ?? [];
  const [selCompanyId, setSelCompanyId] = useState("");
  const [pendingImport, setPendingImport] = useState(false);
  const profileQ = useCompanyProfile(selCompanyId || null);

  const set = (patch: Partial<StForm>) => setData((d) => ({ ...d, ...patch }));
  const setRows = (key: ListKey, rows: StForm[ListKey]) =>
    setData((d) => ({ ...d, [key]: rows }));

  /* ── dynamic row mutators ─────────────────────────────────── */
  const addDirector = () => setRows("directors", [...data.directors, emptyDirector()]);
  const addSeller = () => setRows("sellers", [...data.sellers, emptySeller()]);
  const addBuyer = () => setRows("buyers", [...data.buyers, emptyBuyer()]);
  const addRegister = () => setRows("register", [...data.register, emptyRegister()]);
  const addInvest = () => setRows("invest", [...data.invest, emptyInvest()]);

  /* ── Import Company: pre-fill the company identity, chairperson,
        directors, shareholders (sellers), buyer and witnesses from the
        saved company profile. All fields stay editable afterwards. ── */
  const applyCompanyImport = useCallback((profile: {
    company: {
      id: string; name_en: string; name_ne: string | null; registration_no: string | null;
      pan_vat_no: string | null; municipality: string | null; ward_no: number | null;
      street_address: string | null; district?: string | null; province?: string | null;
      fiscal_year?: string | null;
    };
    shareholders?: VaultShareholder[];
    directors?: CompanyDirector[];
  }) => {
    const c = profile.company;
    const composedAddress = [
      c.municipality ? `${c.municipality}${c.ward_no != null ? `-${c.ward_no}` : ""}` : "",
      c.district && !c.municipality ? c.district : "",
      c.street_address ?? "",
    ].filter(Boolean).join(", ") || [c.district, c.province].filter(Boolean).join(", ");
    const dirs = profile.directors ?? [];
    const shs = profile.shareholders ?? [];
    const addressOf = (value?: string | null) => (value ?? "").trim() || composedAddress;
    const dev = (n: number | null | undefined) => (n != null && n > 0 ? toNepaliDigits(String(n)) : "");
    const sellerFrom = (x: VaultShareholder): SellerRow => ({
      ...emptySeller(),
      name: x.full_name ?? "",
      cit_no: x.citizenship_no ?? "",
      address: addressOf(x.address),
      total_kitta: dev(x.num_shares),
      paid_amount: dev(x.share_value),
    });
    const buyerFrom = (x?: VaultShareholder): BuyerRow => ({
      ...emptyBuyer(),
      name: x?.full_name ?? "",
      cit_no: x?.citizenship_no ?? "",
      address: addressOf(x?.address),
    });
    const witnessPool = [
      ...dirs.map((d) => ({ name: d.full_name ?? "", address: addressOf(d.address) })),
      ...shs.map((s) => ({ name: s.full_name ?? "", address: addressOf(s.address) })),
    ].filter((w) => w.name.trim() !== "");
    const witness1 = witnessPool[0];
    const witness2 = witnessPool[1];
    setData((d) => ({
      ...d,
      company_name: (c.name_ne || c.name_en) || d.company_name,
      registered_address: composedAddress || d.registered_address,
      reg_number: c.registration_no || d.reg_number,
      pan_number: c.pan_vat_no || d.pan_number,
      contact_no: dirs[0]?.phone || d.contact_no,
      fiscal_year: c.fiscal_year || d.fiscal_year,
      chairperson_name: dirs[0]?.full_name || d.chairperson_name,
      chairperson_role: dirs[0]?.position || d.chairperson_role,
      witness_1_name: witness1?.name || d.witness_1_name,
      witness_1_address: witness1?.address || composedAddress || d.witness_1_address,
      witness_2_name: witness2?.name || d.witness_2_name,
      witness_2_address: witness2?.address || composedAddress || d.witness_2_address,
      directors: dirs.length > 0
        ? dirs.map((x) => ({ id: uid(), name: x.full_name ?? "", role: x.position ?? "" }))
        : d.directors,
      /* first shareholder defaults to the seller, the second to the buyer;
         both addresses fall back to the registered office when missing */
      sellers: shs.length > 0
        ? [sellerFrom(shs[0])]
        : d.sellers.map((s, i) => (i === 0 ? { ...s, address: s.address.trim() || composedAddress } : s)),
      buyers: shs.length > 1
        ? [buyerFrom(shs[1])]
        : d.buyers.map((b, i) => (i === 0 ? { ...b, address: b.address.trim() || composedAddress } : b)),
    }));
    toast(p("कम्पनी आयात भयो — विवरण जाँच्नुहोस् र आवश्यक परे सम्पादन गर्नुहोस्", "Company imported — review & edit anything"), "ok");
  }, [p, toast]);

  /* auto-apply as soon as the selected company's profile loads */
  useEffect(() => {
    if (!pendingImport || !profileQ.data) return;
    if (profileQ.data.company.id !== selCompanyId) return;
    setPendingImport(false);
    applyCompanyImport(profileQ.data);
  }, [pendingImport, profileQ.data, selCompanyId, applyCompanyImport]);

  const selectCompany = (id: string) => {
    setSelCompanyId(id);
    if (!id) { setPendingImport(false); return; }
    if (profileQ.data && profileQ.data.company.id === id) {
      setPendingImport(false);
      applyCompanyImport(profileQ.data);
      return;
    }
    setPendingImport(true);
  };

  /* derive the दफा ४६(१) register rows from the parties — an
     editable starting point (sellers get खारेज मिति, buyers get
     दर्ता मिति, kitta range flows from the paired seller) */
  const fillRegisterFromParties = () => {
    const pairs = makePairs(data.sellers, data.buyers);
    const rows: RegRow[] = [];
    for (const s of data.sellers) {
      rows.push({
        id: uid(), name_address: `${s.name.trim()}${s.address.trim() ? ", " + s.address.trim() : ""}`,
        father: s.father, cit_dist: `${s.cit_no}${s.cit_dist ? (s.cit_no ? ", " : "") + s.cit_dist : ""}`,
        kitta_from: s.kitta_from, kitta_to: s.kitta_to, total_kitta: s.total_kitta,
        paid: s.paid_amount, unpaid: "", reg_date: "", cancel_date: s.deed_date,
        remarks: "स्वीकृत बिक्री — दा.खा.",
      });
    }
    for (const pr of pairs) {
      const b = pr.buyer;
      rows.push({
        id: uid(), name_address: `${b.name.trim()}${b.address.trim() ? ", " + b.address.trim() : ""}`,
        father: b.father, cit_dist: `${b.cit_no}${b.cit_dist ? (b.cit_no ? ", " : "") + b.cit_dist : ""}`,
        kitta_from: pr.seller.kitta_from, kitta_to: pr.seller.kitta_to, total_kitta: pr.seller.total_kitta,
        paid: pr.seller.sale_amount || pr.seller.paid_amount, unpaid: "",
        reg_date: b.dakhil_app_date, cancel_date: "",
        remarks: "नयाँ शेयरधनी — दा.खा. दर्ता",
      });
    }
    if (rows.length) {
      setRows("register", rows);
      toast(p("पक्षहरुबाट दर्ता किताबका लाइनहरु भरियो — अब मिलाएर सम्पादन गर्नुहोस्", "Register rows derived from the parties — edit to fine-tune"), "ok");
    }
  };

  /* ── auto totals (दर्ता किताब + लगानी श्रोत) ──────────────── */
  const totals = useMemo(() => {
    const sum = (list: RegRow[] | InvRow[], f: (r: RegRow | InvRow) => string) => {
      let any = false, acc = 0;
      for (const r of list) {
        const n = parseNum(f(r));
        if (n !== null) { any = true; acc += n; }
      }
      return any ? fmtNp(acc) : "";
    };
    return {
      total_kitta_all: sum(data.register, (r) => (r as RegRow).total_kitta),
      total_paid_all: sum(data.register, (r) => (r as RegRow).paid),
      total_unpaid_all: sum(data.register, (r) => (r as RegRow).unpaid),
      total_invest_amount: sum(data.invest, (r) => (r as InvRow).amount),
    };
  }, [data.register, data.invest]);

  /* ── validation (per-step + full) ─────────────────────────── */
  const stepIssues = useMemo<{ key: string; msg: string }[]>(() => {
    const list: { key: string; msg: string }[] = [];
    /* चरण १ — company & filing */
    if (!data.company_name.trim()) list.push({ key: "company_name", msg: p("कम्पनीको नाम आवश्यक छ", "Company name is required") });
    if (!data.reg_number.trim()) list.push({ key: "reg_number", msg: p("कम्पनी दर्ता नं. आवश्यक छ", "Registration no. is required") });
    if (!data.chairperson_name.trim()) list.push({ key: "chairperson_name", msg: p("अध्यक्ष / हस्ताक्षरकर्ताको नाम आवश्यक छ", "Chairperson / signatory name is required") });
    /* चरण २ — directors */
    if (!data.directors.some((d) => d.name.trim()))
      list.push({ key: `directors:${data.directors[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक संचालकको नाम आवश्यक छ", "At least one director name is required") });
    /* चरण ३ — sellers */
    if (!data.sellers.some((s) => s.name.trim()))
      list.push({ key: `sellers:${data.sellers[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक बिक्रीकर्ताको नाम आवश्यक छ", "At least one seller name is required") });
    /* चरण ४ — buyers */
    if (!data.buyers.some((b) => b.name.trim()))
      list.push({ key: `buyers:${data.buyers[0]?.id ?? ""}:name`, msg: p("कम्तीमा एक खरीदकर्ताको नाम आवश्यक छ", "At least one buyer name is required") });
    return list;
  }, [data, p]);

  /* which step owns an issue key (for the review "Go" jumps) */
  const stepForKey = (key: string): number => {
    if (key.startsWith("directors:")) return 2;
    if (key.startsWith("sellers:")) return 3;
    if (key.startsWith("buyers:") || key.startsWith("register:") || key.startsWith("invest:")) return 4;
    if (key.startsWith("witness")) return 4;
    return 1;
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
    document.getElementById(`st-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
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

  /* ── form payload shared by generation and live preview ──── */
  const payload = useMemo(() => ({
    company_name: data.company_name, registered_address: data.registered_address,
    reg_number: data.reg_number, pan_number: data.pan_number, contact_no: data.contact_no,
    fiscal_year: data.fiscal_year, face_value: data.face_value,
    notice_dispatch_no: data.notice_dispatch_no, notice_date: data.notice_date,
    board_meeting_date: data.board_meeting_date, board_meeting_time: data.board_meeting_time,
    egm_date: data.egm_date, camis_dispatch_no: data.camis_dispatch_no, camis_app_date: data.camis_app_date,
    chairperson_name: data.chairperson_name, chairperson_role: data.chairperson_role,
    moa_aoa_clause_no: data.moa_aoa_clause_no, old_clause_text: data.old_clause_text,
    new_clause_text: data.new_clause_text, amendment_reason: data.amendment_reason,
    witness_1_name: data.witness_1_name, witness_1_address: data.witness_1_address,
    witness_2_name: data.witness_2_name, witness_2_address: data.witness_2_address,
    directors: data.directors.map(({ id: _id, ...r }) => r),
    sellers: data.sellers.map(({ id: _id, ...r }) => r),
    buyers: data.buyers.map(({ id: _id, ...r }) => r),
    register: data.register.map(({ id: _id, ...r }) => r),
    invest: data.invest.map(({ id: _id, ...r }) => r),
    total_kitta_all: totals.total_kitta_all,
    total_paid_all: totals.total_paid_all,
    total_unpaid_all: totals.total_unpaid_all,
    total_invest_amount: totals.total_invest_amount,
  }), [data, totals]);

  /* ── render the official master DOCX for live preview ─────── */
  useEffect(() => {
    if (!isMaster) return;
    const seq = ++masterSeq.current;
    const timer = window.setTimeout(async () => {
      setMasterBusy(true);
      setMasterError("");
      try {
        const preview = await fetchShareTransferPreviewAny(payload);
        if (seq !== masterSeq.current) {
          URL.revokeObjectURL(preview.url);
          return;
        }
        if (preview.kind === "pdf") {
          if (masterUrlRef.current) URL.revokeObjectURL(masterUrlRef.current);
          if (masterDocxUrlRef.current) { URL.revokeObjectURL(masterDocxUrlRef.current); masterDocxUrlRef.current = null; }
          masterUrlRef.current = preview.url;
          setMasterUrl(preview.url);
          setMasterDocxUrl(null);
        } else {
          if (masterDocxUrlRef.current) URL.revokeObjectURL(masterDocxUrlRef.current);
          if (masterUrlRef.current) { URL.revokeObjectURL(masterUrlRef.current); masterUrlRef.current = null; }
          masterDocxUrlRef.current = preview.url;
          setMasterDocxUrl(preview.url);
          setMasterUrl(null);
        }
      } catch (e) {
        if (seq !== masterSeq.current) return;
        setMasterError(e instanceof Error ? e.message : "Preview failed");
      } finally {
        if (seq === masterSeq.current) setMasterBusy(false);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isMaster, masterSpec?.masterVersion, masterSpec?.r2Key, payload, previewRetry]);

  useEffect(() => () => {
    if (masterUrlRef.current) URL.revokeObjectURL(masterUrlRef.current);
    if (masterDocxUrlRef.current) URL.revokeObjectURL(masterDocxUrlRef.current);
  }, []);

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
      const res = await fetch(apiUrl("/share-transfer-deed/generate"), {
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
          openServicePaywall({ slug: "share-transfer", amount: j402.error.details.amount_npr ?? 0, title: "Share Transfer Deed", titleNe: "शेयर हस्तान्तरण पत्र" });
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
      const name = m ? decodeURIComponent(m[1]) : "Share_Transfer_Deed_Pack.docx";
      const url = URL.createObjectURL(blob);
      setResult({ url, name, size: blob.size });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(p("शेयर हस्तान्तरण प्याक तयार भयो — डाउनलोड सुरु भयो", "Share transfer pack ready — download started"), "ok");
    } catch {
      toast(p("सर्भरसँग जडान भएन — पुनः प्रयास गर्नुहोस्", "Cannot reach the server — please try again"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /* snapshot handed to the stable module-level preview papers */
  const view: StView = {
    v: {
      company_name: data.company_name, registered_address: data.registered_address,
      reg_number: data.reg_number, pan_number: data.pan_number, contact_no: data.contact_no,
      fiscal_year: data.fiscal_year, face_value: data.face_value,
      notice_dispatch_no: data.notice_dispatch_no, notice_date: data.notice_date,
      board_meeting_date: data.board_meeting_date, board_meeting_time: data.board_meeting_time,
      egm_date: data.egm_date, camis_dispatch_no: data.camis_dispatch_no, camis_app_date: data.camis_app_date,
      chairperson_name: data.chairperson_name, chairperson_role: data.chairperson_role,
      moa_aoa_clause_no: data.moa_aoa_clause_no, old_clause_text: data.old_clause_text,
      new_clause_text: data.new_clause_text, amendment_reason: data.amendment_reason,
      witness_1_name: data.witness_1_name, witness_1_address: data.witness_1_address,
      witness_2_name: data.witness_2_name, witness_2_address: data.witness_2_address,
      directors: data.directors, sellers: data.sellers, buyers: data.buyers,
      register: data.register, invest: data.invest,
      ...totals,
    },
  };
  const pairs = makePairs(data.sellers, data.buyers);
  const paperCount = data.sellers.length + data.buyers.length + pairs.length + 6;
  const multiParty = data.sellers.length > 1 || data.buyers.length > 1 || pairs.length > 1;
  const pct = Math.round((step / STEP_COUNT) * 100);
  const cur = STEP_META[step - 1];

  /* the documents this service prints (step १ overview + labels) */
  const packDocs: [string, string][] = [
    [p("शेयर बिक्री निवेदन", "Share sale approval application"), p("प्रत्येक बिक्रीकर्ताको छुट्टै पृष्ठ", "One page per seller")],
    [p("दा.खा. निवेदन", "Dakhil Kharej application"), p("प्रत्येक खरीदकर्ताको छुट्टै पृष्ठ", "One page per buyer")],
    [p("शेयर बिक्री लिखत (हस्तान्तरण लिखत)", "Share sale deed (transfer deed)"), p("कम्पनी ऐन, २०६३ दफा ४२ — प्रत्येक हस्तान्तरणको छुट्टै पृष्ठ", "Companies Act 2063 §42 — one page per transfer")],
    [p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), p("मिति / समय / स्थान + एजेन्डा १–४", "Date / time / venue + agenda 1–4")],
    [p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), p("संचालकहरुको उपस्थिति (नाम + पद) तालिका + प्रस्ताव १–३", "Directors' attendance (name + position) table + proposals 1–3")],
    [p("नियमावली संशोधन विशेष साधारण सभा माइन्युट", "Articles amendment EGM minute"), p("दफा २१ बमोजिम तुलनात्मक तालिकासहित", "Per §21 with the comparative table")],
    [p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), p("संलग्न सूची १–६ सहित", "With the attachments list 1–6")],
    [p("अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)", "Updated shareholder register §46(1)"), p("१२-महले तालिका + जम्मा लाइन", "12-column table + totals row")],
    [p("लगानीको श्रोत फारम", "Source of fund form"), p("लगानीकर्ता तालिका + जम्मा लगानी", "Investor table + total investment")],
  ];

  /* the ordered preview pages (per-party pages expand automatically) */
  const previewPages: { label: string; el: React.ReactNode }[] = [
    ...data.sellers.map((s, i) => ({
      label: p(`शेयर बिक्री निवेदन — बिक्रीकर्ता ${devDigit(i + 1)}`, `Share sale application — seller ${i + 1}`),
      el: <SellerApprovalPaper v={view} seller={s} buyer={pairs[Math.min(i, pairs.length - 1)]?.buyer ?? data.buyers[0]} />,
    })),
    ...data.buyers.map((b, i) => ({
      label: p(`दा.खा. निवेदन — खरीदकर्ता ${devDigit(i + 1)}`, `Dakhil kharej application — buyer ${i + 1}`),
      el: <DakhilKharejPaper v={view} seller={pairs[Math.min(i, pairs.length - 1)]?.seller ?? data.sellers[0]} buyer={b} />,
    })),
    ...pairs.map((pr, i) => ({
      label: p(`शेयर बिक्री लिखत — हस्तान्तरण ${devDigit(i + 1)}`, `Share sale deed — transfer ${i + 1}`),
      el: <DeedPaper v={view} seller={pr.seller} buyer={pr.buyer} />,
    })),
    { label: p("संचालक समितिको बैठक आह्वान", "Board meeting call notice"), el: <BoardCallPaper v={view} /> },
    { label: p("संचालक समितिको बैठकको निर्णय (माइन्युट)", "Board meeting minute"), el: <BoardMinutePaper v={view} /> },
    { label: p("नियमावली संशोधन विशेष साधारण सभा माइन्युट", "Articles amendment EGM minute"), el: <EgmMinutePaper v={view} /> },
    { label: p("कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र", "Registrar (CAMIS) application"), el: <CamisApplicationPaper v={view} /> },
    { label: p("अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)", "Updated shareholder register §46(1)"), el: <RegisterPaper v={view} /> },
    { label: p("लगानीको श्रोत फारम", "Source of fund form"), el: <InvestFormPaper v={view} /> },
  ];

  /* ── render ───────────────────────────────────────────────── */
  return (
    <StCtx.Provider value={{ data, set, setRows, issueFor }}>
      <style>{`
@keyframes stStepIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.st-step-anim{animation:stStepIn .38s cubic-bezier(.22,.8,.32,1) both}
@media (prefers-reduced-motion:reduce){.st-step-anim{animation:none}}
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
            {p("शेयर हस्तान्तरण लिखत प्याक", "Share Transfer Deed Pack")}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone="brand">{p("शेयर प्याक", "Share pack")}</Badge>
            <Badge tone="brand">Kalimati Unicode</Badge>
            <span className="flex items-center gap-1"><Icon n="layers" className="h-3.5 w-3.5" />{`${p("पृष्ठको प्याक", "page pack")}: ${devDigit(paperCount)}`}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{p("७ मिनेट", "7 min")}</span>
            {multiParty && (
              <Badge tone="ok">{p("बहु-शेयरधनी स्वतः प्याक", "Multi-shareholder auto-pack")}</Badge>
            )}
          </p>
        </div>
      </div>

      {/* the 5-step format process — stepper + प्रगति bar */}
      <div ref={stepperRef} className="scroll-mt-24">
        <Card className="p-4 sm:p-5">
          <StepperBar step={step} maxStep={maxStep} onGo={goTo} />
        </Card>
      </div>

      {/* step panel + live preview */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* ── left: the current step ── */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <div key={step} className="st-step-anim space-y-4">

            {/* ═══ चरण १ — कम्पनी विवरण ═══ */}
            {step === 1 && (
              <>
                <Section icon="building" title={p("कम्पनी, दर्ता तथा फाइलिङ विवरण", "Company, Registration & Filing Metadata")}
                  sub={p("लेटरहेड, चलानी र बैठक/सभा मितिहरु यहीँबाट छापिन्छन् ।", "Feeds the letterheads, dispatch lines and the meeting/EGM dates.")}>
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
                  <p className="flex items-start gap-1.5 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-[var(--ink-soft)]">
                    <Icon n="sparkles" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                    {p("एक भन्दा बढी शेयरधनी बेच्ने वा किन्ने भए प्रत्येक पक्षका लागि छुट्टै निवेदन र लिखत पृष्ठ स्वतः बन्छन् ।",
                      "More than one shareholder selling or buying? Individual applications and deed pages are auto-generated per party.")}
                  </p>
                </Section>

                {/* Import Company — auto-fill from the system records */}
                <Section icon="building" title={p("कम्पनी आयात गर्नुहोस् (Import Company)", "Import Company")}
                  sub={p("दर्ता भएको कम्पनी छान्नुहोस् — कम्पनीको नाम, दर्ता नं., PAN, ठेगाना, संचालक, शेयरधनी, साक्षी तथा बेच्ने/किन्ने पक्षको विवरण स्वतः भरिन्छ । सबै विवरण पछि सम्पादन गर्न मिल्छ ।", "Pick a registered company — the name, reg. no., PAN, addresses, directors, shareholders, witnesses and party details auto-fill. Everything stays editable.")}>
                  {companiesQ.isLoading ? (
                    <p className="text-[12px] text-[var(--ks-muted)]">{p("कम्पनीहरू लोड हुँदैछन्…", "Loading companies…")}</p>
                  ) : companies.length > 0 ? (
                    <>
                      <select
                        aria-label={p("कम्पनी छान्नुहोस्", "Select company")}
                        value={selCompanyId}
                        onChange={(e) => selectCompany(e.target.value)}
                        className={cn(inputCls, "bg-[var(--panel)]")}
                      >
                        <option value="">{p("कम्पनी छान्नुहोस्…", "Choose a company…")}</option>
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name_ne || c.name_en}{c.registration_no ? ` — ${c.registration_no}` : ""}
                          </option>
                        ))}
                      </select>
                      {pendingImport && profileQ.isFetching && (
                        <p className="text-[11px] text-[var(--ks-muted)]">{p("कम्पनीको विवरण लोड हुँदैछ…", "Loading company details…")}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-[12px] text-[var(--ks-muted)]">
                      {p("कुनै सुरक्षित कम्पनी भेटिएन — तल म्यानुअल रूपमा भर्नुहोस्, वा ", "No saved companies found — fill manually below, or ")}
                      <button type="button" onClick={() => navigate("/app/companies")} className="font-bold text-[var(--brand-fg)] underline underline-offset-2">
                        {p("मेरा कम्पनीहरू", "My Companies")}
                      </button>
                      {p(" मा गएर थप्नुहोस् ।", " to add one.")}
                    </p>
                  )}
                </Section>

                <Section icon="building" title={p("कम्पनी, दर्ता तथा फाइलिङ विवरण", "Company, Registration & Filing Metadata")}
                  sub={p("लेटरहेड, डिस्प्याच लाइन तथा बैठक/विशेष सभा मिति यहाँबाट तय हुन्छन् ।", "Feeds the letterheads, dispatch lines and the meeting/EGM dates.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("कम्पनीको नाम", "Company name")} required>
                      <Txt k="company_name" ph="नेहा टेक प्रा. लि." />
                    </Field>
                    <Field label={p("रजिष्टर्ड ठेगाना", "Registered address")}>
                      <Txt k="registered_address" ph="काठमाडौं महानगरपालिका-१०, बानेश्वर" />
                    </Field>
                    <Field label={p("कम्पनी दर्ता नं.", "Registration no.")} required>
                      <Txt k="reg_number" ph="२५४५६७/०७८/०७९" />
                    </Field>
                    <Field label={p("स्थायी लेखा नं. (PAN)", "PAN no.")}>
                      <Txt k="pan_number" ph="६०१२३४५६७" />
                    </Field>
                    <Field label={p("सम्पर्क नं.", "Contact no.")}>
                      <Txt k="contact_no" ph="०१-४४६६७७ / ९८४१२३४५६७" />
                    </Field>
                    <Field label={p("आर्थिक वर्ष (पत्र संख्या)", "Fiscal year (letter ref.)")}>
                      <Txt k="fiscal_year" ph="२०८२/०८३" />
                    </Field>
                    <Field label={p("शेयरको अंकित मूल्य (रू.)", "Face value (Rs.)")}
                      hint={p("प्रति कित्ताको अंकित मूल्य ।", "Par value per share.")}>
                      <Txt k="face_value" ph="१००" />
                    </Field>
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको नाम", "Chairperson / signatory name")} required>
                      <Txt k="chairperson_name" ph="नेहा शर्मा" />
                    </Field>
                    <Field label={p("अध्यक्ष / हस्ताक्षरकर्ताको पद", "Chairperson / signatory role")}>
                      <Txt k="chairperson_role" ph="अध्यक्ष" />
                    </Field>
                  </div>
                </Section>

                <Section icon="calendar-check" title={p("बैठक, सभा तथा चलानी विवरण", "Board, EGM & Dispatch Details")}
                  sub={p("बैठक आह्वान, माइन्युट, EGM र CAMIS निवेदनमा छापिन्छ ।", "Prints in the meeting call, minutes, EGM and CAMIS application.")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("सूचना चलानी नं.", "Notice dispatch no.")}>
                      <Txt k="notice_dispatch_no" ph="११२३" />
                    </Field>
                    <Field label={p("सूचना मिति", "Notice date")}
                      hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                      <Txt k="notice_date" ph="२०८२ साल मंसिर १०" />
                    </Field>
                    <Field label={p("बैठक मिति", "Board meeting date")}>
                      <Txt k="board_meeting_date" ph="२०८२ साल मंसिर १५" />
                    </Field>
                    <Field label={p("बैठक समय", "Board meeting time")}>
                      <Txt k="board_meeting_time" ph="बिहान ११:०० बजे" />
                    </Field>
                    <Field label={p("विशेष साधारण सभा (EGM) मिति", "EGM date")}>
                      <Txt k="egm_date" ph="२०८२ साल पुस ५" />
                    </Field>
                    <Field label={p("CAMIS चलानी नं.", "CAMIS dispatch no.")}>
                      <Txt k="camis_dispatch_no" ph="११४५" />
                    </Field>
                    <Field label={p("CAMIS निवेदन मिति", "CAMIS application date")}>
                      <Txt k="camis_app_date" ph="२०८२ साल पुस ७" />
                    </Field>
                  </div>
                </Section>

                <Section icon="file-edit" title={p("नियमावली संशोधन विवरण", "Articles of Association Amendment")}
                  sub={p("EGM माइन्युटको तुलनात्मक तालिकामा छापिन्छ (कम्पनी ऐन, २०६३ दफा २१) ।", "Prints in the EGM minute's comparative table (Companies Act 2063 §21).")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={p("संशोधन गर्नुपर्ने दफा नं.", "Clause no. to amend")}>
                      <Txt k="moa_aoa_clause_no" ph="१४" />
                    </Field>
                  </div>
                  <Field label={p("साबिकको व्यवस्था (पूरा पाठ)", "Old clause text (full)")}>
                    <Area k="old_clause_text" ph="कम्पनीको अधिकृत पूँजी रू. …… हुनेछ, जुन …… कित्ता शेयरमा बाँडिएको हुनेछ ।" rows={2} />
                  </Field>
                  <Field label={p("संशोधन गरिएको व्यवस्था (पूरा पाठ)", "New clause text (full)")}>
                    <Area k="new_clause_text" ph="कम्पनीको अधिकृत पूँजी रू. …… हुनेछ, जुन …… कित्ता शेयरमा बाँडिएको हुनेछ ।" rows={2} />
                  </Field>
                  <Field label={p("संशोधन गर्नुपर्ने कारण", "Amendment reason")}>
                    <Area k="amendment_reason" ph="शेयर हस्तान्तरण पश्चात् शेयर संरचना अद्यावधिक गर्न आवश्यक भएकोले ।" rows={2} />
                  </Field>
                </Section>
              </>
            )}

            {/* ═══ चरण २ — संचालकहरुको उपस्थिति ═══ */}
            {step === 2 && (
              <Section icon="users" title={p("संचालकहरुको विवरण / उपस्थिति", "Board of Directors Attendance")}
                sub={p("बोर्ड माइन्युटको उपस्थिति तालिकामा संचालकको नाम र पद मात्र छापिन्छ ।", "The board minute's attendance table prints ONLY each director's name and position.")}>
                <div className="space-y-3">
                  {data.directors.map((dr, i) => (
                    <RowCard key={dr.id} no={i + 1} title={p(`संचालक ${devDigit(i + 1)}`, `Director ${i + 1}`)}
                      onRemove={() => setRows("directors", data.directors.filter((r) => r.id !== dr.id))}
                      canRemove={data.directors.length > 1}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("संचालकको नाम", "Director name")} required>
                          <RowTxt list="directors" rowId={dr.id} field="name" ph="राम बहादुर थापा" />
                        </Field>
                        <Field label={p("संचालकको पद", "Director position")}>
                          <RowTxt list="directors" rowId={dr.id} field="role" ph="अध्यक्ष / प्रबन्ध निर्देशक" />
                        </Field>
                      </div>
                    </RowCard>
                  ))}
                  <AddRowBtn label={p("संचालक थप्नुहोस्", "+ Add Director")} onClick={addDirector} />
                </div>
              </Section>
            )}

            {/* ═══ चरण ३ — बेच्ने शेयरधनी ═══ */}
            {step === 3 && (
              <Section icon="user-check" title={p("शेयर बेच्न खोज्ने शेयरधनीहरुको विवरण", "Selling Shareholders Details")}
                sub={p("प्रत्येक बिक्रीकर्ताको निवेदन र लिखत छुट्टै पृष्ठमा बन्छ ।", "Each seller gets their own approval application and deed page.")}>
                <div className="space-y-3">
                  {data.sellers.map((s, i) => (
                    <RowCard key={s.id} no={i + 1} title={p(`बिक्रीकर्ता ${devDigit(i + 1)}`, `Seller ${i + 1}`)}
                      onRemove={() => setRows("sellers", data.sellers.filter((r) => r.id !== s.id))}
                      canRemove={data.sellers.length > 1}>
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("व्यक्तिगत विवरण", "Personal details")}</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("बिक्रीकर्ताको नाम", "Seller name")} required>
                          <RowTxt list="sellers" rowId={s.id} field="name" ph="हरि शर्मा" />
                        </Field>
                        <Field label={p("बाबु / पतिको नाम", "Father / husband name")}>
                          <RowTxt list="sellers" rowId={s.id} field="father" ph="गोपाल शर्मा" />
                        </Field>
                        <Field label={p("ना.प्र.प.नं.", "Citizenship no.")}>
                          <RowTxt list="sellers" rowId={s.id} field="cit_no" ph="६७-०१-७९-०५६७८" />
                        </Field>
                        <Field label={p("ना.प्र. जिल्ला", "Citizenship district")}>
                          <RowTxt list="sellers" rowId={s.id} field="cit_dist" ph="काठमाडौं" />
                        </Field>
                        <Field label={p("स्थायी ठेगाना", "Address")} className="sm:col-span-2">
                          <RowTxt list="sellers" rowId={s.id} field="address" ph="काठमाडौं-१०, बानेश्वर" />
                        </Field>
                        <Field label={p("उमेर (वर्ष)", "Age")}>
                          <RowTxt list="sellers" rowId={s.id} field="age" ph="४५" />
                        </Field>
                        <Field label={p("सम्पर्क नं.", "Phone")}>
                          <RowTxt list="sellers" rowId={s.id} field="phone" ph="९८४१२३४५६७" />
                        </Field>
                      </div>
                      <p className="pt-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("शेयर, रकम र लिखत विवरण", "Share, amount & deed details")}</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={p("कित्ता नं. (देखि)", "Kitta from")}>
                          <RowTxt list="sellers" rowId={s.id} field="kitta_from" ph="१००१" />
                        </Field>
                        <Field label={p("कित्ता नं. (सम्म)", "Kitta to")}>
                          <RowTxt list="sellers" rowId={s.id} field="kitta_to" ph="५०००" />
                        </Field>
                        <Field label={p("जम्मा कित्ता", "Total kitta")}>
                          <RowTxt list="sellers" rowId={s.id} field="total_kitta" ph="३,९९९" />
                        </Field>
                        <Field label={p("चुक्ता रकम (रू.)", "Paid amount (Rs.)")}>
                          <RowTxt list="sellers" rowId={s.id} field="paid_amount" ph="३,९९,९००" />
                        </Field>
                        <Field label={p("बिक्री मूल्य / सर्वेक्षण रकम (रू.)", "Sale consideration (Rs.)")}>
                          <RowTxt list="sellers" rowId={s.id} field="sale_amount" ph="५,००,०००" />
                        </Field>
                        <Field label={p("मिति (लिखत)", "Deed date")}
                          hint={p("वि.सं. मा भर्नुहोस् ।", "Enter in BS.")}>
                          <RowTxt list="sellers" rowId={s.id} field="deed_date" ph="२०८२ साल मंसिर १२" />
                        </Field>
                        <Field label={p("रोज / बार", "Day of week")}>
                          <RowTxt list="sellers" rowId={s.id} field="deed_day" ph="आइतबार" />
                        </Field>
                        <Field label={p("निवेदन मिति", "Sell application date")}>
                          <RowTxt list="sellers" rowId={s.id} field="app_date" ph="२०८२ साल मंसिर ८" />
                        </Field>
                        <Field label={p("रकम अक्षरेपी (शब्दमा)", "Consideration in words")} className="sm:col-span-2">
                          <RowTxt list="sellers" rowId={s.id} field="consideration_words" ph="पाँच लाख रुपैयाँ मात्र" />
                        </Field>
                      </div>
                    </RowCard>
                  ))}
                  <AddRowBtn label={p("बिक्रीकर्ता थप्नुहोस्", "+ Add Seller")} onClick={addSeller} />
                </div>
              </Section>
            )}

            {/* ═══ चरण ४ — किन्ने शेयरधनी, साक्षी, दर्ता किताब, लगानी श्रोत ═══ */}
            {step === 4 && (
              <>
                <Section icon="users" title={p("शेयर किन्न खोज्ने शेयरधनीहरुको विवरण", "Buying Shareholders Details")}
                  sub={p("प्रत्येक खरीदकर्ताको दा.खा. निवेदन छुट्टै पृष्ठमा बन्छ ।", "Each buyer gets their own Dakhil Kharej application page.")}>
                  <div className="space-y-3">
                    {data.buyers.map((b, i) => (
                      <RowCard key={b.id} no={i + 1} title={p(`खरीदकर्ता ${devDigit(i + 1)}`, `Buyer ${i + 1}`)}
                        onRemove={() => setRows("buyers", data.buyers.filter((r) => r.id !== b.id))}
                        canRemove={data.buyers.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={p("खरीदकर्ताको नाम", "Buyer name")} required>
                            <RowTxt list="buyers" rowId={b.id} field="name" ph="सीता थापा" />
                          </Field>
                          <Field label={p("बाबु / पतिको नाम", "Father / husband name")}>
                            <RowTxt list="buyers" rowId={b.id} field="father" ph="राम बहादुर थापा" />
                          </Field>
                          <Field label={p("ना.प्र.प.नं.", "Citizenship no.")}>
                            <RowTxt list="buyers" rowId={b.id} field="cit_no" ph="७१-०१-८२-०१२३४" />
                          </Field>
                          <Field label={p("ना.प्र. जिल्ला", "Citizenship district")}>
                            <RowTxt list="buyers" rowId={b.id} field="cit_dist" ph="ललितपुर" />
                          </Field>
                          <Field label={p("स्थायी ठेगाना", "Address")} className="sm:col-span-2">
                            <RowTxt list="buyers" rowId={b.id} field="address" ph="ललितपुर-५, जावलाखेल" />
                          </Field>
                          <Field label={p("उमेर (वर्ष)", "Age")}>
                            <RowTxt list="buyers" rowId={b.id} field="age" ph="३८" />
                          </Field>
                          <Field label={p("सम्पर्क नं.", "Phone")}>
                            <RowTxt list="buyers" rowId={b.id} field="phone" ph="९८५१२३४५६७" />
                          </Field>
                          <Field label={p("दा.खा. निवेदन मिति", "Dakhil Kharej application date")}>
                            <RowTxt list="buyers" rowId={b.id} field="dakhil_app_date" ph="२०८२ साल मंसिर १३" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("खरीदकर्ता थप्नुहोस्", "+ Add Buyer")} onClick={addBuyer} />
                  </div>
                </Section>

                <Section icon="file-badge" title={p("साक्षीहरु (शेयर बिक्री लिखत)", "Witnesses (share sale deed)")}
                  sub={p("लिखतको अन्त्यमा साक्षी हरुको लाइन छापिन्छ ।", "The witnesses print at the end of each deed.")}>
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

                <Section icon="notebook" title={p("अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)", "Updated Shareholder Register §46(1)")}
                  sub={p("१२-महले आधिकारिक तालिका — जम्मा लाइन पक्षहरुबाट स्वतः आउँछ ।", "The official 12-column table — the totals row auto-sums from your rows.")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("बिक्रीकर्ता (खारेज मिति) र खरीदकर्ता (दर्ता मिति) लाइनहरु एकै क्लिकमा भर्न सकिन्छ ।",
                        "Seller (cancelled) and buyer (registered) rows can be derived in one click.")}
                    </p>
                    <Btn size="sm" variant="soft" icon="list-plus" onClick={fillRegisterFromParties}>
                      {p("पक्षबाट भर्नुहोस्", "Fill from parties")}
                    </Btn>
                  </div>
                  <div className="space-y-3">
                    {data.register.map((r, i) => (
                      <RowCard key={r.id} no={i + 1} title={p(`दर्ता लाइन ${devDigit(i + 1)}`, `Register row ${i + 1}`)}
                        onRemove={() => setRows("register", data.register.filter((x) => x.id !== r.id))}
                        canRemove={data.register.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={p("शेयरधनीको नाम तथा ठेगाना", "Shareholder name & address")} className="sm:col-span-2">
                            <RowTxt list="register" rowId={r.id} field="name_address" ph="सीता थापा, ललितपुर-५, जावलाखेल" />
                          </Field>
                          <Field label={p("बाबु वा पतिको नाम", "Father / husband name")}>
                            <RowTxt list="register" rowId={r.id} field="father" ph="राम बहादुर थापा" />
                          </Field>
                          <Field label={p("ना.प्र.प.नं. र जिल्ला", "Citizenship no. & district")}>
                            <RowTxt list="register" rowId={r.id} field="cit_dist" ph="७१-०१-८२-०१२३४, ललितपुर" />
                          </Field>
                          <Field label={p("कि.नं. (देखि)", "Kitta from")}>
                            <RowTxt list="register" rowId={r.id} field="kitta_from" ph="१००१" />
                          </Field>
                          <Field label={p("कि.नं. (सम्म)", "Kitta to")}>
                            <RowTxt list="register" rowId={r.id} field="kitta_to" ph="५०००" />
                          </Field>
                          <Field label={p("जम्मा कित्ता", "Total kitta")}>
                            <RowTxt list="register" rowId={r.id} field="total_kitta" ph="३,९९९" />
                          </Field>
                          <Field label={p("भुक्तानी भएको (रू.)", "Paid (Rs.)")}>
                            <RowTxt list="register" rowId={r.id} field="paid" ph="३,९९,९००" />
                          </Field>
                          <Field label={p("भुक्तानी बाँकी (रू.)", "Unpaid (Rs.)")}>
                            <RowTxt list="register" rowId={r.id} field="unpaid" ph="—" />
                          </Field>
                          <Field label={p("नाम दर्ता मिति", "Registered date")}>
                            <RowTxt list="register" rowId={r.id} field="reg_date" ph="२०८२ साल मंसिर १३" />
                          </Field>
                          <Field label={p("खारेज मिति", "Cancelled date")}>
                            <RowTxt list="register" rowId={r.id} field="cancel_date" ph="२०८२ साल मंसिर १२" />
                          </Field>
                          <Field label={p("हकदार / कैफियत", "Nominee / remarks")} className="sm:col-span-2">
                            <RowTxt list="register" rowId={r.id} field="remarks" ph="नयाँ शेयरधनी — दा.खा. दर्ता" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("दर्ता लाइन थप्नुहोस्", "+ Add Register Row")} onClick={addRegister} />
                  </div>
                  <div className="grid gap-2 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)] p-3 sm:grid-cols-3">
                    <p className="text-[11px] font-semibold text-[var(--ink-soft)]">
                      {p("जम्मा कित्ता", "Total kitta")}: <span className="font-bold text-[var(--brand-fg)]">{totals.total_kitta_all || "………"}</span>
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--ink-soft)]">
                      {p("जम्मा भुक्तानी", "Total paid")}: <span className="font-bold text-[var(--brand-fg)]">{totals.total_paid_all || "………"}</span>
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--ink-soft)]">
                      {p("जम्मा बाँकी", "Total unpaid")}: <span className="font-bold text-[var(--brand-fg)]">{totals.total_unpaid_all || "………"}</span>
                    </p>
                  </div>
                </Section>

                <Section icon="wallet" title={p("लगानीको श्रोत फारम", "Source of Fund Form")}
                  sub={p("खरीदकर्ताहरुको लगानी विवरण — जम्मा लगानी स्वतः जोडिन्छ ।", "The buyers' investment details — the total auto-sums from your rows.")}>
                  <div className="space-y-3">
                    {data.invest.map((r, i) => (
                      <RowCard key={r.id} no={i + 1} title={p(`लगानीकर्ता ${devDigit(i + 1)}`, `Investor ${i + 1}`)}
                        onRemove={() => setRows("invest", data.invest.filter((x) => x.id !== r.id))}
                        canRemove={data.invest.length > 1}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={p("लगानीकर्ताको नाम", "Investor name")}>
                            <RowTxt list="invest" rowId={r.id} field="name" ph="सीता थापा" />
                          </Field>
                          <Field label={p("ठेगाना / फोन नं.", "Address / phone")}>
                            <RowTxt list="invest" rowId={r.id} field="address_phone" ph="ललितपुर-५, जावलाखेल / ९८५१२३४५६७" />
                          </Field>
                          <Field label={p("धितोपत्रको किसिम", "Security type")}>
                            <RowTxt list="invest" rowId={r.id} field="security_type" ph="नगद / बैंक जम्मा" />
                          </Field>
                          <Field label={p("लगानी रकम (रू.)", "Investment amount (Rs.)")}>
                            <RowTxt list="invest" rowId={r.id} field="amount" ph="५,००,०००" />
                          </Field>
                          <Field label={p("लगानीको श्रोत", "Source of fund")}>
                            <RowTxt list="invest" rowId={r.id} field="source" ph="तलब / ब्यापारबाट आर्जित" />
                          </Field>
                          <Field label={p("कैफियत", "Remarks")}>
                            <RowTxt list="invest" rowId={r.id} field="remarks" ph="—" />
                          </Field>
                        </div>
                      </RowCard>
                    ))}
                    <AddRowBtn label={p("लगानीकर्ता थप्नुहोस्", "+ Add Investor")} onClick={addInvest} />
                  </div>
                  <p className="rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)] px-3 py-2 text-[11px] font-semibold text-[var(--ink-soft)]">
                    {p("जम्मा लगानी रकम", "Total investment amount")}: <span className="font-bold text-[var(--brand-fg)]">{totals.total_invest_amount || "………"}</span>
                  </p>
                </Section>
              </>
            )}

            {/* ═══ चरण ५ — समीक्षा र डाउनलोड ═══ */}
            {step === 5 && (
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
                        <p className="text-[11px] text-[var(--ks-muted)]">{p("जारी राख्नुअघि यी विवरणहरू पूरा गर्नुहोस् ।", "Complete these before generating the pack.")}</p>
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
                      {p("सबै आवश्यक विवरण भरिएको छ — प्याक बनाउन तयार ।", "All required details are in — ready to generate the pack.")}
                    </p>
                  </Card>
                )}

                {/* review groups */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ReviewGroup icon="building" title={p("कम्पनी र फाइलिङ", "Company & filing")} stepNo={1} onGo={goTo}
                    rows={[
                      [p("कम्पनी", "Company"), data.company_name],
                      [p("दर्ता / PAN", "Reg. / PAN"), `${data.reg_number} · ${data.pan_number}`],
                      [p("अध्यक्ष (पद)", "Chairperson (role)"), `${data.chairperson_name} (${data.chairperson_role})`],
                      [p("बैठक / EGM मिति", "Board / EGM date"), `${data.board_meeting_date} · ${data.egm_date}`],
                      [p("संशोधन दफा", "Amendment clause"), data.moa_aoa_clause_no],
                    ]} />
                  <ReviewGroup icon="users" title={p("संचालकहरुको उपस्थिति", "Directors' attendance")} stepNo={2} onGo={goTo}
                    rows={[
                      [p("संचालक संख्या", "Directors"), `${devDigit(data.directors.length)} ${p("जना", "total")}`],
                      ...data.directors.slice(0, 4).map((d, i): [string, string] => [
                        `${p("संचालक", "Director")} ${devDigit(i + 1)}`,
                        `${d.name || "………"}${d.role ? ` (${d.role})` : ""}`,
                      ]),
                    ]} />
                  <ReviewGroup icon="user-check" title={p("बेच्ने शेयरधनी", "Selling shareholders")} stepNo={3} onGo={goTo}
                    rows={[
                      [p("बिक्रीकर्ता संख्या", "Sellers"), `${devDigit(data.sellers.length)} ${p("जना", "total")}`],
                      ...data.sellers.slice(0, 4).map((s, i): [string, string] => [
                        `${p("बिक्रीकर्ता", "Seller")} ${devDigit(i + 1)}`,
                        `${s.name || "………"} — ${s.total_kitta || "………"} ${p("कित्ता", "kitta")} · रू. ${s.sale_amount || "………"}`,
                      ]),
                    ]} />
                  <ReviewGroup icon="layers" title={p("किन्ने शेयरधनी, दर्ता किताब र लगानी", "Buyers, register & fund")} stepNo={4} onGo={goTo}
                    rows={[
                      [p("खरीदकर्ता संख्या", "Buyers"), `${devDigit(data.buyers.length)} ${p("जना", "total")}`],
                      [p("दर्ता किताब लाइन", "Register rows"), `${devDigit(data.register.length)} ${p("लाइन", "rows")}`],
                      [p("जम्मा कित्ता / भुक्तानी", "Total kitta / paid"), `${totals.total_kitta_all || "………"} · रू. ${totals.total_paid_all || "………"}`],
                      [p("जम्मा लगानी", "Total investment"), `रू. ${totals.total_invest_amount || "………"}`],
                      [p("साक्षी १ / २", "Witness 1 / 2"), `${data.witness_1_name || "………"} · ${data.witness_2_name || "………"}`],
                    ]} />
                </div>

                {/* generate CTA */}
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4" grad>
                  <div>
                    <p className="font-display text-[13px] font-bold text-[var(--ink)]">
                      {p(`सबै भयो? अब ${devDigit(paperCount)} पृष्ठको शेयर हस्तान्तरण प्याक बनाउनुहोस् ।`, `All set? Generate your ${paperCount}-page share transfer pack.`)}
                    </p>
                    <p className="text-[11px] text-[var(--ks-muted)]">
                      {p("शेयर बिक्री निवेदन + दा.खा. निवेदन + शेयर बिक्री लिखत (दफा ४२) + बैठक आह्वान + बोर्ड माइन्युट + EGM माइन्युट + CAMIS निवेदन + दर्ता किताब ४६(१) + लगानीको श्रोत फारम — Kalimati फन्टमा एउटै .docx मा ।",
                        "Share sale application + Dakhil Kharej application + share sale deed (§42) + board call notice + board minute + EGM minute + CAMIS application + register §46(1) + source of fund form — one .docx in Kalimati font.")}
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
              {isMaster ? (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-fg)]">
                  <Icon n="landmark" className="h-3.5 w-3.5" />
                  {p("आधिकारिक ढाँचा", "Official form")} · v{masterSpec?.masterVersion ?? "1.0"}
                </span>
              ) : (
                <Badge tone="muted">{`A4 · Kalimati ×${devDigit(paperCount)}`}</Badge>
              )}
            </div>

            {isMaster ? (
              <Card className="flex h-[72vh] flex-col p-2 xl:h-[calc(100vh-10.5rem)] xl:min-h-[540px]">
                {masterUrl ? (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <PdfCanvasPreview
                      url={masterUrl}
                      title={p("शेयर हस्तान्तरण लिखत प्याक", "Share Transfer Deed Pack")}
                    />
                  </div>
                ) : masterDocxUrl ? (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <DocxCanvasPreview
                      url={masterDocxUrl}
                      title={p("शेयर हस्तान्तरण लिखत प्याक", "Share Transfer Deed Pack")}
                    />
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] px-6 py-10 text-center">
                    {masterError ? (
                      <>
                        <Icon n="warn" className="h-5 w-5 text-[var(--warn-fg)]" />
                        <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{masterError}</p>
                        <button
                          type="button"
                          onClick={() => setPreviewRetry((n) => n + 1)}
                          className="mt-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)]"
                        >
                          {p("पुनः प्रयास गर्नुहोस्", "Try again")}
                        </button>
                      </>
                    ) : (
                      <>
                        {masterBusy ? (
                          <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
                        ) : (
                          <Icon n="landmark" className="h-5 w-5 text-[var(--brand-fg)]" />
                        )}
                        <p className="text-[12px] text-[var(--ks-muted)]">
                          {masterBusy
                            ? p("मूल ढाँचाबाट पूर्वावलोकन बनाइँदै…", "Rendering preview from the official form…")
                            : p("विवरण भर्दा मूल ढाँचाको पूर्वावलोकन यहाँ देखिन्छ।", "Fill the details — the official form preview appears here.")}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </Card>
            ) : (
              <>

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
              {p("ब्राउजरले Kalimati नभएका ठाउँमा नेपाली फन्ट देखाउँछ — डाउनलोड गरिएको .docx भने Kalimati फन्टमै खोलिन्छ ।",
                "The browser falls back to a Devanagari font if Kalimati is absent — the downloaded .docx always carries Kalimati.")}
            </p>
              </>
            )}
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
                      {p("शेयर हस्तान्तरण प्याक तयार भयो", "Share transfer pack ready")} · {(result.size / 1024).toFixed(1)} KB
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
    </StCtx.Provider>
  );
}
