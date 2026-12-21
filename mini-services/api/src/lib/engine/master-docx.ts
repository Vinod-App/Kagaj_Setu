/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Official master-DOCX template engine.

   Generates documents FROM THE ORIGINAL WORD FILE: the master
   .docx (stored immutably in R2) is unzipped in memory, ONLY the
   bound variable values are replaced inside word/document.xml,
   and the file is re-zipped. Every other byte — styles.xml,
   fontTable.xml, settings.xml, embedded fonts, theme, section
   properties (page size + margins), paragraph alignment, indents,
   tabs, run-level bold/italic/underline, fonts, signature spacing —
   is preserved untouched.

   Replacement is RUN-AWARE: target text is located across the
   concatenated <w:t> run texts of a paragraph, so a value split
   over multiple XML runs (Word does this routinely) is replaced
   without losing formatting. The replacement text is written into
   the FIRST affected run (keeping its rPr) and removed from the
   following affected runs.

   Binding modes:
     • none         — single-value replacement, `occurrences`
                      'first' (default) or 'all' (every paragraph
                      containing the find text).
     • founderList  — repeat the containing paragraph once per
                      founder row (क) ख) ग) … prefixes).
     • listBlock    — replace a whole BLOCK of consecutive sample
                      paragraphs (e.g. the sample objectives of
                      Clause 4, the first directors of Article 28)
                      with one paragraph per list entry, cloning
                      the first block paragraph's formatting.
     • tableRows    — rebuild the data rows of every table whose
                      header matches (the two founder/shareholder
                      six-column tables), cloning the sample row's
                      formatting per shareholder and filling cells
                      via explicit cell templates.

   Value templates: `template: 'रू.{value}/– (रू. {value|words})'`
   with {value|raw|words|group|digits|bsYear|bsMonthName|bsDay|roj}.

   The original master bytes are NEVER modified — every generation
   works on its own in-memory copy.
   ═══════════════════════════════════════════════════════════════ */
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import type { FormData, MasterBinding, MasterDocxConfig, TemplateSpec, FieldDef } from './types';
import { isRepeatingValue } from './types';
import { AppError } from '../errors';
import {
  toNepaliDigits, toEnglishDigits, formatIndianNumber,
  numberToNepaliWords, parseBs, bsRojName, BS_MONTHS_NE
} from './nepali';

/* ── XML helpers ────────────────────────────────────────────── */

const DECODE_MAP: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'",
  '&#39;': "'", '&#34;': '"', '&#38;': '&', '&#60;': '<', '&#62;': '>'
};

/** Unescape XML entities; returns the logical text plus a map of
 *  logical char index → raw offset where that char starts
 *  (an entity spans several raw chars but produces one logical
 *  char, mapped to the entity's first raw offset). */
function unescapeWithMap(raw: string): { text: string; map: number[] } {
  let text = '';
  const map: number[] = [];
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === '&') {
      let consumed = 0;
      let ch = '';
      const rest = raw.slice(i, i + 10);
      const named = Object.entries(DECODE_MAP).find(([ent]) => rest.startsWith(ent));
      if (named) {
        ch = named[1];
        consumed = named[0].length;
      } else {
        const m = /^&#x?[0-9a-fA-F]+;/.exec(rest);
        if (m) {
          const ent = m[0];
          const code = ent[2] === 'x' || ent[2] === 'X' ? parseInt(ent.slice(3, -1), 16) : parseInt(ent.slice(2, -1), 10);
          ch = Number.isFinite(code) ? String.fromCodePoint(code) : ent;
          consumed = ent.length;
        }
      }
      if (consumed > 0) {
        text += ch;
        map.push(i);
        i += consumed;
      } else {
        text += '&';
        map.push(i);
        i += 1;
      }
    } else {
      text += raw[i];
      map.push(i);
      i += 1;
    }
  }
  return { text, map };
}

export function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Strip control characters that are illegal in XML 1.0. */
export function sanitizeXmlText(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

/* ── w:t node model ─────────────────────────────────────────── */

interface TNode {
  /** absolute offsets of the INNER text in document.xml */
  innerStart: number;
  innerEnd: number;
  /** tag inner raw text */
  raw: string;
  /** decoded logical text + logical→raw offset map */
  text: string;
  map: number[];
  /** full tag start (for attribute rewriting) */
  tagStart: number;
  tagEnd: number;
}

const WT_RE = /<w:t((?:\s[^>]*)?)>([\s\S]*?)<\/w:t>/g;

/** Collect every <w:t> node with absolute positions. */
function collectTNodes(xml: string): TNode[] {
  const nodes: TNode[] = [];
  WT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WT_RE.exec(xml)) !== null) {
    const raw = m[2];
    const { text, map } = unescapeWithMap(raw);
    nodes.push({
      tagStart: m.index,
      tagEnd: m.index + m[0].length,
      innerStart: m.index + m[0].indexOf('>') + 1,
      innerEnd: m.index + m[0].length - '</w:t>'.length,
      raw,
      text,
      map
    });
  }
  return nodes;
}

/* ── paragraph model ────────────────────────────────────────── */

export interface Para {
  start: number;
  end: number;
  nodes: TNode[];
  text: string;
}

const WP_RE = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;

/** Paragraphs with their concatenated run text. */
function collectParagraphs(xml: string, nodes: TNode[]): Para[] {
  const paras: Para[] = [];
  WP_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WP_RE.exec(xml)) !== null) {
    const start = m.index;
    const end = m.index + m[0].length;
    const inside = nodes.filter((n) => n.tagStart >= start && n.tagEnd <= end);
    paras.push({ start, end, nodes: inside, text: inside.map((n) => n.text).join('') });
  }
  return paras;
}

/* ── table model ────────────────────────────────────────────── */

interface TableRow {
  start: number;
  end: number;
  text: string;
}
interface TableModel {
  start: number;
  end: number;
  rows: TableRow[];
  text: string;
}

const TBL_RE = /<w:tbl>[\s\S]*?<\/w:tbl>/g;
const TR_RE = /<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g;

/** Top-level tables (not nested — the master template has none). */
function collectTables(xml: string): TableModel[] {
  const tables: TableModel[] = [];
  TBL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TBL_RE.exec(xml)) !== null) {
    const start = m.index;
    const end = m.index + m[0].length;
    const rows: TableRow[] = [];
    TR_RE.lastIndex = 0;
    let r: RegExpExecArray | null;
    while ((r = TR_RE.exec(m[0])) !== null) {
      const rowXml = r[0];
      const nodes = collectTNodes(rowXml);
      rows.push({
        start: start + r.index,
        end: start + r.index + rowXml.length,
        text: nodes.map((n) => n.text).join('')
      });
    }
    tables.push({ start, end, rows, text: xml.slice(start, end) });
  }
  return tables;
}

/* ── replacement ────────────────────────────────────────────── */

/**
 * Replace `find` (logical text, possibly spanning several w:t
 * nodes) with `replacementRaw` (already XML-escaped) inside the
 * paragraph at the FIRST occurrence. Returns the rewritten
 * paragraph/document string. Throws when the text is not present.
 */
function replaceInParagraph(
  xml: string,
  para: Para,
  find: string,
  replacementRaw: string
): string {
  const at = para.text.indexOf(find);
  if (at < 0) {
    throw new AppError('TEMPLATE_ERROR', `Master template paragraph does not contain the expected text "${find.slice(0, 40)}"`);
  }
  return replaceRangeInParagraph(xml, para, at, at + find.length, replacementRaw);
}

/** Inverse of xmlEscape for the five basic entities. */
function decodeEscaped(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos);/g, (_m, e: string) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e] ?? e);
}

/** Replace EVERY occurrence of `find` inside one paragraph. */
function replaceAllInParagraph(
  xml: string,
  para: Para,
  find: string,
  replacementRaw: string
): { xml: string; count: number } {
  let out = xml;
  let count = 0;
  /* rebuild paragraph text from the CURRENT xml each iteration —
     simpler and safe: paragraphs in a doc are short. The search
     resumes AFTER the just-inserted replacement so a value that
     equals or CONTAINS the find text (e.g. a reason quoting the
     sample wording, or a designation matching the original) can
     never re-match its own insertion forever. */
  const logical = decodeEscaped(replacementRaw);
  let searchFrom = 0;
  /* the paragraph's END offset shifts by the length delta of every
     replacement made inside it — a stale end would truncate the
     re-sliced paragraph and silently skip a SECOND occurrence of
     the find text in the same paragraph (e.g. a company name
     printed twice in one clause). */
  let start = para.start;
  let end = para.end;
  for (;;) {
    const nodes = collectTNodes(out.slice(start, end));
    const text = nodes.map((n) => n.text).join('');
    const at = text.indexOf(find, searchFrom);
    if (at < 0) break;
    const rel: Para = { start, end, nodes: shiftNodes(nodes, start), text };
    const before = out.length;
    out = replaceRangeInParagraph(out, rel, at, at + find.length, replacementRaw);
    end += out.length - before;
    searchFrom = at + logical.length;
    count++;
    if (count > 50) throw new AppError('TEMPLATE_ERROR', `Runaway replacement loop for "${find.slice(0, 40)}"`);
  }
  return { xml: out, count };
}

/** Re-key node offsets from paragraph-relative to absolute. */
function shiftNodes(nodes: TNode[], offset: number): TNode[] {
  return nodes.map((n) => ({ ...n, tagStart: n.tagStart + offset, tagEnd: n.tagEnd + offset }));
}

/** Rewrite [from, to) of a paragraph's logical text with
 *  replacementRaw, writing into the first affected run. */
function replaceRangeInParagraph(
  xml: string,
  para: Para,
  from: number,
  to: number,
  replacementRaw: string
): string {
  /* nodes whose logical ranges intersect [from, to) */
  let cursor = 0;
  const affected: { node: TNode; localStart: number; localEnd: number; first: boolean }[] = [];
  for (const node of para.nodes) {
    const nStart = cursor;
    const nEnd = cursor + node.text.length;
    if (nEnd > from && nStart < to) {
      affected.push({
        node,
        localStart: Math.max(0, from - nStart),
        localEnd: Math.min(node.text.length, to - nStart),
        first: false
      });
    }
    cursor = nEnd;
  }
  if (affected.length === 0) {
    throw new AppError('TEMPLATE_ERROR', `Master template binding text at logical offset ${from} not found in any run`);
  }
  affected[0].first = true;

  /* Rewrite from the LAST affected node backwards so absolute
     offsets stay valid while editing the string. */
  let out = xml;
  for (let i = affected.length - 1; i >= 0; i--) {
    const { node, localStart, localEnd, first } = affected[i];
    /* raw offsets via the logical→raw map */
    const rawFrom = node.map.length > 0 ? node.map[Math.min(localStart, node.map.length - 1)] : 0;
    const rawTo = localEnd >= node.text.length
      ? node.raw.length
      : node.map.length > 0 ? node.map[Math.min(localEnd, node.map.length - 1)] : 0;
    const keepBefore = node.raw.slice(0, rawFrom);
    const keepAfter = node.raw.slice(rawTo);
    const inner = first ? keepBefore + replacementRaw + keepAfter : keepBefore + keepAfter;
    const attrSpace = /\s/.test(inner) ? ' xml:space="preserve"' : '';
    const openTag = `<w:t${attrSpace}>`;
    out = out.slice(0, node.tagStart) + openTag + inner + '</w:t>' + out.slice(node.tagEnd);
  }
  return out;
}

/* ── value transforms ───────────────────────────────────────── */

const NE_DIGITS = '०१२३४५६७८९';
const toNe = (s: string): string => s.replace(/\d/g, (d) => NE_DIGITS[+d]);
const toEn = (s: string): string => s.replace(/[०-९]/g, (d) => String(NE_DIGITS.indexOf(d)));

/** "2083-08-02" | "२०८३-०८-०२" → "२०८३।०८।०२" (BS danda format). */
function bsDateDanda(value: string): string {
  const en = toEn(String(value)).trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(en);
  if (!m) return toNe(String(value));
  return toNe(`${m[1]}.${String(Number(m[2])).padStart(2, '0')}.${String(Number(m[3])).padStart(2, '0')}`).replace(/\./g, '।');
}

/** "2083-08-02" | "२०८३-०८-०२" → "२०८३/०८/०२" (BS slash format,
 *  matching the "२०८३/....../......" placeholder style of the
 *  registered-address-change master). */
function bsDateSlash(value: string): string {
  const en = toEn(String(value)).trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(en);
  if (!m) return toNe(String(value));
  return toNe(`${m[1]}/${String(Number(m[2])).padStart(2, '0')}/${String(Number(m[3])).padStart(2, '0')}`);
}

/** The original document already carries the fixed word "अधिवक्ता"
 *  before the bound name — strip it from the user value so it is
 *  never duplicated ("अधिवक्ता राम…" stays "अधिवक्ता राम…"). */
function stripAdvocatePrefix(value: string): string {
  return value.replace(/^\s*अधिवक्ता\s+/i, '').replace(/^\s*एड्भोकेट\s+/i, '').trim();
}

/** The original paragraph already contains the fixed words
 *  " प्रा.लि नामको प्राइभेट कम्पनी" right after the bound company
 *  name — strip a trailing company-type suffix from the value so
 *  it is never printed twice ("एभरेष्ट टेक्नोलोजी प्रा.लि." →
 *  "एभरेष्ट टेक्नोलोजी"). */
function stripPratiliSuffix(value: string): string {
  return value
    .replace(/[\s।.]+$/, '')
    .replace(/\s*(प्रा\.?\s?लि\.?|प्रा\.?लि\.?|प्राइभेट\s+लिमिटेड|प्रा\.?\s?ली\.?)$/i, '')
    .replace(/[\s।.]+$/, '')
    .trim();
}

function applyTransform(binding: MasterBinding, value: string): string {
  const v = sanitizeXmlText(String(value ?? '')).trim();
  switch (binding.valueTransform) {
    case 'bsDateDanda': return bsDateDanda(v);
    case 'bsDateSlash': return bsDateSlash(v);
    case 'stripAdvocatePrefix': return stripAdvocatePrefix(v);
    case 'stripPratiliSuffix': return stripPratiliSuffix(v);
    case 'nepaliGroup': return formatIndianNumber(toEn(v).replace(/[^\d.-]/g, ''), true);
    case 'nepaliDigits': return toNe(v);
    case 'nepaliWords': return numberToNepaliWords(Number(toEn(v).replace(/[^\d.-]/g, '')));
    case 'neCountParens': {
      const n = Number(toEn(v).replace(/[^\d.-]/g, ''));
      return `${numberToNepaliWords(n)} (${toNe(String(n))})`;
    }
    case 'fyEndBsLabel': {
      /* "२०८२/०८३" (or 2082/83, 2082-2083) → "२०८३ आषाढ मसान्त" — the
       * balance-sheet date at the END of the audit fiscal year. The AGM
       * master's decision २ names the वासलात date; this keeps it in
       * sync with the visitor's audit FY without touching the master.
       * The end year is definitionally start + 1; the suffix (2, 3 or
       * 4 digits) must agree. Unparseable values pass through
       * unchanged (no silent edits). */
      const m = /(\d{4})\s*[/\-–]\s*(\d{2,4})/.exec(toEn(v));
      if (!m) return v;
      const startYear = Number(m[1]);
      const suffix = m[2];
      if (!Number.isFinite(startYear) || startYear < 1990 || startYear > 2199) return v;
      const endYear = startYear + 1;
      /* the suffix must denote the end year — 2 digits (83), 3 digits
       * (०८३, the official letter style) or 4 digits (2083) */
      const suffixOk = String(endYear).endsWith(suffix);
      if (!suffixOk) return v;
      return `${toNe(String(endYear))} आषाढ मसान्त`;
    }
    default: return v;
  }
}

/** Render a binding/row template: substitutes {value} (transformed),
 *  {value|raw|words|group|digits|bsYear|bsMonthName|bsDay|roj} for
 *  single-value bindings, or {column}/{column|mod}/{i} for row
 *  templates. Missing columns render as ''. */
function renderTemplate(
  template: string,
  resolve: (name: string, mod: string) => string
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)(?:\|([a-zA-Z]+))?\}/g, (_m, name: string, mod?: string) =>
    resolve(name, mod ?? '')
  );
}

/** Placeholder resolution for a single-value binding.
 *
 *  CROSS-FIELD references: {other_field|mod} resolves from the full
 *  form data with the same mods as {value}. This lets ONE binding
 *  compose several fields — e.g. the capital-change master's sentence
 *  naming authorized, issued AND paid-up capital with three different
 *  amounts. Fields that are absent/empty resolve to '' (required-field
 *  validation upstream guarantees the printed ones are present). */
function renderBindingTemplate(binding: MasterBinding, rawValue: string, formData?: FormData): string {
  const transformed = applyTransform(binding, rawValue);
  const resolveMod = (raw: string, mod: string, fallback: string): string => {
    const digits = toEn(String(raw)).replace(/[^\d.-]/g, '');
    const n = Number(digits);
    switch (mod) {
      case 'raw': return sanitizeXmlText(String(raw)).trim();
      case 'words': return Number.isFinite(n) && digits !== '' ? numberToNepaliWords(n) : '';
      case 'group': return digits !== '' && Number.isFinite(n) ? formatIndianNumber(n, true) : '';
      case 'digits': return toNe(String(raw).trim());
      case 'bsYear': case 'bsMonthName': case 'bsDay': case 'roj': {
        try {
          const bs = parseBs(String(raw).trim());
          if (mod === 'bsYear') return toNe(String(bs.year));
          if (mod === 'bsMonthName') return BS_MONTHS_NE[bs.month - 1];
          if (mod === 'bsDay') return toNe(String(bs.day));
          return bsRojName(bs);
        } catch {
          return '';
        }
      }
      default: return fallback;
    }
  };
  return renderTemplate(binding.template as string, (name, mod) => {
    if (name === 'value') return resolveMod(String(rawValue), mod, transformed);
    /* {field|mod} — resolve from the form data */
    if (formData) {
      const other = formData[name];
      if (other !== undefined && other !== null && !Array.isArray(other) && typeof other !== 'object') {
        return resolveMod(String(other), mod, sanitizeXmlText(String(other)).trim());
      }
    }
    return '';
  });
}

/** Placeholder resolution for a repeating-row cell template:
 *  {column} → raw column value; {column|group|digits|words} →
 *  formatted; {i} → 1-based Nepali row number. */
function renderRowTemplate(
  template: string,
  row: Record<string, unknown>,
  indexOneBased: number
): string {
  /* collapse whitespace left behind by empty substitutions (e.g.
     "नामः- {witness_name} {witness_surname}" with no surname) and
     drop trailing blanks so cell text prints cleanly */
  const rendered = renderTemplate(template, (name, mod) => {
    if (name === 'i') return toNe(String(indexOneBased));
    const raw = sanitizeXmlText(String(row?.[name] ?? '')).trim();
    if (mod === '') return raw;
    const digits = toEn(raw).replace(/[^\d.-]/g, '');
    const n = Number(digits);
    switch (mod) {
      case 'raw': return raw;
      case 'group': return digits !== '' && Number.isFinite(n) ? formatIndianNumber(n, true) : '';
      case 'digits': return toNe(raw);
      case 'words': return digits !== '' && Number.isFinite(n) ? numberToNepaliWords(n) : '';
      default: return raw;
    }
  });
  return rendered.replace(/[ \t]+/g, ' ').replace(/[\s]+$/, '');
}

/** Column keys referenced by a row template ({name}, {name|mod}). */
function templateColumns(template: string): string[] {
  const cols: string[] = [];
  for (const m of template.matchAll(/\{([a-zA-Z0-9_]+)(?:\|[a-zA-Z]+)?\}/g)) {
    const name = m[1];
    if (name !== 'i' && name !== 'value' && !cols.includes(name)) cols.push(name);
  }
  return cols;
}

/* ── derived form fields ────────────────────────────────────── */

/** Clean up a composed template value: when optional {keys} are
 *  empty the raw interpolation leaves stray ", ," / ",  -" / double
 *  spaces behind — collapse them so the composed address (or any
 *  other template-derived string) reads naturally at every stage. */
export function cleanDerivedTemplate(value: string): string {
  let out = value.replace(/[ \t]+/g, ' ');
  for (let i = 0; i < 4; i++) {
    const next = out
      .replace(/,\s*,/g, ',')   /* empty segment between commas */
      .replace(/,\s*-/g, ' -')  /* empty segment before the ward dash */
      .replace(/\s,\s/g, ', ')  /* space-before-comma from trimmed parts */
      .replace(/^[\s,]+/, '')   /* leading commas/spaces */
      .replace(/[\s,]+$/, '');  /* trailing commas/spaces */
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Compute every derivedFrom field (divide / countRows / template)
 *  from the current data. Returns a merged copy; never throws —
 *  invalid derivations simply stay absent and fail required-field
 *  validation with a clear message later. */
export function deriveFormData(spec: TemplateSpec, data: FormData): FormData {
  const out: FormData = { ...data };
  const derived = spec.fields.filter((f) => f.derivedFrom);
  /* repeat a few passes so chains (paid_up_shares → used by nothing
     else here, but stay general) settle */
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const f of derived) {
      const d = f.derivedFrom as NonNullable<FieldDef['derivedFrom']>;
      let value = '';
      if (d.op === 'divide') {
        /* toEn first so Nepali-digit inputs (२५,००,०००) parse exactly
         * like the client mirror's num() does */
        const a = Number(toEn(String(out[d.field ?? ''] ?? '')).replace(/[^\d.-]/g, ''));
        const b = Number(toEn(String(out[d.byField ?? ''] ?? '')).replace(/[^\d.-]/g, ''));
        if (Number.isFinite(a) && Number.isFinite(b) && b > 0 && a > 0 && Number.isInteger(a / b)) {
          value = String(a / b);
        }
      } else if (d.op === 'countRows') {
        const rows = out[d.rowsField ?? ''];
        if (isRepeatingValue(rows)) value = String(rows.length);
      } else if (d.op === 'firstRow') {
        /* first row's column — the one-person roster pattern (the
           sole shareholder of an एकल शेयरधनी document) */
        const rows = out[d.rowsField ?? ''];
        if (isRepeatingValue(rows) && rows.length > 0) {
          const cell = rows[0]?.[d.column ?? ''];
          const text = sanitizeXmlText(String(cell ?? '')).trim();
          if (text !== '') value = text;
        }
      } else if (d.op === 'joinRows') {
        /* one column of EVERY row, joined with separators — e.g. the
           certified-copy subject ("A, B तथा C") or the newline-fed
           क) ख) ग) decision list (values may pass through a map and
           carry a suffix). With rowTemplate, every row composes from
           ALL its columns ("श्री {name}, {post} — ठेगानाः {address}")
           so multi-column rosters join as complete lines; a row is
           skipped when its FIRST referenced column is empty. */
        const rows = out[d.rowsField ?? ''];
        if (isRepeatingValue(rows)) {
          const values = rows
            .map((r, i) => {
              if (d.rowTemplate) {
                const cols = templateColumns(d.rowTemplate);
                const primary = sanitizeXmlText(String(r?.[cols[0] ?? ''] ?? '')).trim();
                if (primary === '') return '';
                return renderRowTemplate(d.rowTemplate, r, i + 1) + (d.suffix ?? '');
              }
              const raw = sanitizeXmlText(String(r?.[d.column ?? ''] ?? '')).trim();
              if (raw === '') return '';
              const mapped = d.map?.[raw] ?? raw;
              return mapped + (d.suffix ?? '');
            })
            .filter((v) => v !== '');
          if (values.length > 0) {
            const sep = d.separator ?? ', ';
            const last = d.lastSeparator ?? sep;
            value = values.length === 1
              ? values[0]
              : values.slice(0, -1).join(sep) + last + values[values.length - 1];
          }
        }
      } else if (d.op === 'switch' && d.field) {
        /* map another field's value through a case table; case outputs
           (and the fallback) may hold {field} refs rendered against
           the current data — e.g. the certified-copy purpose dropdown
           → the natural context phrase of the decision sentence */
        const key = sanitizeXmlText(String(out[d.field] ?? '')).trim();
        const cases = d.cases ?? {};
        const raw = Object.prototype.hasOwnProperty.call(cases, key) ? cases[key] : (d.fallback ?? '');
        value = cleanDerivedTemplate(
          String(raw).replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, name: string) =>
            sanitizeXmlText(String(out[name] ?? '')).trim())
        );
      } else if (d.op === 'template' && d.template) {
        value = cleanDerivedTemplate(
          renderTemplate(d.template, (name) => {
            const nepali = (d.nepaliDigitKeys ?? []).includes(name);
            const raw = sanitizeXmlText(String(out[name] ?? '')).trim();
            return nepali ? toNe(raw) : raw;
          })
        );
      }
      if (value !== '' && String(out[f.key] ?? '') !== value) {
        out[f.key] = value;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}

/* ── founder / list repetition ──────────────────────────────── */

/** Nepali ordinal letters: क) ख) ग) घ) ङ) च) छ) … */
export const NEPALI_ORDER = [
  'क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ', 'ट', 'ठ', 'ड', 'ढ', 'ण',
  'त', 'थ', 'द', 'ध', 'न', 'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व', 'श',
  'ष', 'स', 'ह', 'क्ष', 'त्र', 'ज्ञ'
];

function randomParaId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Ensure cloned paragraphs carry unique w14:paraId attributes. */
function freshParaIds(paragraphXml: string): string {
  return paragraphXml.replace(/w14:paraId="([0-9A-Fa-f]{8})"/g, () => `w14:paraId="${randomParaId()}"`);
}

/* ── public API ─────────────────────────────────────────────── */

export interface MasterRenderResult {
  bytes: Uint8Array;
  replacements: { token: string; from: string; to: string }[];
  founderCount: number;
}

/** Verify every binding's find-text exists in the master XML
 *  (used at admin upload time and before each render). */
export function validateMasterBindings(masterXml: string, bindings: MasterBinding[]): string[] {
  const nodes = collectTNodes(masterXml);
  const allText = nodes.map((n) => n.text).join('');
  const paras = collectParagraphs(masterXml, nodes);
  const missing: string[] = [];
  for (const b of bindings) {
    if ((b.repeatMode === 'founderList' || b.repeatMode === 'listBlock')) {
      const finds = b.repeatMode === 'listBlock' ? (b.blockFind ?? [b.find]) : [b.find];
      for (const f of finds) {
        if (!allText.includes(f)) missing.push(`${b.token} (block text "${f.slice(0, 24)}…")`);
      }
      if (b.repeatMode === 'founderList' && !missing.includes(b.token)) {
        const inPara = paras.some((p) => p.text.includes(b.find));
        if (!inPara) missing.push(`${b.token} (spans paragraphs)`);
      }
      if (b.repeatMode === 'listBlock' && (b.blockFind?.length ?? 0) > 0 && !missing.some((m) => m.startsWith(b.token))) {
        /* block paragraphs must exist OUTSIDE tables (a table hit
           would corrupt the block replacement) and be ordered */
        const tables = collectTables(masterXml);
        const inTable = (p: Para) => tables.some((t) => p.start >= t.start && p.end <= t.end);
        let lastIdx = -1;
        for (const f of b.blockFind as string[]) {
          const p = paras.find((pp) => pp.text.includes(f) && !inTable(pp));
          if (!p) { missing.push(`${b.token} (block text only inside table: "${f.slice(0, 24)}…")`); break; }
          const idx = paras.indexOf(p);
          if (idx <= lastIdx) { missing.push(`${b.token} (block paragraphs out of order)`); break; }
          lastIdx = idx;
        }
      }
      continue;
    }
    if (b.repeatMode === 'tableRows') {
      if (!b.tableHeaderFind || !b.sampleRowFind || !b.cellTemplates?.length) {
        missing.push(`${b.token} (incomplete tableRows configuration)`);
        continue;
      }
      const tables = collectTables(masterXml).filter((t) => t.text.includes(b.tableHeaderFind as string));
      if (tables.length === 0) missing.push(`${b.token} (no table with header "${b.tableHeaderFind.slice(0, 24)}…")`);
      for (const t of tables) {
        if (!t.rows.some((r) => r.text.includes(b.sampleRowFind as string))) {
          missing.push(`${b.token} (sample row not found in a founder table)`);
          break;
        }
      }
      /* every cellTemplate find must exist in the sample row */
      const tablesOk = tables.filter((t) => t.rows.some((r) => r.text.includes(b.sampleRowFind as string)));
      for (const t of tablesOk) {
        const sampleRow = t.rows.find((r) => r.text.includes(b.sampleRowFind as string)) as TableRow;
        const rowText = sampleRow.text;
        for (const ct of b.cellTemplates) {
          if (ct.cell === undefined) {
            if (!rowText.includes(ct.find)) missing.push(`${b.token} (cell template find missing: "${ct.find.slice(0, 24)}…")`);
          }
        }
      }
      /* cell-scoped finds belong to ONE table variant (e.g. the
         single-company MOA and AOA tables lay the founder name and
         address out differently) — each must exist, per paragraph,
         inside the scoped cell of at least ONE matching table */
      for (const ct of b.cellTemplates) {
        const cellIdx = ct.cell;
        if (cellIdx === undefined) continue;
        const found = tablesOk.some((t) => {
          const sampleRow = t.rows.find((r) => r.text.includes(b.sampleRowFind as string));
          if (!sampleRow) return false;
          const rowXml = masterXml.slice(sampleRow.start, sampleRow.end);
          const cells = rowXml.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? [];
          if (cellIdx >= cells.length) return false;
          const cellXml = cells[cellIdx];
          const cellNodes = collectTNodes(cellXml);
          const cellParas = collectParagraphs(cellXml, cellNodes);
          return cellParas.some((p) => p.text.includes(ct.find));
        });
        if (!found) missing.push(`${b.token} (cell ${cellIdx} template find missing: "${ct.find.slice(0, 24)}…")`);
      }
      continue;
    }
    if (!allText.includes(b.find)) missing.push(b.token);
  }
  return missing;
}

function bindingValue(binding: MasterBinding, formData: FormData): string {
  const raw = formData[binding.fromField];
  if (Array.isArray(raw) || (raw && typeof raw === 'object')) {
    throw new AppError('VALIDATION_ERROR', `Field "${binding.fromField}" must be a single value for binding "${binding.token}"`);
  }
  const value = applyTransform(binding, String(raw ?? ''));
  if (value === '') {
    if (binding.optional) return '';
    throw new AppError('VALIDATION_ERROR', `Field "${binding.fromField}" is required (binding "${binding.token}")`, {
      details: [{ field: binding.fromField, message: 'This value is printed on the document and cannot be empty.' }]
    });
  }
  return value;
}

/* ── listBlock replacement (objectives / directors) ─────────── */

function renderListBlock(
  xml: string,
  binding: MasterBinding,
  entries: string[]
): string {
  const blockFind = binding.blockFind as string[];
  const nodes = collectTNodes(xml);
  const paras = collectParagraphs(xml, nodes);
  const tables = collectTables(xml);
  const inTable = (p: Para) => tables.some((t) => p.start >= t.start && p.end <= t.end);

  /* locate every block paragraph (outside tables, in order) */
  const blockParas: Para[] = [];
  for (const f of blockFind) {
    const p = paras.find((pp) => pp.text.includes(f) && !inTable(pp) && !blockParas.includes(pp));
    if (!p) throw new AppError('TEMPLATE_ERROR', `Master template does not contain the list-block line "${f.slice(0, 40)}"`);
    blockParas.push(p);
  }
  /* order sanity — block paragraphs must appear in document order */
  for (let i = 1; i < blockParas.length; i++) {
    if (blockParas[i].start <= blockParas[i - 1].start) {
      throw new AppError('TEMPLATE_ERROR', `List-block paragraphs for "${binding.token}" are out of document order`);
    }
  }

  const first = blockParas[0];
  const firstXml = xml.slice(first.start, first.end);

  /* build one paragraph per entry: replace the ENTIRE visible text
     of the first block paragraph with the composed line — the
     paragraph's pPr (indent, spacing, font) and the first run's rPr
     survive. Default line: "क) entry"; with the opt-in listLineTemplate
     the line composes from {i} (1-based Nepali number) and {value} so
     the ORIGINAL master numbering style ("१. …" / "निर्णय नं. १ः …")
     is reproduced exactly. */
  const rendered = entries.map((entry, i) => {
    const line = binding.listLineTemplate
      ? renderRowTemplate(binding.listLineTemplate, { value: entry }, i + 1)
      : `${NEPALI_ORDER[i]}) ${entry}`;
    const paraNodes = collectTNodes(firstXml);
    const paraText = paraNodes.map((n) => n.text).join('');
    const rel: Para = { start: 0, end: firstXml.length, nodes: paraNodes, text: paraText };
    const clone = replaceRangeInParagraph(firstXml, rel, 0, paraText.length, xmlEscape(line));
    return freshParaIds(clone);
  });

  /* splice: remove [first.start, last.end), insert rendered paras */
  const last = blockParas[blockParas.length - 1];
  return xml.slice(0, first.start) + rendered.join('') + xml.slice(last.end);
}

/* ── tableRows replacement (founder/shareholder tables) ─────── */

function renderTableRows(
  xml: string,
  binding: MasterBinding,
  rows: Record<string, unknown>[]
): { xml: string; tables: number } {
  const headerFind = binding.tableHeaderFind as string;
  const sampleRowFind = binding.sampleRowFind as string;
  const cellTemplates = binding.cellTemplates as NonNullable<MasterBinding['cellTemplates']>;
  const cellInserts = binding.cellInserts ?? [];
  let current = xml;

  /* collect EVERY matching table from the ORIGINAL xml up front, then
     rebuild them BACK TO FRONT: each edit happens at a higher offset
     than every remaining table, so their original offsets stay valid
     and no rebuilt table can ever be matched twice. */
  const allTables = collectTables(xml).filter((t) => t.text.includes(headerFind));
  let tableCount = 0;

  for (let ti = allTables.length - 1; ti >= 0; ti--) {
    const t = allTables[ti];
    tableCount++;

    const sampleRow = t.rows.find((r) => r.text.includes(sampleRowFind));
    if (!sampleRow) throw new AppError('TEMPLATE_ERROR', `Founder table is missing its sample row ("${sampleRowFind.slice(0, 30)}…")`);

    const sampleRowCount = t.rows.length - 1;
    const templateRowXml = current.slice(sampleRow.start, sampleRow.end);

    /* build the new data rows for every shareholder */
    const builtRows: string[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      let rowXml = templateRowXml;

      /* paragraphs visible to a cell template: the whole row by
         default, or ONE cell (0-based) when `ct.cell` is set — the
         cell's paragraphs are re-collected per template because every
         replacement rewrites the row XML (offsets shift). */
      const scopedParas = (cellIndex: number | undefined): { paras: Para[]; scoped: boolean } => {
        const rowNodes = collectTNodes(rowXml);
        const rowParas = collectParagraphs(rowXml, rowNodes);
        if (cellIndex === undefined) return { paras: rowParas, scoped: false };
        const cells = rowXml.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? [];
        if (cellIndex >= cells.length) return { paras: [], scoped: true };
        /* absolute offset of THIS cell occurrence (walk forward so
           identical cells can never be confused) */
        let from = 0;
        let cellStart = -1;
        for (let k = 0; k <= cellIndex; k++) {
          cellStart = rowXml.indexOf(cells[k], from);
          from = cellStart + cells[k].length;
        }
        if (cellStart < 0) return { paras: [], scoped: true };
        const cellXml = cells[cellIndex];
        const cellNodes = collectTNodes(cellXml);
        const cellParas = collectParagraphs(cellXml, cellNodes);
        return {
          paras: cellParas.map((p) => ({
            start: p.start + cellStart,
            end: p.end + cellStart,
            text: p.text,
            nodes: p.nodes.map((n) => ({ ...n, tagStart: n.tagStart + cellStart, tagEnd: n.tagEnd + cellStart }))
          })),
          scoped: true
        };
      };

      for (const ct of cellTemplates) {
        const cols = templateColumns(ct.template);
        /* cols excludes {i}/{value} — a template referencing no row
         * column (e.g. the row number '{i}.') always renders */
        const anyValue = cols.length === 0 ? true : cols.some((c) => String(row?.[c] ?? '').trim() !== '');
        if (!anyValue) {
          if (ct.emptyTemplate !== undefined) {
            /* explicit blank: strip the sample text, keep the label
               (e.g. नामः- प्रकाश पराजुली → "नामः- ") */
            const { paras, scoped } = scopedParas(ct.cell);
            const p = paras.find((pp) => pp.text.includes(ct.find));
            if (p) {
              const at = p.text.indexOf(ct.find);
              rowXml = replaceRangeInParagraph(rowXml, p, at, at + ct.find.length, xmlEscape(ct.emptyTemplate));
            } else if (!scoped) {
              throw new AppError('TEMPLATE_ERROR', `Founder row cell template "${ct.find.slice(0, 30)}…" not found while building row ${i + 1}`);
            }
            continue;
          }
          if (ct.optional) continue; /* keep the blank sample text (e.g. empty witness line) */
          /* a required cell with no value → clear the sample text to
             avoid leaking sample data; the review validation flags it */
          const { paras, scoped } = scopedParas(ct.cell);
          const p = paras.find((pp) => pp.text.includes(ct.find));
          if (p) rowXml = replaceRangeInParagraph(rowXml, p, p.text.indexOf(ct.find), p.text.indexOf(ct.find) + ct.find.length, '');
          else if (!scoped) {
            throw new AppError('TEMPLATE_ERROR', `Founder row cell template "${ct.find.slice(0, 30)}…" not found while building row ${i + 1}`);
          }
          continue;
        }
        const text = renderRowTemplate(ct.template, row, i + 1);
        const { paras, scoped } = scopedParas(ct.cell);
        const p = paras.find((pp) => pp.text.includes(ct.find));
        if (!p) {
          /* cell-scoped finds may belong to another table variant
             (e.g. the single-company tables differ between MOA and
             AOA) — skip silently; unscoped finds stay mandatory */
          if (scoped) continue;
          throw new AppError('TEMPLATE_ERROR', `Founder row cell template "${ct.find.slice(0, 30)}…" not found while building row ${i + 1}`);
        }
        rowXml = replaceRangeInParagraph(rowXml, p, p.text.indexOf(ct.find), p.text.indexOf(ct.find) + ct.find.length, xmlEscape(text));
      }

      /* positional inserts (witness citizenship column) */
      for (const ins of cellInserts) {
        const reqCols = ins.requiredAny ?? templateColumns(ins.template);
        const has = reqCols.some((c) => String(row?.[c] ?? '').trim() !== '');
        if (!has) continue;
        /* clone the source paragraph (formatting + runs) and rewrite
           its whole visible text with the rendered insert template */
        const srcNodes = collectTNodes(rowXml);
        /* map absolute node offsets → row-relative */
        const srcParaRel = findCellParagraph(rowXml, srcNodes, ins.sourceCell, ins.sourceParagraph);
        if (!srcParaRel) continue;
        const text = renderRowTemplate(ins.template, row, i + 1);
        const paraNodes = collectTNodes(srcParaRel);
        const paraText = paraNodes.map((n) => n.text).join('');
        const rel: Para = { start: 0, end: srcParaRel.length, nodes: paraNodes, text: paraText };
        const built = replaceRangeInParagraph(srcParaRel, rel, 0, paraText.length, xmlEscape(text));
        rowXml = replaceCellParagraph(rowXml, ins.cell, ins.paragraph, freshParaIds(built));
      }

      builtRows.push(freshParaIds(rowXml));
    }

    /* header row XML (+ optional tblHeader flag on overflow) */
    const headerRow = t.rows[0];
    let headerXml = current.slice(headerRow.start, headerRow.end);
    if (binding.repeatHeaderOnOverflow && rows.length > sampleRowCount && !/<w:tblHeader\s*\/>/.test(headerXml)) {
      headerXml = headerXml.includes('<w:trPr>')
        ? headerXml.replace('<w:trPr>', '<w:trPr><w:tblHeader/>')
        : headerXml.replace(/(<w:tr(?:\s[^>]*)?>)/, '$1<w:trPr><w:tblHeader/></w:trPr>');
    }

    /* keep the table opening + header row; drop every sample data
       row; append the generated rows */
    const newDataStart = t.rows[1]?.start ?? sampleRow.start;
    const newTableXml = current.slice(t.start, newDataStart) + builtRows.join('') + '</w:tbl>';
    current = current.slice(0, t.start) + newTableXml + current.slice(t.end);
  }
  return { xml: current, tables: tableCount };
}

/** Paragraphs of a row, grouped per <w:tc> cell, in order. Returns
 *  the XML of (cellIndex, paragraphIndex) or null. */
function findCellParagraph(rowXml: string, nodes: TNode[], cellIndex: number, paragraphIndex: number): string | null {
  const cells = rowXml.match(/<w:tc>[\s\S]*?<\/w:tc>/g);
  if (!cells || cellIndex >= cells.length) return null;
  const cellXml = cells[cellIndex];
  const paras = cellXml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g);
  if (!paras || paragraphIndex >= paras.length) return null;
  return paras[paragraphIndex];
}

/** Replace the (cellIndex, paragraphIndex) paragraph inside rowXml. */
function replaceCellParagraph(rowXml: string, cellIndex: number, paragraphIndex: number, newParagraphXml: string): string {
  const cells = rowXml.match(/<w:tc>[\s\S]*?<\/w:tc>/g);
  if (!cells || cellIndex >= cells.length) return rowXml;
  const cellXml = cells[cellIndex];
  const paras = cellXml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g);
  if (!paras || paragraphIndex >= paras.length) return rowXml;
  const rebuilt = cellXml.replace(paras[paragraphIndex], () => newParagraphXml);
  return rowXml.replace(cellXml, () => rebuilt);
}

/* ── main render ────────────────────────────────────────────── */

/**
 * Render the final DOCX from the master template bytes.
 * Throws AppError on any structural problem — never silently
 * produces a wrong document.
 */
export function renderMasterDocx(
  masterBytes: Uint8Array,
  config: MasterDocxConfig,
  formDataInput: FormData,
  spec?: TemplateSpec
): MasterRenderResult {
  /* 0 ── derived fields (divide/countRows/template) */
  const formData = spec ? deriveFormData(spec, formDataInput) : formDataInput;

  /* 1 ── unzip the master (read-only copy) */
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(masterBytes);
  } catch (error) {
    throw new AppError('TEMPLATE_ERROR', 'Master template is not a valid DOCX file', { details: [String(error)] });
  }
  const docEntry = files['word/document.xml'];
  if (!docEntry) throw new AppError('TEMPLATE_ERROR', 'Master template is missing word/document.xml');
  let xml = strFromU8(docEntry);

  const replacements: MasterRenderResult['replacements'] = [];
  let founderCount = 0;

  /* 2 ── tableRows FIRST (founder/shareholder tables) — removing
     the sample founders before any name-based binding runs */
  for (const binding of config.bindings) {
    if (binding.repeatMode !== 'tableRows') continue;
    const rows = formData[binding.fromField];
    if (!isRepeatingValue(rows) || rows.length === 0) {
      throw new AppError('VALIDATION_ERROR', `At least one founder/shareholder is required (field "${binding.fromField}")`, {
        details: [{ field: binding.fromField, message: 'Add at least one founder with their full name.' }]
      });
    }
    /* required per-row columns from the non-optional cell templates */
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      for (const ct of binding.cellTemplates ?? []) {
        if (ct.optional) continue;
        for (const col of templateColumns(ct.template)) {
          if (String(row?.[col] ?? '').trim() === '') {
            throw new AppError('VALIDATION_ERROR', `Founder #${i + 1}: "${col}" is required`, {
              details: [{ field: `${binding.fromField}.${col}`, message: `Founder #${i + 1}: this column is printed on the document and cannot be empty.` }]
            });
          }
        }
      }
    }
    /* share-sum consistency (subscribed shares must equal the
       paid-up share count when both are provided) */
    if (binding.sumSharesField && binding.sharesColumn) {
      const sharesCol = binding.sharesColumn;
      const total = rows.reduce((sum, r) => sum + (Number(toEn(String(r?.[sharesCol] ?? '')).replace(/[^\d.-]/g, '')) || 0), 0);
      const expectedRaw = formData[binding.sumSharesField];
      const expected = Number(toEn(String(expectedRaw ?? '')).replace(/[^\d.-]/g, ''));
      if (Number.isFinite(expected) && expected > 0 && total !== expected) {
        throw new AppError('VALIDATION_ERROR', `Shareholder share allocation (${toNe(formatIndianNumber(total, true))} shares) does not match the paid-up share count (${toNe(formatIndianNumber(expected, true))})`, {
          details: [{
            field: binding.fromField,
            message: `Total subscribed shares must equal paid-up capital ÷ nominal value = ${expected}. Currently ${total}.`
          }]
        });
      }
    }
    founderCount = rows.length;
    const { xml: next, tables } = renderTableRows(xml, binding, rows);
    xml = next;
    replacements.push({ token: `${binding.token}#tables`, from: binding.sampleRowFind ?? '', to: `${rows.length} row(s) × ${tables} table(s)` });
  }

  /* 3 ── listBlock replacements (objectives, first directors) */
  for (const binding of config.bindings) {
    if (binding.repeatMode !== 'listBlock') continue;
    const raw = formData[binding.fromField];
    let entries: string[] = [];
    if (isRepeatingValue(raw)) {
      /* repeating-table rows (directors) — print the name column */
      const col = binding.founderNameColumn ?? 'name_ne';
      entries = raw.map((r) => sanitizeXmlText(String(r?.[col] ?? '')).trim());
    } else if (Array.isArray(raw)) {
      /* plain string list (objectives) */
      entries = raw.map((v) => (typeof v === 'string' ? sanitizeXmlText(v).trim() : String(v ?? '').trim()));
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      entries = raw.split(/\n+/).map((l) => sanitizeXmlText(l).trim()).filter(Boolean);
    }
    entries = entries.filter((e) => e !== '');
    if (entries.length === 0) {
      throw new AppError('VALIDATION_ERROR', `At least one entry is required for "${binding.token}" (field "${binding.fromField}")`, {
        details: [{ field: binding.fromField, message: 'This list is printed on the document and cannot be empty.' }]
      });
    }
    if (entries.length > NEPALI_ORDER.length) {
      throw new AppError('VALIDATION_ERROR', `Too many entries for "${binding.token}" (max ${NEPALI_ORDER.length})`);
    }
    xml = renderListBlock(xml, binding, entries);
    replacements.push({ token: binding.token, from: `${(binding.blockFind ?? []).length} sample paragraph(s)`, to: `${entries.length} entr(ies)` });
  }

  /* 4 ── founderList (legacy paragraph-clone mode) */
  for (const binding of config.bindings) {
    if (binding.repeatMode !== 'founderList') continue;
    const nameCol = binding.founderNameColumn ?? 'name_ne';
    const rows = formData[binding.fromField];
    if (!isRepeatingValue(rows) || rows.length === 0) {
      throw new AppError('VALIDATION_ERROR', `At least one founder is required (field "${binding.fromField}")`, {
        details: [{ field: binding.fromField, message: 'Add at least one founder with their full name.' }]
      });
    }
    if (rows.length > NEPALI_ORDER.length) {
      throw new AppError('VALIDATION_ERROR', `Too many founders (max ${NEPALI_ORDER.length})`);
    }
    const names = rows.map((row, i) => {
      const name = sanitizeXmlText(String(row?.[nameCol] ?? '')).trim();
      if (!name) {
        throw new AppError('VALIDATION_ERROR', `Founder #${i + 1}: full name is required`, {
          details: [{ field: `${binding.fromField}.${nameCol}`, message: 'Founder full name cannot be empty.' }]
        });
      }
      return name;
    });
    founderCount = names.length;

    const nodes = collectTNodes(xml);
    const paras = collectParagraphs(xml, nodes);
    const para = paras.find((p) => p.text.includes(binding.find));
    if (!para) {
      throw new AppError('TEMPLATE_ERROR', `Master template does not contain the founder line "${binding.find}"`);
    }
    const paragraphXml = xml.slice(para.start, para.end);
    const relPara: Para = {
      start: 0,
      end: paragraphXml.length,
      text: para.text,
      nodes: para.nodes.map((n) => ({ ...n, tagStart: n.tagStart - para.start, tagEnd: n.tagEnd - para.start }))
    };
    const clones = names.map((name, i) => {
      const line = `${NEPALI_ORDER[i]}) ${name}`;
      const clone = replaceInParagraph(paragraphXml, relPara, binding.find, xmlEscape(line));
      replacements.push({ token: `${binding.token}#${i + 1}`, from: binding.find, to: line });
      return freshParaIds(clone);
    });
    xml = xml.slice(0, para.start) + clones.join('') + xml.slice(para.end);
  }

  /* 5 ── single-value bindings (run-aware replacement) */
  for (const binding of config.bindings) {
    if (binding.repeatMode !== 'none') continue;
    const value = bindingValue(binding, formData);
    if (value === '' ) continue; /* optional + empty → keep original */

    let replacementRaw: string;
    if (binding.template) {
      const raw = formData[binding.fromField];
      replacementRaw = xmlEscape(renderBindingTemplate(binding, String(raw ?? ''), formData));
    } else {
      replacementRaw = xmlEscape(value);
    }
    /* the composed replacement is logically identical to the find
     * text — the document already shows exactly this value. A real
     * replacement would re-insert the same text forever (the find
     * keeps matching its own replacement), so record it as done. */
    if (replacementRaw === xmlEscape(binding.find)) {
      replacements.push({ token: binding.token, from: binding.find, to: '(unchanged — value matches the original)' });
      continue;
    }

    const nodes = collectTNodes(xml);
    const paras = collectParagraphs(xml, nodes);
    if (binding.occurrences === 'all') {
      const matches = paras.filter((p) => p.text.includes(binding.find));
      if (matches.length === 0) {
        throw new AppError('TEMPLATE_ERROR', `Master template does not contain the expected text for "${binding.token}"`);
      }
      /* paragraphs were collected on the current xml — replace back
         to front so offsets remain valid */
      let out = xml;
      let done = 0;
      for (let i = matches.length - 1; i >= 0; i--) {
        const para = matches[i];
        const res = replaceAllInParagraph(out, para, binding.find, replacementRaw);
        out = res.xml;
        done += res.count;
      }
      xml = out;
      replacements.push({ token: binding.token, from: binding.find, to: `${replacementRaw} (${done}×)` });
    } else {
      const para = paras.find((p) => p.text.includes(binding.find));
      if (!para) {
        throw new AppError('TEMPLATE_ERROR', `Master template does not contain the expected text for "${binding.token}"`);
      }
      xml = replaceInParagraph(xml, para, binding.find, replacementRaw);
      replacements.push({ token: binding.token, from: binding.find, to: replacementRaw });
    }
  }

  /* 6 ── re-zip: every other part byte-identical to the master */
  const out: Record<string, Uint8Array> = {};
  for (const [name, data] of Object.entries(files)) {
    out[name] = name === 'word/document.xml' ? strToU8(xml) : data;
  }
  return { bytes: zipSync(out, { level: 6 }), replacements, founderCount };
}

/* ═══════════════════════════════════════════════════════════════
   Multi-fiscal-year packs (Board Meeting Minute: AGM / Auditor
   Change / Section-51 लगत). The Party Details form collects
   `audit_fiscal_years` (one or many fiscal years, e.g.
   ["२०८०/०८१"] or ["२०८०/०८१","२०८१/०८२","२०८२/०८३"]). One year
   renders the single document as before; many years render the
   full pack once per year — only `audit_fiscal_year` changes, and
   `next_fiscal_year` (AGM) shifts by the same year delta — then
   the rendered DOCXs are compiled into ONE Word file (page-break
   separated), from which PDF conversion also produces one PDF.
   ═══════════════════════════════════════════════════════════════ */

/** Start year of a fiscal-year label ("२०८२/०८३", "2082/83", "२०८२-८३"
 *  → 2082). Two-digit short forms ("८२/८३") map to 20xx. Null when
 *  the value is not a recognisable fiscal-year label. */
export function fiscalYearStart(value: unknown): number | null {
  const en = toEnglishDigits(String(value ?? '')).trim();
  const m = en.match(/^(\d{2,4})\s*[/\-–—]\s*(\d{2,4})$/);
  if (!m) return null;
  const start = Number(m[1]);
  return m[1].length === 2 ? 2000 + start : start;
}

/** Shift a fiscal-year label by whole years, preserving the
 *  caller's script (Nepali digits stay Nepali) and 4-digit/2-digit
 *  start style. Returns the input untouched when unparseable. */
export function shiftFiscalYear(value: string, deltaYears: number): string {
  const start = fiscalYearStart(value);
  if (start === null || deltaYears === 0) return value;
  const nepali = /[०-९]/.test(value);
  const newStart = start + deltaYears;
  /* preserve the input's style: 4-digit start / 3-digit end
     (२०८२/०८३), 4-digit start / 2-digit end (2082/83), or
     2-digit short forms (८२/८३) */
  const groups = toEnglishDigits(value).trim().match(/^(\d{2,4})\s*[/\-–—]\s*(\d{2,4})$/);
  const startLen = groups?.[1].length ?? 4;
  const endLen = groups?.[2].length ?? 3;
  const en = startLen === 2
    ? `${String(newStart % 100).padStart(2, '0')}/${String((newStart + 1) % 100).padStart(2, '0')}`
    : endLen <= 2
      ? `${newStart}/${String((newStart + 1) % 100).padStart(2, '0')}`
      : `${newStart}/${String((newStart + 1) % 1000).padStart(3, '0')}`;
  return nepali ? toNepaliDigits(en) : en;
}

/** Expand form data into one variant per selected fiscal year.
 *  No-op (single variant, data untouched) unless the template has
 *  an `audit_fiscal_year` field AND `audit_fiscal_years` carries at
 *  least one usable year — so single-year and legacy documents
 *  behave exactly as before. Years are de-duplicated and ordered
 *  ascending; `next_fiscal_year` shifts by the same delta from the
 *  first selected year's offset so a hand-entered offset (usually
 *  audit+1) is preserved per year. */
export function expandFiscalYearVariants(data: FormData, spec?: TemplateSpec): FormData[] {
  if (spec && !spec.fields.some((f) => f.key === 'audit_fiscal_year')) return [data];
  const raw = data.audit_fiscal_years;
  if (!Array.isArray(raw)) return [data];
  const years = [...new Set(raw.map((v) => String(v ?? '').trim()).filter((v) => v !== ''))];
  if (years.length === 0) return [data];
  const sorted = years
    .map((y, i) => ({ y, i, start: fiscalYearStart(y) }))
    .sort((a, b) => {
      if (a.start !== null && b.start !== null) return a.start - b.start || a.i - b.i;
      if (a.start !== null) return -1;
      if (b.start !== null) return 1;
      return a.i - b.i;
    })
    .map((x) => x.y);
  const baseStart = fiscalYearStart(data.audit_fiscal_year) ?? fiscalYearStart(sorted[0]);
  const nextBase = typeof data.next_fiscal_year === 'string' ? data.next_fiscal_year : null;
  return sorted.map((fy) => {
    const variant: FormData = { ...data, audit_fiscal_year: fy };
    const start = fiscalYearStart(fy);
    if (nextBase && baseStart !== null && start !== null) {
      variant.next_fiscal_year = shiftFiscalYear(nextBase, start - baseStart);
    }
    return variant;
  });
}

/** Split a document.xml body into its content (minus the trailing
 *  section-properties block) and that trailing sectPr, so several
 *  rendered documents can be compiled into one file that keeps the
 *  FIRST document's page setup. All parts are renders of the same
 *  master, so styles/fonts/numbering parts are identical. */
function splitBody(xml: string): { core: string; sectPr: string } {
  const m = xml.match(/<w:body[^>]*>([\s\S]*)<\/w:body>\s*<\/w:document>\s*$/);
  if (!m) throw new AppError('TEMPLATE_ERROR', 'Rendered DOCX has no recognisable document body');
  const inner = m[1];
  const sectAt = inner.lastIndexOf('<w:sectPr');
  if (sectAt >= 0 && /^\s*<w:sectPr[\s\S]*<\/w:sectPr>\s*$/.test(inner.slice(sectAt))) {
    return { core: inner.slice(0, sectAt), sectPr: inner.slice(sectAt) };
  }
  return { core: inner, sectPr: '' };
}

/** Compile several renders of the same master into ONE .docx:
 *  bodies concatenated with a page break between documents, the
 *  first document's sectPr (page size/margins) kept at the end. */
export function mergeRenderedDocxs(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 0) throw new AppError('TEMPLATE_ERROR', 'Nothing to compile — no documents were rendered');
  if (parts.length === 1) return parts[0];
  const files = unzipSync(parts[0]);
  const baseEntry = files['word/document.xml'];
  if (!baseEntry) throw new AppError('TEMPLATE_ERROR', 'Rendered DOCX is missing word/document.xml');
  const baseXml = strFromU8(baseEntry);
  const base = splitBody(baseXml);
  const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  let merged = base.core;
  for (let i = 1; i < parts.length; i++) {
    const other = unzipSync(parts[i])['word/document.xml'];
    if (!other) throw new AppError('TEMPLATE_ERROR', 'Rendered DOCX is missing word/document.xml');
    merged += pageBreak + splitBody(strFromU8(other)).core;
  }
  merged += base.sectPr;
  const out: Record<string, Uint8Array> = {};
  for (const [name, bytes] of Object.entries(files)) {
    out[name] = name === 'word/document.xml'
      ? strToU8(baseXml.replace(/(<w:body[^>]*>)[\s\S]*(<\/w:body>\s*<\/w:document>\s*)$/, (_m, g1: string, g2: string) => `${g1}${merged}${g2}`))
      : bytes;
  }
  return zipSync(out, { level: 6 });
}

/**
 * Derive single-value bindings for every distinct {{placeholder}} token
 * found in the master XML. Used when a master DOCX is first attached to a
 * template that had no masterDocx config yet (admin upload flow) and by
 * the master seed for templates whose config is generated from the file.
 * Handles tokens split across Word runs (the whole document text is
 * searched run-aware) and always returns at least the tokens present.
 */
export function derivePlaceholderBindings(masterXml: string): MasterBinding[] {
  const nodes = collectTNodes(masterXml);
  const text = nodes.map((n) => n.text).join('');
  const seen = new Set<string>();
  const bindings: MasterBinding[] = [];
  const re = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const find = m[0];
    if (seen.has(find)) continue;
    seen.add(find);
    const raw = m[1];
    const fromField = raw.toLowerCase();
    let token = raw.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (bindings.some((b) => b.token === token)) {
      let n = 2;
      while (bindings.some((b) => b.token === `${token}_${n}`)) n++;
      token = `${token}_${n}`;
    }
    bindings.push({
      token,
      find,
      fromField,
      valueTransform: 'none',
      occurrences: 'all',
      optional: false,
      repeatMode: 'none',
      repeatHeaderOnOverflow: true
    });
  }
  return bindings;
}

/**
 * Merge any {{placeholder}} tokens present in the master file but not yet
 * covered by the configured bindings. Older uploads reused the previous
 * binding list, so a newly added placeholder (for example
 * {{buy_app_date}}) had no binding and stayed literal in the rendered
 * output. A token counts as covered when its literal text appears inside
 * ANY existing binding's `find` string — composite bindings (e.g. the
 * capital words sentence) contain several placeholders in one find text
 * and already replace them together.
 */
export function mergePlaceholderBindings(
  masterXml: string,
  existing: MasterBinding[]
): { bindings: MasterBinding[]; added: MasterBinding[] } {
  const derived = derivePlaceholderBindings(masterXml);
  const coveredFinds = existing.map((b) => b.find);
  const added = derived.filter((d) => !coveredFinds.some((find) => find.includes(d.find)));
  return {
    bindings: added.length > 0 ? [...existing, ...added] : existing,
    added
  };
}

/** Convenience: unzip + document.xml as text (admin tooling/tests). */
export function readMasterDocumentXml(masterBytes: Uint8Array): string {
  const files = unzipSync(masterBytes);
  const doc = files['word/document.xml'];
  if (!doc) throw new AppError('TEMPLATE_ERROR', 'DOCX is missing word/document.xml');
  return strFromU8(doc);
}

/** The TemplateSpec type guard used by routes/service. */
export function masterConfigOf(spec: TemplateSpec): MasterDocxConfig | null {
  return spec.masterDocx ?? null;
}

/** sha-256 hex of bytes (Bun sync path, Workers async fallback). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes.buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
