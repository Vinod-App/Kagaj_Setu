/* ════════════════════════════════════════════════════════════════
   Phase 2 — Document Access, Subscription Quota & One-Time
   Service Payment — end-to-end verification (dev sandbox only).

   All 15 mandated test cases over HTTP (the real API surface) plus
   direct DB probes for ledger assertions:

     1.  Free user generates one Free document
     2.  Same user attempts another Free document same day — blocked
     3.  Same user re-downloads the first document — allowed
     4.  Daily subscriber generates 5 documents — allowed
     5.  Daily subscriber attempts a sixth — blocked
     6.  Monthly subscriber generates 150 documents — allowed
     7.  Monthly subscriber attempts the 151st — blocked
     8.  Active subscriber uses a Paid Service Card — no extra fee
     9.  Non-subscriber uses a Paid Service Card — payment required
     10. Payment not verified — final document blocked
     11. Admin verifies the payment — final document available
     12. One-time purchaser re-downloads — no additional payment
     13. Expired subscriber attempts a new document — blocked
     14. Previously generated documents remain accessible after expiry
     15. Other services and existing forms remain unchanged

   Run:  bun scripts/verify-phase2-access.ts
   ════════════════════════════════════════════════════════════════ */
import { D1Local } from '../src/adapters/d1-local';
import { unzipSync } from 'fflate';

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

/* ── session helper: register + login (cookie + CSRF double-submit) ── */
async function newUser(label: string) {
  const email = `p2-${label}-${Date.now()}@test.np`;
  const password = 'Test-Pass!77';
  await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: `Phase2 ${label}`, email, password, account_type: 'individual' })
  });
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password })
  });
  const jar = login.headers.getSetCookie().map((c) => c.split(';')[0]);
  const sessionCookie = jar.find((c) => c.startsWith('ks_session='));
  const csrfCookie = jar.find((c) => c.startsWith('ks_csrf='));
  const cookie = [sessionCookie, csrfCookie].filter(Boolean).join('; ');
  const csrf = csrfCookie ? decodeURIComponent(csrfCookie.split('=').slice(1).join('=')) : '';
  const headers = { 'Content-Type': 'application/json', Cookie: cookie, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) };
  return { email, headers, cookie };
}

const NIBEDAN_DATA = {
  office_name: 'Ward Office',
  applicant_name: 'Phase Two Tester',
  applicant_citizenship: '27-01-70-01234',
  applicant_phone: '9800000001',
  subject: 'शेयर हस्तान्तरण सम्बन्धी निवेदन',
  body: 'माथि उल्लिखित विषयमा निवेदन गरिएको छ।',
  date_bs: '2082-08-02'
};

const NAME_CHANGE_DATA = {
  company_name: 'फेज टु ट्रेडिङ प्रा. लि.',
  company_name_en: 'Phase Two Trading Pvt. Ltd.',
  registration_no: '१९२३४५/६७/०८३',
  pan_no: '६०१२३४५६७',
  registered_address: 'काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड',
  new_company_name: 'नयाँ फेज टु ट्रेडिङ प्रा. लि.',
  new_company_name_en: 'New Phase Two Trading Pvt. Ltd.',
  director_name: 'रमेश शर्मा',
  director_address: 'ललितपुर महानगरपालिका वडा नं. ३',
  meeting_date: '2082-08-15',
  application_date: '2082-08-20',
  fiscal_year: '2082-083',
  dispatch_no: '१२३'
};

const db = new D1Local('./data/kagazsetu.db');

async function createDoc(sess: { headers: Record<string, string> }, serviceSlug: string, fieldData: Record<string, unknown>) {
  const res = await fetch(`${API}/documents`, {
    method: 'POST',
    headers: sess.headers,
    body: JSON.stringify({ service_id: serviceSlug, field_data: fieldData })
  });
  const body = await j(res);
  return { status: res.status, id: body?.data?.id as string | undefined, body };
}

async function generateDoc(sess: { headers: Record<string, string> }, docId: string) {
  const res = await fetch(`${API}/documents/${docId}/generate`, {
    method: 'POST',
    headers: sess.headers,
    body: JSON.stringify({ format: 'both' })
  });
  const body = await j(res);
  return { status: res.status, body, raw: res };
}

async function filesOf(sess: { cookie: string }, docId: string) {
  const res = await fetch(`${API}/documents/${docId}/files`, { headers: { Cookie: sess.cookie } });
  return (await j(res))?.data ?? [];
}

async function downloadFile(sess: { cookie: string }, fileId: string) {
  const res = await fetch(`${API}/documents/files/${fileId}/download`, { headers: { Cookie: sess.cookie } });
  return { status: res.status, res };
}

/** Buy a plan over the real gateway path: subscribe → initiate → sandbox approve. */
async function buyPlan(sess: { headers: Record<string, string> }, planSlug: 'daily' | 'monthly') {
  const sub = await fetch(`${API}/subscriptions`, {
    method: 'POST',
    headers: sess.headers,
    body: JSON.stringify({ plan_id: planSlug, billing_period: planSlug })
  });
  const subBody = await j(sub);
  if (sub.status !== 201) return { ok: false, step: 'subscribe', status: sub.status, body: subBody };
  const invoiceId = subBody.data.invoice.id;
  const init = await fetch(`${API}/payments/initiate`, {
    method: 'POST',
    headers: sess.headers,
    body: JSON.stringify({ gateway: 'khalti', invoice_id: invoiceId })
  });
  const initBody = await j(init);
  if (init.status !== 201 && !(initBody?.data?.reused)) return { ok: false, step: 'initiate', status: init.status, body: initBody };
  const txnId = initBody.data.transaction.id;
  const decide = await fetch(`${API}/payments/simulator/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transaction_id: txnId, decision: 'approve' })
  });
  const decideBody = await j(decide);
  return { ok: decideBody?.data?.status === 'success', step: 'settle', txnId, body: decideBody };
}

/** Seed completed generation ledger rows inside a subscription period. */
async function seedUsage(userId: string, docType: 'free' | 'advanced', count: number, serviceId: string | null, at: Date = new Date()) {
  for (let i = 0; i < count; i++) {
    await db
      .prepare(
        `INSERT INTO usage_records (id, user_id, service_id, document_id, usage_type, quantity, quota_included, period_key, document_type, created_at)
         VALUES (?,?,?,?, 'document_generated', 1, 1, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        userId,
        serviceId,
        null,
        at.toISOString().slice(0, 10),
        docType,
        new Date(at.getTime() + i).toISOString()
      )
      .run();
  }
}

async function userIdOf(email: string): Promise<string> {
  const row = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
  if (!row) throw new Error(`user not found: ${email}`);
  return row.id;
}

async function usageCount(userId: string, type: 'document_generated' | 'document_reserved'): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM usage_records WHERE user_id = ? AND usage_type = ?`)
    .bind(userId, type)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function main() {
  console.log('Phase 2 — Document access, subscription quota & one-time service payment\n');

  /* expected one-time price for the paid card (admin-configured, DB truth) */
  const nameChange = await db
    .prepare("SELECT id, price_npr FROM services WHERE slug = 'name-change'")
    .first<{ id: string; price_npr: number }>();
  const priceRow = await db
    .prepare(`SELECT price_npr FROM pricing_items WHERE service_id = ? AND kind = 'document' AND is_active = 1 ORDER BY updated_at DESC LIMIT 1`)
    .bind(nameChange!.id)
    .first<{ price_npr: number }>();
  const nameChangePrice = priceRow?.price_npr ?? nameChange!.price_npr;

  /* ════════════════ 1–3 · FREE USER ════════════════ */
  console.log('1 · Free user rules (tests 1–3)');
  const alice = await newUser('free');
  const aliceId = await userIdOf(alice.email);

  const doc1 = await createDoc(alice, 'nibedan', NIBEDAN_DATA);
  const gen1 = await generateDoc(alice, doc1.id!);
  ok('1. free user generates one free document', gen1.status === 201, `create ${doc1.status} generate ${gen1.status} ${JSON.stringify(gen1.body?.error?.message ?? '')}`);
  ok('1. generation consumed exactly one daily quota slot', (await usageCount(aliceId, 'document_generated')) === 1);
  const gen1Files = await filesOf(alice, doc1.id!);
  const docxFile = gen1Files.find((f: any) => f.format === 'docx');
  const pdfFile = gen1Files.find((f: any) => f.format === 'pdf');
  ok('1. PDF and DOCX files produced', Boolean(docxFile && pdfFile), JSON.stringify(gen1Files.map((f: any) => f.format)));

  /* watermark: free-tier DOCX must carry the eKagajSetu logo mark */
  if (docxFile) {
    const dl = await downloadFile(alice, docxFile.id);
    const bytes = new Uint8Array(await dl.res.arrayBuffer());
    let watermarked = false;
    try {
      const files = unzipSync(bytes);
      for (const name of Object.keys(files)) {
        if (name.endsWith('.xml') && new TextDecoder().decode(files[name]).includes('eKagajSetu')) {
          watermarked = true;
          break;
        }
      }
    } catch { /* not a zip */ }
    ok('1. free-plan document carries the eKagajSetu watermark', dl.status === 200 && watermarked);
  }

  const doc2 = await createDoc(alice, 'address-change', { company_name: 'दोस्रो कम्पनी' });
  const gen2 = await generateDoc(alice, doc2.id!);
  ok('2. second free document on the same day — blocked', gen2.status === 402 && gen2.body?.error?.details?.action === 'upgrade', `${gen2.status} ${JSON.stringify(gen2.body?.error?.message ?? '')}`);

  const dl1 = docxFile ? await downloadFile(alice, docxFile.id) : null;
  ok('3. re-download of the first document — allowed', dl1?.status === 200, String(dl1?.status));
  const regen1 = await generateDoc(alice, doc1.id!);
  ok('3. re-generation of the first document — allowed (no second payment/quota)', regen1.status === 201, `${regen1.status}`);
  ok('3. re-generation did NOT consume another daily quota', (await usageCount(aliceId, 'document_generated')) === 1);

  /* ════════════════ 4–5 · DAILY SUBSCRIBER ════════════════ */
  console.log('\n2 · Daily subscriber (tests 4–5)');
  const bob = await newUser('daily');
  const bobId = await userIdOf(bob.email);
  const buyDaily = await buyPlan(bob, 'daily');
  ok('4. daily subscription purchased (NPR 1,000 / 1 day / 5 docs)', buyDaily.ok, JSON.stringify(buyDaily.body?.error?.message ?? ''));

  const bobSub = await db.prepare(`SELECT s.* FROM subscriptions s WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 1`).bind(bobId).first() as any;
  ok('4. subscription anchored for quota accounting', Boolean(bobSub?.quota_anchor_at), bobSub?.quota_anchor_at ?? 'null');

  await seedUsage(bobId, 'advanced', 4, null);
  const doc3 = await createDoc(bob, 'nibedan', NIBEDAN_DATA);
  const gen3 = await generateDoc(bob, doc3.id!);
  ok('4. daily subscriber generates 5 documents — allowed', gen3.status === 201, `${gen3.status} ${JSON.stringify(gen3.body?.error?.message ?? '')}`);

  const doc4 = await createDoc(bob, 'address-change', {});
  const gen4 = await generateDoc(bob, doc4.id!);
  ok('5. sixth document — blocked (quota exceeded)', gen4.status === 402 && gen4.body?.error?.details?.action === 'upgrade', `${gen4.status} ${JSON.stringify(gen4.body?.error?.message ?? '')}`);

  /* ════════════════ 6–8 · MONTHLY SUBSCRIBER ════════════════ */
  console.log('\n3 · Monthly subscriber (tests 6–8)');
  const carol = await newUser('monthly');
  const carolId = await userIdOf(carol.email);
  const buyMonthly = await buyPlan(carol, 'monthly');
  ok('6. monthly subscription purchased (NPR 14,000 / 30 days / 150 docs)', buyMonthly.ok, JSON.stringify(buyMonthly.body?.error?.message ?? ''));

  /* §6 subscription priority: paid service card WITHOUT extra fee */
  const doc5 = await createDoc(carol, 'name-change', NAME_CHANGE_DATA);
  const gen5 = await generateDoc(carol, doc5.id!);
  const carolTxns = await db.prepare(`SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?`).bind(carolId).first<{ n: number }>();
  ok('8. active subscriber uses a Paid Service Card — no extra fee charged', gen5.status === 201 && (carolTxns?.n ?? 0) >= 1 && gen5.body?.data !== undefined && gen5.body?.error === undefined, `${gen5.status} txns=${carolTxns?.n} ${JSON.stringify(gen5.body?.error?.message ?? '')}`);
  /* the only transactions for carol are the subscription purchase — no per-document sale */
  const carolDocTxns = await db.prepare(`SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND document_id IS NOT NULL`).bind(carolId).first<{ n: number }>();
  ok('8. no per-document transaction created for the subscriber', (carolDocTxns?.n ?? 0) === 0, String(carolDocTxns?.n));

  /* 150-per-period: 1 already used (paid card above) + 148 seeded + 150th real */
  await seedUsage(carolId, 'advanced', 148, null);
  const doc6 = await createDoc(carol, 'nibedan', NIBEDAN_DATA);
  const gen6 = await generateDoc(carol, doc6.id!);
  ok('6. monthly subscriber reaches 150 documents — allowed', gen6.status === 201, `${gen6.status} ${JSON.stringify(gen6.body?.error?.message ?? '')}`);

  const doc7 = await createDoc(carol, 'address-change', {});
  const gen7 = await generateDoc(carol, doc7.id!);
  ok('7. document 151 — blocked (quota exhausted)', gen7.status === 402 && gen7.body?.error?.details?.action === 'upgrade', `${gen7.status} ${JSON.stringify(gen7.body?.error?.message ?? '')}`);

  /* dashboard shows the monthly window with the right remaining count */
  const carolDash = await j(await fetch(`${API}/users/me/dashboard`, { headers: { Cookie: carol.cookie } }));
  const carolQuota = carolDash?.data?.quota;
  ok('8. dashboard reports monthly quota 150 / 150 used', carolQuota?.window === 'monthly' && carolQuota?.limit === 150 && carolQuota?.used === 150 && carolQuota?.exhausted === true && carolQuota?.remaining === 0, JSON.stringify(carolQuota));

  /* ════════════════ 9–12 · ONE-TIME SERVICE PAYMENT ════════════════ */
  console.log('\n4 · Paid Service Card one-time payment (tests 9–12)');
  const doc8 = await createDoc(alice, 'name-change', NAME_CHANGE_DATA);
  const gen8 = await generateDoc(alice, doc8.id!);
  ok('9. non-subscriber on a Paid Service Card — one-time payment required', gen8.status === 402 && gen8.body?.error?.details?.requires_payment === true && gen8.body?.error?.details?.amount_npr === nameChangePrice, `${gen8.status} ${JSON.stringify(gen8.body?.error?.details ?? {})}`);

  const init1 = await j(await fetch(`${API}/payments/initiate`, {
    method: 'POST',
    headers: alice.headers,
    body: JSON.stringify({ gateway: 'khalti', document_id: doc8.id })
  }));
  const txnId = init1?.data?.transaction?.id;
  ok('9. payment session created at the admin-configured price', Boolean(txnId) && init1?.data?.transaction?.amount_npr === nameChangePrice, JSON.stringify(init1?.data?.transaction?.amount_npr));

  /* duplicate initiation must reuse the open session, never double-sell */
  const init2 = await j(await fetch(`${API}/payments/initiate`, {
    method: 'POST',
    headers: alice.headers,
    body: JSON.stringify({ gateway: 'khalti', document_id: doc8.id })
  }));
  ok('9. duplicate initiate reuses the same pending purchase', init2?.data?.reused === true && init2?.data?.transaction?.id === txnId, JSON.stringify(init2?.data?.reused));

  const gen8b = await generateDoc(alice, doc8.id!);
  const files8 = await filesOf(alice, doc8.id!);
  ok('10. payment NOT verified — final document still blocked', gen8b.status === 402 && files8.length === 0, `${gen8b.status} files=${files8.length}`);

  /* admin manual verification releases the purchased document */
  const adminLogin = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@ekagajsetu.np', password: 'Admin@12345' })
  });
  const aJar = adminLogin.headers.getSetCookie().map((c) => c.split(';')[0]);
  const adminHeaders = {
    'Content-Type': 'application/json',
    Cookie: aJar.filter(Boolean).join('; '),
    ...(aJar.find((c) => c.startsWith('ks_csrf=')) ? { 'X-CSRF-Token': decodeURIComponent(aJar.find((c) => c.startsWith('ks_csrf='))!.split('=').slice(1).join('=')) } : {})
  };
  const verifyRes = await j(await fetch(`${API}/payments/${txnId}/verify-manual`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ decision: 'verify', note: 'Phase 2 verification script' })
  }));
  ok('11. admin verifies the payment', verifyRes?.data?.transaction?.status === 'success' && verifyRes?.data?.changed === true, JSON.stringify(verifyRes?.data?.note ?? verifyRes?.error?.message));

  const gen8c = await generateDoc(alice, doc8.id!);
  const files8c = await filesOf(alice, doc8.id!);
  ok('11. verified one-time payment — final document generated', gen8c.status === 201 && files8c.length >= 1, `${gen8c.status} files=${files8c.length}`);

  const paidDocx = files8c.find((f: any) => f.format === 'docx');
  const redl = paidDocx ? await downloadFile(alice, paidDocx.id) : null;
  ok('12. one-time purchaser re-downloads the paid document — no additional payment', redl?.status === 200, String(redl?.status));
  const regen8 = await generateDoc(alice, doc8.id!);
  ok('12. re-generation of the paid document — no second charge', regen8.status === 201, String(regen8.status));
  const reinit = await j(await fetch(`${API}/payments/initiate`, {
    method: 'POST',
    headers: alice.headers,
    body: JSON.stringify({ gateway: 'khalti', document_id: doc8.id })
  }));
  ok('12. repurchase of the same document refused', reinit?.error?.code === 'CONFLICT', JSON.stringify(reinit?.error?.code));

  /* ownership isolation — another user cannot touch alice's files */
  const mallory = await newUser('isolation');
  const steal = paidDocx ? await downloadFile(mallory, paidDocx.id) : null;
  ok('7b. another user cannot download my document', steal?.status === 403 || steal?.status === 404, String(steal?.status));

  /* ════════════════ 13–14 · EXPIRY ════════════════ */
  console.log('\n5 · Subscription expiry (tests 13–14)');
  const carolSub = await db.prepare(`SELECT id FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`).bind(carolId).first() as any;
  await db.prepare(`UPDATE subscriptions SET ends_at = ? WHERE id = ?`).bind(new Date(Date.now() - 3_600_000).toISOString(), carolSub.id).run();

  /* a NEW paid-card document must now require the one-time fee —
     the expired subscription no longer waives it (§6 benefits end
     immediately at expiry; the Free tier only covers free cards) */
  const doc9 = await createDoc(carol, 'name-change', NAME_CHANGE_DATA);
  const gen9 = await generateDoc(carol, doc9.id!);
  ok('13. expired subscriber attempts a new document — subscription benefits blocked', gen9.status === 402 && gen9.body?.error?.details?.requires_payment === true, `${gen9.status} ${JSON.stringify(gen9.body?.error?.details ?? gen9.body?.error?.message ?? '')}`);

  const doc5Files = await filesOf(carol, doc5.id!);
  const doc5Docx = doc5Files.find((f: any) => f.format === 'docx');
  const re_dl = doc5Docx ? await downloadFile(carol, doc5Docx.id) : null;
  ok('14. documents generated under the expired subscription remain downloadable', re_dl?.status === 200, String(re_dl?.status));
  const regen5 = await generateDoc(carol, doc5.id!);
  ok('14. previously generated document can still be re-generated (no new payment)', regen5.status === 201, String(regen5.status));

  /* ════════════════ 15 · OTHER SERVICES UNCHANGED ════════════════ */
  console.log('\n6 · Everything else unchanged (test 15)');
  const services = await j(await fetch(`${API}/services?per_page=100`));
  const list = services?.data ?? [];
  const nibedanSvc = list.find((s: any) => s.slug === 'nibedan');
  const nameChangeSvc = list.find((s: any) => s.slug === 'name-change');
  ok('15. public service catalogue intact (free + paid cards present)', list.length >= 20 && nibedanSvc?.free === 1 && nameChangeSvc?.price === nameChange!.price_npr, `count=${list.length}`);

  const dave = await newUser('fresh');
  const doc10 = await createDoc(dave, 'nibedan', NIBEDAN_DATA);
  const gen10 = await generateDoc(dave, doc10.id!);
  ok('15. fresh visitor still generates a free document (1/day) unchanged', gen10.status === 201, String(gen10.status));

  const plansRes = await j(await fetch(`${API}/subscriptions/plans`));
  const planIds = (plansRes?.data ?? []).map((p: any) => p.id).sort();
  ok('15. pricing still shows exactly Free / Daily / Monthly', JSON.stringify(planIds) === JSON.stringify(['daily', 'free', 'monthly']), JSON.stringify(planIds));

  console.log(`\n═══════ ${passed} passed · ${failed} failed ═══════`);
  process.exit(failed > 0 ? 1 : 0);
}

await main();
