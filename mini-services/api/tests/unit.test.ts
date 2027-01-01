/* ═══════════════════════════════════════════════════════════════
   unit.test.ts — Phase 8 pure unit tests (no I/O, fast)

   Covers: password hashing, timing-safe compares, upload validation,
   filename sanitisation, Bikram Sambat calendar, plan pricing math,
   simulator webhook signatures.
   ═══════════════════════════════════════════════════════════════ */
import { describe, expect, test } from 'bun:test';
import { hashPassword, verifyPassword, timingSafeEqualStrings, randomToken, sha256Hex } from '../src/lib/crypto';
import { validateUpload, safeFileName, MAX_UPLOAD_BYTES } from '../src/lib/storage';
import { adToBs, bsToAd, todayBs, formatBsFull, toNepaliDigits, BS_YEAR_MIN, BS_YEAR_MAX } from '../src/lib/engine/nepali';
import { priceForPeriod, addPeriod, couponDiscount, planLimits, DEFAULT_FREE_LIMITS } from '../src/lib/billing';
import { simulatorSignature } from '../src/lib/gateways';
import { FOOTER_TOPIC_PAGES, getFooterTopicPage } from '../src/db/footer-pages';

/* ── crypto ─────────────────────────────────────────────────── */
describe('password hashing (PBKDF2-SHA256)', () => {
  test('hash → verify round-trip', async () => {
    const stored = await hashPassword('S3cret-पासवर्ड!');
    expect(stored.startsWith('pbkdf2:100000:')).toBe(true);
    expect(await verifyPassword('S3cret-पासवर्ड!', stored)).toBe(true);
    expect(await verifyPassword('wrong', stored)).toBe(false);
  });
  test('salts are unique per hash', async () => {
    const a = await hashPassword('same-password');
    const b = await hashPassword('same-password');
    expect(a).not.toBe(b);
  });
  test('malformed stored hashes are rejected, never thrown', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2:abc:zzz:yyy')).toBe(false);
  });
  test('timing-safe string compare', () => {
    expect(timingSafeEqualStrings('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStrings('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStrings('abc', 'abcd')).toBe(false);
    expect(timingSafeEqualStrings('', '')).toBe(true);
  });
  test('random tokens are 43-char base64url and unique', () => {
    const t1 = randomToken();
    const t2 = randomToken();
    expect(t1).toHaveLength(43);
    expect(t1).not.toBe(t2);
    expect(/^[A-Za-z0-9_-]+$/.test(t1)).toBe(true);
  });
  test('sha256Hex matches known vector', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

/* ── upload validation ──────────────────────────────────────── */
describe('file upload validation', () => {
  test('accepts a normal pdf', () => {
    expect(validateUpload({ name: 'contract.pdf', type: 'application/pdf', size: 1024 })).toEqual({
      ext: 'pdf',
      mime: 'application/pdf'
    });
  });
  test('rejects oversize files (413)', () => {
    try {
      validateUpload({ name: 'big.pdf', type: 'application/pdf', size: MAX_UPLOAD_BYTES + 1 });
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as any).code).toBe('PAYLOAD_TOO_LARGE');
    }
  });
  test('rejects dangerous extensions (415)', () => {
    for (const evil of ['shell.sh', 'app.exe', 'page.html', 'script.js', 'drop.htaccess']) {
      try {
        validateUpload({ name: evil, type: 'application/octet-stream', size: 10 });
        throw new Error(`${evil} should have been rejected`);
      } catch (e) {
        expect((e as any).code).toBe('UNSUPPORTED_MEDIA_TYPE');
      }
    }
  });
  test('rejects MIME/extension mismatch', () => {
    try {
      validateUpload({ name: 'photo.jpg', type: 'application/pdf', size: 10 });
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as any).code).toBe('UNSUPPORTED_MEDIA_TYPE');
    }
  });
  test('safeFileName strips paths and traversal', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('C:\\Windows\\evil.exe')).toBe('evil.exe');
    expect(safeFileName('a/b/report final.pdf')).toBe('report-final.pdf');
    expect(safeFileName('.hidden')).toBe('_hidden');
    expect(safeFileName('')).toBe('file');
  });
});

/* ── Bikram Sambat calendar ─────────────────────────────────── */
describe('Bikram Sambat conversion', () => {
  test('known anchors', () => {
    expect(adToBs({ year: 2025, month: 11, day: 18 })).toEqual({ year: 2082, month: 8, day: 2 });
    expect(adToBs({ year: 2025, month: 1, day: 1 })).toEqual({ year: 2081, month: 9, day: 17 });
    expect(adToBs({ year: 2024, month: 4, day: 13 })).toEqual({ year: 2081, month: 1, day: 1 });
  });
  test('adToBs ↔ bsToAd round-trips for 200 sampled days (in supported range)', () => {
    const base = Date.UTC(2024, 0, 1);
    for (let i = 0; i < 200; i++) {
      const d = new Date(base + i * 5 * 86_400_000);
      const ad = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
      const bs = adToBs(ad);
      expect(bs.month).toBeGreaterThanOrEqual(1);
      expect(bs.month).toBeLessThanOrEqual(12);
      expect(bs.year).toBeGreaterThanOrEqual(BS_YEAR_MIN);
      expect(bs.year).toBeLessThanOrEqual(BS_YEAR_MAX);
      expect(bsToAd(bs)).toEqual(ad);
    }
  });
  test('todayBs is sane and formats with Nepali digits', () => {
    const bs = todayBs();
    expect(bs.year).toBeGreaterThanOrEqual(2082);
    expect(formatBsFull(bs)).toMatch(/साल/);
    expect(formatBsFull(bs, true)).toMatch(/[\u0966-\u096F]/); // Devanagari digits
  });
  test('toNepaliDigits converts ASCII → Devanagari', () => {
    expect(toNepaliDigits(428)).toBe('४२८');
    expect(toNepaliDigits('2082/08/02')).toBe('२०८२/०८/०२');
  });
});

/* ── billing math ───────────────────────────────────────────── */
describe('subscription pricing math', () => {
  const plan = {
    id: 'p1',
    slug: 'pro',
    name_json: '{}',
    tagline_json: null,
    badge_json: null,
    price_daily: 100,
    price_weekly: 600,
    price_monthly: 1500,
    price_yearly: 14400,
    quota_json: null,
    features_json: '[]',
    excluded_json: '[]',
    is_active: 1,
    sort_order: 0,
    unlimited_usage: 0
  } as any;
  test('priceForPeriod picks the right column', () => {
    expect(priceForPeriod(plan, 'daily')).toBe(100);
    expect(priceForPeriod(plan, 'weekly')).toBe(600);
    expect(priceForPeriod(plan, 'monthly')).toBe(1500);
    expect(priceForPeriod(plan, 'yearly')).toBe(14400);
    expect(priceForPeriod(plan, 'unknown' as any)).toBe(0);
  });
  test('addPeriod adds calendar-correct durations', () => {
    const d = new Date('2026-01-15T00:00:00Z');
    expect(addPeriod(d, 'daily').toISOString()).toBe('2026-01-16T00:00:00.000Z');
    expect(addPeriod(d, 'weekly').toISOString()).toBe('2026-01-22T00:00:00.000Z');
    expect(addPeriod(d, 'monthly').toISOString()).toBe('2026-02-15T00:00:00.000Z');
    expect(addPeriod(d, 'yearly').toISOString()).toBe('2027-01-15T00:00:00.000Z');
    expect(addPeriod(d, 'monthly', 30).toISOString()).toBe('2026-02-14T00:00:00.000Z'); /* explicit duration wins */
  });
  test('couponDiscount applies percent and fixed amounts (capped at amount)', () => {
    expect(couponDiscount({ discount_type: 'percent', value: 10 } as any, 1000)).toBe(100);
    expect(couponDiscount({ discount_type: 'percent', value: 50 } as any, 1000)).toBe(500);
    expect(couponDiscount({ discount_type: 'fixed', value: 150 } as any, 1000)).toBe(150);
    expect(couponDiscount({ discount_type: 'fixed', value: 9999 } as any, 500)).toBe(500);
  });
  test('planLimits merges over free defaults', () => {
    const { limits, unlimited } = planLimits({ ...plan, limits_json: '{"advanced_monthly":40,"seats":3}', unlimited_usage: 0 } as any);
    expect(limits.advanced_monthly).toBe(40);
    expect(limits.seats).toBe(3);
    expect(limits.free_daily).toBe(DEFAULT_FREE_LIMITS.free_daily);
    expect(unlimited).toBe(false);
  });
});

/* ── payment simulator signatures ───────────────────────────── */
describe('simulator webhook signature (HMAC-SHA256)', () => {
  const env = { BOOTSTRAP_TOKEN: 'test-secret' };
  test('deterministic and independently verifiable', async () => {
    const sig = await simulatorSignature(env, 'txn-1', 'success', 1500);
    expect(sig).toHaveLength(44); // base64 of 32 bytes
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('test-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('txn-1|success|1500'));
    expect(btoa(String.fromCharCode(...new Uint8Array(mac)))).toBe(sig);
  });
  test('changes with every component', async () => {
    const a = await simulatorSignature(env, 'txn-1', 'success', 1500);
    expect(await simulatorSignature(env, 'txn-2', 'success', 1500)).not.toBe(a);
    expect(await simulatorSignature(env, 'txn-1', 'failed', 1500)).not.toBe(a);
    expect(await simulatorSignature(env, 'txn-1', 'success', 1501)).not.toBe(a);
  });
});

/* ── footer topic pages (Company + Legal & Support) ─────────── */
describe('footer topic pages content', () => {
  const expected = ['about', 'careers', 'partners', 'press', 'terms', 'privacy', 'refund', 'data', 'support'];
  test('all nine footer topic slugs are defined', () => {
    expect(FOOTER_TOPIC_PAGES.map((p) => p.slug)).toEqual(expected);
    for (const slug of expected) expect(getFooterTopicPage(slug)?.slug).toBe(slug);
    expect(getFooterTopicPage('blog')).toBeUndefined();
  });
  test('every page and section is bilingual and non-empty', () => {
    for (const p of FOOTER_TOPIC_PAGES) {
      expect(p.title.en.trim().length).toBeGreaterThan(0);
      expect(p.title.ne.trim().length).toBeGreaterThan(0);
      expect(p.seoTitle.length).toBeGreaterThan(10);
      expect(p.seoDescription.length).toBeGreaterThan(30);
      expect(p.sections.length).toBeGreaterThanOrEqual(4);
      const keys = new Set(p.sections.map((s) => s.key));
      expect(keys.size).toBe(p.sections.length);
      for (const s of p.sections) {
        for (const side of [s.title.en, s.title.ne, s.body.en, s.body.ne]) {
          expect(side.trim().length).toBeGreaterThan(0);
        }
        expect(s.body.en).not.toBe(s.body.ne);
      }
    }
  });
  test('contact details use the updated address, email and phone', () => {
    const all = JSON.stringify(FOOTER_TOPIC_PAGES);
    expect(all).toContain('Chabahil-07, Kathmandu');
    expect(all).toContain('चाबहिल-०७, काठमाडौँ');
    expect(all).toContain('Shree Laxmi Prem Associates Pvt. Ltd.');
    expect(all).toContain('support@ekagajsetu.com');
    expect(all).toContain('+977-9863194761');
    expect(all).toContain('+९७७-९८६३१९४७६१');
    expect(all).not.toContain('Putalisadak');
    expect(all).not.toContain('पुतलीसडक');
    expect(all).not.toContain('support@kagajsetu.np');
    expect(all).not.toContain('5912044');
    expect(all).not.toContain('५९१२०४४');
  });
});
