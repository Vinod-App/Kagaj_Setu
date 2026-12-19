/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — प्रवन्धपत्र (MOA) + नियमावली (AOA) master seed.

   Publishes the ORIGINAL "A and S Market.docx" (13-page प्रवन्धपत्र +
   नियमावली, Companies Act 2063, दफा १८(६) + दफा ४(२)) as the
   company-registration template's active version for the
   "Private Limited Company Registration" service:

     1. Read assets/master-templates/company-registration-moa-aoa-v1.docx
        (the authoritative upload copy, byte-frozen in the repo).
     2. Validate EVERY binding's literal text against the real
        document.xml BEFORE storing anything.
     3. Self-heal the R2 copies — master.docx + reference PDF.
     4. Publish a NEW approved template version whose form collects
        exactly the bound values (identity, objectives, capital,
        shareholders + witnesses, directors, drafter, legal minimums)
        and whose masterDocx config drives the run-aware OOXML engine
        (list blocks, founder-table row cloning, multi-occurrence
        replacements, value templates).
     5. Seed the Admin-managed Company Objectives Library (17
        business categories with approved Nepali objective texts).

   Idempotent: when the active version already carries this exact
   master (same sha-256 + R2 key) nothing new is published; the
   objective library is marker-guarded on its own.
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
  type TemplateSpec,
  type MasterBinding,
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

/* ── constants ──────────────────────────────────────────────── */
const TEMPLATE_CODE = 'company-registration';
const MASTER_VERSION = '2.2';
/* Visitor-form revision (independent of the master DOCX bytes) — bumped
   whenever the FORM changes so the seed republishes a new version even
   though the master file (and its sha-256) stays identical. */
const FORM_REVISION = 4;
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v5/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v5/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface MoaAoaSeedReport {
  published: boolean;
  template: string;
  version?: number;
  masterR2Key?: string;
  referenceR2Key?: string | null;
  sha256?: string;
  reason?: string;
  objectiveCategories?: number;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (exact literal text from the original file)
   ═══════════════════════════════════════════════════════════════
   Field-map reference (paragraph numbers = sample document):
     MOA  प्रवन्धपत्र
       title (cover)      ए. एण्ड एस. मार्केट प्रा.लि      → company_name_ne
       दफा १  name NE     ए. एण्ड एस. मार्केट प्रा.लि.    → company_name_ne (6×)
       दफा १  name EN     A. and S. Market Pvt.Ltd.       → company_name_en
       दफा १  name EN     A. and S. Market  Pvt. Ltd      → company_name_en (AOA दफा १)
       दफा २  address     चितवन जिल्ला, भरतपुर म.न.पा. - १८ → registered_address_ne (MOA + AOA)
       दफा ४  objectives  10 sample objective paragraphs   → objectives (listBlock)
       दफा ६(क) auth      रू.५०,००,०००/– (रू. पच्चास लाख)   → authorized_capital
       दफा ६(क) nominal   रु. १००/– (रू. एक सय रुपैयाँ)      → nominal_value
       दफा ६(क) shares    ५०,००० – पच्चास हजार )           → authorized_shares
       दफा ६(ख) issued    रू.५०,००,०००/– (रू. पच्चास लाख )रुपैया → issued_capital
       दफा ६(ग) paid      रू. ५०,००,०००/– (रू पच्चास लाख )   → paid_up_capital
       दफा १० max शेयरधनी संख्या २५ भन्दा                    → max_shareholders
       दफा १६ declaration (company name inside)             → covered by name binding
       founder table (6 columns × 2 sample rows)            → shareholders (tableRows)
       मस्यौदाकार      लक्ष्मी गौली (2×)                   → drafted_by_name
       प्र.प.नं.        १५४२६ (2×)                          → drafted_by_license
       इति line        २०८० साल … (2×)                      → registration_date
     AOA  नियमावली
       नियम ५ nominal   रु.१००/-                           → nominal_value
       नियम १० founder min पच्चीस सय कित्ता                → founder_min_shares
       नियम २८(२) board size दुई (२) जनाको                → board_size (derived)
       नियम २८(६)(क/ख) first directors                    → directors (listBlock)
       नियम २९ director min एक हजार कित्ता                 → director_min_shares
       नियम ५३ declaration (company name inside)           → covered by name binding
       second founder table                                 → same shareholders binding
   ═══════════════════════════════════════════════════════════════ */
const BINDINGS: MasterBindingInput[] = [
  /* company identity — Nepali name, every occurrence */
  {
    token: 'COMPANY_NAME_NE',
    find: 'ए. एण्ड एस. मार्केट प्रा.लि.',
    fromField: 'company_name_ne',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* cover-page title carries the name without the trailing dot */
  {
    token: 'COMPANY_NAME_NE_TITLE',
    find: 'ए. एण्ड एस. मार्केट प्रा.लि',
    fromField: 'company_name_ne',
    valueTransform: 'none',
    occurrences: 'first'
  },
  /* English name — MOA clause 1 spelling */
  {
    token: 'COMPANY_NAME_EN',
    find: 'A. and S. Market Pvt.Ltd.',
    fromField: 'company_name_en',
    valueTransform: 'none'
  },
  /* English name — AOA clause 1 spelling (double space, no dot) */
  {
    token: 'COMPANY_NAME_EN_AOA',
    find: 'A. and S. Market  Pvt. Ltd',
    fromField: 'company_name_en',
    valueTransform: 'none'
  },
  /* registered office — MOA दफा २ + AOA दफा २ */
  {
    token: 'REGISTERED_ADDRESS',
    find: 'चितवन जिल्ला, भरतपुर म.न.पा. - १८',
    fromField: 'registered_address_ne',
    valueTransform: 'none',
    occurrences: 'all'
  },
  /* दफा ४ — company objectives: replace the whole sample block */
  {
    token: 'OBJECTIVES',
    find: 'जग्गा लीजमा लिई वा खरीद गरी आधुनिक सुविधा सम्पन्न कमर्सियल अपार्टमेण्ट',
    fromField: 'objectives',
    repeatMode: 'listBlock',
    blockFind: [
      'जग्गा लीजमा लिई वा खरीद गरी आधुनिक सुविधा सम्पन्न कमर्सियल अपार्टमेण्ट',
      'कम्पनी द्वारा निर्मित तथा भाडामा लिइएको सुविधायूक्त भवनका कवलहरूमा',
      'विभिन्न प्रकारका उपभोग्य खाध्य वस्तुहरू खरिद गरि',
      'प्रचलित कानूनको अधिनमा रही व्यापारिक कारोवारको वढवा',
      'औद्योगिक, वित्तिय, पर्यटन, विद्यूत',
      'विदेशी लगानी प्रविधि तथा व्यवस्थापनमा स्थापना हुने',
      'नेपालमा स्थापित अन्य औद्योगिक, वित्तिय फर्म',
      'नेपाल सरकार, नेपाल  राष्ट्रवैंक र वित्तिय संस्था',
      'विभिन्न किसिमका खाद्य तथा पेय पदार्थ सामाग्री',
      'घर जग्गा खरिद विक्री सम्वन्धि कार्यहरु गर्ने'
    ]
  },
  /* दफा ६(क) — authorized capital + per-share value + share count */
  {
    token: 'AUTHORIZED_CAPITAL',
    find: 'रू.५०,००,०००/– (रू. पच्चास लाख)',
    fromField: 'authorized_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू.{value}/– (रू. {value|words})'
  },
  {
    token: 'NOMINAL_VALUE_FULL',
    find: 'रु. १००/– (रू. एक सय रुपैयाँ)',
    fromField: 'nominal_value',
    valueTransform: 'nepaliGroup',
    template: 'रु. {value}/– (रू. {value|words} रुपैयाँ)'
  },
  {
    token: 'AUTHORIZED_SHARES',
    find: '५०,००० – पच्चास हजार )',
    fromField: 'authorized_shares',
    valueTransform: 'nepaliGroup',
    template: '{value} – {value|words} )'
  },
  /* दफा ६(ख) — issued capital */
  {
    token: 'ISSUED_CAPITAL',
    find: 'रू.५०,००,०००/– (रू. पच्चास लाख )रुपैया',
    fromField: 'issued_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू.{value}/– (रू. {value|words} )रुपैया'
  },
  /* दफा ६(ग) — paid-up capital agreed by founders */
  {
    token: 'PAID_UP_CAPITAL',
    find: 'रू. ५०,००,०००/– (रू पच्चास लाख )',
    fromField: 'paid_up_capital',
    valueTransform: 'nepaliGroup',
    template: 'रू. {value}/– (रू {value|words} )'
  },
  /* AOA नियम ५ — nominal value (compact spelling रु.१००/-) */
  {
    token: 'NOMINAL_VALUE_A5',
    find: 'रु.१००/-',
    fromField: 'nominal_value',
    valueTransform: 'nepaliGroup',
    template: 'रु.{value}/-'
  },
  /* MOA दफा १० — maximum shareholder count */
  {
    token: 'MAX_SHAREHOLDERS',
    find: 'संख्या २५ भन्दा',
    fromField: 'max_shareholders',
    valueTransform: 'nepaliDigits',
    template: 'संख्या {value} भन्दा'
  },
  /* AOA नियम १० — minimum shares to be a founder */
  {
    token: 'FOUNDER_MIN_SHARES',
    find: 'पच्चीस सय कित्ता',
    fromField: 'founder_min_shares',
    valueTransform: 'nepaliWords',
    template: '{value} कित्ता'
  },
  /* AOA नियम २८(२) — board size (derived from directors list) */
  {
    token: 'BOARD_SIZE',
    find: 'दुई (२) जनाको',
    fromField: 'board_size',
    valueTransform: 'neCountParens',
    template: '{value} जनाको'
  },
  /* AOA नियम २९ — minimum shares to be a director */
  {
    token: 'DIRECTOR_MIN_SHARES',
    find: 'एक हजार कित्ता',
    fromField: 'director_min_shares',
    valueTransform: 'nepaliWords',
    template: '{value} कित्ता'
  },
  /* AOA नियम २८(६) — the first board of directors */
  {
    token: 'DIRECTORS',
    find: 'क) अनुप श्रेष्ठ',
    fromField: 'directors',
    repeatMode: 'listBlock',
    founderNameColumn: 'name_ne',
    blockFind: ['क) अनुप श्रेष्ठ', 'ख) सुक वहादुर वि.क.']
  },
  /* founder/shareholder tables — MOA दफा १६ + AOA नियम ५३ */
  {
    token: 'FOUNDER_TABLE',
    find: '१. नामः  अनुप श्रेष्ठ',
    fromField: 'shareholders',
    repeatMode: 'tableRows',
    tableHeaderFind: 'संस्थापकको नाम, ठेगाना र सहिछाप',
    sampleRowFind: '१. नामः  अनुप श्रेष्ठ',
    cellTemplates: [
      { find: '१. नामः  अनुप श्रेष्ठ', template: '{i}. नामः  {name_ne}' },
      { find: 'ठेगानाः  चितवन जिल्ला, भरतपुर म.न.पा.- १८', template: 'ठेगानाः  {address}' },
      { find: 'कर्ण वहादुर श्रेष्ठ', template: '{father_husband_name}' },
      { find: 'नागरीकता नं. १२२०/०४४', template: 'नागरीकता नं. {citizenship_no}' },
      { find: 'जिल्लाः- चितवन', template: 'जिल्लाः- {citizenship_district}' },
      { find: '२५,००० थान', template: '{shares_subscribed|group} थान' },
      /* witness column — left blank (for hand signing) when empty.
         name + surname print together as the witness's full name in
         the "साक्षीको नाम,थर,ठेगाना र सहीछाप" column. */
      { find: 'नामः- ', template: 'नामः- {witness_name} {witness_surname}', optional: true },
      { find: 'ठेगानाः-', template: 'ठेगानाः- {witness_address}', optional: true },
      { find: 'जिल्ला, ', template: 'जिल्ला, {witness_district}', optional: true }
    ],
    cellInserts: [
      {
        cell: 5, paragraph: 2, sourceCell: 2, sourceParagraph: 2,
        template: 'नागरीकता नं. {witness_citizenship_no}',
        requiredAny: ['witness_citizenship_no']
      },
      {
        cell: 5, paragraph: 3, sourceCell: 2, sourceParagraph: 3,
        template: 'जिल्लाः- {witness_district}',
        requiredAny: ['witness_district']
      }
    ],
    sumSharesField: 'paid_up_shares',
    sharesColumn: 'shares_subscribed'
  },
  /* मस्यौदाकार — drafter (advocate) name, MOA + AOA */
  {
    token: 'DRAFTED_BY',
    find: 'लक्ष्मी गौली',
    fromField: 'drafted_by_name',
    valueTransform: 'stripAdvocatePrefix',
    occurrences: 'all'
  },
  {
    token: 'DRAFTED_BY_LICENSE',
    find: 'प्र.प.नं. १५४२६',
    fromField: 'drafted_by_license',
    valueTransform: 'nepaliDigits',
    template: 'प्र.प.नं. {value}',
    occurrences: 'all'
  },
  /* इति … सुभम् । — registration date line, MOA + AOA */
  {
    token: 'REGISTRATION_DATE',
    find: 'इति सम्वत् २०८० साल ……….. महिना .. गते .. रोज  सुभम् ।',
    fromField: 'registration_date',
    valueTransform: 'none',
    template: 'इति सम्वत् {value|bsYear} साल {value|bsMonthName} महिना {value|bsDay} गते {value|roj} रोज सुभम् ।',
    occurrences: 'all'
  }
];

/* ═══════════════════════════════════════════════════════════════
   2 — THE VISITOR FORM (exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */
/** Build the MOA & AOA form spec. `bindings` overrides the master
 *  binding set WITHOUT touching the form fields — the single-company
 *  variant (seed-moa-aoa-single.ts) reuses this builder so BOTH
 *  templates present the byte-identical Parties Details form and only
 *  the underlying master Word file (and its bindings) differ. */
function buildMoaAoaSpec(
  sha256: string,
  referenceKey: string | null,
  masterKey: string = MASTER_KEY,
  bindings: MasterBinding[] = MOA_AOA_BINDINGS
): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिस्ट्रारको कार्यालय',
    docType: 'moa',
    language: 'ne',
    sections: [
      { id: 'identity', title: { en: 'Company identity', ne: 'कम्पनीको परिचय' }, step: 1 },
      { id: 'capital', title: { en: 'Capital details', ne: 'पूँजी विवरण' }, step: 1 },
      { id: 'objectives', title: { en: 'Company objectives', ne: 'कम्पनीको उद्देश्य' }, step: 1 },
      { id: 'shareholders', title: { en: 'Founders / shareholders & witnesses', ne: 'संस्थापक / शेयरधनी र साक्षी' }, step: 2 },
      { id: 'sole_founder', title: { en: 'Sole promoter & witness (single company)', ne: 'एकल संस्थापक र साक्षी (एकल कम्पनी)' }, step: 2 },
      { id: 'directors', title: { en: 'Directors (first board)', ne: 'संचालक (प्रथम संचालक समिति)' }, step: 2 },
      { id: 'legal', title: { en: 'Drafter & legal details', ne: 'मस्यौदाकार तथा कानूनी विवरण' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — identity ─────────────────────────────── */
      {
        key: 'company_name_ne', type: 'text', required: true, section: 'identity', step: 1, colSpan: 2,
        label: { ne: 'कम्पनीको नाम (नेपालीमा)', en: 'Company name (Nepali)' },
        placeholder: { ne: 'एभरेष्ट टेक्नोलोजी प्रा.लि.', en: 'एभरेष्ट टेक्नोलोजी प्रा.लि.' },
        help: { ne: 'प्रवन्धपत्र र नियमावलीका हरेक ठाउँमा यही नाम छापिन्छ।', en: 'This exact name prints everywhere in the MOA and AOA.' }
      },
      {
        key: 'company_name_en', type: 'text', required: true, section: 'identity', step: 1, colSpan: 2,
        label: { ne: 'कम्पनीको नाम (अंग्रेजीमा)', en: 'Company name (English)' },
        placeholder: { ne: 'Everest Technology Pvt. Ltd.', en: 'Everest Technology Pvt. Ltd.' }
      },
      {
        key: 'company_type', type: 'dropdown', required: true, section: 'identity', step: 1,
        label: { ne: 'कम्पनीको किसिम', en: 'Company type' },
        defaultValue: 'private_limited',
        help: { ne: 'दर्ता गरिने कम्पनीको किसिम छान्नुहोस्।', en: 'Choose the type of company being registered.' },
        options: [
          { value: 'private_limited', label: { ne: 'प्राइभेट लिमिटेड कम्पनी', en: 'Private Limited Company' } },
          { value: 'public', label: { ne: 'सार्वजनिक कम्पनी', en: 'Public Company' } },
          { value: 'non_profit', label: { ne: 'गैर-नाफामुखी कम्पनी', en: 'Non-Profit Company' } },
          { value: 'foreign', label: { ne: 'विदेशी कम्पनी', en: 'Foreign Company' } }
        ]
      },
      {
        key: 'province', type: 'dropdown', required: true, section: 'identity', step: 1,
        label: { ne: 'प्रदेश', en: 'Province' },
        options: [
          { value: 'कोशी प्रदेश', label: { ne: 'कोशी प्रदेश', en: 'Koshi' } },
          { value: 'मधेश प्रदेश', label: { ne: 'मधेश प्रदेश', en: 'Madhesh' } },
          { value: 'बागमती प्रदेश', label: { ne: 'बागमती प्रदेश', en: 'Bagmati' } },
          { value: 'गण्डकी प्रदेश', label: { ne: 'गण्डकी प्रदेश', en: 'Gandaki' } },
          { value: 'लुम्बिनी प्रदेश', label: { ne: 'लुम्बिनी प्रदेश', en: 'Lumbini' } },
          { value: 'कर्णाली प्रदेश', label: { ne: 'कर्णाली प्रदेश', en: 'Karnali' } },
          { value: 'सुदूरपश्चिम प्रदेश', label: { ne: 'सुदूरपश्चिम प्रदेश', en: 'Sudurpaschim' } }
        ]
      },
      {
        key: 'district', type: 'dropdown', geoOptions: 'district', required: true, section: 'identity', step: 1,
        label: { ne: 'जिल्ला', en: 'District' },
        help: {
          ne: 'छानिएको प्रदेशका जिल्लाहरू मात्र देखिन्छन्।',
          en: 'Only the districts of the selected province are listed.'
        }
      },
      {
        key: 'municipality', type: 'dropdown', geoOptions: 'municipality', required: true, section: 'identity', step: 1,
        label: { ne: 'महानगरपालिका / नगरपालिका / गाउँपालिका', en: 'Municipality / Rural Municipality' },
        help: {
          ne: 'छानिएको जिल्लाका स्थानीय तहहरू मात्र देखिन्छन्।',
          en: 'Only the local units of the selected district are listed.'
        }
      },
      {
        key: 'ward_no', type: 'text', required: true, section: 'identity', step: 1,
        label: { ne: 'वडा नम्बर', en: 'Ward number' },
        placeholder: { ne: '१०', en: '10' }
      },
      {
        key: 'street_tole', type: 'text', section: 'identity', step: 1,
        label: { ne: 'टोल / सडक (ऐच्छिक)', en: 'Street / Tole (optional)' }
      },
      {
        key: 'registered_address_ne', type: 'text', required: true, section: 'identity', step: 1, colSpan: 3,
        label: { ne: 'रजिष्टर्ड कार्यालयको पूरा ठेगाना (दफा २ मा छापिने)', en: 'Full registered office address (printed in Clause 2)' },
        help: {
          ne: 'प्रदेश, जिल्ला, नगरपालिका र वडा बमोजिम स्वतः तयार हुन्छ — आवश्यक परे मिलाउन सक्नुहुन्छ।',
          en: 'Auto-composed from province, district, municipality and ward — edit if needed.'
        },
        derivedFrom: {
          op: 'template',
          template: '{province}, {district} जिल्ला, {municipality} - {ward_no}',
          nepaliDigitKeys: ['ward_no']
        }
      },
      {
        key: 'registration_date', type: 'date', required: true, section: 'identity', step: 1, dateMode: 'bs',
        label: { ne: 'दर्ता सम्बन्धी मिति (वि.सं.)', en: 'Registration-related date (BS)' },
        help: { ne: 'प्रवन्धपत्र र नियमावलीको अन्तिम "इति सम्वत् …" लाइनमा छापिन्छ।', en: 'Prints in the final "इति सम्वत् …" line of both documents.' }
      },
      /* ── Step 1 — objectives ───────────────────────────── */
      {
        key: 'objectives', type: 'objectives', required: true, section: 'objectives', step: 1, colSpan: 3,
        label: { ne: 'कम्पनीको उद्देश्य (दफा ४)', en: 'Company objectives (Clause 4)' },
        help: {
          ne: 'व्यवसायको वर्ग छानेर तयार उद्देश्य लिन सक्नुहुन्छ, आफैं पनि लेख्न सक्नुहुन्छ। छानेका उद्देश्य प्रवन्धपत्रको दफा ४ मा क) ख) ग) … क्रममा छापिन्छन्।',
          en: 'Pick a ready-made objective collection by business category and/or write your own — selected objectives print as क) ख) ग) … in Clause 4 of the Memorandum.'
        }
      },
      /* ── Step 1 — capital details (moved from Step 2) ─── */
      {
        key: 'authorized_capital', type: 'currency', required: true, section: 'capital', step: 1,
        label: { ne: 'अधिकृत पूँजी (रु.)', en: 'Authorized capital (NPR)' },
        help: { ne: 'दफा ६(क) मा छापिन्छ।', en: 'Printed in Clause 6(क).' },
        validation: { min: 1 }
      },
      {
        key: 'issued_capital', type: 'currency', required: true, section: 'capital', step: 1,
        label: { ne: 'तत्काल जारी गर्ने पूँजी (रु.)', en: 'Issued capital (NPR)' },
        help: { ne: 'दफा ६(ख) मा छापिन्छ।', en: 'Printed in Clause 6(ख).' },
        validation: { min: 1 }
      },
      {
        key: 'paid_up_capital', type: 'currency', required: true, section: 'capital', step: 1,
        label: { ne: 'संस्थापकले चुक्ता गर्न कबुल गरेको पूँजी (रु.)', en: 'Paid-up capital agreed by founders (NPR)' },
        help: { ne: 'दफा ६(ग) मा छापिन्छ — संस्थापकको शेयर यही रकम बाझ्नुपर्छ।', en: 'Printed in Clause 6(ग) — shareholder shares must add up to this.' },
        validation: { min: 1 }
      },
      {
        key: 'nominal_value', type: 'currency', required: true, section: 'capital', step: 1,
        label: { ne: 'प्रति शेयर अंकित मूल्य (रु.)', en: 'Nominal value per share (NPR)' },
        help: { ne: 'दफा ६(क) र नियमावलीको नियम ५ मा छापिन्छ।', en: 'Printed in Clause 6(क) and Article 5.' },
        validation: { min: 1 }
      },
      {
        key: 'share_type', type: 'dropdown', required: true, section: 'capital', step: 1,
        label: { ne: 'शेयरको किसिम', en: 'Share type' },
        defaultValue: 'ordinary',
        options: [{ value: 'ordinary', label: { ne: 'साधारण शेयर मात्र', en: 'Ordinary shares only' } }],
        help: { ne: 'नियमावलीका नियम ७–९ अनुसार साधारण शेयर मात्र रहनेछ।', en: 'Per Articles 7–9 only ordinary shares are issued.' }
      },
      {
        key: 'authorized_shares', type: 'number', required: true, section: 'capital', step: 1,
        label: { ne: 'कुल अधिकृत शेयर संख्या', en: 'Total authorized shares' },
        help: { ne: 'अधिकृत पूँजी ÷ अंकित मूल्य — स्वतः गणना।', en: 'Authorized capital ÷ nominal value — computed automatically.' },
        derivedFrom: { op: 'divide', field: 'authorized_capital', byField: 'nominal_value' }
      },
      {
        key: 'issued_shares', type: 'number', section: 'capital', step: 1,
        label: { ne: 'कुल जारी शेयर संख्या', en: 'Total issued shares' },
        derivedFrom: { op: 'divide', field: 'issued_capital', byField: 'nominal_value' }
      },
      {
        key: 'paid_up_shares', type: 'number', required: true, section: 'capital', step: 1,
        label: { ne: 'कुल चुक्ता शेयर संख्या', en: 'Total paid-up shares' },
        help: { ne: 'चुक्ता पूँजी ÷ अंकित मूल्य — संस्थापकको शेयर योग यही बराबर हुनुपर्छ।', en: 'Paid-up capital ÷ nominal value — shareholder shares must sum to this.' },
        derivedFrom: { op: 'divide', field: 'paid_up_capital', byField: 'nominal_value' }
      },
      /* ── Step 2 — shareholders + witnesses (multiple companies) ── */
      {
        key: 'shareholders', type: 'repeating_table', required: true, section: 'shareholders', step: 2, colSpan: 3,
        visibleWhen: { field: 'entity_mode', notEquals: 'single' },
        label: { ne: 'संस्थापक / शेयरधनी विवरण (तालिका)', en: 'Founder / shareholder details (table)' },
        help: {
          ne: 'मूल कागजातकै छ-कोटि तालिकामा — नाम, ठेगाना, बाबु/पतिको नाम, नागरिकता, लिन कबुल गरेको शेयर र साक्षी — छापिन्छ। साक्षी खाली छोड्दा हस्ताक्षर ठाउँ खाली नै रहन्छ।',
          en: 'Prints in the original six-column table — name, address, father/husband, citizenship, subscribed shares and witness. Leave witness blank to keep signature spaces empty.'
        },
        defaultValue: [
          {
            name_ne: '', name_en: '', father_husband_name: '', address: '',
            citizenship_no: '', citizenship_district: '', shares_subscribed: '',
            witness_name: '', witness_surname: '', witness_address: '', witness_district: '', witness_citizenship_no: ''
          }
        ],
        tableColumns: [
          { key: 'name_ne', label: { ne: 'पूरा नाम (नेपाली)', en: 'Full name (Nepali)' }, type: 'text', required: true },
          { key: 'name_en', label: { ne: 'नाम (अंग्रेजी)', en: 'Name (English)' }, type: 'text' },
          { key: 'father_husband_name', label: { ne: 'बाबु / पतिको नाम', en: "Father's / husband's name" }, type: 'text', required: true },
          { key: 'address', label: { ne: 'ठेगाना', en: 'Address' }, type: 'text', required: true },
          { key: 'citizenship_no', label: { ne: 'ना.प्र.प.नं.', en: 'Citizenship no.' }, type: 'text', required: true },
          { key: 'citizenship_district', label: { ne: 'नागरिकता जिल्ला', en: 'Citizenship district' }, type: 'text', required: true },
          { key: 'shares_subscribed', label: { ne: 'लिन कबुल गरेको शेयर', en: 'Subscribed shares' }, type: 'number', required: true },
          { key: 'witness_name', label: { ne: 'साक्षीको नाम', en: 'Witness name' }, type: 'text' },
          { key: 'witness_surname', label: { ne: 'साक्षीको थर', en: 'Witness surname' }, type: 'text' },
          { key: 'witness_address', label: { ne: 'साक्षीको ठेगाना', en: 'Witness address' }, type: 'text' },
          { key: 'witness_district', label: { ne: 'साक्षीको जिल्ला', en: 'Witness district' }, type: 'text' },
          { key: 'witness_citizenship_no', label: { ne: 'साक्षीको ना.प्र.प.नं.', en: 'Witness citizenship no.' }, type: 'text' }
        ]
      },
      /* ── Step 2 — sole promoter (single company) ──────── */
      {
        key: 'sole_founder_name', type: 'text', required: true, section: 'sole_founder', step: 2, colSpan: 2,
        label: { ne: 'एकल संस्थापकको पूरा नाम', en: 'Sole founder — full name' },
        placeholder: { ne: 'अनुप श्रेष्ठ', en: 'Anup Shrestha' },
        help: {
          ne: 'एकल कम्पनी भएकाले यही एक जना संस्थापक मूल कागजातको संस्थापक तालिकामा छापिन्छ।',
          en: 'Single company — this sole founder prints in the official founder table.'
        },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_founder_father', type: 'text', required: true, section: 'sole_founder', step: 2,
        label: { ne: 'बाबु / पतिको नाम', en: "Father's / husband's name" },
        placeholder: { ne: 'कर्ण बहादुर श्रेष्ठ', en: 'Karna Bahadur Shrestha' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_founder_address', type: 'text', required: true, section: 'sole_founder', step: 2,
        label: { ne: 'ठेगाना', en: 'Address' },
        placeholder: { ne: 'काठमाडौं म.न.पा. - १०', en: 'Kathmandu - 10' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_founder_citizenship_no', type: 'text', required: true, section: 'sole_founder', step: 2,
        label: { ne: 'ना.प्र.प.नं. / दर्ता नं.', en: 'Citizenship / registration no.' },
        placeholder: { ne: '१२२०/०४४', en: '1220/044' },
        help: { ne: 'संस्थापक व्यक्ति हो भने नागरिकता नं., कम्पनी हो भने दर्ता नं.', en: 'Citizenship no. for a person, registration no. for a company.' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_founder_citizenship_district', type: 'text', required: true, section: 'sole_founder', step: 2,
        label: { ne: 'नागरिकता / दर्ता जिल्ला', en: 'Citizenship / registration district' },
        placeholder: { ne: 'काठमाडौं', en: 'Kathmandu' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_founder_shares', type: 'number', required: true, section: 'sole_founder', step: 2,
        label: { ne: 'लिन कबुल गरेको शेयर (कित्ता)', en: 'Subscribed shares' },
        help: { ne: 'चुक्ता शेयर संख्यासँगै मिल्नुपर्छ (दफा ६ग)।', en: 'Must match the total paid-up shares (Clause ६ग).' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      /* ── Step 2 — sole company's witness (single mode) ────
         Optional: prints in the साक्षी column of BOTH founder tables
         (MOA दफा १५ + AOA नियम २१) as "नामः- {name} {surname}" /
         "ठेगानाः- {address}" next to the sole founder — the wizard
         sync maps these into the one shareholders row the master
         tableRows binding renders. Blank → signature space stays
         blank for hand signing. */
      {
        key: 'sole_witness_name', type: 'text', section: 'sole_founder', step: 2,
        label: { ne: 'साक्षीको नाम', en: 'Witness name' },
        placeholder: { ne: 'राम', en: 'Ram' },
        help: {
          ne: 'साक्षीको नाम, थर र ठेगाना संस्थापक तालिकाको साक्षी खण्डमा छापिन्छन्। खाली छोड्दा हस्ताक्षर गर्ने ठाउँ खाली नै रहन्छ।',
          en: 'The witness name, surname and address print in the witness column of the founder table. Leave blank to keep the signature space empty.'
        },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_witness_surname', type: 'text', section: 'sole_founder', step: 2,
        label: { ne: 'साक्षीको थर', en: 'Witness surname' },
        placeholder: { ne: 'कार्की', en: 'Karki' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_witness_address', type: 'text', section: 'sole_founder', step: 2, colSpan: 2,
        label: { ne: 'साक्षीको ठेगाना', en: 'Witness address' },
        placeholder: { ne: 'काठमाडौं म.न.पा. - १०, बानेश्वर', en: 'Kathmandu - 10, Baneshwor' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_witness_citizenship_no', type: 'text', section: 'sole_founder', step: 2,
        label: { ne: 'साक्षीको ना.प्र.प.नं.', en: 'Witness citizenship no.' },
        placeholder: { ne: '२७-०१-७०-०१२३४', en: '27-01-70-01234' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      {
        key: 'sole_witness_district', type: 'text', section: 'sole_founder', step: 2,
        label: { ne: 'साक्षीको जिल्ला', en: 'Witness district' },
        placeholder: { ne: 'काठमाडौं', en: 'Kathmandu' },
        visibleWhen: { field: 'entity_mode', equals: 'single' }
      },
      /* ── Step 2 — directors ────────────────────────────── */
      {
        key: 'directors', type: 'repeating_table', required: true, section: 'directors', step: 2, colSpan: 3,
        label: { ne: 'संचालक विवरण (नियम २८)', en: 'Director details (Article 28)' },
        help: {
          ne: 'प्रथम वार्षिक साधारणसभा नभएसम्मको प्रथम संचालक समिति — नियमावलीको नियम २८(६) मा क) ख) ग) क्रममा छापिन्छ। संचालक शेयरधनी हुनैपर्छ (नियम ३०)।',
          en: 'The first board until the first AGM — prints as क) ख) ग) under Article 28(६). Directors must be shareholders (Article 30).'
        },
        defaultValue: [{ name_ne: '', address: '', citizenship_no: '', citizenship_district: '' }],
        tableColumns: [
          { key: 'name_ne', label: { ne: 'संचालकको नाम', en: 'Director name' }, type: 'text', required: true },
          { key: 'address', label: { ne: 'ठेगाना', en: 'Address' }, type: 'text', required: true },
          { key: 'citizenship_no', label: { ne: 'ना.प्र.प.नं.', en: 'Citizenship no.' }, type: 'text', required: true },
          { key: 'citizenship_district', label: { ne: 'नागरिकता जिल्ला', en: 'Citizenship district' }, type: 'text', required: true }
        ]
      },
      /* ── Step 3 — drafter + legal ──────────────────────── */
      {
        key: 'board_size', type: 'number', required: true, section: 'legal', step: 3,
        label: { ne: 'संचालक समितिको संख्या', en: 'Board size' },
        help: { ne: 'संचालक सूचीबाट स्वतः गणना (नियम २८(२))।', en: 'Derived from the directors list (Article 28(२)).' },
        derivedFrom: { op: 'countRows', rowsField: 'directors' }
      },
      {
        key: 'drafted_by_name', type: 'text', required: true, section: 'legal', step: 3,
        label: { ne: 'मस्यौदाकार अधिवक्ताको नाम', en: 'Drafter (advocate) name' },
        placeholder: { ne: 'राम प्रसाद शर्मा', en: 'Ram Prasad Sharma' },
        help: { ne: 'प्रवन्धपत्र र नियमावलीको मस्यौदाकार खण्डमा छापिन्छ।', en: 'Prints in the मस्यौदाकार section of both documents.' }
      },
      {
        key: 'drafted_by_license', type: 'text', required: true, section: 'legal', step: 3,
        label: { ne: 'अधिवक्ताको प्र.प.नं.', en: "Advocate's license no." },
        placeholder: { ne: '१५४२६', en: '15426' }
      },
      {
        key: 'founder_min_shares', type: 'number', required: true, section: 'legal', step: 3,
        label: { ne: 'संस्थापक हुन लिनुपर्ने न्यूनतम शेयर (कित्ता)', en: 'Minimum shares to be a founder' },
        help: { ne: 'नियमावलीको नियम १० मा छापिन्छ (मूल कागजात: २५००)।', en: 'Printed in Article 10 (original: 2,500).' },
        defaultValue: 2500,
        validation: { min: 1 }
      },
      {
        key: 'director_min_shares', type: 'number', required: true, section: 'legal', step: 3,
        label: { ne: 'संचालक हुन लिनुपर्ने न्यूनतम शेयर (कित्ता)', en: 'Minimum shares to be a director' },
        help: { ne: 'नियमावलीको नियम २९ मा छापिन्छ (मूल कागजात: १०००)।', en: 'Printed in Article 29 (original: 1,000).' },
        defaultValue: 1000,
        validation: { min: 1 }
      },
      {
        key: 'max_shareholders', type: 'number', required: true, section: 'legal', step: 3,
        label: { ne: 'शेयरधनीको अधिकतम संख्या', en: 'Maximum number of shareholders' },
        help: { ne: 'प्रवन्धपत्रको दफा १० मा छापिन्छ (मूल कागजात: २५)।', en: 'Printed in Clause 10 (original: 25).' },
        defaultValue: 25,
        validation: { min: 1 }
      }
    ],
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original Word file (प्रवन्धपत्र + नियमावली, Companies Act 2063).',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल वर्ड फाइलबाटै तयार हुन्छ (प्रवन्धपत्र + नियमावली, कम्पनी ऐन २०६३)।'
    },
    masterDocx: {
      r2Key: masterKey,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings
    }
  });
}

export { buildMoaAoaSpec };

/* ═══════════════════════════════════════════════════════════════
   3 — OBJECTIVE LIBRARY SEED DATA (17 business categories)
   ═══════════════════════════════════════════════════════════════ */
const OBJECTIVE_LIBRARY: Array<{
  slug: string; title_ne: string; title_en: string; icon: string;
  description_ne?: string; description_en?: string;
  items: string[];
}> = [
  {
    slug: 'hotel', title_ne: 'होटल तथा आतिथ्य', title_en: 'Hotel and Hospitality', icon: 'building',
    description_ne: 'होटल सञ्चालनसँग सम्बन्धित पूरा उद्देश्य सङ्ग्रह', description_en: 'Complete objective collection for hotel operation',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई विभिन्न श्रेणीका होटलहरू स्थापना, सञ्चालन, विस्तार तथा व्यवस्थापन गर्ने ।',
      'होटल अन्तर्गत आवास, खानपान, सम्मेलन, भोज, बिहे, ब्रेकफास्ट, लन्च, डिनर तथा अन्य सम्बन्धित सेवाहरू सञ्चालन गर्ने ।',
      'पर्यटकीय क्षेत्रमा सम्बन्धित निकायबाट अनुमति लिई होटल, रिसोर्ट, लज, गेस्ट हाउस, होमस्टे तथा रेस्टुरेन्ट सञ्चालन गर्ने ।',
      'होटल व्यवसायका लागि आवश्यक जग्गा, भवन, सवारी साधन, उपकरण तथा मर्मत सामग्री खरिद, भाडामा लिने वा बेचबिखन गर्ने ।',
      'होटल तथा आतिथ्य सेवाका लागि आवश्यक जनशक्ति उत्पादन, तालिम तथा परामर्श सेवा सञ्चालन गर्ने ।',
      'देश तथा विदेशमा होटल व्यवसायको प्रचारप्रसार, विपणन तथा व्यवस्थापनसम्बन्धी कार्यहरू गर्ने ।'
    ]
  },
  {
    slug: 'restaurant', title_ne: 'रेस्टुरेन्ट तथा क्याफे', title_en: 'Restaurant and Café', icon: 'utensils',
    items: [
      'प्रचलित कानून बमोजिम अनुमति लिई विभिन्न किसिमका रेस्टुरेन्ट, क्याफे, बेकरी, फास्टफुड तथा खानपान संस्था सञ्चालन गर्ने ।',
      'नेपाली, महादेशीय, चिनियाँ, कन्टिनेन्टल लगायत विभिन्न प्रकारका खाना परिकार उत्पादन, बिक्रीवितरण तथा बाहिर लैजाने (डेलिभरी) सेवा गर्ने ।',
      'खानपान व्यवसायका लागि आवश्यक कच्चा पदार्थ, उपकरण तथा सामग्री खरिद, आयात तथा बेचबिखन गर्ने ।',
      'भोज, बिहे, जन्मदिन, समारोह तथा अन्य उत्सवका लागि क्याटरिङ सेवा सञ्चालन गर्ने ।',
      'रेस्टुरेन्ट तथा क्याफे व्यवसाय विस्तारका लागि शाखा स्थापना, फ्रेन्चाइज दिने तथा व्यवस्थापन सेवा गर्ने ।'
    ]
  },
  {
    slug: 'tourism', title_ne: 'पर्यटन तथा यात्रा', title_en: 'Tourism and Travel', icon: 'map',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई ट्राभल एजेन्सी, टुर अपरेटर तथा पर्यटन सेवा व्यवसाय सञ्चालन गर्ने ।',
      'स्थानीय तथा विदेशी पर्यटकहरूका लागि हिमालय आरोहण, ट्रेकिङ, पदयात्रा, जंगल सफारी, राफ्टिङ लगायतका साहसिक तथा पर्यटन क्रियाकलाप सञ्चालन गर्ने ।',
      'हवाई, सडक तथा रेल यातायातको टिकट बुकिङ, होटल रिजर्भेसन, भिसा प्रोसेसिङ तथा यात्रा व्यवस्थापनका सेवा दिने ।',
      'पर्यटन क्षेत्रको प्रचारप्रसार, गन्तव्य विकास, सांस्कृतिक संरक्षण तथा इकोटुरिजम सम्बन्धी कार्यक्रम सञ्चालन गर्ने ।',
      'पर्यटन सेवाका लागि आवश्यक सवारी साधन, उपकरण, जग्गा, भवन खरिद, भाडामा लिने तथा व्यवस्थापन गर्ने ।',
      'तालिम, परामर्श तथा जनशक्ति विकासका कार्यक्रम सञ्चालन गरी पर्यटन क्षेत्रको विकासमा सहयोग पुर्‍याउने ।'
    ]
  },
  {
    slug: 'trading', title_ne: 'व्यापार तथा थोक विक्री', title_en: 'Trading and Wholesale', icon: 'package',
    items: [
      'प्रचलित कानून बमोजिम आयात निर्यात तथा घरेलु व्यापार गर्ने, थोक तथा खुद्रा रूपमा विभिन्न औद्योगिक, कृषिजन्य, घरायसी तथा उपभोग्य वस्तुहरूको कारोबार गर्ने ।',
      'विभिन्न प्रकारका औद्योगिक कच्चा पदार्थ, मेसिनरी तथा सप्लाई सामग्री खरिद, बिक्री, आयात तथा निर्यात गर्ने ।',
      'नेपाल सरकार, नेपाल राष्ट्र बैंक तथा सम्बन्धित निकायबाट अनुमति लिई विदेशबाट वस्तु आयात गर्ने तथा विदेशमा निर्यात गर्ने ।',
      'व्यापारिक कारोबारका लागि गोदाम, भण्डार, पसल, कार्यालय तथा शोरूम भाडामा लिने वा स्वामित्वमा लिने ।',
      'माथि उल्लिखित कार्यहरूका लागि आवश्यक सवारी साधन, उपकरण तथा अन्य सम्पत्ति खरिद, विक्री तथा व्यवस्थापन गर्ने ।'
    ]
  },
  {
    slug: 'retail', title_ne: 'खुद्रा तथा डिपार्टमेन्ट स्टोर', title_en: 'Retail and Department Store', icon: 'cart',
    items: [
      'प्रचलित कानून बमोजिम विभिन्न प्रकारका डिपार्टमेन्ट स्टोर, सुपरमार्केट, खुद्रा पसल तथा शोरूम स्थापना तथा सञ्चालन गर्ने ।',
      'उपभोग्य तथा अन्य दैनिक जीवनमा आवश्यक वस्तुहरू — खाद्यान्न, पोशाक, घरायसी सामान, इलेक्ट्रोनिक्स लगायत — खरिद, बिक्री तथा वितरण गर्ने ।',
      'खुद्रा व्यापार विस्तारका लागि शाखा, फ्रेन्चाइज तथा चेन स्टोर स्थापना तथा सञ्चालन गर्ने ।',
      'ग्राहक सेवा, घरमै पुर्‍याउने (होम डेलिभरी), अनलाइन बिक्री तथा अन्य आधुनिक व्यापारिक सेवा सञ्चालन गर्ने ।',
      'व्यापारका लागि आवश्यक भवन, गोदाम, सवारी साधन तथा उपकरण खरिद, भाडामा लिने वा बेचबिखन गर्ने ।'
    ]
  },
  {
    slug: 'it-software', title_ne: 'सूचना प्रविधि तथा सफ्टवेयर', title_en: 'IT and Software', icon: 'monitor',
    items: [
      'प्रचलित कानून बमोजिम सफ्टवेयर तथा हार्डवेयर सम्बन्धी अनुसन्धान, विकास, उत्पादन, परीक्षण तथा व्यवस्थापनका कार्य गर्ने ।',
      'वेबसाइट, वेब एप्लिकेसन, मोबाइल एप्लिकेसन, डिजाइन, होस्टिङ तथा डोमेन सेवा विकास र सञ्चालन गर्ने ।',
      'कम्प्युटर, सूचना प्रविधि, सञ्चार तथा सम्बन्धित उपकरण, सफ्टवेयर तथा सेवाहरूको बिक्री, वितरण, आयात निर्यात, मर्मत तथा सम्बन्धित सेवा गर्ने ।',
      'सूचना प्रविधिका क्षेत्रमा परामर्श, तालिम, जनशक्ति विकास तथा आउटसोर्सिङ सेवा सञ्चालन गर्ने ।',
      'डाटा प्रोसेसिङ, डाटा एन्ट्री, डिजिटल विपणन (डिजिटल मार्केटिङ), क्लाउड सेवा तथा अन्य इलेक्ट्रोनिक सेवा सञ्चालन गर्ने ।',
      'सूचना प्रविधि पार्क, सफ्टवेयर टेक्नोलोजी पार्क तथा अनुसन्धान केन्द्र स्थापना तथा सञ्चालन गर्ने ।'
    ]
  },
  {
    slug: 'consultancy', title_ne: 'परामर्श सेवा', title_en: 'Consultancy', icon: 'briefcase',
    items: [
      'व्यवस्थापन, लेखा, कर, वित्त, कानून, मानव संशाधन, इन्जिनियरिङ, पर्यावरण तथा अन्य क्षेत्रमा परामर्श सेवा प्रदान गर्ने ।',
      'संस्था, उद्योग, व्यापार तथा सरकारी निकायलाई गर्न लागेका परियोजनाको सम्भाव्यता अध्ययन, मूल्याङ्कन, अनुगमन तथा मध्यस्थता गर्ने ।',
      'प्रशिक्षण, तालिम, वर्कशप, सेमिनार तथा क्षमता विकासका कार्यक्रमहरू सञ्चालन गर्ने ।',
      'अनुसन्धान, सर्वेक्षण, अध्ययन, विश्लेषण तथा रिपोर्ट तयार गर्ने कार्य गर्ने ।',
      'माथि उल्लिखित सेवाहरूका लागि आवश्यक प्रकाशन, सफ्टवेयर, उपकरण तथा सामग्री विकास, खरिद तथा वितरण गर्ने ।'
    ]
  },
  {
    slug: 'education', title_ne: 'शिक्षा तथा तालिम', title_en: 'Education and Training', icon: 'book',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई विद्यालय, कलेज, शिक्षण संस्था, तालिम केन्द्र तथा अनुसन्धान केन्द्र स्थापना तथा सञ्चालन गर्ने ।',
      'प्राविधिक, व्यावसायिक तथा व्यवसायिक शिक्षा, तालिम, प्रशिक्षण तथा क्षमता विकासका कार्यक्रम सञ्चालन गर्ने ।',
      'शिक्षाका लागि आवश्यक पाठ्यपुस्तक, प्रकाशन, सन्दर्भ सामग्री, डिजिटल सामग्री तथा शैक्षिक उपकरण विकास, उत्पादन, खरिद तथा वितरण गर्ने ।',
      'अनलाइन शिक्षा, इ-लर्निङ प्लेटफर्म तथा दूरस्थ शिक्षण सेवा सञ्चालन गर्ने ।',
      'शिक्षक, प्रशिक्षक तथा विद्यार्थीहरूका लागि छात्रवृत्ति, आदानप्रदान, भ्रमण तथा विकास कार्यक्रमहरू सञ्चालन गर्ने ।'
    ]
  },
  {
    slug: 'agriculture', title_ne: 'कृषि तथा पशुपालन', title_en: 'Agriculture and Farming', icon: 'leaf',
    items: [
      'प्रचलित कानून बमोजिम आधुनिक व्यवसायिक कृषि खेती, बाली उत्पादन, बीज, बेर्ना, बाली संरक्षण तथा प्रशोधनका कार्य गर्ने ।',
      'फलफूल खेती, तरकारी खेती, फूल खेती, जडीबुटी खेती, कफी, चिया तथा अन्य नगदे बाली उत्पादन, प्रशोधन तथा बिक्रीवितरण गर्ने ।',
      'गाई, भैंसी, बाख्रा, बंगुर, कुखुरा, माछा तथा अन्य पशुपंक्षी पालन, उत्पादन, प्रशोधन तथा बिक्रीवितरण गर्ने ।',
      'कृषि उपज, दुग्ध उत्पादन, मासु उत्पादन, अण्डा तथा अन्य कृषिजन्य पदार्थको सङ्कलन, भण्डारण, प्याकेजिङ, प्रशोधन तथा बजारीकरण गर्ने ।',
      'कृषि औजार, उर्वरक, बीज, पशुआहार तथा कृषिका लागि आवश्यक सामग्रीको खरिद, बिक्री, आयात निर्यात तथा वितरण गर्ने ।',
      'कृषि प्रविधि, तालिम, परामर्श तथा कृषि विस्तार सेवा सञ्चालन गर्ने ।'
    ]
  },
  {
    slug: 'real-estate', title_ne: 'घरजग्गा व्यवसाय', title_en: 'Real Estate', icon: 'home',
    items: [
      'प्रचलित कानून बमोजिम जग्गा, घर, भवन तथा अन्य स्थिर सम्पत्तिको खरिद, बिक्री, ब्रोकरेज, व्यवस्थापन तथा परामर्श सेवा गर्ने ।',
      'आवासीय तथा व्यावसायिक भवन, अपार्टमेन्ट, कम्प्लेक्स तथा प्लटिङ विकास, निर्माण तथा बिक्रीवितरण गर्ने ।',
      'भवनहरू भाडामा दिने, लिने तथा सब-लिज गर्ने र जग्गा लिजमा लिने वा दिने कार्य गर्ने ।',
      'घरजग्गा कारोबारसम्बन्धी कानूनी, लेखा, मूल्याङ्कन (भ्यालुएसन) तथा प्राविधिक परामर्श सेवा दिने ।',
      'घरजग्गा व्यवसायका लागि आवश्यक सूचना, विज्ञापन, प्रचारप्रसार तथा विपणनका कार्य गर्ने ।'
    ]
  },
  {
    slug: 'construction', title_ne: 'निर्माण व्यवसाय', title_en: 'Construction', icon: 'hard-hat',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई भवन, सडक, पुल, इरिगेसन, जलविद्युत्, ढल, खानेपानी तथा अन्य पूर्वाधार निर्माणका कार्य गर्ने ।',
      'निर्माण सामग्री — गिट्टी, बालुवा, सिमेन्ट, फलाम, इँटा, स्टिल, इलेक्ट्रिकल तथा स्यानिटरी सामग्री — को खरिद, बिक्री, उत्पादन तथा आपूर्ति गर्ने ।',
      'निर्माणसम्बन्धी डिजाइन, इन्जिनियरिङ सेवा, परामर्श, अनुगमन तथा व्यवस्थापन सेवा प्रदान गर्ने ।',
      'निर्माण कार्यका लागि आवश्यक दक्ष जनशक्ति, उपकरण, मेसिनरी तथा सवारी साधनको व्यवस्था, भाडामा दिने तथा लिने कार्य गर्ने ।',
      'माथि उल्लिखित कार्यहरूका लागि आवश्यक जग्गा, भवन तथा अन्य सम्पत्ति खरिद, भाडामा लिने वा बेचबिखन गर्ने ।'
    ]
  },
  {
    slug: 'import-export', title_ne: 'आयात तथा निर्यात', title_en: 'Import and Export', icon: 'ship',
    items: [
      'प्रचलित कानून तथा नेपाल सरकारको नीति बमोजिम विभिन्न वस्तु तथा सेवाहरू विदेशबाट आयात गर्ने तथा विदेशमा निर्यात गर्ने ।',
      'नेपाल र भारत, चीन, तिब्बत तथा समुद्रपारका मुलुकहरूबीच हुने व्यापारिक कारोबार, ढुवानी तथा क्लियरिङ एजेन्सी सेवा गर्ने ।',
      'आयात निर्यात व्यापारका लागि आवश्यक गोदाम, कार्यालय, सवारी साधन तथा उपकरण खरिद, भाडामा लिने वा बेचबिखन गर्ने ।',
      'व्यापार सम्बन्धी परामर्श, दस्तावेज प्रशोधन, कन्सल्टेन्सी तथा एजेन्सी सेवा सञ्चालन गर्ने ।',
      'निर्यातयोग्य वस्तुको उत्पादन, प्रशोधन, प्याकेजिङ तथा गुणस्तर वृद्धिका कार्य गर्ने ।'
    ]
  },
  {
    slug: 'manufacturing', title_ne: 'उत्पादन तथा उद्योग', title_en: 'Manufacturing and Industry', icon: 'factory',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई विभिन्न प्रकारका उद्योग, कारखाना, प्रोसेसिङ तथा निर्माण उद्योग स्थापना, सञ्चालन तथा व्यवस्थापन गर्ने ।',
      'औद्योगिक उत्पादनका लागि आवश्यक कच्चा पदार्थ, मेसिनरी, उपकरण तथा प्याकेजिङ सामग्री खरिद, आयात तथा आपूर्ति गर्ने ।',
      'उत्पादित वस्तुहरूको भण्डारण, ढुवानी, बिक्रीवितरण, बजारीकरण तथा निर्यात गर्ने ।',
      'उद्योग व्यवस्थापन, प्राविधिक सेवा, तालिम तथा अनुसन्धानका कार्य गर्ने ।',
      'माथि उल्लिखित कार्यहरूका लागि आवश्यक जग्गा, भवन, विद्युत्, पानी तथा अन्य पूर्वाधारको व्यवस्था गर्ने ।'
    ]
  },
  {
    slug: 'health', title_ne: 'स्वास्थ्य तथा चिकित्सा', title_en: 'Health and Medical', icon: 'heart',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई अस्पताल, पोलिक्लिनिक, नर्सिङ होम, ल्याब, क्लिनिक तथा स्वास्थ्य संस्था स्थापना तथा सञ्चालन गर्ने ।',
      'औषधि, चिकित्सा उपकरण, स्वास्थ्य सामग्री तथा प्रयोगशाला सामग्रीको खरिद, बिक्री, आयात निर्यात तथा वितरण गर्ने ।',
      'एम्बुलेन्स सेवा, घरायसी स्याहार (होम केयर), फिजियोथेरापी तथा अन्य स्वास्थ्य सेवा सञ्चालन गर्ने ।',
      'स्वास्थ्य क्षेत्रको जनशक्ति उत्पादन, तालिम, परामर्श तथा सचेतना कार्यक्रम सञ्चालन गर्ने ।',
      'स्वास्थ्य बीमा, स्वास्थ्य पर्यटन तथा समग्र स्वास्थ्य व्यवस्थापनसम्बन्धी सेवा सञ्चालन गर्ने ।'
    ]
  },
  {
    slug: 'transportation', title_ne: 'यातायात तथा ढुवानी', title_en: 'Transportation', icon: 'truck',
    items: [
      'प्रचलित कानून बमोजिम स्वीकृति लिई सवारी साधन, ट्रक, बस, जीप, कार तथा अन्य सवारी साधन सञ्चालन गरी सवारी तथा ढुवानी सेवा दिने ।',
      'यात्री ढुवानी, मालवस्तु ढुवानी, कुरियर, कार्गो तथा लजिस्टिक सेवा सञ्चालन गर्ने ।',
      'सवारी साधन, पार्ट्स, मर्मत सामग्री, इन्धन तथा सम्बन्धित सामग्रीको खरिद, बिक्री, आयात निर्यात तथा वितरण गर्ने ।',
      'सवारी साधन मर्मत संग्रह, वर्कशप तथा सर्भिस केन्द्र स्थापना तथा सञ्चालन गर्ने ।',
      'यातायात व्यवस्थापन, ड्राइभर तालिम तथा सम्बन्धित परामर्श सेवा दिने ।'
    ]
  },
  {
    slug: 'ecommerce', title_ne: 'इ-कमर्स', title_en: 'E-commerce', icon: 'globe',
    items: [
      'प्रचलित कानून बमोजिम अनलाइन बजार (इ-कमर्स पोर्टल), वेबसाइट, एप्लिकेसन मार्फत वस्तु तथा सेवाको खरिद, बिक्री, वितरण तथा व्यवस्थापन गर्ने ।',
      'अनलाइन बिक्री, डिजिटल भुक्तानी, इ-वालेट, होम डेलिभरी, क्यास अन डेलिभरी तथा सम्बन्धित सेवा सञ्चालन गर्ने ।',
      'डिजिटल विपणन (डिजिटल मार्केटिङ), विज्ञापन, सोशल मिडिया व्यवस्थापन तथा अनलाइन प्रचारप्रसारका सेवा दिने ।',
      'वेयरहाउस, इन्भेन्टरी व्यवस्थापन, लजिस्टिक तथा कुरियर सेवाको सञ्चालन तथा समन्वय गर्ने ।',
      'माथि उल्लिखित कार्यहरूका लागि आवश्यक सफ्टवेयर, प्रविधि तथा पूर्वाधारको विकास र व्यवस्थापन गर्ने ।'
    ]
  },
  {
    slug: 'general', title_ne: 'सामान्य / अन्य व्यवसाय', title_en: 'General / Other Business', icon: 'grid',
    description_ne: 'कुनै पनि व्यवसायका लागि उपयुक्त सामान्य उद्देश्य', description_en: 'General objectives suitable for any business',
    items: [
      'प्रचलित कानून बमोजिम अनुमति लिई आफ्नो उद्देश्य पूर्तिका लागि आवश्यक कुनै पनि व्यवसाय, उद्योग, व्यापार तथा सेवा कारोबार गर्ने ।',
      'माथि उल्लिखित उद्देश्य प्राप्त गर्न जग्गा, भवन, सवारी साधन, उपकरण तथा अन्य चल अचल सम्पत्ति खरिद, भाडामा लिने, बेचबिखन तथा धितो राख्ने ।',
      'कम्पनीको नाममा बैंक तथा वित्तीय संस्थामा खाता खोल्ने, सञ्चालन गर्ने तथा आवश्यक रकम ऋण लिने ।',
      'आवश्यक पर्ने कर्मचारी नियुक्त गर्ने तथा तिनका सेवा शर्त निर्धारण गर्ने ।',
      'उद्देश्य पूर्तिका लागि देश-विदेशमा प्रचारप्रसार गर्ने तथा अन्य कम्पनी, संस्था वा फर्मसँग संयुक्त सम्झौता गर्ने ।'
    ]
  }
];

/* ── helpers ────────────────────────────────────────────────── */

/** The parsed master bindings — shared with the moa-aoa service-card
 *  seed so both templates bind the exact same literal texts. */
export const MOA_AOA_BINDINGS = masterBindingSchema.array().parse(BINDINGS);

export function readMoaAoaAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/company-registration-moa-aoa-v1.docx'),
    join(here, '../../assets/master-templates/company-registration-moa-aoa-v1.docx')
  ];
  for (const path of candidates) {
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  return null;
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
    if (current.byteLength === bytes.byteLength && current.every((v, i) => v === bytes[i])) return 'kept';
  }
  await bucket.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType } });
  return 'healed';
}

/* ── objective library seeding (marker-guarded) ─────────────── */
async function seedObjectiveLibrary(db: D1Database): Promise<number> {
  const marker =
    (await db.prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.objective_library.v1'").first<{ v: string }>())?.v ?? null;
  if (marker) return 0;

  const now = new Date().toISOString();
  let categories = 0;
  for (let ci = 0; ci < OBJECTIVE_LIBRARY.length; ci++) {
    const cat = OBJECTIVE_LIBRARY[ci];
    const catId = uuid();
    await db
      .prepare(
        `INSERT INTO objective_categories (id, slug, title_ne, title_en, description_ne, description_en, icon, sort_order, is_active, allow_visitor_edit, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,1,1,?,?)`
      )
      .bind(catId, cat.slug, cat.title_ne, cat.title_en, cat.description_ne ?? null, cat.description_en ?? null, cat.icon, ci + 1, now, now)
      .run();
    for (let ii = 0; ii < cat.items.length; ii++) {
      await db
        .prepare('INSERT INTO objective_items (id, category_id, text_ne, text_en, sort_order, is_active, created_at) VALUES (?,?,?,?,?,1,?)')
        .bind(uuid(), catId, cat.items[ii], null, ii + 1, now)
        .run();
    }
    categories++;
  }
  await db
    .prepare("INSERT INTO system_settings (key, value_json, type, updated_at) VALUES ('seed.objective_library.v1', '\"applied\"', 'string', ?) ON CONFLICT(key) DO UPDATE SET value_json = '\"applied\"', updated_at = excluded.updated_at")
    .bind(now)
    .run();
  return categories;
}

/* ═════════════════════════════ RUN ═══════════════════════════ */
export async function runMoaAoaSeed(db: D1Database, bucket: R2Bucket): Promise<MoaAoaSeedReport> {
  const skip = (reason: string): MoaAoaSeedReport => ({ published: false, template: TEMPLATE_CODE, reason });

  /* 1 ── the authoritative master file ──────────────────────── */
  const masterBytes = readMoaAoaAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'moa-aoa-seed: asset file not found', expected: 'assets/master-templates/company-registration-moa-aoa-v1.docx' });
    return skip('master asset missing');
  }
  const sha256 = await sha256Hex(masterBytes);

  /* 2 ── objective library (independent of template publishing) */
  const objectiveCategories = await seedObjectiveLibrary(db);

  /* 3 ── validate every binding against the real file ───────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip('master asset is not a valid DOCX');
  }
  const parsedBindings = masterBindingSchema.array().parse(BINDINGS);
  const missing = validateMasterBindings(masterXml, parsedBindings);
  if (missing.length > 0) {
    logLine('warn', { message: 'moa-aoa-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 4 ── self-healing bucket copies ─────────────────────────── */
  await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);

  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    const refObj = await bucket.get(REFERENCE_KEY);
    let intact = false;
    if (refObj) {
      const head = new Uint8Array(await new Response(refObj.body).arrayBuffer());
      intact = head.byteLength > 4 && head[0] === 0x25 && head[1] === 0x50; /* %P */
    }
    if (!intact) {
      try {
        const refBytes = await convertDocxToPdf(masterBytes);
        await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
      } catch (error) {
        logLine('warn', { message: 'moa-aoa-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 5 ── template row ───────────────────────────────────────── */
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) {
    return { published: false, template: TEMPLATE_CODE, reason: 'template row not found (run the phase-4 seed first)', objectiveCategories };
  }

  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;

  /* 6 ── idempotency ────────────────────────────────────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.moa_aoa.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }
  if (active?.body_template_json && currentFormRev === FORM_REVISION) {
    try {
      const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string } };
      if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === sha256) {
        return {
          published: false,
          template: TEMPLATE_CODE,
          version: active.version_no,
          masterR2Key: MASTER_KEY,
          sha256,
          reason: 'already published',
          objectiveCategories
        };
      }
    } catch {
      /* unparsable spec → publish a fresh version below */
    }
  }

  /* 7 ── publish the NEW approved version ───────────────────── */
  const spec = buildMoaAoaSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(template.id)
      .first<{ next: number }>()
  )!.next;
  const now = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO document_template_versions
           (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
         VALUES (?,?,?,?,?,'approved',?,?)`
      )
      .bind(
        uuid(),
        template.id,
        nextVersionNo,
        `Form v${MASTER_VERSION} — cascading address dropdowns (District auto-listed per Province, Municipality / Rural Municipality auto-listed per District, all 753 local units), simplified address auto-compose (province, district, municipality, ward), removed the Local office and Business nature boxes`,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
           SET title_json = ?, description_json = ?, current_version_no = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        JSON.stringify({
          en: 'Private Limited Company Registration — MOA & AOA (प्रवन्धपत्र तथा नियमावली)',
          ne: 'प्रा.लि. कम्पनी दर्ता — प्रवन्धपत्र तथा नियमावली'
        }),
        JSON.stringify({
          en: 'The complete Memorandum and Articles of Association rendered from the original 13-page Word file — your company name, objectives, capital clause, founder and witness tables and directors print on the exact original layout.',
          ne: 'मूल १३-पृष्ठको वर्ड फाइलबाटै तयार हुने पूरा प्रवन्धपत्र तथा नियमावली — तपाईंको कम्पनीको नाम, उद्देश्य, पूँजी, संस्थापक तालिका र संचालक मूल ढाँचामै छापिन्छन्।'
        }),
        nextVersionNo,
        now,
        template.id
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.moa_aoa.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'moa-aoa-seed: published',
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    sha256: sha256.slice(0, 12),
    objectiveCategories
  });

  return {
    published: true,
    template: TEMPLATE_CODE,
    version: nextVersionNo,
    masterR2Key: MASTER_KEY,
    referenceR2Key: referenceKey ?? undefined,
    sha256,
    objectiveCategories
  };
}
