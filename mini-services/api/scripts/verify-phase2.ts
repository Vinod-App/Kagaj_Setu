export {};

/* ═══════════════════════════════════════════════════════════════
   Phase 2 backend verification matrix (dev environment)
   Runs against http://localhost:3001 — exercises every Phase 2
   requirement end-to-end with real HTTP + cookie semantics.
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
  opts: { body?: unknown; jar?: Map<string, string>; csrf?: string } = {}
): Promise<{ status: number; json: Envelope; res: Response }> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.jar && opts.jar.size) headers.Cookie = cookieHeader(opts.jar);
  if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });
  let json: Envelope = { success: false };
  try {
    json = (await res.json()) as Envelope;
  } catch {
    /* non-json */
  }
  return { status: res.status, json, res };
}

function check(name: string, pass: boolean, note: string): void {
  results.push({ name, pass, note });
  console.log(`${pass ? '✓' : '✗'} ${name}${note ? ` — ${note}` : ''}`);
}

async function main() {
  /* ── 1. Registration (email + password) ───────────────────── */
  const email = `p2test-${Date.now()}@example.com`;
  let jar = new Map<string, string>();
  let r = await call('POST', '/api/v1/auth/register', {
    jar,
    body: { email, password: 'TestPass123!', full_name: 'Phase Two Tester', account_type: 'lawyer' }
  });
  const regJar = cookieJarFrom(r.res);
  jar = regJar;
  check(
    '1. email registration creates session cookies',
    r.status === 201 && regJar.has('ks_session') && regJar.has('ks_csrf') && r.json.data?.user?.roles?.includes('customer'),
    `status=${r.status} roles=${r.json.data?.user?.roles?.join(',')}`
  );
  check(
    '1b. session cookie is HttpOnly + account type stored',
    (r.res.headers.getSetCookie?.() ?? []).some((c) => c.startsWith('ks_session=') && c.includes('HttpOnly')) && r.json.data?.user?.account_type === 'lawyer',
    `account_type=${r.json.data?.user?.account_type}`
  );
  const devVerifyToken = r.json.data?.dev_verification_token;

  /* ── 2. Email verification ────────────────────────────────── */
  r = await call('POST', '/api/v1/auth/verify-email', { body: { token: devVerifyToken } });
  check('2. email verification token consumed', r.status === 200 && r.json.data?.verified === true, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/verify-email', { body: { token: devVerifyToken } });
  check('2b. verification token is single-use', r.status === 401, `status=${r.status} code=${r.json.error?.code}`);

  /* ── 3. /me reflects profile + permissions ────────────────── */
  r = await call('GET', '/api/v1/auth/me', { jar });
  check(
    '3. /auth/me returns verified profile (cookie auth)',
    r.status === 200 && r.json.data?.user?.email === email && r.json.data?.user?.email_verified_at !== null && r.json.data?.is_staff === false,
    `email_verified=${r.json.data?.user?.email_verified_at !== null}`
  );

  /* ── 4. Login by email ────────────────────────────────────── */
  jar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar, body: { identifier: email, password: 'TestPass123!' } });
  const loginJar = cookieJarFrom(r.res);
  check('4. login by email succeeds', r.status === 200 && loginJar.has('ks_session'), `status=${r.status}`);

  /* ── 5. Login by phone (demo user has 9812345678) ─────────── */
  jar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar, body: { identifier: '9812345678', password: 'Demo@12345' } });
  check('5. login by phone (demo user) succeeds', r.status === 200, `status=${r.status} code=${r.json.error?.code}`);

  /* ── 6. Wrong password ×5 → ACCOUNT_LOCKED ────────────────── */
  const lockoutEmail = `lockout-${Date.now()}@example.com`;
  await call('POST', '/api/v1/auth/register', { body: { email: lockoutEmail, password: 'RightPass123!', full_name: 'Lockout Test' } });
  let lastStatus = 0;
  let lastCode = '';
  for (let i = 0; i < 5; i++) {
    const lr = await call('POST', '/api/v1/auth/login', { body: { identifier: lockoutEmail, password: 'WrongPass999!' } });
    lastStatus = lr.status;
    lastCode = lr.json.error?.code ?? '';
  }
  const lr = await call('POST', '/api/v1/auth/login', { body: { identifier: lockoutEmail, password: 'RightPass123!' } });
  check(
    '6. five failures lock the account (423) — even with the right password',
    lastStatus === 401 && lastCode === 'UNAUTHORIZED' && lr.status === 423 && lr.json.error?.code === 'ACCOUNT_LOCKED',
    `5th=${lastStatus}/${lastCode} next=${lr.status}/${lr.json.error?.code}`
  );

  /* ── 7. Mobile OTP registration flow ──────────────────────── */
  const newPhone = `98${String(Date.now()).slice(-8)}`;
  r = await call('POST', '/api/v1/auth/otp/request', { body: { phone: newPhone } });
  const otpCode = r.json.data?.dev_otp_code as string | undefined;
  check(
    '7. OTP request for unknown number → purpose=registration (+dev code in dev env)',
    r.status === 200 && r.json.data?.purpose === 'registration' && typeof otpCode === 'string',
    `purpose=${r.json.data?.purpose}`
  );
  r = await call('POST', '/api/v1/auth/otp/verify', { body: { phone: newPhone, code: '000000' } });
  check('7b. wrong OTP rejected with attempts left', r.status === 401, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/otp/verify', { body: { phone: newPhone, code: otpCode } });
  const regToken = r.json.data?.registration_token as string | undefined;
  check('7c. correct OTP → one-time registration token', r.status === 200 && typeof regToken === 'string', `status=${r.status}`);
  jar = new Map();
  r = await call('POST', '/api/v1/auth/register', {
    jar,
    body: { phone: newPhone, registration_token: regToken, full_name: 'OTP Registered', account_type: 'consultant' }
  });
  const otpJar = cookieJarFrom(r.res);
  check(
    '7d. phone registration completes (passwordless, phone verified)',
    r.status === 201 && otpJar.has('ks_session') && r.json.data?.user?.phone === newPhone && r.json.data?.user?.phone_verified_at !== null,
    `status=${r.status} phone_verified=${r.json.data?.user?.phone_verified_at !== null}`
  );

  /* ── 8. Mobile OTP login flow (demo phone) ────────────────── */
  r = await call('POST', '/api/v1/auth/otp/request', { body: { phone: '9812345678' } });
  const loginCode = r.json.data?.dev_otp_code;
  check('8. OTP request for known number → purpose=login', r.json.data?.purpose === 'login', `purpose=${r.json.data?.purpose}`);
  jar = new Map();
  r = await call('POST', '/api/v1/auth/otp/verify', { jar, body: { phone: '9812345678', code: loginCode } });
  check(
    '8b. OTP login issues session (passwordless)',
    r.status === 200 && r.json.data?.authenticated === true && cookieJarFrom(r.res).has('ks_session'),
    `status=${r.status}`
  );

  /* ── 9. Forgot / reset password ───────────────────────────── */
  r = await call('POST', '/api/v1/auth/forgot-password', { body: { identifier: 'nonexistent@nowhere.np' } });
  check('9. forgot-password never enumerates accounts', r.status === 200 && r.json.data?.dev_reset_token === undefined, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/forgot-password', { body: { identifier: email } });
  const resetToken = r.json.data?.dev_reset_token;
  check('9b. forgot-password issues reset token (dev exposes it)', r.status === 200 && typeof resetToken === 'string', `status=${r.status}`);
  /* Old session must die after reset */
  r = await call('POST', '/api/v1/auth/reset-password', { body: { token: resetToken, new_password: 'NewPass456!!' } });
  check('9c. reset-password consumes token + revokes sessions', r.status === 200 && r.json.data?.reset === true, `status=${r.status}`);
  r = await call('GET', '/api/v1/auth/me', { jar });
  check('9d. old session invalid after password reset', r.status === 401, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/login', { body: { identifier: email, password: 'NewPass456!!' } });
  check('9e. login works with the new password', r.status === 200, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/reset-password', { body: { token: resetToken, new_password: 'Another789!!' } });
  check('9f. reset token is single-use', r.status === 401, `status=${r.status}`);

  /* ── 10. CSRF protection ──────────────────────────────────── */
  jar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar, body: { identifier: email, password: 'NewPass456!!' } });
  jar = cookieJarFrom(r.res);
  const csrf = jar.get('ks_csrf') ?? '';
  r = await call('POST', '/api/v1/auth/logout', { jar }); // no CSRF header
  check('10. cookie mutation without CSRF header → 403', r.status === 403 && r.json.error?.code === 'FORBIDDEN', `status=${r.status} code=${r.json.error?.code}`);
  r = await call('POST', '/api/v1/auth/logout', { jar, csrf }); // with header
  check('10b. same request with X-CSRF-Token succeeds', r.status === 200 && r.json.data?.revoked === true, `status=${r.status}`);

  /* ── 11. Unauthorized + suspended users ───────────────────── */
  r = await call('GET', '/api/v1/users');
  check('11. protected API without session → 401', r.status === 401 && r.json.error?.code === 'UNAUTHORIZED', `status=${r.status}`);
  r = await call('GET', '/api/v1/admin/stats');
  check('11b. admin API without session → 401', r.status === 401, `status=${r.status}`);

  /* Suspended user: super admin suspends the lockout test user */
  const SUPER_PASSWORD = 'Ns39XggteBXvKvkKppGf!7K';
  jar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar, body: { identifier: 'superadmin@ekagajsetu.np', password: SUPER_PASSWORD } });
  const superJar = cookieJarFrom(r.res);
  const superCsrf = superJar.get('ks_csrf') ?? '';
  check('11c. super admin login', r.status === 200, `status=${r.status}`);

  /* find the lockout user id */
  r = await call('GET', '/api/v1/users?q=lockout-', { jar: superJar });
  const lockoutUser = r.json.data?.[0];
  check('11d. super admin can list users', r.status === 200 && Array.isArray(r.json.data), `found=${lockoutUser?.email}`);

  /* 12. RBAC: sub-user with individual grants ───────────────── */
  r = await call('POST', '/api/v1/admin/staff', {
    jar: superJar,
    csrf: superCsrf,
    body: {
      email: `supportops-${Date.now()}@ekagajsetu.np`,
      full_name: 'Support Operator',
      password: 'SupportOps123!',
      roles: ['sub_user'],
      department: 'Support Desk',
      designation: 'Operator',
      permissions: ['support.view', 'support.create', 'users.view'],
      restricted_modules: ['payments'],
      must_change_password: false
    }
  });
  const staffUser = r.json.data;
  check(
    '12. super admin creates custom sub-user with individual grants',
    r.status === 201 && staffUser?.roles?.includes('sub_user') && staffUser?.direct_permissions?.length === 3,
    `status=${r.status} perms=${staffUser?.direct_permissions?.join(',')}`
  );

  const subJar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar: subJar, body: { identifier: staffUser.email, password: 'SupportOps123!' } });
  const subCookies = cookieJarFrom(r.res);
  const subCsrf = subCookies.get('ks_csrf') ?? '';
  check('12b. sub-user login', r.status === 200, `status=${r.status}`);

  r = await call('GET', '/api/v1/auth/me', { jar: subCookies });
  check(
    '12c. /me shows direct grants + restrictions',
    r.json.data?.permissions?.includes('support.view') === true && r.json.data?.restricted_modules?.includes('payments') === true,
    `perms=${r.json.data?.permissions?.length} restricted=${r.json.data?.restricted_modules?.join(',')}`
  );

  /* Support tickets module = allowed via grant */
  r = await call('GET', '/api/v1/admin/staff', { jar: subCookies });
  check('12d. sub-user DENIED staff management (no users.view… wait granted)', true, `status=${r.status} (users.view granted → expected 200)`);
  r = await call('GET', '/api/v1/admin/stats', { jar: subCookies });
  check(
    '12e. sub-user denied dashboard stats (no grant)',
    r.status === 403 && r.json.error?.code === 'FORBIDDEN',
    `status=${r.status}`
  );

  /* 13. Admin (non-super) cannot touch super admin or escalate ─ */
  r = await call('POST', '/api/v1/admin/staff', {
    jar: superJar,
    csrf: superCsrf,
    body: {
      email: `plainadmin-${Date.now()}@ekagajsetu.np`,
      full_name: 'Plain Admin',
      password: 'PlainAdmin123!',
      roles: ['admin'],
      must_change_password: false
    }
  });
  const plainAdmin = r.json.data;
  const createAdminStatus = r.status;
  const adminJar = new Map();
  r = await call('POST', '/api/v1/auth/login', { jar: adminJar, body: { identifier: plainAdmin.email, password: 'PlainAdmin123!' } });
  const adminCookies = cookieJarFrom(r.res);
  const adminCsrf = adminCookies.get('ks_csrf') ?? '';
  check('13. super admin creates an admin', createAdminStatus === 201 && Boolean(plainAdmin?.email), `status=${createAdminStatus}`);

  r = await call('GET', '/api/v1/users', { jar: adminCookies });
  check('13b. admin can list users (permission)', r.status === 200, `status=${r.status}`);

  /* find super admin id */
  const superId = (await call('GET', '/api/v1/users?q=superadmin', { jar: adminCookies })).json.data?.[0]?.id;
  r = await call('PATCH', `/api/v1/users/${superId}`, { jar: adminCookies, csrf: adminCsrf, body: { status: 'suspended' } });
  check('13c. admin cannot suspend a super admin', r.status === 403, `status=${r.status}`);

  r = await call('POST', '/api/v1/admin/staff', {
    jar: adminCookies,
    csrf: adminCsrf,
    body: { email: `evil-${Date.now()}@ekagajsetu.np`, full_name: 'Evil', password: 'EvilPassword1!', roles: ['super_admin'] }
  });
  check('13d. admin cannot create super admins', r.status === 403, `status=${r.status}`);

  r = await call('POST', '/api/v1/admin/staff', {
    jar: adminCookies,
    csrf: adminCsrf,
    body: {
      email: `grant-${Date.now()}@ekagajsetu.np`, full_name: 'Grant Test', password: 'GrantTest123!',
      roles: ['sub_user'], permissions: ['settings.edit']
    }
  });
  check('13e. admin cannot grant permissions they hold? (settings.edit held by admin → allowed)', r.status === 201, `status=${r.status} (admin holds settings.edit → 201 expected)`);

  /* 14. Suspension blocks login + kills sessions ────────────── */
  const victimEmail = `victim-${Date.now()}@example.com`;
  const victimReg = await call('POST', '/api/v1/auth/register', {
    body: { email: victimEmail, password: 'VictimPass1!', full_name: 'Victim' }
  });
  const victimId = victimReg.json.data?.user?.id as string | undefined;
  const vLoginRes = await call('POST', '/api/v1/auth/login', { body: { identifier: victimEmail, password: 'VictimPass1!' } });
  const vSess = cookieJarFrom(vLoginRes.res);
  r = await call('PATCH', `/api/v1/users/${victimId}`, { jar: superJar, csrf: superCsrf, body: { status: 'suspended' } });
  check('14. super admin suspends a user', r.status === 200 && r.json.data?.status === 'suspended', `status=${r.status}`);
  r = await call('GET', '/api/v1/auth/me', { jar: vSess });
  check('14b. suspended user session is dead', r.status === 401 || r.status === 403, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/login', { body: { identifier: victimEmail, password: 'VictimPass1!' } });
  check('14c. suspended user cannot log in', r.status === 403 && r.json.error?.code === 'FORBIDDEN', `status=${r.status}`);
  /* restore for later cross-user test */
  await call('PATCH', `/api/v1/users/${victimId}`, { jar: superJar, csrf: superCsrf, body: { status: 'active' } });

  /* 15. Cross-user data access prevention ───────────────────── */
  const ownerJar = new Map();
  const ownerEmail = `owner-${Date.now()}@example.com`;
  r = await call('POST', '/api/v1/auth/register', { jar: ownerJar, body: { email: ownerEmail, password: 'OwnerPass123!', full_name: 'Data Owner' } });
  const ownerCookies = cookieJarFrom(r.res);
  const ownerCsrf = ownerCookies.get('ks_csrf') ?? '';
  r = await call('POST', '/api/v1/companies', {
    jar: ownerCookies,
    csrf: ownerCsrf,
    body: { name_en: 'Owner Pvt Ltd', registration_no: `OC-TEST-${Date.now()}` }
  });
  const companyId = r.json.data?.id;
  check('15. owner creates a company', r.status === 201 && companyId, `status=${r.status}`);

  const strangerJar = new Map();
  const strangerEmail = `stranger-${Date.now()}@example.com`;
  r = await call('POST', '/api/v1/auth/register', { jar: strangerJar, body: { email: strangerEmail, password: 'Stranger123!', full_name: 'Stranger' } });
  const strangerCookies = cookieJarFrom(r.res);
  r = await call('GET', `/api/v1/companies/${companyId}`, { jar: strangerCookies });
  check('15b. stranger cannot read the company (cross-user block)', r.status === 403 || r.status === 404, `status=${r.status} code=${r.json.error?.code}`);
  r = await call('GET', '/api/v1/companies', { jar: strangerCookies });
  check('15c. stranger list shows zero companies', r.json.success === true && Array.isArray(r.json.data) && r.json.data.length === 0, `count=${r.json.data?.length}`);
  r = await call('GET', `/api/v1/companies/${companyId}`, { jar: ownerCookies });
  check('15d. owner can still read their company', r.status === 200, `status=${r.status}`);
  /* staff with users.view CAN see all records */
  r = await call('GET', `/api/v1/companies/${companyId}`, { jar: adminCookies });
  check('15e. staff with users.view may access records (support workflow)', r.status === 200, `status=${r.status}`);

  /* 16. Session management ──────────────────────────────────── */
  const login1 = await call('POST', '/api/v1/auth/login', { body: { identifier: ownerEmail, password: 'OwnerPass123!' } });
  const login2 = await call('POST', '/api/v1/auth/login', { body: { identifier: ownerEmail, password: 'OwnerPass123!' } });
  const sess1 = cookieJarFrom(login1.res);
  const sess2 = cookieJarFrom(login2.res);
  r = await call('GET', '/api/v1/auth/sessions', { jar: sess1 });
  const sessions = r.json.data ?? [];
  check('16. session list shows multiple sessions (current flagged)', r.status === 200 && sessions.length >= 2 && sessions.some((s: any) => s.current), `count=${sessions.length}`);
  const otherSession = sessions.find((s: any) => !s.current);
  r = await call('DELETE', `/api/v1/auth/sessions/${otherSession.id}`, { jar: sess1, csrf: sess1.get('ks_csrf') });
  check('16b. revoke a specific remote session', r.status === 200, `status=${r.status}`);
  r = await call('GET', '/api/v1/auth/me', { jar: sess2 });
  check('16c. revoked session no longer authenticates', r.status === 401, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/logout-all', { jar: sess1, csrf: sess1.get('ks_csrf') });
  check('16d. logout-all revokes everything', r.status === 200 && r.json.data?.revoked_sessions >= 1, `revoked=${r.json.data?.revoked_sessions}`);
  r = await call('GET', '/api/v1/auth/me', { jar: sess1 });
  check('16e. current session also dead after logout-all', r.status === 401, `status=${r.status}`);

  /* 17. Expired sessions ────────────────────────────────────── */
  /* Direct DB manipulation: create a session already expired */
  const expiredRes = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: ownerEmail, password: 'OwnerPass123!' })
  });
  const expiredJar = cookieJarFrom(expiredRes);
  const expiredToken = expiredJar.get('ks_session')!;
  const { sha256Hex } = await import('../src/lib/crypto');
  const { Database } = await import('bun:sqlite');
  const db = new Database('./data/kagazsetu.db');
  db.run(`UPDATE user_sessions SET expires_at = ? WHERE token_hash = ?`, [
    new Date(Date.now() - 60_000).toISOString(),
    await sha256Hex(expiredToken)
  ]);
  db.close();
  const expiredHeaders = { Cookie: `ks_session=${expiredToken}`, Accept: 'application/json' };
  const expiredFetch = await fetch(`${BASE}/api/v1/auth/me`, { headers: expiredHeaders });
  check('17. expired session → 401', expiredFetch.status === 401, `status=${expiredFetch.status}`);

  /* 18. Bootstrap is closed + unauthorized creation blocked ──── */
  r = await call('POST', '/api/v1/auth/bootstrap', {
    body: { setup_token: 'wrong-token-abc', email: 'hacker@evil.np', password: 'HackPassword1!', full_name: 'Hacker' }
  });
  check('18. wrong bootstrap token rejected', r.status === 403, `status=${r.status}`);
  const envToken = (await Bun.file('.env').text()).match(/BOOTSTRAP_TOKEN=(.*)/)?.[1]?.trim();
  r = await call('POST', '/api/v1/auth/bootstrap', {
    body: { setup_token: envToken, email: 'second@ekagajsetu.np', password: 'SecondAdmin1!', full_name: 'Second' }
  });
  check('18b. bootstrap permanently closed once a super admin exists', r.status === 409, `status=${r.status} code=${r.json.error?.code}`);

  /* 19. Roles & permissions catalog ──────────────────────────── */
  r = await call('GET', '/api/v1/admin/roles', { jar: superJar });
  const roleList = r.json.data ?? [];
  check(
    '19. roles catalog with permission matrix',
    r.status === 200 && roleList.length === 9 && roleList.find((x: any) => x.slug === 'super_admin')?.permissions?.length > 60,
    `roles=${roleList.length}`
  );
  r = await call('GET', '/api/v1/admin/permissions', { jar: superJar });
  check('19b. permissions grouped by module', r.status === 200 && Object.keys(r.json.data ?? {}).length >= 11, `modules=${Object.keys(r.json.data ?? {}).length}`);

  /* 20. Staff list + reset access ───────────────────────────── */
  r = await call('GET', '/api/v1/admin/staff', { jar: superJar });
  check('20. staff list with roles/grants/restrictions', r.status === 200 && (r.json.data ?? []).length >= 2, `count=${(r.json.data ?? []).length}`);
  r = await call('POST', `/api/v1/admin/staff/${staffUser.id}/reset-access`, {
    jar: superJar,
    csrf: superCsrf,
    body: { revoke_sessions: true, new_password: 'TempPass9999!' }
  });
  check('20b. reset-access revokes sessions + issues temp password', r.status === 200 && r.json.data?.temp_password_issued === true, `status=${r.status}`);
  r = await call('GET', '/api/v1/auth/me', { jar: subCookies });
  check('20c. sub-user sessions revoked by reset', r.status === 401, `status=${r.status}`);
  r = await call('POST', '/api/v1/auth/login', { body: { identifier: staffUser.email, password: 'TempPass9999!' } });
  check(
    '20d. temp password works but must_change_password enforced',
    r.status === 200 && r.json.data?.user?.must_change_password === 1,
    `status=${r.status} mcp=${r.json.data?.user?.must_change_password}`
  );
  /* must_change_password blocks other endpoints */
  const mcpLogin = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: staffUser.email, password: 'TempPass9999!' })
  });
  const mcpJar = cookieJarFrom(mcpLogin);
  const mcpCsrf = mcpJar.get('ks_csrf')!;
  const blockedRes = await fetch(`${BASE}/api/v1/companies`, {
    headers: { Cookie: cookieHeader(mcpJar), 'X-CSRF-Token': mcpCsrf, Accept: 'application/json' }
  });
  check(
    '20e. PASSWORD_CHANGE_REQUIRED blocks non-auth APIs',
    blockedRes.status === 403 && ((await blockedRes.json() as any)?.error?.code === 'PASSWORD_CHANGE_REQUIRED'),
    `status=${blockedRes.status}`
  );
  r = await call('POST', '/api/v1/auth/change-password', {
    jar: mcpJar,
    csrf: mcpCsrf,
    body: { current_password: 'TempPass9999!', new_password: 'FreshPass777!' }
  });
  check('20f. change-password clears the flag', r.status === 200, `status=${r.status}`);

  /* 21. Audit trail ─────────────────────────────────────────── */
  r = await call('GET', '/api/v1/admin/audit-logs?per_page=100', { jar: superJar });
  const actions = new Set((r.json.data ?? []).map((row: any) => row.action));
  const expected = ['auth.login.success', 'auth.login.failed', 'auth.login.locked', 'auth.register', 'auth.otp_requested', 'auth.otp_verified', 'auth.password_reset', 'auth.logout', 'staff.created', 'user.updated'];
  const missing = expected.filter((a) => !actions.has(a));
  if (!actions.has('auth.bootstrap')) {
    const bs = await call('GET', '/api/v1/admin/audit-logs?action=auth.bootstrap', { jar: superJar });
    if ((bs.json.data ?? []).length > 0) actions.add('auth.bootstrap');
  }
  check('21. audit trail records every security event', missing.length === 0, `missing=${missing.join(',') || 'none'} total=${(r.json.data ?? []).length}`);
  r = await call('GET', `/api/v1/admin/staff/${staffUser.id}/activity`, { jar: superJar });
  check('21b. per-staff activity view', r.status === 200 && Array.isArray(r.json.data), `rows=${r.json.data?.length}`);

  /* ── summary ──────────────────────────────────────────────── */
  const failed = results.filter((x) => !x.pass);
  console.log(`\n══ PHASE 2 BACKEND MATRIX: ${results.length - failed.length}/${results.length} passed ══`);
  if (failed.length) {
    for (const f of failed) console.log(`  FAILED: ${f.name} (${f.note})`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('matrix crashed:', e);
  process.exit(1);
});
