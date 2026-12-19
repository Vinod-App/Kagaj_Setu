"use client";
/* ══════════════════════════════════════════════════════════════
   STAFF MANAGEMENT (Phase 7 §3) — accounts, roles, permissions,
   departments, activity, status. Backed by /admin/staff.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, Modal, Reveal, Table, Tabs, inputCls } from "@/arena/components/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api/client";
import {
  useAdminStaff, useCreateStaff, useUpdateStaff, useResetStaffAccess, useStaffActivity,
  useAdminRoles, type ApiStaffRow,
} from "@/lib/api/phase7-hooks";
import { ROLE_LABELS } from "@/arena/screens/AdminOps";

const STAFF_ROLES = ["admin", "manager", "technician", "accountant", "document_specialist", "support", "sub_user"];
const MODULE_OPTIONS = ["dashboard", "services", "templates", "users", "roles", "billing", "payments", "cms", "support", "audit", "documents", "settings"];

type EditState =
  | {
      mode: "new";
    }
  | {
      mode: "edit";
      row: ApiStaffRow;
    };

export function StaffPage() {
  const { p, lang, toast } = useApp();
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [activityOf, setActivityOf] = useState<ApiStaffRow | null>(null);
  const [resetOf, setResetOf] = useState<ApiStaffRow | null>(null);

  const staffQ = useAdminStaff({
    q: q || undefined,
    role: roleFilter === "all" ? undefined : roleFilter,
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    per_page: 12,
  });
  const rolesQ = useAdminRoles();
  const rows = staffQ.data?.data ?? [];
  const total = staffQ.data?.meta?.total ?? 0;
  const totalPages = staffQ.data?.meta?.total_pages ?? 1;

  const roleLabel = (slug: string) => {
    const l = ROLE_LABELS[slug];
    return l ? p(l[0], l[1]) : slug;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("कर्मचारी व्यवस्थापन", "Staff Management")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("स्टाफ खाता, भूमिका, विभाग र पहुँच व्यवस्थापन", "Staff accounts, roles, departments and access control")}</p>
        </div>
        <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setEdit({ mode: "new" })}>{p("नयाँ स्टाफ", "New staff")}</Btn>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--field)] px-3 py-2 sm:max-w-sm">
            <Icon n="search" className="h-3.5 w-3.5 text-[var(--ks-muted)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={p("नाम वा इमेल…", "Name or email…")} className="w-full bg-transparent text-[12.5px] outline-none" />
          </div>
          <select className={cn(inputCls, "w-40 py-2 text-[11.5px]")} value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
            <option value="all">{p("सबै भूमिका", "All roles")}</option>
            {STAFF_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
          <select className={cn(inputCls, "w-32 py-2 text-[11.5px]")} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">{p("सबै स्थिति", "All status")}</option>
            <option value="active">active</option>
            <option value="suspended">suspended</option>
          </select>
          <span className="ml-auto text-[11px] text-[var(--ks-muted)]">{total} {p("स्टाफ", "staff")}</span>
        </div>
        <Table head={[p("कर्मचारी", "Staff member"), p("भूमिका", "Roles"), p("विभाग / पद", "Department / designation"), p("स्थिति", "Status"), p("अन्तिम लगइन", "Last login"), p("कार्य", "Actions")]}>
          {staffQ.isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</td></tr>}
          {!staffQ.isLoading && rows.length === 0 && (
            <tr><td colSpan={6} className="px-4 py-10 text-center text-[12.5px] text-[var(--ks-muted)]">{p("कुनै स्टाफ भेटिएन।", "No staff match those filters.")}</td></tr>
          )}
          {rows.map((s) => (
            <tr key={s.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full grad-fill font-display text-[10.5px] font-extrabold text-white">
                    {s.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{s.full_name}</p>
                    <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">{s.email ?? "—"}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3.5">
                <div className="flex flex-wrap gap-1">
                  {s.roles.filter((r) => r !== "customer").map((r) => (
                    <Badge key={r} tone={r === "admin" || r === "super_admin" ? "admin" : "brand"}>{roleLabel(r)}</Badge>
                  ))}
                </div>
              </td>
              <td className="px-4 py-3.5 text-[11.5px] text-[var(--ink-soft)]">
                {s.staff_profile?.department ?? "—"}
                {s.staff_profile?.designation ? <span className="block text-[10px] text-[var(--ks-muted)]">{s.staff_profile.designation}</span> : null}
              </td>
              <td className="px-4 py-3.5"><Badge tone={s.status === "active" ? "ok" : "risk"}>{s.status}</Badge></td>
              <td className="px-4 py-3.5 text-[11px] text-[var(--ks-muted)]">{s.last_login_at ? new Date(s.last_login_at).toLocaleDateString() : "—"}</td>
              <td className="px-4 py-3.5">
                <div className="flex justify-end gap-1.5">
                  <button onClick={() => setActivityOf(s)} title={p("गतिविधि", "Activity")}
                    className="rounded-lg border border-[var(--line)] px-2 py-1.5 text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                    {p("गतिविधि", "Activity")}
                  </button>
                  <button onClick={() => setEdit({ mode: "edit", row: s })} title={p("सम्पादन", "Edit")}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
                    <Icon n="pen" className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => setResetOf(s)} title={p("पहुँच रिसेट", "Reset access")}
                    className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">
                    <Icon n="lock" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3">
            <Btn size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>{p("अघिल्लो", "Previous")}</Btn>
            <span className="font-mono text-[11px] text-[var(--ks-muted)]">{page} / {totalPages}</span>
            <Btn size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((v) => Math.min(totalPages, v + 1))}>{p("अर्को", "Next")}</Btn>
          </div>
        )}
      </Card>

      {edit && <StaffEditModal state={edit} roles={(rolesQ.data as { slug: string; name_en: string; name_ne: string }[] | undefined) ?? undefined} onClose={() => setEdit(null)} />}
      {activityOf && <StaffActivityModal staff={activityOf} onClose={() => setActivityOf(null)} />}
      {resetOf && <ResetAccessModal staff={resetOf} onClose={() => setResetOf(null)} />}
    </div>
  );
}

/* ── create / edit modal ────────────────────────────────────── */

function StaffEditModal({ state, roles, onClose }: { state: EditState; roles?: { slug: string; name_en: string; name_ne: string }[]; onClose: () => void }) {
  const { p, lang, toast } = useApp();
  const isNew = state.mode === "new";
  const create = useCreateStaff();
  const update = useUpdateStaff();

  const base = state.mode === "edit" ? state.row : null;
  const [f, setF] = useState({
    email: base?.email ?? "",
    full_name: base?.full_name ?? "",
    password: "",
    phone: base?.phone ?? "",
    roles: base?.roles.filter((r) => r !== "customer") ?? ["support"],
    department: base?.staff_profile?.department ?? "",
    designation: base?.staff_profile?.designation ?? "",
    status: base?.status ?? "active",
    restricted: base?.restricted_modules ?? [],
    must_change_password: true,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));

  const toggleRole = (slug: string) =>
    set("roles", f.roles.includes(slug) ? f.roles.filter((r) => r !== slug) : [...f.roles, slug]);
  const toggleModule = (m: string) =>
    set("restricted", f.restricted.includes(m) ? f.restricted.filter((x) => x !== m) : [...f.restricted, m]);

  const submit = async () => {
    if (isNew && (!f.email.includes("@") || f.full_name.trim().length < 2 || f.password.length < 10)) {
      toast(p("इमेल, नाम र कम्तीमा १० अक्षरको पासवर्ड आवश्यक", "Email, name and a 10+ character password are required"), "warn");
      return;
    }
    if (f.roles.length === 0) { toast(p("कम्तीमा एक भूमिका छान्नुहोस्", "Pick at least one role"), "warn"); return; }
    try {
      if (isNew) {
        await create.mutateAsync({
          email: f.email.trim().toLowerCase(),
          full_name: f.full_name.trim(),
          password: f.password,
          phone: f.phone || undefined,
          roles: f.roles,
          department: f.department || null,
          designation: f.designation || null,
          restricted_modules: f.restricted,
          must_change_password: f.must_change_password,
        });
        toast(p("स्टाफ खाता सिर्जना भयो", "Staff account created"), "ok");
      } else if (base) {
        await update.mutateAsync({
          id: base.id,
          data: {
            full_name: f.full_name.trim(),
            phone: f.phone || null,
            roles: f.roles,
            department: f.department || null,
            designation: f.designation || null,
            restricted_modules: f.restricted,
            status: f.status as "active" | "suspended" | "deleted",
          },
        });
        toast(p("स्टाफ खाता अद्यावधिक भयो", "Staff account updated"), "ok");
      }
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : p("सुरक्षित गर्न असफल", "Save failed"), "warn");
    }
  };

  const roleOptions = useMemo(
    () => (roles ?? STAFF_ROLES.map((s) => ({ slug: s, name_en: s, name_ne: s }))).filter((r) => r.slug !== "super_admin" && r.slug !== "customer"),
    [roles]
  );

  return (
    <Modal open onClose={onClose} wide
      title={isNew ? p("नयाँ स्टाफ खाता", "New staff account") : p("स्टाफ सम्पादन", "Edit staff")}
      sub={isNew ? p("खाता बनेपछि पहिलो लगइनमा पासवर्ड फेर्न लगाइन्छ", "The account must change its password on first login") : base?.email ?? ""}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("पूरा नाम", "Full name")} required>
            <input className={inputCls} value={f.full_name} onChange={(e) => set("full_name", e.target.value)} placeholder="Sita Sharma" />
          </Field>
          <Field label={p("इमेल", "Email")} required>
            <input className={cn(inputCls, "font-mono")} value={f.email} disabled={!isNew} onChange={(e) => set("email", e.target.value)} placeholder="sita@ekagajsetu.np" />
          </Field>
          {isNew && (
            <Field label={p("पासवर्ड (कम्तीमा १० अक्षर)", "Password (min 10 chars)")} required>
              <input type="password" className={cn(inputCls, "font-mono")} value={f.password} onChange={(e) => set("password", e.target.value)} />
            </Field>
          )}
          <Field label={p("फोन", "Phone")}>
            <input className={cn(inputCls, "font-mono")} value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="98XXXXXXXX" />
          </Field>
          <Field label={p("विभाग", "Department")}>
            <input className={inputCls} value={f.department} onChange={(e) => set("department", e.target.value)} placeholder="Support / Billing / Ops" />
          </Field>
          <Field label={p("पद", "Designation")}>
            <input className={inputCls} value={f.designation} onChange={(e) => set("designation", e.target.value)} placeholder="Officer" />
          </Field>
          {!isNew && (
            <Field label={p("स्थिति", "Status")}>
              <select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}>
                <option value="active">active</option>
                <option value="suspended">suspended</option>
              </select>
            </Field>
          )}
        </div>

        <Field label={p("भूमिका", "Roles")} required hint={p("भूमिकाले अनुमति निर्धारण गर्छ — म्याट्रिक्स Role Management मा", "Roles drive permissions — edit the matrix under Role Management")}>
          <div className="flex flex-wrap gap-2">
            {roleOptions.map((r) => {
              const on = f.roles.includes(r.slug);
              return (
                <button key={r.slug} type="button" onClick={() => toggleRole(r.slug)}
                  className={cn("rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold transition-all",
                    on ? "border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}
                  style={on ? { background: "linear-gradient(110deg, var(--admin), #ea580c)" } : undefined}>
                  {ROLE_LABELS[r.slug] ? p(ROLE_LABELS[r.slug][0], ROLE_LABELS[r.slug][1]) : r.slug}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label={p("मोड्युल प्रतिबन्ध", "Module restrictions")} hint={p("रोकिएको मोड्युल भूमिकाले दिए पनि देखिँदैन", "Restricted modules stay hidden even when the role grants them")}>
          <div className="flex flex-wrap gap-2">
            {MODULE_OPTIONS.map((m) => {
              const on = f.restricted.includes(m);
              return (
                <button key={m} type="button" onClick={() => toggleModule(m)}
                  className={cn("rounded-lg border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-all",
                    on ? "border-[color-mix(in_srgb,var(--crimson)_50%,transparent)] bg-[color-mix(in_srgb,var(--crimson)_12%,transparent)] text-[var(--crimson-fg)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>
                  {on ? "✕ " : ""}{m}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="flex gap-2 pt-1">
          <Btn variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn variant="primary" className="flex-1" icon="check" disabled={create.isPending || update.isPending} onClick={submit}>
            {create.isPending || update.isPending ? p("सुरक्षित गर्दै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ── activity modal ─────────────────────────────────────────── */

function StaffActivityModal({ staff, onClose }: { staff: ApiStaffRow; onClose: () => void }) {
  const { p } = useApp();
  const q = useStaffActivity(staff.id);
  const rows = (q.data?.data ?? []) as { id: string; action: string; entity_type: string | null; ip_address: string | null; created_at: string }[];
  return (
    <Modal open onClose={onClose} wide title={p("गतिविधि", "Activity")} sub={staff.full_name}>
      {q.isLoading ? (
        <p className="py-8 text-center text-[12px] text-[var(--ks-muted)]">{p("लोड हुँदै…", "Loading…")}</p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-[12.5px] text-[var(--ks-muted)]">{p("अभिलेख छैन।", "No recorded activity yet.")}</p>
      ) : (
        <div className="max-h-[420px] divide-y divide-[var(--line)] overflow-y-auto thin-scroll">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-1 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]">
                <Icon n="clipboard-check" className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[11.5px] font-semibold text-[var(--ink)]">{r.action}</p>
                <p className="truncate text-[10px] text-[var(--ks-muted)]">{r.entity_type ?? "—"} · {r.ip_address ?? "—"} · {new Date(r.created_at).toLocaleString()}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ── reset access modal ─────────────────────────────────────── */

function ResetAccessModal({ staff, onClose }: { staff: ApiStaffRow; onClose: () => void }) {
  const { p, toast } = useApp();
  const reset = useResetStaffAccess();
  const [newPassword, setNewPassword] = useState("");
  return (
    <Modal open onClose={onClose} title={p("पहुँच रिसेट", "Reset access")} sub={staff.full_name}>
      <div className="space-y-4">
        <div className="flex gap-3 rounded-xl border border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-4">
          <Icon n="warn" className="h-5 w-5 shrink-0 text-[var(--warn-fg)]" />
          <p className="text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
            {p("सबै सक्रिय सत्र तुरुन्तै खारेज हुन्छन्। नयाँ अस्थायी पासवर्ड दिएमा खाताले अर्को लगइनमा पासवर्ड फेर्नुपर्छ।",
              "Every active session is revoked immediately. With a temporary password the account must change it at next login.")}
          </p>
        </div>
        <Field label={p("अस्थायी पासवर्ड (वैकल्पिक, कम्तीमा १० अक्षर)", "Temporary password (optional, 10+ chars)")}>
          <input type="text" className={cn(inputCls, "font-mono")} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="—" />
        </Field>
        <div className="flex gap-2">
          <Btn variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn variant="crimson" className="flex-1" icon="lock" disabled={reset.isPending}
            onClick={async () => {
              try {
                await reset.mutateAsync({ id: staff.id, new_password: newPassword || undefined });
                toast(p("पहुँच रिसेट भयो", "Access reset"), "ok");
                onClose();
              } catch (e) {
                toast(e instanceof ApiError ? e.message : "Failed", "warn");
              }
            }}>
            {reset.isPending ? "…" : p("रिसेट गर्नुहोस्", "Reset access")}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

export default StaffPage;
