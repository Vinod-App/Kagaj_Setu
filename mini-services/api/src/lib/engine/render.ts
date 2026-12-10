/* ═══════════════════════════════════════════════════════════════
   Template engine — resolver

   (TemplateSpec + FormData + RenderContext) → RenderedDocument.
   The resolver applies:
     • language selection (ne | en | both)
     • {{token}} interpolation — fields, company profile, dates,
       document number, amounts-in-words
     • conditional visibility
     • print formatting (Nepali digits, currency, dates BS/AD)
   The resulting block list feeds HTML (PDF/preview) and DOCX.
   ═══════════════════════════════════════════════════════════════ */
import type {
  Bi, Block, FieldDef, FormData, RenderContext, RenderedDocument,
  ResolvedBlock, TemplateSpec
} from './types';
import { isRepeatingValue } from './types';
import {
  adToBs, amountToNepaliWords, bsToAd, formatAdFull, formatBsFull,
  formatBsNumeric, formatIndianNumber, parseAd, parseBs, toEnglishDigits,
  toNepaliDigits, type AdDate, type BsDate
} from './nepali';

/* ── Language-aware text pick ───────────────────────────────── */
type Lang = 'ne' | 'en';

function pick(text: Bi | undefined, lang: Lang): string {
  if (!text) return '';
  return lang === 'ne' ? text.ne : text.en;
}

function bothPick(text: Bi | undefined, lang: Lang): string {
  if (!text) return '';
  if (lang === 'ne') return text.ne;
  return text.ne && text.en ? `${text.en} (${text.ne})` : text.en;
}

/* ── Print formatting ───────────────────────────────────────── */
export function formatValue(value: unknown, format: FieldDef['printFormat'] | undefined, lang: Lang): string {
  if (value === undefined || value === null || value === '') return '';
  /* composite values (address) are printed as a joined line */
  if (typeof value === 'object' && !Array.isArray(value)) {
    const parts = Object.values(value as Record<string, unknown>)
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => String(v).trim());
    return parts.join(', ');
  }
  const s = String(value);
  switch (format) {
    case 'number':
      return formatIndianNumber(s, lang === 'ne');
    case 'nepaliNumber':
      return toNepaliDigits(s);
    case 'currency':
      return `रु. ${formatIndianNumber(s, lang === 'ne')}`;
    case 'currencyWords':
      return amountToNepaliWords(Number(toEnglishDigits(s).replace(/[^\d.-]/g, '')) || 0);
    case 'dateBS': {
      try { return formatBsNumeric(parseBs(s)); } catch { return s; }
    }
    case 'dateBSFull': {
      try { return formatBsFull(parseBs(s)); } catch { return s; }
    }
    case 'dateAD': {
      try { return formatAdFull(parseAd(s)); } catch { return s; }
    }
    case 'bool':
      return value === true || s === 'true'
        ? (lang === 'ne' ? 'छ' : 'Yes')
        : (lang === 'ne' ? 'छैन' : 'No');
    default:
      return s;
  }
}

/* ── {{token}} interpolation ────────────────────────────────── */
export function interpolate(text: string, data: FormData, ctx: RenderContext, lang: Lang): string {
  if (!text.includes('{{')) return text;
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, token: string) => {
    const [head, ...rest] = token.split('.');
    if (rest.length === 0) {
      const field = data[token];
      if (field === undefined || field === null) return '';
      if (typeof field === 'boolean') return field ? 'छ' : 'छैन';
      /* composite values (address) print as a joined line */
      if (typeof field === 'object' && !Array.isArray(field)) {
        return Object.values(field as Record<string, unknown>)
          .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
          .map((v) => String(v).trim())
          .join(', ');
      }
      if (Array.isArray(field)) return '';
      return String(field);
    }
    switch (head) {
      case 'company': {
        const co = ctx.company;
        if (!co) return '';
        const k = rest.join('.');
        const map: Record<string, string> = {
          name: co.name,
          nameNe: co.nameNe ?? co.name,
          registrationNo: co.registrationNo ?? '',
          panVat: co.panVatNo ?? '',
          type: co.companyType ?? '',
          address: co.address,
          addressNe: co.addressNe || co.address,
          capital: co.capital
        };
        return map[k] ?? '';
      }
      case 'user': {
        const k = rest.join('.');
        const map: Record<string, string> = {
          name: ctx.user.name,
          phone: ctx.user.phone ?? '',
          email: ctx.user.email ?? ''
        };
        return map[k] ?? '';
      }
      case 'doc': {
        if (rest[0] === 'number') return ctx.docNumber ?? '';
        return '';
      }
      case 'date': {
        const bs: BsDate = ctx.bsDate;
        const ad: AdDate = bsToAd(bs);
        const k = rest.join('.');
        const map: Record<string, string> = {
          bs: formatBsNumeric(bs),
          bsFull: formatBsFull(bs),
          bsYear: toNepaliDigits(bs.year),
          bsYearEn: String(bs.year),
          bsMonth: toNepaliDigits(bs.month),
          bsDay: toNepaliDigits(bs.day),
          ad: formatAdFull(ad),
          adIso: `${ad.year}-${String(ad.month).padStart(2, '0')}-${String(ad.day).padStart(2, '0')}`,
          adYear: String(ad.year)
        };
        return map[k] ?? '';
      }
      case 'office': {
        const k = rest.join('.');
        return k === 'ne' ? ctx.officeNameNe : ctx.officeName;
      }
      case 'amountWords': {
        const src = data[rest[0] ?? ''];
        const n = Number(toEnglishDigits(String(src ?? '')).replace(/[^\d.-]/g, '')) || 0;
        return amountToNepaliWords(n);
      }
      default:
        return '';
    }
  });
}

/* ── Field lookup with print formatting ─────────────────────── */
function fieldValue(
  data: FormData,
  key: string,
  spec: TemplateSpec,
  ctx: RenderContext,
  lang: Lang,
  printFormat?: FieldDef['printFormat']
): string {
  const field = spec.fields.find((f) => f.key === key);
  const raw = data[key];
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'object' && !Array.isArray(raw)) return '';
  const format = printFormat ?? field?.printFormat;
  return interpolate(formatValue(raw, format, lang), data, ctx, lang);
}

/* ── Main resolver ──────────────────────────────────────────── */
export function resolveDocument(
  spec: TemplateSpec,
  data: FormData,
  ctx: RenderContext,
  langOverride?: Lang
): RenderedDocument {
  const lang: Lang = langOverride ?? (spec.language === 'en' ? 'en' : 'ne');
  const both = spec.language === 'both';

  const pickText = (t: Bi | undefined): string => {
    const base = both ? bothPick(t, lang) : pick(t, lang);
    return interpolate(base, data, ctx, lang);
  };

  const resolveBlocks: ResolvedBlock[] = [];
  for (const block of spec.blocks as Block[]) {
    switch (block.type) {
      case 'title': {
        const text = block.fromField
          ? formatValue(data[block.fromField], spec.fields.find((f) => f.key === block.fromField)?.printFormat, lang) || pickText(block.text)
          : pickText(block.text);
        resolveBlocks.push({ type: 'title', text, align: block.align, underline: block.underline ?? true, style: block.style });
        break;
      }
      case 'subtitle':
        resolveBlocks.push({ type: 'subtitle', text: pickText(block.text), align: block.align, style: block.style });
        break;
      case 'spacer':
        resolveBlocks.push({ type: 'spacer', size: block.size });
        break;
      case 'divider':
        resolveBlocks.push({ type: 'divider' });
        break;
      case 'pageBreak':
        resolveBlocks.push({ type: 'pageBreak' });
        break;
      case 'meta':
        resolveBlocks.push({
          type: 'meta',
          columns: block.columns,
          rows: block.rows.map((r) => ({
            label: r.label ? pickText(r.label) : undefined,
            text: r.fromField
              ? interpolate(fieldValue(data, r.fromField, spec, ctx, lang), data, ctx, lang)
              : pickText(r.text),
            mono: r.mono,
            align: r.align
          }))
        });
        break;
      case 'subject':
        resolveBlocks.push({
          type: 'subject',
          text: block.fromField
            ? interpolate(fieldValue(data, block.fromField, spec, ctx, lang), data, ctx, lang)
            : pickText(block.text),
          style: block.style
        });
        break;
      case 'salutation':
        resolveBlocks.push({ type: 'salutation', text: pickText(block.text), style: block.style });
        break;
      case 'paragraph': {
        const html = block.fromField
          ? escapeHtml(fieldValue(data, block.fromField, spec, ctx, lang)).replace(/\n/g, '<br/>')
          : pickText(block.text);
        resolveBlocks.push({
          type: 'paragraph',
          html,
          align: block.align,
          indent: block.indent ?? false,
          bold: block.bold ?? false,
          style: block.style
        });
        break;
      }
      case 'numbered':
        resolveBlocks.push({
          type: 'numbered',
          start: block.start,
          style: block.style,
          items: block.items.map((it) =>
            it.fromField
              ? interpolate(fieldValue(data, it.fromField, spec, ctx, lang), data, ctx, lang)
              : pickText(it.text)
          ).filter((s) => s.trim() !== '')
        });
        break;
      case 'fieldTable':
        resolveBlocks.push({
          type: 'fieldTable',
          columns: block.columns,
          rows: block.rows
            .map((r) => ({
              label: pickText(r.label),
              text: interpolate(fieldValue(data, r.fromField, spec, ctx, lang, r.printFormat), data, ctx, lang),
              span: r.span ?? 1
            }))
            .filter((r) => r.text !== '')
        });
        break;
      case 'repeatTable': {
        const raw = data[block.fromField];
        const rows: Record<string, string>[] = [];
        if (isRepeatingValue(raw)) {
          for (const row of raw) {
            const rec: Record<string, string> = {};
            for (const col of block.columns) {
              const v = row[col.key];
              rec[col.key] = interpolate(formatValue(v, col.printFormat, lang), data, ctx, lang);
            }
            rows.push(rec);
          }
        }
        /* totalRow cells align 1:1 with the table columns; cell[0] = label */
        let totalRow: { label: string; cells: string[] } | null = null;
        if (block.totalRow) {
          const tr = block.totalRow;
          totalRow = {
            label: pickText(tr.label),
            cells: block.columns.map((col, i) => {
              if (i === 0) return pickText(tr.label);
              const tc = tr.columns.find((c) => c.key === col.key);
              if (!tc) return '';
              if (tc.text !== undefined) return pickText(tc.text);
              return interpolate(formatValue(rawTotalValue(raw, tc.key), tc.printFormat, lang), data, ctx, lang);
            })
          };
        }
        resolveBlocks.push({
          type: 'repeatTable',
          columns: block.columns.map((c) => ({ key: c.key, label: pickText(c.label) })),
          rows,
          totalRow
        });
        break;
      }
      case 'declaration':
        resolveBlocks.push({
          type: 'declaration',
          text: pickText(block.text),
          signatureLabel: pickText(block.signatureLabel) || (lang === 'ne' ? 'हस्ताक्षर' : 'Signature'),
          style: block.style
        });
        break;
      case 'signatures':
        resolveBlocks.push({
          type: 'signatures',
          layout: block.layout,
          slots: block.slots.map((s) => ({
            label: s.label ? pickText(s.label) : undefined,
            name: s.nameField ? interpolate(fieldValue(data, s.nameField, spec, ctx, lang), data, ctx, lang) : '',
            role: s.roleField ? interpolate(fieldValue(data, s.roleField, spec, ctx, lang), data, ctx, lang) : '',
            showDate: s.dateBelow ?? false
          }))
        });
        break;
      case 'witnesses':
        resolveBlocks.push({
          type: 'witnesses',
          title: pickText(block.title) || (lang === 'ne' ? 'साक्षी' : 'Witnesses'),
          slots: block.slots.map((s) => {
            const given = s.nameField ? interpolate(fieldValue(data, s.nameField, spec, ctx, lang), data, ctx, lang) : '';
            const surname = s.surnameField ? interpolate(fieldValue(data, s.surnameField, spec, ctx, lang), data, ctx, lang) : '';
            return {
              name: [given, surname].map((v) => v.trim()).filter(Boolean).join(' '),
              address: s.addressField ? interpolate(fieldValue(data, s.addressField, spec, ctx, lang), data, ctx, lang) : ''
            };
          })
        });
        break;
      case 'annexList':
        resolveBlocks.push({
          type: 'annexList',
          title: pickText(block.title) || (lang === 'ne' ? 'संलग्न कागजात' : 'Annexes'),
          items: (block.items ?? []).map((it) =>
            it.fromField
              ? interpolate(fieldValue(data, it.fromField, spec, ctx, lang), data, ctx, lang)
              : pickText(it.text)
          ).filter((s) => s.trim() !== '')
        });
        break;
    }
  }

  const bs = ctx.bsDate;
  return {
    title: ctx.templateTitle.en,
    titleNe: ctx.templateTitle.ne,
    docNumber: ctx.docNumber,
    header: {
      style: spec.header.style,
      officeLines: spec.header.officeLines.map((l) => pickText(l)),
      showReferenceNo: spec.header.showReferenceNo,
      showDate: spec.header.showDate,
      referenceNo: ctx.docNumber,
      dateBsText: formatBsFull(bs),
      dateBsNumeric: formatBsNumeric(bs),
      logoText: spec.header.logoText ?? null
    },
    footer: {
      showPageNumbers: spec.footer.showPageNumbers,
      pageNumbersInNepali: spec.footer.pageNumbersInNepali,
      disclaimer: spec.disclaimer ? pickText(spec.disclaimer) : null,
      footerNote: spec.footer.footerNote ? pickText(spec.footer.footerNote) : null
    },
    page: spec.page,
    blocks: resolveBlocks
  };
}

function rawTotalValue(raw: unknown, key: string): unknown {
  if (!isRepeatingValue(raw)) return '';
  if (key === '__count') return raw.length;
  let sum = 0;
  let any = false;
  for (const row of raw) {
    const n = Number(toEnglishDigits(String(row[key] ?? '')).replace(/[^\d.-]/g, ''));
    if (Number.isFinite(n) && n !== 0) {
      sum += n;
      any = true;
    }
  }
  return any ? sum : '';
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ── Company profile assembly ───────────────────────────────── */
export { adToBs, bsToAd };
