/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Nepali calendar & text engine (Phase 4)

   Authoritative Bikram Sambat month-length table (2070–2090 BS),
   cross-verified against the nepali-date-converter reference data:
     • 2082-01-01 BS = 2025-04-14 AD
     • 2083-01-01 BS = 2026-04-14 AD
     • 2081-01-01 BS = 2024-04-13 AD
   Pure functions only — safe on Bun, Workers and the browser.
   ═══════════════════════════════════════════════════════════════ */

export const BS_YEAR_MIN = 2070;
export const BS_YEAR_MAX = 2090;

/** Days per BS month [Baisakh … Chaitra], keyed by BS year. */
export const BS_CALENDAR: Record<number, number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};

export const BS_MONTHS_NE = ['बैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज', 'कात्तिक', 'मंसिर', 'पुष', 'माघ', 'फागुन', 'चैत'];
export const BS_MONTHS_EN = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
export const AD_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const NE_DIGITS = '०१२३४५६७८९';

/** 1234 -> '१२३४' */
export function toNepaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => NE_DIGITS[Number(d)]);
}

/** '१२३४' -> '1234' (leaves other chars untouched) */
export function toEnglishDigits(value: string): string {
  return value.replace(/[०-९]/g, (d) => String(NE_DIGITS.indexOf(d)));
}

/** South-Asian grouping: 1000000 -> '10,00,000' */
export function formatIndianNumber(value: number | string, nepali = false): string {
  const n = Number(typeof value === 'string' ? toEnglishDigits(value).replace(/[^\d.-]/g, '') : value);
  if (!Number.isFinite(n)) return String(value);
  const neg = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  const [intPart, decPart] = String(abs).split('.');
  let grouped: string;
  if (intPart.length <= 3) grouped = intPart;
  else {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }
  const out = neg + grouped + (decPart ? '.' + decPart : '');
  return nepali ? toNepaliDigits(out) : out;
}

/** 'रु. 1,50,000' style currency label. */
export function formatNpr(value: number | string, nepaliDigits = false): string {
  return `रु. ${formatIndianNumber(value, nepaliDigits)}`;
}

export interface BsDate {
  year: number;
  /** 1-12 */
  month: number;
  /** 1-32 */
  day: number;
}

export interface AdDate {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
}

/** Reference anchor: 2082-01-01 BS == 2025-04-14 AD (verified). */
const BS_EPOCH = { bsYear: 2082, ad: { year: 2025, month: 4, day: 14 } as AdDate };

function daysInBsMonth(year: number, month: number): number {
  const cal = BS_CALENDAR[year];
  if (!cal) throw new Error(`BS year ${year} outside supported range ${BS_YEAR_MIN}-${BS_YEAR_MAX}`);
  return cal[month - 1];
}

function bsToDayNumber(bs: BsDate): number {
  if (bs.year < BS_YEAR_MIN || bs.year > BS_YEAR_MAX) {
    throw new Error(`BS year ${bs.year} outside supported range ${BS_YEAR_MIN}-${BS_YEAR_MAX}`);
  }
  if (bs.month < 1 || bs.month > 12) throw new Error(`BS month ${bs.month} invalid`);
  if (bs.day < 1 || bs.day > daysInBsMonth(bs.year, bs.month)) {
    throw new Error(`BS day ${bs.day} invalid for ${bs.year}-${bs.month}`);
  }
  let days = 0;
  if (bs.year >= BS_EPOCH.bsYear) {
    for (let y = BS_EPOCH.bsYear; y < bs.year; y++) days += BS_CALENDAR[y].reduce((a, b) => a + b, 0);
  } else {
    for (let y = bs.year; y < BS_EPOCH.bsYear; y++) days -= BS_CALENDAR[y].reduce((a, b) => a + b, 0);
  }
  for (let m = 1; m < bs.month; m++) days += daysInBsMonth(bs.year, m);
  days += bs.day;
  return days;
}

function adToDayNumber(ad: AdDate): number {
  const ms = Date.UTC(ad.year, ad.month - 1, ad.day) - Date.UTC(BS_EPOCH.ad.year, BS_EPOCH.ad.month - 1, BS_EPOCH.ad.day);
  return Math.round(ms / 86_400_000) + 1;
}

function dayNumberToAd(n: number): AdDate {
  const ms = Date.UTC(BS_EPOCH.ad.year, BS_EPOCH.ad.month - 1, BS_EPOCH.ad.day) + (n - 1) * 86_400_000;
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function dayNumberToBs(n: number): BsDate {
  let year = BS_EPOCH.bsYear;
  let remaining = n;
  for (;;) {
    const yearDays = BS_CALENDAR[year]?.reduce((a, b) => a + b, 0) ?? 365;
    if (remaining > 0 && remaining <= yearDays) break;
    if (remaining <= 0) {
      year--;
      remaining += BS_CALENDAR[year]?.reduce((a, b) => a + b, 0) ?? 365;
    } else {
      remaining -= yearDays;
      year++;
    }
    if (year > BS_YEAR_MAX || year < BS_YEAR_MIN) {
      throw new Error(`BS conversion out of supported range ${BS_YEAR_MIN}-${BS_YEAR_MAX}`);
    }
  }
  let month = 1;
  for (;;) {
    const mDays = daysInBsMonth(year, month);
    if (remaining <= mDays) break;
    remaining -= mDays;
    month++;
  }
  return { year, month, day: remaining };
}

export function bsToAd(bs: BsDate): AdDate {
  return dayNumberToAd(bsToDayNumber(bs));
}

export function adToBs(ad: AdDate): BsDate {
  return dayNumberToBs(adToDayNumber(ad));
}

export function todayBs(): BsDate {
  const now = new Date();
  return adToBs({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

/** Fiscal year tag for a BS date: Shrawan 1 boundary → '2082-83'. */
export function bsFiscalYear(bs: BsDate): string {
  const startYear = bs.month >= 4 ? bs.year : bs.year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/* ── Formatting ─────────────────────────────────────────────── */

/** '२०८२ साल मंसिर २ गते' */
export function formatBsFull(bs: BsDate, nepaliDigits = true): string {
  const s = `${bs.year} साल ${BS_MONTHS_NE[bs.month - 1]} ${bs.day} गते`;
  return nepaliDigits ? toNepaliDigits(s) : s;
}

/** '२०८२/०८/०२' */
export function formatBsNumeric(bs: BsDate, nepaliDigits = true): string {
  const s = `${bs.year}/${String(bs.month).padStart(2, '0')}/${String(bs.day).padStart(2, '0')}`;
  return nepaliDigits ? toNepaliDigits(s) : s;
}

/** '18 November 2025' */
export function formatAdFull(ad: AdDate): string {
  return `${ad.day} ${AD_MONTHS_EN[ad.month - 1]} ${ad.year}`;
}

/** '2025-11-18' */
export function formatAdIso(ad: AdDate): string {
  return `${ad.year}-${String(ad.month).padStart(2, '0')}/${String(ad.day).padStart(2, '0')}`.replace('/', '-');
}

/** Parse '2082-08-18' | '2082/08/18' → BsDate (throws when invalid). */
export function parseBs(value: string): BsDate {
  const m = toEnglishDigits(String(value)).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) throw new Error(`Invalid BS date '${value}'`);
  const bs = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  if (bs.year < BS_YEAR_MIN || bs.year > BS_YEAR_MAX) throw new Error(`BS year ${bs.year} outside ${BS_YEAR_MIN}-${BS_YEAR_MAX}`);
  if (bs.month < 1 || bs.month > 12) throw new Error(`BS month ${bs.month} invalid`);
  if (bs.day < 1 || bs.day > daysInBsMonth(bs.year, bs.month)) throw new Error(`BS day ${bs.day} invalid for ${bs.year}-${bs.month}`);
  return bs;
}

/** Parse '2025-11-18' → AdDate (throws when invalid). */
export function parseAd(value: string): AdDate {
  const m = String(value).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) throw new Error(`Invalid AD date '${value}'`);
  const ad = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const d = new Date(Date.UTC(ad.year, ad.month - 1, ad.day));
  if (d.getUTCFullYear() !== ad.year || d.getUTCMonth() !== ad.month - 1 || d.getUTCDate() !== ad.day) {
    throw new Error(`Invalid AD date '${value}'`);
  }
  return ad;
}

/* ── Nepali number words (करोड / लाख / हजार / सय) ──────────── */

const NE_ONES: string[] = [
  '', 'एक', 'दुई', 'तीन', 'चार', 'पाँच', 'छ', 'सात', 'आठ', 'नौ',
  'दस', 'एघार', 'बाह्र', 'तेह्र', 'चौध', 'पन्ध्र', 'सोह्र', 'सत्र', 'अठार', 'उन्नाइस',
  'बीस', 'एक्काइस', 'बाइस', 'तेइस', 'चौवीस', 'पच्चीस', 'छब्बीस', 'सत्ताइस', 'अठ्ठाइस', 'उनन्तीस',
  'तीस', 'एकतीस', 'बत्तीस', 'तेतीस', 'चौँतीस', 'पैँतीस', 'छत्तीस', 'सैँतीस', 'अठतीस', 'उनन्चालीस',
  'चालीस', 'एकचालीस', 'बयालीस', 'त्रियालीस', 'चवालीस', 'पैंतालीस', 'छयालीस', 'सतचालीस', 'अठचालीस', 'उनन्चास',
  'पच्चास', 'एकाउन्न', 'बाउन्न', 'त्रिपन्न', 'चौवन्न', 'पचपन्न', 'छपन्न', 'सन्तान्न', 'अन्ठाउन्न', 'उनन्साठी',
  'साठी', 'एकसठ्ठी', 'बयसठ्ठी', 'त्रिसठ्ठी', 'चौंसठ्ठी', 'पैंसठ्ठी', 'छयसठ्ठी', 'सतसठ्ठी', 'अठसठ्ठी', 'उनन्सत्तरी',
  'सत्तरी', 'एकहत्तर', 'बहत्तर', 'त्रिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छयहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनन्असी',
  'असी', 'एकासी', 'बयासी', 'त्रियासी', 'चौरासी', 'पचासी', 'छयासी', 'सतासी', 'अठासी', 'उनननब्बे',
  'नब्बे', 'एकानब्बे', 'बयानब्बे', 'त्रियानब्बे', 'चौरानब्बे', 'पचानब्बे', 'छयानब्बे', 'सन्तानब्बे', 'अन्ठानब्बे', 'उनान्सय',
];

function below1000(n: number): string {
  if (n === 0) return '';
  if (n < 100) return NE_ONES[n];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${NE_ONES[h]} सय${rest ? ' ' + NE_ONES[rest] : ''}`;
}

/** 150000 -> 'एक लाख पचास हजार' */
export function numberToNepaliWords(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return 'ऋणात्मक ' + numberToNepaliWords(-n);
  if (n === 0) return 'शून्य';
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${below1000(crore)} करोड`);
  if (lakh) parts.push(`${below1000(lakh)} लाख`);
  if (thousand) parts.push(`${below1000(thousand)} हजार`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ').trim();
}

/** 150000 -> 'एक लाख पचास हजार रुपैयाँ मात्र' */
export function amountToNepaliWords(n: number): string {
  return `${numberToNepaliWords(Math.floor(n))} रुपैयाँ मात्र`;
}

/* ── Nepali weekday (रोज) names, BS-date aware ──────────────── */

/** रोज names as printed on Nepali legal documents. */
export const NE_ROJ_NAMES = ['आइते', 'सोमे', 'मंगले', 'बुधे', 'बिहीे', 'शुक्रे', 'शनिवार'] as const;

/** Weekday (रोज) name for a BS date — converts to AD and takes the
 *  UTC weekday. Returns '' when the date cannot be converted. */
export function bsRojName(bs: BsDate): string {
  try {
    const ad = bsToAd(bs);
    const dow = new Date(Date.UTC(ad.year, ad.month - 1, ad.day)).getUTCDay();
    return NE_ROJ_NAMES[dow];
  } catch {
    return '';
  }
}
