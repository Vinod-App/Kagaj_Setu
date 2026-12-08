"use client";
/* ══════════════════════════════════════════════════════════════
   REPORTS (Phase 7 §9) — 8 report types with on-screen preview
   and CSV / Excel / PDF downloads. All rows come from the
   database; exports stream straight from /admin/reports/:type.
   ══════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Field, Icon, Modal, Reveal, Table, inputCls } from "@/arena/components/ui";
import { useReportsCatalogue, useReportPreview, reportDownloadUrl, type ReportDefRow } from "@/lib/api/phase7-hooks";

const REPORT_ICONS: Record<string, string> = {
  users: "users", companies: "building", documents: "file-text", revenue: "wallet",
  payments: "receipt", subscriptions: "badge-check", staff: "badge-check", services: "grid",
};

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function ReportsPage() {
  const { p, lang, toast } = useApp();
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 365 * 86400000)));
  const [to, setTo] = useState(isoDay(new Date()));
  const [previewType, setPreviewType] = useState<string | null>(null);

  const catalogue = useReportsCatalogue();
  const defs = catalogue.data ?? [];
  const preview = useReportPreview(previewType, from, to);

  const download = (type: string, format: "csv" | "xls" | "pdf") => {
    window.open(reportDownloadUrl(type, from, to, format), "_blank");
    toast(p("डाउनलोड सुरु भयो", "Download started"), "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("रिपोर्टहरू", "Reports")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">{p("प्रयोगकर्ता, कम्पनी, कागजात, आम्दानी र सेवा लोकप्रियता — CSV, एक्सेल र PDF मा", "Users, companies, documents, revenue and service popularity — as CSV, Excel and PDF")}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label={p("सुरु मिति", "From")}><input type="date" className={cn(inputCls, "font-mono text-[12px]")} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label={p("अन्त्य मिति", "To")}><input type="date" className={cn(inputCls, "font-mono text-[12px]")} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </div>

      {catalogue.isLoading && <Card className="p-8 text-center text-[12.5px] text-[var(--ks-muted)]">{p("रिपोर्ट सूची लोड हुँदै…", "Loading report catalogue…")}</Card>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {defs.map((d: ReportDefRow, i: number) => (
          <Reveal key={d.type} d={i * 60}>
            <Card hover className="flex h-full flex-col p-5">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--admin)_28%,var(--line))] bg-[color-mix(in_srgb,var(--admin)_12%,transparent)] text-[var(--admin-fg)]">
                  <Icon n={REPORT_ICONS[d.type] ?? "file-stack"} className="h-[18px] w-[18px]" />
                </span>
                <Badge tone="muted">{d.type}</Badge>
              </div>
              <p className="mt-4 font-display text-[14px] font-extrabold text-[var(--ink)]">{lang === "ne" ? d.title.ne : d.title.en}</p>
              <p className="mt-1 flex-1 text-[11.5px] leading-relaxed text-[var(--ks-muted)]">{lang === "ne" ? d.description.ne : d.description.en}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Btn size="sm" variant="soft" icon="search" onClick={() => setPreviewType(d.type)}>{p("हेर्नुहोस्", "Preview")}</Btn>
                {d.formats.includes("csv") && (
                  <button onClick={() => download(d.type, "csv")} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">CSV</button>
                )}
                {d.formats.includes("xls") && (
                  <button onClick={() => download(d.type, "xls")} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--admin)] hover:text-[var(--admin-fg)]">Excel</button>
                )}
                {d.formats.includes("pdf") && (
                  <button onClick={() => download(d.type, "pdf")} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">PDF</button>
                )}
              </div>
            </Card>
          </Reveal>
        ))}
      </div>

      {previewType && (
        <Modal open onClose={() => setPreviewType(null)} wide
          title={preview.data ? (lang === "ne" ? preview.data.title.ne : preview.data.title.en) : p("रिपोर्ट", "Report")}
          sub={preview.data ? `${preview.data.from} → ${preview.data.to} · ${preview.data.rows.length} ${p("पङ्क्ति", "rows")}` : ""}>
          {preview.isLoading ? (
            <p className="py-10 text-center text-[12.5px] text-[var(--ks-muted)]">{p("तयार गर्दै…", "Preparing…")}</p>
          ) : preview.data ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {Object.entries(preview.data.summary).map(([k, v]) => (
                  <Badge key={k} tone="admin">{k.replace(/_/g, " ")}: {String(v)}</Badge>
                ))}
              </div>
              <div className="max-h-[440px] overflow-auto thin-scroll rounded-xl border border-[var(--line)]">
                <Table head={preview.data.labels}>
                  {preview.data.rows.slice(0, 100).map((row, i) => (
                    <tr key={i} className="border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[color-mix(in_srgb,var(--admin)_6%,transparent)]">
                      {preview.data!.columns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-[var(--ink-soft)]">
                          {row[c] === null || row[c] === undefined ? "—" : String(row[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {preview.data.rows.length === 0 && (
                    <tr><td colSpan={preview.data.columns.length} className="px-4 py-10 text-center text-[12px] text-[var(--ks-muted)]">{p("यो अवधिमा तथ्याङ्क छैन", "No data in this period")}</td></tr>
                  )}
                </Table>
              </div>
              {preview.data.rows.length > 100 && (
                <p className="text-center text-[10.5px] text-[var(--ks-muted)]">{p("पहिलो १०० पङ्क्ति मात्र देखाइएको — पूरा डाटा निर्यातमा", "Showing the first 100 rows — exports contain everything")}</p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {(["csv", "xls", "pdf"] as const).map((fmt) => {
                  const def = defs.find((d) => d.type === previewType);
                  if (!def?.formats.includes(fmt)) return null;
                  return (
                    <Btn key={fmt} size="sm" variant={fmt === "pdf" ? "primary" : "outline"} icon="file-down"
                      onClick={() => download(previewType, fmt)}>
                      {fmt === "csv" ? "CSV" : fmt === "xls" ? p("एक्सेल", "Excel") : "PDF"}
                    </Btn>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-[12.5px] text-[var(--ks-muted)]">{p("रिपोर्ट लोड असफल", "Could not load this report")}</p>
          )}
        </Modal>
      )}
    </div>
  );
}

export default ReportsPage;
