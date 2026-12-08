"use client";
/* ══════════════════════════════════════════════════════════════
   SERVICE PAYWALL — the shared one-time service-card purchase
   modal for the dedicated generator screens (Phase 2/3).

   When a per-service generate endpoint answers 402 with
   requires_payment, the screen calls openServicePaywall(...) (from
   useApp) and THIS modal mounts globally: it shows the
   server-computed price and starts the Khalti QR manual payment
   (initiate {gateway:'manual', service_slug}) — the payer scans the
   Admin-uploaded QR, submits their Transaction ID, and once the
   Admin verifies the payment the next generate call goes through.
   ══════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { Btn, Card, Icon } from "@/arena/components/ui";
import QrPayPanel from "@/arena/components/qr-pay-panel";
import { useInitiateManualPayment } from "@/lib/api/qr-hooks";

export interface ServicePaywallRequest {
  /** services.slug the backend gate resolves the price by. */
  slug: string;
  /** Server-computed amount from the 402 payload (NPR). */
  amount: number;
  title: string;
  titleNe: string;
}

export function ServicePaywallHost({
  request,
  onClose,
  lang,
  toast,
  p,
}: {
  request: ServicePaywallRequest | null;
  onClose: () => void;
  lang: "en" | "ne";
  toast: (msg: string, kind?: "ok" | "info" | "warn") => void;
  p: <T,>(ne: T, en: T) => T;
}) {
  const [qrTxn, setQrTxn] = useState<{ txnId: string; amount: number } | null>(null);
  const initiate = useInitiateManualPayment();

  if (!request) return null;

  const startQrPurchase = async () => {
    try {
      const res = await initiate.mutateAsync({ service_slug: request.slug });
      if (res?.transaction?.id) {
        setQrTxn({ txnId: res.transaction.id, amount: res.transaction.amount_npr ?? request.amount });
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : p("भुक्तानी सुरु गर्न सकिएन", "Could not start the payment"), "warn");
    }
  };

  return (
    <>
      {!qrTxn ? (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={onClose} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("भुक्तानी आवश्यक", "Payment required")}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                  {p(
                    "यो शुल्कीय सेवा हो — प्रमाणीकृत भुक्तानीपछि मात्र कागजात बन्छ। सक्रिय सदस्यता भए यो सेवा कोटामै समेटिन्छ।",
                    "This is a paid service — the document generates after a verified payment. An active subscription already covers it within the plan quota."
                  )}
                </p>
              </div>
              <button onClick={onClose} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द गर्नुहोस्", "Close")}>
                <Icon n="close" className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-center font-display text-[22px] font-extrabold text-[var(--ink)]">
              रु {request.amount.toLocaleString("en-IN")}
            </p>
            <p className="mt-2 text-center text-[11px] font-semibold text-[var(--ink)]">
              {lang === "ne" ? request.titleNe : request.title}
            </p>
            <Btn variant="primary" className="mt-4 w-full" icon="qr" onClick={() => void startQrPurchase()}>
              {p("खल्ती QR — स्क्यान गरी Transaction ID पेश गर्नुहोस्", "Khalti QR — scan & submit Transaction ID")}
            </Btn>
            <p className="mt-3 text-center text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
              {p(
                "QR स्क्यान गरी भुक्तानी गरेपछि Transaction ID पेश गर्नुहोस् — प्रशासकले प्रमाणीकरण गरेपछि कागजात बनाउन सकिन्छ।",
                "After paying via the QR, submit your Transaction ID — once the admin verifies it, generate the document."
              )}
            </p>
          </Card>
        </div>
      ) : (
        <QrPayPanel
          open
          onClose={() => {
            /* keep the paywall open so the user can retry generating
             * right after the admin verifies the payment */
            setQrTxn(null);
          }}
          txnId={qrTxn.txnId}
          amountNpr={qrTxn.amount}
          title={lang === "ne" ? request.titleNe : request.title}
          subtitle={p("सेवा कार्ड एकल खरिद", "One-time service-card purchase")}
          onStateChange={() => {
            toast(p("भुक्तानी प्रमाणित — अब कागजात बनाउनुहोस्", "Payment verified — you can now generate the document"), "ok");
          }}
          /* rejected → fresh payment request for the same service card
           * (the server opens a new session; the old one stays in the
           * audit history) */
          onRetry={() => void startQrPurchase()}
        />
      )}
    </>
  );
}
