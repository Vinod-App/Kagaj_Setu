"use client";
/* ══════════════════════════════════════════════════════════════
   QR PAY PANEL — Phase 3 Khalti QR manual payment (user side).

   Shared by the Billing screen (Daily / Monthly subscription) and
   the Wizard's one-time Paid Service Card payment. Shows the
   Admin-uploaded active Khalti QR, the amount, the instructions
   and collects the payer's Transaction ID (plus optional payment
   date + screenshot). Submission NEVER marks the payment as
   successful — the payment becomes Pending Verification until an
   authorized admin verifies the transaction in the Payment
   Verification dashboard.

   The QR box is rendered in EVERY state (except the verified
   success state): while the payment sits in the verification
   queue, or after a rejection, the payer can still see — and
   re-scan — the exact QR they must pay to. Hosts can pass
   onRetry so a rejected payer can start a fresh payment request.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, Modal, inputCls } from "@/arena/components/ui";
import {
  useManualPaymentStatus,
  usePaymentQr,
  useSubmitManualPayment,
  qrImageUrl,
} from "@/lib/api/qr-hooks";
import { ApiError } from "@/lib/api/client";

const PENDING_MESSAGE = {
  en: "Please wait while your payment is being verified. Our Admin is checking your transaction. If the verification takes longer than expected, Please Send your Transaction Id or Massge Whatsapp no. 9863194761.",
  ne: "कृपया तपाईंको भुक्तानी प्रमाणीकरण भइरहेसम्म पर्खनुहोस्। प्रशासकले तपाईंको लेनदेन जाँच्दै हुनुहुन्छ। प्रमाणीकरणमा ढिलाइ भएमा कृपया आफ्नो Transaction Id वा म्यासेज WhatsApp नम्बर 9863194761 मा पठाउनुहोस्।",
};

export interface QrPayPanelProps {
  open: boolean;
  onClose: () => void;
  /** The manual payment request (transaction) id from /payments/initiate. */
  txnId: string | null;
  /** Selected plan or service name shown at the top. */
  title: string;
  /** Server-computed amount payable in NPR. */
  amountNpr: number;
  /** Optional subtitle (e.g. billing period or service description). */
  subtitle?: string;
  /** Called after the admin verifies — lets the caller refresh state. */
  onStateChange?: () => void;
  /** Called when a REJECTED payer chooses to start a new payment
   *  request for the same invoice / document. Hosts wire this to a
   *  fresh /payments/initiate call (a new idempotency attempt). */
  onRetry?: () => void;
}

/* ── The admin-uploaded QR box — shown in every non-success state ── */
function QrBox({
  qrLoading,
  settings,
  p,
  lang,
  compact,
}: {
  qrLoading: boolean;
  settings: { title: string; receiver: { name: string; account: string }; instructions: { en: string; ne: string } } | null;
  p: <T,>(ne: T, en: T) => T;
  lang: "en" | "ne";
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] p-4">
      <div className="rounded-xl bg-white p-3 shadow-[0_10px_30px_-14px_var(--shadow-a)]">
        {qrLoading ? (
          <div className="flex h-44 w-44 items-center justify-center">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--brand)_30%,transparent)] border-t-[var(--brand)]" />
          </div>
        ) : (
          <img
            src={qrImageUrl()}
            alt={p("प्रशासकद्वारा अपलोड गरिएको भुक्तानी QR", "Admin-uploaded payment QR")}
            className="h-44 w-44 object-contain"
          />
        )}
      </div>
      {compact && (
        <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">
          {p("भुक्तानीको QR — सन्दर्भका लागि", "Payment QR — for reference")}
        </p>
      )}
      <p className="mt-2.5 text-[11px] font-bold text-[var(--ink)]">{settings?.title ?? "Khalti QR"}</p>
      {(settings?.receiver.name || settings?.receiver.account) && (
        <p className="mt-1 text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
          {settings.receiver.name}
          {settings.receiver.account ? ` · ${settings.receiver.account}` : ""}
        </p>
      )}
      {!compact && (settings?.instructions.en || settings?.instructions.ne) && (
        <p className="mt-1 max-w-[320px] text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
          {lang === "ne" ? settings.instructions.ne || settings.instructions.en : settings.instructions.en}
        </p>
      )}
    </div>
  );
}

export default function QrPayPanel({ open, onClose, txnId, title, amountNpr, subtitle, onStateChange, onRetry }: QrPayPanelProps) {
  const { p, lang, toast } = useApp();
  const { qr, isLoading: qrLoading } = usePaymentQr(open);
  const { data: statusData, isLoading: statusLoading, refetch: refetchStatus } = useManualPaymentStatus(txnId && open ? txnId : null);
  const submit = useSubmitManualPayment();

  const [txnInput, setTxnInput] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const proofRef = useRef<HTMLInputElement>(null);
  /* Staged flow: 'scan' shows ONLY the QR (the payer scans & pays in
     their banking / wallet app); 'entered' reveals the Transaction ID
     form after the payer confirms the payment with the button. */
  const [stage, setStage] = useState<"scan" | "entered">("scan");

  /* Poll the status while the panel is open — the admin's verify /
     reject decision lands without a manual refresh. */
  const pollRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open || !txnId) return;
    pollRef.current = window.setInterval(() => void refetchStatus(), 12_000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [open, txnId, refetchStatus]);

  useEffect(() => {
    if (!open) {
      setTxnInput("");
      setPaidAt("");
      setProof(null);
      setStage("scan");
      if (proofRef.current) proofRef.current.value = "";
    }
  }, [open]);

  /* every NEW payment session starts at the QR — including a
     fresh retry request after a rejection */
  useEffect(() => {
    setStage("scan");
  }, [txnId]);

  const settings = qr.settings;
  const state = statusData?.status ?? "awaiting_submission";
  const txn = statusData?.transaction;

  const pendingMsg = lang === "ne" ? PENDING_MESSAGE.ne : PENDING_MESSAGE.en;
  const bothPendingMsg = lang === "ne" ? PENDING_MESSAGE.en : PENDING_MESSAGE.ne;

  const doSubmit = async () => {
    if (!txnId) return;
    const id = txnInput.trim();
    if (id.length < 4) {
      toast(p("कृपया पूरा Transaction ID लेख्नुहोस् (कम्तीमा ४ अक्षर)", "Please enter the full Transaction ID (at least 4 characters)"), "warn");
      return;
    }
    if (settings?.screenshot_required && !proof) {
      toast(p("भुक्तानीको स्क्रिनसट अनिवार्य छ — अट्याच गर्नुहोस्", "A payment screenshot is required — please attach it"), "warn");
      return;
    }
    try {
      await submit.mutateAsync({ txnId, transactionId: id, paidAt: paidAt || undefined, proof: proof ?? undefined });
      toast(p("Transaction ID पेश भयो — प्रमाणीकरणमा छ", "Transaction ID submitted — pending verification"), "ok");
      void refetchStatus();
      onStateChange?.();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Submission failed — please retry", "warn");
    }
  };

  const amountLabel = useMemo(() => `रु ${amountNpr.toLocaleString("en-IN")}`, [amountNpr]);

  return (
    <Modal
      open={open && !!txnId}
      onClose={onClose}
      wide={false}
      title={p("खल्ती QR भुक्तानी", "Khalti QR Payment")}
      sub={p("QR स्क्यान गरी भुक्तानी गर्नुहोस् — त्यसपछि Transaction ID पेश गर्नुहोस्", "Scan the QR to pay — then submit your Transaction ID")}
    >
      {!qrLoading && !settings ? (
        <div className="py-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson-fg)]">
            <Icon n="close" className="h-7 w-7" />
          </span>
          <p className="mt-4 text-[13px] font-semibold text-[var(--ink)]">{p("QR भुक्तानी उपलब्ध छैन", "QR payment is not available")}</p>
          <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{p("प्रशासकले अझै QR अपलोड गर्नुभएको छैन — अर्को भुक्तानी माध्यम छान्नुहोस्।", "The administrator has not uploaded a payment QR yet — please choose another payment method.")}</p>
          <Btn variant="soft" className="mt-4" onClick={onClose}>{p("बन्द गर्नुहोस्", "Close")}</Btn>
        </div>
      ) : statusLoading && txnId ? (
        <div className="flex items-center justify-center gap-3 py-10">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--brand)_30%,transparent)] border-t-[var(--brand)]" />
          <p className="text-[12px] font-semibold text-[var(--ks-muted)]">{p("भुक्तानी विवरण लोड हुँदै…", "Loading payment details…")}</p>
        </div>
      ) : state === "pending_verification" ? (
        /* ── Pending Verification (exact Phase 3 §5 copy) + the QR
             still visible for reference / re-scan ───────────────── */
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-4">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn-fg)]">
              <Icon n="timer" className="h-5 w-5" />
              <span className="absolute inset-0 animate-ping rounded-full border border-[color-mix(in_srgb,var(--warn)_45%,transparent)]" />
            </span>
            <div className="min-w-0">
              <Badge tone="warn">{p("प्रमाणीकरण बाँकी", "Pending Verification")}</Badge>
              <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-[var(--ink)]">{pendingMsg}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--ks-muted)]">{bothPendingMsg}</p>
            </div>
          </div>
          <QrBox qrLoading={qrLoading} settings={settings} p={p} lang={lang} compact />
          <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--ks-muted)]">{p("भुक्तानी अनुरोध", "Payment request")}</span>
              <span className="font-mono text-[11px] font-bold text-[var(--ink)]">{txnId?.slice(0, 18)}…</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ks-muted)]">{p("Transaction ID", "Transaction ID")}</span>
              <span className="font-mono text-[11px] font-bold text-[var(--ink)]">{txn?.gateway_txn_ref ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ks-muted)]">{p("रकम", "Amount")}</span>
              <span className="font-display font-extrabold text-[var(--ink)]">{amountLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ks-muted)]">{p("पेश गरेको समय", "Submitted at")}</span>
              <span className="text-[11px] font-semibold text-[var(--ink)]">{txn?.manual_submitted_at ? new Date(txn.manual_submitted_at).toLocaleString() : "—"}</span>
            </div>
          </div>
          <p className="text-center text-[10.5px] text-[var(--ks-muted)]">
            {p("प्रमाणीकरण भएपछि सूचना पाउनुहुन्छ — यो प्यानल खुला राख्न आवश्यक छैन।", "You will receive a notification once verified — you can close this panel.")}
          </p>
          <Btn variant="soft" className="w-full" onClick={onClose}>{p("बन्द गर्नुहोस्", "Close")}</Btn>
        </div>
      ) : state === "verified" ? (
        /* ── Admin verified ─────────────────────────────────────── */
        <div className="py-2 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success-fg)] anim-stamp">
            <Icon n="check" className="h-8 w-8" sw={2.4} />
          </span>
          <p className="mt-4 font-display text-[15px] font-extrabold text-[var(--ink)]">{p("भुक्तानी प्रमाणित भयो", "Payment verified successfully")}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
            {p("तपाईंको खरिद सक्रिय भएको छ — अब तपाईं योजनाअनुसार कागजात बनाउन सक्नुहुन्छ।", "Your purchase is active — you can now generate documents according to your plan.")}
          </p>
          <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 font-mono text-[11px] text-[var(--ks-muted)]">
            <p>{txn?.gateway_txn_ref ?? ""} · {txn?.manual_verified_at ? new Date(txn.manual_verified_at).toLocaleString() : ""}</p>
          </div>
          <Btn variant="primary" className="mt-4 w-full" onClick={() => { onStateChange?.(); onClose(); }}>{p("जारी राख्नुहोस्", "Continue")}</Btn>
        </div>
      ) : state === "rejected" ? (
        /* ── Admin rejected (reason shown) — the QR stays visible so
             the payer can scan & pay again right away ────────────── */
        <div className="space-y-4 py-2">
          <div className="rounded-xl border border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_7%,transparent)] p-4 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson-fg)]">
              <Icon n="close" className="h-7 w-7" />
            </span>
            <p className="mt-3 text-[13px] font-bold text-[var(--ink)]">{p("भुक्तानी प्रमाणित हुन सकेन", "Your payment could not be verified")}</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
              {p("कृपया आफ्नो Transaction ID जाँच गर्नुहोस्; यो त्रुटि भएको ठान्नुहुन्छ भने Admin सम्पर्क गर्नुहोस्।", "Please check your Transaction ID and contact Admin if you believe this is an error.")}
            </p>
            {txn?.manual_reject_reason && (
              <p className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[var(--panel-solid)] px-3 py-2 text-left text-[11px] font-semibold text-[var(--crimson-fg)]">
                {p("कारण", "Reason")}: {txn.manual_reject_reason}
              </p>
            )}
          </div>
          <QrBox qrLoading={qrLoading} settings={settings} p={p} lang={lang} compact />
          {onRetry ? (
            <>
              <Btn variant="primary" className="w-full" icon="refresh" onClick={onRetry}>
                {p("नयाँ भुक्तानी सुरु गर्नुहोस्", "Start a new payment")}
              </Btn>
              <p className="text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
                {p("माथिको QR स्क्यान गरी फेरि भुक्तानी गर्नुहोस् — त्यसपछि नयाँ Transaction ID पेश गर्नुहोस्।", "Scan the QR above and pay again — then submit a fresh Transaction ID.")}
              </p>
            </>
          ) : (
            <p className="text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
              {p("माथिको QR स्क्यान गरी फेरि भुक्तानी गर्न सक्नुहुन्छ — नयाँ Transaction ID सहित पुनः प्रयास गर्नुहोस्।", "You can pay again with the QR above — retry with a fresh Transaction ID.")}
            </p>
          )}
          <Btn variant="soft" className="w-full" onClick={() => { onStateChange?.(); onClose(); }}>{p("बन्द गर्नुहोस्", "Close")}</Btn>
        </div>
      ) : (
        /* ── Awaiting submission — STAGED: the QR alone first; the
             Transaction ID form appears only after the payer presses
             "I have paid" (they scan & pay in their own banking /
             wallet app before entering the ID from the statement). */
        <div className="space-y-4">
          {/* selected plan / service + amount */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("छानिएको", "Selected")}</p>
              <p className="truncate font-display text-[13.5px] font-extrabold text-[var(--ink)]">{title}</p>
              {subtitle && <p className="truncate text-[10.5px] text-[var(--ks-muted)]">{subtitle}</p>}
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("तिर्ने रकम", "Amount payable")}</p>
              <p className="font-display text-[20px] font-extrabold grad-text">{amountLabel}</p>
              <p className="text-[10px] text-[var(--ks-muted)]">NPR</p>
            </div>
          </div>

          {stage === "scan" ? (
            <>
              {/* the admin-uploaded QR — displayed exactly as uploaded */}
              <QrBox qrLoading={qrLoading} settings={settings} p={p} lang={lang} />

              {/* scan instruction */}
              <p className="rounded-xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] px-3.5 py-3 text-[11.5px] font-semibold leading-relaxed text-[var(--ink)]">
                {p(
                  "कृपया आफ्नो मोबाइल बैंकिङ एप वा डिजिटल वालेट (खल्ती, ईसेवा आदि) बाट यो QR स्क्यान गरी देखाइएको रकम भुक्तानी गर्नुहोस्।",
                  "Please scan this QR code with your mobile banking app or digital wallet and pay the exact amount shown.",
                )}
              </p>

              {/* supported payment apps — options only, no compatibility claim */}
              <div className="flex flex-wrap justify-center gap-1.5">
                {(settings?.supported_apps ?? []).map((app) => (
                  <span key={app} className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 text-[10px] font-bold text-[var(--ks-muted)]">{app}</span>
                ))}
              </div>
              <p className="text-center text-[9.5px] leading-relaxed text-[var(--ks-muted)]">
                {p("माथिका एपहरू सुझाव मात्र हुन् — QR ढाँचासँगको वास्तविक मिल्नो भुक्तानी नेटवर्कमा निर्भर हुन्छ।", "The apps above are options only — actual QR compatibility depends on the payment network.")}
              </p>

              {/* the payer paid in their banking app → reveal the Transaction ID form */}
              <Btn variant="primary" className="w-full" icon="check" onClick={() => setStage("entered")}>
                {p("भुक्तानी गरें — Transaction ID पेश गर्नुहोस्", "I have paid — enter Transaction ID")}
              </Btn>
              <p className="text-center text-[10px] leading-relaxed text-[var(--ks-muted)]">
                {p(
                  "भुक्तानीपछि नै तलको बटन थिच्नुहोस् — तपाईंको बैंक/वालेट स्टेटमेन्टमा देखिने Transaction ID पेश गर्नुहोस्।",
                  "Press the button after paying — you will enter the Transaction ID shown in your bank / wallet statement.",
                )}
              </p>
            </>
          ) : (
            /* the Transaction ID submission — appears AFTER the payer
               has paid and confirmed */
            <div className="space-y-3 anim-fade">
              <button
                onClick={() => setStage("scan")}
                className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--brand-fg)] transition-colors hover:opacity-80"
              >
                {p("← QR फेरि हेर्नुहोस्", "← View the QR again")}
              </button>
              <Field label={p("Transaction ID / सन्दर्भ नम्बर", "Transaction ID / Reference number")} required>
                <input
                  className={cn(inputCls, "font-mono")}
                  placeholder={p("जस्तै: KLT-2401151234 वा बैंक सन्दर्भ नम्बर", "e.g. KLT-2401151234 or bank reference")}
                  value={txnInput}
                  onChange={(e) => setTxnInput(e.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  autoFocus
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={p("भुक्तानी मिति (वैकल्पिक)", "Payment date (optional)")}>
                  <input type="date" className={inputCls} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                </Field>
                <Field label={p("भुक्तानी स्क्रिनसट", "Payment screenshot")} hint={settings?.screenshot_required ? p("अनिवार्य", "Required") : p("वैकल्पिक", "Optional")}>
                  <input
                    ref={proofRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    className="w-full cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11px] text-[var(--ks-muted)] file:mr-2 file:rounded-lg file:border-0 file:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] file:px-2.5 file:py-1.5 file:text-[10.5px] file:font-bold file:text-[var(--brand-fg)]"
                    onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                  />
                </Field>
              </div>

              <Btn variant="primary" className="w-full" icon="shield-check" disabled={submit.isPending} onClick={() => void doSubmit()}>
                {submit.isPending
                  ? p("पेश गर्दै…", "Submitting…")
                  : p("प्रमाणीकरणका लागि पेश गर्नुहोस्", "Submit for verification")}
              </Btn>
              <p className="text-center text-[10px] leading-relaxed text-[var(--ks-muted)]">
                {p(
                  "Transaction ID पेश गर्दैमा भुक्तानी सफल हुँदैन — प्रशासकले वास्तविक लेनदेन जाँचेर प्रमाणीकरण गरेपछि मात्र सदस्यता/कागजात खुल्छ।",
                  "Submitting a Transaction ID never marks the payment as successful — the subscription/document unlocks only after an admin verifies the actual transaction.",
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
