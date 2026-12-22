"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN OPS — Plans · Users · Roles (permission matrix) ·
   Payments reconciliation · Tickets · Broadcast · Audit · Settings
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { USERS_TABLE, ROLES, MODULES, PERMS, bi } from "@/arena/lib/data";
import { Badge, Btn, Card, Field, Icon, Meter, Modal, Reveal, Table, Tabs, inputCls } from "@/arena/components/ui";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiUrl, ApiError } from "@/lib/api/client";
import { useComplianceRules, useSaveComplianceRule, useDeleteComplianceRule, type ComplianceRule } from "@/lib/api/phase5-hooks";
import {
  useSetUserStatus, useUserProfile,
  useAdminRoles, useSaveRolePermissions, useCreateRole,
  useAdminTickets, useTicket, useCreateTicket, useReplyTicket, usePatchTicket,
  useNotificationTemplates, useSaveTemplate, useAudiences, useBroadcast, useDispatchDue, useNotificationOutbox,
  useAdminSettingsAll, useSaveSetting, useStorageStats, backupDownloadUrl, auditExportUrl,
  useAdminAuditLogs, useAdminStaff,
} from "@/lib/api/phase7-hooks";
import { reportDownloadUrl } from "@/lib/api/phase7-hooks";
import {
  useAdminPlans, useSavePlan,
  useAdminCoupons, useSaveCoupon, useDeleteCoupon,
  useAdminDiscounts, useSaveDiscount, useDeleteDiscount,
  useAdminPricingItems, useSavePricingItem, useDeletePricingItem,
  useAdminServicesPricing, useSaveServicePricing,
  useAdminGateways, useSaveGateway,
  useAdminBillingStats, useAdminTransactions, useAdminRefunds, useRefundAction,
  useReconcileTxn, useManualVerifyTxn, useAdminWebhookEvents,
  downloadStatement, gatewayColor,
} from "@/lib/api/phase6-hooks";
import {
  useAdminQrSettings, useUploadQr, useUpdateQrSettings,
  useAdminVerifications, useVerificationDetail,
  useVerifyPaymentRequest, useRejectPaymentRequest,
  qrImageUrl, type VerificationItem,
} from "@/lib/api/qr-hooks";

/* ── API row types (Phase 2 admin endpoints) ────────────────── */
interface ApiUserRow {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  locale: string;
  account_type: string;
  status: string;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  roles: string[];
}

interface ApiRoleRow {
  id: string;
  slug: string;
  name_en: string;
  name_ne: string;
  description: string;
  is_system: number;
  user_count: number;
  permissions: string[];
}

interface ApiPermRow {
  slug: string;
  action: string;
  description: string;
}

interface ApiAuditRow {
  id: string;
  actor_user_id: string;
  actor_type: string;
  action: string;
  entity_type: string;
  entity_id: string;
  ip_address: string | null;
  user_agent: string | null;
  request_id: string;
  created_at: string;
  actor_email: string | null;
}

/* ── Role display labels (shared with the Admin shell) ─────── */
export const ROLE_LABELS: Record<string, [string, string]> = {
  super_admin: ["सर्वोच्च प्रशासक", "Super Admin"],
  admin: ["प्रशासक", "Admin"],
  manager: ["प्रबन्धक", "Manager"],
  accountant: ["लेखापाल", "Accountant"],
  document_specialist: ["कागजात विशेषज्ञ", "Document Specialist"],
  technician: ["प्राविधिक", "Technician"],
  support: ["सहयोग", "Support"],
  sub_user: ["सहायक प्रयोगकर्ता", "Custom Sub-user"],
  customer: ["ग्राहक", "Customer"],
};

const ROLE_PRIORITY = ["super_admin", "admin", "manager", "accountant", "document_specialist", "technician", "support", "sub_user"];

/** highest staff role a user holds (falls back to their first role) */
export function adminTopRole(roles: string[]): string {
  for (const slug of ROLE_PRIORITY) if (roles.includes(slug)) return slug;
  return roles[0] ?? "customer";
}

const ROLE_COLORS: Record<string, string> = {
  super_admin: "var(--crimson-fg)",
  admin: "var(--admin)",
  manager: "var(--brand-2)",
  technician: "var(--brand-3)",
  accountant: "var(--success)",
  document_specialist: "#f59e0b",
  support: "var(--brand-3)",
  sub_user: "var(--brand)",
  customer: "var(--ks-muted)",
};

/* ── Plans manager (Phase 6: fully DB-driven pricing control) ── */
export function PlansManager() {
  const { p, toast } = useApp();
  const [tab, setTab] = useState("plans");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("मूल्य तथा योजना व्यवस्थापन", "Pricing & Plans Manager")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("योजना मूल्य, कोटा, कूपन, प्याक, सेवा मूल्य र गेटवे — सबै डाटाबेसबाट", "Plan prices, quotas, coupons, packages, service pricing and gateways — all from the database")}</p>
        </div>
      </div>
      <Tabs
        items={[
          { id: "plans", label: p("योजना र मूल्य", "Plans & pricing") },
          { id: "coupons", label: p("कूपन", "Coupons") },
          { id: "packages", label: p("प्याक / कागजात मूल्य", "Packages & docs") },
          { id: "services", label: p("सेवा मूल्य", "Service pricing") },
          { id: "gateways", label: p("गेटवे", "Gateways") },
          { id: "discounts", label: p("छुट नियम", "Discounts") },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "plans" && <PlansPricingTab />}
      {tab === "coupons" && <CouponsTab />}
      {tab === "packages" && <PackagesTab />}
      {tab === "services" && <ServicePricingTab />}
      {tab === "gateways" && <GatewaysTab />}
      {tab === "discounts" && <DiscountsTab />}
    </div>
  );
}

/* ── Tab 1: plans & pricing (three-plan model, real data) ────── */
function PlansPricingTab() {
  const { p, toast } = useApp();
  const { plans, isLoading, refetch } = useAdminPlans();
  const savePlan = useSavePlan();
  const [sel, setSel] = useState<string | null>(null);
  /* Editable form state per plan: single price (own period),
     validity in days, combined quota and seats. */
  type PlanEdit = { price: number; validityDays: number; quota: number; seats: number };
  const [edits, setEdits] = useState<Record<string, PlanEdit>>({});

  const active = sel ?? plans.find((pl) => pl.is_active)?.slug ?? plans[0]?.slug ?? null;
  const plan = plans.find((x) => x.slug === active);

  /* Each live plan bills in exactly ONE period. */
  const periodOf = (slug: string) => (slug === "daily" ? "daily" : "monthly");
  const quotaKeyOf = (slug: string) => (slug === "free" ? "free_daily" : slug === "daily" ? "total_daily" : "total_period");
  const quotaOf = (pl: (typeof plans)[number]) => {
    const l = pl.limits;
    if (!l) return 0;
    const k = quotaKeyOf(pl.slug);
    if (k === "free_daily") return l.free_daily;
    if (k === "total_daily") return l.total_daily ?? 0;
    return l.total_period ?? 0;
  };
  const quotaLabelOf = (slug: string) =>
    slug === "free" ? p("कागजात / दिन", "documents / day")
      : slug === "daily" ? p("कागजात / दिन", "documents / day")
        : p("कागजात / अवधि", "documents / period");

  const cur: PlanEdit | null =
    edits[active ?? ""] ??
    (plan
      ? {
          price: plan.price.daily > 0 ? plan.price.daily : plan.price.monthly,
          validityDays: plan.duration_days ?? (plan.slug === "daily" ? 1 : plan.slug === "monthly" ? 30 : 0),
          quota: quotaOf(plan),
          seats: plan.limits?.seats ?? 1,
        }
      : null);

  const save = async () => {
    if (!plan || !cur) return;
    try {
      const limits: Record<string, number> = { ...(plan.limits ?? {}) };
      limits[quotaKeyOf(plan.slug)] = cur.quota;
      limits.seats = cur.seats;
      await savePlan.mutateAsync({
        planId: plan.id,
        data: {
          ...(plan.slug === "daily"
            ? { price_daily: cur.price }
            : plan.slug === "monthly"
              ? { price_monthly: cur.price }
              : {}),
          ...(plan.slug === "free" ? {} : { duration_days: cur.validityDays > 0 ? cur.validityDays : null }),
          limits_json: limits,
        },
      });
      toast(p(`${p(plan.name.ne, plan.name.en)} को मूल्य सुरक्षित भयो`, `Pricing saved for ${plan.name.en}`), "ok");
      setEdits((e) => { const n = { ...e }; delete n[active ?? ""]; return n; });
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed", "risk");
    }
  };

  const toggleFlag = async (flag: "unlimited_usage" | "is_active", value: boolean) => {
    if (!plan) return;
    try {
      await savePlan.mutateAsync({ planId: plan.id, data: { [flag]: value } });
      toast(p("अपडेट भयो", "Updated"), "ok");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Update failed", "risk");
    }
  };

  /* Watermark lives inside limits_json (0/1) — admin-controlled. */
  const toggleWatermark = async (value: boolean) => {
    if (!plan) return;
    try {
      await savePlan.mutateAsync({
        planId: plan.id,
        data: { limits_json: { ...(plan.limits ?? {}), watermark: value ? 1 : 0 } },
      });
      toast(value ? p("वाटरमार्क अन भयो", "Watermark enabled") : p("वाटरमार्क बन्द भयो", "Watermark disabled"), "ok");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Update failed", "risk");
    }
  };

  const livePlans = plans.filter((pl) => pl.is_active);
  const watermarkOn = (plan?.limits?.watermark ?? 0) === 1;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {livePlans.map((pl, i) => {
          const on = active === pl.slug;
          const price = pl.price.daily > 0 ? pl.price.daily : pl.price.monthly;
          return (
            <Reveal key={pl.id} d={i * 70}>
              <button onClick={() => { setSel(pl.slug); setEdits((e) => { const n = { ...e }; delete n[pl.slug]; return n; }); }} className="w-full text-left">
                <Card hover className={cn("relative h-full overflow-hidden p-5", on && "border-[color-mix(in_srgb,var(--admin)_50%,var(--line))]")}>
                  {on && <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: "linear-gradient(90deg, var(--admin), #ea580c)" }} />}
                  <div className="flex items-center justify-between">
                    <p className="font-display text-[14px] font-extrabold text-[var(--ink)]">{p(pl.name.ne, pl.name.en)}</p>
                    <Icon n={pl.slug === "free" ? "sparkles" : pl.slug === "daily" ? "timer" : "calendar-check"} className={cn("h-4 w-4", on ? "text-[var(--admin-fg)]" : "text-[var(--ks-muted)]")} />
                  </div>
                  <p className="mt-2 font-display text-[20px] font-extrabold text-[var(--ink)]">{price === 0 ? p("निःशुल्क", "Free") : `रु ${price.toLocaleString("en-IN")}`}</p>
                  <p className="text-[10.5px] text-[var(--ks-muted)]">
                    {periodOf(pl.slug) === "daily" ? p("दैनिक", "daily") : p("मासिक", "monthly")}
                    {pl.duration_days ? ` · ${p(`${pl.duration_days} दिन म्याद`, `${pl.duration_days}-day validity`)}` : ""}
                    {` · ${quotaOf(pl) === -1 ? "∞" : quotaOf(pl)} ${p("कागजात", "docs")}`}
                  </p>
                  <div className="mt-3"><Meter pct={pl.unlimited_usage ? 100 : 82} color="var(--admin)" label={p("सक्रिय सदस्य", "Active members")} right={pl.active_subscribers.toLocaleString("en-IN")} /></div>
                </Card>
              </button>
            </Reveal>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("मूल्य सम्पादन", "Edit pricing")} {plan ? `· ${p(plan.name.ne, plan.name.en)}` : ""}</h2>
            {isLoading && <span className="text-[10.5px] text-[var(--ks-muted)]">…</span>}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={plan?.slug === "free" ? p("मूल्य", "Price") : p(`मूल्य (${periodOf(plan?.slug ?? "monthly") === "daily" ? "दैनिक" : "मासिक"})`, `Price (${periodOf(plan?.slug ?? "monthly")})`)} hint={p("रुपैयाँमा — नयाँ खरिदमा लागू", "In NPR — applies to new purchases")}>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[var(--ks-muted)]">रु</span>
                <input className={cn(inputCls, "pl-7 font-mono")} value={cur ? cur.price : 0} disabled={!plan || plan.slug === "free"}
                  onChange={(e) => cur && setEdits((ed) => ({ ...ed, [active ?? ""]: { ...cur, price: Number(e.target.value.replace(/\D/g, "")) || 0 } }))} />
              </div>
            </Field>
            <Field label={p("म्याद (दिन)", "Validity (days)")} hint={plan?.slug === "free" ? p("निःशुल्क योजनामा लागू हुँदैन", "Not applicable to Free") : p("सदस्यता अवधि — नयाँ खरिदमा लागू", "Subscription length — new purchases")}>
              <input className={cn(inputCls, "font-mono")} value={cur ? cur.validityDays : 0} disabled={!plan || plan.slug === "free"}
                onChange={(e) => cur && setEdits((ed) => ({ ...ed, [active ?? ""]: { ...cur, validityDays: Number(e.target.value.replace(/\D/g, "")) || 0 } }))} />
            </Field>
            <Field label={p("कोटा", "Quota")} hint={plan ? quotaLabelOf(plan.slug) : ""}>
              <input className={cn(inputCls, "font-mono")} value={cur ? cur.quota : 0} disabled={!plan}
                onChange={(e) => cur && setEdits((ed) => ({ ...ed, [active ?? ""]: { ...cur, quota: Number(e.target.value.replace(/\D/g, "")) || 0 } }))} />
            </Field>
            <Field label={p("सिट / सब-युजर", "Seats / sub-users")} hint={p("−१ = असीमित", "−1 = unlimited")}>
              <input className={cn(inputCls, "font-mono")} value={cur ? cur.seats : 1} disabled={!plan}
                onChange={(e) => cur && setEdits((ed) => ({ ...ed, [active ?? ""]: { ...cur, seats: Number(e.target.value.replace(/[^\d-]/g, "")) || 0 } }))} />
            </Field>
          </div>
          <div className="mt-4 space-y-2">
            <button onClick={() => plan && toggleWatermark(!watermarkOn)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--admin)_40%,var(--line))]">
              <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", watermarkOn ? "bg-[var(--admin)]" : "bg-[var(--line-strong)]")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", watermarkOn ? "left-[18px]" : "left-0.5")} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("कागज सेतु वाटरमार्क", "eKagajSetu watermark")}</p>
                <p className="text-[11px] text-[var(--ks-muted)]">{p("यो योजनाका कागजातमा लोगो वाटरमार्क", "Logo watermark on this plan's documents")}</p>
              </div>
            </button>
            <button onClick={() => plan && toggleFlag("unlimited_usage", !plan.unlimited_usage)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--admin)_40%,var(--line))]">
              <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", plan?.unlimited_usage ? "bg-[var(--admin)]" : "bg-[var(--line-strong)]")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", plan?.unlimited_usage ? "left-[18px]" : "left-0.5")} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("असीमित प्रयोग", "Unlimited usage")}</p>
                <p className="text-[11px] text-[var(--ks-muted)]">{p("सबै कोटा सीमा निष्क्रिय — असीमित उत्पादन", "Ignores every numeric limit — unlimited generation")}</p>
              </div>
            </button>
            <button onClick={() => plan && toggleFlag("is_active", !plan.is_active)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--admin)_40%,var(--line))]">
              <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", plan?.is_active ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", plan?.is_active ? "left-[18px]" : "left-0.5")} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("योजना सार्वजनिक", "Plan published")}</p>
                <p className="text-[11px] text-[var(--ks-muted)]">{p("बन्द गरे नयाँ सदस्यता बन्द हुन्छ (अवस्थित चलिरहन्छ)", "Off stops new subscriptions (existing keep running)")}</p>
              </div>
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn size="sm" variant="outline" className="flex-1" onClick={() => { setEdits({}); toast(p("परिवर्तन रद्द", "Changes discarded"), "info"); }}>{p("रिसेट", "Reset")}</Btn>
            <Btn size="sm" variant="primary" className="flex-1" icon="check" disabled={savePlan.isPending || !plan} onClick={save}>{p("सुरक्षित गर्नुहोस्", "Save changes")}</Btn>
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("योजना नियम", "Plan rules")}</h2>
          </div>
          <div className="max-h-96 divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
            {plans.map((pl) => (
              <div key={pl.id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p(pl.name.ne, pl.name.en)}</p>
                  <p className="text-[10.5px] text-[var(--ks-muted)]">
                    {pl.unlimited_usage
                      ? p("असीमित प्रयोग", "Unlimited usage")
                      : `${quotaOf(pl) === -1 ? "∞" : quotaOf(pl)} ${quotaLabelOf(pl.slug)}`}
                    {pl.duration_days ? ` · ${pl.duration_days}${p("दिन", "d")}` : ""}
                    {(pl.limits?.watermark ?? 0) === 1 ? p(" · वाटरमार्क", " · watermark") : ""}
                  </p>
                </div>
                <Badge tone={pl.is_active ? "ok" : "muted"}>{pl.is_active ? p("सार्वजनिक", "Published") : p("लुकाइएको", "Hidden")}</Badge>
              </div>
            ))}
          </div>
          <div className="border-t border-[var(--line)] px-5 py-3">
            <p className="text-[10.5px] text-[var(--ks-muted)]">{p("मूल्य परिवर्तन नयाँ खरिदमा लागू हुन्छ — चलिरहेको सदस्यताका सर्तहरू परिवर्तन हुँदैनन्।", "Price changes apply to NEW purchases — terms of an already active subscription are never changed.")}</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ── Tab 2: coupons (real CRUD) ─────────────────────────────── */
function CouponsTab() {
  const { p, lang, toast } = useApp();
  const { coupons, refetch } = useAdminCoupons();
  const saveCoupon = useSaveCoupon();
  const deleteCoupon = useDeleteCoupon();
  const [form, setForm] = useState<{
    code: string;
    discount_type: "percent" | "fixed";
    value: number;
    ends_in_days: number;
    min_amount: number;
    max_redemptions: number;
    applies: string;
  } | null>(null);

  const create = async () => {
    if (!form || form.code.trim().length < 3) { toast(p("कोड कम्तीमा ३ अक्षर", "Code needs at least 3 characters"), "warn"); return; }
    try {
      await saveCoupon.mutateAsync({
        data: {
          code: form.code.trim().toUpperCase(),
          discount_type: form.discount_type,
          value: form.value,
          min_amount_npr: form.min_amount,
          max_redemptions: form.max_redemptions > 0 ? form.max_redemptions : null,
          applies_json: form.applies === "all" ? [] : [form.applies],
          ends_at: form.ends_in_days > 0 ? new Date(Date.now() + form.ends_in_days * 86400000).toISOString() : null
        }
      });
      toast(p(`कूपन ${form.code.toUpperCase()} सिर्जना भयो`, `Coupon ${form.code.toUpperCase()} created`), "ok");
      setForm(null);
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Create failed", "risk");
    }
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("कूपन", "Coupons")}</h2>
        <Btn size="sm" variant="soft" icon="sparkles" onClick={() => setForm({ code: "", discount_type: "percent", value: 10, ends_in_days: 90, min_amount: 0, max_redemptions: 0, applies: "all" })}>{p("नयाँ कूपन", "New coupon")}</Btn>
      </div>
      {form && (
        <div className="grid gap-3 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--admin)_5%,transparent)] px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={p("कोड", "Code")}><input className={cn(inputCls, "font-mono uppercase")} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} placeholder="FESTIVAL25" /></Field>
          <Field label={p("प्रकार", "Type")}>
            <select className={inputCls} value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as "percent" | "fixed" })}>
              <option value="percent">{p("प्रतिशत", "Percent")}</option>
              <option value="fixed">{p("रुपैयाँ", "Fixed NPR")}</option>
            </select>
          </Field>
          <Field label={p("मान", "Value")}><input className={cn(inputCls, "font-mono")} value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("म्याद (दिन, ० = कहिल्यै नसकिने)", "Expiry (days, 0 = never)")}><input className={cn(inputCls, "font-mono")} value={form.ends_in_days} onChange={(e) => setForm({ ...form, ends_in_days: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("न्यूनतम रकम (रु)", "Min amount (Rs)")}><input className={cn(inputCls, "font-mono")} value={form.min_amount} onChange={(e) => setForm({ ...form, min_amount: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("अधिकतम प्रयोग (० = असीमित)", "Max redemptions (0 = unlimited)")}><input className={cn(inputCls, "font-mono")} value={form.max_redemptions} onChange={(e) => setForm({ ...form, max_redemptions: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("लागू हुने", "Applies to")}>
            <select className={inputCls} value={form.applies} onChange={(e) => setForm({ ...form, applies: e.target.value })}>
              <option value="all">{p("सबै योजना", "All plans")}</option>
              <option value="free">{p("निःशुल्क", "Free")}</option>
              <option value="daily">{p("दैनिक", "Daily")}</option>
              <option value="monthly">{p("मासिक", "Monthly")}</option>
            </select>
          </Field>
          <div className="flex items-end gap-2">
            <Btn size="sm" variant="primary" icon="check" onClick={create} disabled={saveCoupon.isPending}>{p("सिर्जना", "Create")}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setForm(null)}>{p("रद्द", "Cancel")}</Btn>
          </div>
        </div>
      )}
      <div className="divide-y divide-[var(--line)]">
        {coupons.length === 0 && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै कूपन छैन", "No coupons yet")}</p>}
        {coupons.map((c) => (
          <div key={c.id} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <span className="rounded-lg border border-dashed border-[color-mix(in_srgb,var(--admin)_45%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_10%,transparent)] px-2.5 py-1.5 font-mono text-[11.5px] font-bold text-[var(--admin-fg)]">{c.code}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[var(--ink)]">{c.discount_type === "percent" ? `${c.value}%` : `रु ${c.value.toLocaleString("en-IN")}`} {p("छुट", "off")}</p>
              <p className="text-[10.5px] text-[var(--ks-muted)]">
                {c.redeemed_count}{c.max_redemptions ? ` / ${c.max_redemptions}` : ""} {p("पटक प्रयोग", "redemptions")}
                {c.min_amount_npr > 0 ? ` · ${p("न्यूनतम", "min")} रु ${c.min_amount_npr.toLocaleString("en-IN")}` : ""}
                {` · ${c.applies.length ? c.applies.join(", ") : p("सबै योजना", "all plans")} · `}
                {c.ends_at ? `${lang === "ne" ? "म्याद" : "expires"} ${c.ends_at.slice(0, 10)}` : p("कहिल्यै नसकिने", "no expiry")}
              </p>
            </div>
            <button onClick={async () => { try { await saveCoupon.mutateAsync({ couponId: c.id, data: { is_active: !c.is_active } }); toast(p(c.is_active ? "कूपन निष्क्रिय भयो" : "कूपन सक्रिय भयो", c.is_active ? "Coupon deactivated" : "Coupon activated"), "info"); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}
              className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">{c.is_active ? p("निष्क्रिय", "Deactivate") : p("सक्रिय", "Activate")}</button>
            <Badge tone={c.is_active ? "ok" : "muted"}>{c.is_active ? p("सक्रिय", "Active") : p("बन्द", "Off")}</Badge>
            <button className="text-[var(--ks-muted)] opacity-0 transition-opacity hover:text-[var(--crimson-fg)] group-hover:opacity-100" aria-label="Delete coupon"
              onClick={async () => { try { await deleteCoupon.mutateAsync(c.id); toast(p("कूपन हटाइयो", "Coupon removed"), "warn"); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}>
              <Icon n="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ── Tab 3: packages & document pricing ──────────────────────── */
function PackagesTab() {
  const { p, lang, toast } = useApp();
  const { items, refetch } = useAdminPricingItems();
  const saveItem = useSavePricingItem();
  const deleteItem = useDeletePricingItem();
  const [form, setForm] = useState<{ slug: string; name_en: string; name_ne: string; price: number; quantity: number } | null>(null);

  const create = async () => {
    if (!form || !form.slug || !form.name_en) { toast(p("slug र नाम आवश्यक", "slug and name are required"), "warn"); return; }
    try {
      await saveItem.mutateAsync({
        data: {
          slug: form.slug,
          kind: "package",
          name_json: { en: form.name_en, ne: form.name_ne || form.name_en },
          price_npr: form.price,
          limits_json: { documents: form.quantity }
        }
      });
      toast(p("प्याक सिर्जना भयो", "Package created"), "ok");
      setForm(null);
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Create failed", "risk");
    }
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <div>
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("कस्टम प्याक र कागजात मूल्य", "Custom packages & document pricing")}</h2>
          <p className="text-[11px] text-[var(--ks-muted)]">{p("किनेको क्रेडिट कुनै पनि भुक्तान कागजातमा प्रयोग हुन्छ", "Purchased credits apply to any paid document generation")}</p>
        </div>
        <Btn size="sm" variant="soft" icon="sparkles" onClick={() => setForm({ slug: "", name_en: "", name_ne: "", price: 9999, quantity: 5 })}>{p("नयाँ प्याक", "New package")}</Btn>
      </div>
      {form && (
        <div className="grid gap-3 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--admin)_5%,transparent)] px-5 py-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.1fr_1.1fr_.7fr_.7fr_auto]">
          <Field label={p("slug", "slug")}><input className={cn(inputCls, "font-mono")} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="custom-pack-5" /></Field>
          <Field label={p("नाम (EN)", "Name (EN)")}><input className={inputCls} value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} /></Field>
          <Field label={p("नाम (NE)", "Name (NE)")}><input className={inputCls} value={form.name_ne} onChange={(e) => setForm({ ...form, name_ne: e.target.value })} /></Field>
          <Field label={p("मूल्य", "Price")}><input className={cn(inputCls, "font-mono")} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("कागजात", "Docs")}><input className={cn(inputCls, "font-mono")} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value.replace(/\D/g, "")) || 1 })} /></Field>
          <div className="flex items-end gap-2">
            <Btn size="sm" variant="primary" icon="check" onClick={create} disabled={saveItem.isPending}>{p("सिर्जना", "Create")}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setForm(null)}>{p("रद्द", "Cancel")}</Btn>
          </div>
        </div>
      )}
      <Table head={[p("प्याक / वस्तु", "Package / item"), p("प्रकार", "Kind"), p("कागजात", "Documents"), p("मूल्य", "Price"), p("स्थिति", "Status"), ""]}>
        {items.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै प्याक छैन", "No packages yet")}</td></tr>}
        {items.map((it) => (
          <tr key={it.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <td className="px-4 py-3.5">
              <p className="text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? it.name.ne : it.name.en}</p>
              <p className="font-mono text-[10px] text-[var(--ks-muted)]">{it.slug}{it.service_slug ? ` → ${it.service_slug}` : ""}</p>
            </td>
            <td className="px-4 py-3.5"><Badge tone={it.kind === "package" ? "admin" : "brand"}>{it.kind === "package" ? p("प्याक", "Package") : p("कागजात", "Document")}</Badge></td>
            <td className="px-4 py-3.5 font-mono text-[11.5px] text-[var(--ink-soft)]">{it.limits.documents ?? "—"}</td>
            <td className="px-4 py-3.5 font-display text-[12.5px] font-bold text-[var(--ink)]">रु {it.price_npr.toLocaleString("en-IN")}</td>
            <td className="px-4 py-3.5"><Badge tone={it.is_active ? "ok" : "muted"}>{it.is_active ? p("सक्रिय", "Active") : p("बन्द", "Off")}</Badge></td>
            <td className="px-4 py-3.5 text-right">
              <div className="flex justify-end gap-1.5">
                <button onClick={async () => { try { await saveItem.mutateAsync({ itemId: it.id, data: { is_active: !it.is_active } }); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold text-[var(--ks-muted)] hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">{it.is_active ? p("बन्द", "Off") : p("सक्रिय", "On")}</button>
                <button onClick={async () => { try { await deleteItem.mutateAsync(it.id); toast(p("हटाइयो", "Removed"), "warn"); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}
                  className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold text-[var(--ks-muted)] hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">{p("हटाउनुहोस्", "Delete")}</button>
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

/* ── Tab 4: service pricing (free / paid / subscription / per doc) ── */
const PRICING_TYPES: Array<{ id: "free" | "paid" | "subscription_included" | "pay_per_document"; en: string; ne: string }> = [
  { id: "free", en: "Free", ne: "निःशुल्क" },
  { id: "paid", en: "Paid (subscription covers)", ne: "भुक्तानी (सदस्यताले ढाकेको)" },
  { id: "subscription_included", en: "Subscription only", ne: "सदस्यता मात्र" },
  { id: "pay_per_document", en: "Pay per document", ne: "प्रति कागजात भुक्तानी" },
];

function ServicePricingTab() {
  const { p, lang, toast } = useApp();
  const { services, refetch } = useAdminServicesPricing();
  const savePricing = useSaveServicePricing();
  const [q, setQ] = useState("");

  const filtered = services.filter((s) => s.slug.includes(q.toLowerCase()) || s.title.en.toLowerCase().includes(q.toLowerCase()) || s.title.ne.includes(q));

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <div>
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("सेवा मूल्य निर्धारण", "Service pricing")}</h2>
          <p className="text-[11px] text-[var(--ks-muted)]">{p("प्रत्येक सेवाको बिलिङ नमुना — निःशुल्क सेवामा असीमित स्विच पनि", "Billing model per service — including the unlimited switch for free services")}</p>
        </div>
        <input className={cn(inputCls, "w-56")} placeholder={p("खोज्नुहोस्…", "Search…")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="max-h-[560px] overflow-y-auto">
        <Table head={[p("सेवा", "Service"), p("नमुना", "Model"), p("मूल्य (रु)", "Price (Rs)"), p("असीमित निःशुल्क", "Unlimited free"), ""]}>
          {filtered.map((s) => (
            <tr key={s.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? s.title.ne : s.title.en}</p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">{s.slug}</p>
              </td>
              <td className="px-4 py-3">
                <select className={cn(inputCls, "min-w-44 py-1.5 text-[11.5px]")} value={s.pricing_type}
                  onChange={async (e) => { try { await savePricing.mutateAsync({ slug: s.slug, data: { pricing_type: e.target.value as "free" | "paid" | "subscription_included" | "pay_per_document" } }); toast(p("नमुना बदलियो", "Model updated"), "ok"); void refetch(); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "risk"); } }}>
                  {PRICING_TYPES.map((t) => <option key={t.id} value={t.id}>{lang === "ne" ? t.ne : t.en}</option>)}
                </select>
              </td>
              <td className="px-4 py-3">
                <input className={cn(inputCls, "w-24 py-1.5 font-mono text-[11.5px]")} defaultValue={s.price_npr}
                  onBlur={async (e) => { const v = Number(e.target.value.replace(/\D/g, "")) || 0; if (v === s.price_npr) return; try { await savePricing.mutateAsync({ slug: s.slug, data: { price_npr: v } }); toast(p("मूल्य बदलियो", "Price updated"), "ok"); void refetch(); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "risk"); } }} />
              </td>
              <td className="px-4 py-3">
                <button onClick={async () => { try { await savePricing.mutateAsync({ slug: s.slug, data: { unlimited_free: !s.unlimited_free } }); void refetch(); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "risk"); } }}
                  className={cn("relative h-5 w-9 rounded-full transition-colors", s.unlimited_free ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")} aria-label="Toggle unlimited free">
                  <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", s.unlimited_free ? "left-[18px]" : "left-0.5")} />
                </button>
              </td>
              <td className="px-4 py-3 text-right">
                <Badge tone={s.pricing_type === "free" ? "ok" : s.pricing_type === "pay_per_document" ? "warn" : "brand"}>
                  {s.pricing_type === "free" ? p("निःशुल्क", "Free") : s.pricing_type === "paid" ? p("सदस्यता/भुक्तानी", "Sub or pay") : s.pricing_type === "subscription_included" ? p("सदस्यता", "Sub only") : p("प्रति कागजात", "Per doc")}
                </Badge>
              </td>
            </tr>
          ))}
        </Table>
      </div>
    </Card>
  );
}

/* ── Tab 5: payment gateways (sandbox / production config) ───── */
const GATEWAY_CONFIG_FIELDS: Record<string, Array<{ key: string; label: string; secret?: boolean }>> = {
  esewa: [{ key: "product_code", label: "Product code" }, { key: "secret_key", label: "Secret key", secret: true }],
  khalti: [{ key: "secret_key", label: "Secret key (test / live)", secret: true }, { key: "public_key", label: "Public key" }],
  connectips: [{ key: "merchant_id", label: "Merchant ID" }, { key: "app_id", label: "App ID" }, { key: "password", label: "Password", secret: true }, { key: "private_key", label: "Private key", secret: true }],
  mobile_banking: [{ key: "merchant_id", label: "Merchant ID (ConnectIPS)" }, { key: "app_id", label: "App ID" }, { key: "password", label: "Password", secret: true }],
  ime_pay: [{ key: "api_key", label: "API key", secret: true }, { key: "module", label: "Module" }],
  phonepe: [{ key: "merchant_id", label: "Merchant ID" }, { key: "salt_key", label: "Salt key", secret: true }, { key: "salt_index", label: "Salt index" }],
};

function GatewaysTab() {
  const { p, toast } = useApp();
  const { gateways, refetch } = useAdminGateways();
  const saveGateway = useSaveGateway();
  const [editing, setEditing] = useState<string | null>(null);
  const [configDraft, setConfigDraft] = useState<Record<string, string>>({});

  const save = async (code: string, data: { is_enabled?: boolean; mode?: "sandbox" | "production"; config?: Record<string, string> }) => {
    try {
      await saveGateway.mutateAsync({ code, data });
      toast(p("गेटवे सेभ भयो", "Gateway saved"), "ok");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed", "risk");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {gateways.map((g) => {
        const fields = GATEWAY_CONFIG_FIELDS[g.code] ?? [];
        const open = editing === g.code;
        return (
          <Card key={g.code} className={cn("p-5", g.is_enabled && "border-[color-mix(in_srgb,var(--admin)_35%,var(--line))]")}>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl font-display text-[11px] font-extrabold text-white" style={{ background: gatewayColor(g.name) }}>{g.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[14px] font-extrabold text-[var(--ink)]">{g.name}</p>
                <p className="text-[10.5px] text-[var(--ks-muted)]">{g.mode === "production" ? "PRODUCTION" : "sandbox"} {g.configured ? "· keys set" : "· no keys (simulator)"}</p>
              </div>
              <button onClick={() => save(g.code, { is_enabled: !g.is_enabled })} disabled={saveGateway.isPending}
                className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", g.is_enabled ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")} aria-label="Toggle gateway">
                <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", g.is_enabled ? "left-[22px]" : "left-0.5")} />
              </button>
            </div>
            {g.note && <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--ks-muted)]">{g.note}</p>}
            {g.code === "phonepe" && !g.configured && (
              <p className="mt-2 rounded-lg border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] px-2.5 py-2 text-[10.5px] font-semibold text-[var(--warn-fg)]">
                {p("नेपाली व्यापारी एकीकरण प्रमाणित नभईसक्कै बन्द छ।", "Disabled until a suitable Nepal merchant integration is verified.")}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded-lg border border-[var(--line)]">
                {(["sandbox", "production"] as const).map((m) => (
                  <button key={m} onClick={() => save(g.code, { mode: m })}
                    className={cn("px-3 py-1.5 font-mono text-[10.5px] font-bold transition-colors", g.mode === m ? "grad-fill text-white" : "bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{m}</button>
                ))}
              </div>
              <Btn size="sm" variant="outline" icon={open ? "close" : "pen"} onClick={() => { setEditing(open ? null : g.code); setConfigDraft({}); }}>{open ? p("बन्द", "Close") : p("कन्फिगर", "Configure")}</Btn>
              {g.mode === "production" && !g.configured && <Badge tone="risk">{p("उत्पादन कुञ्जी चाहियो", "Needs production keys")}</Badge>}
            </div>
            {open && (
              <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4">
                {fields.map((f) => (
                  <Field key={f.key} label={f.label} hint={f.secret && g.config[f.key] ? p("सेट छ — नयाँ लेखेर बदल्नुहोस्", "Set — type a new value to replace") : undefined}>
                    <input className={cn(inputCls, "font-mono text-[11.5px]")} placeholder={g.config[f.key] ? "••••••••" : "—"}
                      value={configDraft[f.key] ?? ""} onChange={(e) => setConfigDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
                  </Field>
                ))}
                <Btn size="sm" variant="primary" icon="check" className="w-full" disabled={Object.values(configDraft).every((v) => !v)}
                  onClick={() => { void save(g.code, { config: Object.fromEntries(Object.entries(configDraft).filter(([, v]) => v)) }); setConfigDraft({}); setEditing(null); }}>
                  {p("कुञ्जी सुरक्षित गर्नुहोस्", "Save keys")}
                </Btn>
                <p className="text-[10px] text-[var(--ks-muted)]">{p("स्यान्डबक्स कुञ्जी पहिले परीक्षण गर्नुहोस् — उत्पादन मोडमा सिमुलेटर कहिल्यै चल्दैन।", "Test with sandbox keys first — the simulator never runs in production mode.")}</p>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* ── Tab 6: rule-based discounts ─────────────────────────────── */
function DiscountsTab() {
  const { p, toast } = useApp();
  const { discounts, refetch } = useAdminDiscounts();
  const saveDiscount = useSaveDiscount();
  const deleteDiscount = useDeleteDiscount();
  const [form, setForm] = useState<{
    name: string;
    type: "percent" | "fixed";
    value: number;
    scope: "all" | "plan" | "service";
    target_slug: string;
    ends_in_days: number;
  } | null>(null);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <div>
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("छुट नियम", "Discount rules")}</h2>
          <p className="text-[11px] text-[var(--ks-muted)]">{p("कूपन बिना स्वचालित छुट — सबै या निश्चित योजनामा", "Automatic discounts without codes — all or specific plans")}</p>
        </div>
        <Btn size="sm" variant="soft" icon="sparkles" onClick={() => setForm({ name: "", type: "percent", value: 5, scope: "all", target_slug: "", ends_in_days: 90 })}>{p("नयाँ नियम", "New rule")}</Btn>
      </div>
      {form && (
        <div className="grid gap-3 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--admin)_5%,transparent)] px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={p("नाम", "Name")}><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Festive season 10% off" /></Field>
          <Field label={p("प्रकार", "Type")}>
            <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as "percent" | "fixed" })}>
              <option value="percent">{p("प्रतिशत", "Percent")}</option>
              <option value="fixed">{p("रुपैयाँ", "Fixed NPR")}</option>
            </select>
          </Field>
          <Field label={p("मान", "Value")}><input className={cn(inputCls, "font-mono")} value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <Field label={p("लागू क्षेत्र", "Scope")}>
            <select className={inputCls} value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as "all" | "plan" | "service", target_slug: "" })}>
              <option value="all">{p("सबै", "All plans & services")}</option>
              <option value="plan">{p("निश्चित योजना", "Specific plan")}</option>
              <option value="service">{p("निश्चित सेवा", "Specific service")}</option>
            </select>
          </Field>
          {form.scope === "plan" && (
            <Field label={p("योजना", "Plan")}>
              <select className={inputCls} value={form.target_slug} onChange={(e) => setForm({ ...form, target_slug: e.target.value })}>
                <option value="">{p("छान्नुहोस्…", "Select…")}</option>
                <option value="free">{p("निःशुल्क", "Free")}</option>
                <option value="daily">{p("दैनिक", "Daily")}</option>
                <option value="monthly">{p("मासिक", "Monthly")}</option>
              </select>
            </Field>
          )}
          {form.scope === "service" && (
            <Field label={p("सेवा slug", "Service slug")}><input className={cn(inputCls, "font-mono")} value={form.target_slug} onChange={(e) => setForm({ ...form, target_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="company-registration" /></Field>
          )}
          <Field label={p("म्याद (दिन, ० = कहिल्यै नसकिने)", "Expiry (days, 0 = never)")}><input className={cn(inputCls, "font-mono")} value={form.ends_in_days} onChange={(e) => setForm({ ...form, ends_in_days: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
          <div className="flex items-end gap-2">
            <Btn size="sm" variant="primary" icon="check" disabled={saveDiscount.isPending}
              onClick={async () => {
                if (form.name.trim().length < 2) { toast(p("नाम आवश्यक", "Name is required"), "warn"); return; }
                if (form.scope !== "all" && !form.target_slug) { toast(p("लक्ष्य छान्नुहोस्", "Select a target"), "warn"); return; }
                try {
                  await saveDiscount.mutateAsync({
                    data: {
                      name: form.name.trim(),
                      type: form.type,
                      value: form.value,
                      scope: form.scope,
                      target_slug: form.scope === "all" ? null : form.target_slug,
                      starts_at: new Date().toISOString(),
                      ends_at: form.ends_in_days > 0 ? new Date(Date.now() + form.ends_in_days * 86400000).toISOString() : null
                    }
                  });
                  toast(p("नियम सिर्जना भयो", "Rule created"), "ok");
                  setForm(null);
                  void refetch();
                } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); }
              }}>
              {p("सिर्जना", "Create")}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setForm(null)}>{p("रद्द", "Cancel")}</Btn>
          </div>
        </div>
      )}
      <div className="divide-y divide-[var(--line)]">
        {discounts.length === 0 && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै नियम छैन", "No rules yet")}</p>}
        {discounts.map((d) => (
          <div key={d.id} className="group flex items-center gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[var(--ink)]">{d.name}</p>
              <p className="text-[10.5px] text-[var(--ks-muted)]">{d.type === "percent" ? `${d.value}%` : `रु ${d.value.toLocaleString("en-IN")}`} · {d.scope}{d.target_slug ? ` → ${d.target_slug}` : ""} · {d.ends_at ? d.ends_at.slice(0, 10) : p("कहिल्यै नसकिने", "no expiry")}</p>
            </div>
            <button onClick={async () => { try { await saveDiscount.mutateAsync({ discountId: d.id, data: { is_active: !d.is_active } }); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}
              className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold text-[var(--ks-muted)] hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">{d.is_active ? p("निष्क्रिय", "Deactivate") : p("सक्रिय", "Activate")}</button>
            <Badge tone={d.is_active ? "ok" : "muted"}>{d.is_active ? p("सक्रिय", "Active") : p("बन्द", "Off")}</Badge>
            <button className="text-[var(--ks-muted)] opacity-0 transition-opacity hover:text-[var(--crimson-fg)] group-hover:opacity-100" aria-label="Delete rule"
              onClick={async () => { try { await deleteDiscount.mutateAsync(d.id); toast(p("नियम हटाइयो", "Rule removed"), "warn"); void refetch(); } catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "risk"); } }}>
              <Icon n="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ── Users manager (Phase 7: full profile, suspension w/ reason + notify) ── */
export function UsersManager() {
  const { p, toast } = useApp();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const [suspendReason, setSuspendReason] = useState("Abuse / spam");
  const [notifyUser, setNotifyUser] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const setStatus = useSetUserStatus();

  const usersQ = useQuery({
    queryKey: ["admin-users", q, filter, roleFilter, page],
    queryFn: () => api.get<ApiUserRow[]>("/users", {
      page,
      per_page: 15,
      q: q || undefined,
      status: filter === "active" || filter === "suspended" ? filter : undefined,
      role: roleFilter === "all" ? undefined : roleFilter,
      sort: "created_at",
    }),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const rolesQ = useAdminRoles();
  const live = usersQ.data?.data;
  const total = usersQ.data?.meta?.total ?? null;
  const totalPages = usersQ.data?.meta?.total_pages ?? 1;

  const rows = live ?? [];
  const roleLabel = (slug: string) => {
    const l = ROLE_LABELS[slug];
    return l ? p(l[0], l[1]) : slug;
  };

  const applyStatus = async (row: { id: string; name: string }, next: "active" | "suspended", reason?: string, notify?: boolean) => {
    if (busyId) return;
    setBusyId(row.id);
    try {
      await setStatus.mutateAsync({ id: row.id, status: next, reason, notify_user: notify });
      toast(next === "suspended"
        ? p(`${row.name} निलम्बित गरियो`, `${row.name} suspended`)
        : p(`${row.name} पुनः सक्रिय गरियो`, `${row.name} reactivated`), next === "suspended" ? "warn" : "ok");
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : p("कार्य असफल भयो", "Action failed"), "warn");
    } finally {
      setBusyId(null);
    }
  };

  const tone = { active: "ok", suspended: "risk", deleted: "muted" } as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("प्रयोगकर्ता व्यवस्थापन", "User Management")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{total !== null ? p(`कुल ${total.toLocaleString("en-IN")} प्रयोगकर्ता`, `${total.toLocaleString("en-IN")} users total`) : p("लोड हुँदै…", "Loading…")}</p>
        </div>
        <div className="flex gap-2">
          <Btn size="sm" variant="outline" icon="file-stack" onClick={() => {
            const from = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
            const to = new Date().toISOString().slice(0, 10);
            window.open(reportDownloadUrl("users", from, to, "csv"), "_blank");
            toast(p("CSV निर्यात सुरु भयो", "CSV export started"), "ok");
          }}>{p("CSV निर्यात", "Export CSV")}</Btn>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-sm">
            <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={p("नाम वा इमेल…", "Name or email…")} className="w-full bg-transparent text-[12.5px] outline-none" />
          </div>
          <select className={cn(inputCls, "w-40 py-2 text-[11.5px]")} value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
            <option value="all">{p("सबै भूमिका", "All roles")}</option>
            {((rolesQ.data as { slug: string }[] | undefined) ?? []).map((r) => (
              <option key={r.slug} value={r.slug}>{roleLabel(r.slug)}</option>
            ))}
          </select>
          <Tabs size="sm" items={[{ id: "all", label: p("सबै", "All"), count: total ?? undefined }, { id: "active", label: p("सक्रिय", "Active") }, { id: "suspended", label: p("निलम्बित", "Suspended") }]} active={filter} onChange={(v) => { setFilter(v); setPage(1); }} />
        </div>
        <Table head={[p("प्रयोगकर्ता", "User"), p("भूमिका", "Role"), p("स्थिति", "Status"), p("दर्ता मिति", "Joined"), p("कार्य", "Actions")]}>
          {usersQ.isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</td></tr>}
          {rows.map((u) => (
            <tr key={u.id} className="cursor-pointer border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]" onClick={() => setProfileId(u.id)}>
              <td className="px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full grad-fill font-display text-[10.5px] font-extrabold text-white">
                    {u.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{u.full_name}</p>
                    <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{u.email ?? "—"} · {u.phone ?? "—"}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3.5">
                <div className="flex flex-wrap gap-1">
                  {u.roles.map((r) => <Badge key={r} tone={r === "super_admin" || r === "admin" ? "admin" : "muted"}>{roleLabel(r)}</Badge>)}
                </div>
              </td>
              <td className="px-4 py-3.5"><Badge tone={tone[u.status as keyof typeof tone] ?? "muted"}>{u.status}</Badge></td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">{new Date(u.created_at).toLocaleDateString()}</td>
              <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                <div className="flex gap-1.5">
                  <button onClick={() => setProfileId(u.id)}
                    className="rounded-lg border border-[var(--line)] px-2 py-1.5 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                    {p("प्रोफाइल", "Profile")}
                  </button>
                  {u.status !== "deleted" && (
                    <button onClick={() => (u.status === "suspended" ? void applyStatus(u, "active") : setConfirm(u))}
                      className={cn("rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition-colors",
                        u.status === "suspended" ? "border-[color-mix(in_srgb,var(--success)_40%,var(--line))] text-[var(--success-fg)] hover:bg-[color-mix(in_srgb,var(--success)_10%,transparent)]" : "border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] text-[var(--crimson-fg)] hover:bg-[color-mix(in_srgb,var(--crimson)_10%,transparent)]")}>
                      {u.status === "suspended" ? p("पुनः सक्रिय", "Reactivate") : p("निलम्बन", "Suspend")}
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {!usersQ.isLoading && rows.length === 0 && <tr><td colSpan={5} className="px-5 py-12 text-center text-[13px] text-[var(--ks-muted)]">{p("कुनै प्रयोगकर्ता भेटिएन।", "No users match that filter.")}</td></tr>}
        </Table>
        {live && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3">
            <Btn size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>{p("अघिल्लो", "Previous")}</Btn>
            <span className="font-mono text-[11px] text-[var(--ks-muted)]">{page} / {totalPages}</span>
            <Btn size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((v) => Math.min(totalPages, v + 1))}>{p("अर्को", "Next")}</Btn>
          </div>
        )}
      </Card>

      {/* suspend modal — reason + notify are sent to the API and audited */}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={p("प्रयोगकर्ता निलम्बन", "Suspend user")} sub={confirm?.name ?? ""}>
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-[color-mix(in_srgb,var(--crimson)_30%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_7%,transparent)] p-4">
            <Icon n="warn" className="h-5 w-5 shrink-0 text-[var(--crimson-fg)]" />
            <p className="text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
              {p("निलम्बन गरेपछि सबै सत्र तुरुन्तै खारेज हुन्छन् र नयाँ कागजात बनाउन सकिँदैन। कारण अडिट लगमा अभिलेखित हुन्छ।",
                "Suspension revokes every active session immediately and blocks new documents. The reason is written to the audit log.")}
            </p>
          </div>
          <Field label={p("कारण", "Reason")} required>
            <select className={inputCls} value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)}>
              <option>{p("भुक्तानी असफल", "Payment failed")}</option>
              <option>{p("दुरुपयोग / स्प्याम", "Abuse / spam")}</option>
              <option>{p("नक्कली परिचय", "Identity could not be verified")}</option>
              <option>{p("ग्राहकको अनुरोध", "Customer request")}</option>
              <option>{p("अन्य", "Other")}</option>
            </select>
          </Field>
          <button onClick={() => setNotifyUser((v) => !v)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--admin)_40%,var(--line))]">
            <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", notifyUser ? "bg-[var(--admin)]" : "bg-[var(--line-strong)]")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", notifyUser ? "left-[18px]" : "left-0.5")} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[var(--ink)]">{p("प्रयोगकर्तालाई सूचना पठाउनुहोस्", "Notify the user")}</p>
              <p className="text-[11px] text-[var(--ks-muted)]">{p("इन-एप सूचना — नेपाली/अंग्रेजी टेम्प्लेटबाट", "In-app notification — rendered from the NE/EN template")}</p>
            </div>
          </button>
          <div className="flex gap-2">
            <Btn variant="outline" className="flex-1" onClick={() => setConfirm(null)}>{p("रद्द", "Cancel")}</Btn>
            <Btn variant="crimson" className="flex-1" icon="shield-x" disabled={setStatus.isPending}
              onClick={() => { if (confirm) void applyStatus(confirm, "suspended", suspendReason, notifyUser); setConfirm(null); }}>
              {p("निलम्बन पुष्टि", "Confirm suspension")}
            </Btn>
          </div>
        </div>
      </Modal>

      {/* user 360° profile */}
      {profileId && <UserProfileModal userId={profileId} onClose={() => setProfileId(null)} />}
    </div>
  );
}

/* ── user profile modal (Phase 7 §2 — one aggregate endpoint) ── */
function UserProfileModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { p, lang } = useApp();
  const q = useUserProfile(userId);
  const [tab, setTab] = useState("activity");
  const d = q.data;
  const c = d?.counts ?? {};
  const tone = { active: "ok", suspended: "risk", deleted: "muted" } as const;

  return (
    <Modal open onClose={onClose} wide
      title={d ? d.user.full_name : p("प्रयोगकर्ता प्रोफाइल", "User profile")}
      sub={d ? (d.user.email ?? d.user.phone ?? "") : ""}>
      {q.isLoading || !d ? (
        <p className="py-12 text-center text-[12.5px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={tone[d.user.status as keyof typeof tone] ?? "muted"}>{d.user.status}</Badge>
            <Badge tone="muted">{d.user.account_type}</Badge>
            <Badge tone="muted">{d.user.locale}</Badge>
            {d.user.roles.map((r) => <Badge key={r} tone={r === "super_admin" || r === "admin" ? "admin" : "brand"}>{r}</Badge>)}
            <span className="ml-auto font-mono text-[10px] text-[var(--ks-muted)]">
              {p("अन्तिम लगइन", "last login")}: {d.user.last_login_at ? new Date(d.user.last_login_at).toLocaleString() : "—"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              [p("कागजात", "Documents"), c.documents ?? 0],
              [p("कम्पनी", "Companies"), c.companies ?? 0],
              [p("सदस्यता", "Subscriptions"), c.subscriptions ?? 0],
              [p("लेनदेन", "Transactions"), c.transactions ?? 0],
              [p("जीवनकाल मूल्य (रु)", "Lifetime value (Rs)"), (c.lifetime_value_npr ?? 0).toLocaleString("en-IN")],
            ].map(([l, v]) => (
              <div key={String(l)} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                <p className="text-[10px] text-[var(--ks-muted)]">{l as string}</p>
                <p className="mt-0.5 font-display text-[15px] font-extrabold text-[var(--ink)]">{String(v)}</p>
              </div>
            ))}
          </div>

          <Tabs size="sm" active={tab} onChange={setTab} items={[
            { id: "activity", label: p("गतिविधि", "Activity"), count: d.activity.length },
            { id: "subscriptions", label: p("सदस्यता", "Subscriptions"), count: d.subscriptions.length },
            { id: "companies", label: p("कम्पनी", "Companies"), count: d.companies.length },
            { id: "documents", label: p("कागजात", "Documents"), count: d.documents.length },
          ]} />

          <div className="max-h-[340px] overflow-y-auto thin-scroll rounded-xl border border-[var(--line)]">
            {tab === "activity" && (d.activity.length === 0 ? <EmptyRow label={p("अभिलेख छैन", "No activity recorded")} /> : d.activity.map((a) => (
              <div key={a.id} className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-2.5 last:border-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]"><Icon n="clipboard-check" className="h-3.5 w-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[11px] font-semibold text-[var(--ink)]">{a.action}</p>
                  <p className="truncate text-[10px] text-[var(--ks-muted)]">{a.entity_type ?? "—"} · {a.ip_address ?? "—"}</p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-[var(--ks-muted)]">{new Date(a.created_at).toLocaleDateString()}</span>
              </div>
            )))}
            {tab === "subscriptions" && (d.subscriptions.length === 0 ? <EmptyRow label={p("सदस्यता छैन", "No subscriptions")} /> : d.subscriptions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-2.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-[var(--ink)]">{s.plan_slug} · {s.billing_period}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">{(s.starts_at ?? "").slice(0, 10)} → {(s.ends_at ?? "").slice(0, 10)}</p>
                </div>
                <Badge tone={s.status === "active" ? "ok" : s.status === "cancelled" ? "muted" : "warn"}>{s.status}</Badge>
              </div>
            )))}
            {tab === "companies" && (d.companies.length === 0 ? <EmptyRow label={p("कम्पनी छैन", "No companies")} /> : d.companies.map((cm) => (
              <div key={cm.id} className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-2.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-[var(--ink)]">{lang === "ne" ? cm.name_ne : cm.name_en}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">{cm.company_type} · {new Date(cm.created_at).toLocaleDateString()}</p>
                </div>
                <Badge tone={cm.status === "active" ? "ok" : "muted"}>{cm.status}</Badge>
              </div>
            )))}
            {tab === "documents" && (d.documents.length === 0 ? <EmptyRow label={p("कागजात छैन", "No documents")} /> : d.documents.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-2.5 last:border-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ks-muted)]"><Icon n="file-text" className="h-3.5 w-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-[var(--ink)]">{doc.title}</p>
                  <p className="font-mono text-[10px] text-[var(--ks-muted)]">{doc.doc_number ?? "—"}</p>
                </div>
                <Badge tone={doc.status === "generated" ? "brand" : "muted"}>{doc.status}</Badge>
              </div>
            )))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function EmptyRow({ label }: { label: string }) {
  return <p className="px-4 py-10 text-center text-[12px] text-[var(--ks-muted)]">{label}</p>;
}

/* ── Role management + permission matrix ────────────────────── */
export function RolesManager() {
  const { p, lang, toast } = useApp();
  const [role, setRole] = useState("admin");
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>(() => {
    const seed: Record<string, Record<string, boolean>> = {};
    ROLES.forEach((r) => {
      seed[r.id] = {};
      MODULES.forEach((m, mi) => PERMS.forEach((perm, pi) => {
        const strength = ROLES.findIndex((x) => x.id === r.id);
        seed[r.id][`${m}-${perm}`] = strength === 0 ? true : strength === 1 ? pi < 5 || mi < 4 : strength === 2 ? pi < 3 : strength === 3 ? mi >= 5 && pi < 3 : strength === 4 ? mi >= 7 && pi < 2 : pi === 0;
      }));
    });
    return seed;
  });
  const [addRole, setAddRole] = useState(false);
  const savePerms = useSaveRolePermissions();
  const createRoleM = useCreateRole();
  const [newRole, setNewRole] = useState({ name_en: "", name_ne: "", description: "", base_role: "" });

  /* live roles + permission catalogue; the prototype matrix stays as fallback (403/offline) */
  const rolesQ = useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => (await api.get<ApiRoleRow[]>("/admin/roles")).data,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const permsQ = useQuery({
    queryKey: ["admin-permissions"],
    queryFn: async () => (await api.get<Record<string, ApiPermRow[]>>("/admin/permissions")).data,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const liveRoles = rolesQ.data;
  const livePerms = permsQ.data;

  const roleList = liveRoles
    ? liveRoles.map((r) => ({ id: r.slug, name: bi(r.name_ne, r.name_en), users: r.user_count, color: ROLE_COLORS[r.slug] ?? "var(--admin)" }))
    : ROLES;
  const modules = livePerms ? Object.keys(livePerms) : MODULES;
  const cur = roleList.find((r) => r.id === role) ?? roleList[0];

  /* seed the matrix from the real permission slugs once both catalogues load */
  useEffect(() => {
    if (!liveRoles || !livePerms) return;
    const mods = Object.keys(livePerms);
    const next: Record<string, Record<string, boolean>> = {};
    for (const r of liveRoles) {
      next[r.slug] = {};
      for (const m of mods) {
        for (const perm of PERMS) {
          next[r.slug][`${m}-${perm}`] = r.permissions.includes(`${m}.${perm.toLowerCase()}`);
        }
      }
    }
    setMatrix(next);
  }, [liveRoles, livePerms]);

  /* keep the selection valid when the real role set replaces the prototype set */
  useEffect(() => {
    if (!liveRoles || liveRoles.length === 0) return;
    if (!liveRoles.some((r) => r.slug === role)) setRole(liveRoles[0].slug);
  }, [liveRoles, role]);

  const toggle = (m: string, perm: string) =>
    setMatrix((x) => ({ ...x, [role]: { ...(x[role] ?? {}), [`${m}-${perm}`]: !x[role]?.[`${m}-${perm}`] } }));

  const granted = useMemo(() => Object.values(matrix[role] ?? {}).filter(Boolean).length, [matrix, role]);
  const total = modules.length * PERMS.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("भूमिका व्यवस्थापन", "Role Management")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("मोड्युल अनुसार हेर्ने/बनाउने/सम्पादन/मेटाउने/निर्यात/स्वीकृति अनुमति", "View, create, edit, delete, export and approve rights per module")}</p>
        </div>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setAddRole(true)}>{p("नयाँ भूमिका", "New role")}</Btn>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {roleList.map((r, i) => {
          const on = role === r.id;
          return (
            <Reveal key={r.id} d={i * 60}>
              <button onClick={() => setRole(r.id)} className="w-full text-left">
                <Card hover className={cn("relative h-full overflow-hidden p-4", on && "border-[color-mix(in_srgb,var(--admin)_55%,var(--line))]")}>
                  {on && <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: r.color }} />}
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: r.color }}>
                    <Icon n="shield-check" className="h-4 w-4" />
                  </span>
                  <p className="mt-3 font-display text-[13px] font-extrabold leading-tight text-[var(--ink)]">{lang === "ne" ? r.name.ne : r.name.en}</p>
                  <p className="mt-1 text-[11px] text-[var(--ks-muted)]">{r.users} {p("प्रयोगकर्ता", "users")}</p>
                  <div className="mt-2.5"><Meter pct={(granted / total) * 100} color={r.color} /></div>
                </Card>
              </button>
            </Reveal>
          );
        })}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">
              {p("अनुमति म्याट्रिक्स", "Permission matrix")} · {lang === "ne" ? cur.name.ne : cur.name.en}
            </h2>
            <p className="text-[11.5px] text-[var(--ks-muted)]">{granted}/{total} {p("अनुमति प्रदान", "permissions granted")}</p>
          </div>
          <div className="flex gap-2">
            <Btn size="sm" variant="outline" onClick={() => setMatrix((x) => ({ ...x, [role]: Object.fromEntries(Object.keys(x[role] ?? {}).map((k) => [k, false])) }))}>{p("सबै हटाउनुहोस्", "Clear all")}</Btn>
            <Btn size="sm" variant="primary" icon="check" disabled={savePerms.isPending}
              onClick={async () => {
                const grantedSlugs = modules.flatMap((m) => PERMS.filter((perm) => matrix[role]?.[`${m}-${perm}`]).map((perm) => `${m}.${perm.toLowerCase()}`));
                try {
                  await savePerms.mutateAsync({ slug: role, permissions: grantedSlugs });
                  toast(p(`${grantedSlugs.length} अनुमति सुरक्षित भयो`, `${grantedSlugs.length} permissions saved`), "ok");
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : p("सुरक्षित गर्न असफल", "Save failed"), "warn");
                }
              }}>{p("सुरक्षित", "Save role")}</Btn>
          </div>
        </div>
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--panel)]">
                <th className="sticky left-0 z-10 bg-[var(--panel-solid)] px-5 py-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ks-muted)]">{p("मोड्युल", "Module")}</th>
                {PERMS.map((perm) => (
                  <th key={perm} className="px-3 py-3 text-center text-[10.5px] font-bold uppercase tracking-[0.1em] text-[var(--ks-muted)]">
                    <button onClick={() => { const all = modules.every((m) => matrix[role]?.[`${m}-${perm}`]); setMatrix((x) => ({ ...x, [role]: { ...(x[role] ?? {}), ...Object.fromEntries(modules.map((m) => [`${m}-${perm}`, !all])) } })); }}
                      className="transition-colors hover:text-[var(--admin-fg)]">{perm}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((m, mi) => (
                <tr key={m} className={cn("border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_5%,transparent)]", mi % 2 && "bg-[color-mix(in_srgb,var(--ks-muted)_3%,transparent)]")}>
                  <td className="sticky left-0 z-10 bg-[var(--panel-solid)] px-5 py-3 text-[12.5px] font-semibold text-[var(--ink)]">{livePerms ? m.charAt(0).toUpperCase() + m.slice(1) : m}</td>
                  {PERMS.map((perm) => {
                    const on = matrix[role]?.[`${m}-${perm}`];
                    return (
                      <td key={perm} className="px-3 py-3 text-center">
                        <button onClick={() => toggle(m, perm)} role="checkbox" aria-checked={on} aria-label={`${m} ${perm}`}
                          className={cn("mx-auto flex h-6 w-6 items-center justify-center rounded-[7px] border transition-all duration-200 hover:scale-110",
                            on ? "border-transparent text-white shadow-[0_6px_16px_-8px_var(--admin)]" : "border-[var(--line-strong)] text-transparent hover:border-[var(--admin)]")}>
                          <span className={cn("flex h-full w-full items-center justify-center rounded-[6px]", on && "text-white")}
                            style={on ? { background: cur.color } : undefined}>
                            <Icon n="check" className="h-3.5 w-3.5" sw={3} />
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-[var(--line)] px-5 py-3 text-[11px] text-[var(--ks-muted)]">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: cur.color }} />{p("अनुमति छ", "Granted")}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border border-[var(--line-strong)]" />{p("अनुमति छैन", "Denied")}</span>
          <span className="ml-auto">{p("स्तम्भ शीर्षक क्लिक गरेमा त्यो अनुमति सबै मोड्युलमा टगल हुन्छ", "Click a column header to toggle that permission across all modules")}</span>
        </div>
      </Card>

      <Modal open={addRole} onClose={() => setAddRole(false)} title={p("नयाँ भूमिका सिर्जना", "Create a new role")} sub={p("अनुमति म्याट्रिक्स पछि सम्पादन गर्न सकिन्छ", "The permission matrix can be edited afterwards")}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const slug = newRole.name_en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
          if (!slug || !newRole.name_ne) { toast(p("नाम दुवै भाषामा आवश्यक", "Both names are required"), "warn"); return; }
          try {
            await createRoleM.mutateAsync({ slug, name_en: newRole.name_en, name_ne: newRole.name_ne, description: newRole.description || undefined, base_role: newRole.base_role || undefined });
            toast(p(`भूमिका '${slug}' सिर्जना भयो`, `Role '${slug}' created`), "ok");
            setAddRole(false);
            setRole(slug);
          } catch (err) {
            toast(err instanceof ApiError ? err.message : p("सिर्जना असफल", "Create failed"), "warn");
          }
        }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={p("भूमिकाको नाम (अंग्रेजी)", "Role name (English)")} required>
              <input className={inputCls} placeholder="Regional Manager" required value={newRole.name_en} onChange={(e) => setNewRole({ ...newRole, name_en: e.target.value })} />
            </Field>
            <Field label={p("भूमिकाको नाम (नेपाली)", "Role name (Nepali)")} required>
              <input className={inputCls} placeholder="क्षेत्रीय व्यवस्थापक" required value={newRole.name_ne} onChange={(e) => setNewRole({ ...newRole, name_ne: e.target.value })} />
            </Field>
          </div>
          <Field label={p("आधार भूमिका (अनुमति प्रतिलिपि)", "Base role (copy permissions from)")}>
            <select className={inputCls} value={newRole.base_role} onChange={(e) => setNewRole({ ...newRole, base_role: e.target.value })}>
              <option value="">—</option>
              {roleList.filter((r) => r.id !== "super_admin" && r.id !== "customer").map((r) => <option key={r.id} value={r.id}>{lang === "ne" ? r.name.ne : r.name.en}</option>)}
            </select>
          </Field>
          <Field label={p("विवरण", "Description")}>
            <textarea className={cn(inputCls, "min-h-[70px]")} placeholder={p("यो भूमिकाको जिम्मेवारी…", "Responsibilities of this role…")} value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} />
          </Field>
          <div className="flex gap-2">
            <Btn type="button" variant="outline" className="flex-1" onClick={() => setAddRole(false)}>{p("रद्द", "Cancel")}</Btn>
            <Btn type="submit" variant="primary" className="flex-1" iconRight="arrow" disabled={createRoleM.isPending}>{p("सिर्जना गर्नुहोस्", "Create role")}</Btn>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ── Payments / reconciliation ──────────────────────────────── */
export function PaymentsOps() {
  const { p, lang, toast } = useApp();
  /* Phase 3 — sections: gateway transactions · QR payment
     verification queue · Khalti QR setup (upload / instructions) */
  const [tab, setTab] = useState("txns");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("भुक्तानी तथा प्रमाणीकरण", "Payments & Verification")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("गेटवे लेनदेन, खल्ती QR प्रमाणीकरण र मिलान", "Gateway transactions, Khalti QR verification and reconciliation")}</p>
        </div>
        <Btn size="sm" variant="primary" icon="file-stack" onClick={() => downloadStatement("all")}>{p("CSV निर्यात", "Export CSV")}</Btn>
      </div>
      <Tabs
        items={[
          { id: "txns", label: p("लेनदेन", "Transactions") },
          { id: "verify", label: p("QR प्रमाणीकरण", "QR Verification") },
          { id: "qr", label: p("खल्ती QR सेटअप", "Khalti QR Setup") },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "txns" && <TransactionsTabContent />}
      {tab === "verify" && <VerificationQueueTab />}
      {tab === "qr" && <QrSetupTab />}
    </div>
  );
}

function TransactionsTabContent() {
  const { p, lang, toast } = useApp();
  const { stats, isLoading: statsLoading, refetch: refetchStats } = useAdminBillingStats();
  const [gw, setGw] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const { transactions, isLoading: txnsLoading, refetch: refetchTxns } = useAdminTransactions(
    gw === "all" ? undefined : gatewayCodeOf(gw),
    statusFilter === "all" ? undefined : statusFilter
  );
  const { refunds, refetch: refetchRefunds } = useAdminRefunds();
  const { events: webhookEvents, refetch: refetchEvents } = useAdminWebhookEvents();
  /* Phase 7 §5 — all invoices (staff sees every user's invoices) */
  const invoicesQ = useQuery({
    queryKey: ["admin", "invoices"],
    queryFn: async () => (await api.get<Array<{ id: string; invoice_no: string; kind: string; total_npr: number; status: string; created_at: string; user_id: string }>>("/payments/invoices", { per_page: 8 })).data,
    staleTime: 30_000,
    retry: 1,
  });
  const invoices = invoicesQ.data ?? [];
  const refundAction = useRefundAction();
  const reconcile = useReconcileTxn();
  const manualVerify = useManualVerifyTxn();
  const [busyId, setBusyId] = useState<string | null>(null);

  const tone = { success: "ok", pending: "warn", failed: "risk", refunded: "muted" } as const;
  const gatewayNames = ["Khalti", "eSewa", "Connect IPS", "Mobile Banking", "IME Pay"];
  const totalSuccess = stats?.success_count ?? 0;
  const totalTxns = (stats?.success_count ?? 0) + (stats?.failed_count ?? 0) + (stats?.pending_count ?? 0);

  const gwLabel = (code: string) =>
    code === "connectips" ? "Connect IPS" : code === "ime_pay" ? "IME Pay" : code === "mobile_banking" ? "Mobile Banking" : code === "esewa" ? "eSewa" : code === "khalti" ? "Khalti" : code === "manual" ? "Khalti QR" : code;

  const runRefund = async (refundId: string, action: "approve" | "reject" | "process") => {
    setBusyId(refundId);
    try {
      await refundAction.mutateAsync({ refundId, action });
      toast(p(`रिफन्ड ${action === "approve" ? "स्वीकृत" : action === "reject" ? "अस्वीकृत" : "प्रशोधित"}`, `Refund ${action}d`), "ok");
      void refetchRefunds();
      void refetchTxns();
      void refetchStats();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Refund action failed", "risk");
    } finally {
      setBusyId(null);
    }
  };

  const runReconcile = async (txnId: string) => {
    setBusyId(txnId);
    try {
      const res = await reconcile.mutateAsync(txnId) as { note?: string };
      toast(res?.note ?? p("मिलान सम्पन्न", "Reconciled"), "ok");
      void refetchTxns();
      void refetchStats();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Reconciliation failed", "risk");
    } finally {
      setBusyId(null);
    }
  };

  /* Phase 2 — admin payment verification (bank-transfer / manual
     evidence). Verifying settles the transaction and releases the
     purchased document; rejecting closes the purchase session. */
  const runManualVerify = async (txnId: string, decision: "verify" | "reject") => {
    setBusyId(txnId);
    try {
      const res = await manualVerify.mutateAsync({ txnId, decision });
      toast(res?.note ?? (decision === "verify" ? p("भुक्तानी प्रमाणित", "Payment verified") : p("भुक्तानी अस्वीकृत", "Payment rejected")), "ok");
      void refetchTxns();
      void refetchStats();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Verification failed", "risk");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [p("आजको संकलन", "Collected today"), `रु ${(stats?.collected_today_npr ?? 0).toLocaleString("en-IN")}`, "wallet", "var(--admin)"],
          [p("सफल लेनदेन", "Successful"), `${totalSuccess} / ${totalTxns}`, "check", "var(--success)"],
          [p("असफल / बाँकी", "Failed / pending"), `${stats?.failed_count ?? 0} / ${stats?.pending_count ?? 0}`, "warn", "var(--crimson)"],
          [p("रिफन्ड (रु)", "Refunds (Rs)"), `रु ${(stats?.refunds.amount_npr ?? 0).toLocaleString("en-IN")}`, "receipt", "var(--warn)"],
        ].map(([l, v, ic, c], i) => (
          <Reveal key={i} d={i * 70}>
            <Card hover className="p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)]" style={{ color: c as string }}>
                <Icon n={ic as string} className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-4 font-display text-[20px] font-extrabold tracking-tight text-[var(--ink)]">{statsLoading ? "…" : (v as string)}</p>
              <p className="mt-1 text-[11.5px] font-semibold text-[var(--ks-muted)]">{l as string}</p>
            </Card>
          </Reveal>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("लेनदेन", "Transactions")}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Tabs size="sm" items={[{ id: "all", label: p("सबै", "All") }, ...gatewayNames.map((x) => ({ id: x, label: x }))]} active={gw} onChange={setGw} />
            <select className={cn(inputCls, "w-32 py-1.5 text-[11.5px]")} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">{p("सबै स्थिति", "All status")}</option>
              <option value="success">success</option>
              <option value="pending">pending</option>
              <option value="failed">failed</option>
              <option value="refunded">refunded</option>
            </select>
          </div>
        </div>
        <Table head={["TXN ID", p("प्रयोगकर्ता", "User"), p("विवरण", "Detail"), p("गेटवे", "Gateway"), p("रकम", "Amount"), p("मिति", "Date"), p("स्थिति", "Status"), ""]}>
          {txnsLoading && (
            <tr><td colSpan={8} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</td></tr>
          )}
          {!txnsLoading && transactions.length === 0 && (
            <tr><td colSpan={8} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै लेनदेन छैन", "No transactions")}</td></tr>
          )}
          {transactions.map((t) => (
            <tr key={t.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3.5 font-mono text-[10.5px] text-[var(--ks-muted)]">{t.id.slice(0, 13)}…</td>
              <td className="px-4 py-3.5 text-[12px] font-semibold text-[var(--ink)]">{(t as { user_email?: string }).user_email ?? "—"}</td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">
                {(t as { invoice_no?: string }).invoice_no ?? t.document_id ? p("कागजात", "Document") : "—"}
                {t.verified_at ? <span className="ml-1 text-[9.5px] font-bold text-[var(--success-fg)]">✓ verified</span> : null}
              </td>
              <td className="px-4 py-3.5">
                <span className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10.5px] font-bold" style={{ color: gatewayColor(gwLabel(t.gateway)) }}>{gwLabel(t.gateway)}</span>
              </td>
              <td className="px-4 py-3.5 font-display text-[12.5px] font-bold text-[var(--ink)]">
                रु {t.amount_npr.toLocaleString("en-IN")}
                {t.refunded_npr > 0 ? <span className="ml-1 text-[10px] font-normal text-[var(--warn-fg)]">−{t.refunded_npr.toLocaleString("en-IN")}</span> : null}
              </td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ks-muted)]">{t.created_at.slice(0, 10)}</td>
              <td className="px-4 py-3.5"><Badge tone={tone[t.status]}>{t.status}</Badge></td>
              <td className="px-4 py-3.5 text-right">
                {t.status === "success" ? (
                  <span className="text-[10px] text-[var(--ks-muted)]">{p("रिफन्ड तलको सेक्शनबाट", "via refunds below")}</span>
                ) : t.status === "failed" || t.status === "pending" ? (
                  <div className="flex items-center justify-end gap-1.5">
                    {t.status === "pending" && (
                      <button onClick={() => runManualVerify(t.id, "verify")} disabled={busyId === t.id}
                        title={p("भुक्तानी प्रमाणित गर्नुहोस् — कागजात खुल्छ", "Verify the payment — releases the purchased document")}
                        className="rounded-lg border border-[color-mix(in_srgb,var(--success)_40%,var(--line))] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-2 py-1.5 text-[10.5px] font-bold text-[var(--success-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--success)_20%,transparent)] disabled:opacity-50">
                        {busyId === t.id ? "…" : p("प्रमाणित", "Verify")}
                      </button>
                    )}
                    {t.status === "pending" && (
                      <button onClick={() => runManualVerify(t.id, "reject")} disabled={busyId === t.id}
                        title={p("भुक्तानी अस्वीकार गर्नुहोस्", "Reject the payment evidence")}
                        className="rounded-lg border border-[color-mix(in_srgb,var(--crimson)_40%,var(--line))] px-2 py-1.5 text-[10.5px] font-bold text-[var(--crimson-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] disabled:opacity-50">
                        {p("अस्वीकार", "Reject")}
                      </button>
                    )}
                    <button onClick={() => runReconcile(t.id)} disabled={busyId === t.id}
                      title={p("गेटवेबाट पुनः जाँच", "Re-check with the gateway")}
                      className="rounded-lg border border-[var(--line)] px-2 py-1.5 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)] disabled:opacity-50">
                      {p("मिलान", "Reconcile")}
                    </button>
                  </div>
                ) : <span className="text-[10.5px] text-[var(--ks-muted)]">—</span>}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("रिफन्ड अनुरोध", "Refund requests")}</h2>
            <Badge tone="admin">{refunds.length}</Badge>
          </div>
          <div className="max-h-96 divide-y divide-[var(--line)] overflow-y-auto">
            {refunds.length === 0 && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै रिफन्ड अनुरोध छैन", "No refund requests")}</p>}
            {refunds.map((r) => (
              <div key={r.id} className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-[var(--ink)]">{r.user_name ?? r.user_email ?? "—"} · रु {r.amount_npr.toLocaleString("en-IN")}</p>
                    <p className="truncate text-[10.5px] text-[var(--ks-muted)]">{r.reason ?? "—"} · {r.invoice_no ?? r.transaction_id.slice(0, 10)} · {r.created_at.slice(0, 10)}</p>
                  </div>
                  <Badge tone={r.status === "processed" ? "ok" : r.status === "rejected" ? "risk" : r.status === "requested" ? "warn" : "brand"}>{r.status}</Badge>
                </div>
                {r.status === "requested" && (
                  <div className="mt-2 flex gap-2">
                    <Btn size="sm" variant="soft" className="flex-1" disabled={busyId === r.id} onClick={() => runRefund(r.id, "approve")}>{p("स्वीकृत", "Approve")}</Btn>
                    <Btn size="sm" variant="outline" className="flex-1" disabled={busyId === r.id} onClick={() => runRefund(r.id, "reject")}>{p("अस्वीकार", "Reject")}</Btn>
                  </div>
                )}
                {r.status === "approved" && (
                  <Btn size="sm" variant="primary" className="mt-2 w-full" disabled={busyId === r.id} onClick={() => runRefund(r.id, "process")}>{p("गेटवेमार्फत फिर्ता", "Process refund")}</Btn>
                )}
                {r.status === "processed" && r.gateway_ref && (
                  <p className="mt-1 font-mono text-[10px] text-[var(--ks-muted)]">ref: {r.gateway_ref}</p>
                )}
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("गेटवे स्वास्थ्य", "Gateway health")}</h2>
            <ul className="mt-4 space-y-3">
              {(stats?.gateways ?? []).map((g) => (
                <li key={g.gateway} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[10px] font-extrabold text-white" style={{ background: gatewayColor(gwLabel(g.gateway)) }}>{gwLabel(g.gateway).slice(0, 2).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--ink)]">{gwLabel(g.gateway)}</span>
                      <span className="font-mono text-[var(--ks-muted)]">{g.n} · रु {g.collected.toLocaleString("en-IN")}</span>
                    </div>
                    <Meter className="mt-1" pct={Math.max(2, g.success_rate)} color={gatewayColor(gwLabel(g.gateway))} />
                  </div>
                </li>
              ))}
              {(stats?.gateways ?? []).length === 0 && <p className="py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै लेनदेन छैन", "No transactions yet")}</p>}
            </ul>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
              <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("वेबहुक अभिलेख", "Webhook ledger")}</h2>
              <Btn size="sm" variant="ghost" onClick={() => refetchEvents()}>{p("ताजा", "Refresh")}</Btn>
            </div>
            <div className="max-h-60 divide-y divide-[var(--line)] overflow-y-auto">
              {webhookEvents.length === 0 && <p className="px-5 py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै वेबहुक छैन", "No webhooks recorded")}</p>}
              {webhookEvents.slice(0, 12).map((e) => (
                <div key={e.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md", e.signature_valid ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success-fg)]" : "bg-[color-mix(in_srgb,var(--crimson)_14%,transparent)] text-[var(--crimson-fg)]")}>
                    <Icon n={e.signature_valid ? "check" : "close"} className="h-3 w-3" sw={2.6} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-[var(--ink)]">{e.gateway} · {e.event_type}</p>
                    <p className="truncate text-[10px] text-[var(--ks-muted)]">{e.received_at.slice(0, 19).replace("T", " ")} · {e.status_before ?? "—"} → {e.status_after ?? "—"}{e.error ? ` · ${e.error}` : ""}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("तुरुन्तैका बिल", "Recent invoices")}</h2>
          <Badge tone="admin">{invoices.length}</Badge>
        </div>
        <Table head={[p("बिल नं.", "Invoice no."), p("प्रकार", "Kind"), p("कुल (रु)", "Total (Rs)"), p("स्थिति", "Status"), p("मिति", "Date"), ""]}>
          {invoices.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै बिल छैन", "No invoices yet")}</td></tr>}
          {invoices.map((inv) => (
            <tr key={inv.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3 font-mono text-[11px] font-bold text-[var(--ink)]">{inv.invoice_no}</td>
              <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{inv.kind}</td>
              <td className="px-4 py-3 font-display text-[12.5px] font-bold text-[var(--ink)]">रु {inv.total_npr.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3"><Badge tone={inv.status === "paid" ? "ok" : inv.status === "refunded" ? "warn" : inv.status === "void" ? "muted" : "risk"}>{inv.status}</Badge></td>
              <td className="px-4 py-3 text-[11px] text-[var(--ks-muted)]">{inv.created_at.slice(0, 10)}</td>
              <td className="px-4 py-3 text-right">
                <a href={apiUrl(`/payments/invoices/${inv.id}/download`)} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1.5 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                  <Icon n="file-down" className="h-3 w-3" />PDF
                </a>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card className="p-5">
        <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("मासिक संकलन", "Monthly collection")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(stats?.monthly ?? []).map((m) => (
            <div key={m.month} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
              <p className="font-mono text-[10px] text-[var(--ks-muted)]">{m.month}</p>
              <p className="mt-1 font-display text-[15px] font-extrabold text-[var(--ink)]">रु {m.collected.toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-[var(--ks-muted)]">{m.n} {p("लेनदेन", "txns")}</p>
            </div>
          ))}
          {(stats?.monthly ?? []).length === 0 && <p className="col-span-full py-4 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै तथ्याङ्क छैन", "No data yet")}</p>}
        </div>
        {stats && (
          <div className="mt-4 flex flex-wrap gap-2">
            {stats.plan_mix.map((pm) => (
              <Badge key={pm.slug} tone="admin">{pm.slug}: {pm.n}</Badge>
            ))}
            <Badge tone="ok">{p("सक्रिय सदस्यता", "active subs")}: {stats.active_subscriptions}</Badge>
            <Badge tone="brand">{p("कुल संकलन", "total")}: रु {stats.collected_total_npr.toLocaleString("en-IN")}</Badge>
          </div>
        )}
      </Card>
    </div>
  );
}

function gatewayCodeOf(name: string): string {
  if (name === "Connect IPS") return "connectips";
  if (name === "IME Pay") return "ime_pay";
  if (name === "Mobile Banking") return "mobile_banking";
  if (name === "eSewa") return "esewa";
  return "khalti";
}

/* ═══════════════════════════════════════════════════════════════
   PHASE 3 — QR PAYMENT VERIFICATION QUEUE + KHALTI QR SETUP
   ═══════════════════════════════════════════════════════════════ */

function vTone(status: string, submitted: boolean): "warn" | "ok" | "risk" | "muted" {
  if (status === "success") return "ok";
  if (status === "failed") return "risk";
  if (status === "refunded") return "muted";
  return submitted ? "warn" : "muted";
}

function vStatusLabel(p: (ne: string, en: string) => string, v: VerificationItem): string {
  if (v.status === "success") return p("प्रमाणित", "Verified");
  if (v.status === "failed") return p("अस्वीकृत", "Rejected");
  if (v.status === "refunded") return "refunded";
  return v.submitted ? p("प्रमाणीकरण बाँकी", "Pending Verification") : p("Transaction ID बाँकी", "Awaiting Txn ID");
}

/* ── Payment Verification queue (Phase 3 §6-7) ───────────────────
   Every manual Khalti QR payment request: user, type, expected
   amount, submitted Transaction ID, optional screenshot, status.
   Verify settles the payment (activates the subscription or
   releases the purchased document); Reject fails it with a
   reason. Both record the admin + timestamp in the audit log. */
export function VerificationQueueTab() {
  const { p, lang, toast } = useApp();
  const [statusFilter, setStatusFilter] = useState("pending-submitted");
  const [typeFilter, setTypeFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<VerificationItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [verifyNote, setVerifyNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filter = {
    status: statusFilter === "pending-submitted" || statusFilter === "pending" ? "pending" : statusFilter,
    type: typeFilter,
    submitted: statusFilter === "pending-submitted" ? true : undefined,
  };
  const { items, stats, isLoading, refetch } = useAdminVerifications(filter);
  const detail = useVerificationDetail(openId);
  const verifyReq = useVerifyPaymentRequest();
  const rejectReq = useRejectPaymentRequest();

  const runVerify = async (id: string) => {
    setBusyId(id);
    try {
      const res = await verifyReq.mutateAsync({ id, note: verifyNote || undefined });
      toast(res?.note ?? p("भुक्तानी प्रमाणित", "Payment verified"), "ok");
      setOpenId(null);
      setVerifyNote("");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Verification failed", "warn");
    } finally {
      setBusyId(null);
    }
  };

  const runReject = async () => {
    if (!rejecting) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      toast(p("अस्वीकृत गर्ने कारण लेख्नुहोस्", "Please write the rejection reason"), "warn");
      return;
    }
    setBusyId(rejecting.id);
    try {
      const res = await rejectReq.mutateAsync({ id: rejecting.id, reason });
      toast(res?.note ?? p("भुक्तानी अस्वीकृत", "Payment rejected"), "ok");
      setRejecting(null);
      setRejectReason("");
      setOpenId(null);
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Rejection failed", "warn");
    } finally {
      setBusyId(null);
    }
  };

  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");
  const money = (n: number) => `रु ${n.toLocaleString("en-IN")}`;
  const itemLabel = (v: VerificationItem) => {
    if (v.payment_type === "document") return v.service_name ? (lang === "ne" ? v.service_name.ne : v.service_name.en) : "—";
    return v.plan_name ? (lang === "ne" ? v.plan_name.ne : v.plan_name.en) : v.item_slug ?? "—";
  };

  return (
    <div className="space-y-5">
      {/* queue stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [p("प्रमाणीकरण बाँकी", "Pending verification"), String(stats.pending), "timer", "var(--warn-fg)"],
          [p("बाँकी रकम", "Pending amount"), money(stats.pending_amount_npr), "wallet", "var(--admin-fg)"],
          [p("प्रमाणित", "Verified"), String(stats.verified), "check", "var(--success-fg)"],
          [p("अस्वीकृत", "Rejected"), String(stats.rejected), "close", "var(--crimson-fg)"],
        ].map(([l, v, ic, c], i) => (
          <Reveal key={i} d={i * 60}>
            <Card hover className="p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--panel)]" style={{ color: c as string }}>
                <Icon n={ic as string} className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-4 font-display text-[20px] font-extrabold tracking-tight text-[var(--ink)]">{isLoading ? "…" : (v as string)}</p>
              <p className="mt-1 text-[11.5px] font-semibold text-[var(--ks-muted)]">{l as string}</p>
            </Card>
          </Reveal>
        ))}
      </div>

      {/* payment requests table */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("भुक्तानी प्रमाणीकरण सूची", "Payment verification queue")}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className={cn(inputCls, "w-44 py-1.5 text-[11.5px]")} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="pending-submitted">{p("Transaction ID पेश भएका", "Submitted — awaiting")}</option>
              <option value="pending">{p("सबै बाँकी", "All pending")}</option>
              <option value="success">{p("प्रमाणित", "Verified")}</option>
              <option value="failed">{p("अस्वीकृत", "Rejected")}</option>
              <option value="all">{p("सबै", "All")}</option>
            </select>
            <select className={cn(inputCls, "w-36 py-1.5 text-[11.5px]")} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">{p("सबै प्रकार", "All types")}</option>
              <option value="subscription">{p("सदस्यता", "Subscription")}</option>
              <option value="document">{p("एकल कागजात", "Document")}</option>
            </select>
            <Btn size="sm" variant="ghost" icon="timer" onClick={() => void refetch()}>{p("ताजा", "Refresh")}</Btn>
          </div>
        </div>
        <Table head={[
          p("अनुरोध नं.", "Request ID"),
          p("प्रयोगकर्ता", "User"),
          p("प्रकार / सेवा", "Type / item"),
          p("अपेक्षित रकम", "Expected"),
          p("Transaction ID", "Submitted Txn ID"),
          p("पेश मिति", "Submitted at"),
          p("स्थिति", "Status"),
          "",
        ]}>
          {isLoading && <tr><td colSpan={8} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</td></tr>}
          {!isLoading && items.length === 0 && (
            <tr><td colSpan={8} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("यस फिल्टरमा कुनै भुक्तानी अनुरोध छैन", "No payment requests under this filter")}</td></tr>
          )}
          {items.map((v) => (
            <tr key={v.id} className="cursor-pointer border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]" onClick={() => setOpenId(v.id)}>
              <td className="px-4 py-3.5 font-mono text-[10.5px] text-[var(--ks-muted)]">{v.id.slice(0, 13)}…</td>
              <td className="px-4 py-3.5">
                <p className="text-[12px] font-semibold text-[var(--ink)]">{v.user.name}</p>
                <p className="text-[10px] text-[var(--ks-muted)]">{v.user.email}{v.user.phone ? ` · ${v.user.phone}` : ""}</p>
              </td>
              <td className="px-4 py-3.5">
                <p className="text-[11.5px] font-semibold text-[var(--ink)]">{v.payment_type === "document" ? p("एकल कागजात", "One-time Document") : p("सदस्यता", "Subscription")}</p>
                <p className="max-w-[160px] truncate text-[10px] text-[var(--ks-muted)]">{v.type_label} · {itemLabel(v)}{v.company_name ? ` · ${v.company_name}` : ""}</p>
              </td>
              <td className="px-4 py-3.5 font-display text-[12.5px] font-bold text-[var(--ink)]">{money(v.expected_amount_npr)}</td>
              <td className="px-4 py-3.5 font-mono text-[11px] font-bold text-[var(--ink)]">{v.submitted_txn_id ?? <span className="font-sans text-[10.5px] font-normal text-[var(--ks-muted)]">{p("पेश भइसकेको छैन", "not submitted")}</span>}</td>
              <td className="px-4 py-3.5 text-[11px] text-[var(--ks-muted)]">{v.submitted_at ? fmt(v.submitted_at) : "—"}</td>
              <td className="px-4 py-3.5"><Badge tone={vTone(v.status, v.submitted)}>{vStatusLabel(p, v)}</Badge></td>
              <td className="px-4 py-3.5 text-right">
                {v.status === "pending" && v.submitted ? (
                  <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => { setOpenId(v.id); setVerifyNote(""); }} disabled={busyId === v.id}
                      className="rounded-lg border border-[color-mix(in_srgb,var(--success)_40%,var(--line))] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--success-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--success)_20%,transparent)] disabled:opacity-50">
                      {busyId === v.id ? "…" : p("प्रमाणित", "Verify")}
                    </button>
                    <button onClick={() => { setRejecting(v); setRejectReason(""); }} disabled={busyId === v.id}
                      className="rounded-lg border border-[color-mix(in_srgb,var(--crimson)_40%,var(--line))] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--crimson-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] disabled:opacity-50">
                      {p("अस्वीकार", "Reject")}
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] text-[var(--ks-muted)]">{p("विवरण", "detail")} →</span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {/* detail modal */}
      <Modal open={!!openId} onClose={() => setOpenId(null)} wide title={p("भुक्तानी अनुरोध विवरण", "Payment request detail")} sub={detail.payment ? `${detail.payment.type_label} · ${detail.payment.invoice_no ?? ""}` : ""}>
        {detail.isLoading || !detail.payment ? (
          <div className="flex items-center justify-center gap-3 py-10">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--admin)_30%,transparent)] border-t-[var(--admin)]" />
            <p className="text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                [p("अनुरोध नं.", "Payment request ID"), detail.payment.id],
                [p("प्रयोगकर्ता", "User"), `${detail.payment.user.name} · ${detail.payment.user.email}${detail.payment.user.phone ? ` · ${detail.payment.user.phone}` : ""}`],
                [p("कम्पनी", "Company"), detail.payment.company_name ?? "—"],
                [p("भुक्तानी प्रकार", "Payment type"), detail.payment.payment_type === "document" ? p("एकल कागजात (खरिद)", "One-time Document") : p("सदस्यता खरिद", "Subscription purchase")],
                [p("सेवा / योजना", "Service / plan"), `${detail.payment.type_label} — ${itemLabel(detail.payment)}`],
                [p("अपेक्षित रकम", "Expected amount"), money(detail.payment.expected_amount_npr)],
                [p("Transaction ID (पेश)", "Submitted Transaction ID"), detail.payment.submitted_txn_id ?? "—"],
                [p("भुक्तानी मिति (प्रयोगकर्ता)", "Payment date (user)"), detail.payment.paid_at ? fmt(detail.payment.paid_at) : "—"],
                [p("पेश गरेको समय", "Submitted at"), detail.payment.submitted_at ? fmt(detail.payment.submitted_at) : "—"],
                [p("इनभ्वाइस", "Invoice"), detail.invoice ? `${detail.invoice.invoice_no} · ${money(detail.invoice.total_npr)} · ${detail.invoice.status}` : "—"],
                [p("प्रमाणित गर्ने", "Verified by"), detail.payment.verified_by_email ? `${detail.payment.verified_by_email} · ${fmt(detail.payment.verified_at)}` : "—"],
                [p("स्थिति", "Status"), vStatusLabel(p, detail.payment)],
              ].map(([l, v], i) => (
                <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{l as string}</p>
                  <p className="mt-1 break-words font-mono text-[11.5px] font-semibold text-[var(--ink)]">{v as string}</p>
                </div>
              ))}
            </div>

            {detail.payment.reject_reason && (
              <div className="rounded-xl border border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_7%,transparent)] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--crimson-fg)]">{p("अस्वीकृतको कारण", "Rejection reason")}</p>
                <p className="mt-1 text-[12px] font-semibold text-[var(--ink)]">{detail.payment.reject_reason}</p>
              </div>
            )}

            {detail.payment.proof_url && (
              <a
                href={apiUrl(detail.payment.proof_url)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 transition-colors hover:border-[var(--admin)]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]">
                  <Icon n="file-text" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-[var(--ink)]">{detail.payment.proof_name ?? p("भुक्तानी स्क्रिनसट", "Payment screenshot")}</p>
                  <p className="text-[10.5px] text-[var(--ks-muted)]">{p("नयाँ ट्याबमा हेर्नुहोस्", "Open in a new tab")}</p>
                </div>
                <Icon n="arrow" className="h-4 w-4 rotate-[-45deg] text-[var(--ks-muted)]" />
              </a>
            )}

            {detail.payment.status === "pending" && detail.payment.submitted ? (
              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <Field label={p("प्रमाणन टिपोट (वैकल्पिक)", "Verification note (optional)")}>
                  <input className={inputCls} placeholder={p("जस्तै: खल्ती स्टेटमेन्टमा रकम देखियो", "e.g. amount matched in Khalti statement")} value={verifyNote} onChange={(e) => setVerifyNote(e.target.value)} />
                </Field>
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--warn)_30%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_6%,transparent)] px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--ink)]">
                  {p(
                    "प्रमाणित गर्नु अघि खल्ती/खाताको वास्तविक लेनदेन इतिहास जाँच्नुहोस् — Transaction ID र रकम मिलेमा मात्र प्रमाणित गर्नुहोस्।",
                    "Before verifying, check the actual Khalti/account statement — verify only when the Transaction ID and amount match the money received.",
                  )}
                </div>
                <div className="flex gap-2">
                  <Btn variant="primary" className="flex-1" icon="check" disabled={busyId === detail.payment.id} onClick={() => void runVerify(detail.payment!.id)}>
                    {busyId === detail.payment.id ? p("प्रशोधन…", "Processing…") : p("भुक्तानी प्रमाणित गर्नुहोस्", "Verify Payment")}
                  </Btn>
                  <Btn variant="outline" className="flex-1" icon="close" disabled={busyId === detail.payment.id} onClick={() => { setRejecting(detail.payment!); setRejectReason(""); }}>
                    {p("अस्वीकार गर्नुहोस्", "Reject")}
                  </Btn>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
                <span className="text-[12px] font-semibold text-[var(--ink)]">{p("यो अनुरोध पहिले नै निर्णय भइसकेको छ।", "This request already has a final decision.")}</span>
                <Badge tone={vTone(detail.payment.status, detail.payment.submitted)}>{vStatusLabel(p, detail.payment)}</Badge>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* reject reason modal */}
      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={p("भुक्तानी अस्वीकार", "Reject payment")} sub={rejecting ? `${rejecting.user.name} · ${money(rejecting.expected_amount_npr)} · ${rejecting.submitted_txn_id ?? ""}` : ""}>
        <div className="space-y-3">
          <Field label={p("अस्वीकृत गर्ने कारण", "Rejection reason")} required hint={p("कारण प्रयोगकर्तालाई देखिन्छ", "The reason is shown to the user")}>
            <textarea className={cn(inputCls, "min-h-[90px] resize-none")} placeholder={p("जस्तै: Transaction ID खल्ती स्टेटमेन्टमा भेटिएन / रकम मिलेन", "e.g. Transaction ID not found in the Khalti statement / amount mismatch")} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Btn variant="primary" className="flex-1" icon="close" disabled={busyId === rejecting?.id} onClick={() => void runReject()}>
              {busyId === rejecting?.id ? p("प्रशोधन…", "Processing…") : p("अस्वीकार गर्नुहोस्", "Reject payment")}
            </Btn>
            <Btn variant="ghost" onClick={() => setRejecting(null)}>{p("रद्द", "Cancel")}</Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ── Khalti QR Setup (Phase 3 §2) ─────────────────────────────
   Upload / replace the Khalti QR image, edit payment
   instructions + receiver info, require screenshots, activate /
   deactivate. The active QR appears in every user payment screen
   immediately. Only authorized admins (payments.edit) can change
   this — enforced server-side. */
export function QrSetupTab() {
  const { p, lang, toast } = useApp();
  const { active, history, isLoading, refetch } = useAdminQrSettings();
  const uploadQr = useUploadQr();
  const updateQr = useUpdateQrSettings();

  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [instrEn, setInstrEn] = useState("");
  const [instrNe, setInstrNe] = useState("");
  const [recvName, setRecvName] = useState("");
  const [recvAccount, setRecvAccount] = useState("");
  const [recvNote, setRecvNote] = useState("");
  const [shotRequired, setShotRequired] = useState(false);
  const [activate, setActivate] = useState(true);

  /* prefill the form from the active QR so editing is incremental */
  useEffect(() => {
    if (active) {
      setTitle((t) => t || active.title);
      setInstrEn((v) => v || active.instructions.en);
      setInstrNe((v) => v || active.instructions.ne);
      setRecvName((v) => v || active.receiver.name);
      setRecvAccount((v) => v || active.receiver.account);
      setRecvNote((v) => v || active.receiver.note);
      setShotRequired(active.screenshot_required);
    }
  }, [active]);

  const doUpload = async () => {
    if (!file) {
      toast(p("QR तस्बिर छान्नुहोस्", "Choose a QR image first"), "warn");
      return;
    }
    try {
      await uploadQr.mutateAsync({
        file,
        title: title || undefined,
        instructions_en: instrEn || undefined,
        instructions_ne: instrNe || undefined,
        receiver_name: recvName || undefined,
        receiver_account: recvAccount || undefined,
        receiver_note: recvNote || undefined,
        screenshot_required: shotRequired,
        activate,
      });
      toast(p("QR अपलोड भयो — भुक्तानी स्क्रिनमा देखिन्छ", "QR uploaded — now shown on payment screens"), "ok");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed", "warn");
    }
  };

  const toggleActive = async (id: string, next: boolean) => {
    try {
      await updateQr.mutateAsync({ id, data: { is_active: next } });
      toast(next ? p("QR सक्रिय गरियो", "QR activated") : p("QR निष्क्रिय गरियो", "QR deactivated"), "ok");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Update failed", "warn");
    }
  };

  const saveInstructions = async () => {
    if (!active) return;
    try {
      await updateQr.mutateAsync({
        id: active.id,
        data: {
          title: title || undefined,
          instructions_en: instrEn,
          instructions_ne: instrNe,
          receiver_name: recvName,
          receiver_account: recvAccount,
          receiver_note: recvNote,
          screenshot_required: shotRequired,
        },
      });
      toast(p("सेटिङ सुरक्षित भयो", "Settings saved"), "ok");
      void refetch();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed", "warn");
    }
  };

  return (
    <div className="space-y-5">
      {!isLoading && !active && (
        <Card className="border-[color-mix(in_srgb,var(--warn)_40%,var(--line))] p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--warn)_12%,transparent)] text-[var(--warn-fg)]">
              <Icon n="info" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-[var(--ink)]">{p("कुनै सक्रिय QR छैन", "No active payment QR")}</p>
              <p className="text-[11.5px] text-[var(--ks-muted)]">{p("प्रयोगकर्ताले QR भुक्तानी छान्न सक्दैनन् — तलबाट खल्ती QR अपलोड गर्नुहोस्।", "Users cannot choose QR payment — upload your Khalti QR below.")}</p>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        {/* preview + upload */}
        <Card className="p-5">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("सक्रिय QR", "Active QR")}</h2>
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-[var(--line)] bg-[var(--panel-solid)] p-4">
            {isLoading ? (
              <div className="flex h-48 w-48 items-center justify-center">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--admin)_30%,transparent)] border-t-[var(--admin)]" />
              </div>
            ) : active ? (
              <img src={qrImageUrl()} alt={p("सक्रिय खल्ती QR", "Active Khalti QR")} className="h-48 w-48 rounded-xl bg-white object-contain p-2" />
            ) : (
              <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line-strong)] text-center">
                <Icon n="file-text" className="h-7 w-7 text-[var(--ks-muted)]" />
                <p className="px-4 text-[11px] text-[var(--ks-muted)]">{p("QR अपलोड गरिएको छैन", "No QR uploaded yet")}</p>
              </div>
            )}
            {active && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <Badge tone="ok">{p("सक्रिय", "Active")}</Badge>
                <span className="text-[10.5px] text-[var(--ks-muted)]">{active.image_name} · {(active.image_size / 1024).toFixed(0)} KB</span>
                <button onClick={() => void toggleActive(active.id, false)} disabled={updateQr.isPending}
                  className="rounded-lg border border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] px-2 py-1 text-[10px] font-bold text-[var(--crimson-fg)] hover:bg-[color-mix(in_srgb,var(--crimson)_8%,transparent)] disabled:opacity-50">
                  {p("निष्क्रिय बनाउनुहोस्", "Deactivate")}
                </button>
              </div>
            )}
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
            {p("QR तस्बिर सुरक्षित रूपमा भण्डारमा राखिन्छ र अपलोड गरेजस्तै देखाइन्छ — प्रणालीले QR आफैँ बनाउँदैन।", "The QR image is stored securely and displayed exactly as uploaded — the system never fabricates a QR.")}
          </p>
        </Card>

        {/* settings + replace */}
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("QR अपलोड / सेटिङ", "QR upload / settings")}</h2>
            {active && <Badge tone="admin">{p("प्रतिस्थापन गर्दा पुरानो इतिहास रहन्छ", "Replacing keeps the history")}</Badge>}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={p("QR तस्बिर (png/jpg/webp)", "QR image (png/jpg/webp)")} required className="sm:col-span-2">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp"
                className="w-full cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[11px] text-[var(--ks-muted)] file:mr-2 file:rounded-lg file:border-0 file:bg-[color-mix(in_srgb,var(--admin)_14%,transparent)] file:px-2.5 file:py-1.5 file:text-[10.5px] file:font-bold file:text-[var(--admin-fg)]"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Field label={p("शीर्षक", "Title")}>
              <input className={inputCls} placeholder="Khalti QR" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label={p("भुक्तानी लिने नाम", "Receiver name")}>
              <input className={inputCls} placeholder={p("जस्तै: eKagajSetu Pvt. Ltd.", "e.g. eKagajSetu Pvt. Ltd.")} value={recvName} onChange={(e) => setRecvName(e.target.value)} />
            </Field>
            <Field label={p("खाता / वालेट विवरण", "Account / wallet info")}>
              <input className={inputCls} placeholder={p("जस्तै: खल्ती 98XXXXXXXX", "e.g. Khalti 98XXXXXXXX")} value={recvAccount} onChange={(e) => setRecvAccount(e.target.value)} />
            </Field>
            <Field label={p("थप टिपोट", "Extra note")}>
              <input className={inputCls} placeholder={p("जस्तै: कार्यालय समय १०-५", "e.g. office hours 10-5")} value={recvNote} onChange={(e) => setRecvNote(e.target.value)} />
            </Field>
            <Field label={p("निर्देशन (नेपाली)", "Instructions (Nepali)")} className="sm:col-span-2">
              <textarea className={cn(inputCls, "min-h-[64px] resize-none")} placeholder={p("QR स्क्यान गरेर रकम तिर्नुहोस्…", "Scan the QR and pay the exact amount…")} value={instrNe} onChange={(e) => setInstrNe(e.target.value)} />
            </Field>
            <Field label={p("निर्देशन (अंग्रेजी)", "Instructions (English)")} className="sm:col-span-2">
              <textarea className={cn(inputCls, "min-h-[64px] resize-none")} placeholder="Scan the QR with your Khalti app and pay the exact amount…" value={instrEn} onChange={(e) => setInstrEn(e.target.value)} />
            </Field>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5">
              <button type="button" onClick={() => setShotRequired((v) => !v)}
                className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", shotRequired ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")} aria-label="Toggle screenshot required">
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", shotRequired ? "left-[18px]" : "left-0.5")} />
              </button>
              <span className="text-[11.5px] font-semibold text-[var(--ink)]">{p("स्क्रिनसट अनिवार्य", "Screenshot required")}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5">
              <button type="button" onClick={() => setActivate((v) => !v)}
                className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", activate ? "bg-[var(--success)]" : "bg-[var(--line-strong)]")} aria-label="Toggle activate on upload">
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", activate ? "left-[18px]" : "left-0.5")} />
              </button>
              <span className="text-[11.5px] font-semibold text-[var(--ink)]">{p("अपलोडमै सक्रिय", "Activate on upload")}</span>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn size="sm" variant="primary" icon="file-up" disabled={uploadQr.isPending || !file} onClick={() => void doUpload()}>
              {uploadQr.isPending ? p("अपलोड हुँदै…", "Uploading…") : file ? p("नयाँ QR अपलोड गर्नुहोस्", "Upload new QR") : p("पहिले फाइल छान्नुहोस्", "Choose a file first")}
            </Btn>
            {active && (
              <Btn size="sm" variant="soft" icon="check" disabled={updateQr.isPending} onClick={() => void saveInstructions()}>
                {updateQr.isPending ? p("सेभ हुँदै…", "Saving…") : p("सेटिङ मात्र सेभ", "Save settings only")}
              </Btn>
            )}
          </div>
        </Card>
      </div>

      {/* upload history (audit) */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("QR अपलोड इतिहास", "QR upload history")}</h2>
          <Badge tone="admin">{history.length}</Badge>
        </div>
        <div className="max-h-72 divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
          {history.length === 0 && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै कुनै QR अपलोड भएको छैन", "No QR uploaded yet")}</p>}
          {history.map((h) => (
            <div key={h.id} className="flex items-center gap-3 px-5 py-3.5">
              <img src={apiUrl(`/admin/payments/qr/${h.id}/image`)} alt={h.title} className="h-11 w-11 shrink-0 rounded-lg border border-[var(--line)] bg-white object-contain p-1" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-[var(--ink)]">{h.title} · {h.image_name ?? "—"}</p>
                <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                  {new Date(h.created_at).toLocaleString()} · {(h.image_size / 1024).toFixed(0)} KB
                  {h.screenshot_required ? ` · ${p("स्क्रिनसट अनिवार्य", "screenshot required")}` : ""}
                </p>
              </div>
              {h.is_active ? (
                <Badge tone="ok">{p("सक्रिय", "Active")}</Badge>
              ) : (
                <button onClick={() => void toggleActive(h.id, true)} disabled={updateQr.isPending}
                  className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)] disabled:opacity-50">
                  {p("सक्रिय बनाउनुहोस्", "Activate")}
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ── Tickets · Broadcast · Audit · Settings (Phase 7 — all live) ── */
export function TicketsPage() {
  const { p, lang, toast } = useApp();
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [openTicket, setOpenTicket] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const ticketsQ = useAdminTickets({
    scope: "all",
    status: statusFilter === "all" ? undefined : statusFilter,
    priority: priorityFilter === "all" ? undefined : priorityFilter,
    q: q || undefined,
    page,
    per_page: 12,
  });
  const tickets = ticketsQ.data?.data ?? [];
  const total = ticketsQ.data?.meta?.total ?? 0;
  const totalPages = ticketsQ.data?.meta?.total_pages ?? 1;
  const openCount = tickets.filter((t) => t.status === "open").length;
  const highCount = tickets.filter((t) => t.priority === "high" || t.priority === "urgent").length;

  const priTone = { urgent: "risk", high: "risk", normal: "warn", low: "muted" } as const;
  const stTone = { open: "brand", pending: "warn", resolved: "ok", closed: "muted" } as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सहायता टिकट", "Support Tickets")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p(`${total} टिकट · ${openCount} खुला · ${highCount} उच्च प्राथमिकता`, `${total} tickets · ${openCount} open · ${highCount} high priority`)}</p>
        </div>
        <Btn size="sm" variant="primary" icon="handshake" onClick={() => setCreating(true)}>{p("टिकट सिर्जना", "New ticket")}</Btn>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-xs">
            <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={p("विषय, टिकट नं. वा इमेल…", "Subject, ticket no. or email…")} className="w-full bg-transparent text-[12.5px] outline-none" />
          </div>
          <Tabs size="sm" active={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} items={[
            { id: "all", label: p("सबै", "All"), count: total || undefined },
            { id: "open", label: p("खुला", "Open") },
            { id: "pending", label: p("पेन्डिङ", "Pending") },
            { id: "resolved", label: p("समाधान", "Resolved") },
            { id: "closed", label: p("बन्द", "Closed") },
          ]} />
          <select className={cn(inputCls, "w-32 py-2 text-[11.5px]")} value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}>
            <option value="all">{p("सबै प्राथमिकता", "All priority")}</option>
            <option value="urgent">urgent</option>
            <option value="high">high</option>
            <option value="normal">normal</option>
            <option value="low">low</option>
          </select>
        </div>
        <div className="grid gap-4 p-5 lg:grid-cols-2">
          {ticketsQ.isLoading && <p className="py-8 text-center text-[12px] text-[var(--ks-muted)] lg:col-span-2">{p("लोड हुँदै…", "Loading…")}</p>}
          {!ticketsQ.isLoading && tickets.length === 0 && (
            <p className="py-12 text-center text-[12.5px] text-[var(--ks-muted)] lg:col-span-2">{p("कुनै टिकट भेटिएन।", "No tickets match those filters.")}</p>
          )}
          {tickets.map((t) => (
            <Card key={t.id} hover className="cursor-pointer p-5" >
              <div onClick={() => setOpenTicket(t.ticket_no)}>
                <div className="flex items-start gap-3">
                  <span className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[10.5px] font-bold text-[var(--ks-muted)]">{t.ticket_no}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[13.5px] font-bold text-[var(--ink)]">{t.subject}</p>
                    <p className="truncate text-[11px] text-[var(--ks-muted)]">{t.user_name ?? t.user_email ?? "—"} · {new Date(t.created_at).toLocaleDateString()}</p>
                  </div>
                  <Badge tone={priTone[t.priority]}>{t.priority}</Badge>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <Badge tone={stTone[t.status]}>{t.status}</Badge>
                  {t.assigned_email && <span className="truncate font-mono text-[10px] text-[var(--ks-muted)]">→ {t.assigned_email}</span>}
                  {t.staff_replies ? <Badge tone="muted">{t.staff_replies} {p("उत्तर", "replies")}</Badge> : null}
                  <span className="ml-auto flex items-center gap-1 text-[10.5px] font-bold text-[var(--admin-fg)]">{p("खोल्नुहोस्", "Open")}<Icon n="arrow" className="h-3 w-3" /></span>
                </div>
              </div>
            </Card>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3">
            <Btn size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>{p("अघिल्लो", "Previous")}</Btn>
            <span className="font-mono text-[11px] text-[var(--ks-muted)]">{page} / {totalPages}</span>
            <Btn size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((v) => Math.min(totalPages, v + 1))}>{p("अर्को", "Next")}</Btn>
          </div>
        )}
      </Card>

      {openTicket && <TicketDetailModal ticketNo={openTicket} onClose={() => setOpenTicket(null)} />}
      {creating && <NewTicketModal onClose={() => setCreating(false)} />}
    </div>
  );
}

/* ── ticket detail: thread, reply, assign, status, priority ─── */
function TicketDetailModal({ ticketNo, onClose }: { ticketNo: string; onClose: () => void }) {
  const { p, toast } = useApp();
  const q = useTicket(ticketNo);
  const reply = useReplyTicket();
  const patch = usePatchTicket();
  const staffQ = useAdminStaff({ per_page: 50 });
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const t = q.data?.ticket;
  const replies = q.data?.replies ?? [];
  const staff = staffQ.data?.data ?? [];
  const priTone = { urgent: "risk", high: "risk", normal: "warn", low: "muted" } as const;
  const stTone = { open: "brand", pending: "warn", resolved: "ok", closed: "muted" } as const;

  const send = async () => {
    if (!message.trim() && files.length === 0) return;
    try {
      await reply.mutateAsync({ ticketId: t!.id, message: message.trim(), files: files.length ? files : undefined });
      setMessage(""); setFiles([]);
      toast(p("उत्तर पठाइयो", "Reply sent"), "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : p("असफल", "Failed"), "warn");
    }
  };

  return (
    <Modal open onClose={onClose} wide
      title={t ? t.subject : p("टिकट", "Ticket")}
      sub={t ? `${t.ticket_no} · ${t.user_name ?? t.user_email ?? ""} · ${new Date(t.created_at).toLocaleString()}` : ""}>
      {q.isLoading || !t ? (
        <p className="py-12 text-center text-[12.5px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={stTone[t.status]}>{t.status}</Badge>
            <Badge tone={priTone[t.priority]}>{t.priority}</Badge>
            {t.assigned_email ? <Badge tone="admin">→ {t.assigned_email}</Badge> : <Badge tone="muted">{p("नतोकिएको", "Unassigned")}</Badge>}
            {t.resolved_at && <span className="font-mono text-[10px] text-[var(--ks-muted)]">{p("समाधान", "resolved")} {new Date(t.resolved_at).toLocaleDateString()}</span>}
            <div className="ml-auto flex flex-wrap gap-2">
              <select className={cn(inputCls, "w-28 py-1.5 text-[11px]")} value={t.status}
                onChange={async (e) => { try { await patch.mutateAsync({ ticketId: t.id, status: e.target.value }); toast(p("स्थिति बदलियो", "Status updated"), "ok"); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "warn"); } }}>
                {["open", "pending", "resolved", "closed"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select className={cn(inputCls, "w-28 py-1.5 text-[11px]")} value={t.priority}
                onChange={async (e) => { try { await patch.mutateAsync({ ticketId: t.id, priority: e.target.value }); toast(p("प्राथमिकता बदलियो", "Priority updated"), "ok"); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "warn"); } }}>
                {["low", "normal", "high", "urgent"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select className={cn(inputCls, "w-44 py-1.5 text-[11px]")} value={t.assigned_to ?? ""}
                onChange={async (e) => { try { await patch.mutateAsync({ ticketId: t.id, assigned_to: e.target.value || null }); toast(p("टोकियो", "Assigned"), "ok"); } catch (err) { toast(err instanceof ApiError ? err.message : "Failed", "warn"); } }}>
                <option value="">{p("— नतोकिएको —", "— unassigned —")}</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.roles[0] ?? "staff"})</option>)}
              </select>
            </div>
          </div>

          {t.description && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">{t.description}</div>
          )}

          {/* thread — replies + system trail (resolution history) */}
          <div className="max-h-[300px] space-y-2.5 overflow-y-auto thin-scroll pr-1">
            {replies.length === 0 && <p className="py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("अझै उत्तर छैन।", "No replies yet.")}</p>}
            {replies.map((r) => r.is_system ? (
              <div key={r.id} className="flex items-center gap-2 px-1 py-1">
                <span className="h-px flex-1 bg-[var(--line)]" />
                <span className="font-mono text-[10px] text-[var(--ks-muted)]">{r.message}</span>
                <span className="h-px flex-1 bg-[var(--line)]" />
              </div>
            ) : (
              <div key={r.id} className={cn("rounded-xl border p-3.5", r.is_staff ? "border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]" : "border-[var(--line)] bg-[var(--panel)]")}>
                <div className="flex items-center gap-2">
                  {r.is_staff && <Badge tone="admin">{p("स्टाफ", "Staff")}</Badge>}
                  <p className="text-[11.5px] font-semibold text-[var(--ink)]">{r.author_name ?? r.author_email ?? "—"}</p>
                  <span className="ml-auto font-mono text-[10px] text-[var(--ks-muted)]">{new Date(r.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--ink-soft)]">{r.message}</p>
                {r.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.attachments.map((a, i) => (
                      <a key={i} href={a.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[10px] font-bold text-[var(--ks-muted)] hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                        <Icon n="file-badge" className="h-3 w-3" />{a.name}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* reply box */}
          {t.status !== "closed" && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--field)] p-3">
              <textarea className={cn(inputCls, "min-h-[72px]")} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={p("उत्तर लेख्नुहोस्…", "Write a reply…")} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
                <Btn size="sm" variant="ghost" icon="upload" onClick={() => fileInput.current?.click()}>{p("फाइल थप्नुहोस्", "Attach files")}</Btn>
                {files.map((f, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 font-mono text-[10px] text-[var(--ks-muted)]">
                    {f.name}
                    <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-[var(--crimson-fg)]"><Icon n="close" className="h-3 w-3" /></button>
                  </span>
                ))}
                <Btn size="sm" variant="primary" icon="check" className="ml-auto" disabled={reply.isPending || (!message.trim() && files.length === 0)} onClick={send}>
                  {reply.isPending ? "…" : p("उत्तर पठाउनुहोस्", "Send reply")}
                </Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function NewTicketModal({ onClose }: { onClose: () => void }) {
  const { p, toast } = useApp();
  const create = useCreateTicket();
  const [f, setF] = useState({ subject: "", description: "", priority: "normal" });
  return (
    <Modal open onClose={onClose} title={p("नयाँ टिकट", "New ticket")} sub={p("खातासँग जोडिएको टिकट सिर्जना हुन्छ", "The ticket is created on your admin account")}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        if (f.subject.trim().length < 3) { toast(p("विषय कम्तीमा ३ अक्षर", "Subject needs 3+ characters"), "warn"); return; }
        try {
          await create.mutateAsync({ subject: f.subject.trim(), description: f.description || undefined, priority: f.priority });
          toast(p("टिकट सिर्जना भयो", "Ticket created"), "ok");
          onClose();
        } catch (err) {
          toast(err instanceof ApiError ? err.message : p("असफल", "Failed"), "warn");
        }
      }}>
        <Field label={p("विषय", "Subject")} required>
          <input className={inputCls} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="VAT receipt not downloading" required />
        </Field>
        <Field label={p("विवरण", "Description")}>
          <textarea className={cn(inputCls, "min-h-[100px]")} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label={p("प्राथमिकता", "Priority")}>
          <select className={inputCls} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
            {["low", "normal", "high", "urgent"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <div className="flex gap-2">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" icon="check" disabled={create.isPending}>{create.isPending ? "…" : p("सिर्जना", "Create")}</Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ── Notifications: broadcast + templates + outbox (Phase 7 §7) ── */
export function BroadcastPage() {
  const { p } = useApp();
  const [tab, setTab] = useState("broadcast");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सूचना प्रणाली", "Notifications")}</h1>
        <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("प्रसारण, नेपाली/अंग्रेजी टेम्प्लेट र डेलिभरी अभिलेख", "Broadcasts, Nepali/English templates and the delivery ledger")}</p>
      </div>
      <Tabs active={tab} onChange={setTab} items={[
        { id: "broadcast", label: p("प्रसारण", "Broadcast") },
        { id: "templates", label: p("टेम्प्लेट", "Templates") },
        { id: "outbox", label: p("पठाइएका", "Outbox") },
      ]} />
      {tab === "broadcast" && <BroadcastTab />}
      {tab === "templates" && <TemplatesTab />}
      {tab === "outbox" && <OutboxTab />}
    </div>
  );
}

function BroadcastTab() {
  const { p, toast } = useApp();
  const audiences = useAudiences();
  const broadcast = useBroadcast();
  const dispatchDue = useDispatchDue();
  const [aud, setAud] = useState<"all" | "paid" | "free" | "at_risk">("all");
  const [ch, setCh] = useState<string[]>(["in_app"]);
  const [f, setF] = useState({ title_ne: "", title_en: "", body_ne: "", body_en: "", category: "product" });

  const counts = audiences.data ?? {};
  const audLabel = (a: string) =>
    a === "all" ? p("सबै", "All") : a === "paid" ? p("सशुल्क", "Paid") : a === "free" ? p("निःशुल्क", "Free") : p("जोखिममा", "At risk");

  const send = async () => {
    if (!f.title_ne.trim() || !f.title_en.trim() || !f.body_ne.trim() || !f.body_en.trim()) {
      toast(p("शीर्षक र सन्देश दुवै भाषामा आवश्यक", "Title and message are required in both languages"), "warn");
      return;
    }
    if (ch.length === 0) { toast(p("कम्तीमा एक च्यानल छान्नुहोस्", "Pick at least one channel"), "warn"); return; }
    try {
      const res = await broadcast.mutateAsync({ ...f, audience: aud, channels: ch });
      toast(p(`${res.recipients} प्राप्तकर्तालाई ${res.rows} सूचना पठाइयो`, `Sent ${res.rows} notifications to ${res.recipients} recipients`), "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : p("पठाउन असफल", "Send failed"), "warn");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("शीर्षक (नेपाली)", "Subject (Nepali)")} required><input className={inputCls} value={f.title_ne} onChange={(e) => setF({ ...f, title_ne: e.target.value })} placeholder="भ्याट रिटर्नको म्याद नजिकिँदै" /></Field>
          <Field label={p("शीर्षक (अंग्रेजी)", "Subject (English)")} required><input className={inputCls} value={f.title_en} onChange={(e) => setF({ ...f, title_en: e.target.value })} placeholder="VAT return deadline approaching" /></Field>
        </div>
        <Field className="mt-4" label={p("सन्देश (नेपाली)", "Message (Nepali)")} required>
          <textarea className={cn(inputCls, "min-h-[80px]")} value={f.body_ne} onChange={(e) => setF({ ...f, body_ne: e.target.value })} placeholder="नमस्ते {{name}}, …" />
        </Field>
        <Field className="mt-4" label={p("सन्देश (अंग्रेजी)", "Message (English)")} required>
          <textarea className={cn(inputCls, "min-h-[80px]")} value={f.body_en} onChange={(e) => setF({ ...f, body_en: e.target.value })} placeholder="Hello {{name}}, …" />
        </Field>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">{p("श्रोता", "Audience")}</p>
            <div className="flex flex-wrap gap-2">
              {(["all", "paid", "free", "at_risk"] as const).map((a) => (
                <button key={a} onClick={() => setAud(a)}
                  className={cn("rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold transition-all", aud === a ? "border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}
                  style={aud === a ? { background: "linear-gradient(110deg, var(--admin), #ea580c)" } : undefined}>
                  {audLabel(a)} ({counts[a] ?? "…"})
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ks-muted)]">{p("च्यानल", "Channels")}</p>
            <div className="flex flex-wrap gap-2">
              {["in_app", "email", "sms"].map((c) => {
                const on = ch.includes(c);
                return (
                  <button key={c} onClick={() => setCh((x) => (on ? x.filter((y) => y !== c) : [...x, c]))}
                    className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold transition-all", on ? "border-[color-mix(in_srgb,var(--admin)_50%,transparent)] bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)]")}>
                    <span className={cn("h-2 w-2 rounded-full", on ? "bg-[var(--admin)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_40%,transparent)]")} />{c}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--ks-muted)]">{p("इमेल/एसएमएस Settings मा कन्फिगर गरिएको प्रदायक अनुसार — नभए अभिलेखमा लग गरिन्छ।", "Email/SMS follow the provider configured in Settings — otherwise recorded to the log ledger.")}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Btn variant="outline" className="flex-1" icon="timer" disabled={dispatchDue.isPending}
            onClick={async () => {
              try {
                const r = await dispatchDue.mutateAsync();
                toast(p(`म्याद सम्झना: ${r.compliance_sent} अनुपालन + ${r.process_sent} प्रक्रिया`, `Due reminders: ${r.compliance_sent} compliance + ${r.process_sent} process`), "ok");
              } catch (e) {
                toast(e instanceof ApiError ? e.message : "Failed", "warn");
              }
            }}>
            {p("म्याद सम्झना पठाउनुहोस्", "Send due reminders")}
          </Btn>
          <Btn variant="primary" className="flex-1" icon="sparkles" disabled={broadcast.isPending} onClick={send}>
            {broadcast.isPending ? p("पठाउँदै…", "Sending…") : p("अहिले पठाउनुहोस्", "Send now")}
          </Btn>
        </div>
      </Card>

      <Card className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ks-muted)]">{p("पूर्वावलोकन", "Preview")}</p>
        <div className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg grad-fill text-white"><Icon n="sparkles" className="h-4 w-4" /></span>
            <div className="min-w-0"><p className="truncate font-display text-[12.5px] font-bold text-[var(--ink)]">eKagajSetu</p><p className="text-[10px] text-[var(--ks-muted)]">{p("अहिले", "now")}</p></div>
          </div>
          <p className="mt-3 text-[12.5px] font-semibold text-[var(--ink)]">{f.title_ne || p("शीर्षक यहाँ देखिन्छ", "Your subject appears here")}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{(f.body_ne || p("सन्देश यहाँ…", "Your message…")).replace(/\{\{\s*name\s*\}\}/g, "Bishal")}</p>
        </div>
        <p className="mt-4 text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
          {p("टोकनहरू: {{name}} प्रयोगकर्ताको नामले बदलिन्छ। दर्ता भएका टेम्प्लेटहरू (भुक्तानी, प्रक्रिया, अनुपालन, खाता) घटना अनुसार स्वचालित पठाइन्छन्।",
            "Tokens: {{name}} is replaced with the user's name. Registered templates (payment, process, compliance, account) are sent automatically on events.")}
        </p>
      </Card>
    </div>
  );
}

function TemplatesTab() {
  const { p, lang, toast } = useApp();
  const q = useNotificationTemplates();
  const save = useSaveTemplate();
  const [editing, setEditing] = useState<string | null>(null);
  const templates = q.data ?? [];
  const tpl = templates.find((t) => t.code === editing) ?? null;
  const [f, setF] = useState({ title_ne: "", title_en: "", body_ne: "", body_en: "" });

  const openEditor = (code: string) => {
    const t = templates.find((x) => x.code === code);
    setEditing(code);
    if (t) setF({ title_ne: t.title.ne, title_en: t.title.en, body_ne: t.body.ne, body_en: t.body.en });
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
        <div>
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("सूचना टेम्प्लेट", "Notification templates")}</h2>
          <p className="text-[11px] text-[var(--ks-muted)]">{p("घटना अनुसार स्वचालित पठाइने नेपाली/अंग्रेजी सन्देश", "Bilingual messages sent automatically on platform events")}</p>
        </div>
        <Badge tone="admin">{templates.length}</Badge>
      </div>
      <div className="divide-y divide-[var(--line)]">
        {q.isLoading && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>}
        {templates.map((t) => (
          <div key={t.code} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]">
              <Icon n={t.category === "payment" ? "wallet" : t.category === "process" ? "timer" : t.category === "compliance" ? "clipboard-check" : "info"} className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? t.title.ne : t.title.en}</p>
              <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{t.code} · {t.channel} · {t.variables.map((v) => `{{${v}}}`).join(" ")}</p>
            </div>
            <button onClick={() => save.mutate({ code: t.code, is_active: !t.is_active }, { onSuccess: () => toast(t.is_active ? p("टेम्प्लेट निष्क्रिय", "Template deactivated") : p("टेम्प्लेट सक्रिय", "Template activated"), "info") })}
              className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", t.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")} aria-label="toggle">
              <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: t.is_active ? 18 : 2 }} />
            </button>
            <button onClick={() => openEditor(t.code)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]" aria-label="edit">
              <Icon n="pen" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {tpl && (
        <Modal open onClose={() => setEditing(null)} wide title={p("टेम्प्लेट सम्पादन", "Edit template")} sub={`${tpl.code} · ${tpl.channel}`}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={p("शीर्षक (नेपाली)", "Title (Nepali)")} required><input className={inputCls} value={f.title_ne} onChange={(e) => setF({ ...f, title_ne: e.target.value })} /></Field>
              <Field label={p("शीर्षक (अंग्रेजी)", "Title (English)")} required><input className={inputCls} value={f.title_en} onChange={(e) => setF({ ...f, title_en: e.target.value })} /></Field>
            </div>
            <Field label={p("सन्देश (नेपाली)", "Body (Nepali)")} required><textarea className={cn(inputCls, "min-h-[90px]")} value={f.body_ne} onChange={(e) => setF({ ...f, body_ne: e.target.value })} /></Field>
            <Field label={p("सन्देश (अंग्रेजी)", "Body (English)")} required><textarea className={cn(inputCls, "min-h-[90px]")} value={f.body_en} onChange={(e) => setF({ ...f, body_en: e.target.value })} /></Field>
            <p className="text-[10.5px] text-[var(--ks-muted)]">{p("उपलब्ध टोकन", "Available tokens")}: {tpl.variables.map((v) => `{{${v}}}`).join(" · ")}</p>
            <div className="flex gap-2">
              <Btn variant="outline" className="flex-1" onClick={() => setEditing(null)}>{p("रद्द", "Cancel")}</Btn>
              <Btn variant="primary" className="flex-1" icon="check" disabled={save.isPending}
                onClick={async () => {
                  try {
                    await save.mutateAsync({ code: tpl.code, ...f });
                    toast(p("टेम्प्लेट सुरक्षित भयो", "Template saved"), "ok");
                    setEditing(null);
                  } catch (e) {
                    toast(e instanceof ApiError ? e.message : "Failed", "warn");
                  }
                }}>{p("सुरक्षित", "Save")}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}

function OutboxTab() {
  const { p } = useApp();
  const q = useNotificationOutbox(1);
  const items = q.data?.items ?? [];
  const stats = q.data?.delivery_stats ?? [];
  const statusTone: Record<string, "ok" | "warn" | "risk" | "muted"> = { sent: "ok", logged: "warn", failed: "risk" };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {stats.map((s, i) => (
          <Badge key={i} tone={statusTone[s.delivery_status] ?? "muted"}>{s.channel} · {s.delivery_status}: {s.n}</Badge>
        ))}
        {stats.length === 0 && <p className="text-[12px] text-[var(--ks-muted)]">{p("अझै सूचना पठाइएको छैन।", "Nothing sent yet.")}</p>}
      </div>
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("पठाइएका सूचना", "Recent sends")}</h2>
          <Btn size="sm" variant="ghost" onClick={() => void q.refetch()}>{p("ताजा", "Refresh")}</Btn>
        </div>
        <div className="max-h-[480px] divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
          {q.isLoading && <p className="px-5 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>}
          {items.map((n) => (
            <div key={n.id} className="flex items-center gap-3 px-5 py-3">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                n.channel === "in_app" ? "bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-fg)]" : "bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]")}>
                <Icon n={n.channel === "in_app" ? "info" : n.channel === "email" ? "file-text" : "timer"} className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{n.title?.en ?? n.type}</p>
                <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{n.user_email ?? n.user_name ?? "—"} · {n.type} · {new Date(n.created_at).toLocaleString()}</p>
                {n.error && <p className="truncate text-[10px] text-[var(--crimson-fg)]">{n.error}</p>}
              </div>
              <Badge tone={statusTone[n.delivery_status] ?? "muted"}>{n.delivery_status}</Badge>
            </div>
          ))}
          {!q.isLoading && items.length === 0 && <p className="px-5 py-10 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै सूचना छैन।", "No notifications recorded.")}</p>}
        </div>
      </Card>
    </div>
  );
}

/* ── Audit logs (read-only, filterable, exportable) ─────────── */
export function AuditPage() {
  const { p } = useApp();
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("all");
  const [page, setPage] = useState(1);
  const q = useAdminAuditLogs({
    action: action || undefined,
    entity_type: entity === "all" ? undefined : entity,
    page,
    per_page: 20,
  });
  const rows = q.data?.data ?? [];
  const total = q.data?.meta?.total ?? 0;
  const totalPages = q.data?.meta?.total_pages ?? 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("अडिट लग", "Audit Logs")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("सबै प्रशासनिक कार्य अभिलेखित — अपरिवर्तनीय (कुनै सम्पादन/मेटाउने मार्ग छैन)", "Every administrative action recorded — immutable (no edit or delete route exists)")}</p>
        </div>
        <Btn size="sm" variant="outline" icon="file-stack" onClick={() => {
          window.open(auditExportUrl({ action: action || undefined, entity_type: entity === "all" ? undefined : entity }), "_blank");
        }}>{p("CSV निर्यात", "Export CSV")}</Btn>
      </div>
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-xs">
            <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
            <input value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder={p("कार्य खोज्नुहोस्…", "Search actions…")} className="w-full bg-transparent text-[12.5px] outline-none" />
          </div>
          <select className={cn(inputCls, "w-40 py-2 text-[11.5px]")} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
            <option value="all">{p("सबै वस्तु", "All entities")}</option>
            {["user", "role", "service", "template", "document", "payment", "notification", "support_ticket", "system", "admin", "roles", "company"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="ml-auto text-[11px] text-[var(--ks-muted)]">{total} {p("अभिलेख", "entries")}</span>
        </div>
        <Table head={[p("प्रयोगकर्ता", "Actor"), p("कार्य", "Action"), p("वस्तु", "Entity"), p("समय", "Time"), "IP"]}>
          {q.isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</td></tr>}
          {rows.map((l) => (
            <tr key={l.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3 font-mono text-[11.5px] text-[var(--ink)]">{l.actor_email ?? l.actor_user_id ?? "system"}</td>
              <td className="px-4 py-3">
                <p className="text-[12px] font-semibold text-[var(--ink-soft)]">{l.action}</p>
                <p className="font-mono text-[9.5px] text-[var(--ks-muted)]">{l.actor_type}</p>
              </td>
              <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{l.entity_type ?? "—"}</td>
              <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{new Date(l.created_at).toLocaleString()}</td>
              <td className="px-4 py-3 font-mono text-[11px] text-[var(--ks-muted)]">{l.ip_address ?? "—"}</td>
            </tr>
          ))}
          {!q.isLoading && rows.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-[12.5px] text-[var(--ks-muted)]">{p("कुनै अभिलेख भेटिएन।", "No entries match those filters.")}</td></tr>}
        </Table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3">
            <Btn size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>{p("अघिल्लो", "Previous")}</Btn>
            <span className="font-mono text-[11px] text-[var(--ks-muted)]">{page} / {totalPages}</span>
            <Btn size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((v) => Math.min(totalPages, v + 1))}>{p("अर्को", "Next")}</Btn>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── System settings (Phase 7 §11 — all live from /admin/settings) ── */
type SettingField = { key: string; type: "string" | "number" | "boolean" | "select"; label: [string, string]; options?: string[]; hint?: [string, string] };

const SETTINGS_GROUPS: Array<{ id: string; l: [string, string]; icon: string; fields: SettingField[] }> = [
  {
    id: "general", l: ["General", "साधारण"], icon: "gauge",
    fields: [
      { key: "site.maintenance_mode", type: "boolean", label: ["Maintenance mode", "मर्मत मोड"], hint: ["Shows a maintenance banner on the portal", "पोर्टलमा मर्मत ब्यानर देखाउँछ"] },
    ]
  },
  {
    id: "website", l: ["Website", "वेबसाइट"], icon: "landmark",
    fields: [
      { key: "site.default_locale", type: "select", label: ["Default interface language", "पूर्वनिर्धारित भाषा"], options: ["en", "ne"] },
    ]
  },
  {
    id: "language", l: ["Language", "भाषा"], icon: "type",
    fields: [
      { key: "language.enabled", type: "string", label: ["Enabled languages (JSON)", "सक्रिय भाषाहरू (JSON)"], hint: ["e.g. [\"en\",\"ne\"]", "जस्तै [\"en\",\"ne\"]"] },
    ]
  },
  {
    id: "email", l: ["Email", "इमेल"], icon: "file-text",
    fields: [
      { key: "notify.email_provider", type: "select", label: ["Provider", "प्रदायक"], options: ["log", "none", "smtp"], hint: ["log = dry-run ledger; smtp needs host/credentials", "log = ड्राई-रन; smtp ले होस्ट/क्रेडेन्सियल चाहिन्छ"] },
      { key: "notify.from_email", type: "string", label: ["From address", "प्रेषक ठेगाना"] },
      { key: "notify.smtp_host", type: "string", label: ["SMTP host", "SMTP होस्ट"] },
      { key: "notify.smtp_port", type: "number", label: ["SMTP port", "SMTP पोर्ट"] },
      { key: "notify.smtp_user", type: "string", label: ["SMTP username", "SMTP प्रयोगकर्ता नाम"] },
    ]
  },
  {
    id: "sms", l: ["SMS", "एसएमएस"], icon: "timer",
    fields: [
      { key: "notify.sms_provider", type: "select", label: ["Provider", "प्रदायक"], options: ["log", "none", "sparrow"], hint: ["Sparrow SMS (Nepal) needs an API token", "स्पैरो एसएमएस (नेपाल) ले API टोकन चाहिन्छ"] },
      { key: "notify.sparrow_from", type: "string", label: ["Sender identity", "प्रेषक पहिचान"] },
      { key: "notify.sparrow_token", type: "string", label: ["Sparrow API token", "स्पैरो API टोकन"] },
    ]
  },
  {
    id: "security", l: ["Security", "सुरक्षा"], icon: "shield-check",
    fields: [
      { key: "security.session_ttl_hours", type: "number", label: ["Session lifetime (hours)", "सत्र अवधि (घण्टा)"] },
      { key: "security.max_sessions_per_user", type: "number", label: ["Max concurrent sessions", "अधिकतम समवर्ती सत्र"] },
      { key: "security.login_lockout_minutes", type: "number", label: ["Login lockout (minutes)", "लगइन लकआउट (मिनेट)"] },
      { key: "security.password_min_length", type: "number", label: ["Minimum password length", "न्यूनतम पासवर्ड लम्बाइ"] },
    ]
  },
  {
    id: "documents", l: ["Documents", "कागजात"], icon: "file-badge",
    fields: [
      { key: "documents.default_page", type: "select", label: ["Default page size", "पूर्वनिर्धारित पृष्ठ आकार"], options: ["A4", "Legal"] },
      { key: "documents.default_language", type: "select", label: ["Default document language", "पूर्वनिर्धारित कागजात भाषा"], options: ["ne", "en", "both"] },
      { key: "documents.numbering_scope", type: "select", label: ["Numbering scope", "नम्बरिङ कार्यक्षेत्र"], options: ["user", "company", "service", "global"] },
    ]
  },
  {
    id: "notifications", l: ["Notifications", "सूचना"], icon: "info",
    fields: [
      { key: "notify.due_reminder_window_days", type: "number", label: ["Due-reminder window (days)", "म्याद-सम्झना सीमा (दिन)"], hint: ["Compliance tasks and processes due within this window get reminders", "यो सीमाभित्र म्याद परेका कार्य/प्रक्रियालाई सम्झना पठाइन्छ"] },
    ]
  },
];

export function AdminSettings() {
  const { p, lang, toast } = useApp();
  const settingsQ = useAdminSettingsAll();
  const saveSetting = useSaveSetting();
  const storageQ = useStorageStats();
  const gatewaysQ = useAdminGateways();
  const [group, setGroup] = useState("general");

  const settings = settingsQ.data ?? [];
  const valueOf = (key: string): unknown => settings.find((s) => s.key === key)?.value;
  const gateways = gatewaysQ.gateways ?? [];

  const saveGroup = async (fields: SettingField[]) => {
    let saved = 0;
    for (const f of fields) {
      const el = document.querySelector<HTMLInputElement>(`[data-setting="${f.key}"]`);
      if (!el) continue;
      let value: unknown;
      if (f.type === "boolean") value = (el as unknown as HTMLButtonElement).dataset.on === "1";
      else if (f.type === "number") value = Number(el.value) || 0;
      else value = el.value;
      try {
        await saveSetting.mutateAsync({ key: f.key, value });
        saved++;
      } catch (e) {
        toast(e instanceof ApiError ? `${f.key}: ${e.message}` : p("सुरक्षित असफल", "Save failed"), "warn");
        return;
      }
    }
    toast(p(`${saved} सेटिङ सुरक्षित भयो`, `${saved} settings saved`), "ok");
  };

  const activeGroup = SETTINGS_GROUPS.find((g) => g.id === group) ?? SETTINGS_GROUPS[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("सेटिङ", "System Settings")}</h1>
        <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("सबै सेटिङ डाटाबेसमा सुरक्षित — अडिट लगमा अभिलेखित", "Every setting is stored in the database — changes are audit-logged")}</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <Card className="h-fit overflow-hidden p-0">
          <nav className="divide-y divide-[var(--line)]">
            {[...SETTINGS_GROUPS, { id: "payment", l: ["Payment", "भुक्तानी"], icon: "wallet" } as never, { id: "storage", l: ["Storage", "स्टोरेज"], icon: "file-stack" } as never, { id: "backup", l: ["Backup", "ब्याकअप"], icon: "shield-check" } as never].map((g) => (
              <button key={g.id} onClick={() => setGroup(g.id)}
                className={cn("flex w-full items-center gap-2.5 px-4 py-3 text-left text-[12.5px] font-semibold transition-colors",
                  group === g.id ? "bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]" : "text-[var(--ink-soft)] hover:bg-[var(--panel)]")}>
                <Icon n={g.icon} className="h-4 w-4 shrink-0" />
                {lang === "ne" ? g.l[1] : g.l[0]}
              </button>
            ))}
          </nav>
        </Card>

        <div className="space-y-5">
          {/* setting groups */}
          {group !== "payment" && group !== "storage" && group !== "backup" && (
            <Card className="p-5">
              <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{lang === "ne" ? activeGroup.l[1] : activeGroup.l[0]}</h2>
              {settingsQ.isLoading ? (
                <p className="py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {activeGroup.fields.map((f) => {
                    const v = valueOf(f.key);
                    if (f.type === "boolean") {
                      const on = v === true;
                      return (
                        <button key={f.key} data-setting={f.key} data-on={on ? "1" : "0"}
                          onClick={(e) => { e.currentTarget.dataset.on = e.currentTarget.dataset.on === "1" ? "0" : "1"; }}
                          className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--admin)_40%,var(--line))]">
                          <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")}>
                            <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: on ? 18 : 2 }} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? f.label[1] : f.label[0]}</p>
                            <p className="text-[10.5px] text-[var(--ks-muted)]">{f.hint ? (lang === "ne" ? f.hint[1] : f.hint[0]) : f.key}</p>
                          </div>
                        </button>
                      );
                    }
                    return (
                      <Field key={f.key} label={lang === "ne" ? f.label[1] : f.label[0]} hint={f.hint ? (lang === "ne" ? f.hint[1] : f.hint[0]) : undefined}>
                        {f.type === "select" ? (
                          <select data-setting={f.key} className={inputCls} defaultValue={String(v ?? f.options?.[0] ?? "")}>
                            {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        ) : (
                          <input data-setting={f.key} type={f.type === "number" ? "number" : "text"} className={cn(inputCls, f.type !== "string" && "font-mono")} defaultValue={String(v ?? "")} />
                        )}
                      </Field>
                    );
                  })}
                  <Btn size="sm" variant="primary" icon="check" className="mt-2 w-full" disabled={saveSetting.isPending} onClick={() => void saveGroup(activeGroup.fields)}>
                    {saveSetting.isPending ? p("सुरक्षित गर्दै…", "Saving…") : p("समूह सुरक्षित गर्नुहोस्", "Save group")}
                  </Btn>
                </div>
              )}
            </Card>
          )}

          {/* payment — live gateway status (keys are managed in Pricing & Plans → Gateways) */}
          {group === "payment" && (
            <Card className="p-5">
              <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("भुक्तानी गेटवे स्थिति", "Payment gateway status")}</h2>
              <p className="mt-1 text-[11.5px] text-[var(--ks-muted)]">{p("कुञ्जीहरू Pricing & Plans → Gateways मा व्यवस्थापन गरिन्छ।", "Keys are managed under Pricing & Plans → Gateways.")}</p>
              <div className="mt-4 space-y-2.5">
                {gateways.map((g) => (
                  <div key={g.code} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg font-display text-[10px] font-extrabold text-white" style={{ background: gatewayColor(g.name) }}>{g.name.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold text-[var(--ink)]">{g.name}</p>
                      <p className="font-mono text-[10px] text-[var(--ks-muted)]">{g.mode}{g.configured ? " · keys set" : " · simulator"}</p>
                    </div>
                    <Badge tone={g.is_enabled ? "ok" : "muted"}>{g.is_enabled ? p("सक्रिय", "enabled") : p("बन्द", "off")}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* storage — live R2 stats */}
          {group === "storage" && (
            <Card className="p-5">
              <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("स्टोरेज", "Storage")}</h2>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  [p("मिडिया फाइल", "Media files"), storageQ.data?.media_files ?? "…"],
                  [p("मिडिया आकार", "Media size"), `${(((storageQ.data?.media_bytes ?? 0) / 1024 / 1024) || 0).toFixed(1)} MB`],
                  [p("कागजात फाइल", "Document files"), storageQ.data?.document_files ?? "…"],
                  [p("कम्पनी कागजात", "Company docs"), storageQ.data?.company_documents ?? "…"],
                ].map(([l, v]) => (
                  <div key={String(l)} className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5">
                    <p className="text-[10px] text-[var(--ks-muted)]">{l as string}</p>
                    <p className="mt-1 font-display text-[16px] font-extrabold text-[var(--ink)]">{String(v)}</p>
                  </div>
                ))}
              </div>
              {storageQ.data && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {storageQ.data.media_by_purpose.map((m) => (
                    <Badge key={m.purpose} tone="muted">{m.purpose}: {m.n}</Badge>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* backup — super-admin full JSON dump */}
          {group === "backup" && (
            <Card className="p-5">
              <h2 className="font-display text-[14.5px] font-extrabold text-[var(--ink)]">{p("ब्याकअप", "Backup")}</h2>
              <div className="mt-3 flex gap-3 rounded-xl border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-4">
                <Icon n="warn" className="h-5 w-5 shrink-0 text-[var(--warn-fg)]" />
                <p className="text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                  {p("पूरा डाटाबेसको JSON डम्प डाउनलोड हुन्छ (सबै तालिका)। यो कार्य सर्वोच्च प्रशासक मात्र र अडिट लगमा अभिलेखित हुन्छ।",
                    "Downloads a full JSON dump of every table. Super Admin only — the action is written to the audit log.")}
                </p>
              </div>
              <Btn className="mt-4 w-full" variant="primary" icon="file-down" onClick={() => { window.open(backupDownloadUrl(), "_blank"); toast(p("ब्याकअप डाउनलोड सुरु भयो", "Backup download started"), "ok"); }}>
                {p("ब्याकअप डाउनलोड गर्नुहोस्", "Download backup")}
              </Btn>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Compliance rules manager (Phase 5 §6 — admin configurable) ── */
const RULE_CATEGORY_LABELS: Record<string, [string, string]> = {
  annual_return: ["Annual return", "वार्षिक विवरण"],
  agm: ["AGM", "साधारण सभा"],
  tax: ["Tax", "कर"],
  renewal: ["Renewal", "नवीकरण"],
  audit: ["Audit", "लेखापरीक्षण"],
  other: ["Other", "अन्य"],
};
const ANCHOR_LABELS: Record<string, [string, string]> = {
  fiscal_year_end: ["Fiscal year end (Asar)", "आर्थिक वर्ष समाप्ति (असार)"],
  registration_anniversary: ["Registration anniversary", "दर्ता वार्षिकोत्सव"],
  custom: ["Custom (manual)", "अनुकूलन (म्यानुअल)"],
};

export function ComplianceRulesManager() {
  const { p, lang, toast } = useApp();
  const rulesQ = useComplianceRules(true);
  const save = useSaveComplianceRule();
  const del = useDeleteComplianceRule();
  const [editRule, setEditRule] = useState<ComplianceRule | null | undefined>(undefined); // undefined = closed, null = new
  const rules = rulesQ.data ?? [];

  const f0 = editRule ?? null;
  const [f, setF] = useState(() => ({
    slug: f0?.slug ?? "",
    title_en: f0?.title?.en ?? "",
    title_ne: f0?.title?.ne ?? "",
    category: f0?.category ?? "other",
    anchor: f0?.anchor ?? "fiscal_year_end",
    offset_days: f0?.offset_days?.toString() ?? "0",
    reminder_days: (f0?.reminder_days ?? [30, 15, 7, 1]).join(", "),
    company_type: f0?.company_type ?? "",
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  const submit = async () => {
    if (!f.slug.trim() || !f.title_en.trim() || !f.title_ne.trim()) return;
    const input = {
      slug: f.slug.trim(),
      title: { en: f.title_en.trim(), ne: f.title_ne.trim() },
      category: f.category,
      anchor: f.anchor as "fiscal_year_end" | "registration_anniversary" | "custom",
      offset_days: Number(f.offset_days) || 0,
      reminder_days: f.reminder_days.split(",").map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n) && n >= 0),
      company_type: f.company_type === "" ? null : f.company_type,
    };
    if (input.reminder_days.length === 0) input.reminder_days = [30, 15, 7, 1];
    try {
      await save.mutateAsync({ id: f0?.id, input });
      toast(f0 ? p("नियम अद्यावधिक भयो", "Rule updated") : p("नियम थपियो", "Rule added"), "ok");
      setEditRule(undefined);
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित गर्न सकिएन", "Could not save"), "warn");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("अनुपालन नियम व्यवस्थापन", "Compliance Rules Manager")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">
            {p("सक्रिय नियमहरूबाट प्रत्येक कम्पनीका लागि म्याद तोकिन्छ — वार्षिक विवरण, एजीएम, कर, नवीकरण।",
              "Active rules generate due dates for every company — annual returns, AGM, tax, renewals.")}
          </p>
        </div>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => { setEditRule(null); setF({ slug: "", title_en: "", title_ne: "", category: "other", anchor: "fiscal_year_end", offset_days: "0", reminder_days: "30, 15, 7, 1", company_type: "" }); }}>
          {p("नयाँ नियम", "New rule")}
        </Btn>
      </div>

      <Card className="overflow-hidden p-0">
        <Table head={[p("नियम", "Rule"), p("वर्ग", "Category"), p("आधार", "Anchor"), p("सम्झना", "Reminders"), p("स्थिति", "Status"), ""]}>
          {rules.map((r) => (
            <tr key={r.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3.5">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? r.title.ne : r.title.en}</p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">{r.slug}{r.company_type ? ` · ${r.company_type}` : ""}</p>
              </td>
              <td className="px-4 py-3.5"><Badge tone="admin">{lang === "ne" ? RULE_CATEGORY_LABELS[r.category]?.[1] : RULE_CATEGORY_LABELS[r.category]?.[0] ?? r.category}</Badge></td>
              <td className="px-4 py-3.5 text-[12px] text-[var(--ks-muted)]">
                {lang === "ne" ? ANCHOR_LABELS[r.anchor]?.[1] : ANCHOR_LABELS[r.anchor]?.[0] ?? r.anchor}
                <span className="font-mono text-[10px]"> {r.offset_days >= 0 ? `+${r.offset_days}` : r.offset_days}d</span>
              </td>
              <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--ks-muted)]">{r.reminder_days.join(", ")}d</td>
              <td className="px-4 py-3.5">
                <button
                  onClick={() => save.mutate({ id: r.id, input: { is_active: r.is_active ? false : true } as never },
                    { onSuccess: () => toast(r.is_active ? p("नियम निष्क्रिय", "Rule deactivated") : p("नियम सक्रिय", "Rule activated"), "ok") })}
                  className={cn("relative h-5 w-9 rounded-full transition-colors", r.is_active ? "bg-[var(--success)]" : "bg-[color-mix(in_srgb,var(--ks-muted)_30%,transparent)]")}
                  aria-label={p("सक्रिय/निष्क्रिय", "Toggle active")}>
                  <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: r.is_active ? 18 : 2 }} />
                </button>
              </td>
              <td className="px-4 py-3.5">
                <div className="flex justify-end gap-1.5">
                  <button onClick={() => {
                    setEditRule(r);
                    setF({
                      slug: r.slug, title_en: r.title.en, title_ne: r.title.ne, category: r.category,
                      anchor: r.anchor, offset_days: String(r.offset_days), reminder_days: r.reminder_days.join(", "),
                      company_type: r.company_type ?? "",
                    });
                  }} title={p("सम्पादन", "Edit")}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                    <Icon n="pen" className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => del.mutate(r.id, { onSuccess: () => toast(p("नियम हटाइयो", "Rule deleted"), "ok") })} title={p("हटाउनुहोस्", "Delete")}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">
                    <Icon n="close" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {rules.length === 0 && (
            <tr><td colSpan={6} className="px-5 py-10 text-center text-[13px] text-[var(--ks-muted)]">
              {rulesQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("कुनै नियम छैन।", "No rules yet.")}
            </td></tr>
          )}
        </Table>
      </Card>

      {editRule !== undefined && (
        <Modal open onClose={() => setEditRule(undefined)} title={f0 ? p("नियम सम्पादन", "Edit rule") : p("नयाँ अनुपालन नियम", "New compliance rule")}
          sub={p("नियमबाट बनेका कार्यहरू प्रयोगकर्ताको ड्यासबोर्डमा देखिन्छन्", "Tasks generated from rules appear on the user dashboard")}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={p("शीर्षक (English)", "Title (English)")} required>
                <input className={inputCls} value={f.title_en} onChange={set("title_en")} placeholder="Annual Return at OCR" required />
              </Field>
              <Field label={p("शीर्षक (नेपाली)", "Title (Nepali)")} required>
                <input className={inputCls} value={f.title_ne} onChange={set("title_ne")} placeholder="कम्पनी रजिस्ट्रारमा वार्षिक विवरण" required />
              </Field>
              <Field label="Slug" required hint="kebab-case">
                <input className={cn(inputCls, "font-mono")} value={f.slug} onChange={set("slug")} placeholder="annual-return-ocr" required disabled={Boolean(f0)} />
              </Field>
              <Field label={p("वर्ग", "Category")}>
                <select className={inputCls} value={f.category} onChange={set("category")}>
                  {Object.entries(RULE_CATEGORY_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>{p(l[1], l[0])}</option>
                  ))}
                </select>
              </Field>
              <Field label={p("म्याद आधार", "Due-date anchor")}>
                <select className={inputCls} value={f.anchor} onChange={set("anchor")}>
                  {Object.entries(ANCHOR_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>{p(l[1], l[0])}</option>
                  ))}
                </select>
              </Field>
              <Field label={p("आधारपछि दिन (+/−)", "Offset days (+/−)")}>
                <input type="number" className={inputCls} value={f.offset_days} onChange={set("offset_days")} />
              </Field>
              <Field label={p("कम्पनी प्रकार (खाली = सबै)", "Company type (blank = all)")}>
                <select className={inputCls} value={f.company_type} onChange={set("company_type")}>
                  <option value="">{p("सबै", "All")}</option>
                  {["private", "public", "branch", "proprietorship", "ngo", "ingo"].map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={p("सम्झना दिन (अल्पविराम)", "Reminder days (comma)")}>
                <input className={cn(inputCls, "font-mono")} value={f.reminder_days} onChange={set("reminder_days")} placeholder="30, 15, 7, 1" />
              </Field>
            </div>
            <div className="flex gap-2 pt-1">
              <Btn type="button" variant="outline" className="flex-1" onClick={() => setEditRule(undefined)}>{p("रद्द", "Cancel")}</Btn>
              <Btn type="submit" variant="primary" className="flex-1" disabled={save.isPending}>
                {save.isPending ? p("सुरक्षित गर्दै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
