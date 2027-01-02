"use client";
/* ══════════════════════════════════════════════════════════════
   DOCUMENT WIZARD — Phase 4: fully dynamic & database-driven.
   Service selection → template auto-load → dynamic form (all field
   types, conditional visibility, validation) → autosave drafts →
   version history → attachments → review → payment verification →
   REAL PDF/DOCX generation. The live A4 preview renders the exact
   block model the server prints. Original Arena AI design kept.
   ══════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { SERVICES } from "@/arena/lib/data";
import { sortServiceCards } from "@/arena/lib/service-order";
import { useServices, useServiceDetail } from "@/lib/api/hooks";
import { useAddShareholder } from "@/lib/api/phase5-hooks";
import { useAuthStore } from "@/lib/api/auth-store";
import {
  useMyCompanies, useCompanyProfile, useTemplates, useTemplate, useCreateDocument,
  useGenerateDocument, useDocument, useRestoreVersion, useUploadAttachment,
  useDocumentAttachments, useDocumentFiles, downloadDocFile, fetchMasterPreviewAny,
  useInitiateDocumentPayment, useVerifyPayment, saveDocumentData,
} from "@/lib/api/doc-hooks";
import {
  resolveDocument, validateFormData, isFieldVisible, deriveFormData, masterBindingsReady, todayBs,
  BS_MONTHS_NE, BS_MONTHS_EN, BS_CALENDAR, parseBs, formatBsFull, formatAdFull, bsToAd,
  formatIndianNumber, numberToNepaliWords, toNepaliDigits,
  type FieldDef, type FormData, type RenderCompany, type TemplateSpec, type RenderedDocument,
} from "@/lib/doc-engine";
import { districtsOfProvince, localUnitsOfDistrict, geoDependentsOf, geoParentKey } from "@/lib/nepal-geo";
import { useObjectiveLibrary, type ObjectiveCategory } from "@/lib/api/doc-hooks";
import { DocPreview } from "@/arena/components/doc-preview";
import { PdfCanvasPreview } from "@/arena/components/pdf-canvas-preview";
import { DocxCanvasPreview } from "@/arena/components/docx-canvas-preview";
import { CERTIFIED_DOC_TYPES, CertifiedDocPicker, parseDocIds } from "@/arena/components/certified-doc-picker";
import { Badge, Btn, Card, Field, Icon, Meter, Ring, Stepper, inputCls } from "@/arena/components/ui";
import QrPayPanel from "@/arena/components/qr-pay-panel";
import { usePaymentQr, useInitiateManualPayment } from "@/lib/api/qr-hooks";
import { usePaymentMethods, gatewayColor } from "@/lib/api/phase6-hooks";
import GeneralApplication from "@/arena/screens/GeneralApplication";
import PanVatRegistration from "@/arena/screens/PanVatRegistration";
import AnnualTaxReturnPack from "@/arena/screens/AnnualTaxReturnPack";
import TrademarkRegistration from "@/arena/screens/TrademarkRegistration";
import PowerOfAttorney from "@/arena/screens/PowerOfAttorney";
import InitialInfoShare from "@/arena/screens/InitialInfoShare";
import HouseRentAgreement from "@/arena/screens/HouseRentAgreement";
import EmpowermentContract from "@/arena/screens/EmpowermentContract";
import EmploymentContract from "@/arena/screens/EmploymentContract";
import ShareTransferDeed from "@/arena/screens/ShareTransferDeed";
import LiquidationDeregistration from "@/arena/screens/LiquidationDeregistration";
import MoaAoaAmendment from "@/arena/screens/MoaAoaAmendment";
import CompanyRegistrationCancellation from "@/arena/screens/CompanyRegistrationCancellation";
import CourtPlaintBakaspatra from "@/arena/screens/CourtPlaintBakaspatra";
import IndustryRegistrationCertificate from "@/arena/screens/IndustryRegistrationCertificate";
import ForeignInvestment from "@/arena/screens/ForeignInvestment";
import JointVentureAgreement from "@/arena/screens/JointVentureAgreement";
import DirectorAppointmentRemoval from "@/arena/screens/DirectorAppointmentRemoval";
import DirectorAppointment from "@/arena/screens/DirectorAppointment";
import BusinessAgreement from "@/arena/screens/BusinessAgreement";
import SoleProprietorship from "@/arena/screens/SoleProprietorship";
import PublicToPrivate from "@/arena/screens/PublicToPrivate";
import PrivateToPublic from "@/arena/screens/PrivateToPublic";
import ForeignCompanyBranchLiaison from "@/arena/screens/ForeignCompanyBranchLiaison";
import CompanyMerger from "@/arena/screens/CompanyMerger";
import NonProfitCompany, { getNpcConfig } from "@/arena/screens/NonProfitCompany";
import PublicCompanyMoaAoa from "@/arena/screens/PublicCompanyMoaAoa";
import FdiProjectProposalNepal from "@/arena/screens/FdiProjectProposalNepal";

/* ── Bikram Sambat helpers ──────────────────────────────────── */
const BS_YEARS = [2081, 2082, 2083, 2084, 2085];
const toNepaliNum = (n: number | string) => String(n).replace(/\d/g, (x) => "०१२३४५६७८९"[+x]);
function bsToAdText(y: number, m: number, d: number) {
  try { return formatAdFull(bsToAd({ year: y, month: m, day: d })); } catch { return ""; }
}
function todayBsStr(): string {
  const t = todayBs();
  return `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
}

/* ── helpers ────────────────────────────────────────────────── */
export type Lang = "ne" | "en";
const asString = (v: unknown): string => (v === undefined || v === null ? "" : typeof v === "object" ? "" : String(v));
const addressParts = (v: unknown): Record<string, string> => {
  if (typeof v === "object" && v !== null && !Array.isArray(v)) return v as Record<string, string>;
  return {};
};

/* ── Shareholder name arrangement ─────────────────────────────
   Names entered in the founders/applicants roster print on the
   generated letter arranged in the Nepali ordinal order क) ख) ग) …
   (mirrors the server master-DOCX engine's NEPALI_ORDER).        */
export const NEPALI_ORDER = [
  "क", "ख", "ग", "घ", "ङ", "च", "छ", "ज", "झ", "ञ", "ट", "ठ", "ड", "ढ", "ण",
  "त", "थ", "द", "ध", "न", "प", "फ", "ब", "भ", "म", "य", "र", "ल", "व", "श",
  "ष", "स", "ह", "क्ष", "त्र", "ज्ञ",
];
const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);

/** Columns that identify a repeating table as a people roster
 *  (founders / shareholders / applicants). */
const ROSTER_NAME_KEYS = ["name_ne", "name", "full_name", "applicant_name"];

/** Sole-promoter field keys (single-company mode) — these drive the
 *  one founder row the official master document prints. */
const SOLE_KEYS = [
  "sole_founder_name", "sole_founder_father", "sole_founder_address",
  "sole_founder_citizenship_no", "sole_founder_citizenship_district", "sole_founder_shares",
] as const;

/** Sole-company witness field keys — synced into the one founder
 *  row's witness_* columns (name + surname + address (+ district /
 *  citizenship)) so the witness prints in both founder tables. */
const SOLE_WITNESS_KEYS = [
  "sole_witness_name", "sole_witness_surname", "sole_witness_address",
  "sole_witness_citizenship_no", "sole_witness_district",
] as const;

/** Build the one founder row the MOA/AOA master tables render from
 *  the sole-promoter (+ sole-witness) fields. Shared by the wizard's
 *  single-mode sync and the document Editor so edits in either
 *  surface print the same founder + witness. Null while the sole
 *  founder name is still empty (nothing to arrange yet). */
export function soleFounderRow(data: FormData): Record<string, string> | null {
  const name = asString(data.sole_founder_name).trim();
  if (name === "") return null;
  return {
    name_ne: name,
    name_en: hasDevanagari(name) ? "" : name,
    father_husband_name: asString(data.sole_founder_father),
    address: asString(data.sole_founder_address),
    citizenship_no: asString(data.sole_founder_citizenship_no),
    citizenship_district: asString(data.sole_founder_citizenship_district),
    shares_subscribed: asString(data.sole_founder_shares),
    witness_name: asString(data.sole_witness_name),
    witness_surname: asString(data.sole_witness_surname),
    witness_address: asString(data.sole_witness_address),
    witness_district: asString(data.sole_witness_district),
    witness_citizenship_no: asString(data.sole_witness_citizenship_no),
  };
}

/* ══════════════════════════════════════════════════════════════
   COMPANY SETUP DASHBOARD — the choice screen between "Service &
   format" and "Party details". Single company opens the simplified
   sole-promoter form; Multiple companies opens the full multi-entity
   form (founders table + witnesses + directors) just created.
   ══════════════════════════════════════════════════════════════ */
const SETUP_MODES = [
  {
    id: "single",
    icon: "building",
    title: { ne: "एकल कम्पनी", en: "Single company" },
    sub: { ne: "एउटै कम्पनी — एकल संस्थापक", en: "One company — a sole founder" },
    points: [
      { ne: "एक जना संस्थापक / शेयरधनी मात्र", en: "One founder / shareholder only" },
      { ne: "सरल, छिटो भर्न मिल्ने ढाँचा", en: "Shorter, simpler form" },
      { ne: "एक-व्यक्ति कम्पनीका लागि उपयुक्त", en: "Best for one-person companies" },
    ],
    note: {
      ne: "एकल कम्पनी छानियो — ‘पक्ष र विवरण’ चरणमा कम्पनीको परिचय, पूरा ठेगाना (प्रदेश, जिल्ला, नगरपालिका / गाउँपालिका, वडा) र पूँजी विवरण भरिन्छ; संस्थापकको विवरण सिधा फिल्डमा लिइन्छ।",
      en: "Single company selected — Party details collects the identity, the full auto-composed address (province, district, municipality / rural municipality, ward) and the capital details; the sole founder is entered as simple fields.",
    },
  },
  {
    id: "multiple",
    icon: "layers",
    title: { ne: "बहु कम्पनी", en: "Multiple companies" },
    sub: { ne: "धेरै कम्पनी / संस्था संलग्न", en: "Several companies / entities involved" },
    points: [
      { ne: "संस्थापक र साक्षीको तालिका", en: "Founders & witnesses table" },
      { ne: "अनेक संस्थापक, संचालक थप्न मिल्ने", en: "Add as many founders and directors as needed" },
      { ne: "पूरा बहु-पक्ष ढाँचा", en: "The full multi-entity form" },
    ],
    note: {
      ne: "बहु कम्पनी छानियो — यही ढाँचासँग जोडिएको पूरा फारम खुल्छ: कम्पनीको परिचय, ठेगाना र पूँजी विवरणपछि संस्थापक / शेयरधनी तालिका, साक्षी र संचालक विवरण।",
      en: "Multiple companies selected — opens the full form linked to this choice: after the identity, address and capital details, the founders / shareholders table, witnesses and directors.",
    },
    linked: true,
  },
  {
    id: "non_profit",
    icon: "handshake",
    title: { ne: "मुनाफा वितरण नगर्ने कम्पनी", en: "Non Profit Company" },
    sub: { ne: "दफा १६६ — प्रबन्धपत्र, नियमावली र निवेदन", en: "Section 166 — MOA, AOA & Application" },
    points: [
      { ne: "प्रबन्धपत्र (दफा १८(६)) — दफा १–१७", en: "MOA (Sec. 18(6)) — Sections 1–17" },
      { ne: "नियमावली (दफा २०(४)) — नियम १–३९", en: "AOA (Sec. 20(4)) — Rules 1–39" },
      { ne: "संस्थापना निवेदन (दफा ४(१)) र ५ संस्थापक", en: "Application (Sec. 4(1)) & 5 founders" },
    ],
    note: {
      ne: "मुनाफा वितरण नगर्ने कम्पनी छानियो — 'अर्को' क्लिक गर्दा प्रबन्धपत्र, नियमावली र निवेदन सहितको समर्पित चरणबद्ध विजार्ड खुल्छ।",
      en: "Non Profit Company selected — clicking Next opens the dedicated step-wise wizard for MOA, AOA and Incorporation Application.",
    },
    linked: true,
  },
] as const;

/* ══════════════════════════════════════════════════════════════
   Board Meeting Minute — the five meeting-type choices shown as the
   FIRST step of that service's wizard. वार्षिक साधारण सभा (AGM)
   carries the agm-minute master (the
   AGM_Minute_And_Application_Dynamic_Template original), दफा ५१
   (Section 51) carries the dafa51-logat master, दफा ९२
   (Section 92) carries the dafa92 master (the original दफा ९२ Word
   layout in Unicode Kalimati — clauses (क)–(घ) + the निवेदकहरु
   signature table), अडिटर परिवर्तनको माइन्युट carries the
   auditor-change master (the original three-document
   Auditor_Change_And_Appointment_Dynamic_Template pack — minute +
   दफा १११(३) OCR intimation + appointment letter) and सामान्य
   साधारण सभा carries the general-minute master (the original
   Universal_Meeting_Minute_Dynamic_Template — the universal
   बैठकको निर्णय (माइन्युट) for any government, NGO, company,
   committee or general organization). All five render from their
   OWN official Word files — never another format's.
   ══════════════════════════════════════════════════════════════ */
const MINUTE_TYPES = [
  {
    id: "agm",
    icon: "calendar-check",
    title: { ne: "वार्षिक साधारण सभा (AGM)", en: "Annual General Meeting (AGM)" },
    sub: { ne: "निवेदन + माइन्युट — आधिकारिक ढाँचा जडित", en: "Application + minute — official master attached" },
    points: [
      { ne: "वार्षिक प्रतिवेदन र लेखापरीक्षण प्रतिवेदन पारित", en: "Annual report + audited financials passed" },
      { ne: "आगामी वर्षको लेखापरीक्षक नियुक्ति र पारिश्रमिक", en: "Next-year auditor appointment + fee" },
      { ne: "दफा ५१ / ७८ / ८० विवरण + OCR (CAMIS) अख्तियारी", en: "Section 51/78/80 details + OCR (CAMIS) authority" },
    ],
    available: true,
  },
  {
    id: "section_51",
    icon: "file-text",
    title: { ne: "दफा ५१ (Section 51)", en: "दफा ५१ (Section 51)" },
    sub: { ne: "शेयर–पूँजी लगत — आधिकारिक ढाँचा जडित", en: "Share-capital statement — official master attached" },
    points: [
      { ne: "अधिकृत / जारी / चुक्ता पूँजी र शेयर विवरण — दफा (क) (ख) (ग)", en: "Authorized / issued / paid-up capital + shares — clauses (क) (ख) (ग)" },
      { ne: "दलाली, जफत शेयर, ऋण–जमानत, लगानी — दफा (छ)–(झ) र (१)", en: "Brokerage, forfeited shares, loans, investments — clauses (छ)–(झ) + (१)" },
      { ne: "बहालवाला सञ्चालक (ञ) र निवेदक हस्ताक्षर — कलिमती युनिकोड", en: "Current directors (ञ) + applicant signature — Kalimati Unicode" },
    ],
    available: true,
  },
  {
    id: "section_92",
    icon: "clipboard-check",
    title: { ne: "दफा ९२ (Section 92)", en: "दफा ९२ (Section 92)" },
    sub: { ne: "सञ्चालकको जानकारी — आधिकारिक ढाँचा जडित", en: "Director disclosure — official master attached" },
    points: [
      { ne: "दफा (क)–(घ) — संलग्नता, नियुक्ति स्वार्थ, अन्य सञ्चालकता, शेयर–डिवेन्चर कारोबार", en: "Clauses (क)–(घ) — involvement, appointment interest, other directorships, share/debenture dealings" },
      { ne: "निवेदकहरु तालिका — सि.नं., नाम, पद, ठेगाना, हस्ताक्षर", en: "निवेदकहरु table — सि.नं., name, post, address, signature" },
      { ne: "कलिमती युनिकोड, बीच शीर्षक — तत्काल DOCX/PDF", en: "Kalimati Unicode, centered headings — instant DOCX/PDF" },
    ],
    available: true,
  },
  {
    id: "auditor_change",
    icon: "user-check",
    title: { ne: "अडिटर परिवर्तनको माइन्युट", en: "Auditor Change Minute" },
    sub: { ne: "माइन्युट + जानकारी पत्र + नियुक्ति पत्र — आधिकारिक ढाँचा जडित", en: "Minute + intimation + appointment letters — official master attached" },
    points: [
      { ne: "प्रस्ताव र सर्वसम्मत निर्णय १–३ — दफा १११, ११२ र ११३", en: "Proposals + unanimous decisions 1–3 — Sections 111, 112 & 113" },
      { ne: "उपस्थिति तालिका, साविक / नयाँ लेखापरीक्षक विवरण र पारिश्रमिक", en: "Attendance table, outgoing / incoming auditor details + fee" },
      { ne: "दफा १११(३) OCR जानकारी पत्र + नियुक्ति पत्र — तत्काल DOCX/PDF", en: "Section 111(3) OCR intimation + appointment letter — instant DOCX/PDF" },
    ],
    available: true,
  },
  {
    id: "general",
    icon: "notebook",
    title: { ne: "सामान्य साधारण सभा", en: "General Meeting" },
    sub: { ne: "बैठकको निर्णय (माइन्युट) — आधिकारिक ढाँचा जडित", en: "बैठकको निर्णय (minute) — official master attached" },
    points: [
      { ne: "जुनै संस्थाको बैठक — सरकारी, गैरसरकारी, कम्पनी, समिति वा सामान्य", en: "Any organization — government, NGO/INGO, company, committee or general" },
      { ne: "उपस्थिति तालिका, प्रस्ताव र सर्वसम्मत निर्णयहरु — थप्न / हटाउन मिल्ने", en: "Attendance table, proposals & unanimous resolutions — add/remove freely" },
      { ne: "सदस्य सचिव र प्रमाणन खण्ड — कलिमती युनिकोड, तत्काल DOCX/PDF", en: "Member secretary & certification block — Kalimati Unicode, instant DOCX/PDF" },
    ],
    available: true,
  },
] as const;

/** Exact notice printed for the three formats awaiting their masters. */
const MINUTE_UNAVAILABLE_NE = "यस सेवाको ढाँचा उपलब्ध भएपछि कागजात निर्माण सुविधा सक्रिय हुनेछ।";
const MINUTE_UNAVAILABLE_EN =
  "Document generation for this format activates as soon as its official template becomes available.";

/* ══════════════════════════════════════════════════════════════
   Share Capital Increase — the format choice shown as the FIRST
   step of that service's wizard. The Section 51 statement is NOT
   offered here: the capital-increase service renders the four-page
   capital pack (निवेदन + निर्णय + तीन महले + संशोधित प्रबन्धपत्र)
   from the capital-increase master.
   ══════════════════════════════════════════════════════════════ */
const CAPITAL_FORMATS = [
  {
    id: "capital_pack",
    icon: "trending-up",
    title: { ne: "पूँजी वृद्धि प्याक (४ पाना)", en: "Capital Increase Pack (4 pages)" },
    sub: { ne: "निवेदन + निर्णय + तीन महले विवरण + संशोधित प्रबन्धपत्र", en: "Application + decision + 3-column details + amended MOA" },
    points: [
      { ne: "रजिष्ट्रारसमक्षको निवेदन — दफा २१ र ५६", en: "Application to the Registrar — Sections 21 & 56" },
      { ne: "एकल शेयरधनीको निर्णय + उपस्थिति तालिका", en: "Single-shareholder decision + attendance table" },
      { ne: "संशोधित प्रबन्धपत्र दफा ६ (कम्पनीको पूँजी)", en: "Amended MOA clause 6 (company capital)" },
    ],
  },
] as const;

/** Hosted-checkout URL (already a full /api/v1/… path) with the
 *  sandbox gateway port appended — used for the framed checkout and
 *  the open-in-new-tab fallback inside the payment modal. */
function checkoutFrameSrc(url: string): string {
  const port = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
  const sep = url.includes("?") ? "&" : "?";
  return port ? `${url}${sep}XTransformPort=${port}` : url;
}

/** Vault shareholder shape used by the arrangement helpers. */
export interface VaultShareholder {
  id?: string;
  full_name: string;
  citizenship_no?: string | null;
  address?: string | null;
}

/** Vault director shape — carries the position (पद) used as the
 *  roster post when a shareholder also directs the company. */
export interface VaultDirector {
  id?: string;
  full_name: string;
  position?: string | null;
  citizenship_no?: string | null;
  address?: string | null;
}

/** Map vault shareholders onto a roster table's columns so every
 *  name prints arranged (क) ख) ग) …) on the generated letter.
 *  The Nepali name column is the one official letters print from, so
 *  it always receives the name; Latin-script names are additionally
 *  mirrored to the English column when the table carries one.
 *  A post/designation column receives the matching vault director's
 *  position (shareholders who do not direct default to शेयरधनी). */
export function shareholdersToRows(
  shareholders: VaultShareholder[],
  cols: { key: string }[],
  directors?: VaultDirector[],
): Record<string, string>[] {
  const keys = cols.map((c) => c.key);
  const hasEn = keys.includes("name_en");
  return shareholders.map((s) => {
    const row: Record<string, string> = {};
    const name = (s.full_name ?? "").trim();
    const en = hasEn && !hasDevanagari(name) ? name : "";
    const director = directors?.find((d) => (d.full_name ?? "").trim() === name);
    for (const c of cols) {
      switch (c.key) {
        case "name_ne": case "name": case "full_name": case "applicant_name":
          row[c.key] = name; break;
        case "name_en":
          row[c.key] = en; break;
        case "citizenship_no":
          row[c.key] = s.citizenship_no ?? ""; break;
        case "address":
          row[c.key] = s.address ?? ""; break;
        case "post": case "designation":
          row[c.key] = (director?.position ?? "").trim() || "शेयरधनी"; break;
        default:
          row[c.key] = "";
      }
    }
    return row;
  });
}

/** Fallback roster source for एकल शेयरधनी vaults that keep the
 *  person as a DIRECTOR only (no shareholder rows): maps the vault
 *  directors onto the roster — name, address and their position
 *  (defaulting to संचालक) as the post. */
export function directorsToRows(
  directors: VaultDirector[],
  cols: { key: string }[],
): Record<string, string>[] {
  const keys = cols.map((c) => c.key);
  const hasEn = keys.includes("name_en");
  return directors.map((d) => {
    const row: Record<string, string> = {};
    const name = (d.full_name ?? "").trim();
    const en = hasEn && !hasDevanagari(name) ? name : "";
    for (const c of cols) {
      switch (c.key) {
        case "name_ne": case "name": case "full_name": case "applicant_name":
          row[c.key] = name; break;
        case "name_en":
          row[c.key] = en; break;
        case "citizenship_no":
          row[c.key] = d.citizenship_no ?? ""; break;
        case "address":
          row[c.key] = d.address ?? ""; break;
        case "post": case "designation":
          row[c.key] = (d.position ?? "").trim() || "संचालक"; break;
        default:
          row[c.key] = "";
      }
    }
    return row;
  });
}

/* ══════════════════════════════════════════════════════════════
   Company Objectives picker (दफा ४) — Admin-managed Objective
   Library categories + per-item selection + custom objectives.
   Value shape: string[] (each entry prints as one क) ख) ग) … clause).
   ══════════════════════════════════════════════════════════════ */
function ObjectivesField({ f, data, set, lang, error }: {
  f: FieldDef; data: FormData; set: (key: string, value: unknown) => void; lang: Lang; error?: string;
}) {
  const { p } = useApp();
  const libQ = useObjectiveLibrary();
  const lib: ObjectiveCategory[] = libQ.data ?? [];
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [catQuery, setCatQuery] = useState("");
  const [customText, setCustomText] = useState("");

  const selected: string[] = Array.isArray(data[f.key])
    ? (data[f.key] as unknown[]).filter((v): v is string => typeof v === "string" && v.trim() !== "")
    : [];

  const setSelected = (list: string[]) => set(f.key, list);

  const toggle = (text: string) =>
    setSelected(selected.includes(text) ? selected.filter((s) => s !== text) : [...selected, text]);

  const addCategoryAll = (cat: ObjectiveCategory) => {
    const texts = cat.items.map((i) => i.text.ne).filter((t) => t.trim() !== "");
    const merged = [...selected];
    for (const t of texts) if (!merged.includes(t)) merged.push(t);
    setSelected(merged);
  };

  const removeCategoryAll = (cat: ObjectiveCategory) => {
    const texts = new Set(cat.items.map((i) => i.text.ne));
    setSelected(selected.filter((s) => !texts.has(s)));
  };

  const categoryFullySelected = (cat: ObjectiveCategory) =>
    cat.items.length > 0 && cat.items.every((i) => selected.includes(i.text.ne));

  const cats = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return lib;
    return lib.filter((c) =>
      c.title.ne.includes(catQuery.trim()) || c.title.en.toLowerCase().includes(q) ||
      c.items.some((i) => i.text.ne.includes(catQuery.trim())));
  }, [lib, catQuery]);

  const canEditPredefined = useMemo(
    () => lib.some((c) => c.allow_visitor_edit && c.items.some((i) => selected.includes(i.text.ne))),
    [lib, selected]
  );

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...selected];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    setSelected(next);
  };

  return (
    <div className="sm:col-span-2">
      <div className="mb-2">
        <p className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
          {lang === "ne" ? f.label.ne : f.label.en}
          {f.required && <span className="ml-1 text-[var(--crimson-fg)]">*</span>}
        </p>
        {f.help && <p className="mt-0.5 text-[10.5px] font-medium text-[var(--ks-muted)]">{lang === "ne" ? f.help.ne : f.help.en}</p>}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* ── left: library categories ── */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
              {p("तयार उद्देश्य सङ्ग्रह (लाइब्रेरीबाट)", "Ready objective collections (from library)")}
            </p>
            <input
              className={cn(inputCls, "h-8 max-w-[150px] py-1 text-[11.5px]")}
              placeholder={p("खोज्नुहोस्…", "Search…")}
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
            />
          </div>
          {libQ.isLoading && <p className="px-1 py-4 text-center text-[11.5px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>}
          {libQ.isError && <p className="px-1 py-4 text-center text-[11.5px] text-[var(--crimson-fg)]">{p("लाइब्रेरी लोड गर्न सकिएन", "Could not load the library")}</p>}
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {cats.map((cat) => {
              const full = categoryFullySelected(cat);
              const open = openCat === cat.id;
              const count = cat.items.filter((i) => selected.includes(i.text.ne)).length;
              return (
                <div key={cat.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)]">
                  <div className="flex items-center gap-2 px-2.5 py-2">
                    <button type="button" className="flex flex-1 items-center gap-2 text-left" onClick={() => setOpenCat(open ? null : cat.id)}>
                      <Icon n="chevron" className={cn("h-3 w-3 shrink-0 text-[var(--ks-muted)] transition-transform", open && "rotate-90")} />
                      <span className="text-[12.5px] font-bold text-[var(--ink)]">{lang === "ne" ? cat.title.ne : cat.title.en}</span>
                      <span className="rounded-full bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-fg)]">
                        {toNepaliDigits(cat.items.length)}
                      </span>
                      {count > 0 && (
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--ok)_15%,transparent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ok-fg,var(--ok))]">
                          {p(`${toNepaliDigits(count)} छानिएको`, `${count} selected`)}
                        </span>
                      )}
                    </button>
                    <Btn size="sm" variant={full ? "ghost" : "soft"} onClick={() => (full ? removeCategoryAll(cat) : addCategoryAll(cat))}>
                      {full ? p("हटाउनुहोस्", "Remove all") : p("सबै थप्नुहोस्", "Add all")}
                    </Btn>
                  </div>
                  {open && (
                    <div className="space-y-1 border-t border-[var(--line)] px-2.5 py-2">
                      {cat.items.map((item) => {
                        const on = selected.includes(item.text.ne);
                        return (
                          <label key={item.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]">
                            <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 accent-[var(--brand)]" checked={on} onChange={() => toggle(item.text.ne)} />
                            <span className="text-[12px] leading-relaxed text-[var(--ink)]">{item.text.ne}</span>
                          </label>
                        );
                      })}
                      {cat.items.length === 0 && <p className="py-2 text-center text-[11px] text-[var(--ks-muted)]">{p("यो वर्गमा उद्देश्य छैनन्", "No objectives in this category")}</p>}
                    </div>
                  )}
                </div>
              );
            })}
            {cats.length === 0 && !libQ.isLoading && (
              <p className="py-4 text-center text-[11.5px] text-[var(--ks-muted)]">{p("कुनै वर्ग भेटिएन", "No categories found")}</p>
            )}
          </div>
        </div>

        {/* ── right: selected objectives (ordered, editable) ── */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
            {p(`छानिएका उद्देश्य — प्रवन्धपत्रको दफा ४ मा यही क्रममा छापिन्छ (${toNepaliDigits(selected.length)})`, `Selected objectives — printed in this order in Clause 4 (${selected.length})`)}
          </p>
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {selected.map((text, i) => (
              <div key={`${i}-${text.slice(0, 12)}`} className="group flex items-start gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5">
                <span className="mt-0.5 inline-flex min-w-[28px] items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] px-1.5 py-1 font-mono text-[11px] font-bold text-[var(--brand-fg)]">
                  {NEPALI_ORDER[i] ?? toNepaliDigits(i + 1)})
                </span>
                <textarea
                  className={cn(inputCls, "min-h-[44px] flex-1 resize-y border-0 bg-transparent px-1 py-1 text-[12px] leading-relaxed")}
                  rows={Math.min(3, Math.ceil(text.length / 46))}
                  value={text}
                  onChange={(e) => {
                    const next = [...selected];
                    next[i] = e.target.value;
                    setSelected(next);
                  }}
                  readOnly={!canEditPredefined}
                  title={canEditPredefined ? undefined : p("पूर्व-परिभाषित उद्देश्य सम्पादन योग्य छैन — तर हटाउन वा क्रम फेर्न मिल्छ", "Predefined objectives are not editable — but you can remove or reorder them")}
                />
                <div className="flex flex-col gap-0.5">
                  <button type="button" aria-label="move up" disabled={i === 0} onClick={() => move(i, -1)}
                    className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] hover:text-[var(--brand-fg)] disabled:opacity-30">
                    <Icon n="chevron" className="h-3 w-3 -rotate-90" />
                  </button>
                  <button type="button" aria-label="move down" disabled={i === selected.length - 1} onClick={() => move(i, 1)}
                    className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] hover:text-[var(--brand-fg)] disabled:opacity-30">
                    <Icon n="chevron" className="h-3 w-3 rotate-90" />
                  </button>
                  <button type="button" aria-label="remove" onClick={() => setSelected(selected.filter((s) => s !== text))}
                    className="rounded-md p-1 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] hover:text-[var(--crimson-fg)]">
                    <Icon n="close" className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
            {selected.length === 0 && (
              <p className="py-6 text-center text-[11.5px] text-[var(--ks-muted)]">
                {p("बायाँबाट वर्ग छानेर वा तल आफैं लेखेर उद्देश्य थप्नुहोस्", "Add objectives by picking a category on the left or writing your own below")}
              </p>
            )}
          </div>

          {/* custom objective adder */}
          <div className="mt-3 border-t border-[var(--line)] pt-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
              {p("आफ्नै उद्देश्य लेख्नुहोस् (नेपालीमा)", "Write your own objective (Nepali)")}
            </p>
            <textarea
              className={cn(inputCls, "min-h-[64px] resize-y text-[12.5px] leading-relaxed")}
              placeholder={p("जस्तैः प्रचलित कानून बमोजिम … गर्ने ।", "e.g. To carry on … as permitted by law.")}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
            />
            <Btn size="sm" variant="primary" icon="plus" className="mt-2"
              disabled={customText.trim() === ""}
              onClick={() => { setSelected([...selected, customText.trim()]); setCustomText(""); }}>
              {p("उद्देश्य थप्नुहोस्", "Add objective")}
            </Btn>
          </div>
        </div>
      </div>
      {error && <p className="mt-1 text-[10.5px] font-semibold text-[var(--crimson-fg)]">{error}</p>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   Dynamic field renderers (all 15 types)
   Exported: the Editor reuses DynField for master-DOCX documents
   (official-form documents have no block content — their edit mode
   is the dynamic form + server-rendered official PDF preview).
   ══════════════════════════════════════════════════════════════ */
export function DynField({ f, data, set, lang, error, profile, companyId, navigate }: {
  f: FieldDef; data: FormData; set: (key: string, value: unknown) => void; lang: Lang;
  error?: string;
  profile?: { shareholders: VaultShareholder[]; directors: VaultDirector[] } | null;
  companyId?: string | null;
  navigate?: (to: string) => void;
}) {
  const { p } = useApp();
  const label = lang === "ne" ? f.label.ne : f.label.en;
  const common = { required: !!f.required };
  const err = error ? <p className="mt-1 text-[10.5px] font-semibold text-[var(--crimson-fg)]">{error}</p> : null;
  /* the section grids are TWO columns wide (here and in the Editor) —
     clamp any larger colSpan to a full row: an unclamped col-span-3
     would spawn an implicit third track, collapsing the two real
     columns to 0px and squeezing the section's other fields into
     one-word-per-line slivers */
  const spanCls = f.colSpan !== undefined && f.colSpan >= 2 ? "sm:col-span-2" : "";

  switch (f.type) {
    /* दफा ४ — company objectives (library + custom) */
    case "objectives":
      return <ObjectivesField f={f} data={data} set={set} lang={lang} error={error} />;

    /* derived (auto-computed) fields render as read-only summaries */
    case "number":
    case "currency":
      if (f.derivedFrom) {
        const rawN = Number(String(data[f.key] ?? "").replace(/[^\d.-]/g, ""));
        const has = Number.isFinite(rawN) && rawN > 0;
        return (
          <div className={spanCls}>
            <Field label={`${label} · ${p("स्वतः गणना", "auto-computed")}`} required={f.required} hint={f.help ? (lang === "ne" ? f.help.ne : f.help.en) : undefined}>
              <div className="flex min-h-[42px] flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] px-3 py-2">
                {f.type === "currency" && <span className="font-mono text-[12px] text-[var(--ks-muted)]">रु</span>}
                <span className={cn("font-mono text-[14px] font-bold text-[var(--ink)]", !has && "text-[var(--ks-muted)]")}>
                  {has ? (f.type === "currency" ? toNepaliDigits(formatIndianNumber(rawN)) : toNepaliDigits(formatIndianNumber(rawN))) : p("माथिका फिल्डबाट गणना हुन्छ…", "computed from the fields above…")}
                </span>
                {f.type === "number" && has && <span className="text-[11px] font-semibold text-[var(--ks-muted)]">{p("कित्ता", "shares")}</span>}
                {has && (
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-fg)]">
                    ({numberToNepaliWords(rawN)})
                  </span>
                )}
              </div>
              {err}
            </Field>
          </div>
        );
      }
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required}>
            {f.type === "currency" ? (
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--ks-muted)]">रु</span>
                <input className={cn(inputCls, "pl-8 font-mono")} inputMode="numeric"
                  value={asString(data[f.key])}
                  onChange={(e) => set(f.key, e.target.value.replace(/[^\d.,]/g, ""))} />
              </div>
            ) : (
              <input className={cn(inputCls, "font-mono")} inputMode="numeric"
                value={asString(data[f.key])}
                onChange={(e) => set(f.key, e.target.value.replace(/[^\d.,]/g, ""))} />
            )}
            {err}
          </Field>
        </div>
      );
    case "textarea":
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required} hint={f.help ? (lang === "ne" ? f.help.ne : f.help.en) : undefined}>
            <textarea
              className={cn(inputCls, "min-h-[96px] resize-y leading-relaxed")}
              value={asString(data[f.key])}
              maxLength={f.validation?.maxLength}
              placeholder={f.placeholder ? (lang === "ne" ? f.placeholder.ne : f.placeholder.en) : undefined}
              onChange={(e) => set(f.key, e.target.value)}
            />
            {err}
          </Field>
        </div>
      );
    case "date": {
      const raw = asString(data[f.key]) || todayBsStr();
      let y = 2083, m = 1, d = 1;
      try { const bs = parseBs(raw); y = bs.year; m = bs.month; d = bs.day; } catch { /* defaults */ }
      const days = BS_CALENDAR[y] ?? BS_CALENDAR[2083];
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required}>
            <div className="grid grid-cols-3 gap-2">
              <select className={inputCls} value={y} onChange={(e) => set(f.key, `${e.target.value}-${String(m).padStart(2, "0")}-${String(Math.min(d, (BS_CALENDAR[Number(e.target.value)] ?? [31])[m - 1])).padStart(2, "0")}`)}>
                {BS_YEARS.map((yy) => <option key={yy} value={yy}>{lang === "ne" ? toNepaliNum(yy) : yy}</option>)}
              </select>
              <select className={inputCls} value={m} onChange={(e) => set(f.key, `${y}-${e.target.value}-${String(d).padStart(2, "0")}`)}>
                {BS_MONTHS_NE.map((mm, i) => <option key={mm} value={i + 1}>{lang === "ne" ? mm : BS_MONTHS_EN[i]}</option>)}
              </select>
              <select className={inputCls} value={d} onChange={(e) => set(f.key, `${y}-${String(m).padStart(2, "0")}-${e.target.value}`)}>
                {Array.from({ length: days[m - 1] ?? 30 }, (_, i) => i + 1).map((dd) => (
                  <option key={dd} value={dd}>{lang === "ne" ? toNepaliNum(dd) : dd}</option>
                ))}
              </select>
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] px-2.5 py-1.5 text-[11px]">
              <span className="font-bold text-[var(--ink)]">{toNepaliNum(`${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`)}</span>
              <Icon n="arrow" className="h-3 w-3 text-[var(--brand-fg)]" />
              <span className="font-semibold text-[var(--brand-fg)]">{bsToAdText(y, m, d)} AD</span>
            </p>
            {err}
          </Field>
        </div>
      );
    }
    case "dropdown": {
      /* cascading Nepal-geography dropdowns: District options follow the
         selected Province; Municipality / Rural Municipality options follow
         the selected District (all 77 districts + 753 local units).
         Prefix-aware: an address block keyed new_province / new_district /
         new_municipality cascades within itself, exactly like the bare
         province / district / municipality block. */
      const geoList =
        f.geoOptions === "district" ? districtsOfProvince(asString(data[geoParentKey(f.key, "province")]))
        : f.geoOptions === "municipality" ? localUnitsOfDistrict(asString(data[geoParentKey(f.key, "district")]))
        : null;
      const geoBlocked = geoList !== null && geoList.length === 0;
      const placeholder = geoBlocked
        ? f.geoOptions === "district"
          ? p("पहिले प्रदेश छान्नुहोस्…", "Select the province first…")
          : p("पहिले जिल्ला छान्नुहोस्…", "Select the district first…")
        : p("छान्नुहोस्…", "Select…");
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required} hint={f.help && geoList !== null ? (lang === "ne" ? f.help.ne : f.help.en) : undefined}>
            <select
              className={cn(inputCls, geoBlocked && "opacity-60")}
              value={asString(data[f.key])}
              disabled={geoBlocked}
              onChange={(e) => {
                set(f.key, e.target.value);
                /* cascade: a changed parent invalidates its geo children */
                for (const dep of geoDependentsOf(f.key)) set(dep, "");
              }}
            >
              <option value="">{placeholder}</option>
              {geoList !== null
                ? geoList.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))
                : (f.options ?? []).map((o) => (
                    <option key={o.value} value={o.value}>{lang === "ne" ? o.label.ne : o.label.en}</option>
                  ))}
            </select>
            {err}
          </Field>
        </div>
      );
    }
    case "radio":
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required}>
            <div className="flex flex-wrap gap-2">
              {(f.options ?? []).map((o) => (
                <button key={o.value} type="button" onClick={() => set(f.key, o.value)}
                  className={cn("rounded-xl border px-3 py-2 text-[12px] font-semibold transition-all duration-300",
                    asString(data[f.key]) === o.value
                      ? "grad-fill border-transparent text-white shadow-[0_10px_22px_-12px_var(--shadow-a)]"
                      : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                  {lang === "ne" ? o.label.ne : o.label.en}
                </button>
              ))}
            </div>
            {err}
          </Field>
        </div>
      );
    case "checkbox":
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required}>
            <button type="button" onClick={() => set(f.key, data[f.key] !== true)}
              className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-medium transition-all",
                data[f.key] === true ? "border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--ink)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)]")}>
              <span className={cn("flex h-5 w-5 items-center justify-center rounded-[6px] border", data[f.key] === true ? "border-transparent bg-[var(--success)] text-white" : "border-[var(--line-strong)]")}>
                {data[f.key] === true && <Icon n="check" className="h-3.5 w-3.5" sw={3.2} />}
              </span>
              {data[f.key] === true ? p("छ / Yes", "Yes") : p("छैन / No", "No")}
            </button>
            {err}
          </Field>
        </div>
      );
    case "address": {
      const addr = addressParts(data[f.key]);
      const part = (k: string) => addr[k] ?? "";
      const upd = (k: string, v: string) => set(f.key, { ...addr, [k]: v });
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <input className={inputCls} placeholder={p("प्रदेश", "Province")} value={part("province")} onChange={(e) => upd("province", e.target.value)} />
              <input className={inputCls} placeholder={p("जिल्ला", "District")} value={part("district")} onChange={(e) => upd("district", e.target.value)} />
              <input className={inputCls} placeholder={p("नगरपालिका", "Municipality")} value={part("municipality")} onChange={(e) => upd("municipality", e.target.value)} />
              <input className={inputCls} placeholder={p("वडा नं.", "Ward")} value={part("ward")} onChange={(e) => upd("ward", e.target.value)} />
              <input className={cn(inputCls, "col-span-2")} placeholder={p("टोल / सडक", "Street / tole")} value={part("street")} onChange={(e) => upd("street", e.target.value)} />
            </div>
            {err}
          </Field>
        </div>
      );
    }
    case "company":
    case "shareholder":
    case "director": {
      if (f.type === "company") {
        /* company select is rendered by the wizard itself (autofill panel) */
        return null;
      }
      const roster = f.type === "shareholder" ? (profile?.shareholders ?? []).map((s) => s.full_name)
        : f.type === "director" ? (profile?.directors ?? []).map((d) => d.full_name)
        : [];
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required} hint={roster.length > 0 ? p("कम्पनी अभिलेखबाट", "From your company records") : undefined}>
            {roster.length > 0 ? (
              <select className={inputCls} value={asString(data[f.key])} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">{p("छान्नुहोस्…", "Select…")}</option>
                {roster.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            ) : (
              <input className={inputCls} value={asString(data[f.key])} onChange={(e) => set(f.key, e.target.value)}
                placeholder={f.placeholder ? (lang === "ne" ? f.placeholder.ne : f.placeholder.en) : undefined} />
            )}
            {err}
          </Field>
        </div>
      );
    }
    case "file":
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required} hint={p("समीक्षा चरणमा अपलोड गर्नुहोस्", "Upload happens in the review step")}>
            <input className={cn(inputCls, "cursor-pointer")} type="text" readOnly value={asString(data[f.key]) || p("समीक्षामा अपलोड…", "Upload in review…")} />
            {err}
          </Field>
        </div>
      );
    case "repeating_table":
      return <RepeatTableField key={f.key} f={f} data={data} set={set} lang={lang} error={error} profile={profile} companyId={companyId} />;
    default:
      return (
        <div className={spanCls}>
          <Field label={label} required={f.required} hint={f.help ? (lang === "ne" ? f.help.ne : f.help.en) : undefined}>
            <input className={inputCls} value={asString(data[f.key])}
              placeholder={f.placeholder ? (lang === "ne" ? f.placeholder.ne : f.placeholder.en) : undefined}
              onChange={(e) => set(f.key, e.target.value)} />
            {err}
          </Field>
        </div>
      );
  }
}

/* ── Repeating table field ──────────────────────────────────── */
function RepeatTableField({ f, data, set, lang, error, profile, companyId }: {
  f: FieldDef; data: FormData; set: (key: string, value: unknown) => void; lang: Lang; error?: string;
  profile?: { shareholders: VaultShareholder[]; directors: VaultDirector[] } | null;
  companyId?: string | null;
}) {
  const { p, toast } = useApp();
  const qc = useQueryClient();
  const addSh = useAddShareholder(companyId ?? null);
  const [vaultBusy, setVaultBusy] = useState(false);
  const cols = f.tableColumns ?? [];
  const rows = Array.isArray(data[f.key]) ? (data[f.key] as Record<string, unknown>[]) : [];
  const upd = (i: number, key: string, v: unknown) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r));
    set(f.key, next);
  };
  const addRow = () => set(f.key, [...rows, Object.fromEntries(cols.map((c) => [c.key, ""]))]);
  const delRow = (i: number) => set(f.key, rows.filter((_, idx) => idx !== i));

  /* a people-roster table (founders / shareholders / applicants)
     prints its names arranged क) ख) ग) … on the letter and can sync
     both ways with the company vault */
  const isRoster = cols.some((c) => ROSTER_NAME_KEYS.includes(c.key));
  const shareholders = profile?.shareholders ?? [];
  const directors = profile?.directors ?? [];
  /* vault roster source — shareholders (with director posts) or, for
     एकल शेयरधनी vaults, the directors themselves */
  const vaultRoster = shareholders.length > 0
    ? shareholdersToRows(shareholders, cols, directors)
    : directorsToRows(directors, cols);

  /* arrange the vault's people into this table */
  const importFromVault = () => {
    if (vaultRoster.length === 0) return;
    set(f.key, vaultRoster);
    toast(
      p(`शेयरधनी व्यवस्थित — ${toNepaliNum(vaultRoster.length)} नाम क) ख) ग) क्रममा`, `${vaultRoster.length} shareholder name${vaultRoster.length > 1 ? "s" : ""} arranged in क) ख) ग) order`),
      "ok",
    );
  };

  /* arrange this roster's names into the company vault so every
     future document reuses the same shareholder list */
  const saveToVault = async () => {
    if (!companyId || rows.length === 0) return;
    const existing = new Set(shareholders.map((s) => (s.full_name ?? "").trim().toLowerCase()).filter(Boolean));
    const toAdd = rows
      .map((r) => ({
        full_name: String(r.name_ne ?? r.name ?? r.full_name ?? r.applicant_name ?? r.name_en ?? "").trim(),
        citizenship_no: r.citizenship_no ? String(r.citizenship_no).trim() : undefined,
        address: r.address ? String(r.address).trim() : undefined,
      }))
      .filter((x) => x.full_name !== "" && !existing.has(x.full_name.toLowerCase()));
    if (toAdd.length === 0) {
      toast(p("सबै नाम भल्टमा पहिले नै छन्", "All names are already in the vault"), "info");
      return;
    }
    setVaultBusy(true);
    try {
      for (const input of toAdd) await addSh.mutateAsync(input);
      await qc.invalidateQueries({ queryKey: ["company-profile", companyId] });
      toast(p(`${toNepaliNum(toAdd.length)} शेयरधनी भल्टमा सुरक्षित भयो`, `${toAdd.length} shareholder${toAdd.length > 1 ? "s" : ""} saved to the vault`), "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित गर्न सकिएन", "Could not save"), "warn");
    } finally {
      setVaultBusy(false);
    }
  };

  return (
    <div className="sm:col-span-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
            {lang === "ne" ? f.label.ne : f.label.en}
            {f.required && <span className="ml-1 text-[var(--crimson-fg)]">*</span>}
          </p>
          {isRoster && (
            <p className="mt-0.5 text-[10.5px] font-medium text-[var(--ks-muted)]">
              {p("नामहरू कागजातमा क) ख) ग) क्रममा मिलाएर छापिन्छन्", "Names print arranged in क) ख) ग) order on the letter")}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isRoster && vaultRoster.length > 0 && (
            <Btn size="sm" variant="soft" icon="users" onClick={importFromVault}>
              {shareholders.length > 0
                ? p(`भल्टबाट शेयरधनी (${toNepaliNum(shareholders.length)})`, `Import shareholders (${shareholders.length})`)
                : p(`भल्टबाट संचालक (${toNepaliNum(directors.length)})`, `Import directors (${directors.length})`)}
            </Btn>
          )}
          {isRoster && companyId && rows.length > 0 && (
            <Btn size="sm" variant="ghost" icon="save" onClick={saveToVault} disabled={vaultBusy}>
              {vaultBusy ? p("सुरक्षित हुँदै…", "Saving…") : p("भल्टमा सुरक्षित", "Save to vault")}
            </Btn>
          )}
          <Btn size="sm" variant="soft" icon="plus" onClick={addRow}>{p("पंक्ति थप्नुहोस्", "Add row")}</Btn>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
        <table className="w-full min-w-[520px] border-collapse text-[12px]">
          <thead>
            <tr className="bg-[var(--panel)]">
              {isRoster && (
                <th className="w-12 border-b border-[var(--line)] px-1.5 py-2 text-center text-[10.5px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">{p("क्र.", "#")}</th>
              )}
              {cols.map((c) => (
                <th key={c.key} className="border-b border-[var(--line)] px-2.5 py-2 text-left text-[10.5px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">
                  {lang === "ne" ? c.label.ne : c.label.en}
                  {c.required && <span className="text-[var(--crimson-fg)]">*</span>}
                </th>
              ))}
              <th className="w-10 border-b border-[var(--line)]" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_5%,transparent)]">
                {isRoster && (
                  <td className="border-b border-[var(--line)] px-1 py-1 text-center">
                    <span className="inline-flex min-w-[26px] items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] px-1.5 py-1 font-mono text-[11px] font-bold text-[var(--brand-fg)]">
                      {NEPALI_ORDER[i] ?? toNepaliNum(i + 1)}) 
                    </span>
                  </td>
                )}
                {cols.map((c) => (
                  <td key={c.key} className="border-b border-[var(--line)] px-1.5 py-1">
                    {c.type === "select" ? (
                      <select className={cn(inputCls, "min-w-[110px] border-0 bg-transparent px-1.5 py-1.5 text-[12px]")} value={String(row[c.key] ?? "")} onChange={(e) => upd(i, c.key, e.target.value)}>
                        <option value="">—</option>
                        {(c.options ?? []).map((o) => <option key={o.value} value={o.value}>{lang === "ne" ? o.label.ne : o.label.en}</option>)}
                      </select>
                    ) : (
                      <input
                        className={cn(inputCls, "border-0 bg-transparent px-1.5 py-1.5 text-[12px]", (c.type === "number" || c.type === "currency") && "font-mono")}
                        inputMode={c.type === "number" || c.type === "currency" ? "numeric" : "text"}
                        value={String(row[c.key] ?? "")}
                        onChange={(e) => upd(i, c.key, e.target.value)}
                      />
                    )}
                  </td>
                ))}
                <td className="border-b border-[var(--line)] px-1 text-center">
                  <button type="button" onClick={() => delRow(i)} aria-label="remove row"
                    className="rounded-lg p-1.5 text-[var(--ks-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] hover:text-[var(--crimson-fg)]">
                    <Icon n="close" className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={cols.length + 1 + (isRoster ? 1 : 0)} className="px-3 py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै पंक्ति छैन — थप्नुहोस्", "No rows yet — add one")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {error && <p className="mt-1 text-[10.5px] font-semibold text-[var(--crimson-fg)]">{error}</p>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   Shareholder live summary (Step D) — totals, ownership % and the
   paid-up consistency check, mirroring the server's sumSharesField
   validation so the visitor sees problems before generating.
   ══════════════════════════════════════════════════════════════ */
function ShareholderSummary({ data, spec, lang }: { data: FormData; spec: TemplateSpec; lang: Lang }) {
  const { p } = useApp();
  const rows = Array.isArray(data.shareholders)
    ? (data.shareholders as Record<string, unknown>[])
    : [];

  const num = (v: unknown) => {
    const en = String(v ?? "").replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
    const n = Number(en.replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const nominal = num(data.nominal_value);
  const paidShares = num(data.paid_up_shares);
  const totalShares = rows.reduce((s, r) => s + num(r.shares_subscribed), 0);
  const totalInvestment = nominal > 0 ? rows.reduce((s, r) => s + num(r.shares_subscribed) * nominal, 0) : 0;
  const mismatch = paidShares > 0 && totalShares > 0 && totalShares !== paidShares;

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
        {p("शेयर विवरण सारांश (स्वतः गणना)", "Share allocation summary (auto-computed)")}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase text-[var(--ks-muted)]">{p("कुल संस्थापक", "Founders")}</p>
          <p className="font-mono text-[15px] font-bold text-[var(--ink)]">{toNepaliDigits(rows.length)}</p>
        </div>
        <div className="rounded-lg bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase text-[var(--ks-muted)]">{p("कुल लिन कबुल शेयर", "Subscribed shares")}</p>
          <p className="font-mono text-[15px] font-bold text-[var(--ink)]">{rows.length ? toNepaliDigits(formatIndianNumber(totalShares)) : "—"}</p>
        </div>
        <div className="rounded-lg bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase text-[var(--ks-muted)]">{p("कुल लगानी (रु.)", "Total investment (NPR)")}</p>
          <p className="font-mono text-[15px] font-bold text-[var(--ink)]">{totalInvestment > 0 ? toNepaliDigits(formatIndianNumber(totalInvestment)) : "—"}</p>
        </div>
        <div className="rounded-lg bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase text-[var(--ks-muted)]">{p("चुक्ता शेयर (दफा ६ग)", "Paid-up shares (Clause 6ग)")}</p>
          <p className="font-mono text-[15px] font-bold text-[var(--ink)]">{paidShares > 0 ? toNepaliDigits(formatIndianNumber(paidShares)) : "—"}</p>
        </div>
      </div>

      {rows.length > 0 && totalShares > 0 && (
        <div className="mt-3 space-y-1.5">
          {rows.map((r, i) => {
            const sh = num(r.shares_subscribed);
            const pct = totalShares > 0 ? (sh / totalShares) * 100 : 0;
            const name = String(r.name_ne ?? r.name_en ?? `${i + 1}`).trim() || `${p("संस्थापक", "Founder")} ${i + 1}`;
            const witnessName = [r.witness_name, r.witness_surname].map((v) => String(v ?? "").trim()).filter(Boolean).join(" ");
            const witnessAddr = String(r.witness_address ?? "").trim();
            return (
              <div key={i}>
                <div className="flex items-center gap-2">
                  <span className="w-32 shrink-0 truncate text-[11.5px] font-semibold text-[var(--ink)]" title={name}>{name}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--line)_60%,transparent)]">
                    <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.max(2, pct)}%` }} />
                  </div>
                  <span className="w-24 shrink-0 text-right font-mono text-[11px] font-bold text-[var(--brand-fg)]">
                    {toNepaliDigits(formatIndianNumber(sh))} · {pct.toFixed(1)}%
                  </span>
                </div>
                {(witnessName || witnessAddr) && (
                  <p className="mt-0.5 pl-[8.5rem] text-[10.5px] text-[var(--ks-muted)]">
                    {p("साक्षी", "Witness")}: {witnessName || "—"}
                    {witnessAddr ? ` · ${witnessAddr}` : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {mismatch && (
        <div className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2">
          <p className="text-[11.5px] font-bold text-[var(--crimson-fg)]">
            {p(
              `संस्थापकको शेयर योग (${toNepaliDigits(formatIndianNumber(totalShares))}) चुक्ता शेयर संख्या (${toNepaliDigits(formatIndianNumber(paidShares))}) संग मिलेन — दफा ६(ग) बमोजिम मिलाउनुहोस्।`,
              `Shareholder total (${totalShares.toLocaleString()}) does not match the paid-up share count (${paidShares.toLocaleString()}) — adjust to match Clause 6(ग).`
            )}
          </p>
        </div>
      )}
      {!mismatch && paidShares > 0 && totalShares > 0 && (
        <p className="mt-2 text-[11px] font-semibold text-[var(--ok,var(--brand-fg))]">
          {p("✓ शेयर विभाजन चुक्ता पूँजीसंग मिल्यो — तालिका दफा १६ र नियम ५३ मा यही छापिन्छ।", "✓ Allocation matches the paid-up capital — the tables in Clause 16 and Article 53 will print exactly this.")}
        </p>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   Wizard
   ══════════════════════════════════════════════════════════════ */
/* ── Board Meeting Minute fiscal-year picker ───────────────────
   Replaces the single audit_fiscal_year text field for the meeting
   types whose templates print a fiscal year (AGM, Auditor Change,
   Section-51 लगत). The user picks a fiscal-year RANGE (or removes
   chips for any subset): one year → one document; several years →
   the server repeats the pack per year into ONE compiled
   Word/PDF file. Selection lives in data.audit_fiscal_years
   (full Nepali labels, e.g. २०८०/०८१); audit_fiscal_year mirrors
   the first selected year for validation/preview compatibility. */
const FY_MINUTE_TYPES = ["agm", "auditor_change", "section_51"] as const;

function fiscalYearLabel(startYear: number): string {
  /* document style: २०८२/०८३ (4-digit start, 3-digit end) */
  return `${toNepaliDigits(startYear)}/${toNepaliDigits(String((startYear + 1) % 1000).padStart(3, "0"))}`;
}

/** BS fiscal year (आ.व.) start year for a BS date — FY runs
 *  Shrawan (month 4) to Ashadh. Mirrors bsFiscalYear. */
function currentFiscalYearStart(): number {
  const t = todayBs();
  return t.month >= 4 ? t.year : t.year - 1;
}

function parseFiscalYears(data: FormData): string[] {
  const raw = data.audit_fiscal_years;
  if (Array.isArray(raw)) {
    const list = raw.map((v) => String(v ?? "").trim()).filter(Boolean);
    if (list.length > 0) return list;
  }
  const single = asString(data.audit_fiscal_year).trim();
  return single ? [single] : [];
}

function FiscalYearPicker({ f, data, onChange, error }: {
  f: FieldDef; data: FormData; onChange: (years: string[]) => void; error?: string;
}) {
  const { p, lang, toast } = useApp();
  const years = parseFiscalYears(data);
  const currentStart = currentFiscalYearStart();
  const options = useMemo(
    () => Array.from({ length: 14 }, (_, i) => currentStart - 10 + i),
    [currentStart]
  );
  const [fromYear, setFromYear] = useState(currentStart);
  const [toYear, setToYear] = useState(currentStart);

  /* default: the current fiscal year alone (= one document) */
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (parseFiscalYears(data).length === 0) onChange([fiscalYearLabel(currentStart)]);
  }, []);

  const addRange = () => {
    const lo = Math.min(fromYear, toYear);
    const hi = Math.max(fromYear, toYear);
    if (hi - lo > 9) {
      toast(p("एकपटकमा बढीमा १० आर्थिक वर्ष छान्नुहोस्", "Select at most 10 fiscal years at a time"), "warn");
      return;
    }
    const merged = [...years];
    for (let y = lo; y <= hi; y++) {
      const label = fiscalYearLabel(y);
      if (!merged.includes(label)) merged.push(label);
    }
    merged.sort();
    onChange(merged);
  };

  return (
    <div className="sm:col-span-2">
      <Field
        label={p("आर्थिक वर्ष छान्नुहोस् (एक वा धेरै)", "Select fiscal year(s)")}
        required
        hint={p("एउटा वर्ष = एउटा कागजात; धेरै वर्ष छान्दा प्रत्येक वर्षको कागजात एउटै Word/PDF फाइलमा संकलित हुन्छ।", "One year = one document; several years compile one document per year into a single Word/PDF file.")}
      >
        <div className="flex flex-wrap items-center gap-2">
          <select className={inputCls} value={fromYear} onChange={(e) => setFromYear(Number(e.target.value))} aria-label={p("देखि आर्थिक वर्ष", "From fiscal year")}>
            {options.map((y) => <option key={y} value={y}>{fiscalYearLabel(y)}</option>)}
          </select>
          <span className="text-[12px] font-semibold text-[var(--ks-muted)]">—</span>
          <select className={inputCls} value={toYear} onChange={(e) => setToYear(Number(e.target.value))} aria-label={p("सम्म आर्थिक वर्ष", "To fiscal year")}>
            {options.map((y) => <option key={y} value={y}>{fiscalYearLabel(y)}</option>)}
          </select>
          <Btn size="sm" variant="soft" icon="plus" onClick={addRange}>{p("थप्नुहोस्", "Add")}</Btn>
        </div>
        {years.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {years.map((y) => (
              <span key={y} className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--brand-fg)]">
                {y}
                <button
                  type="button"
                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-[color-mix(in_srgb,var(--brand)_25%,transparent)]"
                  title={p("हटाउनुहोस्", "Remove")}
                  onClick={() => onChange(years.filter((x) => x !== y))}
                >
                  <Icon n="x" className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[11.5px] font-semibold text-[var(--crimson-fg)]">
            {p("कम्तीमा एउटा आर्थिक वर्ष छान्नुहोस्", "Select at least one fiscal year")}
          </p>
        )}
        <p className="mt-1.5 text-[11px] text-[var(--ks-muted)]">
          {years.length === 1
            ? p("१ आर्थिक वर्ष — १ कागजात बन्छ।", "1 fiscal year — 1 document will be generated.")
            : years.length > 1
              ? p(`${toNepaliDigits(years.length)} आर्थिक वर्ष — ${toNepaliDigits(years.length)} कागजात एउटै फाइलमा संकलित हुन्छन्।`, `${years.length} fiscal years — ${years.length} documents compiled into a single file.`)
              : ""}
        </p>
        {f.help && <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{lang === "ne" ? f.help.ne : f.help.en}</p>}
        {error && <p className="mt-1 text-[11px] font-semibold text-[var(--crimson-fg)]">{error}</p>}
      </Field>
    </div>
  );
}

export default function Wizard() {
  const { route, p, lang, toast, navigate } = useApp();
  const authUser = useAuthStore((s) => s.user);
  const { services: rawServices } = useServices();
  const services = useMemo(() => {
    const extras = SERVICES.filter(
      (x) =>
        (x.slug === "fdi-project-proposal-nepal" || x.slug === "public-company-moa-aoa") &&
        !rawServices.some((s) => s.slug === x.slug)
    );
    return sortServiceCards(extras.length ? [...rawServices, ...extras] : rawServices);
  }, [rawServices]);
  const { companies } = { companies: useMyCompanies().data ?? [] };
  const { data: templates } = useTemplates("approved");

  /* step-0 default service: MOA & AOA (company-registration) — the free,
     most-used service. It must NEVER default to share-transfer: the
     Share Transfer Deed service has its own dedicated generator (guard
     below), and a share-transfer default would make the bare
     #/app/wizard entry + "Back to All Services" exit loop straight
     back into that dedicated pack instead of the step-0 picker. */
  const initialSlug = route.query.get("svc") ?? "company-registration";
  const resumeDocId = route.query.get("doc");
  const svc = useMemo(() => services.find((s) => s.slug === initialSlug) ?? services[5] ?? SERVICES[5], [initialSlug, services]);
  const serviceDetail = useServiceDetail(svc?.slug ?? null);

  /* doc state */
  const [docId, setDocId] = useState<string | null>(resumeDocId);
  const [nonProfitOpen, setNonProfitOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [docLang, setDocLang] = useState<"ne" | "en" | "both">("ne");
  const [data, setData] = useState<FormData>({});
  const [showErrors, setShowErrors] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [payInfo, setPayInfo] = useState<{ amount: number } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  /* phase-2 checkout: the hosted gateway page (sandbox simulator in
     dev, the real gateway in production) framed inside the modal */
  const [payCheckout, setPayCheckout] = useState<{ url: string; txnId: string } | null>(null);
  /* Phase 3 — Khalti QR manual payment (Transaction ID + admin
     verification) for one-time Paid Service Card documents */
  const [qrPay, setQrPay] = useState<{ txnId: string; amount: number } | null>(null);
  const { qr } = usePaymentQr();
  const initiateManualPay = useInitiateManualPayment();
  /* Hosted-gateway buttons come from the admin-controlled live
     catalogue (Admin → Payments). The Khalti WALLET option is not
     offered — the QR button below covers Khalti payments. */
  const { methods: liveMethods } = usePaymentMethods();
  const hostedMethods = liveMethods.filter((m) => m.name !== "Khalti QR");
  const [genFiles, setGenFiles] = useState<{ id: string; format: string; file_name: string; size_bytes: number; download_url: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* step-0 service picker: ALL services (same catalogue as the public
     portal's All Services section) + bilingual search filter */
  const [svcQ, setSvcQ] = useState("");
  const filteredServices = useMemo(() => {
    const q = svcQ.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      s.title.en.toLowerCase().includes(q) || s.title.ne.includes(svcQ.trim()) ||
      s.office.toLowerCase().includes(q) || s.cat.includes(q));
  }, [svcQ, services]);

  /* template for current service — TWO DOORS on the company-setup
     dashboard: when the service carries both a multi-founder master
     and a single-company "…-single" master (the free MOA & AOA
     registration service), the entity_mode choice picks which
     official Word file renders the document. Before the choice is
     made (and for every other service) the regular template is
     used, exactly as before.
     DECLARATION (घोषणापत्र): the service carries BOTH declaration
     masters — the declaration_type choice (संस्थागत / व्यक्तिगत)
     switches which official Word file renders, exactly like the
     entity_mode swap: same service, shared field keys, so the
     visitor's entries survive the switch.
     BOARD MEETING MINUTE (सञ्चालक समितिको निर्णय): the five-option
     minute-type picker drives the template — वार्षिक साधारण सभा
     (AGM) renders from the agm-minute official master, दफा ५१
     (Section 51) renders from the dafa51-logat official master, दफा ९२
     (Section 92) renders from the dafa92 official master, अडिटर
     परिवर्तनको माइन्युट renders from the auditor-change official
     master and सामान्य साधारण सभा (General Meeting) renders from
     the general-minute official master (the original universal
     बैठकको निर्णय (माइन्युट) Word file) — every choice carries its
     own template and never renders from another format's file.
     SHARE CAPITAL INCREASE (पुँजी वृद्धि): the format step drives the
     capital-increase master (the Section 51 statement is no longer
     offered on this service; a draft saved while it was still offered
     keeps rendering until the pack is chosen). */
  const templateCode = useMemo(() => {
    if (!templates || !serviceDetail.data?.id) return null;
    const candidates = templates.filter((x) => x.service_id === serviceDetail.data!.id);
    if (candidates.length === 0) return null;
    /* board-minute type switch: AGM → agm-minute master; दफा ५१ →
     * dafa51-logat master; दफा ९२ → dafa92 master; अडिटर परिवर्तन →
     * auditor-change master; सामान्य साधारण सभा → general-minute
     * master (the universal बैठकको निर्णय (माइन्युट) official
     * Word file) */
    const minuteType = asString(data.minute_type);
    if (svc?.slug === "board-minute") {
      if (minuteType === "agm") {
        const agm = candidates.find((x) => x.code === "agm-minute");
        return agm?.code ?? null;
      }
      if (minuteType === "section_51") {
        const dafa51 = candidates.find((x) => x.code === "dafa51-logat");
        return dafa51?.code ?? null;
      }
      if (minuteType === "section_92") {
        const dafa92 = candidates.find((x) => x.code === "dafa92");
        return dafa92?.code ?? null;
      }
      if (minuteType === "auditor_change") {
        const auditorChange = candidates.find((x) => x.code === "auditor-change");
        return auditorChange?.code ?? null;
      }
      if (minuteType === "general") {
        const generalMinute = candidates.find((x) => x.code === "general-minute");
        return generalMinute?.code ?? null;
      }
      return null;
    }
    /* capital-change format: the capital-increase pack master (the
     * Section 51 option was removed from this service; the branch
     * stays only for a draft saved while it was still offered) */
    const capitalFormat = asString(data.capital_format) || "capital_pack";
    if (svc?.slug === "capital-change") {
      if (capitalFormat === "dafa51") {
        const dafa51 = candidates.find((x) => x.code === "dafa51-capital");
        return dafa51?.code ?? null;
      }
      if (capitalFormat === "capital_pack") {
        const pack = candidates.find((x) => x.code === "capital-increase");
        return pack?.code ?? null;
      }
      return null;
    }
    /* declaration-type switch: declaration-institutional / declaration-individual */
    const declType = asString(data.declaration_type);
    if (declType) {
      const declMatch = candidates.find((x) => x.code === `declaration-${declType}`);
      if (declMatch) return declMatch.code ?? null;
    }
    const single = asString(data.entity_mode) === "single";
    const match = single
      ? candidates.find((x) => x.code.endsWith("-single"))
      : candidates.find((x) => !x.code.endsWith("-single"));
    return (match ?? candidates[0]).code ?? null;
  }, [templates, serviceDetail.data, data.entity_mode, data.declaration_type, data.minute_type, data.capital_format, svc?.slug]);
  const { data: templateDetail } = useTemplate(templateCode, { published: true });
  const spec: TemplateSpec | null = templateDetail?.spec ?? null;
  /* Official master-DOCX template: documents render FROM the original
     government Word file — the preview is the server-rendered official
     PDF, not the generic block model. */
  const isMaster = !!spec?.masterDocx;

  const resumeDocQ = useDocument(resumeDocId ?? null);
  const resumeDoc = resumeDocQ.data ?? null;
  const { data: attachments, refetch: refetchAttachments } = useDocumentAttachments(docId);
  const { data: docFiles } = useDocumentFiles(docId);
  const createDoc = useCreateDocument();
  const generate = useGenerateDocument();
  const restore = useRestoreVersion();
  const uploadAtt = useUploadAttachment();
  const initiatePay = useInitiateDocumentPayment();
  const verifyPay = useVerifyPayment();

  /* company profile for preview + selector fields */
  const companyId = asString(data.company) || null;
  const profileQ = useCompanyProfile(companyId);
  const profile = profileQ.data ?? null;

  /* ── official master-DOCX live preview (server-rendered PDF, or
        DOCX rendered in-browser when PDF bridge is unavailable) ── */
  const [masterUrl, setMasterUrl] = useState<string | null>(null);
  const [masterDocxUrl, setMasterDocxUrl] = useState<string | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterError, setMasterError] = useState<string>("");
  const masterUrlRef = useRef<string | null>(null);
  const masterDocxUrlRef = useRef<string | null>(null);
  const masterSeq = useRef(0);

  /* every binding's value must be present before the official preview can render */
  const masterReady = useMemo(() => masterBindingsReady(spec?.masterDocx, data), [spec, data]);

  useEffect(() => {
    if (!isMaster || !docId) return;
    if (!masterReady) return;
    const seq = ++masterSeq.current;
    const timer = setTimeout(async () => {
      setMasterBusy(true);
      setMasterError("");
      try {
        const preview = await fetchMasterPreviewAny(docId, data);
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
          /* Fallback: render DOCX in-browser (layout-preserving) when PDF bridge unavailable */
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
    }, 1200);
    return () => clearTimeout(timer);
     
  }, [isMaster, docId, masterReady, data]);

  useEffect(() => () => {
    if (masterUrlRef.current) URL.revokeObjectURL(masterUrlRef.current);
    if (masterDocxUrlRef.current) URL.revokeObjectURL(masterDocxUrlRef.current);
  }, []);

  /* ── company vault autofill: identity fields from the saved profile.
     Fills the spec's identity keys (company name NE/EN, district,
     municipality, ward, street) plus the generic company_name — only
     when a key is empty or still holds the previous auto-filled
     snapshot, so user edits always win and switching the vault
     company refreshes untouched auto-filled values.
     SPEC-DECLARED prefill (autoFromCompany): fields whose spec names a
     company-profile attribute (registration no., PAN, the capital
     structure figures of the capital-change master) pull it from the
     selected company the same non-destructive way. ── */
  const lastAutoValues = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!profile) return;
    const fieldKeys = new Set((spec?.fields ?? []).map((f) => f.key));
    const c = profile.company;
    const auto: Record<string, string> = {};
    const put = (k: string, v: string | null | undefined) => {
      const t = (v ?? "").trim();
      if (t && fieldKeys.has(k)) auto[k] = t;
    };
    put("company_name", c.name_ne);
    put("company_name_ne", c.name_ne);
    put("company_name_en", c.name_en);
    put("district", c.district);
    put("municipality", c.municipality);
    put("street_tole", c.street_address);
    if (c.ward_no != null && fieldKeys.has("ward_no")) auto.ward_no = String(c.ward_no);
    /* composed registered-office address (the certified-copy
       letterhead print): street, municipality, वडा, district —
       editable like every other auto-filled value */
    if (fieldKeys.has("registered_address")) {
      const composed = [
        c.street_address,
        c.municipality,
        c.ward_no != null ? `वडा ${toNepaliNum(c.ward_no)}` : null,
        c.district,
      ].filter((x) => (x ?? "").toString().trim() !== "").join(", ");
      put("registered_address", composed);
    }
    /* applicant contact — the first director's phone (when the vault
       carries one; the field stays manual otherwise) */
    const firstDirector = (profile.directors ?? [])[0];
    if (firstDirector?.phone) put("contact_no", String(firstDirector.phone));
    /* spec-declared profile prefill — autoFromCompany attributes */
    const companyRecord = c as unknown as Record<string, unknown>;
    for (const f of spec?.fields ?? []) {
      if (!f.autoFromCompany) continue;
      const v = companyRecord[f.autoFromCompany];
      if (v == null) continue;
      put(f.key, typeof v === "number" ? String(v) : String(v));
    }
    if (Object.keys(auto).length === 0) return;
    const patch: Record<string, string> = {};
    for (const [k, v] of Object.entries(auto)) {
      const current = asString(data[k]).trim();
      if (current === "" || current === lastAutoValues.current[k]) {
        lastAutoValues.current[k] = v;
        if (current !== v) patch[k] = v;
      }
    }
    if (Object.keys(patch).length > 0) {
      dirty.current = true;
      for (const [k, v] of Object.entries(patch)) set(k, v);
    }

  }, [profile, spec, data.company_name, data.company_name_ne, data.company_name_en, data.district, data.municipality, data.ward_no, data.street_tole, data.company]);

  /* ── company vault autofill: arrange the shareholder names into the
     founders/applicants roster so they print on the letter arranged
     क) ख) ग) … . Non-destructive — only fills an EMPTY table or a table
     that still holds the previous auto-arranged snapshot (user edits
     always win; the Import button re-arranges on demand). ── */
  const rosterField = useMemo(
    () => spec?.fields.find((f) => f.type === "repeating_table" && (f.tableColumns ?? []).some((c) => ROSTER_NAME_KEYS.includes(c.key))) ?? null,
    [spec],
  );
  const rosterValue = rosterField ? data[rosterField.key] : undefined;
  const rosterSnapshot = useMemo(
    () => (Array.isArray(rosterValue) ? JSON.stringify(rosterValue) : ""),
    [rosterValue],
  );
  const lastAutoRows = useRef<string>("");
  const autoArrangedFor = useRef<string>("");
  useEffect(() => {
    if (!profile || !rosterField) return;
    /* roster source: the vault's shareholders (posts pulled from their
       matching director positions); एकल शेयरधनी vaults that keep the
       person as a director only fall back to the directors */
    const shs = profile.shareholders ?? [];
    const dirs = profile.directors ?? [];
    const vaultRows = shs.length > 0
      ? shareholdersToRows(shs, rosterField.tableColumns ?? [], dirs)
      : directorsToRows(dirs, rosterField.tableColumns ?? []);
    if (vaultRows.length === 0) return;
    const vaultSnapshot = JSON.stringify(vaultRows);
    /* recognize the current rows as the vault arrangement (keeps the
       snapshot fresh after a manual Import or a vault update) */
    if (rosterSnapshot !== "" && rosterSnapshot === vaultSnapshot) {
      lastAutoRows.current = vaultSnapshot;
      autoArrangedFor.current = profile.company.id;
      return;
    }
    /* one automatic arrangement per company selection */
    if (autoArrangedFor.current === profile.company.id) return;
    const isEmpty = rosterSnapshot === "" || rosterSnapshot === "[]";
    const untouched = lastAutoRows.current !== "" && rosterSnapshot === lastAutoRows.current;
    if (!isEmpty && !untouched) return;
    lastAutoRows.current = vaultSnapshot;
    autoArrangedFor.current = profile.company.id;
    dirty.current = true;
    set(rosterField.key, vaultRows);
     
  }, [profile, rosterField, rosterSnapshot]);

  /* reset the arrangement memory when a different draft is resumed */
  useEffect(() => {
    if (resumeDocId) {
      lastAutoRows.current = "";
      autoArrangedFor.current = "";
    }
  }, [resumeDocId]);

  /* ── load defaults / resume draft ── */
  /* Defaults are applied PER TEMPLATE: switching services in step 0
     swaps the whole spec, so the new template's defaults (dates,
     dropdown defaults) must apply too — and a fresh document is
     started so the newly chosen service's template renders. */
  const defaultsAppliedFor = useRef<string>("");
  /* the service slug a template switch happened under — an
     entity-mode swap (एकल ⇄ बहु) switches the master template but
     NOT the service, and both specs share identical field keys, so
     the visitor's entries survive the swap; only a real service
     switch starts from a clean slate. */
  const lastSvcSlug = useRef<string>("");
  /* keep docId in sync when the ?doc= param changes after mount
     (e.g. resuming a draft from My Documents while the wizard is
     already open) — the preview + autosave need it */
  useEffect(() => {
    if (resumeDocId && docId !== resumeDocId) setDocId(resumeDocId);
     
  }, [resumeDocId]);
  useEffect(() => {
    if (!spec || !templateCode) return;
    if (defaultsAppliedFor.current === templateCode) return;
    const prevTemplate = defaultsAppliedFor.current;
    defaultsAppliedFor.current = templateCode;
    const serviceChanged = lastSvcSlug.current !== (svc?.slug ?? "");
    lastSvcSlug.current = svc?.slug ?? "";
    const switching = prevTemplate !== "" && !resumeDocId;
    if (switching) {
      /* fresh document for the newly chosen template — the previous
         draft keeps its saved data server-side */
      setDocId(null);
      if (masterUrlRef.current) { URL.revokeObjectURL(masterUrlRef.current); masterUrlRef.current = null; }
      if (masterDocxUrlRef.current) { URL.revokeObjectURL(masterDocxUrlRef.current); masterDocxUrlRef.current = null; }
      setMasterUrl(null);
      setMasterDocxUrl(null);
      setMasterError("");
      /* the reset data holds only spec defaults — nothing user-entered
         to save yet, so a defaults-only phantom draft must not be
         autosaved the moment the switch lands */
      dirty.current = false;
    }
    /* entity-mode template swap: same service, same fields — keep
       what the visitor already typed (incl. entity_mode itself);
       service switch: start clean */
    const initial: FormData = switching && serviceChanged ? {} : { ...data };
    let touched = switching;
    for (const f of spec.fields) {
      if (f.defaultValue !== undefined && initial[f.key] === undefined) { initial[f.key] = f.defaultValue; touched = true; }
      if (f.type === "date" && !initial[f.key]) { initial[f.key] = todayBsStr(); touched = true; }
    }
    if (touched) setData(initial);
     
  }, [spec, templateCode]);

  /* resume: pull field data from the document's current version */
  const resumed = useRef(false);
  useEffect(() => {
    if (!resumeDoc?.versions || resumed.current || !resumeDocId) return;
    const current = resumeDoc.versions.find((v) => v.version_no === resumeDoc.current_version_no) ?? resumeDoc.versions[resumeDoc.versions.length - 1];
    if (current?.field_data && Object.keys(current.field_data).length > 0) {
      /* backfill spec defaults the older draft may pre-date (e.g. a
         required date) so the official preview can render */
      const merged: FormData = { ...current.field_data };
      let touched = false;
      if (spec) {
        for (const f of spec.fields) {
          if (f.defaultValue !== undefined && merged[f.key] === undefined) { merged[f.key] = f.defaultValue; touched = true; }
          if (f.type === "date" && !merged[f.key]) { merged[f.key] = todayBsStr(); touched = true; }
        }
      }
      setData(touched ? merged : current.field_data);
      setDocLang(spec?.language === "en" ? "en" : spec?.language === "both" ? "both" : "ne");
    }
    resumed.current = true;
     
  }, [resumeDoc, spec]);

  const set = useCallback((key: string, value: unknown) => {
    setData((d) => ({ ...d, [key]: value }));
  }, []);

  /* ── certified-copy document-type choice (between "Service &
     format" and "Party details") — rendered only when the attached
     template carries the requested_documents roster. The card IDS
     map onto the roster dropdown's option values IN SPEC ORDER, so
     the choice screen can never drift from what the engine prints. ── */
  const hasDocPick = useMemo(
    () => !!spec?.fields.some((f) => f.key === "requested_documents" && f.type === "repeating_table"),
    [spec],
  );
  const docPickField = useMemo(
    () => spec?.fields.find((f) => f.key === "requested_documents" && f.type === "repeating_table") ?? null,
    [spec],
  );
  const docCards = useMemo(() => {
    const opts = docPickField?.tableColumns?.[0]?.options ?? [];
    return CERTIFIED_DOC_TYPES.map((card, i) => ({ card, value: opts[i]?.value ?? "" }));
  }, [docPickField]);
  const docValueOfId = useCallback(
    (id: string) => docCards.find((c) => c.card.id === id)?.value ?? "",
    [docCards],
  );
  /* wizard step index of the choice screen (after Service & format,
     after the company-setup dashboard when one exists) — inlined
     entity_mode probe: hasSetup is declared further below */
  const docPickStep = 1 + (spec?.fields.some((f) => f.visibleWhen?.field === "entity_mode") ? 1 : 0);

  /* ?docs=share_register,moa — preselect from the service-detail
     page's Continue (survives the login redirect through `next`) */
  const docsParam = route.query.get("docs");
  const docsSeededFor = useRef("");
  useEffect(() => {
    if (!spec || !hasDocPick || !docsParam) return;
    const seedKey = `${docsParam}:${templateCode ?? ""}`;
    if (docsSeededFor.current === seedKey) return;
    docsSeededFor.current = seedKey;
    const rows = parseDocIds(docsParam)
      .map((id) => ({ document_type: docValueOfId(id) }))
      .filter((r) => r.document_type !== "");
    if (rows.length === 0) return;
    setData((d) => {
      const current = Array.isArray(d.requested_documents) ? d.requested_documents.length : 0;
      if (current > 0) return d;
      return { ...d, requested_documents: rows, doc_type_mode: rows.length > 1 ? "multiple" : "single" };
    });
  }, [spec, hasDocPick, docsParam, templateCode, docValueOfId]);

  /* card ids currently held in the requested_documents roster */
  const selectedDocIds = useMemo(() => {
    const rows = Array.isArray(data.requested_documents) ? (data.requested_documents as Record<string, unknown>[]) : [];
    const ids: string[] = [];
    for (const row of rows) {
      const v = String(row?.document_type ?? "");
      const c = docCards.find((x) => x.value !== "" && x.value === v);
      if (c && !ids.includes(c.card.id)) ids.push(c.card.id);
    }
    return ids;
  }, [data.requested_documents, docCards]);

  const toggleDocType = (id: string) => {
    const value = docValueOfId(id);
    if (!value) return;
    const multiple = asString(data.doc_type_mode) === "multiple";
    const rows = Array.isArray(data.requested_documents)
      ? [...(data.requested_documents as Record<string, unknown>[])]
      : [];
    const idx = rows.findIndex((r) => String(r?.document_type ?? "") === value);
    if (multiple) {
      if (idx >= 0) rows.splice(idx, 1);
      else rows.push({ document_type: value });
    } else {
      /* single mode: clicking a card selects it; clicking the
         selected card keeps it */
      if (idx >= 0) return;
      rows.length = 0;
      rows.push({ document_type: value });
    }
    setAndDirty("requested_documents", rows);
  };

  const setDocMode = (v: boolean) => {
    setAndDirty("doc_type_mode", v ? "multiple" : "single");
    if (!v) {
      /* back to single: keep only the first selected document */
      const rows = Array.isArray(data.requested_documents)
        ? (data.requested_documents as Record<string, unknown>[])
        : [];
      if (rows.length > 1) setAndDirty("requested_documents", [rows[0]]);
    }
  };

  /* ── derived fields (derivedFrom: divide / countRows / template) —
     auto-computed client-side exactly like the server does, so the
     form, validation and the official master-DOCX preview all agree.
     Idempotent: stops once every derived value is stable. ── */
  useEffect(() => {
    if (!spec) return;
    const derivedFields = spec.fields.filter((f) => f.derivedFrom);
    if (derivedFields.length === 0) return;
    const next = deriveFormData(spec, data);
    const patch: FormData = {};
    let changed = false;
    for (const f of derivedFields) {
      const nv = next[f.key];
      if (nv !== undefined && nv !== "" && String(data[f.key] ?? "") !== String(nv)) {
        patch[f.key] = nv;
        changed = true;
      }
    }
    if (changed) setData((d) => ({ ...d, ...patch }));
  }, [spec, data]);

  /* ── autosave (debounced) ── */
  const dirty = useRef(false);
  useEffect(() => {
    if (!spec || !dirty.current) return;
    const timer = setTimeout(async () => {
      try {
        setSaveState("saving");
        let id = docId;
        if (!id) {
          const doc = await createDoc.mutateAsync({
            service_id: svc?.slug ?? "",
            template_id: templateCode ?? undefined,
            company_id: asString(data.company) || undefined,
            field_data: data,
          });
          id = doc.id;
          setDocId(id);
        } else {
          await saveDocumentData(id, data, undefined, asString(data.company) || undefined);
        }
        setSaveState("saved");
        setSavedAt(new Date().toLocaleTimeString(lang === "ne" ? "ne-NP" : "en-GB", { hour: "2-digit", minute: "2-digit" }));
      } catch {
        setSaveState("error");
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [data, spec, docId, svc?.slug, templateCode, createDoc, lang]);

  const setAndDirty = useCallback((key: string, value: unknown) => {
    dirty.current = true;
    set(key, value);
  }, [set]);

  /* ── single-company mode (एकल कम्पनी): the sole promoter fields
     drive the ONE founder row the official master prints (दफा १६ /
     नियम ५३) — the multi-row table is hidden and this sync keeps the
     bound value, validation and the official preview in agreement.
     Switching to Single first carries the table's first row into the
     sole fields so nothing already typed is lost; switching back to
     Multiple simply re-opens the table with the synced row. ── */
  const lastSoleRow = useRef<string>("");
  const lastModeSwitch = useRef<string>("");
  useEffect(() => {
    const mode = asString(data.entity_mode);
    /* carry the first founder row into the sole fields on the switch
       to Single — once per switch, only when they are still empty */
    if (mode !== lastModeSwitch.current) {
      const prev = lastModeSwitch.current;
      lastModeSwitch.current = mode;
      if (mode === "single" && prev !== "single") {
        const rows = Array.isArray(data.shareholders) ? (data.shareholders as Record<string, unknown>[]) : [];
        const r = rows[0];
        const soleEmpty = SOLE_KEYS.every((k) => asString(data[k]).trim() === "");
        if (r && soleEmpty) {
          dirty.current = true;
          set("sole_founder_name", asString(r.name_ne));
          set("sole_founder_father", asString(r.father_husband_name));
          set("sole_founder_address", asString(r.address));
          set("sole_founder_citizenship_no", asString(r.citizenship_no));
          set("sole_founder_citizenship_district", asString(r.citizenship_district));
          set("sole_founder_shares", asString(r.shares_subscribed));
        }
        /* carry the founder row's witness into the sole-witness fields
           (only while they are still empty) so switching modes never
           drops a witness typed in the multiple table */
        const soleWitnessEmpty = SOLE_WITNESS_KEYS.every((k) => asString(data[k]).trim() === "");
        if (r && soleWitnessEmpty) {
          dirty.current = true;
          set("sole_witness_name", asString(r.witness_name));
          set("sole_witness_surname", asString(r.witness_surname));
          set("sole_witness_address", asString(r.witness_address));
          set("sole_witness_citizenship_no", asString(r.witness_citizenship_no));
          set("sole_witness_district", asString(r.witness_district));
        }
      }
    }
    if (mode !== "single") return;
    const row = soleFounderRow(data);
    if (!row) return; /* nothing to arrange yet */
    const snap = JSON.stringify([row]);
    if (snap === lastSoleRow.current) return;
    lastSoleRow.current = snap;
    const current = Array.isArray(data.shareholders) ? JSON.stringify(data.shareholders) : "";
    if (current === snap) return;
    dirty.current = true;
    set("shareholders", [row]);
  }, [data.entity_mode, data.shareholders, data.sole_founder_name, data.sole_founder_father,
      data.sole_founder_address, data.sole_founder_citizenship_no, data.sole_founder_citizenship_district,
      data.sole_founder_shares, data.sole_witness_name, data.sole_witness_surname,
      data.sole_witness_address, data.sole_witness_citizenship_no, data.sole_witness_district, set]);

  /* ── validation ── */
  const issues = useMemo(() => (spec ? validateFormData(spec, data) : []), [spec, data]);
  const issueFor = (key: string) => (showErrors ? issues.find((i) => i.field === key)?.message : undefined);
  const visibleFields = useMemo(
    () => (spec ? spec.fields.filter((f) => f.type !== "company" && isFieldVisible(f, data)) : []),
    [spec, data]
  );
  const stepFields = (n: number) => visibleFields.filter((f) => (f.step ?? 1) === n);
  const stepSections = (n: number) => {
    if (!spec) return [];
    const secs = spec.sections
      .filter((s) => s.step === n)
      .map((s) => ({ title: s.title, fields: visibleFields.filter((f) => f.section === s.id) }));
    /* sections whose every field is hidden (e.g. the founders table in
       single-company mode) must not render an empty header */
    const withFields = secs.filter((s) => s.fields.length > 0);
    if (withFields.length > 0) return withFields;
    return [{ title: { en: "", ne: "" }, fields: stepFields(n) }];
  };

  const completion = useMemo(() => {
    if (visibleFields.length === 0) return 0;
    const filled = visibleFields.filter((f) => {
      const v = data[f.key];
      if (f.type === "repeating_table") return Array.isArray(v) && v.length > 0;
      if (typeof v === "object" && v !== null) return Object.values(v as Record<string, unknown>).some((x) => String(x ?? "").trim() !== "");
      return v !== undefined && String(v).trim() !== "";
    }).length;
    return Math.round((filled / visibleFields.length) * 100);
  }, [visibleFields, data]);

  /* company-setup dashboard (between "Service & format" and "Party
     details") — rendered only when the attached template's form
     adapts to the single / multiple company choice (entity_mode
     visibleWhen fields); other services keep the original flow */
  const hasSetup = useMemo(
    () => !!spec?.fields.some((f) => f.visibleWhen?.field === "entity_mode"),
    [spec]
  );
  /* board-minute: the five-option meeting-type picker is a wizard-level
     step (service-scoped, NOT spec-scoped — it must render even while
     no template is attached, i.e. after choosing the format that
     awaits its own master) */
  const hasMinutePick = svc?.slug === "board-minute";
  const minuteType = asString(data.minute_type);
  /* a board-minute choice with no template attached on purpose (all
     five — AGM, दफा ५१, दफा ९२, अडिटर परिवर्तन and सामान्य साधारण
     सभा — carry their own masters today; the guard stays for any
     format added without one) */
  const minuteUnavailable = hasMinutePick && minuteType !== "" && minuteType !== "agm" && minuteType !== "section_51" && minuteType !== "section_92" && minuteType !== "auditor_change" && minuteType !== "general";
  /* capital-change: the format step (the capital-increase pack is the
     only offered format) — same wizard-level step pattern */
  const hasCapitalPick = svc?.slug === "capital-change";
  const capitalFormat = asString(data.capital_format) || "capital_pack";
  /* wizard step index of the five-option picker (right after
     "Service & format"; board-minute never carries a setup or doc-pick
     step today, but the arithmetic stays general) */
  const minutePickStep = 1;
  /* wizard step index of the capital-change format picker */
  const capitalPickStep = 1;
  /* wizard step index where spec step 1 (Party details) begins */
  const formStepOffset = (hasMinutePick ? 1 : 0) + (hasCapitalPick ? 1 : 0) + (hasSetup ? 1 : 0) + (hasDocPick ? 1 : 0) + 1;
  const steps = [
    p("सेवा र ढाँचा", "Service & format"),
    ...(hasMinutePick ? [p("बैठकको प्रकार", "Meeting type")] : []),
    ...(hasCapitalPick ? [p("कागजातको ढाँचा", "Document format")] : []),
    ...(hasSetup ? [p("कम्पनी सेटअप", "Company setup")] : []),
    ...(hasDocPick ? [p("कागजात छनोट", "Document type")] : []),
    p("पक्ष र विवरण", "Party details"),
    p("मुख्य सर्त", "Key terms"),
    p("मिति र हस्ताक्षर", "Dates & signatories"),
    p("समीक्षा र निर्यात", "Review & export"),
  ];
  const reviewStep = steps.length - 1;

  /* switching services can shrink the step list (setup-enabled
     template → plain template) while a late step is open — clamp the
     current step back into range so the wizard never points past the
     last step ("Step 6 of 5") */
  useEffect(() => {
    setStep((s) => Math.min(s, steps.length - 1));
  }, [steps.length]);

  /* ── preview ── */
  const previewDoc: RenderedDocument | null = useMemo(() => {
    if (!spec || spec.masterDocx) return null; /* official PDF preview instead */
    const renderCompany: RenderCompany | null = profile
      ? {
          id: profile.company.id,
          name: profile.company.name_en,
          nameNe: profile.company.name_ne,
          registrationNo: profile.company.registration_no,
          panVatNo: profile.company.pan_vat_no,
          companyType: profile.company.company_type,
          address: [profile.company.street_address, profile.company.municipality, profile.company.district, profile.company.province].filter(Boolean).join(", "),
          addressNe: [profile.company.street_address, profile.company.municipality, profile.company.ward_no ? `वडा ${toNepaliNum(profile.company.ward_no)}` : null, profile.company.district, profile.company.province].filter(Boolean).join(", "),
          capital: "",
          shareholders: profile.shareholders.map((s) => ({ name: s.full_name, shares: 0, percent: s.share_percent ?? 0, address: s.address ?? undefined })),
          directors: profile.directors.map((d) => ({ name: d.full_name, position: d.position ?? "", address: d.address ?? undefined })),
        }
      : null;
    let bsDate = todayBs();
    const dateField = spec.fields.find((f) => f.type === "date" && f.required);
    if (dateField && typeof data[dateField.key] === "string") {
      try { const bs = parseBs(data[dateField.key] as string); bsDate = bs; } catch { /* today */ }
    }
    const docNumber = resumeDoc?.doc_number ?? null;
    return resolveDocument(
      spec,
      data,
      {
        docNumber,
        company: renderCompany,
        user: { name: authUser?.full_name ?? "", phone: authUser?.phone ?? null, email: authUser?.email ?? null },
        bsDate,
        serviceTitle: svc?.title ?? null,
        templateTitle: { en: svc?.title.en ?? "", ne: svc?.title.ne ?? "" },
        officeName: spec.office,
        officeNameNe: spec.officeNe,
      },
      docLang === "en" ? "en" : "ne",
    );
  }, [spec, data, profile, docLang, authUser, svc, resumeDoc]);

  useEffect(() => { if (step === reviewStep) setHistOpen(false); }, [step, reviewStep]);

  /* ── navigation with validation gate ── */
  const tryNext = () => {
    /* the board-minute five-option picker needs an explicit choice
       before the form (or the unavailable notice) opens */
    if (hasMinutePick && step === minutePickStep) {
      if (!MINUTE_TYPES.some((m) => m.id === minuteType)) {
        setShowErrors(true);
        toast(p("पहिले बैठकको प्रकार छान्नुहोस्", "Choose the meeting type first"), "warn");
        return;
      }
    }
    /* the capital-change format step needs a valid choice before its
       form opens (the capital-increase pack) */
    if (hasCapitalPick && step === capitalPickStep) {
      if (!CAPITAL_FORMATS.some((f) => f.id === capitalFormat)) {
        setShowErrors(true);
        toast(p("पहिले कागजातको ढाँचा छान्नुहोस्", "Choose the document format first"), "warn");
        return;
      }
    }
    /* the company-setup dashboard needs an explicit single/multiple
       choice before the form opens — the choice drives which fields
       the rest of the wizard renders */
    if (hasSetup && step === 1) {
      const mode = asString(data.entity_mode);
      if (mode === "non_profit") {
        setNonProfitOpen(true);
        return;
      }
      if (mode !== "single" && mode !== "multiple") {
        setShowErrors(true);
        toast(p("पहिले एकल वा बहु कम्पनी मध्ये छान्नुहोस्", "Choose single or multiple companies first"), "warn");
        return;
      }
    }
    /* the certified-copy document-type choice needs at least one
       selected document before the form opens */
    if (hasDocPick && step === docPickStep) {
      const rows = Array.isArray(data.requested_documents) ? data.requested_documents : [];
      if (rows.length === 0) {
        setShowErrors(true);
        toast(p("कम्तीमा एउटा कागजात छान्नुहोस्", "Select at least one document type first"), "warn");
        return;
      }
    }
    /* Board Meeting Minute fiscal-year picker: at least one fiscal
       year must be selected before leaving Party Details (one year
       = one document; several = compiled multi-year file) */
    if (svc?.slug === "board-minute" && (FY_MINUTE_TYPES as readonly string[]).includes(minuteType) && step === formStepOffset + 1) {
      if (parseFiscalYears(data).length === 0) {
        setShowErrors(true);
        toast(p("कम्तीमा एउटा आर्थिक वर्ष छान्नुहोस्", "Select at least one fiscal year first"), "warn");
        return;
      }
    }
    if (step >= formStepOffset && step <= formStepOffset + 2 && spec) {
      const stepKeys = new Set(stepFields(step - formStepOffset + 1).map((f) => f.key));
      const stepIssues = issues.filter((i) => stepKeys.has(i.field));
      if (stepIssues.length > 0) {
        setShowErrors(true);
        toast(p("कृपया अघिका त्रुटिहरू सच्याउनुहोस्", "Please fix the highlighted errors first"), "warn");
        return;
      }
    }
    setShowErrors(false);
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  /* ── generate (with payment verification) ── */
  const runGenerate = async () => {
    if (!docId) {
      toast(p("पहिले केही विवरण भर्नुहोस्", "Fill in some details first"), "warn");
      return;
    }
    if (issues.length > 0) {
      setShowErrors(true);
      toast(p(`${toNepaliNum(issues.length)} त्रुटि भेटियो — सच्याएर पुनः प्रयास गर्नुहोस्`, `${issues.length} validation issue(s) — fix them and retry`), "warn");
      return;
    }
    setGenerating(true);
    try {
      const result = await generate.mutateAsync({ id: docId, format: "both" });
      setGenFiles(result.files);
      setPayInfo(null);
      if (result.warnings?.length) {
        toast(p(`कागजात तयार (DOCX मात्र) — नं. ${result.docNumber ?? ""} · PDF यस सर्वरमा उपलब्ध छैन`, `Document generated (DOCX only) — no. ${result.docNumber ?? ""} · PDF is not available on this server`), "warn");
      } else {
        toast(p(`कागजात तयार — नं. ${result.docNumber ?? ""}`, `Document generated — no. ${result.docNumber ?? ""}`), "ok");
      }
      void refetchAttachments();
    } catch (e) {
      const err = e as { status?: number; details?: { amount_npr?: number } };
      if (err?.status === 402 && err?.details?.amount_npr) {
        setPayInfo({ amount: err.details.amount_npr });
      } else {
        toast(e instanceof Error ? e.message : p("निर्माण असफल", "Generation failed"), "warn");
      }
    } finally {
      setGenerating(false);
    }
  };

  const payNow = async (gateway: string) => {
    if (!docId || !payInfo) return;
    setPayBusy(true);
    try {
      /* Phase 3 — Khalti QR manual payment: create the pending
         payment request and open the QR panel (Transaction ID
         submission + admin verification) instead of the hosted
         checkout frame. The server reuses any open manual session
         for this document (no duplicate purchases). */
      if (gateway === "manual") {
        const res = await initiateManualPay.mutateAsync({ document_id: docId });
        if (res.transaction.status === "success") {
          toast(p("भुक्तानी पहिले नै भइसकेको छ — कागजात बनाउनुहोस्", "This document is already paid — generate it now"), "ok");
          setPayInfo(null);
          await runGenerate();
        } else {
          setQrPay({ txnId: res.transaction.id, amount: res.transaction.amount_npr });
        }
        return;
      }
      const init = await initiatePay.mutateAsync({ documentId: docId, amountNpr: payInfo.amount, gateway });
      if (init.payment_url) {
        /* hosted checkout — frame it in the modal; the transaction
           settles on the gateway page (signed webhook), then the
           visitor confirms below and the wizard verifies + generates */
        setPayCheckout({ url: init.payment_url, txnId: init.transaction.id });
      } else if (init.transaction?.status === "success") {
        toast(p("भुक्तानी सफल — कागजात बनाइँदै", "Payment successful — generating document"), "ok");
        setPayInfo(null);
        await runGenerate();
      } else {
        toast(p("भुक्तानी सेसन बन्द भयो — पुनः प्रयास गर्नुहोस्", "Payment session closed — please retry"), "warn");
      }
    } catch {
      toast(p("भुक्तानी सुरु गर्न सकिएन — पुनः प्रयास गर्नुहोस्", "Could not start the payment — please retry"), "warn");
    } finally {
      setPayBusy(false);
    }
  };

  /* the visitor finished the hosted checkout — server-side verify is
     the ONLY success source the UI trusts */
  const confirmPaid = async () => {
    if (!payCheckout) return;
    setPayBusy(true);
    try {
      const res = await verifyPay.mutateAsync(payCheckout.txnId);
      if (res?.transaction?.status === "success") {
        toast(p("भुक्तानी सफल — कागजात बनाइँदै", "Payment successful — generating document"), "ok");
        setPayInfo(null);
        setPayCheckout(null);
        await runGenerate();
      } else {
        toast(p("भुक्तानी अझै पुष्टि भएको छैन — माथिको पृष्ठमा भुक्तानी सम्पन्न गरेर पुनः थिच्नुहोस् (बैंक स्थानान्तरण भएमा कार्यालयले प्रमाणीकरण गरेपछि मात्र कागजात खुल्छ)।", "Payment not confirmed yet — complete it on the page above and press again (bank-transfer payments are released only after office verification)."), "warn");
      }
    } catch {
      toast(p("पुष्टि गर्न सकिएन — भुक्तानी सम्पन्न गरेर पुनः थिच्नुहोस्", "Verification failed — complete the payment and press again"), "warn");
    } finally {
      setPayBusy(false);
    }
  };

  const closePayModal = () => {
    if (payBusy) return;
    setPayInfo(null);
    setPayCheckout(null);
  };

  const openPdf = async (url: string, name: string) => {
    try {
      const gatewayPort = process.env.NEXT_PUBLIC_API_PORT ?? "3001";
      const sep = url.includes("?") ? "&" : "?";
      const res = await fetch(`${url}${sep}XTransformPort=${gatewayPort}`, { credentials: "include" });
      const blob = await res.blob();
      window.open(URL.createObjectURL(blob), "_blank");
    } catch {
      void downloadDocFile(url, name);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files || !docId) return;
    for (const file of Array.from(files).slice(0, 5)) {
      try {
        await uploadAtt.mutateAsync({ id: docId, file });
      } catch {
        toast(p(`${file.name} अपलोड असफल`, `${file.name} failed to upload`), "warn");
      }
    }
    toast(p("संलग्न कागजात सुरक्षित भयो", "Attachments uploaded"), "ok");
    void refetchAttachments();
  };

  const files = genFiles.length > 0 ? genFiles : (docFiles ?? []);

  /* Back-to-all-services for the two dedicated generator screens.
     The step-0 catalogue grid (every service, same catalogue as the
     public portal's All Services section) lives at /app/wizard with
     NO ?svc= query. While a dedicated generator is open the hash is
     /app/wizard?svc=…, so navigate("/app/wizard") would be a silent
     no-op (parseHash().path is already /app/wizard — it only
     smooth-scrolls and the ?svc= query survives). Assigning the
     hash directly drops the query, hashchange fires and the
     wizard re-renders at step 0 with the full services grid. */
  const exitToAllServices = () => {
    if (window.location.hash.startsWith("#/app/wizard")) {
      window.location.hash = "#/app/wizard";
    } else {
      navigate("/app/wizard");
    }
    window.scrollTo({ top: 0 });
  };

  /* ═════ सामान्य निवेदन — dedicated visitor-driven auto-generator ═════
     The General Application service (svc=nibedan) renders its own
     dynamic format generator — application-type + sector-preset
     auto-fill, live A4 preview and direct Kalimati .docx download —
     instead of the generic wizard steps. Every other service keeps
     the wizard flow exactly as before. Both entry surfaces land
     here unchanged: Public Portal → All Services → General
     Application → wizard CTA, and Visitor Dashboard → Generate
     Document → service picker → General Application. */
  if (svc?.slug === "nibedan") {
    return <GeneralApplication onExit={exitToAllServices} />;
  }

  /* ═════ PAN/VAT दर्ता — dedicated visitor-driven auto-generator ═════
     The PAN/VAT Registration service (svc=pan-vat) renders its own
     dynamic format generator — registration-type choice + the
     dynamic उपस्थिति directors list, live 3-page A4 preview and
     direct Kalimati .docx download of the official pack
     (संचालक समितिको निर्णय माइन्युट + आन्तरिक राजस्व कार्यालय निवेदन +
     अख्तियारनामा तथा स्व–घोषणा पत्र with the लोकेसन नक्सा block) —
     instead of the generic wizard steps. Every other service keeps
     the wizard flow exactly as before. Both entry surfaces land
     here unchanged: Public Portal → All Services → PAN/VAT
     Registration → wizard CTA, and Visitor Dashboard → Generate
     Document → service picker → PAN/VAT Registration. */
  if (svc?.slug === "pan-vat") {
    return <PanVatRegistration onExit={exitToAllServices} />;
  }

  /* ═════ वार्षिक कर रिटर्न प्याक — dedicated visitor-driven auto-generator ═════
     The Annual Tax Return Pack service (svc=tax-return) renders its
     own dynamic format generator — D-01/D-03 form-type choice + the
     dynamic उपस्थिति directors list, live 3-page A4 preview and
     direct Kalimati .docx download of the official pack
     (संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय माइन्युट +
     आन्तरिक राजस्व कार्यालय निवेदन with the financial & tax
     summary table + वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा
     अख्तियारनामा पत्र) — instead of the generic wizard steps.
     Every other service keeps the wizard flow exactly as before.
     Both entry surfaces land here unchanged: Public Portal →
     All Services → Annual Tax Return Pack → wizard CTA, and
     Visitor Dashboard → Generate Document → service picker →
     Annual Tax Return Pack. */
  if (svc?.slug === "tax-return") {
    return <AnnualTaxReturnPack onExit={exitToAllServices} />;
  }

  /* ═════ ट्रेडमार्क दर्ता — dedicated visitor-driven auto-generator ═════
     The Trademark Registration service (svc=trademark) renders its
     own dynamic format generator — mark-type quick-picks + the
     dynamic उपस्थिति directors list, live 3-page A4 preview and
     direct Kalimati .docx download of the official pack
     (संचालक समितिको बैठक / एकल संचालकको निर्णय माइन्युट — पेटेन्ट,
     डिजाइन र ट्रेडमार्क ऐन, २०२२ + उद्योग विभाग ट्रेडमार्क शाखा
     निवेदन with the trademark specification table + ट्रेडमार्क
     नमुना (Specimen), अख्तियारनामा तथा स्व–घोषणा पत्र with the
     shaded specimen box) — instead of the generic wizard steps.
     Every other service keeps the wizard flow exactly as before.
     Both entry surfaces land here unchanged: Public Portal →
     All Services → Trademark Registration → wizard CTA, and
     Visitor Dashboard → Generate Document → service picker →
     Trademark Registration. */
  if (svc?.slug === "trademark") {
    return <TrademarkRegistration onExit={exitToAllServices} />;
  }

  /* ═════ अख्तियारनामा — dedicated visitor-driven auto-generator ═════
     The Power of Attorney service (svc=power-of-attorney) renders
     its own dynamic format generator — the primary Create / Revoke
     action selector (creation pages ONLY when Create — the
     revocation page is never included; the revocation notice ONLY
     when Revoke — creation pages are never included), creation
     sub-type chips (Special POA / General POA / Consent &
     Authorization), live conditional A4 preview and direct
     Kalimati .docx download of the official pack — instead of the
     generic wizard steps. Every other service keeps the wizard
     flow exactly as before. Both entry surfaces land here
     unchanged: Public Portal → All Services → Power of Attorney →
     wizard CTA, and Visitor Dashboard → Generate Document →
     service picker → Power of Attorney. */
  if (svc?.slug === "power-of-attorney") {
    return <PowerOfAttorney onExit={exitToAllServices} />;
  }

  /* ═════ कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड — dedicated visitor-driven auto-generator ═════
     The Initial Information & Share Distribution service
     (svc=initial-info-share) renders its own dynamic format
     generator — the CAMIS compliance pack: कम्पनी स्थापना तथा
     शुरु शेयर बाँडफाँड माइन्युट + लेखापरीक्षक नियुक्ति निर्णय +
     संचालक समितिको बैठक निर्णय + क्यामिस निवेदन पत्र + the
     12-column शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) + लगानीको
     श्रोत फारम, with dynamic shareholder / investor rows,
     auto-summed totals, live 6-page A4 preview and direct Kalimati
     .docx download — instead of the generic wizard steps. Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Initial Information and Share Distribution →
     wizard CTA, and Visitor Dashboard → Generate Document →
     service picker → Initial Information and Share Distribution. */
  if (svc?.slug === "initial-info-share") {
    return <InitialInfoShare onExit={exitToAllServices} />;
  }

  /* ═════ घर बहाल सम्झौता — dedicated visitor-driven auto-generator ═════
     The House Rent Agreement service (svc=rent-agreement) renders
     its own dynamic format generator — the 3-document rent pack
     (घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र with the landlord /
     tenant / property / financial tables and the शर्त क)–ङ)
     clauses + घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन
     पत्र with the संलग्न कागजात १–४ + घर बहाल भुक्तानी भरपाई
     तथा सम्झौता समाप्ति / खाली गर्ने सहमति पत्र with भाग (क)
     receipt and भाग (ख) settlement), with live 3-page A4
     preview and direct Kalimati .docx download — instead of the
     generic wizard steps. Every other service keeps the wizard
     flow exactly as before. Both entry surfaces land here
     unchanged: Public Portal → All Services → House Rent
     Agreement → wizard CTA, and Visitor Dashboard → Generate
     Document → service picker → House Rent Agreement. */
  if (svc?.slug === "rent-agreement") {
    return <HouseRentAgreement onExit={exitToAllServices} />;
  }

  /* ═════ सशक्तिकरण करारनामा — dedicated visitor-driven auto-generator ═════
     The Empowerment Contract service (svc=empowerment-contract)
     renders its own dynamic format generator — the 4-document
     empowerment suite (सशक्तिकरण करारनामा with the पहिलो पक्ष /
     दोस्रो पक्ष / करार अवधि party block table and the शर्त १.–५.
     clauses + सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम
     with the participant table and the मञ्जुरी तथा
     कबुलियतनामा consent block + सशक्तिकरण प्रगति प्रतिवेदन तथा
     सम्पन्नता प्रमाणिकरण with the 4-row milestone evaluation
     table + सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति
     पत्र), with live 4-page A4 preview and direct Kalimati .docx
     download — instead of the generic wizard steps. Every other
     service keeps the wizard flow exactly as before. Both entry
     surfaces land here unchanged: Public Portal → All Services →
     Empowerment Contract → wizard CTA, and Visitor Dashboard →
     Generate Document → service picker → Empowerment Contract. */
  if (svc?.slug === "empowerment-contract") {
    return <EmpowermentContract onExit={exitToAllServices} />;
  }

  /* ═════ रोजगार सम्झौता — dedicated visitor-driven auto-generator ═════
     The Employment Contract service (svc=employment-contract)
     renders its own dynamic format generator — the 4-document
     employment suite (नियुक्ति पत्र with the letterhead, the श्री
     employee block, the विषय line and the 5-row appointment
     summary table + रोजगार करारनामा per श्रम ऐन, २०७४ को दफा ११
     with the प्रथम पक्ष / दोस्रो पक्ष party table and the शर्त
     १.–७. clauses + कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा
     गोपनीयता कबुलियतनामा (NDA) with the 8-row KYC table and the
     declaration block + खण्ड (क) सेवा निरन्तरता पत्र and खण्ड (ख)
     अनुभव तथा कार्यमुक्ति प्रमाणपत्र), with live 4-page A4
     preview and direct Kalimati .docx download — instead of the
     generic wizard steps. Every other service keeps the wizard
     flow exactly as before. Both entry surfaces land here
     unchanged: Public Portal → All Services → Employment
     Contract → wizard CTA, and Visitor Dashboard → Generate
     Document → service picker → Employment Contract. */
  if (svc?.slug === "employment-contract") {
    const empMode = route.query.get("mode") === "view" ? "view" : "edit";
    return <EmploymentContract onExit={exitToAllServices} initialDocId={resumeDocId} initialMode={empMode} />;
  }

  /* ═════ शेयर हस्तान्तरण — dedicated visitor-driven auto-generator ═════
     The Share Transfer Deed service (svc=share-transfer) renders
     its own dynamic format generator — the official CAMIS Share
     Purchase & Sale suite (per-seller शेयर बिक्री निवेदन +
     per-buyer दाखिल खारेज (दा.खा.) निवेदन + per-transfer-pair
     शेयर बिक्री लिखत per कम्पनी ऐन, २०६३ को दफा ४२, with the
     MULTI-SHAREHOLDER AUTO-GENERATION rule when more than one
     party sells or buys + संचालक समितिको बैठक आह्वान + संचालक
     समितिको बैठकको निर्णय (माइन्युट) with the संचालकहरुको
     उपस्थिति table (संचालकको नाम + संचालकको पद ONLY) +
     नियमावली संशोधनको विशेष साधारण सभा माइन्युट तथा संशोधन
     विवरण + कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
     निवेदन पत्र + अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६
     को उपदफा १) with auto totals + लगानीको श्रोत फारम), with a
     live A4 preview carrying Zoom In / Zoom Out and Screen Fit
     (Fit to Screen / Fit Width) controls and direct Kalimati
     .docx download — instead of the generic wizard steps. Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Share Transfer Deed → wizard CTA, and Visitor
     Dashboard → Generate Document → service picker → Share
     Transfer Deed. NOTE — the guard reads the RESOLVED service slug
     (svc?.slug), exactly like every other dedicated generator:
     whichever way the Share Transfer Deed service gets selected —
     the explicit ?svc=share-transfer query, a picked card in the
     step-0 service picker, or any other entry — the visitor always
     lands on this dedicated generator and NEVER sees the generic
     wizard steps (Service & format / Party details / Key terms /
     Dates & signatories / Review & export) for this service. The
     step-0 default preselect is MOA & AOA, so the bare #/app/wizard
     entry ("Back to All Services" exit included) still opens the
     full service picker exactly as before. */
  if (svc?.slug === "share-transfer") {
    return <ShareTransferDeed onExit={exitToAllServices} />;
  }

  /* ═════ परिसमापन / खारेजी — dedicated visitor-driven auto-generator ═════
     The Liquidation / De-registration service (svc=liquidation)
     renders its own dynamic format generator — the official CAMIS
     Company Liquidation / De-registration suite (संचालक समितिको
     बैठक आह्वान + संचालक समितिको बैठकको निर्णय (माइन्युट) with the
     संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
     संचालकको पद + संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति
     माइन्युट) per दफा १२८ + विशेष साधारण सभाको निर्णय (माइन्युट)
     with the EGM shareholder attendance table + शोधक्षमताको
     घोषणापत्र (Declaration of Solvency — दफा १२७) with the
     directors' signatory table + लिक्विडेटरको अन्तिम खारेजी
     प्रतिवेदन (दफा १३३/१३४) with the 6-row report table + कम्पनी
     रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र with
     the संलग्न १–६ attachments list + आन्तरिक राजस्व कार्यालय
     (PAN खारेजी / कर चुक्ता) निवेदन with the संलग्न १–३ list),
     with a live A4 preview carrying Zoom In / Zoom Out and Screen
     Fit (Fit to Screen / Fit Width) controls and direct Kalimati
     .docx download — instead of the generic wizard steps. Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Liquidation / Deregistration → wizard CTA, and
     Visitor Dashboard → Generate Document → service picker →
     Liquidation / Deregistration. NOTE — the guard reads the
     RESOLVED service slug (svc?.slug), exactly like every other
     dedicated generator: whichever way the Liquidation /
     De-registration service gets selected — the explicit
     ?svc=liquidation query, a picked card in the step-0 service
     picker, or any other entry — the visitor always lands on this
     dedicated generator and NEVER sees the generic wizard steps
     (Service & format / Party details / Key terms / Dates &
     signatories / Review & export) for this service. */
  if (svc?.slug === "liquidation") {
    return <LiquidationDeregistration onExit={exitToAllServices} />;
  }

  /* ═════ प्रवन्धपत्र / नियमावली संशोधन — dedicated visitor-driven auto-generator ═════
     The MOA / AOA Amendment service (svc=company-amendment)
     renders its own dynamic format generator — the official CAMIS
     MOA / AOA Amendment suite (संचालक समितिको बैठक आह्वान +
     संचालक समितिको बैठकको निर्णय (माइन्युट) with the संचालकहरुको
     उपस्थिति table carrying ONLY संचालकको नाम and संचालकको पद +
     विशेष साधारण सभाको निर्णय (माइन्युट) with the EGM shareholder
     attendance table (क्र.सं. / नाम / कित्ता / दस्तखत) + प्रबन्धपत्र
     (MOA) संशोधन विवरण comparative table + नियमावली (AOA) तथा
     अन्य विवरण संशोधन comparative table + संशोधित प्रबन्धपत्र तथा
     नियमावलीको अद्यावधिक पाठ (Amended Text Sheet) + कम्पनी
     रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र + अन्य
     निकायमा अभिलेख अद्यावधिक निवेदन), with a live A4 preview
     carrying Zoom In / Zoom Out and Screen Fit (Fit to Screen /
     Fit Width) controls and direct Kalimati .docx download —
     instead of the generic wizard steps. Every other service
     keeps the wizard flow exactly as before. Both entry surfaces
     land here unchanged: Public Portal → All Services → MOA /
     AOA Amendment → wizard CTA, and Visitor Dashboard → Generate
     Document → service picker → MOA / AOA Amendment. NOTE — the
     guard reads the RESOLVED service slug (svc?.slug), exactly
     like every other dedicated generator: whichever way the
     MOA / AOA Amendment service gets selected — the explicit
     ?svc=company-amendment query, a picked card in the step-0
     service picker, or any other entry — the visitor always
     lands on this dedicated generator and NEVER sees the generic
     wizard steps for this service. */
  if (svc?.slug === "company-amendment") {
    return <MoaAoaAmendment onExit={exitToAllServices} />;
  }

  /* ═════ कम्पनी दर्ता खारेजी — dedicated visitor-driven auto-generator ═════
     The Company Registration Cancellation service
     (svc=company-cancellation) renders its own dynamic format
     generator — the official CAMIS Company Registration
     Cancellation (Section 136) suite (संचालक समितिको बैठक आह्वान +
     संचालक समितिको बैठकको निर्णय (माइन्युट) with the
     संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
     संचालकको पद + विशेष साधारण सभाको निर्णय (माइन्युट) with the
     EGM shareholder attendance table (क्र.सं. / नाम / कित्ता /
     दस्तखत) + संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा
     पत्र with the directors' signatory table + कम्पनी
     रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने निवेदन पत्र
     + आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन
     पत्र + स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता खारेजी
     निवेदन पत्र), with a live A4 preview carrying Zoom In /
     Zoom Out and Screen Fit (Fit to Screen / Fit Width) controls
     and direct Kalimati .docx download — instead of the generic
     wizard steps. Step १ also carries the Import Company
     selector, auto-filling the company, directors and
     shareholders from the visitor's saved system records. Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Company Registration Cancellation → wizard CTA,
     and Visitor Dashboard → Generate Document → service picker →
     Company Registration Cancellation. NOTE — the guard reads
     the RESOLVED service slug (svc?.slug), exactly like every
     other dedicated generator: whichever way the Company
     Registration Cancellation service gets selected — the
     explicit ?svc=company-cancellation query, a picked card in
     the step-0 service picker, or any other entry — the visitor
     always lands on this dedicated generator and NEVER sees the
     generic wizard steps for this service. */
  if (initialSlug === "public-to-private" || svc?.slug === "public-to-private") {
    return <PublicToPrivate onExit={exitToAllServices} docId={resumeDocId} />;
  }

  if (initialSlug === "private-to-public" || svc?.slug === "private-to-public") {
    return <PrivateToPublic onExit={exitToAllServices} docId={resumeDocId} />;
  }

  if (initialSlug === "foreign-company-branch-liaison" || svc?.slug === "foreign-company-branch-liaison") {
    return <ForeignCompanyBranchLiaison onExit={exitToAllServices} docId={resumeDocId} />;
  }

  if (initialSlug === "company-merger" || svc?.slug === "company-merger") {
    const mergerMode = route.query.get("mode") === "view" ? "view" : "edit";
    return <CompanyMerger onExit={exitToAllServices} initialDocId={resumeDocId} initialMode={mergerMode} />;
  }

  if (initialSlug === "public-company-moa-aoa" || svc?.slug === "public-company-moa-aoa") {
    const pcMode = route.query.get("mode") === "view" ? "view" : "edit";
    return <PublicCompanyMoaAoa onExit={exitToAllServices} initialDocId={resumeDocId} initialMode={pcMode} />;
  }

  if (initialSlug === "fdi-project-proposal-nepal" || svc?.slug === "fdi-project-proposal-nepal") {
    const fdiMode = route.query.get("mode") === "view" ? "view" : "edit";
    return <FdiProjectProposalNepal onExit={exitToAllServices} initialDocId={resumeDocId} initialMode={fdiMode} />;
  }

  if ((initialSlug === "company-registration" && route.query.get("mode") === "non-profit") || nonProfitOpen) {
    return (
      <NonProfitCompany
        onExit={() => {
          setNonProfitOpen(false);
          exitToAllServices();
        }}
        initialDocId={resumeDocId}
      />
    );
  }

  if (svc?.slug === "company-cancellation") {
    return <CompanyRegistrationCancellation onExit={exitToAllServices} />;
  }

  /* ═════ अदालती फारिसी / बकसपत्र — dedicated visitor-driven auto-generator ═════
     The Court Plaint (फारिसी) / Bakaspatra service (svc=court-plaint)
     renders its own dynamic format generator — the official Court
     Plaint & Bakaspatra suite (अदालतमा पेश गर्ने फिरादपत्र with the
     वादी / प्रतिवादी party boxes, बुँदा १–७ and the तपसिल land
     schedule table + वारेसनामा पत्र (Power of Attorney —
     मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा १४४) with the वारेस /
     पक्ष signature pair and साक्षी १–२ + अदालतमा पेश गर्ने
     प्रतिउत्तरपत्र (Written Statement) with the defendant's खण्डन
     बुँदा १–४ + मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of
     Gift) with the दाता / ग्रहीता विवरण बुँदा १–५ and the तपसिल
     land schedule table + स्थानीय तह (वडा कार्यालय) को बकसपत्र
     सिफारिस तथा चारकिल्ला/नाता प्रमाणित निवेदन with संलग्न १–३),
     every page carrying the दायाँ (Right) / बायाँ (Left) औंठाको
     छाप boxes, with a live A4 preview carrying Zoom In / Zoom Out
     and Screen Fit (Fit to Screen / Fit Width) controls and direct
     Kalimati .docx download — instead of the generic wizard steps.
     Step १ also carries the Import Company selector with the party
     role picker (वादी / प्रतिवादी १ / प्रतिवादी २ / दाता / ग्रहीता),
     auto-filling the chosen party from the visitor's saved system
     records and pre-filling the वारेस / साक्षी names from the
     company's directors. Every other service keeps the wizard flow
     exactly as before. Both entry surfaces land here unchanged:
     Public Portal → All Services → Court Plaint (फारिसी) / बकसपत्र →
     wizard CTA, and Visitor Dashboard → Generate Document →
     service picker → Court Plaint (फारिसी) / बकसपत्र. NOTE — the
     guard reads the RESOLVED service slug (svc?.slug), exactly
     like every other dedicated generator: whichever way the Court
     Plaint (फारिसी) / बकसपत्र service gets selected — the explicit
     ?svc=court-plaint query, a picked card in the step-0 service
     picker, or any other entry — the visitor always lands on this
     dedicated generator and NEVER sees the generic wizard steps
     for this service. */
  if (svc?.slug === "court-plaint") {
    return <CourtPlaintBakaspatra onExit={exitToAllServices} />;
  }

  /* ═════ उद्योग दर्ता प्रमाणपत्र — dedicated visitor-driven auto-generator ═══
     The Industry Registration Certificate service
     (svc=industry-registration) renders its own dynamic format
     generator — the official DOI Industry Registration (उद्योग
     विभाग, त्रिपुरेश्वर) suite (संचालक समितिको बैठक आह्वान सम्बन्धी
     सूचना + संचालक समितिको बैठकको निर्णय (माइन्युट) with the
     संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
     संचालकको पद + उद्योग दर्ताको विस्तृत विवरण (Industry Registration
     Detail Sheet) with the 12-row label/value table + वातावरणीय
     प्रभाव तथा प्रचलित कानून पालना गर्ने स्वघोषणा पत्र + उद्योग
     विभाग, त्रिपुरेश्वरमा उद्योग दर्ता प्रमाणपत्रको लागि निवेदन पत्र
     with the संलग्न कागजात १–५ + उद्योग दर्ता प्रमाणपत्र (ढाँचा)
     with the government header and the 11-row certificate table),
     with a live A4 preview carrying Zoom In / Zoom Out and Screen
     Fit (Fit to Screen / Fit Width) controls and direct Kalimati
     .docx download — instead of the generic wizard steps. चरण १
     also carries the Import Company selector, auto-filling the
     company fields, the chairperson and the संचालकहरुको उपस्थिति
     list from the visitor's saved system records (the industry,
     capital and capacity fields stay fillable/editable). Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Industry Registration Certificate → wizard CTA,
     and Visitor Dashboard → Generate Document → service picker →
     Industry Registration Certificate. NOTE — the guard reads
     the RESOLVED service slug (svc?.slug), exactly like every
     other dedicated generator: whichever way the Industry
     Registration Certificate service gets selected — the explicit
     ?svc=industry-registration query, a picked card in the step-0
     service picker, or any other entry — the visitor always lands
     on this dedicated generator and NEVER sees the generic wizard
     steps for this service. */
  if (svc?.slug === "industry-registration") {
    return <IndustryRegistrationCertificate onExit={exitToAllServices} />;
  }

  /* ═════ विदेशी लगानी — dedicated visitor-driven auto-generator ═══
     The Foreign Investment (विदेशी लगानी) service
     (svc=foreign-investment) renders its own dynamic format
     generator — the official DOI Foreign Investment Approval
     (विदेशी लगानी स्वीकृति — FITTA, 2075) suite (संचालक समितिको
     बैठक आह्वान सम्बन्धी सूचना + संचालक समितिको बैठकको निर्णय
     (माइन्युट) with the संचालकहरुको उपस्थिति table carrying ONLY
     संचालकको नाम and संचालकको पद + विदेशी लगानीको विस्तृत विवरण
     (Foreign Investment Detail Sheet) with the 12-row label/value
     table + विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र with
     the dual investor / company sign blocks + उद्योग विभाग,
     त्रिपुरेश्वरमा विदेशी लगानी स्वीकृतिको लागि निवेदन पत्र with
     the संलग्न कागजात १–५), with a live A4 preview carrying
     Zoom In / Zoom Out and Screen Fit (Fit to Screen / Fit
     Width) controls and direct Kalimati .docx download — instead
     of the generic wizard steps. चरण १ also carries the Import
     Company selector, auto-filling the company fields, the
     chairperson and the संचालकहरुको उपस्थिति list from the
     visitor's saved system records (the investor, investment,
     industry and capital fields stay fillable/editable). Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → Foreign Investment (विदेशी लगानी) → wizard CTA,
     and Visitor Dashboard → Generate Document → service picker →
     Foreign Investment (विदेशी लगानी). NOTE — the guard reads
     the RESOLVED service slug (svc?.slug), exactly like every
     other dedicated generator: whichever way the Foreign
     Investment (विदेशी लगानी) service gets selected — the explicit
     ?svc=foreign-investment query, a picked card in the step-0
     service picker, or any other entry — the visitor always lands
     on this dedicated generator and NEVER sees the generic
     wizard steps for this service. */
  if (svc?.slug === "foreign-investment") {
    return <ForeignInvestment onExit={exitToAllServices} />;
  }

  /* ═════ संयुक्त लगानी सम्झौता — dedicated visitor-driven auto-generator ═══
     The Joint Venture Agreement service (svc=joint-venture) renders
     its own dynamic format generator — the official English Joint
     Venture Agreement for filing with the Department of Industry,
     Tripureswor, Kathmandu, Nepal under the Foreign Investment and
     Technology Transfer Act, 2075 (2019) (FITTA) and the FITTA
     Rules, 2077 (2021) (centered JOINT VENTURE AGREEMENT title
     banner + the execution line + both party blocks + RECITALS
     with WHEREAS 1–3 + ARTICLE 1 through ARTICLE 7 with their x.x
     clauses + the Capital Structure & Shareholding comparison
     table (Particulars | Foreign Investor | Nepalese Party |
     Total / Remarks) + IN WITNESS WHEREOF + the dual party
     signature blocks + the two numbered witness lines), with a
     live A4 preview (Georgia — exactly as the .docx prints)
     carrying Zoom In / Zoom Out and Screen Fit (Fit to Screen /
     Fit Width) controls and direct .docx download — instead of
     the generic wizard steps. चरण १ also carries the Import
     Company selector, auto-filling the Nepalese Party block
     (company name, registration no., PAN, registered address and
     the authorized signatory) from the visitor's saved system
     records (the execution, foreign investor, capital,
     governance and witness fields stay fillable/editable).
     Every other service keeps the wizard flow exactly as before.
     Both entry surfaces land here unchanged: Public Portal → All
     Services → Joint Venture Agreement → wizard CTA, and Visitor
     Dashboard → Generate Document → service picker → Joint
     Venture Agreement. NOTE — the guard reads the RESOLVED
     service slug (svc?.slug), exactly like every other dedicated
     generator: whichever way the Joint Venture Agreement service
     gets selected — the explicit ?svc=joint-venture query, a
     picked card in the step-0 service picker, or any other entry
     — the visitor always lands on this dedicated generator and
     NEVER sees the generic wizard steps for this service. */
  if (svc?.slug === "joint-venture") {
    return <JointVentureAgreement onExit={exitToAllServices} />;
  }

  /* ═════ संचालक नियुक्ति / खारेज — dedicated visitor-driven auto-generator ═══
     The existing Company director Appointment / Removable service
     (svc=director-change) renders its own dynamic format generator
     — the official Companies Act, 2063 (Section 185 & 186) Company
     Secretary / Director Appointment & Removal pack. The visitor
     first picks the mode — नियुक्ति (Appointment) or खारेज
     (Removable) — and ONLY that mode's documents are linked,
     previewed and generated: नियुक्ति carries संचालक समितिको बैठक
     आह्वान सम्बन्धी सूचना (नियुक्ति कार्यसूची) + संचालक समितिको
     बैठकको निर्णय (माइन्युट) with the संचालकहरुको उपस्थिति table
     carrying ONLY संचालकको नाम and संचालकको पद + नियुक्ति प्रस्ताव
     १–३ + नयाँ नियुक्ति पत्र (Appointment Letter) + मञ्जुरीनामा
     तथा अयोग्य नरहेको स्वघोषणा पत्र + कम्पनी रजिष्ट्रारको
     कार्यालय, त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS अभिलेख —
     नियुक्ति), while खारेज carries the बैठक आह्वान सूचना (खारेज
     कार्यसूची) + माइन्युट with the same attendance table + खारेज
     प्रस्ताव १–२ + पदबाट खारेज / पदमुक्त गरिएको पत्र (Removal /
     Relieving Letter) + the CAMIS निवेदन पत्र (खारेजी) — never the
     other mode's documents. The wizard runs चरण १ मोड छान्नुहोस् →
     चरण २ कम्पनी, बैठक तथा निवेदन विवरण (with the Import Company
     selector auto-filling the company, chairperson and the
     संचालकहरुको उपस्थिति list from the visitor's saved system
     records) → चरण ३ संचालकहरुको उपस्थिति (नाम + पद मात्र) →
     चरण ४ मोड-अनुसारको विवरण (नियुक्ति: आगमनरत व्यक्ति / खारेज:
     बहिर्गमनरत व्यक्ति) → चरण ५ समीक्षा र डाउनलोड, with a live
     A4 preview (mode-filtered pages, Kalimati rendering) carrying
     Zoom In / Zoom Out and Screen Fit (Fit to Screen / Fit Width)
     controls and direct .docx download — instead of the generic
     wizard steps. Every other service keeps the wizard flow exactly
     as before. Both entry surfaces land here unchanged: Public
     Portal → All Services → Director Appointment / Removal →
     wizard CTA, and Visitor Dashboard → Generate Document →
     service picker → Director Appointment / Removal. NOTE — the
     guard reads the RESOLVED service slug (svc?.slug), exactly
     like every other dedicated generator: whichever way the Company
     director Appointment / Removable service gets selected — the
     explicit ?svc=director-change query, a picked card in the
     step-0 service picker, or any other entry — the visitor always
     lands on this dedicated generator and NEVER sees the generic
     wizard steps for this service. */
  if (svc?.slug === "director-change") {
    return <DirectorAppointmentRemoval onExit={exitToAllServices} />;
  }

  /* ═════ संचालक नियुक्ति — dedicated visitor-driven auto-generator ═══
     The new संचालक नियुक्ति (Director Appointment & Change — CAMIS)
     service (svc=director-appointment) renders its own dynamic format
     generator — the official Companies Act, 2063 (दफा ८६ तथा ८९)
     Director Appointment & Change pack. The visitor first picks the
     mode — संचालक गठन (Formation) or संचालक हेरफेर (Change) — and
     ONLY that mode's documents are linked, previewed and generated:
     संचालक गठन carries बैठक आह्वान सम्बन्धी सूचना (गठन कार्यसूची) +
     बैठकको निर्णय (माइन्युट) with the संचालकहरुको उपस्थिति table
     carrying ONLY संचालकको नाम and संचालकको पद + गठन प्रस्ताव १–२ +
     नयाँ संचालक नियुक्ति पत्र (Appointment Letter) + मञ्जुरीनामा
     तथा अयोग्य नरहेको स्वघोषणा पत्र + कम्पनी रजिष्ट्रारको कार्यालय,
     त्रिपुरेश्वरमा पेश गर्ने निवेदन पत्र (CAMIS — गठन), while
     संचालक हेरफेर carries the बैठक आह्वान सूचना (हेरफेर कार्यसूची)
     + माइन्युट with the same attendance table + हेरफेर प्रस्ताव १–३
     + संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको पत्र +
     नयाँ संचालक नियुक्ति पत्र + मञ्जुरीनामा तथा स्वघोषणा पत्र +
     the CAMIS निवेदन पत्र (हेरफेर) — never the other mode's
     documents. The wizard runs चरण १ मोड छान्नुहोस् → चरण २ कम्पनी,
     बैठक तथा CAMIS विवरण (with the Import Company selector
     auto-filling the company, chairperson and the संचालकहरुको
     उपस्थिति list from the visitor's saved system records) →
     चरण ३ संचालकहरुको उपस्थिति (नाम + पद मात्र) → चरण ४ नवनियुक्त
     तथा साविक संचालकको विवरण (साविक खण्ड हेरफेर मोडमा मात्र) →
     चरण ५ समीक्षा र डाउनलोड, with a live A4 preview (mode-filtered
     pages, Kalimati rendering) carrying Zoom In / Zoom Out and
     Screen Fit (Fit to Screen / Fit Width) controls and direct
     .docx download — instead of the generic wizard steps. Every
     other service keeps the wizard flow exactly as before. Both
     entry surfaces land here unchanged: Public Portal → All
     Services → संचालक नियुक्ति → wizard CTA, and Visitor Dashboard →
     Generate Document → service picker → संचालक नियुक्ति. NOTE —
     the guard reads the RESOLVED service slug (svc?.slug), exactly
     like every other dedicated generator: whichever way the
     संचालक नियुक्ति service gets selected — the explicit
     ?svc=director-appointment query, a picked card in the step-0
     service picker, or any other entry — the visitor always lands
     on this dedicated generator and NEVER sees the generic wizard
     steps for this service. */
  if (svc?.slug === "director-appointment") {
    return <DirectorAppointment onExit={exitToAllServices} />;
  }

  /* ═════ व्यवसायिक सम्झौता (Supply / Distribution / Franchise) —
     dedicated visitor-driven auto-generator ═══
     The Business Agreements service (svc=business-agreements)
     renders its own dynamic format generator — the agreement
     type picker (Supply / Distribution / Franchise) STRICTLY
     drives which document is linked and generated: Supply →
     व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT) with the
     Schedule of Goods/Services table, duration, delivery
     timeline/location, VAT/TDS payment terms,
     quality/replacement, confidentiality/force majeure/dispute
     resolution clauses and the dual party + witness signature
     blocks; Distribution → आधिकारिक वितरक सम्झौता पत्र
     (DISTRIBUTION AGREEMENT) with territory/exclusivity,
     duration, minimum sales target, distributor
     margin/commission, payment terms & security deposit,
     warehousing/MRP control, trademark/IP protection,
     termination/dispute resolution and the dual party + witness
     signature blocks; Franchise → फ्रेन्चाइज संचालन सम्झौता पत्र
     (FRANCHISE AGREEMENT) with brand/SOP/outlet location
     rights, franchise term, initial franchise fee, monthly
     royalty % & marketing fee % due day, SOP/training/quality
     standards, inspection/audit rights,
     confidentiality/2-year non-compete/de-branding on
     termination, dispute resolution and the dual party +
     witness signature blocks — all under मुलुकी देवानी संहिता,
     २०७४ and prevailing Nepali commercial law, with live A4
     preview carrying Zoom In / Zoom Out and Screen Fit (Fit to
     Screen / Fit Width) controls and direct Kalimati .docx
     download — instead of the generic wizard steps. Every other
     service keeps the wizard flow exactly as before. Both entry
     surfaces land here unchanged: Public Portal → All Services
     → Business Agreements → wizard CTA, and Visitor Dashboard →
     Generate Document → service picker → Business Agreements.
     NOTE — the guard reads the RESOLVED service slug
     (svc?.slug), exactly like every other dedicated generator:
     whichever way the Business Agreements service gets selected
     — the explicit ?svc=business-agreements query, a picked card
     in the step-0 service picker, or any other entry — the
     visitor always lands on this dedicated generator and NEVER
     sees the generic wizard steps for this service. */
  if (svc?.slug === "business-agreements") {
    return <BusinessAgreement onExit={exitToAllServices} />;
  }

  /* ═════ व्यवसाय / एकल स्वामित्व दर्ता (Business / Sole
     Proprietorship Registration) — dedicated visitor-driven
     auto-generator ═══
     The Business / Sole Proprietorship Registration service
     (svc=business-registration) renders its own dynamic format
     generator — the COMPLETE five-document registration pack
     under the Private Firm Registration Act, 2014 (प्राइभेट फर्म
     रजिष्ट्रेशन ऐन, २०१४) / Rules, 2034 (नियमावली, २०३४), the
     Civil Code, 2074 (मुलुकी देवानी संहिता, २०७४) and the
     Income Tax Act, 2058 / VAT Act, 2052. Clicking the card and
     'Next' links and generates the whole set cleanly:
     प्राइभेट फर्म दर्ता दरखास्त फाराम (with the 11-row
     specification table, the right/left ल्याप्चे thumbprint boxes
     and the proprietor signature block) + परिवारको मञ्जुरीनामा
     पत्र (family consent with thumbprint boxes and consent
     giver details) + वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र
     (ward office recommendation with enclosures) + घरबहाल
     सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि) (commercial lease
     under Civil Code, 2074 with clauses and
     landlord/proprietor/witness signatures) + आन्तरिक राजस्व
     कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT) दर्ता निवेदन तथा
     कबुलियतनामा (PAN/VAT registration application and taxpayer
     declaration/undertaking). The wizard runs चरण १ कार्यालय,
     फर्म तथा स्वामीको विवरण (with the Import Company selector
     auto-filling the firm's name & address — and the proprietor
     only when empty — from the visitor's saved system records) →
     चरण २ मञ्जुरी, वडा सिफारिस तथा बहाल सम्झौता → चरण ३ कर
     (PAN / VAT) दर्ता तथा अन्तिम पुनरावलोकन, with a live A4
     preview (the 5-document pack, Kalimati rendering) carrying
     Zoom In / Zoom Out and Screen Fit (Fit to Screen / Fit
     Width) controls and direct .docx download — instead of the
     generic wizard steps. Every other service keeps the wizard
     flow exactly as before. Both entry surfaces land here
     unchanged: Public Portal → All Services → Business / Sole
     Proprietorship Registration → wizard CTA, and Visitor
     Dashboard → Generate Document → service picker → Business /
     Sole Proprietorship Registration. NOTE — the guard reads the
     RESOLVED service slug (svc?.slug), exactly like every other
     dedicated generator: whichever way the Business / Sole
     Proprietorship Registration service gets selected — the
     explicit ?svc=business-registration query, a picked card in
     the step-0 service picker, or any other entry — the visitor
     always lands on this dedicated generator and NEVER sees the
     generic wizard steps for this service. */
  if (svc?.slug === "business-registration") {
    return <SoleProprietorship onExit={exitToAllServices} />;
  }

  /* ════════════════════════════════════════════════════════════
     RENDER (design preserved from the original Arena AI wizard)
     ════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("कागजात विजार्ड", "Document wizard")}</p>
          <h1 className="mt-1 font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {lang === "ne" ? svc?.title.ne : svc?.title.en}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ks-muted)]">
            <Badge tone={svc?.free ? "free" : "paid"}>{svc?.free ? p("निःशुल्क", "Free") : `रु ${(svc?.price ?? 0).toLocaleString("en-IN")}`}</Badge>
            <span className="flex items-center gap-1"><Icon n="landmark" className="h-3.5 w-3.5" />{spec ? (lang === "ne" ? spec.officeNe : spec.office) : svc?.office}</span>
            <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />{svc?.mins} {p("मिनेट", "min")}</span>
            {spec && <Badge tone="brand">{spec.docType.toUpperCase()}</Badge>}
            {resumeDoc?.doc_number && <span className="font-mono text-[11px] text-[var(--brand-fg)]">{resumeDoc.doc_number}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 sm:flex">
            <Ring pct={completion} size={34} stroke={4} label="" />
            <div>
              <p className="font-display text-[12px] font-extrabold text-[var(--ink)]">{toNepaliNum(completion)}% {p("पूर्ण", "complete")}</p>
              <p className="text-[10px] text-[var(--ks-muted)]">{p(toNepaliNum(steps.length) + " चरणमध्ये " + toNepaliNum(step + 1), `Step ${step + 1} of ${steps.length}`)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11px] font-semibold">
            <span className={cn("h-1.5 w-1.5 rounded-full transition-colors",
              saveState === "saving" ? "bg-[var(--warn)] anim-blink" : saveState === "saved" ? "bg-[var(--success)]" : saveState === "error" ? "bg-[var(--crimson)]" : "bg-[var(--ks-muted)]")} />
            <span className="text-[var(--ks-muted)]">
              {saveState === "saving" ? p("सुरक्षित गर्दै…", "Saving…")
                : saveState === "saved" ? `${p("स्वतः सुरक्षित", "Autosaved")} ${savedAt ? `· ${savedAt}` : ""}`
                : saveState === "error" ? p("सुरक्षित असफल", "Save failed")
                : p("ड्राफ्ट", "Draft")}
            </span>
          </div>
          <Btn size="sm" variant="outline" icon="notebook"
            onClick={async () => {
              if (docId) { await saveDocumentData(docId, data); toast(p("ड्राफ्ट सुरक्षित भयो", "Draft saved"), "ok"); setSaveState("saved"); }
              else toast(p("विवरण भर्दा स्वतः सुरक्षित हुन्छ", "Filling details autosaves"), "info");
            }}>{p("ड्राफ्ट सुरक्षित", "Save draft")}</Btn>
          <Btn size="sm" variant="soft" icon="scroll" onClick={() => setHistOpen((h) => !h)}>{p("संस्करण", "Versions")}</Btn>
        </div>
      </div>

      {/* progress */}
      <Card className="p-4">
        <Stepper steps={steps} current={step} onJump={(i) => i <= step && setStep(i)} />
        <div className="mt-3">
          <Meter pct={((step + 1) / steps.length) * 100} label={p("प्रगति", "Progress")} right={`${Math.round(((step + 1) / steps.length) * 100)}%`} />
        </div>
      </Card>

      {/* version history (real) */}
      {histOpen && (
        <Card className="p-5 anim-fade">
          <p className="font-display text-[13px] font-extrabold text-[var(--ink)]">{p("संस्करण इतिहास", "Version history")}</p>
          <ul className="mt-3 space-y-2">
            {(resumeDoc?.versions ?? []).slice().reverse().map((v) => (
              <li key={v.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5">
                <span className={cn("rounded-lg px-2 py-1 font-mono text-[10.5px] font-bold",
                  v.version_no === resumeDoc?.current_version_no ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)]" : "bg-[var(--panel-solid)] text-[var(--ks-muted)]")}>
                  v{toNepaliNum(v.version_no)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">
                    {v.version_no === resumeDoc?.current_version_no ? p("वर्तमान संस्करण", "Current version") : p("पुरानो संस्करण", "Previous version")}
                  </p>
                  <p className="truncate text-[10.5px] text-[var(--ks-muted)]">{new Date(v.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}</p>
                </div>
                {v.version_no !== resumeDoc?.current_version_no && docId && (
                  <Btn size="sm" variant="ghost" onClick={async () => {
                    await restore.mutateAsync({ id: docId, versionNo: v.version_no });
                    toast(p(`v${v.version_no} मा फर्काइयो — पुनः लोड गर्नुहोस्`, `Restored v${v.version_no} — reload to see it`), "info");
                    setHistOpen(false);
                  }}>{p("रिस्टोर", "Restore")}</Btn>
                )}
              </li>
            ))}
            {(resumeDoc?.versions ?? []).length === 0 && (
              <li className="rounded-xl border border-dashed border-[var(--line)] px-3 py-5 text-center text-[12px] text-[var(--ks-muted)]">
                {p("विवरण भर्दै गर्दा संस्करणहरू यहाँ देखिनेछन्।", "Versions appear here as you edit.")}
              </li>
            )}
          </ul>
        </Card>
      )}

      {/* split: form + preview — preview column is the wider one so the
          A4 page renders large enough to read; the sticky card fills the
          viewport height, showing the WHOLE page (fit-page default) */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:items-start">
        <Card className="p-5 sm:p-6">
          {/* STEP 0 — service & format */}
          {step === 0 && (
            <div className="space-y-5 anim-fade">
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                      <Icon n="grid" className="h-4 w-4 text-[var(--brand-fg)]" />
                    </span>
                    {p("सेवा छान्नुहोस्", "Choose the service")}
                  </p>
                  <span className="shrink-0 rounded-full border border-[color-mix(in_srgb,var(--brand)_25%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] px-2.5 py-1 font-display text-[10.5px] font-extrabold tracking-wide text-[var(--brand-fg)]">
                    {filteredServices.length === services.length
                      ? p(`${toNepaliNum(services.length)} सेवा`, `${services.length} services`)
                      : p(`${toNepaliNum(filteredServices.length)} / ${toNepaliNum(services.length)} सेवा`, `${filteredServices.length} / ${services.length} services`)}
                  </span>
                </div>
                {/* search filter — mirrors the public portal's All Services filter */}
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3.5 py-2.5 transition-all duration-300 focus-within:border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_10%,transparent)]">
                  <Icon n="search" className="h-4 w-4 shrink-0 text-[var(--ks-muted)]" />
                  <input value={svcQ} onChange={(e) => setSvcQ(e.target.value)}
                    placeholder={p("सेवा खोज्नुहोस्…", "Filter services…")}
                    className="w-full bg-transparent text-[13px] font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ks-muted)]" />
                  {svcQ && (
                    <button onClick={() => setSvcQ("")} aria-label={p("खोज मेटाउनुहोस्", "Clear search")}
                      className="shrink-0 text-[var(--ks-muted)] transition-colors hover:text-[var(--ink)]">
                      <Icon n="close" className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {/* all-services grid — taller panel so the cards sit comfortably;
                    the area extends down the panel instead of squeezing cards
                    (pt/pb give the hover-lift room inside the scroll clip) */}
                <div className="grid max-h-[min(62vh,620px)] gap-3 overflow-y-auto thin-scroll py-1.5 pr-1.5 sm:grid-cols-2">
                  {filteredServices.length === 0 && (
                    <p className="col-span-full rounded-xl border border-dashed border-[var(--line)] px-3 py-8 text-center text-[12px] text-[var(--ks-muted)]">
                      {p("खोजसँग मिल्ने सेवा भेटिएन।", "No services match your search.")}
                    </p>
                  )}
                  {filteredServices.map((s) => {
                    const on = svc?.slug === s.slug;
                    return (
                      <button key={s.slug} onClick={() => {
                        dirty.current = true;
                        window.location.hash = `#/app/wizard?svc=${s.slug}`;
                      }}
                        aria-pressed={on}
                        className={cn("group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border px-3.5 py-3 text-left transition-all duration-300",
                          on
                            ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_16px_34px_-20px_var(--shadow-a)]"
                            : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_45%,transparent)] hover:shadow-[0_18px_40px_-22px_var(--shadow-a)]")}>
                        {/* ambient brand glow that blooms on hover */}
                        <span className="pointer-events-none absolute -right-9 -top-9 h-[72px] w-[72px] rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-20 grad-fill" />
                        {/* icon tile — fills with the brand gradient on hover / select */}
                        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all duration-300",
                          on
                            ? "grad-fill border-transparent text-white shadow-[0_10px_22px_-10px_var(--shadow-a)]"
                            : "border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] text-[var(--brand-fg)] group-hover:grad-fill group-hover:border-transparent group-hover:text-white group-hover:shadow-[0_12px_26px_-12px_var(--shadow-a)]")}>
                          <Icon n={s.icon} className="h-[18px] w-[18px]" />
                        </span>
                        {/* titles + office/price chips */}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-bold leading-snug text-[var(--ink)]">{lang === "ne" ? s.title.ne : s.title.en}</span>
                          <span className="mt-0.5 block truncate text-[10.5px] font-medium text-[var(--ks-muted)]">{lang === "ne" ? s.title.en : s.title.ne}</span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg)] px-1.5 py-[3px] text-[9.5px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">
                              <Icon n="landmark" className="h-3 w-3" />{s.office}
                            </span>
                            <span className={cn("inline-flex items-center rounded-md px-1.5 py-[3px] font-display text-[9.5px] font-extrabold uppercase tracking-wide",
                              s.free
                                ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]"
                                : "bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn-fg)]")}>
                              {s.free ? p("निःशुल्क", "Free") : `रु ${s.price.toLocaleString("en-IN")}`}
                            </span>
                          </span>
                        </span>
                        {/* trailing affordance: check when selected, sliding arrow on hover */}
                        {on ? (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full grad-fill text-white shadow-[0_8px_18px_-8px_var(--shadow-a)]">
                            <Icon n="check" className="h-3 w-3" sw={3} />
                          </span>
                        ) : (
                          <Icon n="arrow" className="h-4 w-4 shrink-0 -translate-x-1 text-[var(--ks-muted)] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:text-[var(--brand-fg)] group-hover:opacity-100" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Field label={p("कागजातको भाषा", "Document language")}>
                {isMaster ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-[12.5px] font-semibold text-[var(--ink)]">
                    <Icon n="file-text" className="h-4 w-4 text-[var(--brand-fg)]" />
                    {p("नेपाली (आधिकारिक ढाँचा)", "Nepali (official form)")}
                  </div>
                ) : (
                <div className="flex gap-2">
                  {([["ne", p("नेपाली", "Nepali")], ["en", p("अंग्रेजी", "English")], ["both", p("दुवै", "Bilingual")]] as const).map(([v, l]) => (
                    <button key={v} onClick={() => setDocLang(v)}
                      className={cn("flex-1 rounded-xl border px-3 py-2.5 text-[12.5px] font-semibold transition-all duration-300",
                        docLang === v ? "grad-fill border-transparent text-white shadow-[0_12px_26px_-14px_var(--shadow-a)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                      {l}
                    </button>
                  ))}
                </div>
                )}
              </Field>

              <Field label={p("पेश गर्ने कार्यालय", "Filing office")} hint={p("ढाँचा यसै अनुसार अनुकूलित हुन्छ", "The layout adapts to this office")}>
                <input className={cn(inputCls, "font-medium")} readOnly value={spec ? (lang === "ne" ? spec.officeNe : spec.office) : svc?.office ?? ""} />
              </Field>

              {spec ? (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--success)_28%,var(--line))] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] p-3">
                  <p className="flex items-center gap-2 text-[12px] font-bold text-[var(--success-fg)]">
                    <Icon n="check" className="h-4 w-4" sw={2.6} />
                    {isMaster
                      ? p("आधिकारिक दर्ता ढाँचा जडित छ", "Official master form attached")
                      : p("गतिलो ढाँचा जडित छ", "Dynamic template attached")}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                    {isMaster
                      ? p(`मूल निवेदन ढाँचा v${spec.masterDocx?.masterVersion ?? "1.0"} · ${toNepaliNum(spec.fields.length)} फिल्ड · हरेक प्रति मूल फाइलबाटै बन्छ`, `Official form v${spec.masterDocx?.masterVersion ?? "1.0"} · ${spec.fields.length} fields · every copy renders from the original file`)
                      : p(`ढाँचा कोड ${templateCode} · ${toNepaliNum(spec.fields.length)} फिल्ड · ${toNepaliNum(spec.blocks.length)} खण्ड`, `Template ${templateCode} · ${spec.fields.length} fields · ${spec.blocks.length} blocks`)}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--line)] p-3 text-center text-[12px] text-[var(--ks-muted)]">
                  {p("यो सेवाका लागि ढाँचा अझै तयार छैन।", "No dynamic template for this service yet.")}
                </div>
              )}
            </div>
          )}

          {/* STEP 1 — company setup dashboard: single vs multiple companies */}
          {hasSetup && step === 1 && (
            <div className="space-y-5 anim-fade">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                  <Icon n="layers" className="h-5 w-5 text-[var(--brand-fg)]" />
                </span>
                <div>
                  <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">
                    {p("यो दर्तामा कति कम्पनी संलग्न छन्?", "How many companies are involved in this filing?")}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                    {p(
                      "छनोटअनुसार अघिको फारम आकार लिन्छ — एकल कम्पनीका लागि सरल ढाँचा, धेरै कम्पनीका लागि पूरा बहु-पक्ष ढाँचा।",
                      "The form ahead adapts to your choice — a simplified layout for one company, the full multi-entity layout for several."
                    )}
                  </p>
                </div>
              </div>

              {(() => {
                const visibleModes = SETUP_MODES.filter((m) => m.id !== "non_profit" || getNpcConfig().enabled);
                const selectedMode = asString(data.entity_mode);
                const isSelectedValid = visibleModes.some((x) => x.id === selectedMode);
                return (
                  <>
                    <div className={cn("grid gap-4", visibleModes.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
                      {visibleModes.map((m) => {
                        const on = selectedMode === m.id;
                        return (
                          <button key={m.id} type="button" onClick={() => setAndDirty("entity_mode", m.id)}
                            aria-pressed={on}
                            className={cn("group relative flex min-h-[220px] flex-col gap-3 rounded-2xl border p-4 text-left transition-all duration-300",
                              on
                                ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_18px_38px_-22px_var(--shadow-a)]"
                                : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                            {"linked" in m && m.linked && (
                              <span className="absolute right-3 top-3">
                                <Badge tone="brand">{p("जोडिएको ढाँचा", "Linked form")}</Badge>
                              </span>
                            )}
                            <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300",
                              on ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] text-[var(--brand-fg)]")}>
                              <Icon n={m.icon} className="h-5 w-5" />
                            </span>
                            <span>
                              <span className="block font-display text-[14.5px] font-extrabold text-[var(--ink)]">{lang === "ne" ? m.title.ne : m.title.en}</span>
                              <span className="mt-0.5 block text-[11.5px] font-semibold text-[var(--ks-muted)]">{lang === "ne" ? m.sub.ne : m.sub.en}</span>
                            </span>
                            <ul className="space-y-1.5">
                              {m.points.map((pt) => (
                                <li key={pt.en} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                                  <Icon n="check" className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", on ? "text-[var(--success-fg)]" : "text-[var(--ks-muted)]")} sw={2.6} />
                                  {lang === "ne" ? pt.ne : pt.en}
                                </li>
                              ))}
                            </ul>
                            <span className={cn("mt-auto flex items-center gap-2 rounded-xl border px-3 py-2 text-[11.5px] font-bold transition-all duration-300",
                              on ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--bg)] text-[var(--ks-muted)] group-hover:text-[var(--ink)]")}>
                              <span className={cn("flex h-4 w-4 items-center justify-center rounded-full border",
                                on ? "border-white/70 bg-white/20" : "border-[var(--line-strong)]")}>
                                {on && <Icon n="check" className="h-2.5 w-2.5" sw={3.4} />}
                              </span>
                              {on ? p("छानियो — अर्को चरणमा जानुहोस्", "Selected — continue to the next step") : p("यो छान्नुहोस्", "Choose this")}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {isSelectedValid && (
                      <div className={cn("rounded-xl border p-3 anim-fade",
                        selectedMode === "single"
                          ? "border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)]"
                          : "border-[color-mix(in_srgb,var(--success)_30%,var(--line))] bg-[color-mix(in_srgb,var(--success)_7%,transparent)]")}>
                        {(() => {
                          const m = visibleModes.find((x) => x.id === selectedMode)!;
                          return (
                            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                              <Icon n={m.icon} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-fg)]" />
                              {lang === "ne" ? m.note.ne : m.note.en}
                            </p>
                          );
                        })()}
                      </div>
                    )}

                    {showErrors && !isSelectedValid && (
                      <p className="rounded-xl border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
                        {p("अघि बढ्न पहिले एकल, बहु वा मुनाफा वितरण नगर्ने कम्पनी छान्नुहोस्।", "Pick single, multiple, or non-profit company to continue.")}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* STEP — board-minute meeting type: the five options (AGM,
              दफा ५१, दफा ९२, अडिटर परिवर्तन and सामान्य साधारण सभा — all
              five active, each rendering from its own official
              master; a format never renders from another format's
              file) */}
          {hasMinutePick && step === minutePickStep && (
            <div className="space-y-5 anim-fade">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                  <Icon n="notebook" className="h-5 w-5 text-[var(--brand-fg)]" />
                </span>
                <div>
                  <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">
                    {p("कुन बैठकको निर्णय बनाउनुहुन्छ?", "Which meeting's minute do you need?")}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                    {p(
                      "वार्षिक साधारण सभा (AGM), दफा ५१ (Section 51), दफा ९२ (Section 92), अडिटर परिवर्तन र सामान्य साधारण सभा — पाँचै ढाँचामा मूल आधिकारिक वर्ड फाइल जडित छ — निवेदन–माइन्युट प्याक, दफा ५१ को लगत, दफा ९२ को जानकारी, लेखापरीक्षक परिवर्तन प्याक र जुनै संस्थाका लागि बैठकको निर्णय (माइन्युट) — उपस्थिति तालिका, प्रस्ताव, निर्णय र प्रमाणन खण्डसहित — मूल वर्ड फाइलबाटै बन्छन्।",
                      "वार्षिक साधारण सभा (AGM), दफा ५१ (Section 51), दफा ९२ (Section 92), अडिटर परिवर्तन (Auditor Change) and सामान्य साधारण सभा (General Meeting) — all five carry attached official masters — the application + minute pack, the Section 51 statement, the Section 92 disclosure, the auditor-change pack (minute + intimation + appointment letters) and the universal बैठकको निर्णय (माइन्युट) for any organization — attendance table, proposals, resolutions and certification block — render from their original Word files.",
                    )}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {MINUTE_TYPES.map((m) => {
                  const on = minuteType === m.id;
                  return (
                    <button key={m.id} type="button" onClick={() => setAndDirty("minute_type", m.id)}
                      aria-pressed={on}
                      className={cn("group relative flex flex-col gap-2.5 rounded-2xl border p-4 text-left transition-all duration-300",
                        on
                          ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_18px_38px_-22px_var(--shadow-a)]"
                          : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                      {m.available && (
                        <span className="absolute right-3 top-3">
                          <Badge tone="brand">{p("सक्रिय", "Active")}</Badge>
                        </span>
                      )}
                      <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300",
                        on ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] text-[var(--brand-fg)]")}>
                        <Icon n={m.icon} className="h-5 w-5" />
                      </span>
                      <span>
                        <span className="block font-display text-[14px] font-extrabold text-[var(--ink)]">{lang === "ne" ? m.title.ne : m.title.en}</span>
                        <span className="mt-0.5 block text-[11.5px] font-semibold text-[var(--ks-muted)]">{lang === "ne" ? m.sub.ne : m.sub.en}</span>
                      </span>
                      {m.points.length > 0 && (
                        <ul className="space-y-1">
                          {m.points.map((pt) => (
                            <li key={pt.en} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                              <Icon n="check" className={cn("mt-0.5 h-3 w-3 shrink-0", on ? "text-[var(--success-fg)]" : "text-[var(--ks-muted)]")} sw={2.6} />
                              {lang === "ne" ? pt.ne : pt.en}
                            </li>
                          ))}
                        </ul>
                      )}
                      <span className={cn("mt-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all duration-300",
                        on ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--bg)] text-[var(--ks-muted)] group-hover:text-[var(--ink)]")}>
                        <span className={cn("flex h-4 w-4 items-center justify-center rounded-full border",
                          on ? "border-white/70 bg-white/20" : "border-[var(--line-strong)]")}>
                          {on && <Icon n="check" className="h-2.5 w-2.5" sw={3.4} />}
                        </span>
                        {m.available
                          ? (on ? p("छानियो — अर्को चरणमा जानुहोस्", "Selected — continue to the next step") : p("यो छान्नुहोस्", "Choose this"))
                          : p("ढाँचा आउँदैछ", "Template coming")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {minuteType !== "" && minuteType !== "agm" && minuteType !== "section_51" && minuteType !== "section_92" && minuteType !== "auditor_change" && minuteType !== "general" && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-3 anim-fade">
                  <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                    <Icon n="timer" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warn-fg)]" />
                    {p(MINUTE_UNAVAILABLE_NE, MINUTE_UNAVAILABLE_EN)}
                  </p>
                </div>
              )}

              {showErrors && !MINUTE_TYPES.some((m) => m.id === minuteType) && (
                <p className="rounded-xl border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
                  {p("अघि बढ्न पहिले बैठकको प्रकार छान्नुहोस्।", "Pick a meeting type to continue.")}
                </p>
              )}
            </div>
          )}

          {/* board-minute — a format still awaiting its own master was
              chosen (none today — all five carry masters; the notice
              stays for any format added without one): every step after
              the picker shows the notice (no form, no preview, no
              generation) */}
          {minuteUnavailable && step >= formStepOffset && (
            <div className="space-y-5 anim-fade">
              <div className="rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--warn)_45%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_6%,transparent)] p-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--warn)_14%,transparent)]">
                  <Icon n="timer" className="h-6 w-6 text-[var(--warn-fg)]" />
                </span>
                <p className="mt-4 font-display text-[15px] font-extrabold text-[var(--ink)]">
                  {lang === "ne"
                    ? MINUTE_TYPES.find((m) => m.id === minuteType)?.title.ne
                    : MINUTE_TYPES.find((m) => m.id === minuteType)?.title.en}
                </p>
                <p className="mt-2 text-[13px] font-semibold leading-relaxed text-[var(--ink-soft)]">
                  {p(MINUTE_UNAVAILABLE_NE, MINUTE_UNAVAILABLE_EN)}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                  {p(
                    "यो ढाँचाको आधिकारिक वर्ड मास्टर उपलब्ध भएपछि यही छनोटबाट स्वतः जोडिन्छ — अहिले AGM, दफा ५१, दफा ९२, अडिटर परिवर्तन र सामान्य साधारण सभा गरी पाँचै ढाँचाले पूरा कागजात बनाउँछन्।",
                    "Once this format's official Word master is available it links right here — the AGM, दफा ५१, दफा ९२, अडिटर परिवर्तन and सामान्य साधारण सभा formats all generate the full documents today.",
                  )}
                </p>
                <div className="mt-4">
                  <Btn variant="soft" icon="notebook" onClick={() => setStep(minutePickStep)}>
                    {p("बैठकको प्रकार फेर्नुहोस्", "Change the meeting type")}
                  </Btn>
                </div>
              </div>
            </div>
          )}

          {/* STEP — capital-change document format: the two options
              (दफा ५१ को लगत official master + the existing four-page
              capital-increase pack — both active, each renders from its
              own original Word file) */}
          {hasCapitalPick && step === capitalPickStep && (
            <div className="space-y-5 anim-fade">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                  <Icon n="trending-up" className="h-5 w-5 text-[var(--brand-fg)]" />
                </span>
                <div>
                  <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">
                    {p("कुन ढाँचामा कागजात बनाउनुहुन्छ?", "Which format do you need?")}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                    {p(
                      "पूरा पूँजी वृद्धि प्याक — निवेदन, निर्णय, तीन महले विवरण र संशोधित प्रबन्धपत्र।",
                      "The complete capital-increase pack — application, decision, 3-column details and the amended MOA.",
                    )}
                  </p>
                </div>
              </div>

              <div className="grid gap-3">
                {CAPITAL_FORMATS.map((f) => {
                  const on = capitalFormat === f.id;
                  return (
                    <button key={f.id} type="button" onClick={() => setAndDirty("capital_format", f.id)}
                      aria-pressed={on}
                      className={cn("group relative flex flex-col gap-2.5 rounded-2xl border p-4 text-left transition-all duration-300",
                        on
                          ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_18px_38px_-22px_var(--shadow-a)]"
                          : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                      <span className="absolute right-3 top-3">
                        <Badge tone="brand">{p("सक्रिय", "Active")}</Badge>
                      </span>
                      <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300",
                        on ? "grad-fill text-white" : "bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] text-[var(--brand-fg)]")}>
                        <Icon n={f.icon} className="h-5 w-5" />
                      </span>
                      <span>
                        <span className="block font-display text-[14px] font-extrabold text-[var(--ink)]">{lang === "ne" ? f.title.ne : f.title.en}</span>
                        <span className="mt-0.5 block text-[11.5px] font-semibold text-[var(--ks-muted)]">{lang === "ne" ? f.sub.ne : f.sub.en}</span>
                      </span>
                      <ul className="space-y-1">
                        {f.points.map((pt) => (
                          <li key={pt.en} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                            <Icon n="check" className={cn("mt-0.5 h-3 w-3 shrink-0", on ? "text-[var(--success-fg)]" : "text-[var(--ks-muted)]")} sw={2.6} />
                            {lang === "ne" ? pt.ne : pt.en}
                          </li>
                        ))}
                      </ul>
                      <span className={cn("mt-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all duration-300",
                        on ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--bg)] text-[var(--ks-muted)] group-hover:text-[var(--ink)]")}>
                        <span className={cn("flex h-4 w-4 items-center justify-center rounded-full border",
                          on ? "border-white/70 bg-white/20" : "border-[var(--line-strong)]")}>
                          {on && <Icon n="check" className="h-2.5 w-2.5" sw={3.4} />}
                        </span>
                        {on ? p("छानियो — अर्को चरणमा जानुहोस्", "Selected — continue to the next step") : p("यो छान्नुहोस्", "Choose this")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {showErrors && !CAPITAL_FORMATS.some((f) => f.id === capitalFormat) && (
                <p className="rounded-xl border border-[color-mix(in_srgb,var(--crimson)_40%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] px-3 py-2 text-[11.5px] font-bold text-[var(--crimson-fg)]">
                  {p("अघि बढ्न पहिले कागजातको ढाँचा छान्नुहोस्।", "Pick a document format to continue.")}
                </p>
              )}
            </div>
          )}

          {/* STEP — certified-copy document type: which certified copy is needed */}
          {hasDocPick && step === docPickStep && (
            <div className="space-y-5 anim-fade">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                  <Icon n="copy" className="h-5 w-5 text-[var(--brand-fg)]" />
                </span>
                <div>
                  <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">
                    {p("तपाईंलाई कुन कागजातको प्रमाणित प्रतिलिपि आवश्यक छ?", "Which document's certified copy do you need?")}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                    {p(
                      "छनोटअनुसार निवेदनको विषय, कागजात तालिका र निर्णयको सूची बन्छ — नछानिएका कागजात कतै छापिँदैनन्।",
                      "The letter's subject, the document table and the decision list all follow your choice — unselected documents never print.",
                    )}
                  </p>
                </div>
              </div>

              <CertifiedDocPicker
                selected={selectedDocIds}
                multiple={asString(data.doc_type_mode) === "multiple"}
                onToggle={toggleDocType}
                onMultipleChange={setDocMode}
                error={showErrors && selectedDocIds.length === 0
                  ? p("अघि बढ्न कम्तीमा एउटा कागजात छान्नुहोस्।", "Pick at least one document to continue.")
                  : null}
              />

              {selectedDocIds.length > 0 && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] p-3 anim-fade">
                  <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                    <Icon n="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success-fg)]" sw={2.6} />
                    {p(
                      `छानिएका कागजात: ${selectedDocIds.map((id) => {
                        const c = CERTIFIED_DOC_TYPES.find((x) => x.id === id);
                        return c ? (lang === "ne" ? c.title.ne : c.title.en) : "";
                      }).filter(Boolean).join(lang === "ne" ? " र " : " and ")} — अर्को चरणमा कम्पनी छान्दा निवेदक विवरण स्वतः भरिन्छ।`,
                      `Selected: ${selectedDocIds.map((id) => {
                        const c = CERTIFIED_DOC_TYPES.find((x) => x.id === id);
                        return c ? (lang === "ne" ? c.title.ne : c.title.en) : "";
                      }).filter(Boolean).join(lang === "ne" ? " र " : " and ")} — picking your company on the next step auto-fills the applicant details.`,
                    )}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* FORM STEPS (spec steps 1-3) — dynamic form */}
          {step >= formStepOffset && step <= formStepOffset + 2 && spec && (
            <div className="space-y-5 anim-fade">
              {/* company vault panel on the first form step */}
              {step === formStepOffset && spec.fields.some((f) => f.type === "company") && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Icon n="sparkles" className="h-4 w-4 text-[var(--brand-fg)]" />
                      <p className="text-[12px] font-semibold text-[var(--ink)]">{p("भल्टबाट कम्पनी छान्नुहोस्", "Pick the company from your vault")}</p>
                    </div>
                    <Btn size="sm" variant="ghost" icon="building" onClick={() => navigate("/app/companies")}>{p("कम्पनी थप्नुहोस्", "Add company")}</Btn>
                  </div>
                  <select
                    className={cn(inputCls, "mt-3")}
                    value={asString(data.company)}
                    onChange={(e) => setAndDirty("company", e.target.value)}>
                    <option value="">{p("कम्पनी छान्नुहोस्…", "Select company…")}</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name_en}{c.registration_no ? ` — ${c.registration_no}` : ""}</option>
                    ))}
                  </select>
                  {companyId && profile && (
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11.5px] sm:grid-cols-4">
                      {[
                        [p("दर्ता नं.", "Reg. no."), profile.company.registration_no ?? "—"],
                        ["PAN", profile.company.pan_vat_no ?? "—"],
                        [p("ठेगाना", "Address"), [profile.company.municipality, profile.company.district].filter(Boolean).join(", ") || "—"],
                        [p("शेयरधनी", "Shareholders"), toNepaliNum(profile.shareholders.length)],
                      ].map(([l, v], i) => (
                        <p key={i}><span className="text-[var(--ks-muted)]">{l}: </span><span className="font-semibold text-[var(--ink)]">{v}</span></p>
                      ))}
                    </div>
                  )}
                  {companyId && profile && profile.shareholders.length > 0 && (
                    <div className="mt-2.5 rounded-lg bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] px-3 py-2">
                      <p className="text-[10.5px] font-semibold text-[var(--ks-muted)]">
                        {p("कागजातमा मिलाइने शेयरधनी नाम", "Shareholder names arranged onto the letter")}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-semibold text-[var(--ink)]">
                        {profile.shareholders.slice(0, 8).map((s, i) => (
                          <span key={s.id ?? i} className="inline-flex items-center gap-1">
                            {i > 0 && <span className="text-[var(--ks-muted)]">·</span>}
                            <span className="rounded-md bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--brand-fg)]">{NEPALI_ORDER[i] ?? toNepaliNum(i + 1)})</span>
                            {s.full_name}
                          </span>
                        ))}
                        {profile.shareholders.length > 8 && <span className="text-[var(--ks-muted)]">+{profile.shareholders.length - 8}…</span>}
                      </p>
                    </div>
                  )}
                  {issueFor("company") && <p className="mt-1.5 text-[10.5px] font-semibold text-[var(--crimson-fg)]">{issueFor("company")}</p>}
                </div>
              )}

              {stepSections(step - formStepOffset + 1).map((sec, si) => (
                <div key={si} className="space-y-4">
                  {(sec.title.en || sec.title.ne) && stepSections(step - formStepOffset + 1).length > 1 && (
                    <p className="border-b border-[var(--line)] pb-2 text-[11.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
                      {lang === "ne" ? sec.title.ne : sec.title.en}
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {sec.fields.map((f) => (
                      f.key === "audit_fiscal_year" && svc?.slug === "board-minute" &&
                      (FY_MINUTE_TYPES as readonly string[]).includes(minuteType) ? (
                        <FiscalYearPicker
                          key={f.key}
                          f={f}
                          data={data}
                          error={issueFor(f.key)}
                          onChange={(years) => {
                            setAndDirty("audit_fiscal_years", years);
                            setAndDirty("audit_fiscal_year", years[0] ?? "");
                          }}
                        />
                      ) : (
                        <DynField key={f.key} f={f} data={data} set={setAndDirty} lang={lang as Lang} error={issueFor(f.key)} profile={profile} companyId={companyId} navigate={navigate} />
                      )
                    ))}
                  </div>

                  {/* founder/shareholder live totals + ownership split —
                      renders under the founders table (multiple) or the
                      sole-promoter fields (single, synced rows) */}
                  {(sec.fields.some((f) => f.key === "shareholders" && f.type === "repeating_table") ||
                    sec.fields.some((f) => f.key === "sole_founder_name")) && (
                    <ShareholderSummary data={data} spec={spec} lang={lang as Lang} />
                  )}
                </div>
              ))}

              {stepFields(step - formStepOffset + 1).length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                  {p("यो चरणमा यो ढाँचाका लागि कुनै फिल्ड छैन — अर्को चरणमा जानुहोस्।", "No fields for this step in this template — continue to the next step.")}
                </div>
              )}
            </div>
          )}

          {/* REVIEW STEP — review & export */}
          {step === reviewStep && spec && (
            <div className="space-y-5 anim-fade">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  [p("सेवा", "Service"), lang === "ne" ? svc.title.ne : svc.title.en],
                  [p("कम्पनी", "Company"), companies.find((c) => c.id === companyId)?.name_en ?? p("व्यक्तिगत", "Personal")],
                  [p("कार्यालय", "Office"), lang === "ne" ? spec.officeNe : spec.office],
                  [p("कागजात नं.", "Doc. number"), resumeDoc?.doc_number ?? p("निर्माणमा तोकिनेछ", "assigned on generation")],
                ].map(([l, v], i) => (
                  <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{l}</p>
                    <p className="mt-1 text-[12.5px] font-semibold text-[var(--ink)]">{v}</p>
                  </div>
                ))}
              </div>

              {/* field summary */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                <p className="flex items-center gap-2 font-display text-[13px] font-extrabold text-[var(--ink)]">
                  <Icon n="clipboard-check" className="h-4 w-4 text-[var(--success-fg)]" />{p("जाँच सूची", "Information checklist")}
                </p>
                {issues.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {issues.slice(0, 6).map((i, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[12px] text-[var(--crimson-fg)]">
                        <Icon n="warn" className="mt-0.5 h-3.5 w-3.5 shrink-0" />{i.message}
                      </li>
                    ))}
                    {issues.length > 6 && <li className="pl-6 text-[11px] text-[var(--ks-muted)]">+{issues.length - 6}…</li>}
                  </ul>
                ) : (
                  <p className="mt-2 flex items-center gap-2 text-[12px] font-semibold text-[var(--success-fg)]">
                    <Icon n="check" className="h-4 w-4" sw={2.6} />{p("सबै आवश्यक विवरण पूर्ण छन्।", "All required information is complete.")}
                  </p>
                )}
              </div>

              {/* service requirements checklist */}
              {(svc?.requirements?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                  <p className="flex items-center gap-2 font-display text-[13px] font-extrabold text-[var(--ink)]">
                    <Icon n="landmark" className="h-4 w-4 text-[var(--brand-fg)]" />{p("पेश गर्नुअघिको चेकलिस्ट", "Pre-filing checklist")}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {svc.requirements.map((r, i) => (
                      <li key={r.en} className="flex items-center gap-2.5 text-[12px] text-[var(--ink-soft)]">
                        <span className={cn("flex items-center justify-center rounded-[6px] bg-[var(--success)] text-white", i < 3 ? "" : "border border-[var(--line-strong)] bg-transparent")} style={{ height: 18, width: 18 }}>
                          {i < 3 && <Icon n="check" className="h-3 w-3" sw={3.4} />}
                        </span>
                        {lang === "ne" ? r.ne : r.en}
                        {i >= 3 && <span className="ml-auto text-[10.5px] text-[var(--warn-fg)]">{p("बाँकी", "pending")}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* attachments */}
              <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--panel)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-[12.5px] font-bold text-[var(--ink)]">
                    <Icon n="copy" className="h-4 w-4 text-[var(--ks-muted)]" />{p("संलग्न कागजात", "Attachments")}
                  </p>
                  <div>
                    <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => void uploadFiles(e.target.files)} />
                    <Btn size="sm" variant="soft" icon="upload" onClick={() => fileInputRef.current?.click()}>{p("अपलोड", "Upload")}</Btn>
                  </div>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {(attachments ?? []).map((a) => (
                    <li key={a.id} className="flex items-center gap-2.5 rounded-lg border border-[var(--line)] px-3 py-2 text-[12px]">
                      <Icon n="file-text" className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                      <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">{a.file_name}</span>
                      <span className="font-mono text-[10.5px] text-[var(--ks-muted)]">{(a.size_bytes / 1024).toFixed(0)} KB</span>
                    </li>
                  ))}
                  {(attachments ?? []).length === 0 && (
                    <li className="text-[11.5px] text-[var(--ks-muted)]">{p("नागरिकता, निर्णय प्रतिलिपि आदि यहाँ अपलोड गर्नुहोस्।", "Upload citizenship copies, resolutions, etc. here.")}</li>
                  )}
                </ul>
              </div>

              {/* generate */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <Btn variant="primary" icon="file-text" disabled={generating || !docId} onClick={() => void runGenerate()}>
                  {generating ? p("बनाइँदै…", "Generating…") : p("कागजात बनाउनुहोस्", "Generate document")}
                </Btn>
                {!isMaster && (
                  <Btn variant="outline" icon="pen" disabled={!docId} onClick={() => docId && navigate(`/app/editor/${docId}`)}>{p("सम्पादक खोल्नुहोस्", "Open in editor")}</Btn>
                )}
                <Btn variant="outline" icon="copy" disabled={files.length === 0} onClick={() => files.find((f) => f.format === "pdf") && void openPdf(files.find((f) => f.format === "pdf")!.download_url, "document.pdf")}>{p("प्रिन्ट", "Print")}</Btn>
              </div>

              {/* generated files */}
              {files.length > 0 && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--success)_30%,var(--line))] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] p-4">
                  <p className="flex items-center gap-2 text-[12.5px] font-bold text-[var(--success-fg)]">
                    <Icon n="check" className="h-4 w-4" sw={2.6} />{p("तयार कागजातहरू", "Generated files")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {files.map((f) => (
                      <button key={f.id} onClick={() => void downloadDocFile(f.download_url, f.file_name)}
                        className="group flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] px-3 py-2 text-[12px] font-semibold text-[var(--ink)] transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]">
                        <Icon n={f.format === "pdf" ? "file-text" : "pen"} className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                        {f.format.toUpperCase()} · {(f.size_bytes / 1024).toFixed(0)} KB
                        <Icon n="arrow" className="h-3 w-3 rotate-90 text-[var(--ks-muted)] transition-transform group-hover:translate-y-0.5" />
                      </button>
                    ))}
                  </div>
                  {resumeDoc?.doc_number && (
                    <p className="mt-2.5 font-mono text-[10.5px] text-[var(--ks-muted)]">
                      {p("कागजात नं.", "Document number")}: {resumeDoc.doc_number}
                    </p>
                  )}
                </div>
              )}

              <p className="text-center text-[11px] text-[var(--ks-muted)]">{p("निर्यात गरेपछि यो कागजात 'मेरा कागजात' मा सुरक्षित हुन्छ।", "Exports are archived in My Documents automatically.")}</p>
            </div>
          )}

          {/* review step without spec */}
          {step === reviewStep && !spec && (
            <div className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-[12.5px] text-[var(--ks-muted)]">
              {p("यो सेवाका लागि गतिलो ढाँचा छैन — अर्को सेवा छान्नुहोस्।", "This service has no dynamic template — pick another service.")}
            </div>
          )}

          {/* nav buttons */}
          <div className="mt-7 flex items-center gap-3 border-t border-[var(--line)] pt-5">
            <Btn variant="ghost" icon="chevron" className="[&_svg]:rotate-90" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>{p("पछाडि", "Back")}</Btn>
            <Btn className="ml-auto" variant={step === reviewStep ? "crimson" : "primary"} iconRight={step === reviewStep ? undefined : "arrow"}
              icon={step === reviewStep ? "check" : undefined}
              onClick={() => { if (step === reviewStep) void runGenerate(); else tryNext(); }}>
              {step === reviewStep ? (generating ? p("बनाइँदै…", "Generating…") : p("पेशका लागि तयार", "Ready to file")) : p("अर्को चरण", "Next step")}
            </Btn>
          </div>
        </Card>

        {/* live preview — sticky card that fills the viewport height so
            the WHOLE A4 page fits on screen (pdf.js canvas viewer,
            fit-page default, page centered with side indents) */}
        <div className="xl:sticky xl:top-20">
          <Card className="flex flex-col p-4 xl:h-[calc(100vh-8.5rem)] xl:min-h-[620px]">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone="brand"><span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] anim-blink" />{p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}</Badge>
              {isMaster ? (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-fg)]">
                  <Icon n="landmark" className="h-3.5 w-3.5" />{p("आधिकारिक ढाँचा", "Official form")} · v{spec?.masterDocx?.masterVersion ?? "1.0"}
                </span>
              ) : (
                <span className="text-[11px] text-[var(--ks-muted)]">A4 · {docLang === "both" ? p("द्विभाषिक", "Bilingual") : docLang === "ne" ? p("नेपाली", "Nepali") : p("अंग्रेजी", "English")}</span>
              )}
              <div className="ml-auto flex items-center gap-2">
                {isMaster && masterBusy && (
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ks-muted)]">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
                    {p("ढाँचा तयार गर्दै…", "Rendering…")}
                  </span>
                )}
                {docId && (
                  <button onClick={() => navigate(`/app/editor/${docId}`)}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)] transition-all hover:text-[var(--ink)]">
                    <Icon n="pen" className="h-3.5 w-3.5" />{p("सम्पादन", "Edit")}
                  </button>
                )}
                <button onClick={() => setSheet(true)} className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)] xl:hidden">
                  {p("प्रीभ्यू हेर्नुहोस्", "View")}
                </button>
              </div>
            </div>
            {isMaster ? (
              masterUrl ? (
                /* controlled canvas preview — no browser PDF chrome, the
                   full page always visible and never clipped on the right */
                <div className="hidden min-h-0 flex-1 flex-col xl:flex">
                  <PdfCanvasPreview
                    url={masterUrl}
                    title={lang === "ne" ? svc?.title.ne : svc?.title.en}
                  />
                </div>
              ) : masterDocxUrl ? (
                <div className="hidden min-h-0 flex-1 flex-col xl:flex">
                  <DocxCanvasPreview
                    url={masterDocxUrl}
                    title={lang === "ne" ? svc?.title.ne : svc?.title.en}
                  />
                </div>
              ) : (
                <div className="hidden min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] px-6 py-10 text-center xl:flex">
                  {masterError ? (
                    <>
                      <Icon n="warn" className="h-5 w-5 text-[var(--warn-fg)]" />
                      <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{masterError}</p>
                      <p className="text-[11.5px] text-[var(--ks-muted)]">{p("विवरण पूरा गरेर पुनः प्रयास गर्नुहोस्।", "Complete the details and it will retry automatically.")}</p>
                    </>
                  ) : masterReady ? (
                    <>
                      <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--brand)]" />
                      <p className="text-[12px] text-[var(--ks-muted)]">{p("मूल ढाँचाबाट पूर्वावलोकन बनाइँदै…", "Rendering preview from the official form…")}</p>
                    </>
                  ) : (
                    <>
                      <Icon n="landmark" className="h-5 w-5 text-[var(--brand-fg)]" />
                      <p className="text-[12.5px] text-[var(--ks-muted)]">{p("आवश्यक विवरण भर्दा मूल ढाँचाको पूर्वावलोकन यहाँ देखिन्छ।", "Fill the required details — the official form preview appears here.")}</p>
                    </>
                  )}
                </div>
              )
            ) : (
              <div className="hidden min-h-0 flex-1 overflow-y-auto thin-scroll rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] p-3 xl:block">
                {previewDoc ? <DocPreview doc={previewDoc} /> : (
                  <div className="flex min-h-[420px] items-center justify-center text-center text-[12.5px] text-[var(--ks-muted)]">
                    {spec ? p("विवरण भर्दा यहाँ कागजात देखिन्छ…", "Fill the form — the document appears here…") : p("यो सेवाको ढाँचा छैन।", "No template for this service.")}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* payment modal */}
      {payInfo && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={closePayModal} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            {!payCheckout ? (
              <>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("भुक्तानी आवश्यक", "Payment required")}</p>
                    <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("शुल्कीय सेवा — सुरक्षित भुक्तानीपछि कागजात बन्छ।", "This is a paid service — the document generates after payment.")}</p>
                  </div>
                  <button onClick={closePayModal} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]"><Icon n="close" className="h-4 w-4" /></button>
                </div>
                <p className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-center font-display text-[22px] font-extrabold text-[var(--ink)]">
                  रु {payInfo.amount.toLocaleString("en-IN")}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {hostedMethods.map((m) => (
                    <button key={m.id} disabled={payBusy} onClick={() => void payNow(m.id)}
                      className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-3 text-[12px] font-extrabold transition-all hover:-translate-y-0.5 hover:border-[var(--brand)] disabled:opacity-50"
                      style={{ color: gatewayColor(m.name) }}>{payBusy ? "…" : m.name}</button>
                  ))}
                </div>
                {hostedMethods.length === 0 && (
                  <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-center text-[11px] font-semibold text-[var(--ks-muted)]">
                    {p("होस्टेड गेटवे अस्थायी रूपमा उपलब्ध छैनन् — तलको खल्ती QR बाट भुक्तानी गर्नुहोस्।", "Hosted gateways are currently unavailable — pay with the Khalti QR below.")}
                  </p>
                )}
                {qr.enabled && (
                  <button disabled={payBusy} onClick={() => void payNow("manual")}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--brand)_45%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] px-3 py-3 text-[12px] font-extrabold text-[var(--brand-fg)] transition-all hover:-translate-y-0.5 hover:border-[var(--brand)] disabled:opacity-50">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-[#5C2D91] font-display text-[8px] text-white">QR</span>
                    {p("खल्ती QR — स्क्यान गरी Transaction ID पेश गर्नुहोस्", "Khalti QR — scan & submit Transaction ID")}
                  </button>
                )}
                <p className="mt-3 text-center text-[10.5px] text-[var(--ks-muted)]">{p("स्यान्डबक्स मोड — तत्काल सफल हुन्छ।", "Sandbox mode — settles instantly.")}</p>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("सुरक्षित भुक्तानी", "Secure checkout")}</p>
                    <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("तलको पृष्ठमा भुक्तानी सम्पन्न गर्नुहोस् — रकम रु", `Complete the payment on the page below — amount रु`)} {payInfo.amount.toLocaleString("en-IN")}</p>
                  </div>
                  <button onClick={closePayModal} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]"><Icon n="close" className="h-4 w-4" /></button>
                </div>
                <iframe
                  src={checkoutFrameSrc(payCheckout.url)}
                  title={p("भुक्तानी पृष्ठ", "Payment checkout")}
                  className="mt-3 h-[320px] w-full rounded-xl border border-[var(--line)] bg-white"
                />
                <a
                  href={checkoutFrameSrc(payCheckout.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block text-center text-[11px] font-semibold text-[var(--brand-fg)] underline underline-offset-2"
                >
                  {p("भुक्तानी पृष्ठ नयाँ ट्याबमा खोल्नुहोस्", "Open the payment page in a new tab")}
                </a>
                <Btn variant="primary" className="mt-3 w-full" disabled={payBusy} icon="check" onClick={() => void confirmPaid()}>
                  {payBusy ? p("जाँच गर्दै…", "Verifying…") : p("भुक्तानी भयो — कागजात बनाउनुहोस्", "I have paid — generate the document")}
                </Btn>
                <p className="mt-2 text-center text-[10.5px] text-[var(--ks-muted)]">{p("माथिको पृष्ठमा भुक्तानी सफल भएपछि माथिको बटन थिच्नुहोस्।", "Once the payment succeeds on the page above, press the button.")}</p>
              </>
            )}
          </Card>
        </div>
      )}

      {/* Phase 3 — Khalti QR manual payment panel (one-time document) */}
      <QrPayPanel
        open={!!qrPay}
        onClose={() => {
          const wasTxn = qrPay?.txnId;
          setQrPay(null);
          /* keep the payment modal open so the visitor can retry
             generate once the admin verifies, or pick another method */
          void wasTxn;
          setPayInfo(null);
          setPayCheckout(null);
        }}
        txnId={qrPay?.txnId ?? null}
        amountNpr={qrPay?.amount ?? payInfo?.amount ?? 0}
        title={svc ? (lang === "ne" ? svc.title.ne : svc.title.en) : p("कागजात भुक्तानी", "Document payment")}
        subtitle={p("एकल कागजात खरिद", "One-time document purchase")}
        onStateChange={() => {
          /* after verification the document can generate — rerun on demand */
          setPayInfo(null);
        }}
        onRetry={() => void payNow("manual")}
      />

      {/* mobile preview bottom sheet */}
      {sheet && (
        <div className="fixed inset-0 z-[95] flex items-end xl:hidden">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => setSheet(false)} />
          <div className="relative max-h-[92vh] w-full overflow-y-auto thin-scroll rounded-t-3xl border-t border-[var(--line)] bg-[var(--bg)] p-4 anim-sheet">
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-[var(--line-strong)]" />
            <div className="flex items-center justify-between">
              <p className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p("प्रत्यक्ष पूर्वावलोकन", "Live preview")}</p>
              <button onClick={() => setSheet(false)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]"><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 flex h-[74vh] flex-col">
              {isMaster ? (
                masterUrl ? (
                  <PdfCanvasPreview
                    url={masterUrl}
                    title={lang === "ne" ? svc?.title.ne : svc?.title.en}
                    expandable={false}
                    className="min-h-0"
                  />
                ) : masterDocxUrl ? (
                  <DocxCanvasPreview
                    url={masterDocxUrl}
                    title={lang === "ne" ? svc?.title.ne : svc?.title.en}
                    expandable={false}
                    className="min-h-0"
                  />
                ) : (
                  <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--ks-muted)_8%,transparent)] p-6 text-center">
                    {masterError ? (
                      <p className="text-[12px] font-semibold text-[var(--crimson-fg)]">{masterError}</p>
                    ) : (
                      <p className="text-[12px] text-[var(--ks-muted)]">{p("आवश्यक विवरण भर्दा मूल ढाँचाको पूर्वावलोकन देखिन्छ।", "Fill the required details — the official form preview appears.")}</p>
                    )}
                  </div>
                )
              ) : (
                previewDoc && <DocPreview doc={previewDoc} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* mobile sticky actions */}
      <div className="fixed inset-x-0 bottom-[68px] z-[65] flex gap-2 border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_94%,transparent)] p-3 backdrop-blur-xl xl:hidden">
        <Btn variant="outline" className="flex-1" icon="notebook"
          onClick={async () => { if (docId) { await saveDocumentData(docId, data); toast(p("ड्राफ्ट सुरक्षित भयो", "Draft saved"), "ok"); } }}>
          {p("ड्राफ्ट", "Draft")}
        </Btn>
        <Btn variant="primary" className="flex-1" iconRight="arrow" onClick={() => (step === reviewStep ? void runGenerate() : tryNext())}>
          {step === reviewStep ? (generating ? p("बनाइँदै…", "Generating…") : p("बनाउनुहोस्", "Generate")) : p("अर्को", "Next")}
        </Btn>
      </div>
    </div>
  );
}
