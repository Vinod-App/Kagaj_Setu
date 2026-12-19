/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — दफा ५१ (Section 51) master seed — DUAL publish.

   Publishes the original "दफा ५१.docx" (आयुष एण्ड आलोक कृषि फर्म
   प्रा.लि. sample) as TWO dynamic masters built from the source
   layout (Unicode Kalimati, centered bold headings, clauses
   (क)…(ञ) + (१) in exact source order, tab-separated clause labels,
   A4 page + original margins, निवेदक signature block):

     १. dafa51-logat  → the EXISTING Board Meeting Minute card
        (slug board-minute), linked to the दफा ५१ (Section 51)
        choice of the wizard's five-option minute-type picker:
          वार्षिक साधारण सभा (AGM)    → agm-minute   (agm seed)
          दफा ५१ (Section 51)        → dafa51-logat (THIS seed)
          दफा ९२ / अडिटर परिवर्तन / सामान्य सभा → no template yet

     २. dafa51-capital → the EXISTING Share Capital Increase card
        (slug capital-change), linked to the NEW two-option format
        picker (दफा ५१ को लगत = THIS master; पूँजी वृद्धि प्याक =
        the existing capital-increase master, untouched). The (ग)
        clause carries the साविक vs वृद्धि (previous vs increased)
        paid-up capital sentence.

   Token contract — dafa51-logat (23 tokens, 24 occurrences):
     {{reg_number}}          ×1 → registration_no
     {{company_name}}        ×2 → company_name (letterhead + intro)
     {{registered_address}}  ×1 → registered_address
     {{pan_number}}          ×1 → pan_number
     {{audit_fiscal_year}}   ×1 → audit_fiscal_year (आ.व. heading)
     {{authorized_capital}}  ×1 → authorized_capital (nepaliGroup)
     {{share_rate}}          ×1 → share_rate (nepaliGroup)
     {{authorized_shares}}   ×1 → authorized_shares (nepaliDigits,
                                   derived authorized÷rate)
     {{issued_capital}}      ×1 → issued_capital (nepaliGroup)
     {{issued_shares}}       ×1 → issued_shares (nepaliDigits)
     {{paidup_capital}}      ×1 → paidup_capital (nepaliGroup)
     {{paidup_shares}}       ×1 → paidup_shares (nepaliDigits)
     {{called_per_share}}    ×1 → called_per_share (nepaliGroup)
     {{paid_installment}}    ×1 → paid_installment (nepaliGroup)
     {{unpaid_amount}}       ×1 → unpaid_amount (nepaliGroup)
     {{brokerage_amount}}    ×1 → brokerage_amount (छैन default)
     {{forfeited_shares}}    ×1 → forfeited_shares (छैन default)
     {{loan_guarantee}}      ×1 → loan_guarantee (छैन default)
     {{other_investment}}    ×1 → other_investment
     {{directors_line}}      ×1 → directors_line — derived
                                   joinRows rowTemplate over the
                                   directors roster ("श्री {name},
                                   {post} (ठेगानाः {address})")
     {{submission_date}}     ×1 → submission_date — rendered
                                   "साल … महिना … गते"
     {{applicant_name}}      ×1 → applicant_name (firstRow of the
                                   directors roster)
     {{applicant_role}}      ×1 → applicant_role (firstRow post)

   dafa51-capital adds two more tokens inside clause (ग):
     {{prev_paidup_capital}} ×1 → prev_paidup_capital (nepaliGroup,
                                   autoFromCompany paid_up_capital)
     {{prev_paidup_shares}}  ×1 → prev_paidup_shares (nepaliDigits)

   Every capital/share amount prints in Nepali digits with
   10,00,000 grouping (रु २५,००,०००।–); every छैन-style statutory
   clause stays a free-text field with the source's own default so
   visitors can type the real figure when one exists.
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
const LOGAT_SERVICE_SLUG = 'board-minute';
const LOGAT_TEMPLATE_CODE = 'dafa51-logat';
const CAPITAL_SERVICE_SLUG = 'capital-change';
const CAPITAL_TEMPLATE_CODE = 'dafa51-capital';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.dafa51.form_rev') — bumped whenever the form is rearranged
   so the seed republishes fresh approved versions. */
const FORM_REVISION = 2;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const LOGAT_FILE = 'dafa51-logat-v1.docx';
const CAPITAL_FILE = 'dafa51-capital-v1.docx';
const LOGAT_KEY = 'templates/master/dafa51-logat/v1/master.docx';
const CAPITAL_KEY = 'templates/master/dafa51-capital/v1/master.docx';
const LOGAT_REF = 'templates/master/dafa51-logat/v1/reference.pdf';
const CAPITAL_REF = 'templates/master/dafa51-capital/v1/reference.pdf';
const LOGAT_TITLE_EN = 'कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत (Section 51 Statement)';
const LOGAT_TITLE_NE = 'कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत';
const CAPITAL_TITLE_EN = 'दफा ५१ को लगत — पूँजी वृद्धिपछि (Section 51 Statement after Capital Increase)';
const CAPITAL_TITLE_NE = 'दफा ५१ को लगत (पूँजी वृद्धिपछि)';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface Dafa51SeedReport {
  published: boolean;
  servicesUpdated: string[];
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the two
   masters; every token is required so none can survive unresolved
   into the final document)
   ═══════════════════════════════════════════════════════════════ */

/** Shared bindings — the logat token set (both masters carry them). */
const SHARED_BINDINGS: MasterBindingInput[] = [
  /* ── letterhead ── */
  { token: 'REG_NUMBER', find: '{{reg_number}}', fromField: 'registration_no', occurrences: 'first' },
  { token: 'COMPANY_NAME', find: '{{company_name}}', fromField: 'company_name', occurrences: 'all' },
  { token: 'REGISTERED_ADDRESS', find: '{{registered_address}}', fromField: 'registered_address', occurrences: 'first' },
  { token: 'PAN_NUMBER', find: '{{pan_number}}', fromField: 'pan_number', occurrences: 'first' },
  { token: 'FISCAL_YEAR', find: '{{audit_fiscal_year}}', fromField: 'audit_fiscal_year', occurrences: 'first' },

  /* ── clause (क) — authorized capital + per-share rate + shares ── */
  { token: 'AUTHORIZED_CAPITAL', find: '{{authorized_capital}}', fromField: 'authorized_capital', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'SHARE_RATE', find: '{{share_rate}}', fromField: 'share_rate', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'AUTHORIZED_SHARES', find: '{{authorized_shares}}', fromField: 'authorized_shares', valueTransform: 'nepaliDigits', occurrences: 'first' },

  /* ── clause (ख) — issued capital ── */
  { token: 'ISSUED_CAPITAL', find: '{{issued_capital}}', fromField: 'issued_capital', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'ISSUED_SHARES', find: '{{issued_shares}}', fromField: 'issued_shares', valueTransform: 'nepaliDigits', occurrences: 'first' },

  /* ── clause (ग) — paid-up capital ── */
  { token: 'PAIDUP_CAPITAL', find: '{{paidup_capital}}', fromField: 'paidup_capital', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'PAIDUP_SHARES', find: '{{paidup_shares}}', fromField: 'paidup_shares', valueTransform: 'nepaliDigits', occurrences: 'first' },

  /* ── clauses (घ)(ङ)(च) — called / collected / outstanding ── */
  { token: 'CALLED_PER_SHARE', find: '{{called_per_share}}', fromField: 'called_per_share', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'PAID_INSTALLMENT', find: '{{paid_installment}}', fromField: 'paid_installment', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'UNPAID_AMOUNT', find: '{{unpaid_amount}}', fromField: 'unpaid_amount', valueTransform: 'nepaliGroup', occurrences: 'first' },

  /* ── clauses (छ)(ज)(झ)(१) — statutory free-text (छैन defaults) ── */
  { token: 'BROKERAGE', find: '{{brokerage_amount}}', fromField: 'brokerage_amount', occurrences: 'first' },
  { token: 'FORFEITED', find: '{{forfeited_shares}}', fromField: 'forfeited_shares', occurrences: 'first' },
  { token: 'LOAN_GUARANTEE', find: '{{loan_guarantee}}', fromField: 'loan_guarantee', occurrences: 'first' },
  { token: 'OTHER_INVESTMENT', find: '{{other_investment}}', fromField: 'other_investment', occurrences: 'first' },

  /* ── clause (ञ) — current directors (composed roster line) ── */
  { token: 'DIRECTORS_LINE', find: '{{directors_line}}', fromField: 'directors_line', occurrences: 'first' },

  /* ── signature block ── */
  { token: 'SUBMISSION_DATE', find: '{{submission_date}}', fromField: 'submission_date', template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay} गते', occurrences: 'first' },
  { token: 'APPLICANT_NAME', find: '{{applicant_name}}', fromField: 'applicant_name', occurrences: 'first' },
  { token: 'APPLICANT_ROLE', find: '{{applicant_role}}', fromField: 'applicant_role', occurrences: 'first' }
];

/** dafa51-logat — the plain दफा ५१ लगत token set. */
const LOGAT_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse(SHARED_BINDINGS);

/** dafa51-capital — adds the साविक vs वृद्धि tokens of clause (ग). */
const CAPITAL_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse([
  ...SHARED_BINDINGS,
  { token: 'PREV_PAIDUP_CAPITAL', find: '{{prev_paidup_capital}}', fromField: 'prev_paidup_capital', valueTransform: 'nepaliGroup', occurrences: 'first' },
  { token: 'PREV_PAIDUP_SHARES', find: '{{prev_paidup_shares}}', fromField: 'prev_paidup_shares', valueTransform: 'nepaliDigits', occurrences: 'first' }
]);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same cards, refreshed descriptions —
   titles / icons / prices untouched)
   ═══════════════════════════════════════════════════════════════ */
const BOARD_MINUTE_COPY = {
  desc: bi(
    'Choose the meeting type — वार्षिक साधारण सभा (AGM) renders the original निवेदन + माइन्युट pack, and दफा ५१ (Section 51) renders the official कम्पनी ऐन २०६३ clause-(क)–(ञ) share-capital statement in Unicode Kalimati. दफा ९२ / auditor-change and general-meeting formats activate as their official masters arrive.',
    'बैठकको प्रकार छान्नुहोस् — वार्षिक साधारण सभा (AGM) मूल निवेदन + माइन्युट प्याकबाटै बन्छ, र दफा ५१ (Section 51) ले कम्पनी ऐन २०६३ को (क)–(ञ) दफासहितको शेयर–पूँजी लगत युनिकोड कलिमतीमा तयार गर्छ। दफा ९२ / अडिटर परिवर्तन र सामान्य साधारण सभाका ढाँचा आउँदैमा सक्रिय हुनेछन्।'
  ),
  purpose: bi(
    'The statutory Section 51 statement of share capital filed at the Office of the Company Registrar — authorized / issued / paid-up capital and shares, amounts called and collected, brokerage, forfeited shares, loans and guarantees, investments and the current directors — on the exact clause wording of the source document (Companies Act 2063, दफा ५१).',
    'कम्पनी रजिष्ट्रारको कार्यालयमा पेश गरिने दफा ५१ को शेयर पूँजी लगत — अधिकृत / जारी / चुक्ता पूँजी र शेयर, माग तथा असुल रकम, दलाली, जफत शेयर, ऋण–जमानत, लगानी र बहालवाला सञ्चालक — मूल कागजातकै दफा शब्दावलीमा (कम्पनी ऐन २०६३, दफा ५१)।'
  ),
  requirements: [
    bi('Meeting type — five options; AGM and दफा ५१ (Section 51) are active today', 'बैठकको प्रकार — पाँच विकल्प; अहिले AGM र दफा ५१ (Section 51) सक्रिय'),
    bi('Company details — name, registration no., PAN, registered address (auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं., पान, रजिष्टर्ड ठेगाना (भल्टबाट स्वतः)'),
    bi('Fiscal year (आ.व.) and the submission date (BS)', 'आर्थिक वर्ष (आ.व.) र पेश मिति (वि.सं.)'),
    bi('Authorized / issued / paid-up capital at the per-share rate you set (shares auto-computed)', 'तपाईंले तोकेको प्रति शेयर दरमा अधिकृत / जारी / चुक्ता पूँजी (शेयर संख्या स्वतः गणना)'),
    bi('Statutory clauses (छ)–(झ) and (१) — brokerage, forfeiture, loans, investments (छैन when none)', 'वैधानिक दफा (छ)–(झ) र (१) — दलाली, जफत, ऋण, लगानी (नभएमा छैन)'),
    bi('Current directors — name, post and address (first row signs as निवेदक)', 'बहालवाला सञ्चालक — नाम, पद र ठेगाना (पहिलो पंक्ति निवेदकका रूपमा हस्ताक्षर)')
  ],
  steps: [
    bi('Choose दफा ५१ (Section 51) from the five meeting types and Continue', 'पाँच बैठक प्रकारमध्ये दफा ५१ (Section 51) छानेर अगाडि बढ्नुहोस्'),
    bi('Fill the company, capital, statutory and directors details — vault auto-fill', 'कम्पनी, पूँजी, वैधानिक र सञ्चालक विवरण भर्नुहोस् — भल्टबाट स्वतः'),
    bi('Preview the लगत on the original official clause layout (क)–(ञ)', 'मूल आधिकारिक दफा ढाँचामै (क)–(ञ) लगत हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign and submit at the Company Registrar (CAMIS)', 'PDF/DOCX डाउनलोड गरी हस्ताक्षर गरेर कम्पनी रजिष्ट्रार (CAMIS) मा पेश गर्नुहोस्')
  ]
};

const CAPITAL_CHANGE_COPY = {
  desc: bi(
    'Two official formats: the दफा ५१ को लगत — the Companies Act 2063 Section 51 share-capital statement filed after the increase, with साविक vs वृद्धि (previous vs increased) paid-up capital in clause (ग) — or the complete four-page capital-increase pack (निवेदन, एकल शेयरधनीको निर्णय, तीन महले विवरण, संशोधित प्रबन्धपत्र दफा ६).',
    'दुई आधिकारिक ढाँचा: दफा ५१ को लगत — पूँजी वृद्धिपछि पेश गरिने कम्पनी ऐन २०६३ दफा ५१ को शेयर–पूँजी लगत, दफा (ग) मा साविक बनाम वृद्धि भएको चुक्ता पूँजीसहित — वा पूरा चार-पाने पूँजी वृद्धि प्याक (निवेदन, एकल शेयरधनीको निर्णय, तीन महले विवरण, संशोधित प्रबन्धपत्र दफा ६)।'
  ),
  purpose: bi(
    'Record the increased share capital at the Office of the Company Registrar — either as the statutory Section 51 statement (दफा ५१ को लगत, one page, previous vs increased capital) or as the full amendment pack with board/AGM resolutions and the amended MOA clause.',
    'कम्पनी रजिष्ट्रारको कार्यालयमा बढेको शेयर पूँजी अभिलेख गर्नुहोस् — वैधानिक दफा ५१ को लगत (एक पाना, साविक बनाम वृद्धि पूँजी) वा निर्णय तथा संशोधित प्रबन्धपत्रसहितको पूरा प्याक।'
  ),
  requirements: [
    bi('Format — दफा ५१ को लगत (Section 51 statement) or the four-page capital-increase pack', 'ढाँचा — दफा ५१ को लगत वा चार-पाने पूँजी वृद्धि प्याक'),
    bi('Company details — name, registration no., PAN, registered address (auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं., पान, रजिष्टर्ड ठेगाना (भल्टबाट स्वतः)'),
    bi('साविक (previous) paid-up capital — auto-filled from the vault; the increased figures you enter', 'साविक चुक्ता पूँजी — भल्टबाट स्वतः; वृद्धि भएको रकम तपाईंले भर्नुहोस्'),
    bi('Authorized / issued / paid-up capital at the per-share rate (shares auto-computed)', 'प्रति शेयर दरमा अधिकृत / जारी / चुक्ता पूँजी (शेयर संख्या स्वतः गणना)'),
    bi('Statutory clauses (छ)–(झ) and (१) plus the current directors roster', 'वैधानिक दफा (छ)–(झ), (१) र बहालवाला सञ्चालक विवरण')
  ],
  steps: [
    bi('Choose the format — दफा ५१ को लगत or the capital-increase pack', 'ढाँचा छान्नुहोस् — दफा ५१ को लगत वा पूँजी वृद्धि प्याक'),
    bi('Fill the company, previous/increased capital and directors details', 'कम्पनी, साविक/वृद्धि पूँजी र सञ्चालक विवरण भर्नुहोस्'),
    bi('Preview on the original official layout — clause (ग) shows previous vs increased', 'मूल आधिकारिक ढाँचामा हेर्नुहोस् — दफा (ग) मा साविक बनाम वृद्धि'),
    bi('Download PDF/DOCX and file with OCR', 'PDF/DOCX डाउनलोड गरी OCR मा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

function buildDafa51Spec(
  variant: 'logat' | 'capital',
  sha256: string,
  referenceKey: string | null
): TemplateSpec {
  const capital = variant === 'capital';
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'other',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Company & fiscal year', ne: 'कम्पनी र आर्थिक वर्ष' }, step: 1 },
      { id: 'capital', title: capital ? { en: 'Previous & increased capital', ne: 'साविक र वृद्धि पूँजी' } : { en: 'Capital & shares', ne: 'पूँजी र शेयर' }, step: 2 },
      { id: 'statutory', title: { en: 'Statutory clauses & signatory', ne: 'वैधानिक दफा र हस्ताक्षर' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — company & fiscal year ── */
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
          en: 'Printed centered on the letterhead and inside the opening statement ("यस … कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत…"). Auto-filled from the selected company — edit if the record is out of date.',
          ne: 'लेटरहेडको बीचमा र सुरुको वाक्यमा ("यस … कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत…") छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ — अभिलेख पुरानो भएमा सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'registration_no',
        label: { en: 'Registration no. (प्रा.लि.नं.)', ne: 'दर्ता नं. (प्रा.लि.नं.)' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '३३९१५३', en: '३३९१५३' },
        help: {
          en: 'Printed on the top centered line as प्रा.लि.नं. — Auto-filled from the selected company.',
          ne: 'सबैभन्दा माथिको बीच लहरमा प्रा.लि.नं. रूपमा छापिन्छ — छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'pan_number',
        label: { en: 'PAN no.', ne: 'पान नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'pan_vat_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed centered under the title as पान नं.ः — Auto-filled from the selected company.',
          ne: 'शीर्षक मुनि बीच लहरमा पान नं.ः रूपमा छापिन्छ — छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registered_address',
        label: { en: 'Registered address (as printed)', ne: 'रजिष्टर्ड ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'ललितपुर महानगरपालिका–११, ललितपुर', en: 'ललितपुर महानगरपालिका–११, ललितपुर' },
        help: {
          en: 'The registered office — printed centered right under the company name. Composed from your vault (street, municipality, वडा, district) and fully editable.',
          ne: 'रजिष्टर्ड कार्यालय — कम्पनीको नाम मुनि बीच लहरमा छापिन्छ। भल्ट (टोल, नगरपालिका, वडा, जिल्ला) बाट बन्छ र सम्पादन गर्न मिल्छ।'
        }
      },
      {
        key: 'audit_fiscal_year',
        label: { en: 'Fiscal year (आ.व.)', ne: 'आर्थिक वर्ष (आ.व.)' },
        type: 'text', required: true, section: 'company', step: 1,
        defaultValue: defaultFiscalYear(),
        placeholder: { ne: '२०८२/०८३', en: '२०८२/०८३' },
        help: {
          en: 'Printed centered as आ.व. … — the fiscal year this Section 51 statement covers. Defaults to the current year.',
          ne: 'आ.व. … रूपमा बीच लहरमा छापिन्छ — यो दफा ५१ लगत कुन आर्थिक वर्षको हो। पूर्वनिर्धारित रूपमा चालु वर्ष।'
        }
      },
      {
        key: 'submission_date',
        label: { en: 'Submission date (BS)', ne: 'पेश मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'company', step: 1,
        help: {
          en: 'Printed above the signature block as मितिः (साल … महिना … गते) — the date the statement is submitted.',
          ne: 'हस्ताक्षर खण्डमाथि मितिः (साल … महिना … गते) रूपमा छापिन्छ — लगत पेश गरिने मिति।'
        }
      },

      /* ── Step 2 — capital & shares ── */
      {
        key: 'share_rate',
        label: { en: 'Nominal value per share (रु)', ne: 'प्रति शेयर अंकित मूल्य (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        defaultValue: 100,
        placeholder: { ne: '१००', en: '१००' },
        help: {
          en: 'Printed in clause (क) as "शेयर प्रति शेयर रु … दरको" — Rs 100 by default; change it if your shares carry a different nominal value. Every share count below divides its capital by this rate.',
          ne: 'दफा (क) मा "शेयर प्रति शेयर रु … दरको" रूपमा छापिन्छ — पूर्वनिर्धारित रु १००; अंकित मूल्य फरक भएमा बदल्नुहोस्। तलका शेयर संख्या यही दरले पूँजीलाई भाग गरेर निस्कन्छन्।'
        }
      },
      {
        key: 'authorized_capital',
        label: { en: 'Authorized capital (रु)', ne: 'अधिकृत पूँजी (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        autoFromCompany: 'authorized_capital',
        placeholder: { ne: '२५,००,०००', en: '२५,००,०००' },
        help: {
          en: 'Clause (क) — कम्पनीको अधिकृत पूँजी रु … रहेको छ। Prints in Nepali digits with lakh/crore grouping. Auto-filled from your vault.',
          ne: 'दफा (क) — कम्पनीको अधिकृत पूँजी रु … रहेको छ । नेपाली अंकमा लाख/करोड समूहसहित छापिन्छ। भल्टबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'authorized_shares',
        label: { en: 'Authorized shares (auto)', ne: 'अधिकृत शेयर संख्या (स्वतः)' },
        type: 'number', required: true, section: 'capital', step: 2,
        derivedFrom: { op: 'divide', field: 'authorized_capital', byField: 'share_rate' },
        help: {
          en: 'Clause (क) — "जम्मा शेयर संख्या … थान" — authorized capital ÷ nominal value, computed automatically.',
          ne: 'दफा (क) — "जम्मा शेयर संख्या … थान" — अधिकृत पूँजी ÷ अंकित मूल्य, स्वतः गणना।'
        }
      },
      {
        key: 'issued_capital',
        label: { en: 'Issued capital (रु)', ne: 'जारी पूँजी (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        autoFromCompany: 'issued_capital',
        placeholder: { ne: '२५,००,०००', en: '२५,००,०००' },
        validation: { lteField: 'authorized_capital' },
        help: {
          en: 'Clause (ख) — कम्पनीको जारी पूँजी रु … Cannot exceed the authorized capital. Auto-filled from your vault.',
          ne: 'दफा (ख) — कम्पनीको जारी पूँजी रु … अधिकृत पूँजीभन्दा बढी हुन सक्दैन। भल्टबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'issued_shares',
        label: { en: 'Issued shares (auto)', ne: 'जारी शेयर संख्या (स्वतः)' },
        type: 'number', required: true, section: 'capital', step: 2,
        derivedFrom: { op: 'divide', field: 'issued_capital', byField: 'share_rate' },
        help: {
          en: 'Clause (ख) — "(जम्मा … थान शेयर)" — issued capital ÷ nominal value, computed automatically.',
          ne: 'दफा (ख) — "(जम्मा … थान शेयर)" — जारी पूँजी ÷ अंकित मूल्य, स्वतः गणना।'
        }
      },
      ...(capital
        ? [
            {
              key: 'prev_paidup_capital',
              label: { en: 'साविक (previous) paid-up capital (रु)', ne: 'साविक चुक्ता पूँजी (रु)' },
              type: 'currency', required: true, section: 'capital', step: 2,
              autoFromCompany: 'paid_up_capital',
              placeholder: { ne: '२५,००,०००', en: '२५,००,०००' },
              help: {
                en: 'Clause (ग) — the paid-up capital BEFORE this increase ("साविक चुक्ता पूँजी रु …"). Auto-filled from your vault\'s current paid-up figure.',
                ne: 'दफा (ग) — यस पटकको वृद्धिअघिको चुक्ता पूँजी ("साविक चुक्ता पूँजी रु …")। भल्टको हालको चुक्ता पूँजीबाट स्वतः भरिन्छ।'
              }
            },
            {
              key: 'prev_paidup_shares',
              label: { en: 'साविक paid-up shares (auto)', ne: 'साविक चुक्ता शेयर संख्या (स्वतः)' },
              type: 'number', required: true, section: 'capital', step: 2,
              derivedFrom: { op: 'divide', field: 'prev_paidup_capital', byField: 'share_rate' },
              help: {
                en: 'Clause (ग) — "(… थान शेयर)" of the साविक figure — साविक paid-up capital ÷ nominal value.',
                ne: 'दफा (ग) — साविक आंकडाको "(… थान शेयर)" — साविक चुक्ता पूँजी ÷ अंकित मूल्य।'
              }
            }
          ]
        : []),
      {
        key: 'paidup_capital',
        label: capital
          ? { en: 'वृद्धि भएको (new) paid-up capital (रु)', ne: 'वृद्धि भएको चुक्ता पूँजी (रु)' }
          : { en: 'Paid-up capital (रु)', ne: 'चुक्ता पूँजी (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        autoFromCompany: 'paid_up_capital',
        placeholder: { ne: '५०,००,०००', en: '५०,००,०००' },
        validation: capital
          ? { lteField: 'issued_capital', gteField: 'prev_paidup_capital' }
          : { lteField: 'issued_capital' },
        help: capital
          ? {
              en: 'Clause (ग) — the paid-up capital AFTER the increase ("कम्पनीको चुक्ता पूँजी रु …") — must be at least the साविक figure and cannot exceed the issued capital.',
              ne: 'दफा (ग) — पूँजी वृद्धिपछिको चुक्ता पूँजी ("कम्पनीको चुक्ता पूँजी रु …") — साविक रकमभन्दा कम र जारी पूँजीभन्दा बढी हुन सक्दैन।'
            }
          : {
              en: 'Clause (ग) — कम्पनीको चुक्ता पूँजी रु … Cannot exceed the issued capital. Auto-filled from your vault.',
              ne: 'दफा (ग) — कम्पनीको चुक्ता पूँजी रु … जारी पूँजीभन्दा बढी हुन सक्दैन। भल्टबाट स्वतः भरिन्छ।'
            }
      },
      {
        key: 'paidup_shares',
        label: { en: 'Paid-up shares (auto)', ne: 'चुक्ता शेयर संख्या (स्वतः)' },
        type: 'number', required: true, section: 'capital', step: 2,
        derivedFrom: { op: 'divide', field: 'paidup_capital', byField: 'share_rate' },
        help: {
          en: 'Clause (ग) — "(जम्मा … थान शेयर)" — paid-up capital ÷ nominal value, computed automatically.',
          ne: 'दफा (ग) — "(जम्मा … थान शेयर)" — चुक्ता पूँजी ÷ अंकित मूल्य, स्वतः गणना।'
        }
      },
      {
        key: 'called_per_share',
        label: { en: 'Amount called per share (रु)', ne: 'शेयर पिच्छे माग भएको रकम (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        defaultValue: 100,
        placeholder: { ne: '१००', en: '१००' },
        help: {
          en: 'Clause (घ) — "शेयर पिच्छे माग भएको रकम रु …" — usually the nominal value; fully editable.',
          ne: 'दफा (घ) — "शेयर पिच्छे माग भएको रकम रु …" — सामान्यतया अंकित मूल्यबराबर; पूर्ण सम्पादन गर्न मिल्छ।'
        }
      },
      {
        key: 'paid_installment',
        label: { en: 'Total collected on installments (रु)', ne: 'किस्ता असुल भएको जम्मा रकम (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        placeholder: { ne: '५०,००,०००', en: '५०,००,०००' },
        help: {
          en: 'Clause (ङ) — "रु …" — the total actually collected. For a fully paid company this equals the paid-up capital.',
          ne: 'दफा (ङ) — "रु …" — साँच्चै असुल भएको जम्मा रकम। पूर्ण चुक्ता कम्पनीका लागि यो चुक्ता पूँजीबराबर हुन्छ।'
        }
      },
      {
        key: 'unpaid_amount',
        label: { en: 'Uncollected amount (रु)', ne: 'असुल हुन बाँकी जम्मा रकम (रु)' },
        type: 'currency', required: true, section: 'capital', step: 2,
        defaultValue: 0,
        placeholder: { ne: '०', en: '०' },
        help: {
          en: 'Clause (च) — "रु …" — the amount still uncollected; ० when everything is collected.',
          ne: 'दफा (च) — "रु …" — अझै असुल हुन बाँकी रकम; सबै असुल भएमा ०।'
        }
      },

      /* ── Step 3 — statutory clauses & signatory ── */
      {
        key: 'brokerage_amount',
        label: { en: 'Brokerage on shares/debentures — clause (छ)', ne: 'दलाली दस्तुर — दफा (छ)' },
        type: 'text', required: true, section: 'statutory', step: 3, colSpan: 2,
        defaultValue: 'छैन',
        placeholder: { ne: 'छैन', en: 'छैन' },
        help: {
          en: 'Clause (छ) — "शेयर वा डिबेञ्चरमा दलाली दस्तुर वापत दिएको जम्मा रकमः– …". Keep छैन when none was paid, or type the amount.',
          ne: 'दफा (छ) — "शेयर वा डिबेञ्चरमा दलाली दस्तुर वापत दिएको जम्मा रकमः– …"। नतिरेको छैन राख्नुहोस् वा रकम लेख्नुहोस्।'
        }
      },
      {
        key: 'forfeited_shares',
        label: { en: 'Forfeited shares — count, reason, date — clause (ज)', ne: 'जफत शेयर — संख्या, कारण, मिति — दफा (ज)' },
        type: 'text', required: true, section: 'statutory', step: 3, colSpan: 2,
        defaultValue: 'छैन',
        placeholder: { ne: 'छैन', en: 'छैन' },
        help: {
          en: 'Clause (ज) — forfeited shares with the count, reason and date. Keep छैन when no shares were forfeited.',
          ne: 'दफा (ज) — जफत भएका शेयरको संख्या, कारण र मिति। कुनै शेयर जफत नभएमा छैन राख्नुहोस्।'
        }
      },
      {
        key: 'loan_guarantee',
        label: { en: 'Loans taken / guarantees given — clause (झ)', ne: 'लिएको ऋण / दिएको जमानत — दफा (झ)' },
        type: 'text', required: true, section: 'statutory', step: 3, colSpan: 2,
        defaultValue: 'छैन',
        placeholder: { ne: 'छैन', en: 'छैन' },
        help: {
          en: 'Clause (झ) — loans from banks/financial institutions or any person, and guarantees the company gave. Keep छैन when there are none.',
          ne: 'दफा (झ) — बैंक/वित्तिय संस्था वा व्यक्तिबाट लिएको ऋण र कम्पनीले दिएको जमानत। नभएमा छैन राख्नुहोस्।'
        }
      },
      {
        key: 'other_investment',
        label: { en: 'Investments in other companies — clause (१)', ne: 'अन्य कम्पनीमा लगानी — दफा (१)' },
        type: 'text', required: true, section: 'statutory', step: 3, colSpan: 2,
        defaultValue: 'लेखा परीक्षण प्रतिवेदन बमोजिम ।',
        placeholder: { ne: 'लेखा परीक्षण प्रतिवेदन बमोजिम ।', en: 'लेखा परीक्षण प्रतिवेदन बमोजिम ।' },
        help: {
          en: 'Clause (१) — investments in other companies\' shares/debentures (company name, registration no., amount) and loans from banks. The source default is "लेखा परीक्षण प्रतिवेदन बमोजिम ।" — replace it with the actual details when they exist.',
          ne: 'दफा (१) — अन्य कम्पनीको शेयर/डिबेञ्चरमा लगानी (कम्पनीको नाम, दर्ता नं., रकम) र बैंकबाट लिएको ऋण। मूलको पूर्वनिर्धारित "लेखा परीक्षण प्रतिवेदन बमोजिम ।" — विवरण भएमा त्यही लेख्नुहोस्।'
        }
      },
      {
        key: 'directors',
        label: { en: 'Current directors (बहालवाला सञ्चालक)', ne: 'बहालवाला सञ्चालकहरू' },
        type: 'repeating_table', required: true, section: 'statutory', step: 3, colSpan: 2,
        tableColumns: [
          { key: 'name', label: { en: 'Director name', ne: 'सञ्चालकको नाम, थर' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Post / role', ne: 'पद / भूमिका' }, type: 'text', required: true },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text', required: true }
        ],
        help: {
          en: 'Clause (ञ) — every current director prints as "श्री name, post (ठेगानाः address)". Your vault\'s shareholders/directors auto-arrange here — every value editable. The FIRST row signs as निवेदक.',
          ne: 'दफा (ञ) — हरेक बहालवाला सञ्चालक "श्री नाम, पद (ठेगानाः ठेगाना)" रूपमा छापिन्छ। भल्टका शेयरधनी/सञ्चालक स्वतः मिलाइन्छन् — सबै मान सम्पादन गर्न मिल्छ। पहिलो पंक्ति निवेदकका रूपमा हस्ताक्षर गर्छ।'
        }
      },
      {
        key: 'applicant_name',
        label: { en: 'Applicant (auto from first row)', ne: 'निवेदक (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'statutory', step: 3,
        derivedFrom: { op: 'firstRow', rowsField: 'directors', column: 'name' },
        help: {
          en: 'Printed in the signature block ("श्री …") — auto-follows the FIRST director row above.',
          ne: 'हस्ताक्षर खण्डमा ("श्री …") छापिन्छ — माथिको पहिलो सञ्चालक पंक्तिबाट स्वतः आउँछ।'
        }
      },
      {
        key: 'applicant_role',
        label: { en: 'Applicant post (auto from first row)', ne: 'निवेदकको पद (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'statutory', step: 3,
        derivedFrom: { op: 'firstRow', rowsField: 'directors', column: 'post' },
        help: {
          en: 'Printed under the signature ("एकल संचालक" in the source) — auto-follows the FIRST director row\'s post.',
          ne: 'हस्ताक्षर मुनि (मूलमा "एकल संचालक") छापिन्छ — पहिलो सञ्चालक पंक्तिको पदबाट स्वतः आउँछ।'
        }
      },
      {
        key: 'directors_line',
        label: { en: 'Directors line (auto)', ne: 'सञ्चालक पंक्ति (स्वतः)' },
        type: 'text', required: false, section: 'statutory', step: 3, colSpan: 2,
        visibleWhen: { field: 'directors_line', equals: '__never__' },
        derivedFrom: {
          op: 'joinRows',
          rowsField: 'directors',
          rowTemplate: 'श्री {name}, {post} (ठेगानाः {address})',
          separator: ' ; ',
          lastSeparator: ' ; '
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
        { en: 'Section 51 Statement (दफा ५१ को लगत)', ne: 'दफा ५१ अनुसारको लगत' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/{PREFIX}/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'D51' },
    pricing: capital
      ? { free: false, priceNpr: 1800, govFeeNpr: 0, requiresPayment: true }
      : { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders from the original दफा ५१ Word layout (Unicode Kalimati, centered headings, clauses (क)–(ञ) + (१), निवेदक signature block). eKagajSetu adds no legal provisions beyond the source; every amount prints exactly as entered.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल दफा ५१ वर्ड ढाँचाबाटै तयार हुन्छ (युनिकोड कलिमती, बीच शीर्षक, दफा (क)–(ञ) + (१), निवेदक हस्ताक्षर खण्ड)। कागजसेतुले मूलभन्दा बाहिर कुनै कानूनी व्यवस्था थप्दैन; हरेक रकम भरिएकै रूपमा छापिन्छ।'
    },
    legalNote: {
      en: 'The source document is the कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत of a private limited company — its clause wording, order and signature layout are reproduced exactly. The registered-address, PAN and share-count lines are added extensions so every collected value prints; nothing else is invented.',
      ne: 'मूल कागजात प्रा.लि. कम्पनीको कम्पनी ऐन, २०६३ को दफा ५१ अनुसारको लगत हो — यसका दफाको शब्दावली, क्रम र हस्ताक्षर ढाँचा जस्ताको तस्तै। ठेगाना, पान र शेयर संख्या लहर भरिएका विवरण छाप्न थपिएका हुन्; अरू केही बनाइएको छैन।'
    },
    masterDocx: {
      r2Key: capital ? CAPITAL_KEY : LOGAT_KEY,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: capital ? CAPITAL_BINDINGS : LOGAT_BINDINGS
    }
  });
}

/* ── helpers ────────────────────────────────────────────────── */

function readAsset(file: string): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), `assets/master-templates/${file}`),
    join(here, `../../assets/master-templates/${file}`)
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

/** Refresh a card's copy (title/icon/price untouched). */
async function refreshServiceCard(
  db: D1Database,
  slug: string,
  copy: typeof BOARD_MINUTE_COPY,
  now: string
): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE services
          SET desc_json = ?, purpose_json = ?, requirements_json = ?, steps_json = ?, updated_at = ?
        WHERE slug = ?`
    )
    .bind(
      JSON.stringify(copy.desc),
      JSON.stringify(copy.purpose),
      JSON.stringify(copy.requirements),
      JSON.stringify(copy.steps),
      now,
      slug
    )
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

/** Create a template row linked to the existing service (idempotent). */
async function ensureTemplateRow(
  db: D1Database,
  serviceId: string,
  code: string,
  titleEn: string,
  titleNe: string,
  now: string
): Promise<string> {
  const existing = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(code)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const id = uuid();
  await db
    .prepare(
      `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
       VALUES (?,?,?,?,?,'both',1,'other',0,?,?)`
    )
    .bind(
      id,
      serviceId,
      code,
      JSON.stringify({ en: titleEn, ne: titleNe }),
      JSON.stringify({
        en: `Official ${titleNe} rendered from the original दफा ५१ Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल दफा ५१ वर्ड ढाँचाबाटै तयार हुने ${titleNe} — मूल ढाँचामै सबै विवरण भरिन्छ।`
      }),
      now,
      now
    )
    .run();
  return id;
}

interface PublishPlan {
  slug: string;
  code: string;
  masterFile: string;
  masterKey: string;
  referenceKey: string;
  titleEn: string;
  titleNe: string;
  bindings: ReturnType<typeof masterBindingSchema.parse>[];
  masterBytes: Uint8Array;
  sha256: string;
  changelog: string;
}

/** Publish one template: archive old versions, insert the official
 *  master version, point the template row at it. */
async function publishTemplate(db: D1Database, bucket: R2Bucket, plan: PublishPlan, now: string): Promise<number> {
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(plan.slug).first<{ id: string }>();
  if (!service) throw new Error(`${plan.slug} service row not found`);
  const templateId = await ensureTemplateRow(db, service.id, plan.code, plan.titleEn, plan.titleNe, now);

  await ensureBucketObject(bucket, plan.masterKey, plan.masterBytes, DOCX_MIME);

  /* reference PDF rendered from the very same file (fidelity proof) */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    try {
      const refBytes = await convertDocxToPdf(plan.masterBytes);
      await bucket.put(plan.referenceKey, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
      referenceKey = plan.referenceKey;
    } catch (error) {
      logLine('warn', { message: 'dafa51-seed: reference PDF render failed', code: plan.code, error: String(error) });
    }
  }

  const spec = buildDafa51Spec(plan.code === CAPITAL_TEMPLATE_CODE ? 'capital' : 'logat', plan.sha256, referenceKey);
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
        plan.changelog,
        JSON.stringify(spec),
        now,
        now
      ),
    db
      .prepare(
        `UPDATE document_templates
            SET current_version_no = ?, is_active = 1, doc_type = 'other', updated_at = ?,
                title_json = ?, description_json = ?
          WHERE id = ?`
      )
      .bind(
        nextVersionNo,
        now,
        JSON.stringify({ en: plan.titleEn, ne: plan.titleNe }),
        JSON.stringify({
          en: `Official ${plan.titleNe} rendered from the original दफा ५१ Word template — every value fills the original layout.`,
          ne: `मूल दफा ५१ वर्ड ढाँचाबाटै तयार हुने ${plan.titleNe} — सबै विवरण मूल ढाँचामै भरिन्छ।`
        }),
        templateId
      )
  ]);
  return nextVersionNo;
}

/* ═════════════════════════════════════════════ RUN ═══ */
export async function runDafa51Seed(db: D1Database, bucket: R2Bucket): Promise<Dafa51SeedReport> {
  const skip = (reason: string, servicesUpdated: string[] = []): Dafa51SeedReport => ({
    published: false,
    servicesUpdated,
    templates: [{ code: LOGAT_TEMPLATE_CODE }, { code: CAPITAL_TEMPLATE_CODE }],
    reason
  });

  /* 1 ── the authoritative master files ───────────────────────── */
  const logatBytes = readAsset(LOGAT_FILE);
  const capitalBytes = readAsset(CAPITAL_FILE);
  if (!logatBytes) {
    logLine('warn', { message: 'dafa51-seed: asset file not found', expected: `assets/master-templates/${LOGAT_FILE}` });
    return skip(`master asset missing: ${LOGAT_FILE}`);
  }
  if (!capitalBytes) {
    logLine('warn', { message: 'dafa51-seed: asset file not found', expected: `assets/master-templates/${CAPITAL_FILE}` });
    return skip(`master asset missing: ${CAPITAL_FILE}`);
  }
  const logatSha = await sha256Hex(logatBytes);
  const capitalSha = await sha256Hex(capitalBytes);

  /* 2 ── validate every binding against the real files BEFORE
         anything is stored ───────────────────────────────────── */
  for (const [label, bytes, bindings] of [
    [LOGAT_TEMPLATE_CODE, logatBytes, LOGAT_BINDINGS],
    [CAPITAL_TEMPLATE_CODE, capitalBytes, CAPITAL_BINDINGS]
  ] as const) {
    let masterXml: string;
    try {
      masterXml = readMasterDocumentXml(bytes);
    } catch {
      return skip(`master asset is not a valid DOCX: ${label}`);
    }
    const missing = validateMasterBindings(masterXml, bindings);
    if (missing.length > 0) {
      logLine('warn', { message: 'dafa51-seed: bindings not found in the master file', code: label, missing });
      return skip(`bindings missing (${label}): ${missing.join(', ')}`);
    }
  }

  /* 3 ── the existing service cards + their (new) template rows ── */
  const now = new Date().toISOString();
  const logatService = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(LOGAT_SERVICE_SLUG).first<{ id: string }>();
  if (!logatService) return skip('board-minute service row not found');
  const capitalService = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(CAPITAL_SERVICE_SLUG).first<{ id: string }>();
  if (!capitalService) return skip('capital-change service row not found');
  const logatTemplateId = await ensureTemplateRow(db, logatService.id, LOGAT_TEMPLATE_CODE, LOGAT_TITLE_EN, LOGAT_TITLE_NE, now);
  const capitalTemplateId = await ensureTemplateRow(db, capitalService.id, CAPITAL_TEMPLATE_CODE, CAPITAL_TITLE_EN, CAPITAL_TITLE_NE, now);
  const boardUpdated = await refreshServiceCard(db, LOGAT_SERVICE_SLUG, BOARD_MINUTE_COPY, now);
  const capitalUpdated = await refreshServiceCard(db, CAPITAL_SERVICE_SLUG, CAPITAL_CHANGE_COPY, now);

  /* 4 ── idempotency: BOTH templates already carry this exact master
         + binding contract + form revision? ───────────────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.dafa51.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }

  if (currentFormRev === FORM_REVISION) {
    const activeVersionOf = async (templateId: string) =>
      (
        await db
          .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
          .bind(templateId)
          .first<{ version_no: number; body_template_json: string | null }>()
      ) ?? null;

    const matches = async (templateId: string, masterKey: string, sha256: string, bindings: ReturnType<typeof masterBindingSchema.parse>[]) => {
      const active = await activeVersionOf(templateId);
      if (!active?.body_template_json) return null;
      try {
        const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
        const bindingsUnchanged = JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(bindings);
        if (current.masterDocx?.r2Key === masterKey && current.masterDocx?.sha256 === sha256 && bindingsUnchanged) {
          return active.version_no;
        }
      } catch { /* fall through to republish */ }
      return null;
    };

    const logatVer = await matches(logatTemplateId, LOGAT_KEY, logatSha, LOGAT_BINDINGS);
    const capitalVer = await matches(capitalTemplateId, CAPITAL_KEY, capitalSha, CAPITAL_BINDINGS);
    if (logatVer !== null && capitalVer !== null) {
      /* still self-heal the bucket copies before skipping */
      await ensureBucketObject(bucket, LOGAT_KEY, logatBytes, DOCX_MIME);
      await ensureBucketObject(bucket, CAPITAL_KEY, capitalBytes, DOCX_MIME);
      return {
        published: false,
        servicesUpdated: [boardUpdated ? LOGAT_SERVICE_SLUG : '', capitalUpdated ? CAPITAL_SERVICE_SLUG : ''].filter(Boolean),
        templates: [
          { code: LOGAT_TEMPLATE_CODE, version: logatVer, sha256: logatSha.slice(0, 12) },
          { code: CAPITAL_TEMPLATE_CODE, version: capitalVer, sha256: capitalSha.slice(0, 12) }
        ],
        reason: 'already published'
      };
    }
  }

  /* 5 ── publish both templates ───────────────────────────────── */
  const logatVersion = await publishTemplate(
    db,
    bucket,
    {
      slug: LOGAT_SERVICE_SLUG,
      code: LOGAT_TEMPLATE_CODE,
      masterFile: LOGAT_FILE,
      masterKey: LOGAT_KEY,
      referenceKey: LOGAT_REF,
      titleEn: LOGAT_TITLE_EN,
      titleNe: LOGAT_TITLE_NE,
      bindings: LOGAT_BINDINGS,
      masterBytes: logatBytes,
      sha256: logatSha,
      changelog: `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${LOGAT_TITLE_NE} on the existing Board Meeting Minute card's दफा ५१ (Section 51) choice: the original दफा ५१ Word layout in Unicode Kalimati, all 23 {{placeholders}} replaced run-aware; clauses (क)–(ञ) + (१) in exact source order, centered headings, directors roster composed per row, Nepali-digit capital grouping, निवेदक signature block`
    },
    now
  );
  const capitalVersion = await publishTemplate(
    db,
    bucket,
    {
      slug: CAPITAL_SERVICE_SLUG,
      code: CAPITAL_TEMPLATE_CODE,
      masterFile: CAPITAL_FILE,
      masterKey: CAPITAL_KEY,
      referenceKey: CAPITAL_REF,
      titleEn: CAPITAL_TITLE_EN,
      titleNe: CAPITAL_TITLE_NE,
      bindings: CAPITAL_BINDINGS,
      masterBytes: capitalBytes,
      sha256: capitalSha,
      changelog: `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${CAPITAL_TITLE_NE} on the existing Share Capital Increase card's format picker (दफा ५१ को लगत option): the same original दफा ५१ layout with clause (ग) extended to the साविक vs वृद्धि (previous vs increased) paid-up capital sentence; 25 {{placeholders}}, vault auto-fill of the साविक figure, existing capital-increase pack remains the second format option`
    },
    now
  );

  await db
    .prepare(
      `INSERT INTO system_settings (key, value_json, type, updated_at)
       VALUES ('seed.dafa51.form_rev', ?, 'string', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(String(FORM_REVISION), now)
    .run();

  logLine('info', {
    message: 'dafa51-seed: published',
    templates: [LOGAT_TEMPLATE_CODE, CAPITAL_TEMPLATE_CODE],
    services: [LOGAT_SERVICE_SLUG, CAPITAL_SERVICE_SLUG],
    versions: [logatVersion, capitalVersion],
    sha256: [logatSha.slice(0, 12), capitalSha.slice(0, 12)]
  });

  return {
    published: true,
    servicesUpdated: [LOGAT_SERVICE_SLUG, CAPITAL_SERVICE_SLUG],
    templates: [
      { code: LOGAT_TEMPLATE_CODE, version: logatVersion, sha256: logatSha.slice(0, 12) },
      { code: CAPITAL_TEMPLATE_CODE, version: capitalVersion, sha256: capitalSha.slice(0, 12) }
    ]
  };
}
