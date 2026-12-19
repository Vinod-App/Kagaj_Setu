export {};

/* ═══════════════════════════════════════════════════════════════
   Phase 5 verification matrix (dev environment)
   Runs against http://localhost:3001 — exercises:

     §1 multiple company management (add/edit/view/archive/restore,
        capital structure, fiscal year)
     §2 shareholder management (add/edit/soft-remove, share %,
        share counts, certificates, TRANSFER HISTORY — records
        preserved, never overwritten)
     §3 director management (appointment/removal dates, position,
        contact, identity, director history)
     §4 company document repository (typed categories, upload,
        download, generated documents)
     §5 government process management (10-stage company
        registration template, milestones, status updates,
        responsible user, attachments, notes, deadline, reminders,
        timeline, history)
     §6 compliance + reminders (manual tasks, state computation,
        rule-based generation, admin rule CRUD, non-admin rejected)
     §8 data security (cross-user access restrictions)
     §8 audit logs for important actions

   Prerequisite: bootstrapped super admin
     superadmin@ekagajsetu.np / Phase3Admin!2025
   ═══════════════════════════════════════════════════════════════ */

const BASE = 'http://localhost:3001';
const results: { name: string; pass: boolean; note: string }[] = [];
const SECTION: { name: string; pass: number; fail: number }[] = [];

let currentSection = 'setup';
function section(name: string): void {
  currentSection = name;
  SECTION.push({ name, pass: 0, fail: 0 });
}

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
    body: opts.raw ? (opts.raw as unknown as Uint8Array & { buffer?: undefined }) : opts.body !== undefined ? JSON.stringify(opts.body) : undefined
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
  const s = SECTION[SECTION.length - 1];
  if (pass) s.pass++;
  else s.fail++;
  console.log(`${pass ? '✓' : '✗'} [${currentSection}] ${name}${note ? ` — ${note}` : ''}`);
}

const isoInDays = (d: number): string => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

/** Minimal valid PDF bytes. */
function tinyPdf(): Uint8Array {
  const s = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 99 99]>>endobj\nxref\n0 4\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n0\n%%EOF';
  return new TextEncoder().encode(s);
}
function tinyPng(): Uint8Array {
  const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function registerUser(label: string): Promise<{ jar: Map<string, string>; csrf: string; email: string; id: string }> {
  const email = `p5-${label}-${Date.now()}@example.com`;
  let jar = new Map<string, string>();
  let r = await call('POST', '/api/v1/auth/register', {
    jar,
    body: { email, password: 'Phase5Test!2025', full_name: `Phase5 ${label}`, account_type: 'company' }
  });
  jar = cookieJarFrom(r.res);
  const devToken = r.json.data?.dev_verification_token;
  if (devToken) await call('POST', '/api/v1/auth/verify-email', { body: { token: devToken } });
  r = await call('GET', '/api/v1/auth/me', { jar });
  return { jar, csrf: jar.get('ks_csrf') ?? '', email, id: r.json.data?.user?.id ?? '' };
}

async function main() {
  /* ══ 0. SETUP ══════════════════════════════════════════════ */
  section('setup');
  const A = await registerUser('owner');
  const B = await registerUser('stranger');
  check('0. two fresh users registered + verified', A.id !== '' && B.id !== '' && A.id !== B.id, `A=${A.id.slice(0, 8)} B=${B.id.slice(0, 8)}`);

  let r = await call('POST', '/api/v1/auth/login', { jar: new Map(), body: { identifier: 'superadmin@ekagajsetu.np', password: 'Phase3Admin!2025' } });
  const ADMIN = { jar: cookieJarFrom(r.res), csrf: '' };
  ADMIN.csrf = ADMIN.jar.get('ks_csrf') ?? '';
  check('0b. super admin session', r.status === 200, `status=${r.status}`);

  /* ══ 1. MULTIPLE COMPANY MANAGEMENT (spec §1) ═══════════════ */
  section('companies');
  r = await call('POST', '/api/v1/companies', {
    jar: A.jar, csrf: A.csrf,
    body: {
      name_en: 'Kanchenjunga Coffee Estates Pvt. Ltd.', name_ne: 'कन्चनजंघा कफी इस्टेट्स प्रा. लि.',
      registration_no: `OC-2083-11-01-${Math.floor(10000 + Math.random() * 89999)}`,
      pan_vat_no: '609881234', company_type: 'private',
      province: 'Koshi', district: 'Taplejung', municipality: 'Phungling Municipality', ward_no: 4,
      street_address: 'Suketar', incorporated_at: '2024-11-12',
      authorized_capital: 20_000_000, issued_capital: 12_000_000, paid_up_capital: 10_000_000,
      fiscal_year: '2083-84'
    }
  });
  const co1 = r.json.data;
  check('1a. create company 1 with full profile', r.status === 201 && co1?.fiscal_year === '2083-84' && co1?.paid_up_capital === 10_000_000,
    `status=${r.status} fy=${co1?.fiscal_year}`);

  r = await call('POST', '/api/v1/companies', {
    jar: A.jar, csrf: A.csrf,
    body: { name_en: 'Sagarmatha Digital Labs Pvt. Ltd.', name_ne: 'सगरमाथा डिजिटल ल्याब्स प्रा. लि.', pan_vat_no: '609885678', company_type: 'private' }
  });
  const co2 = r.json.data;
  check('1b. create company 2 (multiple companies per user)', r.status === 201 && co2?.id, `status=${r.status}`);
  check('1b2. fiscal year auto-computed when omitted', typeof co2?.fiscal_year === 'string' && co2.fiscal_year.length > 4, `fy=${co2?.fiscal_year}`);

  r = await call('GET', '/api/v1/companies?with_stats=1', { jar: A.jar });
  const listA = r.json.data ?? [];
  check('1c. list with stats: 2 active companies + counts', listA.length === 2 && listA[0].counts && 'health' in listA[0] && 'risk' in listA[0],
    `count=${listA.length} health=${listA[0]?.health}`);

  r = await call('POST', '/api/v1/companies', { jar: A.jar, csrf: A.csrf, body: { name_en: 'Dup Test', registration_no: co1.registration_no } });
  check('1d. duplicate registration number rejected', r.status === 409, `status=${r.status} code=${r.json.error?.code}`);

  r = await call('PATCH', `/api/v1/companies/${co1.id}`, { jar: A.jar, csrf: A.csrf, body: { name_en: 'Kanchenjunga Coffee Estates (Amended) Pvt. Ltd.', paid_up_capital: 15_000_000 } });
  check('1e. edit company (name + capital)', r.status === 200 && r.json.data?.name_en?.includes('Amended') && r.json.data?.paid_up_capital === 15_000_000, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${co1.id}`, { jar: A.jar });
  check('1f. view company profile persists', r.status === 200 && r.json.data?.authorized_capital === 20_000_000 && r.json.data?.name_ne?.includes('कन्चनजंघा'), `status=${r.status}`);

  r = await call('DELETE', `/api/v1/companies/${co2.id}`, { jar: A.jar, csrf: A.csrf });
  check('1g. archive company 2 (soft)', r.status === 200 && r.json.data?.status === 'archived', `status=${r.status}`);

  r = await call('GET', '/api/v1/companies?status=active', { jar: A.jar });
  check('1h. active list excludes archived', (r.json.data ?? []).length === 1, `active=${(r.json.data ?? []).length}`);

  r = await call('GET', '/api/v1/companies?status=archived', { jar: A.jar });
  check('1i. archived list shows it', (r.json.data ?? []).length === 1, `archived=${(r.json.data ?? []).length}`);

  r = await call('POST', `/api/v1/companies/${co2.id}/restore`, { jar: A.jar, csrf: A.csrf });
  check('1j. restore archived company', r.status === 200 && r.json.data?.status === 'active', `status=${r.status}`);

  /* ══ 2. SHAREHOLDER MANAGEMENT + TRANSFER HISTORY (spec §2) ══ */
  section('shareholders');
  const CO = co1.id;
  r = await call('POST', `/api/v1/companies/${CO}/shareholders`, {
    jar: A.jar, csrf: A.csrf,
    body: { full_name: 'Dawa Sherpa', citizenship_no: '10-01-80-01234', num_shares: 1000, share_value: 100, share_certificate_ref: 'SH-CERT-001', share_type: 'Ordinary' }
  });
  const sh1 = r.json.data;
  check('2a. add shareholder 1 (1000 shares + certificate)', r.status === 201 && sh1?.num_shares === 1000, `status=${r.status}`);

  r = await call('POST', `/api/v1/companies/${CO}/shareholders`, {
    jar: A.jar, csrf: A.csrf,
    body: { full_name: 'Nima Lama', citizenship_no: '10-01-82-05678', num_shares: 3000, share_value: 100, share_certificate_ref: 'SH-CERT-002' }
  });
  const sh2 = r.json.data;
  r = await call('POST', `/api/v1/companies/${CO}/shareholders`, {
    jar: A.jar, csrf: A.csrf,
    body: { full_name: 'Pemba Bhote', citizenship_no: '10-01-83-09012', num_shares: 6000, share_value: 100, share_certificate_ref: 'SH-CERT-003' }
  });
  const sh3 = r.json.data;
  check('2b. add shareholders 2 + 3 (multiple)', r.status === 201 && sh2?.id && sh3?.id, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders`, { jar: A.jar });
  const shareholders = r.json.data ?? [];
  const pctOk = shareholders.length === 3 && Math.abs(shareholders.find((s: any) => s.full_name === 'Pemba Bhote').share_percent - 60) < 0.01;
  check('2c. shareholding percentages auto-computed (10/30/60)', pctOk,
    `pcts=${shareholders.map((s: any) => s.share_percent).join('/')}`);

  r = await call('PATCH', `/api/v1/companies/${CO}/shareholders/${sh2.id}`, { jar: A.jar, csrf: A.csrf, body: { num_shares: 5000, share_certificate_ref: 'SH-CERT-002-AM' } });
  check('2d. edit shareholder share count', r.status === 200 && r.json.data?.num_shares === 5000, `status=${r.status}`);

  /* Transfer: existing receiver */
  r = await call('POST', `/api/v1/companies/${CO}/shareholders/${sh3.id}/transfer`, {
    jar: A.jar, csrf: A.csrf,
    body: { to_name: 'Nima Lama', num_shares: 2000, share_value: 150, share_certificate_ref: 'SH-TRF-2083-01', note: 'Sale deed registered', effective_date: isoInDays(-1) }
  });
  check('2e. transfer 2000 shares to existing shareholder', r.status === 200 && r.json.data?.transferred === 2000,
    `status=${r.status} nima=${r.json.data?.shareholders?.find((s: any) => s.full_name === 'Nima Lama')?.num_shares}`);

  r = await call('POST', `/api/v1/companies/${CO}/shareholders/${sh3.id}/transfer`, {
    jar: A.jar, csrf: A.csrf,
    body: { to_name: 'Tenzing Freshface', num_shares: 99_999 }
  });
  check('2f. over-transfer rejected', r.status === 422 && r.json.error?.code === 'VALIDATION_ERROR', `status=${r.status}`);

  /* Transfer to a NEW shareholder */
  r = await call('POST', `/api/v1/companies/${CO}/shareholders/${sh3.id}/transfer`, {
    jar: A.jar, csrf: A.csrf,
    body: { to_name: 'Ang Doma Sherpa', to_citizenship_no: '10-01-85-03456', num_shares: 500, share_certificate_ref: 'SH-TRF-2083-02' }
  });
  check('2g. transfer to new shareholder creates the receiver', r.status === 200, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders/history`, { jar: A.jar });
  const shHistory = r.json.data ?? [];
  const addedN = shHistory.filter((h: any) => h.event_type === 'added').length;
  const updatedN = shHistory.filter((h: any) => h.event_type === 'updated').length;
  const outN = shHistory.filter((h: any) => h.event_type === 'transferred_out').length;
  const inN = shHistory.filter((h: any) => h.event_type === 'transferred_in').length;
  check('2h. transfer history recorded on both sides (no overwrites)',
    addedN === 3 && updatedN === 1 && outN === 2 && inN === 2,
    `added=${addedN} updated=${updatedN} out=${outN} in=${inN}`);

  /* Soft remove with preserved history */
  r = await call('DELETE', `/api/v1/companies/${CO}/shareholders/${sh1.id}?reason=${encodeURIComponent('Sold all shares')}`, { jar: A.jar, csrf: A.csrf });
  check('2i. remove shareholder = soft remove', r.status === 200 && r.json.data?.status === 'removed' && r.json.data?.removed_reason === 'Sold all shares', `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders`, { jar: A.jar });
  const activeSh = r.json.data ?? [];
  check('2j. removed shareholder excluded from active list', !activeSh.some((s: any) => s.id === sh1.id), `active=${activeSh.length}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders?all=1`, { jar: A.jar });
  check('2k. removed shareholder still queryable (?all=1) — history intact', (r.json.data ?? []).some((s: any) => s.id === sh1.id && s.status === 'removed'), '');

  r = await call('GET', `/api/v1/companies/${CO}/shareholders/history`, { jar: A.jar });
  check('2l. removal appears in history (never overwritten)',
    (r.json.data ?? []).some((h: any) => h.event_type === 'removed' && h.full_name === 'Dawa Sherpa'), '');

  /* ══ 3. DIRECTOR MANAGEMENT + HISTORY (spec §3) ══════════════ */
  section('directors');
  r = await call('POST', `/api/v1/companies/${CO}/directors`, {
    jar: A.jar, csrf: A.csrf,
    body: { full_name: 'Dawa Sherpa', position: 'Chairman', citizenship_no: '10-01-80-01234', appointment_date: '2024-11-20', email: 'dawa@kanchencoffee.com.np', phone: '9841000111', address: 'Taplejung' }
  });
  const d1 = r.json.data;
  check('3a. appoint director (position, appointment, contact, identity)', r.status === 201 && d1?.position === 'Chairman' && d1?.email, `status=${r.status}`);

  r = await call('POST', `/api/v1/companies/${CO}/directors`, {
    jar: A.jar, csrf: A.csrf,
    body: { full_name: 'Nima Lama', position: 'Director', appointment_date: '2024-11-20' }
  });
  const d2 = r.json.data;
  check('3b. appoint second director', r.status === 201, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/companies/${CO}/directors/${d2.id}`, { jar: A.jar, csrf: A.csrf, body: { position: 'Managing Director', phone: '9841000222' } });
  check('3c. edit director (position + contact)', r.status === 200 && r.json.data?.position === 'Managing Director', `status=${r.status}`);

  r = await call('PATCH', `/api/v1/companies/${CO}/directors/${d2.id}`, { jar: A.jar, csrf: A.csrf, body: { resignation_date: isoInDays(-10) } });
  check('3d. resignation date recorded', r.status === 200 && r.json.data?.resignation_date, `status=${r.status}`);

  r = await call('DELETE', `/api/v1/companies/${CO}/directors/${d1.id}?removal_date=${isoInDays(-2)}&reason=${encodeURIComponent('Board resolution 2083-11-15')}`, { jar: A.jar, csrf: A.csrf });
  check('3e. remove director with removal date + reason (soft)', r.status === 200 && r.json.data?.status === 'removed' && r.json.data?.removal_date, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/directors/history`, { jar: A.jar });
  const dirHistory = r.json.data ?? [];
  const types = dirHistory.map((h: any) => h.event_type);
  check('3f. director history: appointed → updated → resigned → removed',
    types.includes('appointed') && types.includes('updated') && types.includes('resigned') && types.includes('removed'),
    `events=[${types.join(',')}]`);

  r = await call('GET', `/api/v1/companies/${CO}/directors`, { jar: A.jar });
  check('3g. removed director excluded from active board', !(r.json.data ?? []).some((d: any) => d.id === d1.id), `active=${(r.json.data ?? []).length}`);

  /* ══ 4. DOCUMENT REPOSITORY (spec §4) ════════════════════════ */
  section('documents');
  const pdfBytes = tinyPdf();
  async function uploadCompanyDoc(file: Blob, fileName: string, docType: string, who = A) {
    const fd = new FormData();
    fd.append('file', file, fileName);
    if (docType) fd.append('doc_type', docType);
    const res = await fetch(`${BASE}/api/v1/companies/${CO}/documents`, {
      method: 'POST',
      headers: { Cookie: cookieHeader(who.jar), 'X-CSRF-Token': who.csrf },
      body: fd
    });
    const json = (await res.json().catch(() => ({ success: false }))) as Envelope;
    return { status: res.status, json };
  }
  const moaBlob = new Blob([pdfBytes], { type: 'application/pdf' });
  const up1 = await uploadCompanyDoc(moaBlob, 'MOA-kanchenjunga.pdf', 'moa');
  check('4a. upload MOA (pdf) to repository', up1.status === 201 && up1.json.data?.doc_type === 'moa', `status=${up1.status}`);

  const panBlob = new Blob([tinyPng()], { type: 'image/png' });
  const up2 = await uploadCompanyDoc(panBlob, 'PAN-scan.png', 'pan');
  check('4b. upload PAN (png)', up2.status === 201 && up2.json.data?.doc_type === 'pan', `status=${up2.status}`);

  const badBlob = new Blob([new TextEncoder().encode('MZ fake exe')], { type: 'application/octet-stream' });
  const up3 = await uploadCompanyDoc(badBlob, 'virus.exe', 'other');
  check('4c. unsupported file type rejected (415)', up3.status === 415, `status=${up3.status} code=${up3.json.error?.code}`);

  r = await call('GET', `/api/v1/companies/${CO}/documents`, { jar: A.jar });
  const docs = r.json.data ?? [];
  check('4d. repository lists uploads', docs.length === 2, `docs=${docs.length}`);

  r = await call('GET', `/api/v1/companies/documents/${up1.json.data.id}/download`, { jar: A.jar });
  const roundTrip = r.bytes && r.bytes.length === pdfBytes.length && r.bytes[0] === 37 /* % */;
  check('4e. download returns the original bytes', r.status === 200 && Boolean(roundTrip), `status=${r.status} bytes=${r.bytes?.length}`);

  /* ══ 5. GOVERNMENT PROCESS MANAGEMENT (spec §5) ══════════════ */
  section('processes');
  r = await call('POST', '/api/v1/processes', {
    jar: A.jar, csrf: A.csrf,
    body: { title: 'Company Registration — Kanchenjunga Coffee', process_type: 'company_registration', company_id: CO, deadline: isoInDays(45) }
  });
  const proc = r.json.data;
  check('5a. create company_registration process', r.status === 201 && proc?.id, `status=${r.status}`);

  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: A.jar });
  const ms = r.json.data?.milestones ?? [];
  const expectedTitles = ['Information Collection', 'Name Reservation', 'Document Preparation', 'Document Review', 'Application Submission', 'Government Review', 'Correction Required', 'Approval', 'Certificate Received', 'Completed'];
  check('5b. 10-stage template created (spec example)',
    ms.length === 10 && ms.slice(0, 3).map((m: any) => m.title).join('|') === expectedTitles.slice(0, 3).join('|') && ms[9].title === 'Completed',
    `milestones=${ms.length}`);
  check('5b2. milestones are bilingual', ms[1]?.title_ne === 'नाम आरक्षण', `ne=${ms[1]?.title_ne}`);

  r = await call('POST', '/api/v1/processes', {
    jar: A.jar, csrf: A.csrf,
    body: { title: 'Custom workflow', process_type: 'general', milestones: [{ title: 'Step One' }, { title: 'Step Two', due_date: isoInDays(7) }] }
  });
  check('5c. create process with CUSTOM milestones', r.status === 201, `status=${r.status}`);
  const customProc = r.json.data;

  r = await call('GET', '/api/v1/processes', { jar: A.jar });
  const procList = r.json.data ?? [];
  check('5d. process list with company + progress', procList.length === 2 && procList.some((p: any) => p.company_name?.includes('Kanchenjunga')) && 'progress' in procList[0],
    `count=${procList.length}`);

  /* Edit: deadline + responsible user by email (user B — explicit authorization) */
  r = await call('PATCH', `/api/v1/processes/${proc.id}`, { jar: A.jar, csrf: A.csrf, body: { deadline: isoInDays(60), responsible_email: B.email } });
  check('5e. edit process: deadline + assign responsible user (by email)', r.status === 200 && r.json.data?.responsible_user_id === B.id, `status=${r.status}`);

  /* Milestone progression */
  r = await call('PATCH', `/api/v1/processes/${proc.id}/milestones/${ms[0].id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'done' } });
  check('5f. milestone 1 done', r.status === 200, `status=${r.status}`);
  r = await call('PATCH', `/api/v1/processes/${proc.id}/milestones/${ms[1].id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'done' } });
  r = await call('PATCH', `/api/v1/processes/${proc.id}/milestones/${ms[2].id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'in_progress' } });
  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: A.jar });
  check('5g. current_milestone_no advances (3 after 2 done)',
    r.json.data?.current_milestone_no === 3 && r.json.data?.progress?.done === 2, `current=${r.json.data?.current_milestone_no} done=${r.json.data?.progress?.done}`);

  /* Add milestone + note + attachment + reminder */
  r = await call('POST', `/api/v1/processes/${proc.id}/milestones`, { jar: A.jar, csrf: A.csrf, body: { title: 'Notarisation extra', title_ne: 'नोटरीकरण', due_date: isoInDays(5) } });
  check('5h. add custom milestone (no 11)', r.status === 201 && r.json.data?.milestone_no === 11, `status=${r.status}`);

  r = await call('POST', `/api/v1/processes/${proc.id}/notes`, { jar: A.jar, csrf: A.csrf, body: { note: 'OCR counter 3 requested a corrected citizenship copy.' } });
  check('5i. add process note', r.status === 201, `status=${r.status}`);

  const attRes = await fetch(`${BASE}/api/v1/processes/${proc.id}/attachments`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(A.jar), 'X-CSRF-Token': A.csrf },
    body: (() => { const fd = new FormData(); fd.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'ocr-receipt.pdf'); return fd; })()
  });
  const attJson = (await attRes.json()) as Envelope;
  check('5j. upload process attachment (R2)', attRes.status === 201 && attJson.data?.r2_key, `status=${attRes.status}`);

  r = await call('GET', `/api/v1/processes/attachments/${attJson.data.id}/download`, { jar: A.jar });
  check('5k. download process attachment', r.status === 200 && r.bytes?.length === pdfBytes.length, `status=${r.status}`);

  r = await call('POST', `/api/v1/processes/${proc.id}/reminders`, { jar: A.jar, csrf: A.csrf, body: { remind_at: new Date(Date.now() + 86_400_000).toISOString(), title: 'Follow up with OCR' } });
  check('5l. add process reminder', r.status === 201, `status=${r.status}`);

  /* Complete all milestones → auto-complete */
  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: A.jar });
  const allMs = r.json.data?.milestones ?? [];
  for (const m of allMs) {
    if (m.status !== 'done') {
      await call('PATCH', `/api/v1/processes/${proc.id}/milestones/${m.id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'done' } });
    }
  }
  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: A.jar });
  check('5m. all milestones done → process auto-completed', r.json.data?.status === 'completed' && r.json.data?.completed_at, `status=${r.json.data?.status}`);

  /* Reopen one milestone → process reactivates */
  r = await call('PATCH', `/api/v1/processes/${proc.id}/milestones/${ms[4].id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'pending' } });
  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: A.jar });
  check('5n. reopened milestone reactivates the process', r.json.data?.status === 'in_progress' && r.json.data?.completed_at === null, `status=${r.json.data?.status}`);

  /* Timeline & history */
  r = await call('GET', `/api/v1/processes/${proc.id}/events`, { jar: A.jar });
  const events = r.json.data ?? [];
  const eventTypes = events.map((e: any) => e.event_type);
  check('5o. process history (events) complete',
    eventTypes.includes('process.created') && eventTypes.includes('milestone.status_changed') && eventTypes.includes('note.added') && eventTypes.includes('attachment.added') && eventTypes.includes('reminder.added') && eventTypes.includes('process.assigned'),
    `events=${eventTypes.length}`);

  r = await call('GET', '/api/v1/processes/templates/list', { jar: A.jar });
  check('5p. template catalogue exposed (7 types)', (r.json.data ?? []).length === 7, `types=${(r.json.data ?? []).length}`);

  /* ══ 6. COMPLIANCE + REMINDERS (spec §6) ═════════════════════ */
  section('compliance');
  r = await call('POST', '/api/v1/compliance/tasks', { jar: A.jar, csrf: A.csrf, body: { company_id: CO, title: 'VAT return (Shrawan)', title_ne: 'साउन महिनाको भ्याट', category: 'tax', due_date: isoInDays(5), reminder_days_before: 15 } });
  const taskSoon = r.json.data;
  check('6a. create manual task (due soon)', r.status === 201 && taskSoon?.state === 'due_soon', `state=${taskSoon?.state}`);

  r = await call('POST', '/api/v1/compliance/tasks', { jar: A.jar, csrf: A.csrf, body: { company_id: CO, title: 'Business renewal (late)', category: 'renewal', due_date: isoInDays(-3) } });
  const taskOver = r.json.data;
  check('6b. overdue state computed', taskOver?.state === 'overdue' && taskOver?.days_left === -3, `state=${taskOver?.state} days=${taskOver?.days_left}`);

  r = await call('PATCH', `/api/v1/compliance/tasks/${taskOver.id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'done' } });
  check('6c. mark task done (completed_at set)', r.status === 200 && r.json.data?.status === 'done' && r.json.data?.completed_at, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/compliance/tasks/${taskOver.id}`, { jar: A.jar, csrf: A.csrf, body: { status: 'pending' } });
  check('6d. reopen task', r.status === 200 && r.json.data?.state === 'overdue', `state=${r.json.data?.state}`);

  r = await call('GET', '/api/v1/compliance/rules', { jar: A.jar });
  const rulesPublic = r.json.data ?? [];
  check('6e. rules visible to users (active only)', rulesPublic.length >= 5 && rulesPublic.every((ru: any) => ru.is_active === 1), `rules=${rulesPublic.length}`);

  r = await call('POST', '/api/v1/compliance/generate', { jar: A.jar, csrf: A.csrf, body: { company_id: CO } });
  const gen1 = r.json.data;
  check('6f. generate tasks from rules', r.status === 200 && gen1?.tasks_created >= 1, `created=${gen1?.tasks_created}/${gen1?.rules_evaluated}`);

  r = await call('POST', '/api/v1/compliance/generate', { jar: A.jar, csrf: A.csrf, body: { company_id: CO } });
  check('6g. generation idempotent (no duplicates)', r.json.data?.tasks_created === 0, `created=${r.json.data?.tasks_created}`);

  r = await call('GET', '/api/v1/compliance/tasks', { jar: A.jar });
  const aTasks = r.json.data ?? [];
  check('6h. task list with company names + states', aTasks.length >= 4 && aTasks.every((t: any) => 'state' in t && 'days_left' in t), `tasks=${aTasks.length}`);

  r = await call('GET', '/api/v1/compliance/reminders', { jar: A.jar });
  check('6i. reminders list (process reminder visible)', (r.json.data ?? []).some((rem: any) => rem.title === 'Follow up with OCR'), `count=${(r.json.data ?? []).length}`);

  /* Admin rule CRUD */
  r = await call('POST', '/api/v1/compliance/rules', {
    jar: A.jar, csrf: A.csrf,
    body: { slug: 'test-social-security-fund', title: { en: 'SSF contribution', ne: 'सामाजिक सुरक्षा कोष' }, category: 'other', anchor: 'fiscal_year_end', offset_days: 15, reminder_days: [20, 10, 3] }
  });
  check('6j. non-admin CANNOT create rules (403)', r.status === 403, `status=${r.status}`);

  r = await call('POST', '/api/v1/compliance/rules', {
    jar: ADMIN.jar, csrf: ADMIN.csrf,
    body: { slug: 'test-social-security-fund', title: { en: 'SSF contribution', ne: 'सामाजिक सुरक्षा कोष' }, category: 'other', anchor: 'fiscal_year_end', offset_days: 15, reminder_days: [20, 10, 3] }
  });
  const newRule = r.json.data;
  check('6k. admin creates reminder rule', r.status === 201 && newRule?.slug === 'test-social-security-fund', `status=${r.status}`);

  r = await call('PATCH', `/api/v1/compliance/rules/${newRule.id}`, { jar: ADMIN.jar, csrf: ADMIN.csrf, body: { offset_days: 25, is_active: false } });
  check('6l. admin edits + deactivates rule', r.status === 200 && r.json.data?.offset_days === 25 && r.json.data?.is_active === 0, `status=${r.status}`);

  r = await call('GET', '/api/v1/compliance/rules', { jar: A.jar });
  check('6m. deactivated rule hidden from user list', !(r.json.data ?? []).some((ru: any) => ru.slug === 'test-social-security-fund'), '');

  r = await call('DELETE', `/api/v1/compliance/rules/${newRule.id}`, { jar: ADMIN.jar, csrf: ADMIN.csrf });
  check('6n. admin deletes rule', r.status === 200 && r.json.data?.deleted === true, `status=${r.status}`);

  /* ══ 7. USER DASHBOARD DATA (spec §7) ════════════════════════ */
  section('dashboard');
  r = await call('GET', '/api/v1/companies?with_stats=1', { jar: A.jar });
  const stats = (r.json.data ?? []).find((c: any) => c.id === CO);
  check('7a. company stats connected to real records',
    stats && stats.counts.shareholders === 3 && stats.counts.directors === 1 && stats.counts.documents === 2 && stats.counts.processes === 1,
    `sh=${stats?.counts?.shareholders} dir=${stats?.counts?.directors} docs=${stats?.counts?.documents} proc=${stats?.counts?.processes}`);
  check('7b. health/risk computed from compliance state', stats?.health < 100 && stats?.risk !== 'ok', `health=${stats?.health} risk=${stats?.risk} overdue=${stats?.compliance?.overdue}`);

  r = await call('GET', `/api/v1/companies/${CO}/overview`, { jar: A.jar });
  const ov = r.json.data;
  check('7c. aggregated overview payload (one fetch)',
    ov?.shareholders?.length === 3 && ov?.directors?.length === 1 && ov?.documents?.length === 2 && ov?.compliance?.tasks?.length >= 4 && ov?.processes?.length >= 1,
    `sh=${ov?.shareholders?.length} tasks=${ov?.compliance?.tasks?.length}`);

  /* ══ 8. DATA SECURITY — CROSS-USER RESTRICTIONS (spec §8) ═══ */
  section('security');
  r = await call('GET', `/api/v1/companies/${CO}`, { jar: B.jar });
  check('8a. stranger cannot view company', r.status === 403, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/companies/${CO}`, { jar: B.jar, csrf: B.csrf, body: { name_en: 'Hacked' } });
  check('8b. stranger cannot modify company', r.status === 403, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders`, { jar: B.jar });
  check('8c. stranger cannot view shareholders', r.status === 403, `status=${r.status}`);

  r = await call('POST', `/api/v1/companies/${CO}/shareholders`, { jar: B.jar, csrf: B.csrf, body: { full_name: 'Intruder' } });
  check('8d. stranger cannot add shareholder', r.status === 403, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/${CO}/shareholders/history`, { jar: B.jar });
  check('8e. stranger cannot view ownership history', r.status === 403, `status=${r.status}`);

  r = await call('GET', `/api/v1/companies/documents/${up1.json.data.id}/download`, { jar: B.jar });
  check('8f. stranger cannot download company document', r.status === 403, `status=${r.status}`);

  r = await call('GET', `/api/v1/processes/${proc.id}`, { jar: B.jar });
  check('8g. responsible user CAN access assigned process (explicit authorization)', r.status === 200, `status=${r.status}`);

  r = await call('GET', `/api/v1/processes/${customProc.id}`, { jar: B.jar });
  check('8h. stranger CANNOT access unassigned process', r.status === 403, `status=${r.status}`);

  r = await call('PATCH', `/api/v1/processes/${customProc.id}`, { jar: B.jar, csrf: B.csrf, body: { title: 'Hacked' } });
  check('8i. stranger cannot modify unassigned process', r.status === 403, `status=${r.status}`);

  r = await call('GET', '/api/v1/companies', { jar: B.jar });
  check('8j. stranger company list is empty (own companies only)', (r.json.data ?? []).length === 0, `count=${(r.json.data ?? []).length}`);

  r = await call('GET', '/api/v1/compliance/tasks', { jar: B.jar });
  check('8k. stranger sees only own compliance tasks', (r.json.data ?? []).length === 0, `count=${(r.json.data ?? []).length}`);

  /* ══ 9. AUDIT LOGS (spec §8) ═════════════════════════════════ */
  section('audit');
  r = await call('GET', '/api/v1/admin/audit-logs?per_page=100', { jar: ADMIN.jar });
  const logs = r.json.data ?? [];
  const actions = new Set(logs.map((l: any) => l.action));
  const needed = ['company.created', 'company.archived', 'shareholder.added', 'shareholder.transferred', 'shareholder.removed', 'director.appointed', 'director.removed', 'process.created', 'compliance.rule_created'];
  const missing = needed.filter((n) => !actions.has(n));
  check('9a. important actions recorded in audit logs', missing.length === 0, `missing=[${missing.join(',')}] actions=${logs.length}`);
  check('9b. stranger attempts audit-logged', logs.some((l: any) => l.actor_user_id === B.id), `strangerEvents=${logs.filter((l: any) => l.actor_user_id === B.id).length}`);

  /* ══ SUMMARY ═════════════════════════════════════════════════ */
  const pass = results.filter((x) => x.pass).length;
  const fail = results.length - pass;
  console.log('\n──────────────────────────────────────────────');
  for (const s of SECTION) {
    console.log(`${s.fail === 0 ? '✓' : '✗'} ${s.name}: ${s.pass} passed, ${s.fail} failed`);
  }
  console.log('──────────────────────────────────────────────');
  console.log(`PHASE 5 VERIFICATION: ${pass}/${results.length} checks passed${fail > 0 ? ` — ${fail} FAILED` : ' — ALL PASS'}`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('verify-phase5 fatal:', e);
  process.exit(1);
});
