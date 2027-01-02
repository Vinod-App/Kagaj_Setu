import type { Bi } from "./data";

/* Shared public/visitor service-card ordering.
 *
 * Priority:
 *   1. Free cards (including free "New" cards)
 *   2. New cards that are not free (tag "New" / "नयाँ")
 *   3. Remaining paid cards
 *
 * Relative order inside each group is preserved from the API/catalogue. */
export interface OrderableService {
  free: boolean;
  tag?: Bi | null;
}

export function isNewServiceCard(s: OrderableService): boolean {
  const en = s.tag?.en?.trim().toLowerCase();
  const ne = s.tag?.ne?.trim();
  return en === "new" || ne === "नयाँ";
}

export function serviceCardPriority(s: OrderableService): 0 | 1 | 2 {
  if (s.free) return 0;
  if (isNewServiceCard(s)) return 1;
  return 2;
}

export function sortServiceCards<T extends OrderableService>(services: readonly T[]): T[] {
  return services
    .map((service, index) => ({
      service,
      index,
      priority: serviceCardPriority(service),
    }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((row) => row.service);
}
