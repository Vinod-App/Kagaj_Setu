"use client";
/* ══════════════════════════════════════════════════════════════
   ADMIN — Document Templates Manager (Phase 4)
   Create and update dynamic templates at runtime: field builder
   (all 15 field types, conditionals, validation, table columns),
   layout blocks, page settings, pricing, numbering, disclaimers,
   version history and the draft → reviewed → approved → archived
   lifecycle. No source-code changes are ever needed.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Icon, Modal, Table, inputCls } from "@/arena/components/ui";
import { useAdminServices } from "@/lib/api/admin-hooks";
import {
  useTemplates, useTemplate, useAdminCreateTemplate, useAdminSaveSpec,
  useAdminTemplateStatus, downloadMasterDocx, fetchMasterReferencePdf,
  useUploadMasterDocx, useMasterTestGenerate, type MasterTestGenerateResult,
} from "@/lib/api/doc-hooks";
import type { Bi, Block, FieldDef, FieldType, TemplateSpec, BlockStyle } from "@/lib/doc-engine";
import { FIELD_TYPES } from "@/lib/doc-engine";

/* ── tiny labeled input helpers (admin console style) ────────── */
function L({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[10px] text-[var(--ks-muted)]">{hint}</span>}
    </label>
  );
}

const STATUS_TONE: Record<string, "muted" | "warn" | "ok" | "risk"> = {
  draft: "muted", reviewed: "warn", approved: "ok", archived: "risk",
};
const STATUS_LABEL: Record<string, [string, string]> = {
  draft: ["Draft", "मस्यौदा"], reviewed: ["Reviewed", "समीक्षित"], approved: ["Approved", "स्वीकृत"], archived: ["Archived", "संग्रहित"],
};

export function TemplatesManager() {
  const { p, lang, toast } = useApp();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const templatesQ = useTemplates(statusFilter === "all" ? undefined : statusFilter);
  const servicesQ = useAdminServices();
  const templates = templatesQ.data ?? [];
  const services = servicesQ.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.2rem,2.4vw,1.55rem)] font-extrabold tracking-tight text-[var(--ink)]">
            {p("कागजात ढाँचा व्यवस्थापन", "Document Templates")}
          </h1>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-[var(--ks-muted)]">
            {p("गतिलो ढाँचा सिर्जना तथा सम्पादन — फिल्ड, लेआउट, मूल्य, क्रमांकन र समीक्षा कार्यप्रवाह। कोड परिवर्तन आवश्यक छैन।",
              "Create and update dynamic templates — fields, layout, pricing, numbering and the review workflow. No code changes needed.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[["all", p("सबै", "All")], ["draft", p("मस्यौदा", "Draft")], ["reviewed", p("समीक्षित", "Reviewed")], ["approved", p("स्वीकृत", "Approved")], ["archived", p("संग्रहित", "Archived")]].map(([id, l]) => (
            <button key={id} onClick={() => setStatusFilter(id)}
              className={cn("rounded-xl border px-3 py-2 text-[12px] font-semibold transition-all",
                statusFilter === id ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{l}</button>
          ))}
          <Btn size="sm" variant="primary" icon="plus" onClick={() => setCreating(true)}>{p("नयाँ ढाँचा", "New template")}</Btn>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <Table head={[p("ढाँचा", "Template"), p("सेवा", "Service"), p("प्रकार", "Type"), p("स्थिति", "Status"), p("संस्करण", "Version"), ""]}>
          {templates.map((t) => (
            <tr key={t.id} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
              <td className="px-4 py-3">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? t.title.ne : t.title.en}</p>
                <p className="font-mono text-[10px] text-[var(--ks-muted)]">{t.code}</p>
              </td>
              <td className="px-4 py-3 text-[12px] text-[var(--ks-muted)]">
                {(() => {
                  const svc = services.find((x: { id: string }) => x.id === t.service_id) as { title?: { en: string; ne: string } } | undefined;
                  if (!svc) return "—";
                  return lang === "ne" ? (svc.title?.ne ?? "—") : (svc.title?.en ?? "—");
                })()}
              </td>
              <td className="px-4 py-3"><Badge tone="muted">{t.doc_type}</Badge></td>
              <td className="px-4 py-3"><Badge tone={STATUS_TONE[t.status ?? "draft"] ?? "muted"}>{lang === "ne" ? STATUS_LABEL[t.status ?? "draft"][1] : STATUS_LABEL[t.status ?? "draft"][0]}</Badge></td>
              <td className="px-4 py-3 font-mono text-[11.5px] text-[var(--ks-muted)]">v{t.version_no ?? 1}</td>
              <td className="px-4 py-3 text-right">
                <Btn size="sm" variant="soft" icon="pen" onClick={() => setEditing(t.code)}>{p("सम्पादन", "Edit")}</Btn>
              </td>
            </tr>
          ))}
          {templates.length === 0 && (
            <tr><td colSpan={6} className="px-5 py-10 text-center text-[13px] text-[var(--ks-muted)]">
              {templatesQ.isLoading ? p("लोड हुँदै…", "Loading…") : p("यो फिल्टरमा कुनै ढाँचा छैन।", "No templates under this filter.")}
            </td></tr>
          )}
        </Table>
      </Card>

      {editing && <TemplateEditor code={editing} onClose={() => setEditing(null)} />}
      {creating && <CreateTemplateModal onClose={() => setCreating(false)} onCreated={(code) => { setCreating(false); setEditing(code); }} />}
    </div>
  );
}

/* ── Create modal ───────────────────────────────────────────── */
function CreateTemplateModal({ onClose, onCreated }: { onClose: () => void; onCreated: (code: string) => void }) {
  const { p, toast } = useApp();
  const servicesQ = useAdminServices();
  const services = servicesQ.data ?? [];
  const create = useAdminCreateTemplate();
  const [code, setCode] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titleNe, setTitleNe] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [docType, setDocType] = useState<TemplateSpec["docType"]>("application");

  const submit = async () => {
    if (!/^[a-z0-9-]+$/.test(code)) { toast(p("कोड लोअरकेस/हाइफन मात्र", "code: lowercase + hyphens only"), "warn"); return; }
    if (!titleEn.trim() || !titleNe.trim()) { toast(p("दुवै शीर्षक आवश्यक", "Both titles are required"), "warn"); return; }
    try {
      await create.mutateAsync({ code, title: { en: titleEn, ne: titleNe }, service_id: serviceId || undefined, doc_type: docType });
      toast(p("ढाँचा सिर्जित — अब फिल्ड थप्नुहोस्", "Template created — add fields now"), "ok");
      onCreated(code);
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सिर्जना असफल", "Creation failed"), "warn");
    }
  };

  return (
    <Modal open onClose={onClose} title={p("नयाँ ढाँचा सिर्जना", "Create template")} sub={p("आधारभूत विवरण — फिल्ड र लेआउट अर्को चरणमा", "Basics first — fields & layout next")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <L label={p("ढाँचा कोड", "Template code")} hint="company-registration">
          <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} placeholder="my-template" />
        </L>
        <L label={p("कागजात प्रकार", "Document type")}>
          <select className={inputCls} value={docType} onChange={(e) => setDocType(e.target.value as TemplateSpec["docType"])}>
            {["application", "agreement", "minutes", "moa", "aoa", "deed", "letter", "declaration", "other"].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </L>
        <L label="Title (EN)"><input className={inputCls} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} /></L>
        <L label="शीर्षक (NE)"><input className={inputCls} value={titleNe} onChange={(e) => setTitleNe(e.target.value)} /></L>
        <div className="sm:col-span-2">
          <L label={p("सम्बन्धित सेवा", "Linked service")}>
            <select className={inputCls} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              <option value="">{p("कुनै सेवा छैन", "No service")}</option>
              {services.map((s: { id: string; slug: string; title?: { en: string; ne: string } }) => (
                <option key={s.id} value={s.id}>{s.title?.en ?? s.slug}</option>
              ))}
            </select>
          </L>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
        <Btn variant="primary" icon="plus" onClick={() => void submit()} disabled={create.isPending}>{p("सिर्जना", "Create")}</Btn>
      </div>
    </Modal>
  );
}

/* ── Template editor (fields · layout · page · versions) ────── */
function TemplateEditor({ code, onClose }: { code: string; onClose: () => void }) {
  const { p, lang, toast } = useApp();
  const detailQ = useTemplate(code);
  const detail = detailQ.data;
  const saveSpec = useAdminSaveSpec();
  const statusMut = useAdminTemplateStatus();
  const [tab, setTab] = useState<"fields" | "layout" | "page" | "versions" | "master">("fields");
  const [spec, setSpec] = useState<TemplateSpec | null>(null);
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [changelog, setChangelog] = useState("");
  const [dirty, setDirty] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  if (detail && spec === null && loadedFor !== code) {
    setSpec(structuredClone(detail.spec));
    setJsonText(JSON.stringify(detail.spec, null, 2));
    setLoadedFor(code);
  }
  if (!spec || !detail) {
    return (
      <Modal open onClose={onClose} title={p("ढाँचा लोड हुँदै…", "Loading template…")}>
        <p className="py-8 text-center text-[13px] text-[var(--ks-muted)]">…</p>
      </Modal>
    );
  }

  const mutate = (fn: (draft: TemplateSpec) => void) => {
    const next = structuredClone(spec);
    fn(next);
    setSpec(next);
    setJsonText(JSON.stringify(next, null, 2));
    setDirty(true);
  };

  const refreshDetail = async () => {
    const result = await detailQ.refetch();
    if (result.data) {
      setSpec(structuredClone(result.data.spec));
      setJsonText(JSON.stringify(result.data.spec, null, 2));
      setDirty(false);
    }
  };

  const save = async () => {
    let toSave: TemplateSpec = spec;
    if (jsonMode) {
      try {
        toSave = JSON.parse(jsonText) as TemplateSpec;
      } catch {
        toast(p("JSON अमान्य छ", "Invalid JSON"), "warn");
        return;
      }
    }
    try {
      await saveSpec.mutateAsync({ code, spec: toSave, changelog: changelog || undefined });
      setDirty(false);
      setChangelog("");
      toast(p("नयाँ मस्यौदा संस्करण सुरक्षित भयो", "New draft version saved"), "ok");
      void detailQ.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित असफल", "Save failed"), "warn");
    }
  };

  const version = detail.version;
  const currentStatus = version.status;

  return (
    <Modal open onClose={onClose} wide
      title={<span className="flex flex-wrap items-center gap-2">{lang === "ne" ? detail.template.title.ne : detail.template.title.en}
        <Badge tone={STATUS_TONE[currentStatus]}>{lang === "ne" ? STATUS_LABEL[currentStatus][1] : STATUS_LABEL[currentStatus][0]}</Badge>
        <span className="font-mono text-[10.5px] text-[var(--ks-muted)]">{code} · v{version.version_no}</span>
      </span>}
      sub={p("सुरक्षित गर्दा नयाँ मस्यौदा संस्करण बन्छ; प्रकाशनका लागि समीक्षा र स्वीकृति आवश्यक छ।", "Saving creates a new draft version; publication requires review & approval.")}>
      {/* tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([
          ["master", p("मूल फाइल", "Master file")],
          ["fields", p("फिल्ड", "Fields")],
          ["layout", p("लेआउट", "Layout")],
          ["page", p("पृष्ठ तथा मूल्य", "Page & Pricing")],
          ["versions", p("संस्करण", "Versions")],
        ] as ["master" | "fields" | "layout" | "page" | "versions", string][]).map(([id, l]) => (
          <button key={id} onClick={() => setTab(id)}
            className={cn("rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-all",
              tab === id ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{l}</button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)]">
          <input type="checkbox" checked={jsonMode} onChange={(e) => setJsonMode(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--brand)]" />
          {p("JSON मोड", "JSON mode")}
        </label>
      </div>

      <div className="max-h-[56vh] space-y-4 overflow-y-auto thin-scroll pr-1">
        {jsonMode ? (
          <textarea className={cn(inputCls, "min-h-[380px] font-mono text-[11.5px] leading-relaxed")} value={jsonText} onChange={(e) => { setJsonText(e.target.value); setDirty(true); }} spellCheck={false} />
        ) : tab === "fields" ? (
          <FieldsTab spec={spec} mutate={mutate} />
        ) : tab === "layout" ? (
          <LayoutTab spec={spec} mutate={mutate} />
        ) : tab === "page" ? (
          <PageTab spec={spec} mutate={mutate} />
        ) : tab === "master" ? (
          <MasterFileTab code={code} spec={spec} detailRefetch={refreshDetail} />
        ) : (
          <VersionsTab code={code} detail={detail} />
        )}
      </div>

      {/* footer */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
        <input className={cn(inputCls, "max-w-[220px] flex-1")} placeholder={p("परिवर्तन टिपोट (वैकल्पिक)", "Changelog (optional)")} value={changelog} onChange={(e) => setChangelog(e.target.value)} />
        <span className={cn("text-[11px] font-semibold", dirty ? "text-[var(--warn-fg)]" : "text-[var(--ks-muted)]")}>
          {dirty ? p("बचत नगरिएका परिवर्तन", "Unsaved changes") : p("सुरक्षित", "Saved")}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Btn size="sm" variant="ghost" onClick={onClose}>{p("बन्द", "Close")}</Btn>
          <Btn size="sm" variant="primary" icon="save" disabled={saveSpec.isPending || !dirty} onClick={() => void save()}>{p("नयाँ संस्करण सुरक्षित", "Save new version")}</Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ── Master file tab (official master-DOCX templates) ────────── */
function MasterFileTab({ code, spec, detailRefetch }: { code: string; spec: TemplateSpec; detailRefetch: () => Promise<void> }) {
  const { p, lang, toast } = useApp();
  const master = spec.masterDocx;
  const uploadMut = useUploadMasterDocx();
  const testMut = useMasterTestGenerate();
  const [changelog, setChangelog] = useState("");
  const [testResult, setTestResult] = useState<MasterTestGenerateResult | null>(null);
  const [busyRef, setBusyRef] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const openReference = async () => {
    setBusyRef(true);
    try {
      const url = await fetchMasterReferencePdf(code);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सन्दर्भ PDF लोड असफल", "Reference PDF failed"), "warn");
    } finally {
      setBusyRef(false);
    }
  };

  const runTest = async () => {
    try {
      const r = await testMut.mutateAsync(code);
      setTestResult(r);
      toast(p("परीक्षण सफल — तुलना तल छ", "Test render OK — comparison below"), "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : p("परीक्षण असफल", "Test failed"), "warn");
    }
  };

  const saveBase64 = (b64: string, name: string) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const href = URL.createObjectURL(new Blob([bytes]));
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  };

  const uploadFile = async (file: File) => {
    try {
      const r = await uploadMut.mutateAsync({ code, file, changelog: changelog || undefined });
      await detailRefetch();
      setChangelog("");
      setTestResult(null);
      toast(
        r.bindings_created
          ? p(`मूल फाइल सुरक्षित — ${r.bindings_created} बाइन्डिङ स्वतः बन्यो — मस्यौदा v${r.version_no} समीक्षाका लागि तयार`,
              `Master stored — ${r.bindings_created} bindings created automatically — draft v${r.version_no} ready for review`)
          : p(`मूल फाइल सुरक्षित — मस्यौदा v${r.version_no} समीक्षाका लागि तयार`,
              `Master stored — draft v${r.version_no} ready for review`),
        "ok"
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : p("अपलोड असफल", "Upload failed"), "warn");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const uploadPanel = (
    <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--panel)] p-4">
      <p className="text-[12.5px] font-extrabold text-[var(--ink)]">
        {master ? p("अद्यावधिक मूल फाइल अपलोड", "Upload updated master DOCX") : p("मूल फाइल अपलोड गर्नुहोस्", "Upload master DOCX")}
      </p>
      <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
        {master
          ? p("अपलोड गर्नुअघि बाइन्डिङ पाठहरू सर्भरमै रुजु हुन्छन्; नयाँ फाइल नयाँ मस्यौदा संस्करणमा जोडिन्छ (इतिहास सुरक्षित रहन्छ)।",
              "The server validates every binding text BEFORE storing; the file attaches to a new DRAFT version (history is preserved).")
          : p("यो ढाँचामा अहिले मूल DOCX जोडिएको छैन। {{placeholder}} भएको गतिशील .docx अपलोड गर्नुहोस् — प्रत्येक प्लेसहोल्डर स्वतः बाइन्डिङ बन्छ र फाइल नयाँ मस्यौदा संस्करणमा सुरक्षित हुन्छ।",
              "No master DOCX is attached yet. Upload a dynamic .docx containing {{placeholder}} tokens — every token becomes a binding automatically and the file is stored on a new DRAFT version.")}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".docx" className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadFile(file);
          }} />
        <input className={cn(inputCls, "max-w-[240px] flex-1")} placeholder={p("परिवर्तन टिपोट", "Changelog")} value={changelog} onChange={(e) => setChangelog(e.target.value)} />
        <Btn size="sm" variant="primary" icon="upload" disabled={uploadMut.isPending} onClick={() => fileRef.current?.click()}>
          {uploadMut.isPending ? p("अपलोड गर्दै…", "Uploading…") : p("DOCX छान्नुहोस्", "Choose .docx")}
        </Btn>
      </div>
    </div>
  );

  if (!master) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="flex flex-wrap items-center gap-2 text-[13px] font-extrabold text-[var(--ink)]">
            <Icon n="landmark" className="h-4 w-4 text-[var(--admin-fg)]" />
            {p("आधिकारिक सरकारी ढाँचा", "Official government form")}
            <Badge tone="warn">{p("मूल फाइल छैन", "No master yet")}</Badge>
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
            {p("यो ढाँचामा मूल DOCX फाइल जोडिएको छैन। पहिलो मूल फाइल अपलोड गरेपछि यहाँ डाउनलोड, सन्दर्भ PDF, परीक्षण र बाइन्डिङ विवरण उपलब्ध हुनेछन्।",
               "No master DOCX is attached to this template yet. Upload the first master file below — download, reference PDF, test generation and the bindings table will appear here.")}
          </p>
        </div>
        {uploadPanel}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* master identity */}
      <div className="rounded-xl border border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_6%,transparent)] p-4">
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-extrabold text-[var(--ink)]">
          <Icon n="landmark" className="h-4 w-4 text-[var(--admin-fg)]" />
          {p("आधिकारिक सरकारी ढाँचा", "Official government form")}
          <Badge tone="ok">v{master.masterVersion}</Badge>
        </p>
        <div className="mt-2 grid gap-x-4 gap-y-1 text-[11.5px] sm:grid-cols-2">
          <p><span className="text-[var(--ks-muted)]">{p("भण्डारण कुञ्जी", "Storage key")}: </span><span className="font-mono text-[10.5px] text-[var(--ink)]">{master.r2Key}</span></p>
          <p className="truncate"><span className="text-[var(--ks-muted)]">sha-256: </span><span className="font-mono text-[10.5px] text-[var(--ink)]">{master.sha256 ? `${master.sha256.slice(0, 24)}…` : "—"}</span></p>
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">
          {p("यो ढाँचा मूल वर्ड फाइलबाटै बन्छ — रन-स्तरीय प्रतिस्थापन, मूल बाइट कहिल्यै परिवर्तन हुँदैनन्। हरेक पुस्तिका आफ्नै प्रतिलिपिमा तयार हुन्छ।",
             "Documents render FROM the original Word file — run-level replacement; the master bytes are never modified. Every copy is generated on its own.")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn size="sm" variant="outline" icon="download" onClick={() => void downloadMasterDocx(code).catch((e: unknown) => toast(e instanceof Error ? e.message : "failed", "warn"))}>
            {p("मूल DOCX डाउनलोड", "Download master DOCX")}
          </Btn>
          <Btn size="sm" variant="outline" icon="file-text" disabled={busyRef} onClick={() => void openReference()}>
            {busyRef ? "…" : p("सन्दर्भ PDF हेर्नुहोस्", "View reference PDF")}
          </Btn>
          <Btn size="sm" variant="soft" icon="sparkles" disabled={testMut.isPending} onClick={() => void runTest()}>
            {testMut.isPending ? p("परीक्षण गर्दै…", "Testing…") : p("नमुना डाटाले परीक्षण", "Test-generate sample")}
          </Btn>
        </div>
      </div>

      {/* test comparison */}
      {testResult && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="text-[12.5px] font-extrabold text-[var(--ink)]">{p("परीक्षण तुलना (नमुना डाटा)", "Test comparison (sample data)")}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
            <Badge tone={testResult.checks.sect_pr_identical ? "ok" : "risk"}>{p("सेक्शन गुण मिल्यो", "sectPr identical")}: {String(testResult.checks.sect_pr_identical)}</Badge>
            <Badge tone={testResult.checks.styles_identical ? "ok" : "risk"}>{p("शैली मिल्यो", "styles identical")}: {String(testResult.checks.styles_identical)}</Badge>
            <Badge tone="muted">{p("अनुच्छेद", "paragraphs")}: {testResult.checks.paragraph_count_master} → {testResult.checks.paragraph_count_output}</Badge>
            <Badge tone="muted">{p("संस्थापक", "founders")}: {testResult.founder_count}</Badge>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-[var(--panel-solid)]">
                  <th className="border-b border-[var(--line)] px-2.5 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">{p("बाइन्डिङ", "Binding")}</th>
                  <th className="border-b border-[var(--line)] px-2.5 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">{p("मूल पाठ", "Original text")}</th>
                  <th className="border-b border-[var(--line)] px-2.5 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">{p("प्रतिस्थापन", "Replaced with")}</th>
                </tr>
              </thead>
              <tbody>
                {testResult.checks.replacements.map((r) => (
                  <tr key={r.token}>
                    <td className="border-b border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[var(--brand-fg)]">{r.token}</td>
                    <td className="border-b border-[var(--line)] px-2.5 py-1.5 text-[var(--ks-muted)]">{r.from}</td>
                    <td className="border-b border-[var(--line)] px-2.5 py-1.5 font-semibold text-[var(--ink)]">{r.to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" variant="outline" icon="download" onClick={() => saveBase64(testResult.docx_base64, `${code}-test.docx`)}>DOCX</Btn>
            {testResult.pdf_base64 && (
              <Btn size="sm" variant="outline" icon="download" onClick={() => saveBase64(testResult.pdf_base64, `${code}-test.pdf`)}>PDF</Btn>
            )}
          </div>
        </div>
      )}

      {/* bindings table */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
        <p className="text-[12.5px] font-extrabold text-[var(--ink)]">{p("बाइन्डिङहरू (मूल पाठ → फिल्ड)", "Bindings (master text → field)")}</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[var(--panel-solid)]">
                {[p("टोकन", "Token"), p("मूल पाठ (ढाँचामा जस्ताको तस्तै)", "Literal text in the form"), p("फिल्ड", "Form field"), p("रूपान्तरण", "Transform"), p("दोहोर्याउने", "Repeat"), p("दायरा", "Scope")].map((h) => (
                  <th key={h} className="border-b border-[var(--line)] px-2.5 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-[var(--ks-muted)]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {master.bindings.map((b) => (
                <tr key={b.token}>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[var(--brand-fg)]">{b.token}</td>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 text-[var(--ink)]">{b.find}</td>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--ks-muted)]">{b.fromField}</td>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 text-[var(--ks-muted)]">{b.valueTransform}</td>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 text-[var(--ks-muted)]">{
                    b.repeatMode === "founderList" ? p("संस्थापक सूची", "founder list")
                    : b.repeatMode === "listBlock" ? p("खण्ड सूची (क) ख) ग)…)", "list block (क) ख) ग)…)")
                    : b.repeatMode === "tableRows" ? p("तालिका पंक्ति (क्लोन)", "table rows (clone)")
                    : "—"
                  }</td>
                  <td className="border-b border-[var(--line)] px-2.5 py-1.5 text-[var(--ks-muted)]">{
                    b.occurrences === "all" ? p("सबै ठाउँ", "every occurrence") : p("पहिलो", "first")
                  }{b.optional ? p(" · वैकल्पिक", " · optional") : ""}{b.template ? " · {}" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-[var(--ks-muted)]">
          {p("बाइन्डिङ JSON मोडबाटै सम्पादन गरिन्छ (masterDocx खण्ड) — मूल पाठ अक्षरशः मिल्नुपर्छ, अन्यथा प्रकाशन अस्वीकार हुन्छ।",
             "Bindings are edited via JSON mode (masterDocx section) — the literal text must match exactly or publication is rejected.")}
        </p>
      </div>

      {/* upload updated master */}
      {uploadPanel}
    </div>
  );
}

/* ── Fields tab ─────────────────────────────────────────────── */
function FieldsTab({ spec, mutate }: { spec: TemplateSpec; mutate: (fn: (d: TemplateSpec) => void) => void }) {
  const { p, lang, toast } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const updateField = (i: number, patch: Partial<FieldDef>) =>
    mutate((d) => { d.fields[i] = { ...d.fields[i], ...patch }; });

  const addField = () => mutate((d) => {
    d.fields.push({ key: `field_${d.fields.length + 1}`, label: { en: "New field", ne: "नयाँ फिल्ड" }, type: "text", step: 1, section: d.sections[0]?.id });
    setOpenIdx(d.fields.length - 1);
  });
  const removeField = (i: number) => mutate((d) => { d.fields.splice(i, 1); });

  const move = (i: number, dir: -1 | 1) => mutate((d) => {
    const j = i + dir;
    if (j < 0 || j >= d.fields.length) return;
    const [f] = d.fields.splice(i, 1);
    d.fields.splice(j, 0, f);
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-[var(--ks-muted)]">
          {p(`${spec.fields.length} फिल्ड · चरण १–३ मा देखिन्छन्`, `${spec.fields.length} fields · rendered across steps 1–3`)}
        </p>
        <Btn size="sm" variant="soft" icon="plus" onClick={addField}>{p("फिल्ड थप्नुहोस्", "Add field")}</Btn>
      </div>

      {spec.sections.length > 0 && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ks-muted)]">{p("खण्डहरू (सेक्सन)", "Sections")}</p>
          <div className="flex flex-wrap gap-2">
            {spec.sections.map((sec, i) => (
              <span key={sec.id} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel-solid)] px-2.5 py-1.5 text-[11.5px] font-semibold">
                {lang === "ne" ? sec.title.ne : sec.title.en} · {p("चरण", "step")} {sec.step}
                <button onClick={() => mutate((d) => { d.sections.splice(i, 1); })} className="text-[var(--ks-muted)] hover:text-[var(--crimson-fg)]"><Icon n="close" className="h-3 w-3" /></button>
              </span>
            ))}
            <button
              onClick={() => {
                const id = prompt(p("खण्ड id (snake_case)", "Section id (snake_case)"));
                if (!id) return;
                mutate((d) => d.sections.push({ id, title: { en: id, ne: id }, step: 1 }));
              }}
              className="rounded-lg border border-dashed border-[var(--line)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ks-muted)] hover:text-[var(--brand-fg)]">
              + {p("खण्ड", "section")}
            </button>
          </div>
        </div>
      )}

      {spec.fields.map((f, i) => (
        <div key={`${f.key}-${i}`} className="rounded-xl border border-[var(--line)] bg-[var(--panel)]">
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span className="flex flex-col gap-0.5">
              <button onClick={() => move(i, -1)} className="text-[var(--ks-muted)] hover:text-[var(--ink)]" aria-label="up"><Icon n="chevron" className="h-3 w-3 rotate-180" /></button>
              <button onClick={() => move(i, 1)} className="text-[var(--ks-muted)] hover:text-[var(--ink)]" aria-label="down"><Icon n="chevron" className="h-3 w-3" /></button>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold text-[var(--ink)]">{lang === "ne" ? f.label.ne : f.label.en}</span>
              <span className="block font-mono text-[10px] text-[var(--ks-muted)]">{f.key} · {f.type}{f.required ? " · ★" : ""}{f.visibleWhen ? ` · if ${f.visibleWhen.field}=${f.visibleWhen.equals}` : ""}</span>
            </span>
            <Badge tone="muted">{p("चरण", "step")} {f.step ?? 1}</Badge>
            <button onClick={() => setOpenIdx(openIdx === i ? null : i)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:text-[var(--brand-fg)]" aria-label="expand">
              <Icon n="chevron" className={cn("h-3.5 w-3.5 transition-transform", openIdx === i && "rotate-180")} />
            </button>
            <button onClick={() => removeField(i)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:text-[var(--crimson-fg)]" aria-label="delete"><Icon n="trash" className="h-3.5 w-3.5" /></button>
          </div>

          {openIdx === i && (
            <div className="grid gap-3 border-t border-[var(--line)] p-3 sm:grid-cols-2">
              <L label="field key"><input className={cn(inputCls, "font-mono")} value={f.key} onChange={(e) => updateField(i, { key: e.target.value.replace(/[^a-z0-9_]/g, "_") })} /></L>
              <L label={p("प्रकार", "Type")}>
                <select className={inputCls} value={f.type} onChange={(e) => updateField(i, { type: e.target.value as FieldType })}>
                  {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </L>
              <L label="Label (EN)"><input className={inputCls} value={f.label.en} onChange={(e) => updateField(i, { label: { ...f.label, en: e.target.value } })} /></L>
              <L label="लेबल (NE)"><input className={inputCls} value={f.label.ne} onChange={(e) => updateField(i, { label: { ...f.label, ne: e.target.value } })} /></L>
              <L label={p("चरण (१–३)", "Wizard step (1-3)")}>
                <select className={inputCls} value={f.step ?? 1} onChange={(e) => updateField(i, { step: Number(e.target.value) })}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </L>
              <L label={p("खण्ड", "Section")}>
                <select className={inputCls} value={f.section ?? ""} onChange={(e) => updateField(i, { section: e.target.value || undefined })}>
                  <option value="">—</option>
                  {spec.sections.map((s) => <option key={s.id} value={s.id}>{lang === "ne" ? s.title.ne : s.title.en}</option>)}
                </select>
              </L>
              <div className="grid grid-cols-2 gap-3">
                <L label={p("स्तम्भ चौडाइ", "Column span")}>
                  <select className={inputCls} value={f.colSpan ?? 1} onChange={(e) => updateField(i, { colSpan: Number(e.target.value) })}>
                    {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </L>
                <L label={p("आवश्यक", "Required")}>
                  <select className={inputCls} value={f.required ? "1" : "0"} onChange={(e) => updateField(i, { required: e.target.value === "1" })}>
                    <option value="0">{p("छैन", "No")}</option><option value="1">{p("छ", "Yes")}</option>
                  </select>
                </L>
              </div>
              <L label={p("छाप्ने ढाँचा", "Print format")}>
                <select className={inputCls} value={f.printFormat ?? ""} onChange={(e) => updateField(i, { printFormat: (e.target.value || undefined) as FieldDef["printFormat"] })}>
                  <option value="">text</option>
                  {["number", "nepaliNumber", "currency", "currencyWords", "dateBS", "dateAD", "dateBSFull", "bool"].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </L>

              {(f.type === "dropdown" || f.type === "radio") && (
                <div className="sm:col-span-2">
                  <L label={p("विकल्पहरू (value|EN|NE, लाइनैपिच्छे)", "Options (value|EN|NE, one per line)")}>
                    <textarea className={cn(inputCls, "min-h-[80px] font-mono text-[11.5px]")}
                      value={(f.options ?? []).map((o) => `${o.value}|${o.label.en}|${o.label.ne}`).join("\n")}
                      onChange={(e) => updateField(i, {
                        options: e.target.value.split("\n").filter(Boolean).map((line) => {
                          const [value, en, ne] = line.split("|");
                          return { value: (value ?? "").trim(), label: { en: en ?? value ?? "", ne: ne ?? en ?? value ?? "" } };
                        }),
                      })} />
                  </L>
                </div>
              )}

              {f.type === "repeating_table" && (
                <div className="sm:col-span-2">
                  <L label={p("तालिका स्तम्भहरू (key|EN|NE|type, लाइनैपिच्छे)", "Table columns (key|EN|NE|type per line)")}>
                    <textarea className={cn(inputCls, "min-h-[80px] font-mono text-[11.5px]")}
                      value={(f.tableColumns ?? []).map((c) => `${c.key}|${c.label.en}|${c.label.ne}|${c.type}`).join("\n")}
                      onChange={(e) => updateField(i, {
                        tableColumns: e.target.value.split("\n").filter(Boolean).map((line) => {
                          const [key, en, ne, type] = line.split("|");
                          return { key: (key ?? "").trim(), label: { en: en ?? key ?? "", ne: ne ?? en ?? key ?? "" }, type: (type as "text" | "number" | "currency" | "select") ?? "text" };
                        }),
                      })} />
                  </L>
                </div>
              )}

              <div className="sm:col-span-2">
                <L label={p("सशर्त देखिने (फिल्ड = मान भएमा मात्र)", "Conditional visibility (field = value)")}>
                  <div className="flex gap-2">
                    <input className={cn(inputCls, "font-mono")} placeholder="other_field_key" value={f.visibleWhen?.field ?? ""}
                      onChange={(e) => updateField(i, { visibleWhen: e.target.value ? { field: e.target.value, equals: f.visibleWhen?.equals ?? "" } : undefined })} />
                    <input className={inputCls} placeholder="value" value={f.visibleWhen?.equals ?? ""}
                      onChange={(e) => updateField(i, { visibleWhen: f.visibleWhen ? { ...f.visibleWhen, equals: e.target.value } : undefined })} />
                  </div>
                </L>
              </div>

              {f.type === "date" && (
                <L label={p("मिति प्रणाली", "Date mode")}>
                  <select className={inputCls} value={f.dateMode ?? "bs"} onChange={(e) => updateField(i, { dateMode: e.target.value as "bs" | "ad" })}>
                    <option value="bs">Bikram Sambat</option><option value="ad">AD</option>
                  </select>
                </L>
              )}

              <div className="sm:col-span-2 grid grid-cols-3 gap-3">
                <L label={p("न्यूनतम", "Min")}><input className={inputCls} type="number" value={f.validation?.min ?? ""} onChange={(e) => updateField(i, { validation: { ...f.validation, min: e.target.value ? Number(e.target.value) : undefined } })} /></L>
                <L label={p("अधिकतम", "Max")}><input className={inputCls} type="number" value={f.validation?.max ?? ""} onChange={(e) => updateField(i, { validation: { ...f.validation, max: e.target.value ? Number(e.target.value) : undefined } })} /></L>
                <L label={p("अधिकतम लम्बाइ", "Max length")}><input className={inputCls} type="number" value={f.validation?.maxLength ?? ""} onChange={(e) => updateField(i, { validation: { ...f.validation, maxLength: e.target.value ? Number(e.target.value) : undefined } })} /></L>
              </div>
              <div className="sm:col-span-2">
                <L label={p("प्रतिमा (regex, वैकल्पिक)", "Pattern (regex, optional)")} hint="^9[0-9]{9}$">
                  <input className={cn(inputCls, "font-mono")} value={f.validation?.pattern ?? ""} onChange={(e) => updateField(i, { validation: { ...f.validation, pattern: e.target.value || undefined } })} />
                </L>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Layout tab (blocks) ────────────────────────────────────── */
const BLOCK_TYPES: Block["type"][] = ["title", "subtitle", "subject", "salutation", "paragraph", "numbered", "meta", "fieldTable", "repeatTable", "declaration", "signatures", "witnesses", "annexList", "spacer", "divider", "pageBreak"];
const BLOCK_LABEL: Record<string, [string, string]> = {
  title: ["Title", "शीर्षक"], subtitle: ["Subtitle", "उपशीर्षक"], subject: ["Subject (विषय)", "विषय"], salutation: ["Salutation", "सम्बोधन"],
  paragraph: ["Paragraph", "अनुच्छेद"], numbered: ["Numbered list", "क्रमाङ्कित सूची"], meta: ["Meta line", "मेटा पंक्ति"],
  fieldTable: ["Field table", "फिल्ड तालिका"], repeatTable: ["Repeating table", "दोहोरिने तालिका"], declaration: ["Declaration", "घोषणा"],
  signatures: ["Signatures", "हस्ताक्षर"], witnesses: ["Witnesses", "साक्षी"], annexList: ["Annex list", "संलग्न सूची"],
  spacer: ["Spacer", "खाली ठाउँ"], divider: ["Divider", "विभाजक"], pageBreak: ["Page break", "पृष्ठ विभाजन"],
};

function LayoutTab({ spec, mutate }: { spec: TemplateSpec; mutate: (fn: (d: TemplateSpec) => void) => void }) {
  const { p, lang } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const fields = spec.fields;

  const blockSummary = (b: Block): string => {
    switch (b.type) {
      case "title": case "subtitle": case "subject": case "salutation": case "paragraph": case "declaration":
        return b.text ? (lang === "ne" ? b.text.ne : b.text.en).slice(0, 70) : (b.fromField ? `{{${b.fromField}}}` : "");
      case "numbered": return `${b.items.length} items`;
      case "meta": return `${b.rows.length} rows`;
      case "fieldTable": return `${b.rows.length} fields`;
      case "repeatTable": return `← ${b.fromField}`;
      case "signatures": return `${b.slots.length} slots · ${b.layout}`;
      case "witnesses": return `${b.slots.length} witnesses`;
      case "annexList": return `${b.items?.length ?? 0} items`;
      default: return "";
    }
  };

  const addBlock = (type: Block["type"]) => mutate((d) => {
    const blank: Record<string, unknown> = { type };
    if (type === "title" || type === "subtitle" || type === "subject" || type === "salutation" || type === "paragraph" || type === "declaration") blank.text = { en: "", ne: "" };
    if (type === "paragraph" || type === "title" || type === "subtitle") blank.align = type === "paragraph" ? "justify" : "center";
    if (type === "numbered") { blank.items = []; blank.start = 1; }
    if (type === "meta") { blank.columns = 2; blank.rows = []; }
    if (type === "fieldTable") { blank.columns = 2; blank.rows = []; }
    if (type === "repeatTable") { blank.fromField = fields.find((f) => f.type === "repeating_table")?.key ?? "rows"; blank.columns = []; }
    if (type === "signatures") { blank.layout = "right"; blank.slots = [{ nameField: fields[0]?.key }]; }
    if (type === "witnesses") blank.slots = [{}];
    if (type === "annexList") blank.items = [];
    if (type === "spacer") blank.size = "md";
    d.blocks.push(blank as unknown as Block);
    setOpenIdx(d.blocks.length - 1);
  });

  const updateBlock = (i: number, patch: Record<string, unknown>) =>
    mutate((d) => { d.blocks[i] = { ...(d.blocks[i] as unknown as Record<string, unknown>), ...patch } as unknown as Block; });

  const move = (i: number, dir: -1 | 1) => mutate((d) => {
    const j = i + dir;
    if (j < 0 || j >= d.blocks.length) return;
    const [b] = d.blocks.splice(i, 1);
    d.blocks.splice(j, 0, b);
  });

  const textBlockEditor = (b: Block & { text?: Bi }, i: number, fromFields: boolean) => (
    <div className="grid gap-3 sm:grid-cols-2">
      <L label="Text (EN)"><input className={inputCls} value={b.text?.en ?? ""} onChange={(e) => updateBlock(i, { text: { en: e.target.value, ne: b.text?.ne ?? "" } })} /></L>
      <L label="पाठ (NE)"><input className={inputCls} value={b.text?.ne ?? ""} onChange={(e) => updateBlock(i, { text: { en: b.text?.en ?? "", ne: e.target.value } })} /></L>
      {fromFields && (
        <div className="sm:col-span-2">
          <L label={p("…वा फिल्डबाट", "…or from field")} hint={'{{tokens}}: {{company.name}}, {{date.bs}}, {{amountWords:field}}'}>
            <select className={inputCls} value={(b as { fromField?: string }).fromField ?? ""} onChange={(e) => updateBlock(i, { fromField: e.target.value || undefined })}>
              <option value="">{p("पाठ मात्र", "Fixed text only")}</option>
              {fields.map((f) => <option key={f.key} value={f.key}>{f.key}</option>)}
            </select>
          </L>
        </div>
      )}
      {"align" in b && (
        <L label={p("पंक्तिबद्धता", "Alignment")}>
          <select className={inputCls} value={(b as { align: string }).align} onChange={(e) => updateBlock(i, { align: e.target.value })}>
            {["left", "center", "right", "justify"].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </L>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {BLOCK_TYPES.map((t) => (
          <button key={t} onClick={() => addBlock(t)}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ks-muted)] transition-all hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">
            + {lang === "ne" ? BLOCK_LABEL[t][1] : BLOCK_LABEL[t][0]}
          </button>
        ))}
      </div>

      {spec.blocks.map((b, i) => (
        <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--panel)]">
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span className="flex flex-col gap-0.5">
              <button onClick={() => move(i, -1)} className="text-[var(--ks-muted)] hover:text-[var(--ink)]" aria-label="up"><Icon n="chevron" className="h-3 w-3 rotate-180" /></button>
              <button onClick={() => move(i, 1)} className="text-[var(--ks-muted)] hover:text-[var(--ink)]" aria-label="down"><Icon n="chevron" className="h-3 w-3" /></button>
            </span>
            <span className="w-24 shrink-0 text-[11px] font-extrabold uppercase tracking-wide text-[var(--admin-fg)]">{b.type}</span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--ink-soft)]">{blockSummary(b)}</span>
            <button onClick={() => setOpenIdx(openIdx === i ? null : i)} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:text-[var(--admin-fg)]" aria-label="expand">
              <Icon n="chevron" className={cn("h-3.5 w-3.5 transition-transform", openIdx === i && "rotate-180")} />
            </button>
            <button onClick={() => mutate((d) => { d.blocks.splice(i, 1); })} className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] hover:text-[var(--crimson-fg)]" aria-label="delete"><Icon n="trash" className="h-3.5 w-3.5" /></button>
          </div>

          {openIdx === i && (
            <div className="border-t border-[var(--line)] p-3">
              {(b.type === "title" || b.type === "subtitle" || b.type === "subject" || b.type === "salutation" || b.type === "paragraph" || b.type === "declaration") && textBlockEditor(b as never, i, b.type !== "salutation")}
              {b.type === "numbered" && (
                <L label={p("सूची (पंक्तिपिच्छे लाइन)", "Items (one per line)")}>
                  <textarea className={cn(inputCls, "min-h-[80px]")}
                    value={(b.items ?? []).map((it) => (it.fromField ? `@${it.fromField}` : it.text?.ne ?? "")).join("\n")}
                    onChange={(e) => updateBlock(i, {
                      items: e.target.value.split("\n").filter((l) => l.trim()).map((l) => l.startsWith("@")
                        ? { fromField: l.slice(1), text: { en: "", ne: "" } }
                        : { text: { en: l, ne: l } }),
                    })} />
                </L>
              )}
              {b.type === "fieldTable" && (
                <L label={p("फिल्ड पंक्तिहरू (field_key, लाइनैपिच्छे)", "Field rows (field_key per line)")}>
                  <textarea className={cn(inputCls, "min-h-[80px] font-mono text-[11.5px]")}
                    value={(b.rows ?? []).map((r) => `${r.fromField}|${r.label.ne}`).join("\n")}
                    onChange={(e) => updateBlock(i, {
                      rows: e.target.value.split("\n").filter(Boolean).map((line) => {
                        const [key, ne] = line.split("|");
                        const f = fields.find((x) => x.key === key.trim());
                        return { fromField: key.trim(), label: f?.label ?? { en: ne ?? key, ne: ne ?? key } };
                      }),
                    })} />
                </L>
              )}
              {b.type === "repeatTable" && (
                <L label={p("फिल्ड स्रोत", "Source field")}>
                  <select className={inputCls} value={b.fromField} onChange={(e) => updateBlock(i, { fromField: e.target.value })}>
                    {fields.filter((f) => f.type === "repeating_table").map((f) => <option key={f.key} value={f.key}>{f.key}</option>)}
                  </select>
                </L>
              )}
              {b.type === "annexList" && (
                <L label={p("संलग्न सूची (लाइनैपिच्छे)", "Annex items (one per line)")}>
                  <textarea className={cn(inputCls, "min-h-[70px]")}
                    value={(b.items ?? []).map((it) => it.text?.ne ?? "").join("\n")}
                    onChange={(e) => updateBlock(i, {
                      items: e.target.value.split("\n").filter((l) => l.trim()).map((l) => ({ text: { en: l, ne: l } })),
                    })} />
                </L>
              )}
              {(b.type === "signatures" || b.type === "witnesses") && (
                <div className="space-y-2">
                  {b.type === "signatures" && (
                    <L label={p("खाँचा (name_field|role_field, लाइनैपिच्छे)", "Slots (name_field|role_field per line)")}>
                      <textarea className={cn(inputCls, "min-h-[60px] font-mono text-[11.5px]")}
                        value={(b.slots ?? []).map((s) => `${s.nameField ?? ""}|${s.roleField ?? ""}`).join("\n")}
                        onChange={(e) => updateBlock(i, {
                          slots: e.target.value.split("\n").filter((l) => l.trim()).map((line) => {
                            const [nameField, roleField] = line.split("|");
                            return { nameField: nameField?.trim() || undefined, roleField: roleField?.trim() || undefined };
                          }),
                        })} />
                    </L>
                  )}
                  {b.type === "witnesses" && (
                    <L label={p("साक्षी फिल्डहरू (नाम|थर|ठेगाना, लाइनैपिच्छे)", "Witness fields (name|surname|address per line)")}>
                      <textarea className={cn(inputCls, "min-h-[60px] font-mono text-[11.5px]")}
                        value={(b.slots ?? []).map((s) => `${s.nameField ?? ""}|${(s as { surnameField?: string }).surnameField ?? ""}|${(s as { addressField?: string }).addressField ?? ""}`).join("\n")}
                        onChange={(e) => updateBlock(i, {
                          slots: e.target.value.split("\n").filter((l) => l.trim()).map((line) => {
                            const [nameField, surnameField, addressField] = line.split("|");
                            return {
                              nameField: nameField?.trim() || undefined,
                              surnameField: surnameField?.trim() || undefined,
                              addressField: addressField?.trim() || undefined,
                            };
                          }),
                        })} />
                    </L>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Page & pricing tab ─────────────────────────────────────── */
function PageTab({ spec, mutate }: { spec: TemplateSpec; mutate: (fn: (d: TemplateSpec) => void) => void }) {
  const { p } = useApp();
  const pg = spec.page;
  const num = spec.numbering;
  const pr = spec.pricing;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Card className="p-4">
        <p className="mb-3 font-display text-[13px] font-extrabold text-[var(--ink)]">{p("पृष्ठ सेटिङ", "Page settings")} · A4</p>
        <div className="grid grid-cols-2 gap-3">
          {(["top", "right", "bottom", "left"] as const).map((k) => (
            <L key={k} label={`${p("सीमा", "Margin")} ${k} (mm)`}>
              <input className={inputCls} type="number" min={10} max={45} value={pg.margins[k]}
                onChange={(e) => mutate((d) => { d.page.margins[k] = Number(e.target.value); })} />
            </L>
          ))}
          <L label={p("फन्ट परिवार", "Font family")}>
            <select className={inputCls} value={pg.fontFamily} onChange={(e) => mutate((d) => { d.page.fontFamily = e.target.value as TemplateSpec["page"]["fontFamily"]; })}>
              <option value="serif">Serif (नेपाली)</option><option value="sans">Sans</option><option value="mono">Mono</option>
            </select>
          </L>
          <L label={p("फन्ट आकार (pt)", "Font size (pt)")}>
            <input className={inputCls} type="number" min={8} max={16} step={0.5} value={pg.fontSizePt}
              onChange={(e) => mutate((d) => { d.page.fontSizePt = Number(e.target.value); })} />
          </L>
          <L label={p("लाइन उचाइ", "Line height")}>
            <input className={inputCls} type="number" min={1.2} max={2.4} step={0.1} value={pg.lineHeight}
              onChange={(e) => mutate((d) => { d.page.lineHeight = Number(e.target.value); })} />
          </L>
          <L label={p("भाषा", "Language")}>
            <select className={inputCls} value={spec.language} onChange={(e) => mutate((d) => { d.language = e.target.value as TemplateSpec["language"]; })}>
              <option value="ne">नेपाली</option><option value="en">English</option><option value="both">Bilingual</option>
            </select>
          </L>
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-3 font-display text-[13px] font-extrabold text-[var(--ink)]">{p("मूल्य तथा भुक्तानी", "Pricing")}</p>
        <div className="grid grid-cols-2 gap-3">
          <L label={p("निःशुल्क सेवा?", "Free service?")}>
            <select className={inputCls} value={pr.free ? "1" : "0"} onChange={(e) => mutate((d) => { d.pricing.free = e.target.value === "1"; })}>
              <option value="1">{p("निःशुल्क", "Free")}</option><option value="0">{p("शुल्कीय", "Paid")}</option>
            </select>
          </L>
          <L label={p("सेवा शुल्क (रु)", "Service price (Rs)")}>
            <input className={inputCls} type="number" min={0} value={pr.priceNpr} onChange={(e) => mutate((d) => { d.pricing.priceNpr = Number(e.target.value); })} />
          </L>
          <L label={p("सरकारी दस्तुर (रु)", "Gov fee (Rs)")}>
            <input className={inputCls} type="number" min={0} value={pr.govFeeNpr} onChange={(e) => mutate((d) => { d.pricing.govFeeNpr = Number(e.target.value); })} />
          </L>
          <L label={p("भुक्तानी अनिवार्य?", "Requires payment?")}>
            <select className={inputCls} value={pr.requiresPayment ? "1" : "0"} onChange={(e) => mutate((d) => { d.pricing.requiresPayment = e.target.value === "1"; })}>
              <option value="0">{p("छैन", "No")}</option><option value="1">{p("छ", "Yes")}</option>
            </select>
          </L>
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-3 font-display text-[13px] font-extrabold text-[var(--ink)]">{p("क्रमांकन", "Document numbering")}</p>
        <div className="grid grid-cols-2 gap-3">
          <L label={p("सक्रिय", "Enabled")}>
            <select className={inputCls} value={num.enabled ? "1" : "0"} onChange={(e) => mutate((d) => { d.numbering.enabled = e.target.value === "1"; })}>
              <option value="1">{p("छ", "Yes")}</option><option value="0">{p("छैन", "No")}</option>
            </select>
          </L>
          <L label={p("कार्यक्षेत्र", "Scope")}>
            <select className={inputCls} value={num.scope} onChange={(e) => mutate((d) => { d.numbering.scope = e.target.value as TemplateSpec["numbering"]["scope"]; })}>
              <option value="user">User-wise</option><option value="company">Company-wise</option><option value="service">Service-wise</option><option value="global">Global</option>
            </select>
          </L>
          <div className="col-span-2">
            <L label={p("ढाँचा ({SEQ} {FY} {PREFIX})", "Pattern ({SEQ} {FY} {PREFIX})")}>
              <input className={cn(inputCls, "font-mono")} value={num.pattern} onChange={(e) => mutate((d) => { d.numbering.pattern = e.target.value; })} />
            </L>
          </div>
          <L label={p("उपसर्ग", "Prefix")}>
            <input className={cn(inputCls, "font-mono")} value={num.prefix} onChange={(e) => mutate((d) => { d.numbering.prefix = e.target.value.toUpperCase(); })} />
          </L>
          <L label={p("आर्थिक वर्ष", "Fiscal year")}>
            <select className={inputCls} value={num.useFiscalYear ? "1" : "0"} onChange={(e) => mutate((d) => { d.numbering.useFiscalYear = e.target.value === "1"; })}>
              <option value="1">{p("छ", "Yes")}</option><option value="0">{p("छैन", "No")}</option>
            </select>
          </L>
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-3 font-display text-[13px] font-extrabold text-[var(--ink)]">{p("कानुनी टिपोट तथा अस्वीकरण", "Legal note & disclaimer")}</p>
        <div className="space-y-3">
          <L label={p("कार्यालय (EN / NE)", "Office (EN / NE)")}>
            <div className="flex gap-2">
              <input className={inputCls} value={spec.office} onChange={(e) => mutate((d) => { d.office = e.target.value; })} />
              <input className={inputCls} value={spec.officeNe} onChange={(e) => mutate((d) => { d.officeNe = e.target.value; })} />
            </div>
          </L>
          <L label="Disclaimer (EN)">
            <textarea className={cn(inputCls, "min-h-[60px]")} value={spec.disclaimer?.en ?? ""} onChange={(e) => mutate((d) => { d.disclaimer = { en: e.target.value, ne: d.disclaimer?.ne ?? "" }; })} />
          </L>
          <L label="अस्वीकरण (NE)">
            <textarea className={cn(inputCls, "min-h-[60px]")} value={spec.disclaimer?.ne ?? ""} onChange={(e) => mutate((d) => { d.disclaimer = { en: d.disclaimer?.en ?? "", ne: e.target.value }; })} />
          </L>
        </div>
      </Card>
    </div>
  );
}

/* ── Versions tab (review workflow) ─────────────────────────── */
function VersionsTab({ code, detail }: { code: string; detail: NonNullable<ReturnType<typeof useTemplate>["data"]> }) {
  const { p, lang, toast } = useApp();
  const statusMut = useAdminTemplateStatus();
  const versions = detail.versions;

  const transition = async (status: "draft" | "reviewed" | "approved" | "archived", label: string) => {
    try {
      await statusMut.mutateAsync({ code, status, changelog: label });
      toast(p(`स्थिति '${label}' मा परिवर्तन भयो`, `Status changed to '${label}'`), "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : p("परिवर्तन असफल", "Transition failed"), "warn");
    }
  };

  const current = versions[0];

  return (
    <div className="space-y-3">
      {current && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--admin)_30%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_6%,transparent)] p-3">
          <p className="text-[12px] font-bold text-[var(--ink)]">{p("हालको संस्करण v" + current.version_no, "Current version v" + current.version_no)}:</p>
          <Badge tone={STATUS_TONE[current.status]}>{lang === "ne" ? STATUS_LABEL[current.status][1] : STATUS_LABEL[current.status][0]}</Badge>
          <div className="ml-auto flex flex-wrap gap-2">
            {current.status === "draft" && (
              <Btn size="sm" variant="soft" icon="clipboard-check" onClick={() => void transition("reviewed", "Submitted for review")}>{p("समीक्षामा पठाउनुहोस्", "Submit for review")}</Btn>
            )}
            {current.status === "reviewed" && (
              <>
                <Btn size="sm" variant="primary" icon="check" onClick={() => void transition("approved", "Approved for publication")}>{p("प्रकाशनका लागि स्वीकृत", "Approve for publication")}</Btn>
                <Btn size="sm" variant="ghost" onClick={() => void transition("draft", "Sent back to draft")}>{p("मस्यौदामा फर्काउनुहोस्", "Back to draft")}</Btn>
              </>
            )}
            {current.status === "approved" && (
              <>
                <Btn size="sm" variant="outline" icon="clipboard-check" onClick={() => void transition("reviewed", "Pulled back for changes")}>{p("समीक्षामा फर्काउनुहोस्", "Pull back to review")}</Btn>
                <Btn size="sm" variant="ghost" icon="trash" onClick={() => void transition("archived", "Archived")}>{p("संग्रहित गर्नुहोस्", "Archive")}</Btn>
              </>
            )}
            {current.status === "archived" && (
              <Btn size="sm" variant="soft" onClick={() => void transition("reviewed", "Revived")}>{p("पुनःसक्रिय", "Revive")}</Btn>
            )}
          </div>
        </div>
      )}

      <Card className="p-0">
        <Table head={[p("संस्करण", "Version"), p("स्थिति", "Status"), p("परिवर्तन टिपोट", "Changelog"), p("मिति", "Date")]}>
          {versions.map((v) => (
            <tr key={v.id} className="border-b border-[var(--line)] last:border-0">
              <td className="px-4 py-3 font-mono text-[12px] font-bold text-[var(--ink)]">v{v.version_no}</td>
              <td className="px-4 py-3"><Badge tone={STATUS_TONE[v.status]}>{lang === "ne" ? STATUS_LABEL[v.status][1] : STATUS_LABEL[v.status][0]}</Badge></td>
              <td className="px-4 py-3 text-[12px] text-[var(--ks-muted)]">{v.changelog ?? "—"}</td>
              <td className="px-4 py-3 text-[11.5px] text-[var(--ks-muted)]">{new Date(v.created_at).toLocaleString(lang === "ne" ? "ne-NP" : "en-GB")}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
