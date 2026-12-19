/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — बैठकको निर्णय (माइन्युट) — Universal / General Meeting
   master seed.

   Publishes the ORIGINAL "Universal_Meeting_Minute_Dynamic_Template
   .docx" on the EXISTING Board Meeting Minute service card (slug
   board-minute — shown in Public Portal → All Services and Visitor
   Dashboard → Generate Document; title, icon and price untouched,
   refreshed copy only), as template `general-minute` linked to the
   सामान्य साधारण सभा (General Meeting) choice of the wizard's
   five-option minute-type picker:

     १. वार्षिक साधारण सभा (AGM)        → agm-minute     (agm seed)
     २. दफा ५१ (Section 51)             → dafa51-logat   (dafa51 seed)
     ३. दफा ९२ (Section 92)             → dafa92         (dafa92 seed)
     ४. अडिटर परिवर्तनको माइन्युट       → auditor-change (auditor seed)
     ५. सामान्य साधारण सभा (General)     → general-minute (THIS seed)

   The master is the UNIVERSAL meeting-minute format (बैठकको निर्णय
   (माइन्युट)) in Unicode Kalimati — suitable for every government,
   non-government, corporate, committee and general organization:
   the centered entity header (name, subtitle/type, ठेगानाः, दर्ता /
   पान / कोड नं.ः | सम्पर्कः strip), the meeting-reference table
   (बैठक / निर्णय नं.ः + आ.व. / सत्रः + मितिः + समयः), the centered
   document title, the opening sentence (आज मिति … गते … बजे … मा …
   को … को अध्यक्षतामा … बसी … सर्वसम्मत निर्णयहरु पारित गरियो ।),
   the उपस्थिति attendance table (सि.नं. | नाम, थर | पद / भूमिका /
   हैसियत | कैफियत / विवरण | दस्तखत), छलफलका विषय / प्रस्तावहरु
   (१. २. ३. …), निर्णयहरु (निर्णय नं. १ः २ः ३ः …), the closing
   sentence, and the certification block ((कार्यालय / संस्था / समितिको
   छाप) + तयार गर्ने / सदस्य सचिवः | प्रमाणित गर्ने + नामः + पदः).
   Every {{placeholder}} is replaced run-aware on the ORIGINAL Word
   layout (Kalimati, margins, alignment, tables, line breaks,
   signature and stamp spaces preserved byte-for-byte).

   Token contract — general-minute (31 unique tokens; 16 bound
   singles + the attendance tableRows binding + the proposals and
   decisions listBlock bindings; the {{attendee_2_*}} /
   {{attendee_3_*}} sample tokens are consumed by the table rebuild
   and the {{proposal_2}}/{{proposal_3}} / {{decision_2}}/
   {{decision_3}} sample lines by the list blocks — the rosters
   decide how many lines print):
     {{entity_name}}         ×3  → entity_name        (occurrences all —
                                    centered header, opening sentence,
                                    प्रमाणित गर्ने block)
     {{entity_subtitle}}     ×1  → entity_subtitle    (centered under
                                    the name — org type / session label)
     {{entity_address}}      ×1  → registered_address (ठेगानाः header
                                    strip; vault-composed, editable)
     {{reg_or_code_no}}      ×1  → reg_or_code_no     (दर्ता / पान /
                                    कोड नं.ः strip; vault registration
                                    no. auto-fill)
     {{contact_info}}        ×1  → contact_info       (सम्पर्कः strip)
     {{minute_no}}           ×1  → minute_no — nepaliDigits (बैठक /
                                    निर्णय नं.ः reference cell)
     {{fiscal_or_session}}   ×1  → fiscal_or_session  (आ.व. / सत्रः
                                    reference cell)
     {{meeting_date}}        ×2  → meeting_date — TWO bindings, in
                                    order: the FIRST remaining
                                    occurrence is the reference table's
                                    मितिः cell and prints bsDateDanda
                                    (२०८२।०८।१५); the second is the
                                    opening sentence and prints
                                    "{value|bsYear} साल
                                    {value|bsMonthName} महिना
                                    {value|bsDay}" (… गते follows in
                                    the master text)
     {{meeting_time}}        ×2  → meeting_time — nepaliDigits,
                                    occurrences all (समयः reference
                                    cell + the opening's "… बजे")
     {{meeting_title}}       ×1  → meeting_title      (the centered
                                    document title)
     {{meeting_venue}}       ×1  → meeting_venue      (opening: "… मा")
     {{meeting_type}}        ×1  → meeting_type       (opening: "… बसी")
     {{chairperson_name}}    ×2  → chairperson_name   (occurrences all —
                                    opening "… को अध्यक्षतामा" and
                                    प्रमाणित गर्ने नामः)
     {{chairperson_role}}    ×2  → chairperson_role   (occurrences all —
                                    opening "… को {role} {name} को
                                    अध्यक्षतामा" and प्रमाणित गर्ने पदः)
     {{secretary_name}}      ×1  → secretary_name     (तयार गर्ने /
                                    सदस्य सचिवः in the certification
                                    block)
     tableRows attendance → the उपस्थिति roster — one table row per
                             attendee (सि.नं. {i} in Nepali digits,
                             नाम, थर, पद / हैसियत, कैफियत; दस्तखत
                             stays the blank signing column)
     listBlock proposals    → the छलफलका विषय / प्रस्तावहरु lines —
                             one paragraph per proposal, numbered
                             "१. २. ३. …" exactly like the master
                             (opt-in listLineTemplate '{i}. {value}')
     listBlock decisions    → the निर्णयहरु lines — one paragraph per
                             resolution, numbered "निर्णय नं. १ः २ः ३ः
                             …" exactly like the master (opt-in
                             listLineTemplate 'निर्णय नं. {i}ः {value}')

   Attendance: the master's उपस्थिति table is rebuilt via the
   tableRows engine mode — one row per attendee, cloned from the
   sample row's formatting; the vault's shareholders auto-arrange
   onto the roster (name / post from their director positions) and
   every value stays editable. The chairperson is a plain
   visitor-entered field (the universal format's chair may sit
   outside the attendance list) printing in the opening sentence and
   the certification block.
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
const TEMPLATE_CODE = 'general-minute';
const MASTER_VERSION = '1.0';
/* Form-layout revision (marker-guarded in system_settings under
   'seed.general_minute.form_rev') — bumped whenever the form is
   rearranged so the seed republishes fresh approved versions. */
const FORM_REVISION = 2;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MASTER_FILE = 'general-minute-v1.docx';
const MASTER_KEY = 'templates/master/general-minute/v1/master.docx';
const REFERENCE_KEY = 'templates/master/general-minute/v1/reference.pdf';
const TITLE_EN = 'बैठकको निर्णय (माइन्युट) — सार्वजनिक ढाँचा (Universal Meeting Minute)';
const TITLE_NE = 'बैठकको निर्णय (माइन्युट) — जुनै संस्थाका लागि सार्वजनिक ढाँचा';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface GeneralMinuteSeedReport {
  published: boolean;
  serviceUpdated: boolean;
  templates: { code: string; version?: number; sha256?: string }[];
  reason?: string;
}

/* ═══════════════════════════════════════════════════════════════
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the
   universal meeting-minute master; singles run in ARRAY order —
   MEETING_DATE_REF must precede MEETING_DATE_FULL so the reference
   table's cell takes the danda date and the opening sentence the
   full "साल / महिना / गते" phrase)
   ═══════════════════════════════════════════════════════════════ */
const PARSED_BINDINGS: ReturnType<typeof masterBindingSchema.parse>[] = masterBindingSchema.array().parse([

  /* ── attendance table (tableRows) — runs FIRST, rebuilding the
     उपस्थिति table's data rows from the attendance roster (and
     consuming the {{attendee_1_*}} / {{attendee_2_*}} /
     {{attendee_3_*}} sample tokens) before the name-based single
     bindings apply ── */
  {
    token: 'ATTENDANCE_TABLE',
    find: '{{attendee_1_name}}',
    fromField: 'attendance',
    repeatMode: 'tableRows',
    tableHeaderFind: 'नाम, थर',
    sampleRowFind: '{{attendee_1_name}}',
    cellTemplates: [
      /* सि.नं. — 1-based Nepali row number */
      { find: '१', template: '{i}', cell: 0 },
      /* नाम, थर */
      { find: '{{attendee_1_name}}', template: '{name}', cell: 1 },
      /* पद / भूमिका / हैसियत */
      { find: '{{attendee_1_role}}', template: '{post}', cell: 2 },
      /* कैफियत / विवरण — optional per attendee: an empty remark
         CLEARS the sample text (emptyTemplate) instead of erroring,
         so the cell prints blank exactly like the original */
      { find: '{{attendee_1_remarks}}', template: '{remarks}', cell: 3, optional: true, emptyTemplate: '' }
    ]
  },

  /* ── entity header — the centered name prints again in the
     opening sentence and the प्रमाणित गर्ने block ── */
  {
    token: 'ENTITY_NAME',
    find: '{{entity_name}}',
    fromField: 'entity_name',
    occurrences: 'all'
  },
  {
    token: 'ENTITY_SUBTITLE',
    find: '{{entity_subtitle}}',
    fromField: 'entity_subtitle',
    occurrences: 'first'
  },
  {
    token: 'ENTITY_ADDRESS',
    find: '{{entity_address}}',
    fromField: 'registered_address',
    occurrences: 'first'
  },
  {
    token: 'REG_OR_CODE_NO',
    find: '{{reg_or_code_no}}',
    fromField: 'reg_or_code_no',
    occurrences: 'first'
  },
  {
    token: 'CONTACT_INFO',
    find: '{{contact_info}}',
    fromField: 'contact_info',
    occurrences: 'first'
  },

  /* ── meeting reference table (बैठक / निर्णय नं.ः + आ.व. / सत्रः) ── */
  {
    token: 'MINUTE_NO',
    find: '{{minute_no}}',
    fromField: 'minute_no',
    valueTransform: 'nepaliDigits',
    occurrences: 'first'
  },
  {
    token: 'FISCAL_OR_SESSION',
    find: '{{fiscal_or_session}}',
    fromField: 'fiscal_or_session',
    occurrences: 'first'
  },

  /* ── dates — the reference table's मितिः cell is the FIRST
     occurrence in document order; it prints the danda style, then
     the opening sentence's remaining occurrence prints the full
     "… साल … महिना …" phrase (गते follows in the master text) ── */
  {
    token: 'MEETING_DATE_REF',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    valueTransform: 'bsDateDanda',
    occurrences: 'first'
  },
  {
    token: 'MEETING_DATE_FULL',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'first'
  },
  {
    token: 'MEETING_TIME',
    find: '{{meeting_time}}',
    fromField: 'meeting_time',
    valueTransform: 'nepaliDigits',
    occurrences: 'all'
  },

  /* ── opening sentence (आज मिति … गते … बजे … मा … को … को
     अध्यक्षतामा … बसी …) + the centered document title ── */
  {
    token: 'MEETING_VENUE',
    find: '{{meeting_venue}}',
    fromField: 'meeting_venue',
    occurrences: 'first'
  },
  {
    token: 'MEETING_TITLE',
    find: '{{meeting_title}}',
    fromField: 'meeting_title',
    occurrences: 'first'
  },
  {
    token: 'MEETING_TYPE',
    find: '{{meeting_type}}',
    fromField: 'meeting_type',
    occurrences: 'first'
  },

  /* ── chair / signatory — prints in the opening sentence and the
     प्रमाणित गर्ने certification block ── */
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

  /* ── certification block (तयार गर्ने / सदस्य सचिवः) ── */
  {
    token: 'SECRETARY_NAME',
    find: '{{secretary_name}}',
    fromField: 'secretary_name',
    occurrences: 'first'
  },

  /* ── छलफलका विषय / प्रस्तावहरु — one paragraph per proposal,
     numbered १. २. ३. … exactly like the master's sample lines
     (opt-in listLineTemplate; the default क) ख) ग) prefix is NOT
     used so the original numbering style prints unchanged) ── */
  {
    token: 'PROPOSALS',
    find: '{{proposal_1}}',
    fromField: 'proposals',
    repeatMode: 'listBlock',
    founderNameColumn: 'text',
    blockFind: ['{{proposal_1}}', '{{proposal_2}}', '{{proposal_3}}'],
    listLineTemplate: '{i}. {value}'
  },

  /* ── निर्णयहरु — one paragraph per resolution, numbered निर्णय
     नं. १ः २ः ३ः … exactly like the master's sample lines ── */
  {
    token: 'DECISIONS',
    find: '{{decision_1}}',
    fromField: 'decisions',
    repeatMode: 'listBlock',
    founderNameColumn: 'text',
    blockFind: ['{{decision_1}}', '{{decision_2}}', '{{decision_3}}'],
    listLineTemplate: 'निर्णय नं. {i}ः {value}'
  }
] satisfies MasterBindingInput[]);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched; ALL FIVE formats now carry their
   own official masters)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'Choose the meeting type — वार्षिक साधारण सभा (AGM) renders the original निवेदन + माइन्युट pack, दफा ५१ (Section 51) the official share-capital statement, दफा ९२ (Section 92) the director-disclosure जानकारी, अडिटर परिवर्तन (Auditor Change) the decision pack with the दफा १११(३) intimation and appointment letters, and सामान्य साधारण सभा (General Meeting) the universal बैठकको निर्णय (माइन्युट) for any government, NGO/INGO, company, committee or general organization — entity header, meeting reference, attendance table, proposals, unanimous resolutions, member secretary and certification block — all in Unicode Kalimati.',
    'बैठकको प्रकार छान्नुहोस् — वार्षिक साधारण सभा (AGM) मूल निवेदन + माइन्युट प्याकबाटै बन्छ, दफा ५१ (Section 51) ले शेयर–पूँजी लगत, दफा ९२ (Section 92) ले सञ्चालक जानकारी, अडिटर परिवर्तनले दफा १११(३) जानकारी पत्र र नियुक्ति पत्रसहितको निर्णय प्याक, र सामान्य साधारण सभाले जुनसुकै सरकारी, गैरसरकारी, कम्पनी, समिति वा सामान्य संस्थाका लागि बैठकको निर्णय (माइन्युट) — संस्था शीर्षक, बैठक विवरण, उपस्थिति तालिका, प्रस्ताव, सर्वसम्मत निर्णय, सदस्य सचिव र प्रमाणन खण्डसहित — तयार गर्छ — सबै युनिकोड कलिमतीमा।'
  ),
  purpose: bi(
    'Official meeting minutes on the exact wording of the source documents — the AGM application + minute pack (Companies Act 2063), the Section 51 share-capital statement, the Section 92 director disclosure, the auditor-change decision with the दफा १११(३) OCR intimation and appointment letters, and the universal बैठकको निर्णय (माइन्युट) suitable for every government, non-government, corporate, committee and general organization — attendance table, proposals, unanimous resolutions, member secretary and the प्रमाणित गर्ने certification block.',
    'मूल कागजातकै कानुनी भाषामा आधिकारिक बैठक निर्णय — AGM निवेदन + माइन्युट प्याक (कम्पनी ऐन, २०६३), दफा ५१ शेयर–पूँजी लगत, दफा ९२ सञ्चालक जानकारी, दफा १११(३) जानकारी पत्र र नियुक्ति पत्रसहितको लेखापरीक्षक परिवर्तन निर्णय, र जुनसुकै सरकारी, गैरसरकारी, कम्पनी, समिति वा सामान्य संस्थाका लागि उपयुक्त बैठकको निर्णय (माइन्युट) — उपस्थिति तालिका, प्रस्ताव, सर्वसम्मत निर्णय, सदस्य सचिव र प्रमाणित गर्ने खण्डसहित।'
  ),
  requirements: [
    bi('Meeting type — five options, all active: AGM, दफा ५१ (Section 51), दफा ९२ (Section 92), अडिटर परिवर्तन (Auditor Change) and सामान्य साधारण सभा (General Meeting)', 'बैठकको प्रकार — पाँच विकल्प, सबै सक्रिय: AGM, दफा ५१ (Section 51), दफा ९२ (Section 92), अडिटर परिवर्तन र सामान्य साधारण सभा'),
    bi('Entity / company details — name, type, registration / PAN / office code, address and contact (auto-filled from your vault)', 'संस्था / कम्पनी विवरण — नाम, प्रकार, दर्ता / पान / कोड नं., ठेगाना र सम्पर्क (भल्टबाट स्वतः)'),
    bi('Meeting reference — decision no., fiscal year / session, date (BS), time and venue', 'बैठक सन्दर्भ — निर्णय नं., आ.व. / सत्र, मिति (वि.सं.), समय र स्थान'),
    bi('उपस्थिति — attendee name, role / capacity and remarks (vault auto-fill; दस्तखत stays blank)', 'उपस्थिति — उपस्थितको नाम, पद / हैसियत र कैफियत (भल्टबाट स्वतः; दस्तखत खाली)'),
    bi('Proposals (छलफलका विषय) and unanimous resolutions (निर्णयहरु) — add or remove as many as the meeting passed', 'प्रस्ताव (छलफलका विषय) र सर्वसम्मत निर्णयहरु — बैठकले पारित गरेअनुसार थप्न / हटाउन मिल्ने'),
    bi('Chairperson and member-secretary names for the opening sentence and the प्रमाणित गर्ने certification block', 'सुरुको अनुच्छेद र प्रमाणित गर्ने खण्डका लागि अध्यक्ष र सदस्य सचिवका नाम')
  ],
  steps: [
    bi('Choose the meeting type from the five options and Continue', 'पाँच विकल्पमध्ये बैठकको प्रकार छानेर अगाडि बढ्नुहोस्'),
    bi('Fill the entity, meeting, attendance, proposals and decision details — vault auto-fill', 'संस्था, बैठक, उपस्थिति, प्रस्ताव र निर्णय विवरण भर्नुहोस् — भल्टबाट स्वतः'),
    bi('Preview the document on the original official Word layout', 'मूल आधिकारिक वर्ड ढाँचामै कागजात हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign, stamp and file with the concerned office', 'PDF/DOCX डाउनलोड गरी दस्तखत र छाप गरेर सम्बन्धित कार्यालयमा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */

function buildGeneralMinuteSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Internal — all organizations',
    officeNe: 'आन्तरिक — सबै संस्थाहरुका लागि',
    docType: 'minutes',
    language: 'ne',
    sections: [
      { id: 'entity', title: { en: 'Entity & header details', ne: 'संस्था र शीर्षक विवरण' }, step: 1 },
      { id: 'meeting', title: { en: 'Meeting & attendance', ne: 'बैठक र उपस्थिति' }, step: 2 },
      { id: 'business', title: { en: 'Proposals, decisions & certification', ne: 'प्रस्ताव, निर्णय र प्रमाणन' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — entity & header details ── */
      {
        key: 'company',
        label: { en: 'Company / entity (vault)', ne: 'कम्पनी / संस्था (भल्ट)' },
        type: 'company', required: false, section: 'entity', step: 1, colSpan: 2,
        help: {
          en: 'Pick a saved company to auto-fill the name, registration number and address — every value stays editable. Skip this for organizations outside your vault (offices, committees, NGOs).',
          ne: 'सुरक्षित कम्पनी छान्दा नाम, दर्ता नं. र ठेगाना भल्टबाट स्वतः भरिन्छ — सबै मान सम्पादन गर्न मिल्छ। भल्टमा नभएका संस्था (कार्यालय, समिति, गैरसरकारी संस्था) का लागि छाड्नुहोस्।'
        }
      },
      {
        key: 'entity_name',
        label: { en: 'Entity name (as printed)', ne: 'संस्थाको नाम (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'entity', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'सगरमाथा सामुदायिक विकास संस्था', en: 'सगरमाथा सामुदायिक विकास संस्था' },
        help: {
          en: 'Printed centered at the very top of the document, in the opening sentence (… को) and in the प्रमाणित गर्ने block. Auto-filled from the selected company — edit freely.',
          ne: 'कागजातको सबैभन्दा माथि बीच भागमा, सुरुको अनुच्छेदमा (… को) र प्रमाणित गर्ने खण्डमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ — स्वतन्त्र रूपमा सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'entity_subtitle',
        label: { en: 'Entity type / subtitle', ne: 'संस्थाको प्रकार / उपशीर्षक' },
        type: 'text', required: true, section: 'entity', step: 1, colSpan: 2,
        placeholder: { ne: 'गैरसरकारी संस्था', en: 'गैरसरकारी संस्था' },
        help: {
          en: 'Printed centered right under the entity name — the organization type or subtitle, e.g. गैरसरकारी संस्था, स्थानीय तह, उपसमिति, प्रा. लि. or a session label.',
          ne: 'संस्थाको नामको ठीक मुनि बीच भागमा छापिन्छ — संस्थाको प्रकार वा उपशीर्षक, जस्तै गैरसरकारी संस्था, स्थानीय तह, उपसमिति, प्रा. लि. वा सत्र सङ्केत।'
        }
      },
      {
        key: 'reg_or_code_no',
        label: { en: 'Registration / PAN / office code no.', ne: 'दर्ता / पान / कोड नं.' },
        type: 'text', required: true, section: 'entity', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed on the header strip (दर्ता / पान / कोड नं.ः) — the company registration number, PAN, or the office/committee code. Auto-filled from the selected company.',
          ne: 'शीर्षक पट्टीमा (दर्ता / पान / कोड नं.ः) छापिन्छ — कम्पनी दर्ता नं., पान वा कार्यालय / समिति कोड। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'contact_info',
        label: { en: 'Contact info', ne: 'सम्पर्क' },
        type: 'text', required: true, section: 'entity', step: 1,
        placeholder: { ne: '९८४१२३४५६७ / ०१-४२३४५६७', en: '९८४१२३४५६७ / ०१-४२३४५६७' },
        help: {
          en: 'Printed on the header strip (सम्पर्कः) — a phone number, email or both.',
          ne: 'शीर्षक पट्टीमा (सम्पर्कः) छापिन्छ — फोन नम्बर, इमेल वा दुवै।'
        }
      },
      {
        key: 'registered_address',
        label: { en: 'Address (as printed)', ne: 'ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'entity', step: 1, colSpan: 2,
        placeholder: { ne: 'काठमाडौं महानगरपालिका–१०, न्यूरोड, काठमाडौं', en: 'काठमाडौं महानगरपालिका–१०, न्यूरोड, काठमाडौं' },
        help: {
          en: 'Printed on the header strip (ठेगानाः). Composed from your vault (street, municipality, वडा, district) when a company is selected — fully editable.',
          ne: 'शीर्षक पट्टीमा (ठेगानाः) छापिन्छ। कम्पनी छानेमा भल्टबाट (टोल, नगरपालिका, वडा, जिल्ला) स्वतः बन्छ — पूर्ण रूपमा सम्पादन गर्न मिल्छ।'
        }
      },

      /* ── Step 2 — meeting & attendance ── */
      {
        key: 'minute_no',
        label: { en: 'Meeting / decision no.', ne: 'बैठक / निर्णय नं.' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: '१५', en: '१५' },
        help: {
          en: 'Printed in the meeting-reference table (बैठक / निर्णय नं.ः). Type digits only — they print in Nepali numerals (25 → २५).',
          ne: 'बैठक सन्दर्भ तालिकामा (बैठक / निर्णय नं.ः) छापिन्छ। अंक मात्र लेख्नुहोस् — नेपाली अंकमा छापिन्छ (25 → २५)।'
        }
      },
      {
        key: 'fiscal_or_session',
        label: { en: 'Fiscal year / session', ne: 'आ.व. / सत्र' },
        type: 'text', required: true, section: 'meeting', step: 2,
        defaultValue: defaultFiscalYear(),
        help: {
          en: 'Printed in the meeting-reference table (आ.व. / सत्रः) — e.g. २०८२/०८३ or the session label (वार्षिक सभा, ११औं सत्र).',
          ne: 'बैठक सन्दर्भ तालिकामा (आ.व. / सत्रः) छापिन्छ — जस्तै २०८२/०८३ वा सत्र (वार्षिक सभा, ११औं सत्र)।'
        }
      },
      {
        key: 'meeting_date',
        label: { en: 'Meeting date (BS)', ne: 'बैठकको मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 2,
        help: {
          en: 'Printed twice — the reference table shows मितिः २०८२।०८।१५ and the opening sentence reads "आज मिति २०८२ साल भदौ महिना १५ गते …" (the words साल / महिना / गते compose automatically).',
          ne: 'दुई ठाउँमा छापिन्छ — सन्दर्भ तालिकामा मितिः २०८२।०८।१५ र सुरुको अनुच्छेदमा "आज मिति २०८२ साल भदौ महिना १५ गते …" (साल / महिना / गते शब्द स्वतः जोडिन्छन्)।'
        }
      },
      {
        key: 'meeting_time',
        label: { en: 'Meeting time', ne: 'बैठकको समय' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: '११:००', en: '११:००' },
        help: {
          en: 'Printed in the reference table (समयः) and the opening sentence (… बजे). Enter the time only (e.g. 11:00 or ११:००) — "बजे" is already printed by the document.',
          ne: 'सन्दर्भ तालिकामा (समयः) र सुरुको अनुच्छेदमा (… बजे) छापिन्छ। समय मात्र लेख्नुहोस् (जस्तै 11:00 वा ११:००) — "बजे" कागजातमा पहिले नै छापिन्छ।'
        }
      },
      {
        key: 'meeting_venue',
        label: { en: 'Meeting venue', ne: 'बैठक बसेको स्थान' },
        type: 'text', required: true, section: 'meeting', step: 2, colSpan: 2,
        placeholder: { ne: 'केन्द्रीय कार्यालय, काठमाडौं', en: 'केन्द्रीय कार्यालय, काठमाडौं' },
        help: {
          en: 'Printed in the opening sentence (आज मिति … गते … बजे {venue} मा …) — the hall or office where the meeting sat.',
          ne: 'सुरुको अनुच्छेदमा (आज मिति … गते … बजे {स्थान} मा …) छापिन्छ — बैठक बसेको हल वा कार्यालय।'
        }
      },
      {
        key: 'meeting_title',
        label: { en: 'Document title', ne: 'कागजातको शीर्षक' },
        type: 'text', required: true, section: 'meeting', step: 2, colSpan: 2,
        defaultValue: 'बैठकको निर्णय (माइन्युट)',
        placeholder: { ne: 'बैठकको निर्णय (माइन्युट)', en: 'बैठकको निर्णय (माइन्युट)' },
        help: {
          en: 'The centered main heading of the document. Defaults to बैठकको निर्णय (माइन्युट) — rename to your meeting (e.g. त्रैमासिक समीक्षा बैठकको निर्णय).',
          ne: 'कागजातको बीच भागमा छापिने मुख्य शीर्षक। पूर्वनिर्धारित — बैठकको निर्णय (माइन्युट) — आफ्नो बैठकअनुसार फेर्नुहोस् (जस्तै त्रैमासिक समीक्षा बैठकको निर्णय)।'
        }
      },
      {
        key: 'meeting_type',
        label: { en: 'Meeting type (in the sentence)', ne: 'बैठकको प्रकार (वाक्यमा आउने)' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: 'साधारण सभा', en: 'साधारण सभा' },
        help: {
          en: 'Printed in the opening sentence (… को अध्यक्षतामा {type} बसी …) — e.g. साधारण सभा, बोर्ड बैठक, समिति बैठक, वार्षिक साधारण सभा.',
          ne: 'सुरुको अनुच्छेदमा (… को अध्यक्षतामा {प्रकार} बसी …) छापिन्छ — जस्तै साधारण सभा, बोर्ड बैठक, समिति बैठक, वार्षिक साधारण सभा।'
        }
      },
      {
        key: 'chairperson_name',
        label: { en: 'Chairperson / coordinator name', ne: 'अध्यक्ष / संयोजकको नाम' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: 'रामबहादुर शर्मा', en: 'रामबहादुर शर्मा' },
        help: {
          en: 'Printed in the opening sentence (… को अध्यक्षतामा) and the प्रमाणित गर्ने block (नामः) — the person who presided over the meeting.',
          ne: 'सुरुको अनुच्छेदमा (… को अध्यक्षतामा) र प्रमाणित गर्ने खण्डमा (नामः) छापिन्छ — बैठकको अध्यक्षता गर्नुहुने व्यक्ति।'
        }
      },
      {
        key: 'chairperson_role',
        label: { en: 'Chairperson role', ne: 'अध्यक्षको पद' },
        type: 'text', required: true, section: 'meeting', step: 2,
        placeholder: { ne: 'अध्यक्ष', en: 'अध्यक्ष' },
        help: {
          en: 'Printed in the opening sentence (… को {role} {name} को अध्यक्षतामा) and the प्रमाणित गर्ने block (पदः) — e.g. अध्यक्ष, संयोजक, अध्यक्षमा, प्रमुख.',
          ne: 'सुरुको अनुच्छेदमा (… को {पद} {नाम} को अध्यक्षतामा) र प्रमाणित गर्ने खण्डमा (पदः) छापिन्छ — जस्तै अध्यक्ष, संयोजक, अध्यक्षमा, प्रमुख।'
        }
      },
      {
        key: 'attendance',
        label: { en: 'Attendance (attendees present)', ne: 'उपस्थिति (उपस्थित सहभागी)' },
        type: 'repeating_table', required: true, section: 'meeting', step: 2, colSpan: 2,
        tableColumns: [
          { key: 'name', label: { en: 'Attendee name', ne: 'नाम, थर' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Role / capacity', ne: 'पद / भूमिका / हैसियत' }, type: 'text', required: true },
          { key: 'remarks', label: { en: 'Remarks (optional)', ne: 'कैफियत / विवरण (ऐच्छिक)' }, type: 'text', required: false }
        ],
        help: {
          en: 'Printed on the उपस्थिति table (सि.नं. / नाम, थर / पद / कैफियत / दस्तखत). सि.नं. auto-numbers in Nepali digits; दस्तखत stays blank for hand signing. Your vault\'s shareholders auto-arrange here with their director posts — every value editable; add or remove rows freely.',
          ne: 'उपस्थिति तालिकामा (सि.नं. / नाम, थर / पद / कैफियत / दस्तखत) छापिन्छ। सि.नं. नेपाली अंकमा स्वतः क्रमांकित; दस्तखत हस्ताक्षरका लागि खाली रहन्छ। भल्टका शेयरधनी संचालक पदसहित स्वतः मिलाइन्छन् — सबै मान सम्पादन गर्न मिल्छ; पंक्ति थप्न / हटाउन स्वतन्त्र।'
        }
      },

      /* ── Step 3 — proposals, decisions & certification ── */
      {
        key: 'proposals',
        label: { en: 'Proposals / agenda discussed (छलफलका विषय)', ne: 'छलफलका विषय / प्रस्तावहरु' },
        type: 'repeating_table', required: true, section: 'business', step: 3, colSpan: 2,
        defaultValue: [{ text: '' }, { text: '' }, { text: '' }],
        tableColumns: [
          { key: 'text', label: { en: 'Proposal', ne: 'प्रस्ताव / छलफलको विषय' }, type: 'text', required: true }
        ],
        help: {
          en: 'Printed under छलफलका विषय / प्रस्तावहरुः numbered १. २. ३. … exactly like the original — one line per proposal; add or remove rows as the meeting discussed.',
          ne: 'छलफलका विषय / प्रस्तावहरुः मुनि मूल कागजातझैँ १. २. ३. … क्रममा छापिन्छ — एक प्रस्ताव एक पंक्ति; बैठकले छलफल गरेअनुसार पंक्ति थप्न / हटाउनुहोस्।'
        }
      },
      {
        key: 'decisions',
        label: { en: 'Unanimous resolutions (निर्णयहरु)', ne: 'निर्णयहरु (सर्वसम्मत)' },
        type: 'repeating_table', required: true, section: 'business', step: 3, colSpan: 2,
        defaultValue: [{ text: '' }, { text: '' }, { text: '' }],
        tableColumns: [
          { key: 'text', label: { en: 'Resolution', ne: 'निर्णय' }, type: 'text', required: true }
        ],
        help: {
          en: 'Printed under निर्णयहरुः numbered निर्णय नं. १ः २ः ३ः … exactly like the original — one line per resolution; add or remove rows as the meeting passed.',
          ne: 'निर्णयहरुः मुनि मूल कागजातझैँ निर्णय नं. १ः २ः ३ः … क्रममा छापिन्छ — एक निर्णय एक पंक्ति; बैठकले पारित गरेअनुसार पंक्ति थप्न / हटाउनुहोस्।'
        }
      },
      {
        key: 'secretary_name',
        label: { en: 'Member secretary / preparer name', ne: 'तयार गर्ने / सदस्य सचिवको नाम' },
        type: 'text', required: true, section: 'business', step: 3, colSpan: 2,
        placeholder: { ne: 'सीता शर्मा', en: 'सीता शर्मा' },
        help: {
          en: 'Printed in the certification block (तयार गर्ने / सदस्य सचिवः) — the person who prepared the minute.',
          ne: 'प्रमाणन खण्डमा (तयार गर्ने / सदस्य सचिवः) छापिन्छ — माइन्युट तयार गर्ने व्यक्ति।'
        }
      }
    ],
    /* master templates render from the original file — blocks are
       intentionally empty (the generic block preview is disabled) */
    blocks: [],
    header: {
      style: 'government',
      officeLines: [
        { en: 'Universal Meeting Minute', ne: 'बैठकको निर्णय (माइन्युट) — सार्वजनिक ढाँचा' }
      ]
    },
    numbering: { enabled: true, pattern: 'KS/{FY}/GEN/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'GEN' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original universal meeting-minute Word file with the original Nepali wording, centered headings, attendance table, proposals, resolutions, member-secretary line and the प्रमाणित गर्ने certification block. eKagajSetu adds no wording beyond the source; every value prints exactly as entered.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति मूल बैठकको निर्णय (माइन्युट) वर्ड फाइलबाटै तयार हुन्छ — मूल नेपाली भाषा, बीच शीर्षक, उपस्थिति तालिका, प्रस्ताव, निर्णय, सदस्य सचिव लहर र प्रमाणित गर्ने खण्डसहित। कागजसेतुले मूलभन्दा बाहिर कुनै भाषा थप्दैन; हरेक विवरण भरिएकै रूपमा छापिन्छ।'
    },
    legalNote: {
      en: 'The universal meeting-minute format suits every government, non-government, corporate, committee and general organization — the header, meeting reference, उपस्थिति attendance table, छलफलका विषय / प्रस्तावहरु, unanimous निर्णयहरु, तयार गर्ने / सदस्य सचिव line and the प्रमाणित गर्ने block reproduce the source document exactly. Names, posts, dates and numbers print only from the values you enter.',
      ne: 'सार्वजनिक बैठक निर्णय ढाँचा जुनसुकै सरकारी, गैरसरकारी, कम्पनी, समिति वा सामान्य संस्थाका लागि उपयुक्त छ — शीर्षक, बैठक सन्दर्भ, उपस्थिति तालिका, छलफलका विषय / प्रस्तावहरु, सर्वसम्मत निर्णयहरु, तयार गर्ने / सदस्य सचिव लहर र प्रमाणित गर्ने खण्ड मूल कागजातकै रूपमा छापिन्छन्। नाम, पद, मिति र अंक तपाईंले भरेकै मानबाट मात्र छापिन्छ।'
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

function readGeneralMinuteAsset(): Uint8Array | null {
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
        en: `Official ${TITLE_NE} rendered from the original universal meeting-minute Word template — every {{placeholder}} replaced on the original layout.`,
        ne: `मूल बैठकको निर्णय (माइन्युट) वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — मूल ढाँचामै सबै विवरण भरिन्छ।`
      }),
      now,
      now
    )
    .run();
  return id;
}

/* ═══════════════════════════════════════════════ RUN ═══ */
export async function runGeneralMinuteSeed(db: D1Database, bucket: R2Bucket): Promise<GeneralMinuteSeedReport> {
  const skip = (reason: string, serviceUpdated = false): GeneralMinuteSeedReport => ({
    published: false,
    serviceUpdated,
    templates: [{ code: TEMPLATE_CODE }],
    reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readGeneralMinuteAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'general-minute-seed: asset file not found', expected: `assets/master-templates/${MASTER_FILE}` });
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
    logLine('warn', { message: 'general-minute-seed: bindings not found in the master file', missing });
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
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.general_minute.form_rev'")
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
      logLine('warn', { message: 'general-minute-seed: reference PDF render failed', error: String(error) });
    }
  }

  const spec = buildGeneralMinuteSpec(sha256, referenceKey);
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
        `Master DOCX v${MASTER_VERSION} (form rev ${FORM_REVISION}) — ${TITLE_NE} on the existing Board Meeting Minute card's सामान्य साधारण सभा choice: the original universal meeting-minute Word layout (centered entity header + ठेगानाः / दर्ता-पान-कोड / सम्पर्क strip, बैठक-निर्णय-नं./आ.व.-सत्र/मिति/समय reference table, centered title, opening sentence, उपस्थिति attendance table, १. २. ३. proposals, निर्णय नं. १ः २ः ३ः resolutions, समापन sentence and the तयार गर्ने/सदस्य सचिव + प्रमाणित गर्ने certification block) — all 16 single {{placeholders}} (meeting date split: danda style in the reference cell, full साल/महिना/गते phrase in the opening) + the attendance tableRows binding (सि.नं. {i} in Nepali digits, name / post / remarks columns, दस्तखत signing blank) + the proposals and decisions listBlock bindings with the original numbering (१. … / निर्णय नं. १ः …) via the opt-in listLineTemplate`,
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
          en: `Official ${TITLE_NE} rendered from the original universal meeting-minute Word template — every value fills the original layout.`,
          ne: `मूल बैठकको निर्णय (माइन्युट) वर्ड ढाँचाबाटै तयार हुने ${TITLE_NE} — सबै विवरण मूल ढाँचामै भरिन्छ।`
        }),
        templateId
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.general_minute.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'general-minute-seed: published',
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
