/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Phase 4 seed: 10 production document templates + 1
   draft (workflow demo).

   LEGAL SAFETY: every template below is a eKagajSetu assistance
   format ("sample format" disclaimer rendered on the document
   itself). None claims to be an official gazette copy of a
   statutory form; each instructs the user to verify against the
   concerned authority's prescribed format before filing.
   Idempotent: existing codes are left untouched.
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { logLine } from '../lib/logger';
import { templateSpecSchema, type Bi, type TemplateSpec } from '../lib/engine/types';

const DISCLAIMER: Bi = {
  en: 'eKagajSetu assistance template — informational sample format. Verify against the format prescribed by the concerned authority and obtain professional advice before filing.',
  ne: 'कागजसेतु सहयोगी ढाँचा — जानकारीका लागि मात्र नमुना। पेश गर्नुअघि सम्बन्धित निकायले तोकेको ढाँचासँग रुजु गर्नुहोस् र आवश्यक भएमा विज्ञको सल्लाह लिनुहोस्।'
};

/* ── field builders ─────────────────────────────────────────── */
const t = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'text' as const, ...extra
});
const ta = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'textarea' as const, ...extra
});
const num = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'number' as const, ...extra
});
const cur = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'currency' as const, printFormat: 'currency' as const, ...extra
});
const date = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'date' as const, dateMode: 'bs' as const, ...extra
});
const sel = (key: string, en: string, ne: string, options: { value: string; label: Bi }[], extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'dropdown' as const, options, ...extra
});
const addr = (key: string, en: string, ne: string, extra: Partial<TemplateSpec['fields'][number]> = {}) => ({
  key, label: { en, ne }, type: 'address' as const, ...extra
});

const SHAREHOLDER_COLS = [
  { key: 'name', label: { en: 'Shareholder name', ne: 'शेयरधनीको नाम' }, type: 'text' as const, required: true },
  { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' as const },
  { key: 'shares', label: { en: 'Shares', ne: 'सेयर संख्या' }, type: 'number' as const, required: true },
  { key: 'amount', label: { en: 'Amount (Rs)', ne: 'रकम (रु)' }, type: 'currency' as const }
];

const DIRECTOR_COLS = [
  { key: 'name', label: { en: 'Director name', ne: 'सञ्चालकको नाम' }, type: 'text' as const, required: true },
  { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' as const },
  { key: 'phone', label: { en: 'Phone', ne: 'सम्पर्क नं.' }, type: 'text' as const }
];

/* ── template definitions ───────────────────────────────────── */
interface SeedTemplate {
  code: string;
  serviceSlug: string;
  title: Bi;
  description: Bi;
  docType: TemplateSpec['docType'];
  status: 'draft' | 'reviewed' | 'approved';
  spec: TemplateSpec;
}

const OFFICE_OCR = {
  office: 'Office of the Company Registrar',
  officeNe: 'कम्पनी रजिस्ट्रारको कार्यालय',
  header: {
    style: 'government' as const,
    officeLines: [
      { en: 'Government of Nepal', ne: 'श्री ५ सरकार' },
      { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिस्ट्रारको कार्यालय' }
    ]
  }
};

const APPLICANT_FIELDS = [
  t('applicant_name', 'Applicant full name', 'निवेदकको पूरा नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
  t('applicant_citizenship', 'Citizenship no.', 'नागरिकता नं.', { required: true, section: 'party', step: 1 }),
  t('applicant_phone', 'Contact number', 'सम्पर्क नं.', { required: true, section: 'party', step: 1, validation: { pattern: '^9[0-9]{9}$', patternHint: { en: '10-digit mobile (98XXXXXXXX)', ne: '१० अंकको मोबाइल नं.' } } }),
  date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const })
];

const COMPANY_SELECTOR = {
  key: 'company',
  label: { en: 'Company', ne: 'कम्पनी' },
  type: 'company' as const,
  required: true,
  section: 'party',
  step: 1,
  colSpan: 3
};

const TEMPLATES: SeedTemplate[] = [
  /* 1 ── Company Registration ─────────────────────────────── */
  {
    code: 'company-registration',
    serviceSlug: 'company-registration',
    title: { en: 'Company Registration Application', ne: 'कम्पनी दर्ता निवेदन पत्र' },
    description: { en: 'Private limited company registration application for OCR', ne: 'कम्पनी रजिस्ट्रारको कार्यालयमा दिने प्राइभेट लिमिटेड कम्पनी दर्ता निवेदन' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Applicant & proposed company', ne: 'निवेदक तथा प्रस्तावित कम्पनी' }, step: 1 },
        { id: 'capital', title: { en: 'Capital & shareholders', ne: 'पुँजी तथा शेयरधनी' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        t('proposed_name_ne', 'Proposed company name (Nepali)', 'प्रस्तावित कम्पनीको नाम (नेपाली)', { required: true, section: 'party', step: 1, colSpan: 2 }),
        t('proposed_name_en', 'Proposed company name (English)', 'प्रस्तावित कम्पनीको नाम (अंग्रेजी)', { required: true, section: 'party', step: 1, colSpan: 2 }),
        sel('company_kind', 'Company type', 'कम्पनीको प्रकार', [
          { value: 'private', label: { en: 'Private Limited', ne: 'प्राइभेट लिमिटेड' } },
          { value: 'public', label: { en: 'Public Limited', ne: 'पब्लिक लिमिटेड' } },
          { value: 'proprietorship', label: { en: 'Sole Proprietorship', ne: 'एकल स्वामित्व' } },
          { value: 'ngo', label: { en: 'Non-Profit (NGO/INO)', ne: 'गैरनाफा (गैसस)' } }
        ], { required: true, section: 'party', step: 1 }),
        addr('registered_address', 'Registered office address', 'दर्ता कार्यालयको ठेगाना', { required: true, section: 'party', step: 1, colSpan: 3 }),
        ta('business_objective', 'Main business objectives', 'मुख्य व्यवसायका उद्देश्यहरू', { required: true, section: 'party', step: 1, colSpan: 3, validation: { maxLength: 900 } }),
        cur('authorized_capital', 'Authorized capital', 'अनुमतित पुँजी', { required: true, section: 'capital', step: 2 }),
        cur('paid_capital', 'Paid-up capital', 'चुक्ता पुँजी', { required: true, section: 'capital', step: 2 }),
        num('share_count', 'Total shares', 'कुल सेयर संख्या', { section: 'capital', step: 2 }),
        { key: 'shareholders', label: { en: 'Shareholders', ne: 'शेयरधनीहरू' }, type: 'repeating_table', required: true, section: 'capital', step: 2, colSpan: 3, tableColumns: SHAREHOLDER_COLS },
        { key: 'directors', label: { en: 'Proposed directors', ne: 'प्रस्तावित सञ्चालकहरू' }, type: 'repeating_table', required: true, section: 'capital', step: 2, colSpan: 3, tableColumns: DIRECTOR_COLS },
        ...APPLICANT_FIELDS,
        t('witness_1', 'Witness', 'साक्षी', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/REG/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'REG' },
      pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Ref. no.', ne: 'च.नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Company Registration Application', ne: 'कम्पनी दर्ता सम्बन्धी निवेदन पत्र' } },
        { type: 'subject', text: { en: 'Regarding permission to register a company', ne: 'कम्पनी दर्ताका लागि अनुमति माग गरिएको सम्बन्धमा' } },
        { type: 'salutation', text: { en: 'Respected Chief of Office,', ne: 'श्रीमान् कार्यालय प्रमुखज्यू,' } },
        { type: 'paragraph', text: { en: 'I, {{applicant_name}}, hereby submit this application to register a company as per the details below and request that the registration certificate be granted.', ne: 'म, {{applicant_name}} (नागरिकता नं. {{applicant_citizenship}}), निम्न विवरणबमोजिम कम्पनी दर्ता गरी दर्ता प्रमाणपत्र उपलब्ध गराइपाऊँ भनी यो निवेदन पेश गर्दछु।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'Proposed name (Nepali)', ne: 'प्रस्तावित नाम (नेपाली)' }, fromField: 'proposed_name_ne' },
          { label: { en: 'Proposed name (English)', ne: 'प्रस्तावित नाम (अंग्रेजी)' }, fromField: 'proposed_name_en' },
          { label: { en: 'Company type', ne: 'कम्पनीको प्रकार' }, fromField: 'company_kind' },
          { label: { en: 'Total shares', ne: 'कुल सेयर' }, fromField: 'share_count', printFormat: 'nepaliNumber' },
          { label: { en: 'Authorized capital', ne: 'अनुमतित पुँजी' }, fromField: 'authorized_capital', printFormat: 'currencyWords', span: 2 },
          { label: { en: 'Paid-up capital', ne: 'चुक्ता पुँजी' }, fromField: 'paid_capital', printFormat: 'currencyWords', span: 2 },
          { label: { en: 'Registered office', ne: 'दर्ता कार्यालय' }, fromField: 'registered_address', span: 2 },
          { label: { en: 'Business objectives', ne: 'व्यवसायका उद्देश्य' }, fromField: 'business_objective', span: 2 }
        ] },
        { type: 'subtitle', text: { en: 'Shareholder details', ne: 'शेयरधनी विवरण' }, align: 'left' },
        { type: 'repeatTable', fromField: 'shareholders', columns: [
          { key: 'name', label: { en: 'Name', ne: 'नाम' } },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' } },
          { key: 'shares', label: { en: 'Shares', ne: 'सेयर' }, printFormat: 'nepaliNumber' as const },
          { key: 'amount', label: { en: 'Amount', ne: 'रकम' }, printFormat: 'currency' as const }
        ], totalRow: { label: { en: 'Total', ne: 'जम्मा' }, columns: [{ key: 'shares', printFormat: 'nepaliNumber' as const }, { key: 'amount', printFormat: 'currency' as const }] } },
        { type: 'paragraph', text: { en: 'The following persons shall act as directors until the first annual general meeting.', ne: 'पहिलो वार्षिक साधारण सभासम्म निम्न व्यक्तिहरू सञ्चालकको रूपमा रहनेछन्।' } },
        { type: 'repeatTable', fromField: 'directors', columns: [
          { key: 'name', label: { en: 'Director', ne: 'सञ्चालक' } },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' } },
          { key: 'phone', label: { en: 'Phone', ne: 'सम्पर्क' } }
        ] },
        { type: 'paragraph', text: { en: 'I hereby declare that the details above are true and correct, and if found otherwise, I shall bear the responsibility under the prevailing law.', ne: 'उपर्युक्त विवरण ठीक साँचो छ भनी घोषणा गर्दछु; उल्लेखित विवरण झूटा ठहरेमा प्रचलित कानुनबमोजिम कारबाही स्वीकार गर्नेछु।' }, indent: true },
        { type: 'annexList', items: [
          { text: { en: 'Copy of citizenship certificates of all shareholders', ne: 'सबै शेयरधनीका नागरिकताको प्रतिलिपि' } },
          { text: { en: 'Passport-size photos (2/2)', ne: 'पासपोर्ट आकारका फोटो (२/२)' } },
          { text: { en: 'Draft Memorandum & Articles of Association', ne: 'प्रवन्धपत्र तथा नियमावलीको मस्यौदा' } },
          { text: { en: 'Proof of registered office address', ne: 'दर्ता कार्यालय ठेगानाको प्रमाण' } },
          { text: { en: 'Voucher of capital deposit', ne: 'पुँजी जम्मा भएको रसिद' } }
        ] },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'applicant_name', roleField: 'applicant_phone' }] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }] }
      ]
    })
  },

  /* 2 ── Memorandum of Association ────────────────────────── */
  {
    code: 'moa',
    serviceSlug: 'moa-aoa',
    title: { en: 'Memorandum of Association', ne: 'प्रवन्धपत्र' },
    description: { en: 'MOA under the Companies Act 2063 (sample format)', ne: 'कम्पनी ऐन २०६३ बमोजिमको प्रवन्धपत्र (नमुना ढाँचा)' },
    docType: 'moa',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'moa',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company', ne: 'कम्पनी' }, step: 1 },
        { id: 'capital', title: { en: 'Objectives, capital & subscribers', ne: 'उद्देश्य, पुँजी तथा सदस्य' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signatories', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        ta('objectives', 'Company objectives (one per line)', 'कम्पनीका उद्देश्यहरू (एक लाइनमा एक)', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        cur('authorized_capital', 'Authorized capital', 'अनुमतित पुँजी', { required: true, section: 'capital', step: 2 }),
        num('total_shares', 'Number of shares', 'सेयर संख्या', { required: true, section: 'capital', step: 2 }),
        num('share_value', 'Face value per share (Rs)', 'प्रति सेयर अंकित मूल्य (रु)', { required: true, section: 'capital', step: 2 }),
        { key: 'subscribers', label: { en: 'Subscribing shareholders', ne: 'सदस्य शेयरधनीहरू' }, type: 'repeating_table', required: true, section: 'capital', step: 2, colSpan: 3, tableColumns: [
          { key: 'name', label: { en: 'Name', ne: 'नाम' }, type: 'text', required: true },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' },
          { key: 'shares', label: { en: 'Shares taken', ne: 'लिइएको सेयर' }, type: 'number', required: true },
          { key: 'amount', label: { en: 'Amount (Rs)', ne: 'रकम (रु)' }, type: 'currency' }
        ] },
        date('date_bs', 'Execution date (BS)', 'अंगीकृत मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness 1', 'साक्षी १', { section: 'sign', step: 3 }),
        t('witness_2', 'Witness 2', 'साक्षी २', { section: 'sign', step: 3 })
      ],
      page: { margins: { top: 22, right: 22, bottom: 22, left: 24 }, fontFamily: 'serif', fontSizePt: 11.5, lineHeight: 1.9 },
      numbering: { enabled: true, pattern: 'OCR/{FY}/MOA/{SEQ}', scope: 'company', useFiscalYear: true, prefix: 'MOA' },
      pricing: { free: false, priceNpr: 1500, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Doc. no.', ne: 'कागजात नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Memorandum of Association', ne: 'प्रवन्धपत्र' } },
        { type: 'subtitle', text: { en: '{{company.name}} (Private Limited)', ne: '{{company.nameNe}} (प्राइभेट लिमिटेड कम्पनी)' } },
        { type: 'divider' },
        { type: 'numbered', items: [
          { text: { en: 'Name: The name of the company is {{company.name}}.', ne: 'नाम: यस कम्पनीको नाम {{company.nameNe}} रहनेछ।' } },
          { text: { en: 'Registered office: The registered office of the company is situated at {{company.addressNe}}.', ne: 'दर्ता कार्यालय: यस कम्पनीको दर्ता कार्यालय {{company.addressNe}}मा रहनेछ।' } },
          { text: { en: 'Liability: The liability of the shareholders is limited to the amount, if any, unpaid on the shares held by them.', ne: 'दायित्व: कम्पनीका शेयरधनीहरूको दायित्व आफूले लिएको सेयरमा तिर्न बाँकी रकमसम्म मात्र सीमित रहनेछ।' } },
          { text: { en: 'Authorized capital: The authorized capital of the company is {{amountWords:authorized_capital}}, divided into {{total_shares}} shares of Rs. {{share_value}} each.', ne: 'अनुमतित पुँजी: यस कम्पनीको अनुमतित पुँजी {{amountWords:authorized_capital}}, प्रत्येक रु. {{share_value}} अंकित मूल्यका {{total_shares}} सेयरमा विभाजित रहनेछ।' } }
        ] },
        { type: 'subtitle', text: { en: 'Objectives of the company', ne: 'कम्पनीका उद्देश्यहरू' }, align: 'left' },
        { type: 'paragraph', fromField: 'objectives' },
        { type: 'pageBreak' },
        { type: 'subtitle', text: { en: 'Subscription by shareholders', ne: 'शेयरधनीहरूको सदस्यता' }, align: 'left' },
        { type: 'paragraph', text: { en: 'We, the undersigned, hereby agree to take the number of shares set against our names in the company.', ne: 'तल हस्ताक्षर गर्ने हामी सबैले आ-आफ्नो नामको अगाडि उल्लिखित संख्यामा यस कम्पनीको सेयर लिन सहमत छौँ।' } },
        { type: 'repeatTable', fromField: 'subscribers', columns: [
          { key: 'name', label: { en: 'Name', ne: 'शेयरधनीको नाम' } },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' } },
          { key: 'shares', label: { en: 'Shares', ne: 'सेयर संख्या' }, printFormat: 'nepaliNumber' as const },
          { key: 'amount', label: { en: 'Amount', ne: 'रकम' }, printFormat: 'currency' as const }
        ], totalRow: { label: { en: 'Total', ne: 'जम्मा' }, columns: [{ key: 'shares', printFormat: 'nepaliNumber' as const }, { key: 'amount', printFormat: 'currency' as const }] } },
        { type: 'declaration', text: { en: 'Declared on {{date.bsFull}} that the particulars written above are true to the best of our knowledge.', ne: '{{date.bsFull}} दिन यो घोषणा गरिन्छ कि माथि उल्लिखित विवरण हाम्रो ज्ञानसम्म ठीक साँचो छ।' }, signatureLabel: { en: 'Signatures of shareholders', ne: 'शेयरधनीहरूको हस्ताक्षर' } },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }, { nameField: 'witness_2' }] }
      ]
    })
  },

  /* 3 ── Articles of Association ──────────────────────────── */
  {
    code: 'aoa',
    serviceSlug: 'moa-aoa',
    title: { en: 'Articles of Association', ne: 'नियमावली' },
    description: { en: 'AOA under the Companies Act 2063 (sample format)', ne: 'कम्पनी ऐन २०६३ बमोजिमको नियमावली (नमुना ढाँचा)' },
    docType: 'aoa',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'aoa',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company', ne: 'कम्पनी' }, step: 1 },
        { id: 'capital', title: { en: 'Board & meeting provisions', ne: 'सञ्चालक तथा बैठक व्यवस्था' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signatories', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        t('board_size', 'Number of directors', 'सञ्चालक संख्या', { section: 'capital', step: 2, type: 'number' }),
        num('quorum', 'Board meeting quorum', 'बैठकको समपूर्णता (कोरम)', { section: 'capital', step: 2, validation: { min: 1, max: 20 } }),
        sel('audit_fiscal', 'First audit fiscal year', 'पहिलो लेखापरीक्षण आर्थिक वर्ष', [
          { value: 'current', label: { en: 'Current fiscal year', ne: 'चालु आर्थिक वर्ष' } },
          { value: 'next', label: { en: 'Next fiscal year', ne: 'आगामी आर्थिक वर्ष' } }
        ], { section: 'capital', step: 2 }),
        ta('special_provisions', 'Additional provisions (one per line, optional)', 'थप व्यवस्थाहरू (एक लाइनमा एक, वैकल्पिक)', { section: 'capital', step: 2, colSpan: 3 }),
        date('date_bs', 'Execution date (BS)', 'अंगीकृत मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness 1', 'साक्षी १', { section: 'sign', step: 3 }),
        t('witness_2', 'Witness 2', 'साक्षी २', { section: 'sign', step: 3 })
      ],
      page: { margins: { top: 22, right: 22, bottom: 22, left: 24 }, fontFamily: 'serif', fontSizePt: 11.5, lineHeight: 1.9 },
      numbering: { enabled: true, pattern: 'OCR/{FY}/AOA/{SEQ}', scope: 'company', useFiscalYear: true, prefix: 'AOA' },
      pricing: { free: false, priceNpr: 1500, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Doc. no.', ne: 'कागजात नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Articles of Association', ne: 'नियमावली' } },
        { type: 'subtitle', text: { en: '{{company.name}} (Private Limited)', ne: '{{company.nameNe}} (प्राइभेट लिमिटेड कम्पनी)' } },
        { type: 'divider' },
        { type: 'numbered', items: [
          { text: { en: 'These Articles shall be read together with the Memorandum of Association of the company.', ne: 'यस नियमावलीलाई कम्पनीको प्रवन्धपत्रसँग सँगै पढ्नुपर्नेछ।' } },
          { text: { en: 'Interpretation: words importing the singular include the plural and vice versa.', ne: 'व्याख्या: एकवचन शब्दले बहुवचन र बहुवचनले एकवचन बुझाउनेछ।' } },
          { text: { en: 'Share certificates: every shareholder shall be entitled to a share certificate under the common seal of the company.', ne: 'सेयर प्रमाणपत्र: प्रत्येक शेयरधनीले कम्पनीको साझा मोहर लगाइएको सेयर प्रमाणपत्र पाउनेछ।' } },
          { text: { en: 'Directors: the company shall have {{board_size}} directors; the board may exercise all powers of the company except those reserved for the general meeting.', ne: 'सञ्चालक: कम्पनीमा {{board_size}} जना सञ्चालक रहनेछन्; सञ्चालक समितिले साधारण सभाको अधिकार बाहेक कम्पनीका सबै अधिकार प्रयोग गर्न सक्नेछ।' } },
          { text: { en: 'Board meetings: the quorum of board meetings shall be {{quorum}} directors.', ne: 'सञ्चालक समिति बैठक: बैठक बस्न कम्तीमा {{quorum}} जना सञ्चालक उपस्थित हुनुपर्नेछ।' } },
          { text: { en: 'General meeting: the first annual general meeting shall be held within the {{audit_fiscal}} as per the Companies Act.', ne: 'साधारण सभा: कम्पनी ऐनबमोजिम पहिलो वार्षिक साधारण सभा तोकिएको समयमा बोलाइनेछ।' } },
          { text: { en: 'Dividends: dividends shall be distributed only out of profits after setting aside reserves as required by law.', ne: 'लाभांश: कानुनबमोजिम आरक्षण गरेपछिको नाफाबाट मात्र लाभांश वितरण गरिनेछ।' } },
          { text: { en: 'Accounts & audit: the company shall maintain true accounts and have them audited annually.', ne: 'लेखा तथा लेखापरीक्षण: कम्पनीले ठीक साँचो लेखा राख्नेछ र वार्षिक रूपमा लेखापरीक्षण गराउनेछ।' } },
          { text: { en: 'Common seal: the common seal shall be used only by authority of the board.', ne: 'साझा मोहर: साझा मोहर सञ्चालक समितिको अनुमतिबाट मात्र प्रयोग गरिनेछ।' } },
          { text: { en: 'Winding up: the company may be wound up voluntarily by special resolution.', ne: 'परिसमापन: विशेष प्रस्तावद्वारा कम्पनी स्वैच्छिक रूपमा परिसमापन गर्न सकिनेछ।' } }
        ] },
        { type: 'paragraph', fromField: 'special_provisions' },
        { type: 'declaration', text: { en: 'Adopted on {{date.bsFull}} by the shareholders as the Articles of Association of the company.', ne: '{{date.bsFull}} दिन शेयरधनीहरूले यसलाई कम्पनीको नियमावलीका रूपमा अंगीकार गरेको कुरा घोषणा गरिन्छ।' }, signatureLabel: { en: 'Signatures of shareholders', ne: 'शेयरधनीहरूको हस्ताक्षर' } },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }, { nameField: 'witness_2' }] }
      ]
    })
  },

  /* 4 ── Address Change ───────────────────────────────────── */
  {
    code: 'address-change',
    serviceSlug: 'address-change',
    title: { en: 'Registered Address Change Application', ne: 'दर्ता ठेगाना परिवर्तन निवेदन' },
    description: { en: 'Application to OCR for changing the registered office address', ne: 'कम्पनीको दर्ता ठेगाना परिवर्तनका लागि कार्यालयमा दिने निवेदन' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company & applicant', ne: 'कम्पनी तथा निवेदक' }, step: 1 },
        { id: 'capital', title: { en: 'Address details', ne: 'ठेगाना विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        ...APPLICANT_FIELDS.slice(0, 3),
        t('current_address', 'Current address (as per records)', 'हालको ठेगाना (अभिलेख बमोजिम)', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        addr('new_address', 'New registered address', 'नयाँ दर्ता ठेगाना', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        date('resolution_date', 'Board resolution date (BS)', 'सञ्चालक समिति निर्णय मिति (वि.सं.)', { required: true, section: 'capital', step: 2, printFormat: 'dateBSFull' as const }),
        ta('reason', 'Reason for the change', 'परिवर्तनको कारण', { required: true, section: 'capital', step: 2, colSpan: 3, validation: { maxLength: 600 } }),
        date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness', 'साक्षी', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/ADDR/{SEQ}', scope: 'company', useFiscalYear: true, prefix: 'ADDR' },
      pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Ref. no.', ne: 'च.नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Registered Address Change Application', ne: 'दर्ता ठेगाना परिवर्तन सम्बन्धी निवेदन पत्र' } },
        { type: 'subject', text: { en: 'Regarding amendment of the registered office address', ne: 'कम्पनीको दर्ता ठेगाना परिवर्तन गरिपाऊँ भनिएको सम्बन्धमा' } },
        { type: 'salutation', text: { en: 'Respected Chief of Office,', ne: 'श्रीमान् कार्यालय प्रमुखज्यू,' } },
        { type: 'paragraph', text: { en: 'We, {{company.name}} (Reg. no. {{company.registrationNo}}), submit that the company wishes to change its registered office address as per the board resolution dated {{resolution_date}}.', ne: '{{company.nameNe}} (दर्ता नं. {{company.registrationNo}}) भित्रका हामीले {{resolution_date}} का दिन बसेको सञ्चालक समिति बैठकको निर्णयबमोजिम कम्पनीको दर्ता ठेगाना परिवर्तन गर्न चाहेकोले यो निवेदन पेश गर्दछौँ।' } },
        { type: 'fieldTable', columns: 1, rows: [
          { label: { en: 'Current address', ne: 'हालको ठेगाना' }, fromField: 'current_address' },
          { label: { en: 'New address', ne: 'नयाँ ठेगाना' }, fromField: 'new_address' },
          { label: { en: 'Board resolution date', ne: 'बैठक निर्णय मिति' }, fromField: 'resolution_date', printFormat: 'dateBSFull' as const },
          { label: { en: 'Reason', ne: 'कारण' }, fromField: 'reason' }
        ] },
        { type: 'annexList', items: [
          { text: { en: 'Certified copy of the board resolution', ne: 'सञ्चालक समिति निर्णयको प्रमाणित प्रतिलिपि' } },
          { text: { en: 'Proof of new address (ownership/rent agreement)', ne: 'नयाँ ठेगानाको प्रमाण (स्वामित्व/भाडा सम्झौता)' } },
          { text: { en: 'Updated MOA first pages where applicable', ne: 'प्रवन्धपत्रको परिमार्जित पृष्ठ (लागू हुने अवस्थामा)' } }
        ] },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'applicant_name', roleField: 'applicant_phone' }] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }] }
      ]
    })
  },

  /* 5 ── Share Transfer Deed ──────────────────────────────── */
  {
    code: 'share-transfer',
    serviceSlug: 'share-transfer',
    title: { en: 'Share Transfer Deed', ne: 'सेयर हस्तान्तरण करारपत्र' },
    description: { en: 'Share transfer deed between transferor and transferee', ne: 'हस्तान्तरणकर्ता र प्राप्तकर्ता बीचको सेयर हस्तान्तरण करार' },
    docType: 'deed',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'deed',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company & parties', ne: 'कम्पनी तथा पक्षहरू' }, step: 1 },
        { id: 'capital', title: { en: 'Share & payment details', ne: 'सेयर तथा भुक्तानी विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signatories', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        { key: 'transferor', label: { en: 'Transferor (shareholder)', ne: 'हस्तान्तरणकर्ता (शेयरधनी)' }, type: 'shareholder', required: true, section: 'party', step: 1, colSpan: 3 },
        t('transferor_citizenship', 'Transferor citizenship no.', 'हस्तान्तरणकर्ताको नागरिकता नं.', { required: true, section: 'party', step: 1 }),
        t('transferee', 'Transferee name', 'प्राप्तकर्ताको नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
        t('transferee_citizenship', 'Transferee citizenship no.', 'प्राप्तकर्ताको नागरिकता नं.', { required: true, section: 'party', step: 1 }),
        addr('transferee_address', 'Transferee address', 'प्राप्तकर्ताको ठेगाना', { required: true, section: 'party', step: 1, colSpan: 3 }),
        num('share_qty', 'Number of shares', 'सेयर संख्या', { required: true, section: 'capital', step: 2, validation: { min: 1 } }),
        num('share_face_value', 'Face value per share (Rs)', 'प्रति सेयर अंकित मूल्य (रु)', { required: true, section: 'capital', step: 2 }),
        cur('consideration', 'Total consideration (Rs)', 'कुल रकम (रु)', { required: true, section: 'capital', step: 2 }),
        num('tax_paid', 'Capital gains tax paid (Rs)', 'भुक्तान भएको पुँजीगत लाभकर (रु)', { section: 'capital', step: 2 }),
        date('date_bs', 'Deed date (BS)', 'करार मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness (transferor side)', 'साक्षी (हस्तान्तरणकर्तातर्फ)', { section: 'sign', step: 3 }),
        t('witness_2', 'Witness (transferee side)', 'साक्षी (प्राप्तकर्तातर्फ)', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/TRF/{SEQ}', scope: 'user', useFiscalYear: true, prefix: 'TRF' },
      pricing: { free: false, priceNpr: 900, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Deed no.', ne: 'करार नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Share Transfer Deed', ne: 'सेयर हस्तान्तरण करारपत्र' } },
        { type: 'subtitle', text: { en: '{{company.name}} (Reg. no. {{company.registrationNo}})', ne: '{{company.nameNe}} (दर्ता नं. {{company.registrationNo}})' } },
        { type: 'divider' },
        { type: 'paragraph', text: { en: 'This deed is executed on {{date.bsFull}} between the transferor and transferee named below.', ne: 'यो करारपत्र {{date.bsFull}} गते तल नाम उल्लेख भएका हस्तान्तरणकर्ता र प्राप्तकर्ता बीच निम्नबमोजिम सम्पादन गरिएको छ।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'Transferor', ne: 'हस्तान्तरणकर्ता' }, fromField: 'transferor' },
          { label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, fromField: 'transferor_citizenship' },
          { label: { en: 'Transferee', ne: 'प्राप्तकर्ता' }, fromField: 'transferee', span: 2 },
          { label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, fromField: 'transferee_citizenship' },
          { label: { en: 'Address', ne: 'ठेगाना' }, fromField: 'transferee_address' },
          { label: { en: 'Shares transferred', ne: 'हस्तान्तरण सेयर संख्या' }, fromField: 'share_qty', printFormat: 'nepaliNumber' as const },
          { label: { en: 'Face value / share', ne: 'प्रति सेयर अंकित मूल्य' }, fromField: 'share_face_value', printFormat: 'currency' as const },
          { label: { en: 'Total consideration', ne: 'कुल रकम' }, fromField: 'consideration', printFormat: 'currencyWords', span: 2 },
          { label: { en: 'Capital gains tax', ne: 'पुँजीगत लाभकर' }, fromField: 'tax_paid', printFormat: 'currency' as const, span: 2 }
        ] },
        { type: 'paragraph', text: { en: 'The transferor hereby transfers the above shares to the transferee, and the transferee accepts the transfer along with all rights attached to the shares.', ne: 'हस्तान्तरणकर्ताले उपर्युक्त सेयर प्राप्तकर्ताको नाममा हस्तान्तरण गर्दछ, र प्राप्तकर्ताले सो सेयरसँग जोडिएका सबै अधिकारसहित हस्तान्तरण स्वीकार गर्दछ।' } },
        { type: 'signatures', layout: 'spread', slots: [
          { label: { en: 'Transferor', ne: 'हस्तान्तरणकर्ता' }, nameField: 'transferor' },
          { label: { en: 'Transferee', ne: 'प्राप्तकर्ता' }, nameField: 'transferee' }
        ] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }, { nameField: 'witness_2' }] }
      ]
    })
  },

  /* 6 ── Capital Increase ─────────────────────────────────── */
  {
    code: 'capital-increase',
    serviceSlug: 'capital-change',
    title: { en: 'Share Capital Increase Application', ne: 'पुँजी वृद्धि निवेदन पत्र' },
    description: { en: 'Application to OCR for increasing authorized/paid-up capital', ne: 'कम्पनीको पुँजी वृद्धिका लागि कार्यालयमा दिने निवेदन' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company & applicant', ne: 'कम्पनी तथा निवेदक' }, step: 1 },
        { id: 'capital', title: { en: 'Capital increase details', ne: 'पुँजी वृद्धि विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        ...APPLICANT_FIELDS.slice(0, 3),
        cur('current_capital', 'Current paid-up capital', 'हालको चुक्ता पुँजी', { required: true, section: 'capital', step: 2 }),
        cur('new_capital', 'New paid-up capital after increase', 'वृद्धि पछिको चुक्ता पुँजी', { required: true, section: 'capital', step: 2 }),
        cur('new_authorized', 'New authorized capital', 'नयाँ अनुमतित पुँजी', { required: true, section: 'capital', step: 2 }),
        num('new_shares', 'Additional shares issued', 'थप जारी सेयर संख्या', { required: true, section: 'capital', step: 2, validation: { min: 1 } }),
        date('resolution_date', 'Board/AGM resolution date (BS)', 'निर्णय मिति (वि.सं.)', { required: true, section: 'capital', step: 2, printFormat: 'dateBSFull' as const }),
        { key: 'allocation', label: { en: 'New share allocation', ne: 'नयाँ सेयर विनियोजन' }, type: 'repeating_table', required: true, section: 'capital', step: 2, colSpan: 3, tableColumns: [
          { key: 'name', label: { en: 'Shareholder', ne: 'शेयरधनी' }, type: 'text', required: true },
          { key: 'shares', label: { en: 'New shares', ne: 'थप सेयर' }, type: 'number', required: true },
          { key: 'amount', label: { en: 'Amount (Rs)', ne: 'रकम (रु)' }, type: 'currency' }
        ] },
        date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness', 'साक्षी', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/CAP/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'CAP' },
      pricing: { free: false, priceNpr: 1800, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Ref. no.', ne: 'च.नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Share Capital Increase Application', ne: 'पुँजी वृद्धि सम्बन्धी निवेदन पत्र' } },
        { type: 'subject', text: { en: 'Regarding increase of the company’s share capital', ne: 'कम्पनीको पुँजी वृद्धि गरिपाऊँ भनिएको सम्बन्धमा' } },
        { type: 'salutation', text: { en: 'Respected Chief of Office,', ne: 'श्रीमान् कार्यालय प्रमुखज्यू,' } },
        { type: 'paragraph', text: { en: 'We, {{company.name}} (Reg. no. {{company.registrationNo}}), submit that per the resolution dated {{resolution_date}}, the company wishes to increase its paid-up capital, and request that the increase be recorded.', ne: '{{company.nameNe}} (दर्ता नं. {{company.registrationNo}}) भित्रका हामीले {{resolution_date}} का दिनको निर्णयबमोजिम कम्पनीको चुक्ता पुँजी वृद्धि गर्न चाहेकोले अभिलेखमा उल्लेख गरिपाऊँ भनी यो निवेदन पेश गर्दछौँ।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'Current paid-up capital', ne: 'हालको चुक्ता पुँजी' }, fromField: 'current_capital', printFormat: 'currencyWords' },
          { label: { en: 'New paid-up capital', ne: 'नयाँ चुक्ता पुँजी' }, fromField: 'new_capital', printFormat: 'currencyWords' },
          { label: { en: 'New authorized capital', ne: 'नयाँ अनुमतित पुँजी' }, fromField: 'new_authorized', printFormat: 'currencyWords' },
          { label: { en: 'Additional shares', ne: 'थप सेयर संख्या' }, fromField: 'new_shares', printFormat: 'nepaliNumber' as const },
          { label: { en: 'Resolution date', ne: 'निर्णय मिति' }, fromField: 'resolution_date', printFormat: 'dateBSFull' as const, span: 2 }
        ] },
        { type: 'subtitle', text: { en: 'Allocation of new shares', ne: 'नयाँ सेयरको विनियोजन' }, align: 'left' },
        { type: 'repeatTable', fromField: 'allocation', columns: [
          { key: 'name', label: { en: 'Shareholder', ne: 'शेयरधनी' } },
          { key: 'shares', label: { en: 'New shares', ne: 'थप सेयर' }, printFormat: 'nepaliNumber' as const },
          { key: 'amount', label: { en: 'Amount', ne: 'रकम' }, printFormat: 'currency' as const }
        ], totalRow: { label: { en: 'Total', ne: 'जम्मा' }, columns: [{ key: 'shares', printFormat: 'nepaliNumber' as const }, { key: 'amount', printFormat: 'currency' as const }] } },
        { type: 'annexList', items: [
          { text: { en: 'Certified copy of the resolution', ne: 'निर्णयको प्रमाणित प्रतिलिपि' } },
          { text: { en: 'Voucher of capital deposit', ne: 'पुँजी जम्माको रसिद' } },
          { text: { en: 'Updated shareholder register', ne: 'परिमार्जित शेयरधनी अभिलेख' } }
        ] },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'applicant_name', roleField: 'applicant_phone' }] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }] }
      ]
    })
  },

  /* 7 ── Liquidation ──────────────────────────────────────── */
  {
    code: 'liquidation',
    serviceSlug: 'liquidation',
    title: { en: 'Voluntary Liquidation Application', ne: 'स्वैच्छिक परिसमापन निवेदन' },
    description: { en: 'Application to OCR for voluntary winding-up / deregistration', ne: 'कम्पनी स्वैच्छिक परिसमापन/खारेजीका लागि निवेदन' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company & applicant', ne: 'कम्पनी तथा निवेदक' }, step: 1 },
        { id: 'capital', title: { en: 'Settlement details', ne: 'परिसमापन विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        ...APPLICANT_FIELDS.slice(0, 3),
        date('resolution_date', 'Special resolution date (BS)', 'विशेष प्रस्ताव पारित मिति (वि.सं.)', { required: true, section: 'capital', step: 2, printFormat: 'dateBSFull' as const }),
        ta('reason', 'Reason for liquidation', 'परिसमापनको कारण', { required: true, section: 'capital', step: 2, colSpan: 3, validation: { maxLength: 600 } }),
        cur('total_assets', 'Total assets value (Rs)', 'कुल सम्पत्ति मूल्य (रु)', { required: true, section: 'capital', step: 2 }),
        cur('total_liabilities', 'Total liabilities (Rs)', 'कुल दायित्व (रु)', { required: true, section: 'capital', step: 2 }),
        t('liquidator', 'Proposed liquidator name', 'प्रस्तावित परिसमापनकर्ताको नाम', { section: 'capital', step: 2, colSpan: 2 }),
        date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness', 'साक्षी', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/LIQ/{SEQ}', scope: 'global', useFiscalYear: true, prefix: 'LIQ' },
      pricing: { free: false, priceNpr: 6500, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Ref. no.', ne: 'च.नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Voluntary Liquidation Application', ne: 'स्वैच्छिक परिसमापन सम्बन्धी निवेदन पत्र' } },
        { type: 'subject', text: { en: 'Regarding voluntary winding-up of the company', ne: 'कम्पनी स्वैच्छिक रूपमा परिसमापन गरिपाऊँ भनिएको सम्बन्धमा' } },
        { type: 'salutation', text: { en: 'Respected Chief of Office,', ne: 'श्रीमान् कार्यालय प्रमुखज्यू,' } },
        { type: 'paragraph', text: { en: 'We, {{company.name}} (Reg. no. {{company.registrationNo}}), submit that the special resolution passed on {{resolution_date}} decided to wind up the company voluntarily, and request that the liquidation process be initiated.', ne: '{{company.nameNe}} (दर्ता नं. {{company.registrationNo}}) भित्रका हामीले {{resolution_date}} का दिन पारित विशेष प्रस्तावद्वारा कम्पनी स्वैच्छिक रूपमा परिसमापन गर्ने निर्णय गरेकोले परिसमापन प्रक्रिया अगाडि बढाइपाऊँ भनी यो निवेदन पेश गर्दछौँ।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'Special resolution date', ne: 'विशेष प्रस्ताव मिति' }, fromField: 'resolution_date', printFormat: 'dateBSFull' as const },
          { label: { en: 'Reason', ne: 'कारण' }, fromField: 'reason' },
          { label: { en: 'Total assets', ne: 'कुल सम्पत्ति' }, fromField: 'total_assets', printFormat: 'currencyWords' },
          { label: { en: 'Total liabilities', ne: 'कुल दायित्व' }, fromField: 'total_liabilities', printFormat: 'currencyWords' },
          { label: { en: 'Proposed liquidator', ne: 'प्रस्तावित परिसमापनकर्ता' }, fromField: 'liquidator', span: 2 }
        ] },
        { type: 'declaration', text: { en: 'We declare that the company has no outstanding dues to the government or creditors, and all liabilities have been or will be settled before distribution.', ne: 'कम्पनीको सरकार तथा लेनदानप्रति कुनै बाँकी दायित्व नरहेको र वितरण अघि सबै दायित्व चुक्ता हुने कुरा घोषणा गर्दछौँ।' } },
        { type: 'annexList', items: [
          { text: { en: 'Certified copy of the special resolution', ne: 'विशेष प्रस्तावको प्रमाणित प्रतिलिपि' } },
          { text: { en: 'Assets & liabilities statement', ne: 'सम्पत्ति तथा दायित्व विवरण' } },
          { text: { en: 'Tax clearance certificate', ne: 'कर चुक्ता प्रमाणपत्र' } }
        ] },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'applicant_name', roleField: 'applicant_phone' }] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }] }
      ]
    })
  },

  /* 8 ── General Application ──────────────────────────────── */
  {
    code: 'general-application',
    serviceSlug: 'nibedan',
    title: { en: 'General Application', ne: 'सामान्य निवेदन पत्र' },
    description: { en: 'General-purpose application to any office', ne: 'कुनै पनि कार्यालयमा दिने सामान्य निवेदन पत्र' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      office: 'Concerned Office',
      officeNe: 'सम्बन्धित कार्यालय',
      header: { style: 'plain', officeLines: [{ en: 'Government of Nepal', ne: 'श्री ५ सरकार' }] },
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Office & applicant', ne: 'कार्यालय तथा निवेदक' }, step: 1 },
        { id: 'capital', title: { en: 'Subject & details', ne: 'विषय तथा विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        sel('office_name', 'Office to address', 'सम्बोधन गर्ने कार्यालय', [
          { value: 'Office of the Company Registrar', label: { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिस्ट्रारको कार्यालय' } },
          { value: 'Inland Revenue Office', label: { en: 'Inland Revenue Office', ne: 'आन्तरिक राजस्व कार्यालय' } },
          { value: 'Ward Office', label: { en: 'Ward Office', ne: 'वडा कार्यालय' } },
          { value: 'District Administration Office', label: { en: 'District Administration Office', ne: 'जिल्ला प्रशासन कार्यालय' } },
          { value: 'other', label: { en: 'Other (write name below)', ne: 'अन्य (तल नाम लेख्नुहोस्)' } }
        ], { required: true, section: 'party', step: 1, colSpan: 3 }),
        t('office_other', 'Office name (if Other)', 'कार्यालयको नाम (अन्य भए)', { section: 'party', step: 1, colSpan: 3, visibleWhen: { field: 'office_name', equals: 'other' } }),
        ...APPLICANT_FIELDS.slice(0, 3),
        addr('applicant_address', 'Applicant address', 'निवेदकको ठेगाना', { section: 'party', step: 1, colSpan: 3 }),
        t('subject', 'Subject', 'विषय', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        ta('body', 'Application body', 'निवेदनको विवरण', { required: true, section: 'capital', step: 2, colSpan: 3, validation: { maxLength: 1500 } }),
        date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness', 'साक्षी', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'KS/{FY}/GEN/{SEQ}', scope: 'user', useFiscalYear: true, prefix: 'GEN' },
      pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Ref. no.', ne: 'च.नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Application', ne: 'निवेदन पत्र' } },
        { type: 'subject', text: { en: '{{subject}}', ne: '{{subject}}' } },
        { type: 'salutation', text: { en: 'Respected Sir/Madam,', ne: 'श्रीमान् ज्यू,' } },
        { type: 'paragraph', text: { en: 'I, {{applicant_name}}, resident of {{applicant_address}}, citizenship no. {{applicant_citizenship}}, submit as follows.', ne: 'म, {{applicant_name}}, बस्ने ठेगाना {{applicant_address}}, नागरिकता नं. {{applicant_citizenship}}, निम्न प्रकारले निवेदन पेश गर्दछु।' } },
        { type: 'paragraph', fromField: 'body', indent: true },
        { type: 'paragraph', text: { en: 'Hence, I kindly request that the necessary action be taken as per the above.', ne: 'यसर्थ, उपर्युक्तानुसार आवश्यक कारबाही गरिपाऊँ भनी अनुरोध गर्दछु।' } },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'applicant_name', roleField: 'applicant_phone' }] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }] }
      ]
    })
  },

  /* 9 ── House Rent Agreement ────────────────────────────── */
  {
    code: 'house-rent-agreement',
    serviceSlug: 'rent-agreement',
    title: { en: 'House Rent Agreement', ne: 'घर भाडा सम्झौता पत्र' },
    description: { en: 'Residential house rent agreement between owner and tenant', ne: 'घरधनी र भाडातीमा बीचको घर भाडा सम्झौता' },
    docType: 'agreement',
    status: 'approved',
    spec: templateSpecSchema.parse({
      office: 'Notary / Personal Records',
      officeNe: 'नोटरी / व्यक्तिगत अभिलेख',
      header: { style: 'plain', officeLines: [{ en: 'House Rent Agreement', ne: 'घर भाडा सम्झौता पत्र' }] },
      docType: 'agreement',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Owner & tenant', ne: 'घरधनी तथा भाडातीमा' }, step: 1 },
        { id: 'capital', title: { en: 'Property & rent terms', ne: 'घर तथा भाडा सर्त' }, step: 2 },
        { id: 'sign', title: { en: 'Dates & signatories', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        t('owner_name', 'House owner name', 'घरधनीको नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
        t('owner_citizenship', 'Owner citizenship no.', 'घरधनीको नागरिकता नं.', { required: true, section: 'party', step: 1 }),
        addr('owner_address', 'Owner address', 'घरधनीको ठेगाना', { required: true, section: 'party', step: 1, colSpan: 3 }),
        t('tenant_name', 'Tenant name', 'भाडातीमाको नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
        t('tenant_citizenship', 'Tenant citizenship no.', 'भाडातीमाको नागरिकता नं.', { required: true, section: 'party', step: 1 }),
        addr('tenant_address', 'Tenant permanent address', 'भाडातीमाको स्थायी ठेगाना', { required: true, section: 'party', step: 1, colSpan: 3 }),
        t('tenant_phone', 'Tenant phone', 'भाडातीमाको सम्पर्क नं.', { required: true, section: 'party', step: 1 }),
        addr('property_address', 'Rented property address', 'भाडामा दिइने घरको ठेगाना', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        sel('property_type', 'Property type', 'घरको प्रकार', [
          { value: 'flat', label: { en: 'Flat / Apartment', ne: 'फ्ल्याट' } },
          { value: 'house', label: { en: 'Independent house', ne: 'छुट्टै घर' } },
          { value: 'room', label: { en: 'Room(s)', ne: 'कोठा(हरू)' } },
          { value: 'shop', label: { en: 'Shop / Commercial', ne: 'पसल / व्यावसायिक' } }
        ], { required: true, section: 'capital', step: 2 }),
        sel('furnishing', 'Furnishing', 'फर्निचर व्यवस्था', [
          { value: 'furnished', label: { en: 'Furnished', ne: 'फर्निचरसहित' } },
          { value: 'semi', label: { en: 'Semi-furnished', ne: 'आंशिक फर्निचर' } },
          { value: 'bare', label: { en: 'Unfurnished', ne: 'बिना फर्निचर' } }
        ], { section: 'capital', step: 2 }),
        cur('monthly_rent', 'Monthly rent (Rs)', 'मासिक भाडा (रु)', { required: true, section: 'capital', step: 2 }),
        cur('deposit', 'Security deposit (Rs)', 'सुरक्षा रकम (रु)', { required: true, section: 'capital', step: 2 }),
        sel('payment_mode', 'Rent payment mode', 'भाडा भुक्तानी माध्यम', [
          { value: 'cash', label: { en: 'Cash', ne: 'नगद' } },
          { value: 'bank', label: { en: 'Bank transfer', ne: 'बैंक स्थानान्तरण' } },
          { value: 'wallet', label: { en: 'Digital wallet', ne: 'डिजिटल वालेट' } }
        ], { required: true, section: 'capital', step: 2 }),
        num('duration_months', 'Duration (months)', 'अवधि (महिना)', { required: true, section: 'capital', step: 2, validation: { min: 1, max: 120 } }),
        date('start_date', 'Rent start date (BS)', 'भाडा सुरु मिति (वि.सं.)', { required: true, section: 'capital', step: 2, printFormat: 'dateBSFull' as const }),
        ta('extra_terms', 'Additional terms (one per line, optional)', 'थप सर्तहरू (एक लाइनमा एक, वैकल्पिक)', { section: 'capital', step: 2, colSpan: 3 }),
        date('date_bs', 'Agreement date (BS)', 'सम्झौता मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('witness_1', 'Witness (owner side)', 'साक्षी (घरधनीतर्फ)', { section: 'sign', step: 3 }),
        t('witness_2', 'Witness (tenant side)', 'साक्षी (भाडातीमातर्फ)', { section: 'sign', step: 3 })
      ],
      numbering: { enabled: true, pattern: 'KS/{FY}/RENT/{SEQ}', scope: 'user', useFiscalYear: true, prefix: 'RENT' },
      pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Agreement no.', ne: 'सम्झौता नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'House Rent Agreement', ne: 'घर भाडा सम्झौता पत्र' } },
        { type: 'divider' },
        { type: 'paragraph', text: { en: 'This house rent agreement is executed on {{date.bsFull}} between the house owner and the tenant on the following terms and conditions.', ne: 'यो घर भाडा सम्झौता पत्र {{date.bsFull}} गते घरधनी र भाडातीमा बीच निम्न सर्त तथा शर्तहरूमा सम्पादन भएको छ।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'House owner', ne: 'घरधनी' }, fromField: 'owner_name' },
          { label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, fromField: 'owner_citizenship' },
          { label: { en: 'Owner address', ne: 'घरधनीको ठेगाना' }, fromField: 'owner_address', span: 2 },
          { label: { en: 'Tenant', ne: 'भाडातीमा' }, fromField: 'tenant_name' },
          { label: { en: 'Citizenship no.', ne: 'नागरिकता नं.' }, fromField: 'tenant_citizenship' },
          { label: { en: 'Tenant address', ne: 'भाडातीमाको ठेगाना' }, fromField: 'tenant_address', span: 2 },
          { label: { en: 'Rented property', ne: 'भाडामा दिइने घर' }, fromField: 'property_address', span: 2 },
          { label: { en: 'Property type', ne: 'घरको प्रकार' }, fromField: 'property_type' },
          { label: { en: 'Furnishing', ne: 'फर्निचर' }, fromField: 'furnishing' },
          { label: { en: 'Monthly rent', ne: 'मासिक भाडा' }, fromField: 'monthly_rent', printFormat: 'currencyWords' },
          { label: { en: 'Security deposit', ne: 'सुरक्षा रकम' }, fromField: 'deposit', printFormat: 'currencyWords' },
          { label: { en: 'Rent start date', ne: 'भाडा सुरु मिति' }, fromField: 'start_date', printFormat: 'dateBSFull' as const },
          { label: { en: 'Duration', ne: 'अवधि' }, fromField: 'duration_months', printFormat: 'nepaliNumber' as const }
        ] },
        { type: 'numbered', items: [
          { text: { en: 'The tenant shall pay the monthly rent by the 5th of each month in {{payment_mode}} mode.', ne: 'भाडातीमाले प्रत्येक महिनाको ५ गतेभित्र {{payment_mode}} माध्यमबाट मासिक भाडा तिर्नुपर्नेछ।' } },
          { text: { en: 'The security deposit shall be refunded within 15 days of vacating, after deducting dues if any.', ne: 'घर खाली गरेको १५ दिनभित्र बाँकी रकम कट्टा गरी सुरक्षा रकम फिर्ता गरिनेछ।' } },
          { text: { en: 'The rent may be revised by mutual consent after the agreed duration.', ne: 'तोकिएको अवधि पछि दुवै पक्षको सहमतिमा भाडा पुनरावलोकन गर्न सकिनेछ।' } },
          { text: { en: 'The tenant shall use the premises only for residential purposes and shall not sublet without written consent.', ne: 'भाडातीमाले घर बसोबासको प्रयोजनका लागि मात्र प्रयोग गर्नेछ र लिखित सहमति बिना अरूलाई उपभाडा दिनेछैन।' } },
          { text: { en: 'Routine maintenance shall be borne by the owner; damages caused by the tenant shall be repaired at the tenant’s cost.', ne: 'सामान्य मर्मत घरधनीले गर्नेछ; भाडातीमाले पुर्‍याएको क्षति मर्मत भाडातीमाको लागतमा हुनेछ।' } },
          { text: { en: 'Either party may terminate this agreement with one month’s prior notice.', ne: 'कुनै पनि पक्षले एक महिना अगाडि जानकारी दिई यो सम्झौता अन्त्य गर्न सक्नेछ।' } }
        ] },
        { type: 'paragraph', fromField: 'extra_terms' },
        { type: 'signatures', layout: 'spread', slots: [
          { label: { en: 'House owner', ne: 'घरधनी' }, nameField: 'owner_name' },
          { label: { en: 'Tenant', ne: 'भाडातीमा' }, nameField: 'tenant_name' }
        ] },
        { type: 'witnesses', slots: [{ nameField: 'witness_1' }, { nameField: 'witness_2' }] }
      ]
    })
  },

  /* 11 ── Court Application ───────────────────────────────── */
  {
    code: 'court-application',
    serviceSlug: 'court-plaint',
    title: { en: 'Court Application', ne: 'अदालती निवेदन पत्र' },
    description: { en: 'Application petition to a district court (sample format)', ne: 'जिल्ला अदालतमा दिइने निवेदन पत्र (नमुना ढाँचा)' },
    docType: 'application',
    status: 'approved',
    spec: templateSpecSchema.parse({
      office: 'District Court',
      officeNe: 'जिल्ला अदालत',
      header: { style: 'government', officeLines: [
        { en: 'Government of Nepal', ne: 'श्री ५ सरकार' },
        { en: 'District Court', ne: 'जिल्ला अदालत' }
      ] },
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Court & parties', ne: 'अदालत तथा पक्षहरू' }, step: 1 },
        { id: 'capital', title: { en: 'Case details', ne: 'मुद्दा विवरण' }, step: 2 },
        { id: 'sign', title: { en: 'Date, declaration & signature', ne: 'मिति, घोषणा तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        sel('court_name', 'Court', 'अदालत', [
          { value: 'Kathmandu District Court', label: { en: 'Kathmandu District Court', ne: 'काठमाडौँ जिल्ला अदालत' } },
          { value: 'Lalitpur District Court', label: { en: 'Lalitpur District Court', ne: 'ललितपुर जिल्ला अदालत' } },
          { value: 'Bhaktapur District Court', label: { en: 'Bhaktapur District Court', ne: 'भक्तपुर जिल्ला अदालत' } },
          { value: 'other', label: { en: 'Other (write below)', ne: 'अन्य (तल लेख्नुहोस्)' } }
        ], { required: true, section: 'party', step: 1, colSpan: 3 }),
        t('court_other', 'Court name (if Other)', 'अदालतको नाम (अन्य भए)', { section: 'party', step: 1, colSpan: 3, visibleWhen: { field: 'court_name', equals: 'other' } }),
        t('petitioner', 'Petitioner name', 'वादीको नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
        t('petitioner_citizenship', 'Petitioner citizenship no.', 'वादीको नागरिकता नं.', { required: true, section: 'party', step: 1 }),
        addr('petitioner_address', 'Petitioner address', 'वादीको ठेगाना', { required: true, section: 'party', step: 1, colSpan: 3 }),
        t('respondent', 'Respondent name', 'प्रतिवादीको नाम', { required: true, section: 'party', step: 1, colSpan: 2 }),
        addr('respondent_address', 'Respondent address', 'प्रतिवादीको ठेगाना', { section: 'party', step: 1, colSpan: 3 }),
        sel('case_type', 'Case type', 'मुद्दाको प्रकार', [
          { value: 'civil', label: { en: 'Civil', ne: 'दिवानी' } },
          { value: 'criminal', label: { en: 'Criminal (writing)', ne: 'फौजदारी (लेखदाखिला)' } },
          { value: 'writ', label: { en: 'Writ (High Court)', ne: 'रिट (उच्च अदालत)' } }
        ], { required: true, section: 'capital', step: 2 }),
        t('case_subject', 'Subject of the case', 'मुद्दाको विषय', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        ta('facts', 'Facts of the case', 'मुद्दाका तथ्यहरू', { required: true, section: 'capital', step: 2, colSpan: 3, validation: { maxLength: 2000 } }),
        ta('relief', 'Relief sought (one per line)', 'माग गरिएको उपचार (एक लाइनमा एक)', { required: true, section: 'capital', step: 2, colSpan: 3 }),
        { key: 'evidence', label: { en: 'Evidence documents (optional)', ne: 'प्रमाण कागजात (वैकल्पिक)' }, type: 'file', section: 'capital', step: 2, colSpan: 3 },
        date('date_bs', 'Filing date (BS)', 'दाखिला मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const }),
        t('lawyer', 'Advocate on record (optional)', 'मुख्य अधिवक्ता (वैकल्पिक)', { section: 'sign', step: 3, colSpan: 2 }),
        t('lawyer_reg', 'Advocate reg. no.', 'अधिवक्ता दर्ता नं.', { section: 'sign', step: 3 })
      ],
      page: { margins: { top: 24, right: 22, bottom: 24, left: 26 }, fontFamily: 'serif', fontSizePt: 11.5, lineHeight: 2 },
      numbering: { enabled: true, pattern: 'CRT/{FY}/{SEQ}', scope: 'user', useFiscalYear: true, prefix: 'CRT' },
      pricing: { free: false, priceNpr: 3500, govFeeNpr: 0, requiresPayment: true },
      disclaimer: {
        en: 'eKagajSetu assistance template — informational sample format, not a substitute for professional legal drafting. Court procedures and formats vary; consult a licensed advocate before filing.',
        ne: 'कागजसेतु सहयोगी ढाँचा — जानकारीका लागि मात्र नमुना, व्यावसायिक कानुनी मस्यौदाको विकल्प होइन। अदालतको प्रक्रिया तथा ढाँचा फरक हुन सक्छ; दाखिला अघि इजाजतपत्रप्राप्त अधिवक्तासँग परामर्श लिनुहोस्।'
      },
      blocks: [
        { type: 'meta', columns: 2, rows: [{ label: { en: 'Petition no.', ne: 'निवेदन नं.' }, text: { en: '{{doc.number}}', ne: '{{doc.number}}' }, mono: true }, { label: { en: 'Date', ne: 'मिति' }, text: { en: '{{date.bs}}', ne: '{{date.bs}}' }, mono: true, align: 'right' }] },
        { type: 'title', text: { en: 'Application / Petition', ne: 'निवेदन पत्र' } },
        { type: 'subject', text: { en: '{{case_subject}}', ne: '{{case_subject}}' } },
        { type: 'salutation', text: { en: 'Honorable Court,', ne: 'माननीय न्यायाधीशगण,' } },
        { type: 'paragraph', text: { en: 'I, {{petitioner}}, citizenship no. {{petitioner_citizenship}}, resident of {{petitioner_address}}, most respectfully submit the following petition against {{respondent}} of {{respondent_address}}.', ne: 'म, {{petitioner}}, नागरिकता नं. {{petitioner_citizenship}}, बस्ने ठेगाना {{petitioner_address}}, {{respondent_address}} बस्ने {{respondent}} विरुद्ध निम्नबमोजिम निवेदन पेश गर्दछु।' } },
        { type: 'fieldTable', columns: 2, rows: [
          { label: { en: 'Petitioner', ne: 'वादी' }, fromField: 'petitioner' },
          { label: { en: 'Respondent', ne: 'प्रतिवादी' }, fromField: 'respondent' },
          { label: { en: 'Case type', ne: 'मुद्दाको प्रकार' }, fromField: 'case_type' },
          { label: { en: 'Subject', ne: 'विषय' }, fromField: 'case_subject' },
          { label: { en: 'Filing date', ne: 'दाखिला मिति' }, fromField: 'date_bs', printFormat: 'dateBSFull' as const },
          { label: { en: 'Advocate', ne: 'अधिवक्ता' }, fromField: 'lawyer' }
        ] },
        { type: 'subtitle', text: { en: 'Facts', ne: 'तथ्यहरू' }, align: 'left' },
        { type: 'paragraph', fromField: 'facts', indent: true },
        { type: 'subtitle', text: { en: 'Reliefs sought', ne: 'माग गरिएका उपचारहरू' }, align: 'left' },
        { type: 'paragraph', fromField: 'relief', indent: true },
        { type: 'declaration', text: { en: 'I declare that the statements made above are true and correct to the best of my knowledge; if found false, I shall bear responsibility under the prevailing law.', ne: 'उपर्युक्त उल्लेखित कुराहरू मेरो ज्ञानसम्म ठीक साँचो छ भनी घोषणा गर्दछु; झूटा ठहरेमा प्रचलित कानुनबमोजिम जिम्मेवारी लिनेछु।' }, signatureLabel: { en: 'Signature of petitioner', ne: 'वादीको हस्ताक्षर' } },
        { type: 'signatures', layout: 'right', slots: [{ nameField: 'petitioner', roleField: 'petitioner_citizenship' }] }
      ]
    })
  },

  /* 12 ── Director Change (draft — workflow demo) ─────────── */
  {
    code: 'director-change',
    serviceSlug: 'director-change',
    title: { en: 'Director Change Application', ne: 'सञ्चालक परिवर्तन निवेदन' },
    description: { en: 'DRAFT — application for director appointment/removal', ne: 'मस्यौदा — सञ्चालक नियुक्ति/हटाउने निवेदन' },
    docType: 'application',
    status: 'draft',
    spec: templateSpecSchema.parse({
      ...OFFICE_OCR,
      docType: 'application',
      language: 'ne',
      sections: [
        { id: 'party', title: { en: 'Company & applicant', ne: 'कम्पनी तथा निवेदक' }, step: 1 },
        { id: 'capital', title: { en: 'Director changes', ne: 'सञ्चालक परिवर्तन' }, step: 2 },
        { id: 'sign', title: { en: 'Date & signature', ne: 'मिति तथा हस्ताक्षर' }, step: 3 }
      ],
      fields: [
        COMPANY_SELECTOR,
        ...APPLICANT_FIELDS.slice(0, 3),
        { key: 'new_directors', label: { en: 'Directors to appoint', ne: 'नियुक्त हुने सञ्चालकहरू' }, type: 'repeating_table', section: 'capital', step: 2, colSpan: 3, tableColumns: DIRECTOR_COLS },
        ta('removal_reason', 'Reason for removal (if any)', 'हटाउनुपर्ने कारण (भए)', { section: 'capital', step: 2, colSpan: 3 }),
        date('resolution_date', 'Board resolution date (BS)', 'निर्णय मिति (वि.सं.)', { required: true, section: 'capital', step: 2, printFormat: 'dateBSFull' as const }),
        date('date_bs', 'Application date (BS)', 'निवेदन मिति (वि.सं.)', { required: true, section: 'sign', step: 3, printFormat: 'dateBSFull' as const })
      ],
      numbering: { enabled: true, pattern: 'OCR/{FY}/DIR/{SEQ}', scope: 'company', useFiscalYear: true, prefix: 'DIR' },
      pricing: { free: false, priceNpr: 800, govFeeNpr: 0, requiresPayment: true },
      disclaimer: DISCLAIMER,
      blocks: [
        { type: 'title', text: { en: 'Director Change Application', ne: 'सञ्चालक परिवर्तन सम्बन्धी निवेदन पत्र' } },
        { type: 'subject', text: { en: 'Regarding appointment and removal of directors', ne: 'सञ्चालक नियुक्ति तथा हटाउने सम्बन्धमा' } },
        { type: 'salutation', text: { en: 'Respected Chief of Office,', ne: 'श्रीमान् कार्यालय प्रमुखज्यू,' } },
        { type: 'paragraph', text: { en: 'DRAFT CONTENT — this template has not completed legal review yet.', ne: 'मस्यौदा सामग्री — यो ढाँचा अझै कानुनी समीक्षामा छ।' } }
      ]
    })
  }
];

/* ── runner ─────────────────────────────────────────────────── */
export interface SeedReport {
  seeded: number;
  skipped: number;
}

export async function runPhase4Seed(db: D1Database): Promise<SeedReport> {
  const report: SeedReport = { seeded: 0, skipped: 0 };
  const now = new Date().toISOString();

  for (const tpl of TEMPLATES) {
    const existing = await db
      .prepare('SELECT id FROM document_templates WHERE code = ?')
      .bind(tpl.code)
      .first<{ id: string }>();
    if (existing) {
      report.skipped++;
      continue;
    }

    const service = await db
      .prepare('SELECT id FROM services WHERE slug = ?')
      .bind(tpl.serviceSlug)
      .first<{ id: string }>();
    if (!service) {
      logLine('warn', { message: 'phase4-seed: service not found', slug: tpl.serviceSlug, template: tpl.code });
      report.skipped++;
      continue;
    }

    const templateId = uuid();
    const versionId = uuid();
    await db.batch([
      db
        .prepare(
          `INSERT INTO document_templates (id, service_id, code, title_json, description_json, file_format, is_active, doc_type, current_version_no, created_at, updated_at)
           VALUES (?,?,?,?,?,'both',1,?,1,?,?)`
        )
        .bind(templateId, service.id, tpl.code, JSON.stringify(tpl.title), JSON.stringify(tpl.description), tpl.docType, now, now),
      db
        .prepare(
          `INSERT INTO document_template_versions (id, template_id, version_no, changelog, body_template_json, status, published_at, created_at)
           VALUES (?,?,?,?,?,?,?,?)`
        )
        .bind(
          versionId,
          templateId,
          1,
          'Initial seed (eKagajSetu assistance format with disclaimer)',
          JSON.stringify(tpl.spec),
          tpl.status,
          tpl.status === 'approved' ? now : null,
          now
        )
    ]);
    report.seeded++;
  }

  logLine('info', { message: 'phase4-seed complete', ...report });
  return report;
}
