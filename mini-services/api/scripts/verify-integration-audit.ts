/* ═══════════════════════════════════════════════════════════════
   FINAL INTEGRATION AUDIT — security-hardening regression checks.

   Covers the fixes introduced by the Phase 1–3 integration audit
   that the original phase scripts do not exercise:
     1. Forged ConnectIPS callback claiming SUCCESS never settles —
        settlement requires the provider's official status API.
     2. Forged IME Pay callback claiming SUCCESS never settles.
     3. Free-tier quota race: two PARALLEL generations on two drafts
        → exactly one succeeds (atomic check-and-reserve).
     4. Subscriber period-quota race: parallel generations cannot
        exceed the plan quota window.
     5. Duplicate Transaction ID submitted concurrently to two open
        payments → exactly one accepted, one 409 (UNIQUE guard).
     6. Partial-settlement REPAIR: a settlement that crashed after
        flipping the transaction (invoice unpaid, subscription
        pending) is completed by the admin verify retry.
     7. Cross-user payment privacy: another user cannot read a
        foreign manual payment status (403).
   Run:  bun scripts/verify-integration-audit.ts
   ═══════════════════════════════════════════════════════════════ */
import { D1Local } from '../src/adapters/d1-local';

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
interface Sess { headers: Record<string, string>; cookie: string; email: string }
async function login(identifier: string, password: string): Promise<Sess> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password })
  });
  const jar = res.headers.getSetCookie().map((c) => c.split(';')[0]);
  const csrfCookie = jar.find((c) => c.startsWith('ks_csrf='));
  return {
    headers: { 'Content-Type': 'application/json', Cookie: jar.filter(Boolean).join('; '), ...(csrfCookie ? { 'X-CSRF-Token': decodeURIComponent(csrfCookie.split('=').slice(1).join('=')) } : {}) },
    cookie: jar.filter(Boolean).join('; '),
    email: identifier
  };
}
async function newUser(tag: string): Promise<Sess> {
  const email = `audit-${tag}-${Date.now()}@test.np`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const reg = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: `Audit ${tag}`, email, password: 'Audit!Test2025', account_type: 'individual' })
    });
    if (reg.status === 201) break;
    console.log(`  … register ${tag} → ${reg.status}, retrying`);
    await new Promise((r) => setTimeout(r, 1500));
    if (attempt === 3) throw new Error(`register ${tag} failed: ${reg.status}`);
  }
  const sess = await login(email, 'Audit!Test2025');
  if (!sess.cookie.includes('ks_session')) throw new Error(`login ${tag} failed (no session cookie)`);
  return sess;
}
async function createDoc(sess: Sess, serviceSlug: string, fieldData: Record<string, unknown>) {
  const res = await fetch(`${API}/documents`, {
    method: 'POST', headers: sess.headers,
    body: JSON.stringify({ service_id: serviceSlug, field_data: fieldData })
  });
  const body = await j(res);
  return { status: res.status, id: body?.data?.id as string | undefined };
}

/* Free-card and paid-card field data (same shapes the phase scripts use). */
const NIBEDAN_DATA = {
  office_name: 'Ward Office',
  applicant_name: 'Audit Tester',
  applicant_citizenship: '27-01-70-01234',
  applicant_phone: '9800000001',
  subject: 'शेयर हस्तान्तरण सम्बन्धी निवेदन',
  body: 'माथि उल्लिखित विषयमा निवेदन गरिएको छ।',
  date_bs: '2082-08-02'
};
const NAME_CHANGE_DATA = {
  company_name: 'अडिट ट्रेडिङ प्रा. लि.',
  company_name_en: 'Audit Trading Pvt. Ltd.',
  registration_no: '१९२३४५/६७/०८३',
  pan_no: '६०१२३४५६७',
  registered_address: 'काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड',
  new_company_name: 'नयाँ अडिट ट्रेडिङ प्रा. लि.',
  new_company_name_en: 'New Audit Trading Pvt. Ltd.',
  director_name: 'रमेश शर्मा',
  director_address: 'ललितपुर महानगरपालिका वडा नं. ३',
  meeting_date: '2082-08-15',
  application_date: '2082-08-20',
  fiscal_year: '2082-083',
  dispatch_no: '१२३'
};

async function setGateway(sess: Sess, code: string, enabled: boolean) {
  const r = await fetch(`${API}/admin/gateways/${code}`, {
    method: 'PATCH', headers: sess.headers,
    body: JSON.stringify({ is_enabled: enabled })
  });
  return r.status;
}

/* Minimal valid 1×1 PNG payment screenshot (same fixture the phase9
 * script uses). The active QR may require a proof — always attach. */
const PROOF_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function proofPngBytes(): Uint8Array {
  return Uint8Array.from(atob(PROOF_PNG_B64), (ch) => ch.charCodeAt(0));
}

/** Submit a Transaction ID (multipart with proof — works whether or not
 * the admin requires a screenshot). */
async function submitTxnId(sess: Sess, txnId: string, transactionId: string): Promise<{ status: number; body: any }> {
  const fd = new FormData();
  fd.append('transaction_id', transactionId);
  fd.append('paid_at', new Date().toISOString());
  fd.append('proof', new File([proofPngBytes()], 'payment-proof.png', { type: 'image/png' }));
  const res = await fetch(`${API}/payments/manual/${txnId}/submit`, {
    method: 'POST',
    headers: { Cookie: sess.cookie, 'X-CSRF-Token': sess.headers['X-CSRF-Token'] ?? '' },
    body: fd
  });
  return { status: res.status, body: await j(res) };
}

async function main() {
  const db = new D1Local('./data/kagazsetu.db');
  const admin = await login('admin@ekagajsetu.np', 'Admin@12345');

  /* ══════════ 1–2 · FORGED UNSIGNED CALLBACKS ══════════ */
  console.log('\n1–2 · Forged unsigned gateway callbacks never settle');
  /* Enable the gateways for the test, restore them after. */
  await setGateway(admin, 'connectips', true);
  await setGateway(admin, 'ime_pay', true);
  try {
    const cases: Array<{ gateway: string; payload: (txnId: string) => Record<string, unknown> }> = [
      { gateway: 'connectips', payload: (txnId) => ({ TXNID: txnId, STATUS: 'SUCCESS', BANKTXNID: 'FORGED-123' }) },
      { gateway: 'ime_pay', payload: (txnId) => ({ RefId: txnId, Status: 'SUCCESS', TransactionId: 'FORGED-456' }) }
    ];
    for (const { gateway, payload } of cases) {
      const eve = await newUser(`forge-${gateway}`);
      const doc = await createDoc(eve, 'name-change', NAME_CHANGE_DATA);
      const init = await j(await fetch(`${API}/payments/initiate`, {
        method: 'POST', headers: eve.headers,
        body: JSON.stringify({ gateway, document_id: doc.id })
      }));
      const txnId = init?.data?.transaction?.id as string | undefined;
      ok(`${gateway}: payment session opened`, Boolean(txnId), JSON.stringify(init?.error?.message ?? ''));

      /* Forge the provider callback — claims SUCCESS without any proof. */
      const forged = await fetch(`${API}/payments/webhooks/${gateway}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(txnId ? payload(txnId) : {})
      });
      const forgedBody = await j(forged);
      const txnRow = txnId
        ? await db.prepare('SELECT status FROM transactions WHERE id = ?').bind(txnId).first<{ status: string }>()
        : null;
      ok(`${gateway}: forged SUCCESS callback did NOT settle (status='${txnRow?.status}')`,
        forged.status === 200 && txnRow?.status === 'pending',
        JSON.stringify({ http: forged.status, api: forgedBody?.data?.status ?? forgedBody?.error?.message }));
    }
  } finally {
    await setGateway(admin, 'connectips', false);
    await setGateway(admin, 'ime_pay', false);
  }

  /* ══════════ 3 · FREE-TIER QUOTA RACE (PARALLEL) ══════════ */
  console.log('\n3 · Free-tier parallel quota race (1/day, atomic guard)');
  {
    const alice = await newUser('race-free');
    const docs = await Promise.all([
      createDoc(alice, 'nibedan', { ...NIBEDAN_DATA, subject: 'पहिलो निवेदन' }),
      createDoc(alice, 'nibedan', { ...NIBEDAN_DATA, subject: 'दोस्रो निवेदन' })
    ]);
    ok('two free-card drafts created', docs.every((d) => Boolean(d.id)), JSON.stringify(docs.map((d) => d.status)));
    const results = await Promise.all(docs.map((d) =>
      fetch(`${API}/documents/${d.id}/generate`, { method: 'POST', headers: alice.headers, body: JSON.stringify({ format: 'pdf' }) }).then((r) => r.status)
    ));
    const succeeded = results.filter((s) => s === 201).length;
    const blocked = results.filter((s) => s === 402).length;
    ok('parallel generation → exactly 1 success + 1 blocked', succeeded === 1 && blocked === 1, JSON.stringify(results));
    const used = await db
      .prepare(`SELECT COUNT(*) AS n FROM usage_records u JOIN users e ON e.id = u.user_id WHERE e.email = ? AND (u.usage_type = 'document_generated' OR (u.usage_type = 'document_reserved' AND u.created_at >= ?))`)
      .bind(alice.email, new Date(Date.now() - 10 * 60_000).toISOString())
      .first<{ n: number }>();
    ok('free-tier ledger holds exactly 1 counted row', (used?.n ?? 0) === 1, `n=${used?.n}`);
  }

  /* ══════════ 4 · SUBSCRIBER PERIOD-QUOTA RACE ══════════ */
  console.log('\n4 · Daily subscriber period-quota race (5/period, atomic guard)');
  {
    const bob = await newUser('race-daily');
    /* subscribe → pending invoice → manual QR payment → admin verify */
    const subRes = await j(await fetch(`${API}/subscriptions`, { method: 'POST', headers: bob.headers, body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' }) }));
    const invoiceId = subRes?.data?.invoice?.id;
    ok('Daily subscription purchase started pending payment', Boolean(invoiceId) && subRes?.data?.subscription?.status === 'pending_payment', JSON.stringify(subRes?.error?.message ?? ''));
    const init = await j(await fetch(`${API}/payments/initiate`, {
      method: 'POST', headers: bob.headers,
      body: JSON.stringify({ gateway: 'manual', invoice_id: invoiceId })
    }));
    const txnId = init?.data?.transaction?.id;
    ok('daily manual payment opened', Boolean(txnId), JSON.stringify(init?.error?.message ?? ''));
    const submit = await submitTxnId(bob, txnId, `AUDRACE${Date.now().toString(36).toUpperCase()}`);
    ok('Transaction ID submitted', submit.status === 201, `${submit.status} ${JSON.stringify(submit.body?.error?.message ?? '')}`);
    const verify = await j(await fetch(`${API}/admin/payments/verifications/${txnId}/verify`, {
      method: 'POST', headers: admin.headers, body: JSON.stringify({ note: 'audit race test' })
    }));
    ok('admin verified the Daily payment', verify?.data?.transaction?.status === 'success', JSON.stringify(verify?.error?.message ?? ''));

    /* consume 4 of 5 slots, then race two parallel generations for the last slot */
    const docs: string[] = [];
    for (let i = 0; i < 6; i++) {
      const d = await createDoc(bob, 'nibedan', { ...NIBEDAN_DATA, subject: `दैनिक ${i + 1}` });
      if (d.id) docs.push(d.id);
    }
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${API}/documents/${docs[i]}/generate`, { method: 'POST', headers: bob.headers, body: JSON.stringify({ format: 'pdf' }) });
      if (r.status !== 201) ok(`slot ${i + 1} generation`, false, String(r.status));
    }
    const parallel = await Promise.all([docs[4], docs[5]].map((id) =>
      fetch(`${API}/documents/${id}/generate`, { method: 'POST', headers: bob.headers, body: JSON.stringify({ format: 'pdf' }) }).then((r) => r.status)
    ));
    ok('parallel race for slot 5 → exactly one 201, one 402',
      parallel.filter((s) => s === 201).length === 1 && parallel.filter((s) => s === 402).length === 1,
      JSON.stringify(parallel));
    const used = await db
      .prepare(`SELECT COUNT(*) AS n FROM usage_records u JOIN users e ON e.id = u.user_id WHERE e.email = ? AND (u.usage_type = 'document_generated' OR (u.usage_type = 'document_reserved' AND u.created_at >= ?))`)
      .bind(bob.email, new Date(Date.now() - 10 * 60_000).toISOString())
      .first<{ n: number }>();
    ok('quota ledger respects the 5-document window', (used?.n ?? 0) <= 5, `n=${used?.n}`);
  }

  /* ══════════ 5 · DUPLICATE TXN ID CONCURRENT SUBMISSION ══════════ */
  console.log('\n5 · Duplicate Transaction ID — concurrent submissions');
  {
    const carol = await newUser('dup-txn');
    const dave = await newUser('dup-txn-2');
    const docC = await createDoc(carol, 'name-change', NAME_CHANGE_DATA);
    const docD = await createDoc(dave, 'name-change', { ...NAME_CHANGE_DATA, company_name: 'डुप्लिकेट प्रा. लि.', new_company_name: 'नयाँ डुप्लिकेट प्रा. लि.' });
    const initC = await j(await fetch(`${API}/payments/initiate`, { method: 'POST', headers: carol.headers, body: JSON.stringify({ gateway: 'manual', document_id: docC.id }) }));
    const initD = await j(await fetch(`${API}/payments/initiate`, { method: 'POST', headers: dave.headers, body: JSON.stringify({ gateway: 'manual', document_id: docD.id }) }));
    const sameTxnId = `SHARED${Date.now().toString(36).toUpperCase()}`;
    const [subC, subD] = await Promise.all([
      submitTxnId(carol, initC?.data?.transaction?.id, sameTxnId).then((r) => r.status),
      submitTxnId(dave, initD?.data?.transaction?.id, sameTxnId).then((r) => r.status)
    ]);
    const accepted = [subC, subD].filter((s) => s === 201).length;
    const refused = [subC, subD].filter((s) => s === 409).length;
    ok('same Transaction ID on two payments → one 201, one 409', accepted === 1 && refused === 1, JSON.stringify([subC, subD]));
  }

  /* ══════════ 6 · PARTIAL-SETTLEMENT REPAIR ══════════ */
  console.log('\n6 · Partial-settlement repair (crash between txn flip and invoice)');
  {
    const erin = await newUser('repair');
    const subRes = await j(await fetch(`${API}/subscriptions`, { method: 'POST', headers: erin.headers, body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' }) }));
    const invoiceId = subRes?.data?.invoice?.id;
    const init = await j(await fetch(`${API}/payments/initiate`, {
      method: 'POST', headers: erin.headers,
      body: JSON.stringify({ gateway: 'manual', invoice_id: invoiceId })
    }));
    const txnId = init?.data?.transaction?.id;
    ok('repair scenario payment opened', Boolean(txnId), JSON.stringify(init?.error?.message ?? ''));
    await submitTxnId(erin, txnId, `REPAIR${Date.now().toString(36).toUpperCase()}`);

    /* Simulate a crash AFTER the transaction was flipped to success but
       BEFORE the invoice was paid / subscription activated. */
    await db
      .prepare(`UPDATE transactions SET status = 'success', verified_at = ?, verification_method = 'manual' WHERE id = ?`)
      .bind(new Date().toISOString(), txnId)
      .run();
    const invoiceBefore = await db
      .prepare('SELECT i.status AS inv_status, i.subscription_id FROM invoices i JOIN transactions t ON t.invoice_id = i.id WHERE t.id = ?')
      .bind(txnId).first<{ inv_status: string; subscription_id: string }>();
    const subBefore = invoiceBefore?.subscription_id
      ? await db.prepare('SELECT status FROM subscriptions WHERE id = ?').bind(invoiceBefore.subscription_id).first<{ status: string }>()
      : null;
    ok('crash state: invoice unpaid + subscription pending', invoiceBefore?.inv_status === 'unpaid' && subBefore?.status === 'pending_payment', JSON.stringify({ inv: invoiceBefore?.inv_status, sub: subBefore?.status }));

    /* Admin verify retry → repair completes the settlement. */
    const repairRes = await j(await fetch(`${API}/admin/payments/verifications/${txnId}/verify`, {
      method: 'POST', headers: admin.headers, body: JSON.stringify({ note: 'repair retry' })
    }));
    ok('admin retry reports repaired=true', repairRes?.data?.repaired === true, JSON.stringify(repairRes?.data?.note ?? repairRes?.error?.message ?? ''));
    const invoiceAfter = await db
      .prepare('SELECT i.status AS inv_status, i.subscription_id FROM invoices i JOIN transactions t ON t.invoice_id = i.id WHERE t.id = ?')
      .bind(txnId).first<{ inv_status: string; subscription_id: string }>();
    const subAfter = invoiceAfter?.subscription_id
      ? await db.prepare('SELECT status FROM subscriptions WHERE id = ?').bind(invoiceAfter.subscription_id).first<{ status: string }>()
      : null;
    ok('repair: invoice paid + subscription active', invoiceAfter?.inv_status === 'paid' && subAfter?.status === 'active', JSON.stringify({ inv: invoiceAfter?.inv_status, sub: subAfter?.status }));
  }

  /* ══════════ 7 · CROSS-USER PAYMENT PRIVACY ══════════ */
  console.log('\n7 · Cross-user payment privacy');
  {
    const mallory = await newUser('privacy');
    const list = await j(await fetch(`${API}/payments`, { headers: mallory.headers }));
    const myTxns = (list?.data ?? []) as Array<{ id: string }>;
    /* Mallory's own pending manual payment should be invisible to a stranger. */
    const victim = await newUser('privacy-victim');
    const docV = await createDoc(victim, 'name-change', { ...NAME_CHANGE_DATA, company_name: 'प्राइभेसी प्रा. लि.', new_company_name: 'नयाँ प्राइभेसी प्रा. लि.' });
    const initV = await j(await fetch(`${API}/payments/initiate`, { method: 'POST', headers: victim.headers, body: JSON.stringify({ gateway: 'manual', document_id: docV.id }) }));
    const victimTxn = initV?.data?.transaction?.id as string | undefined;
    if (victimTxn) {
      const r = await fetch(`${API}/payments/manual/${victimTxn}`, { headers: mallory.headers });
      ok('foreign manual payment status → 403 for another user', r.status === 403, String(r.status));
    } else {
      ok('victim manual payment opened (skip privacy probe)', false, 'no txn');
    }
    const mine = await j(await fetch(`${API}/payments`, { headers: mallory.headers }));
    const ids = ((mine?.data ?? []) as Array<{ id: string }>).map((t) => t.id);
    ok('payment list scoped to the caller (no victim txn)', victimTxn ? !ids.includes(victimTxn) : true, '');
  }

  /* ══════════ 8 · PER-SERVICE GENERATOR BILLING GATE ══════════ */
  console.log('\n8 · Per-service generator routes — billing gate');
  {
    /* 8a — anonymous request is refused */
    const anon = await fetch(`${API}/general-application/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'all-rounder', subject_line: 'Y', applicant_name: 'X' })
    });
    ok('anonymous generate → 401', anon.status === 401, String(anon.status));

    /* 8b — free user: first free-card generation OK + watermarked */
    const gina = await newUser('gate-free');
    const ga = await fetch(`${API}/general-application/generate`, {
      method: 'POST', headers: gina.headers,
      body: JSON.stringify({
        mode: 'all-rounder', sector: 'school',
        recipient_designation: 'प्रधानाध्यापक', subject_line: 'प्रमाणित निवेदन',
        body_paragraph_1: 'निवेदन सम्बन्धमा।', applicant_name: 'गिना कार्की'
      })
    });
    const gaHasWatermark = await docxHasWatermark(new Uint8Array(await ga.arrayBuffer()));
    ok('free user first generation → 200 + watermark', ga.status === 200 && gaHasWatermark, `${ga.status} wm=${gaHasWatermark}`);

    /* 8c — second free-card generation same Nepal day → 402 */
    const ga2 = await fetch(`${API}/general-application/generate`, {
      method: 'POST', headers: gina.headers,
      body: JSON.stringify({
        mode: 'all-rounder', sector: 'school',
        recipient_designation: 'प्रधानाध्यापक', subject_line: 'दोस्रो निवेदन',
        body_paragraph_1: 'निवेदन सम्बन्धमा।', applicant_name: 'गिना कार्की'
      })
    });
    const ga2Body = await j(ga2);
    ok('free user second generation same day → 402 (not requires_payment)', ga2.status === 402 && ga2Body?.error?.details?.requires_payment === false, `${ga2.status}`);

    /* 8d — paid card without purchase → 402 requires_payment + server price */
    const hank = await newUser('gate-paid');
    const COURT_PAYLOAD = { court_name: 'काठमाडौँ जिल्ला अदालत', case_subject: 'भुक्तानी', plaintiff_name: 'बादी', defendant_name: 'प्रतिवादी', properties: [{ sn: '१', local_level: 'काठमाडौँ', kitta_no: '१२३', area: '१ रोपनी' }] };
    const gp = await fetch(`${API}/court-plaint-bakaspatra/generate`, {
      method: 'POST', headers: hank.headers,
      body: JSON.stringify(COURT_PAYLOAD)
    });
    const gpBody = await j(gp);
    const courtPlaintPrice = ((await db.prepare("SELECT price_npr FROM services WHERE slug = 'court-plaint'").first()) as { price_npr: number } | null)?.price_npr ?? 0;
    ok('paid card without purchase → 402 requires_payment with server price',
      gp.status === 402 && gpBody?.error?.details?.requires_payment === true && gpBody?.error?.details?.amount_npr === courtPlaintPrice,
      `${gp.status} price=${gpBody?.error?.details?.amount_npr}/${courtPlaintPrice}`);

    /* 8e — service purchase unlocks exactly ONE generation */
    const initS = await j(await fetch(`${API}/payments/initiate`, {
      method: 'POST', headers: hank.headers,
      body: JSON.stringify({ gateway: 'manual', service_slug: 'court-plaint' })
    }));
    const purchaseTxn = initS?.data?.transaction?.id;
    ok('one-time service purchase session opened at the configured price', Boolean(purchaseTxn) && initS?.data?.transaction?.amount_npr === courtPlaintPrice, JSON.stringify(initS?.error?.message ?? ''));
    const initS2 = await j(await fetch(`${API}/payments/initiate`, {
      method: 'POST', headers: hank.headers,
      body: JSON.stringify({ gateway: 'manual', service_slug: 'court-plaint' })
    }));
    ok('duplicate purchase initiation reuses the open session', initS2?.data?.reused === true && initS2?.data?.transaction?.id === purchaseTxn, JSON.stringify(initS2?.data?.reused));

    await submitTxnId(hank, purchaseTxn, `SVC${Date.now().toString(36).toUpperCase()}`);
    const verifyS = await j(await fetch(`${API}/admin/payments/verifications/${purchaseTxn}/verify`, {
      method: 'POST', headers: admin.headers, body: JSON.stringify({ note: 'service purchase audit' })
    }));
    ok('admin verified the service purchase', verifyS?.data?.transaction?.status === 'success', JSON.stringify(verifyS?.error?.message ?? ''));

    const gp2 = await fetch(`${API}/court-plaint-bakaspatra/generate`, {
      method: 'POST', headers: hank.headers,
      body: JSON.stringify(COURT_PAYLOAD)
    });
    const gp2HasWatermark = await docxHasWatermark(new Uint8Array(await gp2.arrayBuffer()));
    ok('purchased service generates (no watermark)', gp2.status === 200 && !gp2HasWatermark, `${gp2.status} wm=${gp2HasWatermark}`);

    const gp3 = await fetch(`${API}/court-plaint-bakaspatra/generate`, {
      method: 'POST', headers: hank.headers,
      body: JSON.stringify(COURT_PAYLOAD)
    });
    ok('purchase consumed — next generation requires payment again', gp3.status === 402, String(gp3.status));

    /* 8f — active subscriber: paid card inside plan quota, no watermark */
    const ivy = await newUser('gate-sub');
    const subI = await j(await fetch(`${API}/subscriptions`, { method: 'POST', headers: ivy.headers, body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' }) }));
    const initI = await j(await fetch(`${API}/payments/initiate`, { method: 'POST', headers: ivy.headers, body: JSON.stringify({ gateway: 'manual', invoice_id: subI?.data?.invoice?.id }) }));
    await submitTxnId(ivy, initI?.data?.transaction?.id, `SUB${Date.now().toString(36).toUpperCase()}`);
    await fetch(`${API}/admin/payments/verifications/${initI?.data?.transaction?.id}/verify`, { method: 'POST', headers: admin.headers, body: JSON.stringify({ note: 'gate sub' }) });
    const gs = await fetch(`${API}/power-of-attorney/generate`, {
      method: 'POST', headers: ivy.headers,
      body: JSON.stringify({ action: 'create', company_name: 'टेस्ट कम्पनी प्रा. लि.', registered_address: 'काठमाडौँ', reg_number: '१२३४५', grantor_name: 'आइभी', agent_name: 'एजेन्ट' })
    });
    const gsHasWatermark = await docxHasWatermark(new Uint8Array(await gs.arrayBuffer()));
    ok('active subscriber generates a paid card within quota (no fee, no watermark)', gs.status === 200 && !gsHasWatermark, `${gs.status} wm=${gsHasWatermark}`);
  }

  console.log(`\n═══════ ${passed} passed · ${failed} failed ══════`);
  process.exit(failed > 0 ? 1 : 0);
}

/** Unzip a .docx and check whether the eKagajSetu watermark shape is
 * present in any header part. */
async function docxHasWatermark(bytes: Uint8Array): Promise<boolean> {
  try {
    const { unzipSync, strFromU8 } = await import('fflate');
    const files = unzipSync(bytes);
    return Object.keys(files).some((k) => k.startsWith('word/header') && strFromU8(files[k]).includes('KsWatermarkShape'));
  } catch {
    return false;
  }
}

main().catch((e) => {
  console.error('audit script crashed:', e);
  process.exit(1);
});
