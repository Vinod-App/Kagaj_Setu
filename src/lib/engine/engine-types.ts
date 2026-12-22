/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — template engine types (client mirror)

   These types are the API contract for /api/v1/templates/:code
   (spec JSON produced and validated server-side by zod). The client
   treats the spec as already-normalized.
   ═══════════════════════════════════════════════════════════════ */

export interface Bi {
  en: string;
  ne: string;
}

export const FIELD_TYPES = [
  "text", "textarea", "number", "currency", "date",
  "dropdown", "radio", "checkbox", "file",
  "address", "company", "shareholder", "director", "repeating_table",
  "objectives",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldOption {
  value: string;
  label: Bi;
}

export interface FieldDef {
  key: string;
  label: Bi;
  type: FieldType;
  required?: boolean;
  placeholder?: Bi;
  help?: Bi;
  options?: FieldOption[];
  /** cascading Nepal-geography dropdown (overrides static options):
   *  "district" → districts of the selected `province`;
   *  "municipality" → local units of the selected `district` */
  geoOptions?: "district" | "municipality";
  visibleWhen?: { field: string; equals?: string; notEquals?: string };
  validation?: { min?: number; max?: number; maxLength?: number; pattern?: string; patternHint?: Bi; lteField?: string; gteField?: string };
  step?: number; /* 1-3 wizard form step */
  section?: string;
  colSpan?: number;
  defaultValue?: string | number | boolean | Record<string, unknown>[];
  dateMode?: "bs" | "ad";
  /** company-profile attribute key this field prefills from when a
   *  vault company is selected (e.g. "registration_no", "authorized_capital") —
   *  only fields whose spec declares it are prefilled */
  autoFromCompany?: string;
  tableColumns?: { key: string; label: Bi; type: "text" | "number" | "currency" | "select"; options?: FieldOption[]; required?: boolean }[];
  printFormat?: PrintFormat;
  /** auto-computed field (mirrors backend master-docx deriveFormData) */
  derivedFrom?: {
    op: "divide" | "countRows" | "template" | "firstRow" | "joinRows" | "switch";
    field?: string;
    byField?: string;
    rowsField?: string;
    template?: string;
    nepaliDigitKeys?: string[];
    /** firstRow / joinRows: column key read from each row */
    column?: string;
    /** joinRows: separator between values (default ", ") */
    separator?: string;
    /** joinRows: separator before the last value (default = separator) */
    lastSeparator?: string;
    /** joinRows: raw value → printed value lookup before joining */
    map?: Record<string, string>;
    /** joinRows: appended to every value after mapping */
    suffix?: string;
    /** joinRows: per-row composition template — every {column} ref
     *  renders from THAT row (same mods as row cell templates), so
     *  multi-column rows join as full lines (e.g. "श्री {name}, {post}
     *  — ठेगानाः {address}"). Takes precedence over the single-column
     *  mode; a row is skipped when its FIRST referenced column is
     *  empty. */
    rowTemplate?: string;
    /** switch: value → output table (outputs may hold {field} refs) */
    cases?: Record<string, string>;
    /** switch: output when no case matches (may hold {field} refs) */
    fallback?: string;
  };
}

export type PrintFormat =
  | "text" | "number" | "nepaliNumber" | "currency" | "currencyWords"
  | "dateBS" | "dateAD" | "dateBSFull" | "bool";

/* Editor-applied block-level styling (mirrors backend BlockStyle). */
export interface BlockStyle {
  fontSizePt?: number;
  fontFamily?: "serif" | "sans" | "mono";
  align?: "left" | "center" | "right" | "justify";
  lineHeight?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  spacingBefore?: number;
  spacingAfter?: number;
}

/* ── Layout blocks ──────────────────────────────────────────── */
export type Block =
  | { type: "title"; text?: Bi; fromField?: string; align: "left" | "center" | "right"; underline?: boolean; style?: BlockStyle }
  | { type: "subtitle"; text: Bi; align: "left" | "center" | "right"; style?: BlockStyle }
  | { type: "spacer"; size: "sm" | "md" | "lg" }
  | { type: "divider" }
  | { type: "pageBreak" }
  | {
      type: "meta";
      columns: 1 | 2 | 3;
      rows: { label?: Bi; fromField?: string; text?: Bi; mono?: boolean; align?: "left" | "right" }[];
    }
  | { type: "subject"; text?: Bi; fromField?: string; style?: BlockStyle }
  | { type: "salutation"; text: Bi; style?: BlockStyle }
  | { type: "paragraph"; text?: Bi; fromField?: string; align: "left" | "center" | "right" | "justify"; indent?: boolean; bold?: boolean; style?: BlockStyle }
  | { type: "numbered"; items: { text?: Bi; fromField?: string }[]; start: number; style?: BlockStyle }
  | {
      type: "fieldTable";
      columns: 1 | 2;
      rows: { label: Bi; fromField: string; printFormat?: PrintFormat; span?: 1 | 2 }[];
    }
  | {
      type: "repeatTable";
      fromField: string;
      columns: { key: string; label: Bi; printFormat?: PrintFormat }[];
      totalRow?: { label: Bi; columns: { key: string; printFormat?: PrintFormat; text?: Bi }[] };
    }
  | { type: "declaration"; text: Bi; signatureLabel?: Bi; style?: BlockStyle }
  | {
      type: "signatures";
      layout: "row" | "spread" | "right";
      slots: { label?: Bi; nameField?: string; roleField?: string; dateBelow?: boolean }[];
    }
  | { type: "witnesses"; title?: Bi; slots: { nameField?: string; surnameField?: string; addressField?: string }[] }
  | {
      type: "annexList";
      title?: Bi;
      items?: { text: Bi; fromField?: string }[];
      fromServiceRequirements?: boolean;
    };

/* ── Page / header / footer / pricing / numbering ───────────── */
export interface PageSettings {
  size: "A4";
  margins: { top: number; right: number; bottom: number; left: number };
  fontFamily: "serif" | "sans" | "mono";
  fontSizePt: number;
  lineHeight: number;
}

export interface HeaderSettings {
  style: "government" | "plain" | "none";
  officeLines: Bi[];
  showReferenceNo: boolean;
  showDate: boolean;
  logoText?: string;
}

export interface FooterSettings {
  showPageNumbers: boolean;
  pageNumbersInNepali: boolean;
  disclaimer?: Bi;
  footerNote?: Bi;
}

export interface NumberingSettings {
  enabled: boolean;
  pattern: string;
  scope: "user" | "company" | "service" | "global";
  useFiscalYear: boolean;
  prefix: string;
}

export interface PricingSettings {
  free: boolean;
  priceNpr: number;
  govFeeNpr: number;
  requiresPayment: boolean;
}

export interface TemplateSection {
  id: string;
  title: Bi;
  step: number;
}

/* ── Official master-DOCX templates ───────────────────────────
   When present, the server renders documents from the ORIGINAL
   government Word file (run-level replacement) — the wizard shows
   the server-rendered official PDF instead of the block preview. */
export interface MasterCellTemplate {
  find: string;
  template: string;
  optional: boolean;
  /** 0-based cell index — scopes the find to ONE cell of the sample
   *  row (paragraph search runs only inside that cell; finds belonging
   *  to another table variant are skipped for that table). */
  cell?: number;
  /** when set, an all-empty row replaces the sample text with this
   *  blank (label kept, sample data stripped) instead of keeping it */
  emptyTemplate?: string;
}

export interface MasterCellInsert {
  cell: number;
  paragraph: number;
  sourceCell: number;
  sourceParagraph: number;
  template: string;
  requiredAny?: string[];
}

export interface MasterBinding {
  token: string;
  /** EXACT literal text as it appears in the original DOCX */
  find: string;
  /** form field key carrying the replacement value */
  fromField: string;
  valueTransform: "none" | "stripAdvocatePrefix" | "stripPratiliSuffix" | "bsDateDanda" |
    "nepaliGroup" | "nepaliDigits" | "nepaliWords" | "neCountParens" | "fyEndBsLabel";
  /** replacement template — {value} {value|raw|words|group|digits|bsYear|bsMonthName|bsDay|roj} */
  template?: string;
  occurrences: "first" | "all";
  optional: boolean;
  repeatMode: "none" | "founderList" | "listBlock" | "tableRows";
  founderNameColumn?: string;
  blockFind?: string[];
  /** listBlock opt-in: per-line template ({i} = 1-based Nepali number,
   *  {value} = the entry) replacing the default "क) entry" prefix so
   *  the original master's numbering style prints unchanged. */
  listLineTemplate?: string;
  tableHeaderFind?: string;
  sampleRowFind?: string;
  cellTemplates?: MasterCellTemplate[];
  cellInserts?: MasterCellInsert[];
  repeatHeaderOnOverflow?: boolean;
  sumSharesField?: string;
  sharesColumn?: string;
}

export interface MasterDocxConfig {
  r2Key: string;
  referenceR2Key?: string;
  masterVersion: string;
  sha256?: string;
  bindings: MasterBinding[];
}

export interface TemplateSpec {
  specVersion: 1;
  office: string;
  officeNe: string;
  docType: "application" | "agreement" | "minutes" | "moa" | "aoa" | "deed" | "letter" | "declaration" | "other";
  language: "ne" | "en" | "both";
  sections: TemplateSection[];
  fields: FieldDef[];
  page: PageSettings;
  header: HeaderSettings;
  footer: FooterSettings;
  blocks: Block[];
  pricing: PricingSettings;
  numbering: NumberingSettings;
  masterDocx?: MasterDocxConfig;
  disclaimer?: Bi;
  legalNote?: Bi;
}

export type TemplateVersionStatus = "draft" | "reviewed" | "approved" | "archived";

/* ── Render pipeline (client) ───────────────────────────────── */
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
  bsDate: { year: number; month: number; day: number };
  serviceTitle: Bi | null;
  templateTitle: Bi;
  officeName: string;
  officeNameNe: string;
}

export type ResolvedBlock =
  | { type: "title"; text: string; align: "left" | "center" | "right"; underline: boolean; style?: BlockStyle }
  | { type: "subtitle"; text: string; align: "left" | "center" | "right"; style?: BlockStyle }
  | { type: "spacer"; size: "sm" | "md" | "lg" }
  | { type: "divider" }
  | { type: "pageBreak" }
  | { type: "meta"; columns: 1 | 2 | 3; rows: { label?: string; text: string; mono?: boolean; align?: "left" | "right" }[] }
  | { type: "subject"; text: string; style?: BlockStyle }
  | { type: "salutation"; text: string; style?: BlockStyle }
  | { type: "paragraph"; html: string; align: "left" | "center" | "right" | "justify"; indent: boolean; bold: boolean; style?: BlockStyle }
  | { type: "numbered"; items: string[]; start: number; style?: BlockStyle }
  | { type: "fieldTable"; columns: 1 | 2; rows: { label: string; text: string; span: 1 | 2 }[] }
  | { type: "repeatTable"; columns: { key: string; label: string }[]; rows: Record<string, string>[]; totalRow: { label: string; cells: string[] } | null }
  | { type: "declaration"; text: string; signatureLabel: string; style?: BlockStyle }
  | { type: "signatures"; layout: "row" | "spread" | "right"; slots: { label?: string; name: string; role: string; showDate: boolean }[] }
  | { type: "witnesses"; title: string; slots: { name: string; address: string }[] }
  | { type: "annexList"; title: string; items: string[] };

export interface RenderedDocument {
  title: string;
  titleNe: string;
  docNumber: string | null;
  header: {
    style: "government" | "plain" | "none";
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
  page: PageSettings;
  blocks: ResolvedBlock[];
}

export type FormData = Record<string, unknown>;

export function isRepeatingValue(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.every((r) => typeof r === "object" && r !== null && !Array.isArray(r));
}

/* ── Client-side validation (mirrors server) ─────────────────── */
export interface FieldIssue {
  field: string;
  message: string;
}

export function isFieldVisible(field: FieldDef, data: FormData): boolean {
  const cond = field.visibleWhen;
  if (!cond) return true;
  const actual = String(data[cond.field] ?? "");
  if (cond.equals !== undefined) return actual === cond.equals;
  if (cond.notEquals !== undefined) return actual !== cond.notEquals;
  return true;
}

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** Clean up a composed template value: when optional {keys} are
 *  empty the raw interpolation leaves stray ", ," / ",  -" / double
 *  spaces behind — collapse them so the composed address (or any
 *  other template-derived string) reads naturally at every stage.
 *  Mirrors the backend master-docx cleanDerivedTemplate. */
export function cleanDerivedTemplate(value: string): string {
  let out = value.replace(/[ \t]+/g, " ");
  for (let i = 0; i < 4; i++) {
    const next = out
      .replace(/,\s*,/g, ",")   /* empty segment between commas */
      .replace(/,\s*-/g, " -")  /* empty segment before the ward dash */
      .replace(/\s,\s/g, ", ")  /* space-before-comma from trimmed parts */
      .replace(/^[\s,]+/, "")   /* leading commas/spaces */
      .replace(/[\s,]+$/, "");  /* trailing commas/spaces */
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Client mirror of the backend deriveFormData (master-docx.ts):
 *  auto-fill derivedFrom fields so validation and the live preview
 *  see the computed values. Pure — returns a merged copy. */
export function deriveFormData(spec: TemplateSpec, data: FormData): FormData {
  const out: FormData = { ...data };
  const toNeDigits = (s: string) => s.replace(/\d/g, (d) => "०१२३४५६७८९"[Number(d)]);
  const num = (v: unknown) => Number(String(v ?? "").replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/[^\d.-]/g, ""));
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const f of spec.fields) {
      const d = f.derivedFrom;
      if (!d) continue;
      let value = "";
      if (d.op === "divide") {
        const a = num(out[d.field ?? ""]);
        const b = num(out[d.byField ?? ""]);
        if (Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0 && Number.isInteger(a / b)) value = String(a / b);
      } else if (d.op === "countRows") {
        const rows = out[d.rowsField ?? ""];
        if (Array.isArray(rows)) value = String(rows.length);
      } else if (d.op === "firstRow") {
        /* first row's column — mirrors backend master-docx (the
           one-person roster pattern of एकल शेयरधनी documents) */
        const rows = out[d.rowsField ?? ""];
        if (Array.isArray(rows) && rows.length > 0) {
          const cell = (rows[0] as Record<string, unknown> | undefined)?.[d.column ?? ""];
          const text = String(cell ?? "").trim();
          if (text !== "") value = text;
        }
      } else if (d.op === "joinRows") {
        /* one column of EVERY row, joined with separators (values may
           pass through a map and carry a suffix); with rowTemplate
           every row composes from ALL its columns so multi-column
           rosters join as complete lines — mirrors backend */
        const rows = out[d.rowsField ?? ""];
        if (Array.isArray(rows)) {
          const values = rows
            .map((r, i) => {
              if (d.rowTemplate) {
                const colRefs = [...d.rowTemplate.matchAll(/\{([a-zA-Z0-9_]+)(?:\|[a-zA-Z]+)?\}/g)]
                  .map((m) => m[1])
                  .filter((n) => n !== "i");
                const primary = String((r as Record<string, unknown>)?.[colRefs[0] ?? ""] ?? "").trim();
                if (primary === "") return "";
                const row = r as Record<string, unknown>;
                return (
                  d.rowTemplate.replace(/\{([a-zA-Z0-9_]+)(?:\|([a-zA-Z]+))?\}/g, (_m, name: string, mod?: string) => {
                    if (name === "i") return "०१२३४५६७८९"[i] ?? String(i + 1);
                    const raw = String(row?.[name] ?? "").trim();
                    if (!mod) return raw;
                    if (mod === "digits") return raw.replace(/\d/g, (dg) => "०१२३४५६७८९"[Number(dg)]);
                    return raw;
                  }) + (d.suffix ?? "")
                );
              }
              const raw = String((r as Record<string, unknown>)?.[d.column ?? ""] ?? "").trim();
              if (raw === "") return "";
              const mapped = d.map?.[raw] ?? raw;
              return mapped + (d.suffix ?? "");
            })
            .filter((v) => v !== "");
          if (values.length > 0) {
            const sep = d.separator ?? ", ";
            const last = d.lastSeparator ?? sep;
            value = values.length === 1
              ? values[0]
              : values.slice(0, -1).join(sep) + last + values[values.length - 1];
          }
        }
      } else if (d.op === "switch" && d.field) {
        /* map another field's value through a case table; outputs may
           hold {field} refs rendered against the current data */
        const key = String(out[d.field] ?? "").trim();
        const cases = d.cases ?? {};
        const raw = Object.prototype.hasOwnProperty.call(cases, key) ? cases[key] : d.fallback ?? "";
        value = cleanDerivedTemplate(
          String(raw).replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, name: string) => String(out[name] ?? "").trim())
        );
      } else if (d.op === "template" && d.template) {
        value = cleanDerivedTemplate(
          d.template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, key: string) => {
            const raw = String(out[key] ?? "").trim();
            return (d.nepaliDigitKeys ?? []).includes(key) ? toNeDigits(raw) : raw;
          })
        );
      }
      if (value !== "" && String(out[f.key] ?? "") !== value) {
        out[f.key] = value;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}

/** Whether every master-DOCX binding has a printable value in the form
 *  data. Mirrors the server renderer (master-docx.ts):
 *  - founderList / tableRows need a non-empty repeating-table value and
 *    tableRows additionally requires every non-optional cell-template
 *    column per row (the server throws on incomplete rows);
 *  - listBlock accepts a repeating-table value, a plain array OR a
 *    newline-separated string (derived lists such as `decision_list`);
 *  - plain bindings need a non-empty value unless marked optional.
 *  Used by the wizard/editor to decide when the official preview can
 *  render instead of the “fill the required details” placeholder. */
export function masterBindingsReady(masterDocx: MasterDocxConfig | undefined, data: FormData): boolean {
  if (!masterDocx) return false;
  const isRepeating = (v: unknown): v is Record<string, unknown>[] =>
    Array.isArray(v) && v.every((r) => typeof r === "object" && r !== null && !Array.isArray(r));
  const hasText = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";
  for (const b of masterDocx.bindings) {
    const v = data[b.fromField];
    if (b.repeatMode === "listBlock") {
      const entries = isRepeating(v)
        ? v
        : Array.isArray(v)
          ? v.filter((entry) => hasText(entry))
          : typeof v === "string"
            ? v.split(/\n+/).filter((line) => line.trim() !== "")
            : [];
      if (entries.length === 0) return false;
      continue;
    }
    if (b.repeatMode === "tableRows" || b.repeatMode === "founderList") {
      if (!isRepeating(v) || v.length === 0) return false;
      if (b.repeatMode === "tableRows") {
        const requiredCols = new Set<string>();
        for (const ct of b.cellTemplates ?? []) {
          if (ct.optional) continue;
          for (const m of ct.template.matchAll(/\{([a-zA-Z0-9_]+)(?:\|[a-zA-Z]+)?\}/g)) {
            if (m[1] !== "i" && m[1] !== "value") requiredCols.add(m[1]);
          }
        }
        if (!v.every((row) => [...requiredCols].every((c) => String(row?.[c] ?? "").trim() !== ""))) return false;
      }
      continue;
    }
    if (b.optional) continue;
    if (!hasText(v)) return false;
  }
  return true;
}

export function validateFormData(spec: TemplateSpec, dataInput: FormData): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const data = deriveFormData(spec, dataInput);
  for (const field of spec.fields) {
    const visible = isFieldVisible(field, data);
    const value = data[field.key];

    /* objectives — non-empty list of objective paragraphs */
    if (field.type === "objectives") {
      if (field.required && visible) {
        const list = Array.isArray(value) ? value.filter((v) => typeof v === "string" && v.trim() !== "") : [];
        if (list.length === 0) {
          issues.push({
            field: field.key,
            message: `${field.label.ne} — कम्तीमा एक उद्देश्य छान्नुहोस् वा लेख्नुहोस् / select or write at least one objective`,
          });
        }
      }
      continue;
    }

    /* derived divide must be exact */
    if (field.derivedFrom?.op === "divide" && visible) {
      const d = field.derivedFrom;
      const num2 = (v: unknown) => Number(String(v ?? "").replace(/[०-९]/g, (x) => String("०१२३४५६७८९".indexOf(x))).replace(/[^\d.-]/g, ""));
      const a = num2(data[d.field ?? ""]);
      const b = num2(data[d.byField ?? ""]);
      if (Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0 && !Number.isInteger(a / b)) {
        issues.push({
          field: field.key,
          message: `${field.label.en}: ${a} ÷ ${b} पूर्ण संख्या होइन — पूँजी वा अंकित मूल्य मिलाउनुहोस् / not a whole number — adjust the capital or nominal value`,
        });
      }
    }

    if (field.type === "repeating_table") {
      if (field.required && visible && (!Array.isArray(value) || value.length === 0)) {
        issues.push({ field: field.key, message: `${field.label.ne} — कम्तीमा एक पंक्ति आवश्यक / at least one row required` });
        continue;
      }
      if (Array.isArray(value)) {
        value.forEach((row, i) => {
          if (typeof row !== "object" || row === null) return;
          for (const col of field.tableColumns ?? []) {
            const v = (row as Record<string, unknown>)[col.key];
            if (col.required && isEmpty(v)) {
              issues.push({ field: field.key, message: `पंक्ति ${toNe(i + 1)}: ${col.label.ne} खाली छ / row ${i + 1}: ${col.label.en} empty` });
              continue;
            }
            if (!isEmpty(v) && (col.type === "number" || col.type === "currency")) {
              const n = Number(String(v).replace(/[^\d.-]/g, ""));
              if (!Number.isFinite(n)) issues.push({ field: field.key, message: `पंक्ति ${toNe(i + 1)}: संख्या मान्य छैन / row ${i + 1}: not a number` });
            }
          }
        });
      }
      continue;
    }

    if (field.required && visible && isEmpty(value)) {
      issues.push({ field: field.key, message: `${field.label.ne} आवश्यक छ / ${field.label.en} is required` });
      continue;
    }
    if (isEmpty(value) || !visible) continue;

    if (field.type === "number" || field.type === "currency") {
      const n = Number(String(value).replace(/[^\d.-]/g, ""));
      if (!Number.isFinite(n)) issues.push({ field: field.key, message: `${field.label.en}: not a valid number` });
      else if (field.validation?.min !== undefined && n < field.validation.min) issues.push({ field: field.key, message: `${field.label.en}: must be ≥ ${field.validation.min}` });
      else if (field.validation?.max !== undefined && n > field.validation.max) issues.push({ field: field.key, message: `${field.label.en}: must be ≤ ${field.validation.max}` });
      else {
        /* cross-field numeric consistency (mirrors the server engine) —
           e.g. issued capital ≤ authorized capital, an increased
           capital ≥ the existing capital */
        for (const rule of ["lteField", "gteField"] as const) {
          const otherKey = field.validation?.[rule];
          if (!otherKey) continue;
          const otherRaw = data[otherKey];
          if (otherRaw === undefined || otherRaw === null || String(otherRaw).trim() === "") continue;
          const other = Number(String(otherRaw).replace(/[^\d.-]/g, ""));
          if (!Number.isFinite(other)) continue;
          const otherField = spec.fields.find((x) => x.key === otherKey);
          const violates = rule === "lteField" ? n > other : n < other;
          if (violates) {
            issues.push({
              field: field.key,
              message: rule === "lteField"
                ? `${field.label.ne} ${otherField?.label.ne ?? otherKey} भन्दा बढी हुन सक्दैन / ${field.label.en} cannot exceed ${otherField?.label.en ?? otherKey}`
                : `${field.label.ne} ${otherField?.label.ne ?? otherKey} भन्दा कम हुन सक्दैन / ${field.label.en} cannot be less than ${otherField?.label.en ?? otherKey}`,
            });
          }
        }
      }
    }

    if (field.type === "date" && !/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(String(value))) {
      issues.push({ field: field.key, message: `${field.label.en}: invalid date (YYYY-MM-DD)` });
    }

    if ((field.type === "dropdown" || field.type === "radio") && field.options) {
      if (!field.options.some((o) => o.value === String(value))) {
        issues.push({ field: field.key, message: `${field.label.en}: choose a listed option` });
      }
    }

    if (field.validation?.maxLength && typeof value === "string" && value.length > field.validation.maxLength) {
      issues.push({ field: field.key, message: `${field.label.en}: max ${field.validation.maxLength} characters` });
    }

    if (field.validation?.pattern && typeof value === "string" && value.trim() !== "") {
      try {
        if (!new RegExp(field.validation.pattern).test(value)) {
          issues.push({
            field: field.key,
            message: field.validation.patternHint
              ? `${field.validation.patternHint.ne} / ${field.validation.patternHint.en}`
              : `${field.label.en}: invalid format`,
          });
        }
      } catch { /* ignore invalid admin regex */ }
    }
  }
  return issues;
}

function toNe(n: number): string {
  return String(n).replace(/\d/g, (d) => "०१२३४५६७८९"[Number(d)]);
}
