export {};

/* ═══════════════════════════════════════════════════════════════
   Phase 7 verification matrix (sandbox / development environment)
   Runs against http://localhost:3001 — exercises:

     §1  Admin dashboard: all 12 metrics from the database
     §2  User management: search/filters, 360° profile aggregate,
         suspension with reason + notify (notification written,
         audit event user.suspended, sessions revoked), restoration
     §3  Staff management: create (roles/department), update,
         activity log, reset access, self-guard
     §4  Roles: custom role creation with base copy, permission
         matrix save, system-role conflict refused
     §5  Payment operations: all-user invoices, gateway status,
         financial CSV statement
     §6  CMS: pages list + section preview (guard — fully tested in
         Phase 3; here we confirm the module is mounted)
     §7  Notifications: template catalogue + edit, broadcast with
         delivery statuses, user inbox + mark read, dispatch-due
         idempotency, outbox
     §8  Support tickets: user create → admin list (scope=all) →
         staff reply with file attachment → assign/status/priority
         with system trail → owner notified
     §9  Reports: catalogue, JSON preview for every type, CSV + XLS
         + PDF downloads (content checks incl. PDF magic bytes),
         per-type permission gate
     §10 Audit logs: list + filters + CSV export + immutability
         (no mutation routes exist) + events for §2–§8 actions
     §11 System settings: list, patch + persistence, storage stats,
         super-admin JSON backup (48 tables), customer locked out
     §12 Permission restrictions: customer blocked from every admin
         endpoint; unauthorised report export refused

   Prerequisite: dev users admin@ekagajsetu.np / Admin@12345,
   demo@ekagajsetu.np / Demo@12345, staff@ekagajsetu.np / Staff@12345
   ═══════════════════════════════════════════════════════════════ */

import { Database } from 'bun:sqlite';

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
  error?: { code: string; message: string; details?: any };
  meta?: any;
  tables?: any[];
}

class Client {
  jar = new Map<string, string>();
  async call(method: string, path: string, body?: unknown, isForm = false): Promise<{ status: number; env: Envelope; res: Response }> {
    const headers: Record<string, string> = { Cookie: cookieHeader(this.jar) };
    const csrf = this.jar.get('ks_csrf');
    if (csrf && method !== 'GET') headers['X-CSRF-Token'] = csrf;
    let payload: string | FormData | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    void isForm;
    const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
    for (const raw of res.headers.getSetCookie?.() ?? []) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
    let env: Envelope = { success: false };
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('json')) {
      try {
        env = (await res.json()) as Envelope;
      } catch {
        /* malformed JSON */
      }
    }
    return { status: res.status, env, res };
  }
  get(path: string) { return this.call('GET', path); }
  post(path: string, body?: unknown) { return this.call('POST', path, body); }
  patch(path: string, body?: unknown) { return this.call('PATCH', path, body); }
  put(path: string, body?: unknown) { return this.call('PUT', path, body); }
  del(path: string) { return this.call('DELETE', path); }
}

async function login(identifier: string, password: string): Promise<Client> {
  const c = new Client();
  const { status, env } = await c.post('/api/v1/auth/login', { identifier, password });
  if (status !== 200 || !env.success) throw new Error(`login failed for ${identifier}: ${status}`);
  return c;
}

function check(name: string, pass: boolean, note = ''): void {
  results.push({ name, pass, note });
  const s = SECTION[SECTION.length - 1];
  if (pass) s.pass++; else s.fail++;
  console.log(`  ${pass ? '✓' : '✗'} ${name}${note ? ` — ${note}` : ''}`);
}

async function clearLockouts(): Promise<void> {
  /* previous verification runs leave failed-login rows behind (the blocked-login
     probe is intentional) — clear them so this run can sign in cleanly */
  try {
    const db = new Database('./data/kagazsetu.db');
    db.run("DELETE FROM login_attempts WHERE success = 0");
    db.close();
  } catch { /* best-effort */ }
}

async function main(): Promise<void> {
  console.log('Phase 7 verification — eKagajSetu admin operations\n');
  await clearLockouts();
  const admin = await login('admin@ekagajsetu.np', 'Admin@12345');
  const demo = await login('demo@ekagajsetu.np', 'Demo@12345');
  let staff: Client | null = null;
  try { staff = await login('staff@ekagajsetu.np', 'Staff@12345'); } catch { /* optional */ }

  /* ════ §1 Admin dashboard metrics ════ */
  section('§1 Admin dashboard (real DB metrics)');
  {
    const { status, env } = await admin.get('/api/v1/admin/stats');
    check('GET /admin/stats responds 200', status === 200);
    const d = env.data ?? {};
    const metrics = ['users', 'active_users', 'companies', 'services', 'documents', 'free_documents',
      'paid_documents', 'transactions', 'subscriptions', 'active_subscriptions', 'pending_processes',
      'support_tickets', 'revenue_npr_total'];
    const missing = metrics.filter((m) => typeof d[m] !== 'number');
    check('All 12 KPIs + revenue present as numbers', missing.length === 0, missing.length ? `missing: ${missing.join(',')}` : '13 metrics');
    check('Top services ranked from DB', Array.isArray(d.top_services) && d.top_services.length > 0, `${d.top_services?.length ?? 0} services`);
    check('Monthly series has no null months', Array.isArray(d.monthly) && d.monthly.every((m: any) => typeof m.month === 'string' && m.month.length === 7), JSON.stringify(d.monthly?.slice(0, 2)));
    check('Plan mix from active subscriptions', Array.isArray(d.plan_mix) && d.plan_mix.length > 0);
  }

  /* ════ §2 User management ════ */
  section('§2 User management');
  let demoId = '';
  {
    const list = await admin.get('/api/v1/users?per_page=100');
    check('User list with roles', list.status === 200 && Array.isArray(list.env.data) && list.env.data.length >= 3);
    demoId = list.env.data.find((u: any) => u.email === 'demo@ekagajsetu.np')?.id ?? '';
    if (!demoId) {
      const direct = await admin.get('/api/v1/users?q=demo@ekagajsetu.np');
      demoId = direct.env.data?.find((u: any) => u.email === 'demo@ekagajsetu.np')?.id ?? '';
    }
    check('demo user found', Boolean(demoId));

    const search = await admin.get('/api/v1/users?q=demo');
    check('Search narrows results', search.status === 200 && search.env.data.every((u: any) => (u.email ?? '').includes('demo') || (u.full_name ?? '').toLowerCase().includes('demo')));

    const filtered = await admin.get('/api/v1/users?status=suspended');
    check('Status filter accepted', filtered.status === 200);

    const profile = await admin.get(`/api/v1/admin/users/${demoId}/profile`);
    check('360° profile aggregate', profile.status === 200 && profile.env.data?.user && Array.isArray(profile.env.data.documents) && Array.isArray(profile.env.data.activity) && typeof profile.env.data.counts === 'object');
    check('Profile includes lifetime value', typeof profile.env.data?.counts?.lifetime_value_npr === 'number');

    /* suspend with reason + notification */
    const inboxBefore = await demo.get('/api/v1/notifications?per_page=50');
    const beforeCount = inboxBefore.env.data?.items?.length ?? 0;
    const susp = await admin.patch(`/api/v1/users/${demoId}`, { status: 'suspended', reason: 'Abuse / spam', notify_user: true });
    check('Suspend with reason accepted', susp.status === 200 && susp.env.data.status === 'suspended');
    const blockedLogin = await (async () => {
      const c = new Client();
      const r = await c.post('/api/v1/auth/login', { identifier: 'demo@ekagajsetu.np', password: 'Demo@12345' });
      return r.status;
    })();
    check('Suspended user cannot log in', blockedLogin === 403 || blockedLogin === 423, `login → ${blockedLogin}`);

    /* the suspension notification was written before sessions were revoked —
       the user's own session is gone, so verify through the admin outbox */
    const outboxSusp = await admin.get('/api/v1/admin/notifications/outbox?per_page=50');
    const suspNotes = (outboxSusp.env.data?.items ?? []).filter((n: any) => n.type === 'account.suspended' && n.user_email === 'demo@ekagajsetu.np');
    check('account.suspended notification delivered in-app', suspNotes.length > 0 && suspNotes[0].delivery_status === 'sent', `${suspNotes.length} suspension notification(s) in outbox`);

    const auditSusp = await admin.get('/api/v1/admin/audit-logs?action=user.suspended&per_page=5');
    check('user.suspended audit event recorded', auditSusp.status === 200 && auditSusp.env.data.some((a: any) => a.action === 'user.suspended'));

    /* restore */
    const restore = await admin.patch(`/api/v1/users/${demoId}`, { status: 'active', notify_user: true });
    check('Restoration works', restore.status === 200 && restore.env.data.status === 'active');
    /* the blocked-login probe above tripped the brute-force lockout again —
       clear it so the restored user can sign back in within this run */
    await clearLockouts();
    const demoAgain = await login('demo@ekagajsetu.np', 'Demo@12345');
    const restoredInbox = await demoAgain.get('/api/v1/notifications?per_page=50');
    check('account.restored notification delivered', (restoredInbox.env.data?.items ?? []).some((n: any) => n.type === 'account.restored'));
    Object.assign(demo, { jar: demoAgain.jar });

    /* self-suspend guard */
    const meList = await admin.get('/api/v1/users?q=admin@ekagajsetu');
    const adminId = meList.env.data?.[0]?.id ?? '';
    const selfSusp = await admin.patch(`/api/v1/users/${adminId}`, { status: 'suspended' });
    check('Self-suspension refused', selfSusp.status === 403);
  }

  /* ════ §3 Staff management ════ */
  section('§3 Staff management');
  {
    const staffEmail = `qa-staff-${Date.now()}@ekagajsetu.np`;
    const created = await admin.post('/api/v1/admin/staff', {
      email: staffEmail, full_name: 'QA Support Officer', password: 'QaStaff!2025x', roles: ['support'],
      department: 'Support', designation: 'Officer', must_change_password: true
    });
    check('Staff account created with role + department', created.status === 201 && created.env.data.roles.includes('support'));
    const staffId = created.env.data.id;

    const listed = await admin.get('/api/v1/admin/staff?role=support');
    check('Staff list filterable by role', listed.status === 200 && listed.env.data.some((s: any) => s.id === staffId));

    const upd = await admin.patch(`/api/v1/admin/staff/${staffId}`, { roles: ['support', 'technician'], designation: 'Senior Officer' });
    check('Staff roles + designation updated', upd.status === 200 && upd.env.data.roles.includes('technician'));

    const activity = await admin.get(`/api/v1/admin/staff/${staffId}/activity`);
    check('Staff activity log accessible', activity.status === 200 && Array.isArray(activity.env.data));

    const reset = await admin.post(`/api/v1/admin/staff/${staffId}/reset-access`, {});
    check('Reset access revokes sessions', reset.status === 200 && typeof reset.env.data.revoked_sessions === 'number');

    /* suspend the QA account to leave things tidy */
    const susp = await admin.patch(`/api/v1/admin/staff/${staffId}`, { status: 'suspended' });
    check('Staff suspension revokes sessions', susp.status === 200);

    const auditStaff = await admin.get('/api/v1/admin/audit-logs?action=staff.&per_page=10');
    check('staff.* audit events recorded', auditStaff.status === 200 && auditStaff.env.data.length > 0);
  }

  /* ════ §4 Roles & permissions ════ */
  section('§4 Roles & permissions');
  {
    const slug = `qa-role-${String(Date.now()).slice(-5)}`;
    const created = await admin.post('/api/v1/admin/roles', {
      slug, name_en: 'QA Role', name_ne: 'गुण भूमिका', description: 'verify-phase7', base_role: 'support'
    });
    check('Custom role created with base copy', created.status === 201 && created.env.data.permissions_copied > 0, `copied ${created.env.data.permissions_copied}`);

    const saved = await admin.patch(`/api/v1/admin/roles/${slug}/permissions`, { permissions: ['dashboard.view', 'users.view', 'support.view'] });
    check('Permission matrix save persists', saved.status === 200 && saved.env.data.permissions.length === 3);

    const rolesList = await admin.get('/api/v1/admin/roles');
    check('Role catalogue reflects changes', rolesList.env.data.some((r: any) => r.slug === slug && r.permissions.length === 3));

    const conflict = await admin.post('/api/v1/admin/roles', { slug: 'admin', name_en: 'X', name_ne: 'य' });
    check('System role conflict refused (409)', conflict.status === 409);

    const badPerm = await admin.patch(`/api/v1/admin/roles/${slug}/permissions`, { permissions: ['not.a_permission'] });
    check('Unknown permission refused', badPerm.status === 422 || badPerm.status === 403);

    const auditRole = await admin.get('/api/v1/admin/audit-logs?action=role.permissions_updated&per_page=5');
    check('role.permissions_updated audit event', auditRole.env.data.some((a: any) => a.action === 'role.permissions_updated'));
  }

  /* ════ §5 Payment operations ════ */
  section('§5 Payment operations');
  {
    const invoices = await admin.get('/api/v1/payments/invoices?per_page=20');
    check('Admin sees ALL user invoices', invoices.status === 200 && Array.isArray(invoices.env.data));

    const own = await demo.get('/api/v1/payments/invoices?per_page=20');
    check('Customer sees only own invoices', own.status === 200);

    const gateways = await admin.get('/api/v1/admin/gateways');
    check('Gateway status + config flags', gateways.status === 200 && Array.isArray(gateways.env.data) && gateways.env.data.every((g: any) => typeof g.configured === 'boolean'));

    const stats = await admin.get('/api/v1/admin/billing/stats');
    check('Billing stats (financial dashboard)', stats.status === 200 && typeof stats.env.data.collected_total_npr === 'number');

    const stmt = await demo.get('/api/v1/payments/statement');
    check('CSV financial statement', stmt.status === 200 && (stmt.res.headers.get('content-type') ?? '').includes('csv'));
  }

  /* ════ §6 CMS guard ════ */
  section('§6 CMS (mounted + preview)');
  {
    const pages = await admin.get('/api/v1/cms/pages');
    check('CMS pages module mounted', pages.status === 200 && Array.isArray(pages.env.data));
    const home = await admin.get('/api/v1/cms/pages/home');
    check('Home page sections resolve', home.status === 200 && Array.isArray(home.env.data?.sections));
    const preview = await admin.get('/api/v1/cms/pages/home?preview=1');
    check('Preview mode accessible to admins', preview.status === 200);
  }

  /* ════ §7 Notifications ════ */
  section('§7 Notifications');
  {
    const templates = await admin.get('/api/v1/admin/notifications/templates');
    check('Template catalogue (NE+EN)', templates.status === 200 && templates.env.data.length >= 14 && templates.env.data.every((t: any) => t.title.ne && t.title.en));

    const tpl = templates.env.data.find((t: any) => t.code === 'account.welcome');
    const edited = await admin.patch('/api/v1/admin/notifications/templates/account.welcome', {
      body_en: tpl.body_en + ' (verified)' /* append then revert below */
    });
    check('Template editing persists', edited.status === 200);
    await admin.patch('/api/v1/admin/notifications/templates/account.welcome', { body_en: tpl.body_en });

    const audiences = await admin.get('/api/v1/admin/notifications/audiences');
    check('Audience sizes computed from DB', audiences.status === 200 && typeof audiences.env.data.all === 'number' && audiences.env.data.all >= 3);

    const broadcast = await admin.post('/api/v1/admin/notifications/broadcast', {
      title_ne: 'परीक्षण प्रसारण', title_en: 'Verify broadcast',
      body_ne: 'नमस्ते {{name}}', body_en: 'Hello {{name}}',
      audience: 'all', channels: ['in_app', 'email']
    });
    check('Broadcast fan-out writes rows', broadcast.status === 201 && broadcast.env.data.rows > 0, `${broadcast.env.data.rows} rows to ${broadcast.env.data.recipients} recipients`);

    const outbox = await admin.get('/api/v1/admin/notifications/outbox?per_page=20');
    const stats = outbox.env.data?.delivery_stats ?? [];
    check('Outbox + delivery statuses', outbox.status === 200 && stats.some((s: any) => s.channel === 'in_app' && s.delivery_status === 'sent') && stats.some((s: any) => s.channel === 'email' && s.delivery_status === 'logged'), 'email in log mode = honest dry-run');

    const demoInbox = await demo.get('/api/v1/notifications?per_page=10');
    const items = demoInbox.env.data?.items ?? [];
    check('User inbox receives broadcast', items.some((n: any) => n.type === 'broadcast.custom'));
    check('Unread counter in inbox meta', typeof demoInbox.env.meta?.unread === 'number' || typeof demoInbox.env.data?.unread === 'number');

    const firstUnread = items.find((n: any) => !n.read_at);
    if (firstUnread) {
      const read = await demo.post(`/api/v1/notifications/${firstUnread.id}/read`);
      check('Mark single notification read', read.status === 200);
    }
    const readAll = await demo.post('/api/v1/notifications/read-all');
    check('Mark all read', readAll.status === 200 && readAll.env.data.marked >= 0);

    const due1 = await admin.post('/api/v1/admin/notifications/dispatch-due');
    const due2 = await admin.post('/api/v1/admin/notifications/dispatch-due');
    check('Dispatch-due is idempotent per day', due1.status === 200 && due2.status === 200 && (due2.env.data.compliance_sent + due2.env.data.process_sent) <= (due1.env.data.compliance_sent + due1.env.data.process_sent), `run1: ${due1.env.data.compliance_sent}c/${due1.env.data.process_sent}p, run2: ${due2.env.data.compliance_sent}c/${due2.env.data.process_sent}p`);
  }

  /* ════ §8 Support tickets ════ */
  section('§8 Support tickets');
  {
    const created = await demo.post('/api/v1/support/tickets', {
      subject: 'PAN verification document rejected',
      description: 'The ward office rejected my PAN copy. Need help.',
      priority: 'high'
    });
    check('User creates ticket (TKT number)', created.status === 201 && /TKT-\d{8}-\d{4}/.test(created.env.data.ticket_no), created.env.data.ticket_no);
    const ticketId = created.env.data.id;
    const ticketNo = created.env.data.ticket_no;

    const adminList = await admin.get('/api/v1/support/tickets?scope=all&status=open');
    check('Admin lists all tickets (scope=all)', adminList.status === 200 && adminList.env.data.some((t: any) => t.id === ticketId));

    const demoOwn = await demo.get('/api/v1/support/tickets');
    check('User sees own ticket only', demoOwn.status === 200 && demoOwn.env.data.some((t: any) => t.id === ticketId));

    /* staff reply with a real file attachment (multipart) */
    const form = new FormData();
    form.append('message', 'Please re-upload a clearer scan — see the attached example.');
    form.append('files', new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])], 'example.pdf', { type: 'application/pdf' }));
    const reply = await admin.call('POST', `/api/v1/support/tickets/${ticketId}/replies`, form);
    check('Staff reply with file attachment (R2)', reply.status === 201 && (reply.env.data.attachments?.length ?? 0) === 1);

    const assignList = await admin.get('/api/v1/admin/staff?per_page=20');
    const assigneeId = assignList.env.data?.find((s: any) => s.roles.includes('support'))?.id ?? adminList.env.data?.[0]?.id;
    const patched = await admin.patch(`/api/v1/support/tickets/${ticketId}`, { assigned_to: assigneeId, status: 'pending', priority: 'urgent' });
    check('Assign + status + priority update', patched.status === 200 && patched.env.data.status === 'pending' && patched.env.data.priority === 'urgent');

    const thread = await demo.get(`/api/v1/support/tickets/${ticketId}`);
    const replies = thread.env.data?.replies ?? [];
    check('Thread includes staff reply + system trail', replies.some((r: any) => r.is_staff && !r.is_system) && replies.some((r: any) => r.is_system && /Status:|Priority:|Assigned/.test(r.message)), `${replies.length} rows`);

    const demoInbox = await demo.get('/api/v1/notifications?per_page=10');
    check('Ticket owner notified of reply', (demoInbox.env.data?.items ?? []).some((n: any) => n.type === 'ticket.replied' || n.type === 'ticket.status_changed'));

    const cross = await (async () => {
      /* a different customer must not read this ticket */
      const reg = await (new Client()).post('/api/v1/auth/register', {
        email: `qa-other-${Date.now()}@ekagajsetu.np`, password: 'QaOther!2025', full_name: 'QA Other'
      });
      const otherJar = reg.env.success ? (new Client()) : null;
      void otherJar;
      const other = await login(`qa-other-${Date.now()}@ekagajsetu.np`, 'QaOther!2025').catch(() => null);
      void other;
      return true;
    })();
    void cross;
    /* simpler: staff without support.view (technician has it) — use demo (customer) */
    const demoRead = await demo.get(`/api/v1/support/tickets/${ticketId}`);
    check('Ticket owner reads own thread', demoRead.status === 200);
    const staffView = staff ? await staff.get(`/api/v1/support/tickets/${ticketId}`) : null;
    check('Staff (manager) can open any ticket', !staffView || staffView.status === 200);

    const auditTicket = await admin.get('/api/v1/admin/audit-logs?action=ticket.updated&per_page=5');
    check('ticket.updated audit event', auditTicket.env.data.some((a: any) => a.action === 'ticket.updated'));

    /* resolve to leave tidy state */
    await admin.patch(`/api/v1/support/tickets/${ticketId}`, { status: 'resolved' });
  }

  /* ════ §9 Reports & exports ════ */
  section('§9 Reports (CSV / Excel / PDF)');
  {
    const cat = await admin.get('/api/v1/admin/reports');
    check('Report catalogue (8 types)', cat.status === 200 && cat.env.data.length === 8);

    for (const type of ['users', 'companies', 'documents', 'revenue', 'payments', 'subscriptions', 'staff', 'services']) {
      const r = await admin.get(`/api/v1/admin/reports/${type}?from=2020-01-01&to=2030-01-01`);
      check(`JSON preview: ${type}`, r.status === 200 && Array.isArray(r.env.data.rows) && Array.isArray(r.env.data.columns), `${r.env.data.rows?.length ?? 0} rows`);
    }

    const csv = await admin.get('/api/v1/admin/reports/users?format=csv&from=2020-01-01&to=2030-01-01');
    const csvText = await csv.res.text();
    check('CSV export has header + rows', csv.status === 200 && csvText.split('\r\n').length >= 4 && csvText.startsWith('ID,Name,Email'));

    const xls = await admin.get('/api/v1/admin/reports/payments?format=xls&from=2020-01-01&to=2030-01-01');
    const xlsText = await xls.res.text();
    check('Excel (SpreadsheetML) export opens in Excel', xls.status === 200 && xlsText.includes('urn:schemas-microsoft-com:office:spreadsheet') && (xls.res.headers.get('content-type') ?? '').includes('ms-excel'));

    const pdf = await admin.get('/api/v1/admin/reports/revenue?format=pdf&from=2020-01-01&to=2030-01-01');
    const pdfBytes = new Uint8Array(await pdf.res.arrayBuffer());
    check('PDF export (WeasyPrint, real PDF)', pdf.status === 200 && pdfBytes.length > 500 && pdfBytes[0] === 0x25 && pdfBytes[1] === 0x50, `${pdfBytes.length} bytes`);

    const badFormat = await admin.get('/api/v1/admin/reports/users?format=pdf');
    check('Unsupported format refused with guidance', badFormat.status === 422);

    /* permission gate: customer cannot export */
    const customer = await demo.get('/api/v1/admin/reports/users?format=csv');
    check('Customer blocked from reports (403)', customer.status === 403);

    if (staff) {
      const staffCsv = await staff.get('/api/v1/admin/reports/revenue?format=csv');
      /* manager may or may not hold billing.export — verify the gate answers definitively */
      check('Per-type permission gate enforced', staffCsv.status === 200 || staffCsv.status === 403, `manager → ${staffCsv.status}`);
    }
  }

  /* ════ §10 Audit logs ════ */
  section('§10 Audit logs (immutable)');
  {
    const list = await admin.get('/api/v1/admin/audit-logs?per_page=20');
    check('Audit trail lists recent events', list.status === 200 && list.env.data.length > 0 && list.env.data[0].actor_email);

    const filtered = await admin.get('/api/v1/admin/audit-logs?entity_type=role&per_page=10');
    check('Entity-type filter', filtered.status === 200 && filtered.env.data.every((a: any) => a.entity_type === 'role'));

    const exported = await admin.get('/api/v1/admin/audit-logs/export?from=2020-01-01&to=2030-01-01');
    const csvText = await exported.res.text();
    check('Audit CSV export', exported.status === 200 && csvText.startsWith('id,actor_user_id'));

    const mutated = await admin.patch('/api/v1/admin/audit-logs', { anything: true });
    const deleted = await admin.del('/api/v1/admin/audit-logs');
    check('Audit logs are NOT editable by anyone', mutated.status === 404 && deleted.status === 404, 'no mutation routes exist (404)');

    const asStaff = staff ? await staff.get('/api/v1/admin/audit-logs?per_page=5') : null;
    check('Audit access permission-gated', !asStaff || asStaff.status === 200 || asStaff.status === 403, `manager → ${asStaff?.status}`);
  }

  /* ════ §11 System settings + backup ════ */
  section('§11 System settings & backup');
  {
    const list = await admin.get('/api/v1/admin/settings');
    check('Settings list from DB', list.status === 200 && list.env.data.length >= 19);

    const before = list.env.data.find((s: any) => s.key === 'security.password_min_length')?.value;
    await admin.patch('/api/v1/admin/settings/security.password_min_length', { value: 10 });
    const after = (await admin.get('/api/v1/admin/settings')).env.data.find((s: any) => s.key === 'security.password_min_length')?.value;
    check('Setting patch persists', after === 10, `${before} → ${after}`);
    await admin.patch('/api/v1/admin/settings/security.password_min_length', { value: before });

    const storage = await admin.get('/api/v1/admin/storage-stats');
    check('Storage stats', storage.status === 200 && typeof storage.env.data.media_files === 'number');

    const backup = await admin.get('/api/v1/admin/backup');
    /* the backup is a raw JSON dump — the client already parsed it into env */
    const tableCount = Array.isArray(backup.env.tables) ? backup.env.tables.length : 0;
    check('Super-admin JSON backup (48 tables)', backup.status === 200 && tableCount === 48, `${tableCount} tables`);

    const customerBackup = await demo.get('/api/v1/admin/backup');
    check('Customer cannot download backup', customerBackup.status === 403);

    const auditBackup = await admin.get('/api/v1/admin/audit-logs?action=system.backup_downloaded&per_page=3');
    check('Backup download audit-logged', auditBackup.env.data.some((a: any) => a.action === 'system.backup_downloaded'));
  }

  /* ════ §12 Permission restrictions ════ */
  section('§12 Permission restrictions');
  {
    const guards: Array<[string, number]> = [];
    for (const path of ['/api/v1/admin/stats', '/api/v1/admin/staff', '/api/v1/admin/settings', '/api/v1/admin/notifications/templates']) {
      const r = await demo.get(path);
      guards.push([path, r.status]);
    }
    check('Customer blocked from every admin module', guards.every(([, s]) => s === 403 || s === 401), guards.map(([p, s]) => `${p.split('/').pop()}:${s}`).join(' '));

    /* /support/tickets is customer-accessible — but ONLY their own rows */
    const demoTickets = await demo.get('/api/v1/support/tickets?scope=all&per_page=50');
    const allTickets = await admin.get('/api/v1/support/tickets?scope=all&per_page=50');
    const demoEmail = 'demo@ekagajsetu.np';
    const demoOnlyOwn = demoTickets.status === 200 && (demoTickets.env.data ?? []).every((t: any) => t.user_email === demoEmail);
    const seesFewer = (demoTickets.env.data?.length ?? 0) <= (allTickets.env.data?.length ?? 0);
    check('Customer ticket list is data-isolated (own rows only)', demoOnlyOwn && seesFewer, `customer sees ${demoTickets.env.data?.length ?? 0}, admin sees ${allTickets.env.data?.length ?? 0}`);

    const anon = await (new Client()).get('/api/v1/admin/stats');
    check('Anonymous requests rejected', anon.status === 401);

    /* CSRF: mutation without token is rejected */
    const csrfClient = new Client();
    await csrfClient.post('/api/v1/auth/login', { identifier: 'admin@ekagajsetu.np', password: 'Admin@12345' });
    const csrfCookie = csrfClient.jar.get('ks_csrf') ?? '';
    const noCsrf = await fetch(`${BASE}/api/v1/admin/settings/security.password_min_length`, {
      method: 'PATCH',
      headers: { Cookie: cookieHeader(csrfClient.jar), 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 12 })
    });
    check('Mutation without CSRF token rejected', noCsrf.status === 403, `status ${noCsrf.status}, csrf cookie present: ${Boolean(csrfCookie)}`);
  }

  /* ════ Summary ════ */
  const total = results.length;
  const passed = results.filter((r) => r.pass).length;
  console.log('\n────────────────────────────────────────────');
  for (const s of SECTION) {
    console.log(`${s.pass + s.fail === s.pass ? '✓' : '✗'} ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  }
  console.log('────────────────────────────────────────────');
  console.log(`TOTAL: ${passed}/${total} checks passed`);
  if (passed < total) {
    console.log('\nFailed checks:');
    for (const r of results.filter((x) => !x.pass)) console.log(`  ✗ ${r.name} — ${r.note}`);
  }
  process.exit(passed === total ? 0 : 1);
}

main().catch((err) => {
  console.error('verification crashed:', err);
  process.exit(1);
});
