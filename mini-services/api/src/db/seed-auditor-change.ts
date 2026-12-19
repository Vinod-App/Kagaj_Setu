/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — लेखापरीक्षक परिवर्तन एवं नियुक्ति (Auditor Change &
   Appointment) master seed.

   Publishes the ORIGINAL "Auditor_Change_And_Appointment_Dynamic_
   Template.docx" on the EXISTING Board Meeting Minute service card
   (slug board-minute — shown in Public Portal → All Services and
   Visitor Dashboard → Generate Document; title, icon and price
   untouched, refreshed copy only), as template `auditor-change`
   linked to the अडिटर परिवर्तनको माइन्युट choice of the wizard's
   five-option minute-type picker:

     १. वार्षिक साधारण सभा (AGM)        → agm-minute     (agm seed)
     २. दफा ५१ (Section 51)             → dafa51-logat   (dafa51 seed)
     ३. दफा ९२ (Section 92)             → dafa92         (dafa92 seed)
     ४. अडिटर परिवर्तनको माइन्युट       → auditor-change (THIS seed)
     ५. सामान्य साधारण सभा (General)     → template not yet provided

   The master carries the full THREE-document official pack in
   Unicode Kalimati — (A) विशेष साधारण सभा / एकल शेयरधनीको निर्णय
   (माइन्युट) — लेखापरीक्षक परिवर्तन एवं नियुक्ति सम्बन्धी (कम्पनी ऐन,
   २०६३ को दफा १११, ११२ तथा ११३ बमोजिम): centered headings, opening
   statement, the उपस्थिति attendance table, the three proposals
   (प्रस्तावहरु), the three unanimous resolutions (निर्णयहरु १–३),
   closing statement and the certification + stamp block; (B) the
   दफा १११(३) OCR intimation letter to श्री रजिष्ट्रारज्यू (पत्र
   संख्या / चलानी नं. / मिति strip, विषय, body, three-item संलग्न
   list, applicant signature block); and (C) the auditor appointment
   letter to the incoming firm (विषय, दफा १११ appointment + fee,
   भवदीय signature block). Every {{placeholder}} is replaced
   run-aware on the ORIGINAL Word layout (Kalimati, margins,
   alignment, tables, page breaks, signature and stamp spaces
   preserved byte-for-byte).

   Token contract — auditor-change (28 unique tokens; 22 bound
   singles + the attendance tableRows binding; the three
   {{shareholder_2_*}} tokens of the second sample row are consumed
   by the table rebuild — the roster decides how many rows print):
     {{company_name}}         ×10 → company_name        (occurrences all)
     {{registered_address}}   ×4  → registered_address  (occurrences all)
     {{reg_number}}           ×4  → registration_no     (occurrences all)
     {{pan_number}}           ×3  → pan_vat_number      (occurrences all)
     {{meeting_date}}         ×3  → meeting_date — rendered
                                    "… साल … महिना …" (गते follows
                                    in the minute opening; the two
                                    letter bodies read "मिति … मा
                                    सम्पन्न")
     {{letter_date}}          ×2  → letter_date — bsDateDanda
                                    "२०८२।०६।१५" on both letter strips
     {{resignation_date}}     ×1  → resignation_date — bsDateDanda
                                    (निर्णय १'s राजीनामा / कार्यकाल
                                    समाप्ति effective date)
     {{audit_fiscal_year}}    ×9  → audit_fiscal_year   (occurrences all)
     {{dispatch_no}}          ×1  → dispatch_no         (चलानी नं.ः OCR
                                    intimation letter)
     {{dispatch_no_appt}}     ×1  → dispatch_no_appt    (चलानी नं.ः
                                    appointment letter)
     {{chairperson_name}}     ×5  → chairperson_name    (occurrences all —
                                    derived from the FIRST attendance
                                    row)
     {{chairperson_role}}     ×5  → chairperson_role    (occurrences all —
                                    derived from the FIRST attendance
                                    row's post)
     {{contact_no}}           ×1  → contact_no          (निवेदक सम्पर्क नं.)
     {{old_auditor_firm}}     ×3  → old_auditor_firm    (occurrences all)
     {{old_auditor_name}}     ×2  → old_auditor_name    (occurrences all)
     {{old_auditor_ican}}     ×3  → old_auditor_ican    (occurrences all)
     {{new_auditor_firm}}     ×5  → new_auditor_firm    (occurrences all)
     {{new_auditor_name}}     ×4  → new_auditor_name    (occurrences all)
     {{new_auditor_ican}}     ×4  → new_auditor_ican    (occurrences all)
     {{new_auditor_pan}}      ×4  → new_auditor_pan     (occurrences all)
     {{new_auditor_address}}  ×2  → new_auditor_address (occurrences all)
     {{audit_fee}}            ×2  → audit_fee — Nepali digits,
                                    10,00,000 grouping (रू. ३०,०००।–)
     tableRows attendance → उपस्थिति roster — one table row per
                             shareholder/director (सि.नं. {i} in Nepali
                             digits, name, पद / हैसियत, शेयर संख्या /
                             कित्ता; दस्तखत stays the blank signing
                             column)

   Attendance: the master's उपस्थिति table (सि.नं. / शेयरधनी–
   संचालकको नाम / पद–हैसियत / शेयर संख्या–कित्ता / दस्तखत) is rebuilt
   via the tableRows engine mode — one row per attendee, cloned from
   the sample row's formatting; the vault's shareholders auto-arrange
   onto the roster (name / post from their director positions) and
   every value stays editable. The FIRST row is the chair whose name
   and post print in the opening statement, निर्णय ३, both letters
   and the signature blocks.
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
const TEMPLATE_CODE = 'auditor-change';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.auditor_change.form_rev') — bumped whenever the form is
   rearranged so the seed republishes fresh approved versions. */
const FORM_REVISION = 1;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MASTER_FILE = 'auditor-change-v1.docx';
const MASTER_KEY = 'templates/master/auditor-change/v1/master.docx';
const REFERENCE_KEY = 'templates/master/auditor-change/v1/reference.pdf';
const TITLE_EN = 'लेखापरीक्षक परिवर्तन एवं नियुक्ति सम्बन्धी माइन्युट, जानकारी पत्र तथा नियुक्ति पत्र (Auditor Change & Appointment Pack)';
const TITLE_NE = 'लेखापरीक्षक परिवर्तन एवं नियुक्ति सम्बन्धी निर्णय (माइन्युट), जानकारी पत्र तथा नियुक्ति पत्र';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface AuditorChangeSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the
   auditor-change master; every token is required so none can
   survive unresolved into the final document)
   ═══════════════════════════════════════════════════════════════ */
const PARSED_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse([

  /* ── attendance table (tableRows) — runs FIRST, rebuilding the
     उपस्थिति table's data rows from the attendance roster (and
     consuming the {{shareholder_1_*}} / {{shareholder_2_*}} sample
     tokens) before the name-based single bindings apply ── */
  {
    token: 'ATTENDANCE_TABLE',
    find: '{{shareholder_1_name}}',
    fromField: 'attendance',
    repeatMode: 'tableRows',
    tableHeaderFind: 'शेयरधनी / संचालकको नाम',
    sampleRowFind: '{{shareholder_1_name}}',
    cellTemplates: [
      /* सि.नं. — 1-based Nepali row number */
      { find: '१', template: '{i}', cell: 0 },
      /* शेयरधनी / संचालकको नाम */
      { find: '{{shareholder_1_name}}', template: '{name}', cell: 1 },
      /* पद / हैसियत */
      { find: '{{shareholder_1_role}}', template: '{post}', cell: 2 },
      /* शेयर संख्या / कित्ता */
      { find: '{{shareholder_1_shares}}', template: '{shares}', cell: 3 }
    ]
  },

  /* ── company identity (all three document headers, the minute
     opening, निर्णय १, both letter bodies, signature blocks) ── */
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
    occurrences: 'all'
  },

  /* ── dates ── */
  {
    token: 'MEETING_DATE',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'all'
  },
  {
    token: 'LETTER_DATE',
    find: '{{letter_date}}',
    fromField: 'letter_date',
    valueTransform: 'bsDateDanda',
    occurrences: 'all'
  },
  {
    token: 'RESIGNATION_DATE',
    find: '{{resignation_date}}',
    fromField: 'resignation_date',
    valueTransform: 'bsDateDanda',
    occurrences: 'first'
  },

  /* ── fiscal year + dispatch numbers (letter strips, विषय,
     proposals, decisions, letter bodies) ── */
  {
    token: 'AUDIT_FISCAL_YEAR',
    find: '{{audit_fiscal_year}}',
    fromField: 'audit_fiscal_year',
    occurrences: 'all'
  },
  {
    token: 'DISPATCH_NO',
    find: '{{dispatch_no}}',
    fromField: 'dispatch_no',
    occurrences: 'first'
  },
  {
    token: 'DISPATCH_NO_APPT',
    find: '{{dispatch_no_appt}}',
    fromField: 'dispatch_no_appt',
    occurrences: 'first'
  },

  /* ── chair / signatory — prints in the minute opening, निर्णय ३,
     the OCR intimation letter and all three signature blocks (the
     attendance row prints via the table) ── */
  {
    token: 'CHAIRPERSON_NAME',
    find: '{{chairperson_name}}',
    fromField: 'chairperson_name',
    occurrences: 'all'
  },
  {
    token: 'CHAIRPERSON_ROLE',
    find: '{{chairperson_role}}',
    fromField: 'chairperson_role',
    occurrences: 'all'
  },
  {
    token: 'CONTACT_NO',
    find: '{{contact_no}}',
    fromField: 'contact_no',
    occurrences: 'first'
  },

  /* ── outgoing (old) auditor — प्रस्ताव १, निर्णय १ and the OCR
     intimation body ── */
  {
    token: 'OLD_AUDITOR_FIRM',
    find: '{{old_auditor_firm}}',
    fromField: 'old_auditor_firm',
    occurrences: 'all'
  },
  {
    token: 'OLD_AUDITOR_NAME',
    find: '{{old_auditor_name}}',
    fromField: 'old_auditor_name',
    occurrences: 'all'
  },
  {
    token: 'OLD_AUDITOR_ICAN',
    find: '{{old_auditor_ican}}',
    fromField: 'old_auditor_ican',
    occurrences: 'all'
  },

  /* ── incoming (new) auditor — प्रस्ताव २, निर्णय २, the OCR
     intimation body, the appointment letter's recipient block, विषय
     and body ── */
  {
    token: 'NEW_AUDITOR_FIRM',
    find: '{{new_auditor_firm}}',
    fromField: 'new_auditor_firm',
    occurrences: 'all'
  },
  {
    token: 'NEW_AUDITOR_NAME',
    find: '{{new_auditor_name}}',
    fromField: 'new_auditor_name',
    occurrences: 'all'
  },
  {
    token: 'NEW_AUDITOR_ICAN',
    find: '{{new_auditor_ican}}',
    fromField: 'new_auditor_ican',
    occurrences: 'all'
  },
  {
    token: 'NEW_AUDITOR_PAN',
    find: '{{new_auditor_pan}}',
    fromField: 'new_auditor_pan',
    occurrences: 'all'
  },
  {
    token: 'NEW_AUDITOR_ADDRESS',
    find: '{{new_auditor_address}}',
    fromField: 'new_auditor_address',
    occurrences: 'all'
  },
  {
    token: 'AUDIT_FEE',
    find: '{{audit_fee}}',
    fromField: 'audit_fee',
    valueTransform: 'nepaliGroup',
    occurrences: 'all'
  }
]);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched; FOUR formats now carry their
   own official masters, one awaits)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'Choose the meeting type — वार्षिक साधारण सभा (AGM) renders the original निवेदन + माइन्युट pack, दफा ५१ (Section 51) the official clause-(क)–(ञ) share-capital statement, दफा ९२ (Section 92) the director-disclosure जानकारी, and अडिटर परिवर्तन (Auditor Change) the विशेष साधारण सभा / एकल शेयरधनीको निर्णय pack — minute with attendance table, proposals and दफा १११/११२/११३ resolutions plus the दफा १११(३) OCR intimation letter and the auditor appointment letter — all in Unicode Kalimati. The general-meeting format activates when its official master arrives.',
    'बैठकको प्रकार छान्नुहोस् — वार्षिक साधारण सभा (AGM) मूल निवेदन + माइन्युट प्याकबाटै बन्छ, दफा ५१ (Section 51) ले (क)–(ञ) दफासहितको शेयर–पूँजी लगत, दफा ९२ (Section 92) ले (क)–(घ) दफासहितको सञ्चालक जानकारी र अडिटर परिवर्तनले विशेष साधारण सभा / एकल शेयरधनीको निर्णय प्याक — उपस्थिति तालिका, प्रस्ताव र दफा १११/११२/११३ का निर्णयसहितको माइन्युट, दफा १११(३) जानकारी पत्र र लेखापरीक्षक नियुक्ति पत्र — तयार गर्छ — सबै युनिकोड कलिमतीमा। सामान्य साधारण सभाको ढाँचा आउँदैमा सक्रिय हुनेछ।'
  ),
  purpose: bi(
    'The official auditor-change filing pack for the Office of the Company Registrar under the Companies Act 2063 — the विशेष साधारण सभा / एकल शेयरधनीको निर्णय (माइन्युट) recording the outgoing auditor\'s resignation/term-end acceptance and the incoming auditor\'s appointment with remuneration (दफा १११, ११२ and ११३), the दफा १११(३) intimation letter to be filed within 15 days (CAMIS), and the auditor appointment letter — on the exact statutory wording of the source document.',
    'कम्पनी ऐन, २०६३ बमोजिम कम्पनी रजिष्ट्रारको कार्यालयमा पेश गरिने आधिकारिक लेखापरीक्षक परिवर्तन प्याक — साविक लेखापरीक्षकको राजीनामा/कार्यकाल समाप्ति स्वीकृति र नयाँ लेखापरीक्षक नियुक्ति तथा पारिश्रमिक (दफा १११, ११२ र ११३) अभिलेख गर्ने विशेष साधारण सभा / एकल शेयरधनीको निर्णय (माइन्युट), १५ दिनभित्र पेश गर्नुपर्ने दफा १११(३) को जानकारी पत्र (CAMIS) र लेखापरीक्षक नियुक्ति पत्र — मूल कागजातकै कानुनी भाषामा।'
  ),
  requirements: [
    bi('Meeting type — five options; AGM, दफा ५१ (Section 51), दफा ९२ (Section 92) and अडिटर परिवर्तन (Auditor Change) are active today', 'बैठकको प्रकार — पाँच विकल्प; अहिले AGM, दफा ५१ (Section 51), दफा ९२ (Section 92) र अडिटर परिवर्तन सक्रिय'),
    bi('Company details — name, registration no., PAN, registered address, contact (auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं., पान, रजिष्टर्ड ठेगाना, सम्पर्क (भल्टबाट स्वतः)'),
    bi('Letter date and the two dispatch numbers (चलानी नं.) — one for the OCR intimation, one for the appointment letter', 'पत्र मिति र दुई चलानी नं. — एक जानकारी पत्रका लागि, एक नियुक्ति पत्रका लागि'),
    bi('Meeting date, audit fiscal year and the outgoing auditor\'s resignation / term-end date (BS)', 'बैठक मिति, लेखापरीक्षण आ.व. र साविक लेखापरीक्षकको राजीनामा / कार्यकाल समाप्ति मिति (वि.सं.)'),
    bi('उपस्थिति — shareholder/director name, post and share count (first row = chair, vault auto-fill, दस्तखत stays blank)', 'उपस्थिति — शेयरधनी / संचालकको नाम, पद र शेयर संख्या (पहिलो पंक्ति = अध्यक्ष, भल्टबाट स्वतः, दस्तखत खाली)'),
    bi('Outgoing auditor — firm, proprietor/partner, ICAN membership no.; incoming auditor — firm, proprietor/partner, ICAN, PAN, address and the audit fee', 'साविक लेखापरीक्षक — फर्म, प्रोप्राइटर/पार्टनर, ICAN नं.; नयाँ लेखापरीक्षक — फर्म, प्रोप्राइटर/पार्टनर, ICAN, पान, ठेगाना र लेखापरीक्षण शुल्क')
  ],
  steps: [
    bi('Choose अडिटर परिवर्तनको माइन्युट from the five meeting types and Continue', 'पाँच बैठक प्रकारमध्ये अडिटर परिवर्तनको माइन्युट छानेर अगाडि बढ्नुहोस्'),
    bi('Fill the company, meeting, attendance and both auditors\' details — vault auto-fill', 'कम्पनी, बैठक, उपस्थिति र दुवै लेखापरीक्षकका विवरण भर्नुहोस् — भल्टबाट स्वतः'),
    bi('Preview the माइन्युट, दफा १११(३) जानकारी पत्र and नियुक्ति पत्र on the original official layout', 'मूल आधिकारिक ढाँचामै माइन्युट, दफा १११(३) जानकारी पत्र र नियुक्ति पत्र हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign, stamp and submit at the Company Registrar (CAMIS) within 15 days', 'PDF/DOCX डाउनलोड गरी दस्तखत र छाप गरेर १५ दिनभित्र कम्पनी रजिष्ट्रार (CAMIS) मा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

function buildAuditorChangeSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'minutes',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Company & letter details', ne: 'कम्पनी र पत्र विवरण' }, step: 1 },
      { id: 'meeting', title: { en: 'Meeting & attendance', ne: 'सभा र उपस्थिति' }, step: 2 },
      { id: 'auditors', title: { en: 'Auditors & fee', ne: 'लेखापरीक्षक र शुल्क' }, step: 3 }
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
          en: 'Printed centered on all three document headers (inside the कम्पनी ऐन letterhead), in the minute opening, निर्णय १ and every signature block. Auto-filled from the selected company — edit if the record is out of date.',
          ne: 'तीनै कागजातको शीर्षक (कम्पनी ऐन लेटरहेडभित्र), माइन्युटको सुरु, निर्णय १ र हरेक हस्ताक्षर खण्डमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ — अभिलेख पुरानो भएमा सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'registration_no',
        label: { en: 'Registration number', ne: 'दर्ता नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '१२३४५६/७८/०८४', en: '१२३४५६/७८/०८४' },
        help: {
          en: 'Printed on the letterhead strip of all three documents (प्रा.लि. / दर्ता नं.) and inside the OCR intimation letter body. Auto-filled from the selected company.',
          ne: 'तीनै कागजातको लेटरहेड पट्टी (प्रा.लि. / दर्ता नं.) र जानकारी पत्रको अनुच्छेदभित्र छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'pan_vat_number',
        label: { en: 'PAN / VAT number', ne: 'पान / भ्याट नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'pan_vat_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed next to the registration number on every letterhead strip (पान नं.). Auto-filled from the selected company.',
          ne: 'हरेक लेटरहेड पट्टीमा दर्ता नं.को छेउमा (पान नं.) छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registered_address',
        label: { en: 'Registered address (as printed)', ne: 'रजिष्टर्ड ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका–११, ललितपुर', en: 'ललितपुर महानगरपालिका–११, ललितपुर' },
        help: {
          en: 'The registered office — printed on all three headers (रजिष्टर्ड कार्यालयः) and named as the meeting venue in the minute opening. Composed from your vault (street, municipality, वडा, district) and fully editable.',
          ne: 'रजिष्टर्ड कार्यालय — तीनै शीर्षकमा (रजिष्टर्ड कार्यालयः) र माइन्युटको सुरुमा बैठक बसेको स्थानका रूपमा छापिन्छ। भल्ट (टोल, नगरपालिका, वडा, जिल्ला) बाट बन्छ र सम्पादन गर्न मिल्छ।'
        }
      },
      {
        key: 'contact_no',
        label: { en: 'Contact number', ne: 'सम्पर्क नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '९८४१२३४५६७', en: '९८४१२३४५६७' },
        help: {
          en: 'Printed in the OCR intimation letter\'s signature block (सम्पर्क नं.ः). The first director\'s phone from your vault fills this — edit as needed.',
          ne: 'जानकारी पत्रको हस्ताक्षर खण्डमा (सम्पर्क नं.ः) छापिन्छ। भल्टको पहिलो संचालकको फोन भरिन्छ — आवश्यकताअनुसार सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'letter_date',
        label: { en: 'Letter date (BS)', ne: 'पत्र मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'company', step: 1,
        help: {
          en: 'Printed as मितिः on the letter strip of BOTH letters — the दफा १११(३) intimation and the appointment letter (usually the same day; keep separate files only if the offices differ).',
          ne: 'दुवै पत्रको पट्टीमा मितिः रूपमा छापिन्छ — दफा १११(३) जानकारी पत्र र नियुक्ति पत्र (सामान्यतया एउटै दिन; कार्यालय फरक भएमा मात्र छुट्टै राख्नुहोस्)।'
        }
      },
      {
        key: 'dispatch_no',
        label: { en: 'Dispatch number — OCR intimation (चलानी नं.)', ne: 'चलानी नं. — जानकारी पत्र' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '३०५', en: '३०५' },
        help: {
          en: 'Printed as चलानी नं.ः on the दफा १११(३) intimation letter to the Company Registrar.',
          ne: 'कम्पनी रजिष्ट्रारको कार्यालयमा पेश गरिने दफा १११(३) जानकारी पत्रमा चलानी नं.ः रूपमा छापिन्छ।'
        }
      },
      {
        key: 'dispatch_no_appt',
        label: { en: 'Dispatch number — appointment letter (चलानी नं.)', ne: 'चलानी नं. — नियुक्ति पत्र' },
        type: 'text', required: true, section: 'company', step: 1,
        placeholder: { ne: '३०६', en: '३०६' },
        help: {
          en: 'Printed as चलानी नं.ः on the auditor appointment letter\'s strip — usually one higher than the intimation letter\'s number.',
          ne: 'लेखापरीक्षक नियुक्ति पत्रको पट्टीमा चलानी नं.ः रूपमा छापिन्छ — सामान्यतया जानकारी पत्रको नं.भन्दा एक बढी।'
        }
      },

      /* ── Step 2 — meeting & attendance ── */
      {
        key: 'meeting_date',
        label: { en: 'Meeting date (BS)', ne: 'बैठक मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 2,
        help: {
          en: 'Printed in the minute opening (आज मिति … साल … महिना … गते का दिन) and in both letters\' bodies (मिति … मा सम्पन्न साधारण सभा / बैठकको निर्णयानुसार).',
          ne: 'माइन्युटको सुरु (आज मिति … साल … महिना … गते का दिन) र दुवै पत्रको अनुच्छेद (मिति … मा सम्पन्न साधारण सभा / बैठकको निर्णयानुसार) मा छापिन्छ।'
        }
      },
      {
        key: 'audit_fiscal_year',
        label: { en: 'Audit fiscal year (लेखापरीक्षण आ.व.)', ne: 'लेखापरीक्षण आर्थिक वर्ष' },
        type: 'text', required: true, section: 'meeting', step: 2,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८२/०८३', en: '२०८२/०८३' },
        help: {
          en: 'The fiscal year the incoming auditor audits — prints nine times: both letter strips (पत्र संख्याः), both विषय lines, the minute opening, प्रस्ताव १–२ and निर्णय २, plus both letter bodies.',
          ne: 'नयाँ लेखापरीक्षकले लेखापरीक्षण गर्ने आ.व. — नौ ठाउँमा छापिन्छ: दुवै पत्रको पट्टी (पत्र संख्याः), दुवै विषय लहर, माइन्युटको सुरु, प्रस्ताव १–२ र निर्णय २, दुवै पत्रको अनुच्छेद।'
        }
      },
      {
        key: 'resignation_date',
        label: { en: 'Resignation / term-end effective date (BS)', ne: 'राजीनामा / कार्यकाल समाप्ति मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 2,
        help: {
          en: 'Printed in निर्णय १ — the date from which the outgoing auditor\'s resignation / term end takes effect (… मिति … देखि लागू हुने गरी स्वीकृत).',
          ne: 'निर्णय १ मा छापिन्छ — साविक लेखापरीक्षकको राजीनामा / कार्यकाल समाप्ति लागू हुने मिति (… मिति … देखि लागू हुने गरी स्वीकृत)।'
        }
      },
      {
        key: 'attendance',
        label: { en: 'Attendance (shareholders / directors present)', ne: 'उपस्थिति (उपस्थित शेयरधनी / संचालक)' },
        type: 'repeating_table', required: true, section: 'meeting', step: 2, colSpan: 2,
        tableColumns: [
          { key: 'name', label: { en: 'Shareholder / director name', ne: 'शेयरधनी / संचालकको नाम' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Post / capacity', ne: 'पद / हैसियत' }, type: 'text', required: true },
          { key: 'shares', label: { en: 'Share count', ne: 'शेयर संख्या / कित्ता' }, type: 'text', required: true }
        ],
        help: {
          en: 'Printed on the minute\'s उपस्थिति table (सि.नं. / नाम / पद–हैसियत / शेयर संख्या / दस्तखत). Your vault\'s shareholders auto-arrange here — every value editable. The FIRST row is the chair (अध्यक्ष) whose name and post print in the opening statement, निर्णय ३, both letters and the signature blocks; सि.नं. auto-numbers in Nepali digits; दस्तखत stays blank for hand signing.',
          ne: 'माइन्युटको उपस्थिति तालिकामा (सि.नं. / नाम / पद–हैसियत / शेयर संख्या / दस्तखत) छापिन्छ। भल्टका शेयरधनी स्वतः मिलाइन्छन् — सबै मान सम्पादन गर्न मिल्छ। पहिलो पंक्ति = अध्यक्ष — उहाँको नाम र पद सुरुको अनुच्छेद, निर्णय ३, दुवै पत्र र हस्ताक्षर खण्डमा छापिन्छ; सि.नं. नेपाली अंकमा स्वतः क्रमांकित; दस्तखत हस्ताक्षरका लागि खाली रहन्छ।'
        }
      },
      {
        key: 'chairperson_name',
        label: { en: 'Chairperson name (auto from first row)', ne: 'अध्यक्षको नाम (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'meeting', step: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'attendance', column: 'name' },
        help: {
          en: 'The chair who presided over the meeting — auto-follows the FIRST attendance row above and prints in the minute opening, निर्णय ३, the OCR intimation letter and all three signature blocks.',
          ne: 'बैठकको अध्यक्षता गर्नुहुने व्यक्ति — माथिको पहिलो उपस्थिति पंक्तिबाट स्वतः आउँछ र माइन्युटको सुरु, निर्णय ३, जानकारी पत्र र तीनै हस्ताक्षर खण्डमा छापिन्छ।'
        }
      },
      {
        key: 'chairperson_role',
        label: { en: 'Chairperson post (auto from first row)', ne: 'अध्यक्षको पद (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'meeting', step: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'attendance', column: 'post' },
        help: {
          en: 'The chair\'s post — e.g. अध्यक्ष or संचालक अध्यक्ष — auto-follows the FIRST attendance row\'s post and prints in the minute opening (… को अध्यक्षतामा), निर्णय ३ (अख्तियारी) and every signature block (पदः).',
          ne: 'अध्यक्षको पद — जस्तै अध्यक्ष वा संचालक अध्यक्ष — पहिलो उपस्थिति पंक्तिको पदबाट स्वतः आउँछ र माइन्युटको सुरु (… को अध्यक्षतामा), निर्णय ३ (अख्तियारी) र हरेक हस्ताक्षर खण्ड (पदः) मा छापिन्छ।'
        }
      },

      /* ── Step 3 — auditors & fee ── */
      {
        key: 'old_auditor_firm',
        label: { en: 'Outgoing auditor — firm name', ne: 'साविक लेखापरीक्षक — फर्मको नाम' },
        type: 'text', required: true, section: 'auditors', step: 3, colSpan: 2,
        placeholder: { ne: 'एभरेष्ट अडिट तथा लेखापरीक्षण सेवा', en: 'एभरेष्ट अडिट तथा लेखापरीक्षण सेवा' },
        help: {
          en: 'The outgoing (old) auditor firm — prints in प्रस्ताव १, निर्णय १ and the OCR intimation letter body.',
          ne: 'साविक (अघिल्लो) लेखापरीक्षक फर्म — प्रस्ताव १, निर्णय १ र जानकारी पत्रको अनुच्छेदमा छापिन्छ।'
        }
      },
      {
        key: 'old_auditor_name',
        label: { en: 'Outgoing auditor — proprietor / partner', ne: 'साविक लेखापरीक्षक — प्रोप्राइटर / पार्टनर' },
        type: 'text', required: true, section: 'auditors', step: 3,
        placeholder: { ne: 'सीए रामबाबु शर्मा', en: 'सीए रामबाबु शर्मा' },
        help: {
          en: 'The outgoing firm\'s proprietor / partner — prints in प्रस्ताव १ and निर्णय १ next to the firm name.',
          ne: 'साविक फर्मका प्रोप्राइटर / पार्टनर — फर्मको नामको छेउमा प्रस्ताव १ र निर्णय १ मा छापिन्छ।'
        }
      },
      {
        key: 'old_auditor_ican',
        label: { en: 'Outgoing auditor — ICAN membership no.', ne: 'साविक लेखापरीक्षक — ICAN सदस्यता नं.' },
        type: 'text', required: true, section: 'auditors', step: 3,
        placeholder: { ne: '१२३४५', en: '१२३४५' },
        help: {
          en: 'The outgoing auditor\'s ICAN membership number — prints in प्रस्ताव १, निर्णय १ and the intimation letter body (सदस्यता नं.).',
          ne: 'साविक लेखापरीक्षकको ICAN सदस्यता नं. — प्रस्ताव १, निर्णय १ र जानकारी पत्रको अनुच्छेदमा (सदस्यता नं.) छापिन्छ।'
        }
      },
      {
        key: 'new_auditor_firm',
        label: { en: 'Incoming auditor — firm name', ne: 'नयाँ लेखापरीक्षक — फर्मको नाम' },
        type: 'text', required: true, section: 'auditors', step: 3, colSpan: 2,
        placeholder: { ne: 'हिमाल एकाउन्ट्स तथा अडिट प्रा.लि.', en: 'हिमाल एकाउन्ट्स तथा अडिट प्रा.लि.' },
        help: {
          en: 'The incoming (new) auditor firm — prints in प्रस्ताव २, निर्णय २, the intimation letter body and as the addressee of the appointment letter (श्री …).',
          ne: 'नयाँ लेखापरीक्षक फर्म — प्रस्ताव २, निर्णय २, जानकारी पत्रको अनुच्छेद र नियुक्ति पत्रको पाउने लहर (श्री …) मा छापिन्छ।'
        }
      },
      {
        key: 'new_auditor_name',
        label: { en: 'Incoming auditor — proprietor / partner', ne: 'नयाँ लेखापरीक्षक — प्रोप्राइटर / पार्टनर' },
        type: 'text', required: true, section: 'auditors', step: 3,
        placeholder: { ne: 'सीए कृष्णप्रसाद अधिकारी', en: 'सीए कृष्णप्रसाद अधिकारी' },
        help: {
          en: 'The incoming firm\'s proprietor / partner — prints in प्रस्ताव २, निर्णय २, the intimation body and the appointment letter\'s recipient block (प्रोप्राइटर / पार्टनरः श्री …).',
          ne: 'नयाँ फर्मका प्रोप्राइटर / पार्टनर — प्रस्ताव २, निर्णय २, जानकारी पत्र र नियुक्ति पत्रको पाउने लहर (प्रोप्राइटर / पार्टनरः श्री …) मा छापिन्छ।'
        }
      },
      {
        key: 'new_auditor_ican',
        label: { en: 'Incoming auditor — ICAN membership no.', ne: 'नयाँ लेखापरीक्षक — ICAN सदस्यता नं.' },
        type: 'text', required: true, section: 'auditors', step: 3,
        placeholder: { ne: '६७८९०', en: '६७८९०' },
        help: {
          en: 'The incoming auditor\'s ICAN membership number — prints in प्रस्ताव २, निर्णय २, the intimation body and the appointment letter body.',
          ne: 'नयाँ लेखापरीक्षकको ICAN सदस्यता नं. — प्रस्ताव २, निर्णय २, जानकारी पत्र र नियुक्ति पत्रको अनुच्छेदमा छापिन्छ।'
        }
      },
      {
        key: 'new_auditor_pan',
        label: { en: 'Incoming auditor — PAN no.', ne: 'नयाँ लेखापरीक्षक — पान नं.' },
        type: 'text', required: true, section: 'auditors', step: 3,
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'The incoming firm\'s PAN number — prints in प्रस्ताव २, निर्णय २, the intimation body and the appointment letter body (पान नं.).',
          ne: 'नयाँ फर्मको पान नं. — प्रस्ताव २, निर्णय २, जानकारी पत्र र नियुक्ति पत्रको अनुच्छेदमा (पान नं.) छापिन्छ।'
        }
      },
      {
        key: 'new_auditor_address',
        label: { en: 'Incoming auditor — address', ne: 'नयाँ लेखापरीक्षक — ठेगाना' },
        type: 'text', required: true, section: 'auditors', step: 3, colSpan: 2,
        placeholder: { ne: 'काठमाडौं महानगरपालिका–१०, न्यूरोड, काठमाडौं', en: 'काठमाडौं महानगरपालिका–१०, न्यूरोड, काठमाडौं' },
        help: {
          en: 'The incoming firm\'s address — prints in निर्णय २ (ठेगानाः …) and the appointment letter\'s recipient block (ठेगानाः …).',
          ne: 'नयाँ फर्मको ठेगाना — निर्णय २ (ठेगानाः …) र नियुक्ति पत्रको पाउने लहर (ठेगानाः …) मा छापिन्छ।'
        }
      },
      {
        key: 'audit_fee',
        label: { en: 'Audit fee (रू)', ne: 'लेखापरीक्षण पारिश्रमिक (रू)' },
        type: 'currency', required: true, section: 'auditors', step: 3, colSpan: 2,
        placeholder: { ne: '३०,०००', en: '३०,०००' },
        help: {
          en: 'The incoming auditor\'s remuneration fixed by निर्णय २ — prints as रू. …।– (निर्णय २) and रू. …।– पारिश्रमिक (appointment letter) in Nepali digits with 10,00,000 grouping. Type digits only (30000 or ३००००).',
          ne: 'निर्णय २ ले तोकेको नयाँ लेखापरीक्षकको पारिश्रमिक — रू. …।– (निर्णय २) र रू. …।– पारिश्रमिक (नियुक्ति पत्र) रूपमा नेपाली अंकमा (१०,००,००० समूह) छापिन्छ। अंक मात्र लेख्नुहोस् (30000 वा ३००००)।'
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
        { en: 'Auditor Change & Appointment Pack', ne: 'लेखापरीक्षक परिवर्तन एवं नियुक्ति — माइन्युट तथा पत्रहरु' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/AUD/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'AUD' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original auditor-change Word pack (माइन्युट + दफा १११(३) जानकारी पत्र + नियुक्ति पत्र) with the original Nepali legal wording, attendance table, proposals, resolutions, signature and stamp spaces. eKagajSetu adds no legal provisions beyond the source; every value prints exactly as entered.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल लेखापरीक्षक परिवर्तन वर्ड प्याकबाटै तयार हुन्छ (माइन्युट + दफा १११(३) जानकारी पत्र + नियुक्ति पत्र) — मूल नेपाली कानूनी भाषा, उपस्थिति तालिका, प्रस्ताव, निर्णय, हस्ताक्षर र छापको ठाउँसहित। कागजसेतुले मूलभन्दा बाहिर कुनै कानूनी व्यवस्था थप्दैन; हरेक विवरण भरिएकै रूपमा छापिन्छ।'
    },
    legalNote: {
      en: 'The source document cites Companies Act 2063 दफा १११, ११२ and ११३ (auditor change, appointment and the दफा १११(३) 15-day intimation to the Company Registrar) — reproduced exactly as the source states them, never extended. The minute records the विशेष साधारण सभा / एकल शेयरधनी (special general meeting / single shareholder) decision format of the source. Auditor details, dates and amounts print only from the values you enter.',
      ne: 'मूल कागजातले कम्पनी ऐन २०६३ का दफा १११, ११२ र ११३ (लेखापरीक्षक परिवर्तन, नियुक्ति र दफा १११(३) बमोजिम १५ दिनभित्र कम्पनी रजिष्ट्रारसमक्ष जानकारी) उल्लेख गरेको छ — जस्ताको तस्तै प्रतिलिपि, कहिल्यै विस्तार नगरिने। माइन्युट मूलकै विशेष साधारण सभा / एकल शेयरधनीको निर्णय ढाँचाको हो। लेखापरीक्षक विवरण, मिति र रकम तपाईंले भरेकै मानबाट मात्र छापिन्छ।'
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

function readAuditorChangeAsset(): Uint8Array | null {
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
        en: `Official ${TITLE_NE} rendered from the original auditor-change Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल लेखापरीक्षक परिवर्तन वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — मूल ढाँचामै सबै विवरण भरिन्छ।`
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═══════════════════════════════════════════════ RUN ═══ */
export async function runAuditorChangeSeed(db: D1Database, bucket: R2Bucket): Promise<AuditorChangeSeedReport> {
  const skip = (reason: string, serviceUpdated = false): AuditorChangeSeedReport => ({
    published: false,
    serviceUpdated,
    templates: [{ code: TEMPLATE_CODE }],
    reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readAuditorChangeAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'auditor-change-seed: asset file not found', expected: `assets/master-templates/${MASTER_FILE}` });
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
    logLine('warn', { message: 'auditor-change-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + its (new) template row ── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('board-minute service row not found');
  const templateId = await ensureTemplateRow(db, service.id, now);
  const serviceUpdated = await refreshServiceCard(db, now);

  /* 4 ── idempotency: the template already carries this exact
         master + binding contract + form revision? ────────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.auditor_change.form_rev'")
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
      logLine('warn', { message: 'auditor-change-seed: reference PDF render failed', error: String(error) });
    }
  }

  const spec = buildAuditorChangeSpec(sha256, referenceKey);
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
        `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${TITLE_NE} on the existing Board Meeting Minute card's अडिटर परिवर्तन choice: the original three-document auditor-change Word pack (विशेष साधारण सभा / एकल शेयरधनीको निर्णय माइन्युट with उपस्थिति table, प्रस्ताव and दफा १११/११२/११३ निर्णय; दफा १११(३) OCR intimation letter; auditor appointment letter), all 22 single {{placeholders}} + the attendance tableRows binding replaced run-aware on the original layout (सि.नं. {i} in Nepali digits, name / post / shares columns, दस्तखत signing blank); chairperson name + post auto-follow the first attendance row`,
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
          en: `Official ${TITLE_NE} rendered from the original auditor-change Word template — every value fills the original layout.`,
          ne: `मूल लेखापरीक्षक परिवर्तन वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — सबै विवरण मूल ढाँचामै भरिन्छ।`
        }),
        templateId
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.auditor_change.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'auditor-change-seed: published',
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
