/* ═══════════════════════════════════════════════════════════════
   Three-plan model — end-to-end verification (dev sandbox only).

   Verifies over HTTP + direct DB probes:
     1. Public catalogue shows exactly Free · Daily · Monthly
     2. Free tier: 1 doc/day, watermark on, paid cards locked
     3. Daily: 5 docs/day combined quota, no per-doc charge
     4. Monthly: 150 docs/period combined quota
     5. Expired subscription loses paid benefits
     6. Admin can change price / validity / quota
     7. Wrong-period purchase is rejected (weekly on daily plan)
   Run:  bun scripts/verify-three-plans.ts
   ═══════════════════════════════════════════════════════════════ */
import { D1Local } from '../src/adapters/d1-local';
import { checkServiceEntitlement, billingUsageSummary } from '../src/lib/billing';

const API = 'http://localhost:3001/api/v1';
let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}

async function j(res: Response): Promise<any> {
  return res.json().catch(() => ({}));
}

async function main() {
  const stamp = Date.now();
  const email = `threeplans-${stamp}@test.np`;
  const password = 'Test-Pass!77';

  /* 1 ── public catalogue ────────────────────────────────────── */
  console.log('\n1 · Public catalogue');
  const plansRes: any = (await (await fetch(`${API}/subscriptions/plans`)).json()) as any;
  const ids: string[] = plansRes.data.map((p: any) => p.id);
  ok('exactly 3 plans: free, daily, monthly', ids.length === 3 && ['free', 'daily', 'monthly'].every((x) => ids.includes(x)), JSON.stringify(ids));
  const dailyPlan = plansRes.data.find((p: any) => p.id === 'daily');
  const monthlyPlan = plansRes.data.find((p: any) => p.id === 'monthly');
  ok('daily: NPR 1,000 / 1 day / 5 docs', dailyPlan.price.daily === 1000 && dailyPlan.duration_days === 1 && dailyPlan.limits.total_daily === 5);
  ok('monthly: NPR 14,000 / 30 days / 150 docs', monthlyPlan.price.monthly === 14000 && monthlyPlan.duration_days === 30 && monthlyPlan.limits.total_period === 150);
  ok('free: 1 doc/day + watermark', plansRes.data.find((p: any) => p.id === 'free').limits.free_daily === 1 && plansRes.data.find((p: any) => p.id === 'free').limits.watermark === 1);

  /* 2 ── register a fresh customer ───────────────────────────── */
  console.log('\n2 · Free tier');
  const reg = await fetch(`${API}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: 'Three Plans Test', email, password, account_type: 'individual' })
  });
  const regBody = await j(reg);
  ok('register', reg.status === 201 || reg.status === 200, JSON.stringify(regBody));
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password })
  });
  const setCookies = login.headers.getSetCookie();
  const jar = setCookies.map((c: string) => c.split(';')[0]);
  const sessionCookie = jar.find((c: string) => c.startsWith('ks_session='));
  const csrfCookie = jar.find((c: string) => c.startsWith('ks_csrf='));
  /* double-submit: the ks_csrf COOKIE + matching X-CSRF-Token header */
  const cookie = [sessionCookie, csrfCookie].filter(Boolean).join('; ');
  const csrf = csrfCookie ? decodeURIComponent(csrfCookie.split('=').slice(1).join('=')) : '';
  const authHeaders = { 'Content-Type': 'application/json', Cookie: cookie, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) };
  ok('login', login.status === 200, String(login.status));
  const me: any = ((await (await fetch(`${API}/subscriptions/me`, { headers: { Cookie: cookie } })).json()) as any).data;
  ok('free plan applies without a subscription', me.plan?.id === 'free' || me.plan?.slug === 'free', JSON.stringify(me.plan?.id));
  ok('free daily limit = 1', me.usage.free.daily_limit === 1, JSON.stringify(me.usage?.free));
  ok('watermark reported on free tier', me.usage.watermark === true);

  const db = new D1Local('./data/kagazsetu.db');
  let userId: string | undefined = me.subscription?.user_id;
  if (!userId) {
    const row = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
    userId = row?.id;
  }
  if (!userId) throw new Error('no test user id');

  const freeSvc = await db.prepare("SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE slug = 'address-change'").first() as any;
  const paidSvc = await db.prepare("SELECT id, slug, is_free, price_npr, pricing_type, unlimited_free FROM services WHERE pricing_type = 'paid' LIMIT 1").first() as any;

  let e = await checkServiceEntitlement(db, userId, freeSvc);
  ok('free card allowed on free tier (0 used today)', e.allowed === true && e.watermark === true, e.reason);
  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('paid card requires payment on free tier', e.allowed === false && e.reasonCode === 'payment_required', e.reason);

  /* 3 ── insert one free usage → 1/day limit reached ──────────── */
  const nowIso = new Date().toISOString();
  const insUsage = async (type: 'free' | 'advanced', at: Date = new Date()) =>
    db.prepare(
      `INSERT INTO usage_records (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
       VALUES (?,?,?,?, 'document_generated', 1, 1, ?, ?, ?)`
    ).bind(crypto.randomUUID(), userId, freeSvc.id, null, at.toISOString().slice(0, 10), type, at.toISOString()).run();
  await insUsage('free');
  e = await checkServiceEntitlement(db, userId, freeSvc);
  ok('free card blocked after the daily 1-doc quota', e.allowed === false && e.reasonCode === 'free_limit_reached', e.reason);
  const usage = await billingUsageSummary(db, userId);
  ok('usage summary shows 1/1 free today', usage.free.used_today === 1 && usage.free.daily_limit === 1);

  /* 4 ── daily subscription: 5 per subscription period ────────── */
  console.log('\n3 · Daily subscription');
  /* The free-tier usage row above was generated BEFORE this
     subscription — it must not count against the subscription's
     period quota (Phase 2: "5 documents DURING the active period"),
     so the period starts with a clean ledger. */
  await db.prepare(`DELETE FROM usage_records WHERE user_id = ?`).bind(userId).run();
  const dailyPlanRow = await db.prepare("SELECT * FROM subscription_plans WHERE slug = 'daily'").first() as any;
  const subId = crypto.randomUUID();
  const startsAt = new Date();
  await db.prepare(
    `INSERT INTO subscriptions (id, user_id, plan_id, status, billing_period, starts_at, ends_at, auto_renew, created_at)
     VALUES (?,?,?,?, 'daily', ?, ?, 0, ?)`
  ).bind(subId, userId, dailyPlanRow.id, 'active', startsAt.toISOString(), new Date(startsAt.getTime() + 86_400_000).toISOString(), nowIso).run();

  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('paid card covered by daily sub (no per-doc charge)', e.allowed === true && e.reasonCode === 'ok_quota' && e.requiresPayment === false, e.reason);
  e = await checkServiceEntitlement(db, userId, freeSvc);
  ok('free card also allowed on daily sub', e.allowed === true, e.reason);

  for (let i = 0; i < 5; i++) await insUsage('advanced', new Date(startsAt.getTime() + (i + 1) * 1000)); /* 5 inside the subscription period */
  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('blocked at 5 documents for the day', e.allowed === false && e.reasonCode === 'quota_exceeded', e.reason);
  const uDaily = await billingUsageSummary(db, userId);
  ok('usage summary: unified 5/5 per day', uDaily.unified.active === true && uDaily.unified.used_period === 5 && uDaily.unified.period_limit === 5, JSON.stringify(uDaily.unified));

  /* 5 ── monthly: 150 per period ──────────────────────────────── */
  console.log('\n4 · Monthly subscription');
  const monthlyPlanRow = await db.prepare("SELECT * FROM subscription_plans WHERE slug = 'monthly'").first() as any;
  await db.prepare(`DELETE FROM usage_records WHERE user_id = ?`).bind(userId).run();
  await db.prepare(`UPDATE subscriptions SET status = 'cancelled', updated_at = ? WHERE id = ?`).bind(nowIso, subId).run();
  const subId2 = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO subscriptions (id, user_id, plan_id, status, billing_period, starts_at, ends_at, auto_renew, created_at)
     VALUES (?,?,?,?, 'monthly', ?, ?, 0, ?)`
  ).bind(subId2, userId, monthlyPlanRow.id, 'active', startsAt.toISOString(), new Date(startsAt.getTime() + 30 * 86_400_000).toISOString(), nowIso).run();

  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('paid card covered by monthly sub', e.allowed === true, e.reason);
  /* 149 inside the period → allowed, 150th slot blocked */
  for (let i = 0; i < 149; i++) await insUsage('advanced', new Date(startsAt.getTime() + i * 1000));
  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('149 used → still allowed', e.allowed === true, e.reason);
  await insUsage('advanced', new Date(startsAt.getTime() + 150_000));
  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('blocked at 150 documents for the period', e.allowed === false && e.reasonCode === 'quota_exceeded', e.reason);
  const uMonthly = await billingUsageSummary(db, userId);
  ok('usage summary: unified 150/150 per period', uMonthly.unified.period_limit === 150 && uMonthly.unified.used_period === 150, JSON.stringify(uMonthly.unified));

  /* 6 ── expired subscription loses paid benefits ─────────────── */
  console.log('\n5 · Expiry');
  await db.prepare(`UPDATE subscriptions SET ends_at = ? WHERE id = ?`).bind(new Date(Date.now() - 86_400_000).toISOString(), subId2).run();
  e = await checkServiceEntitlement(db, userId, paidSvc);
  ok('expired monthly → paid card requires payment again', e.allowed === false && e.reasonCode === 'payment_required', e.reason);
  const meAfter: any = ((await (await fetch(`${API}/subscriptions/me`, { headers: { Cookie: cookie } })).json()) as any).data;
  ok('expired sub not reported active', meAfter.usage.unified.active !== true, JSON.stringify(meAfter.usage?.unified));

  /* 7 ── admin controls ───────────────────────────────────────── */
  console.log('\n6 · Admin controls');
  const aLogin = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@ekagajsetu.np', password: 'Admin@12345' })
  });
  const aJar = aLogin.headers.getSetCookie().map((c: string) => c.split(';')[0]);
  const aSession = aJar.find((c: string) => c.startsWith('ks_session='));
  const aCsrfCookie = aJar.find((c: string) => c.startsWith('ks_csrf='));
  const adminCookie = [aSession, aCsrfCookie].filter(Boolean).join('; ');
  const adminCsrf = aCsrfCookie ? decodeURIComponent(aCsrfCookie.split('=').slice(1).join('=')) : '';
  const adminHeaders = { 'Content-Type': 'application/json', Cookie: adminCookie, ...(adminCsrf ? { 'X-CSRF-Token': adminCsrf } : {}) };
  ok('admin login', aLogin.status === 200, String(aLogin.status));

  const patch = await fetch(`${API}/admin/plans/daily`, {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ price_daily: 1200, duration_days: 2, limits_json: { ...(dailyPlan.limits ?? {}), total_daily: 7 } })
  });
  ok('admin PATCH daily price/validity/quota', patch.status === 200, `${patch.status} ${JSON.stringify(await j(patch))}`);
  const plansAfter: any = await (await fetch(`${API}/subscriptions/plans`)).json();
  const dailyAfter = plansAfter.data.find((p: any) => p.id === 'daily');
  ok('new price live on public catalogue', dailyAfter.price.daily === 1200 && dailyAfter.duration_days === 2 && dailyAfter.limits.total_daily === 7, JSON.stringify(dailyAfter.price));

  /* restore defaults */
  await fetch(`${API}/admin/plans/daily`, {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ price_daily: 1000, duration_days: 1, limits_json: { ...(dailyAfter.limits ?? {}), total_daily: 5 } })
  });

  /* 8 ── wrong-period purchase rejected ───────────────────────── */
  console.log('\n7 · Period guard');
  const badSub = await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify({ plan_id: 'daily', billing_period: 'weekly' })
  });
  ok("buying 'daily' at weekly period rejected", badSub.status === 422 || badSub.status === 400, String(badSub.status));
  const badSub2 = await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify({ plan_id: 'starter', billing_period: 'monthly' })
  });
  ok('hidden legacy plan not purchasable', badSub2.status === 409 || badSub2.status === 404 || badSub2.status === 422, String(badSub2.status));

  /* cleanup ───────────────────────────────────────────────────── */
  await db.prepare(`DELETE FROM usage_records WHERE user_id = ?`).bind(userId).run();
  await db.prepare(`DELETE FROM subscriptions WHERE user_id = ?`).bind(userId).run();
  await db.prepare(`DELETE FROM user_sessions WHERE user_id = ?`).bind(userId).run();
  await db.prepare(`DELETE FROM users WHERE id = ?`).bind(userId).run();
  db.close();

  console.log(`\n═══════ ${passed} passed · ${failed} failed ═══════`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => { console.error('FATAL', err); process.exit(1); });
