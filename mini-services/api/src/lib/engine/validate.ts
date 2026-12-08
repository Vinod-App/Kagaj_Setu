/* ═══════════════════════════════════════════════════════════════
   Template engine — validation of form data against a TemplateSpec
   Runs on the server (before generation) AND can be mirrored in the
   browser for instant feedback. Conditional fields are only required
   when their `visibleWhen` condition is satisfied.
   ═══════════════════════════════════════════════════════════════ */
import type { FieldDef, FieldIssue, FormData, TemplateSpec } from './types';
import { toEnglishDigits } from './nepali';
import { deriveFormData } from './master-docx';

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

export function isFieldVisible(field: FieldDef, data: FormData): boolean {
  const cond = field.visibleWhen;
  if (!cond) return true;
  const actual = String(data[cond.field] ?? '');
  if (cond.equals !== undefined) return actual === cond.equals;
  if (cond.notEquals !== undefined) return actual !== cond.notEquals;
  return true;
}

function validateRow(row: Record<string, unknown>, columns: NonNullable<FieldDef['tableColumns']>, rowIndex: number, out: FieldIssue[]): void {
  for (const col of columns) {
    const v = row[col.key];
    if (col.required && isEmpty(v)) {
      out.push({ field: col.key, message: `पंक्ति ${rowIndex + 1}: कोटि खाली छ / Row ${rowIndex + 1}: column is empty` });
      continue;
    }
    if (!isEmpty(v) && (col.type === 'number' || col.type === 'currency')) {
      const n = Number(toEnglishDigits(String(v)).replace(/[^\d.-]/g, ''));
      if (!Number.isFinite(n)) out.push({ field: col.key, message: `पंक्ति ${rowIndex + 1}: संख्या मान्य छैन / Row ${rowIndex + 1}: not a number` });
    }
  }
}

/** Validate form data → list of issues (empty = valid).
 *  Derived fields (derivedFrom) are computed first so required
 *  checks see the auto-filled values; a non-integer divide is
 *  reported explicitly. */
export function validateFormData(spec: TemplateSpec, dataInput: FormData): FieldIssue[] {
  const data = deriveFormData(spec, dataInput);
  const issues: FieldIssue[] = [];
  for (const field of spec.fields) {
    const visible = isFieldVisible(field, data);
    const value = data[field.key];

    /* objectives: a non-empty list of objective paragraphs */
    if (field.type === 'objectives') {
      if (field.required && visible) {
        const list = Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim() !== '') : [];
        if (list.length === 0) {
          issues.push({
            field: field.key,
            message: `${field.label.ne} आवश्यक छ — कम्तीमा एक उद्देश्य छान्नुहोस् वा लेख्नुहोस् / ${field.label.en}: select or write at least one objective`
          });
        }
      }
      continue;
    }

    /* derived divide: must produce an exact integer */
    if (field.derivedFrom?.op === 'divide' && visible) {
      const d = field.derivedFrom;
      const a = Number(toEnglishDigits(String(data[d.field ?? ''] ?? '')).replace(/[^\d.-]/g, ''));
      const b = Number(toEnglishDigits(String(data[d.byField ?? ''] ?? '')).replace(/[^\d.-]/g, ''));
      if (Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0 && !Number.isInteger(a / b)) {
        issues.push({
          field: field.key,
          message: `${field.label.en}: ${a} ÷ ${b} is not a whole number — adjust the capital or the nominal share value`
        });
      }
    }

    if (field.type === 'repeating_table') {
      if (field.required && visible) {
        if (!Array.isArray(value) || value.length === 0) {
          issues.push({ field: field.key, message: 'कम्तीमा एक पंक्ति आवश्यक / At least one row is required' });
          continue;
        }
      }
      if (Array.isArray(value)) {
        value.forEach((row, i) => {
          if (typeof row === 'object' && row !== null) {
            validateRow(row as Record<string, unknown>, field.tableColumns ?? [], i, issues);
          }
        });
      }
      continue;
    }

    if (field.required && visible && isEmpty(value)) {
      issues.push({
        field: field.key,
        message: `${field.label.ne} आवश्यक छ / ${field.label.en} is required`
      });
      continue;
    }

    if (isEmpty(value) || !visible) continue;

    if (field.type === 'number' || field.type === 'currency') {
      const n = Number(toEnglishDigits(String(value)).replace(/[^\d.-]/g, ''));
      if (!Number.isFinite(n)) {
        issues.push({ field: field.key, message: `${field.label.en}: not a valid number` });
        continue;
      }
      if (field.validation?.min !== undefined && n < field.validation.min) {
        issues.push({ field: field.key, message: `${field.label.en}: must be ≥ ${field.validation.min}` });
      }
      if (field.validation?.max !== undefined && n > field.validation.max) {
        issues.push({ field: field.key, message: `${field.label.en}: must be ≤ ${field.validation.max}` });
      }
      /* cross-field numeric consistency — e.g. issued capital cannot
       * exceed the authorized capital, an increased capital cannot be
       * lower than the existing one. The other field's label names the
       * limit in the message so the visitor knows exactly what to fix. */
      for (const rule of ['lteField', 'gteField'] as const) {
        const otherKey = field.validation?.[rule];
        if (!otherKey) continue;
        const otherField = spec.fields.find((x) => x.key === otherKey);
        const otherRaw = data[otherKey];
        if (otherRaw === undefined || otherRaw === null || String(otherRaw).trim() === '') continue;
        const other = Number(toEnglishDigits(String(otherRaw)).replace(/[^\d.-]/g, ''));
        if (!Number.isFinite(other)) continue;
        const violates = rule === 'lteField' ? n > other : n < other;
        if (violates) {
          issues.push({
            field: field.key,
            message: rule === 'lteField'
              ? `${field.label.ne} ${otherField?.label.ne ?? otherKey} (${otherField?.label.en ?? otherKey}) भन्दा बढी हुन सक्दैन / ${field.label.en} cannot exceed ${otherField?.label.en ?? otherKey}`
              : `${field.label.ne} ${otherField?.label.ne ?? otherKey} (${otherField?.label.en ?? otherKey}) भन्दा कम हुन सक्दैन / ${field.label.en} cannot be less than ${otherField?.label.en ?? otherKey}`
          });
        }
      }
    }

    if (field.type === 'date') {
      const s = String(value);
      const mode = field.dateMode ?? 'bs';
      const ok = mode === 'bs'
        ? /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(toEnglishDigits(s))
        : /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s);
      if (!ok) issues.push({ field: field.key, message: `${field.label.en}: invalid date (YYYY-MM-DD)` });
    }

    if ((field.type === 'dropdown' || field.type === 'radio') && field.options) {
      const allowed = field.options.map((o) => o.value);
      if (!allowed.includes(String(value))) {
        issues.push({ field: field.key, message: `${field.label.en}: choose one of the listed options` });
      }
    }

    if (field.validation?.maxLength && typeof value === 'string' && value.length > field.validation.maxLength) {
      issues.push({ field: field.key, message: `${field.label.en}: max ${field.validation.maxLength} characters` });
    }

    if (field.validation?.pattern && typeof value === 'string' && value.trim() !== '') {
      try {
        if (!new RegExp(field.validation.pattern).test(value)) {
          issues.push({
            field: field.key,
            message: field.validation.patternHint
              ? `${field.validation.patternHint.ne} / ${field.validation.patternHint.en}`
              : `${field.label.en}: invalid format`
          });
        }
      } catch { /* invalid admin regex — ignore */ }
    }
  }
  return issues;
}
