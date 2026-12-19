/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — दर्ता ठेगाना परिवर्तन (Registered Address Change)
   master seed.

   Publishes the ORIGINAL "Neha_Tech_Address_Change_OCR_CAMIS.docx"
   (the official five-part registered-office address-change pack of
   an एकल शेयरधनी private limited company) as the master of the
   EXISTING address-change service card:

     • Service  : "Registered Address Change" (slug address-change —
                  the card shown in Public Portal → All Services and
                  Visitor Dashboard → Services; unchanged title, icon
                  and free status, refreshed copy only)
     • Template : address-change — the generic Phase-4 block version
                  is archived and replaced by an approved version
                  whose masterDocx config drives the run-aware OOXML
                  engine.

   The master contains FIVE documents in one file (page-break
   separated):
     1. निवेदन (application letter to the Registrar)
     2. एकल शेयरधनीको निर्णय (single shareholder decision / SGM minute)
     3. प्रबन्धपत्र तथा नियमावली संशोधनको तीन महले विवरण (4-column table)
     4. संशोधित प्रबन्धपत्र (दफा २ मात्र) — amended MOA clause
     5. संशोधित नियमावली (नियम २ मात्र) — amended AOA rule

   Dynamic values replaced on the original file (everything else —
   the addressee block, विषयः, महोदय, the full legal paragraphs,
   संलग्न कागजात list, प्रस्तावहरु, निर्णय २/३ wording, द्रष्टव्य notes,
   signature/stamp spacing, fonts, margins, page breaks — is
   preserved byte-for-byte):

     नेहा टेक प्रा. लि.          → company_name (13×)
     कम्पनी दर्ता नं. ……/पान नं. …… → registration_no / pan_no
     दर्ता नं. …… (शरीरमा)       → registration_no
     का.म.न.पा.–१०, काठमाडौँ     → old_address_short (4×, letterheads
                                    + meeting place, auto-composed)
     बागमती…काठमाडौँ…वडा नं. १०  → old_address_full (5×)
     बागमती…ललितपुर…वडा नं. ११   → new_address_full (7×)
     महेन्द्र चौधरी              → shareholder_name (8×, श्री kept)
     एकल संचालक / अध्यक्ष         → designation (2×)
     एकल शेयरधनी / अध्यक्ष        → designation (4×)
     उपस्थिति तालिका पंक्ति        → attendees roster (tableRows)
     तीनवटा कारण वाक्यांश          → reason (निवेदन / निर्णय १ / तीन महले)
     २०८३/०८४                   → letter_number
     चलानी नं.: …… / सम्पर्क नं.: …… → dispatch_number / company_contact
                                    (optional — blank keeps the dotted
                                    line for hand-filling)
     मितिः २०८३/… (लेटरहेड)      → application_date (bsDateSlash)
     (मिति …निर्णय / …गते बसेको)   → decision_date (references + paren
                                    headings, bsDateSlash)
     मितिः … (प्रमाणित खण्ड)       → decision_date (certifications)
     २०८३ साल … महिना … गते रोज …  → decision_date (bsYear/bsMonthName/
                                    bsDay/roj parts of the meeting line)

   Idempotent: when the active version already carries this exact
   master (same sha-256 + R2 key) nothing new is published; the R2
   copies are self-healed on every run.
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
import { bi } from '../lib/engine/types';

/* ── constants ──────────────────────────────────────────────── */
const SERVICE_SLUG = 'address-change';
const TEMPLATE_CODE = 'address-change';
const MASTER_VERSION = '1.0';
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const D = (n: number): string => '.'.repeat(n);

export interface AddressChangeSeedReport {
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
   1 — THE BINDINGS (exact literal text from the original DOCX;
   single-value bindings run in this order — the letterhead मितिः
   must be claimed by APPLICATION_DATE before CERT_DATES claims
   every remaining मितिः line, and श्री-prefixed names before the
   bare name)
   ═══════════════════════════════════════════════════════════════ */
const MASTER_BINDINGS: MasterBindingInput[] = [
  /* ── the उपस्थिति (attendance) table — rebuilt from the attendees
         roster FIRST, before any name/designation binding runs.
         Cell-scoped finds keep the address dots (26) replacement
         inside its own cell. ── */
  {
    token: 'ATTENDEES',
    find: 'श्री महेन्द्र चौधरी',
    fromField: 'attendees',
    repeatMode: 'tableRows',
    tableHeaderFind: 'सि.नं.',
    sampleRowFind: 'श्री महेन्द्र चौधरी',
    cellTemplates: [
      { find: '१.', template: '{i}.', cell: 0 },
      { find: 'श्री महेन्द्र चौधरी', template: 'श्री {full_name}', cell: 1 },
      { find: D(26), template: '{address}', cell: 2, optional: true },
      { find: 'एकल शेयरधनी / अध्यक्ष', template: '{designation}', cell: 3 }
    ]
  },
  /* ── letterhead strip: पत्र संख्या / चलानी / मिति ── */
  { token: 'LETTER_NO', find: '२०८३/०८४', fromField: 'letter_number', occurrences: 'first' },
  {
    token: 'DISPATCH_NO', find: `चलानी नं.: ${D(15)}`, fromField: 'dispatch_number',
    template: 'चलानी नं.: {value}', occurrences: 'first', optional: true
  },
  {
    token: 'APPLICATION_DATE', find: 'मितिः २०८३/....../......', fromField: 'application_date',
    valueTransform: 'bsDateSlash', template: 'मितिः {value}', occurrences: 'first'
  },
  /* ── registration strip + the body's (दर्ता नं. ……) ── */
  {
    token: 'REG_NO_HEAD', find: `कम्पनी दर्ता नं. ${D(30)}`, fromField: 'registration_no',
    template: 'कम्पनी दर्ता नं. {value}', occurrences: 'first'
  },
  {
    token: 'PAN_NO_HEAD', find: `पान नं. ${D(30)}`, fromField: 'pan_no',
    template: 'पान नं. {value}', occurrences: 'first'
  },
  {
    token: 'REG_NO_BODY', find: `(दर्ता नं. ${D(20)})`, fromField: 'registration_no',
    template: '(दर्ता नं. {value})', occurrences: 'first'
  },
  /* ── company name — everywhere (letterhead, application body,
         decision opening, certification blocks, MOA/AOA titles) ── */
  {
    token: 'COMPANY_NAME', find: 'नेहा टेक प्रा. लि.', fromField: 'company_name',
    occurrences: 'all'
  },
  /* ── addresses: the full old/new strings everywhere, then the
         short letterhead form (auto-composed from the old address) ── */
  {
    token: 'OLD_ADDRESS',
    find: 'बागमती प्रदेश, काठमाडौँ जिल्ला, काठमाडौँ महानगरपालिका वडा नं. १०',
    fromField: 'old_address_full', occurrences: 'all'
  },
  {
    token: 'NEW_ADDRESS',
    find: 'बागमती प्रदेश, ललितपुर जिल्ला, ललितपुर महानगरपालिका वडा नं. ११',
    fromField: 'new_address_full', occurrences: 'all'
  },
  {
    token: 'OLD_ADDRESS_SHORT',
    find: 'का.म.न.पा.–१०, काठमाडौँ',
    fromField: 'old_address_short', occurrences: 'all'
  },
  /* ── reason — the original words the same sample reason three
         different ways; every wording is replaced with the
         visitor's reason ── */
  {
    token: 'REASON_LETTER',
    find: 'व्यवसायिक तथा प्रशासनिक कार्य सञ्चालनमा सुगमता ल्याउनको लागि',
    fromField: 'reason', occurrences: 'first'
  },
  {
    token: 'REASON_DECISION',
    find: 'व्यवसायिक कारोबार विस्तार तथा व्यवस्थापकीय सहजताका लागि',
    fromField: 'reason', occurrences: 'first'
  },
  {
    token: 'REASON_TABLE',
    find: 'व्यवसायिक कारोबार विस्तार तथा प्रशासनिक एवं व्यवस्थापकीय कार्य सञ्चालनमा सुगमता ल्याउन',
    fromField: 'reason', occurrences: 'first'
  },
  /* ── shareholder name — श्री-prefixed occurrences first (बैठक
         अध्यक्षतामा, निर्णय ३), then the bare name (नामः, प्रमाणित
         खण्ड). The attendance-table cell was already rebuilt by
         the tableRows binding above. ── */
  {
    token: 'NAME_SHRI', find: 'श्री महेन्द्र चौधरी', fromField: 'shareholder_name',
    template: 'श्री {value}', occurrences: 'all'
  },
  {
    token: 'NAME', find: 'महेन्द्र चौधरी', fromField: 'shareholder_name',
    occurrences: 'all'
  },
  /* ── designation — the master prints two variants ── */
  {
    token: 'DESIGNATION_A', find: 'एकल संचालक / अध्यक्ष', fromField: 'shareholder_desig',
    occurrences: 'all'
  },
  {
    token: 'DESIGNATION_B', find: 'एकल शेयरधनी / अध्यक्ष', fromField: 'shareholder_desig',
    occurrences: 'all'
  },
  /* ── contact (optional — blank keeps the dotted line) ── */
  {
    token: 'CONTACT_NO', find: `सम्पर्क नं.: ${D(30)}`, fromField: 'company_contact',
    template: 'सम्पर्क नं.: {value}', occurrences: 'first', optional: true
  },
  /* ── decision date — every reference to the एकल शेयरधनीको निर्णय
         (parenthesised headings ×3 + the letter body) and the three
         certification मितिः lines (the letterhead मितिः was already
         claimed by APPLICATION_DATE above) ── */
  {
    token: 'DECISION_REF_PAREN', find: '(मिति २०८३/....../...... को एकल शेयरधनीको निर्णय',
    fromField: 'decision_date', valueTransform: 'bsDateSlash',
    template: '(मिति {value} को एकल शेयरधनीको निर्णय', occurrences: 'all'
  },
  {
    token: 'DECISION_REF_BODY', find: 'गरी मिति २०८३/....../...... गते',
    fromField: 'decision_date', valueTransform: 'bsDateSlash',
    template: 'गरी मिति {value} गते', occurrences: 'first'
  },
  {
    token: 'CERT_DATE', find: 'मितिः २०८३/....../......', fromField: 'decision_date',
    valueTransform: 'bsDateSlash', template: 'मितिः {value}', occurrences: 'all'
  },
  /* ── the meeting line "आज मिति २०८३ साल …… महिना …… गते रोज …… का
         दिन" — year + month name first, then गते + रोज (the day of
         week is derived from the date itself) ── */
  {
    token: 'MEETING_YEAR_MONTH', find: `आज मिति २०८३ साल ${D(16)} महिना`,
    fromField: 'decision_date',
    template: 'आज मिति {value|bsYear} साल {value|bsMonthName} महिना', occurrences: 'first'
  },
  {
    token: 'MEETING_DAY_ROJ', find: `${D(6)} गते रोज ${D(6)}`,
    fromField: 'decision_date',
    template: '{value|bsDay} गते रोज {value|roj}', occurrences: 'first'
  }
];

/* Parsed once — the same zod-validated shape the engine will use. */
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price / category untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'The complete five-part OCR pack rendered from the original Word format — application letter, single shareholder decision, three-column amendment details, amended MOA clause and amended AOA rule — auto-filled with your company, both addresses, shareholder and meeting details.',
    'मूल वर्ड ढाँचाबाटै तयार हुने पाँच-भागको प्याक — निवेदन पत्र, एकल शेयरधनीको निर्णय, तीन महले विवरण, संशोधित प्रबन्धपत्र र संशोधित नियमावली — कम्पनी, दुवै ठेगाना, शेयरधनी र बैठक विवरण स्वतः भरिन्छ।'
  ),
  purpose: bi(
    'Register a change of the registered office address of a single-shareholder private limited company under Section 21 of the Companies Act 2063 — decision, three-column details and amended MOA/AOA clauses prepared for filing at the Office of the Company Registrar (CAMIS).',
    'कम्पनी ऐन २०६३ को दफा २१ बमोजिम एकल शेयरधनी प्रा.लि. कम्पनीको रजिष्टर्ड कार्यालयको ठेगाना परिवर्तन अभिलेख गर्न — निर्णय, तीन महले विवरण र संशोधित प्रबन्धपत्र/नियमावली कम्पनी रजिष्ट्रारको कार्यालय (क्यामिस) मा पेश गर्न तयार।'
  ),
  requirements: [
    bi('Company registration & PAN numbers', 'कम्पनी दर्ता नं. र पान नं.'),
    bi('Existing and new registered addresses (province, district, municipality, ward)', 'साविक र नयाँ दर्ता ठेगाना (प्रदेश, जिल्ला, नगरपालिका, वडा)'),
    bi('Shareholder / director details with designation', 'शेयरधनी / संचालकको विवरण र पद'),
    bi('Decision date (BS) and the reason for the change', 'निर्णय मिति (वि.सं.) र परिवर्तनको कारण'),
    bi('Rent agreement / ownership proof of the new premises (attached later)', 'नयाँ स्थानको भाडा सम्झौता वा लालपुर्जा (पछि संलग्न)')
  ],
  steps: [
    bi('Fill the company, existing address and new address details', 'कम्पनी, साविक र नयाँ ठेगानाको विवरण भर्नुहोस्'),
    bi('Enter the shareholder, decision date and reason', 'शेयरधनी, निर्णय मिति र कारण भर्नुहोस्'),
    bi('Preview the five-part pack on the original official layout', 'मूल आधिकारिक ढाँचामै पाँच-भागको प्याक हेर्नुहोस्'),
    bi('Download PDF/DOCX, sign and stamp, then file at OCR (CAMIS)', 'PDF/DOCX डाउनलोड गरी हस्ताक्षर/छाप गरेर कार्यालयमा पेश गर्नुहोस्')
  ]
};

/* ── designation options (the master's own two variants first) ── */
const DESIGNATION_OPTIONS = [
  'एकल शेयरधनी / अध्यक्ष',
  'एकल संचालक / अध्यक्ष',
  'एकल शेयरधनी / संचालक',
  'एकल शेयरधनी',
  'अध्यक्ष',
  'संचालक'
].map((v) => ({ value: v, label: bi(v, v) }));

const PROVINCE_OPTIONS = [
  'कोशी प्रदेश', 'मधेश प्रदेश', 'बागमती प्रदेश', 'गण्डकी प्रदेश',
  'लुम्बिनी प्रदेश', 'कर्णाली प्रदेश', 'सुदूरपश्चिम प्रदेश'
].map((v) => ({ value: v, label: bi(v, v) }));

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */
function buildAddressChangeSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिष्ट्रारको कार्यालय',
    docType: 'application',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Company information', ne: 'कम्पनी विवरण' }, step: 1 },
      { id: 'old_address', title: { en: 'Existing registered address', ne: 'हालको दर्ता ठेगाना (साविक)' }, step: 1 },
      { id: 'new_address', title: { en: 'New registered address', ne: 'नयाँ दर्ता ठेगाना' }, step: 2 },
      { id: 'people', title: { en: 'Shareholder & director', ne: 'शेयरधनी तथा संचालक' }, step: 2 },
      { id: 'reason', title: { en: 'Reason for the change', ne: 'ठेगाना परिवर्तनको कारण' }, step: 2 },
      { id: 'meeting', title: { en: 'Decision / meeting', ne: 'निर्णय / बैठक विवरण' }, step: 3 },
      { id: 'application', title: { en: 'Application details', ne: 'निवेदन विवरण' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — company ─────────────────────────────────── */
      {
        key: 'company', label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'company', step: 1, colSpan: 3
      },
      {
        key: 'company_name', label: { en: 'Company name (Nepali)', ne: 'कम्पनीको नाम (नेपालीमा)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'हिमालय ट्रेडिङ प्रा. लि.', en: 'हिमालय ट्रेडिङ प्रा. लि.' },
        help: {
          en: 'Printed everywhere — the letterhead, the application, the decision, the three-column details and both certification blocks.',
          ne: 'सबैतिर छापिन्छ — लेटरहेड, निवेदन, निर्णय, तीन महले विवरण र दुवै प्रमाणित खण्ड।'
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
        key: 'company_contact', label: { en: 'Contact number', ne: 'सम्पर्क नं.' },
        type: 'text', required: false, section: 'company', step: 1,
        placeholder: { ne: '९८XXXXXXXX', en: '९८XXXXXXXX' },
        help: {
          en: 'Printed at the application signature block — leave empty and the dotted line stays for hand-filling.',
          ne: 'निवेदनको हस्ताक्षर खण्डमा छापिन्छ — खाली छोड्दा खाली थाँटी (…) नै रहन्छ, पछि हाते लेख्न मिल्छ।'
        }
      },
      /* ── Step 1 — existing registered address ─────────────── */
      {
        key: 'province', label: { en: 'Province', ne: 'प्रदेश' },
        type: 'dropdown', required: true, section: 'old_address', step: 1,
        options: PROVINCE_OPTIONS
      },
      {
        key: 'district', label: { en: 'District', ne: 'जिल्ला' },
        type: 'dropdown', geoOptions: 'district', required: true, section: 'old_address', step: 1
      },
      {
        key: 'municipality', label: { en: 'Municipality / Metropolitan City', ne: 'नगरपालिका / महानगरपालिका' },
        type: 'dropdown', geoOptions: 'municipality', required: true, section: 'old_address', step: 1
      },
      {
        key: 'ward_no', label: { en: 'Ward number', ne: 'वडा नं.' },
        type: 'text', required: true, section: 'old_address', step: 1,
        placeholder: { ne: '१०', en: '१०' }
      },
      {
        key: 'street_tole', label: { en: 'Street / Locality (optional)', ne: 'टोल / सडक (ऐच्छिक)' },
        type: 'text', required: false, section: 'old_address', step: 1
      },
      {
        key: 'old_address_full', label: { en: 'Current registered address (as printed)', ne: 'हालको पूरा दर्ता ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: false, section: 'old_address', step: 1, colSpan: 3,
        derivedFrom: {
          op: 'template',
          template: '{province}, {district} जिल्ला, {municipality} वडा नं. {ward_no}, {street_tole}',
          nepaliDigitKeys: ['ward_no']
        },
        help: {
          en: 'Auto-composed from the province, district, municipality and ward above — printed in the application, Decision 1 & 2 and the three-column details.',
          ne: 'माथिका प्रदेश, जिल्ला, नगरपालिका र वडाबाट स्वतः तयार हुन्छ — निवेदन, निर्णय १/२ र तीन महले विवरणमा यही ठेगाना छापिन्छ।'
        }
      },
      {
        key: 'old_address_short', label: { en: 'Registered office, short form (letterhead)', ne: 'रजिष्टर्ड कार्यालय, छोटो रुप (लेटरहेडमा छापिने)' },
        type: 'text', required: false, section: 'old_address', step: 1, colSpan: 3,
        derivedFrom: {
          op: 'template',
          template: '{municipality}–{ward_no}, {district}',
          nepaliDigitKeys: ['ward_no']
        },
        help: {
          en: 'Auto-composed — printed under the company name on every letterhead and as the meeting place of the shareholder decision.',
          ne: 'स्वतः तयार हुन्छ — हरेक भागको लेटरहेडमा कम्पनीको नाममुनि र निर्णयको बैठक स्थलमा छापिन्छ।'
        }
      },
      /* ── Step 2 — new registered address ─────────────────── */
      {
        key: 'new_province', label: { en: 'Province', ne: 'प्रदेश' },
        type: 'dropdown', required: true, section: 'new_address', step: 2,
        options: PROVINCE_OPTIONS
      },
      {
        key: 'new_district', label: { en: 'District', ne: 'जिल्ला' },
        type: 'dropdown', geoOptions: 'district', required: true, section: 'new_address', step: 2
      },
      {
        key: 'new_municipality', label: { en: 'Municipality / Metropolitan City', ne: 'नगरपालिका / महानगरपालिका' },
        type: 'dropdown', geoOptions: 'municipality', required: true, section: 'new_address', step: 2
      },
      {
        key: 'new_ward', label: { en: 'Ward number', ne: 'वडा नं.' },
        type: 'text', required: true, section: 'new_address', step: 2,
        placeholder: { ne: '११', en: '११' }
      },
      {
        key: 'new_street', label: { en: 'Street / Locality (optional)', ne: 'टोल / सडक (ऐच्छिक)' },
        type: 'text', required: false, section: 'new_address', step: 2
      },
      {
        key: 'new_address_full', label: { en: 'New registered address (as printed)', ne: 'नयाँ पूरा दर्ता ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: false, section: 'new_address', step: 2, colSpan: 3,
        derivedFrom: {
          op: 'template',
          template: '{new_province}, {new_district} जिल्ला, {new_municipality} वडा नं. {new_ward}, {new_street}',
          nepaliDigitKeys: ['new_ward']
        },
        help: {
          en: 'Auto-composed — printed in the application, Decision 1 & 2, the three-column details and the amended MOA clause & AOA rule.',
          ne: 'स्वतः तयार हुन्छ — निवेदन, निर्णय १/२, तीन महले विवरण र संशोधित प्रबन्धपत्र/नियमावलीमा यही ठेगाना छापिन्छ।'
        }
      },
      /* ── Step 2 — shareholder & director ──────────────────── */
      {
        key: 'attendees', label: { en: 'Attending shareholder details', ne: 'उपस्थित शेयरधनी विवरण' },
        type: 'repeating_table', required: true, section: 'people', step: 2, colSpan: 3,
        defaultValue: [{ full_name: '', address: '', designation: 'एकल शेयरधनी / अध्यक्ष' }],
        help: {
          en: 'This format is the single-shareholder (एकल शेयरधनी) decision — normally exactly one row. Name, address and designation print in the उपस्थिति table of the decision.',
          ne: 'यो ढाँचा एकल शेयरधनीको निर्णयको हो — सामान्यतया एक जना मात्र। नाम, ठेगाना र पद निर्णयको उपस्थिति तालिकामा छापिन्छ।'
        },
        tableColumns: [
          { key: 'full_name', label: { en: 'Full name (Nepali)', ne: 'पूरा नाम (नेपालीमा)' }, type: 'text', required: true },
          { key: 'address', label: { en: 'Address', ne: 'ठेगाना' }, type: 'text' },
          { key: 'designation', label: { en: 'Designation', ne: 'पद' }, type: 'select', required: true, options: DESIGNATION_OPTIONS }
        ]
      },
      {
        key: 'shareholder_name', label: { en: 'Applicant / certifying shareholder (auto)', ne: 'निवेदक / प्रमाणित गर्ने शेयरधनीको नाम (स्वतः)' },
        type: 'text', required: false, section: 'people', step: 2, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'attendees', column: 'full_name' },
        help: {
          en: 'Auto-filled from the first row above — this name prints in the application signature, the decision opening, Decision 3 and every certification block.',
          ne: 'माथिको पहिलो पंक्तिबाट स्वतः आउँछ — निवेदनको हस्ताक्षर, निर्णयको सुरु, निर्णय ३ र सबै प्रमाणित खण्डमा यही नाम छापिन्छ।'
        }
      },
      {
        key: 'shareholder_desig', label: { en: 'Designation (auto)', ne: 'पद (स्वतः)' },
        type: 'text', required: false, section: 'people', step: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'attendees', column: 'designation' },
        help: {
          en: 'Auto-filled from the first row above — prints at every signature and certification block.',
          ne: 'माथिको पहिलो पंक्तिबाट स्वतः आउँछ — हरेक हस्ताक्षर र प्रमाणित खण्डमा छापिन्छ।'
        }
      },
      {
        key: 'director_name', label: { en: 'Director’s name (if a different person)', ne: 'संचालकको नाम (एकल शेयरधनी नै संचालक नभएमा)' },
        type: 'text', required: false, section: 'people', step: 2, colSpan: 2,
        help: {
          en: 'This master is the single-shareholder format where the shareholder is also the director — fill this only when the director is a different person (kept with the draft record).',
          ne: 'यो मूल ढाँचा एकल शेयरधनीको हो, जहाँ शेयरधनी नै संचालक हुन्छ — संचालक फरक व्यक्ति भएमा मात्र यहाँ लेख्नुहोस् (ड्राफ्ट अभिलेखमा रहन्छ)।'
        }
      },
      /* ── Step 2 — reason ──────────────────────────────────── */
      {
        key: 'reason', label: { en: 'Reason for the registered office address change', ne: 'रजिष्टर्ड कार्यालयको ठेगाना परिवर्तन गर्नुपर्ने कारण' },
        type: 'textarea', required: true, section: 'reason', step: 2, colSpan: 3,
        placeholder: {
          ne: 'उदाहरणः व्यवसायिक तथा प्रशासनिक कार्य सञ्चालनमा सुगमता ल्याउनको लागि',
          en: 'e.g. व्यवसायिक तथा प्रशासनिक कार्य सञ्चालनमा सुगमता ल्याउनको लागि'
        },
        validation: { maxLength: 400 },
        help: {
          en: 'Printed in the application letter, Decision No. 1 and the “संशोधन गर्नुपर्नाको कारण” column of the three-column details.',
          ne: 'निवेदन पत्र, निर्णय नं. १ र तीन महले विवरणको “संशोधन गर्नुपर्नाको कारण” महलामा छापिन्छ।'
        }
      },
      /* ── Step 3 — decision / meeting ──────────────────────── */
      {
        key: 'decision_date', label: { en: 'Decision / meeting date (साल, महिना, गते)', ne: 'निर्णय / बैठक मिति (साल, महिना, गते)' },
        type: 'date', dateMode: 'bs', required: true, section: 'meeting', step: 3, colSpan: 2,
        help: {
          en: 'The date the single shareholder’s decision was passed — the meeting is recorded at the current registered office on this date and the weekday (रोज) is derived automatically. Every decision reference and certification date prints from this.',
          ne: 'एकल शेयरधनीको निर्णय भएको मिति — बैठक यही मितिमा हालको रजिष्टर्ड कार्यालयमा बसेको मानिन्छ र बार (रोज) मितिअनुसार स्वतः छापिन्छ। निर्णयका सबै सन्दर्भ र प्रमाणित मिति यहीबाट आउँछन्।'
        }
      },
      /* ── Step 3 — application details ─────────────────────── */
      {
        key: 'application_date', label: { en: 'Application letter date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'application', step: 3,
        help: {
          en: 'Printed as मितिः on the application letterhead strip.',
          ne: 'निवेदनको लेटरहेड पट्टीमा “मितिः” मा छापिन्छ।'
        }
      },
      {
        key: 'letter_number', label: { en: 'Letter number (पत्र संख्या)', ne: 'पत्र संख्या' },
        type: 'text', required: true, section: 'application', step: 3,
        placeholder: { ne: '२०८४/०८५', en: '२०८४/०८५' },
        help: {
          en: 'Printed on the letterhead strip — usually the fiscal-year style number from your dispatch register.',
          ne: 'लेटरहेडको पट्टीमा छापिन्छ — प्रायः चलानी किताबको आर्थिक वर्ष शैलीको नम्बर।'
        }
      },
      {
        key: 'dispatch_number', label: { en: 'Dispatch number (चलानी नं.)', ne: 'चलानी नं.' },
        type: 'text', required: false, section: 'application', step: 3,
        placeholder: { ne: '१२३', en: '१२३' },
        help: {
          en: 'Printed next to the letter number — leave empty and the dotted line stays for hand-filling.',
          ne: 'पत्र संख्याको छेउमा छापिन्छ — खाली छोड्दा खाली थाँटी (…) नै रहन्छ।'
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
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिष्ट्रारको कार्यालय' }
      ]
    },
    numbering: { enabled: true, pattern: 'OCR/{FY}/ADDR/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'ADDR' },
    pricing: { free: true, priceNpr: 0, govFeeNpr: 0, requiresPayment: false },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original five-part address-change Word file of the Office of the Company Registrar.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिष्ट्रारको कार्यालयको मूल पाँच-भागको ठेगाना परिवर्तन वर्ड फाइलबाटै तयार हुन्छ।'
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

function readAddressChangeAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/address-change-v1.docx'),
    join(here, '../../assets/master-templates/address-change-v1.docx')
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

/* ═══════════════════════════════════════ RUN ═════ */
export async function runAddressChangeSeed(db: D1Database, bucket: R2Bucket): Promise<AddressChangeSeedReport> {
  const skip = (reason: string): AddressChangeSeedReport => ({
    published: false, serviceUpdated: false, template: TEMPLATE_CODE, reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readAddressChangeAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'address-change-seed: asset file not found', expected: 'assets/master-templates/address-change-v1.docx' });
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
    logLine('warn', { message: 'address-change-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + template row ────────────── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('address-change service row not found');
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) return skip('address-change template row not found');

  /* 4 ── idempotency: this exact master already published? ──── */
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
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

  /* reference PDF rendered from the very same file (fidelity proof) */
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
        logLine('warn', { message: 'address-change-seed: reference PDF render failed', error: String(error) });
      }
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── publish: archive the generic block version, insert the
         official master version, point the template at it ── */
  const spec = buildAddressChangeSpec(sha256, referenceKey);
  const nextVersionNo = (
    await db
      .prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_template_versions WHERE template_id = ?')
      .bind(template.id)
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
      .bind(template.id),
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
        `Official master DOCX v${MASTER_VERSION} — दर्ता ठेगाना परिवर्तन (Neha_Tech_Address_Change original, एकल शेयरधनी): run-aware replacement of company identity, registration/PAN, both addresses, the attendees roster, shareholder name/designation, reason, letter/dispatch numbers and every BS date across all five parts`,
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
      .bind(nextVersionNo, now, template.id)
  ]);

  logLine('info', {
    message: 'address-change-seed: published',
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
