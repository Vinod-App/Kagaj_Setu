"use client";
/* ══════════════════════════════════════════════════════════════
   MOBILE APP INTERFACE — 390×844 frames, light + dark, full flow:
   onboarding → OTP → home → services → detail → wizard → preview
   → companies → tracker → billing → profile
   ══════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { SERVICES, COMPANIES, CATEGORIES, PROCESS_STAGES, PAYMENTS, bi } from "@/arena/lib/data";
import { Badge, Icon, Meter, Reveal, Ring } from "@/arena/components/ui";
import { Navbar, Footer, Page } from "@/arena/components/chrome";

const W = 390;
const H = 844;

/* ── phone chrome ───────────────────────────────────────────── */
function Phone({ title, caption, children, theme, active = 0, scale = 1 }: {
  title: string; caption?: string; children: React.ReactNode; theme: "light" | "dark";
  active?: number | null; scale?: number;
}) {
  const { p } = useApp();
  const tabs = [["", "home"], ["services", "grid"], ["wizard", "sparkles"], ["docs", "file-stack"], ["profile", "users"]] as const;
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: W * scale, height: (H + 92) * scale }}>
        <div style={{ width: W, transform: `scale(${scale})`, transformOrigin: "top center" }} className="relative">
          {/* label */}
          <div className="mb-3 flex h-16 flex-col justify-center">
            <p className="font-display text-[13px] font-extrabold tracking-tight text-[var(--ink)]">{title}</p>
            {caption && <p className="mt-0.5 text-[11px] leading-snug text-[var(--ks-muted)]">{caption}</p>}
          </div>
          {/* bezel */}
          <div className="relative rounded-[46px] border border-[color-mix(in_srgb,var(--ink)_18%,transparent)] bg-[#0a0e1c] p-[10px] shadow-[0_50px_90px_-40px_rgba(4,8,24,.9)]">
            <div data-theme={theme} className="relative overflow-hidden rounded-[36px]" style={{ width: W - 20, height: H }}>
              {/* status bar */}
              <div className="relative z-30 flex h-11 items-center justify-between px-6 pt-2 text-[12px] font-semibold" style={{ color: "var(--ink)" }}>
                <span className="font-mono">9:41</span>
                <span className="absolute left-1/2 top-2 h-6 w-24 -translate-x-1/2 rounded-full bg-[#0a0e1c]" />
                <span className="flex items-center gap-1.5">
                  <svg viewBox="0 0 18 12" className="h-2.5 w-4 fill-current"><rect x="0" y="7" width="3" height="5" rx="1" /><rect x="4.5" y="5" width="3" height="7" rx="1" /><rect x="9" y="2.5" width="3" height="9.5" rx="1" /><rect x="13.5" y="0" width="3" height="12" rx="1" /></svg>
                  <svg viewBox="0 0 16 12" className="h-2.5 w-3.5 fill-current"><path d="M8 10.5a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM3.6 7.4a6.2 6.2 0 0 1 8.8 0l1.3-1.3a8 8 0 0 0-11.4 0l1.3 1.3zM.6 4.4a10.4 10.4 0 0 1 14.8 0l1.3-1.3a12.2 12.2 0 0 0-17.4 0L.6 4.4z" /></svg>
                  <span className="flex h-3 w-6 items-center rounded-[3px] border border-current p-[1.5px]"><span className="h-full w-3/4 rounded-[1px] bg-current" /></span>
                </span>
              </div>
              {/* screen content */}
              <div className="relative z-10 flex h-[calc(100%-2.75rem)] flex-col" style={{ background: "var(--bg)", color: "var(--ink)" }}>
                <div className="pointer-events-none absolute inset-0 z-0">
                  <span className="absolute -left-16 -top-10 h-52 w-52 rounded-full blur-[60px] opacity-45" style={{ background: "radial-gradient(circle, rgba(47,91,255,.55), transparent 70%)" }} />
                  <span className="absolute -right-14 top-40 h-44 w-44 rounded-full blur-[60px] opacity-35" style={{ background: "radial-gradient(circle, rgba(124,58,237,.5), transparent 70%)" }} />
                </div>
                <div className="relative z-10 flex-1 overflow-hidden">{children}</div>
                {active !== null && (
                  <div className="relative z-20 flex items-end justify-around border-t px-3 pb-4 pt-2" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--panel-solid) 94%, transparent)", backdropFilter: "blur(16px)" }}>
                    {tabs.map(([id, ic], i) => {
                      const fab = i === 2;
                      const on = active === i;
                      return (
                        <span key={id || "h"} className="flex flex-col items-center gap-1">
                          <span className={cn("flex items-center justify-center rounded-full transition-transform", fab && "-mt-6")}
                            style={fab
                              ? { height: 52, width: 52, background: "linear-gradient(110deg,var(--brand),var(--brand-2))", color: "#fff", boxShadow: "0 14px 30px -12px var(--shadow-a)" }
                              : { height: 28, width: 28, color: on ? "var(--brand)" : "var(--ks-muted)" }}>
                            <Icon n={ic} className={fab ? "h-6 w-6" : "h-[19px] w-[19px]"} />
                          </span>
                          {!fab && <span className="text-[9px] font-semibold" style={{ color: on ? "var(--brand)" : "var(--ks-muted)" }}>
                            {id === "" ? p("गृह", "Home") : id === "services" ? p("सेवा", "Services") : id === "docs" ? p("कागजात", "Docs") : p("प्रोफाइल", "Profile")}
                          </span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const Row = ({ ic, t, s, right, tone }: { ic: string; t: string; s?: string; right?: React.ReactNode; tone?: string }) => (
  <div className="flex items-center gap-3 rounded-2xl border px-3.5 py-3" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: tone ? `color-mix(in srgb, ${tone} 16%, transparent)` : "color-mix(in srgb, var(--brand) 14%, transparent)", color: tone ?? "var(--brand)" }}>
      <Icon n={ic} className="h-4 w-4" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[12.5px] font-semibold" style={{ color: "var(--ink)" }}>{t}</span>
      {s && <span className="block truncate text-[10.5px]" style={{ color: "var(--ks-muted)" }}>{s}</span>}
    </span>
    {right}
  </div>
);

const Chip = ({ children, on }: { children: React.ReactNode; on?: boolean }) => (
  <span className="shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
    style={on ? { background: "linear-gradient(110deg,var(--brand),var(--brand-2))", color: "#fff", borderColor: "transparent" } : { borderColor: "var(--line)", background: "var(--panel)", color: "var(--ks-muted)" }}>
    {children}
  </span>
);

/* ── the eleven screens ─────────────────────────────────────── */
function Onboarding() {
  const { p } = useApp();
  return (
    <Phone title={p("१ · अनबोर्डिङ", "1 · Onboarding")} caption={p("३ स्लाइड · स्वाइप गर्न सकिने", "3 slides · swipeable")} theme="dark" active={null}>
      <div className="flex h-full flex-col px-6 pt-6">
        <div className="flex justify-between text-[11px] font-semibold" style={{ color: "var(--ks-muted)" }}>
          <span>1 / 3</span><span>{p("छोड्नुहोस्", "Skip")}</span>
        </div>
        <div className="relative mt-8 flex h-56 items-center justify-center">
          <div className="absolute h-44 w-44 rounded-full blur-2xl opacity-50" style={{ background: "radial-gradient(circle, var(--brand), transparent 70%)" }} />
          <svg viewBox="0 0 220 200" className="relative h-full">
            <path d="M20 150 C 70 70, 150 70, 200 150" fill="none" stroke="url(#g1)" strokeWidth="3" strokeLinecap="round" />
            <defs><linearGradient id="g1"><stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor="#c4b5fd" /></linearGradient></defs>
            {[45, 90, 135, 175].map((x, i) => <line key={i} x1={x} y1={112 - (i % 2) * 12} x2={x} y2={150} stroke="#93c5fd" strokeWidth="1.6" opacity=".6" />)}
            <g className="anim-float"><rect x="12" y="120" width="48" height="62" rx="6" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.5)" /><path d="M20 136h32M20 146h32M20 156h20" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><circle cx="52" cy="168" r="5" fill="#DC143C" /></g>
            <g className="anim-float" style={{ animationDelay: "-3s" }}><rect x="160" y="120" width="48" height="62" rx="6" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.45)" /><path d="M168 136h32M168 146h32M168 156h22" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><path d="M176 168l6 6 12-13" stroke="#34d399" strokeWidth="2.6" fill="none" strokeLinecap="round" /></g>
            <g className="anim-float" style={{ animationDelay: "-1.5s" }}><rect x="86" y="20" width="48" height="60" rx="6" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.6)" /><path d="M94 36h32M94 46h32M94 56h20" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><text x="110" y="72" textAnchor="middle" fontSize="8" fill="#fff" fontFamily="Noto Sans Devanagari">प्रमाणित</text></g>
          </svg>
        </div>
        <h2 className="mt-8 text-center font-display text-[21px] font-extrabold leading-tight">{p("सरकारी कागजात, मिनेटमै", "Government papers in minutes")}</h2>
        <p className="mt-3 text-center text-[12.5px] leading-relaxed" style={{ color: "var(--ks-muted)" }}>
          {p("कम्पनी दर्ता, प्रतिलिपि, निवेदन र अदालती कागजात — नेपाली ढाँचामा तयार गरी PDF मा निर्यात गर्नुहोस्।",
            "Company registration, certified copies, applications and court documents — drafted in Nepali format and exported as PDF.")}
        </p>
        <div className="mt-auto flex items-center justify-center gap-1.5 pb-6">
          {[0, 1, 2].map((i) => <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === 0 ? 22 : 6, background: i === 0 ? "var(--brand)" : "color-mix(in srgb, var(--ks-muted) 35%, transparent)" }} />)}
        </div>
        <div className="pb-6">
          <div className="flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-display text-[13px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}>
            {p("अर्को", "Next")}<Icon n="arrow" className="h-4 w-4" />
          </div>
        </div>
      </div>
    </Phone>
  );
}

function OtpScreen() {
  const { p } = useApp();
  return (
    <Phone title={p("२ · लगइन / ओटीपी", "2 · Login / OTP")} caption={p("फोन नम्बर + ६ अंकको ओटीपी", "Phone number + 6-digit OTP")} theme="dark" active={null}>
      <div className="flex h-full flex-col px-6 pt-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "var(--panel)", border: "1px solid var(--line)" }}>
          <Icon n="chevron" className="h-4 w-4 rotate-90" />
        </div>
        <h2 className="mt-6 font-display text-[22px] font-extrabold leading-tight">{p("ओटीपी पुष्टि गर्नुहोस्", "Verify the OTP")}</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: "var(--ks-muted)" }}>{p("+977 9806611223 मा पठाइएको ६ अंकको कोड लेख्नुहोस्।", "Enter the 6-digit code sent to +977 9806611223.")}</p>
        <div className="mt-6 flex justify-between gap-2">
          {["4", "1", "2", "", "", ""].map((d, i) => (
            <span key={i} className="flex h-13 w-12 items-center justify-center rounded-xl border font-mono text-[18px] font-bold"
              style={{ height: 52, borderColor: d ? "var(--brand)" : "var(--line)", background: d ? "color-mix(in srgb, var(--brand) 12%, transparent)" : "var(--panel)", color: "var(--ink)" }}>
              {d || <span className="h-4 w-px anim-blink" style={{ background: "var(--brand)" }} />}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between text-[11.5px]" style={{ color: "var(--ks-muted)" }}>
          <span className="font-bold" style={{ color: "var(--brand-fg)" }}>{p("कोड पुनः पठाउनुहोस्", "Resend code")}</span>
          <span className="flex items-center gap-1"><Icon n="timer" className="h-3.5 w-3.5" />00:42</span>
        </div>
        <div className="mt-6 rounded-2xl border p-3.5" style={{ borderColor: "color-mix(in srgb, var(--brand) 30%, var(--line))", background: "color-mix(in srgb, var(--brand) 9%, transparent)" }}>
          <p className="flex items-center gap-2 text-[11.5px] font-bold" style={{ color: "var(--brand-fg)" }}>
            <Icon n="shield-check" className="h-4 w-4" />{p("बायोमेट्रिक लगइन सक्रिय गर्नुहोस्?", "Enable biometric login?")}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("औंलाको छाप वा फेस आइडीबाट छिटो लगइन।", "Faster login with fingerprint or Face ID.")}</p>
        </div>
        <div className="mt-auto space-y-3 pb-6">
          <div className="flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-display text-[13px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}>
            {p("पुष्टि गर्नुहोस्", "Verify & continue")}
          </div>
          <div className="flex items-center justify-center gap-2 text-[11px]" style={{ color: "var(--ks-muted)" }}>
            <span className="h-px w-10" style={{ background: "var(--line)" }} />{p("वा", "or")}<span className="h-px w-10" style={{ background: "var(--line)" }} />
          </div>
          <div className="flex items-center justify-center gap-2 rounded-full border py-3 font-display text-[12.5px] font-bold" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
            <Icon n="user-check" className="h-4 w-4" />{p("गुगलबाट जारी", "Continue with Google")}
          </div>
        </div>
      </div>
    </Phone>
  );
}

function HomeScreen({ theme }: { theme: "light" | "dark" }) {
  const { p } = useApp();
  return (
    <Phone title={p("३ · गृह", "3 · Home")} caption={p("अभिवादन, कोटा रिङ, द्रुत सेवा", "Greeting, quota ring, quick services")} theme={theme}>
      <div className="flex h-full flex-col gap-4 px-5 pb-4 pt-2">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("नमस्ते, विशाल जी 🙏", "Namaste, Bishal 🙏")}</p>
            <p className="mt-0.5 truncate font-display text-[17px] font-extrabold">{p("आज के बनाउने?", "What shall we draft?")}</p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full grad-fill font-display text-[12px] font-extrabold text-white">BG</span>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border px-3.5 py-3" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
          <Icon n="search" className="h-4 w-4" />
          <span className="text-[12px]" style={{ color: "var(--ks-muted)" }}>{p("कम्पनी दर्ता, ठेगाना परिवर्तन…", "Company registration, address change…")}</span>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border p-4" style={{ borderColor: "color-mix(in srgb, var(--brand) 28%, var(--line))", background: "color-mix(in srgb, var(--brand) 8%, var(--panel))" }}>
          <Ring pct={78} size={72} stroke={7} label="312" sub={p("बाँकी", "left")} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-[13px] font-extrabold">{p("फर्म योजना", "Firm plan")}</p>
            <p className="mt-0.5 text-[10.5px]" style={{ color: "var(--ks-muted)" }}>{p("मंसिर मसान्तमा रिसेट", "Resets at Mangsir end")}</p>
            <div className="mt-2"><Meter pct={78} /></div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="font-display text-[12.5px] font-extrabold">{p("द्रुत सेवा", "Quick services")}</p>
            <span className="text-[10.5px] font-bold" style={{ color: "var(--brand-fg)" }}>{p("सबै", "See all")}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[["building", p("कम्पनी", "Company")], ["receipt", p("कर", "Tax")], ["scale", p("अदालत", "Court")], ["home", p("वडा", "Ward")],
            ["copy", p("प्रतिलिपि", "Copy")], ["scroll", p("MOA", "MOA")], ["notebook", p("निर्णय", "Minute")], ["handshake", p("सम्झौता", "Contract")]].map(([ic, l], i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 rounded-xl border py-2.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "color-mix(in srgb, var(--brand) 13%, transparent)", color: "var(--brand-fg)" }}>
                  <Icon n={ic} className="h-4 w-4" />
                </span>
                <span className="text-[9px] font-semibold" style={{ color: "var(--ks-muted)" }}>{l}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="font-display text-[12.5px] font-extrabold">{p("म्याद नजिक", "Deadlines")}</p>
            <span className="rounded-full px-2 py-0.5 text-[9.5px] font-bold" style={{ background: "color-mix(in srgb, var(--crimson) 14%, transparent)", color: "var(--crimson-fg)" }}>{p("३ बाँकी", "3 pending")}</span>
          </div>
          <div className="space-y-2">
            <Row ic="receipt" t={p("भ्याट रिटर्न", "VAT return")} s={p("७ दिन · Nyaya Legal", "7 days · Nyaya Legal")} tone="var(--crimson-fg)"
              right={<span className="rounded-full px-2 py-1 text-[9.5px] font-bold" style={{ background: "color-mix(in srgb, var(--crimson) 14%, transparent)", color: "var(--crimson-fg)" }}>{p("म्याद", "Due")}</span>} />
            <Row ic="calendar-check" t={p("वार्षिक साधारण सभा", "AGM")} s={p("२४ दिन · Himalayan Trek", "24 days · Himalayan Trek")} tone="var(--warn-fg)"
              right={<Icon n="chevron" className="h-4 w-4 -rotate-90" />} />
          </div>
        </div>
      </div>
    </Phone>
  );
}

function ServicesScreen({ theme }: { theme: "light" | "dark" }) {
  const { p, lang } = useApp();
  return (
    <Phone title={p("४ · सेवा सूची", "4 · Services list")} caption={p("वर्ग चिप + फिल्टर", "Category chips + filters")} theme={theme} active={1}>
      <div className="flex h-full flex-col px-5 pb-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[17px] font-extrabold">{p("सेवाहरू", "Services")}</h2>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border" style={{ borderColor: "var(--line)", background: "var(--panel)" }}><Icon n="search" className="h-4 w-4" /></span>
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.slice(0, 5).map((c, i) => <Chip key={c.id} on={i === 0}>{lang === "ne" ? c.label.ne : c.label.en}</Chip>)}
        </div>
        <div className="mt-3 flex-1 space-y-2.5 overflow-hidden">
          {SERVICES.slice(0, 6).map((s) => (
            <div key={s.slug} className="flex items-start gap-3 rounded-2xl border p-3.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl grad-fill text-white"><Icon n={s.icon} className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-bold" style={{ color: "var(--ink)" }}>{lang === "ne" ? s.title.ne : s.title.en}</p>
                <p className="mt-0.5 truncate text-[10.5px]" style={{ color: "var(--ks-muted)" }}>{s.office} · {s.mins} {p("मिनेट", "min")}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide"
                    style={{ background: s.free ? "color-mix(in srgb, var(--success) 16%, transparent)" : "color-mix(in srgb, var(--warn) 16%, transparent)", color: s.free ? "var(--success)" : "var(--warn)" }}>
                    {s.free ? p("निःशुल्क", "Free") : `रु ${s.price}`}
                  </span>
                </div>
              </div>
              <Icon n="chevron" className="mt-2 h-4 w-4 shrink-0 -rotate-90" />
            </div>
          ))}
        </div>
      </div>
    </Phone>
  );
}

function ServiceDetailScreen({ theme }: { theme: "light" | "dark" }) {
  const { p, lang } = useApp();
  const s = SERVICES[5];
  return (
    <Phone title={p("५ · सेवा विवरण", "5 · Service detail")} caption={p("आवश्यक कागजात + प्रक्रिया", "Requirements + process")} theme={theme} active={1}>
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3 px-5 pt-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border" style={{ borderColor: "var(--line)", background: "var(--panel)" }}><Icon n="chevron" className="h-4 w-4 rotate-90" /></span>
          <span className="flex-1 truncate font-display text-[13px] font-bold">{lang === "ne" ? s.title.ne : s.title.en}</span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border" style={{ borderColor: "var(--line)", background: "var(--panel)" }}><Icon n="copy" className="h-4 w-4" /></span>
        </div>
        <div className="mt-3 flex-1 space-y-4 px-5 pb-3">
          <div className="rounded-2xl border p-4" style={{ borderColor: "color-mix(in srgb, var(--brand) 30%, var(--line))", background: "color-mix(in srgb, var(--brand) 9%, var(--panel))" }}>
            <p className="font-display text-[15px] font-extrabold leading-snug">{lang === "ne" ? s.title.ne : s.title.en}</p>
            <p className="mt-1 text-[11px]" style={{ color: "var(--ks-muted)" }}>{s.office} · {s.mins} {p("मिनेट", "min")} · रु {s.price}</p>
            <p className="mt-2.5 text-[11.5px] leading-relaxed" style={{ color: "var(--ink)" }}>{lang === "ne" ? s.desc.ne : s.desc.en}</p>
          </div>
          <div>
            <p className="mb-2 font-display text-[12px] font-extrabold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("आवश्यक कागजात", "Required")}</p>
            <div className="space-y-2">
              {s.requirements.slice(0, 4).map((r, i) => (
                <div key={r.en} className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px]" style={{ background: i < 2 ? "var(--success)" : "transparent", border: i < 2 ? "none" : "1px solid var(--line-strong)" }}>
                    {i < 2 && <Icon n="check" className="h-2.5 w-2.5 text-white" sw={3.4} />}
                  </span>
                  <span className="text-[11.5px] leading-snug">{lang === "ne" ? r.ne : r.en}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 font-display text-[12px] font-extrabold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("प्रक्रिया", "Process")}</p>
            <div className="space-y-2.5">
              {s.steps.slice(0, 4).map((st, i) => (
                <div key={st.en} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold" style={{ background: "color-mix(in srgb, var(--brand) 14%, transparent)", color: "var(--brand-fg)" }}>{i + 1}</span>
                  <p className="flex-1 text-[11.5px] leading-snug">{lang === "ne" ? st.ne : st.en}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="px-5 pb-3">
          <div className="flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-display text-[13px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}>
            {p("कागजात बनाउनुहोस्", "Generate document")}<Icon n="arrow" className="h-4 w-4" />
          </div>
        </div>
      </div>
    </Phone>
  );
}

function WizardScreen({ theme }: { theme: "light" | "dark" }) {
  const { p } = useApp();
  return (
    <Phone title={p("६ · कागजात विजार्ड", "6 · Document wizard")} caption={p("स्टेपर + तलको सिट", "Stepper + bottom sheet")} theme={theme} active={2}>
      <div className="flex h-full flex-col">
        <div className="px-5 pt-2">
          <div className="flex items-center justify-between">
            <p className="font-display text-[13px] font-extrabold">{p("शेयर हस्तान्तरण", "Share Transfer")}</p>
            <span className="rounded-full px-2 py-0.5 text-[9.5px] font-bold" style={{ background: "color-mix(in srgb, var(--brand) 14%, transparent)", color: "var(--brand-fg)" }}>{p("चरण ३/५", "Step 3 / 5")}</span>
          </div>
          <div className="mt-3 flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= 2 ? "var(--brand)" : "color-mix(in srgb, var(--ks-muted) 22%, transparent)" }} />
            ))}
          </div>
        </div>
        <div className="mt-4 flex-1 space-y-3 px-5">
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("शेयर संख्या", "Number of shares")}</p>
            <div className="rounded-xl border px-3.5 py-3 font-mono text-[13px]" style={{ borderColor: "color-mix(in srgb, var(--brand) 45%, var(--line))", background: "var(--panel)" }}>400</div>
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("प्रति शेयर मूल्य", "Price per share")}</p>
            <div className="rounded-xl border px-3.5 py-3 font-mono text-[13px]" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>रु 1,000</div>
          </div>
          <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("मिति (वि.सं.)", "Date (BS)")}</p>
            <div className="mt-2 flex items-center gap-2">
              {["२०८२", "मंसिर", "१८"].map((v, i) => (
                <span key={i} className="flex-1 rounded-lg border py-2 text-center text-[12px] font-semibold" style={{ borderColor: "var(--line)", background: "var(--panel-solid)" }}>{v}</span>
              ))}
            </div>
            <p className="mt-2 text-[10.5px]" style={{ color: "var(--brand-fg)" }}>≈ 02 Dec 2025 AD</p>
          </div>
          <div className="rounded-xl border p-3" style={{ borderColor: "color-mix(in srgb, var(--brand) 28%, var(--line))", background: "color-mix(in srgb, var(--brand) 7%, transparent)" }}>
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold" style={{ color: "var(--brand-fg)" }}>
              <Icon n="type" className="h-3.5 w-3.5" />{p("ट्रान्सलिटरेशन सुझाव", "Transliteration")}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["शेयर", "हस्तान्तरण", "पुँजी"].map((w) => (
                <span key={w} className="rounded-lg border px-2 py-1 text-[11px]" style={{ borderColor: "var(--line)", background: "var(--panel-solid)" }}>{w}</span>
              ))}
            </div>
          </div>
        </div>
        {/* bottom sheet */}
        <div className="relative rounded-t-3xl border-t p-5" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--panel-solid) 96%, transparent)" }}>
          <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full" style={{ background: "var(--line-strong)" }} />
          <p className="mt-2 font-display text-[12.5px] font-extrabold">{p("अटोफिल सुझाव", "Smart autofill")}</p>
          <p className="mt-1 text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("भल्टबाट हिमालयन ट्रेकको विवरण भर्नुहोस्", "Fill from Himalayan Trek Supplies vault")}</p>
          <div className="mt-3 flex gap-2">
            <span className="flex flex-1 items-center justify-center rounded-full border py-3 font-display text-[12px] font-bold" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>{p("पछाडि", "Back")}</span>
            <span className="flex flex-[1.4] items-center justify-center gap-1.5 rounded-full py-3 font-display text-[12px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}>{p("अर्को", "Next")}<Icon n="arrow" className="h-3.5 w-3.5" /></span>
          </div>
        </div>
      </div>
    </Phone>
  );
}

function PreviewScreen({ theme }: { theme: "light" | "dark" }) {
  const { p } = useApp();
  return (
    <Phone title={p("७ · प्रीभ्यू र निर्यात", "7 · Preview & export")} caption={p("सेयर / निर्यात / प्रिन्ट", "Share · export · print")} theme={theme} active={3}>
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3 px-5 pt-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border" style={{ borderColor: "var(--line)", background: "var(--panel)" }}><Icon n="chevron" className="h-4 w-4 rotate-90" /></span>
          <p className="flex-1 font-display text-[13px] font-extrabold">{p("पूर्वावलोकन", "Preview")}</p>
          <span className="rounded-full px-2 py-1 text-[9.5px] font-bold" style={{ background: "color-mix(in srgb, var(--success) 16%, transparent)", color: "var(--success-fg)" }}>{p("तयार", "Ready")}</span>
        </div>
        <div className="mt-3 flex-1 overflow-hidden px-5">
          <div className="a4 relative mx-auto rounded-md px-5 py-6" style={{ width: "100%", minHeight: 420 }}>
            <div className="flex items-center justify-between border-b border-dashed pb-2" style={{ borderColor: "rgba(20,23,31,.3)" }}>
              <p className="ne-head text-[9px] font-extrabold">श्री ५ सरकार · कार्यालय रजिस्ट्रार</p>
              <p className="font-mono text-[7.5px]">२०८२/०९/१८</p>
            </div>
            <p className="ne-head mt-4 text-center text-[12px] font-extrabold">शेयर हस्तान्तरण सम्झौता</p>
            <p className="mt-3 text-[8px] leading-relaxed">विषय: शेयर हस्तान्तरण सम्बन्धमा।</p>
            <p className="mt-1 text-[8px] leading-relaxed">महोदय, उपरोक्त सम्बन्धमा हिमालयन ट्रेक सप्लाइज प्रा.लि. को ४०० शेयर रु १,००० दरले हस्तान्तरण गर्न यो निवेदन पेश गरिएको छ।</p>
            <div className="mt-3 space-y-1.5">
              {[100, 94, 98, 86, 92, 60].map((w, i) => <div key={i} className="h-1.5 rounded-full" style={{ width: `${w}%`, background: "rgba(20,23,31,.14)" }} />)}
            </div>
            <div className="mt-5 flex justify-between text-[7.5px]">
              <div><p className="font-semibold">संलग्न: नागरिकता, निर्णय</p><p className="mt-1" style={{ color: "rgba(20,23,31,.6)" }}>जम्मा रकम: रु ४,००,०००</p></div>
              <div className="text-center"><div className="h-6 w-20 border-b border-dashed" style={{ borderColor: "rgba(20,23,31,.5)" }} /><p className="mt-1">Bishal Gurung</p></div>
            </div>
            <div className="absolute bottom-4 left-5 -rotate-12 rounded-full border-2 px-2 py-0.5 text-[6.5px] font-extrabold uppercase tracking-widest" style={{ borderColor: "rgba(220,20,60,.5)", color: "rgba(220,20,60,.8)" }}>eKagajSetu · Ready</div>
          </div>
        </div>
        <div className="mt-3 space-y-2.5 px-5 pb-4">
          <div className="grid grid-cols-4 gap-2">
            {[["file-text", "PDF"], ["pen", "DOCX"], ["copy", p("प्रिन्ट", "Print")], ["handshake", p("सेयर", "Share")]].map(([ic, l], i) => (
              <span key={i} className="flex flex-col items-center gap-1 rounded-xl border py-2.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
                <Icon n={ic} className="h-4 w-4" /><span className="text-[9px] font-bold">{l}</span>
              </span>
            ))}
          </div>
          <div className="flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-display text-[13px] font-bold text-white" style={{ background: "var(--crimson)" }}>
            {p("पेश मार्गनिर्देशन हेर्नुहोस्", "Open submission guide")}<Icon n="arrow" className="h-4 w-4" />
          </div>
        </div>
      </div>
    </Phone>
  );
}

function CompaniesScreen({ theme }: { theme: "light" | "dark" }) {
  const { p, lang } = useApp();
  return (
    <Phone title={p("८ · मेरा कम्पनी", "8 · My Companies")} caption={p("स्वास्थ्य रिङ र विवरण", "Health rings & details")} theme={theme} active={3}>
      <div className="flex h-full flex-col px-5 pb-4 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[17px] font-extrabold">{p("मेरा कम्पनी", "My Companies")}</h2>
          <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}><Icon n="sparkles" className="h-4 w-4" /></span>
        </div>
        <div className="mt-4 flex-1 space-y-3">
          {COMPANIES.map((c) => (
            <div key={c.reg} className="rounded-2xl border p-4" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
              <div className="flex items-start gap-3">
                <Ring pct={c.health} size={52} stroke={5} color={c.health > 80 ? "var(--success)" : c.health > 60 ? "var(--warn)" : "var(--crimson)"} label={`${c.health}%`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-bold">{c.name}</p>
                  <p className="truncate font-mono text-[9.5px]" style={{ color: "var(--ks-muted)" }}>{c.reg}</p>
                  <p className="mt-0.5 truncate text-[10px]" style={{ color: "var(--ks-muted)" }}>{lang === "ne" ? c.city.ne : c.city.en}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-2.5 text-center" style={{ borderColor: "var(--line)" }}>
                {[[p("सञ्चालक", "Dir."), c.dirs], [p("शेयरधनी", "Share"), c.shares], [p("कागजात", "Docs"), c.docs]].map(([l, v], i) => (
                  <div key={i}>
                    <p className="font-display text-[13px] font-extrabold">{v}</p>
                    <p className="text-[8.5px] uppercase tracking-wide" style={{ color: "var(--ks-muted)" }}>{l as string}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Phone>
  );
}

function TrackerScreen({ theme }: { theme: "light" | "dark" }) {
  const { p, lang } = useApp();
  return (
    <Phone title={p("९ · प्रक्रिया ट्र्याकर", "9 · Process tracker")} caption={p("चरण अनुसार प्रगति", "Stage-by-stage progress")} theme={theme} active={0}>
      <div className="flex h-full flex-col px-5 pb-4 pt-2">
        <h2 className="font-display text-[17px] font-extrabold">{p("प्रक्रिया ट्र्याकर", "Process Tracker")}</h2>
        <p className="mt-1 text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("Himalayan Trek Supplies Pvt. Ltd.", "Himalayan Trek Supplies Pvt. Ltd.")}</p>
        <div className="mt-4 flex-1">
          <div className="relative pl-6">
            <span className="absolute left-[9px] top-3 bottom-3 w-px" style={{ background: "var(--line)" }} />
            {PROCESS_STAGES.map((st, i) => {
              const done = i < 4;
              return (
                <div key={st.en} className="relative mb-4">
                  <span className="absolute -left-6 top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full"
                    style={{ background: done ? "var(--success)" : i === 4 ? "var(--brand)" : "var(--panel)", border: done || i === 4 ? "none" : "1px solid var(--line-strong)" }}>
                    {done && <Icon n="check" className="h-3 w-3 text-white" sw={3.4} />}
                  </span>
                  <div className="rounded-2xl border p-3.5" style={{ borderColor: i === 4 ? "color-mix(in srgb, var(--brand) 40%, var(--line))" : "var(--line)", background: i === 4 ? "color-mix(in srgb, var(--brand) 8%, var(--panel))" : "var(--panel)" }}>
                    <div className="flex items-center justify-between">
                      <p className="text-[12.5px] font-bold">{lang === "ne" ? st.ne : st.en}</p>
                      <span className="text-[9.5px] font-bold" style={{ color: done ? "var(--success)" : i === 4 ? "var(--brand)" : "var(--ks-muted)" }}>
                        {done ? p("पूरा", "Done") : i === 4 ? p("चलिरहेको", "Active") : p("बाँकी", "Pending")}
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px]" style={{ color: "var(--ks-muted)" }}>
                      {i === 0 && p("२०७८/०७/०१ मा दर्ता", "Registered 2078/07/01")}
                      {i === 1 && p("प्यान ६०१२३४५६७ जारी", "PAN 601234567 issued")}
                      {i === 2 && p("नबिल बैंक, पोखरा शाखा", "Nabil Bank, Pokhara branch")}
                      {i === 3 && p("वडा नं. ४ बाट व्यावसायिक दर्ता", "Ward 4 business registration")}
                      {i === 4 && p("अर्को अद्यावधिक २४ दिनमा", "Next update in 24 days")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 rounded-2xl border p-4" style={{ borderColor: "color-mix(in srgb, var(--warn) 38%, var(--line))", background: "color-mix(in srgb, var(--warn) 9%, transparent)" }}>
            <p className="flex items-center gap-2 text-[12px] font-bold" style={{ color: "var(--warn-fg)" }}><Icon n="warn" className="h-4 w-4" />{p("एजीएम सूचना पेश गर्न बाँकी", "AGM notice still to file")}</p>
            <p className="mt-1 text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("२०८२ पौष १५ भित्र — २४ दिन बाँकी।", "By Poush 15, 2082 — 24 days left.")}</p>
          </div>
        </div>
      </div>
    </Phone>
  );
}

function BillingScreen({ theme }: { theme: "light" | "dark" }) {
  const { p } = useApp();
  return (
    <Phone title={p("१० · बिलिङ / भुक्तानी", "10 · Billing / Pay")} caption={p("कोटा, योजना र गेटवे", "Quota, plan and gateways")} theme={theme} active={4}>
      <div className="flex h-full flex-col px-5 pb-4 pt-2">
        <h2 className="font-display text-[17px] font-extrabold">{p("बिलिङ", "Billing")}</h2>
        <div className="mt-4 rounded-2xl border p-4" style={{ borderColor: "color-mix(in srgb, var(--brand) 30%, var(--line))", background: "color-mix(in srgb, var(--brand) 9%, var(--panel))" }}>
          <div className="flex items-center gap-3">
            <Ring pct={78} size={62} stroke={6} label="78%" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[13.5px] font-extrabold">{p("फर्म योजना", "Firm plan")}</p>
              <p className="text-[10.5px]" style={{ color: "var(--ks-muted)" }}>{p("३१२ / ४०० कागजात बाँकी", "312 of 400 docs left")}</p>
            </div>
          </div>
          <p className="mt-3 text-[11px]" style={{ color: "var(--ks-muted)" }}>{p("अर्को बिल २०८२ पौष १५ · रु ३,४९९", "Next bill Poush 15 · Rs 3,499")}</p>
        </div>

        <p className="mt-4 mb-2 font-display text-[12px] font-extrabold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("भुक्तानी माध्यम", "Payment method")}</p>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENTS.slice(0, 4).map((pm, i) => (
            <div key={pm.name} className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5" style={{ borderColor: i === 0 ? "var(--brand)" : "var(--line)", background: i === 0 ? "color-mix(in srgb, var(--brand) 10%, transparent)" : "var(--panel)" }}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-[9px] font-extrabold text-white" style={{ background: pm.color }}>{pm.name.slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold">{pm.name}</span>
              {i === 0 && <Icon n="check" className="h-3.5 w-3.5" />}
            </div>
          ))}
        </div>

        <p className="mt-4 mb-2 font-display text-[12px] font-extrabold uppercase tracking-wider" style={{ color: "var(--ks-muted)" }}>{p("पछिल्ला भुक्तानी", "Recent payments")}</p>
        <div className="flex-1 space-y-2">
          {[["INV-1184", p("फर्म · मासिक", "Firm · monthly"), "रु 3,499", "paid"], ["INV-1102", p("फर्म · मासिक", "Firm · monthly"), "रु 3,499", "paid"], ["INV-0988", p("प्रति कागजात", "Per document"), "रु 3,500", "refunded"]].map(([id, d, a, st], i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
              <span className="font-mono text-[9.5px]" style={{ color: "var(--ks-muted)" }}>{id}</span>
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold">{d}</span>
              <span className="font-display text-[11.5px] font-bold">{a}</span>
              <span className="rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase"
                style={{ background: st === "paid" ? "color-mix(in srgb, var(--success) 16%, transparent)" : "color-mix(in srgb, var(--warn) 16%, transparent)", color: st === "paid" ? "var(--success)" : "var(--warn)" }}>{st}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-display text-[13px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--crimson),#9f1239)" }}>
          {p("अपग्रेड गर्नुहोस्", "Upgrade plan")}<Icon n="arrow" className="h-4 w-4" />
        </div>
      </div>
    </Phone>
  );
}

function ProfileScreen({ theme }: { theme: "light" | "dark" }) {
  const { p } = useApp();
  return (
    <Phone title={p("११ · प्रोफाइल / सेटिङ", "11 · Profile / Settings")} caption={p("भाषा, थिम र सुरक्षा", "Language, theme & security")} theme={theme} active={4}>
      <div className="flex h-full flex-col px-5 pb-4 pt-2">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl grad-fill font-display text-[16px] font-extrabold text-white">BG</span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[15px] font-extrabold">Bishal Gurung</p>
            <p className="text-[11px]" style={{ color: "var(--ks-muted)" }}>+977 9806611223 · bishal@himalayantrek.np</p>
            <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ background: "color-mix(in srgb, var(--brand) 14%, transparent)", color: "var(--brand-fg)" }}>{p("फर्म योजना · प्रमाणित", "Firm plan · Verified")}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {[[p("कागजात", "Docs"), "428"], [p("कम्पनी", "Companies"), "4"], [p("टेम्प्लेट", "Templates"), "9"]].map(([l, v], i) => (
            <div key={i} className="rounded-xl border py-3 text-center" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
              <p className="font-display text-[15px] font-extrabold">{v}</p>
              <p className="text-[9px] uppercase tracking-wide" style={{ color: "var(--ks-muted)" }}>{l as string}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2.5">
          <Row ic="type" t={p("भाषा", "Language")} s={p("नेपाली / English", "नेपाली / English")} right={<span className="rounded-full px-2.5 py-1 text-[10px] font-bold text-white" style={{ background: "linear-gradient(110deg,var(--brand),var(--brand-2))" }}>EN | ने</span>} />
          <Row ic="sun" t={p("थिम", "Theme")} s={p("स्वचालित (प्रणाली अनुसार)", "Automatic (follows system)")} right={<Icon n="chevron" className="h-4 w-4 -rotate-90" />} />
          <Row ic="lock" t={p("सुरक्षा", "Security")} s={p("बायोमेट्रिक + दुई चरण सक्रिय", "Biometric + 2FA enabled")} tone="var(--success-fg)" right={<Badge tone="ok">ON</Badge>} />
          <Row ic="notebook" t={p("मेरो हस्ताक्षर", "My signature")} s={p("२ हस्ताक्षर सुरक्षित", "2 signatures saved")} right={<Icon n="chevron" className="h-4 w-4 -rotate-90" />} />
          <Row ic="file-stack" t={p("डाटा निर्यात", "Export my data")} s={p("JSON / PDF — ९० दिनको अभिलेख", "JSON / PDF · 90-day archive")} right={<Icon n="chevron" className="h-4 w-4 -rotate-90" />} />
          <Row ic="handshake" t={p("सहायता", "Support")} s="support@ekagajsetu.com · +977-9863194761" tone="var(--brand-fg)" right={<Icon n="chevron" className="h-4 w-4 -rotate-90" />} />
        </div>

        <div className="mt-auto rounded-2xl border p-3.5" style={{ borderColor: "color-mix(in srgb, var(--crimson) 30%, var(--line))", background: "color-mix(in srgb, var(--crimson) 7%, transparent)" }}>
          <p className="text-center text-[12px] font-bold" style={{ color: "var(--crimson-fg)" }}>{p("लगआउट गर्नुहोस्", "Log out")}</p>
        </div>
      </div>
    </Phone>
  );
}

/* ── page ───────────────────────────────────────────────────── */
export default function Mobile() {
  const { p, theme } = useApp();
  const [preview, setPreview] = useState<"light" | "dark">(theme);
  const [filter, setFilter] = useState<"all" | "onboard" | "core" | "manage">("all");

  const groups = {
    onboard: [<Onboarding key="1" />, <OtpScreen key="2" />],
    core: [<HomeScreen key="3" theme={preview} />, <ServicesScreen key="4" theme={preview} />, <ServiceDetailScreen key="5" theme={preview} />, <WizardScreen key="6" theme={preview} />, <PreviewScreen key="7" theme={preview} />],
    manage: [<CompaniesScreen key="8" theme={preview} />, <TrackerScreen key="9" theme={preview} />, <BillingScreen key="10" theme={preview} />, <ProfileScreen key="11" theme={preview} />],
  };
  const shown = filter === "all" ? [...groups.onboard, ...groups.core, ...groups.manage] : groups[filter as keyof typeof groups];

  return (
    <Page>
      <Navbar />
      <main className="relative z-10 pt-28 sm:pt-32">
        <div className="mx-auto w-[min(1440px,calc(100%-2rem))]">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <Reveal>
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--ks-muted)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] anim-pulse-ring" />{p("मोबाइल एप प्रोटोटाइप", "Mobile app prototype")}
                </div>
              </Reveal>
              <Reveal d={60}>
                <h1 className="font-display text-[clamp(1.9rem,4.6vw,3rem)] font-extrabold leading-[1.06] tracking-tight text-[var(--ink)]">
                  {p("३९० × ८४४ मा", "The whole flow at")} <span className="grad-text">{p("पूरा प्रवाह", "390 × 844")}</span>
                </h1>
              </Reveal>
              <Reveal d={120}>
                <p className="mt-4 text-[14px] leading-relaxed text-[var(--ks-muted)]">
                  {p("अनबोर्डिङदेखि भुक्तानीसम्मका ११ स्क्रिन — तलको बटनबाट उज्यालो/अँध्यारो मोड फरक पारेर हेर्नुहोस्। तल्लो नेभिगेसनमा गृह, सेवा, सिर्जना (FAB), कागजात र प्रोफाइल।",
                    "Eleven screens from onboarding to payment — flip the preview between light and dark below. Bottom navigation covers Home, Services, Create (FAB), Documents and Profile.")}
                </p>
              </Reveal>
            </div>

            <Reveal d={160}>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("पूर्वावलोकन थिम", "Preview theme")}</span>
                  <div className="flex rounded-full border border-[var(--line)] bg-[var(--panel)] p-1">
                    {(["light", "dark"] as const).map((m) => (
                      <button key={m} onClick={() => setPreview(m)}
                        className={cn("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-[12px] font-bold transition-all duration-300",
                          preview === m ? "grad-fill text-white shadow-[0_10px_24px_-12px_var(--shadow-a)]" : "text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                        <Icon n={m === "light" ? "sun" : "moon"} className="h-3.5 w-3.5" />{m === "light" ? p("उज्यालो", "Light") : p("अँध्यारो", "Dark")}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[["all", p("सबै ११", "All 11")], ["onboard", p("अनबोर्डिङ", "Onboarding")], ["core", p("मुख्य प्रवाह", "Core flow")], ["manage", p("व्यवस्थापन", "Manage")]].map(([id, l]) => (
                    <button key={id} onClick={() => setFilter(id as typeof filter)}
                      className={cn("rounded-full border px-3.5 py-1.5 font-display text-[12px] font-bold transition-all duration-300",
                        filter === id ? "border-transparent text-white grad-fill" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          {/* spec band */}
          <Reveal d={100}>
            <div className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
              {[
                [bi("390 × 844", "390 × 844"), bi("आधार फ्रेम", "Base frame")],
                [bi("8px grid", "8px grid"), bi("स्पेसिङ प्रणाली", "Spacing system")],
                [bi("तल्लो सिट", "Bottom sheets"), bi("मोबाइल मोडल", "Mobile modals")],
                [bi("४४px", "44px"), bi("न्यूनतम टच टार्गेट", "Minimum touch target")],
              ].map(([a, b], i) => (
                <div key={i} className="bg-[color-mix(in_srgb,var(--panel-solid)_80%,transparent)] px-5 py-4 backdrop-blur">
                  <p className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p(a.ne, a.en)}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">{p(b.ne, b.en)}</p>
                </div>
              ))}
            </div>
          </Reveal>

          {/* phone gallery — horizontal snap scroll on small screens, grid above 640px */}
          <div className="mt-10 -mx-4 overflow-x-auto thin-scroll px-4 pb-16 sm:mx-0 sm:overflow-visible sm:px-0">
            <div className="flex snap-x snap-mandatory gap-6 sm:grid sm:grid-cols-2 sm:justify-center sm:gap-x-6 sm:gap-y-10 xl:grid-cols-3">
              {shown.map((el, i) => (
                <Reveal key={i} d={(i % 3) * 90} className="flex-none snap-center sm:flex-initial">{el}</Reveal>
              ))}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </Page>
  );
}
