"use client";
/* ══════════════════════════════════════════════════════════════
   BILLING & PLANS — current plan · usage meters · upgrade modal ·
   payment method chooser + REAL payment flow (server-verified) ·
   invoice list with PDF downloads.

   Phase 6: every price, quota and invoice comes from the database
   via /api/v1. The bundled prototype dictionary is only a
   first-paint placeholder. Payment success is NEVER taken from the
   frontend — the browser returns from the hosted checkout and the
   screen calls POST /payments/:id/verify (server-side gateway
   lookup) before showing the success state.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { PAYMENTS, bi } from "@/arena/lib/data";
import { Badge, Btn, Card, Icon, Meter, Modal, Reveal, Ring, Table, inputCls } from "@/arena/components/ui";
import { usePlans } from "@/lib/api/hooks";
import { planQuotaBi, planValidityBi } from "@/lib/plan-display";
import {
  useBillingOverview,
  useBillingInvoices,
  useBillingTransactions,
  useInitiatePayment,
  usePaymentMethods,
  useSubscribe,
  useChangePlan,
  useRenewSubscription,
  useValidateCoupon,
  goToCheckout,
  verifyPayment,
  downloadInvoice,
  downloadReceipt,
  downloadStatement,
  gatewayColor,
  type BillingInvoice,
} from "@/lib/api/phase6-hooks";
import { adToBs, formatBsFull } from "@/lib/engine/nepali";
import { ApiError } from "@/lib/api/client";
import QrPayPanel from "@/arena/components/qr-pay-panel";
import { usePaymentQr, useInitiateManualPayment, type ManualTxnFields } from "@/lib/api/qr-hooks";

function bsFromIso(iso: string | null): string | null {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    return formatBsFull(adToBs({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }), false);
  } catch {
    return null;
  }
}

export default function Billing() {
  const { p, lang, toast, route } = useApp();
  const { plans } = usePlans();
  const { overview, refetch: refetchOverview } = useBillingOverview();
  const { invoices, refetch: refetchInvoices } = useBillingInvoices();
  const { transactions, refetch: refetchTxns } = useBillingTransactions();

  const [upgrade, setUpgrade] = useState(false);
  const [plan, setPlan] = useState("daily");
  const [method, setMethod] = useState<string | null>(null);
  const [flow, setFlow] = useState(0); // 0 idle · 1 entering · 2 processing · 3 success
  const [mobile, setMobile] = useState("9806611223");
  const [coupon, setCoupon] = useState("");
  const [couponInfo, setCouponInfo] = useState<{ code: string; discount_npr: number } | null>(null);
  const [paidTxn, setPaidTxn] = useState<{ ref: string; amount: number; gateway: string } | null>(null);
  const [busy, setBusy] = useState(false);

  /* Phase 3 — Khalti QR manual payment panel state */
  const [qrPay, setQrPay] = useState<{ txnId: string; amount: number } | null>(null);
  const { qr } = usePaymentQr();
  const initiateManual = useInitiateManualPayment();
  /* Retry bookkeeping: after an admin REJECTS a manual payment the
     same idempotency key would keep returning the failed session —
     each retry bumps the attempt suffix so the server opens a NEW
     payment request (open PENDING sessions are still reused via the
     natural invoice+gateway key, so no duplicates while verifying). */
  const manualRetryRef = useRef<{ invoiceId: string; keyPrefix: string; attempt: number }>({ invoiceId: "", keyPrefix: "", attempt: 0 });

  const initiate = useInitiatePayment();
  const subscribe = useSubscribe();
  const changePlan = useChangePlan();
  const renew = useRenewSubscription();
  const validateCoupon = useValidateCoupon();

  const chosen = plans.find((x) => x.id === plan) ?? plans[0];
  const usage = overview.usage;
  const currentPlan = overview.plan;
  const pending = overview.pending_invoice;

  /* ── Three-plan model helpers ──────────────────────────────
     Each plan bills in exactly ONE period: Daily → 'daily',
     Monthly / Free → 'monthly'. Prices come from the matching
     column so the order summary always matches the plan card. */
  const periodFor = (planId: string) => (planId === "daily" ? "daily" : "monthly");
  const planPriceOf = (pl: { id: string; price: { daily: number; monthly: number } }) =>
    pl.price.daily > 0 ? pl.price.daily : pl.price.monthly;
  const planPeriodLabel = (planId: string) => (planId === "daily" ? p("दैनिक", "daily") : p("मासिक", "monthly"));

  /* ── Gateway return handling: ?txn=…&result=… → server verify ──
     The simulator/gateway returns to /#/app/billing?txn=…&result=…;
     params live inside the HASH (the app uses a hash router). */
  const verifiedRef = useRef<string | null>(null);
  const returnTxn = route.query.get("txn");
  const returnResult = route.query.get("result");
  useEffect(() => {
    const txn = returnTxn;
    const result = returnResult;
    if (!txn || verifiedRef.current === txn) return;
    verifiedRef.current = txn;
    let attempts = 0;
    const poll = async () => {
      attempts++;
      try {
        const res = await verifyPayment(txn);
        if (res.transaction.status === "success") {
          setPaidTxn({ ref: res.transaction.gateway_txn_ref ?? txn.slice(0, 12), amount: res.transaction.amount_npr, gateway: res.transaction.gateway });
          setFlow(3);
          toast(p("भुक्तानी सफल — सर्भरबाट प्रमाणित", "Payment successful — verified server-side"), "ok");
        } else if (res.transaction.status === "failed") {
          setFlow(0);
          toast(p(`भुक्तानी असफल: ${res.transaction.failure_reason ?? "gateway declined"}`, `Payment failed: ${res.transaction.failure_reason ?? "gateway declined"}`), "risk");
        } else if (attempts < 6) {
          window.setTimeout(poll, 1500);
          return;
        } else {
          setFlow(0);
          toast(p("भुक्तानी अझै प्रशोधनमा छ — केही समयपछि फेरि प्रयास गर्नुहोस्", "Payment still processing — check again in a moment"), "warn");
        }
      } catch (e) {
        if (attempts < 6) window.setTimeout(poll, 1500);
        else toast(e instanceof ApiError ? e.message : "Verification failed", "risk");
      } finally {
        void refetchOverview();
        void refetchInvoices();
        void refetchTxns();
      }
      /* clean the hash params so a refresh doesn't re-trigger */
      window.history.replaceState({}, "", `${window.location.pathname}#${route.path}`);
    };
    if (result === "pending") toast(p("भुक्तानी बाँकी छ — गेटवेमा स्वीकृत गर्नुहोस्", "Payment still pending — approve it in the gateway"), "warn");
    void poll();
     
  }, [returnTxn, returnResult]);

  /* ── Derived display values (all DB-driven) ─────────────────── */
  const adv = usage?.advanced;
  const uni = usage?.unified;
  const monthlyLimit = adv?.monthly_limit ?? 0;
  const usedMonth = adv?.used_month ?? 0;
  const unlimited = usage?.unlimited || monthlyLimit === -1;

  /* Unified three-plan quota (Daily / Monthly): one combined
     counter across every service card, counted per purchased
     subscription period (Daily 5 / Monthly 150). */
  const unifiedActive = !!uni?.active;
  const uniIsDaily = unifiedActive && (uni?.daily_limit ?? -1) > 0;
  const uniUsed = unifiedActive ? (uni?.used_period ?? 0) : 0;
  const uniLimit = unifiedActive ? (uni?.period_limit ?? 0) : 0;
  const uniExhausted = unifiedActive && !!uni?.exhausted;
  const uniPct = unifiedActive && uniLimit > 0 ? Math.min(100, Math.round((uniUsed / uniLimit) * 100)) : 0;
  const uniReset = p(
    `रिन्यु गर्दा नयाँ ${uniLimit.toLocaleString("en-IN")} कागजात`,
    `a fresh ${uniLimit.toLocaleString("en-IN")} documents on renewal`
  );

  const quotaPct = unifiedActive ? uniPct : unlimited ? 100 : monthlyLimit > 0 ? Math.min(100, Math.round((usedMonth / monthlyLimit) * 100)) : 0;
  const quotaRight = unifiedActive ? `${uniUsed} / ${uniLimit}` : unlimited ? "∞" : `${usedMonth} / ${monthlyLimit}`;

  const seats = usage?.seats ?? 1;
  const clients = usage?.clients ?? 3;
  const credits = usage?.package_credits ?? 0;
  const pdfUnlimited = (currentPlan?.limits?.pdf_daily ?? -1) === -1;
  const nextBillBs = bsFromIso(overview.subscription?.ends_at);

  const planPriceMonthly = currentPlan ? planPriceOf(currentPlan) : 0;
  /* the payment flow always charges the plan selected in the visible
     plan cards (or the outstanding invoice, if one is open) */
  const dueAmount = pending?.total_npr ?? (chosen ? planPriceOf(chosen) : 0);

  /* Keep the selection pointing at the subscriber's own plan so the
     flow never shows a surprise amount for an active subscription.
     overview.plan.id is the SLUG the plan cards are keyed by — the raw
     subscription.plan_id is a UUID that matches NO card, and selecting
     it silently fell back to the first (Free) card, which could then
     downgrade the payer on the next pay click. */
  useEffect(() => {
    const sub = overview.subscription;
    if (sub && sub.status === "active" && overview.plan?.id) setPlan(overview.plan.id);
  }, [overview.plan?.id, overview.subscription?.plan_id, overview.subscription?.status]);

  /* ── Payment methods: live catalogue from the DB (admin-controlled),
     with the prototype's bilingual presentation notes. The Khalti QR
     (manual verification) option appears when the admin has uploaded
     an active QR (Phase 3). */
  const { methods: liveMethodsList } = usePaymentMethods();
  const activeMethods = useMemo(() => {
    /* 'Khalti QR' is unshifted below when the QR is active — filter
       it out of the catalogue list first so the offline placeholder
       can never produce a duplicate card. */
    const list = liveMethodsList
      .filter((m) => m.name !== "Khalti QR")
      .map((m) => ({
        name: m.name,
        note: PAYMENTS.find((pm) => pm.name === m.name)?.note ?? bi(m.note ?? "", m.note ?? ""),
      }));
    if (qr.enabled) {
      list.unshift({
        name: "Khalti QR",
        note: bi(
          "QR स्क्यान गरी तिर्नुहोस् — प्रशासक प्रमाणीकरणपछि सक्रिय",
          "Scan & pay — activates after admin verification",
        ),
      });
    }
    return list;
  }, [liveMethodsList, qr.enabled]);

  /* Phase 3 — gateway code for the chosen method ('manual' = Khalti QR). */
  const gatewayOf = (methodName: string | null): string =>
    methodName === "Khalti QR"
      ? "manual"
      : methodName === "Connect IPS"
        ? "connectips"
        : methodName === "IME Pay"
          ? "ime_pay"
          : methodName === "Mobile Banking"
            ? "mobile_banking"
            : methodName === "eSewa"
              ? "esewa"
              : "khalti";

  /* Phase 3 — start a manual QR payment for an invoice: creates the
     pending payment request and opens the QR panel. Reuses an open
     manual session for the same invoice (server-side idempotency).
     An idempotency-key hit on a previously REJECTED session is never
     replayed — the payer is advanced to a fresh/pending session
     instead of the old rejection. */
  const startManualPayment = async (invoiceId: string, keyPrefix: string, attempt = 0): Promise<boolean> => {
    setBusy(true);
    manualRetryRef.current = { invoiceId, keyPrefix, attempt };
    try {
      const res = await initiateManual.mutateAsync({
        invoice_id: invoiceId,
        idempotency_key: `${keyPrefix}-${invoiceId}-qr${attempt ? `-a${attempt}` : ""}`,
      });
      if (res.transaction.status === "success") {
        toast(p("यो इनभ्वाइस पहिले नै भुक्तानी भइसकेको छ", "This invoice is already paid"), "info");
        void refetchOverview();
        void refetchInvoices();
        return false;
      }
      if (res.transaction.status === "failed" && attempt < 5) {
        /* this key belongs to a session the admin already rejected —
           bump the attempt and open a usable payment session */
        setBusy(false);
        return startManualPayment(invoiceId, keyPrefix, attempt + 1);
      }
      setQrPay({ txnId: res.transaction.id, amount: res.transaction.amount_npr });
      void refetchTxns();
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "QR payment could not be started", "warn");
      return false;
    } finally {
      setBusy(false);
    }
  };

  /* Rejected QR payment → start a fresh payment request for the same
     invoice (bumped attempt = new idempotency key; the old failed
     session stays in history for the audit trail). */
  const retryQrPayment = async () => {
    const { invoiceId, keyPrefix, attempt } = manualRetryRef.current;
    if (!invoiceId) return;
    await startManualPayment(invoiceId, keyPrefix, attempt + 1);
  };

  /* ── Real payment: pay pending invoice (or buy the SELECTED plan) ── */
  const pay = async () => {
    if (!method) { toast(p("भुक्तानी माध्यम छान्नुहोस्", "Choose a payment method"), "warn"); return; }
    if (!pending && !overview.subscription && chosen && planPriceOf(chosen) === 0) {
      toast(p("तिर्ने योजना छान्नुहोस् — निःशुल्क योजनामा भुक्तानी आवश्यक छैन।", "Choose a paid plan — the Free plan needs no payment."), "warn");
      setFlow(0);
      return;
    }
    const gateway = gatewayOf(method);
    if (gateway !== "manual" && mobile.length < 10) { toast(p("मोबाइल नम्बर पूरा गर्नुहोस्", "Enter the full mobile number"), "warn"); return; }
    setBusy(true);
    setFlow(2);
    try {
      /* FRESH-STATE GUARD — the cached overview can lag behind the
         server: an admin may have just verified a pending payment
         (activating the plan and settling the invoice) or another
         device changed the plan. Every plan-changing decision below
         is made on a freshly fetched subscription — a stale screen
         can never downgrade or double-charge the payer. */
      const fresh = await refetchOverview();
      const liveSub = fresh.data?.subscription ?? overview.subscription;
      const livePlanId = fresh.data?.plan?.id ?? currentPlan?.id;
      const livePending = fresh.data?.pending_invoice ?? pending;
      let invoiceId = livePending?.id;
      if (!invoiceId) {
        /* No open invoice - buy the plan selected in the visible plan
           cards (never the free default); an active subscriber gets a
           plan CHANGE. Renewing the same plan goes through Renew. */
        const activeSub = liveSub && liveSub.status === "active" ? liveSub : null;
        if (activeSub && chosen && chosen.id === livePlanId) {
          toast(p("यो योजना पहिले नै सक्रिय छ — नवीकरणका लागि 'नवीकरण' थिच्नुहोस।", "This plan is already active — use Renew to extend it."), "info");
          setFlow(0);
          setBusy(false);
          return;
        }
        if (activeSub) {
          const res = await changePlan.mutateAsync({ subscriptionId: activeSub.id, plan_id: chosen.id, billing_period: periodFor(chosen.id) });
          if (!res.requires_payment) {
            toast(p(res.note || "योजना परिवर्तन भयो", res.note || "Plan changed"), "ok");
            setFlow(0);
            void refetchOverview();
            return;
          }
          invoiceId = res.invoice.id;
        } else {
          const sub = await subscribe.mutateAsync({ plan_id: chosen.id, billing_period: periodFor(chosen.id) });
          invoiceId = sub.invoice.id;
        }
      }
      if (gateway === "manual") {
        const started = await startManualPayment(invoiceId, "billing");
        setFlow(started ? 1 : 0);
        return;
      }
      const res = await initiate.mutateAsync({
        gateway,
        invoice_id: invoiceId,
        idempotency_key: `billing-${invoiceId}`
      });
      if (res.payment_url) {
        goToCheckout(res.payment_url);
      } else {
        setFlow(0);
        toast(p(res.transaction.status === "success" ? "भुक्तानी पहिले नै भइसकेको छ" : "भुक्तानी सिट बन्द भयो", res.transaction.status === "success" ? "This invoice is already paid" : "Payment session closed"), "info");
      }
    } catch (e) {
      setFlow(0);
      toast(e instanceof ApiError ? e.message : "Payment could not be started", "risk");
    } finally {
      setBusy(false);
    }
  };

  /* ── Renew the active plan ───────────────────────────────── */
  const renewPlan = async () => {
    if (!overview.subscription) { toast(p("पहिले योजना लिनुहोस्", "Subscribe to a plan first"), "warn"); return; }
    if (!method) { toast(p("भुक्तानी माध्यम छान्नुहोस्", "Choose a payment method"), "warn"); return; }
    const gateway = gatewayOf(method);
    setBusy(true);
    try {
      const res = await renew.mutateAsync({ subscriptionId: overview.subscription.id });
      if (res.requires_payment) {
        if (gateway === "manual") {
          await startManualPayment(res.invoice.id, "renew");
          return;
        }
        const pay = await initiate.mutateAsync({ gateway, invoice_id: res.invoice.id, idempotency_key: `renew-${res.invoice.id}` });
        if (pay.payment_url) {
          setFlow(2);
          goToCheckout(pay.payment_url);
          return;
        }
      }
      toast(p("योजना नवीकरण भयो", "Plan renewed"), "ok");
      void refetchOverview();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Renewal failed", "risk");
    } finally {
      setBusy(false);
    }
  };

  /* ── Upgrade modal: real coupon + subscribe/change + initiate ── */
  const applyCoupon = async () => {
    if (!coupon.trim()) { toast(p("कूपन कोड लेख्नुहोस्", "Enter a coupon code"), "warn"); return; }
    try {
      const res = await validateCoupon.mutateAsync({ code: coupon.trim(), amount_npr: planPriceOf(chosen), plan_id: chosen.id });
      setCouponInfo({ code: res.code, discount_npr: res.discount_npr });
      toast(p(`कूपन लागू भयो — रु ${res.discount_npr.toLocaleString("en-IN")} छुट`, `Coupon applied — Rs ${res.discount_npr.toLocaleString("en-IN")} off`), "ok");
    } catch (e) {
      setCouponInfo(null);
      toast(e instanceof ApiError ? e.message : "Coupon could not be applied", "risk");
    }
  };

  const upgradeAndPay = async () => {
    if (!method) { toast(p("पहिले बायाँ कार्डबाट माध्यम छान्नुहोस्", "Select a payment method first"), "warn"); return; }
    setBusy(true);
    try {
      const gateway = gatewayOf(method);
      let invoiceId: string | null = null;
      /* FRESH-STATE GUARD — same as pay(): decide on the live
         subscription, not the possibly-stale cached overview. */
      const fresh = await refetchOverview();
      const liveSub = fresh.data?.subscription ?? overview.subscription;
      const livePlanId = fresh.data?.plan?.id ?? currentPlan?.id;
      const livePending = fresh.data?.pending_invoice ?? null;
      if (livePending) {
        invoiceId = livePending.id;
      } else if (liveSub && liveSub.status === "active") {
        if (chosen && chosen.id === livePlanId) {
          toast(p("यो योजना पहिले नै सक्रिय छ — नवीकरणका लागि 'नवीकरण' थिच्नुहोस।", "This plan is already active — use Renew to extend it."), "info");
          setUpgrade(false);
          setBusy(false);
          return;
        }
        const res = await changePlan.mutateAsync({ subscriptionId: liveSub.id, plan_id: chosen.id, billing_period: periodFor(chosen.id) });
        invoiceId = res.invoice.id;
        if (!res.requires_payment) {
          toast(p(res.note, res.note), "ok");
          setUpgrade(false);
          setBusy(false);
          void refetchOverview();
          return;
        }
      } else {
        const res = await subscribe.mutateAsync({ plan_id: chosen.id, billing_period: periodFor(chosen.id), coupon_code: couponInfo?.code });
        invoiceId = res.requires_payment ? res.invoice.id : null;
        if (!invoiceId) {
          toast(p("नयाँ योजना सक्रिय भयो", "New plan is now active"), "ok");
          setUpgrade(false);
          setBusy(false);
          void refetchOverview();
          return;
        }
      }
      if (gateway === "manual") {
        await startManualPayment(invoiceId, "upg");
        return;
      }
      const res = await initiate.mutateAsync({ gateway, invoice_id: invoiceId, idempotency_key: `upg-${invoiceId}` });
      if (res.payment_url) goToCheckout(res.payment_url);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upgrade could not be started", "risk");
    } finally {
      setBusy(false);
    }
  };

  /* ── Invoice rows (real) ────────────────────────────────────── */
  const kindLabel = (k: string) =>
    k === "subscription" ? p("योजना", "Plan") :
    k === "renewal" ? p("नवीकरण", "Renewal") :
    k === "upgrade" ? p("अपग्रेड", "Upgrade") :
    k === "downgrade" ? p("डाउनग्रेड", "Downgrade") :
    k === "document" ? p("प्रति कागजात", "Pay per document") :
    k === "package" ? p("प्याक", "Package") : k;
  const methodForInvoice = (inv: BillingInvoice) => {
    const txn = transactions.find((t) => t.invoice_id === inv.id && (t.status === "success" || t.status === "refunded"));
    if (!txn) {
      /* unpaid invoice may still have a manual QR request in verification */
      const manual = transactions.find((t) => t.invoice_id === inv.id && (t as unknown as ManualTxnFields).gateway === "manual");
      return manual ? "Khalti QR" : "—";
    }
    return txn.gateway === "connectips" ? "Connect IPS" : txn.gateway === "ime_pay" ? "IME Pay" : txn.gateway === "mobile_banking" ? "Mobile Banking" : txn.gateway === "esewa" ? "eSewa" : txn.gateway === "khalti" ? "Khalti" : txn.gateway === "manual" ? "Khalti QR" : txn.gateway;
  };
  const couponDiscount = couponInfo?.discount_npr ?? 0;
  const chosenPrice = chosen ? planPriceOf(chosen) : 0;
  const dueToday = Math.max(0, chosenPrice - couponDiscount);

  /* Phase 3 — the user's Khalti QR payment requests with their
     verification status (payment history). */
  const manualTxns = useMemo(
    () => transactions.filter((t) => (t as unknown as ManualTxnFields).gateway === "manual").slice(0, 8),
    [transactions]
  );
  const manualState = (t: { status: string } & ManualTxnFields): { label: string; tone: "warn" | "ok" | "risk" } =>
    t.status === "success"
      ? { label: p("प्रमाणित", "Verified"), tone: "ok" }
      : t.status === "failed"
        ? { label: p("अस्वीकृत", "Rejected"), tone: "risk" }
        : t.manual_submitted_at
          ? { label: p("प्रमाणीकरण बाँकी", "Pending Verification"), tone: "warn" }
          : { label: p("Transaction ID बाँकी", "Awaiting Transaction ID"), tone: "warn" };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("बिलिङ र योजना", "Billing & Plans")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("हालको योजना, प्रयोग र भुक्तानी इतिहास", "Your current plan, usage and payment history")}</p>
        </div>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => { setUpgrade(true); setFlow(0); }}>{p("योजना अपग्रेड", "Upgrade plan")}</Btn>
      </div>

      {/* current plan */}
      <Reveal>
        <Card grad className="relative overflow-hidden p-6">
          <span className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full blur-3xl opacity-25 grad-fill" />
          <div className="relative grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={overview.subscription?.status === "active" ? "brand" : overview.subscription?.status ? "warn" : "muted"}>
                  {overview.subscription?.status === "active" ? p("सक्रिय योजना", "Active plan") : overview.subscription ? p(overview.subscription.status, overview.subscription.status) : p("कुनै योजना छैन", "No plan yet")}
                </Badge>
                <Badge tone={usage?.auto_renew ? "ok" : "muted"}>{usage?.auto_renew ? p("अटो-रिन्यु अन", "Auto-renew on") : p("अटो-रिन्यु अफ", "Auto-renew off")}</Badge>
                {credits > 0 && <Badge tone="brand">{p(`प्याक क्रेडिट ${credits}`, `Package credits ${credits}`)}</Badge>}
              </div>
              <h2 className="mt-3 font-display text-[clamp(1.5rem,3.4vw,2.1rem)] font-extrabold tracking-tight text-[var(--ink)]">
                {currentPlan ? p(currentPlan.name.ne, currentPlan.name.en) : p("निःशुल्क (पूर्वनिर्धारित)", "Free (default)")}
              </h2>
              <p className="mt-1.5 text-[13px] text-[var(--ks-muted)]">
                {pending
                  ? p(`रु ${pending.total_npr.toLocaleString("en-IN")} बाँकी — इनभ्वाइस ${pending.invoice_no}`, `Rs ${pending.total_npr.toLocaleString("en-IN")} due — invoice ${pending.invoice_no}`)
                  : planPriceMonthly === 0
                    ? p("निःशुल्क योजना — दिनको १ कागजात", "Free plan — 1 document per day")
                    : p(`रु ${planPriceMonthly.toLocaleString("en-IN")} / ${planPeriodLabel(currentPlan?.id ?? "monthly")}${nextBillBs ? ` · म्याद ${nextBillBs}` : ""}`, `Rs ${planPriceMonthly.toLocaleString("en-IN")} / ${planPeriodLabel(currentPlan?.id ?? "monthly")}${nextBillBs ? ` · valid until ${nextBillBs}` : ""}`)}
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                  <Meter pct={quotaPct} label={unifiedActive ? (uniIsDaily ? p("दैनिक कोटा (सबै सेवा)", "Daily quota (all services)") : p("अवधि कोटा (सबै सेवा)", "Period quota (all services)")) : p("उन्नत कागजात", "Advanced documents")} right={quotaRight} />
                  <p className="mt-2 text-[10.5px] text-[var(--ks-muted)]">
                    {unifiedActive
                      ? p(`${Math.max(0, uniLimit - uniUsed)} बाँकी · ${uniReset}`, `${Math.max(0, uniLimit - uniUsed)} left · ${uniReset}`)
                      : unlimited
                        ? p("यो योजनामा असीमित", "Unlimited on this plan")
                        : p(`${Math.max(0, monthlyLimit - usedMonth)} बाकी · मासिक रिसेट`, `${Math.max(0, monthlyLimit - usedMonth)} left · resets monthly`)}
                  </p>
                  {uniExhausted && (
                    <p className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[10.5px] font-semibold leading-relaxed text-[var(--warn-fg)]">
                      {p("यो अवधिको कोटा सकियो — रिन्यु गर्नुहोस् वा अर्को योजना छान्नुहोस्। पहिले बनाएका कागजात भने फेरि डाउनलोड गर्न मिल्छ।", "This period's quota is used up — renew or pick another plan. Previously generated documents can still be re-downloaded.")}
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                  <Meter pct={usage ? Math.min(100, Math.round(((usage.free.used_today) / (usage.free.daily_limit === -1 ? 1 : Math.max(1, usage.free.daily_limit))) * 100)) : 0} color="var(--brand-2)" label={p("निःशुल्क कागजात (आज)", "Free documents (today)")} right={usage?.free.daily_limit === -1 ? "∞" : `${usage?.free.used_today ?? 0} / ${usage?.free.daily_limit ?? 0}`} />
                  <p className="mt-2 text-[10.5px] text-[var(--ks-muted)]">{usage?.free.daily_limit === -1 ? p("असीमित निःशुल्क कागजात", "Unlimited free documents") : usage?.watermark ? p("निःशुल्क योजनाका कागजातमा वाटरमार्क लाग्छ", "Free-plan documents carry the watermark") : p("निःशुल्क सीमा — सदस्यताले सबै सेवा खोल्छ", "Free cap — a subscription unlocks all services")}</p>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                  <Meter pct={clients === -1 ? 100 : 40} color="var(--brand-3)" label={p("ग्राहक कार्यक्षेत्र", "Client workspaces")} right={clients === -1 ? "∞" : `≤ ${clients}`} />
                  <p className="mt-2 text-[10.5px] text-[var(--ks-muted)]">{clients === -1 ? p("असीमित कम्पनी भल्ट", "Unlimited company vault") : p(`${clients} कम्पनीसम्म भल्ट`, `Vault up to ${clients} companies`)}</p>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                  <Meter pct={100} color="var(--success)" label={p("PDF निर्यात", "PDF exports")} right={pdfUnlimited ? "∞" : `${currentPlan?.limits?.pdf_daily ?? 5}/दिन`} />
                  <p className="mt-2 text-[10.5px] text-[var(--ks-muted)]">{(currentPlan?.limits?.docx ?? 0) === 1 ? p("DOCX पनि समावेश", "DOCX included as well") : p("DOCX का लागि अपग्रेड", "Upgrade for DOCX")}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-6">
              <Ring pct={quotaPct} size={148} stroke={11} color="var(--brand-2)" label={`${quotaPct}%`} sub={unifiedActive ? (uniIsDaily ? p("दैनिक कोटा प्रयोग", "of daily quota") : p("अवधि कोटा प्रयोग", "of period quota")) : p("यस महिनाको कोटा", "of monthly quota")} />
              <div className="w-full space-y-2 text-[12px]">
                {[
                  [p("निःशुल्क कागजात", "Free documents"), usage?.free.daily_limit === -1 ? p("असीमित", "Unlimited") : `${usage?.free.used_today ?? 0} / ${usage?.free.daily_limit ?? 0}`, "var(--success)"],
                  [unifiedActive ? (uniIsDaily ? p("दैनिक कोटा", "Daily quota") : p("अवधि कोटा", "Period quota")) : p("उन्नत कागजात", "Advanced documents"), quotaRight, "var(--brand)"],
                  [p("प्याक क्रेडिट", "Package credits"), String(credits), "var(--brand-3)"],
                  [p("सिट / सब-युजर", "Seats / sub-users"), seats === -1 ? "∞" : `≤ ${seats}`, "var(--brand-2)"],
                ].map(([l, v, c], i) => (
                  <div key={i} className="flex items-center gap-2.5 border-b border-[var(--line)] pb-2 last:border-0">
                    <span className="h-2 w-2 rounded-full" style={{ background: c as string }} />
                    <span className="flex-1 text-[var(--ks-muted)]">{l as string}</span>
                    <span className="font-display font-bold text-[var(--ink)]">{v as string}</span>
                  </div>
                ))}
              </div>
              <div className="flex w-full gap-2">
                <Btn variant="outline" size="sm" className="flex-1" onClick={() => setUpgrade(true)}>{p("योजना परिवर्तन", "Change plan")}</Btn>
                <Btn variant="soft" size="sm" className="flex-1" icon="timer" disabled={busy || !overview.subscription} onClick={renewPlan}>{p("नवीकरण", "Renew")}</Btn>
              </div>
            </div>
          </div>
        </Card>
      </Reveal>

      {/* subscription plans — all three, always visible with live prices */}
      <Reveal>
        <Card className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("सदस्यता योजना", "Subscription plans")}</h2>
              <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{p("निःशुल्क · दैनिक · मासिक — कार्ड छानेर तल भुक्तानी सुरु गर्नुहोस्", "Free · Daily · Monthly — pick a card and start the payment below")}</p>
            </div>
            <Badge tone="muted">{p("मूल्य कार्यालयबाट तोकिएको", "Prices set by the office")}</Badge>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {plans.map((pl) => {
              const price = planPriceOf(pl);
              const isCurrent = currentPlan?.id === pl.id;
              /* The CURRENT PAID plan stays actionable — an active
                 subscriber can buy another term right from the card
                 (Renew & extend); a subscriber whose purchase is stuck
                 at pending-payment can complete it. Only the Free card
                 is inert: nothing to pay or renew there. */
              const subState = overview.subscription?.status;
              const canRenewCurrent = isCurrent && pl.id !== "free" && subState === "active";
              const canResumeCurrent = isCurrent && pl.id !== "free" && (subState === "pending_payment" || subState === "past_due");
              const isSelected = !isCurrent && plan === pl.id;
              const qCopy = planQuotaBi(pl);
              const vCopy = planValidityBi(pl);
              const quotaLabel = `${p(qCopy.ne, qCopy.en)} · ${p(vCopy.ne, vCopy.en)}`;
              const feats = (pl.features ?? []).slice(0, 4);
              return (
                <div key={pl.id}
                  className={cn("relative flex h-full flex-col rounded-2xl border p-5 transition-all duration-300",
                    isSelected || canRenewCurrent || canResumeCurrent
                      ? "border-[color-mix(in_srgb,var(--brand)_60%,transparent)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] shadow-[0_18px_40px_-24px_var(--shadow-a)]"
                      : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                  {pl.badge && (
                    <span className="absolute -top-2.5 right-4 rounded-full grad-fill px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider text-white">{p(pl.badge.ne, pl.badge.en)}</span>
                  )}
                  {isCurrent && (
                    <span className="absolute -top-2.5 left-4 flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--success)_45%,var(--line))] bg-[color-mix(in_srgb,var(--success)_12%,var(--panel-solid))] px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--success-fg)]">
                      <Icon n="check" className="h-2.5 w-2.5" sw={3.2} />
                      {p("हालको", "Current")}
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors", isSelected || canRenewCurrent || canResumeCurrent ? "grad-fill text-white" : "border border-[var(--line)] bg-[var(--panel-solid)] text-[var(--brand-fg)]")}>
                      <Icon n={pl.id === "free" ? "sparkles" : pl.id === "daily" ? "timer" : "calendar-check"} className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-[14px] font-extrabold text-[var(--ink)]">{p(pl.name.ne, pl.name.en)}</p>
                      <p className="truncate text-[11px] text-[var(--ks-muted)]">{p(pl.tagline.ne, pl.tagline.en)}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end justify-between gap-2">
                    <div>
                      <p className="font-display text-[22px] font-extrabold leading-none text-[var(--ink)]">{price === 0 ? p("निःशुल्क", "Free") : `रु ${price.toLocaleString("en-IN")}`}</p>
                      <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">
                        {price === 0 ? p("सधैंको लागि", "forever") : p(`प्रति ${planPeriodLabel(pl.id)}`, `per ${planPeriodLabel(pl.id)}`)}
                      </p>
                    </div>
                    <span className="rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] px-2 py-1 text-[10px] font-bold text-[var(--brand-fg)]">{quotaLabel}</span>
                  </div>
                  <ul className="mt-4 flex-1 space-y-1.5">
                    {feats.map((f, fi) => (
                      <li key={fi} className="flex items-start gap-2 text-[11.5px] leading-snug text-[var(--ink-soft)]">
                        <Icon n="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success-fg)]" sw={2.6} />
                        <span>{p(f.ne, f.en)}</span>
                      </li>
                    ))}
                  </ul>
                  <Btn
                    className="mt-4 w-full"
                    size="sm"
                    variant={canRenewCurrent || canResumeCurrent ? "primary" : isCurrent ? "outline" : isSelected ? "primary" : "soft"}
                    icon={canRenewCurrent ? "timer" : canResumeCurrent ? "arrow" : isCurrent ? "check" : isSelected ? "arrow" : "wallet"}
                    disabled={isCurrent && !canRenewCurrent && !canResumeCurrent}
                    onClick={() => {
                      /* Current paid plan + active subscription → buy the
                         next term right here (renewal invoice → QR /
                         gateway payment). */
                      if (canRenewCurrent) {
                        if (!method) {
                          toast(p("पहिले तल भुक्तानी माध्यम छान्नुहोस्", "Select a payment method below first"), "warn");
                        } else {
                          void renewPlan();
                          return;
                        }
                        document.getElementById("ks-payment-flow")?.scrollIntoView({ behavior: "smooth", block: "center" });
                        return;
                      }
                      /* Current paid plan with a stuck pending payment →
                         jump to the payment flow that settles the open
                         invoice. */
                      if (canResumeCurrent) {
                        setPlan(pl.id);
                        setFlow(0);
                        toast(p("बाँकी भुक्तानी तल पूरा गर्नुहोस्।", "Complete the pending payment below."), "ok");
                        document.getElementById("ks-payment-flow")?.scrollIntoView({ behavior: "smooth", block: "center" });
                        return;
                      }
                      if (isCurrent) return;
                      setPlan(pl.id);
                      setFlow(0);
                      toast(p(`${pl.name.en} छानियो — तल भुक्तानी सुरु गर्नुहोस्।`, `${pl.name.en} selected — start the payment below.`), "ok");
                      document.getElementById("ks-payment-flow")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                  >
                    {canRenewCurrent
                      ? p("नवीकरण गर्नुहोस्", "Renew & extend")
                      : canResumeCurrent
                        ? p("भुक्तानी पूरा गर्नुहोस्", "Complete payment")
                        : isCurrent
                          ? p("हालको योजना", "Current plan")
                          : isSelected
                            ? p("भुक्तानीका लागि छानिएको", "Selected for payment")
                            : p("छान्नुहोस्", "Choose")}
                  </Btn>
                </div>
              );
            })}
          </div>
          {qr.enabled && (
            <p className="mt-4 flex items-center gap-2 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] px-3.5 py-2.5 text-[11.5px] font-semibold text-[var(--ink-soft)]">
              <Icon n="shield-check" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
              {p("खल्ती QR भुक्तानीमा: माथि योजना छान्नुहोस् → माध्यम 'Khalti QR' → QR स्क्यान गरी तिर्नुहोस् → Transaction ID पेश गर्नुहोस् — प्रशासक प्रमाणीकरणपछि सदस्यता सक्रिय हुन्छ।",
                "Khalti QR payments: choose a plan above → select 'Khalti QR' as the method → scan & pay → submit your Transaction ID — the subscription activates after admin verification.")}
            </p>
          )}
        </Card>
      </Reveal>

      {/* payment method chooser + real payment flow */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Reveal>
          <Card className="h-full p-5">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("भुक्तानी माध्यम", "Payment method")}</h2>
            <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{p("कुनै पनि बेला परिवर्तन गर्न मिल्ने", "Switch any time — no lock-in")}</p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {activeMethods.map((pm) => {
                const on = method === pm.name;
                return (
                  <button key={pm.name} onClick={() => { setMethod(pm.name); setFlow(0); }}
                    className={cn("group flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all duration-300",
                      on ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] shadow-[0_16px_36px_-22px_var(--shadow-a)]"
                        : "border-[var(--line)] bg-[var(--panel)] hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-extrabold text-white" style={{ background: gatewayColor(pm.name) }}>
                      {pm.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-[12.5px] font-bold text-[var(--ink)]">{pm.name}</span>
                      <span className="block truncate text-[10.5px] text-[var(--ks-muted)]">{lang === "ne" ? pm.note.ne : pm.note.en}</span>
                    </span>
                    <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all", on ? "border-[var(--brand)] bg-[var(--brand)]" : "border-[var(--line-strong)]")}>
                      {on && <Icon n="check" className="h-2.5 w-2.5 text-white" sw={3.4} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center gap-2 text-[11px] text-[var(--ks-muted)]">
              <Icon n="shield-check" className="h-4 w-4 text-[var(--success-fg)]" />
              {p("भुक्तानी नेपाल राष्ट्र बैंक अनुमति प्राप्त गेटवेबाट प्रशोधन हुन्छ।", "Payments are processed through Nepal Rastra Bank licensed gateways.")}
            </div>
          </Card>
        </Reveal>

        <Reveal d={90}>
          <Card id="ks-payment-flow" className="relative h-full overflow-hidden p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("भुक्तानी प्रवाह", "Payment flow")}</h2>
              <Badge tone={flow === 3 ? "ok" : flow === 0 ? "muted" : "brand"}>
                {flow === 3 ? p("सफल", "Success") : flow === 2 ? p("प्रशोधन", "Processing") : flow === 1 ? p("पुष्टि", "Confirm") : p("तयार", "Ready")}
              </Badge>
            </div>

            {/* step dots */}
            <ol className="mt-4 flex items-center gap-2">
              {[p("माध्यम", "Method"), p("विवरण", "Details"), p("गेटवे", "Gateway"), p("रसिद", "Receipt")].map((l, i) => (
                <li key={i} className="flex flex-1 items-center gap-2">
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-all duration-500",
                    flow > i ? "grad-fill text-white" : flow === i ? "border-2 border-[var(--brand)] text-[var(--brand-fg)]" : "border border-[var(--line)] text-[var(--ks-muted)]")}>
                    {flow > i ? "✓" : i + 1}
                  </span>
                  <span className={cn("hidden truncate text-[10.5px] font-semibold sm:block", flow >= i ? "text-[var(--ink)]" : "text-[var(--ks-muted)]")}>{l}</span>
                  {i < 3 && <span className={cn("h-px flex-1 transition-colors duration-500", flow > i ? "bg-[var(--brand)]" : "bg-[var(--line)]")} />}
                </li>
              ))}
            </ol>

            <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
              {flow < 3 ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[var(--ks-muted)]">{pending ? p("बाँकी इनभ्वाइस", "Outstanding invoice") : p("योजना", "Plan")}</span>
                    <span className="font-display font-bold text-[var(--ink)]">{pending ? pending.invoice_no : p(chosen.name.ne, chosen.name.en)} · {pending ? "" : planPeriodLabel(chosen.id)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[var(--ks-muted)]">{p("माध्यम", "Method")}</span>
                    <span className="font-display font-bold text-[var(--ink)]">{method ?? p("छान्नुहोस्", "Not selected")}</span>
                  </div>
                  <div className="h-px bg-[var(--line)]" />
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] text-[var(--ks-muted)]">{p("जम्मा (१३% भ्याट सहित)", "Total (incl. 13% VAT)")}</span>
                    <span className="font-display text-[20px] font-extrabold text-[var(--ink)]">रु {dueAmount.toLocaleString("en-IN")}</span>
                  </div>
                  {flow >= 1 && method !== "Khalti QR" && (
                    <div className="space-y-3 anim-fade">
                      <label className="block">
                        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("वालेट / बैंक मोबाइल नम्बर", "Wallet / bank mobile number")}</span>
                        <input className={cn(inputCls, "font-mono")} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} />
                      </label>
                      {flow === 2 && (
                        <div className="flex items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] p-3">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--brand)_30%,transparent)] border-t-[var(--brand)]" />
                          <p className="text-[12px] font-semibold text-[var(--ink)]">{p(`${method} गेटवेमा पुर्‍याउँदै…`, `Redirecting to ${method}…`)}</p>
                        </div>
                      )}
                    </div>
                  )}
                  <Btn className="w-full" variant="primary" iconRight={flow === 0 ? "arrow" : undefined} disabled={flow === 2 || busy} onClick={() => (flow === 0 ? (method ? setFlow(1) : toast(p("पहिले माध्यम छान्नुहोस्", "Select a method first"), "warn")) : pay())}>
                    {flow === 0 ? p("भुक्तानी सुरु गर्नुहोस्", "Start payment") : flow === 2 ? p("गेटवेमा…", "Opening gateway…") : method === "Khalti QR" ? p("QR देखाई भुक्तानी गर्नुहोस्", "Show QR & pay") : p("पुष्टि गरी तिर्नुहोस्", "Confirm & pay")}
                  </Btn>
                  <p className="text-center text-[10.5px] text-[var(--ks-muted)]">{p("भुक्तानी सफलता सर्भरबाट मात्र प्रमाणित हुन्छ — गेटवे पृष्ठमा स्वीकृत गर्नुहोस्।", "Success is verified server-side only — approve the payment on the gateway page.")}</p>
                </div>
              ) : (
                <div className="py-3 text-center anim-fade">
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success-fg)] anim-stamp">
                    <Icon n="check" className="h-8 w-8" sw={2.4} />
                  </span>
                  <p className="mt-4 font-display text-[16px] font-extrabold text-[var(--ink)]">{p("भुक्तानी सफल भयो", "Payment successful")}</p>
                  <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p(`${paidTxn?.gateway ?? method} बाट रु ${(paidTxn?.amount ?? dueAmount).toLocaleString("en-IN")} — सर्भर-प्रमाणित`, `Rs ${(paidTxn?.amount ?? dueAmount).toLocaleString("en-IN")} via ${paidTxn?.gateway ?? method} — server-verified`)}</p>
                  <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] p-3 text-left font-mono text-[11px] text-[var(--ks-muted)]">
                    <p>{paidTxn?.ref ?? "TXN"} · {new Date().toISOString().slice(0, 10)}</p>
                    <p>{p("स्थिति: सफल (प्रमाणित)", "Status: SUCCESS (verified)")}</p>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Btn variant="outline" size="sm" className="flex-1" icon="file-text" onClick={() => { refetchInvoices(); toast(p("इनभ्वाइस सूची ताजा भयो", "Invoice list refreshed"), "ok"); }}>{p("इनभ्वाइस हेर्नुहोस्", "View invoices")}</Btn>
                    <Btn variant="primary" size="sm" className="flex-1" icon="sparkles" onClick={() => { setFlow(0); refetchOverview(); toast(p("योजना ताजा भयो", "Plan refreshed"), "ok"); }}>{p("योजना हेर्नुहोस्", "View plan")}</Btn>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </Reveal>
      </div>

      {/* invoices */}
      <Reveal>
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("इनभ्वाइस इतिहास", "Invoice history")}</h2>
            <Btn size="sm" variant="outline" icon="file-stack" onClick={() => downloadStatement()}>{p("CSV निर्यात", "Export CSV")}</Btn>
          </div>
          <Table head={["ID", p("मिति", "Date"), p("विवरण", "Description"), p("माध्यम", "Method"), p("रकम", "Amount"), p("स्थिति", "Status"), ""]}>
            {invoices.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै कुनै इनभ्वाइस छैन", "No invoices yet")}</td>
              </tr>
            )}
            {invoices.map((inv) => {
              const bs = bsFromIso(inv.issued_at ?? inv.created_at);
              const ad = (inv.issued_at ?? inv.created_at).slice(0, 10);
              return (
                <tr key={inv.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]">
                  <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--ks-muted)]">{inv.invoice_no}</td>
                  <td className="px-4 py-3.5 text-[11.5px] text-[var(--ink-soft)]">{lang === "ne" ? `${bs ?? ad}` : ad}</td>
                  <td className="px-4 py-3.5 text-[12.5px] font-medium text-[var(--ink)]">
                    {kindLabel(inv.kind)}
                    {inv.coupon_code ? <span className="ml-1.5 rounded-md border border-dashed border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] px-1.5 py-0.5 font-mono text-[10px] text-[var(--brand-fg)]">{inv.coupon_code}</span> : null}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-[10.5px] font-bold" style={{ color: gatewayColor(methodForInvoice(inv)) }}>
                      {methodForInvoice(inv)}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-display text-[12.5px] font-bold text-[var(--ink)]">रु {inv.total_npr.toLocaleString("en-IN")}{inv.discount_npr > 0 ? <span className="ml-1 text-[10px] font-normal text-[var(--success-fg)]">−{inv.discount_npr.toLocaleString("en-IN")}</span> : null}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={inv.status === "paid" ? "ok" : inv.status === "refunded" ? "warn" : inv.status === "void" ? "muted" : "risk"}>{inv.status === "paid" ? p("भुक्तान", "Paid") : inv.status === "refunded" ? p("फिर्ता", "Refunded") : inv.status === "void" ? p("रद्द", "Void") : p("बाँकी", "Unpaid")}</Badge>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button onClick={() => (inv.status === "paid" || inv.status === "refunded" ? downloadReceipt(inv.id) : downloadInvoice(inv.id))} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]" aria-label="Download document">
                      <Icon n="arrow" className="h-3.5 w-3.5 rotate-90" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </Table>
        </Card>
      </Reveal>

      {/* Khalti QR payment requests — verification status (Phase 3) */}
      {manualTxns.length > 0 && (
        <Reveal>
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
              <div>
                <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("खल्ती QR भुक्तानी स्थिति", "Khalti QR payment status")}</h2>
                <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">{p("Transaction ID प्रमाणीकरणको अवस्था — प्रशासकले जाँचेपछि मात्र सक्रिय", "Verification status — activates only after admin checks the transaction")}</p>
              </div>
              <Btn size="sm" variant="outline" icon="timer" onClick={() => void refetchTxns()}>{p("ताजा", "Refresh")}</Btn>
            </div>
            <div className="max-h-72 divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
              {manualTxns.map((raw) => {
                const t = raw as { id: string; amount_npr: number; created_at: string; invoice_id: string | null; document_id: string | null } & ManualTxnFields;
                const st = manualState(t);
                return (
                  <div key={t.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#5C2D91] font-display text-[10px] font-extrabold text-white">QR</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">
                        रु {t.amount_npr.toLocaleString("en-IN")}
                        {t.gateway_txn_ref ? <span className="ml-1.5 font-mono text-[10.5px] text-[var(--ks-muted)]">{t.gateway_txn_ref}</span> : null}
                      </p>
                      <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                        {t.invoice_id ? p("सदस्यता भुक्तानी", "Subscription payment") : p("कागजात भुक्तानी", "Document payment")} · {new Date(t.created_at).toLocaleString()}
                      </p>
                      {t.manual_reject_reason && (
                        <p className="mt-1 rounded-md border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)] px-2 py-1 text-[10px] font-semibold text-[var(--crimson-fg)]">{p("कारण", "Reason")}: {t.manual_reject_reason}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {(t.status === "pending" || t.status === "failed") && (
                        <button onClick={() => setQrPay({ txnId: t.id, amount: t.amount_npr })}
                          className="text-[10.5px] font-bold text-[var(--brand-fg)] underline underline-offset-2 hover:opacity-80">
                          {t.manual_submitted_at ? p("विवरण हेर्नुहोस्", "View") : p("Transaction ID पेश गर्नुहोस्", "Submit Transaction ID")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </Reveal>
      )}

      {/* upgrade modal */}
      <Modal open={upgrade} onClose={() => setUpgrade(false)} wide title={p("योजना अपग्रेड गर्नुहोस्", "Upgrade your plan")} sub={p("निःशुल्क · दैनिक · मासिक — कामको चाप अनुसार छान्नुहोस्", "Free · Daily · Monthly — pick what matches your workload")}>
        <div className="grid gap-4 lg:grid-cols-[1.05fr_.95fr]">
          <div className="space-y-2.5">
            {plans.map((pl) => {
              const on = plan === pl.id;
              const qCopy = planQuotaBi(pl);
              const vCopy = planValidityBi(pl);
              const quotaLabel = `${p(qCopy.ne, qCopy.en)} · ${p(vCopy.ne, vCopy.en)}`;
              return (
                <button key={pl.id} onClick={() => setPlan(pl.id)}
                  className={cn("w-full rounded-2xl border p-4 text-left transition-all duration-300",
                    on ? "border-[color-mix(in_srgb,var(--brand)_55%,transparent)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)]" : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                  <div className="flex items-center gap-3">
                    <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl transition-colors", on ? "grad-fill text-white" : "border border-[var(--line)] bg-[var(--panel-solid)] text-[var(--brand-fg)]")}>
                      <Icon n={pl.id === "free" ? "sparkles" : pl.id === "daily" ? "timer" : "calendar-check"} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[13.5px] font-extrabold text-[var(--ink)]">{p(pl.name.ne, pl.name.en)}</p>
                      <p className="truncate text-[11px] text-[var(--ks-muted)]">{p(pl.tagline.ne, pl.tagline.en)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-[14px] font-extrabold text-[var(--ink)]">
                        {planPriceOf(pl) === 0 ? p("निःशुल्क", "Free") : `रु ${planPriceOf(pl).toLocaleString("en-IN")}`}
                      </p>
                      <p className="text-[10px] text-[var(--ks-muted)]">{planPeriodLabel(pl.id)}</p>
                    </div>
                  </div>
                  <div className="mt-3"><Meter pct={pl.limits && (pl.limits.total_period ?? 0) > 0 ? 82 : pl.id === "daily" ? 45 : 100} label={p("कोटा", "Quota")} right={quotaLabel} /></div>
                </button>
              );
            })}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("अर्डर सारांश", "Order summary")}</p>
              <div className="mt-3 space-y-2 text-[12.5px]">
                {[
                  [p("उप-जम्मा", "Subtotal"), `रु ${chosenPrice.toLocaleString("en-IN")}`],
                  ...(couponDiscount > 0 ? [[p(`कूपन ${couponInfo?.code}`, `Coupon ${couponInfo?.code}`), `− रु ${couponDiscount.toLocaleString("en-IN")}`]] : []),
                  ...(overview.subscription?.status === "active" ? [[p("हालको योजनाबाट मिलान (भुक्तानीमा लागू)", "Prorated credit (applied at checkout)"), p("स्वचालित", "Automatic")]] : []),
                ].map(([l, v], i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="text-[var(--ks-muted)]">{l as string}</span>
                    <span className="font-semibold text-[var(--ink)]">{v as string}</span>
                  </div>
                ))}
                <div className="h-px bg-[var(--line)]" />
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-extrabold text-[var(--ink)]">{p("आज तिर्ने", "Due today")}</span>
                  <span className="font-display text-[18px] font-extrabold grad-text">
                    रु {dueToday.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("कूपन कोड", "Coupon code")}</p>
              <div className="mt-2.5 flex gap-2">
                <input className={inputCls} placeholder="NEPAL2082" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                <Btn size="sm" variant="soft" onClick={applyCoupon} disabled={validateCoupon.isPending}>{p("लागू गर्नुहोस्", "Apply")}</Btn>
              </div>
              {couponInfo && <p className="mt-2 text-[10.5px] text-[var(--success-fg)]">{p(`लागू — रु ${couponInfo.discount_npr.toLocaleString("en-IN")} छुट`, `Applied — Rs ${couponInfo.discount_npr.toLocaleString("en-IN")} off`)}</p>}
            </div>

            <Btn className="w-full" size="lg" variant="primary" icon="wallet" disabled={busy || !method} onClick={upgradeAndPay}>
              {busy ? p("प्रशोधन…", "Processing…") : p("भुक्तानी गरेर अपग्रेड गर्नुहोस्", "Upgrade & pay")}
            </Btn>
            {!method && <p className="text-center text-[11px] text-[var(--ks-muted)]">{p("पहिले बायाँबाट भुक्तानी माध्यम छान्नुहोस्", "Select a payment method on the left first")}</p>}
            <p className="text-center text-[11px] text-[var(--ks-muted)]">{p("७ दिनभित्र रद्द गरेमा पूरा रकम फिर्ता।", "Full refund if cancelled within 7 days.")}</p>
          </div>
        </div>
      </Modal>

      {/* Phase 3 — Khalti QR manual payment panel (subscription purchases) */}
      <QrPayPanel
        open={!!qrPay}
        onClose={() => {
          setQrPay(null);
          void refetchOverview();
          void refetchInvoices();
          void refetchTxns();
        }}
        txnId={qrPay?.txnId ?? null}
        amountNpr={qrPay?.amount ?? 0}
        title={chosen ? p(chosen.name.ne, chosen.name.en) : p("योजना", "Plan")}
        subtitle={pending ? `#${pending.invoice_no}` : undefined}
        onStateChange={() => {
          void refetchOverview();
          void refetchTxns();
        }}
        onRetry={() => void retryQrPayment()}
      />
    </div>
  );
}
