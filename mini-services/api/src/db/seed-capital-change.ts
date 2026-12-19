/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — कम्पनीको पूँजी वृद्धि (Share Capital Increase) master
   seed.

   Publishes the ORIGINAL "Company_Capital_Change_Dynamic_Template.docx"
   (the official capital-increase pack of an एकल शेयरधनी private
   limited company) as the master of the EXISTING Share Capital
   Increase service card:

     • Service  : "Share Capital Increase" (slug capital-change — the
                  card shown in Public Portal → All Services and Visitor
                  Dashboard → Generate Document; unchanged title, icon
                  and price, refreshed copy only)
     • Template : capital-increase — the card's EXISTING template row
                  (the generic Phase-4 block version is archived) is
                  republished as an approved version whose masterDocx
                  config drives the run-aware OOXML engine.

   The master contains FOUR pages (one page per document; all legal
   text, tables, fonts, margins, signature/seal areas and page breaks
   preserved byte-for-byte):
     1.   निवेदन (application to the Registrar to record the capital
          increase — Companies Act 2063 दफा २१, ५६)
     2.   एकल शेयरधनीको निर्णय (विशेष साधारण सभाको माइन्युट) — प्रस्ताव
          १/२/३, निर्णय १/२/३, उपस्थिति तालिका
     3.   प्रबन्धपत्र तथा नियमावली संशोधनको तीन महले विवरण
     4.   संशोधित प्रबन्धपत्र (दफा ६ मात्र — कम्पनीको पूँजी) + द्रष्टव्य

   The master is a DYNAMIC template carrying literal {{placeholder}}
   tokens in Unicode Kalimati. Every token is replaced inside the
   original OOXML runs (run-aware — a token split over multiple Word
   runs is still replaced); everything else — the addressee block,
   विषयः, महोदय, the full legal paragraphs, the संलग्न कागजात checklist,
   प्रस्तावहरु, निर्णय १/२/३ wording, the द्रष्टव्य note, signature and
   company-stamp spacing, fonts, margins, tables and page breaks —
   is preserved byte-for-byte.

   CONTEXT-SPECIFIC CAPITAL MAPPING — the master repeats the common
   tokens {{old_capital}} / {{new_capital}} / {{old_capital_words}} /
   {{new_capital_words}} in places that mean AUTHORIZED, ISSUED or
   PAID-UP capital respectively. Every occurrence is bound through a
   longer, unique span so the visitor's three SEPARATE amounts print
   in the right place — one binding per document section and table
   cell (the engine's cross-field {field|group}/{field|words} template
   refs compose all three amounts inside one span):

     {{company_name}}         ×11 → company_name        (occurrences all)
     {{registered_address}}    ×4 → registered_address  (occurrences all)
     {{reg_number}}            ×2 → registration_no     (occurrences all)
     {{pan_number}}            ×1 → pan_no
     {{fiscal_year}}           ×1 → fiscal_year         (पत्र संख्याः)
     {{dispatch_no}}           ×1 → dispatch_no         (चलानी नं.ः)
     {{application_date}}      ×1 → application_date    (मितिः, साल-महिना-गते)
     {{meeting_date}}          ×6 → meeting_date        (साल-महिना-गते, master adds गते itself)
     {{director_name}}         ×8 → director_name (×7 — the chair, first
                                   roster row) + the उपस्थिति sample row
                                   consumed by the ATTENDEES tableRows
                                   binding (one row per shareholder)

     Application body          — अधिकृत/जारी/चुक्ता listed separately (6 amounts)
     निर्णय १ old side         — three separate old amounts
     निर्णय १ new side         — three separate new amounts + words
     निर्णय २                  — साविक vs new (authorized — the MOA/AOA principal figure)
     तीन महले साविक cell क)/ख)/ग) — old authorized (क with nominal + shares),
                                    old issued, old paid-up
     तीन महले संशोधित cell क)/ख)/ग) — new authorized (क with nominal + shares),
                                    new issued, new paid-up
     संशोधित प्रबन्धपत्र क)/ख)    — new authorized + new issued (with nominal + shares)

     plus one OPTIONAL override of the master's own standard
     "संशोधन गर्नुपर्नाको कारण" text (kept verbatim when the reason
     field still holds the default).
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
const SERVICE_SLUG = 'capital-change';
const TEMPLATE_CODE = 'capital-increase';
const MASTER_VERSION = '1.1';
/* Form-layout revision of the wizard spec (sections/fields/colSpan).
   Bumped whenever the FORM is rearranged so the seed republishes a
   fresh approved version even though the master DOCX and its
   binding contract are unchanged (marker-guarded in system_settings
   under 'seed.capital_change.form_rev').
     rev 2 — wizard grid rearrangement: full-width company name /
       address / reason / nominal values / dates; registration no. |
       PAN and पत्र संख्या | चलानी pairs; each capital amount beside
       its auto-computed share count (one tier per row).
     rev 3 — multi-shareholder attendance: the single shareholder /
       director fields became a repeating roster (full name, पद,
       address — one row per person, auto-arranged from the vault
       with director positions as posts); the उपस्थिति table now
       repeats one row per attendee (Nepali serial, श्री name,
       address, post) and the chair (first row) feeds the applicant
       signature, निर्णय २/३ and every certification block including
       the dynamic पदः lines.
     rev 4 — address dropped from the shareholder roster: the form
       collects only the full name and पद per attendee, and the
       master's उपस्थिति table lost its ठेगाना column (now सि.नं. |
       नाम, थर | पद | दस्तखत) with the freed width shared between
       the name and पद columns.
     rev 5 — republication of rev 4: a hot-reload race published a
       hybrid version (new bindings but the old address column in
       tableColumns); this bump forces a clean, complete spec. */
const FORM_REVISION = 5;
const MASTER_KEY = `templates/master/${TEMPLATE_CODE}/v1/master.docx`;
const REFERENCE_KEY = `templates/master/${TEMPLATE_CODE}/v1/reference.pdf`;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/* The master's own standard reason (तीन महले विवरण — संशोधन
   गर्नुपर्नाको कारण). Kept verbatim unless the visitor edits the
   reason field. */
const MASTER_REASON =
  'कम्पनीको व्यवसायिक कारोबार विस्तार गर्न तथा वित्तीय एवं पूँजीगत क्षमता अभिवृद्धि गर्न कम्पनीको पूँजी वृद्धि गर्नुपरेकोले ।';

/** Current fiscal year in letter-number style, e.g. २०८२/०८३. */
function defaultFiscalYear(): string {
  const bs = todayBs();
  const start = bs.month >= 4 ? bs.year : bs.year - 1;
  return toNepaliDigits(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
}

export interface CapitalChangeSeedReport {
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
   1 — THE BINDINGS (the literal {{placeholder}} tokens of the
   dynamic master; every token is required so none can survive
   unresolved into the final document)
   ═══════════════════════════════════════════════════════════════ */
const MASTER_BINDINGS: MasterBindingInput[] = [
  /* ── company identity — every letterhead (application, decision,
         three-column details), the application body, निर्णय १/३ and
         every certification block ── */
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
  /* ── registration strip + the application body's (दर्ता नं. …) ── */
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
  /* ── the shareholder decision date — the meeting opening of the
         minutes, the application body, the three-column title, the
         amended-MOA subtitle and every certification मितिः line (the
         master already carries the trailing "गते" itself where
         needed) ── */
  {
    token: 'MEETING_DATE',
    find: '{{meeting_date}}',
    fromField: 'meeting_date',
    template: '{value|bsYear} साल {value|bsMonthName} महिना {value|bsDay}',
    occurrences: 'all'
  },
  /* ── the chair (FIRST roster row) — applicant signature, minutes
         opening, निर्णय १/३ and every certification block. The
         attendance row's own {{director_name}} token is consumed by
         the ATTENDEES tableRows binding below (it runs first), so
         this binding replaces the seven remaining occurrences ── */
  {
    token: 'DIRECTOR_NAME',
    find: '{{director_name}}',
    fromField: 'director_name',
    occurrences: 'all'
  },
  /* ── signature / certification पद lines (×4) — the chair's post
         from the roster's first row; an empty post keeps the
         format's own “पदः एकल शेयरधनी / अध्यक्ष” ── */
  {
    token: 'CHAIR_POST',
    find: 'पदः एकल शेयरधनी / अध्यक्ष',
    fromField: 'director_post',
    template: 'पदः {director_post}',
    occurrences: 'all',
    optional: true
  },
  /* ── उपस्थिति table (page 2): ONE ROW PER ATTENDING SHAREHOLDER —
         the sample row (श्री {{director_name}} …) is cloned per
         roster entry with the Nepali serial {i}., the person's name
         and post; a row with no post prints a blank पद cell
         (emptyTemplate). The ठेगाना column was removed from the
         master — only name and पद print per attendee ── */
  {
    token: 'ATTENDEES',
    find: 'श्री {{director_name}}',
    fromField: 'shareholders',
    repeatMode: 'tableRows',
    tableHeaderFind: 'शेयरधनीको नाम, थर',
    sampleRowFind: 'श्री {{director_name}}',
    cellTemplates: [
      { find: '१.', template: '{i}.', cell: 0 },
      { find: 'श्री {{director_name}}', template: 'श्री {full_name}', cell: 1 },
      { find: 'एकल शेयरधनी / अध्यक्ष', template: '{post}', cell: 2, optional: true, emptyTemplate: '' }
    ]
  },

  /* ═══ CONTEXT-SPECIFIC CAPITAL MAPPINGS ═════════════════════
     The master repeats {{old_capital}}/{{new_capital}} for
     authorized, issued AND paid-up capital. Each occurrence is
     replaced through a longer unique span so the visitor's three
     separate amounts land in the right place; the cross-field
     {field|group}/{field|words} refs compose all of them inside one
     replacement. */

  /* ── Application body (page 1): "हालको अधिकृत, जारी तथा चुक्ता
         पूँजी रू. X बाट वृद्धि गरी रू. Y कायम गर्ने" — expanded to
         name all three existing and all three new amounts ── */
  {
    token: 'APPLICATION_CAPITALS',
    find: 'अधिकृत, जारी तथा चुक्ता पूँजी रू. {{old_capital}} ({{old_capital_words}}) बाट वृद्धि गरी रू. {{new_capital}} ({{new_capital_words}}) कायम गर्ने',
    fromField: 'old_authorized_capital',
    template: 'अधिकृत पूँजी रू. {value|group} ({value|words} रुपैयाँ), जारी पूँजी रू. {old_issued_capital|group} ({old_issued_capital|words} रुपैयाँ) तथा चुक्ता पूँजी रू. {old_paid_up_capital|group} ({old_paid_up_capital|words} रुपैयाँ) बाट वृद्धि गरी अधिकृत पूँजी रू. {new_authorized_capital|group} ({new_authorized_capital|words} रुपैयाँ), जारी पूँजी रू. {new_issued_capital|group} ({new_issued_capital|words} रुपैयाँ) तथा चुक्ता पूँजी रू. {new_paid_up_capital|group} ({new_paid_up_capital|words} रुपैयाँ) कायम गर्ने',
    occurrences: 'first'
  },

  /* ── निर्णय १ (page 2) old side: "हालको अधिकृत पूँजी रू. X, जारी
         पूँजी रू. X र चुक्ता पूँजी रू. X लाई वृद्धि गरी" — the three
         existing amounts printed separately (no words here, matching
         the master's own wording) ── */
  {
    token: 'DECISION1_OLD_CAPITALS',
    find: 'हालको अधिकृत पूँजी रू. {{old_capital}}, जारी पूँजी रू. {{old_capital}} र चुक्ता पूँजी रू. {{old_capital}} लाई वृद्धि गरी',
    fromField: 'old_authorized_capital',
    template: 'हालको अधिकृत पूँजी रू. {value|group}, जारी पूँजी रू. {old_issued_capital|group} र चुक्ता पूँजी रू. {old_paid_up_capital|group} लाई वृद्धि गरी',
    occurrences: 'first'
  },

  /* ── निर्णय १ (page 2) new side: "अधिकृत पूँजी रू. X (…), जारी पूँजी
         रू. X (…) तथा चुक्ता पूँजी रू. X (…) कायम गर्ने" ── */
  {
    token: 'DECISION1_NEW_CAPITALS',
    find: 'अधिकृत पूँजी रू. {{new_capital}} ({{new_capital_words}}), जारी पूँजी रू. {{new_capital}} ({{new_capital_words}}) तथा चुक्ता पूँजी रू. {{new_capital}} ({{new_capital_words}}) कायम गर्ने',
    fromField: 'new_authorized_capital',
    template: 'अधिकृत पूँजी रू. {value|group} ({value|words} रुपैयाँ), जारी पूँजी रू. {new_issued_capital|group} ({new_issued_capital|words} रुपैयाँ) तथा चुक्ता पूँजी रू. {new_paid_up_capital|group} ({new_paid_up_capital|words} रुपैयाँ) कायम गर्ने',
    occurrences: 'first'
  },

  /* ── निर्णय २ (page 2): "साबिकको पूँजी रू. X को सट्टा रू. Y कायम
         गर्ने" — the MOA/AOA capital clause's principal figure (the
         authorized capital) ── */
  {
    token: 'DECISION2_CAPITALS',
    find: 'साबिकको पूँजी रू. {{old_capital}} ({{old_capital_words}}) को सट्टा रू. {{new_capital}} ({{new_capital_words}}) कायम गर्ने',
    fromField: 'old_authorized_capital',
    template: 'साबिकको पूँजी रू. {value|group} ({value|words} रुपैयाँ) को सट्टा रू. {new_authorized_capital|group} ({new_authorized_capital|words} रुपैयाँ) कायम गर्ने',
    occurrences: 'first'
  },

  /* ── तीन महले विवरण (page 3) — साविकको व्यवस्था cell: क) old
         authorized (with the existing nominal value + share count),
         ख) old issued, ग) old paid-up ── */
  {
    token: 'THREECOL_OLD_AUTHORIZED',
    find: 'क) अधिकृत पूँजी रू. {{old_capital}} ({{old_capital_words}}) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका {{old_shares}} थान',
    fromField: 'old_authorized_capital',
    template: 'क) अधिकृत पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. {old_nominal_value|group}।– दरका {old_authorized_shares|group} थान',
    occurrences: 'first'
  },
  {
    token: 'THREECOL_OLD_ISSUED',
    find: 'ख) जारी पूँजी रू. {{old_capital}} ({{old_capital_words}}) हुनेछ ।',
    fromField: 'old_issued_capital',
    template: 'ख) जारी पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ ।',
    occurrences: 'first'
  },
  {
    token: 'THREECOL_OLD_PAID_UP',
    find: 'ग) चुक्ता पूँजी रू. {{old_capital}} ({{old_capital_words}}) हुनेछ ।',
    fromField: 'old_paid_up_capital',
    template: 'ग) चुक्ता पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ ।',
    occurrences: 'first'
  },

  /* ── तीन महले विवरण (page 3) — संशोधित व्यवस्था cell: क) new
         authorized (with the new nominal value + share count), ख) new
         issued, ग) new paid-up ── */
  {
    token: 'THREECOL_NEW_AUTHORIZED',
    find: 'क) अधिकृत पूँजी रू. {{new_capital}} ({{new_capital_words}}) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका {{new_shares}} थान',
    fromField: 'new_authorized_capital',
    template: 'क) अधिकृत पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. {new_nominal_value|group}।– दरका {new_authorized_shares|group} थान',
    occurrences: 'first'
  },
  {
    token: 'THREECOL_NEW_ISSUED',
    find: 'ख) जारी पूँजी रू. {{new_capital}} ({{new_capital_words}}) हुनेछ ।',
    fromField: 'new_issued_capital',
    template: 'ख) जारी पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ ।',
    occurrences: 'first'
  },
  {
    token: 'THREECOL_NEW_PAID_UP',
    find: 'ग) चुक्ता पूँजी रू. {{new_capital}} ({{new_capital_words}}) हुनेछ ।',
    fromField: 'new_paid_up_capital',
    template: 'ग) चुक्ता पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ ।',
    occurrences: 'first'
  },

  /* ── संशोधित प्रबन्धपत्र दफा ६ (page 4): क) new authorized, ख) new
         issued — each with the new nominal value + share count ── */
  {
    token: 'MOA_NEW_AUTHORIZED',
    find: 'क) कम्पनीको अधिकृत पूँजी रू. {{new_capital}} ({{new_capital_words}}) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका {{new_shares}} थान',
    fromField: 'new_authorized_capital',
    template: 'क) कम्पनीको अधिकृत पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. {new_nominal_value|group}।– दरका {new_authorized_shares|group} थान',
    occurrences: 'first'
  },
  {
    token: 'MOA_NEW_ISSUED',
    find: 'ख) कम्पनीको जारी पूँजी रू. {{new_capital}} ({{new_capital_words}}) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका {{new_shares}} थान',
    fromField: 'new_issued_capital',
    template: 'ख) कम्पनीको जारी पूँजी रू. {value|group} ({value|words} रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. {new_nominal_value|group}।– दरका {new_issued_shares|group} थान',
    occurrences: 'first'
  },

  /* ── OPTIONAL: the master's own standard reason of the three-
         column details — kept verbatim while the reason field still
         holds the default, replaced only when the visitor writes a
         custom reason ── */
  {
    token: 'REASON_OVERRIDE',
    find: MASTER_REASON,
    fromField: 'reason',
    occurrences: 'first',
    optional: true
  }
];

/* Parsed once — the same zod-validated shape the engine will use. */
const PARSED_BINDINGS = masterBindingSchema.array().parse(MASTER_BINDINGS);

/* ═══════════════════════════════════════════════════════════════
   2 — THE SERVICE CARD COPY (same card, refreshed description —
   title / icon / price untouched)
   ═══════════════════════════════════════════════════════════════ */
const SERVICE_COPY = {
  desc: bi(
    'The complete four-document pack rendered from the original Word format — capital-increase application, single shareholder decision (special general meeting minutes), three-column amendment details and the amended MOA capital clause (Clause 6) — auto-filled with your existing and proposed authorized, issued and paid-up capital figures.',
    'मूल वर्ड ढाँचाबाटै तयार हुने चार-कागजातको प्याक — पूँजी वृद्धि निवेदन, एकल शेयरधनीको निर्णय (विशेष साधारण सभाको माइन्युट), तीन महले विवरण र संशोधित प्रबन्धपत्रको पूँजी दफा (दफा ६) — साविक र प्रस्तावित अधिकृत, जारी तथा चुक्ता पूँजीका आँकडा स्वतः भरिन्छ।'
  ),
  purpose: bi(
    'Increase the capital of a single-shareholder private limited company under Sections 21 & 56 of the Companies Act 2063 — special resolution, three-column amendment details and the amended MOA capital clause prepared for filing at the Office of the Company Registrar (CAMIS).',
    'कम्पनी ऐन २०६३ को दफा २१ र ५६ बमोजिम एकल शेयरधनी प्रा.लि. कम्पनीको पूँजी वृद्धि गर्न — विशेष प्रस्ताव, तीन महले विवरण र संशोधित प्रबन्धपत्रको पूँजी दफा कम्पनी रजिस्ट्रारको कार्यालय (क्यामिस) मा पेश गर्न तयार।'
  ),
  requirements: [
    bi('Existing authorized, issued and paid-up capital (auto-filled from your company profile)', 'साविक अधिकृत, जारी तथा चुक्ता पूँजी (कम्पनी प्रोफाइलबाट स्वतः भरिन्छ)'),
    bi('Proposed new capital amounts and nominal share value', 'प्रस्तावित नयाँ पूँजी र प्रति शेयर अंकित मूल्य'),
    bi('Shareholders / directors in attendance — one row each with name and post', 'उपस्थित शेयरधनी / संचालक — नाम र पद (एक जनाको एक पंक्ति)'),
    bi('Shareholder decision / meeting date (BS)', 'शेयरधनीको निर्णय / बैठक मिति (वि.सं.)'),
    bi('Letter number, dispatch number and application date', 'पत्र संख्या, चलानी नं. र निवेदन मिति')
  ],
  steps: [
    bi('Select your company — the existing capital structure loads automatically', 'कम्पनी छान्नुहोस् — साविक पूँजी संरचना स्वतः लोड हुन्छ'),
    bi('Enter the proposed new capital amounts and the decision details', 'प्रस्तावित नयाँ पूँजी र निर्णय विवरण भर्नुहोस्'),
    bi('Preview the four-document pack on the original official layout', 'मूल आधिकारिक ढाँचामै चार-कागजातको प्याक हेर्नुहोस्'),
    bi('Download PDF/DOCX, deposit the additional capital, sign and file at OCR (CAMIS)', 'PDF/DOCX डाउनलोड गरी थप पूँजी जम्मा गरेर हस्ताक्षर/छाप गरी कार्यालयमा पेश गर्नुहोस्')
  ]
};

/* ═══════════════════════════════════════════════════════════════
   3 — THE MASTER-FORM SPEC (collects exactly the bound values)
   ═══════════════════════════════════════════════════════════════ */
function buildCapitalChangeSpec(sha256: string, referenceKey: string | null): TemplateSpec {
  return templateSpecSchema.parse({
    specVersion: 1,
    office: 'Office of the Company Registrar',
    officeNe: 'कम्पनी रजिस्ट्रारको कार्यालय',
    docType: 'application',
    language: 'ne',
    sections: [
      { id: 'company', title: { en: 'Existing company information', ne: 'साविक कम्पनी विवरण' }, step: 1 },
      { id: 'existing_capital', title: { en: 'Existing capital structure', ne: 'साविक पूँजी संरचना' }, step: 1 },
      { id: 'new_capital', title: { en: 'Proposed new capital', ne: 'प्रस्तावित नयाँ पूँजी' }, step: 2 },
      { id: 'reason', title: { en: 'Reason for the capital increase', ne: 'पूँजी वृद्धिको कारण' }, step: 2 },
      { id: 'people', title: { en: 'Shareholders / directors (attendance)', ne: 'शेयरधनी / संचालक (उपस्थिति)' }, step: 2 },
      { id: 'decision', title: { en: 'Decision / meeting', ne: 'निर्णय / बैठक विवरण' }, step: 3 },
      { id: 'application', title: { en: 'Application details', ne: 'निवेदन विवरण' }, step: 3 }
    ],
    fields: [
      /* ── Step 1 — existing company ─────────────────────────── */
      {
        key: 'company', label: { en: 'Company (vault)', ne: 'कम्पनी (भल्ट)' },
        type: 'company', required: false, section: 'company', step: 1, colSpan: 3
      },
      {
        key: 'company_name', label: { en: 'Existing company name (Nepali)', ne: 'साविक कम्पनीको नाम (नेपालीमा)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        autoFromCompany: 'name_ne',
        placeholder: { ne: 'एभरेष्ट टेक्नोलोजी प्रा. लि.', en: 'एभरेष्ट टेक्नोलोजी प्रा. लि.' },
        help: {
          en: 'Printed everywhere — every letterhead, the application, the minutes, the three-column details, the amended MOA and every certification block.',
          ne: 'सबैतिर छापिन्छ — हरेक लेटरहेड, निवेदन, माइन्युट, तीन महले विवरण, संशोधित प्रबन्धपत्र र हरेक प्रमाणित खण्डमा।'
        }
      },
      {
        key: 'registration_no', label: { en: 'Company registration no.', ne: 'कम्पनी दर्ता नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'registration_no',
        placeholder: { ne: '१२३४५६/७८/०८४', en: '१२३४५६/७८/०८४' },
        help: {
          en: 'Printed on the letterhead strip and inside the main application paragraph. Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टी र निवेदनको मुख्य अनुच्छेदभित्र छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'pan_no', label: { en: 'PAN number', ne: 'पान (PAN) नं.' },
        type: 'text', required: true, section: 'company', step: 1,
        autoFromCompany: 'pan_vat_no',
        placeholder: { ne: '६०१२३४५६७', en: '६०१२३४५६७' },
        help: {
          en: 'Printed next to the registration number on the letterhead strip. Auto-filled from the selected company.',
          ne: 'लेटरहेडको पट्टीमा दर्ता नं.को छेउमा छापिन्छ। छानेको कम्पनीबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'registered_address', label: { en: 'Registered office address (as printed)', ne: 'रजिष्टर्ड कार्यालयको ठेगाना (कागजातमा छापिने)' },
        type: 'text', required: true, section: 'company', step: 1, colSpan: 2,
        placeholder: { ne: 'का.म.न.पा.–१०, काठमाडौँ', en: 'का.म.न.पा.–१०, काठमाडौँ' },
        help: {
          en: 'Printed on every letterhead and as the meeting place of the shareholder decision.',
          ne: 'हरेक लेटरहेडमा र शेयरधनीको निर्णय बसेको स्थानमा छापिन्छ।'
        }
      },

      /* ── Step 1 — existing capital structure ─────────────────
         Rearranged: the shared nominal value leads (full row — every
         share count below divides by it), then each capital amount
         sits BESIDE its auto-computed share count, one tier per row:
         authorized | shares, issued | shares, paid-up | shares. */
      {
        key: 'old_nominal_value', label: { en: 'Existing nominal value per share (NPR)', ne: 'साविक प्रति शेयर अंकित मूल्य (रु.)' },
        type: 'currency', required: true, section: 'existing_capital', step: 1, colSpan: 2,
        defaultValue: 100,
        validation: { min: 1 },
        help: {
          en: 'Printed in the साविकको व्यवस्था of the three-column details — the share counts beside each capital below are computed as capital ÷ nominal value.',
          ne: 'तीन महले विवरणको “साविकको व्यवस्था” मा छापिन्छ — तल हरेक पूँजीको छेउका शेयर संख्या पूँजी ÷ अंकित मूल्यबाट गणना हुन्छ।'
        }
      },
      {
        key: 'old_authorized_capital', label: { en: 'Existing authorized capital (NPR)', ne: 'साविक अधिकृत पूँजी (रु.)' },
        type: 'currency', required: true, section: 'existing_capital', step: 1,
        autoFromCompany: 'authorized_capital',
        validation: { min: 1 },
        help: {
          en: 'The company’s current authorized capital — auto-filled from the selected company’s profile; edit only if the record is out of date.',
          ne: 'कम्पनीको हालको अधिकृत पूँजी — छानेको कम्पनीको प्रोफाइलबाट स्वतः भरिन्छ; अभिलेख पुरानो भएमा मात्र सम्पादन गर्नुहोस्।'
        }
      },
      {
        key: 'old_authorized_shares', label: { en: 'Existing authorized shares', ne: 'साविक अधिकृत शेयर संख्या' },
        type: 'number', section: 'existing_capital', step: 1,
        derivedFrom: { op: 'divide', field: 'old_authorized_capital', byField: 'old_nominal_value' },
        help: {
          en: 'साविक अधिकृत पूँजी ÷ साविक अंकित मूल्य — computed automatically.',
          ne: 'साविक अधिकृत पूँजी ÷ साविक अंकित मूल्य — स्वतः गणना।'
        }
      },
      {
        key: 'old_issued_capital', label: { en: 'Existing issued capital (NPR)', ne: 'साविक जारी पूँजी (रु.)' },
        type: 'currency', required: true, section: 'existing_capital', step: 1,
        autoFromCompany: 'issued_capital',
        validation: { min: 1, lteField: 'old_authorized_capital' },
        help: {
          en: 'Cannot exceed the existing authorized capital. Auto-filled from the company profile.',
          ne: 'साविक अधिकृत पूँजीभन्दा बढी हुन सक्दैन। कम्पनी प्रोफाइलबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'old_issued_shares', label: { en: 'Existing issued shares', ne: 'साविक जारी शेयर संख्या' },
        type: 'number', section: 'existing_capital', step: 1,
        derivedFrom: { op: 'divide', field: 'old_issued_capital', byField: 'old_nominal_value' },
        help: {
          en: 'साविक जारी पूँजी ÷ साविक अंकित मूल्य — computed automatically.',
          ne: 'साविक जारी पूँजी ÷ साविक अंकित मूल्य — स्वतः गणना।'
        }
      },
      {
        key: 'old_paid_up_capital', label: { en: 'Existing paid-up capital (NPR)', ne: 'साविक चुक्ता पूँजी (रु.)' },
        type: 'currency', required: true, section: 'existing_capital', step: 1,
        autoFromCompany: 'paid_up_capital',
        validation: { min: 1, lteField: 'old_issued_capital' },
        help: {
          en: 'Cannot exceed the existing issued capital. Auto-filled from the company profile.',
          ne: 'साविक जारी पूँजीभन्दा बढी हुन सक्दैन। कम्पनी प्रोफाइलबाट स्वतः भरिन्छ।'
        }
      },
      {
        key: 'old_paid_up_shares', label: { en: 'Existing paid-up shares', ne: 'साविक चुक्ता शेयर संख्या' },
        type: 'number', section: 'existing_capital', step: 1,
        derivedFrom: { op: 'divide', field: 'old_paid_up_capital', byField: 'old_nominal_value' },
        help: {
          en: 'साविक चुक्ता पूँजी ÷ साविक अंकित मूल्य — computed automatically.',
          ne: 'साविक चुक्ता पूँजी ÷ साविक अंकित मूल्य — स्वतः गणना।'
        }
      },

      /* ── Step 2 — proposed new capital ───────────────────────
         Same tier-per-row arrangement as the existing structure:
         the new nominal value leads (full row), then each new
         capital amount beside its auto-computed share count, with
         the additional-shares note closing the section. */
      {
        key: 'new_nominal_value', label: { en: 'New nominal value per share (NPR)', ne: 'नयाँ प्रति शेयर अंकित मूल्य (रु.)' },
        type: 'currency', required: true, section: 'new_capital', step: 2, colSpan: 2,
        defaultValue: 100,
        validation: { min: 1 },
        help: {
          en: 'Enter a new value ONLY if the nominal value is also changing; otherwise keep the existing value (default 100).',
          ne: 'अंकित मूल्य पनि परिवर्तन भइरहेको छ भने मात्र नयाँ मान लेख्नुहोस्; अन्यथा साविक मूल्य नै राख्नुहोस् (पूर्वनिर्धारित १००)।'
        }
      },
      {
        key: 'new_authorized_capital', label: { en: 'New authorized capital (NPR)', ne: 'नयाँ अधिकृत पूँजी (रु.)' },
        type: 'currency', required: true, section: 'new_capital', step: 2,
        validation: { min: 1, gteField: 'old_authorized_capital' },
        help: {
          en: 'The increased authorized capital — printed in the application, निर्णय १/२, the three-column details and the amended MOA दफा ६(क).',
          ne: 'वृद्धि गरिने अधिकृत पूँजी — निवेदन, निर्णय १/२, तीन महले विवरण र संशोधित प्रबन्धपत्र दफा ६(क) मा छापिन्छ।'
        }
      },
      {
        key: 'new_authorized_shares', label: { en: 'New total authorized shares', ne: 'नयाँ कुल अधिकृत शेयर संख्या' },
        type: 'number', section: 'new_capital', step: 2,
        derivedFrom: { op: 'divide', field: 'new_authorized_capital', byField: 'new_nominal_value' },
        help: {
          en: 'नयाँ अधिकृत पूँजी ÷ नयाँ अंकित मूल्य — computed automatically.',
          ne: 'नयाँ अधिकृत पूँजी ÷ नयाँ अंकित मूल्य — स्वतः गणना।'
        }
      },
      {
        key: 'new_issued_capital', label: { en: 'New issued capital (NPR)', ne: 'नयाँ जारी पूँजी (रु.)' },
        type: 'currency', required: true, section: 'new_capital', step: 2,
        validation: { min: 1, lteField: 'new_authorized_capital', gteField: 'old_issued_capital' },
        help: {
          en: 'Cannot exceed the new authorized capital. Printed with its Nepali words in every capital clause.',
          ne: 'नयाँ अधिकृत पूँजीभन्दा बढी हुन सक्दैन। हरेक पूँजी दफामा नेपाली शब्दसहित छापिन्छ।'
        }
      },
      {
        key: 'new_issued_shares', label: { en: 'New total issued shares', ne: 'नयाँ कुल जारी शेयर संख्या' },
        type: 'number', section: 'new_capital', step: 2,
        derivedFrom: { op: 'divide', field: 'new_issued_capital', byField: 'new_nominal_value' },
        help: {
          en: 'नयाँ जारी पूँजी ÷ नयाँ अंकित मूल्य — computed automatically; printed in the amended MOA दफा ६(ख).',
          ne: 'नयाँ जारी पूँजी ÷ नयाँ अंकित मूल्य — स्वतः गणना; संशोधित प्रबन्धपत्र दफा ६(ख) मा छापिन्छ।'
        }
      },
      {
        key: 'new_paid_up_capital', label: { en: 'New paid-up capital (NPR)', ne: 'नयाँ चुक्ता पूँजी (रु.)' },
        type: 'currency', required: true, section: 'new_capital', step: 2,
        validation: { min: 1, lteField: 'new_issued_capital', gteField: 'old_paid_up_capital' },
        help: {
          en: 'If the paid-up capital is NOT changing, enter the existing paid-up amount — it is never altered automatically.',
          ne: 'चुक्ता पूँजी परिवर्तन भइरहेको छैन भने साविककै चुक्ता रकम लेख्नुहोस् — यो कहिल्यै स्वतः परिवर्तन हुँदैन।'
        }
      },
      {
        key: 'new_paid_up_shares', label: { en: 'New total paid-up shares', ne: 'नयाँ कुल चुक्ता शेयर संख्या' },
        type: 'number', section: 'new_capital', step: 2,
        derivedFrom: { op: 'divide', field: 'new_paid_up_capital', byField: 'new_nominal_value' },
        help: {
          en: 'नयाँ चुक्ता पूँजी ÷ नयाँ अंकित मूल्य — computed automatically.',
          ne: 'नयाँ चुक्ता पूँजी ÷ नयाँ अंकित मूल्य — स्वतः गणना।'
        }
      },
      {
        key: 'additional_shares', label: { en: 'Additional shares being issued', ne: 'थप जारी हुने शेयर संख्या' },
        type: 'number', required: false, section: 'new_capital', step: 2, colSpan: 2,
        help: {
          en: 'New total authorized shares − existing authorized shares. Kept with the document record — the official format prints the totals.',
          ne: 'नयाँ कुल अधिकृत शेयर − साविक अधिकृत शेयर। कागजातको अभिलेखमा राखिन्छ — आधिकारिक ढाँचामा कुल संख्या छापिन्छ।'
        }
      },

      /* ── Step 2 — reason ───────────────────────────────────── */
      {
        key: 'reason', label: { en: 'Reason for the capital increase', ne: 'पूँजी वृद्धि गर्नुपर्ने कारण' },
        type: 'textarea', required: false, section: 'reason', step: 2, colSpan: 2,
        defaultValue: MASTER_REASON,
        validation: { maxLength: 400 },
        help: {
          en: 'Printed in the “संशोधन गर्नुपर्नाको कारण” column of the three-column details. The default is the standard reason — edit only if your reason differs.',
          ne: 'तीन महले विवरणको “संशोधन गर्नुपर्नाको कारण” महलामा छापिन्छ। पूर्वनिर्धारित मानक कारण हो — फरक कारण भएमा मात्र सम्पादन गर्नुहोस्।'
        }
      },

      /* ── Step 2 — shareholders / directors in attendance ────
         ONE ROW PER PERSON (name, post): every row prints in the
         उपस्थिति table of the shareholder decision; the FIRST row
         is the chair (applicant, meeting chair, निर्णय २/३ and every
         certification block print from it). Selecting a vault
         company arranges its shareholders — posts pulled from their
         matching director positions; एकल शेयरधनी vaults fall back
         to the directors themselves. ── */
      {
        key: 'shareholders', label: { en: 'Shareholders / directors in attendance', ne: 'उपस्थित शेयरधनी / संचालक' },
        type: 'repeating_table', required: true, section: 'people', step: 2, colSpan: 2,
        tableColumns: [
          { key: 'full_name', label: { en: 'Full name (Nepali)', ne: 'पूरा नाम (नेपालीमा)' }, type: 'text', required: true },
          { key: 'post', label: { en: 'Post', ne: 'पद' }, type: 'text' }
        ],
        help: {
          en: 'One row per attending shareholder / director — name and post print in the उपस्थिति table (a blank post prints an empty पद cell). The FIRST row is the chair: the applicant signature, the meeting opening, निर्णय २/३ and every certification block print from it.',
          ne: 'उपस्थित हरेक शेयरधनी / संचालकको एक पंक्ति — नाम र पद उपस्थिति तालिकामा छापिन्छ (पद खाली भए खाली सेल छापिन्छ)। पहिलो पंक्ति अध्यक्ष हो: निवेदक हस्ताक्षर, बैठकको सुरु, निर्णय २/३ र हरेक प्रमाणित खण्ड यहीबाट छापिन्छ।'
        }
      },
      {
        key: 'director_name', label: { en: 'Chair / applicant (auto from first row)', ne: 'अध्यक्ष / निवेदक (पहिलो पंक्तिबाट स्वतः)' },
        type: 'text', required: true, section: 'people', step: 2, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'shareholders', column: 'full_name' },
        help: {
          en: 'Auto-computed from the FIRST row of the table above — prints as the applicant, the meeting chair, निर्णय २/३ and every certification block.',
          ne: 'माथिको तालिकाको पहिलो पंक्तिबाट स्वतः आउँछ — निवेदक, बैठक अध्यक्ष, निर्णय २/३ र हरेक प्रमाणित खण्डमा यही नाम छापिन्छ।'
        }
      },
      {
        key: 'director_post', label: { en: 'Chair post (auto)', ne: 'अध्यक्षको पद (स्वतः)' },
        type: 'text', required: false, section: 'people', step: 2, colSpan: 2,
        derivedFrom: { op: 'firstRow', rowsField: 'shareholders', column: 'post' },
        help: {
          en: 'Auto-computed from the first row’s post — prints at every signature and certification block (पदः). Leave the post empty to keep the format’s own “एकल शेयरधनी / अध्यक्ष”.',
          ne: 'पहिलो पंक्तिको पदबाट स्वतः आउँछ — हरेक हस्ताक्षर र प्रमाणित खण्डको “पदः” मा छापिन्छ। पद खाली छोड्दा ढाँचाकै “एकल शेयरधनी / अध्यक्ष” रहन्छ।'
        }
      },

      /* ── Step 3 — decision / meeting ───────────────────────── */
      {
        key: 'meeting_date', label: { en: 'Shareholder decision / meeting date (साल, महिना, गते)', ne: 'शेयरधनीको निर्णय / बैठक मिति (साल, महिना, गते)' },
        type: 'date', dateMode: 'bs', required: true, section: 'decision', step: 3, colSpan: 2,
        help: {
          en: 'The date the single shareholder’s decision (special general meeting) was passed — the meeting is recorded at the registered office on this date. The application body, the three-column title, the amended-MOA subtitle and every certification date print from this.',
          ne: 'एकल शेयरधनीको निर्णय (विशेष साधारण सभा) भएको मिति — बैठक यही मितिमा रजिष्टर्ड कार्यालयमा बसेको मानिन्छ। निवेदनको मुख्य अनुच्छेद, तीन महले विवरणको शीर्षक, संशोधित प्रबन्धपत्रको उपशीर्षक र हरेक प्रमाणित मिति यहीबाट छापिन्छन्।'
        }
      },

      /* ── Step 3 — application details ────────────────────
         Letterhead-strip order: पत्र संख्या | चलानी नं. side by side,
         then the application मिति full-width below. */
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
      },
      {
        key: 'application_date', label: { en: 'Application letter date (BS)', ne: 'निवेदन मिति (वि.सं.)' },
        type: 'date', dateMode: 'bs', required: true, section: 'application', step: 3, colSpan: 2,
        help: {
          en: 'Printed as मितिः on the application letterhead strip.',
          ne: 'निवेदनको लेटरहेड पट्टीमा “मितिः” मा छापिन्छ।'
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
        { en: 'Office of the Company Registrar', ne: 'कम्पनी रजिस्ट्रारको कार्यालय' }
      ]
    },
    numbering: { enabled: true, pattern: 'OCR/{FY}/CAP/{SEQ}', scope: 'service', useFiscalYear: true, prefix: 'CAP' },
    pricing: { free: false, priceNpr: 1800, govFeeNpr: 0, requiresPayment: true },
    disclaimer: {
      en: 'Official format — every copy renders directly from the original capital-change Word file of the Office of the Company Registrar, each of the four documents on its own page. The authorized, issued and paid-up figures print separately as entered; the additional capital must be deposited and the increase is recorded only after the Office approves the filing.',
      ne: 'आधिकारिक ढाँचा — हरेक प्रति कम्पनी रजिस्ट्रारको कार्यालयको मूल पूँजी वृद्धि वर्ड फाइलबाटै तयार हुन्छ, चारवटै कागजात हरेक आफ्नै पानामा। अधिकृत, जारी र चुक्ता पूँजीका आँकडा भरिएको छुट्टाछुट्टै छापिन्छ; थप पूँजी जम्मा गर्नुपर्ने हुन्छ र कार्यालयले अभिलेख गरेपछि मात्र वृद्धि पूर्ण मानिन्छ।'
    },
    legalNote: {
      en: 'Companies Act 2063 — Section 21 (amendment of MOA/AOA with special resolution), Section 56 (increase of capital). The legal wording of the official format is preserved verbatim.',
      ne: 'कम्पनी ऐन २०६३ — दफा २१ (विशेष प्रस्तावसहित प्रबन्धपत्र/नियमावली संशोधन), दफा ५६ (पूँजी वृद्धि)। आधिकारिक ढाँचाको कानूनी भाषा यथावत् राखिएको छ।'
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

function readCapitalChangeAsset(): Uint8Array | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'assets/master-templates/capital-change-v1.docx'),
    join(here, '../../assets/master-templates/capital-change-v1.docx')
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

/* ═══════════════════════════════════════ RUN ═══ */
export async function runCapitalChangeSeed(db: D1Database, bucket: R2Bucket): Promise<CapitalChangeSeedReport> {
  const skip = (reason: string): CapitalChangeSeedReport => ({
    published: false, serviceUpdated: false, template: TEMPLATE_CODE, reason
  });

  /* 1 ── the authoritative master file ───────────────────────── */
  const masterBytes = readCapitalChangeAsset();
  if (!masterBytes) {
    logLine('warn', { message: 'capital-change-seed: asset file not found', expected: 'assets/master-templates/capital-change-v1.docx' });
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
    logLine('warn', { message: 'capital-change-seed: bindings not found in the master file', missing });
    return skip(`bindings missing: ${missing.join(', ')}`);
  }

  /* 3 ── the existing service card + its existing template row
         (the Phase-4 'capital-increase' row) ─────────────────── */
  const now = new Date().toISOString();
  const service = await db.prepare('SELECT id FROM services WHERE slug = ?').bind(SERVICE_SLUG).first<{ id: string }>();
  if (!service) return skip('capital-change service row not found');
  const template = await db
    .prepare('SELECT id FROM document_templates WHERE code = ?')
    .bind(TEMPLATE_CODE)
    .first<{ id: string }>();
  if (!template) return skip('capital-increase template row not found');

  /* 4 ── idempotency: this exact master + binding contract + FORM
         LAYOUT revision already published? (marker-guarded — a
         field rearrangement bumps FORM_REVISION and republishes a
         fresh approved version) ─────────────────────────── */
  const active = (
    await db
      .prepare("SELECT version_no, body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1")
      .bind(template.id)
      .first<{ version_no: number; body_template_json: string | null }>()
  ) ?? null;
  const formRevRow = await db
    .prepare("SELECT value_json AS v FROM system_settings WHERE key = 'seed.capital_change.form_rev'")
    .first<{ v: string }>();
  let currentFormRev: number | null = null;
  if (formRevRow?.v) {
    try { currentFormRev = Number(JSON.parse(formRevRow.v)); } catch { currentFormRev = null; }
  }
  if (active?.body_template_json && currentFormRev === FORM_REVISION) {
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

  /* reference PDF rendered from the very same file (fidelity
     proof); re-rendered whenever the master changed so a stale
     reference is never served */
  let referenceKey: string | null = null;
  if (hasDocxPdfRenderer()) {
    try {
      const refBytes = await convertDocxToPdf(masterBytes);
      await bucket.put(REFERENCE_KEY, refBytes.buffer as ArrayBuffer, { httpMetadata: { contentType: 'application/pdf' } });
    } catch (error) {
      logLine('warn', { message: 'capital-change-seed: reference PDF render failed', error: String(error) });
    }
    referenceKey = REFERENCE_KEY;
  }

  /* 6 ── publish: archive the generic Phase-4 block version,
         insert the official master version, point the template at
         it and refresh the row's title/description ── */
  const spec = buildCapitalChangeSpec(sha256, referenceKey);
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
        `Form rev ${FORM_REVISION} (master DOCX v${MASTER_VERSION}) — shareholder roster simplified to name + पद: the ठेगाना column was dropped from both the form and the master's उपस्थिति table (now सि.नं. | नाम, थर | पद | दस्तखत); one row per attendee still prints with the Nepali serial, श्री name and post, and the chair (first row) keeps driving the applicant signature, निर्णय २/३ and every certification block with dynamic पदः lines`,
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
          en: 'कम्पनीको पूँजी वृद्धि (Share Capital Increase)',
          ne: 'कम्पनीको पूँजी वृद्धि'
        }),
        JSON.stringify({
          en: 'Official four-document OCR pack rendered from the original dynamic Word template — capital-increase application, single shareholder decision, three-column amendment details and the amended MOA capital clause — auto-filled with the existing and proposed authorized, issued and paid-up capital figures.',
          ne: 'मूल डायनामिक वर्ड ढाँचाबाटै तयार हुने आधिकारिक चार-कागजातको प्याक — पूँजी वृद्धि निवेदन, एकल शेयरधनीको निर्णय, तीन महले विवरण र संशोधित प्रबन्धपत्रको पूँजी दफा — साविक र प्रस्तावित अधिकृत, जारी तथा चुक्ता पूँजीका आँकडा स्वतः भरिन्छ।'
        }),
        template.id
      ),
    db
      .prepare(
        `INSERT INTO system_settings (key, value_json, type, updated_at)
         VALUES ('seed.capital_change.form_rev', ?, 'string', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .bind(String(FORM_REVISION), now)
  ]);

  logLine('info', {
    message: 'capital-change-seed: published',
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
