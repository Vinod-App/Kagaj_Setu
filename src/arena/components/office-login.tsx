"use client";
/* ══════════════════════════════════════════════════════════════
   Office login dialog — official staff entry to the Admin Console.

   Opened from the footer "Office" button. Kept completely separate
   from the navbar Login (which stays a pure visitor login/signup
   screen): staff sign in here and land straight in /admin. Visitor
   (customer) accounts are refused at this door with a hint to use
   the navbar Login instead.

   Bilingual note: p(english, nepali) — first arg shows in EN mode,
   second arg in NE mode (see app.tsx).
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Btn, Icon, Modal, inputCls } from "@/arena/components/ui";
import { useAuthStore } from "@/lib/api/auth-store";
import { ApiError } from "@/lib/api/client";

export function OfficeLoginDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { p, navigate, toast, setLoggedIn } = useApp();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* Two-factor step: set when /auth/login answers mfa_required. */
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  /* fresh form every time the dialog opens */
  useEffect(() => {
    if (open) {
      setIdentifier("");
      setPassword("");
      setShowPw(false);
      setBusy(false);
      setError(null);
      setMfaToken(null);
      setMfaCode("");
    }
  }, [open]);

  const friendlyError = (err: unknown): string => {
    if (err instanceof ApiError) {
      if (err.status === 0) return p("सर्भरमा पुग्न सकिएन — इन्टरनेट जाँच्नुहोस्।", "Cannot reach the server — please check your connection.");
      if (err.code === "ACCOUNT_LOCKED") return p("धेरै असफल प्रयास — केही मिनेटपछि पुनः प्रयास गर्नुहोस्।", "Too many failed attempts — try again in a few minutes.");
      if (err.code === "RATE_LIMITED") return p("धेरै अनुरोध — केही समय पर्खनुहोस्।", "Too many requests — please wait a moment.");
      if (err.code === "VALIDATION_ERROR") return err.message;
      if (err.code === "CUSTOMER_LOGIN_WRONG_PORTAL") return p(
        "यो सामान्य प्रयोगकर्ता (भिजिटर) खाता हो — कार्यालय प्रवेश कर्मचारीलाई मात्र खुल्छ। कृपया माथिको Login बटन प्रयोग गर्नुहोस्।",
        "This is a visitor account — the office entrance is for staff only. Please use the Login button in the top navigation.",
      );
      return p("इमेल वा पासवर्ड मिलेन।", "Email or password is incorrect.");
    }
    return p("लगइन असफल — पुनः प्रयास गर्नुहोस्।", "Login failed — please try again.");
  };

  const finishStaffLogin = async () => {
    const store = useAuthStore.getState();
    const roles = store.roles ?? [];
    if (!roles.some((r) => r !== "customer")) {
      /* visitor account tried the office door — close the session it
         just opened and point it back to the navbar Login */
      await store.logout();
      setLoggedIn(false);
      setError(p(
        "यो सामान्य प्रयोगकर्ता (भिजिटर) खाता हो — कार्यालय प्रवेश कर्मचारीलाई मात्र खुल्छ। कृपया माथिको Login बटन प्रयोग गर्नुहोस्।", "This is a visitor account — the office entrance is for staff only. Please use the Login button in the top navigation.",
      ));
      return;
    }
    setLoggedIn(true);
    toast(p("कार्यालय लगइन सफल — प्रशासन कन्सोल खुल्दैछ।", "Office login successful — opening the Admin Console."), "ok");
    onClose();
    navigate("/admin");
  };

  const submit = async () => {
    if (busy) return;
    if (mfaToken) {
      const code = mfaCode.trim();
      if (code.length < 6) {
        setError(p("६ अंकको प्रमाणीकरण कोड वा रिकभरी कोड लेख्नुहोस्।", "Enter the 6-digit authenticator code or a recovery code."));
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await useAuthStore.getState().verifyMfa(mfaToken, code);
        setMfaToken(null);
        setMfaCode("");
        await finishStaffLogin();
      } catch (err) {
        setMfaCode("");
        setError(friendlyError(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!identifier.trim() || !password) {
      setError(p("कर्मचारी इमेल र पासवर्ड दुवै आवश्यक।", "Staff email and password are both required."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      /* portal "office" — the server refuses visitor (customer-only)
         accounts at this door with CUSTOMER_LOGIN_WRONG_PORTAL */
      const result = await useAuthStore.getState().login(identifier, password, "office");
      if (result.mfaRequired && result.mfaToken) {
        setMfaToken(result.mfaToken);
        setMfaCode("");
        return;
      }
      await finishStaffLogin();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose}
      title={p("कार्यालय लगइन", "Office Login")}
      sub={p("आधिकारिक कर्मचारी प्रवेश — प्रशासन कन्सोल", "Official staff access — Admin Console")}>
      <div className="space-y-4">
        {/* staff-only notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_8%,var(--panel-solid))] px-3.5 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--admin)_18%,transparent)] text-[var(--admin-fg)]">
            <Icon n="shield-check" className="h-4 w-4" />
          </span>
          <p className="text-[12px] leading-relaxed text-[var(--ink-soft)]">
            {p(
              "कर्मचारीलाई मात्र — प्रयोगकर्ता व्यवस्थापन, सार्वजनिक पोर्टल सामग्री र सञ्चालन। सामान्य प्रयोगकर्ताले माथिको Login बटन प्रयोग गर्नुहोस्।", "Staff only — user management, public portal content and operations. Visitors, please use the Login button in the top navigation.",
            )}
          </p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); void submit(); }}
        >
          {mfaToken && (
            <div>
              <label htmlFor="office-mfa" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">
                {p("प्रमाणीकरण कोड (Authenticator वा रिकभरी कोड)", "Verification code (authenticator or recovery code)")}
              </label>
              <div className="relative">
                <Icon n="shield-check" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ks-muted)]" />
                <input id="office-mfa" type="text" inputMode="text" autoComplete="one-time-code" value={mfaCode} disabled={busy}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className={cn(inputCls, "pl-10 font-mono tracking-[0.18em]")} autoFocus />
              </div>
              <button type="button" disabled={busy}
                onClick={() => { setMfaToken(null); setMfaCode(""); setError(null); }}
                className="mt-2 text-[11px] font-semibold text-[var(--admin-fg)] hover:underline">
                {p("← पासवर्डमा फर्कनुहोस्", "← Back to password")}
              </button>
            </div>
          )}

          {!mfaToken && (
          <div>
            <label htmlFor="office-email" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">
              {p("कर्मचारी इमेल", "Staff email")}
            </label>
            <div className="relative">
              <Icon n="user-check" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ks-muted)]" />
              <input id="office-email" type="email" autoComplete="username" value={identifier} disabled={busy}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@ekagajsetu.np"
                className={cn(inputCls, "pl-10")} />
            </div>
          </div>
          )}

          {!mfaToken && (
          <div>
            <label htmlFor="office-password" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">
              {p("पासवर्ड", "Password")}
            </label>
            <div className="relative">
              <Icon n="lock" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ks-muted)]" />
              <input id="office-password" type={showPw ? "text" : "password"} autoComplete="current-password" value={password} disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={cn(inputCls, "pl-10 pr-11")} />
              <button type="button" onClick={() => setShowPw((v) => !v)} disabled={busy}
                aria-label={showPw ? p("पासवर्ड लुकाउनुहोस्", "Hide password") : p("पासवर्ड देखाउनुहोस्", "Show password")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--ks-muted)] transition-colors hover:text-[var(--ink)]">
                <Icon n={showPw ? "close" : "search"} className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_8%,var(--panel-solid))] px-3.5 py-3">
              <Icon n="warn" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crimson-fg)]" />
              <p className="text-[12px] leading-relaxed text-[var(--ink-soft)]">{error}</p>
            </div>
          )}

          <Btn type="submit" disabled={busy} icon="shield-check" className="w-full"
            style={{ background: busy ? undefined : "linear-gradient(110deg, var(--admin), #ea580c)" }}>
            {busy
              ? p("जाँच हुँदै…", "Verifying…")
              : mfaToken
                ? p("प्रमाणित गरी लगइन गर्नुहोस्", "Verify and sign in")
                : p("प्रशासन कन्सोलमा लगइन गर्नुहोस्", "Sign in to Admin Console")}
          </Btn>
        </form>

        <p className="text-center text-[11px] leading-relaxed text-[var(--ks-muted)]">
          {p(
            "सामान्य प्रयोगकर्ता (भिजिटर)? माथिको नेभिगेसनबारको Login बटन प्रयोग गर्नुहोस् — दर्ता र लगइन दुवै त्यहीँ छन्।", "A visitor? Use the Login button in the top navigation — sign up and sign in live there.",
          )}
        </p>
      </div>
    </Modal>
  );
}
