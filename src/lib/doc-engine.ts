/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — client-side document engine (Phase 4)

   Mirrors the backend engine (mini-services/api/src/lib/engine) so
   the Wizard's live A4 preview and the editor render EXACTLY what
   the server will emit as PDF/DOCX. Pure TypeScript, no runtime
   dependencies — the same TemplateSpec drives the dynamic form.
   ═══════════════════════════════════════════════════════════════ */

/* Nepali calendar & text utilities */
export {
  BS_CALENDAR, BS_MONTHS_NE, BS_MONTHS_EN, AD_MONTHS_EN,
  BS_YEAR_MIN, BS_YEAR_MAX,
  toNepaliDigits, toEnglishDigits, formatIndianNumber, formatNpr,
  bsToAd, adToBs, todayBs, bsFiscalYear,
  formatBsFull, formatBsNumeric, formatAdFull, formatAdIso,
  parseBs, parseAd,
  numberToNepaliWords, amountToNepaliWords,
  type BsDate, type AdDate,
} from "./engine/nepali";

/* Types + validation + field visibility */
export {
  FIELD_TYPES, isFieldVisible, validateFormData, isRepeatingValue, deriveFormData,
  masterBindingsReady,
  type Bi, type FieldType, type FieldOption, type FieldDef, type PrintFormat,
  type Block, type BlockStyle, type PageSettings, type HeaderSettings,
  type FooterSettings, type NumberingSettings, type PricingSettings,
  type TemplateSection, type TemplateSpec, type TemplateVersionStatus,
  type RenderCompany, type RenderContext, type ResolvedBlock,
  type RenderedDocument, type FormData, type FieldIssue,
} from "./engine/engine-types";

/* Resolver */
export { resolveDocument, formatValue, interpolate, escapeHtml } from "./engine/engine-resolve";
