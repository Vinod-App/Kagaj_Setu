"use client";
/* ══════════════════════════════════════════════════════════════
   USER DASHBOARD — shell (collapsible sidebar · topbar · mobile
   bottom tab bar) + Overview + lightweight sub-pages.
   Heavy features live in Wizard.tsx / Companies.tsx / Billing.tsx
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { MONTHLY as FALLBACK_MONTHLY, PROCESS_STAGES, SERVICES, bi } from "@/arena/lib/data";
import { todayBs, formatBsFull, toNepaliDigits, type BsDate } from "@/lib/engine/nepali";
import {
  AreaChart, Badge, BarChart, Btn, Card, CountUp, Donut, Field, Icon, LangToggle, Meter, Modal,
  Reveal, Ring, Spark, Stepper, Table, ThemeToggle, inputCls, useMediaQuery,
} from "@/arena/components/ui";
import { Logo, Page } from "@/arena/components/chrome";
import Wizard from "@/arena/screens/Wizard";
import Companies from "@/arena/screens/Companies";
import Billing from "@/arena/screens/Billing";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useAuthStore } from "@/lib/api/auth-store";
import {
  MIN_PASSWORD_LENGTH,
  passwordStrength,
  validatePasswordClient,
} from "@/lib/password-policy";
import Editor from "@/arena/screens/Editor";
import { listSavedMergerDocs, deleteSavedMergerDoc, type SavedMergerDoc } from "@/arena/screens/CompanyMerger";
import {
  listSavedPublicCompanyDocs,
  deleteSavedPublicCompanyDoc,
  getPublicCompanyConfig,
  type SavedPublicCompanyDoc,
} from "@/arena/screens/PublicCompanyMoaAoa";
import {
  listSavedFdiDocs,
  deleteSavedFdiDoc,
  getFdiConfig,
  type SavedFdiDoc,
} from "@/arena/screens/FdiProjectProposalNepal";
import {
  listSavedEmploymentDocs,
  deleteSavedEmploymentDoc,
  type SavedEmploymentDoc,
} from "@/arena/screens/EmploymentContract";
import {
  BESPOKE_SERVICE_META,
  BESPOKE_SERVICE_SLUGS,
  isBespokeServiceSlug,
  type BespokeServiceSlug,
} from "@/arena/lib/bespoke-services";
import { useMyDocuments, useDocument, useDocumentFiles, useDeleteDocument, downloadDocFile, type DocumentRecord } from "@/lib/api/doc-hooks";
import {
  useMyProcesses, useProcess, useProcessTemplates, useCreateProcess, useUpdateProcess,
  useCancelProcess, useAddMilestone, useUpdateMilestone, useAddProcessNote,
  useUploadProcessAttachment, downloadProcessFile, useAddProcessReminder,
  useComplianceTasks, useUpdateComplianceTask, useReminders, useDismissReminder,
  useMyCompaniesWithStats,
  type ProcessSummary, type ProcessDetail as ProcessDetailT, type ComplianceTask, type Reminder,
} from "@/lib/api/phase5-hooks";
import {
  useUserDashboard, useMyNotifications, useMarkAllNotificationsRead, notifAgo,
  type UserDashboard, type InboxNotification,
} from "@/lib/api/phase8-hooks";
import { useBillingTransactions, useBillingInvoices, type BillingTxn, type BillingInvoice } from "@/lib/api/phase6-hooks";
import type { ManualTxnFields } from "@/lib/api/qr-hooks";

/* Nepali weekday names for the welcome banner (Bikram Sambat date). */
const BS_WEEKDAYS: [string, string][] = [
  ["आइतबार", "Sunday"], ["सोमबार", "Monday"], ["मङ्गलबार", "Tuesday"], ["बुधबार", "Wednesday"],
  ["बिहीबार", "Thursday"], ["शुक्रबार", "Friday"], ["शनिबार", "Saturday"],
];

/* Category palette (kept identical to the approved design). */
const CATEGORY_COLORS = ["var(--brand)", "var(--brand-2)", "var(--brand-3)", "#f59e0b", "var(--crimson)", "var(--ks-muted)"];

/* ── Sidebar config ─────────────────────────────────────────── */
/* NOTE — the prototype "Templates" and "Team / Sub-users" pages were
   removed (fake shells, nothing depended on them). The Process Tracker
   is real but hidden from the sidebar: its page stays reachable from
   My Companies / the overview progress widget, and its backend feeds
   the per-company process progress used there. */
const NAV = [
  {
    group: ["Workspace", "कार्यक्षेत्र"], items: [
      { id: "", icon: "gauge", l: ["Dashboard", "ड्यासबोर्ड"] },
      { id: "wizard", icon: "sparkles", l: ["Generate Document", "कागजात बनाउनुहोस्"], accent: true },
      { id: "documents", icon: "file-stack", l: ["My Documents", "मेरा कागजात"], count: 42 },
      { id: "companies", icon: "building", l: ["My Companies", "मेरा कम्पनी"], count: 4 },
      { id: "notifications", icon: "info", l: ["Notifications", "सूचना"], count: 3 },
    ],
  },
  {
    group: ["Account", "खाता"], items: [
      { id: "billing", icon: "wallet", l: ["Billing & Plans", "बिलिङ र योजना"] },
      { id: "payments", icon: "receipt", l: ["Payments History", "भुक्तानी इतिहास"] },
      { id: "support", icon: "handshake", l: ["Support", "सहायता"] },
      { id: "settings", icon: "pen", l: ["Settings", "सेटिङ"] },
    ],
  },
];

/* ── Auth-derived identity helpers ──────────────────────────── */
const ACCOUNT_TYPE_LABEL: Record<string, [string, string]> = {
  individual: ["व्यक्तिगत", "Individual"],
  company: ["कम्पनी", "Company"],
  lawyer: ["अधिवक्ता", "Lawyer"],
  consultant: ["परामर्शदाता", "Consultant"],
  accountant: ["लेखापाल", "Accountant"],
  professional_service: ["पेशेवर", "Professional"],
};

function initialsOf(name: string | null | undefined): string {
  if (!name) return "KS";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KS";
  return parts.slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
}

/* ── Sidebar ────────────────────────────────────────────────── */
function Sidebar({ active, go, open, setOpen, collapsed, toggle }: {
  active: string; go: (id: string) => void; open: boolean; setOpen: (v: boolean) => void;
  collapsed: boolean; toggle: () => void;
}) {
  const { p, lang, navigate, toast, setLoggedIn } = useApp();
  /* real sidebar counts (companies) */
  const companiesCount = useQuery({
    queryKey: ["my-companies-count"],
    queryFn: async () => (await api.get<unknown[]>("/companies", { per_page: 1 })).meta?.total ?? null,
    retry: 1,
  });
  /* Phase 8 — real plan quota for the plan card */
  const dashQ = useUserDashboard();
  const inboxQ = useMyNotifications(1);
  const docsTotal = dashQ.data?.documents_total ?? null;
  const unreadCount = inboxQ.data?.unread ?? null;
  const quota = dashQ.data?.quota;
  const planName = quota?.plan_name ? (lang === "ne" ? quota.plan_name.ne : quota.plan_name.en) : p("निःशुल्क योजना", "Free plan");
  const quotaRight = quota
    ? quota.unlimited
      ? p("असीमित", "unlimited")
      : `${quota.used}/${quota.limit}`
    : "—";
  const quotaSub = quota?.window === "daily"
    ? p("आजको सीमा", "today's limit")
    : quota?.window === "monthly" ? p("मासिक सीमा", "monthly limit") : p("असीमित", "unlimited");
  const realCount = (id: string, fallback: number | undefined, real: number | null): number | undefined =>
    real === null ? fallback : id === "companies" ? real : fallback;
  const cpCount = companiesCount.data ?? null;

  return (
    <>
      {/* mobile backdrop */}
      <div className={cn("fixed inset-0 z-[78] cursor-pointer bg-black/50 backdrop-blur-sm transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => setOpen(false)} />

      <aside className={cn(
        "fixed inset-y-0 left-0 z-[79] flex flex-col gap-3 overflow-y-auto thin-scroll border-r border-[var(--line)] p-3 transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)]",
        "bg-[color-mix(in_srgb,var(--panel-solid)_88%,transparent)] backdrop-blur-2xl",
        collapsed ? "w-[76px]" : "w-[264px]",
        open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      )}>
        <div className={cn("flex items-center gap-2 py-2", collapsed && "justify-center")}>
          <Logo size={34} withWord={!collapsed} />
          <button onClick={() => setOpen(false)} className="ml-auto rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] lg:hidden" aria-label="Close menu">
            <Icon n="close" className="h-3.5 w-3.5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5">
          {NAV.map((g) => (
            <div key={g.group[0]}>
              <p className={cn("mb-2 px-2 text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[color-mix(in_srgb,var(--ks-muted)_80%,transparent)] transition-opacity", collapsed && "opacity-0")}>
                {lang === "ne" ? g.group[1] : g.group[0]}
              </p>
              <ul className="space-y-1">
                {g.items.map((it) => {
                  const on = active === it.id;
                  return (
                    <li key={it.id}>
                      <button onClick={() => { go(it.id); setOpen(false); }} title={collapsed ? (lang === "ne" ? it.l[1] : it.l[0]) : undefined}
                        className={cn("group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-300",
                          on ? "grad-fill text-white shadow-[0_14px_30px_-16px_var(--shadow-a)]"
                            : "text-[var(--ink-soft)] hover:bg-[var(--panel)] hover:text-[var(--ink)]",
                          collapsed && "justify-center px-0")}>
                        {on && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full grad-fill" />}
                        <Icon n={it.icon} className={cn("h-[17px] w-[17px] shrink-0 transition-transform duration-300 group-hover:scale-110", "accent" in it && !on && "text-[var(--brand-fg)]")} />
                        <span className={cn("flex-1 truncate font-display text-[12.8px] font-semibold", collapsed && "hidden")}>{lang === "ne" ? it.l[1] : it.l[0]}</span>
                        {it.count !== undefined && !collapsed && (
                          <span className={cn("rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold", on ? "bg-white/25" : "bg-[color-mix(in_srgb,var(--ks-muted)_18%,transparent)] text-[var(--ks-muted)]")}>
                            {it.id === "companies" ? realCount("companies", it.count, cpCount)
                              : it.id === "documents" ? (docsTotal ?? it.count)
                                : it.id === "notifications" ? (unreadCount ?? it.count)
                                  : it.count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* plan card */}
        {!collapsed && (
          <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_9%,var(--panel))] p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg grad-fill text-white"><Icon n="sparkles" className="h-4 w-4" /></span>
              <div className="min-w-0">
                <p className="truncate font-display text-[12.5px] font-extrabold text-[var(--ink)]">{planName}</p>
                <p className="text-[10.5px] text-[var(--ks-muted)]">{quotaSub}</p>
              </div>
            </div>
            <Meter className="mt-3" pct={quota?.percent ?? 0} label={p("कोटा प्रयोग", "Quota used")} right={quotaRight} />
            {quota?.exhausted && (
              <p className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[10.5px] font-semibold leading-relaxed text-[var(--warn-fg)]">
                {quota.window === "daily" && quota.plan_slug !== "daily"
                  ? p("आजको निःशुल्क कागजात सकियो — नेपाली मध्यरातपछि नयाँ खुल्छ, वा सदस्यता लिनुहोस्।", "Today's free document is used — a new one unlocks after midnight (NPT), or subscribe for more.")
                  : p("यो अवधिको कोटा सकियो — रिन्यु गरेर वा अपग्रेड गरेर निरन्तर बनाउनुहोस्।", "This period's quota is used up — renew or upgrade to keep generating.")}
              </p>
            )}
            <Btn size="sm" variant="primary" className="mt-3 w-full" onClick={() => go("billing")}>{p("अपग्रेड", "Upgrade")}</Btn>
          </div>
        )}

        <div className={cn("flex items-center gap-2", collapsed && "justify-center")}>
          <button onClick={toggle} className={cn("flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11.5px] font-semibold text-[var(--ks-muted)] transition-colors hover:text-[var(--ink)]", collapsed && "px-0")} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <Icon n="chevron" className={cn("h-3.5 w-3.5 transition-transform duration-400", collapsed ? "-rotate-90" : "rotate-90")} />
            {!collapsed && p("छोटो बनाउनुहोस्", "Collapse")}
          </button>
          {!collapsed && (
            <button onClick={() => { toast(p("लगआउट गरियो", "Signed out"), "info"); void useAuthStore.getState().logout().then(() => { setLoggedIn(false); navigate("/"); }); }}
              className="ml-auto rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11.5px] font-semibold text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_40%,var(--line))] hover:text-[var(--crimson-fg)]">
              {p("लगआउट", "Logout")}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

/* ── Topbar ─────────────────────────────────────────────────── */
function Topbar({ onMenu, go }: { onMenu: () => void; go: (id: string) => void }) {
  const { p, lang, navigate, toast, setLoggedIn } = useApp();
  const user = useAuthStore((s) => s.user);
  const initials = initialsOf(user?.full_name);
  const accountLabel = user ? p(...(ACCOUNT_TYPE_LABEL[user.account_type] ?? ["फर्म योजना", "Firm plan"])) : p("फर्म योजना", "Firm plan");
  const [q, setQ] = useState("");
  const [openNotif, setOpenNotif] = useState(false);
  const [openProfile, setOpenProfile] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  /* Phase 8 — real in-app notifications from the backend inbox */
  const inboxQ = useMyNotifications(5);
  const markAllRead = useMarkAllNotificationsRead();
  const inbox = inboxQ.data;
  const notifs = (inbox?.items ?? []).slice(0, 5);
  const unread = inbox?.unread ?? 0;

  useEffect(() => {
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpenNotif(false); setOpenProfile(false); } };
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, []);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return SERVICES.filter((x) => x.title.en.toLowerCase().includes(s) || x.title.ne.includes(q.trim())).slice(0, 5);
  }, [q]);

  return (
    <div ref={ref} className="sticky top-0 z-[60] flex items-center gap-2 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] px-3 py-3 backdrop-blur-xl sm:px-5">
      <button onClick={onMenu} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-2 text-[var(--ink)] lg:hidden" aria-label="Open menu">
        <Icon n="menu" className="h-4 w-4" />
      </button>

      <div className="relative min-w-0 flex-1 sm:max-w-md">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 transition-colors focus-within:border-[color-mix(in_srgb,var(--brand)_50%,var(--line))]">
          <Icon n="search" className="h-4 w-4 shrink-0 text-[var(--ks-muted)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={p("कागजात, कम्पनी वा सेवा खोज्नुहोस्…", "Search documents, companies or services…")}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--ink)] outline-none" />
          <kbd className="hidden rounded border border-[var(--line)] px-1 font-mono text-[9px] text-[var(--ks-muted)] sm:block">⌘K</kbd>
        </div>
        {results.length > 0 && (
          <div className="glass absolute inset-x-0 top-[calc(100%+8px)] z-50 rounded-xl p-1.5 anim-sheet">
            {results.map((s) => (
              <button key={s.slug} onClick={() => { setQ(""); navigate(`/service/${s.slug}`); }}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]">
                <Icon n={s.icon} className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--ink)]">{lang === "ne" ? s.title.ne : s.title.en}</span>
                <span className="text-[10.5px] text-[var(--ks-muted)]">{s.mins}m</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <Btn size="sm" variant="primary" icon="sparkles" className="hidden sm:inline-flex" onClick={() => go("wizard")}>{p("नयाँ कागजात", "New doc")}</Btn>

      <div className="relative">
        <button onClick={() => { setOpenNotif((o) => !o); setOpenProfile(false); }} aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--ink-soft)] transition-colors hover:text-[var(--brand-fg)]">
          <Icon n="info" className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--crimson)] px-1 font-mono text-[9px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>
          )}
        </button>
        {openNotif && (
          <div className="glass absolute right-0 top-[calc(100%+8px)] z-50 w-[min(88vw,340px)] rounded-2xl p-2 anim-sheet">
            <p className="px-2.5 py-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("सूचना", "Notifications")}</p>
            <ul className="space-y-1">
              {notifs.map((n) => (
                <li key={n.id}>
                  <button onClick={() => { setOpenNotif(false); go("notifications"); }}
                    className="flex w-full gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-[var(--panel)]">
                    <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-[var(--ks-muted)]" : n.type.includes("payment") || n.type.includes("failed") ? "bg-[var(--crimson)]" : "bg-[var(--success)]")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[12.5px] text-[var(--ink)]", !n.read_at && "font-semibold")}>{lang === "ne" ? n.title.ne : n.title.en}</span>
                      <span className="block truncate text-[11px] text-[var(--ks-muted)]">{(lang === "ne" ? n.body.ne : n.body.en).slice(0, 60)} · {notifAgo(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
              {notifs.length === 0 && (
                <li className="px-3 py-5 text-center text-[12px] text-[var(--ks-muted)]">
                  {inboxQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै सूचना छैन।", "No notifications yet.")}
                </li>
              )}
            </ul>
            <button onClick={() => { setOpenNotif(false); go("notifications"); }} className="mt-1 w-full rounded-xl bg-[var(--panel)] py-2 text-[11.5px] font-bold text-[var(--brand-fg)]">{p("सबै हेर्नुहोस्", "View all")}</button>
          </div>
        )}
      </div>

      <ThemeToggle compact /><div className="hidden sm:block"><LangToggle /></div>

      <div className="relative">
        <button onClick={() => { setOpenProfile((o) => !o); setOpenNotif(false); }} className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-1 pr-2 transition-colors hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg grad-fill font-display text-[11px] font-extrabold text-white">{initials}</span>
          <span className="hidden text-left md:block">
            <span className="block font-display text-[11.5px] font-bold leading-none text-[var(--ink)]">{user?.full_name ?? ""}</span>
            <span className="block text-[9.5px] leading-tight text-[var(--ks-muted)]">{accountLabel}</span>
          </span>
          <Icon n="chevron" className="h-3 w-3 text-[var(--ks-muted)]" />
        </button>
        {openProfile && (
          <div className="glass absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-2xl p-2 anim-sheet">
            {([
              ["pen", p("प्रोफाइल सेटिङ", "Profile settings"), "settings"],
              ["wallet", p("बिलिङ", "Billing"), "billing"],
            ] as [string, string, string][]).map(([ic, l, id]) => (
              <button key={l} onClick={() => { setOpenProfile(false); go(id); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]">
                <Icon n={ic} className="h-4 w-4 text-[var(--ks-muted)]" />{l}
              </button>
            ))}
            <div className="my-1 h-px bg-[var(--line)]" />
            <button onClick={() => { setOpenProfile(false); toast(p("लगआउट गरियो", "Signed out"), "info"); void useAuthStore.getState().logout().then(() => { setLoggedIn(false); navigate("/"); }); }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] font-semibold text-[var(--crimson-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_10%,transparent)]">
              <Icon n="close" className="h-4 w-4" />{p("लगआउट", "Log out")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Overview ───────────────────────────────────────────────── */
function Overview({ go }: { go: (id: string) => void }) {
  const { p, lang, toast, navigate } = useApp();
  const user = useAuthStore((s) => s.user);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const verifyEmail = useAuthStore((s) => s.verifyEmail);
  const [verifying, setVerifying] = useState(false);

  const tasksQ = useComplianceTasks();
  const updateTask = useUpdateComplianceTask();
  const companiesStatsQ = useMyCompaniesWithStats("active");
  const templatesQ = useProcessTemplates();
  const myDocs = useMyDocuments();

  /* Phase 8 — real dashboard aggregates (KPIs, BS-month chart,
     category split, plan quota) from GET /users/me/dashboard. */
  const dashQ = useUserDashboard();
  const dash: UserDashboard | null = dashQ.data ?? null;
  const monthly = dash?.monthly ?? FALLBACK_MONTHLY.map((m) => ({ bs_year: 0, bs_month: 0, count: m.v, label: m.m }));
  const monthlyValues = monthly.map((m) => m.count);
  const monthlyLabels = monthly.map((m) => (lang === "ne" ? m.label.ne : m.label.en));
  const catSplit = (dash?.category_split ?? []).map((c, i) => ({
    l: lang === "ne" ? c.label.ne : c.label.en,
    v: c.count,
    c: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
  }));
  const quota = dash?.quota;
  const quotaLeft = quota ? (quota.unlimited ? quota.used : Math.max(0, (quota.limit ?? 0) - quota.used)) : 0;
  const quotaPct = quota?.percent ?? 0;
  const quotaWindowLabel = quota?.window === "daily"
    ? p("आजको कोटा", "today's quota")
    : quota?.window === "monthly" ? p("यो महिनाको कोटा", "this month's quota") : p("असीमित", "unlimited");
  const docsDelta = monthlyValues.length >= 2 && monthlyValues[monthlyValues.length - 2] > 0
    ? Math.round(((monthlyValues[monthlyValues.length - 1] - monthlyValues[monthlyValues.length - 2]) / monthlyValues[monthlyValues.length - 2]) * 100)
    : null;

  /* KPI cards — real values; trend badge only when a real delta exists. */
  const kpis = [
    { k: bi("Documents generated", "कागजात उत्पादन"), v: dash?.documents_total ?? 0, d: docsDelta, icon: "file-stack", spark: monthlyValues, neg: false, of: undefined as number | undefined },
    { k: bi("Active companies", "सक्रिय कम्पनी"), v: dash?.companies_active ?? 0, d: null, icon: "building", spark: [], neg: false, of: undefined },
    { k: bi("Pending submissions", "पेश बाँकी"), v: dash?.pending_submissions ?? 0, d: null, icon: "inbox", spark: [], neg: true, of: undefined },
    { k: bi("Plan quota left", "कोटा बाँकी"), v: quotaLeft, d: quotaPct, icon: "gauge", spark: monthlyValues, neg: false, of: quota?.unlimited ? undefined : (quota?.limit ?? undefined) },
  ];

  const kpiValue = (i: number, fallback: number) =>
    i === 0 ? (dash?.documents_total ?? fallback)
      : i === 1 ? (dash?.companies_active ?? fallback)
        : i === 2 ? (dash?.pending_submissions ?? fallback)
          : fallback;

  /* real deadline figures for the welcome banner + deadlines card */
  const allTasks = tasksQ.data ?? [];
  const urgentTasks = allTasks
    .filter((t) => t.state === "overdue" || t.state === "due_soon")
    .sort((a, b) => a.days_left - b.days_left);
  const deadlineCount = urgentTasks.length;
  const nextTask = urgentTasks[0] ?? null;
  const deadlineTasks = [...allTasks]
    .filter((t) => t.state !== "done" && t.state !== "skipped")
    .sort((a, b) => a.days_left - b.days_left)
    .slice(0, 4);
  const companiesStats = companiesStatsQ.data ?? [];
  const templates = templatesQ.data ?? [];
  const recentDocs = (myDocs.data ?? []).slice(0, 5);

  const firstName = user?.full_name.trim().split(/\s+/)[0] ?? "User";
  const needsEmailVerify = Boolean(user?.email && !user.email_verified_at);
  const needsPassword = !needsEmailVerify && user?.must_change_password === 1;
  const needsPhoneVerify = !needsEmailVerify && !needsPassword && Boolean(user?.phone && !user.phone_verified_at);

  const onVerifyEmail = async () => {
    if (verifying) return;
    setVerifying(true);
    try {
      const res = await resendVerification();
      if (res.dev_verification_token) {
        /* dev environment returns the token inline — consume it immediately */
        await verifyEmail(res.dev_verification_token);
        toast(p("इमेल प्रमाणीकरण भयो", "Email verified"), "ok");
      } else {
        toast(p("प्रमाणीकरण इमेल पठाइयो", "Verification email sent"), "info");
      }
    } catch {
      toast(p("प्रमाणीकरण इमेल पठाउन सकिएन", "Could not send the verification email"), "warn");
    } finally {
      setVerifying(false);
    }
  };

  const statusTone = { generated: "brand", submitted: "ok", signed: "free", draft: "muted" } as const;
  const statusNe = { generated: "तयार", submitted: "पेश", signed: "हस्ताक्षरित", draft: "ड्राफ्ट", pending_payment: "भुक्तानी बाँकी", generating: "बनिरहेको", failed: "असफल", archived: "संग्रहित" } as Record<string, string>;

  return (
    <div className="space-y-5">
      {/* account verification / password banner */}
      {(needsEmailVerify || needsPassword || needsPhoneVerify) && (
        <Reveal>
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                needsPhoneVerify
                  ? "border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)]"
                  : "bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn-fg)]")}>
                <Icon n="shield-check" className="h-4 w-4" />
              </span>
              <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                {needsEmailVerify
                  ? p("खाता सुरक्षित गर्न इमेल प्रमाणीकरण गर्नुहोस्।", "Verify your email to secure your account.")
                  : needsPassword
                    ? p("नयाँ पासवर्ड राख्नुहोस्।", "Set a new password to continue.")
                    : p("प्रोफाइल सेटिङबाट मोबाइल प्रमाणीकरण गर्नुहोस्।", "Verify your mobile number from Profile settings.")}
              </p>
              {needsEmailVerify && (
                <Btn size="sm" variant="soft" disabled={verifying} onClick={() => void onVerifyEmail()}>
                  {verifying ? p("पठाउँदै…", "Sending…") : p("अहिले प्रमाणीकरण", "Verify now")}
                </Btn>
              )}
              {needsPassword && (
                <Btn size="sm" variant="soft" onClick={() => go("settings")}>{p("पासवर्ड परिवर्तन", "Change password")}</Btn>
              )}
            </div>
          </Card>
        </Reveal>
      )}

      {/* welcome */}
      <Reveal>
        <Card grad className="relative overflow-hidden p-6">
          <span className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl opacity-30 grad-fill" />
          <div className="relative flex flex-wrap items-center gap-6">
            <div className="min-w-[240px] flex-1">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[var(--ks-muted)]">
                {(() => {
                  const bs: BsDate = todayBs();
                  const wd = BS_WEEKDAYS[new Date().getDay()];
                  return p(`${wd[0]} · ${formatBsFull(bs)}`, `${wd[1]}, ${bs.year} BS`);
                })()}
              </p>
              <h1 className="mt-2 font-display text-[clamp(1.4rem,3.4vw,2rem)] font-extrabold leading-tight tracking-tight text-[var(--ink)]">
                {p(`नमस्ते ${firstName} जी,`, `Namaste ${firstName},`)}{" "}
                <span className="grad-text">
                  {deadlineCount > 0
                    ? p(`${deadlineCount} ${deadlineCount === 1 ? "म्याद" : "म्यादहरू"} नजिक छन्।`, `${deadlineCount} deadline${deadlineCount === 1 ? "" : "s"} approaching.`)
                    : p("सबै म्यादहरू ठीक छन्।", "All deadlines are on track.")}
                </span>
              </h1>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[var(--ks-muted)]">
                {nextTask
                  ? p(
                      `${nextTask.company_name ?? ""} — ${lang === "ne" && nextTask.title_ne ? nextTask.title_ne : nextTask.title} ${nextTask.days_left < 0 ? `${Math.abs(nextTask.days_left)} दिन ढिलो भइसकेको छ` : `${nextTask.days_left} दिनमा म्याद सकिन्छ`}. प्रक्रिया ट्र्याकरबाट अद्यावधिक गर्नुहोस्।`,
                      `${nextTask.company_name ?? "Your company"} — ${nextTask.title} is ${nextTask.days_left < 0 ? `${Math.abs(nextTask.days_left)} days overdue` : `due in ${nextTask.days_left} days`}. Update it from the process tracker.`
                    )
                  : p("सबै कम्पनीको अनुपालन र प्रक्रिया अद्यावधिक छन् — नयाँ कागजात वा प्रक्रिया सुरु गर्नुहोस्।", "All compliance and processes are up to date — generate a document or start a new process.")}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Btn size="sm" variant="primary" icon="sparkles" onClick={() => go("wizard")}>{p("नयाँ कागजात बनाउनुहोस्", "Generate a document")}</Btn>
                <Btn size="sm" variant="outline" icon="clipboard-check" onClick={() => go("tracker")}>{p("प्रक्रिया ट्र्याक", "Track processes")}</Btn>
                <Btn size="sm" variant="ghost" icon="receipt" onClick={() => navigate("/service/tax-return")}>{p("भ्याट रिटर्न तयार पार्नुहोस्", "Prepare VAT return")}</Btn>
              </div>
            </div>
            <div className="flex items-center gap-5">
              <Ring pct={quotaPct} size={96} color="var(--brand)" label={`${quotaPct}%`} sub={p("कोटा प्रयोग", "quota used")} />
              <div className="space-y-2">
                {[
                  [p("आगामी म्याद", "Upcoming"), String(allTasks.filter((t) => t.state === "upcoming").length), "var(--brand-3)"],
                  [p("ढिलो भएको", "Overdue"), String(allTasks.filter((t) => t.state === "overdue").length), "var(--crimson)"],
                  [p("म्याद नजिक", "Due soon"), String(allTasks.filter((t) => t.state === "due_soon").length), "var(--warn)"],
                ].map(([l, v, c]) => (
                  <div key={l as string} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: c as string }} />
                    <span className="text-[11.5px] text-[var(--ks-muted)]">{l as string}</span>
                    <span className="ml-auto font-display text-[14px] font-extrabold text-[var(--ink)]">{v as string}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </Reveal>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <Reveal key={k.k.en} d={i * 80}>
            <Card hover className="group relative h-full overflow-hidden p-5">
              <span className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full blur-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-30 grad-fill" />
              <div className="relative flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-400 group-hover:grad-fill group-hover:text-white">
                  <Icon n={k.icon} className="h-[18px] w-[18px]" />
                </span>
                {k.d !== null && k.d !== undefined && (
                  <Badge tone={k.neg ? (k.d < 0 ? "ok" : "risk") : k.d < 0 ? "risk" : "ok"}>
                    <span className="flex items-center gap-0.5">
                      <Icon n="trending-up" className={cn("h-3 w-3", k.d < 0 && "-scale-y-100")} />{Math.abs(k.d)}%
                    </span>
                  </Badge>
                )}
              </div>
              <p className="relative mt-4 font-display text-[clamp(1.6rem,3.4vw,2.1rem)] font-extrabold leading-none tracking-tight text-[var(--ink)]">
                <CountUp to={kpiValue(i, k.v)} />{k.of ? <span className="text-[0.45em] font-bold text-[var(--ks-muted)]">/{k.of}</span> : null}
              </p>
              <p className="relative mt-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)]">{lang === "ne" ? k.k.ne : k.k.en}</p>
              <div className="relative mt-3">
                {k.spark.length > 0 && <Spark data={k.spark} color={k.neg ? "var(--crimson)" : "var(--brand)"} w={220} h={38} />}
              </div>
            </Card>
          </Reveal>
        ))}
      </div>

      {/* charts */}
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Reveal>
          <Card className="h-full p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("समय अनुसार कागजात", "Documents over time")}</h2>
                <p className="text-[11.5px] text-[var(--ks-muted)]">{p("पछिल्लो १२ महिना (वि.सं.)", "Last 12 months (Bikram Sambat)")}</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--ks-muted)]">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--brand)]" />{p("उत्पादन", "Generated")}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--brand-3)]" />{p("पेश", "Submitted")}</span>
              </div>
            </div>
            <div className="mt-5">
              <AreaChart data={monthlyValues} labels={monthlyLabels} h={230} unit=" docs" />
            </div>
          </Card>
        </Reveal>

        <Reveal d={90}>
          <Card className="h-full p-5">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("वर्ग अनुसार", "By category")}</h2>
            <p className="text-[11.5px] text-[var(--ks-muted)]">{lang === "ne" ? `कुल ${toNepaliDigits(dash?.documents_total ?? 0)} कागजात` : `${dash?.documents_total ?? 0} documents total`}</p>
            <div className="mt-6">
              {catSplit.length > 0 ? (
                <Donut data={catSplit} />
              ) : (
                <p className="py-8 text-center text-[12px] text-[var(--ks-muted)]">{dashQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("अझै कुनै कागजात छैन।", "No documents yet.")}</p>
              )}
            </div>
          </Card>
        </Reveal>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        {/* monthly usage bar */}
        <Reveal>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("मासिक प्रयोग", "Monthly usage")}</h2>
                <p className="text-[11.5px] text-[var(--ks-muted)]">{p("कोटा विरुद्ध प्रयोग", "Usage against quota")}</p>
              </div>
              <Badge tone="brand">{lang === "ne" ? `${toNepaliDigits(quotaPct)}% कोटा` : `${quotaPct}% of quota`}</Badge>
            </div>
            <div className="mt-6">
              <BarChart data={monthlyValues} labels={monthlyLabels.map((l) => l.slice(0, 4))} color="var(--brand-2)" h={190} />
            </div>
          </Card>
        </Reveal>

        {/* deadlines */}
        <Reveal d={90}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("आगामी म्याद", "Upcoming deadlines")}</h2>
              <button onClick={() => go("tracker")} className="text-[11.5px] font-bold text-[var(--brand-fg)] hover:underline">{p("सबै हेर्नुहोस्", "View all")}</button>
            </div>
            <ul className="mt-4 space-y-2.5">
              {deadlineTasks.map((t) => (
                <li key={t.id} className="group flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]">
                  <span className={cn("flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl font-display",
                    t.days_left < 0 ? "bg-[color-mix(in_srgb,var(--crimson)_16%,transparent)] text-[var(--crimson-fg)]" : t.days_left < 15 ? "bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn-fg)]" : "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]")}>
                    <span className="text-[14px] font-extrabold leading-none">{Math.abs(t.days_left)}</span>
                    <span className="text-[8px] font-bold uppercase tracking-wider">{p("दिन", "days")}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[12.8px] font-bold text-[var(--ink)]">{lang === "ne" && t.title_ne ? t.title_ne : t.title}</p>
                    <p className="truncate text-[11px] text-[var(--ks-muted)]">{t.company_name ?? p("व्यक्तिगत", "Personal")} · {new Date(t.due_date).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}</p>
                  </div>
                  <Btn size="sm" variant={t.days_left < 0 ? "crimson" : "soft"} onClick={() => {
                    updateTask.mutate({ id: t.id, input: { status: "done" } }, { onSuccess: () => toast(p("कार्य पूरा भयो — म्याद हट्यो", "Task completed — deadline cleared"), "ok") });
                  }}>
                    {t.days_left < 0 ? p("ढिलो भयो", "Overdue") : p("कारबाही", "Act")}
                  </Btn>
                </li>
              ))}
              {deadlineTasks.length === 0 && (
                <li className="rounded-xl border border-dashed border-[color-mix(in_srgb,var(--success)_35%,var(--line))] bg-[color-mix(in_srgb,var(--success)_6%,transparent)] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                  {tasksQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै आगामी म्याद छैन — सबै ठीक छ।", "No upcoming deadlines — all clear.")}
                </li>
              )}
            </ul>
          </Card>
        </Reveal>
      </div>

      {/* process progress per company */}
      <Reveal>
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("प्रक्रिया प्रगति", "Process progress")}</h2>
              <p className="text-[11.5px] text-[var(--ks-muted)]">{p("कम्पनी अनुसार दर्तादेखि त्रैमासिक अद्यावधिकसम्म", "From registration to the 3-monthly update, per company")}</p>
            </div>
            <Btn size="sm" variant="outline" iconRight="arrow" onClick={() => go("companies")}>{p("कम्पनी हेर्नुहोस्", "Manage companies")}</Btn>
          </div>
          <div className="mt-6 space-y-5">
            {companiesStats.map((c) => {
              const steps =
                c.process_progress && templates.length > 0
                  ? (templates.find((t) => t.type === "company_registration")?.milestones ?? []).map((m) => (lang === "ne" ? m.ne : m.en))
                  : PROCESS_STAGES.map((s) => (lang === "ne" ? s.ne : s.en));
              const current = c.process_progress ? Math.max(0, c.process_progress.current_milestone_no - 1) : -1;
              return (
                <div key={c.id} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg grad-fill font-display text-[11px] font-extrabold text-white">
                      {c.name_en.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-[13px] font-bold text-[var(--ink)]">{lang === "ne" && c.name_ne ? c.name_ne : c.name_en}</p>
                      <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{c.registration_no ?? "—"} · PAN {c.pan_vat_no ?? "—"}</p>
                    </div>
                    <Badge tone={c.risk === "ok" ? "ok" : c.risk === "warn" ? "warn" : "risk"} className="ml-auto">
                      {c.risk === "ok" ? p("अनुपालित", "Compliant") : c.risk === "warn" ? p("ध्यान दिनुहोस्", "Needs attention") : p("जोखिममा", "At risk")}
                    </Badge>
                  </div>
                  {c.process_progress ? (
                    <>
                      <p className="mb-2 truncate text-[11px] text-[var(--ks-muted)]">{c.process_progress.title} · {c.process_progress.done}/{c.process_progress.total} {p("चरण पूरा", "steps done")}</p>
                      <Stepper steps={steps} current={Math.min(current, steps.length - 1)} />
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Stepper steps={PROCESS_STAGES.map((s) => (lang === "ne" ? s.ne : s.en))} current={-1} />
                      <button onClick={() => go("tracker")} className="ml-auto shrink-0 text-[11px] font-bold text-[var(--brand-fg)] hover:underline">{p("प्रक्रिया सुरु गर्नुहोस्", "Start a process")}</button>
                    </div>
                  )}
                </div>
              );
            })}
            {companiesStats.length === 0 && !companiesStatsQ.isLoading && (
              <div className="rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                {p("कुनै कम्पनी छैन — 'मेरा कम्पनी' बाट थप्नुहोस्।", "No companies yet — add one from My Companies.")}
              </div>
            )}
          </div>
        </Card>
      </Reveal>

      {/* recent docs + quick actions */}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Reveal>
          <Card className="h-full overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("हालैका कागजात", "Recent documents")}</h2>
              <button onClick={() => go("documents")} className="text-[11.5px] font-bold text-[var(--brand-fg)] hover:underline">{p("सबै हेर्नुहोस्", "View all")}</button>
            </div>
            <Table head={[p("कागजात", "Document"), p("कम्पनी", "Company"), p("स्थिति", "Status"), p("मिति", "Date"), ""]}>
              {recentDocs.map((d) => (
                <tr key={d.id} className="group border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]">
                  <td className="px-4 py-3.5">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all group-hover:grad-fill group-hover:text-white">
                        <Icon n="file-text" className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-semibold text-[var(--ink)]">{localizedDocumentTitle(d, lang)}</span>
                        <span className="block font-mono text-[10px] text-[var(--ks-muted)]">{documentSubtitle(d)}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{d.company_name ?? p("व्यक्तिगत", "Personal")}</td>
                  <td className="px-4 py-3.5"><Badge tone={statusTone[d.status as keyof typeof statusTone]}>{lang === "ne" ? (statusNe[d.status] ?? d.status) : d.status}</Badge></td>
                  <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">{new Date(d.updated_at ?? d.created_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}</td>
                  <td className="px-4 py-3.5 text-right">
                    <button onClick={() => navigate(`/app/editor/${d.id}`)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]" aria-label="Open">
                      <Icon n="arrow" className="h-3.5 w-3.5 rotate-90" />
                    </button>
                  </td>
                </tr>
              ))}
              {recentDocs.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[var(--ks-muted)]">
                {myDocs.isLoading ? p("लोड हुँदै…", "Loading…") : p("अझ कुनै कागजात छैन।", "No documents yet.")}
              </td></tr>}
            </Table>
          </Card>
        </Reveal>

        <Reveal d={90}>
          <Card className="h-full p-5">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("द्रुत कार्य", "Quick actions")}</h2>

            {/* ── featured service card: प्रा.लि. कम्पनी दर्ता निवेदन ──
                the official OCR application rendered from the original
                government Word file (All Services → Application for New
                Company Registration) */}
            <button
              onClick={() => navigate("/app/wizard?svc=company-registration-application")}
              className="group relative mt-4 block w-full overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--brand)_38%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--brand)_60%,transparent)]"
            >
              <span className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full grad-fill opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-30" />
              <span className="relative flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl grad-fill text-white shadow-[0_12px_26px_-12px_var(--shadow-a)]">
                  <Icon n="file-text" className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[13px] font-extrabold leading-tight text-[var(--ink)]">
                      {p("प्रा.लि. कम्पनी दर्ता निवेदन", "Application for New Company Registration")}
                    </span>
                    <span className="rounded-full bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--crimson-fg)]">
                      {p("नयाँ सेवा", "New service")}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                    {p(
                      "मूल सरकारी ढाँचाबाटै तयार हुने आधिकारिक दर्ता निवेदन — कम्पनी, संस्थापक र अधिवक्ताको विवरण मात्र भर्नुहोस्।",
                      "The official application straight from the original government form — fill in company, founders and advocate.",
                    )}
                  </span>
                  <span className="mt-2 inline-flex items-center gap-1.5 font-display text-[11.5px] font-bold text-[var(--brand-fg)]">
                    {p("निवेदन बनाउनुहोस्", "Generate application")}
                    <Icon n="arrow" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                </span>
              </span>
            </button>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {[
                ["building", p("कम्पनी थप्नुहोस्", "Add company"), "companies"],
                ["copy", p("प्रतिलिपि", "Certified copy"), "wizard"],
                ["notebook", p("निर्णय लेख्नुहोस्", "Write minute"), "wizard"],
                ["receipt", p("भ्याट रिटर्न", "VAT return"), "wizard"],
                ["file-stack", p("मेरा कागजात", "My documents"), "documents"],
                ["wallet", p("बिल भुक्तानी", "Pay bill"), "billing"],
              ].map(([ic, l, id], i) => (
                <button key={i} onClick={() => go(id as string)}
                  className="group relative flex flex-col items-start gap-2 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))]">
                  <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--brand) 14%, transparent), transparent)" }} />
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] text-[var(--brand-fg)] transition-all duration-300 group-hover:grad-fill group-hover:border-transparent group-hover:text-white">
                    <Icon n={ic as string} className="h-4 w-4" />
                  </span>
                  <span className="relative text-[11.5px] font-bold leading-tight text-[var(--ink)]">{l as string}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)] p-4">
              <p className="flex items-center gap-2 font-display text-[12.5px] font-bold text-[var(--ink)]">
                <Icon n="warn" className="h-4 w-4 text-[var(--crimson-fg)]" />{p("Birgunj Traders को नवीकरण ढिलो भयो", "Birgunj Traders renewal is overdue")}
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
                {p("२२ दिन ढिलो भइसक्यो। जरिवाना रु. ५,००० सम्म हुन सक्छ।", "22 days late — a fine of up to Rs 5,000 may apply.")}
              </p>
              <Btn size="sm" variant="crimson" className="mt-3 w-full" onClick={() => go("wizard")}>{p("अहिले नवीकरण गर्नुहोस्", "Renew now")}</Btn>
            </div>
          </Card>
        </Reveal>
      </div>
    </div>
  );
}

/* ── Bespoke document helpers (Public↔Private conversions, Foreign branch) ── */
function localizedDocumentTitle(d: DocumentRecord, lang: string): string {
  const slug = d.service?.slug;
  if (isBespokeServiceSlug(slug)) {
    const meta = BESPOKE_SERVICE_META[slug];
    const base = lang === "ne" ? meta.titleNe : meta.titleEn;
    const prefix = `${meta.defaultTitle} — `;
    const suffix = d.title.startsWith(prefix) ? d.title.slice(prefix.length).trim() : "";
    return suffix ? `${base} — ${suffix}` : base;
  }
  return lang === "ne" ? (d.template?.title?.ne ?? d.title) : (d.template?.title?.en ?? d.title);
}

function documentSubtitle(d: DocumentRecord): string {
  if (d.doc_number) return d.doc_number;
  if (isBespokeServiceSlug(d.service?.slug)) {
    return `${BESPOKE_SERVICE_META[d.service.slug].defaultTitle} · v${d.current_version_no}`;
  }
  return `${d.template?.code ?? "doc"} · v${d.current_version_no}`;
}

/* Shared compact action-button styles for the My Documents table. */
const DOC_ACTION_BTN =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--line)] px-2 py-1.5 text-[11px] font-semibold text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]";
const DOC_DANGER_BTN =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--line)] px-2 py-1.5 text-[11px] font-semibold text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_55%,var(--line))] hover:text-[var(--crimson-fg)]";

/* The generic Editor has no template/spec for bespoke-generated documents —
   send those to their dedicated form wizard instead. */
function EditorRoute() {
  const { route, navigate } = useApp();
  const docId = route.parts[2] ?? null;
  const docQ = useDocument(docId);
  const slug = docQ.data?.service?.slug ?? null;
  const bespoke = isBespokeServiceSlug(slug);
  useEffect(() => {
    if (docQ.data && bespoke && slug) {
      navigate(`/app/wizard?svc=${slug}&doc=${docQ.data.id}`);
    }
  }, [docQ.data, bespoke, slug, navigate]);
  if (docQ.isLoading || (docQ.data && bespoke)) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[12.5px] text-[var(--ks-muted)]">
        …
      </div>
    );
  }
  return <Editor />;
}

/* ── Light sub-pages ────────────────────────────────────────── */
function DocumentsPage() {
  const { p, lang, toast, navigate } = useApp();
  const [tab, setTab] = useState<string>("all");
  const [q, setQ] = useState("");
  const docsQ = useMyDocuments();
  const docs = docsQ.data ?? [];
  /* Latest generated doc per bespoke service becomes that service's row below */
  const bespokeRows = useMemo(
    () =>
      BESPOKE_SERVICE_SLUGS.map((slug) => {
        const matching = docs
          .filter((d) => d.service?.slug === slug)
          .sort(
            (a, b) =>
              new Date(b.updated_at ?? b.created_at).getTime() -
              new Date(a.updated_at ?? a.created_at).getTime()
          );
        return { slug, meta: BESPOKE_SERVICE_META[slug], doc: matching[0] ?? null };
      }),
    [docs]
  );
  const bespokeRowIds = useMemo(
    () => new Set(bespokeRows.map((r) => r.doc?.id).filter((id): id is string => !!id)),
    [bespokeRows]
  );
  const rows = docs.filter((d) => {
    if (bespokeRowIds.has(d.id)) return false;
    const statusOk = tab === "all" || (tab === "generated" ? d.status === "generated" : d.status === tab);
    const text = `${d.title} ${d.doc_number ?? ""} ${d.company_name ?? ""} ${d.template?.title?.en ?? ""}`.toLowerCase();
    return statusOk && (!q || text.includes(q.toLowerCase()));
  });
  const tone: Record<string, "brand" | "ok" | "free" | "muted" | "warn" | "risk"> = {
    generated: "ok", draft: "muted", submitted: "brand", pending_payment: "warn", generating: "brand", failed: "risk", archived: "muted",
  };
  const statusNe: Record<string, string> = { generated: "तयार", draft: "ड्राफ्ट", submitted: "पेश", pending_payment: "भुक्तानी बाँकी", generating: "बनिरहेको", failed: "असफल", archived: "संग्रहित" };
  const [openDoc, setOpenDoc] = useState<string | null>(null);
  const files = useDocumentFiles(openDoc).data ?? [];
  const del = useDeleteDocument();
  const [confirmDel, setConfirmDel] = useState<DocumentRecord | null>(null);
  const [mergerDocs, setMergerDocs] = useState<SavedMergerDoc[]>(() => listSavedMergerDocs());
  const [confirmMergerDel, setConfirmMergerDel] = useState<SavedMergerDoc | null>(null);
  const [publicCoDocs, setPublicCoDocs] = useState<SavedPublicCompanyDoc[]>(() => listSavedPublicCompanyDocs());
  const [confirmPublicCoDel, setConfirmPublicCoDel] = useState<SavedPublicCompanyDoc | null>(null);
  const publicCoEnabled = getPublicCompanyConfig().enabled;
  const [fdiDocs, setFdiDocs] = useState<SavedFdiDoc[]>(() => listSavedFdiDocs());
  const [confirmFdiDel, setConfirmFdiDel] = useState<SavedFdiDoc | null>(null);
  const fdiEnabled = getFdiConfig().enabled;
  const [empDocs, setEmpDocs] = useState<SavedEmploymentDoc[]>(() => listSavedEmploymentDocs());
  const [confirmEmpDel, setConfirmEmpDel] = useState<SavedEmploymentDoc | null>(null);
  useEffect(() => {
    setMergerDocs(listSavedMergerDocs());
    setPublicCoDocs(listSavedPublicCompanyDocs());
    setFdiDocs(listSavedFdiDocs());
    setEmpDocs(listSavedEmploymentDocs());
  }, [tab, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("मेरा कागजात", "My Documents")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">
            {docs.length} {p("कागजात · PDF/DOCX सधैं उपलब्ध", "documents · PDF/DOCX always available")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2">
            <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="w-40 bg-transparent text-[12.5px] outline-none" placeholder={p("खोज्नुहोस्…", "Search…")} />
          </div>
          {[["all", p("सबै", "All")], ["draft", p("ड्राफ्ट", "Draft")], ["generated", p("तयार", "Generated")]].map(([id, l]) => (
            <button key={id} onClick={() => setTab(id as string)}
              className={cn("rounded-xl border px-3 py-2 text-[12px] font-semibold transition-all", tab === id ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{l}</button>
          ))}
          <Btn size="sm" variant="primary" icon="sparkles" onClick={() => navigate("/app/wizard")}>{p("नयाँ बनाउनुहोस्", "New document")}</Btn>
        </div>
      </div>
      <Card className="overflow-hidden p-0">
        <Table head={[p("कागजात", "Document"), p("कम्पनी", "Company"), p("स्थिति", "Status"), p("मिति", "Date"), p("कार्य", "Actions")]}>
          {bespokeRows.map(({ slug, doc: bdoc }) =>
            bdoc ? (
              <tr
                key={bdoc.id}
                onClick={() => setOpenDoc(openDoc === bdoc.id ? null : bdoc.id)}
                className="cursor-pointer border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
              >
                <td className="px-4 py-3.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{localizedDocumentTitle(bdoc, lang)}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">
                    {documentSubtitle(bdoc)}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{bdoc.company_name ?? p("व्यक्तिगत", "Personal")}</td>
                <td className="px-4 py-3.5"><Badge tone={tone[bdoc.status] ?? "muted"}>{lang === "ne" ? (statusNe[bdoc.status] ?? bdoc.status) : bdoc.status}</Badge></td>
                <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                  {new Date(bdoc.updated_at ?? bdoc.created_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/app/wizard?svc=${slug}&doc=${bdoc.id}`)} title={p("सम्पादन", "Edit")}
                      className={DOC_ACTION_BTN} aria-label="edit">
                      <Icon n="pen" className="h-3.5 w-3.5" />
                      {p("सम्पादन", "Edit")}
                    </button>
                    <button onClick={() => setOpenDoc(openDoc === bdoc.id ? null : bdoc.id)} title={p("हेर्नुहोस्", "View")}
                      className={DOC_ACTION_BTN} aria-label="view">
                      <Icon n="eye" className="h-3.5 w-3.5" />
                      {p("हेर्नुहोस्", "View")}
                    </button>
                    <button onClick={() => setConfirmDel(bdoc)} title={p("मेटाउनुहोस्", "Delete")}
                      className={DOC_DANGER_BTN} aria-label="delete">
                      <Icon n="trash" className="h-3.5 w-3.5" />
                      {p("मेटाउनुहोस्", "Delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ) : null
          )}
          {empDocs
            .filter((ed) => {
              const statusOk = tab === "all" || (tab === "generated" ? ed.status === "generated" : ed.status === tab);
              const text = `${ed.title} ${ed.company_name_np} ${ed.employee_name}`.toLowerCase();
              return statusOk && (!q || text.includes(q.toLowerCase()));
            })
            .map((ed) => (
              <tr
                key={ed.id}
                onClick={() => navigate(`/app/wizard?svc=employment-contract&doc=${ed.id}&mode=view`)}
                className="cursor-pointer border-b border-[var(--line)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
              >
                <td className="px-4 py-3.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{ed.title}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">employment-contract · Kalimati .docx</p>
                </td>
                <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{ed.company_name_np}</td>
                <td className="px-4 py-3.5">
                  <Badge tone={tone[ed.status] ?? "muted"}>
                    {lang === "ne" ? (statusNe[ed.status] ?? ed.status) : ed.status}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                  {new Date(ed.updated_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/app/wizard?svc=employment-contract&doc=${ed.id}&mode=view`)} title={p("हेर्नुहोस्", "View")}
                      className={DOC_ACTION_BTN} aria-label="view-employment">
                      <Icon n="eye" className="h-3.5 w-3.5" />
                      {p("हेर्नुहोस्", "View")}
                    </button>
                    <button onClick={() => navigate(`/app/wizard?svc=employment-contract&doc=${ed.id}&mode=edit`)} title={p("सम्पादन", "Edit")}
                      className={DOC_ACTION_BTN} aria-label="edit-employment">
                      <Icon n="pen" className="h-3.5 w-3.5" />
                      {p("सम्पादन", "Edit")}
                    </button>
                    <button onClick={() => setConfirmEmpDel(ed)} title={p("मेटाउनुहोस्", "Delete")}
                      className={DOC_DANGER_BTN} aria-label="delete-employment">
                      <Icon n="trash" className="h-3.5 w-3.5" />
                      {p("मेटाउनुहोस्", "Delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          {fdiEnabled && (
            <tr
              onClick={() => navigate("/app/wizard?svc=fdi-project-proposal-nepal")}
              className="cursor-pointer border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_4%,transparent)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]"
            >
              <td className="px-4 py-3.5">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("FDI Project Proposal Nepal", "FDI Project Proposal Nepal")}</p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">fdi-project-proposal-nepal · FITTA · Times New Roman .docx</p>
              </td>
              <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">OCR / DOI</td>
              <td className="px-4 py-3.5"><Badge tone="free">{p("नयाँ", "New")}</Badge></td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">—</td>
              <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => navigate("/app/wizard?svc=fdi-project-proposal-nepal")} className={DOC_ACTION_BTN}>
                  <Icon n="sparkles" className="h-3.5 w-3.5" />
                  {p("सुरु गर्नुहोस्", "Start")}
                </button>
              </td>
            </tr>
          )}
          {fdiDocs
            .filter((fd) => {
              const statusOk = tab === "all" || (tab === "generated" ? fd.status === "generated" : fd.status === tab);
              const text = `${fd.title} ${fd.company_name} ${fd.sector}`.toLowerCase();
              return statusOk && (!q || text.includes(q.toLowerCase()));
            })
            .map((fd) => (
              <tr
                key={fd.id}
                onClick={() => navigate(`/app/wizard?svc=fdi-project-proposal-nepal&doc=${fd.id}&mode=view`)}
                className="cursor-pointer border-b border-[var(--line)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
              >
                <td className="px-4 py-3.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{fd.title}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">fdi-project-proposal-nepal · Times New Roman .docx</p>
                </td>
                <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{fd.company_name}</td>
                <td className="px-4 py-3.5">
                  <Badge tone={tone[fd.status] ?? "muted"}>
                    {lang === "ne" ? (statusNe[fd.status] ?? fd.status) : fd.status}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                  {new Date(fd.updated_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/app/wizard?svc=fdi-project-proposal-nepal&doc=${fd.id}&mode=view`)} title={p("हेर्नुहोस्", "View")}
                      className={DOC_ACTION_BTN} aria-label="view-fdi">
                      <Icon n="eye" className="h-3.5 w-3.5" />
                      {p("हेर्नुहोस्", "View")}
                    </button>
                    <button onClick={() => navigate(`/app/wizard?svc=fdi-project-proposal-nepal&doc=${fd.id}&mode=edit`)} title={p("सम्पादन", "Edit")}
                      className={DOC_ACTION_BTN} aria-label="edit-fdi">
                      <Icon n="pen" className="h-3.5 w-3.5" />
                      {p("सम्पादन", "Edit")}
                    </button>
                    <button onClick={() => setConfirmFdiDel(fd)} title={p("मेटाउनुहोस्", "Delete")}
                      className={DOC_DANGER_BTN} aria-label="delete-fdi">
                      <Icon n="trash" className="h-3.5 w-3.5" />
                      {p("मेटाउनुहोस्", "Delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          {publicCoEnabled && (
            <tr
              onClick={() => navigate("/app/wizard?svc=public-company-moa-aoa")}
              className="cursor-pointer border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--brand)_4%,transparent)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]"
            >
              <td className="px-4 py-3.5">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)", "Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)")}</p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">public-company-moa-aoa · अनुसूची-१५, ११ र १ · Kalimati .docx</p>
              </td>
              <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">OCR / CAMIS</td>
              <td className="px-4 py-3.5"><Badge tone="free">{p("नयाँ", "New")}</Badge></td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">—</td>
              <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => navigate("/app/wizard?svc=public-company-moa-aoa")} className={DOC_ACTION_BTN}>
                  <Icon n="sparkles" className="h-3.5 w-3.5" />
                  {p("सुरु गर्नुहोस्", "Start")}
                </button>
              </td>
            </tr>
          )}
          {publicCoDocs
            .filter((pd) => {
              const statusOk = tab === "all" || (tab === "generated" ? pd.status === "generated" : pd.status === tab);
              const text = `${pd.title} ${pd.company_name_np} ${pd.company_name_en}`.toLowerCase();
              return statusOk && (!q || text.includes(q.toLowerCase()));
            })
            .map((pd) => (
              <tr
                key={pd.id}
                onClick={() => navigate(`/app/wizard?svc=public-company-moa-aoa&doc=${pd.id}&mode=view`)}
                className="cursor-pointer border-b border-[var(--line)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
              >
                <td className="px-4 py-3.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{pd.title}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">public-company-moa-aoa · Kalimati .docx</p>
                </td>
                <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{pd.company_name_np}</td>
                <td className="px-4 py-3.5">
                  <Badge tone={tone[pd.status] ?? "muted"}>
                    {lang === "ne" ? (statusNe[pd.status] ?? pd.status) : pd.status}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                  {new Date(pd.updated_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/app/wizard?svc=public-company-moa-aoa&doc=${pd.id}&mode=view`)} title={p("हेर्नुहोस्", "View")}
                      className={DOC_ACTION_BTN} aria-label="view-public-company">
                      <Icon n="eye" className="h-3.5 w-3.5" />
                      {p("हेर्नुहोस्", "View")}
                    </button>
                    <button onClick={() => navigate(`/app/wizard?svc=public-company-moa-aoa&doc=${pd.id}&mode=edit`)} title={p("सम्पादन", "Edit")}
                      className={DOC_ACTION_BTN} aria-label="edit-public-company">
                      <Icon n="pen" className="h-3.5 w-3.5" />
                      {p("सम्पादन", "Edit")}
                    </button>
                    <button onClick={() => setConfirmPublicCoDel(pd)} title={p("मेटाउनुहोस्", "Delete")}
                      className={DOC_DANGER_BTN} aria-label="delete-public-company">
                      <Icon n="trash" className="h-3.5 w-3.5" />
                      {p("मेटाउनुहोस्", "Delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          {mergerDocs
            .filter((md) => {
              const statusOk = tab === "all" || (tab === "generated" ? md.status === "generated" : md.status === tab);
              const text = `${md.title} ${md.acquirer_name}`.toLowerCase();
              return statusOk && (!q || text.includes(q.toLowerCase()));
            })
            .map((md) => (
              <tr
                key={md.id}
                onClick={() => navigate(`/app/wizard?svc=company-merger&doc=${md.id}&mode=view`)}
                className="cursor-pointer border-b border-[var(--line)] transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]"
              >
                <td className="px-4 py-3.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{md.title}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">company-merger · Kalimati .docx</p>
                </td>
                <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{md.acquirer_name}</td>
                <td className="px-4 py-3.5">
                  <Badge tone={tone[md.status] ?? "muted"}>
                    {lang === "ne" ? (statusNe[md.status] ?? md.status) : md.status}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                  {new Date(md.updated_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/app/wizard?svc=company-merger&doc=${md.id}&mode=view`)} title={p("हेर्नुहोस्", "View")}
                      className={DOC_ACTION_BTN} aria-label="view-merger">
                      <Icon n="eye" className="h-3.5 w-3.5" />
                      {p("हेर्नुहोस्", "View")}
                    </button>
                    <button onClick={() => navigate(`/app/wizard?svc=company-merger&doc=${md.id}&mode=edit`)} title={p("सम्पादन", "Edit")}
                      className={DOC_ACTION_BTN} aria-label="edit-merger">
                      <Icon n="pen" className="h-3.5 w-3.5" />
                      {p("सम्पादन", "Edit")}
                    </button>
                    <button onClick={() => setConfirmMergerDel(md)} title={p("मेटाउनुहोस्", "Delete")}
                      className={DOC_DANGER_BTN} aria-label="delete-merger">
                      <Icon n="trash" className="h-3.5 w-3.5" />
                      {p("मेटाउनुहोस्", "Delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          {rows.map((d) => (
            <tr key={d.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]">
              <td className="px-4 py-3.5">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">
                  {localizedDocumentTitle(d, lang)}
                </p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">
                  {documentSubtitle(d)}
                </p>
              </td>
              <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">{d.company_name ?? p("व्यक्तिगत", "Personal")}</td>
              <td className="px-4 py-3.5"><Badge tone={tone[d.status] ?? "muted"}>{lang === "ne" ? (statusNe[d.status] ?? d.status) : d.status}</Badge></td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                {new Date(d.updated_at ?? d.created_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
              </td>
              <td className="px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() =>
                      navigate(
                        isBespokeServiceSlug(d.service?.slug)
                          ? `/app/wizard?svc=${d.service?.slug}&doc=${d.id}`
                          : `/app/editor/${d.id}`
                      )
                    }
                    title={p("सम्पादन", "Edit")}
                    className={DOC_ACTION_BTN}
                    aria-label="edit"
                  >
                    <Icon n="pen" className="h-3.5 w-3.5" />
                    {p("सम्पादन", "Edit")}
                  </button>
                  <button onClick={() => setOpenDoc(openDoc === d.id ? null : d.id)} title={p("हेर्नुहोस्", "View")}
                    className={DOC_ACTION_BTN} aria-label="view">
                    <Icon n="eye" className="h-3.5 w-3.5" />
                    {p("हेर्नुहोस्", "View")}
                  </button>
                  <button onClick={() => setConfirmDel(d)} title={p("मेटाउनुहोस्", "Delete")}
                    className={DOC_DANGER_BTN} aria-label="delete">
                    <Icon n="trash" className="h-3.5 w-3.5" />
                    {p("मेटाउनुहोस्", "Delete")}
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[var(--ks-muted)]">
            {docsQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै कागजात भेटिएन — विजार्डबाट नयाँ बनाउनुहोस्।", "No documents yet — create one from the wizard.")}
          </td></tr>}
        </Table>
      </Card>
      {openDoc && (
        <Card className="p-5 anim-fade">
          <p className="font-display text-[13px] font-extrabold text-[var(--ink)]">{p("उत्पन्न फाइलहरू", "Generated files")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {files.map((f) => (
              <button key={f.id} onClick={() => void downloadDocFile(f.download_url, f.file_name)}
                className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[12px] font-semibold text-[var(--ink)] transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]">
                <Icon n={f.format === "pdf" ? "file-text" : "pen"} className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                {f.file_name} · {(f.size_bytes / 1024).toFixed(0)} KB
              </button>
            ))}
            {files.length === 0 && <p className="text-[12px] text-[var(--ks-muted)]">{p("यही कागजातका लागि अझ कुनै फाइल बनिसकेको छैन।", "No files generated for this document yet.")}</p>}
          </div>
        </Card>
      )}

      {/* delete confirmation */}
      {confirmDel && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => !del.isPending && setConfirmDel(null)} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("कागजात मेटाउने?", "Delete this document?")}</p>
                <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("यो फिर्ता गर्न सकिँदैन — सबै संस्करण र फाइल स्थायी रूपमा मेटिन्छन्।", "This cannot be undone — every version and file is permanently removed.")}</p>
              </div>
              <button onClick={() => !del.isPending && setConfirmDel(null)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द", "Close")}><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--ink)]">
                {localizedDocumentTitle(confirmDel, lang)}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--ks-muted)]">
                <Badge tone={tone[confirmDel.status] ?? "muted"}>{lang === "ne" ? (statusNe[confirmDel.status] ?? confirmDel.status) : confirmDel.status}</Badge>
                {confirmDel.doc_number && <span className="font-mono">{confirmDel.doc_number}</span>}
                <span>v{confirmDel.current_version_no}</span>
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="ghost" disabled={del.isPending} onClick={() => setConfirmDel(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="crimson" icon="trash" disabled={del.isPending}
                onClick={async () => {
                  try {
                    await del.mutateAsync(confirmDel.id);
                    toast(p("कागजात मेटियो", "Document deleted"), "ok");
                    setConfirmDel(null);
                    setOpenDoc(null);
                  } catch {
                    toast(p("मेट्न असफल — पुनः प्रयास गर्नुहोस्", "Delete failed — try again"), "warn");
                  }
                }}>
                {del.isPending ? p("मेटिँदै…", "Deleting…") : p("स्थायी रूपमा मेटाउनुहोस्", "Delete permanently")}
              </Btn>
            </div>
          </Card>
        </div>
      )}
      {confirmMergerDel && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => setConfirmMergerDel(null)} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("मर्जर कागजात मेटाउने?", "Delete Company Merger document?")}</p>
                <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("यो फिर्ता गर्न सकिँदैन।", "This cannot be undone.")}</p>
              </div>
              <button onClick={() => setConfirmMergerDel(null)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द", "Close")}><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--ink)]">{confirmMergerDel.title}</p>
              <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{confirmMergerDel.acquirer_name}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmMergerDel(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn
                variant="crimson"
                icon="trash"
                onClick={() => {
                  deleteSavedMergerDoc(confirmMergerDel.id);
                  setMergerDocs(listSavedMergerDocs());
                  setConfirmMergerDel(null);
                  toast(p("कागजात मेटियो", "Document deleted"), "ok");
                }}
              >
                {p("मेटाउनुहोस्", "Delete")}
              </Btn>
            </div>
          </Card>
        </div>
      )}
      {confirmPublicCoDel && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => setConfirmPublicCoDel(null)} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("पब्लिक कम्पनी कागजात मेटाउने?", "Delete Public Company document?")}</p>
                <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("यो फिर्ता गर्न सकिँदैन।", "This cannot be undone.")}</p>
              </div>
              <button onClick={() => setConfirmPublicCoDel(null)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द", "Close")}><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--ink)]">{confirmPublicCoDel.title}</p>
              <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{confirmPublicCoDel.company_name_en}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmPublicCoDel(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn
                variant="crimson"
                icon="trash"
                onClick={() => {
                  deleteSavedPublicCompanyDoc(confirmPublicCoDel.id);
                  setPublicCoDocs(listSavedPublicCompanyDocs());
                  setConfirmPublicCoDel(null);
                  toast(p("कागजात मेटियो", "Document deleted"), "ok");
                }}
              >
                {p("मेटाउनुहोस्", "Delete")}
              </Btn>
            </div>
          </Card>
        </div>
      )}
      {confirmFdiDel && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => setConfirmFdiDel(null)} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("FDI प्रस्ताव मेटाउने?", "Delete FDI Project Proposal?")}</p>
                <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("यो फिर्ता गर्न सकिँदैन।", "This cannot be undone.")}</p>
              </div>
              <button onClick={() => setConfirmFdiDel(null)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द", "Close")}><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--ink)]">{confirmFdiDel.title}</p>
              <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{confirmFdiDel.sector}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmFdiDel(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn
                variant="crimson"
                icon="trash"
                onClick={() => {
                  deleteSavedFdiDoc(confirmFdiDel.id);
                  setFdiDocs(listSavedFdiDocs());
                  setConfirmFdiDel(null);
                  toast(p("कागजात मेटियो", "Document deleted"), "ok");
                }}
              >
                {p("मेटाउनुहोस्", "Delete")}
              </Btn>
            </div>
          </Card>
        </div>
      )}
      {confirmEmpDel && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-4">
          <div className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm anim-fade" onClick={() => setConfirmEmpDel(null)} />
          <Card className="relative w-full max-w-md p-6 anim-sheet">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[16px] font-extrabold text-[var(--ink)]">{p("रोजगार सम्झौता मेटाउने?", "Delete Employment Service Contract?")}</p>
                <p className="mt-1 text-[12px] text-[var(--ks-muted)]">{p("यो फिर्ता गर्न सकिँदैन।", "This cannot be undone.")}</p>
              </div>
              <button onClick={() => setConfirmEmpDel(null)} className="rounded-full border border-[var(--line)] p-1.5 text-[var(--ks-muted)]" aria-label={p("बन्द", "Close")}><Icon n="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--ink)]">{confirmEmpDel.title}</p>
              <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{confirmEmpDel.company_name_np}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmEmpDel(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn
                variant="crimson"
                icon="trash"
                onClick={() => {
                  deleteSavedEmploymentDoc(confirmEmpDel.id);
                  setEmpDocs(listSavedEmploymentDocs());
                  setConfirmEmpDel(null);
                  toast(p("कागजात मेटियो", "Document deleted"), "ok");
                }}
              >
                {p("मेटाउनुहोस्", "Delete")}
              </Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* ── Process status display ─────────────────────────────────── */
const PROC_STATUS_NE: Record<string, string> = {
  not_started: "सुरु नभएको", in_progress: "चलिरहेको", on_hold: "रोकिएको",
  correction_required: "सुधार आवश्यक", completed: "सम्पन्न", cancelled: "रद्द",
};
const PROC_STATUS_TONE: Record<string, "brand" | "ok" | "warn" | "risk" | "muted"> = {
  not_started: "muted", in_progress: "brand", on_hold: "warn",
  correction_required: "warn", completed: "ok", cancelled: "muted",
};

/* ── Create process modal ───────────────────────────────────── */
function CreateProcessModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { p, toast } = useApp();
  const companiesQ = useMyCompaniesWithStats("active");
  const templatesQ = useProcessTemplates();
  const create = useCreateProcess();
  const [f, setF] = useState({ title: "", process_type: "company_registration", company_id: "", deadline: "", responsible_email: "", notes: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));
  const tpl = (templatesQ.data ?? []).find((t) => t.type === f.process_type);

  const submit = async () => {
    if (!f.title.trim()) return;
    try {
      await create.mutateAsync({
        title: f.title.trim(),
        process_type: f.process_type,
        company_id: f.company_id || undefined,
        deadline: f.deadline || undefined,
        responsible_email: f.responsible_email.trim() || undefined,
        notes: f.notes.trim() || undefined,
      });
      toast(p("प्रक्रिया सिर्जना भयो", "Process created"), "ok");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सिर्जना सकिएन", "Could not create"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={p("नयाँ सरकारी प्रक्रिया", "New government process")}
      sub={p("चरणहरू स्वतः सिर्जना हुन्छन् — कम्पनी दर्ता १० चरणको उदाहरण", "Milestones are auto-created — e.g. the 10-step company registration flow")}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={p("प्रक्रियाको शीर्षक", "Process title")} required>
          <input className={inputCls} value={f.title} onChange={set("title")} placeholder={p("कम्पनी दर्ता — हिमालयन ट्रेक", "Company Registration — Himalayan Trek")} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("प्रक्रियाको प्रकार", "Process type")}>
            <select className={inputCls} value={f.process_type} onChange={set("process_type")}>
              {(templatesQ.data ?? []).map((t) => (
                <option key={t.type} value={t.type}>{p(t.label.ne, t.label.en)}</option>
              ))}
            </select>
          </Field>
          <Field label={p("कम्पनी", "Company")}>
            <select className={inputCls} value={f.company_id} onChange={set("company_id")}>
              <option value="">{p("कुनै पनि होइन", "None")}</option>
              {(companiesQ.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name_en}</option>
              ))}
            </select>
          </Field>
          <Field label={p("अन्तिम म्याद", "Deadline")}>
            <input type="date" className={inputCls} value={f.deadline} onChange={set("deadline")} />
          </Field>
          <Field label={p("जिम्मेवार प्रयोगकर्ता (इमेल)", "Responsible user (email)")}>
            <input type="email" className={inputCls} value={f.responsible_email} onChange={set("responsible_email")} placeholder="teammate@firm.com" />
          </Field>
        </div>
        {tpl && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("चरणहरू", "Milestones")} ({tpl.milestones.length})</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
              {tpl.milestones.map((m) => (p(m.ne, m.en))).join(" → ")}
            </p>
          </div>
        )}
        <Field label={p("प्रारम्भिक टिप्पणी", "Initial note")}>
          <textarea className={cn(inputCls, "min-h-[70px]")} value={f.notes} onChange={set("notes")} />
        </Field>
        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={create.isPending}>
            {create.isPending ? p("सिर्जना गर्दै…", "Creating…") : p("प्रक्रिया सुरु", "Start process")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ── Process detail modal (milestones · notes · attachments · history) ── */
function ProcessDetailModal({ processId, onClose }: { processId: string | null; onClose: () => void }) {
  const { p, lang, toast } = useApp();
  const q = useProcess(processId);
  const update = useUpdateProcess(processId);
  const updateMilestone = useUpdateMilestone(processId);
  const addMilestone = useAddMilestone(processId);
  const addNote = useAddProcessNote(processId);
  const uploadAtt = useUploadProcessAttachment(processId);
  const addReminder = useAddProcessReminder(processId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msTitle, setMsTitle] = useState("");
  const [msDue, setMsDue] = useState("");
  const [note, setNote] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const d: ProcessDetailT | null | undefined = q.data;
  const [tab, setTab] = useState<"milestones" | "notes" | "attachments" | "history">("milestones");

  if (!processId) return null;
  const pct = d && d.progress.total > 0 ? Math.round((d.progress.done / d.progress.total) * 100) : 0;

  return (
    <Modal open onClose={onClose} wide
      title={d?.title ?? p("प्रक्रिया", "Process")}
      sub={d ? `${d.company?.name_en ?? p("कम्पनी छैन", "No company")} · ${p("चरण", "step")} ${d.current_milestone_no}/${d.progress.total}${d.deadline ? ` · ${p("म्याद", "deadline")} ${new Date(d.deadline).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}` : ""}` : undefined}>
      {q.isLoading || !d ? (
        <div className="py-12 text-center text-[13px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</div>
      ) : (
        <div className="space-y-5">
          {/* summary row */}
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <Ring pct={pct} size={72} color={pct === 100 ? "var(--success)" : "var(--brand)"} label={`${pct}%`} sub={p("पूरा", "done")} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={PROC_STATUS_TONE[d.status] ?? "muted"}>{lang === "ne" ? PROC_STATUS_NE[d.status] : d.status.replace("_", " ")}</Badge>
                {d.responsible && <span className="text-[11.5px] text-[var(--ks-muted)]">{p("जिम्मेवार", "Assigned")}: {d.responsible.full_name}</span>}
              </div>
              <p className="mt-1.5 text-[12px] text-[var(--ks-muted)]">
                {p("अर्को चरण", "Next")}: {d.milestones.find((m) => m.milestone_no === d.current_milestone_no)
                  ? (lang === "ne" && d.milestones.find((m) => m.milestone_no === d.current_milestone_no)!.title_ne
                    ? d.milestones.find((m) => m.milestone_no === d.current_milestone_no)!.title_ne
                    : d.milestones.find((m) => m.milestone_no === d.current_milestone_no)!.title)
                  : p("सबै पूरा", "All done")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select className={cn(inputCls, "w-auto py-2 text-[12px]")} value={d.status} disabled={update.isPending}
                onChange={(e) => update.mutate({ id: d.id, input: { status: e.target.value as ProcessSummary["status"] } },
                  { onSuccess: () => toast(p("स्थिति अद्यावधिक", "Status updated"), "ok") })}
                aria-label={p("स्थिति", "Status")}>
                {["not_started", "in_progress", "on_hold", "correction_required", "completed", "cancelled"].map((s) => (
                  <option key={s} value={s}>{lang === "ne" ? PROC_STATUS_NE[s] : s.replace("_", " ")}</option>
                ))}
              </select>
              <input type="date" className={cn(inputCls, "w-auto py-2 text-[12px]")} defaultValue={d.deadline?.slice(0, 10) ?? ""}
                onChange={(e) => e.target.value && update.mutate({ id: d.id, input: { deadline: e.target.value } },
                  { onSuccess: () => toast(p("म्याद सेट भयो", "Deadline set"), "ok") })}
                aria-label={p("म्याद", "Deadline")} />
            </div>
          </div>

          {/* tabs */}
          <div className="flex flex-wrap gap-2">
            {[["milestones", p("चरणहरू", "Milestones"), d.milestones.length], ["notes", p("टिप्पणी", "Notes"), d.notes.length],
              ["attachments", p("संलग्नक", "Attachments"), d.attachments.length], ["history", p("इतिहास", "History"), d.events.length]].map(([id, l, n]) => (
              <button key={id as string} onClick={() => setTab(id as typeof tab)}
                className={cn("rounded-xl border px-3 py-2 text-[12px] font-semibold transition-all",
                  tab === id ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                {l as string} <span className="font-mono text-[10px] opacity-75">{n as number}</span>
              </button>
            ))}
          </div>

          {tab === "milestones" && (
            <div className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-[var(--line)]">
                {d.milestones.map((m, i) => (
                  <div key={m.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", i > 0 && "border-t border-[var(--line)]",
                    m.status === "done" ? "bg-[color-mix(in_srgb,var(--success)_6%,transparent)]" : m.status === "in_progress" ? "bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]" : "bg-[var(--panel)]")}>
                    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-extrabold",
                      m.status === "done" ? "bg-[var(--success)] text-white" : m.status === "in_progress" ? "grad-fill text-white" : "border border-[var(--line)] text-[var(--ks-muted)]")}>
                      {m.status === "done" ? "✓" : m.milestone_no}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-[12.5px] font-semibold", m.status === "done" ? "text-[var(--ks-muted)] line-through" : "text-[var(--ink)]")}>
                        {lang === "ne" && m.title_ne ? m.title_ne : m.title}
                      </p>
                      <p className="text-[10.5px] text-[var(--ks-muted)]">
                        {m.due_date ? `${p("म्याद", "due")} ${new Date(m.due_date).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}` : ""}
                        {m.completed_at ? ` · ${p("पूरा", "done")} ${new Date(m.completed_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}` : ""}
                        {m.notes ? ` · ${m.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {m.status !== "in_progress" && m.status !== "done" && (
                        <button onClick={() => updateMilestone.mutate({ mid: m.id, input: { status: "in_progress" } })} title={p("सुरु", "Start")}
                          className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-semibold text-[var(--brand-fg)] transition-colors hover:border-[var(--brand)]">
                          {p("सुरु", "Start")}
                        </button>
                      )}
                      {m.status !== "done" && (
                        <button onClick={() => updateMilestone.mutate({ mid: m.id, input: { status: "done" } },
                          { onSuccess: () => toast(p("चरण पूरा भयो", "Milestone completed"), "ok") })} title={p("पूरा", "Done")}
                          className="rounded-lg border border-[color-mix(in_srgb,var(--success)_35%,transparent)] px-2 py-1 text-[10.5px] font-semibold text-[var(--success-fg)] transition-colors hover:border-[var(--success)]">
                          ✓ {p("पूरा", "Done")}
                        </button>
                      )}
                      {m.status === "done" && (
                        <button onClick={() => updateMilestone.mutate({ mid: m.id, input: { status: "pending" } })} title={p("पुनः खोल्नुहोस्", "Reopen")}
                          className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-semibold text-[var(--ks-muted)] transition-colors hover:text-[var(--ink)]">
                          {p("पुनःखोल्नुहोस्", "Reopen")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] p-3">
                <div className="min-w-[180px] flex-1">
                  <Field label={p("नयाँ चरण", "Add milestone")}>
                    <input className={inputCls} value={msTitle} onChange={(e) => setMsTitle(e.target.value)} placeholder={p("चरणको शीर्षक", "Milestone title")} />
                  </Field>
                </div>
                <input type="date" className={cn(inputCls, "w-auto py-2.5 text-[12px]")} value={msDue} onChange={(e) => setMsDue(e.target.value)} aria-label={p("म्याद", "Due date")} />
                <Btn size="sm" variant="soft" icon="arrow" disabled={!msTitle.trim() || addMilestone.isPending}
                  onClick={() => {
                    addMilestone.mutate({ title: msTitle.trim(), due_date: msDue || undefined },
                      { onSuccess: () => { setMsTitle(""); setMsDue(""); toast(p("चरण थपियो", "Milestone added"), "ok"); } });
                  }}>{p("थप्नुहोस्", "Add")}</Btn>
              </div>
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={p("टिप्पणी लेख्नुहोस्…", "Write a note…")} />
                <Btn size="sm" variant="soft" icon="arrow" disabled={!note.trim() || addNote.isPending}
                  onClick={() => addNote.mutate({ note: note.trim() }, { onSuccess: () => { setNote(""); toast(p("टिप्पणी थपियो", "Note added"), "ok"); } })}>
                  {p("थप्नुहोस्", "Add")}
                </Btn>
              </div>
              <ul className="max-h-72 space-y-2 overflow-y-auto thin-scroll pr-1">
                {d.notes.map((n) => (
                  <li key={n.id} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5">
                    <p className="text-[12.5px] leading-snug text-[var(--ink)]">{n.note}</p>
                    <p className="mt-1 text-[10.5px] text-[var(--ks-muted)]">{n.user_name ?? "—"} · {new Date(n.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}</p>
                  </li>
                ))}
                {d.notes.length === 0 && <li className="py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै टिप्पणी छैन।", "No notes yet.")}</li>}
              </ul>
            </div>
          )}

          {tab === "attachments" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" variant="soft" icon="arrow" disabled={uploadAtt.isPending} onClick={() => fileRef.current?.click()}>
                  {uploadAtt.isPending ? p("अपलोड…", "Uploading…") : p("संलग्नक अपलोड", "Upload attachment")}
                </Btn>
                <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.zip"
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadAtt.mutate({ file }, { onSuccess: () => toast(p("संलग्नक थपियो", "Attachment added"), "ok") }); e.target.value = ""; }} />
                <div className="ml-auto flex items-center gap-2">
                  <input type="datetime-local" className={cn(inputCls, "w-auto py-2 text-[12px]")} value={remindAt} onChange={(e) => setRemindAt(e.target.value)} aria-label={p("सम्झना मिति", "Remind at")} />
                  <Btn size="sm" variant="outline" icon="info" disabled={!remindAt || addReminder.isPending}
                    onClick={() => addReminder.mutate({ remind_at: new Date(remindAt).toISOString() },
                      { onSuccess: () => { setRemindAt(""); toast(p("सम्झना मिसिल भयो", "Reminder scheduled"), "ok"); } })}>
                    {p("सम्झना", "Remind")}
                  </Btn>
                </div>
              </div>
              <ul className="max-h-72 space-y-1.5 overflow-y-auto thin-scroll pr-1">
                {d.attachments.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => void downloadProcessFile(a.id, a.file_name)}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]">
                      <Icon n="file-text" className="h-3.5 w-3.5 shrink-0 text-[var(--brand-fg)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold text-[var(--ink)]">{a.file_name}</span>
                        <span className="block truncate text-[10px] text-[var(--ks-muted)]">{(a.size_bytes / 1024).toFixed(0)} KB · {a.uploaded_by_name ?? ""}</span>
                      </span>
                      <Icon n="arrow" className="h-3.5 w-3.5 shrink-0 rotate-90 text-[var(--ks-muted)]" />
                    </button>
                  </li>
                ))}
                {d.attachments.length === 0 && <li className="py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै संलग्नक छैन।", "No attachments yet.")}</li>}
              </ul>
            </div>
          )}

          {tab === "history" && (
            <ol className="relative max-h-80 space-y-3 overflow-y-auto thin-scroll pl-6 pr-1">
              <span className="absolute left-[7px] top-2 bottom-2 w-px bg-[var(--line)]" />
              {d.events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-6 h-3 w-3 rounded-full border-2 border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_30%,transparent)]" />
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5">
                    <p className="text-[12px] font-semibold text-[var(--ink)]">{ev.event_type.replace(/[._]/g, " ")}</p>
                    <p className="mt-0.5 text-[10.5px] text-[var(--ks-muted)]">
                      {ev.user_name ?? "—"} · {new Date(ev.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}
                      {ev.detail && Object.keys(ev.detail).length > 0 ? ` · ${JSON.stringify(ev.detail)}` : ""}
                    </p>
                  </div>
                </li>
              ))}
              {d.events.length === 0 && <li className="py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै इतिहास छैन।", "No history yet.")}</li>}
            </ol>
          )}
        </div>
      )}
    </Modal>
  );
}

function TrackerPage() {
  const { p, lang } = useApp();
  const processesQ = useMyProcesses();
  const processes = processesQ.data ?? [];
  const [createOpen, setCreateOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("प्रक्रिया ट्र्याकर", "Process Tracker")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">
            {p(`${processes.length} सरकारी प्रक्रिया ट्र्याकिङमा`, `${processes.length} government processes being tracked`)}
          </p>
        </div>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setCreateOpen(true)}>{p("नयाँ प्रक्रिया", "New process")}</Btn>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {processesQ.isLoading && <Card className="p-8 text-center text-[13px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</Card>}
        {processes.map((pr, i) => {
          const pct = pr.progress.total > 0 ? Math.round((pr.progress.done / pr.progress.total) * 100) : 0;
          const next = pr.current_milestone_title;
          return (
            <Reveal key={pr.id} d={i * 80} className="min-w-0">
              <Card hover className="min-w-0 cursor-pointer p-5" >
                <button className="w-full min-w-0 text-left" onClick={() => setOpenId(pr.id)}>
                  <div className="flex items-start gap-4">
                    <Ring pct={pct} size={74} color={pct === 100 ? "var(--success)" : "var(--brand)"} label={`${pct}%`} sub={p("पूरा", "done")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate font-display text-[14.5px] font-extrabold text-[var(--ink)]">{pr.title}</h2>
                        <Badge tone={PROC_STATUS_TONE[pr.status] ?? "muted"}>{lang === "ne" ? PROC_STATUS_NE[pr.status] : pr.status.replace("_", " ")}</Badge>
                      </div>
                      <p className="truncate font-mono text-[10.5px] text-[var(--ks-muted)]">{pr.company_name ?? p("कम्पनी छैन", "No company")}</p>
                      <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">
                        {p("अर्को चरण", "Next")}: {lang === "ne" && pr.current_milestone_title_ne ? pr.current_milestone_title_ne : next ?? p("सबै पूरा", "All done")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Meter pct={pct} color={pct === 100 ? "var(--success)" : "var(--brand)"}
                      label={`${pr.progress.done}/${pr.progress.total} ${p("चरण", "milestones")}`}
                      right={pr.deadline ? `${p("म्याद", "due")} ${new Date(pr.deadline).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}` : undefined} />
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {pr.responsible_name && (
                      <li className="flex items-center gap-2 text-[11.5px] text-[var(--ks-muted)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-2)]" />
                        {p("जिम्मेवार", "Assigned to")} {pr.responsible_name}
                      </li>
                    )}
                    {pr.updated_at && (
                      <li className="flex items-center gap-2 text-[11.5px] text-[var(--ks-muted)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
                        {p("अद्यावधिक", "Updated")} {new Date(pr.updated_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}
                      </li>
                    )}
                  </ul>
                </button>
              </Card>
            </Reveal>
          );
        })}
        {!processesQ.isLoading && processes.length === 0 && (
          <Card className="col-span-full flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl grad-fill text-white"><Icon n="clipboard-check" className="h-6 w-6" /></span>
            <p className="font-display text-[15px] font-bold text-[var(--ink)]">{p("कुनै प्रक्रिया ट्र्याक भइरहेको छैन", "No processes being tracked")}</p>
            <p className="max-w-md text-[12.5px] text-[var(--ks-muted)]">
              {p("कम्पनी दर्तादेखि कर, नवीकरण र अदालती प्रक्रियासम्म — चरणबद्ध रूपमा ट्र्याक गर्नुहोस्।",
                "Track company registration, tax, renewals and court processes — step by step.")}
            </p>
            <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setCreateOpen(true)}>{p("पहिलो प्रक्रिया सुरु", "Start your first process")}</Btn>
          </Card>
        )}
      </div>
      {createOpen && <CreateProcessModal open onClose={() => setCreateOpen(false)} />}
      {openId && <ProcessDetailModal processId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ── Notifications (real reminders + urgent compliance + inbox) ─ */
function InboxCard() {
  const { p, lang } = useApp();
  const inboxQ = useMyNotifications(20);
  const markAllRead = useMarkAllNotificationsRead();
  const items: InboxNotification[] = inboxQ.data?.items ?? [];
  const unread = inboxQ.data?.unread ?? 0;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p("प्रणाली सूचना", "System inbox")}</h2>
          <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">
            {p("भुक्तानी प्रमाणीकरण, सदस्यता र अन्य सूचनाहरू", "Payment verification, subscription and other alerts")}
            {unread > 0 && <span className="ml-1.5 font-bold text-[var(--crimson-fg)]">· {unread} {p("नयाँ", "new")}</span>}
          </p>
        </div>
        {unread > 0 && (
          <Btn size="sm" variant="soft" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending}>
            {p("सबै पढिएको चिन्ह लगाउनुहोस्", "Mark all read")}
          </Btn>
        )}
      </div>
      <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto thin-scroll pr-1">
        {items.map((n) => (
          <li key={n.id} className={cn("flex items-start gap-3 rounded-xl border px-3.5 py-3",
            n.read_at ? "border-[var(--line)] bg-[var(--panel)]" : "border-[color-mix(in_srgb,var(--brand)_28%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]")}>
            <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full",
              n.read_at ? "bg-[var(--ks-muted)]" : n.type.includes("payment") || n.type.includes("failed") ? "bg-[var(--crimson)]" : "bg-[var(--success)]")} />
            <div className="min-w-0 flex-1">
              <p className={cn("text-[12.5px] text-[var(--ink)]", !n.read_at && "font-semibold")}>{lang === "ne" ? n.title.ne : n.title.en}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? n.body.ne : n.body.en}</p>
              <p className="mt-1 text-[10px] text-[var(--ks-muted)]">{notifAgo(n.created_at)}</p>
            </div>
          </li>
        ))}
        {items.length === 0 && (
          <li className="rounded-xl border border-dashed border-[var(--line)] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
            {inboxQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै सूचना छैन।", "No notifications yet.")}
          </li>
        )}
      </ul>
    </Card>
  );
}

function NotificationsPage() {
  const { p, lang, toast } = useApp();
  const remindersQ = useReminders();
  const tasksQ = useComplianceTasks();
  const dismiss = useDismissReminder();
  const completeTask = useUpdateComplianceTask();
  const reminders = (remindersQ.data ?? []).filter((r) => r.status === "scheduled");
  const urgent = (tasksQ.data ?? []).filter((t) => t.state === "overdue" || t.state === "due_soon");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सूचना", "Notifications")}</h1>
        <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("म्याद, सम्झना र प्रणाली सूचना", "Deadlines, reminders and system alerts")}</p>
      </div>
      <Reveal>
        <InboxCard />
      </Reveal>
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal>
          <Card className="h-full p-5">
            <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p("म्याद नजिक / ढिलो", "Due soon / overdue")}</h2>
            <ul className="mt-3 space-y-2">
              {urgent.map((t) => (
                <li key={t.id} className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3",
                  t.state === "overdue" ? "border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)]"
                    : "border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_6%,transparent)]")}>
                  <span className={cn("flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl font-display",
                    t.state === "overdue" ? "text-[var(--crimson-fg)]" : "text-[var(--warn-fg)]")}>
                    <span className="text-[13px] font-extrabold leading-none">{Math.abs(t.days_left)}</span>
                    <span className="text-[8px] font-bold uppercase">{p("दिन", "d")}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" && t.title_ne ? t.title_ne : t.title}</p>
                    <p className="truncate text-[10.5px] text-[var(--ks-muted)]">{t.company_name ?? ""} · {new Date(t.due_date).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}</p>
                  </div>
                  <Btn size="sm" variant="soft" onClick={() => completeTask.mutate({ id: t.id, input: { status: "done" } },
                    { onSuccess: () => toast(p("पूरा भयो", "Completed"), "ok") })}>{p("पूरा", "Done")}</Btn>
                </li>
              ))}
              {urgent.length === 0 && (
                <li className="rounded-xl border border-dashed border-[color-mix(in_srgb,var(--success)_35%,var(--line))] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                  {tasksQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै तत्कालका म्याद छैनन्।", "No urgent deadlines.")}
                </li>
              )}
            </ul>
          </Card>
        </Reveal>
        <Reveal d={90}>
          <Card className="h-full p-5">
            <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p("मिसिल गरिएका सम्झना", "Scheduled reminders")}</h2>
            <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto thin-scroll pr-1">
              {reminders.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-fg)]">
                    <Icon n="info" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{r.title}</p>
                    <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                      {p("सम्झना", "remind")} {new Date(r.remind_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}
                      {r.company_name ? ` · ${r.company_name}` : ""}
                    </p>
                  </div>
                  <button onClick={() => dismiss.mutate(r.id)} title={p("हटाउनुहोस्", "Dismiss")}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">
                    <Icon n="close" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
              {reminders.length === 0 && (
                <li className="rounded-xl border border-dashed border-[var(--line)] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                  {remindersQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै सम्झना मिसिल गरिएको छैन।", "No scheduled reminders.")}
                </li>
              )}
            </ul>
          </Card>
        </Reveal>
      </div>
    </div>
  );
}

/* ── Payments history — REAL API data (transactions + invoices) ─ */
function paymentTxnState(t: BillingTxn & Partial<ManualTxnFields>): { label: string; tone: "warn" | "ok" | "risk" } {
  if (t.gateway === "manual") {
    if (t.status === "success") return { label: "Verified", tone: "ok" };
    if (t.status === "failed") return { label: "Rejected", tone: "risk" };
    return t.manual_submitted_at ? { label: "Pending Verification", tone: "warn" } : { label: "Awaiting Transaction ID", tone: "warn" };
  }
  if (t.status === "success") return { label: "Success", tone: "ok" };
  if (t.status === "refunded") return { label: "Refunded", tone: "warn" };
  if (t.status === "failed") return { label: "Failed", tone: "risk" };
  return { label: "Pending", tone: "warn" };
}

function invoiceState(s: BillingInvoice["status"]): { label: string; tone: "warn" | "ok" | "risk" | "muted" } {
  if (s === "paid") return { label: "Paid", tone: "ok" };
  if (s === "overdue") return { label: "Overdue", tone: "risk" };
  if (s === "refunded") return { label: "Refunded", tone: "warn" };
  if (s === "void") return { label: "Void", tone: "muted" };
  return { label: "Unpaid", tone: "warn" };
}

function PaymentsHistoryPage() {
  const { p, lang, navigate } = useApp();
  const txnsQ = useBillingTransactions();
  const invoicesQ = useBillingInvoices();
  const txns = txnsQ.transactions;
  const invoices = invoicesQ.invoices;
  const totalPaid = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.total_npr, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("भुक्तानी इतिहास", "Payments History")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("इनभ्वाइस, रसिद र भुक्तानी स्थिति — खल्ती QR प्रमाणीकरण सहित", "Invoices, receipts and gateway status — including Khalti QR verification")}</p>
        </div>
        <Btn size="sm" variant="outline" icon="timer" onClick={() => { void txnsQ.refetch(); void invoicesQ.refetch(); }}>{p("ताजा", "Refresh")}</Btn>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Reveal><Card className="p-4"><p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("कुल भुक्तानी", "Total paid")}</p><p className="mt-1 font-display text-[20px] font-extrabold text-[var(--ink)]">रु {totalPaid.toLocaleString("en-IN")}</p></Card></Reveal>
        <Reveal d={60}><Card className="p-4"><p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("इनभ्वाइस", "Invoices")}</p><p className="mt-1 font-display text-[20px] font-extrabold text-[var(--ink)]">{invoices.length}</p></Card></Reveal>
        <Reveal d={120}><Card className="p-4"><p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("प्रमाणीकरण बाँकी", "Pending verification")}</p><p className="mt-1 font-display text-[20px] font-extrabold text-[var(--ink)]">{txns.filter((t) => t.status === "pending").length}</p></Card></Reveal>
      </div>

      <Reveal>
        <Card className="overflow-hidden p-0">
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("भुक्तानी अनुरोधहरू", "Payment requests")}</h2>
            <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">{p("प्रत्येक भुक्तानी प्रशासक प्रमाणीकरणपछि मात्र सक्रिय हुन्छ", "Each payment activates only after admin verification")}</p>
          </div>
          <div className="max-h-96 divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
            {txns.map((raw) => {
              const t = raw as BillingTxn & Partial<ManualTxnFields>;
              const st = paymentTxnState(t);
              const isManual = t.gateway === "manual";
              return (
                <div key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-[10px] font-extrabold text-white", isManual ? "bg-[#5C2D91]" : "grad-fill")}>
                    {isManual ? "QR" : (t.gateway || "GW").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">
                      रु {t.amount_npr.toLocaleString("en-IN")}
                      {t.gateway_txn_ref && <span className="ml-1.5 font-mono text-[10.5px] text-[var(--ks-muted)]">{t.gateway_txn_ref}</span>}
                    </p>
                    <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                      {(t as ManualTxnFields).invoice_id ? p("सदस्यता भुक्तानी", "Subscription payment") : p("कागजात भुक्तानी", "Document payment")}
                      {" · "}{new Date(t.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}
                    </p>
                    {t.manual_reject_reason && (
                      <p className="mt-1 rounded-md border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)] px-2 py-1 text-[10px] font-semibold text-[var(--crimson-fg)]">{p("कारण", "Reason")}: {t.manual_reject_reason}</p>
                    )}
                  </div>
                  <Badge tone={st.tone}>{p(st.label === "Verified" ? "प्रमाणित" : st.label === "Rejected" ? "अस्वीकृत" : st.label === "Pending Verification" ? "प्रमाणीकरण बाँकी" : st.label === "Awaiting Transaction ID" ? "Transaction ID बाँकी" : st.label, st.label)}</Badge>
                </div>
              );
            })}
            {txns.length === 0 && (
              <div className="px-5 py-8 text-center text-[12.5px] text-[var(--ks-muted)]">
                {txnsQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै भुक्तानी छैन।", "No payments yet.")}
              </div>
            )}
          </div>
        </Card>
      </Reveal>

      <Reveal d={90}>
        <Card className="overflow-hidden p-0">
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("इनभ्वाइसहरू", "Invoices")}</h2>
          </div>
          <div className="max-h-96 divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
            {invoices.map((inv) => {
              const st = invoiceState(inv.status);
              return (
                <div key={inv.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)]">
                    <Icon n="receipt" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{inv.invoice_no} · रु {inv.total_npr.toLocaleString("en-IN")}</p>
                    <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                      {inv.kind === "document" ? p("कागजात खरिद", "Document purchase") : inv.kind === "subscription" ? p("सदस्यता", "Subscription") : inv.kind}
                      {inv.receipt_no ? ` · ${p("रसिद", "Receipt")} ${inv.receipt_no}` : ""}
                      {inv.paid_at ? ` · ${new Date(inv.paid_at).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB")}` : ""}
                    </p>
                  </div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>
              );
            })}
            {invoices.length === 0 && (
              <div className="px-5 py-8 text-center text-[12.5px] text-[var(--ks-muted)]">
                {invoicesQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै इनभ्वाइस छैन।", "No invoices yet.")}
              </div>
            )}
          </div>
        </Card>
      </Reveal>

      <Reveal d={120}>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-[12.5px] text-[var(--ks-muted)]">{p("योजना अपग्रेड, कुपन र खल्ती QR भुक्तानी बिलिङ पृष्ठमा व्यवस्थापन गरिन्छ।", "Plan upgrades, coupons and Khalti QR payments are managed on the Billing page.")}</p>
          <Btn size="sm" variant="soft" icon="wallet" onClick={() => navigate("/app/billing")}>{p("बिलिङ खोल्नुहोस्", "Open Billing")}</Btn>
        </Card>
      </Reveal>
    </div>
  );
}

/* ── Settings — real profile, security, preferences & sessions ── */
interface SessionRow {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  last_activity_at?: string | null;
  expires_at: string;
  mfa_verified?: boolean;
  current: boolean;
}

function deviceLabel(ua: string | null): string {
  if (!ua) return "Unknown device";
  const os = /Windows/i.test(ua) ? "Windows" : /Mac OS X|Macintosh/i.test(ua) ? "macOS"
    : /Android/i.test(ua) ? "Android" : /iPhone|iPad|iOS/i.test(ua) ? "iOS"
      : /Linux/i.test(ua) ? "Linux" : "Unknown OS";
  const browser = /Edg\//i.test(ua) ? "Edge" : /OPR\//i.test(ua) ? "Opera"
    : /Firefox\//i.test(ua) ? "Firefox" : /Chrome\//i.test(ua) ? "Chrome"
      : /Safari\//i.test(ua) ? "Safari" : "Browser";
  return `${browser} · ${os}`;
}

function SettingsPage() {
  const { p, lang, setLang, theme, setTheme, toast, setLoggedIn, navigate } = useApp();
  const user = useAuthStore((s) => s.user);
  const refreshAuth = useAuthStore((s) => s.refresh);
  const mfaEnabled = useAuthStore((s) => s.mfaEnabled);
  const mfaRequired = useAuthStore((s) => s.mfaRequired);
  const mfaRecoveryRemaining = useAuthStore((s) => s.mfaRecoveryCodesRemaining);
  const idleTimeoutSeconds = useAuthStore((s) => s.idleTimeoutSeconds);

  /* ── profile form ── */
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [accountType, setAccountType] = useState<string>(user?.account_type ?? "individual");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  /* ── password form ── */
  /* must_change_password === 1 → the account has no password yet
     (phone-OTP registration); the API lets the first one be set
     without presenting a current password. */
  const firstPasswordMode = user?.must_change_password === 1;
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const newPwStrength = useMemo(() => passwordStrength(newPw), [newPw]);
  const newPwCheck = useMemo(
    () =>
      validatePasswordClient(newPw, {
        email: user?.email ?? null,
        phone: user?.phone ?? null,
        fullName: fullName.trim() || user?.full_name || null,
      }),
    [newPw, user?.email, user?.phone, fullName, user?.full_name],
  );

  /* ── MFA (TOTP) enrolment / disable ── */
  const [mfaSetupData, setMfaSetupData] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaErr, setMfaErr] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [mfaDisablePw, setMfaDisablePw] = useState("");
  const [mfaDisableCode, setMfaDisableCode] = useState("");

  const startMfaSetup = async () => {
    setMfaErr(null);
    setMfaBusy(true);
    try {
      const data = await useAuthStore.getState().mfaSetup();
      setMfaSetupData({ secret: data.secret, otpauth_uri: data.otpauth_uri });
      setMfaCode("");
    } catch (e) {
      setMfaErr(e instanceof Error ? e.message : p("MFA सेटअप सुरु गर्न असफल भयो।", "Could not start MFA setup."));
    } finally {
      setMfaBusy(false);
    }
  };

  const confirmMfaSetup = async () => {
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      setMfaErr(p("६ अंकको Authenticator कोड लेख्नुहोस्।", "Enter the 6-digit authenticator code."));
      return;
    }
    setMfaErr(null);
    setMfaBusy(true);
    try {
      const res = await useAuthStore.getState().mfaEnable(mfaCode.trim());
      setRecoveryCodes(res.recovery_codes);
      setMfaSetupData(null);
      setMfaCode("");
      toast(p("दुई-चरणीय प्रमाणीकरण सक्रिय भयो।", "Two-factor authentication is now enabled."));
    } catch (e) {
      setMfaErr(e instanceof Error ? e.message : p("MFA सक्रिय गर्न असफल भयो।", "Could not enable MFA."));
    } finally {
      setMfaBusy(false);
    }
  };

  const disableMfa = async () => {
    if (!mfaDisableCode.trim()) {
      setMfaErr(p("हालको प्रमाणीकरण कोड लेख्नुहोस्।", "Enter a current authenticator or recovery code."));
      return;
    }
    setMfaErr(null);
    setMfaBusy(true);
    try {
      await useAuthStore.getState().mfaDisable(firstPasswordMode ? undefined : mfaDisablePw, mfaDisableCode.trim());
      setMfaDisablePw("");
      setMfaDisableCode("");
      setRecoveryCodes(null);
      toast(p("दुई-चरणीय प्रमाणीकरण बन्द भयो।", "Two-factor authentication was disabled."));
    } catch (e) {
      setMfaErr(e instanceof Error ? e.message : p("MFA बन्द गर्न असफल भयो।", "Could not disable MFA."));
    } finally {
      setMfaBusy(false);
    }
  };

  const logoutEverywhere = async () => {
    try {
      await useAuthStore.getState().logoutAll();
    } finally {
      setLoggedIn(false);
      navigate("/auth");
    }
  };

  /* ── active sessions ── */
  const sessionsQ = useQuery({
    queryKey: ["auth-sessions"],
    queryFn: async () => (await api.get<SessionRow[]>("/auth/sessions")).data,
    retry: 1,
  });
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const saveProfile = async () => {
    setProfileErr(null);
    const name = fullName.trim();
    if (name.length < 2) { setProfileErr(p("कृपया पूरा नाम राख्नुहोस्।", "Please enter your full name.")); return; }
    if (phone && !/^(97|98)\d{8}$/.test(phone.trim())) {
      setProfileErr(p("मान्य नेपाली मोबाइल नम्बर (९७/९८ बाट सुरु हुने १० अंक) राख्नुहोस्।", "Enter a valid Nepali mobile number (10 digits starting with 97/98)."));
      return;
    }
    setProfileBusy(true);
    try {
      /* only send the phone when it actually changed — a PATCH with an
         unchanged phone would otherwise flag it for re-verification */
      const phoneChanged = (phone.trim() || null) !== (user?.phone ?? null);
      await api.patch("/auth/me", {
        full_name: name,
        ...(phoneChanged ? { phone: phone.trim() || null } : {}),
        account_type: accountType,
        locale: lang,
      });
      await refreshAuth();
      toast(p("प्रोफाइल सुरक्षित भयो।", "Profile saved."));
    } catch (e) {
      setProfileErr(e instanceof Error ? e.message : p("सुरक्षित गर्न असफल भयो।", "Could not save your profile."));
    } finally {
      setProfileBusy(false);
    }
  };

  const changePassword = async () => {
    setPwErr(null);
    if (newPw.length < MIN_PASSWORD_LENGTH) {
      setPwErr(p(`नयाँ पासवर्ड कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षरको हुनुपर्छ।`, `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`));
      return;
    }
    if (!newPwCheck.valid) {
      setPwErr(p(newPwCheck.errorsNe[0] ?? "पासवर्ड नीति पूरा भएन।", newPwCheck.errors[0] ?? "Password does not meet the security policy."));
      return;
    }
    if (newPw !== confirmPw) { setPwErr(p("नयाँ पासवर्ड र पुष्टि मिलेन।", "New password and confirmation do not match.")); return; }
    if (!firstPasswordMode && !currentPw) { setPwErr(p("हालको पासवर्ड आवश्यक छ।", "Your current password is required.")); return; }
    setPwBusy(true);
    try {
      await api.post("/auth/change-password", {
        ...(firstPasswordMode ? {} : { current_password: currentPw }),
        new_password: newPw,
      }, { skipUnauthorizedEvent: true });
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      await refreshAuth();
      await sessionsQ.refetch();
      toast(p("पासवर्ड परिवर्तन भयो — अन्य सेसनहरू स्वतः बन्द भए।", "Password changed — other sessions were signed out."));
    } catch (e) {
      setPwErr(e instanceof Error ? e.message : p("पासवर्ड परिवर्तन असफल भयो।", "Could not change your password."));
    } finally {
      setPwBusy(false);
    }
  };

  const revokeSession = async (id: string) => {
    setRevokeId(id);
    try {
      await api.del(`/auth/sessions/${id}`);
      await sessionsQ.refetch();
      toast(p("सेसन बन्द गरियो।", "Session revoked."));
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सेसन बन्द गर्न असफल भयो।", "Could not revoke the session."), "warn");
    } finally {
      setRevokeId(null);
    }
  };

  const sessions = sessionsQ.data ?? [];
  const errCls = "rounded-xl border border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_7%,transparent)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--crimson-fg)]";
  const sect = (ic: string, ne: string, en: string) => (
    <div className="mb-4 flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl grad-fill text-white"><Icon n={ic} className="h-4 w-4" /></span>
      <div>
        <h2 className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p(ne, en)}</h2>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सेटिङ", "Settings")}</h1>
        <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("प्रोफाइल, सुरक्षा, भाषा र सक्रिय सेसन व्यवस्थापन", "Profile, security, language and active sessions")}</p>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* ── Profile ── */}
        <Reveal>
          <Card className="p-5">
            {sect("user-check", "प्रोफाइल", "Profile")}
            <div className="space-y-3.5">
              <Field label={p("पूरा नाम", "Full name")} required>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} placeholder={p("नाम थापा", "Ram Thapa")} maxLength={120} />
              </Field>
              <Field label={p("मोबाइल नम्बर", "Mobile number")}
                hint={p("९७/९८ बाट सुरु हुने १० अंकको नेपाली नम्बर। परिवर्तन गरेपछि पुनः प्रमाणीकरण आवश्यक हुन्छ।", "10-digit Nepali number starting with 97/98. Changing it requires re-verification.")}>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="98XXXXXXXX" inputMode="tel" maxLength={14} />
                {user?.phone_verified_at && user.phone && (
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]"><Icon n="check" className="h-3.5 w-3.5" />{p("प्रमाणित", "Verified")}</span>
                )}
              </Field>
              <Field label={p("खाता प्रकार", "Account type")}>
                <select value={accountType} onChange={(e) => setAccountType(e.target.value)} className={inputCls}>
                  {Object.entries(ACCOUNT_TYPE_LABEL).map(([slug, l]) => (
                    <option key={slug} value={slug}>{p(l[0], l[1])}</option>
                  ))}
                </select>
              </Field>
              <Field label={p("इमेल", "Email")}>
                <input value={user?.email ?? p("सेट गरिएको छैन", "Not set")} readOnly disabled className={cn(inputCls, "opacity-70")} />
                {user?.email && user.email_verified_at && (
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]"><Icon n="check" className="h-3.5 w-3.5" />{p("प्रमाणित", "Verified")}</span>
                )}
              </Field>
              {profileErr && <p className={errCls}>{profileErr}</p>}
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-[var(--ks-muted)]">{p("इमेल परिवर्तन गर्न सहयोगका लागि सम्पर्क गर्नुहोस्।", "To change your email, contact support.")}</p>
                <Btn size="sm" variant="primary" icon="check" onClick={() => void saveProfile()} disabled={profileBusy}>
                  {profileBusy ? p("सुरक्षित हुँदै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
                </Btn>
              </div>
            </div>
          </Card>
        </Reveal>

        {/* ── Security ── */}
        <Reveal d={70}>
          <Card className="p-5">
            {sect("lock", "सुरक्षा", "Security")}
            {firstPasswordMode && (
              <p className="mb-3.5 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ks-muted)]">
                {p("तपाईंको खातामा अझै पासवर्ड छैन (फोन OTP बाट दर्ता)। पहिलो पासवर्ड राख्नुहोस्।",
                  "Your account has no password yet (registered via phone OTP). Set your first password.")}
              </p>
            )}
            <div className="space-y-3.5">
              {!firstPasswordMode && (
                <Field label={p("हालको पासवर्ड", "Current password")} required>
                  <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} className={inputCls} placeholder="••••••••" autoComplete="current-password" />
                </Field>
              )}
              <Field label={p("नयाँ पासवर्ड", "New password")} required
                hint={newPw.length > 0
                  ? `${p(newPwStrength.labelNe, newPwStrength.labelEn)} · ${p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर`, `minimum ${MIN_PASSWORD_LENGTH} characters`)}`
                  : p(`कम्तीमा ${MIN_PASSWORD_LENGTH} अक्षर — लामो वाक्यांश पनि राम्रो हुन्छ, पुरानै पासवर्ड दोहोर्याउनु हुँदैन।`, `At least ${MIN_PASSWORD_LENGTH} characters — a long passphrase works well; reuse is blocked.`)}>
                <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} placeholder="••••••••" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} />
                {newPw.length > 0 && (
                  <>
                    <div className="mt-2 flex gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-300"
                          style={{ background: i < newPwStrength.score ? ["var(--crimson)", "var(--warn)", "var(--brand)", "var(--success)"][Math.min(3, newPwStrength.score - 1)] : "color-mix(in srgb, var(--ks-muted) 22%, transparent)" }} />
                      ))}
                    </div>
                    {!newPwCheck.valid && (
                      <p className="mt-1.5 text-[11px] font-medium text-[var(--crimson-fg)]">{p(newPwCheck.errorsNe[0], newPwCheck.errors[0])}</p>
                    )}
                  </>
                )}
              </Field>
              <Field label={p("नयाँ पासवर्ड पुष्टि", "Confirm new password")} required>
                <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className={inputCls} placeholder="••••••••" autoComplete="new-password" />
                {confirmPw.length > 0 && confirmPw !== newPw && (
                  <p className="mt-1.5 text-[11px] font-medium text-[var(--crimson-fg)]">{p("पासवर्ड र पुष्टि मिलेन।", "Passwords do not match yet.")}</p>
                )}
              </Field>
              {pwErr && <p className={errCls}>{pwErr}</p>}
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-[var(--ks-muted)]">{p("परिवर्तनपछि अन्य सबै सेसन स्वतः बन्द हुन्छन्।", "All other sessions are signed out after a change.")}</p>
                <Btn size="sm" variant="primary" icon="shield-check" onClick={() => void changePassword()} disabled={pwBusy}>
                  {pwBusy ? p("परिवर्तन हुँदै…", "Updating…") : p("पासवर्ड परिवर्तन", "Update password")}
                </Btn>
              </div>
            </div>
          </Card>
        </Reveal>

        {/* ── Two-factor authentication (TOTP) ── */}
        <Reveal d={85}>
          <Card className="p-5">
            {sect("shield-check", "दुई-चरणीय प्रमाणीकरण (MFA)", "Two-factor authentication (MFA)")}
            <div className="space-y-3.5">
              {mfaRequired && !mfaEnabled && (
                <p className="rounded-xl border border-dashed border-[color-mix(in_srgb,var(--warn)_40%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ink-soft)]">
                  {p("संगठनको नीतिअनुसार कर्मचारी खाताका लागि MFA अनिवार्य छ। कृपया अहिले नै सेटअप गर्नुहोस्।",
                    "Organisation policy requires MFA for staff accounts. Please set it up now.")}
                </p>
              )}

              {recoveryCodes && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--success)_40%,var(--line))] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] p-3.5">
                  <p className="text-[12px] font-bold text-[var(--ink)]">
                    {p("रिकभरी कोडहरू — यी केवल एक पटक देखाइन्छ। सुरक्षित ठाउँमा राख्नुहोस्।", "Recovery codes — shown only once. Store them somewhere safe.")}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[12px] text-[var(--ink-soft)]">
                    {recoveryCodes.map((code) => (
                      <span key={code} className="rounded-md border border-[var(--line)] bg-[var(--panel-solid)] px-2 py-1 text-center">{code}</span>
                    ))}
                  </div>
                  <Btn size="sm" variant="soft" className="mt-2.5" onClick={() => setRecoveryCodes(null)}>
                    {p("मैले सुरक्षित राखें", "I have saved these")}
                  </Btn>
                </div>
              )}

              {!mfaEnabled && !recoveryCodes && !mfaSetupData && (
                <>
                  <p className="text-[12px] leading-relaxed text-[var(--ks-muted)]">
                    {p("Authenticator एप (Google Authenticator, Authy, Ente Auth आदि) प्रयोग गरी लगइनमा थप सुरक्षा थप्नुहोस्।",
                      "Add a second step to sign-in using an authenticator app (Google Authenticator, Authy, Ente Auth, etc.).")}
                  </p>
                  <Btn size="sm" variant="primary" icon="shield-check" onClick={() => void startMfaSetup()} disabled={mfaBusy}>
                    {mfaBusy ? p("सेटअप हुँदै…", "Preparing…") : p("MFA सेटअप सुरु गर्नुहोस्", "Set up MFA")}
                  </Btn>
                </>
              )}

              {!mfaEnabled && mfaSetupData && (
                <>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                    <p className="text-[11.5px] font-semibold text-[var(--ink-soft)]">
                      {p("१. यो गोप्य कुञ्जी Authenticator एपमा थप्नुहोस् (समय-आधारित, ६ अंक):", "1. Add this secret key to your authenticator app (time-based, 6 digits):")}
                    </p>
                    <code className="mt-2 block select-all break-all rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] px-2.5 py-2 font-mono text-[12.5px] tracking-wider text-[var(--ink)]">
                      {mfaSetupData.secret}
                    </code>
                    <a href={mfaSetupData.otpauth_uri}
                      className="mt-2 inline-block break-all text-[10.5px] font-medium text-[var(--brand-fg)] hover:underline">
                      {p("एपमा सिधै खोल्नुहोस् (otpauth लिंक)", "Open directly in an app (otpauth link)")}
                    </a>
                  </div>
                  <Field label={p("२. एपमा देखिएको ६ अंकको कोड", "2. 6-digit code from the app")} required>
                    <input value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code"
                      maxLength={6} placeholder="123456" className={cn(inputCls, "font-mono tracking-[0.2em]")} />
                  </Field>
                  {mfaErr && <p className={errCls}>{mfaErr}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <button type="button" onClick={() => { setMfaSetupData(null); setMfaCode(""); setMfaErr(null); }}
                      className="text-[11.5px] font-semibold text-[var(--ks-muted)] hover:text-[var(--ink)]">
                      {p("रद्द गर्नुहोस्", "Cancel")}
                    </button>
                    <Btn size="sm" variant="primary" icon="check" onClick={() => void confirmMfaSetup()} disabled={mfaBusy || mfaCode.trim().length !== 6}>
                      {mfaBusy ? p("जाँचिँदै…", "Verifying…") : p("MFA सक्रिय गर्नुहोस्", "Enable MFA")}
                    </Btn>
                  </div>
                </>
              )}

              {mfaEnabled && (
                <>
                  <p className="rounded-xl border border-[color-mix(in_srgb,var(--success)_35%,var(--line))] bg-[color-mix(in_srgb,var(--success)_6%,transparent)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--ink-soft)]">
                    {p(`MFA सक्रिय छ · बाँकी रिकभरी कोड: ${mfaRecoveryRemaining}`, `MFA is enabled · recovery codes remaining: ${mfaRecoveryRemaining}`)}
                  </p>
                  <Field label={p("बन्द गर्न — प्रमाणीकरण कोड वा रिकभरी कोड", "To disable — authenticator or recovery code")}>
                    <input value={mfaDisableCode} onChange={(e) => setMfaDisableCode(e.target.value)} placeholder="123456" autoComplete="one-time-code"
                      className={cn(inputCls, "font-mono tracking-[0.14em]")} />
                  </Field>
                  {!firstPasswordMode && (
                    <Field label={p("हालको पासवर्ड", "Current password")}>
                      <input type="password" value={mfaDisablePw} onChange={(e) => setMfaDisablePw(e.target.value)} placeholder="••••••••"
                        autoComplete="current-password" className={inputCls} />
                    </Field>
                  )}
                  {mfaErr && <p className={errCls}>{mfaErr}</p>}
                  <Btn size="sm" variant="soft" icon="close" onClick={() => void disableMfa()} disabled={mfaBusy || !mfaDisableCode.trim() || (!firstPasswordMode && !mfaDisablePw)}>
                    {mfaBusy ? p("बन्द हुँदै…", "Disabling…") : p("MFA बन्द गर्नुहोस्", "Disable MFA")}
                  </Btn>
                </>
              )}
            </div>
          </Card>
        </Reveal>

        {/* ── Preferences ── */}
        <Reveal d={100}>
          <Card className="p-5">
            {sect("pen", "प्राथमिकता", "Preferences")}
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">{p("भाषा", "Language")}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {([["en", "English"], ["ne", "नेपाली"]] as const).map(([code, label]) => (
                    <button key={code} onClick={() => setLang(code)}
                      className={cn("rounded-xl border px-4 py-3 font-display text-[13px] font-bold transition-all duration-300",
                        lang === code
                          ? "border-transparent grad-fill text-white shadow-[0_14px_30px_-16px_var(--shadow-a)]"
                          : "border-[var(--line)] bg-[var(--panel)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] hover:text-[var(--ink)]")}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">{p("थिम", "Theme")}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {([["light", p("उज्यालो", "Light"), "sun"], ["dark", p("अँध्यारो", "Dark"), "moon"]] as const).map(([mode, label, ic]) => (
                    <button key={mode} onClick={() => setTheme(mode)}
                      className={cn("flex items-center justify-center gap-2 rounded-xl border px-4 py-3 font-display text-[13px] font-bold transition-all duration-300",
                        theme === mode
                          ? "border-transparent grad-fill text-white shadow-[0_14px_30px_-16px_var(--shadow-a)]"
                          : "border-[var(--line)] bg-[var(--panel)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--brand)_40%,var(--line))] hover:text-[var(--ink)]")}>
                      <Icon n={ic} className="h-4 w-4" />{label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </Reveal>

        {/* ── Active sessions ── */}
        <Reveal d={130}>
          <Card className="p-5">
            {sect("shield-check", "सक्रिय सेसन", "Active sessions")}
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
              {p(`तपाईंको खातामा हाल सक्रिय लगइनहरू। ${Math.round(idleTimeoutSeconds / 60) || 3} मिनेट निष्क्रिय रहेमा सुरक्षाका लागि स्वतः लगआउट हुन्छ। अनावश्यक सेसन तुरुन्तै बन्द गर्न सक्नुहुन्छ।`,
                `Devices currently signed in to your account. Sessions sign out automatically after ${idleTimeoutSeconds} seconds (${Math.max(1, Math.round(idleTimeoutSeconds / 60))} min) of inactivity. Revoke any device you don't recognise.`)}
            </p>
            <div className="mb-3">
              <Btn size="sm" variant="soft" icon="lock" onClick={() => void logoutEverywhere()}>
                {p("सबै यन्त्रबाट लगआउट गर्नुहोस्", "Log out of all devices")}
              </Btn>
            </div>
            <ul className="max-h-72 space-y-2 overflow-y-auto thin-scroll pr-1">
              {sessionsQ.isLoading && <li className="px-3 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</li>}
              {sessions.map((s) => (
                <li key={s.id} className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3",
                  s.current ? "border-[color-mix(in_srgb,var(--brand)_30%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)]" : "border-[var(--line)] bg-[var(--panel)]")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] text-[var(--brand-fg)]">
                    <Icon n={s.current ? "user-check" : "gauge"} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[12.5px] font-bold text-[var(--ink)]">
                      {deviceLabel(s.user_agent)}
                      {s.current && <span className="ml-2 rounded-full bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-[var(--brand-fg)]">{p("यो यन्त्र", "Current")}</span>}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--ks-muted)]">
                      {s.ip_address ?? "—"} · {new Date(s.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    <p className="mt-0.5 truncate text-[10.5px] text-[var(--ks-muted)]">
                      {p("अन्तिम सक्रियता", "Last active")}:{" "}
                      {s.current
                        ? p("अहिले", "now")
                        : s.last_activity_at
                          ? new Date(s.last_activity_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB", { dateStyle: "medium", timeStyle: "short" })
                          : "—"}
                    </p>
                  </div>
                  {!s.current && (
                    <Btn size="sm" variant="soft" onClick={() => void revokeSession(s.id)} disabled={revokeId === s.id}>
                      {revokeId === s.id ? p("बन्द हुँदै…", "Revoking…") : p("बन्द गर्नुहोस्", "Revoke")}
                    </Btn>
                  )}
                </li>
              ))}
              {!sessionsQ.isLoading && sessions.length === 0 && (
                <li className="rounded-xl border border-dashed border-[var(--line)] px-4 py-6 text-center text-[12.5px] text-[var(--ks-muted)]">
                  {p("कुनै सक्रिय सेसन भेटिएन।", "No active sessions found.")}
                </li>
              )}
            </ul>
          </Card>
        </Reveal>
      </div>
    </div>
  );
}

function SimplePage({ id }: { id: string }) {
  const { p, toast } = useApp();
  const cfg: Record<string, { t: string[]; s: string[]; icon: string; blocks: string[][] }> = {
    support: { t: ["Support", "सहायता"], s: ["Chat, tickets and the knowledge base", "च्याट, टिकट र ज्ञान केन्द्र"], icon: "handshake", blocks: [["Open a ticket", "टिकट खोल्नुहोस्"], ["Knowledge base · 240 articles", "ज्ञान केन्द्र · २४० लेख"], ["WhatsApp support · 1660-01-XXXXX", "ह्वाट्सएप सहायता"], ["Book a call with a partner advocate", "साझेदार अधिवक्तासँग कल बुक"]] },
  };
  const c = cfg[id] ?? cfg.support;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p(c.t[1], c.t[0])}</h1>
        <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p(c.s[1], c.s[0])}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {c.blocks.map((b, i) => (
          <Reveal key={i} d={i * 70}>
            <Card hover className="group flex h-full items-center gap-4 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--brand-fg)] transition-all duration-300 group-hover:grad-fill group-hover:text-white">
                <Icon n={c.icon} className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[13px] font-bold text-[var(--ink)]">{p(b[1], b[0])}</p>
                <p className="mt-0.5 text-[11px] text-[var(--ks-muted)]">{p("अन्तिम प्रयोग २ दिन अघि", "Last used 2 days ago")}</p>
              </div>
              <Btn size="sm" variant="soft" onClick={() => toast(p("खोलियो", "Opened"), "info")}>{p("खोल्नुहोस्", "Open")}</Btn>
            </Card>
          </Reveal>
        ))}
      </div>
      <Reveal d={120}>
        <Card className="p-5">
          <p className="font-display text-[13.5px] font-bold text-[var(--ink)]">{p("प्रोटोटाइप नोट", "Prototype note")}</p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ks-muted)]">
            {p("यो पृष्ठ पूर्ण कार्यान्वयनका लागि तयार ढाँचा हो — डाटा एपियाईबाट जोड्दा प्रत्येक कार्ड तालिका/फारममा विस्तार हुन्छ।",
              "This page is the production-ready shell — wire it to the API and each card expands into a full table or form.")}
          </p>
        </Card>
      </Reveal>
    </div>
  );
}

/* ── Mobile bottom tab bar ──────────────────────────────────── */
function BottomTabs({ active, go }: { active: string; go: (id: string) => void }) {
  const items = [["", "home"], ["documents", "file-stack"], ["wizard", "sparkles"], ["companies", "building"], ["settings", "pen"]] as const;
  const { p } = useApp();
  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--panel-solid)_94%,transparent)] px-2 pb-1.5 pt-2 backdrop-blur-xl lg:hidden">
      <div className="flex items-end justify-around">
        {items.map(([id, ic], i) => {
          const fab = i === 2;
          const on = active === id;
          return (
            <button key={id || "home"} onClick={() => go(id)} aria-label={id || "home"}
              className={cn("flex flex-col items-center gap-1 px-2", fab && "-mt-6")}>
              <span className={cn("flex items-center justify-center rounded-full transition-all duration-300",
                fab ? "h-13 w-13 grad-fill text-white shadow-[0_14px_30px_-12px_var(--shadow-a)]" : on ? "text-[var(--brand-fg)]" : "text-[var(--ks-muted)]")}
                style={fab ? { height: 52, width: 52 } : { height: 30, width: 30 }}>
                <Icon n={ic} className={fab ? "h-6 w-6" : "h-[19px] w-[19px]"} />
              </span>
              {!fab && <span className={cn("text-[9.5px] font-semibold", on ? "text-[var(--brand-fg)]" : "text-[var(--ks-muted)]")}>
                {id === "" ? p("गृह", "Home") : id === "documents" ? p("कागजात", "Docs") : id === "companies" ? p("कम्पनी", "Companies") : p("प्रोफाइल", "Profile")}
              </span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Shell ──────────────────────────────────────────────────── */
export default function Dashboard() {
  const { route, navigate, loggedIn, p, toast } = useApp();
  const authStatus = useAuthStore((s) => s.status);
  /* /auth/me carries the role list on the user object (user.roles) */
  const isStaff = useAuthStore((s) => (s.user?.roles ?? []).some((r) => r !== "customer"));
  const active = route.parts[1] ?? "";
  const [menu, setMenu] = useState(false);
  const isLg = useMediaQuery("(min-width: 1024px)");
  const [collapsed, setCollapsed] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem("ks-sidebar") === "1");
  useEffect(() => { localStorage.setItem("ks-sidebar", collapsed ? "1" : "0"); }, [collapsed]);

  useEffect(() => {
    if (!loggedIn) navigate("/auth");
  }, [loggedIn, navigate]);

  /* real session gate — redirect once the cookie session is confirmed gone */
  useEffect(() => {
    if (authStatus === "unauthenticated") navigate("/auth");
  }, [authStatus, navigate]);

  /* retired route — the company-type selection dashboard was removed;
     stale links/bookmarks land back on the overview. The auth gate is
     honoured in the same pass so the two redirects never race (the
     retire redirect must not overwrite a pending /auth bounce). */
  useEffect(() => {
    if (active !== "company-type") return;
    navigate(!loggedIn || authStatus === "unauthenticated" ? "/auth" : "/app");
  }, [active, loggedIn, authStatus, navigate]);

  /* console isolation — staff accounts live in the Admin Console only.
     A staff session that lands on the visitor dashboard is sent straight
     back; the two consoles are never interchangeable. */
  useEffect(() => {
    if (authStatus === "authenticated" && isStaff) {
      toast(p("कर्मचारी खाता — प्रशासन कन्सोलमा पठाइयो", "Staff account — taking you to the Admin Console"), "info");
      navigate("/admin");
    }
  }, [authStatus, isStaff, navigate, toast, p]);

  const sidebarW = isLg ? (collapsed ? 76 : 264) : 0;

  const go = (id: string) => navigate(id ? `/app/${id}` : "/app");

  const body = useMemo(() => {
    if (active === "editor") return <EditorRoute />;
    switch (active) {
      case "wizard": return <Wizard />;
      case "companies": return <Companies />;
      case "billing": return <Billing />;
      case "documents": return <DocumentsPage />;
      case "tracker": return <TrackerPage />;
      case "notifications": return <NotificationsPage />;
      case "payments": return <PaymentsHistoryPage />;
      case "settings": return <SettingsPage />;
      case "": return <Overview go={go} />;
      /* only Support still uses the shell; stale ids (removed pages like
         templates/team) land on the overview instead of a wrong shell */
      default: return active === "support" ? <SimplePage id="support" /> : <Overview go={go} />;
    }
  }, [active, route.parts[1], p]);

  if (authStatus === "unauthenticated") return null;

  return (
    <Page id="app">
      <Sidebar active={active} go={go} open={menu} setOpen={setMenu} collapsed={collapsed} toggle={() => setCollapsed((c) => !c)} />
      <div className="transition-[padding] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" style={{ paddingLeft: sidebarW }}>
        <Topbar onMenu={() => setMenu(true)} go={go} />
        <main className="mx-auto w-[min(1440px,calc(100%-1.5rem))] pb-28 pt-5 lg:pb-10">
          <div key={active} className="anim-fade">{body}</div>
        </main>
      </div>
      <BottomTabs active={active} go={go} />
    </Page>
  );
}
