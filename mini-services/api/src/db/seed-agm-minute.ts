/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — वार्षिक साधारण सभा (AGM) minute + application master
   seed.

   Publishes the ORIGINAL "AGM_Minute_And_Application_Dynamic_Template.docx"
   on the EXISTING Board Meeting Minute service card (slug board-minute —
   shown in Public Portal → All Services and Visitor Dashboard →
   Generate Document; title, icon and price untouched, refreshed copy
   only), as template `agm-minute` linked to the वार्षिक साधारण सभा
   (AGM) choice of the wizard's five-option minute-type picker:

     १. वार्षिक साधारण सभा (AGM)               → agm-minute (THIS master)
     २. दफा ५१ (Section 51)                    → template not yet provided
     ३. दफा ९२ (Section 92)                    → template not yet provided
     ४. अडिटर परिवर्तनको माइन्युट              → template not yet provided
     ५. सामान्य साधारण सभा (General Meeting)   → template not yet provided

   The master carries BOTH documents of the official four-page pack —
   (A) निवेदन (the AGM application letter to the Registrar: letterhead,
   पत्र/चलानी/मिति strip, श्री रजिष्ट्रारज्यू recipient, विषय, body,
   दफा ७६/७८/८० legal reference, six-item संलग्न list, stamp + signature
   block) and (B) वार्षिक साधारण सभाको माइन्युट (एकल शेयरधनीको निर्णय):
   company header, title, opening statement, attendance table, the four
   source agendas (annual report / audit report + balance sheet + P&L +
   cash flow / next-year auditor appointment + remuneration / Section
   51+78+80 details + OCR-CAMIS authorization), the four decisions,
   closing statement and the certification + stamp block. Every
   {{placeholder}} is replaced run-aware on the ORIGINAL Word layout
   (Kalimati, margins, alignment, numbering, tables, page breaks,
   signature and stamp spaces preserved byte-for-byte).

   Token contract — 18 unique tokens, 47 occurrences:
     {{company_name}}         ×6 → company_name        (occurrences all)
     {{registered_address}}   ×4 → registered_address  (occurrences all)
     {{reg_number}}           ×2 → registration_no     (occurrences all)
     {{pan_number}}           ×1 → pan_vat_number
     {{fiscal_year}}          ×1 → letter_number       (पत्र संख्याः slot)
     {{dispatch_no}}          ×1 → dispatch_no         (चलानी नं.ः)
     {{application_date}}     ×1 → application_date — rendered
                                   "साल … महिना … गते"
     {{audit_fiscal_year}}    ×9 → audit_fiscal_year   (occurrences all)
     {{next_fiscal_year}}     ×3 → next_fiscal_year    (occurrences all)
     {{agm_number}}           ×3 → agm_number          (occurrences all)
     {{meeting_date}}         ×2 → meeting_date — rendered
                                   "साल … महिना …" (गते follows in source)
     {{director_name}}        ×6 → attendance row 1 (table) + director_name
                                   (occurrences all — the chair / single
                                   shareholder, auto-derived from the
                                   first attendance row)
     {{director_address}}     ×1 → attendance row address column (table)
     {{contact_no}}           ×1 → contact_no
     {{auditor_name}}         ×2 → auditor_name        (occurrences all)
     {{auditor_license_no}}   ×1 → auditor_license_no
     {{audit_fee}}            ×1 → audit_fee — Nepali digits, 10,00,000
                                   grouping (रू. ३०,०००)
     {{audit_fee_words}}      ×1 → audit_fee_words (editable amount in
                                   words)
   Plus ONE phrase binding: decision २'s balance-sheet date
   "मिति २०८३ आषाढ मसान्तको" recomposes from the audit FY via the
   fyEndBsLabel transform (२०८२/०८३ → २०८३ आषाढ मसान्त), so the master's
   own authored wording prints byte-identically for its source year and
   stays factually correct for every other fiscal year.

   Attendance: the master's attendance table (सि.नं. / शेयरधनीको नाम, थर /
   ठेगाना / पद / दस्तखत) is rebuilt via the tableRows engine mode — one
   row per attendee, cloned from the sample row's formatting; the vault's
   shareholders auto-arrange onto the roster (name / address / post) and
   every value stays editable. The FIRST row is the chair (अध्यक्ष) whose
   name prints in the opening statement, decision ४, the application and
   the signature blocks.

   The other four minute types remain selectable on the wizard's first
   step but deliberately carry NO template — the wizard shows
   "यस सेवाको ढाँचा उपलब्ध भएपछि कागजात निर्माण सुविधा सक्रिय हुनेछ।"
   and never renders them from the AGM master. When their own official
   masters are provided, each gets its own template code + seed using
   this same pattern.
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
const SERVICE_SLUG = 'board-minute';
const TEMPLATE_CODE = 'agm-minute';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.agm_minute.form_rev') — bumped whenever the form is
   rearranged so the seed republishes fresh approved versions. */
const FORM_REVISION = 1;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MASTER_FILE = 'agm-minute-v1.docx';
const MASTER_KEY = 'templates/master/agm-minute/v1/master.docx';
const REFERENCE_KEY = 'templates/master/agm-minute/v1/reference.pdf';
const TITLE_EN = 'वार्षिक साधारण सभा (Annual General Meeting — AGM) निवेदन तथा माइन्युट';
const TITLE_NE = 'वार्षिक साधारण सभाको निवेदन तथा माइन्युट';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface AgmMinuteSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the AGM
   master; every token is required so none can survive unresolved
   into the final document)
   ═══════════════════════════════════════════════════════════════ */
const PARSED_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse([

  /* ── attendance table (tableRows) — runs FIRST, rebuilding the
     उपस्थिति table's data rows from the attendance roster before the
     name-based single bindings apply ── */
  {
    token: 'ATTENDANCE_TABLE',
    find: '{{director_address}}',
    fromField: 'attendance',
    repeatMode: 'tableRows',
    tableHeaderFind: 'शेयरधनीको नाम, थर',
    sampleRowFind: '{{director_address}}',
    cellTemplates: [
      /* सि.नं. — 1-based Nepali row number */
      { find: '१.', template: '{i}.', cell: 0 },
      /* शेयरधनीको नाम, थर */
      { find: 'श्री {{director_name}}', template: 'श्री {name}', cell: 1 },
      /* ठेगाना */
      { find: '{{director_address}}', template: '{address}', cell: 2 },
      /* पद */
      { find: 'एकल शेयरधनी / अध्यक्ष', template: '{post}', cell: 3 }
    ]
  },

  /* ── company identity (letterhead, निवेदन body, minute header,
     signature blocks) ── */
  {
    token: 'COMPANY_NAME',
    find: '{{company_name}}',
    fromField: 'company_name',
    occurrences: 'all'
  },
  {
    token: 'REGISTERED_ADDRESS',
    find: '{{registered_address}}',
    fromField: 'registered_address',
    occurrences: 'all'
  },
  {
    token: 'REGISTRATION_NO',
    find: '{{reg_number}}',
    fromField: 'registration_no',
    occurrences: 'all'
  },
  {
    token: 'PAN_NUMBER',
    find: '{{pan_number}}',
    fromField: 'pan_vat_number',
    occurrences: 'first'
  },

  /* ── letter strip (पत्र संख्याः / चलानी नं.ः / मितिः) ── */
  {
    token: 'LETTER_NUMBER',
    find: '{{fiscal_year}}',
    fromField: 'letter_number',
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

  /* ── AGM identity (निवेदन विषय + body, minute title, opening,
     agendas, decisions) ── */
  {
    token: 'AUDIT_FISCAL_YEAR',
    find: '{{audit_fiscal_year}}',
    fromField: 'audit_fiscal_year',
    occurrences: 'all'
  },
  {
    token: 'NEXT_FISCAL_YEAR',
    find: '{{next_fiscal_year}}',
    fromField: 'next_fiscal_year',
    occurrences: 'all'
  },
  {
    token: 'AGM_NUMBER',
    find: '{{agm_number}}',
    fromField: 'agm_number',
    occurrences: 'all'
  },
  {
    token: 'MEETING_DATE',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'all'
  },

  /* ── chair / single shareholder — prints in the निवेदन body,
     signature block, minute opening, decision ४ and the
     certification block (the attendance row prints via the table) ── */
  {
    token: 'DIRECTOR_NAME',
    find: '{{director_name}}',
    fromField: 'director_name',
    occurrences: 'all'
  },
  {
    token: 'CONTACT_NO',
    find: '{{contact_no}}',
    fromField: 'contact_no',
    occurrences: 'first'
  },

  /* ── auditor (decision ३) ── */
  {
    token: 'AUDITOR_NAME',
    find: '{{auditor_name}}',
    fromField: 'auditor_name',
    occurrences: 'all'
  },
  {
    token: 'AUDITOR_LICENSE_NO',
    find: '{{auditor_license_no}}',
    fromField: 'auditor_license_no',
    occurrences: 'first'
  },
  {
    token: 'AUDIT_FEE',
    find: '{{audit_fee}}',
    fromField: 'audit_fee',
    valueTransform: 'nepaliGroup',
    occurrences: 'first'
  },
  {
    token: 'AUDIT_FEE_WORDS',
    find: '{{audit_fee_words}}',
    fromField: 'audit_fee_words',
    occurrences: 'first'
  },

  /* ── decision २'s balance-sheet date — recomposed from the audit
     FY so "मिति २०८३ आषाढ मसान्तको" stays in sync with the visitor's
     fiscal year (२०८२/०८३ → २०८३ आषाढ मसान्त — byte-identical to the
     source for its authored year) ── */
  {
    token: 'BALANCE_SHEET_DATE',
    find: 'मिति २०८३ आषाढ मसान्तको',
    fromField: 'audit_fiscal_year',
    valueTransform: 'fyEndBsLabel',
    template: 'मिति {value}को',
    occurrences: 'first'
  }
]);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'Choose the meeting type — वार्षिक साधारण सभा (AGM) renders from the original official Word pack: the निवेदन to the Registrar and the AGM minute (एकल शेयरधनीको निर्णय) with the four statutory agendas, attendance table, auditor appointment and CAMIS authorization. दफा ५१ / दफा ९२ / auditor-change and general-meeting formats activate as their official masters arrive.',
    'बैठकको प्रकार छान्नुहोस् — वार्षिक साधारण सभा (AGM) मूल आधिकारिक वर्ड प्याकबाटै तयार हुन्छ: रजिष्ट्रारसमक्षको निवेदन र चार वैधानिक प्रस्ताव, उपस्थिति तालिका, लेखापरीक्षक नियुक्ति तथा CAMIS अख्तियारीसहितको माइन्युट (एकल शेयरधनीको निर्णय)। दफा ५१ / दफा ९२ / अडिटर परिवर्तन र सामान्य साधारण सभाका ढाँचा आउँदैमा सक्रिय हुनेछन्।'
  ),
  purpose: bi(
    'The official AGM filing pack for the Office of the Company Registrar — the application letter (निवेदन) recording the AGM decisions and annual details plus the AGM minute, on the exact statutory wording of the source document (Companies Act 2063, दफा ५१, ७६, ७८, ८० and १११ as cited by the source).',
    'कम्पनी रजिष्ट्रारको कार्यालयमा पेश गर्ने आधिकारिक AGM फाइलिङ प्याक — वार्षिक साधारण सभाको निर्णय तथा वार्षिक विवरण अभिलेख गर्ने निवेदन र माइन्युट, मूल कागजातकै कानुनी भाषामा (कम्पनी ऐन २०६३ — मूलले उल्लेख गरेका दफा ५१, ७६, ७८, ८० र १११)।'
  ),
  requirements: [
    bi('Meeting type — five options; only वार्षिक साधारण सभा (AGM) is active today', 'बैठकको प्रकार — पाँच विकल्प; अहिले वार्षिक साधारण सभा (AGM) मात्र सक्रिय'),
    bi('Company details — name, registration no., PAN, registered address, contact (auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं., पान, रजिष्टर्ड ठेगाना, सम्पर्क (भल्टबाट स्वतः)'),
    bi('Letter number, dispatch number and application date (BS)', 'पत्र संख्या, चलानी नं. र निवेदन मिति (वि.सं.)'),
    bi('AGM number, meeting date, audit fiscal year and next fiscal year', 'सभाको क्रम, बैठक मिति, लेखापरीक्षण आ.व. र आगामी आ.व.'),
    bi('Attendance — shareholder name, address and post (first row = chair)', 'उपस्थिति — शेयरधनीको नाम, ठेगाना र पद (पहिलो पंक्ति = अध्यक्ष)'),
    bi('Auditor name, license no., audit fee and the fee in Nepali words', 'लेखापरीक्षकको नाम, इजाजत नं., लेखापरीक्षण शुल्क र अक्षरेपि रकम')
  ],
  steps: [
    bi('Choose the meeting type (five options) and Continue', 'बैठकको प्रकार छानेर अगाडि बढ्नुहोस् (पाँच विकल्प)'),
    bi('Fill the company, AGM, attendance and auditor details — vault auto-fill', 'कम्पनी, सभा, उपस्थिति र लेखापरीक्षक विवरण भर्नुहोस् — भल्टबाट स्वतः'),
    bi('Preview the निवेदन and माइन्युट on the original official layout', 'मूल आधिकारिक ढाँचामै निवेदन र माइन्युट हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign, stamp and submit at the Company Registrar (CAMIS)', 'PDF/DOCX डाउनलोड गरी दस्तखत र छाप गरेर कम्पनी रजिष्ट्रार (CAMIS) मा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

function buildAgmMinuteSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'minutes',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Company & letter details', ne: 'कम्पनी र पत्र विवरण' }, step: 1 },
      { id: 'meeting', title: { en: 'AGM & attendance', ne: 'सभा र उपस्थिति' }, step: 2 },
      { id: 'auditor', title: { en: 'Auditor & confirmations', ne: 'लेखापरीक्षक र पुष्टि' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — company & letter details ── */
      {
        key: 'company',
        label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'company', step: 1, colSpan: 2
      },
      {
        key: 'company_name',
        label: { en: 'Company name (Nepali, as printed)', ne: 'कम्पनीको नाम (नेपालीमा, छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'नेहा टेक प्रा. लि.', en: 'नेहा टेक प्रा. लि.' },
        help: {
          en: 'Printed on the निवेदन letterhead, the opening statement, the minute header, decision ४ and the signature blocks. Auto-filled from the selected company — edit if the record is out of date.',
          ne: 'निवेदनको लेटरहेड, सुरुको अनुच्छेद, माइन्युटको शीर्षक, निर्णय ४ र हस्ताक्षर खण्डमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ — अभिलेख पुरानो भएमा सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'registration_no',
        label: { en: 'Registration number', ne: 'दर्ता नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '१२३४५६/७८/०८४', en: '१२३४५६/७८/०८४' },
        help: {
          en: 'Printed on the letterhead strip (कम्पनी दर्ता नं.) and inside the निवेदन opening statement. Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टी (कम्पनी दर्ता नं.) र निवेदनको सुरुको अनुच्छेदभित्र छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'pan_vat_number',
        label: { en: 'PAN / VAT number', ne: 'पान / भ्याट नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'pan_vat_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed next to the registration number on the letterhead strip (पान नं.). Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टीमा दर्ता नं.को छेउमा (पान नं.) छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registered_address',
        label: { en: 'Registered address (as printed)', ne: 'रजिष्टर्ड ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका–११, ललितपुर', en: 'ललितपुर महानगरपालिका–११, ललितपुर' },
        help: {
          en: 'The registered office — printed under the company name on both documents and named as the meeting venue. Composed from your vault (street, municipality, वडा, district) and fully editable.',
          ne: 'रजिष्टर्ड कार्यालय — दुवै कागजातमा कम्पनीको नाममुनि र बैठक बसेको स्थानका रूपमा छापिन्छ। भल्ट (टोल, नगरपालिका, वडा, जिल्ला) बाट बन्छ र सम्पादन गर्न मिल्छ।'
        }
      },
      {
        key: 'contact_no',
        label: { en: 'Contact number', ne: 'सम्पर्क नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '९८४१२३४५६७', en: '९८४१२३४५६७' },
        help: {
          en: 'Printed in the निवेदन signature block (सम्पर्क नं.ः). The first director\'s phone from your vault fills this — edit as needed.',
          ne: 'निवेदनको हस्ताक्षर खण्डमा (सम्पर्क नं.ः) छापिन्छ। भल्टको पहिलो संचालकको फोन भरिन्छ — आवश्यकताअनुसार सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'letter_number',
        label: { en: 'Letter number (पत्र संख्या)', ne: 'पत्र संख्या' },
        type: 'text', required: true, section: 'company', step: 1,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८३/०८४', en: '२०८३/०८४' },
        help: {
          en: 'Printed as पत्र संख्याः on the letter strip — the fiscal-year prefix by default (like the source letterhead); append your serial if the office requires one.',
          ne: 'पत्रको पट्टीमा पत्र संख्याः मा छापिन्छ — पूर्वनिर्धारित रूपमा आ.व. (मूल लेटरहेडजस्तै); कार्यालयले चाहेमा क्रमांक जोड्नुहोस्।'
        }
      },
      {
        key: 'dispatch_no',
        label: { en: 'Dispatch number (चलानी नं.)', ne: 'चलानी नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '३०५', en: '३०५' },
        help: {
          en: 'Printed as चलानी नं.ः under the letter number on the letter strip.',
          ne: 'पत्रको पट्टीमा पत्र संख्याको मुनि चलानी नं.ः मा छापिन्छ।'
        }
      },
      {
        key: 'application_date',
        label: { en: 'Application date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'company', step: 1,
        help: {
          en: 'Printed as मितिः (साल … महिना … गते) on the letter strip.',
          ne: 'पत्रको पट्टीमा मितिः (साल … महिना … गते) रूपमा छापिन्छ।'
        }
      },

      /* ── Step 2 — AGM & attendance ── */
      {
        key: 'agm_number',
        label: { en: 'AGM number (क्रम)', ne: 'साधारण सभाको क्रम' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: '५औं', en: '५औं' },
        help: {
          en: 'Which AGM this is — prints as "… औं वार्षिक साधारण सभा" in the निवेदन body, the minute title and the opening statement.',
          ne: 'कतौं औं वार्षिक साधारण सभा हो — निवेदनको अनुच्छेद, माइन्युटको शीर्षक र सुरुको वाक्यमा "… वार्षिक साधारण सभा" रूपमा छापिन्छ।'
        }
      },
      {
        key: 'meeting_date',
        label: { en: 'Meeting date (BS)', ne: 'बैठक मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 2,
        help: {
          en: 'Printed in the निवेदन body (मिति … गते) and the minute opening (आज मिति … गते का दिन).',
          ne: 'निवेदनको अनुच्छेद (मिति … गते) र माइन्युटको सुरु (आज मिति … गते का दिन) मा छापिन्छ।'
        }
      },
      {
        key: 'audit_fiscal_year',
        label: { en: 'Audit fiscal year (लेखापरीक्षण आ.व.)', ne: 'लेखापरीक्षण आर्थिक वर्ष' },
        type: 'text', required: true, section: 'meeting', step: 2,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८२/०८३', en: '२०८२/०८३' },
        help: {
          en: 'The fiscal year whose audit report, balance sheet, P&L and cash flow the AGM passes — prints nine times (विषय, निवेदन body, संलग्न list, agendas and decisions) and also sets the balance-sheet date (… आषाढ मसान्त).',
          ne: 'जुन आ.व. को लेखापरीक्षण प्रतिवेदन, वासलात, नाफा–नोक्सान र नगद प्रवाह सभाले पारित गर्छ — नौ ठाउँमा छापिन्छ (विषय, निवेदन, संलग्न सूची, प्रस्ताव र निर्णय) र वासलात मिति (… आषाढ मसान्त) पनि यही अनुसार बन्छ।'
        }
      },
      {
        key: 'next_fiscal_year',
        label: { en: 'Next fiscal year (आगामी आ.व.)', ne: 'आगामी आर्थिक वर्ष' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: '२०८३/०८४', en: '२०८३/०८४' },
        help: {
          en: 'The upcoming fiscal year the newly appointed auditor audits — prints in the निवेदन body, agenda ३ and decision ३. Usually the audit year plus one (२०८२/०८३ → २०८३/०८४).',
          ne: 'नयाँ लेखापरीक्षकले लेखापरीक्षण गर्ने आगामी आ.व. — निवेदन, प्रस्ताव ३ र निर्णय ३ मा छापिन्छ। सामान्यतया लेखापरीक्षण वर्षको अर्को वर्ष (२०८२/०८३ → २०८३/०८४)।'
        }
      },
      {
        key: 'attendance',
        label: { en: 'Attendance (shareholders present)', ne: 'उपस्थिति (उपस्थित शेयरधनी)' },
        type: 'repeating_table', required: true, section: 'meeting', step: 2, colSpan: 2,
        tableColumns: [
          { key: 'name', label: { en: 'Shareholder name', ne: 'शेयरधनीको नाम, थर' }, type: 'text', required: true },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Position', ne: 'पद' }, type: 'text', required: true }
        ],
        help: {
          en: 'Printed on the minute\'s उपस्थिति table (सि.नं. / नाम / ठेगाना / पद / दस्तखत). Your vault\'s shareholders auto-arrange here — every value editable. The FIRST row is the chair (अध्यक्ष) whose name prints in the निवेदन, the minute opening, decision ४ and the signature blocks; the दस्तखत column stays blank for hand signing.',
          ne: 'माइन्युटको उपस्थिति तालिकामा (सि.नं. / नाम / ठेगाना / पद / दस्तखत) छापिन्छ। भल्टका शेयरधनी स्वतः मिलाइन्छन् — सबै मान सम्पादन गर्न मिल्छ। पहिलो पंक्ति = अध्यक्ष — निवेदन, माइन्युटको सुरु, निर्णय ४ र हस्ताक्षर खण्डमा उहाँको नाम छापिन्छ; दस्तखतको खण्ड हस्ताक्षरका लागि खाली रहन्छ।'
        }
      },
      {
        key: 'director_name',
        label: { en: 'Chair / single shareholder (auto from first row)', ne: 'अध्यक्ष / एकल शेयरधनी (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'meeting', step: 2, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'attendance', column: 'name' },
        help: {
          en: 'The chair (एकल शेयरधनी तथा संचालक) — auto-follows the FIRST attendance row above and prints in the निवेदन body, signature block, minute opening, decision ४ and the certification block.',
          ne: 'अध्यक्ष (एकल शेयरधनी तथा संचालक) — माथिको पहिलो उपस्थिति पंक्तिबाट स्वतः आउँछ र निवेदनको अनुच्छेद, हस्ताक्षर खण्ड, माइन्युटको सुरु, निर्णय ४ र प्रमाणित खण्डमा छापिन्छ।'
        }
      },

      /* ── Step 3 — auditor & confirmations ── */
      {
        key: 'auditor_name',
        label: { en: 'Auditor name (next year)', ne: 'लेखापरीक्षकको नाम (आगामी वर्ष)' },
        type: 'text', required: true, section: 'auditor', step: 3, colSpan: 2,
        placeholder: { ne: 'सीए रामबाबु शर्मा', en: 'सीए रामबाबु शर्मा' },
        help: {
          en: 'The auditor appointed for the next fiscal year (दफा १११ as cited by the source) — prints in decision २ (report presenter) and decision ३ (appointment).',
          ne: 'आगामी आ.व. का लागि नियुक्त हुने लेखापरीक्षक (मूलले उल्लेख गरेको दफा १११) — निर्णय २ (प्रतिवेदन प्रस्तुतकर्ता) र निर्णय ३ (नियुक्ति) मा छापिन्छ।'
        }
      },
      {
        key: 'auditor_license_no',
        label: { en: 'Auditor registration / license no.', ne: 'लेखापरीक्षकको दर्ता / इजाजत नं.' },
        type: 'text', required: true, section: 'auditor', step: 3,
        placeholder: { ne: '१२३४५', en: '१२३४५' },
        help: {
          en: 'Printed in decision ३ as (दर्ता/इजाजत नं. …) next to the auditor\'s name.',
          ne: 'निर्णय ३ मा लेखापरीक्षकको नामको छेउमा (दर्ता/इजाजत नं. …) रूपमा छापिन्छ।'
        }
      },
      {
        key: 'audit_fee',
        label: { en: 'Audit fee (रू)', ne: 'लेखापरीक्षण पारिश्रमिक (रू)' },
        type: 'currency', required: true, section: 'auditor', step: 3,
        placeholder: { ne: '३०,०००', en: '३०,०००' },
        help: {
          en: 'The auditor\'s remuneration fixed by decision ३ — prints as रू. … in Nepali digits with 10,00,000 grouping. Type digits only (30000 or ३००००).',
          ne: 'निर्णय ३ ले तोकेको लेखापरीक्षकको पारिश्रमिक — रू. … रूपमा नेपाली अंकमा (१०,००,००० समूह) छापिन्छ। अंक मात्र लेख्नुहोस् (30000 वा ३००००)।'
        }
      },
      {
        key: 'audit_fee_words',
        label: { en: 'Audit fee in Nepali words (अक्षरेपि)', ne: 'पारिश्रमिक अक्षरेपि (नेपालीमा)' },
        type: 'text', required: true, section: 'auditor', step: 3, colSpan: 2,
        placeholder: { ne: 'तीस हजार रुपैयाँ', en: 'तीस हजार रुपैयाँ' },
        help: {
          en: 'Printed in decision ३ as (अक्षरेपि …). Enter the fee in Nepali words matching the amount above — it stays fully editable so the exact wording is yours.',
          ne: 'निर्णय ३ मा (अक्षरेपि …) रूपमा छापिन्छ। माथिको रकमसँग मिल्ने गरी नेपाली शब्दमा लेख्नुहोस् — पूर्ण सम्पादन गर्न मिल्ने हुनाले अक्षरेपि तपाईंकै हुन्छ।'
        }
      },
      {
        key: 'confirm_annual_report',
        label: { en: 'Annual report confirmation', ne: 'वार्षिक प्रतिवेदन पुष्टि' },
        type: 'radio', required: true, section: 'auditor', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('The AGM discussed and passed the annual progress report (प्रस्ताव १)', 'सभाले वार्षिक प्रगति प्रतिवेदन छलफल गरी पारित गर्\u200dयो (प्रस्ताव १)') }
        ],
        help: {
          en: 'Required — the minute\'s decision १ states the annual report was discussed and passed. Confirm only if the meeting actually did so.',
          ne: 'आवश्यक — माइन्युटको निर्णय १ ले वार्षिक प्रतिवेदन छलफल भई पारित भएको उल्लेख गर्छ। सभाले वास्तवमै यसो गरेको भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      },
      {
        key: 'confirm_financials',
        label: { en: 'Financial statements confirmation', ne: 'वित्तीय विवरण पुष्टि' },
        type: 'radio', required: true, section: 'auditor', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('The audit report, balance sheet, P&L account and cash flow statement were passed (प्रस्ताव २)', 'लेखापरीक्षण प्रतिवेदन, वासलात, नाफा–नोक्सान हिसाब र नगद प्रवाह विवरण पारित भयो (प्रस्ताव २)') }
        ],
        help: {
          en: 'Required — decision २ approves the audited financial statements. Confirm only what the meeting actually passed.',
          ne: 'आवश्यक — निर्णय २ ले लेखापरीक्षित वित्तीय विवरणहरू अनुमोदन गर्छ। सभाले वास्तवमै पारित गरेको भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      },
      {
        key: 'confirm_auditor',
        label: { en: 'Auditor appointment confirmation', ne: 'लेखापरीक्षक नियुक्ति पुष्टि' },
        type: 'radio', required: true, section: 'auditor', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('The next-year auditor was appointed and the remuneration fixed (प्रस्ताव ३)', 'आगामी वर्षका लेखापरीक्षक नियुक्त भई पारिश्रमिक निर्धारण भयो (प्रस्ताव ३)') }
        ],
        help: {
          en: 'Required — decision ३ appoints the auditor and fixes the fee. Confirm only if the meeting actually appointed the auditor named above.',
          ne: 'आवश्यक — निर्णय ३ ले लेखापरीक्षक नियुक्त गरी पारिश्रमिक तोक्छ। सभाले माथि उल्लिखित लेखापरीक्षक नै नियुक्त गरेको भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      },
      {
        key: 'confirm_details',
        label: { en: 'Annual details & OCR submission confirmation', ne: 'वार्षिक विवरण र OCR पेश पुष्टि' },
        type: 'radio', required: true, section: 'auditor', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('The Section ५१ / ७८ / ८० details were approved and the chair authorized to file at OCR via CAMIS (प्रस्ताव ४)', 'दफा ५१ / ७८ / ८० का विवरण स्वीकृत भई अध्यक्षलाई CAMIS मार्फत OCR मा पेश गर्न अख्तियारी दिइयो (प्रस्ताव ४)') }
        ],
        help: {
          en: 'Required — decision ४ approves the annual details and authorizes the chair to submit them to the Company Registrar (online via CAMIS and physically). Confirm only if the meeting actually granted this authority.',
          ne: 'आवश्यक — निर्णय ४ ले वार्षिक विवरण स्वीकृत गर्दै अध्यक्षलाई कम्पनी रजिष्ट्रारको कार्यालयमा (CAMIS मार्फत अनलाइन तथा भौतिक रूपमा) पेश गर्न अख्तियारी दिन्छ। सभाले वास्तवमै यस्तो अख्तियारी दिएको भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      }
    ],
    /* master templates render from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिष्ट्रारको कार्यालय' },
        { en: 'AGM Application & Minute', ne: 'वार्षिक साधारण सभा — निवेदन तथा माइन्युट' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/AGM/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'AGM' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original AGM Word file (निवेदन + माइन्युट, four pages) with the original Nepali legal wording, attendance table, signature and stamp spaces. The four agendas and decisions print exactly as the source states them; eKagajSetu adds no legal provisions beyond the source.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल AGM वर्ड फाइलबाटै तयार हुन्छ (निवेदन + माइन्युट, चार पाना) — मूल नेपाली कानूनी भाषा, उपस्थिति तालिका, हस्ताक्षर र छापको ठाउँसहित। चारै प्रस्ताव र निर्णय मूल कागजातकै रूपमा छापिन्छन्; कागजसेतुले मूलभन्दा बाहिर कुनै कानूनी व्यवस्था थप्दैन।'
    },
    legalNote: {
      en: 'The source document cites Companies Act 2063 दफा ५१, ७६, ७८, ८० and १११ — reproduced exactly as the source states them, never extended. The minute records the एकल शेयरधनी (single shareholder) decision format of the source. Balance-sheet dates, auditor details and amounts print only from the values you enter.',
      ne: 'मूल कागजातले कम्पनी ऐन २०६३ का दफा ५१, ७६, ७८, ८० र १११ उल्लेख गरेको छ — जस्ताको तस्तै प्रतिलिपि, कहिल्यै विस्तार नगरिने। माइन्युट मूलकै एकल शेयरधनीको निर्णय ढाँचाको हो। वासलात मिति, लेखापरीक्षक विवरण र रकम तपाईंले भरेकै मानबाट मात्र छापिन्छ।'
    },
    masterDocx: {
      r2Key: MASTER_KEY,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: PARSED_BINDINGS
    }
  });
}

/* ── helpers ────────────────────────────────────────────────── */

function readAgmAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), `assets/master-templates/${MASTER_FILE}`),
    join(here, `../../assets/master-templates/${MASTER_FILE}`)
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

/** Create a template row linked to the existing service (idempotent). */
async function ensureTemplateRow(
  db: D1Database,
  serviceId: string,
  now: string
): Promise<string> {
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'minutes',0,?,?)`
    )
    .bind(
      id,
      serviceId,
      TEMPLATE_CODE,
      JSON.stringify({ en: TITLE_EN, ne: TITLE_NE }),
      JSON.stringify({
        en: `Official ${TITLE_NE} rendered from the original AGM Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल AGM वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — मूल ढाँचामै सबै विवरण भरिन्छ।`
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═══════════════════════════════════════════════ RUN ═══ */
export async function runAgmMinuteSeed(db: D1Database, bucket: R2Bucket): Promise<AgmMinuteSeedReport> {
  const skip = (reason: string, serviceUpdated = false): AgmMinuteSeedReport => ({
    published: false,
    serviceUpdated,
    templates: [{ code: TEMPLATE_CODE }],
    reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readAgmAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'agm-minute-seed: asset file not found', expected: `assets/master-templates/${MASTER_FILE}` });
    return skip(`master asset missing: ${MASTER_FILE}`);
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
    logLine('warn', { message: 'agm-minute-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + its (new) template row ── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('board-minute service row not found');
  const templateId = await ensureTemplateRow(db, service.id, now);
  const serviceUpdated = await refreshServiceCard(db, now);

  /* 4 ── idempotency: the template already carries this exact
         master + binding contract + form revision? ───────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.agm_minute.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }

  if (currentFormRev === FORM_REVISION) {
    const active = (
      await db
        .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
        .bind(templateId)
        .first<{ version_no: number; body_template_json: string | null }>()
    ) ?? null;
    if (active?.body_template_json) {
      try {
        const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
        const bindingsUnchanged =
          JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(PARSED_BINDINGS);
        if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256 && bindingsUnchanged) {
          /* still self-heal the bucket copy + card copy before skipping */
          await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);
          return {
            published: false,
            serviceUpdated,
            templates: [{ code: TEMPLATE_CODE, version: active.version_no, sha256: sha256.slice(0, 12) }],
            reason: 'already published'
          };
        }
      } catch { /* fall through to republish */ }
    }
  }

  /* 5 ── publish: archive old versions, insert the official master
         version, point the template at it ────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  /* reference PDF rendered from the very same file (fidelity
     proof); re-rendered whenever the master changed */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    try {
      const refBytes = await convertDocxToPdf(masterBytes);
      await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
      referenceKey = REFERENCE_KEY;
    } catch (error) {
      logLine('warn', { message: 'agm-minute-seed: reference PDF render failed', error: String(error) });
    }
  }

  const spec = buildAgmMinuteSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(templateId)
      .first<{ next: number }>()
  )!.next;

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
        `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${TITLE_NE} on the existing Board Meeting Minute card: the original AGM Word pack (निवेदन + एकल शेयरधनीको निर्णय माइन्युट), all 18 {{placeholders}} + the balance-sheet date phrase replaced run-aware on the original layout; five-option minute-type picker (AGM active, four formats await their own masters), attendance table rebuilt per attendee from the vault roster, auditor fee + editable amount-in-words, four explicit agenda confirmations gate generation`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
            SET current_version_no = ?, is_active = 1, doc_type = 'minutes', updated_at = ?,
                title_json = ?, description_json = ?
          WHERE id = ?`
      )
      .bind(
        nextVersionNo,
        now,
        JSON.stringify({ en: TITLE_EN, ne: TITLE_NE }),
        JSON.stringify({
          en: `Official ${TITLE_NE} rendered from the original AGM Word template — every value fills the original layout.`,
          ne: `मूल AGM वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — सबै विवरण मूल ढाँचामै भरिन्छ।`
        }),
        templateId
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.agm_minute.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'agm-minute-seed: published',
    template: TEMPLATE_CODE,
    service: SERVICE_SLUG,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    serviceUpdated,
    templates: [{ code: TEMPLATE_CODE, version: nextVersionNo, sha256: sha256.slice(0, 12) }]
  };
}
