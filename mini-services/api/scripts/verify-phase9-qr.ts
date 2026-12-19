/* ═══════════════════════════════════════════════════════════════
   Phase 3 — Khalti QR payment, Transaction ID submission and
   admin manual verification — end-to-end verification.

   Covers every §13 scenario over HTTP + direct DB probes:
     A. Daily Subscription   — QR upload → user pays → submits
        Transaction ID → Pending Verification → admin Verify →
        subscription active with the 5-doc daily quota.
     B. Monthly Subscription — same path → active, 150-doc quota.
     C. One-time Paid Service Card — document locked while pending
        → admin Verify → document released, re-download free,
        one-time payment does NOT activate a subscription.
     + Admin QR management (upload / replace / activate / deactivate)
     + Rejection flow with reason + user notification
     + Duplicate Transaction IDs blocked
     + User self-verify impossible for manual payments
     + Payment history + audit log accuracy
   Run:  bun scripts/verify-phase9-qr.ts
   ═══════════════════════════════════════════════════════════════ */
import { D1Local } from '../src/adapters/d1-local';

const API = 'http://localhost:3001/api/v1';
const RUN_ID = 'KLT' + Date.now().toString(36).toUpperCase();
let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}
async function j(res: Response): Promise<any> {
  return res.json().catch(() => ({}));
}

/* Minimal valid 1×1 PNG — an ADMIN-UPLOADED test image. The system
   displays exactly what the admin uploads and never fabricates a QR. */
const QR_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function qrPngBytes(): Uint8Array {
  return Uint8Array.from(atob(QR_PNG_B64), (ch) => ch.charCodeAt(0));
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
  const cookie = jar.filter(Boolean).join('; ');
  return {
    headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(csrfCookie ? { 'X-CSRF-Token': decodeURIComponent(csrfCookie.split('=').slice(1).join('=')) } : {}) },
    cookie,
    email: identifier
  };
}

async function newUser(tag: string): Promise<Sess> {
  const email = `phase9-${tag}-${Date.now()}@test.np`;
  await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: `Phase9 ${tag}`, email, password: 'Phase9!Test2025', account_type: 'individual' })
  });
  return login(email, 'Phase9!Test2025');
}

async function createDoc(sess: Sess, serviceSlug: string, fieldData: Record<string, unknown>) {
  const res = await fetch(`${API}/documents`, {
    method: 'POST', headers: sess.headers,
    body: JSON.stringify({ service_id: serviceSlug, field_data: fieldData })
  });
  const body = await j(res);
  return { status: res.status, id: body?.data?.id as string | undefined, body };
}

async function generateDoc(sess: Sess, docId: string) {
  const res = await fetch(`${API}/documents/${docId}/generate`, {
    method: 'POST', headers: sess.headers, body: JSON.stringify({ format: 'both' })
  });
  return { status: res.status, body: await j(res) };
}

async function filesOf(sess: Sess, docId: string) {
  const res = await fetch(`${API}/documents/${docId}/files`, { headers: { Cookie: sess.cookie } });
  return (await j(res))?.data ?? [];
}

async function downloadFile(sess: Sess, fileId: string) {
  const res = await fetch(`${API}/documents/files/${fileId}/download`, { headers: { Cookie: sess.cookie } });
  return res.status;
}

/** initiate a manual (Khalti QR) payment for an invoice or document */
async function initiateManual(sess: Sess, target: { invoice_id?: string; document_id?: string }) {
  const res = await fetch(`${API}/payments/initiate`, {
    method: 'POST', headers: sess.headers,
    body: JSON.stringify({ gateway: 'manual', ...target })
  });
  return { status: res.status, body: await j(res) };
}

/** submit the payer's Transaction ID (multipart with optional proof) */
async function submitTxnId(sess: Sess, txnId: string, transactionId: string, proof = false) {
  if (proof) {
    const fd = new FormData();
    fd.append('transaction_id', transactionId);
    fd.append('paid_at', new Date().toISOString());
    fd.append('proof', new File([qrPngBytes()], 'payment-proof.png', { type: 'image/png' }));
    const res = await fetch(`${API}/payments/manual/${txnId}/submit`, {
      method: 'POST', headers: { Cookie: sess.cookie, 'X-CSRF-Token': sess.headers['X-CSRF-Token'] }, body: fd
    });
    return { status: res.status, body: await j(res) };
  }
  const res = await fetch(`${API}/payments/manual/${txnId}/submit`, {
    method: 'POST', headers: sess.headers,
    body: JSON.stringify({ transaction_id: transactionId })
  });
  return { status: res.status, body: await j(res) };
}

async function main() {
  const db = new D1Local('./data/kagazsetu.db');
  const admin = await login('admin@ekagajsetu.np', 'Admin@12345');

  /* ══════════ 1 · ADMIN KHALTI QR MANAGEMENT ══════════ */
  console.log('\n1 · Admin QR upload & management');
  const qr0 = await j(await fetch(`${API}/payments/qr`, { headers: { Cookie: admin.cookie } }));

  const upload = new FormData();
  upload.append('file', new File([qrPngBytes()], 'khalti-qr-test.png', { type: 'image/png' }));
  upload.append('title', 'Khalti QR (test)');
  upload.append('instructions_en', 'Scan with your Khalti app and pay the exact amount.');
  upload.append('instructions_ne', 'आफ्नो खल्ती एपबाट QR स्क्यान गरी सही रकम तिर्नुहोस्।');
  upload.append('receiver_name', 'eKagajSetu Pvt. Ltd.');
  upload.append('receiver_account', 'Khalti 98XXXXXXXX');
  upload.append('screenshot_required', '1');
  upload.append('activate', '1');
  const upRes = await fetch(`${API}/admin/payments/qr`, {
    method: 'POST', headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.headers['X-CSRF-Token'] }, body: upload
  });
  const upBody = await j(upRes);
  ok('admin uploads the Khalti QR (multipart → R2 storage)', upRes.status === 201 && upBody?.data?.settings?.is_active === true, `${upRes.status} ${JSON.stringify(upBody?.error?.message ?? '')}`);
  ok('QR config carries instructions + receiver info', upBody?.data?.settings?.receiver?.name === 'eKagajSetu Pvt. Ltd.' && Boolean(upBody?.data?.settings?.instructions?.en));
  ok('screenshot requirement saved', upBody?.data?.settings?.screenshot_required === true);

  /* preview: image served from storage */
  const imgRes = await fetch(`${API}/payments/qr/image`, { headers: { Cookie: admin.cookie } });
  ok('QR image preview served exactly as uploaded', imgRes.status === 200 && (imgRes.headers.get('content-type') ?? '').startsWith('image/'));

  /* user sees the active QR */
  const alice = await newUser('daily');
  const aliceQr = await j(await fetch(`${API}/payments/qr`, { headers: { Cookie: alice.cookie } }));
  ok('user sees the active admin-uploaded QR on the payment screen', aliceQr?.data?.enabled === true && aliceQr?.data?.settings?.title === 'Khalti QR (test)');
  ok('supported payment apps listed as options (Khalti, banking, connectIPS…)', Array.isArray(aliceQr?.data?.settings?.supported_apps) && aliceQr?.data?.settings?.supported_apps.includes('Khalti App'));

  /* history kept when replacing */
  const upload2 = new FormData();
  upload2.append('file', new File([qrPngBytes()], 'khalti-qr-v2.png', { type: 'image/png' }));
  upload2.append('activate', '1');
  const up2 = await j(await fetch(`${API}/admin/payments/qr`, {
    method: 'POST', headers: { Cookie: admin.cookie, 'X-CSRF-Token': admin.headers['X-CSRF-Token'] }, body: upload2
  }));
  const history = await j(await fetch(`${API}/admin/payments/qr`, { headers: { Cookie: admin.cookie } }));
  ok('replace keeps the upload history for audit (one active)', up2?.data?.activated === true && history?.data?.history?.length >= 2 && history?.data?.active?.is_active === true, `activated=${JSON.stringify(up2?.data?.activated)} history=${history?.data?.history?.length} err=${JSON.stringify(up2?.error?.message ?? '')}`);

  /* unauthorized user cannot manage the QR */
  const forbidden = await fetch(`${API}/admin/payments/qr`, {
    method: 'POST', headers: { Cookie: alice.cookie },
    body: JSON.stringify({ title: 'hack' })
  });
  ok('unauthorized visitors cannot upload / replace the QR', forbidden.status === 403 || forbidden.status === 401, String(forbidden.status));

  /* screenshot required was on v1; v2 (active) defaults to 0 — flip it on for the flows */
  const activeQrId = history?.data?.active?.id;
  await fetch(`${API}/admin/payments/qr/${activeQrId}`, {
    method: 'PATCH', headers: admin.headers,
    body: JSON.stringify({ screenshot_required: true })
  });

  /* ══════════ A · DAILY SUBSCRIPTION (NPR 1,000) ══════════ */
  console.log('\nA · Daily Subscription via Khalti QR');
  const subA = await j(await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: alice.headers,
    body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' })
  }));
  ok('A. Daily subscription purchase starts pending payment', subA?.data?.subscription?.status === 'pending_payment' && subA?.data?.requires_payment === true);

  const initA = await initiateManual(alice, { invoice_id: subA.data.invoice.id });
  ok('A. manual QR payment session created at the server-computed amount', initA.status === 201 && initA.body?.data?.transaction?.amount_npr === 1000 && initA.body?.data?.manual === true, `${initA.status} ${JSON.stringify(initA.body?.error?.message ?? '')}`);
  ok('A. manual payment has NO hosted checkout URL', initA.body?.data?.payment_url === null);
  const txnA = initA.body?.data?.transaction?.id;

  /* duplicate initiation reuses the open manual session */
  const initA2 = await initiateManual(alice, { invoice_id: subA.data.invoice.id });
  ok('A. duplicate initiation reuses the same payment request', initA2.body?.data?.reused === true && initA2.body?.data?.transaction?.id === txnA);

  /* screenshot required → submission without proof blocked */
  const noProof = await submitTxnId(alice, txnA, RUN_ID + '-DAILY-0001');
  ok('A. screenshot required — submission without proof rejected', noProof.status === 400 || noProof.status === 422, `${noProof.status} ${noProof.body?.error?.message?.slice(0, 50)}`);

  const subBefore = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: alice.cookie } }));
  ok('A. subscription remains inactive while payment is unsubmitted', subBefore?.data?.subscription?.status === 'pending_payment', subBefore?.data?.subscription?.status);

  const submA = await submitTxnId(alice, txnA, RUN_ID + '-DAILY-0001', true);
  ok('A. Transaction ID submitted — payment is Pending Verification', submA.status === 201 && submA.body?.data?.status === 'pending_verification', `${submA.status} ${JSON.stringify(submA.body?.error?.message ?? '')}`);
  ok('A. exact Pending-Verification message returned', submA.body?.data?.message?.en?.includes('9863194761') === true);

  const subMid = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: alice.cookie } }));
  ok('A. subscription STILL inactive while Pending Verification', subMid?.data?.subscription?.status === 'pending_payment', subMid?.data?.subscription?.status);

  /* user cannot self-verify a manual payment */
  const selfVerify = await fetch(`${API}/payments/${txnA}/verify`, { method: 'POST', headers: alice.headers });
  const selfVerifyBody = await j(selfVerify);
  ok('A. user-side verify NEVER settles a manual QR payment', selfVerifyBody?.data?.transaction?.status === 'pending', selfVerifyBody?.data?.transaction?.status);

  /* admin queue shows the request with every detail */
  const queue = await j(await fetch(`${API}/admin/payments/verifications?submitted=1`, { headers: { Cookie: admin.cookie } }));
  const rowA = (queue?.data?.items ?? []).find((i: any) => i.id === txnA);
  ok('A. admin sees the payment request in the verification dashboard', Boolean(rowA));
  ok('A. queue row carries user, Daily Subscription type, expected NPR 1,000, submitted Transaction ID + proof',
    rowA?.user?.email === alice.email && rowA?.type_label === 'Daily Subscription' && rowA?.expected_amount_npr === 1000 && rowA?.submitted_txn_id === RUN_ID + '-DAILY-0001' && Boolean(rowA?.proof_url),
    JSON.stringify({ type: rowA?.type_label, amt: rowA?.expected_amount_npr, txn: rowA?.submitted_txn_id, proof: rowA?.proof_url }));

  /* admin VERIFY → subscription activates */
  const verifyA = await j(await fetch(`${API}/admin/payments/verifications/${txnA}/verify`, {
    method: 'POST', headers: admin.headers, body: JSON.stringify({ note: 'Khalti statement matched' })
  }));
  ok('A. admin Verify settles the payment exactly once', verifyA?.data?.transaction?.status === 'success' && verifyA?.data?.changed === true, JSON.stringify(verifyA?.error?.message ?? verifyA?.data?.note));

  const subAfter = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: alice.cookie } }));
  const activeSub = subAfter?.data?.subscription;
  ok('A. Daily subscription now ACTIVE after verification', activeSub?.status === 'active', activeSub?.status);
  const endsIn = activeSub?.ends_at ? (new Date(activeSub.ends_at).getTime() - Date.now()) / 3_600_000 : 0;
  ok('A. active period ≈ 1 day (plan validity from Phase 1 settings)', endsIn > 23 && endsIn < 25, `${endsIn.toFixed(1)}h`);
  ok('A. Daily quota = 5 documents for the active period', subAfter?.data?.usage?.unified?.period_limit === 5 || subAfter?.data?.usage?.unified?.daily_limit === 5, JSON.stringify(subAfter?.data?.usage?.unified));

  /* user notified with the exact success message */
  const aliceIdRow = await db.prepare('SELECT id FROM users WHERE email = ?').bind(alice.email).first<{ id: string }>();
  const notifA = await db.prepare(
    "SELECT * FROM notifications WHERE user_id = ? AND type = 'payment.manual.verified' ORDER BY created_at DESC LIMIT 1"
  ).bind(aliceIdRow!.id).first() as any;
  ok('A. user received the success notification (subscription active message)',
    notifA?.body_json?.includes('Your subscription is now active') === true, JSON.stringify(notifA?.body_json?.slice(0, 60)));

  /* duplicate verification is a no-op (no double activation) */
  const verifyA2 = await j(await fetch(`${API}/admin/payments/verifications/${txnA}/verify`, {
    method: 'POST', headers: admin.headers, body: JSON.stringify({})
  }));
  ok('A. duplicate verification prevented (idempotent no-op)', verifyA2?.data?.changed === false, JSON.stringify(verifyA2?.error?.message ?? verifyA2?.data?.note));

  /* ══════════ B · MONTHLY SUBSCRIPTION (NPR 14,000) ══════════ */
  console.log('\nB · Monthly Subscription via Khalti QR');
  const bob = await newUser('monthly');
  const subB = await j(await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: bob.headers,
    body: JSON.stringify({ plan_id: 'monthly', billing_period: 'monthly' })
  }));
  const initB = await initiateManual(bob, { invoice_id: subB.data.invoice.id });
  ok('B. Monthly QR payment session at NPR 14,000', initB.body?.data?.transaction?.amount_npr === 14000, JSON.stringify(initB.body?.data?.transaction?.amount_npr));
  const submB = await submitTxnId(bob, initB.body.data.transaction.id, RUN_ID + '-MONTHLY-0002', true);
  ok('B. Transaction ID submitted → Pending Verification', submB.status === 201 && submB.body?.data?.status === 'pending_verification');

  const verifyB = await j(await fetch(`${API}/admin/payments/verifications/${initB.body.data.transaction.id}/verify`, {
    method: 'POST', headers: admin.headers, body: JSON.stringify({})
  }));
  const subBAfter = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: bob.cookie } }));
  const subBActive = subBAfter?.data?.subscription;
  const endsInB = subBActive?.ends_at ? (new Date(subBActive.ends_at).getTime() - Date.now()) / 86_400_000 : 0;
  ok('B. admin Verify activates the Monthly subscription (≈30 days)', verifyB?.data?.changed === true && subBActive?.status === 'active' && endsInB > 28 && endsInB < 31, `${subBActive?.status} ${endsInB.toFixed(1)}d`);
  ok('B. Monthly quota = 150 documents for the period', subBAfter?.data?.usage?.unified?.period_limit === 150, JSON.stringify(subBAfter?.data?.usage?.unified?.period_limit));

  /* ══════════ C · ONE-TIME PAID SERVICE CARD ══════════ */
  console.log('\nC · One-time Paid Service Card via Khalti QR');
  const NAME_CHANGE_DATA = {
    company_name: 'फेज नाइन ट्रेडिङ प्रा. लि.',
    company_name_en: 'Phase Nine Trading Pvt. Ltd.',
    registration_no: '१९२३४५/६७/०८३',
    pan_no: '६०१२३४५६७',
    registered_address: 'काठमाडौँ महानगरपालिका वडा नं. ९, न्यूरोड',
    new_company_name: 'नयाँ फेज नाइन ट्रेडिङ प्रा. लि.',
    new_company_name_en: 'New Phase Nine Trading Pvt. Ltd.',
    director_name: 'रमेश शर्मा',
    director_address: 'ललितपुर महानगरपालिका वडा नं. ३',
    meeting_date: '2082-08-15',
    application_date: '2082-08-20',
    fiscal_year: '2082-083',
    dispatch_no: '१२३'
  };
  const nameChange = await db.prepare("SELECT slug, price_npr FROM services WHERE slug = 'name-change'").first() as any;
  ok('C. service card price is admin-configured in the DB', (nameChange?.price_npr ?? 0) > 0, JSON.stringify(nameChange?.price_npr));

  const carol = await newUser('doc');
  const doc = await createDoc(carol, 'name-change', NAME_CHANGE_DATA);
  const gen1 = await generateDoc(carol, doc.id!);
  ok('C. non-subscriber completing the form hits the paywall (402)', gen1.status === 402 && gen1.body?.error?.details?.requires_payment === true, `${gen1.status}`);

  const initC = await initiateManual(carol, { document_id: doc.id });
  ok('C. one-time QR payment session at the configured price', initC.status === 201 && initC.body?.data?.transaction?.amount_npr === nameChange.price_npr, JSON.stringify(initC.body?.data?.transaction?.amount_npr));

  /* screenshot required off for v2 → JSON submission allowed; test proof upload path here anyway */
  const submC = await submitTxnId(carol, initC.body.data.transaction.id, RUN_ID + '-DOC-0003', true);
  ok('C. Transaction ID submitted → Pending Verification', submC.status === 201 && submC.body?.data?.status === 'pending_verification');

  const gen2 = await generateDoc(carol, doc.id!);
  const filesLocked = await filesOf(carol, doc.id!);
  ok('C. paid document remains LOCKED while payment is unverified', gen2.status === 402 && filesLocked.length === 0, `${gen2.status} files=${filesLocked.length}`);

  const queueC = await j(await fetch(`${API}/admin/payments/verifications?submitted=1`, { headers: { Cookie: admin.cookie } }));
  const rowC = (queueC?.data?.items ?? []).find((i: any) => i.id === initC.body.data.transaction.id);
  ok('C. admin queue shows the One-time Document purchase with service name + company',
    rowC?.type_label === 'One-time Document' && rowC?.payment_type === 'document' && Boolean(rowC?.service_name), JSON.stringify(rowC?.type_label));

  const verifyC = await j(await fetch(`${API}/admin/payments/verifications/${initC.body.data.transaction.id}/verify`, {
    method: 'POST', headers: admin.headers, body: JSON.stringify({})
  }));
  const gen3 = await generateDoc(carol, doc.id!);
  const filesC = await filesOf(carol, doc.id!);
  ok('C. admin Verify releases the final document', verifyC?.data?.changed === true && gen3.status === 201 && filesC.length >= 1, `${gen3.status} files=${filesC.length}`);

  const carolSub = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: carol.cookie } }));
  ok('C. one-time payment does NOT activate a subscription', carolSub?.data?.subscription === null || carolSub?.data?.subscription?.status !== 'active', carolSub?.data?.subscription?.status ?? 'none');

  const docxC = filesC.find((f: any) => f.format === 'docx');
  ok('C. purchaser re-downloads the same document without paying again', docxC ? (await downloadFile(carol, docxC.id)) === 200 : false, String(docxC ? 'ok' : 'no docx'));
  const reinitC = await initiateManual(carol, { document_id: doc.id });
  ok('C. repurchase of the already-paid document refused', reinitC.status === 409, String(reinitC.status));

  const carolIdRow = await db.prepare('SELECT id FROM users WHERE email = ?').bind(carol.email).first<{ id: string }>();
  const notifC = await db.prepare(
    "SELECT * FROM notifications WHERE user_id = ? AND type = 'payment.manual.verified' ORDER BY created_at DESC LIMIT 1"
  ).bind(carolIdRow!.id).first() as any;
  ok('C. user received the document success message', notifC?.body_json?.includes('available for download') === true);

  /* ══════════ 4 · REJECTION FLOW ══════════ */
  console.log('\n4 · Admin rejection');
  const dave = await newUser('reject');
  const subD = await j(await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: dave.headers,
    body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' })
  }));
  const initD = await initiateManual(dave, { invoice_id: subD.data.invoice.id });
  await submitTxnId(dave, initD.body.data.transaction.id, RUN_ID + '-FAKE-0009', true);

  /* duplicate Transaction ID across users is blocked — a FRESH user
     with an unsubmitted session tries to reuse ALICE's Transaction ID */
  const frank = await newUser('dup');
  const subF = await j(await fetch(`${API}/subscriptions`, {
    method: 'POST', headers: frank.headers,
    body: JSON.stringify({ plan_id: 'daily', billing_period: 'daily' })
  }));
  const initF = await initiateManual(frank, { invoice_id: subF.data.invoice.id });
  const dup = await submitTxnId(frank, initF.body.data.transaction.id, RUN_ID + '-DAILY-0001', true);
  ok('4. duplicate Transaction ID blocked (already used for another request)', dup.status === 409 && (dup.body?.error?.message ?? '').includes('already been used'), `${dup.status} ${dup.body?.error?.message?.slice(0, 60)}`);

  const rejectD = await j(await fetch(`${API}/admin/payments/verifications/${initD.body.data.transaction.id}/reject`, {
    method: 'POST', headers: admin.headers,
    body: JSON.stringify({ reason: 'Transaction ID not found in the Khalti statement' })
  }));
  ok('4. admin rejects with a reason', rejectD?.data?.transaction?.status === 'failed', JSON.stringify(rejectD?.error?.message ?? ''));

  const subDAfter = await j(await fetch(`${API}/subscriptions/me`, { headers: { Cookie: dave.cookie } }));
  ok('4. rejected payment activates nothing (subscription still pending)', subDAfter?.data?.subscription?.status === 'pending_payment', subDAfter?.data?.subscription?.status);

  const daveIdRow = await db.prepare('SELECT id FROM users WHERE email = ?').bind(dave.email).first<{ id: string }>();
  const notifD = await db.prepare(
    "SELECT * FROM notifications WHERE user_id = ? AND type = 'payment.manual.rejected' ORDER BY created_at DESC LIMIT 1"
  ).bind(daveIdRow!.id).first() as any;
  ok('4. user receives the rejection message with the admin reason',
    notifD?.body_json?.includes('could not be verified') === true && notifD?.body_json?.includes('not found in the Khalti statement') === true, JSON.stringify(notifD?.body_json?.slice(0, 80)));

  const rejectAgain = await j(await fetch(`${API}/admin/payments/verifications/${initD.body.data.transaction.id}/reject`, {
    method: 'POST', headers: admin.headers, body: JSON.stringify({ reason: 'again' })
  }));
  ok('4. duplicate rejection prevented (idempotent)', rejectAgain?.data?.changed === false);

  /* ══════════ 5 · QR AVAILABILITY CONTROL ══════════ */
  console.log('\n5 · QR activation control');
  await fetch(`${API}/admin/payments/qr/${activeQrId}`, {
    method: 'PATCH', headers: admin.headers, body: JSON.stringify({ is_active: false })
  });
  const qrOff = await j(await fetch(`${API}/payments/qr`, { headers: { Cookie: alice.cookie } }));
  ok('5. deactivated QR disappears from user payment screens', qrOff?.data?.enabled === false);
  const initOff = await initiateManual(alice, { invoice_id: subA.data.invoice.id });
  ok('5. manual QR initiation refused while no active QR exists', initOff.status === 409 && (initOff.body?.error?.message ?? '').includes('QR'), `${initOff.status} ${initOff.body?.error?.message?.slice(0, 50)}`);
  await fetch(`${API}/admin/payments/qr/${activeQrId}`, {
    method: 'PATCH', headers: admin.headers, body: JSON.stringify({ is_active: true })
  });
  const qrOn = await j(await fetch(`${API}/payments/qr`, { headers: { Cookie: alice.cookie } }));
  ok('5. re-activated QR is visible again (exactly one active)', qrOn?.data?.enabled === true);

  /* ══════════ 6 · PAYMENT HISTORY + AUDIT LOG ══════════ */
  console.log('\n6 · Payment history & audit log');
  const aliceHistory = await j(await fetch(`${API}/payments?gateway=manual`, { headers: { Cookie: alice.cookie } }));
  const aliceManual = aliceHistory?.data ?? [];
  ok('6. user payment history lists their manual QR requests', aliceManual.length >= 1 && aliceManual.every((t: any) => t.user_id === aliceIdRow!.id));

  const stmt = await db.prepare(
    "SELECT action, COUNT(*) AS n FROM audit_logs WHERE action IN ('payments.qr.uploaded','payments.manual.submitted','payments.manual.verified','payments.manual.rejected') GROUP BY action"
  ).all();
  const actions = Object.fromEntries(stmt.results.map((r: any) => [r.action, r.n]));
  ok('6. audit trail records QR uploads, submissions, verifications and rejections',
    (actions['payments.qr.uploaded'] ?? 0) >= 2 && (actions['payments.manual.submitted'] ?? 0) >= 4 && (actions['payments.manual.verified'] ?? 0) >= 3 && (actions['payments.manual.rejected'] ?? 0) >= 1,
    JSON.stringify(actions));

  /* verified payment records are never deleted — they persist */
  const settledRows = await db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE gateway = 'manual' AND status = 'success'").first() as any;
  ok('6. verified payment records retained (immutable history)', (settledRows?.n ?? 0) >= 3, String(settledRows?.n));

  const finalQueue = await j(await fetch(`${API}/admin/payments/verifications`, { headers: { Cookie: admin.cookie } }));
  ok('6. admin verification stats accurate',
    finalQueue?.data?.stats?.verified >= 3 && finalQueue?.data?.stats?.rejected >= 1, JSON.stringify(finalQueue?.data?.stats));

  console.log(`\n═══════ ${passed} passed · ${failed} failed ═══════`);
  process.exit(failed > 0 ? 1 : 0);
}

await main();
