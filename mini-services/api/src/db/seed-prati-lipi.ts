/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — प्रमाणित प्रतिलिपि (Certified Copy) master seed.

   Publishes the ORIGINAL "Certified_Copy_Request_Dynamic_Template.docx"
   (the official certified-copy request pack of an एकल शेयरधनी private
   limited company) on the EXISTING Certified Copy service card:

     • Service  : "Certified Copy (प्रतिलिपि)" (slug prati-lipi —
                  the card already shown in Public Portal → All
                  Services and the Visitor Dashboard; title, icon and
                  free pricing untouched, refreshed copy only)
     • Template : prati-lipi — a NEW template row linked to the
                  service (the card had no template before), published
                  as an approved v1 whose masterDocx config drives the
                  run-aware OOXML engine.

   The master contains TWO pages (one page per document; all legal
   text, tables, fonts, margins, signature/seal areas and the page
   break preserved byte-for-byte — the only structural edit: the
   क) ख) ग) घ) items of निर्णय नं. १ were split from one paragraph
   with <w:br/>s into four separate paragraphs so the listBlock
   engine can repeat them per selected document):
     1.   निवेदन (application to the Registrar for certified copies —
          Companies Act 2063 दफा १७४) with the requested-document
          details table and the attachments list
     2.   एकल शेयरधनी / संचालकको निर्णय (माइन्युट) — प्रस्ताव १/२,
          निर्णय १/२, उपस्थिति तालिका

   DYNAMIC DOCUMENT TYPES — the visitor picks which certified copy
   they need (शेयर लगत / दर्ता प्रमाणपत्र / प्रबन्धपत्र / नियमावली,
   one or several). The selection (a repeating roster of document
   types) drives EVERY print site through generic engine ops:
     • subject          — joinRows(map) short names + template suffix
     • details table    — tableRows (one row per selected document)
     • निर्णय १ क) ख) ग) — listBlock fed by joinRows(suffix, \n)
   Unselected document types never appear on the letter, minute or
   table. The purpose dropdown (bank / office / records / other)
   maps through the switch op into the decision sentence.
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
const SERVICE_SLUG = 'prati-lipi';
const TEMPLATE_CODE = 'prati-lipi';
const MASTER_VERSION = '1.0';
/* Form-layout revision of the wizard spec (marker-guarded under
   'seed.prati_lipi.form_rev'; bumped to force republication). */
const FORM_REVISION = 1;
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/* ── the four certified-copy document types ───────────────────
   VALUE = the exact description text of the master's details
   table (prints in "कागजातको विवरण" and the निर्णय १ items);
   SHORT = the subject-line name (joinRows map). The wizard's
   document-type choice screen and the roster dropdown read the
   same values. */
export const CERTIFIED_DOC_TYPES = [
  {
    id: 'share_register',
    value: 'अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि',
    short: 'शेयर लगत',
    icon: 'book',
    title: { ne: 'शेयर लगत', en: 'Share Register' },
    sub: { ne: 'अद्यावधिक शेयर लगत', en: 'Updated share register' },
    desc: { ne: 'कम्पनीको अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि।', en: 'Certified copy of the company\'s updated share register.' }
  },
  {
    id: 'reg_certificate',
    value: 'कम्पनी दर्ता प्रमाणपत्रको प्रमाणित प्रतिलिपि',
    short: 'कम्पनी दर्ता प्रमाणपत्र',
    icon: 'file-badge',
    title: { ne: 'कम्पनी दर्ता प्रमाणपत्र', en: 'Company Registration Certificate' },
    sub: { ne: 'दर्ता प्रमाणपत्र', en: 'Registration certificate' },
    desc: { ne: 'कम्पनीको दर्ता प्रमाणपत्रको प्रमाणित प्रतिलिपि।', en: 'Certified copy of the company\'s registration certificate.' }
  },
  {
    id: 'moa',
    value: 'कम्पनीको प्रबन्धपत्र (MOA) को प्रमाणित प्रतिलिपि',
    short: 'प्रबन्धपत्र',
    icon: 'scroll',
    title: { ne: 'प्रबन्धपत्र', en: 'Memorandum of Association (MOA)' },
    sub: { ne: 'प्रबन्धपत्र (MOA)', en: 'MOA' },
    desc: { ne: 'कम्पनीको प्रबन्धपत्रको प्रमाणित प्रतिलिपि।', en: 'Certified copy of the company\'s Memorandum of Association.' }
  },
  {
    id: 'aoa',
    value: 'कम्पनीको नियमावली (AOA) को प्रमाणित प्रतिलिपि',
    short: 'नियमावली',
    icon: 'notebook',
    title: { ne: 'नियमावली', en: 'Articles of Association (AOA)' },
    sub: { ne: 'नियमावली (AOA)', en: 'AOA' },
    desc: { ne: 'कम्पनीको नियमावलीको प्रमाणित प्रतिलिपि।', en: 'Certified copy of the company\'s Articles of Association.' }
  }
] as const;

const DOC_VALUE_TO_SHORT: Record<string, string> = Object.fromEntries(
  CERTIFIED_DOC_TYPES.map((d) => [d.value, d.short])
);

/* ── purpose options (the master's {{purpose}} print sites) ─── */
const PURPOSE_BANK = 'बैंक तथा वित्तीय संस्थामा पेश गर्न';
const PURPOSE_OFFICE = 'कार्यालय प्रयोजनका लागि';
const PURPOSE_RECORDS = 'आन्तरिक अभिलेख व्यवस्थापनका लागि';
const PURPOSE_OTHER = 'अन्य प्रयोजन';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface PratiLipiSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  templateCreated: boolean;
  template: string;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens + spans of
   the dynamic master; every token is required so none can survive
   unresolved into the final document)
   ═══════════════════════════════════════════════════════════════ */
const MASTER_BINDINGS: MasterBindingInput[] = [
  /* ── उपस्थिति table (page 2): ONE ROW PER ATTENDING SHAREHOLDER /
         DIRECTOR — the sample row (श्री {{director_name}} …) is
         cloned per roster entry with the Nepali serial {i}., the
         person's name, address and post; a row with no post prints
         a blank पद cell (emptyTemplate) ── */
  {
    token: 'ATTENDEES',
    find: 'श्री {{director_name}}',
    fromField: 'shareholders',
    repeatMode: 'tableRows',
    tableHeaderFind: 'संचालक/शेयरधनीको नाम, थर',
    sampleRowFind: 'श्री {{director_name}}',
    cellTemplates: [
      { find: '१.', template: '{i}.', cell: 0 },
      { find: 'श्री {{director_name}}', template: 'श्री {full_name}', cell: 1 },
      { find: '{{director_address}}', template: '{address}', cell: 2 },
      { find: 'एकल शेयरधनी / अध्यक्ष', template: '{post}', cell: 3, optional: true, emptyTemplate: '' }
    ]
  },

  /* ── requested-documents table (page 1): ONE ROW PER SELECTED
         DOCUMENT TYPE — the first sample row is cloned per roster
         entry with the serial {i}. and the document description
         ({document_type}); the "१ प्रति" cell keeps the master's own
         text and the कैफियत cell keeps its {{purpose}} token, which
         the plain PURPOSE binding (occurrences: all) later replaces
         in every cloned row ── */
  {
    token: 'REQUESTED_DOCS',
    find: 'अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि',
    fromField: 'requested_documents',
    repeatMode: 'tableRows',
    tableHeaderFind: 'कागजातको विवरण',
    sampleRowFind: 'अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि',
    cellTemplates: [
      { find: '१.', template: '{i}.', cell: 0 },
      { find: 'अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि', template: '{document_type}', cell: 1 }
    ]
  },

  /* ── निर्णय नं. १'s क) ख) ग) घ) document list (page 2): the four
         sample item paragraphs repeat ONE PER SELECTED DOCUMENT
         (listBlock, fed by the derived decision_list string — one
         line per document, full description + " – १ प्रति") ── */
  {
    token: 'DECISION_ITEMS',
    find: 'क) अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि – १ प्रति',
    fromField: 'decision_list',
    repeatMode: 'listBlock',
    blockFind: [
      'क) अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि – १ प्रति',
      'ख) कम्पनी दर्ता प्रमाणपत्रको प्रमाणित प्रतिलिपि – १ प्रति',
      'ग) कम्पनीको प्रबन्धपत्र (MOA) को प्रमाणित प्रतिलिपि – १ प्रति',
      'घ) कम्पनीको नियमावली (AOA) को प्रमाणित प्रतिलिपि – १ प्रति'
    ]
  },

  /* ── SUBJECT (must run BEFORE the plain {{purpose}} / token
         bindings — the span below contains no plain token, but the
         DECISION1 span does): the master's all-four-documents
         subject is replaced by the composed subject of the
         SELECTED documents ("शेयर लगत, दर्ता प्रमाणपत्र तथा
         प्रबन्धपत्रको प्रमाणित प्रतिलिपि उपलब्ध गराई पाउँ ।") ── */
  {
    token: 'SUBJECT',
    find: 'कम्पनीको शेयर लगत, दर्ता प्रमाणपत्र, प्रबन्धपत्र तथा नियमावलीको प्रमाणित प्रतिलिपि उपलब्ध गराई पाउँ',
    fromField: 'subject_text',
    occurrences: 'first'
  },

  /* ── निर्णय नं. १'s purpose span (runs BEFORE the plain
         {{purpose}} binding so the token inside this span is
         consumed first): "कार्यालय प्रयोजन तथा {{purpose}} को
         सन्दर्भमा" → the natural context phrase of the selected
         purpose (switch-derived) ── */
  {
    token: 'DECISION1_PURPOSE',
    find: 'कार्यालय प्रयोजन तथा {{purpose}} को सन्दर्भमा',
    fromField: 'purpose_context',
    occurrences: 'first'
  },

  /* ── the remaining {{purpose}} tokens — the कैफियत/प्रयोजन cell
         of EVERY cloned details-table row (occurrences: all) ── */
  {
    token: 'PURPOSE',
    find: '{{purpose}}',
    fromField: 'purpose_text',
    occurrences: 'all'
  },

  /* ── company identity — letterheads (निवेदन + माइन्युट), the
         application body, the minute opening and both signature
         blocks ── */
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

  /* ── the shareholder decision date — the minute opening ("आज मिति
         {{meeting_date}} गते का दिन") and the application body
         ("मिति {{meeting_date}} गते बसेको") both carry their own
         गते, so the template stops at the day ── */
  {
    token: 'MEETING_DATE',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'all'
  },

  /* ── the chair (FIRST roster row) — the applicant signature, the
         minute opening, निर्णय २'s authorization and the certify
         block. The attendance row's own {{director_name}} token was
         already consumed by the ATTENDEES tableRows binding (it
         runs first), so this replaces the remaining occurrences ── */
  {
    token: 'DIRECTOR_NAME',
    find: '{{director_name}}',
    fromField: 'director_name',
    occurrences: 'all'
  },

  /* ── signature पद lines (×2 — निवेदक and प्रमाणित गर्ने): the
         chair's post from the roster's first row; an empty post
         keeps the format's own "एकल शेयरधनी / अध्यक्ष" ── */
  {
    token: 'CHAIR_POST',
    find: 'पदः एकल शेयरधनी / अध्यक्ष',
    fromField: 'director_post',
    template: 'पदः {director_post}',
    occurrences: 'all',
    optional: true
  },

  /* ── applicant contact number (निवेदक signature strip) ── */
  {
    token: 'CONTACT_NO',
    find: '{{contact_no}}',
    fromField: 'contact_no',
    occurrences: 'first'
  }
];
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (refreshed on the existing row; the
   title, icon, free pricing and category stay untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'The official two-document OCR pack rendered from the original certified-copy Word file — the application letter and the single shareholder / director decision (minute) auto-filled with your selected document types, purpose and company details.',
    'मूल वर्ड फाइलबाटै तयार हुने आधिकारिक दुई-कागजातको प्याक — छानिएका कागजातका प्रकार, प्रयोजन र कम्पनी विवरणसहित प्रमाणित प्रतिलिपि निवेदन र एकल शेयरधनी / संचालकको निर्णय (माइन्युट) स्वतः भरिन्छ।'
  ),
  purpose: bi(
    'Request certified copies of company records from the Office of the Company Registrar under Section 174 of the Companies Act 2063 — the application letter and shareholder decision prepared for filing (CAMIS).',
    'कम्पनी ऐन २०६३ को दफा १७४ बमोजिम कम्पनी रजिस्ट्रारको कार्यालयबाट कम्पनीका अभिलेखको प्रमाणित प्रतिलिपि माग्न — निवेदन र शेयरधनी निर्णय पेश गर्न तयार (क्यामिस)।'
  ),
  requirements: [
    bi('Company selection — name, registration no., PAN and address auto-fill from your vault', 'कम्पनी छनोट — नाम, दर्ता नं., पान र ठेगाना भल्टबाट स्वतः भरिन्छ'),
    bi('Which certified copy you need — share register, registration certificate, MOA or AOA (one or several)', 'कुन कागजातको प्रतिलिपि चाहिन्छ — शेयर लगत, दर्ता प्रमाणपत्र, प्रबन्धपत्र वा नियमावली (एक वा धेरै)'),
    bi('Purpose — bank, office, internal records or other', 'प्रयोजन — बैंक, कार्यालय, आन्तरिक अभिलेख वा अन्य'),
    bi('Shareholder decision (minute) date and application date (BS)', 'शेयरधनी निर्णय मिति र निवेदन मिति (वि.सं.)')
  ],
  steps: [
    bi('Pick the document type(s) — the letter, table and minute adapt automatically', 'कागजातको प्रकार छान्नुहोस् — निवेदन, तालिका र माइन्युट स्वतः अनुकूल हुन्छ'),
    bi('Select your company — details auto-fill from the vault', 'कम्पनी छान्नुहोस् — विवरण भल्टबाट स्वतः भरिन्छ'),
    bi('Preview the two-document pack on the original official layout', 'मूल आधिकारिक ढाँचामै दुई-कागजातको प्याक हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign, pay the copy fee and file at OCR (CAMIS)', 'PDF/DOCX डाउनलोड गरी हस्ताक्षर गरी दस्तुर बुझाई कार्यालयमा पेश गर्नुहोस्')
  ],
  attachments: [
    bi('Copy of the director / single shareholder decision (minute) — 1 copy', 'प्रतिलिपि माग गर्ने सम्बन्धी संचालक / एकल शेयरधनीको निर्णय (माइन्युट) को प्रतिलिपि – १ थान'),
    bi('Copy of the applicant director\'s Nepali citizenship certificate — 1 copy', 'निवेदक संचालकको नेपाली नागरिकताको प्रमाणपत्रको प्रतिलिपि – १ थान'),
    bi('Revenue voucher / receipt of the prescribed copy fee', 'नियमानुसार लाग्ने प्रतिलिपि दस्तुर बुझाएको राजस्व भौचर / रसिद')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE WIZARD SPEC (fields, sections, derivation chain)
   ═══════════════════════════════════════════════════════════════ */
function buildPratiLipiSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    code: TEMPLATE_CODE,
    version: 1,
    name: { en: 'Certified Copy Request (प्रमाणित प्रतिलिपि)', ne: 'प्रमाणित प्रतिलिपि निवेदन' },
    docType: 'application',
    fields: [
      /* ── Step 1 — company identity (vault prefill) ────────── */
      {
        key: 'company', label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'identity', step: 1, colSpan: 3
      },
      {
        key: 'company_name', label: { en: 'Company name (Nepali, as printed)', ne: 'कम्पनीको नाम (नेपालीमा, जस्तै छापिन्छ)' },
        type: 'text', required: true, section: 'identity', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'एभरेष्ट टेक्नोलोजी प्रा. लि.', en: 'एभरेष्ट टेक्नोलोजी प्रा. लि.' },
        help: {
          en: 'Printed on both letterheads, in the application body, the minute opening and every signature block. Auto-filled from the selected company.',
          ne: 'दुवै लेटरहेड, निवेदनको मुख्य अनुच्छेद, माइन्युटको सुरु र हरेक हस्ताक्षर खण्डमा छापिन्छ। छानिएको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registration_no', label: { en: 'Company registration no.', ne: 'कम्पनी दर्ता नं.' },
        type: 'text', required: true, section: 'identity', step: 1,
        autoFromCompany: 'registration_no',
        help: {
          en: 'Printed on the letterhead strip and inside the application body. Auto-filled from the selected company.',
          ne: 'लेटरहेड पट्टी र निवेदनको मुख्य अनुच्छेदमा छापिन्छ। छानिएको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'pan_no', label: { en: 'PAN number', ne: 'पान नं.' },
        type: 'text', required: true, section: 'identity', step: 1,
        autoFromCompany: 'pan_vat_no',
        help: {
          en: 'Printed next to the registration number on the letterhead strip. Auto-filled from the selected company.',
          ne: 'लेटरहेड पट्टीमा दर्ता नं.को छेउमा छापिन्छ। छानिएको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registered_address', label: { en: 'Registered office address (as printed)', ne: 'रजिष्टर्ड कार्यालयको ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'identity', step: 1, colSpan: 2,
        placeholder: { ne: 'का.म.न.पा.–१०, काठमाडौँ', en: 'का.म.न.पा.–१०, काठमाडौँ' },
        help: {
          en: 'Printed on both letterheads and as the meeting place of the shareholder decision. Auto-composed from the company profile.',
          ne: 'दुवै लेटरहेड र शेयरधनी निर्णयको बैठक स्थलमा छापिन्छ। कम्पनी प्रोफाइलबाट स्वतः बनाइन्छ।'
        }
      },
      {
        key: 'contact_no', label: { en: 'Contact number (सम्पर्क नं.)', ne: 'सम्पर्क नं.' },
        type: 'text', required: true, section: 'identity', step: 1,
        placeholder: { ne: '९८XXXXXXXX', en: '९८XXXXXXXX' },
        help: {
          en: 'Printed as सम्पर्क नं.ः in the applicant signature strip. Auto-filled from the first director\'s phone when available.',
          ne: 'निवेदक हस्ताक्षर पट्टीमा “सम्पर्क नं.ः” मा छापिन्छ। उपलब्ध भए पहिलो संचालकको फोनबाट स्वतः भरिन्छ।'
        }
      },

      /* ── Step 1 — shareholders / directors in attendance ────
         ONE ROW PER PERSON (name, post, address): every row prints
         in the उपस्थिति table of the minute; the FIRST row is the
         chair (applicant, minute opening, निर्णय २'s authorization
         and every signature print from it). ── */
      {
        key: 'shareholders', label: { en: 'Shareholders / directors in attendance', ne: 'उपस्थित शेयरधनी / संचालक' },
        type: 'repeating_table', required: true, section: 'people', step: 1, colSpan: 2,
        tableColumns: [
          { key: 'full_name', label: { en: 'Full name (Nepali)', ne: 'पूरा नाम (नेपालीमा)' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Post', ne: 'पद' }, type: 'text' },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text', required: true }
        ],
        help: {
          en: 'One row per attending shareholder / director — name, address and post print in the उपस्थिति table (a blank post prints an empty पद cell). The FIRST row is the chair: the applicant signature, the minute opening and निर्णय २ print from it.',
          ne: 'उपस्थित हरेक शेयरधनी / संचालकको एक पंक्ति — नाम, ठेगाना र पद उपस्थिति तालिकामा छापिन्छ (पद खाली भए खाली सेल छापिन्छ)। पहिलो पंक्ति अध्यक्ष हो: निवेदक हस्ताक्षर, माइन्युटको सुरु र निर्णय २ यहीबाट छापिन्छ।'
        }
      },
      {
        key: 'director_name', label: { en: 'Chair / applicant (auto from first row)', ne: 'अध्यक्ष / निवेदक (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'people', step: 1, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'shareholders', column: 'full_name' },
        help: {
          en: 'Auto-computed from the FIRST row of the table above — prints as the applicant, the minute chair and निर्णय २\'s authorized person.',
          ne: 'माथिको तालिकाको पहिलो पंक्तिबाट स्वतः आउँछ — निवेदक, बैठक अध्यक्ष र निर्णय २ को अख्तियारी पाउने व्यक्तिका रुपमा छापिन्छ।'
        }
      },
      {
        key: 'director_post', label: { en: 'Chair post (auto)', ne: 'अध्यक्षको पद (स्वतः)' },
        type: 'text', required: false, section: 'people', step: 1, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'shareholders', column: 'post' },
        help: {
          en: 'Auto-computed from the first row\'s post — prints at every signature block (पदः). Leave the post empty to keep the format\'s own "एकल शेयरधनी / अध्यक्ष".',
          ne: 'पहिलो पंक्तिको पदबाट स्वतः आउँछ — हरेक हस्ताक्षर खण्डको “पदः” मा छापिन्छ। पद खाली छोड्दा ढाँचाकै “एकल शेयरधनी / अध्यक्ष” रहन्छ।'
        }
      },

      /* ── Step 2 — requested documents + purpose ───────────── */
      {
        key: 'requested_documents', label: { en: 'Requested certified-copy documents', ne: 'माग गरिएका प्रमाणित प्रतिलिपि कागजातहरु' },
        type: 'repeating_table', required: true, section: 'documents', step: 2, colSpan: 2,
        tableColumns: [
          {
            key: 'document_type', label: { en: 'Document type', ne: 'कागजातको प्रकार' }, type: 'select', required: true,
            options: CERTIFIED_DOC_TYPES.map((d) => ({
              value: d.value,
              label: { en: d.title.en, ne: d.title.ne }
            }))
          }
        ],
        help: {
          en: 'One row per requested document — the subject, the details table and the निर्णय १ list all print from this selection; unselected document types never appear on the letter or the minute.',
          ne: 'माग गरिएको हरेक कागजातको एक पंक्ति — विषय, विवरण तालिका र निर्णय १ को सूची यही छनोटबाट छापिन्छ; नछानिएका कागजात निवेदन र माइन्युटमा कहिँ पनि आउँदैनन्।'
        }
      },
      {
        key: 'purpose', label: { en: 'Purpose of the certified copy', ne: 'प्रमाणित प्रतिलिपि माग्ने प्रयोजन' },
        type: 'dropdown', required: true, section: 'documents', step: 2, colSpan: 2,
        options: [
          { value: PURPOSE_BANK, label: { en: 'To submit to a bank / financial institution', ne: PURPOSE_BANK } },
          { value: PURPOSE_OFFICE, label: { en: 'For office purposes', ne: PURPOSE_OFFICE } },
          { value: PURPOSE_RECORDS, label: { en: 'For internal records management', ne: PURPOSE_RECORDS } },
          { value: PURPOSE_OTHER, label: { en: 'Other purpose (write below)', ne: PURPOSE_OTHER } }
        ],
        help: {
          en: 'Prints in the कैफियत/प्रयोजन column of every requested-document row and shapes the purpose sentence of निर्णय १.',
          ne: 'माग गरिएका हरेक कागजातको “कैफियत / प्रयोजन” महलामा छापिन्छ र निर्णय १ को प्रयोजन वाक्य बनाउँछ।'
        }
      },
      {
        key: 'purpose_other', label: { en: 'Other purpose (custom)', ne: 'अन्य प्रयोजन (आफ्नै शब्दमा)' },
        type: 'text', required: true, section: 'documents', step: 2, colSpan: 2,
        visibleWhen: { field: 'purpose', equals: PURPOSE_OTHER },
        placeholder: { ne: 'टेन्डर फारम भर्ने', en: 'टेन्डर फारम भर्ने' },
        help: {
          en: 'Prints in place of the purpose — write a short phrase, e.g. "टेन्डर फारम भर्ने".',
          ne: 'प्रयोजनको सट्टामा छापिन्छ — छोटो वाक्यांश लेख्नुहोस्, जस्तै “टेन्डर फारम भर्ने”。'
        }
      },

      /* ── Step 2 — derived composition chain (hidden) ────────
         subject_documents → subject_text (shown), decision_list →
         listBlock, purpose_text / purpose_context → switch ── */
      {
        key: 'subject_documents',
        label: { en: 'Subject document names (auto)', ne: 'विषयका कागजात नाम (स्वतः)' },
        type: 'text', required: false, section: 'documents', step: 2, colSpan: 2,
        visibleWhen: { field: 'subject_documents', equals: '__never__' },
        derivedFrom: {
          op: 'joinRows', rowsField: 'requested_documents', column: 'document_type',
          separator: ', ', lastSeparator: ' तथा ',
          map: DOC_VALUE_TO_SHORT
        }
      },
      {
        key: 'subject_text',
        label: { en: 'Subject (auto from the selected documents)', ne: 'विषय (छानिएका कागजातबाट स्वतः)' },
        type: 'text', required: false, section: 'documents', step: 2, colSpan: 2,
        derivedFrom: {
          op: 'template',
          template: '{subject_documents}को प्रमाणित प्रतिलिपि उपलब्ध गराई पाउँ ।'
        },
        help: {
          en: 'Auto-composed from the selected document types — prints as the विषयः line of the application letter.',
          ne: 'छानिएका कागजातका प्रकारबाट स्वतः बन्छ — निवेदनको “विषयः” लाइनमा छापिन्छ।'
        }
      },
      {
        key: 'decision_list',
        label: { en: 'Decision document list (auto)', ne: 'निर्णयको कागजात सूची (स्वतः)' },
        type: 'text', required: false, section: 'documents', step: 2, colSpan: 2,
        visibleWhen: { field: 'decision_list', equals: '__never__' },
        derivedFrom: {
          op: 'joinRows', rowsField: 'requested_documents', column: 'document_type',
          separator: '\n', lastSeparator: '\n',
          suffix: ' – १ प्रति'
        }
      },
      {
        key: 'purpose_text',
        label: { en: 'Purpose (as printed)', ne: 'प्रयोजन (छापिने)' },
        type: 'text', required: false, section: 'documents', step: 2, colSpan: 2,
        visibleWhen: { field: 'purpose_text', equals: '__never__' },
        derivedFrom: {
          op: 'switch', field: 'purpose',
          cases: {
            [PURPOSE_BANK]: PURPOSE_BANK,
            [PURPOSE_OFFICE]: PURPOSE_OFFICE,
            [PURPOSE_RECORDS]: PURPOSE_RECORDS
          },
          fallback: '{purpose_other}'
        }
      },
      {
        key: 'purpose_context',
        label: { en: 'Purpose context (auto)', ne: 'प्रयोजन सन्दर्भ (स्वतः)' },
        type: 'text', required: false, section: 'documents', step: 2, colSpan: 2,
        visibleWhen: { field: 'purpose_context', equals: '__never__' },
        derivedFrom: {
          op: 'switch', field: 'purpose',
          cases: {
            [PURPOSE_BANK]: 'बैंक तथा वित्तीय संस्थामा कागजात पेश गर्नुपर्नेको सन्दर्भमा',
            [PURPOSE_OFFICE]: 'कार्यालय प्रयोजनको सन्दर्भमा',
            [PURPOSE_RECORDS]: 'आन्तरिक अभिलेख व्यवस्थापनको सन्दर्भमा'
          },
          fallback: '{purpose_other}को सन्दर्भमा'
        }
      },

      /* ── Step 3 — decision / meeting ───────────────────────── */
      {
        key: 'application_date', label: { en: 'Application letter date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'application', step: 3, colSpan: 2,
        help: {
          en: 'Printed as मितिः on the application letterhead strip.',
          ne: 'निवेदनको लेटरहेड पट्टीमा “मितिः” मा छापिन्छ।'
        }
      },
      {
        key: 'meeting_date', label: { en: 'Shareholder decision / meeting date (साल, महिना, गते)', ne: 'शेयरधनीको निर्णय / बैठक मिति (साल, महिना, गते)' },
        type: 'date', dateMode: 'bs', required: true, section: 'decision', step: 3, colSpan: 2,
        help: {
          en: 'The date of the single shareholder / director decision — the minute opens on this date and the application body cites it.',
          ne: 'एकल शेयरधनी / संचालकको निर्णय भएको मिति — माइन्युट यही मितिबाट सुरु हुन्छ र निवेदनको मुख्य अनुच्छेदले यसैलाई उल्लेख गर्छ।'
        }
      },

      /* ── Step 3 — letterhead strip ─────────────────────── */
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
    sections: [
      { id: 'identity', title: { en: 'Company & applicant details', ne: 'कम्पनी र निवेदक विवरण' }, step: 1 },
      { id: 'people', title: { en: 'Shareholders / directors (attendance)', ne: 'शेयरधनी / संचालक (उपस्थिति)' }, step: 1 },
      { id: 'documents', title: { en: 'Requested documents & purpose', ne: 'माग गरिएका कागजात र प्रयोजन' }, step: 2 },
      { id: 'decision', title: { en: 'Decision / meeting', ne: 'निर्णय / बैठक विवरण' }, step: 3 },
      { id: 'application', title: { en: 'Application details', ne: 'निवेदन विवरण' }, step: 3 }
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
    numbering: { enabled: true, pattern: 'OCR/{FY}/CER/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'CER' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original certified-copy Word file of the Office of the Company Registrar, the application letter and the shareholder decision each on its own page. Only the document types you selected appear on the letter, the details table and the decision; the copy fee is paid per the Office\'s schedule at filing.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिस्ट्रारको कार्यालयको मूल प्रतिलिपि वर्ड फाइलबाटै तयार हुन्छ, निवेदन र शेयरधनी निर्णय हरेक आफ्नै पानामा। तपाईंले छानेका कागजात मात्र निवेदन, विवरण तालिका र निर्णयमा देखिन्छन्; प्रतिलिपि दस्तुर पेश गर्दा कार्यालयको दररेटअनुसार बुझाउनुपर्छ।'
    },
    legalNote: {
      en: 'Companies Act 2063 — Section 174 (inspection of documents and certified copies). The legal wording of the official format is preserved verbatim.',
      ne: 'कम्पनी ऐन २०६३ — दफा १७४ (कागजातहरुको अवलोकन तथा प्रमाणित प्रतिलिपि)। आधिकारिक ढाँचाको कानूनी भाषा यथावत् राखिएको छ।'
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

function readPratiLipiAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/prati-lipi-v1.docx'),
    join(here, '../../assets/master-templates/prati-lipi-v1.docx')
  ];
  for (const path of candidates) {
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  return null;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((v, i) => a[i] === b[i]);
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
          SET desc_json = ?, purpose_json = ?, requirements_json = ?, steps_json = ?,
              attachments_json = ?, updated_at = ?
        WHERE slug = ?`
    )
    .bind(
      JSON.stringify(SERVICE_COPY.desc),
      JSON.stringify(SERVICE_COPY.purpose),
      JSON.stringify(SERVICE_COPY.requirements),
      JSON.stringify(SERVICE_COPY.steps),
      JSON.stringify(SERVICE_COPY.attachments),
      now,
      SERVICE_SLUG
    )
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

/** Create the template row linked to the existing service (idempotent). */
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
        en: 'प्रमाणित प्रतिलिपि निवेदन (Certified Copy Request)',
        ne: 'प्रमाणित प्रतिलिपि निवेदन'
      }),
      JSON.stringify({
        en: 'Official two-document pack rendered from the original certified-copy Word template — application letter and single shareholder / director decision with a dynamic requested-document list.',
        ne: 'मूल वर्ड ढाँचाबाटै तयार हुने आधिकारिक दुई-कागजातको प्याक — गतिशील कागजात सूचीसहित प्रमाणित प्रतिलिपि निवेदन र एकल शेयरधनी / संचालकको निर्णय।'
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═════════════════════════════════════════════════ RUN ═══ */
export async function runPratiLipiSeed(db: D1Database, bucket: R2Bucket): Promise<PratiLipiSeedReport> {
  const skip = (reason: string, serviceUpdated = false, templateCreated = false): PratiLipiSeedReport => ({
    published: false, serviceUpdated, templateCreated, template: TEMPLATE_CODE, reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readPratiLipiAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'prati-lipi-seed: asset file not found', expected: 'assets/master-templates/prati-lipi-v1.docx' });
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
    logLine('warn', { message: 'prati-lipi-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + its (new) template row ─── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('prati-lipi service row not found');
  const templateId = await ensureTemplateRow(db, service.id, now);
  const serviceUpdated = await refreshServiceCard(db, now);

  /* 4 ── idempotency: this exact master + binding contract + form
         revision already published? ──────────────────────────── */
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(templateId)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.prati_lipi.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }
  if (active?.body_template_json && currentFormRev === FORM_REVISION) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
      const bindingsUnchanged =
        JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(PARSED_BINDINGS);
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256 && bindingsUnchanged) {
        await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);
        return {
          published: false, serviceUpdated, templateCreated: true, template: TEMPLATE_CODE,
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
     proof); re-rendered whenever the master changed */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    try {
      const refBytes = await convertDocxToPdf(masterBytes);
      await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
    } catch (error) {
      logLine('warn', { message: 'prati-lipi-seed: reference PDF render failed', error: String(error) });
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── publish: archive any non-archived version, insert the
         official master version, point the template at it ── */
  const spec = buildPratiLipiSpec(sha256, referenceKey);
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
        `Form rev ${FORM_REVISION} (master DOCX v${MASTER_VERSION}) — certified-copy pack on the existing प्रतिलिपि card: document-type selection (शेयर लगत / दर्ता प्रमाणपत्र / प्रबन्धपत्र / नियमावली — one or several) drives the subject (joinRows+map), the details table (tableRows) and निर्णय १'s क) ख) ग) list (listBlock); purpose dropdown maps through switch into the decision sentence; unselected document types never print`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
            SET current_version_no = ?, is_active = 1, doc_type = 'application', updated_at = ?,
                title_json = ?, description_json = ?
          WHERE id = ?`
      )
      .bind(
        nextVersionNo,
        now,
        JSON.stringify({
          en: 'प्रमाणित प्रतिलिपि निवेदन (Certified Copy Request)',
          ne: 'प्रमाणित प्रतिलिपि निवेदन'
        }),
        JSON.stringify({
          en: 'Official two-document pack rendered from the original certified-copy Word template — application letter and single shareholder / director decision with a dynamic requested-document list.',
          ne: 'मूल वर्ड ढाँचाबाटै तयार हुने आधिकारिक दुई-कागजातको प्याक — गतिशील कागजात सूचीसहित प्रमाणित प्रतिलिपि निवेदन र एकल शेयरधनी / संचालकको निर्णय।'
        }),
        templateId
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.prati_lipi.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'prati-lipi-seed: published',
    template: TEMPLATE_CODE,
    service: SERVICE_SLUG,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12)
  });

  return {
    published: true,
    serviceUpdated,
    templateCreated: true,
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey,
    sha256
  };
}
