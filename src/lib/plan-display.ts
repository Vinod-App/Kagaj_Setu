/* ══════════════════════════════════════════════════════════════
   plan-display — single source of truth for user-facing plan copy.

   Quota and validity are derived from the LIVE plan limits +
   duration_days returned by /subscriptions/plans, never from
   hardcoded strings, so an admin edit is reflected immediately on
   the public portal and in the billing console.
   ══════════════════════════════════════════════════════════════ */
import { toNepaliDigits } from "@/lib/engine/nepali";

export interface BiText {
  en: string;
  ne: string;
}

export interface PlanDisplayLike {
  id: string;
  durationDays?: number | null;
  duration_days?: number | null;
  limits?: Record<string, number> | null;
  quota?: Record<string, string> | null;
  unlimitedUsage?: boolean;
  unlimited_usage?: boolean;
  quota_json?: string | null;
}

function durationOf(plan: PlanDisplayLike): number | null {
  return plan.durationDays ?? plan.duration_days ?? null;
}

function quotaCountOf(plan: PlanDisplayLike): number | null {
  const l = plan.limits;
  if (!l) return null;
  if (plan.id === "free") return l.free_daily ?? null;
  if (plan.id === "daily") return l.total_daily || l.free_daily || null;
  if (plan.id === "monthly") return l.total_period || null;
  return null;
}

/** Combined document quota for the plan (count; -1 = unlimited; null = unknown). */
export function planQuotaCount(plan: PlanDisplayLike): number | null {
  if (plan.unlimitedUsage ?? plan.unlimited_usage) return -1;
  const n = quotaCountOf(plan);
  if (n === -1) return -1;
  return n;
}

export function planQuotaBi(plan: PlanDisplayLike): BiText {
  const unlimited = plan.unlimitedUsage ?? plan.unlimited_usage ?? false;
  const count = quotaCountOf(plan);
  if (unlimited || count === -1) {
    return { en: "Unlimited documents", ne: "असीमित कागजात" };
  }
  if (count !== null && count > 0) {
    if (plan.id === "free") {
      return {
        en: `${count} ${count === 1 ? "document" : "documents"} / day`,
        ne: `${toNepaliDigits(count)} कागजात / दिन`,
      };
    }
    if (plan.id === "daily") {
      return {
        en: `${count} documents / day`,
        ne: `${toNepaliDigits(count)} कागजात / दिन`,
      };
    }
    if (plan.id === "monthly") {
      return {
        en: `${count} documents / period`,
        ne: `${toNepaliDigits(count)} कागजात / अवधि`,
      };
    }
  }
  const q = plan.quota ?? {};
  const fallback = q.daily ?? q.monthly ?? q.yearly ?? q.weekly ?? "";
  return { en: fallback, ne: fallback };
}

export function planValidityBi(plan: PlanDisplayLike): BiText {
  const days = durationOf(plan);
  if (days == null) {
    return { en: "Free · daily quota", ne: "निःशुल्क · दैनिक कोटा" };
  }
  if (days === 1) {
    return { en: "1 day validity", ne: "१ दिन म्याद" };
  }
  return {
    en: `${days} days validity`,
    ne: `${toNepaliDigits(days)} दिन म्याद`,
  };
}

export function planSeatsBi(plan: PlanDisplayLike): BiText {
  const seats = plan.limits?.seats;
  if (seats == null) return { en: "—", ne: "—" };
  if (seats === -1) return { en: "Unlimited", ne: "असीमित" };
  return { en: String(seats), ne: toNepaliDigits(seats) };
}

export function planHasWatermark(plan: PlanDisplayLike): boolean {
  return (plan.limits?.watermark ?? 0) === 1;
}

export function planHasDocx(plan: PlanDisplayLike): boolean {
  return (plan.limits?.docx ?? 0) === 1;
}
