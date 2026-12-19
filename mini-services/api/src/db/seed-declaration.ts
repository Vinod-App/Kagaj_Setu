/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — घोषणापत्र (Self-Declaration) master seed.

   Publishes the ORIGINAL "Neha_Tech_Local_Gov_Self_Declaration_Ready.docx"
   as TWO masters on the EXISTING Declaration (घोषणापत्र) service card
   (slug ghoshana-patra — shown in Public Portal → All Services and
   Visitor Dashboard → Generate Document; title, icon and price
   untouched, refreshed copy only):

     • संस्थागत स्व–घोषणा पत्र (Institutional Self-Declaration)
       Template declaration-institutional — master
       declaration-institutional-v1.docx (pages 1–2 of the original:
       company letterhead strip, पत्र/चलानी/मिति table, recipient,
       subject, opening statement, clauses १–४, इति line, thumbprint
       boxes, कार्यालय/संस्थाको छाप space, signature block)
     • व्यक्तिगत स्व–घोषणा पत्र (Individual Self-Declaration)
       Template declaration-individual — master
       declaration-individual-v1.docx (page 3 of the original: मन्जुरीनामा /
       स्व–घोषणा पत्र title + recipient-use subtitle, recipient, subject,
       opening statement, clauses १–४, इति line, thumbprint boxes,
       संस्थाको छाप (लागू हुने भएमा) space, signature block)

   Both masters carry literal {{placeholder}} tokens in Unicode
   Kalimati; every token is replaced run-aware on the ORIGINAL Word
   layout (fonts, margins, alignment, thumbprint boxes, stamp spaces
   and signature areas preserved byte-for-byte). The wizard switches
   between the two templates on the visitor's declaration-type
   choice (declaration_type = institutional | individual).

   Token contract — institutional (19 tokens, each bound to its form
   field; {{registration_no}}, {{registered_address}}, {{contact_no}},
   {{citizenship_number}}, {{citizenship_district}}, {{position}},
   {{declarant_name}}, {{recipient_office}} and {{company_name}}
   repeat across letterhead/body/signature and print everywhere):
     {{company_name}}         ×4 → company_name        (occurrences all)
     {{registered_address}}   ×2 → registered_address  (occurrences all)
     {{registration_no}}      ×2 → registration_no     (occurrences all)
     {{pan_vat_number}}       ×1 → pan_vat_number
     {{contact_no}}           ×2 → contact_no          (occurrences all)
     {{letter_number}}        ×1 → letter_number       (पत्र संख्याः)
     {{dispatch_number}}      ×1 → dispatch_number     (चलानी नं.ः)
     {{declaration_date}}     ×3 → declaration_date — rendered
                                   "साल … महिना … गते" (occurrences all)
     {{recipient_designation}}×1 → recipient_designation (श्री …,)
     {{recipient_office}}     ×2 → recipient_office    (occurrences all)
     {{recipient_district}}   ×1 → recipient_district
     {{declarant_address}}    ×1 → declarant_address   (… बस्ने)
     {{grandfather_name}}     ×1 → grandfather_name    (नाति/नातिनी)
     {{father_name}}          ×1 → father_name         (छोरा/छोरी)
     {{citizenship_number}}   ×2 → citizenship_number  (occurrences all)
     {{citizenship_district}} ×2 → citizenship_district(occurrences all)
     {{position}}             ×2 → position            (आधिकारिक … / पदः)
     {{declarant_name}}       ×2 → declarant_name      (occurrences all)
     {{purpose}}              ×1 → purpose             (clause १)

   Token contract — individual (12 tokens; the same shared fields
   minus every company/letter/position binding).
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
const SERVICE_SLUG = 'ghoshana-patra';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.declaration.form_rev') — bumped whenever the form is
   rearranged so the seed republishes fresh approved versions. */
const FORM_REVISION = 1;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type DeclKind = 'institutional' | 'individual';

const KIND_META: Record<DeclKind, {
  templateCode: string;
  masterFile: string;
  masterKey: string;
  referenceKey: string;
  titleEn: string;
  titleNe: string;
}> = {
  institutional: {
    templateCode: 'declaration-institutional',
    masterFile: 'declaration-institutional-v1.docx',
    masterKey: 'templates/master/declaration-institutional/v1/master.docx',
    referenceKey: 'templates/master/declaration-institutional/v1/reference.pdf',
    titleEn: 'संस्थागत स्व–घोषणा पत्र (Institutional Self-Declaration)',
    titleNe: 'संस्थागत स्व–घोषणा पत्र'
  },
  individual: {
    templateCode: 'declaration-individual',
    masterFile: 'declaration-individual-v1.docx',
    masterKey: 'templates/master/declaration-individual/v1/master.docx',
    referenceKey: 'templates/master/declaration-individual/v1/reference.pdf',
    titleEn: 'व्यक्तिगत स्व–घोषणा पत्र (Individual Self-Declaration)',
    titleNe: 'व्यक्तिगत स्व–घोषणा पत्र'
  }
};

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface DeclarationSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the two
   dynamic masters; every token is required so none can survive
   unresolved into the final document)
   ═══════════════════════════════════════════════════════════════ */

/** Shared bindings — printed by BOTH declaration types. */
function sharedBindings(): MasterBindingInput[] {
  return [
    /* ── recipient block (श्री … / office / district) ── */
    {
      token: 'RECIPIENT_DESIGNATION',
      find: '{{recipient_designation}}',
      fromField: 'recipient_designation',
      occurrences: 'first'
    },
    {
      token: 'RECIPIENT_OFFICE',
      find: '{{recipient_office}}',
      fromField: 'recipient_office',
      occurrences: 'all'
    },
    {
      token: 'RECIPIENT_DISTRICT',
      find: '{{recipient_district}}',
      fromField: 'recipient_district',
      occurrences: 'first'
    },
    /* ── declarant identity (opening statement + signature) ── */
    {
      token: 'DECLARANT_ADDRESS',
      find: '{{declarant_address}}',
      fromField: 'declarant_address',
      occurrences: 'first'
    },
    {
      token: 'GRANDFATHER_NAME',
      find: '{{grandfather_name}}',
      fromField: 'grandfather_name',
      occurrences: 'first'
    },
    {
      token: 'FATHER_NAME',
      find: '{{father_name}}',
      fromField: 'father_name',
      occurrences: 'first'
    },
    {
      token: 'CITIZENSHIP_NUMBER',
      find: '{{citizenship_number}}',
      fromField: 'citizenship_number',
      occurrences: 'all'
    },
    {
      token: 'CITIZENSHIP_DISTRICT',
      find: '{{citizenship_district}}',
      fromField: 'citizenship_district',
      occurrences: 'all'
    },
    {
      token: 'DECLARANT_NAME',
      find: '{{declarant_name}}',
      fromField: 'declarant_name',
      occurrences: 'all'
    },
    {
      token: 'CONTACT_NO',
      find: '{{contact_no}}',
      fromField: 'contact_no',
      occurrences: 'all'
    },
    /* ── clause १ purpose + the BS date (मितिः / इति संवत् … गते) ── */
    {
      token: 'PURPOSE',
      find: '{{purpose}}',
      fromField: 'purpose',
      occurrences: 'first'
    },
    {
      token: 'DECLARATION_DATE',
      find: '{{declaration_date}}',
      fromField: 'declaration_date',
      template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay} गते',
      occurrences: 'all'
    }
  ];
}

/** Institutional-only bindings — company identity + letter strip + पद. */
function institutionalBindings(): MasterBindingInput[] {
  return [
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
      find: '{{registration_no}}',
      fromField: 'registration_no',
      occurrences: 'all'
    },
    {
      token: 'PAN_VAT_NUMBER',
      find: '{{pan_vat_number}}',
      fromField: 'pan_vat_number',
      occurrences: 'first'
    },
    {
      token: 'LETTER_NUMBER',
      find: '{{letter_number}}',
      fromField: 'letter_number',
      occurrences: 'first'
    },
    {
      token: 'DISPATCH_NUMBER',
      find: '{{dispatch_number}}',
      fromField: 'dispatch_number',
      occurrences: 'first'
    },
    {
      token: 'POSITION',
      find: '{{position}}',
      fromField: 'position',
      occurrences: 'all'
    }
  ];
}

const PARSED_BINDINGS: Record<DeclKind, ReturnType<typeof masterBindingSchema.parse>[]> = {
  institutional: masterBindingSchema.array().parse([...sharedBindings(), ...institutionalBindings()]),
  individual: masterBindingSchema.array().parse(sharedBindings())
};

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'The official self-declaration rendered from the original Word format — choose संस्थागत (company/institution) or व्यक्तिगत (individual), pick the recipient (government office, local government/ward, semi-government office, bank/financial institution, NGO or other organization) and your details fill the exact original layout with thumbprint and stamp spaces ready.',
    'मूल वर्ड ढाँचाबाटै तयार हुने आधिकारिक स्व–घोषणा पत्र — संस्थागत (कम्पनी/संस्था) वा व्यक्तिगत छान्नुहोस्, पेश गर्ने निकाय (सरकारी कार्यालय, स्थानीय सरकार/वडा, अर्ध-सरकारी, बैंक/वित्तीय संस्था, गैरसरकारी संस्था वा अन्य) छान्दा तपाईंको विवरण मूल ढाँचामै भरिन्छ — औँठाछाप र छापको ठाउँसहित।'
  ),
  purpose: bi(
    'A self-declaration (घोषणापत्र) for submission to government offices, local governments, ward offices, banks/financial institutions and non-governmental organizations — business registration/renewal/recommendation filings and similar purposes, on the original statutory wording of the source document.',
    'सरकारी कार्यालय, स्थानीय तह, वडा कार्यालय, बैंक/वित्तीय संस्था र गैरसरकारी संस्थामा पेश गर्ने स्व–घोषणा पत्र — व्यवसाय दर्ता/नवीकरण/सिफारिस लगायतका प्रयोजनका लागि, मूल कागजातकै कानूनी भाषामा।'
  ),
  requirements: [
    bi('Declaration type — संस्थागत (company/institution) or व्यक्तिगत (individual)', 'घोषणाको प्रकार — संस्थागत (कम्पनी/संस्था) वा व्यक्तिगत'),
    bi('Recipient category, designation, office and address (editable)', 'पेश गर्ने निकायको प्रकार, पद, कार्यालय र ठेगाना (सम्पादन गर्न मिल्ने)'),
    bi('Declarant name, grandfather/father names, address, citizenship no. & issuing district, contact', 'घोषणाकर्ताको नाम, बाजे/बुबाको नाम, ठेगाना, नागरिकता नं. र जारी जिल्ला, सम्पर्क'),
    bi('Company details — name, registration no., PAN/VAT, address (संस्थागत only; auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं., पान/भ्याट, ठेगाना (संस्थागतमा मात्र; भल्टबाट स्वतः)'),
    bi('Purpose of the declaration and declaration date (BS)', 'घोषणाको प्रयोजन र मिति (वि.सं.)')
  ],
  steps: [
    bi('Choose the declaration type and the recipient category', 'घोषणाको प्रकार र पेश गर्ने निकायको प्रकार छान्नुहोस्'),
    bi('Fill the declarant details — company fields auto-fill from your vault', 'घोषणाकर्ताको विवरण भर्नुहोस् — कम्पनी विवरण भल्टबाट स्वतः भरिन्छ'),
    bi('Preview the declaration on the original official layout', 'मूल आधिकारिक ढाँचामै घोषणापत्र हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign, thumbprint, stamp and submit at the recipient office', 'PDF/DOCX डाउनलोड गरी दस्तखत, औँठाछाप र छाप गरेर सम्बन्धित कार्यालयमा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

/** Recipient category options — selection recorded with the document;
 *  designation / office / district stay fully editable text fields. */
const RECIPIENT_CATEGORIES = [
  { value: 'government', label: bi('Government Office', 'सरकारी कार्यालय') },
  { value: 'local', label: bi('Local Government / Municipality / Ward Office', 'स्थानीय सरकार / नगरपालिका / वडा कार्यालय') },
  { value: 'semi_government', label: bi('Semi-Government Office', 'अर्ध-सरकारी कार्यालय') },
  { value: 'bank', label: bi('Bank / Financial Institution', 'बैंक / वित्तीय संस्था') },
  { value: 'ngo', label: bi('Non-Governmental Organization (NGO)', 'गैरसरकारी संस्था (NGO)') },
  { value: 'other', label: bi('Other Organization', 'अन्य संस्था') }
];

function buildDeclarationSpec(
  kind: DeclKind,
  sha256: string,
  referenceKey: string | null
): TemplateSpec {
  const meta = KIND_META[kind];
  const institutional = kind === 'institutional';

  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Recipient office (as addressed on the declaration)',
    officeNe: 'सम्बन्धित निकाय',
    docType: 'declaration',
    language: 'ne',
    sections: [
      { id: 'type', title: { en: 'Declaration type', ne: 'घोषणाको प्रकार' }, step: 1 },
      ...(institutional
        ? [{ id: 'company', title: { en: 'Company / institution', ne: 'कम्पनी / संस्था विवरण' }, step: 1 } as const]
        : []),
      { id: 'recipient', title: { en: 'Recipient (submitted to)', ne: 'पेश गर्ने निकाय' }, step: 1 },
      { id: 'declarant', title: { en: 'Declarant details', ne: 'घोषणाकर्ताको विवरण' }, step: 2 },
      { id: 'declaration', title: { en: 'Declaration details', ne: 'घोषणा विवरण' }, step: 3 },
      ...(institutional
        ? [{ id: 'letter', title: { en: 'Letter details', ne: 'पत्र विवरण' }, step: 3 } as const]
        : [])
    ],
    fields: [
      /* ── Step 1 — declaration type (switches the official master) ── */
      {
        key: 'declaration_type',
        label: { en: 'Declaration type', ne: 'घोषणाको प्रकार' },
        type: 'radio', required: true, section: 'type', step: 1, colSpan: 2,
        defaultValue: 'institutional',
        options: [
          { value: 'institutional', label: bi('संस्थागत (Company / Institution)', 'संस्थागत (कम्पनी / संस्था)') },
          { value: 'individual', label: bi('व्यक्तिगत (Individual)', 'व्यक्तिगत (व्यक्ति)') }
        ],
        help: {
          en: 'संस्थागत declares on behalf of a registered company/institution (letterhead, registration no., PAN, post, company stamp); व्यक्तिगत is a person\'s own declaration. The choice switches which official Word file renders.',
          ne: 'संस्थागत — दर्ता भएको कम्पनी/संस्थाको तर्फबाट (लेटरहेड, दर्ता नं., पान, पद, संस्थाको छाप); व्यक्तिगत — व्यक्तिको आफ्नै घोषणा। छनोटअनुसार त्यही मूल वर्ड फाइलबाट कागजात तयार हुन्छ।'
        }
      },

      /* ── Step 1 — company / institution (संस्थागत only) ── */
      ...(institutional ? [{
        key: 'company',
        label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'company', step: 1, colSpan: 2
      }] : []),
      ...(institutional ? [{
        key: 'company_name',
        label: { en: 'Company / institution name (Nepali)', ne: 'कम्पनी / संस्थाको नाम (नेपालीमा)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'नेहा टेक प्रा. लि.', en: 'नेहा टेक प्रा. लि.' },
        help: {
          en: 'Printed on the letterhead, the opening statement, clause १ and the signature block. Auto-filled from the selected company — edit if the record is out of date.',
          ne: 'लेटरहेड, सुरुको अनुच्छेद, दफा १ र हस्ताक्षर खण्डमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ — अभिलेख पुरानो भएमा सम्पादन गर्नुहोस्।'
        }
      }] : []),
      ...(institutional ? [{
        key: 'registration_no',
        label: { en: 'Registration number', ne: 'दर्ता नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '१२३४५६/७८/०८४', en: '१२३४५६/७८/०८४' },
        help: {
          en: 'Printed on the letterhead strip and inside the opening statement. Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टी र सुरुको अनुच्छेदभित्र छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      }] : []),
      ...(institutional ? [{
        key: 'pan_vat_number',
        label: { en: 'PAN / VAT number', ne: 'पान / भ्याट नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'pan_vat_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed next to the registration number on the letterhead strip. Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टीमा दर्ता नं.को छेउमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      }] : []),
      ...(institutional ? [{
        key: 'registered_address',
        label: { en: 'Registered address (as printed)', ne: 'रजिष्टर्ड ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका–११, ललितपुर', en: 'ललितपुर महानगरपालिका–११, ललितपुर' },
        help: {
          en: 'Printed under the company name on the letterhead and inside the opening statement — composed from your vault (street, municipality, ward, district) and fully editable.',
          ne: 'लेटरहेडमा कम्पनीको नाममुनि र सुरुको अनुच्छेदभित्र छापिन्छ — भल्ट (टोल, नगरपालिका, वडा, जिल्ला) बाट बन्छ र सम्पादन गर्न मिल्छ।'
        }
      }] : []),

      /* ── Step 1 — recipient (श्री …, office, district) ── */
      {
        key: 'recipient_category',
        label: { en: 'Recipient category', ne: 'निकायको प्रकार' },
        type: 'dropdown', required: true, section: 'recipient', step: 1, colSpan: 2,
        options: RECIPIENT_CATEGORIES,
        help: {
          en: 'Where the declaration is being submitted — recorded with the document. The designation, office name and address below stay fully editable for every category.',
          ne: 'घोषणापत्र कहाँ पेश गरिँदैछ — कागजातको अभिलेखमा राखिन्छ। तलका पद, कार्यालयको नाम र ठेगाना हरेक प्रकारमा पूर्ण सम्पादनयोग्य रहन्छ।'
        }
      },
      {
        key: 'recipient_designation',
        label: { en: 'Recipient designation (श्री …)', ne: 'निकाय प्रमुखको पद' },
        type: 'text', required: true, section: 'recipient', step: 1,
        placeholder: { ne: 'वडा अध्यक्षज्यू', en: 'वडा अध्यक्षज्यू' },
        help: {
          en: 'The officer the declaration addresses — e.g. वडा अध्यक्षज्यू / प्रमुख प्रशासकीय अधिकृतज्यू (local government), शाखा अधिकृतज्यू (bank), सचिवज्यू (government office).',
          ne: 'घोषणापत्र यस पदमा सम्बोधन हुन्छ — जस्तै वडा अध्यक्षज्यू / प्रमुख प्रशासकीय अधिकृतज्यू (स्थानीय सरकार), शाखा अधिकृतज्यू (बैंक), सचिवज्यू (सरकारी कार्यालय)।'
        }
      },
      {
        key: 'recipient_district',
        label: { en: 'Recipient district / city', ne: 'निकायको जिल्ला / शहर' },
        type: 'text', required: true, section: 'recipient', step: 1,
        placeholder: { ne: 'ललितपुर', en: 'ललितपुर' },
        help: {
          en: 'The third address line under the office name (ललितपुर ।).',
          ne: 'कार्यालयको नाममुनि तेस्रो लाइनमा छापिन्छ (ललितपुर ।)।'
        }
      },
      {
        key: 'recipient_office',
        label: { en: 'Recipient office name', ne: 'निकाय / कार्यालयको नाम' },
        type: 'text', required: true, section: 'recipient', step: 1, colSpan: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका, ११ नं. वडा कार्यालय', en: 'ललितपुर महानगरपालिका, ११ नं. वडा कार्यालय' },
        help: {
          en: 'Printed in the recipient block and inside clause १ — e.g. ललितपुर महानगरपालिका, ११ नं. वडा कार्यालय (local government), नेपाल बैंक लि. महापालिका शाखा (bank).',
          ne: 'सम्बोधन खण्ड र दफा १ भित्र छापिन्छ — जस्तै ललितपुर महानगरपालिका, ११ नं. वडा कार्यालय (स्थानीय सरकार), नेपाल बैंक लि. महापालिका शाखा (बैंक)।'
        }
      },

      /* ── Step 2 — declarant ── */
      {
        key: 'declarant_name',
        label: { en: 'Declarant full name', ne: 'घोषणाकर्ताको पूरा नाम' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'महेन्द्र चौधरी', en: 'महेन्द्र चौधरी' },
        help: {
          en: 'Printed as श्री … in the opening statement and in the signature block (नामः).',
          ne: 'सुरुको अनुच्छेदमा श्री … र हस्ताक्षर खण्डमा (नामः) छापिन्छ।'
        }
      },
      ...(institutional ? [{
        key: 'position',
        label: { en: 'Post in the company', ne: 'कम्पनीमा रहेको पद' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'एकल संचालक / अध्यक्ष', en: 'एकल संचालक / अध्यक्ष' },
        help: {
          en: 'Printed in the opening statement (… को आधिकारिक …) and as पदः in the signature block.',
          ne: 'सुरुको अनुच्छेद (… को आधिकारिक …) र हस्ताक्षर खण्डको पदः मा छापिन्छ।'
        }
      }] : []),
      {
        key: 'grandfather_name',
        label: { en: 'Grandfather\'s name', ne: 'बाजेको नाम' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'रामप्रसाद चौधरी', en: 'रामप्रसाद चौधरी' },
        help: {
          en: 'Printed in the opening statement (… को नाति/नातिनी).',
          ne: 'सुरुको अनुच्छेदमा (… को नाति/नातिनी) छापिन्छ।'
        }
      },
      {
        key: 'father_name',
        label: { en: 'Father\'s name', ne: 'बुबाको नाम' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'श्यामप्रसाद चौधरी', en: 'श्यामप्रसाद चौधरी' },
        help: {
          en: 'Printed in the opening statement (… को छोरा/छोरी).',
          ne: 'सुरुको अनुच्छेदमा (… को छोरा/छोरी) छापिन्छ।'
        }
      },
      {
        key: 'municipality',
        label: { en: 'Municipality / rural municipality', ne: 'नगरपालिका / गाउँपालिका' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका', en: 'ललितपुर महानगरपालिका' },
        help: {
          en: 'Your residence — composes the printed address (… बस्ने / निवासी). Auto-filled from the vault company when one is selected.',
          ne: 'बसोबास — छापिने ठेगाना बनाउँछ (… बस्ने / निवासी)। कम्पनी छानेको अवस्थामा भल्टबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'ward_no',
        label: { en: 'Ward no.', ne: 'वडा नं.' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: '११', en: '११' },
        help: {
          en: 'Your ward number — composes the printed address.',
          ne: 'वडा नंबर — छापिने ठेगाना बनाउँछ।'
        }
      },
      {
        key: 'district',
        label: { en: 'District', ne: 'जिल्ला' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'ललितपुर', en: 'ललितपुर' },
        help: {
          en: 'Your residence district — composes the printed address.',
          ne: 'बसोबासको जिल्ला — छापिने ठेगाना बनाउँछ।'
        }
      },
      {
        key: 'declarant_address',
        label: { en: 'Printed address (auto-composed)', ne: 'छापिने ठेगाना (स्वतः बनेको)' },
        type: 'text', required: true, section: 'declarant', step: 2, colSpan: 2,
        derivedFrom: { op: 'template', template: '{municipality}–{ward_no}, {district}', nepaliDigitKeys: ['ward_no'] },
        help: {
          en: 'नगरपालिका–वडा, जिल्ला — composed automatically from the three fields above and printed in the opening statement (… बस्ने / निवासी).',
          ne: 'नगरपालिका–वडा, जिल्ला — माथिका तीन फिल्डबाट स्वतः बनेर सुरुको अनुच्छेद (… बस्ने / निवासी) मा छापिन्छ।'
        }
      },
      {
        key: 'citizenship_number',
        label: { en: 'Citizenship certificate no.', ne: 'नागरिकता प्रमाणपत्र नं.' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: '१२-०१-७५-०१२३४', en: '१२-०१-७५-०१२३४' },
        help: {
          en: 'Printed in the opening statement and the signature block. Never auto-filled — enter your own number.',
          ne: 'सुरुको अनुच्छेद र हस्ताक्षर खण्डमा छापिन्छ। कहिल्यै स्वतः भरिँदैन — आफ्नै नंबर लेख्नुहोस्।'
        }
      },
      {
        key: 'citizenship_district',
        label: { en: 'Citizenship issuing district', ne: 'नागरिकता जारी जिल्ला' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: 'ललितपुर', en: 'ललितपुर' },
        help: {
          en: 'Printed as (जारी जिल्लाः …) in the opening statement and the signature block.',
          ne: 'सुरुको अनुच्छेद र हस्ताक्षर खण्डमा (जारी जिल्लाः …) रूपमा छापिन्छ।'
        }
      },
      {
        key: 'contact_no',
        label: { en: 'Contact number', ne: 'सम्पर्क नं.' },
        type: 'text', required: true, section: 'declarant', step: 2,
        placeholder: { ne: '९८४१२३४५६७', en: '९८४१२३४५६७' },
        help: {
          en: 'Printed on the letterhead strip (संस्थागत) / signature block. For companies, the first director\'s phone from the vault fills this — edit as needed.',
          ne: 'लेटरहेड पट्टी (संस्थागत) / हस्ताक्षर खण्डमा छापिन्छ। कम्पनीको हकमा भल्टको पहिलो संचालकको फोन भरिन्छ — आवश्यकताअनुसार सम्पादन गर्नुहोस्।'
        }
      },

      /* ── Step 3 — declaration details ── */
      {
        key: 'purpose',
        label: { en: 'Purpose of the declaration', ne: 'घोषणाको प्रयोजन' },
        type: 'text', required: true, section: 'declaration', step: 3, colSpan: 2,
        defaultValue: 'व्यवसाय दर्ता / नवीकरण / सिफारिस',
        placeholder: { ne: 'व्यवसाय दर्ता / नवीकरण / सिफारिस', en: 'व्यवसाय दर्ता / नवीकरण / सिफारिस' },
        help: {
          en: 'Printed inside clause १ (… को प्रयोजनका लागि). The default is the original document\'s own purpose — edit only if yours differs.',
          ne: 'दफा १ भित्र (… को प्रयोजनका लागि) छापिन्छ। पूर्वनिर्धारित मूल कागजातकै प्रयोजन हो — फरक भएमा मात्र सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'declaration_date',
        label: { en: 'Declaration date (BS)', ne: 'घोषणा मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'declaration', step: 3,
        help: {
          en: 'Printed as मितिः (साल … महिना … गते), इति संवत् … and the signature-block मितिः — one date fills every line.',
          ne: 'मितिः (साल … महिना … गते), इति संवत् … र हस्ताक्षर खण्डको मितिः मा छापिन्छ — एउटै मिति सबै ठाउँमा।'
        }
      },
      {
        key: 'confirm_truth',
        label: { en: 'Truthfulness confirmation', ne: 'सत्यता पुष्टि' },
        type: 'radio', required: true, section: 'declaration', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('I confirm the details above are true and correct', 'माथिका विवरण ठीक साँचो हुन् भनी पुष्टि गर्छु') }
        ],
        help: {
          en: 'Required — the declaration asserts its contents are true (clause ४). It must be your explicit confirmation, never automatic.',
          ne: 'आवश्यक — घोषणापत्रले व्यहोरा ठीक साँचो हुन् भन्ने दाबी गर्छ (दफा ४)। यो तपाईंको स्पष्ट सहमति हुनैपर्छ, स्वतः हुँदैन।'
        }
      },
      ...(institutional ? [{
        key: 'confirm_no_disputes',
        label: { en: 'No-dispute / no-blacklist confirmation', ne: 'विवाद / कालोसूची नभएको पुष्टि' },
        type: 'radio', required: true, section: 'declaration', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('I confirm: no ownership/committee disputes, no court/government freeze, not blacklisted', 'पुष्टि गर्छु: स्वामित्व/समितिमा विवाद वा रोक्का छैन, कालोसूचीमा छैनौं') }
        ],
        help: {
          en: 'Required — clause ३ declares there is no legal dispute, freeze or blacklist. Confirm only if this is actually true for your company.',
          ne: 'आवश्यक — दफा ३ मा कुनै कानूनी विवाद, रोक्का वा कालोसूचीमा नपरेको घोषणा हुन्छ। कम्पनीको वास्तविक अवस्था यही भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      }] : [{
        key: 'confirm_no_blacklist',
        label: { en: 'No-blacklist / no-claims confirmation', ne: 'कालोसूची / दाबी नभएको पुष्टि' },
        type: 'radio', required: true, section: 'declaration', step: 3, colSpan: 2,
        options: [
          { value: 'confirmed', label: bi('I confirm: not blacklisted by any authority, no claims or legal disputes against me', 'पुष्टि गर्छु: कुनै निकायको कालोसूचीमा छैन, मेरिविरुद्ध हकदाबी वा विवाद छैन') }
        ],
        help: {
          en: 'Required — clause २ declares you are not blacklisted and face no claims or disputes. Confirm only if this is actually true.',
          ne: 'आवश्यक — दफा २ मा कालोसूचीमा नपरेको र हकदाबी/विवाद नभएको घोषणा हुन्छ। वास्तविक अवस्था यही भएमा मात्र पुष्टि गर्नुहोस्।'
        }
      }]),

      /* ── Step 3 — letter details (संस्थागत only) ── */
      ...(institutional ? [{
        key: 'letter_number',
        label: { en: 'Letter number (पत्र संख्या)', ne: 'पत्र संख्या' },
        type: 'text', required: true, section: 'letter', step: 3,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८३/०८४', en: '२०८३/०८४' },
        help: {
          en: 'Printed as पत्र संख्याः on the letterhead strip — usually the fiscal-year style number from your dispatch register.',
          ne: 'लेटरहेडको पट्टीमा पत्र संख्याः मा छापिन्छ — प्रायः चलानी किताबको आर्थिक वर्ष शैलीको नम्बर।'
        }
      }] : []),
      ...(institutional ? [{
        key: 'dispatch_number',
        label: { en: 'Dispatch number (चलानी नं.)', ne: 'चलानी नं.' },
        type: 'text', required: true, section: 'letter', step: 3,
        placeholder: { ne: '१२३', en: '१२३' },
        help: {
          en: 'Printed as चलानी नं.ः next to the letter number on the letterhead strip.',
          ne: 'लेटरहेडको पट्टीमा पत्र संख्याको छेउमा चलानी नं.ः मा छापिन्छ।'
        }
      }] : [])
    ],
    /* master templates render from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Recipient Office', ne: 'सम्बन्धित निकाय' },
        { en: 'Self-Declaration (घोषणापत्र)', ne: 'स्व–घोषणा पत्र' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/GHP/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'GHP' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original self-declaration Word file (संस्थागत two pages / व्यक्तिगत one page) with the original Nepali legal wording, thumbprint boxes and stamp spaces. A self-declaration states what the declarant confirms — it is not a government approval, and the recipient office decides on the filing.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल स्व–घोषणा वर्ड फाइलबाटै तयार हुन्छ (संस्थागत दुई पाना / व्यक्तिगत एक पाना) — मूल नेपाली कानूनी भाषा, औँठाछापको खाना र छापको ठाउँसहित। स्व–घोषणापत्र घोषणाकर्ताले पुष्टि गरेका कुरा मात्र उल्लेख गर्छ — यो सरकारी स्वीकृति होइन; निर्णय सम्बन्धित निकायले गर्छ।'
    },
    legalNote: {
      en: 'The legal wording of the source document is preserved verbatim (clauses १–४). The no-dispute / no-blacklist clause prints only with the declarant\'s explicit confirmation. eKagajSetu never adds government approval, legal references or official details that are not in the source format.',
      ne: 'मूल कागजातको कानूनी भाषा यथावत् राखिएको छ (दफा १–४)। विवाद/कालोसूची नभएको दफा घोषणाकर्ताको स्पष्ट पुष्टिपछि मात्र छापिन्छ। कागजसेतुले मूल ढाँचामा नभएको सरकारी स्वीकृति, कानूनी सन्दर्भ वा आधिकारिक विवरण कहिल्यै थप्दैन।'
    },
    masterDocx: {
      r2Key: meta.masterKey,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: PARSED_BINDINGS[kind]
    }
  });
}

/* ── helpers ────────────────────────────────────────────────── */

function readDeclarationAsset(kind: DeclKind): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), `assets/master-templates/${KIND_META[kind].masterFile}`),
    join(here, `../../assets/master-templates/${KIND_META[kind].masterFile}`)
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
  kind: DeclKind,
  serviceId: string,
  now: string
): Promise<string> {
  const meta = KIND_META[kind];
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(meta.templateCode)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'declaration',0,?,?)`
    )
    .bind(
      id,
      serviceId,
      meta.templateCode,
      JSON.stringify({ en: meta.titleEn, ne: meta.titleNe }),
      JSON.stringify({
        en: `Official ${meta.titleNe} rendered from the original self-declaration Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल स्व–घोषणा वर्ड ढाँचाबाटै तयार हुने ${meta.titleNe} — मूल ढाँचामै सबै विवरण भरिन्छ।`
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═════════════════════════════════════════════ RUN ═══ */
export async function runDeclarationSeed(db: D1Database, bucket: R2Bucket): Promise<DeclarationSeedReport> {
  const skip = (reason: string, serviceUpdated = false): DeclarationSeedReport => ({
    published: false,
    serviceUpdated,
    templates: (['institutional', 'individual'] as DeclKind[]).map((k) => ({ code: KIND_META[k].templateCode })),
    reason
  });

  /* 1 ── the authoritative master files ──────────────────────── */
  const masterBytes: Record<DeclKind, Uint8Array | null> = {
    institutional: readDeclarationAsset('institutional'),
    individual: readDeclarationAsset('individual')
  };
  for (const kind of ['institutional', 'individual'] as DeclKind[]) {
    if (!masterBytes[kind]) {
      logLine('warn', { message: 'declaration-seed: asset file not found', expected: `assets/master-templates/${KIND_META[kind].masterFile}` });
      return skip(`master asset missing: ${kind}`);
    }
  }
  const sha256s: Record<DeclKind, string> = {
    institutional: await sha256Hex(masterBytes.institutional as Uint8Array),
    individual: await sha256Hex(masterBytes.individual as Uint8Array)
  };

  /* 2 ── validate every binding against the real files BEFORE
         anything is stored ───────────────────────────────────── */
  for (const kind of ['institutional', 'individual'] as DeclKind[]) {
    let masterXml: string;
    try {
      masterXml = readMasterDocumentXml(masterBytes[kind] as Uint8Array);
    } catch {
      return skip(`master asset is not a valid DOCX: ${kind}`);
    }
    const missing = validateMasterBindings(masterXml, PARSED_BINDINGS[kind]);
    if (missing.length > 0) {
      logLine('warn', { message: 'declaration-seed: bindings not found in the master file', kind, missing });
      return skip(`bindings missing (${kind}): ${missing.join(', ')}`);
    }
  }

  /* 3 ── the existing service card + its (new) template rows ── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('ghoshana-patra service row not found');
  const templateIds: Record<DeclKind, string> = {
    institutional: await ensureTemplateRow(db, 'institutional', service.id, now),
    individual: await ensureTemplateRow(db, 'individual', service.id, now)
  };
  const serviceUpdated = await refreshServiceCard(db, now);

  /* 4 ── idempotency: BOTH templates already carry this exact
         master + binding contract + form revision? ──────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.declaration.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }

  if (currentFormRev === FORM_REVISION) {
    let allCurrent = true;
    for (const kind of ['institutional', 'individual'] as DeclKind[]) {
      const active = (
        await db
          .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
          .bind(templateIds[kind])
          .first<{ version_no: number; body_template_json: string | null }>()
      ) ?? null;
      if (!active?.body_template_json) { allCurrent = false; break; }
      try {
        const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
        const bindingsUnchanged =
          JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(PARSED_BINDINGS[kind]);
        if (current.masterDocx?.r2Key !== KIND_META[kind].masterKey || current.masterDocx?.sha256 !== sha256s[kind] || !bindingsUnchanged) {
          allCurrent = false; break;
        }
      } catch {
        allCurrent = false; break;
      }
    }
    if (allCurrent) {
      /* still self-heal the bucket copies + card copy before skipping */
      for (const kind of ['institutional', 'individual'] as DeclKind[]) {
        await ensureBucketObject(bucket, KIND_META[kind].masterKey, masterBytes[kind] as Uint8Array, DOCX_MIME);
      }
      const versions: { code: string; version?: number; sha256?: string }[] = [];
      for (const kind of ['institutional', 'individual'] as DeclKind[]) {
        const active = await db
          .prepare("SELECT version_no FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
          .bind(templateIds[kind])
          .first<{ version_no: number }>();
        versions.push({ code: KIND_META[kind].templateCode, version: active?.version_no, sha256: sha256s[kind].slice(0, 12) });
      }
      return {
        published: false,
        serviceUpdated,
        templates: versions,
        reason: 'already published'
      };
    }
  }

  /* 5 ── publish each template: archive old versions, insert the
         official master version, point the template at it ── */
  const published: { code: string; version?: number; sha256?: string }[] = [];

  for (const kind of ['institutional', 'individual'] as DeclKind[]) {
    const meta = KIND_META[kind];
    await ensureBucketObject(bucket, meta.masterKey, masterBytes[kind] as Uint8Array, DOCX_MIME);

    /* reference PDF rendered from the very same file (fidelity
       proof); re-rendered whenever the master changed */
    let referenceKey: string | null = null;
    if (hasDocxPdfRenderer()) {
      try {
        const refBytes = await convertDocxToPdf(masterBytes[kind] as Uint8Array);
        await bucket.put(meta.referenceKey, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
        referenceKey = meta.referenceKey;
      } catch (error) {
        logLine('warn', { message: 'declaration-seed: reference PDF render failed', kind, error: String(error) });
      }
    }

    const spec = buildDeclarationSpec(kind, sha256s[kind], referenceKey);
    const nextVersionNo = (
      await db
        .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
        .bind(templateIds[kind])
        .first<{ next: number }>()
    )!.next;

    await db.batch([
      db
        .prepare(
          `UPDATE document_template_versions
              SET status = 'archived'
            WHERE template_id = ? AND status != 'archived'`
        )
        .bind(templateIds[kind]),
      db
        .prepare(
          `INSERT INTO document_template_versions
               (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
             VALUES (?,?,?,?,?,'approved',?,?)`
        )
        .bind(
          uuid(),
          templateIds[kind],
          nextVersionNo,
          `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${meta.titleNe} on the existing घोषणापत्र card: the original Neha_Tech self-declaration Word file split by declaration type (संस्थागत = letterhead + clauses + thumbprint/stamp + signature; व्यक्तिगत = titled one-pager), every ${PARSED_BINDINGS[kind].length} {{placeholder}} replaced run-aware on the original layout; declaration-type choice switches the master, recipient category/designation/office/district fully editable, company vault prefill, explicit truth + no-dispute confirmations gate generation`,
          JSON.stringify(spec),
          now,
          now
        ),
      db
        .prepare(
          `UPDATE document_templates
              SET current_version_no = ?, is_active = 1, doc_type = 'declaration', updated_at = ?,
                  title_json = ?, description_json = ?
            WHERE id = ?`
        )
        .bind(
          nextVersionNo,
          now,
          JSON.stringify({ en: meta.titleEn, ne: meta.titleNe }),
          JSON.stringify({
            en: `Official ${meta.titleNe} rendered from the original self-declaration Word template — every value fills the original layout.`,
            ne: `मूल स्व–घोषणा वर्ड ढाँचाबाटै तयार हुने ${meta.titleNe} — सबै विवरण मूल ढाँचामै भरिन्छ।`
          }),
          templateIds[kind]
        ),
      db
        .prepare(
          `INSERT INTO system_settings (key, value_json, type, updated_at)
           VALUES ('seed.declaration.form_rev', ?, 'string', ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        )
        .bind(String(FORM_REVISION), now)
    ]);

    published.push({ code: meta.templateCode, version: nextVersionNo, sha256: sha256s[kind].slice(0, 12) });
    logLine('info', {
      message: 'declaration-seed: published',
      template: meta.templateCode,
      service: SERVICE_SLUG,
      version: nextVersionNo,
      sha256: sha256s[kind].slice(0, 12)
    });
  }

  return { published: true, serviceUpdated, templates: published };
}
