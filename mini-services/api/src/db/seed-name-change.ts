/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — कम्पनीको नाम परिवर्तन (Company Name Change) master
   seed.

   Publishes the ORIGINAL "Company_Name_Change_Dynamic_Template.docx"
   (the official company name-change pack of an एकल
   शेयरधनी private limited company) as the master of the EXISTING
   name-change service card:

     • Service  : "Company Name Change" (slug name-change — the card
                  shown in Public Portal → All Services and Visitor
                  Dashboard → Generate Document; unchanged title,
                  icon and price, refreshed copy only)
     • Template : name-change — a NEW template row attached to the
                  card, published as an approved version whose
                  masterDocx config drives the run-aware OOXML engine.

   The master contains FIVE pages (one page per document — the
   original template's two near-empty orphan pages were folded in
   by tightening the unnecessary spacing of the first two
   documents; all legal text, tables, fonts and margins are
   preserved byte-for-byte):
     1.   निवेदन (application to the Registrar for prior approval
          and record update)
     2.   एकल शेयरधनीको निर्णय (विशेष साधारण सभाको माइन्युट)
     3.   प्रबन्धपत्र तथा नियमावली संशोधनको तीन महले विवरण
     4.   संशोधित प्रबन्धपत्र (दफा १ मात्र)
     5.   संशोधित नियमावली (नियम १ मात्र)

   The master is a DYNAMIC template carrying literal {{placeholder}}
   tokens in Kalimati Unicode. Every token is replaced inside the
   original OOXML runs (run-aware — a token split over multiple
   Word runs is still replaced); everything else — the addressee
   block, विषयः, महोदय, the full legal paragraphs, the Companies
   Act 2063 Section 21/18/20 references, the संलग्न कागजात list,
   प्रस्तावहरु, निर्णय १/२/३ wording, द्रष्टव्य notes, signature and
   company-stamp spacing, fonts, margins, tables and page breaks —
   is preserved byte-for-byte:

     {{old_company_name}}      ×18 → company_name        (साविक नाम)
     {{old_company_name_en}}    ×1 → company_name_en
     {{new_company_name}}      ×15 → new_company_name    (नयाँ नाम)
     {{new_company_name_en}}    ×2 → new_company_name_en
     {{reg_number}}             ×2 → registration_no
     {{pan_number}}             ×1 → pan_no
     {{registered_address}}     ×4 → registered_address
     {{fiscal_year}}            ×1 → fiscal_year         (पत्र संख्याः)
     {{dispatch_no}}            ×1 → dispatch_no         (चलानी नं.ः)
     {{application_date}}       ×1 → application_date    (मितिः)
     {{meeting_date}}           ×8 → meeting_date
     {{director_name}}          ×8 → director_name
     {{director_address}}       ×1 → director_address
     plus one OPTIONAL override of the master's own standard
     "संशोधन गर्नुपर्नाको कारण" text (kept verbatim when the reason
     field still holds the default).

   Default company information (the master's own sample case,
   editable everywhere): नेहा टेक प्रा. लि. → किला टेक (Kila Tech),
   एकल शेयरधनी / संचालक महेन्द्र चौधरी, रजिष्टर्ड कार्यालय
   का.म.न.पा.–१०, काठमाडौँ ।
   ═══════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { D1Database, R2Bucket } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import {
  templateSpecSchema,
  masterBindingSchema,
  bi,
  type TemplateSpec,
  type MasterBindingInput
} from '../lib/engine/types';
import {
  validateMasterBindings,
  readMasterDocumentXml,
  sha256Hex
} from '../lib/engine/master-docx';
import {
  hasDocxPdfRenderer,
  convertDocxToPdf
} from '../lib/engine/docxpdf-registry';
import { todayBs, toNepaliDigits } from '../lib/engine/nepali';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'name-change';
const TEMPLATE_CODE = 'name-change';
const MASTER_VERSION = '1.0';
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/* The master's own standard reason (तीन महले विवरण — संशोधन
   गर्नुपर्नाको कारण). Kept verbatim unless the visitor edits the
   reason field. */
const MASTER_REASON =
  'कम्पनीको व्यवसायिक पहिचान, ब्रान्डिङ तथा कारोबार विस्तारमा एकरुपता ल्याउन कम्पनीको नाम परिवर्तन गर्नुपरेकोले ।';

/* Default company information — the master's own sample case. */
const DEFAULTS = {
  oldNameNe: 'नेहा टेक प्रा. लि.',
  oldNameEn: 'Neha Tech Pvt. Ltd.',
  newNameNe: 'किला टेक',
  newNameEn: 'Kila Tech',
  address: 'का.म.न.पा.–१०, काठमाडौँ',
  director: 'महेन्द्र चौधरी'
};

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface NameChangeSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  template: string;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the
   dynamic master; every token is required so none can survive
   unresolved into the final document)
   ═══════════════════════════════════════════════════════════════ */
const MASTER_BINDINGS: MasterBindingInput[] = [
  /* ── company identity — the old name everywhere (letterhead,
         application body, minutes, three-column details, every
         certification block), then the English form ── */
  {
    token: 'OLD_COMPANY_NAME',
    find: '{{old_company_name}}',
    fromField: 'company_name',
    occurrences: 'all'
  },
  {
    token: 'OLD_COMPANY_NAME_EN',
    find: '{{old_company_name_en}}',
    fromField: 'company_name_en',
    occurrences: 'all'
  },
  /* ── the proposed new name everywhere (application, निर्णय १/२,
         three-column details, amended MOA दफा १, amended AOA नियम १,
         every साविकः/संशोधितः signature strip) ── */
  {
    token: 'NEW_COMPANY_NAME',
    find: '{{new_company_name}}',
    fromField: 'new_company_name',
    occurrences: 'all'
  },
  {
    token: 'NEW_COMPANY_NAME_EN',
    find: '{{new_company_name_en}}',
    fromField: 'new_company_name_en',
    occurrences: 'all'
  },
  /* ── registration strip + the application body's (दर्ता नं. …) ── */
  {
    token: 'REG_NUMBER',
    find: '{{reg_number}}',
    fromField: 'registration_no',
    occurrences: 'all'
  },
  {
    token: 'PAN_NUMBER',
    find: '{{pan_number}}',
    fromField: 'pan_no',
    occurrences: 'first'
  },
  /* ── registered office — every letterhead + the minutes body ── */
  {
    token: 'REGISTERED_ADDRESS',
    find: '{{registered_address}}',
    fromField: 'registered_address',
    occurrences: 'all'
  },
  /* ── letterhead strip: पत्र संख्याः / चलानी नं.ः / मितिः ── */
  {
    token: 'FISCAL_YEAR',
    find: '{{fiscal_year}}',
    fromField: 'fiscal_year',
    occurrences: 'first'
  },
  {
    token: 'DISPATCH_NO',
    find: '{{dispatch_no}}',
    fromField: 'dispatch_no',
    occurrences: 'first'
  },
  {
    token: 'APPLICATION_DATE',
    find: '{{application_date}}',
    fromField: 'application_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay} गते',
    occurrences: 'first'
  },
  /* ── the shareholder decision date — the meeting opening, the
         application body, the three-column title and every
         certification मितिः line (the master already carries the
         trailing "गते" itself) ── */
  {
    token: 'MEETING_DATE',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'all'
  },
  /* ── the single shareholder / director — applicant signature,
         minutes opening, attendance, निर्णय ३, certifications ── */
  {
    token: 'DIRECTOR_NAME',
    find: '{{director_name}}',
    fromField: 'director_name',
    occurrences: 'all'
  },
  {
    token: 'DIRECTOR_ADDRESS',
    find: '{{director_address}}',
    fromField: 'director_address',
    occurrences: 'first'
  },
  /* ── OPTIONAL: the master's own standard reason of the three-
         column details — kept verbatim while the reason field still
         holds the default, replaced only when the visitor writes a
         custom reason ── */
  {
    token: 'REASON_OVERRIDE',
    find: MASTER_REASON,
    fromField: 'reason',
    occurrences: 'first',
    optional: true
  }
];

/* Parsed once — the same zod-validated shape the engine will use. */
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'The complete five-document OCR pack rendered from the original Word format — application for prior approval, single shareholder decision (SGM minutes), three-column amendment details, amended MOA clause 1 and amended AOA rule 1, each on its own page — auto-filled with both company names, registration details, meeting and applicant information.',
    'मूल वर्ड ढाँचाबाटै तयार हुने पाँच-कागजातको प्याक — पूर्व स्वीकृतिको निवेदन, एकल शेयरधनीको निर्णय (विशेष साधारण सभाको माइन्युट), तीन महले विवरण, संशोधित प्रबन्धपत्र (दफा १) र संशोधित नियमावली (नियम १), हरेक आफ्नै पानामा — साविक र नयाँ दुवै नाम, दर्ता विवरण, बैठक र निवेदकको जानकारी स्वतः भरिन्छ।'
  ),
  purpose: bi(
    'Change the name of a single-shareholder private limited company under Section 21 of the Companies Act 2063 — special resolution, three-column amendment details and amended MOA Clause 1 / AOA Rule 1 prepared for filing at the Office of the Company Registrar (CAMIS).',
    'कम्पनी ऐन २०६३ को दफा २१ बमोजिम एकल शेयरधनी प्रा.लि. कम्पनीको नाम परिवर्तन गर्न — विशेष प्रस्ताव, तीन महले विवरण र संशोधित प्रबन्धपत्र दफा १ / नियमावली नियम १ कम्पनी रजिस्ट्रारको कार्यालय (क्यामिस) मा पेश गर्न तयार।'
  ),
  requirements: [
    bi('Existing company name (Nepali & English) with registration and PAN numbers', 'साविक कम्पनीको नाम (नेपाली र अङ्ग्रेजी) र दर्ता तथा पान नं.'),
    bi('Proposed new company name (Nepali & English) — subject to name reservation', 'प्रस्तावित नयाँ नाम (नेपाली र अङ्ग्रेजी) — नाम रिजर्भेसनमा आधारित'),
    bi('Single shareholder / director details with address', 'एकल शेयरधनी / संचालकको विवरण र ठेगाना'),
    bi('Shareholder decision / meeting date (BS)', 'शेयरधनीको निर्णय / बैठक मिति (वि.सं.)'),
    bi('Letter number, dispatch number and application date', 'पत्र संख्या, चलानी नं. र निवेदन मिति')
  ],
  steps: [
    bi('Fill the existing company, registration and address details', 'साविक कम्पनी, दर्ता नं. र ठेगानाको विवरण भर्नुहोस्'),
    bi('Enter the proposed new name and the shareholder details', 'प्रस्तावित नयाँ नाम र शेयरधनीको विवरण भर्नुहोस्'),
    bi('Preview the five-document pack on the original official layout', 'मूल आधिकारिक ढाँचामै पाँच-कागजातको प्याक हेर्नुहोस्'),
    bi('Download PDF/DOCX, complete name reservation, sign and file at OCR (CAMIS)', 'PDF/DOCX डाउनलोड गरी नाम रिजर्भेसन गरेर हस्ताक्षर/छाप गरी कार्यालयमा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */
function buildNameChangeSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिस्ट्रारको कार्यालय',
    docType: 'application',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Existing company information', ne: 'साविक कम्पनी विवरण' }, step: 1 },
      { id: 'new_name', title: { en: 'Proposed new company name', ne: 'प्रस्तावित नयाँ नाम' }, step: 2 },
      { id: 'people', title: { en: 'Shareholder / director', ne: 'शेयरधनी / संचालक' }, step: 2 },
      { id: 'reason', title: { en: 'Reason for the name change', ne: 'नाम परिवर्तनको कारण' }, step: 2 },
      { id: 'meeting', title: { en: 'Decision / meeting', ne: 'निर्णय / बैठक विवरण' }, step: 3 },
      { id: 'application', title: { en: 'Application details', ne: 'निवेदन विवरण' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — existing company ─────────────────────────── */
      {
        key: 'company', label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'company', step: 1, colSpan: 3
      },
      {
        key: 'company_name', label: { en: 'Existing company name (Nepali)', ne: 'साविक कम्पनीको नाम (नेपालीमा)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        defaultValue: DEFAULTS.oldNameNe,
        placeholder: { ne: 'नेहा टेक प्रा. लि.', en: 'नेहा टेक प्रा. लि.' },
        help: {
          en: 'Printed everywhere — every letterhead, the application, the minutes, the three-column details and every certification block.',
          ne: 'सबैतिर छापिन्छ — हरेक लेटरहेड, निवेदन, माइन्युट, तीन महले विवरण र हरेक प्रमाणित खण्डमा।'
        }
      },
      {
        key: 'company_name_en', label: { en: 'Existing company name (English)', ne: 'साविक कम्पनीको नाम (अङ्ग्रेजीमा)' },
        type: 'text', required: true, section: 'company', step: 1,
        defaultValue: DEFAULTS.oldNameEn,
        placeholder: { ne: 'Neha Tech Pvt. Ltd.', en: 'Neha Tech Pvt. Ltd.' },
        help: {
          en: 'Printed as the English name in the साविकको व्यवस्था of the three-column details.',
          ne: 'तीन महले विवरणको “साविकको व्यवस्था” मा अङ्ग्रेजी नाम छापिन्छ।'
        }
      },
      {
        key: 'registration_no', label: { en: 'Company registration no.', ne: 'कम्पनी दर्ता नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '१२३४५६/७८/०८४', en: '१२३४५६/७८/०८४' },
        help: {
          en: 'Printed on the letterhead strip and inside the main application paragraph.',
          ne: 'लेटरहेडको पट्टी र निवेदनको मुख्य अनुच्छेदभित्र छापिन्छ।'
        }
      },
      {
        key: 'pan_no', label: { en: 'PAN number', ne: 'पान (PAN) नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed next to the registration number on the letterhead strip.',
          ne: 'लेटरहेडको पट्टीमा दर्ता नं.को छेउमा छापिन्छ।'
        }
      },
      {
        key: 'registered_address', label: { en: 'Registered office address (as printed)', ne: 'रजिष्टर्ड कार्यालयको ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 3,
        defaultValue: DEFAULTS.address,
        placeholder: { ne: 'का.म.न.पा.–१०, काठमाडौँ', en: 'का.म.न.पा.–१०, काठमाडौँ' },
        help: {
          en: 'Printed on every letterhead and as the meeting place of the shareholder decision.',
          ne: 'हरेक लेटरहेडमा र शेयरधनीको निर्णय बसेको स्थानमा छापिन्छ।'
        }
      },
      /* ── Step 2 — proposed new name ────────────────────────── */
      {
        key: 'new_company_name', label: { en: 'Proposed new company name (Nepali)', ne: 'प्रस्तावित नयाँ कम्पनीको नाम (नेपालीमा)' },
        type: 'text', required: true, section: 'new_name', step: 2, colSpan: 2,
        defaultValue: DEFAULTS.newNameNe,
        placeholder: { ne: 'किला टेक', en: 'किला टेक' },
        help: {
          en: 'Replaces the old name on every page of the pack — निर्णय १/२, the three-column details, the amended MOA दफा १ and AOA नियम १, and every साविकः/संशोधितः line. Subject to name reservation — not officially approved until the reservation is granted.',
          ne: 'हरेक पानामा साविक नामको सट्टा छापिन्छ — निर्णय १/२, तीन महले विवरण, संशोधित प्रबन्धपत्र दफा १ र नियमावली नियम १, र हरेक साविकः/संशोधितः पंक्ति। नाम रिजर्भेसनमा आधारित — रिजर्भ नभएसम्म आधिकारिक रुपमा स्वीकृत मानिँदैन।'
        }
      },
      {
        key: 'new_company_name_en', label: { en: 'Proposed new company name (English)', ne: 'प्रस्तावित नयाँ कम्पनीको नाम (अङ्ग्रेजीमा)' },
        type: 'text', required: true, section: 'new_name', step: 2,
        defaultValue: DEFAULTS.newNameEn,
        placeholder: { ne: 'Kila Tech', en: 'Kila Tech' },
        help: {
          en: 'Confirm or edit the English form — printed in the three-column details and the amended MOA दफा १.',
          ne: 'अङ्ग्रेजी रुप पुष्टि गर्नुहोस् वा सम्पादन गर्नुहोस् — तीन महले विवरण र संशोधित प्रबन्धपत्र दफा १ मा छापिन्छ।'
        }
      },
      /* ── Step 2 — shareholder / director ───────────────────── */
      {
        key: 'director_name', label: { en: 'Shareholder / director full name', ne: 'शेयरधनी / संचालकको पूरा नाम' },
        type: 'director', required: true, section: 'people', step: 2, colSpan: 2,
        defaultValue: DEFAULTS.director,
        placeholder: { ne: 'महेन्द्र चौधरी', en: 'महेन्द्र चौधरी' },
        help: {
          en: 'The single shareholder / director — prints as the applicant, the meeting chair, the attendance row, निर्णय ३ authorized person and every certification block. Selecting a vault company lists its directors.',
          ne: 'एकल शेयरधनी / संचालक — निवेदक, बैठक अध्यक्ष, उपस्थिति पंक्ति, निर्णय ३ का अख्तियारवाला र हरेक प्रमाणित खण्डमा छापिन्छ। कम्पनी (भल्ट) छान्दा त्यसका संचालकहरु छनोटमा आउँछन्।'
        }
      },
      {
        key: 'director_address', label: { en: 'Shareholder / director address', ne: 'शेयरधनी / संचालकको ठेगाना' },
        type: 'text', required: true, section: 'people', step: 2, colSpan: 2,
        defaultValue: DEFAULTS.address,
        placeholder: { ne: 'का.म.न.पा.–१०, काठमाडौँ', en: 'का.म.न.पा.–१०, काठमाडौँ' },
        help: {
          en: 'Printed in the उपस्थिति (attendance) table of the shareholder decision.',
          ne: 'शेयरधनीको निर्णयको उपस्थिति तालिकामा छापिन्छ।'
        }
      },
      {
        key: 'contact_number', label: { en: 'Contact number', ne: 'सम्पर्क नं.' },
        type: 'text', required: false, section: 'people', step: 2,
        placeholder: { ne: '९८XXXXXXXX', en: '९८XXXXXXXX' },
        help: {
          en: 'Kept with the document record — the official format has no printed contact line.',
          ne: 'कागजातको अभिलेखमा राखिन्छ — आधिकारिक ढाँचामा सम्पर्क नं. छाप्ने ठाउँ छैन।'
        }
      },
      /* ── Step 2 — reason ───────────────────────────────────── */
      {
        key: 'reason', label: { en: 'Reason for the company name change', ne: 'कम्पनीको नाम परिवर्तन गर्नुपर्ने कारण' },
        type: 'textarea', required: false, section: 'reason', step: 2, colSpan: 3,
        defaultValue: MASTER_REASON,
        validation: { maxLength: 400 },
        help: {
          en: 'Printed in the “संशोधन गर्नुपर्नाको कारण” column of the three-column details. The default is the standard reason — edit only if your reason differs.',
          ne: 'तीन महले विवरणको “संशोधन गर्नुपर्नाको कारण” महलामा छापिन्छ। पूर्वनिर्धारित मानक कारण हो — फरक कारण भएमा मात्र सम्पादन गर्नुहोस्।'
        }
      },
      /* ── Step 3 — decision / meeting ───────────────────────── */
      {
        key: 'meeting_date', label: { en: 'Shareholder decision / meeting date (साल, महिना, गते)', ne: 'शेयरधनीको निर्णय / बैठक मिति (साल, महिना, गते)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 3, colSpan: 2,
        help: {
          en: 'The date the single shareholder’s decision (special general meeting) was passed — the meeting is recorded at the registered office on this date. Every decision reference, the three-column title and the certification dates print from this.',
          ne: 'एकल शेयरधनीको निर्णय (विशेष साधारण सभा) भएको मिति — बैठक यही मितिमा रजिष्टर्ड कार्यालयमा बसेको मानिन्छ। निर्णयका सबै सन्दर्भ, तीन महले विवरणको शीर्षक र प्रमाणित मिति यहीबाट छापिन्छन्।'
        }
      },
      /* ── Step 3 — application details ──────────────────────── */
      {
        key: 'application_date', label: { en: 'Application letter date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'application', step: 3,
        help: {
          en: 'Printed as मितिः on the application letterhead strip.',
          ne: 'निवेदनको लेटरहेड पट्टीमा “मितिः” मा छापिन्छ।'
        }
      },
      {
        key: 'fiscal_year', label: { en: 'Letter number / fiscal year (पत्र संख्या)', ne: 'पत्र संख्या (आर्थिक वर्ष)' },
        type: 'text', required: true, section: 'application', step: 3,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८२/०८३', en: '२०८२/०८३' },
        help: {
          en: 'Printed as पत्र संख्याः on the letterhead strip — usually the fiscal-year style number from your dispatch register.',
          ne: 'लेटरहेडको पट्टीमा “पत्र संख्याः” मा छापिन्छ — प्रायः चलानी किताबको आर्थिक वर्ष शैलीको नम्बर।'
        }
      },
      {
        key: 'dispatch_no', label: { en: 'Dispatch number (चलानी नं.)', ne: 'चलानी नं.' },
        type: 'text', required: true, section: 'application', step: 3,
        placeholder: { ne: '१२३', en: '१२३' },
        help: {
          en: 'Printed as चलानी नं.ः next to the letter number on the letterhead strip.',
          ne: 'लेटरहेडको पट्टीमा पत्र संख्याको छेउमा “चलानी नं.ः” मा छापिन्छ।'
        }
      }
    ],
    /* master templates render from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Government of Nepal', ne: 'नेपाल सरकार' },
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिस्ट्रारको कार्यालय' }
      ]
    },
    numbering: { enabled: true, pattern: 'OCR/{FY}/NAME/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'NAME' },
    pricing: { free: false, priceNpr: 1200, govFeeNpr: 0, requiresPayment: true },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original company name-change Word file of the Office of the Company Registrar, each of the five documents on its own page. The proposed new name is subject to name reservation and is not officially approved until the reservation process is completed.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिस्ट्रारको कार्यालयको मूल नाम परिवर्तन वर्ड फाइलबाटै तयार हुन्छ, पाँचवटै कागजात हरेक आफ्नै पानामा। प्रस्तावित नयाँ नाम नाम रिजर्भेसनमा आधारित छ — रिजर्भेसन प्रक्रिया पूरा नभएसम्म आधिकारिक रुपमा स्वीकृत मानिँदैन।'
    },
    legalNote: {
      en: 'Companies Act 2063 — Section 21 (name change with prior approval), Section 18 & 20 (amended MOA / AOA references in the master). The legal wording of the official format is preserved verbatim.',
      ne: 'कम्पनी ऐन २०६३ — दफा २१ (पूर्व स्वीकृतिसहित नाम परिवर्तन), दफा १८ र २० (मूल ढाँचामा संशोधित प्रबन्धपत्र/नियमावलीको सन्दर्भ)। आधिकारिक ढाँचाको कानूनी भाषा यथावत् राखिएको छ।'
    },
    masterDocx: {
      r2Key: MASTER_KEY,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: MASTER_BINDINGS
    }
  });
}

/* ── helpers ────────────────────────────────────────────────── */

function readNameChangeAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/name-change-v1.docx'),
    join(here, '../../assets/master-templates/name-change-v1.docx')
  ];
  for (const path of candidates) {
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  return null;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);
}

async function ensureBucketObject(
  bucket: R2Bucket,
  key: string,
  bytes: Uint8Array,
  contentType: string
): Promise<'kept' | 'healed'> {
  const existing = await bucket.get(key);
  if (existing) {
    const current = new Uint8Array(await new Response(existing.body).arrayBuffer());
    if (bytesEqual(current, bytes)) return 'kept';
  }
  await bucket.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType } });
  return 'healed';
}

/** Refresh the existing card's copy (title/icon/price untouched). */
async function refreshServiceCard(db: D1Database, now: string): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE services
          SET desc_json = ?, purpose_json = ?, requirements_json = ?, steps_json = ?, updated_at = ?
        WHERE slug = ?`
    )
    .bind(
      JSON.stringify(SERVICE_COPY.desc),
      JSON.stringify(SERVICE_COPY.purpose),
      JSON.stringify(SERVICE_COPY.requirements),
      JSON.stringify(SERVICE_COPY.steps),
      now,
      SERVICE_SLUG
    )
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

/** Insert the template row (INSERT-safe — idempotent). The card
 *  exists already; only its template row is created when missing. */
async function ensureTemplateRow(db: D1Database, serviceId: string, now: string): Promise<string> {
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'application',0,?,?)`
    )
    .bind(
      id,
      serviceId,
      TEMPLATE_CODE,
      JSON.stringify({
        en: 'कम्पनीको नाम परिवर्तन (Company Name Change)',
        ne: 'कम्पनीको नाम परिवर्तन'
      }),
      JSON.stringify({
        en: 'Official five-document OCR pack rendered from the original dynamic Word template — application, single shareholder decision, three-column amendment details, amended MOA clause and AOA rule — auto-filled with both company names and the meeting details.',
        ne: 'मूल डायनामिक वर्ड ढाँचाबाटै तयार हुने आधिकारिक पाँच-कागजातको प्याक — निवेदन, एकल शेयरधनीको निर्णय, तीन महले विवरण, संशोधित प्रबन्धपत्र र नियमावली — दुवै कम्पनीको नाम र बैठक विवरण स्वतः भरिन्छ।'
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═════════════════════════════════════════ RUN ═══ */
export async function runNameChangeSeed(db: D1Database, bucket: R2Bucket): Promise<NameChangeSeedReport> {
  const skip = (reason: string): NameChangeSeedReport => ({
    published: false, serviceUpdated: false, template: TEMPLATE_CODE, reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readNameChangeAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'name-change-seed: asset file not found', expected: 'assets/master-templates/name-change-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── validate every binding against the real file BEFORE
         anything is stored ───────────────────────────────────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const missing = validateMasterBindings(masterXml, PARSED_BINDINGS);
  if (missing.length > 0) {
    logLine('warn', { message: 'name-change-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + template row ────────────── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('name-change service row not found');
  const templateId = await ensureTemplateRow(db, service.id, now);

  /* 4 ── idempotency: this exact master already published? ──── */
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(templateId)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;
  if (active?.body_template_json) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
      /* skip only when the master bytes AND the binding contract are
         both unchanged — a binding/field edit republishes a version */
      const bindingsUnchanged =
        JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(PARSED_BINDINGS);
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256 && bindingsUnchanged) {
        /* still self-heal the bucket copies + card copy before skipping */
        await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);
        await refreshServiceCard(db, now);
        return {
          published: false,
          serviceUpdated: true,
          template: TEMPLATE_CODE,
          version: active.version_no,
          masterR2Key: MASTER_KEY,
          sha256,
          reason: 'already published'
        };
      }
    } catch {
      /* unparsable spec → publish a fresh version below */
    }
  }

  /* 5 ── self-healing bucket copies ─────────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  /* reference PDF rendered from the very same file (fidelity
     proof). This branch only runs when the master actually
     changed (an unchanged master returns early above), so the
     reference is ALWAYS re-rendered here — otherwise a stale
     reference of the previous master would keep being served. */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    try {
      const refBytes = await convertDocxToPdf(masterBytes);
      await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
    } catch (error) {
      logLine('warn', { message: 'name-change-seed: reference PDF render failed', error: String(error) });
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── publish: archive any earlier version, insert the official
         master version, point the template at it ── */
  const spec = buildNameChangeSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(templateId)
      .first<{ next: number }>()
  )!.next;

  const serviceUpdated = await refreshServiceCard(db, now);

  await db.batch([
    db
      .prepare(
        `UPDATE document_template_versions
            SET status = 'archived'
          WHERE template_id = ? AND status != 'archived'`
      )
      .bind(templateId),
    db
      .prepare(
        `INSERT INTO document_template_versions
           (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
         VALUES (?,?,?,?,?,'approved',?,?)`
      )
      .bind(
        uuid(),
        templateId,
        nextVersionNo,
        `Official master DOCX v${MASTER_VERSION} — कम्पनीको नाम परिवर्तन (Company_Name_Change_Dynamic_Template original, एकल शेयरधनी): run-aware replacement of all thirteen {{placeholders}} — both company names (NE/EN), registration & PAN, registered address, letter/dispatch numbers, application & meeting BS dates, director name/address — plus the optional reason override, across the whole pack (one page per document)`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
            SET current_version_no = ?, is_active = 1, doc_type = 'application', updated_at = ?
          WHERE id = ?`
      )
      .bind(nextVersionNo, now, templateId)
  ]);

  logLine('info', {
    message: 'name-change-seed: published',
    template: TEMPLATE_CODE,
    service: SERVICE_SLUG,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    serviceUpdated,
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256
  };
}
