/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Template engine types (Phase 4)

   A TemplateSpec is a versioned JSON document that fully describes a
   government/legal document: its form fields, layout blocks, page
   settings, pricing and numbering. ONE spec drives all four output
   surfaces — the dynamic form, the live A4 preview, the PDF
   (WeasyPrint) and the DOCX (docx) — so they can never drift apart.
   Admins create/update specs at runtime; no source code changes.
   ═══════════════════════════════════════════════════════════════ */
import { z } from 'zod';

/* ── Bilingual text ─────────────────────────────────────────── */
export const biSchema = z.object({ en: z.string(), ne: z.string() });
export type Bi = { en: string; ne: string };

export const bi = (en: string, ne: string): Bi => ({ en, ne });

/* ── Field types ────────────────────────────────────────────── */
export const FIELD_TYPES = [
  'text', 'textarea', 'number', 'currency', 'date',
  'dropdown', 'radio', 'checkbox', 'file',
  'address', 'company', 'shareholder', 'director', 'repeating_table',
  'objectives'
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const fieldDefSchema = z.object({
  /** snake_case key used in form data + {{interpolation}} */
  key: z.string().regex(/^[a-z0-9_]+$/, 'field key must be snake_case'),
  label: biSchema,
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  placeholder: biSchema.optional(),
  help: biSchema.optional(),
  /** dropdown / radio options */
  options: z.array(z.object({ value: z.string(), label: biSchema })).optional(),
  /** cascading Nepal-geography dropdown (overrides static options):
   *  'district' → the 77 districts of the selected `province`;
   *  'municipality' → the 753 local units of the selected `district` */
  geoOptions: z.enum(['district', 'municipality']).optional(),
  /** conditional visibility: show only when another field matches */
  visibleWhen: z.object({
    field: z.string(),
    equals: z.string().optional(),
    notEquals: z.string().optional()
  }).optional(),
  validation: z.object({
    min: z.number().optional(),
    max: z.number().optional(),
    maxLength: z.number().optional(),
    pattern: z.string().optional(),
    patternHint: biSchema.optional(),
    /* cross-field numeric rules (number/currency fields): the value
     * must be ≤ / ≥ the numeric value of the referenced field —
     * e.g. issued capital ≤ authorized capital, new (increased)
     * capital ≥ the existing capital */
    lteField: z.string().optional(),
    gteField: z.string().optional()
  }).optional(),
  /** which wizard step (1-3) this field's section renders in */
  step: z.number().int().min(1).max(3).optional(),
  section: z.string().optional(),
  colSpan: z.number().int().min(1).max(3).optional(),
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.array(z.record(z.string(), z.unknown()))]).optional(),
  /** date mode: BS (default) or AD */
  dateMode: z.enum(['bs', 'ad']).optional(),
  /** company-profile attribute key the wizard prefills this field
   *  from when a vault company is selected (e.g. 'registration_no',
   *  'pan_vat_no', 'authorized_capital'). Only fields whose spec
   *  declares this are prefilled — other services are unaffected. */
  autoFromCompany: z.string().optional(),
  /** repeating_table column definitions */
  tableColumns: z.array(z.object({
    key: z.string(),
    label: biSchema,
    type: z.enum(['text', 'number', 'currency', 'select']).default('text'),
    options: z.array(z.object({ value: z.string(), label: biSchema })).optional(),
    required: z.boolean().optional()
  })).optional(),
  /** how the value prints in the document */
  printFormat: z.enum([
    'text', 'number', 'nepaliNumber', 'currency', 'currencyWords',
    'dateBS', 'dateAD', 'dateBSFull', 'bool'
  ]).optional(),
  /** server + wizard auto-compute this field from other fields
   *  (divide: integer division must be exact; countRows: number of
   *   rows in a repeating field; template: interpolate fields;
   *   firstRow: a column of the FIRST row of a repeating field —
   *   used when simple fields print from a one-person roster;
   *   joinRows: join one column of EVERY row of a repeating field
   *   (optional value map + per-value suffix, e.g. the certified-copy
   *   subject names and the क) ख) ग) decision list);
   *   switch: map another field's value through a case table (case
   *   outputs may reference {fields}, e.g. purpose → context phrase)) */
  derivedFrom: z.object({
    op: z.enum(['divide', 'countRows', 'template', 'firstRow', 'joinRows', 'switch']),
    /** divide: numerator field */
    field: z.string().optional(),
    /** divide: denominator field */
    byField: z.string().optional(),
    /** countRows / joinRows: repeating field whose rows are read */
    rowsField: z.string().optional(),
    /** firstRow: repeating field whose first row is read */
    /** template: "{district} जिल्ला, {municipality} - {ward}" (Nepali digits auto) */
    template: z.string().optional(),
    /** template: keys rendered with Nepali digits */
    nepaliDigitKeys: z.array(z.string()).optional(),
    /** firstRow / joinRows: column key read from each row */
    column: z.string().optional(),
    /** joinRows: separator between values (default ', ') */
    separator: z.string().optional(),
    /** joinRows: separator before the last value (default = separator) */
    lastSeparator: z.string().optional(),
    /** joinRows: raw value → printed value lookup before joining */
    map: z.record(z.string(), z.string()).optional(),
    /** joinRows: appended to every value after mapping */
    suffix: z.string().optional(),
    /** joinRows: per-row composition template — every {column} ref
     *  renders from THAT row (same mods as row cell templates:
     *  {col|group|digits|words}, {i} = 1-based Nepali row number),
     *  so multi-column rows join as full lines (e.g. "श्री {name},
     *  {post} — ठेगानाः {address}"). Takes precedence over the
     *  single-column mode; a row is skipped when its FIRST
     *  referenced column is empty. */
    rowTemplate: z.string().optional(),
    /** switch: value → output table (outputs may hold {field} refs) */
    cases: z.record(z.string(), z.string()).optional(),
    /** switch: output when no case matches (may hold {field} refs) */
    fallback: z.string().optional()
  }).optional()
});
export type FieldDef = z.infer<typeof fieldDefSchema>;

/* Editor-applied block-level styling (Phase 4 §7). */
export const blockStyleSchema = z.object({
  fontSizePt: z.number().min(7).max(24).optional(),
  fontFamily: z.enum(['serif', 'sans', 'mono']).optional(),
  align: z.enum(['left', 'center', 'right', 'justify']).optional(),
  lineHeight: z.number().min(1.2).max(2.6).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  spacingBefore: z.number().min(0).max(400).optional(),
  spacingAfter: z.number().min(0).max(400).optional()
});
export type BlockStyle = z.infer<typeof blockStyleSchema>;

/* ── Layout blocks (ordered document body) ──────────────────── */
export const blockSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('title'),
    text: biSchema.optional(),
    fromField: z.string().optional(),
    align: z.enum(['left', 'center', 'right']).default('center'),
    underline: z.boolean().optional(),
    style: blockStyleSchema.optional()
  }),
  z.object({ type: z.literal('subtitle'), text: biSchema, align: z.enum(['left', 'center', 'right']).default('center'), style: blockStyleSchema.optional() }),
  z.object({ type: z.literal('spacer'), size: z.enum(['sm', 'md', 'lg']).default('md') }),
  z.object({ type: z.literal('divider') }),
  z.object({ type: z.literal('pageBreak') }),
  z.object({
    type: z.literal('meta'),
    columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
    rows: z.array(z.object({
      label: biSchema.optional(),
      fromField: z.string().optional(),
      text: biSchema.optional(),
      mono: z.boolean().optional(),
      align: z.enum(['left', 'right']).optional()
    }))
  }),
  z.object({
    type: z.literal('subject'),
    text: biSchema.optional(),
    fromField: z.string().optional(),
    style: blockStyleSchema.optional()
  }),
  z.object({ type: z.literal('salutation'), text: biSchema, style: blockStyleSchema.optional() }),
  z.object({
    type: z.literal('paragraph'),
    text: biSchema.optional(),
    fromField: z.string().optional(),
    align: z.enum(['left', 'center', 'right', 'justify']).default('justify'),
    indent: z.boolean().optional(),
    bold: z.boolean().optional(),
    style: blockStyleSchema.optional()
  }),
  z.object({
    type: z.literal('numbered'),
    items: z.array(z.object({
      text: biSchema.optional(),
      fromField: z.string().optional()
    })),
    start: z.number().int().default(1),
    style: blockStyleSchema.optional()
  }),
  z.object({
    type: z.literal('fieldTable'),
    columns: z.union([z.literal(1), z.literal(2)]).default(2),
    rows: z.array(z.object({
      label: biSchema,
      fromField: z.string(),
      printFormat: z.enum(['text', 'number', 'nepaliNumber', 'currency', 'currencyWords', 'dateBS', 'dateAD', 'dateBSFull', 'bool']).optional(),
      span: z.union([z.literal(1), z.literal(2)]).optional()
    }))
  }),
  z.object({
    type: z.literal('repeatTable'),
    fromField: z.string(),
    columns: z.array(z.object({
      key: z.string(),
      label: biSchema,
      printFormat: z.enum(['text', 'number', 'nepaliNumber', 'currency']).optional()
    })),
    totalRow: z.object({
      label: biSchema,
      columns: z.array(z.object({
        key: z.string(),
        printFormat: z.enum(['text', 'number', 'nepaliNumber', 'currency']).optional(),
        text: biSchema.optional()
      }))
    }).optional()
  }),
  z.object({ type: z.literal('declaration'), text: biSchema, signatureLabel: biSchema.optional(), style: blockStyleSchema.optional() }),
  z.object({
    type: z.literal('signatures'),
    layout: z.enum(['row', 'spread', 'right']).default('right'),
    slots: z.array(z.object({
      label: biSchema.optional(),
      nameField: z.string().optional(),
      roleField: z.string().optional(),
      dateBelow: z.boolean().optional()
    }))
  }),
  z.object({
    type: z.literal('witnesses'),
    title: biSchema.optional(),
    slots: z.array(z.object({
      nameField: z.string().optional(),
      surnameField: z.string().optional(),
      addressField: z.string().optional()
    }))
  }),
  z.object({
    type: z.literal('annexList'),
    title: biSchema.optional(),
    /** items from template text… */
    items: z.array(z.object({ text: biSchema, fromField: z.string().optional() })).optional(),
    /** …or pulled live from the linked service requirements */
    fromServiceRequirements: z.boolean().optional()
  })
]);
export type Block = z.infer<typeof blockSchema>;

/* ── Page / header / footer settings ────────────────────────── */
export const pageSettingsSchema = z.object({
  size: z.literal('A4').prefault('A4'),
  margins: z.object({
    top: z.number().default(20),
    right: z.number().default(20),
    bottom: z.number().default(20),
    left: z.number().default(22)
  }).prefault({ top: 20, right: 20, bottom: 20, left: 22 }),
  fontFamily: z.enum(['serif', 'sans', 'mono']).default('serif'),
  fontSizePt: z.number().min(8).max(16).default(11.5),
  lineHeight: z.number().min(1.2).max(2.2).default(1.8)
});

export const headerSettingsSchema = z.object({
  style: z.enum(['government', 'plain', 'none']).default('government'),
  /** office block lines, e.g. श्री ५ सरकार / कार्यालय रजिस्ट्रार… */
  officeLines: z.array(biSchema).default([]),
  showReferenceNo: z.boolean().default(true),
  showDate: z.boolean().default(true),
  logoText: z.string().optional()
});

export const footerSettingsSchema = z.object({
  showPageNumbers: z.boolean().default(true),
  pageNumbersInNepali: z.boolean().default(true),
  disclaimer: biSchema.optional(),
  footerNote: biSchema.optional()
});

/* ── Numbering + pricing ────────────────────────────────────── */
export const numberingSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  /** tokens: {SEQ} {FY} {YYYY} {USER} {COMPANY} {SERVICE} {PREFIX} */
  pattern: z.string().default('KS/{FY}/{PREFIX}/{SEQ}'),
  scope: z.enum(['user', 'company', 'service', 'global']).default('user'),
  useFiscalYear: z.boolean().default(true),
  prefix: z.string().default('DOC')
});

/* ── Official master DOCX template (original government file) ─

   When present, the template is generated from the ORIGINAL Word
   file stored in R2 (never rebuilt from blocks): only the bound
   variable values are replaced inside the OOXML runs, preserving
   every other byte — fonts, margins, alignment, signature spacing,
   legal wording. PDF is produced from the very same DOCX so the
   output mirrors the original exactly. */
export const masterBindingSchema = z.object({
  /** unique name for this binding (docs/admin UI) */
  token: z.string().min(1),
  /** EXACT literal text as it appears in the original DOCX */
  find: z.string().min(1),
  /** form field key carrying the replacement value */
  fromField: z.string().regex(/^[a-z0-9_]+$/),
  /** value transforms applied before insertion */
  valueTransform: z.enum([
    'none', 'stripAdvocatePrefix', 'stripPratiliSuffix', 'bsDateDanda',
    'bsDateSlash', 'nepaliGroup', 'nepaliDigits', 'nepaliWords', 'neCountParens',
    /* "२०८२/०८३" → "२०८३ आषाढ मसान्त" — the balance-sheet date at the
     * END of the audit fiscal year (AGM minute decision २'s वासलात date);
     * unparseable values pass through unchanged */
    'fyEndBsLabel'
  ]).default('none'),
  /** replacement text template. Placeholders:
   *    {value}        — value after valueTransform
   *    {value|raw}    — raw value
   *    {value|words}  — Nepali words of the numeric value (पच्चास लाख)
   *    {value|group}  — Nepali digits with 10,00,000 grouping (५०,००,०००)
   *    {value|digits} — Nepali digits, no grouping (१००)
   *    {value|bsYear} {value|bsMonthName} {value|bsDay} {value|roj}
   *                   — parts of a BS date value (2082-08-15) */
  template: z.string().optional(),
  /** replace only the first occurrence (default) or every paragraph
   *  containing the find text */
  occurrences: z.enum(['first', 'all']).default('first'),
  /** skip the replacement (keep original text) when the value is empty */
  optional: z.boolean().default(false),
  /** none = single replacement; founderList = repeat the containing
   *      paragraph per founder row (क) ख) ग) … prefixes);
   *  listBlock = replace a BLOCK of consecutive sample paragraphs
   *      with one paragraph per list entry (objectives, directors);
   *  tableRows = rebuild data rows of every table whose header row
   *      matches tableHeaderFind (founder/shareholder tables) */
  repeatMode: z.enum(['none', 'founderList', 'listBlock', 'tableRows']).default('none'),
  /** for founderList/listBlock: repeating-table column holding the printed name/text */
  founderNameColumn: z.string().optional(),
  /** for listBlock: exact find-text of EVERY sample paragraph in the
   *  block, in document order. The whole block is replaced. */
  blockFind: z.array(z.string().min(1)).min(1).optional(),
  /** for listBlock: opt-in per-line composition template. When set,
   *  each printed line renders from it instead of the default
   *  "क) entry" prefix — {i} is the 1-based Nepali row number and
   *  {value} the entry text (e.g. '{i}. {value}' reproduces the
   *  universal minute's "१. प्रस्ताव…" numbered lines and
   *  'निर्णय नं. {i}ः {value}' its "निर्णय नं. १ः …" resolutions,
   *  keeping the ORIGINAL master's numbering style byte-for-byte).
   *  Absent → the default क) ख) ग) behaviour, unchanged. */
  listLineTemplate: z.string().min(1).optional(),
  /* ── tableRows configuration ── */
  /** header-row text identifying the founder/shareholder tables */
  tableHeaderFind: z.string().optional(),
  /** find-text locating the SAMPLE data row used as clone template */
  sampleRowFind: z.string().optional(),
  /** per-row cell replacements: find (in the sample row) → template.
   *  Templates interpolate ROW columns ({name_ne},
   *  {shares_subscribed|group}, …) plus {i} = 1-based Nepali row
   *  number. `optional: true` skips the replacement (leaves the
   *  sample text) when every referenced column is empty, unless
   *  `emptyTemplate` is set — then the sample text is replaced with
   *  that blank (e.g. "नामः- " keeps the label, drops the sample
   *  witness data). `cell` (0-based) scopes the find to ONE cell of
   *  the sample row: the paragraph search only runs inside that cell
   *  (finds that live in DIFFERENT cells of different table variants
   *  are simply skipped for the table that doesn't carry them). */
  cellTemplates: z.array(z.object({
    find: z.string().min(1),
    template: z.string().min(1),
    optional: z.boolean().default(false),
    cell: z.number().int().min(0).optional(),
    emptyTemplate: z.string().optional()
  })).optional(),
  /** positional inserts into an (empty) cell — clone a formatted
   *  paragraph from another cell of the same row and re-render its
   *  text (used for the witness citizenship column). */
  cellInserts: z.array(z.object({
    /** target cell index */
    cell: z.number().int().min(0),
    /** paragraph index within the target cell to replace */
    paragraph: z.number().int().min(0),
    /** source cell + paragraph whose run formatting is cloned */
    sourceCell: z.number().int().min(0),
    sourceParagraph: z.number().int().min(0),
    /** text template rendered with the row's columns */
    template: z.string().min(1),
    /** skip when all of these row columns are empty */
    requiredAny: z.array(z.string()).optional()
  })).optional(),
  /** mark the header row as repeating on page overflow once the
   *  generated rows exceed the original sample rows */
  repeatHeaderOnOverflow: z.boolean().default(true),
  /** consistency check: sum of the shares column must equal this
   *  field's numeric value (e.g. paid_up_shares) */
  sumSharesField: z.string().optional(),
  /** shares column used by sumSharesField */
  sharesColumn: z.string().optional()
});
export type MasterBinding = z.infer<typeof masterBindingSchema>;
/** Pre-parse literal shape (defaults not yet applied) — used by seeds and tests. */
export type MasterBindingInput = z.input<typeof masterBindingSchema>;

export const masterDocxSchema = z.object({
  /** R2 key of the immutable master .docx */
  r2Key: z.string().min(1),
  /** R2 key of the reference PDF rendered from the master */
  referenceR2Key: z.string().optional(),
  /** master template version label, e.g. "1.0" */
  masterVersion: z.string().default('1.0'),
  /** sha-256 of the master bytes (integrity check) */
  sha256: z.string().optional(),
  bindings: z.array(masterBindingSchema).min(1)
});
export type MasterDocxConfig = z.infer<typeof masterDocxSchema>;

export const pricingSettingsSchema = z.object({
  free: z.boolean().default(true),
  priceNpr: z.number().int().min(0).default(0),
  govFeeNpr: z.number().int().min(0).default(0),
  /** paid documents require a settled payment OR an active subscription */
  requiresPayment: z.boolean().default(false)
});

/* ── Full spec ──────────────────────────────────────────────── */
export const templateSpecSchema = z.object({
  specVersion: z.literal(1).prefault(1),
  office: z.string().default('Office of the Company Registrar'),
  officeNe: z.string().default('कम्पनी रजिस्ट्रारको कार्यालय'),
  docType: z.enum(['application', 'agreement', 'minutes', 'moa', 'aoa', 'deed', 'letter', 'declaration', 'other']).default('application'),
  language: z.enum(['ne', 'en', 'both']).default('ne'),
  /** wizard step grouping: sections listed per step for the form UI */
  sections: z.array(z.object({
    id: z.string(),
    title: biSchema,
    step: z.number().int().min(1).max(3)
  })).default([]),
  fields: z.array(fieldDefSchema).default([]),
  page: pageSettingsSchema.prefault({}),
  header: headerSettingsSchema.prefault({}),
  footer: footerSettingsSchema.prefault({}),
  blocks: z.array(blockSchema).default([]),
  pricing: pricingSettingsSchema.prefault({}),
  numbering: numberingSettingsSchema.prefault({}),
  /* When set, generation uses the official master DOCX (see
     masterDocxSchema) instead of the block renderer. */
  masterDocx: masterDocxSchema.optional(),
  disclaimer: biSchema.optional(),
  legalNote: biSchema.optional()
});
export type TemplateSpec = z.infer<typeof templateSpecSchema>;

export const TEMPLATE_VERSION_STATUSES = ['draft', 'reviewed', 'approved', 'archived'] as const;
export type TemplateVersionStatus = (typeof TEMPLATE_VERSION_STATUSES)[number];

/* ── Render pipeline types ──────────────────────────────────── */

/** Company profile injected into every render context. */
export interface RenderCompany {
  id: string;
  name: string;
  nameNe: string | null;
  registrationNo: string | null;
  panVatNo: string | null;
  companyType: string | null;
  address: string;
  addressNe: string;
  capital: string;
  shareholders: { name: string; shares: number; percent: number; address?: string }[];
  directors: { name: string; position: string; address?: string; phone?: string }[];
}

export interface RenderContext {
  docNumber: string | null;
  company: RenderCompany | null;
  user: { name: string; phone: string | null; email: string | null };
  /** BS date used for {{date.*}} tokens */
  bsDate: { year: number; month: number; day: number };
  serviceTitle: Bi | null;
  templateTitle: Bi;
  officeName: string;
  officeNameNe: string;
}

/** A fully resolved document body ready for HTML/DOCX/preview. */
export type ResolvedBlock =
  | { type: 'title'; text: string; align: 'left' | 'center' | 'right'; underline: boolean; style?: BlockStyle }
  | { type: 'subtitle'; text: string; align: 'left' | 'center' | 'right'; style?: BlockStyle }
  | { type: 'spacer'; size: 'sm' | 'md' | 'lg' }
  | { type: 'divider' }
  | { type: 'pageBreak' }
  | { type: 'meta'; columns: 1 | 2 | 3; rows: { label?: string; text: string; mono?: boolean; align?: 'left' | 'right' }[] }
  | { type: 'subject'; text: string; style?: BlockStyle }
  | { type: 'salutation'; text: string; style?: BlockStyle }
  | { type: 'paragraph'; html: string; align: 'left' | 'center' | 'right' | 'justify'; indent: boolean; bold: boolean; style?: BlockStyle }
  | { type: 'numbered'; items: string[]; start: number; style?: BlockStyle }
  | { type: 'fieldTable'; columns: 1 | 2; rows: { label: string; text: string; span: 1 | 2 }[] }
  | {
      type: 'repeatTable';
      columns: { key: string; label: string }[];
      rows: Record<string, string>[];
      totalRow: { label: string; cells: string[] } | null;
    }
  | { type: 'declaration'; text: string; signatureLabel: string; style?: BlockStyle }
  | { type: 'signatures'; layout: 'row' | 'spread' | 'right'; slots: { label?: string; name: string; role: string; showDate: boolean }[] }
  | { type: 'witnesses'; title: string; slots: { name: string; address: string }[] }
  | { type: 'annexList'; title: string; items: string[] };

export interface RenderedDocument {
  title: string;
  titleNe: string;
  docNumber: string | null;
  header: {
    style: 'government' | 'plain' | 'none';
    officeLines: string[];
    showReferenceNo: boolean;
    showDate: boolean;
    referenceNo: string | null;
    dateBsText: string;
    dateBsNumeric: string;
    logoText: string | null;
  };
  footer: {
    showPageNumbers: boolean;
    pageNumbersInNepali: boolean;
    disclaimer: string | null;
    footerNote: string | null;
  };
  page: TemplateSpec['page'];
  blocks: ResolvedBlock[];
}

/* ── Form data shape ────────────────────────────────────────── */
/** fieldKey -> string | number | boolean | {…} | repeating rows[] */
export type FormData = Record<string, unknown>;

export interface FieldIssue {
  field: string;
  message: string;
}

export function isRepeatingValue(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.every((r) => typeof r === 'object' && r !== null && !Array.isArray(r));
}
