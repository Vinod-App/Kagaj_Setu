/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — दफा ९२ (Section 92) master seed.

   Publishes the original "दफा ९२.docx" (न्यू होप नमस्ते इन्भेष्टमेन्ट
   प्रा.ली sample — कम्पनी ऐन, २०६३ को दफा ९२ अनुसारको जानकारी) as the
   dynamic dafa92 master on the EXISTING Board Meeting Minute card
   (slug board-minute), linked to the दफा ९२ (Section 92) choice of
   the wizard's five-option minute-type picker:
     वार्षिक साधारण सभा (AGM)    → agm-minute   (agm seed)
     दफा ५१ (Section 51)        → dafa51-logat (dafa51 seed)
     दफा ९२ (Section 92)        → dafa92       (THIS seed)
     अडिटर परिवर्तन / सामान्य सभा → no template yet

   The master is the source layout in Unicode Kalimati — centered
   bold headings (प्रा.लि.नं. / company name / दफा ९२ अनुसारको जानकारी /
   मिति), editable addressee + subject with the source defaults,
   the statutory clauses (क)–(घ) on the source's exact wording, and
   the निवेदकहरु signature table (सि.नं. | नाम | पद | ठेगाना |
   हस्ताक्षर) rebuilt per signatory from the roster (सि.नं. prints
   itself in Nepali digits; हस्ताक्षर stays the underlined blank).

   Token contract — dafa92 (11 tokens + 1 tableRows binding):
     {{reg_number}}     ×1 → registration_no (प्रा.लि.नं. line)
     {{company_name}}   ×1 → company_name (letterhead, quoted “…”)
     {{date_str}}       ×1 → date_bs — bsDateDanda → "२०८०।०१।१०"
     {{addressee_1..3}} ×3 → addressee_line1..3 (श्रीमान् रजिष्ट्रारज्यू /
                              कम्पनी रजिष्ट्रारको कार्यालय /
                              त्रिपुरेश्वर, काठमाडौं । defaults)
     {{subject}}        ×1 → subject_line (विषयः– जानकारी गराईएको बारे ।)
     {{clause_ka}}      ×1 → clause_ka  (छैन । default)
     {{clause_kha}}     ×1 → clause_kha (छैन । default)
     {{clause_ga}}      ×1 → clause_ga  (छैन । default)
     {{clause_gha}}     ×1 → clause_gha (छैन । default)
     tableRows signatories → signatories roster — one table row per
                              signatory ({i} सि.नं., name, post, address)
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

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'board-minute';
const TEMPLATE_CODE = 'dafa92';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.dafa92.form_rev') — bumped whenever the form is rearranged
   so the seed republishes fresh approved versions. */
const FORM_REVISION = 1;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MASTER_FILE = 'dafa92-v1.docx';
const MASTER_KEY = 'templates/master/dafa92/v1/master.docx';
const MASTER_REF = 'templates/master/dafa92/v1/reference.pdf';
const TITLE_EN = 'कम्पनी ऐन, २०६३ को दफा ९२ अनुसारको जानकारी (Section 92 Disclosure)';
const TITLE_NE = 'कम्पनी ऐन, २०६३ को दफा ९२ अनुसारको जानकारी';

export interface Dafa92SeedReport {
  published: boolean;
  servicesUpdated: string[];
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the
   master; every token is required so none can survive unresolved
   into the final document)
   ═══════════════════════════════════════════════════════════════ */

/** dafa92 — the 11 literal tokens + the निवेदकहरु tableRows binding. */
const DAFA92_BINDING_INPUTS: MasterBindingInput[] = [
  /* ── letterhead ── */
  { token: 'REG_NUMBER', find: '{{reg_number}}', fromField: 'registration_no', occurrences: 'first' },
  { token: 'COMPANY_NAME', find: '{{company_name}}', fromField: 'company_name', occurrences: 'first' },
  { token: 'DATE_STR', find: '{{date_str}}', fromField: 'date_bs', valueTransform: 'bsDateDanda', occurrences: 'first' },

  /* ── addressee + subject (editable, source defaults) ── */
  { token: 'ADDRESSEE_1', find: '{{addressee_1}}', fromField: 'addressee_line1', occurrences: 'first' },
  { token: 'ADDRESSEE_2', find: '{{addressee_2}}', fromField: 'addressee_line2', occurrences: 'first' },
  { token: 'ADDRESSEE_3', find: '{{addressee_3}}', fromField: 'addressee_line3', occurrences: 'first' },
  { token: 'SUBJECT', find: '{{subject}}', fromField: 'subject_line', occurrences: 'first' },

  /* ── statutory disclosure clauses (क)–(घ) ── */
  { token: 'CLAUSE_KA', find: '{{clause_ka}}', fromField: 'clause_ka', occurrences: 'first' },
  { token: 'CLAUSE_KHA', find: '{{clause_kha}}', fromField: 'clause_kha', occurrences: 'first' },
  { token: 'CLAUSE_GA', find: '{{clause_ga}}', fromField: 'clause_ga', occurrences: 'first' },
  { token: 'CLAUSE_GHA', find: '{{clause_gha}}', fromField: 'clause_gha', occurrences: 'first' },

  /* ── निवेदकहरु table — one row per signatory ── */
  {
    token: 'SIGNATORIES',
    find: '{{signatories}}',
    fromField: 'signatories',
    occurrences: 'first',
    repeatMode: 'tableRows',
    tableHeaderFind: 'सि.नं.',
    sampleRowFind: 'रमेश लामा',
    cellTemplates: [
      { find: '१', template: '{i}', cell: 0 },
      { find: 'रमेश लामा', template: '{name}', cell: 1 },
      { find: 'संचालक अध्यक्ष', template: '{post}', cell: 2 },
      { find: 'काठमाडौं महानगर, कीर्तिपुर ९', template: '{address}', cell: 3 }
    ]
  }
];

const DAFA92_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse(DAFA92_BINDING_INPUTS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (the existing card, refreshed
   descriptions — title / icon / price untouched; three formats
   now carry their own official masters)
   ═══════════════════════════════════════════════════════════════ */
const BOARD_MINUTE_COPY = {
  desc: bi(
    'Choose the meeting type — वार्षिक साधारण सभा (AGM) renders the original निवेदन + माइन्युट pack, दफा ५१ (Section 51) renders the official clause-(क)–(ञ) share-capital statement, and दफा ९२ (Section 92) renders the director-disclosure जानकारी with clauses (क)–(घ) and the निवेदकहरु signature table — all in Unicode Kalimati. Auditor-change and general-meeting formats activate as their official masters arrive.',
    'बैठकको प्रकार छान्नुहोस् — वार्षिक साधारण सभा (AGM) मूल निवेदन + माइन्युट प्याकबाटै बन्छ, दफा ५१ (Section 51) ले (क)–(ञ) दफासहितको शेयर–पूँजी लगत र दफा ९२ (Section 92) ले (क)–(घ) दफासहितको सञ्चालक जानकारी र निवेदकहरुको हस्ताक्षर तालिका तयार गर्छ — सबै युनिकोड कलिमतीमा। अडिटर परिवर्तन र सामान्य साधारण सभाका ढाँचा आउँदैमा सक्रिय हुनेछन्।'
  ),
  purpose: bi(
    'The statutory statements filed at the Office of the Company Registrar under the Companies Act 2063 — the Section 51 (दफा ५१) statement of share capital, the Section 92 (दफा ९२) director disclosure of interests, appointments, other directorships and share/debenture dealings submitted within 7 days of appointment, or the AGM application + minute pack — each on the exact clause wording of its source document.',
    'कम्पनी ऐन, २०६३ बमोजिम कम्पनी रजिष्ट्रारको कार्यालयमा पेश गरिने वैधानिक जानकारी — दफा ५१ को शेयर पूँजी लगत, नियुक्तिको ७ दिनभित्र पेश गरिने दफा ९२ को स्वार्थ/नियुक्ति/अन्य कम्पनीको सञ्चालकता र शेयर–डिवेन्चर कारोबारको जानकारी, वा AGM निवेदन–माइन्युट प्याक — हरेक मूल कागजातकै दफा शब्दावलीमा।'
  ),
  requirements: [
    bi('Meeting type — five options; AGM, दफा ५१ (Section 51) and दफा ९२ (Section 92) are active today', 'बैठकको प्रकार — पाँच विकल्प; अहिले AGM, दफा ५१ (Section 51) र दफा ९२ (Section 92) सक्रिय'),
    bi('Company details — name, registration no. (auto-filled from your vault)', 'कम्पनी विवरण — नाम, दर्ता नं. (भल्टबाट स्वतः)'),
    bi('दफा ९२: the date (वि.सं.) and the addressee + subject lines (registrar defaults, editable)', 'दफा ९२: मिति (वि.सं.) र पाउने कार्यालय + विषय लहर (रजिष्ट्रारको पूर्वनिर्धारित, सम्पादन गर्न मिल्ने)'),
    bi('दफा ९२: disclosure answers of clauses (क)–(घ) — संलग्नता/स्वार्थ, नियुक्ति स्वार्थ, अन्य सञ्चालकता, शेयर–डिवेन्चर कारोबार (छैन when none)', 'दफा ९२: दफा (क)–(घ) का उत्तर — संलग्नता/स्वार्थ, नियुक्ति स्वार्थ, अन्य कम्पनीको सञ्चालकता, शेयर–डिवेन्चर कारोबार (नभएमा छैन)'),
    bi('निवेदकहरु — name, post and address of every signatory (vault auto-fill, सि.नं. auto-numbers, हस्ताक्षर blank for signing)', 'निवेदकहरु — हरेक हस्ताक्षरकर्ताको नाम, पद र ठेगाना (भल्टबाट स्वतः, सि.नं. स्वतः क्रमांकित, हस्ताक्षर खाली)')
  ],
  steps: [
    bi('Choose दफा ९२ (Section 92) from the five meeting types and Continue', 'पाँच बैठक प्रकारमध्ये दफा ९२ (Section 92) छानेर अगाडि बढ्नुहोस्'),
    bi('Fill the company, clause (क)–(घ) and निवेदकहरु details — vault auto-fill', 'कम्पनी, दफा (क)–(घ) र निवेदकहरु विवरण भर्नुहोस् — भल्टबाट स्वतः'),
    bi('Preview the जानकारी on the original official layout — clauses (क)–(घ) + signature table', 'मूल आधिकारिक ढाँचामै जानकारी हेर्नुहोस् — दफा (क)–(घ) + हस्ताक्षर तालिका'),
    bi('Download PDF/DOCX, sign and submit at the Company Registrar (CAMIS)', 'PDF/DOCX डाउनलोड गरी हस्ताक्षर गरेर कम्पनी रजिष्ट्रार (CAMIS) मा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

function buildDafa92Spec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'other',
    language: 'ne',
    sections: [
      { id: 'header', title: { en: 'Company & header', ne: 'कम्पनी र शीर्षक' }, step: 1 },
      { id: 'clauses', title: { en: 'Section 92 clauses (क)–(घ)', ne: 'दफा ९२ का जानकारी (क)–(घ)' }, step: 2 },
      { id: 'signatories', title: { en: 'Signatories (निवेदकहरु)', ne: 'निवेदकहरु' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — company & header ── */
      {
        key: 'company',
        label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'header', step: 1, colSpan: 2
      },
      {
        key: 'company_name',
        label: { en: 'Company name (Nepali, as printed)', ne: 'कम्पनीको नाम (नेपालीमा, छापिने)' },
        type: 'text', required: true, section: 'header', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'न्यू होप नमस्ते इन्भेष्टमेन्ट प्रा.ली', en: 'न्यू होप नमस्ते इन्भेष्टमेन्ट प्रा.ली' },
        help: {
          en: 'Printed centered on the letterhead inside quotation marks (“न्यू होप नमस्ते इन्भेष्टमेन्ट प्रा.ली” in the source). Auto-filled from the selected company — edit if the record is out of date.',
          ne: 'लेटरहेडको बीचमा उद्धरण चिन्हसहित छापिन्छ (मूलमा “न्यू होप नमस्ते इन्भेष्टमेन्ट प्रा.ली”)। छानेको कम्पनीबाट स्वतः भरिन्छ — अभिलेख पुरानो भएमा सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'registration_no',
        label: { en: 'Registration no. (प्रा.लि.नं.)', ne: 'दर्ता नं. (प्रा.लि.नं.)' },
        type: 'text', required: true, section: 'header', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '३०८७२६', en: '३०८७२६' },
        help: {
          en: 'Printed on the top centered line as प्रा.लि.नं. — Auto-filled from the selected company.',
          ne: 'सबैभन्दा माथिको बीच लहरमा प्रा.लि.नं. रूपमा छापिन्छ — छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'date_bs',
        label: { en: 'Date (वि.सं., मिति line)', ne: 'मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'header', step: 1,
        help: {
          en: 'Printed centered under the जानकारी heading as मिति २०८०।०१।१० — the date of this Section 92 disclosure. Defaults to today.',
          ne: 'जानकारी शीर्षक मुनि बीच लहरमा मिति २०८०।०१।१० रूपमा छापिन्छ — जानकारी दिइएको मिति। पूर्वनिर्धारित रूपमा आज।'
        }
      },
      {
        key: 'addressee_line1',
        label: { en: 'Addressee line 1', ne: 'पाउने लहर १' },
        type: 'text', required: true, section: 'header', step: 1,
        defaultValue: 'श्रीमान् रजिष्ट्रारज्यू,',
        placeholder: { ne: 'श्रीमान् रजिष्ट्रारज्यू,', en: 'श्रीमान् रजिष्ट्रारज्यू,' },
        help: {
          en: 'The first addressee line under the letterhead. The source default is श्रीमान् रजिष्ट्रारज्यू, — change it only if filing elsewhere.',
          ne: 'लेटरहेड मुनिको पहिलो पाउने लहर। मूलको पूर्वनिर्धारित श्रीमान् रजिष्ट्रारज्यू, — अर्को कार्यालयमा पेश गर्दा मात्र बदल्नुहोस्।'
        }
      },
      {
        key: 'addressee_line2',
        label: { en: 'Addressee line 2', ne: 'पाउने लहर २' },
        type: 'text', required: true, section: 'header', step: 1,
        defaultValue: 'कम्पनी रजिष्ट्रारको कार्यालय,',
        placeholder: { ne: 'कम्पनी रजिष्ट्रारको कार्यालय,', en: 'कम्पनी रजिष्ट्रारको कार्यालय,' },
        help: {
          en: 'The second addressee line — कम्पनी रजिष्ट्रारको कार्यालय, by default.',
          ne: 'दोस्रो पाउने लहर — पूर्वनिर्धारित रूपमा कम्पनी रजिष्ट्रारको कार्यालय, ।'
        }
      },
      {
        key: 'addressee_line3',
        label: { en: 'Addressee line 3', ne: 'पाउने लहर ३' },
        type: 'text', required: true, section: 'header', step: 1,
        defaultValue: 'त्रिपुरेश्वर, काठमाडौं ।',
        placeholder: { ne: 'त्रिपुरेश्वर, काठमाडौं ।', en: 'त्रिपुरेश्वर, काठमाडौं ।' },
        help: {
          en: 'The third addressee line — त्रिपुरेश्वर, काठमाडौं । by default (the Office of the Company Registrar).',
          ne: 'तेस्रो पाउने लहर — पूर्वनिर्धारित रूपमा त्रिपुरेश्वर, काठमाडौं । (कम्पनी रजिष्ट्रारको कार्यालय)।'
        }
      },
      {
        key: 'subject_line',
        label: { en: 'Subject (विषय)', ne: 'विषय' },
        type: 'text', required: true, section: 'header', step: 1, colSpan: 2,
        defaultValue: 'विषयः– जानकारी गराईएको बारे ।',
        placeholder: { ne: 'विषयः– जानकारी गराईएको बारे ।', en: 'विषयः– जानकारी गराईएको बारे ।' },
        help: {
          en: 'Printed centered and bold — विषयः– जानकारी गराईएको बारे । in the source.',
          ne: 'बीचमा बोल्ड रूपमा छापिन्छ — मूलमा विषयः– जानकारी गराईएको बारे ।'
        }
      },

      /* ── Step 2 — statutory disclosure clauses (क)–(घ) ── */
      {
        key: 'clause_ka',
        label: { en: 'Clause (क) — purchase/sale/contract involvement or private interest', ne: 'दफा (क) — खरीद विक्रि / ठेक्कामा संलग्नता वा निजी स्वार्थ' },
        type: 'text', required: true, section: 'clauses', step: 2, colSpan: 2,
        defaultValue: 'छैन ।',
        placeholder: { ne: 'छैन ।', en: 'छैन ।' },
        help: {
          en: 'Printed as the answer of clause (क): "कम्पनीको कारोबार सँग सम्बन्धित कुनै प्रकारको खरीद विक्रि वा अन्य प्रकारको ठेक्का पट्टामा आफू वा आफ्नो नजिकको नातेदारको प्रत्यक्ष संलग्नता भएमा वा कुनै किसीमको निजी स्वार्थ भएमा". Keep छैन । when there is none, or type the details.',
          ne: 'दफा (क) को उत्तर रूपमा छापिन्छ — "कम्पनीको कारोबार सँग सम्बन्धित खरीद विक्रि वा ठेक्का पट्टामा आफू वा नजिकको नातेदारको संलग्नता वा निजी स्वार्थ"। नभएमा छैन । राख्नुहोस्, भएमा विवरण लेख्नुहोस्।'
        }
      },
      {
        key: 'clause_kha',
        label: { en: 'Clause (ख) — interest in appointments (MD / secretary / officer)', ne: 'दफा (ख) — नियुक्तिसम्बन्धी स्वार्थ' },
        type: 'text', required: true, section: 'clauses', step: 2, colSpan: 2,
        defaultValue: 'छैन ।',
        placeholder: { ne: 'छैन ।', en: 'छैन ।' },
        help: {
          en: 'Printed as the answer of clause (ख): "कम्पनीको प्रबन्धक संचालक, कम्पनी सचिव, पदाधिकारीको नियुक्तीको सम्बन्धमा कुनै प्रकारको स्वार्थ भएमा". Keep छैन । when there is none.',
          ne: 'दफा (ख) को उत्तर रूपमा छापिन्छ — "प्रबन्धक संचालक, कम्पनी सचिव, पदाधिकारीको नियुक्तीको सम्बन्धमा कुनै स्वार्थ"। नभएमा छैन ।'
        }
      },
      {
        key: 'clause_ga',
        label: { en: 'Clause (ग) — director of any other company', ne: 'दफा (ग) — अन्य कम्पनीको सञ्चालक' },
        type: 'text', required: true, section: 'clauses', step: 2, colSpan: 2,
        defaultValue: 'छैन ।',
        placeholder: { ne: 'छैन ।', en: 'छैन ।' },
        help: {
          en: 'Printed as the answer of clause (ग): "अन्य कुनै कम्पनीको सञ्चालक रहेमा". Keep छैन । when you direct no other company; otherwise name the company (with its registration no.).',
          ne: 'दफा (ग) को उत्तर रूपमा छापिन्छ — "अन्य कुनै कम्पनीको सञ्चालक रहेमा"। अन्य कम्पनी नचलाएमा छैन ।; चलाएमा कम्पनीको नाम (दर्ता नं. सहित) लेख्नुहोस्।'
        }
      },
      {
        key: 'clause_gha',
        label: { en: 'Clause (घ) — dealings in shares/debentures of the company or its holding/subsidiary', ne: 'दफा (घ) — शेयर / डिवेन्चर कारोबार' },
        type: 'text', required: true, section: 'clauses', step: 2, colSpan: 2,
        defaultValue: 'छैन ।',
        placeholder: { ne: 'छैन ।', en: 'छैन ।' },
        help: {
          en: 'Printed as the answer of clause (घ): "कम्पनी वा त्यस्तो कम्पनीको मुख्य वा सहायक कम्पनीको शेयर वा डिवेन्चरको कारोबार गरेको भएमा त्यस्तो कारोबारको विषयमा". Keep छैन । when no such dealing occurred.',
          ne: 'दफा (घ) को उत्तर रूपमा छापिन्छ — "कम्पनी वा मुख्य/सहायक कम्पनीको शेयर वा डिवेन्चरको कारोबार"। त्यस्तो कारोबार नभएमा छैन ।'
        }
      },

      /* ── Step 3 — निवेदकहरु (signatories table) ── */
      {
        key: 'signatories',
        label: { en: 'Signatories (निवेदकहरु)', ne: 'निवेदकहरु' },
        type: 'repeating_table', required: true, section: 'signatories', step: 3, colSpan: 2,
        tableColumns: [
          { key: 'name', label: { en: 'Name', ne: 'नाम, थर' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Post / designation', ne: 'पद' }, type: 'text', required: true },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text', required: true }
        ],
        help: {
          en: 'The निवेदकहरु table — one row per signatory. सि.नं. numbers itself in Nepali digits (१, २, ३ …), the name / post / address print in their columns, and हस्ताक्षर stays the blank signing line. Your vault\'s shareholders/directors auto-arrange here — every value editable.',
          ne: 'निवेदकहरु तालिका — हरेक हस्ताक्षरकर्ताको एक पंक्ति। सि.नं. नेपाली अंकमा स्वतः क्रमांकित (१, २, ३ …), नाम / पद / ठेगाना आ–आफ्नै खण्डमा छापिन्छ, हस्ताक्षर खाली लहर रहन्छ। भल्टका शेयरधनी/सञ्चालक स्वतः मिलाइन्छन् — सबै मान सम्पादन गर्न मिल्छ।'
        }
      }
    ],
    /* master template renders from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिष्ट्रारको कार्यालय' },
        { en: 'Section 92 Disclosure (दफा ९२ जानकारी)', ne: 'दफा ९२ अनुसारको जानकारी' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/{PREFIX}/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'D92' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders from the original दफा ९२ Word layout (Unicode Kalimati, centered headings, clauses (क)–(घ), निवेदकहरु signature table). eKagajSetu adds no legal provisions beyond the source; every answer prints exactly as entered.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल दफा ९२ वर्ड ढाँचाबाटै तयार हुन्छ (युनिकोड कलिमती, बीच शीर्षक, दफा (क)–(घ), निवेदकहरु हस्ताक्षर तालिका)। कागजसेतुले मूलभन्दा बाहिर कुनै कानूनी व्यवस्था थप्दैन; हरेक उत्तर भरिएकै रूपमा छापिन्छ।'
    },
    legalNote: {
      en: 'The source document is the कम्पनी ऐन, २०६३ को दफा ९२ अनुसारको जानकारी of a private limited company — its clause wording, order and the निवेदकहरु table layout are reproduced exactly, with the legacy-font table rebuilt in Unicode Kalimati. The addressee and subject lines stay editable with the source defaults so the disclosure can be filed at any office.',
      ne: 'मूल कागजात प्रा.लि. कम्पनीको कम्पनी ऐन, २०६३ को दफा ९२ अनुसारको जानकारी हो — यसका दफाको शब्दावली, क्रम र निवेदकहरु तालिकाको ढाँचा जस्ताको तस्तै, लेगेसी फन्टको तालिका युनिकोड कलिमतीमा पुनर्निर्मित। पाउने कार्यालय र विषय लहर मूल पूर्वनिर्धारितसहित सम्पादन गर्न मिल्ने बनाइएको छ।'
    },
    masterDocx: {
      r2Key: MASTER_KEY,
      referenceR2Key: referenceKey ?? undefined,
      masterVersion: MASTER_VERSION,
      sha256,
      bindings: DAFA92_BINDINGS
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
        en: `Official ${titleNe} rendered from the original दफा ९२ Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल दफा ९२ वर्ड ढाँचाबाटै तयार हुने ${titleNe} — मूल ढाँचामै सबै विवरण भरिन्छ।`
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
      logLine('warn', { message: 'dafa92-seed: reference PDF render failed', code: plan.code, error: String(error) });
    }
  }

  const spec = buildDafa92Spec(plan.sha256, referenceKey);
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
          en: `Official ${plan.titleNe} rendered from the original दफा ९२ Word template — every value fills the original layout.`,
          ne: `मूल दफा ९२ वर्ड ढाँचाबाटै तयार हुने ${plan.titleNe} — सबै विवरण मूल ढाँचामै भरिन्छ।`
        }),
        templateId
      )
  ]);
  return nextVersionNo;
}

/* ═══════════════════════════════════════════════ RUN ═══ */
export async function runDafa92Seed(db: D1Database, bucket: R2Bucket): Promise<Dafa92SeedReport> {
  const skip = (reason: string, servicesUpdated: string[] = []): Dafa92SeedReport => ({
    published: false,
    servicesUpdated,
    templates: [{ code: TEMPLATE_CODE }],
    reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readAsset(MASTER_FILE);
  if (!masterBytes) {
    logLine('warn', { message: 'dafa92-seed: asset file not found', expected: `assets/master-templates/${MASTER_FILE}` });
    return skip(`master asset missing: ${MASTER_FILE}`);
  }
  const masterSha = await sha256Hex(masterBytes);

  /* 2 ── validate every binding against the real file BEFORE
         anything is stored ───────────────────────────────────── */
  let masterXml: string;
  try {
    masterXml = readMasterDocumentXml(masterBytes);
  } catch {
    return skip(`master asset is not a valid DOCX: ${TEMPLATE_CODE}`);
  }
  const missing = validateMasterBindings(masterXml, DAFA92_BINDINGS);
  if (missing.length > 0) {
    logLine('warn', { message: 'dafa92-seed: bindings not found in the master file', code: TEMPLATE_CODE, missing });
    return skip(`bindings missing (${TEMPLATE_CODE}): ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + its (new) template row ──── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('board-minute service row not found');
  const templateId = await ensureTemplateRow(db, service.id, TEMPLATE_CODE, TITLE_EN, TITLE_NE, now);
  const cardUpdated = await refreshServiceCard(db, SERVICE_SLUG, BOARD_MINUTE_COPY, now);

  /* 4 ── idempotency: the template already carries this exact
         master + binding contract + form revision? ────────────── */
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.dafa92.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }

  if (currentFormRev === FORM_REVISION) {
    const active = await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(templateId)
      .first<{ version_no: number; body_template_json: string | null }>();
    if (active?.body_template_json) {
      try {
        const current = JSON.parse(active.body_template_json) as { masterDocx?: { r2Key?: string; sha256?: string; bindings?: unknown } };
        const bindingsUnchanged = JSON.stringify(current.masterDocx?.bindings ?? null) === JSON.stringify(DAFA92_BINDINGS);
        if (current.masterDocx?.r2Key === MASTER_KEY && current.masterDocx?.sha256 === masterSha && bindingsUnchanged) {
          /* still self-heal the bucket copy before skipping */
          await ensureBucketObject(bucket, MASTER_KEY, masterBytes, DOCX_MIME);
          return {
            published: false,
            servicesUpdated: [cardUpdated ? SERVICE_SLUG : ''].filter(Boolean),
            templates: [{ code: TEMPLATE_CODE, version: active.version_no, sha256: masterSha.slice(0, 12) }],
            reason: 'already published'
          };
        }
      } catch { /* fall through to republish */ }
    }
  }

  /* 5 ── publish the template ────────────────────────────────── */
  const version = await publishTemplate(
    db,
    bucket,
    {
      slug: SERVICE_SLUG,
      code: TEMPLATE_CODE,
      masterKey: MASTER_KEY,
      referenceKey: MASTER_REF,
      titleEn: TITLE_EN,
      titleNe: TITLE_NE,
      bindings: DAFA92_BINDINGS,
      masterBytes,
      sha256: masterSha,
      changelog: `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${TITLE_NE} on the existing Board Meeting Minute card's दफा ९२ (Section 92) choice: the original दफा ९२ Word layout in Unicode Kalimati, all 11 {{placeholders}} replaced run-aware plus the निवेदकहरु table rebuilt per signatory ({i} सि.नं. in Nepali digits, name / post / address columns, हस्ताक्षर signing blank); clauses (क)–(घ) on the source's exact wording, centered headings, editable addressee + subject with the registrar defaults`
    },
    now
  );

  await db
    .prepare(
      `INSERT INTO system_settings (key, value_json, type, updated_at)
       VALUES ('seed.dafa92.form_rev', ?, 'string', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(String(FORM_REVISION), now)
    .run();

  logLine('info', {
    message: 'dafa92-seed: published',
    templates: [TEMPLATE_CODE],
    services: [SERVICE_SLUG],
    versions: [version],
    sha256: masterSha.slice(0, 12)
  });

  return {
    published: true,
    servicesUpdated: [SERVICE_SLUG],
    templates: [{ code: TEMPLATE_CODE, version, sha256: masterSha.slice(0, 12) }]
  };
}
