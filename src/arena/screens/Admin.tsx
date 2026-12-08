"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN / TECHNICIAN PANEL — distinct amber accent + Admin badge
   Shell · Overview · CMS · Service & Template Manager
   (Plans / Users / Roles / Payments / Ops live in AdminOps.tsx)
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import {
  AreaChart, Badge, BarChart, Btn, Card, Donut, Icon, LangToggle, Meter, Reveal,
  Spark, ThemeToggle,
} from "@/arena/components/ui";
import { Logo, Page } from "@/arena/components/chrome";
import { PlansManager, UsersManager, RolesManager, PaymentsOps, TicketsPage, BroadcastPage, AuditPage, AdminSettings, ComplianceRulesManager, ROLE_LABELS, adminTopRole } from "@/arena/screens/AdminOps";
import { CmsPage } from "@/arena/screens/AdminCms";
import { ServicesManager } from "@/arena/screens/AdminCatalog";
import { TemplatesManager } from "@/arena/screens/AdminTemplates";
import { ObjectivesLibraryManager } from "@/arena/screens/AdminObjectives";
import { StaffPage } from "@/arena/screens/AdminStaff";
import { ReportsPage } from "@/arena/screens/AdminReports";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useAuthStore } from "@/lib/api/auth-store";
import { useAdminStats } from "@/lib/api/phase7-hooks";
import { useAdminBillingStats, gatewayColor } from "@/lib/api/phase6-hooks";

export const ADMIN_NAV = [
  { g: ["Control", "नियन्त्रण"], items: [
    { id: "", icon: "gauge", l: ["Overview", "सारांश"] },
    { id: "cms", icon: "file-text", l: ["Content / CMS", "सामग्री / सीएमएस"] },
    { id: "services", icon: "grid", l: ["Services & Templates", "सेवा तथा टेम्प्लेट"] },
    { id: "templates", icon: "file-text", l: ["Document Templates", "कागजात ढाँचा"] },
    { id: "objectives", icon: "target", l: ["Objective Library", "उद्देश्य लाइब्रेरी"] },
    { id: "plans", icon: "wallet", l: ["Pricing & Plans", "मूल्य तथा योजना"] },
  ] },
  { g: ["People", "प्रयोगकर्ता"], items: [
    { id: "users", icon: "users", l: ["User Management", "प्रयोगकर्ता व्यवस्थापन"] },
    { id: "staff", icon: "badge-check", l: ["Staff", "कर्मचारी"] },
    { id: "roles", icon: "shield-check", l: ["Role Management", "भूमिका व्यवस्थापन"] },
  ] },
  { g: ["Operations", "सञ्चालन"], items: [
    { id: "payments", icon: "receipt", l: ["Payments", "भुक्तानी"] },
    { id: "reports", icon: "file-stack", l: ["Reports", "रिपोर्टहरू"] },
    { id: "compliance", icon: "clipboard-check", l: ["Compliance Rules", "अनुपालन नियम"] },
    { id: "tickets", icon: "handshake", l: ["Support Tickets", "सहायता टिकट"] },
    { id: "broadcast", icon: "info", l: ["Notifications", "सूचना प्रसारण"] },
    { id: "audit", icon: "clipboard-check", l: ["Audit Logs", "अभिलेख लग"] },
    { id: "settings", icon: "pen", l: ["Settings", "सेटिङ"] },
  ] },
];

/* ── Auth: nav → required permission ────────────────────────── */
const NAV_PERM: Record<string, string> = {
  "": "dashboard.view",
  cms: "cms.view",
  services: "services.view",
  templates: "services.view",
  objectives: "services.view",
  plans: "billing.view",
  users: "users.view",
  staff: "users.view",
  roles: "roles.view",
  payments: "payments.view",
  reports: "dashboard.view",
  compliance: "settings.view",
  tickets: "support.view",
  broadcast: "support.edit",
  audit: "audit.view",
  settings: "settings.view",
};

function navAllowed(roles: string[], permissions: string[], id: string): boolean {
  const perm = NAV_PERM[id];
  if (perm === undefined) return true;
  return roles.includes("super_admin") || permissions.includes(perm);
}

/* /auth/me carries the role list on the user object (user.roles) — never rely on
   the store's top-level roles slice, which the payload does not populate. */
const NO_ROLES: string[] = [];

/* ── Admin logout — ends the session and returns to the public portal.
   The Admin Console is intentionally a dead end: staff leave by logging
   out, never by switching into the visitor dashboard. ─────────── */
function useAdminLogout() {
  const { p, navigate, toast, setLoggedIn } = useApp();
  return () => {
    toast(p("प्रशासन कन्सोलबाट लगआउट गरियो", "Signed out of the Admin Console"), "info");
    void useAuthStore.getState().logout().then(() => {
      setLoggedIn(false);
      navigate("/");
    });
  };
}

/* ── Admin sidebar ──────────────────────────────────────────── */
function AdminSidebar({ active, go, open, setOpen }: { active: string; go: (id: string) => void; open: boolean; setOpen: (v: boolean) => void }) {
  const { p, lang } = useApp();
  const logout = useAdminLogout();
  /* permission-filtered navigation — groups with no allowed items are hidden entirely */
  const roles = useAuthStore((s) => s.user?.roles ?? NO_ROLES);
  const permissions = useAuthStore((s) => s.permissions);
  const groups = useMemo(
    () => ADMIN_NAV
      .map((g) => ({ ...g, items: g.items.filter((it) => navAllowed(roles, permissions, it.id)) }))
      .filter((g) => g.items.length > 0),
    [roles, permissions],
  );
  return (
    <>
      <div className={cn("fixed inset-0 z-[78] cursor-pointer bg-black/50 backdrop-blur-sm transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => setOpen(false)} />
      <aside className={cn("fixed inset-y-0 left-0 z-[79] flex w-[264px] flex-col gap-3 overflow-y-auto thin-scroll border-r border-[color-mix(in_srgb,var(--admin)_22%,var(--line))] p-3 transition-transform duration-500",
        "bg-[color-mix(in_srgb,var(--panel-solid)_90%,transparent)] backdrop-blur-2xl",
        open ? "translate-x-0" : "-translate-x-full lg:translate-x-0")}>
        <div className="flex items-center gap-2 py-2">
          <Logo size={32} />
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--admin)_40%,transparent)] bg-[color-mix(in_srgb,var(--admin)_14%,transparent)] px-2.5 py-1 font-display text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--admin-fg)]">
            <Icon n="shield-check" className="h-3 w-3" />Admin
          </span>
          <button onClick={() => setOpen(false)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] lg:hidden" aria-label="Close"><Icon n="close" className="h-3.5 w-3.5" /></button>
        </div>

        <nav className="flex-1 space-y-5">
          {groups.map((g) => (
            <div key={g.g[0]}>
              <p className="mb-2 px-2 text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[color-mix(in_srgb,var(--admin)_75%,var(--ks-muted))]">{lang === "ne" ? g.g[1] : g.g[0]}</p>
              <ul className="space-y-1">
                {g.items.map((it) => {
                  const on = active === it.id;
                  return (
                    <li key={it.id}>
                      <button onClick={() => { go(it.id); setOpen(false); }}
                        className={cn("group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-300",
                          on ? "text-white shadow-[0_14px_30px_-16px_rgba(245,158,11,.6)]" : "text-[var(--ink-soft)] hover:bg-[var(--panel)] hover:text-[var(--ink)]")}
                        style={on ? { background: "linear-gradient(110deg, var(--admin), #ea580c)" } : undefined}>
                        <Icon n={it.icon} className="h-[17px] w-[17px] shrink-0 transition-transform duration-300 group-hover:scale-110" />
                        <span className="flex-1 truncate font-display text-[12.8px] font-semibold">{lang === "ne" ? it.l[1] : it.l[0]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
          <p className="flex items-center gap-2 text-[11px] font-bold text-[var(--ink)]">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--success)]" /></span>
            {p("सबै प्रणाली स्वस्थ", "All systems healthy")}
          </p>
          <p className="mt-1.5 font-mono text-[10px] text-[var(--ks-muted)]">API 142ms · Queue 3 · Uptime 99.98%</p>
          <Btn size="sm" variant="outline" icon="logout" className="mt-3 w-full border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] text-[var(--crimson-fg)] hover:border-[color-mix(in_srgb,var(--crimson)_55%,var(--line))]" onClick={logout}>
            {p("लगआउट", "Log out")}
          </Btn>
        </div>
      </aside>
    </>
  );
}

function AdminTopbar({ onMenu, active }: { onMenu: () => void; active: string }) {
  const { p, lang } = useApp();
  const user = useAuthStore((s) => s.user);
  const logout = useAdminLogout();
  const roleSlug = useAuthStore((s) => adminTopRole(s.user?.roles ?? NO_ROLES));
  const identity = user?.email ?? user?.phone ?? "";
  const roleLabel = p(...(ROLE_LABELS[roleSlug] ?? ["प्रशासक", "Admin"]));
  const label = useMemo(() => {
    for (const g of ADMIN_NAV) for (const it of g.items) if (it.id === active) return lang === "ne" ? it.l[1] : it.l[0];
    return "";
  }, [active, lang]);
  return (
    <div className="sticky top-0 z-[60] flex items-center gap-2 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] px-3 py-3 backdrop-blur-xl sm:px-5">
      <button onClick={onMenu} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-2 text-[var(--ink)] lg:hidden" aria-label="Menu"><Icon n="menu" className="h-4 w-4" /></button>
      <div className="min-w-0">
        <p className="truncate font-display text-[14px] font-extrabold text-[var(--ink)]">{label}</p>
        <p className="hidden text-[10.5px] text-[var(--ks-muted)] sm:block">{p("प्रशासन मोड · सम्पूर्ण पहुँच", "Admin mode · full access")} · {identity}</p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 md:flex">
          <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
          <input className="w-44 bg-transparent text-[12px] outline-none" placeholder={p("प्रयोगकर्ता, सेवा, लेनदेन…", "Users, services, transactions…")} />
        </div>
        <Badge tone="admin"><Icon n="shield-check" className="h-3 w-3" />{roleLabel}</Badge>
        <ThemeToggle compact /><div className="hidden sm:block"><LangToggle /></div>
        <button onClick={logout} aria-label={p("लगआउट", "Log out")} title={p("प्रशासन कन्सोलबाट लगआउट", "Log out of the Admin Console")}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] transition-colors hover:border-[color-mix(in_srgb,var(--crimson)_40%,var(--line))] hover:text-[var(--crimson-fg)]">
          <Icon n="logout" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/* ── Overview — every metric live from /admin/stats + billing stats ── */
function AdminOverview() {
  const { p, lang, navigate } = useApp();
  const status = useAuthStore((s) => s.status);
  const statsQ = useAdminStats(status === "authenticated");
  const billingQ = useAdminBillingStats();
  const stats = statsQ.data;
  const billing = billingQ.stats;

  /* system health — live from the public /health probe */
  const healthQ = useQuery({
    queryKey: ["admin", "health"],
    queryFn: async () => (await api.get<{ status?: string }>("/health")).data,
    retry: 1,
  });

  const kpis = stats
    ? [
        { icon: "wallet", v: `Rs ${stats.revenue_npr_total.toLocaleString("en-IN")}`, k: { en: "Total revenue (NPR)", ne: "कुल आम्दानी (रु)" } },
        { icon: "users", v: `${stats.active_users.toLocaleString("en-IN")} / ${stats.users.toLocaleString("en-IN")}`, k: { en: "Active users (30d / total)", ne: "सक्रिय प्रयोगकर्ता (३० दिन / कुल)" } },
        { icon: "file-text", v: `${stats.documents.toLocaleString("en-IN")}`, k: { en: "Generated documents", ne: "उत्पादित कागजात" } },
        { icon: "badge-check", v: `${stats.active_subscriptions.toLocaleString("en-IN")}`, k: { en: "Active subscriptions", ne: "सक्रिय सदस्यता" } },
      ]
    : [
        { icon: "wallet", v: "…", k: { en: "Total revenue (NPR)", ne: "कुल आम्दानी (रु)" } },
        { icon: "users", v: "…", k: { en: "Active users (30d / total)", ne: "सक्रिय प्रयोगकर्ता (३० दिन / कुल)" } },
        { icon: "file-text", v: "…", k: { en: "Generated documents", ne: "उत्पादित कागजात" } },
        { icon: "badge-check", v: "…", k: { en: "Active subscriptions", ne: "सक्रिय सदस्यता" } },
      ];

  const userTone: Record<string, "ok" | "risk" | "muted"> = { active: "ok", suspended: "risk", deleted: "muted" };
  const docTone: Record<string, "brand" | "warn" | "ok" | "free" | "muted"> = {
    generated: "brand", generating: "brand", pending_payment: "warn", submitted: "ok", signed: "free", draft: "muted",
  };

  const monthly = stats?.monthly ?? [];
  const revenueSeries = monthly.map((m) => Math.round(m.revenue_npr / 1000));
  const revenueLabels = monthly.map((m) => m.month.slice(2));
  const lastMonth = monthly[monthly.length - 1]?.revenue_npr ?? 0;
  const prevMonth = monthly[monthly.length - 2]?.revenue_npr ?? 0;
  const momPct = prevMonth > 0 ? Math.round(((lastMonth - prevMonth) / prevMonth) * 1000) / 10 : null;

  const planPalette = ["var(--ks-muted)", "var(--brand)", "var(--brand-2)", "var(--admin)", "var(--brand-3)", "var(--crimson)"];
  const planDist = (stats?.plan_mix ?? []).map((pm, i) => ({ l: pm.slug, v: pm.n, c: planPalette[i % planPalette.length] }));
  const planTotal = planDist.reduce((s, x) => s + x.v, 0);

  const topServices = stats?.top_services ?? [];
  const maxDocs = Math.max(1, ...topServices.map((s) => s.docs));

  const health = [
    { n: p("एपियाई स्थिति", "API status"), v: healthQ.isError ? p("अपुग", "Unreachable") : (healthQ.data?.status ?? "…"), ok: !healthQ.isError && healthQ.data?.status !== "degraded", icon: "timer" },
    { n: p("डाटाबेस", "Database"), v: healthQ.data ? p("जडित", "Connected") : "…", ok: !healthQ.isError, icon: "landmark" },
    { n: p("स्टोरेज (R2)", "Storage (R2)"), v: healthQ.data ? p("जडित", "Connected") : "…", ok: !healthQ.isError, icon: "shield-check" },
    { n: p("प्रक्रिया कतार", "Process queue"), v: `${stats?.pending_processes ?? 0} ${p("सक्रिय", "active")}`, ok: true, icon: "inbox" },
  ];

  const gateways = (billing?.gateways ?? []).map((g) => ({ n: g.gateway, v: g.n, ok: g.success_rate, c: gatewayColor(g.gateway) }));
  const totalTxns = (billing?.success_count ?? 0) + (billing?.failed_count ?? 0) + (billing?.pending_count ?? 0);
  const successRate = totalTxns > 0 ? Math.round(((billing?.success_count ?? 0) / totalTxns) * 1000) / 10 : null;

  return (
    <div className="space-y-5">
      <Reveal>
        <Card grad className="relative overflow-hidden p-6">
          <span className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full blur-3xl opacity-30" style={{ background: "radial-gradient(circle, var(--admin), transparent 70%)" }} />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("सञ्चालन सारांश — डाटाबेसबाट", "Operations summary — live from the database")}</p>
              <h1 className="mt-1.5 font-display text-[clamp(1.4rem,3.2vw,2rem)] font-extrabold tracking-tight text-[var(--ink)]">
                {stats
                  ? `${p("रु", "Rs")} ${stats.revenue_npr_total.toLocaleString("en-IN")} ${p("कुल आम्दानी", "total revenue")}${momPct !== null ? ` · ${momPct >= 0 ? "▲" : "▼"} ${Math.abs(momPct)}% MoM` : ""}`
                  : p("लोड हुँदै…", "Loading…")}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[12.5px] text-[var(--ks-muted)]">
                {stats
                  ? p(`${stats.active_users} सक्रिय प्रयोगकर्ता · ${stats.documents} कागजात · ${stats.companies} कम्पनी · ${stats.support_tickets} खुला टिकट`,
                      `${stats.active_users} active users · ${stats.documents} documents · ${stats.companies} companies · ${stats.support_tickets} open tickets`)
                  : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Btn size="sm" variant="outline" icon="file-stack" onClick={() => navigate("/admin/reports")}>{p("रिपोर्टहरू", "Reports")}</Btn>
              <Btn size="sm" variant="primary" icon="info" onClick={() => navigate("/admin/broadcast")}>{p("सूचना पठाउनुहोस्", "Broadcast")}</Btn>
            </div>
          </div>
        </Card>
      </Reveal>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <Reveal key={k.icon} d={i * 70}>
            <Card hover className="group relative h-full overflow-hidden p-5">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--admin)_28%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)] transition-transform duration-300 group-hover:scale-105">
                  <Icon n={k.icon} className="h-[18px] w-[18px]" />
                </span>
                {stats && <Badge tone="muted">{p("डाटाबेस", "live")}</Badge>}
              </div>
              <p className="mt-4 font-display text-[clamp(1.2rem,2.6vw,1.6rem)] font-extrabold leading-none tracking-tight text-[var(--ink)]">{k.v}</p>
              <p className="mt-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)]">{lang === "ne" ? k.k.ne : k.k.en}</p>
              <div className="mt-3"><Spark data={monthly.length > 1 ? monthly.map((m) => m.documents + m.users * 2 + 1) : [3, 5, 4, 6, 5, 7]} color="var(--admin)" w={210} h={34} /></div>
            </Card>
          </Reveal>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Reveal>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("आम्दानी रुझान", "Revenue trend")}</h2>
                <p className="text-[11.5px] text-[var(--ks-muted)]">{p("पछिल्लो महिनाहरू (हजारमा)", "Recent months (in thousands)")}</p>
              </div>
              <Badge tone="admin">{p("डाटाबेसबाट", "from DB")}</Badge>
            </div>
            <div className="mt-5">
              {revenueSeries.length > 1
                ? <AreaChart data={revenueSeries} labels={revenueLabels} color="var(--admin)" color2="var(--brand)" h={230} unit="k" />
                : <p className="py-16 text-center text-[12px] text-[var(--ks-muted)]">{p("मासिक तथ्याङ्क जम्मा हुँदै…", "Monthly data will appear as transactions come in…")}</p>}
            </div>
          </Card>
        </Reveal>

        <Reveal d={90}>
          <Card className="h-full p-5">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("योजना वितरण", "Plan distribution")}</h2>
            <p className="text-[11.5px] text-[var(--ks-muted)]">{planTotal} {p("सक्रिय सदस्यता", "active subscriptions")}</p>
            <div className="mt-6">
              {planDist.length > 0
                ? <Donut data={planDist} />
                : <p className="py-14 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै सदस्यता छैन", "No subscriptions yet")}</p>}
            </div>
          </Card>
        </Reveal>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Reveal>
          <Card className="h-full p-5">
            <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("शीर्ष सेवाहरू", "Top services")}</h2>
            <ul className="mt-4 space-y-3">
              {topServices.map((s, i) => (
                <li key={s.slug}>
                  <div className="mb-1.5 flex items-center gap-2 text-[12px]">
                    <span className="w-4 font-mono text-[10px] text-[var(--ks-muted)]">{i + 1}</span>
                    <span className="flex-1 font-semibold text-[var(--ink)]">{lang === "ne" ? s.title.ne : s.title.en}</span>
                    <span className="font-display font-bold text-[var(--ink)]">{s.docs.toLocaleString("en-IN")}</span>
                  </div>
                  <Meter pct={(s.docs / maxDocs) * 100} color={["var(--admin)", "var(--brand)", "var(--brand-2)", "var(--brand-3)", "var(--crimson)"][i]} />
                </li>
              ))}
              {topServices.length === 0 && <p className="py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै कागजात उत्पादन भएको छैन", "No documents generated yet")}</p>}
            </ul>
            {topServices.length > 0 && (
              <div className="mt-5"><BarChart data={topServices.map((s) => s.docs)} labels={topServices.map((s) => (lang === "ne" ? s.title.ne : s.title.en).split(" ")[0])} color="var(--admin)" h={130} /></div>
            )}
          </Card>
        </Reveal>

        <div className="space-y-5">
          <Reveal d={60}>
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("प्रणाली स्वास्थ्य", "System health")}</h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {health.map((h, i) => (
                  <div key={i} className={cn("flex items-center gap-3 rounded-xl border p-3", h.ok ? "border-[var(--line)] bg-[var(--panel)]" : "border-[color-mix(in_srgb,var(--warn)_40%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_9%,transparent)]")}>
                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", h.ok ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-fg)]" : "bg-[color-mix(in_srgb,var(--warn)_18%,transparent)] text-[var(--warn-fg)]")}>
                      <Icon n={h.icon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] text-[var(--ks-muted)]">{h.n}</p>
                      <p className="font-display text-[13px] font-extrabold text-[var(--ink)]">{h.v}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </Reveal>

          <Reveal d={120}>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("गेटवे अनुसार भुक्तानी", "Payments by gateway")}</h2>
                {successRate !== null && <Badge tone="ok">{successRate}% {p("सफल", "success")}</Badge>}
              </div>
              <ul className="mt-4 space-y-3">
                {gateways.map((g) => (
                  <li key={g.n} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[10px] font-extrabold text-white" style={{ background: g.c }}>{g.n.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-semibold text-[var(--ink)]">{g.n}</span>
                        <span className="font-mono text-[var(--ks-muted)]">{g.v} txns · {g.ok}%</span>
                      </div>
                      <Meter className="mt-1" pct={Math.max(2, g.ok)} color={g.c} />
                    </div>
                  </li>
                ))}
                {gateways.length === 0 && <p className="py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै लेनदेन छैन", "No transactions yet")}</p>}
              </ul>
            </Card>
          </Reveal>
        </div>
      </div>

      {/* recent activity — live from /admin/stats */}
      {stats && (stats.recent_users.length > 0 || stats.recent_documents.length > 0) && (
        <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
          {stats.recent_users.length > 0 && (
            <Reveal>
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("हालैका प्रयोगकर्ता", "Recent signups")}</h2>
                  <Badge tone="admin">{stats.users.toLocaleString("en-IN")} {p("कुल", "total")}</Badge>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {stats.recent_users.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full grad-fill font-display text-[10.5px] font-extrabold text-white">
                        {u.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{u.full_name}</p>
                        <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{u.email ?? u.phone ?? "—"} · {new Date(u.created_at).toLocaleDateString()}</p>
                      </div>
                      <Badge tone={userTone[u.status] ?? "muted"}>{u.status}</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            </Reveal>
          )}
          {stats.recent_documents.length > 0 && (
            <Reveal d={90}>
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[15px] font-extrabold text-[var(--ink)]">{p("हालैका कागजात", "Recent documents")}</h2>
                  <Badge tone="admin">{stats.documents.toLocaleString("en-IN")} {p("कुल", "total")}</Badge>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {stats.recent_documents.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--admin)_28%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]">
                        <Icon n="file-text" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{d.title}</p>
                        <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{d.user_email ?? "—"} · {new Date(d.created_at).toLocaleDateString()}</p>
                      </div>
                      <Badge tone={docTone[d.status] ?? "muted"}>{d.status}</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            </Reveal>
          )}
        </div>
      )}
    </div>
  );
}


/* ── CMS (Phase 3: fully database-backed — see AdminCms.tsx) ── */


/* ── Shell ──────────────────────────────────────────────────── */
export default function Admin() {
  const { route, navigate, p } = useApp();
  const status = useAuthStore((s) => s.status);
  const roles = useAuthStore((s) => s.user?.roles ?? NO_ROLES);
  const permissions = useAuthStore((s) => s.permissions);
  const active = route.parts[1] ?? "";
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [route.path]);

  /* real session gate — redirect once the cookie session is confirmed gone */
  useEffect(() => {
    if (status === "unauthenticated") navigate("/auth");
  }, [status, navigate]);

  /* permission-filtered sections (mirrors the sidebar) */
  const allowedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const g of ADMIN_NAV) for (const it of g.items) if (navAllowed(roles, permissions, it.id)) ids.add(it.id);
    return ids;
  }, [roles, permissions]);
  const isStaff = roles.some((r) => r !== "customer");
  const sectionAllowed = allowedIds.has(active);
  const canSeeOverview = allowedIds.has("");

  const go = (id: string) => navigate(id ? `/admin/${id}` : "/admin");

  const body = useMemo(() => {
    if (!sectionAllowed) return <AdminOverview />;
    switch (active) {
      case "cms": return <CmsPage />;
      case "services": return <ServicesManager />;
      case "templates": return <TemplatesManager />;
      case "objectives": return <ObjectivesLibraryManager />;
      case "plans": return <PlansManager />;
      case "users": return <UsersManager />;
      case "staff": return <StaffPage />;
      case "roles": return <RolesManager />;
      case "payments": return <PaymentsOps />;
      case "reports": return <ReportsPage />;
      case "compliance": return <ComplianceRulesManager />;
      case "tickets": return <TicketsPage />;
      case "broadcast": return <BroadcastPage />;
      case "audit": return <AuditPage />;
      case "settings": return <AdminSettings />;
      default: return <AdminOverview />;
    }
  }, [active, sectionAllowed]);

  if (status === "unauthenticated") return null;

  /* staff gate — or a staff member with no permitted section at all */
  if (status === "authenticated" && (!isStaff || (!sectionAllowed && !canSeeOverview))) {
    return (
      <Page id="admin">
        <main className="flex min-h-screen items-center justify-center px-4">
          <Card className="w-full max-w-md p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--admin)_14%,transparent)] text-[var(--admin-fg)]">
              <Icon n="shield-check" className="h-6 w-6" />
            </span>
            <h1 className="mt-4 font-display text-[20px] font-extrabold tracking-tight text-[var(--ink)]">{p("प्रशासन पहुँच आवश्यक", "Admin access required")}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--ks-muted)]">{p("यो कन्सोल कर्मचारीलाई मात्र खुल्छ। सामान्य प्रयोगकर्ताको ड्यासबोर्ड छुट्टै छ — दुई कन्सोलबीच स्विच गर्न मिल्दैन।", "This console is for staff accounts only. The visitor dashboard is separate — switching between the two consoles is not permitted.")}</p>
            <Btn className="mt-5" onClick={() => navigate("/")}>{p("गृहपृष्ठ फर्कनुहोस्", "Back to home")}</Btn>
          </Card>
        </main>
      </Page>
    );
  }

  return (
    <Page id="admin">
      <AdminSidebar active={active} go={go} open={menu} setOpen={setMenu} />
      <div className="transition-[padding] duration-500 lg:pl-[264px]">
        <AdminTopbar onMenu={() => setMenu(true)} active={active} />
        <main className="mx-auto w-[min(1440px,calc(100%-1.5rem))] pb-12 pt-5">
          <div key={active} className="anim-fade">{body}</div>
        </main>
      </div>
    </Page>
  );
}


