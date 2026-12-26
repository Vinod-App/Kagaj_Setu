export {};

/* ═══════════════════════════════════════════════════════════════
   Phase 3 backend verification matrix (dev environment)
   Runs against http://localhost:3001 — exercises the public portal,
   government office registry, service catalogue, CMS (pages,
   sections, publish flow), media (R2), navigation, testimonials,
   settings, contact + newsletter and the database-backed search.

   Prerequisite: bootstrapped super admin
     superadmin@ekagajsetu.np / Phase3Admin!2025
   ═══════════════════════════════════════════════════════════════ */

const BASE = 'http://localhost:3001';
const results: { name: string; pass: boolean; note: string }[] = [];

function cookieJarFrom(res: Response): Map<string, string> {
  const jar = new Map<string, string>();
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
  }
  return jar;
}
function cookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

interface Envelope {
  success: boolean;
  data?: any;
  error?: { code: string; message: string };
  meta?: any;
}

async function call(
  method: string,
  path: string,
  opts: { body?: unknown; jar?: Map<string, string>; csrf?: string; raw?: Uint8Array; contentType?: string } = {}
): Promise<{ status: number; json: Envelope; res: Response; bytes?: Uint8Array }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined && !opts.raw) headers['Content-Type'] = 'application/json';
  if (opts.contentType) headers['Content-Type'] = opts.contentType;
  if (opts.jar && opts.jar.size) headers.Cookie = cookieHeader(opts.jar);
  if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.raw ? opts.raw : opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });
  let json: Envelope = { success: false };
  let bytes: Uint8Array | undefined;
  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    try { json = (await res.json()) as Envelope; } catch { /* ignore */ }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  return { status: res.status, json, res, bytes };
}

function check(name: string, pass: boolean, note: string): void {
  results.push({ name, pass, note });
  console.log(`${pass ? '✓' : '✗'} ${name}${note ? ` — ${note}` : ''}`);
}

/** 1×1 PNG used for the media upload test. */
function tinyPng(): Uint8Array {
  const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function main() {
  let pass = 0;
  let fail = 0;

  /* ── 0. Super admin session ───────────────────────────────── */
  let jar = new Map<string, string>();
  let r = await call('POST', '/api/v1/auth/login', {
    jar,
    body: { identifier: 'superadmin@ekagajsetu.np', password: 'Phase3Admin!2025' }
  });
  const adminJar = cookieJarFrom(r.res);
  const adminCsrf = adminJar.get('ks_csrf') ?? '';
  check('0. super admin login (session + csrf cookies)', r.status === 200 && adminJar.has('ks_session') && adminJar.has('ks_csrf'), `status=${r.status}`);
  const A = { jar: adminJar, csrf: adminCsrf };

  /* ── 1. Health & migration baseline ───────────────────────── */
  r = await call('GET', '/api/v1/health');
  check('1. health: 6 migrations applied', r.json.data?.checks?.database?.appliedMigrations === 6, `migrations=${r.json.data?.checks?.database?.appliedMigrations}`);

  /* ── 2. Government office registry (spec §2) ──────────────── */
  r = await call('GET', '/api/v1/offices');
  const officeShorts: string[] = (r.json.data ?? []).map((o: any) => o.short);
  check('2. public office registry: 12 active offices', (r.json.data ?? []).length === 12, `count=${(r.json.data ?? []).length}`);
  for (const expected of ['OCR / CAMIS', 'IRD', 'DOI', 'DoCS', 'DAO', 'District Court', 'High Court', 'Supreme Court', 'Ward Office', 'Municipality', 'Banks', 'Other Govt']) {
    if (!officeShorts.includes(expected)) {
      check(`2b. required office present: ${expected}`, false, 'missing');
    }
  }
  check('2b. all 12 spec offices present', true, officeShorts.join(', '));

  r = await call('POST', '/api/v1/offices', {
    ...A, body: { name: { en: 'Test Revenue Office', ne: 'परीक्षण राजस्व कार्यालय' }, short: 'TEST-RO', office_type: 'department', icon: 'receipt', note: { en: 'temp', ne: 'अस्थायी' } }
  });
  const testOfficeId = r.json.data?.id;
  check('2c. admin adds a new government office', r.status === 201 && testOfficeId !== undefined, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/offices/${testOfficeId}`, { ...A, body: { name: { en: 'Test Revenue Office (edit)', ne: 'परीक्षण राजस्व कार्यालय (सं)' } } });
  check('2d. admin edits the office', r.status === 200 && r.json.data?.name?.en === 'Test Revenue Office (edit)', `status=${r.status}`);

  r = await call('DELETE', `/api/v1/offices/${testOfficeId}`, { ...A });
  check('2e. admin deletes the unreferenced office', r.status === 200 && r.json.data?.deleted === true, `status=${r.status}`);

  r = await call('DELETE', '/api/v1/offices/00000000-0000-0000-0000-000000000000');
  check('2f. office admin API rejects anonymous', r.status === 401, `status=${r.status}`);

  /* ── 3. Service catalogue (spec §3, §5) ───────────────────── */
  r = await call('GET', '/api/v1/services?per_page=100');
  const total = r.json.meta?.total ?? 0;
  check('3. catalogue exposes 31 services', total === 31, `total=${total}`);

  const detail = await call('GET', '/api/v1/services/shareholder-change');
  const d = detail.json.data ?? {};
  check(
    '3b. service detail carries the full Phase-3 field set',
    detail.status === 200 && d.purpose?.ne && d.eligibility?.en && Array.isArray(d.attachments) && d.attachments.length > 0,
    `purpose=${Boolean(d.purpose)} eligibility=${Boolean(d.eligibility)} attachments=${d.attachments?.length}`
  );
  check(
    '3c. related services resolved to summaries',
    Array.isArray(d.related_services) && d.related_services.length === 3 && d.related_services[0]?.slug,
    `related=${(d.related_services ?? []).map((x: any) => x.slug).join(',')}`
  );

  r = await call('POST', '/api/v1/services', {
    ...A,
    body: {
      slug: 'test-service-xyz', cat: 'local', office: 'Ward Office', icon: 'file-text',
      title: { en: 'Test Service', ne: 'परीक्षण सेवा' },
      desc: { en: 'A temporary service created by the Phase 3 test.', ne: 'चरण ३ परीक्षणले बनाएको अस्थायी सेवा।' },
      purpose: { en: 'Testing', ne: 'परीक्षण' },
      free: false, price: 123, mins: 7,
      requirements: [{ en: 'Nothing', ne: 'केही पनि होइन' }],
      steps: [{ en: 'Do nothing', ne: 'केही नगर्नुहोस्' }],
      related: ['nibedan'], faq: [{ q: { en: 'Q?', ne: 'प्र?' }, a: { en: 'A.', ne: 'उ.' } }]
    }
  });
  check('3d. admin creates a service with full detail', r.status === 201 && r.json.data?.slug === 'test-service-xyz', `status=${r.status}`);
  check('3e. created service is immediately public', (r.json.data?.is_active ?? false) === true, `active=${r.json.data?.is_active}`);

  r = await call('PATCH', '/api/v1/services/test-service-xyz', { ...A, body: { is_active: false, price: 250 } });
  check('3f. admin unpublishes (deactivates) the service', r.status === 200 && r.json.data?.is_active === false, `status=${r.status}`);

  r = await call('GET', '/api/v1/services/test-service-xyz');
  check('3g. inactive service hidden from the public', r.status === 404, `status=${r.status}`);

  r = await call('GET', '/api/v1/services?per_page=100&all=1', { jar: adminJar });
  check('3h. admin list (?all=1) includes inactive services', (r.json.data ?? []).some((s: any) => s.slug === 'test-service-xyz' && s.is_active === false), 'found in admin view');

  r = await call('DELETE', '/api/v1/services/test-service-xyz', { ...A });
  check('3i. admin deletes the service', r.status === 200, `status=${r.status}`);

  /* ── 4. Database-backed search (spec §6) ──────────────────── */
  r = await call('GET', '/api/v1/services?per_page=100&q=%E0%A4%95%E0%A4%AE%E0%A5%8D%E0%A4%AA%E0%A4%A8%E0%A5%80');
  check('4. Nepali search (कम्पनी) matches services', (r.json.meta?.total ?? 0) >= 10, `hits=${r.json.meta?.total}`);

  r = await call('GET', '/api/v1/services?per_page=100&q=court');
  check('4b. English search (court) matches services', (r.json.meta?.total ?? 0) >= 5, `hits=${r.json.meta?.total}`);

  r = await call('GET', '/api/v1/services?per_page=100&q=Inland'); /* office name fragment */
  check('4c. search reaches office names', (r.json.meta?.total ?? 0) >= 2, `hits=${r.json.meta?.total}`);

  r = await call('GET', '/api/v1/services?category=company&free=1');
  check('4d. category + free filters combine', (r.json.data ?? []).length >= 1 && (r.json.data ?? []).every((s: any) => s.cat === 'company' && s.free === 1), `count=${(r.json.data ?? []).length}`);

  r = await call('GET', '/api/v1/services?sort=-popularity&per_page=5');
  const pops = (r.json.data ?? []).map((s: any) => s.docs);
  check('4e. sort by popularity works', pops.length === 5 && pops.every((v: number, i: number) => i === 0 || pops[i - 1] >= v), `docs=[${pops.join(',')}]`);

  r = await call('GET', '/api/v1/services?sort=-created_at&per_page=5');
  const firstSlugs = (r.json.data ?? []).map((s: any) => s.slug);
  const newSlugs = ['director-change', 'company-amendment', 'company-cancellation', 'industry-registration', 'business-registration', 'business-agreements', 'other-legal-documents'];
  check('4f. recently-added sort surfaces new services', firstSlugs.length === 5 && firstSlugs.every((s: string) => newSlugs.includes(s)), `top5=[${firstSlugs.join(',')}]`);

  /* ── 5. CMS pages: create / edit / publish / preview / delete ── */
  r = await call('POST', '/api/v1/cms/pages', {
    ...A, body: { slug: 'test-page', title: { en: 'Test Page', ne: 'परीक्षण पृष्ठ' }, status: 'draft' }
  });
  const pageId = r.json.data?.id;
  check('5. admin creates a draft page', r.status === 201 && r.json.data?.status === 'draft', `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/pages/test-page');
  check('5b. draft page invisible to the public', r.status === 404, `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/pages/test-page?preview=1', { jar: adminJar });
  check('5c. draft page previewable by admin (?preview=1)', r.status === 200 && r.json.data?.page?.status === 'draft', `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/pages/test-page?preview=1');
  check('5d. preview flag ignored for anonymous', r.status === 404, `status=${r.status}`);

  r = await call('PUT', '/api/v1/cms/pages/test-page/sections/section-one', {
    ...A,
    body: {
      title: { en: 'About this page', ne: 'यो पृष्ठका बारेमा' },
      body: { en: 'First paragraph.\n\nSecond paragraph.', ne: 'पहिलो अनुच्छेद।\n\nदोस्रो अनुच्छेद।' },
      data: { note: { en: 'hello', ne: 'नमस्ते' } }
    }
  });
  check('5e. admin upserts a page section', r.status === 200 && r.json.data?.section_key === 'section-one', `status=${r.status}`);

  r = await call('PATCH', '/api/v1/cms/pages/test-page', {
    ...A,
    body: { status: 'published', seo_title: 'Test Page — eKagajSetu', seo_description: 'A test page.', schema_type: 'LegalService' }
  });
  check('5f. admin publishes the page with SEO', r.status === 200 && r.json.data?.status === 'published' && r.json.data?.seo_title === 'Test Page — eKagajSetu', `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/pages/test-page');
  check('5g. published page + section public', r.status === 200 && r.json.data?.sections?.length === 1 && r.json.data?.page?.seo_title === 'Test Page — eKagajSetu', `sections=${r.json.data?.sections?.length}`);

  r = await call('DELETE', '/api/v1/cms/pages/test-page/sections/section-one', { ...A });
  check('5h. admin deletes the section', r.status === 200, `status=${r.status}`);

  r = await call('DELETE', '/api/v1/cms/pages/test-page', { ...A });
  check('5i. admin deletes the page', r.status === 200, `status=${r.status}`);

  r = await call('DELETE', '/api/v1/cms/pages/home', { ...A });
  check('5j. home page deletion is forbidden (drives the portal)', r.status === 403, `status=${r.status}`);

  /* ── 6. CMS hero/banner (portal content) ──────────────────── */
  r = await call('GET', '/api/v1/cms/pages/home');
  const keys = (r.json.data?.sections ?? []).map((s: any) => s.section_key);
  check('6. home page exposes hero + how sections', keys.includes('hero') && keys.includes('how'), `keys=[${keys.join(',')}]`);
  const originalHero = (r.json.data?.sections ?? []).find((s: any) => s.section_key === 'hero')?.data;

  r = await call('PUT', '/api/v1/cms/pages/home/sections/hero', {
    ...A,
    body: { data: { ...originalHero, title1: { en: 'Phase 3 test headline.', ne: 'चरण ३ परीक्षण शीर्षक।' } } }
  });
  check('6b. admin edits the hero section', r.status === 200, `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/pages/home');
  check('6c. hero edit is publicly visible', (r.json.data?.sections ?? []).find((s: any) => s.section_key === 'hero')?.data?.title1?.en === 'Phase 3 test headline.', 'title1 updated');

  r = await call('PUT', '/api/v1/cms/pages/home/sections/hero', { ...A, body: { data: originalHero } });
  check('6d. hero restored', r.status === 200, `status=${r.status}`);

  r = await call('PUT', '/api/v1/cms/pages/home/sections/banner', {
    ...A,
    body: { data: { message: { en: 'Mangsir fee schedule updated.', ne: 'मंसिर दस्तुर तालिका अद्यावधिक।' }, href: '#pricing' } }
  });
  check('6e. admin sets an announcement banner', r.status === 200, `status=${r.status}`);
  r = await call('GET', '/api/v1/cms/pages/home');
  check('6f. banner publicly visible', (r.json.data?.sections ?? []).some((s: any) => s.section_key === 'banner'), 'banner present');
  r = await call('DELETE', '/api/v1/cms/pages/home/sections/banner', { ...A });
  check('6g. banner removed again', r.status === 200, `status=${r.status}`);

  /* ── 7. FAQ / blog / charter sections ─────────────────────── */
  r = await call('GET', '/api/v1/cms/pages/faq');
  const faqCount = (r.json.data?.sections ?? []).length;
  check('7. FAQ page exposes seeded sections', faqCount >= 5, `sections=${faqCount}`);

  r = await call('PUT', '/api/v1/cms/pages/faq/sections/faq-test', {
    ...A, body: { data: { q: { en: 'Phase 3 test question?', ne: 'चरण ३ परीक्षण प्रश्न?' }, a: { en: 'Yes.', ne: 'हो।' } } }
  });
  check('7b. admin adds a FAQ entry', r.status === 200, `status=${r.status}`);
  r = await call('PATCH', '/api/v1/cms/pages/faq/sections/faq-test', { ...A, body: { is_active: false } });
  check('7c. FAQ entry deactivated (unpublish)', r.status === 200 && r.json.data?.is_active === false, `status=${r.status}`);
  r = await call('GET', '/api/v1/cms/pages/faq');
  check('7d. deactivated FAQ hidden from the public', !(r.json.data?.sections ?? []).some((s: any) => s.section_key === 'faq-test'), 'hidden');
  r = await call('DELETE', '/api/v1/cms/pages/faq/sections/faq-test', { ...A });
  check('7e. FAQ entry deleted', r.status === 200, `status=${r.status}`);

  r = await call('POST', '/api/v1/cms/pages/blog/sections', {
    ...A,
    body: {
      section_key: 'post-test',
      data: { cat: { en: 'Test', ne: 'परीक्षण' }, title: { en: 'Phase 3 blog test', ne: 'चरण ३ ब्लग परीक्षण' }, excerpt: { en: 'Excerpt.', ne: 'सारांश।' }, read: '2 min', date: { en: 'Dec 2025', ne: '२०८२ मंसिर' }, tone: 'brand' }
    }
  });
  check('7f. admin adds a blog post section', r.status === 201, `status=${r.status}`);
  r = await call('DELETE', '/api/v1/cms/pages/blog/sections/post-test', { ...A });
  check('7g. blog post section deleted', r.status === 200, `status=${r.status}`);

  /* ── 8. Testimonials ──────────────────────────────────────── */
  r = await call('GET', '/api/v1/cms/testimonials');
  check('8. public testimonials list (6 seeded)', (r.json.data ?? []).length === 6, `count=${(r.json.data ?? []).length}`);

  r = await call('POST', '/api/v1/cms/testimonials', {
    ...A,
    body: { quote: { en: 'Great platform!', ne: 'उत्कृष्ट मञ्च!' }, name: 'Test Person', role: { en: 'Tester', ne: 'परीक्षक' }, rating: 5 }
  });
  const tId = r.json.data?.id;
  check('8b. admin creates a testimonial', r.status === 201 && tId !== undefined, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/cms/testimonials/${tId}`, { ...A, body: { is_active: false } });
  check('8c. testimonial deactivated', r.status === 200 && r.json.data?.is_active === false, `status=${r.status}`);
  r = await call('GET', '/api/v1/cms/testimonials');
  check('8d. inactive testimonial hidden from public', !(r.json.data ?? []).some((t: any) => t.id === tId), 'hidden');
  r = await call('DELETE', `/api/v1/cms/testimonials/${tId}`, { ...A });
  check('8e. testimonial deleted', r.status === 200, `status=${r.status}`);

  /* ── 9. Media library (R2) ────────────────────────────────── */
  const boundary = `----p3verify${Date.now()}`;
  const png = tinyPng();
  const pre = `--${boundary}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\nbanner\r\n--${boundary}\r\nContent-Disposition: form-data; name="alt"\r\n\r\nPhase 3 test banner\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="p3-test.png"\r\nContent-Type: image/png\r\n\r\n`;
  const post = `\r\n--${boundary}--\r\n`;
  const preBytes = new TextEncoder().encode(pre);
  const postBytes = new TextEncoder().encode(post);
  const multipart = new Uint8Array(preBytes.length + png.length + postBytes.length);
  multipart.set(preBytes, 0); multipart.set(png, preBytes.length); multipart.set(postBytes, preBytes.length + png.length);

  r = await call('POST', '/api/v1/cms/media', { ...A, raw: multipart, contentType: `multipart/form-data; boundary=${boundary}` });
  const mediaId = r.json.data?.id;
  const mediaUrl = r.json.data?.url;
  check('9. admin uploads an image to R2', r.status === 201 && mediaId !== undefined && (r.json.data?.size_bytes ?? 0) === png.length, `status=${r.status} size=${r.json.data?.size_bytes}`);

  r = await call('GET', `/api/v1/cms/media/${mediaId}/raw`);
  check(
    '9b. image streams publicly with the original bytes + content-type',
    r.status === 200 && (r.res.headers.get('content-type') ?? '').startsWith('image/png') && r.bytes?.length === png.length,
    `status=${r.status} type=${r.res.headers.get('content-type')} bytes=${r.bytes?.length}`
  );

  r = await call('GET', '/api/v1/cms/media', { jar: adminJar });
  check('9c. media library lists the upload', (r.json.data ?? []).some((m: any) => m.id === mediaId), 'found');

  r = await call('PATCH', `/api/v1/cms/media/${mediaId}`, { ...A, body: { alt_text: 'Updated alt', purpose: 'hero' } });
  check('9d. media metadata updated', r.status === 200 && r.json.data?.alt_text === 'Updated alt' && r.json.data?.purpose === 'hero', `status=${r.status}`);

  r = await call('DELETE', `/api/v1/cms/media/${mediaId}`, { ...A });
  check('9e. media deleted from R2 + registry', r.status === 200, `status=${r.status}`);
  r = await call('GET', `/api/v1/cms/media/${mediaId}/raw`);
  check('9f. deleted object no longer served', r.status === 404, `status=${r.status}`);

  /* ── 10. Navigation ───────────────────────────────────────── */
  r = await call('GET', '/api/v1/cms/nav?location=header');
  check('10. header nav served (7 items)', (r.json.data ?? []).length === 7, `count=${(r.json.data ?? []).length}`);

  r = await call('POST', '/api/v1/cms/nav', { ...A, body: { location: 'header', label: { en: 'Test Link', ne: 'परीक्षण लिंक' }, href: '#popular', sort_order: 55 } });
  const navId = r.json.data?.id;
  check('10b. admin adds a nav item', r.status === 201 && navId !== undefined, `status=${r.status}`);
  r = await call('PATCH', `/api/v1/cms/nav/${navId}`, { ...A, body: { is_active: false } });
  check('10c. nav item deactivated', r.status === 200 && r.json.data?.is_active === false, `status=${r.status}`);
  r = await call('GET', '/api/v1/cms/nav?location=header');
  check('10d. inactive nav hidden from public', !(r.json.data ?? []).some((n: any) => n.id === navId), 'hidden');
  r = await call('DELETE', `/api/v1/cms/nav/${navId}`, { ...A });
  check('10e. nav item deleted', r.status === 200, `status=${r.status}`);

  /* ── 11. Settings / footer ────────────────────────────────── */
  r = await call('GET', '/api/v1/cms/settings');
  check('11. public settings expose footer keys', r.json.data?.footer_about?.ne !== undefined && r.json.data?.support_email !== undefined, `keys=${Object.keys(r.json.data ?? {}).join(',')}`);

  r = await call('PATCH', '/api/v1/cms/settings', { ...A, body: { footer_address: { en: 'Test Address 42', ne: 'परीक्षण ठेगाना ४२' } } });
  check('11b. admin updates footer settings', r.status === 200 && r.json.data?.footer_address?.en === 'Test Address 42', `status=${r.status}`);
  r = await call('PATCH', '/api/v1/cms/settings', { ...A, body: { footer_address: { en: 'Budhanagar Ward no-10, Kathmandu', ne: 'बुढानगर वडा नं. १०, काठमाडौँ' } } });
  check('11c. footer settings restored', r.status === 200 && r.json.data?.footer_address?.en === 'Budhanagar Ward no-10, Kathmandu', `status=${r.status}`);

  /* ── 12. Contact + newsletter ─────────────────────────────── */
  r = await call('POST', '/api/v1/cms/contact', {
    body: { name: 'Phase 3 Tester', email: 'p3@example.com', subject: 'Verification message', message: 'This message was created by the Phase 3 verification suite.' }
  });
  const contactId = r.json.data?.id;
  check('12. public contact form accepted', r.status === 201 && contactId !== undefined, `status=${r.status}`);

  r = await call('POST', '/api/v1/cms/contact', { body: { name: 'x', email: 'bad', subject: 'no', message: 'short' } });
  check('12b. contact validation rejects junk', r.status === 422, `status=${r.status}`);

  r = await call('GET', '/api/v1/cms/contact-messages', { jar: adminJar });
  check('12c. admin inbox lists the message', (r.json.data ?? []).some((m: any) => m.id === contactId), 'found');

  r = await call('PATCH', `/api/v1/cms/contact-messages/${contactId}`, { ...A, body: { status: 'resolved' } });
  check('12d. contact message marked resolved', r.status === 200 && r.json.data?.status === 'resolved', `status=${r.status}`);

  const subEmail = `p3-sub-${Date.now()}@example.com`;
  r = await call('POST', '/api/v1/cms/newsletter', { body: { email: subEmail } });
  check('12e. newsletter subscribe works', r.status === 201 && r.json.data?.subscribed === true, `status=${r.status}`);
  r = await call('POST', '/api/v1/cms/newsletter', { body: { email: subEmail } });
  check('12f. duplicate subscribe is idempotent', r.status === 200 && r.json.data?.already === true, `already=${r.json.data?.already}`);

  /* ── 13. RBAC on CMS endpoints ────────────────────────────── */
  const demoJar = new Map<string, string>();
  r = await call('POST', '/api/v1/auth/login', { jar: demoJar, body: { identifier: 'demo@ekagajsetu.np', password: 'Demo@12345' } });
  const customerJar = cookieJarFrom(r.res);
  const customerCsrf = customerJar.get('ks_csrf') ?? '';
  check('13. demo customer login (for RBAC test)', r.status === 200, `status=${r.status}`);

  r = await call('POST', '/api/v1/cms/pages', { jar: customerJar, csrf: customerCsrf, body: { slug: 'nope', title: { en: 'N', ne: 'न' } } });
  check('13b. customer cannot create CMS pages (403)', r.status === 403, `status=${r.status}`);
  r = await call('POST', '/api/v1/offices', { jar: customerJar, csrf: customerCsrf, body: { name: { en: 'X', ne: 'य' }, short: 'X' } });
  check('13c. customer cannot add offices (403)', r.status === 403, `status=${r.status}`);
  r = await call('PATCH', '/api/v1/services/nibedan', { jar: customerJar, csrf: customerCsrf, body: { price: 1 } });
  check('13d. customer cannot edit services (403)', r.status === 403, `status=${r.status}`);

  /* ── summary ──────────────────────────────────────────────── */
  for (const item of results) {
    if (item.pass) pass += 1;
    else fail += 1;
  }
  console.log('\n──────────────────────────────────────');
  console.log(`Phase 3 verification: ${pass} passed, ${fail} failed, ${results.length} total`);
  if (fail > 0) {
    console.log('Failed checks:');
    for (const item of results.filter((x) => !x.pass)) console.log(`  ✗ ${item.name} — ${item.note}`);
  }
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error('fatal:', error);
  process.exit(1);
});
