"use client";

/* ══════════════════════════════════════════════════════════════
   ApiStatusChip — live backend health indicator rendered in the
   footer. Uses the approved design tokens only (success / warn /
   muted vars) so it blends with the preserved visual system.
   States: connecting (loading) · online (D1 + storage ok) ·
   offline (bundled fallback data in use).
   ══════════════════════════════════════════════════════════════ */
import { useHealth } from "@/lib/api/hooks";

export function ApiStatusChip() {
  const { data, isPending, isError } = useHealth();

  const state = isPending
    ? { color: "var(--ks-muted)", label: "API connecting…" }
    : isError || data?.status !== "ok"
      ? { color: "var(--warn)", label: "API offline · bundled data" }
      : {
          color: "var(--success)",
          label: `API online · ${data.checks.database.tableCount} tables · D1 ${data.checks.database.status}`,
        };

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-[10.5px] font-semibold tracking-wide text-[var(--ks-muted)]"
      title={`eKagajSetu API v${data?.version ?? "1"} · ${data?.environment ?? "…"} · ${data?.timestamp ?? ""}`}
      role="status"
      aria-live="polite"
    >
      <span
        className="anim-pulse-ring inline-block h-1.5 w-1.5 rounded-full"
        style={{ background: state.color }}
      />
      {state.label}
    </span>
  );
}
