// mobile/utils/inventoryView.ts
import { Item } from "@/types/item";
export type SortKey = "expiration" | "alphabet" | "addDate";

/**
 * Sort items by expiration_date ascending (soonest expiring first).
 * Handles ISO strings.
 */

function parseTime(s: string): number {
  const t = Date.parse(s);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

export function sortItems(items: Item[], sortKey: SortKey): Item[] {
  const copy = [...items];

  if (sortKey === "alphabet") {
    return copy.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );
  }

  if (sortKey === "addDate") {
    // flip a and b to sort by oldest first
    return copy.sort((a, b) => parseTime(b.purchase_date) - parseTime(a.purchase_date));
  }

  // default: expiration
  return copy.sort((a, b) => parseTime(a.expiration_date) - parseTime(b.expiration_date));
}
