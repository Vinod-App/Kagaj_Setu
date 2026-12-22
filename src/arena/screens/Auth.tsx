"use client";
/* ══════════════════════════════════════════════════════════════
   AUTH — Login / Register / Forgot / Reset
   Real Phase 2 flows behind the preserved Arena AI design:
   • email + password login & registration
   • phone OTP login (known number) and passwordless phone
     registration (unknown number) — server decides the purpose
   • email verification tokens, forgot/reset password
   • account-type onboarding picker (6 types)
   • Google button stays decorative until an OAuth provider is wired
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import {
  useAuthStore,
  ACCOUNT_TYPE_OPTIONS,
  IDLE_TIMEOUT_MESSAGE,
  peekAuthNotice,
  clearAuthNotice,
  type AccountTypeSlug,
} from "@/lib/api/auth-store";
import {
  MIN_PASSWORD_LENGTH,
  passwordStrength,
  validatePasswordClient,
} from "@/lib/password-policy";
import { ApiError, oauthStartUrl } from "@/lib/api/client";
import { Badge, Btn, Field, Icon, inputCls, LangToggle, ThemeToggle } from "@/arena/components/ui";
import { Logo, Page } from "@/arena/components/chrome";

type Mode = "login" | "register" | "forgot" | "reset";

/* animated illustration: paper bridge */
function Illustration() {
  const { p } = useApp();
  const dots = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ x: 6 + i * 3.5, y: 62 - Math.sin((i / 25) * Math.PI) * 30, d: i * 0.08 })), []);
  return (
    <div className="relative hidden h-full w-full overflow-hidden rounded-3xl lg:block"
      style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--brand) 30%, #060a18), color-mix(in srgb, var(--brand-2) 22%, #060a18) 55%, #060a18)" }}>
      <span className="pointer-events-none absolute inset-0 opacity-[0.08]"
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56'%3E%3Cpath d='M0 28h56M28 0v56' stroke='%23fff' stroke-width='.7'/%3E%3C/svg%3E\")" }} />
      <svg viewBox="0 0 400 300" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="bridge" x1="0" x2="1"><stop offset="0%" stopColor="#7dd3fc" /><stop offset="100%" stopColor="#c4b5fd" /></linearGradient>
        </defs>
        {dots.map((d, i) => (
          <circle key={i} cx={d.x * 4} cy={d.y * 3 + 40} r="1.7" fill="url(#bridge)" opacity=".75">
            <animate attributeName="opacity" values=".2;.95;.2" dur="3s" begin={`${d.d}s`} repeatCount="indefinite" />
          </circle>
        ))}
        <path d="M40 240 C 120 120, 280 120, 360 240" fill="none" stroke="url(#bridge)" strokeWidth="2.4" strokeLinecap="round" opacity=".9" />
        <path d="M40 240 C 120 120, 280 120, 360 240" fill="none" stroke="#fff" strokeWidth="0.6" strokeDasharray="4 8" opacity=".4" />
        {[70, 145, 250, 325].map((x, i) => (
          <line key={i} x1={x} y1={190 - (i % 2) * 22} x2={x} y2={240} stroke="url(#bridge)" strokeWidth="1.4" opacity=".55" />
        ))}
        <g className="anim-float" style={{ animationDuration: "7s" }}>
          <rect x="24" y="196" width="62" height="78" rx="7" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.55)" />
          <path d="M34 214h42M34 226h42M34 238h28" stroke="rgba(255,255,255,.75)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="76" cy="256" r="7" fill="#DC143C" opacity=".9" />
        </g>
        <g className="anim-float" style={{ animationDuration: "8.5s", animationDelay: "-2s" }}>
          <rect x="314" y="196" width="62" height="78" rx="7" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.5)" />
          <path d="M324 214h42M324 226h42M324 238h30" stroke="rgba(255,255,255,.7)" strokeWidth="2" strokeLinecap="round" />
          <path d="M330 254l6 6 12-13" stroke="#34d399" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </g>
        <g className="anim-float" style={{ animationDuration: "9.5s", animationDelay: "-4s" }}>
          <rect x="170" y="52" width="60" height="74" rx="7" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.6)" />
          <path d="M180 70h40M180 82h40M180 94h26" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <text x="200" y="118" textAnchor="middle" fontSize="9" fill="rgba(255,255,255,.85)" fontFamily="Noto Sans Devanagari">प्रमाणित</text>
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 p-8">
        <Badge tone="brand" className="bg-white/15 text-white border-white/25">{p("सुरक्षित · नेपालमै डाटा", "Secure · data stays in Nepal")}</Badge>
        <h2 className="mt-4 font-display text-[26px] font-extrabold leading-tight text-white">
          {p("कागज र कार्यालयबीचको", "The bridge between your")}<br />
          <span className="text-[#a5b4fc]">{p("डिजिटाल सेतु", "papers and the state")}</span>
        </h2>
        <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-white/70">
          {p("OCR, आन्तरिक राजस्व, अदालत र वडा कार्यालयका कागजात — एकै खाताबाट।", "OCR, IRD, courts and ward offices — all from one account.")}
        </p>
      </div>
    </div>
  );
}

export default function Auth() {
  const { route, navigate, p, setLoggedIn, toast } = useApp();
  const authStatus = useAuthStore((s) => s.status);
  const sessionIsStaff = useAuthStore((s) => (s.user?.roles ?? []).some((r) => r !== "customer"));
  /* Already signed in? Skip the form — each session returns to its own
     console (staff → /admin, visitors → /app). The login screen is only
     for unauthenticated sessions. */
  useEffect(() => {
    if (authStatus === "authenticated") navigate(sessionIsStaff ? "/admin" : "/app");
  }, [authStatus, sessionIsStaff, navigate]);
  const mode = (route.query.get("mode") as Mode) || "login";
  const [tab, setTab] = useState<Mode>(mode === "reset" ? "reset" : mode);
  useEffect(() => setTab(mode === "reset" ? "reset" : mode), [mode]);

  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountTypeSlug>("individual");
  const [agree, setAgree] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);

  /* reset-password flow state */
  const [resetToken, setResetToken] = useState(() => route.query.get("token") ?? "");
  useEffect(() => setResetToken(route.query.get("token") ?? ""), [route]);
  const [newPw, setNewPw] = useState("");

  /* two-factor (TOTP / recovery code) login step */
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  /* idle-expiry notice (exact required wording) */
  const [notice, setNotice] = useState<string>(() =>
    route.query.get("notice") === "idle" ? IDLE_TIMEOUT_MESSAGE : peekAuthNotice(),
  );
  useEffect(() => {
    if (route.query.get("notice") === "idle") {
      setNotice(IDLE_TIMEOUT_MESSAGE);
      setTab("login");
    } else if (peekAuthNotice()) {
      setNotice(peekAuthNotice());
    }
  }, [route]);
  useEffect(() => {
    if (authStatus === "authenticated" && notice) {
      setNotice("");
      clearAuthNotice();
    }
  }, [authStatus, notice]);

  const store = useAuthStore();

  // Surface OAuth callback errors/success (redirected back from backend OAuth callback)
  useEffect(() => {
    const oauthError = route.query.get("oauth_error");
    const oauthOk = route.query.get("oauth");
    if (oauthError) {
      toast(decodeURIComponent(oauthError), "warn");
      try { window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/auth"); } catch {}
    } else if (oauthOk === "exchange") {
      // Backend callback ran on the API host; exchange the one-time
      // code same-origin so the session cookie lands on this host.
      const code = route.query.get("code") || "";
      const next = route.query.get("next");
      const dest = next && next.startsWith("/") && !next.startsWith("//") && next !== "/admin" ? next : "/app";
      try { window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/auth"); } catch {}
      if (!code) {
        toast(p("गुगल साइन-इन कोड छैन। कृपया फेरि प्रयास गर्नुहोस्।", "Missing Google sign-in code. Please try again."), "warn");
        return;
      }
      void (async () => {
        try {
          const res = await store.exchangeOAuth(code);
          if (res.mfaRequired && res.mfaToken) {
            setMfaToken(res.mfaToken);
            setMfaCode("");
            setTab("login");
            toast(p("दुई-चरणीय प्रमाणीकरण कोड प्रविष्ट गर्नुहोस्।", "Enter your two-factor verification code."), "info");
            return;
          }
          setLoggedIn(true);
          toast(p("गुगल खाताबाट साइन इन भयो।", "Signed in with Google."), "ok");
          navigate(dest);
        } catch {
          toast(p("गुगल साइन-इन सकियो। कृपया फेरि प्रयास गर्नुहोस्।", "Google sign-in expired. Please try again."), "warn");
        }
      })();
    } else if (oauthOk === "success") {
      // Session cookie was set by backend; AuthBridge will hydrate.
      toast(p("गुगल खाताबाट साइन इन भयो।", "Signed in with Google."), "ok");
      const next = route.query.get("next");
      const dest = next && next.startsWith("/") && !next.startsWith("//") && next !== "/admin" ? next : "/app";
      try { window.history.replaceState(null, "", window.location.pathname + window.location.search + "#" + dest); } catch {}
      navigate(dest);
    }
  }, []);

  const strengthInfo = useMemo(() => {
    const v = tab === "reset" ? newPw : pw;
    return passwordStrength(v);
  }, [pw, newPw, tab]);
  const strength = strengthInfo.score;
  const strengthLabel = p(strengthInfo.labelNe, strengthInfo.labelEn);

  const newPasswordCheck = useMemo(
    () =>
      validatePasswordClient(tab === "reset" ? newPw : pw, {
        email: email.trim() || null,
        fullName: name.trim() || null,
      }),
    [tab, newPw, pw, email, name],
  );

  const friendlyError = (err: unknown): string => {
    if (err instanceof ApiError) {
      if (err.code === "ACCOUNT_LOCKED") return p("धेरै असफल प्रयास — केही मिनेटपछि पुनः प्रयास गर्नुहोस्।", "Too many failed attempts — try again in a few minutes.");
      if (err.code === "RATE_LIMITED") return p("धेरै अनुरोध — केही समय पर्खनुहोस्।", "Too many requests — please wait a moment.");
      if (err.code === "CONFLICT") return p("यो इमेल वा फोन पहिले नै दर्ता भइसकेको छ।", "This email or phone is already registered.");
      if (err.code === "STAFF_LOGIN_WRONG_PORTAL") return p(
        "यो कर्मचारी (एडमिन) खाता हो — यहाँबाट लगइन हुँदैन। पृष्ठको तलको फुटरमा भएको Office Admin बटनबाट मात्र प्रशासन कन्सोलमा लगइन गर्न सकिन्छ।",
        "This is a staff (admin) account — it cannot sign in here. Use the Office Admin button in the page footer to enter the Admin Console.",
      );
      if (err.code === "VALIDATION_ERROR") return err.message;
      return err.message;
    }
    return p("प्रमाणीकरण असफल — पुनः प्रयास गर्नुहोस्।", "Authentication failed — please try again.");
  };

  /* Phase 3 auth gate: after login/register, return the visitor to the
     flow they came from (e.g. /app/wizard?svc=…) instead of /app.
     Two-door rule: this (navbar Login) screen is the VISITOR entrance
     only — the server refuses staff credentials here, so they never
     reach the Admin Console from the navbar. The branch below is a
     safety net: if a staff session somehow appears (e.g. an office
     session already active in this browser), it is closed immediately
     with a pointer to the footer Office Admin button. */
  const enterApp = (msgNe = "स्वागत छ! ड्यासबोर्ड खुल्दैछ।", msgEn = "Welcome! Opening your dashboard.") => {
    const st = useAuthStore.getState();
    const staff = (st.user?.roles ?? st.roles ?? []).some((r) => r !== "customer");
    if (staff) {
      void st.logout().catch(() => undefined);
      setLoggedIn(false);
      toast(p(
        "कर्मचारी खाता यहाँबाट लगइन हुँदैन — फुटरको Office Admin बटन प्रयोग गर्नुहोस्।",
        "Staff accounts cannot sign in here — use the Office Admin button in the footer.",
      ), "warn");
      return;
    }
    setLoggedIn(true);
    toast(p(msgNe, msgEn), "ok");
    const next = route.query.get("next");
    navigate(next && next.startsWith("/") && next !== "/admin" ? next : "/app");
  };

  const submit = async (e: React.FormEvent | Event) => {
    e.preventDefault();

    /* ── two-factor verification step ── */
    if (mfaToken) {
      const code = mfaCode.trim();
      if (code.length < 6) {
        toast(p("६ अंकको प्रमाणीकरण कोड वा रिकभरी कोड लेख्नुहोस्।", "Enter the 6-digit authenticator code or a recovery code."), "warn");
        return;
      }
      setBusy(true);
      try {
        await store.verifyMfa(mfaToken, code);
        setMfaToken(null);
        setMfaCode("");
        enterApp();
      } catch (err) {
        setMfaCode("");
        toast(friendlyError(err), "warn");
      } finally {
        setBusy(false);
      }
      return;
    }

    /* ── reset password (from email link or dev token) ── */
    if (tab === "reset") {
      if (!resetToken.trim()) {
        toast(p("रिसेट कोड आवश्यक छ।", "Enter the reset code."), "warn");
        return;
      }
      if (!newPasswordCheck.valid) {
        toast(
          p(
            newPasswordCheck.errorsNe[0] ?? `पासवर्ड कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षरको हुनुपर्छ।`,
            newPasswordCheck.errors[0] ?? `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
          ),
          "warn",
        );
        return;
      }
      setBusy(true);
      try {
        await store.resetPassword(resetToken.trim(), newPw);
        toast(p("पासवर्ड परिवर्तन भयो — नयाँ पासवर्डले लगइन गर्नुहोस्।", "Password updated — log in with your new password."), "ok");
        setTab("login");
        setPw("");
        setNewPw("");
        setResetToken("");
      } catch (err) {
        toast(friendlyError(err), "warn");
      } finally {
        setBusy(false);
      }
      return;
    }

    /* ── forgot password → server sends reset token/link ── */
    if (tab === "forgot") {
      const identifier = email.trim();
      if (!identifier) {
        toast(p("दर्ता गरेको इमेल लेख्नुहोस्।", "Enter your registered email."), "warn");
        return;
      }
      setBusy(true);
      try {
        const res = await store.forgotPassword(identifier);
        const devToken = res.dev_reset_token;
        if (devToken) {
          /* dev environment: token returned inline so the flow is testable */
          setResetToken(devToken);
          setTab("reset");
          setNewPw("");
          toast(p("रिसेट कोड प्राप्त भयो — नयाँ पासवर्ड राख्नुहोस्।", "Reset code received — set a new password."), "info");
        } else {
          toast(p("यदि खाता भए रिसेट लिंक पठाइएको छ।", "If an account exists, a reset link has been sent."), "ok");
          setTab("login");
        }
      } catch (err) {
        toast(friendlyError(err), "warn");
      } finally {
        setBusy(false);
      }
      return;
    }

    /* ── email + password flows ── */
    if (tab === "register") {
      const check = validatePasswordClient(pw, {
        email: email.trim() || null,
        fullName: name.trim() || null,
      });
      if (!check.valid) {
        toast(p(check.errorsNe[0] ?? "पासवर्ड नीति पूरा भएन।", check.errors[0] ?? "Password does not meet the security policy."), "warn");
        return;
      }
    }
    setBusy(true);
    try {
      clearAuthNotice();
      setNotice("");
      if (tab === "register") {
        const res = await store.register({
          email: email.trim(),
          password: pw,
          full_name: name.trim() || email.split("@")[0],
          account_type: accountType,
        });
        enterApp(
          "खाता तयार! स्वागत छ।",
          "Account created — welcome!",
        );
        if (res.dev_verification_token) {
          toast(p("इमेल प्रमाणीकरण ड्यासबोर्डबाट गर्न सकिन्छ।", "You can verify your email from the dashboard."), "info");
        }
      } else {
        /* portal "public" — the server refuses staff credentials at
           this (navbar) door with STAFF_LOGIN_WRONG_PORTAL */
        const result = await store.login(email.trim(), pw, "public");
        if (result.mfaRequired && result.mfaToken) {
          setMfaToken(result.mfaToken);
          setMfaCode("");
          toast(p("दुई-चरणीय प्रमाणीकरण कोड प्रविष्ट गर्नुहोस्।", "Enter your two-factor verification code."), "info");
          return;
        }
        enterApp();
      }
    } catch (err) {
      toast(friendlyError(err), "warn");
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Mode; l: string }[] = [
    { id: "login", l: p("लगइन", "Login") },
    { id: "register", l: p("दर्ता", "Register") },
    { id: "forgot", l: p("पासवर्ड बिर्सियो", "Forgot") },
  ];

  return (
    <Page>
      <div className="relative z-10 mx-auto flex min-h-screen w-[min(1440px,calc(100%-2rem))] flex-col py-6">
        <div className="flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-2">
            <LangToggle /><ThemeToggle />
            <Btn size="sm" variant="ghost" onClick={() => navigate("/")}>{p("गृहपृष्ठ", "Home")}</Btn>
          </div>
        </div>

        <div className="mt-6 grid flex-1 gap-5 lg:grid-cols-[1fr_1fr] lg:items-stretch">
          <div className="min-h-[420px] lg:min-h-[600px]"><Illustration /></div>

          <div className="glass flex flex-col justify-center rounded-3xl p-6 sm:p-9">
            {notice && !mfaToken && (
              <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_9%,var(--panel-solid))] px-3.5 py-3">
                <Icon n="warn" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" />
                <p className="text-[12px] font-medium leading-relaxed text-[var(--ink-soft)]">{notice}</p>
              </div>
            )}

            {!mfaToken && (
              <div className="mb-6 flex gap-1 rounded-full border border-[var(--line)] bg-[var(--field)] p-1">
                {tabs.map((x) => (
                  <button key={x.id} onClick={() => { setTab(x.id); setNotice(""); clearAuthNotice(); }}
                    className={cn("flex-1 rounded-full py-2 font-display text-[12.5px] font-bold transition-all duration-300",
                      tab === x.id ? "grad-fill text-white shadow-[0_10px_24px_-12px_var(--shadow-a)]" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                    {x.l}
                  </button>
                ))}
              </div>
            )}

            <h1 className="font-display text-[clamp(1.5rem,3.4vw,2rem)] font-extrabold leading-tight tracking-tight text-[var(--ink)]">
              {mfaToken && p("दुई-चरणीय प्रमाणीकरण", "Two-factor verification")}
              {!mfaToken && tab === "login" && p("फेरि स्वागत छ", "Welcome back")}
              {!mfaToken && tab === "register" && p("निःशुल्क खाता खोल्नुहोस्", "Create your free account")}
              {!mfaToken && tab === "forgot" && p("पासवर्ड रिसेट", "Reset your password")}
              {!mfaToken && tab === "reset" && p("नयाँ पासवर्ड राख्नुहोस्", "Set a new password")}
            </h1>
            <p className="mt-2 text-[13px] text-[var(--ks-muted)]">
              {mfaToken && p("Authenticator एपको ६ अंकको कोड वा रिकभरी कोड लेख्नुहोस्।", "Enter the 6-digit code from your authenticator app, or a recovery code.")}
              {!mfaToken && tab === "login" && p("इमेलबाट लगइन गर्नुहोस्।", "Login with your email.")}
              {!mfaToken && tab === "register" && p("९० सेकेन्ड — कार्ड चाहिँदैन, दिनको १ निःशुल्क कागजात।", "90 seconds · no card · 1 free document every day.")}
              {!mfaToken && tab === "forgot" && p("दर्ता गरेको इमेल लेख्नुहोस्।", "Enter the email you registered with.")}
              {!mfaToken && tab === "reset" && p("इमेलमा पठाइएको रिसेट कोड र नयाँ पासवर्ड राख्नुहोस्।", "Paste the reset code from your email and choose a new password.")}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              {mfaToken && (
                <>
                  <Field label={p("प्रमाणीकरण कोड वा रिकभरी कोड", "Authenticator code or recovery code")} required>
                    <input
                      className={cn(inputCls, "font-mono tracking-[0.18em]")}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456"
                      inputMode="text"
                      autoComplete="one-time-code"
                      autoFocus
                      required
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => { setMfaToken(null); setMfaCode(""); setPw(""); }}
                    className="text-[11.5px] font-semibold text-[var(--brand-fg)] hover:underline"
                  >
                    {p("← लगइनमा फर्कनुहोस्", "← Back to login")}
                  </button>
                </>
              )}

              {!mfaToken && tab === "register" && (
                <Field label={p("पूरा नाम", "Full name")} required>
                  <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={p("विशाल गुरुङ", "Bishal Gurung")} required />
                </Field>
              )}

              {!mfaToken && tab === "register" && (
                <Field label={p("खाताको प्रकार", "Account type")}>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--field)] p-1.5 sm:grid-cols-3">
                    {ACCOUNT_TYPE_OPTIONS.map((opt) => (
                      <button type="button" key={opt.slug} onClick={() => setAccountType(opt.slug)}
                        title={p(opt.descNe, opt.descEn)}
                        className={cn("rounded-lg px-2 py-2 text-[11.5px] font-semibold leading-tight transition-all duration-300",
                          accountType === opt.slug
                            ? "bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-fg)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--brand)_45%,transparent)]"
                            : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                        {p(opt.ne, opt.en)}
                      </button>
                    ))}
                  </div>
                </Field>
              )}

              {!mfaToken && tab !== "reset" && (
                <Field label={p("इमेल", "Email")} required>
                  <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com.np" required />
                </Field>
              )}

              {!mfaToken && tab === "reset" && (
                <>
                  <Field label={p("रिसेट कोड", "Reset code")} required>
                    <input className={cn(inputCls, "font-mono text-[12.5px]")} value={resetToken} onChange={(e) => setResetToken(e.target.value)} placeholder="paste-the-code-from-your-email" required />
                  </Field>
                  <Field label={p("नयाँ पासवर्ड", "New password")} required
                    hint={strength > 0
                      ? `${strengthLabel} · ${p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर`, `minimum ${MIN_PASSWORD_LENGTH} characters`)}`
                      : p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर — लामो वाक्यांश पनि राम्रो हुन्छ।`, `At least ${MIN_PASSWORD_LENGTH} characters — a long passphrase works well.`)}>
                    <div className="relative">
                      <input type={showPw ? "text" : "password"} className={cn(inputCls, "pr-11")} value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="••••••••" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" />
                      <button type="button" onClick={() => setShowPw((s) => !s)} aria-label="toggle password"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ks-muted)] hover:text-[var(--ink)]">
                        <Icon n={showPw ? "lock" : "search"} className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-300"
                          style={{ background: i < strength ? ["var(--crimson)", "var(--warn)", "var(--brand)", "var(--success)"][Math.min(3, strength - 1)] : "color-mix(in srgb, var(--ks-muted) 22%, transparent)" }} />
                      ))}
                    </div>
                    {newPw.length > 0 && !newPasswordCheck.valid && (
                      <p className="mt-1.5 text-[11px] font-medium text-[var(--crimson-fg)]">{p(newPasswordCheck.errorsNe[0], newPasswordCheck.errors[0])}</p>
                    )}
                  </Field>
                </>
              )}

              {!mfaToken && tab !== "forgot" && tab !== "reset" && (
                <Field label={p("पासवर्ड", "Password")} required
                  hint={tab === "register"
                    ? strength > 0
                      ? `${strengthLabel} · ${p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर`, `minimum ${MIN_PASSWORD_LENGTH} characters`)}`
                      : p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर — लामो वाक्यांश पनि राम्रो हुन्छ।`, `At least ${MIN_PASSWORD_LENGTH} characters — a long passphrase works well.`)
                    : undefined}>
                  <div className="relative">
                    <input type={showPw ? "text" : "password"} className={cn(inputCls, "pr-11")} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" required
                      minLength={tab === "register" ? MIN_PASSWORD_LENGTH : undefined}
                      autoComplete={tab === "register" ? "new-password" : "current-password"} />
                    <button type="button" onClick={() => setShowPw((s) => !s)} aria-label="toggle password"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ks-muted)] hover:text-[var(--ink)]">
                      <Icon n={showPw ? "lock" : "search"} className="h-4 w-4" />
                    </button>
                  </div>
                  {tab === "register" && (
                    <>
                      <div className="mt-2 flex gap-1">
                        {[0, 1, 2, 3].map((i) => (
                          <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-300"
                            style={{ background: i < strength ? ["var(--crimson)", "var(--warn)", "var(--brand)", "var(--success)"][Math.min(3, strength - 1)] : "color-mix(in srgb, var(--ks-muted) 22%, transparent)" }} />
                        ))}
                      </div>
                      {pw.length > 0 && !newPasswordCheck.valid && (
                        <p className="mt-1.5 text-[11px] font-medium text-[var(--crimson-fg)]">{p(newPasswordCheck.errorsNe[0], newPasswordCheck.errors[0])}</p>
                      )}
                    </>
                  )}
                  {tab === "login" && (
                    <div className="mt-1.5 text-right">
                      <button type="button" onClick={() => { setTab("forgot"); setNotice(""); clearAuthNotice(); }}
                        className="text-[11.5px] font-semibold text-[var(--brand-fg)] hover:underline">
                        {p("पासवर्ड बिर्सनुभयो?", "Forgot password?")}
                      </button>
                    </div>
                  )}
                </Field>
              )}

              {!mfaToken && tab !== "forgot" && tab !== "reset" && (
                <div className="flex items-start gap-2.5">
                  <button type="button" onClick={() => setAgree((a) => !a)} aria-pressed={agree}
                    className={cn("mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[6px] border transition-all",
                      agree ? "border-[var(--brand)] bg-[var(--brand)]" : "border-[var(--line-strong)]")} style={{ height: 18, width: 18 }}>
                    {agree && <Icon n="check" className="h-3 w-3 text-white" sw={3.4} />}
                  </button>
                  <p className="text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                    {p("म सर्तहरू र गोपनीयता नीति स्वीकार गर्छु, र मेरो कागजात नेपालमै भण्डारण हुनेछ भन्ने बुझेको छु।",
                      "I accept the Terms and Privacy Policy and understand my documents are stored in Nepal.")}
                  </p>
                </div>
              )}

              <Btn type="submit" size="lg" className="w-full" variant="primary" iconRight="arrow"
                disabled={busy || (mfaToken !== null && mfaCode.trim().length < 6) || (!mfaToken && tab === "register" && !agree) || (!mfaToken && tab === "login" && !pw)}>
                {busy ? <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{p("जाँचिँदै…", "Verifying…")}</span>
                  : mfaToken ? p("प्रमाणित गर्नुहोस्", "Verify code")
                  : tab === "login" ? p("लगइन गर्नुहोस्", "Login")
                  : tab === "register" ? p("खाता खोल्नुहोस्", "Create account")
                  : tab === "forgot" ? p("लिंक पठाउनुहोस्", "Send reset link")
                  : p("पासवर्ड परिवर्तन गर्नुहोस्", "Reset password")}
              </Btn>

              {!mfaToken && tab !== "reset" && (
                <>
                  <div className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-[var(--line)]" />
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("वा", "or")}</span>
                    <span className="h-px flex-1 bg-[var(--line)]" />
                  </div>

                  <button type="button" onClick={() => {
                      const next = route.query.get("next");
                      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
                      // Full-page navigation to backend OAuth start (sets state cookie/session-less flow)
                      window.location.href = oauthStartUrl("google", safeNext);
                    }}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel-solid)] py-3 font-display text-[13px] font-bold text-[var(--ink)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" /></svg>
                    {p("गुगलबाट जारी राख्नुहोस्", "Continue with Google")}
                  </button>
                </>
              )}


            </form>

            {!mfaToken && tab !== "reset" && (
              <p className="mt-6 text-center text-[11.5px] text-[var(--ks-muted)]">
                {tab === "login" ? p("खाता छैन?", "No account?") : p("पहिले नै खाता छ?", "Already registered?")}{" "}
                <button onClick={() => { setTab(tab === "login" ? "register" : "login"); setNotice(""); clearAuthNotice(); }} className="font-semibold text-[var(--brand-fg)] hover:underline">
                  {tab === "login" ? p("निःशुल्क दर्ता", "Register free") : p("लगइन", "Login")}
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}
