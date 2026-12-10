"use client";
/* ═══════════════════════════════════════════════════════════════
   Dynamic A4 document preview — renders a RenderedDocument (from
   the shared template engine) inside the Wizard/Editor's existing
   A4 preview shell. What you see here is what WeasyPrint/DOCX
   emit server-side: same block model, same order, same formatting.
   ═══════════════════════════════════════════════════════════════ */
import { cn } from "@/arena/utils/cn";
import type { RenderedDocument, ResolvedBlock } from "@/lib/doc-engine";

function sanitizeInline(html: string): string {
  return html
    .replace(/<(?!\/?(b|i|u|strong|em|br|span|sub|sup)\b)[^>]*>/gi, "")
    .replace(/on\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/javascript:/gi, "");
}

function BlockView({ b }: { b: ResolvedBlock }) {
  switch (b.type) {
    case "title":
      return (
        <h3
          className={cn("ne-head mt-5 text-center text-[16px] font-extrabold tracking-tight text-[rgba(20,23,31,.92)]", b.align === "left" && "text-left", b.align === "right" && "text-right")}
          style={b.underline ? { borderBottom: "1.5px solid rgba(20,23,31,.55)", paddingBottom: 4 } : undefined}
          dangerouslySetInnerHTML={{ __html: sanitizeInline(b.text) }}
        />
      );
    case "subtitle":
      return <p className={cn("mt-1 text-[10.5px] text-[rgba(20,23,31,.68)]", b.align === "left" ? "text-left" : b.align === "right" ? "text-right" : "text-center")} dangerouslySetInnerHTML={{ __html: sanitizeInline(b.text) }} />;
    case "spacer":
      return <div style={{ height: b.size === "sm" ? 6 : b.size === "lg" ? 24 : 12 }} />;
    case "divider":
      return <div className="my-2 h-px bg-[rgba(20,23,31,.45)]" />;
    case "pageBreak":
      return (
        <div className="my-4 flex items-center gap-2">
          <span className="h-px flex-1 bg-[rgba(20,23,31,.15)]" />
          <span className="text-[8.5px] font-bold uppercase tracking-[0.18em] text-[rgba(20,23,31,.4)]">पृष्ठ विभाजन / page break</span>
          <span className="h-px flex-1 bg-[rgba(20,23,31,.15)]" />
        </div>
      );
    case "meta":
      return (
        <div className={cn("mt-3 gap-x-6 gap-y-1 text-[10px]", b.columns === 1 ? "flex flex-col" : b.columns === 2 ? "grid grid-cols-2" : "grid grid-cols-3")}>
          {b.rows.map((r, i) => (
            <p key={i} className={cn(r.mono && "font-mono text-[9.5px]", r.align === "right" && "text-right")}>
              {r.label && <span className="font-semibold">{r.label} </span>}
              <span dangerouslySetInnerHTML={{ __html: sanitizeInline(r.text) }} />
            </p>
          ))}
        </div>
      );
    case "subject":
      return <p className="mt-4 text-[11.5px] font-bold text-[rgba(20,23,31,.9)]"><span>विषय: </span><span dangerouslySetInnerHTML={{ __html: sanitizeInline(b.text) }} /></p>;
    case "salutation":
      return <p className="mt-3 text-[11.5px] font-semibold text-[rgba(20,23,31,.9)]" dangerouslySetInnerHTML={{ __html: sanitizeInline(b.text) }} />;
    case "paragraph":
      return (
        <p
          className={cn("mt-2 text-[11.5px] leading-[1.85] text-[rgba(20,23,31,.88)]", b.indent && "indent-[2.2em]", b.bold && "font-bold")}
          style={{ textAlign: b.align }}
          dangerouslySetInnerHTML={{ __html: sanitizeInline(b.html) }}
        />
      );
    case "numbered":
      return (
        <ol className="mt-2 space-y-1 text-[11.5px] leading-[1.75] text-[rgba(20,23,31,.88)]" start={b.start} style={{ listStyle: "devanagari" }}>
          {b.items.map((item, i) => (
            <li key={i} className="pl-1" dangerouslySetInnerHTML={{ __html: sanitizeInline(item) }} />
          ))}
        </ol>
      );
    case "fieldTable":
      return (
        <div className={cn("mt-3 gap-x-6 gap-y-1.5 text-[11px]", b.columns === 1 ? "flex flex-col" : "grid grid-cols-2")}>
          {b.rows.map((r, i) => (
            <p key={i} className={cn(r.span === 2 && "col-span-2")}>
              <span className="font-semibold">{r.label}:</span> <span dangerouslySetInnerHTML={{ __html: sanitizeInline(r.text) }} />
            </p>
          ))}
        </div>
      );
    case "repeatTable":
      return (
        <table className="mt-3 w-full border-collapse text-[10.5px]">
          <thead>
            <tr>
              {b.columns.map((c) => (
                <th key={c.key} className="border border-[rgba(20,23,31,.5)] bg-[rgba(20,23,31,.06)] px-2 py-1 text-left font-bold">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i}>
                {b.columns.map((c) => (
                  <td key={c.key} className="border border-[rgba(20,23,31,.35)] px-2 py-1 align-top" dangerouslySetInnerHTML={{ __html: sanitizeInline(row[c.key] ?? "") }} />
                ))}
              </tr>
            ))}
            {b.totalRow && (
              <tr className="bg-[rgba(20,23,31,.05)] font-bold">
                {b.totalRow.cells.map((cell, i) => (
                  <td key={i} className="border border-[rgba(20,23,31,.5)] px-2 py-1" dangerouslySetInnerHTML={{ __html: sanitizeInline(cell) }} />
                ))}
              </tr>
            )}
          </tbody>
        </table>
      );
    case "declaration":
      return (
        <div className="mt-4 border border-[rgba(20,23,31,.4)] p-2.5">
          <p className="text-justify text-[11px] leading-[1.8]" dangerouslySetInnerHTML={{ __html: sanitizeInline(b.text) }} />
          <div className="mt-6 flex justify-end">
            <div className="w-44 border-b border-dotted border-[rgba(20,23,31,.5)] pb-0.5 text-center text-[10px] font-semibold">{b.signatureLabel}</div>
          </div>
        </div>
      );
    case "signatures":
      return (
        <div className={cn("mt-7 flex", b.layout === "right" ? "justify-end" : "justify-around")}>
          {b.slots.map((s, i) => (
            <div key={i} className="min-w-[180px] text-center">
              {s.label && <p className="text-[9.5px] text-[rgba(20,23,31,.6)]">{s.label}</p>}
              <div className="mx-auto h-9 w-44 border-b border-dotted border-[rgba(20,23,31,.55)]" />
              <p className="mt-1 text-[10.5px] font-semibold" dangerouslySetInnerHTML={{ __html: sanitizeInline(s.name) }} />
              {s.role && <p className="text-[9.5px] text-[rgba(20,23,31,.7)]" dangerouslySetInnerHTML={{ __html: sanitizeInline(s.role) }} />}
            </div>
          ))}
        </div>
      );
    case "witnesses":
      return (
        <div className="mt-5">
          <p className="text-[10.5px] font-bold">{b.title}</p>
          <div className="mt-1 flex justify-around">
            {b.slots.map((s, i) => (
              <div key={i} className="min-w-[170px] text-center">
                <div className="mx-auto h-8 w-40 border-b border-dotted border-[rgba(20,23,31,.55)]" />
                <p className="mt-1 text-[10.5px] font-semibold" dangerouslySetInnerHTML={{ __html: sanitizeInline(s.name) }} />
                {s.address && <p className="text-[9.5px] text-[rgba(20,23,31,.7)]" dangerouslySetInnerHTML={{ __html: sanitizeInline(s.address) }} />}
              </div>
            ))}
          </div>
        </div>
      );
    case "annexList":
      return (
        <div className="mt-4">
          <p className="text-[10.5px] font-bold">{b.title}</p>
          <ul className="mt-1 space-y-0.5 pl-4 text-[10.5px] text-[rgba(20,23,31,.8)]" style={{ listStyle: "disc" }}>
            {b.items.map((item, i) => (
              <li key={i} dangerouslySetInnerHTML={{ __html: sanitizeInline(item) }} />
            ))}
          </ul>
        </div>
      );
  }
}

export function DocPreview({ doc }: { doc: RenderedDocument }) {
  return (
    <div className="a4 relative mx-auto w-full max-w-[620px] rounded-md px-7 py-8 sm:px-10 sm:py-11" style={{ aspectRatio: "1 / 1.414", minHeight: 520 }}>
      {/* header */}
      {doc.header.style !== "none" && (
        <div className="flex items-start justify-between border-b border-[rgba(20,23,31,.3)] pb-3">
          <div>
            {doc.header.officeLines.map((l, i) => (
              <p key={i} className={cn("leading-tight text-[rgba(20,23,31,.9)]", i === 0 ? "ne-head text-[12.5px] font-extrabold" : "text-[10.5px]")}>{l}</p>
            ))}
          </div>
          <div className="text-right">
            {doc.header.showReferenceNo && doc.header.referenceNo && <p className="font-mono text-[9.5px]">{doc.header.referenceNo}</p>}
            {doc.header.showDate && <p className="font-mono text-[9.5px]">मिति: {doc.header.dateBsNumeric}</p>}
          </div>
        </div>
      )}

      {/* body blocks */}
      {doc.blocks.map((b, i) => (
        <BlockView key={i} b={b} />
      ))}

      {/* footer note + disclaimer */}
      {doc.footer.footerNote && <p className="mt-4 text-[9.5px] text-[rgba(20,23,31,.6)]">{doc.footer.footerNote}</p>}
      {doc.footer.disclaimer && (
        <p className="mt-3 rounded border border-dashed border-[rgba(178,34,52,.55)] px-2.5 py-1.5 text-[8.4px] leading-relaxed text-[rgba(122,34,34,.85)]">
          {doc.footer.disclaimer}
        </p>
      )}
    </div>
  );
}
