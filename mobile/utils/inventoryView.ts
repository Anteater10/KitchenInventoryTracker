// mobile/utils/inventoryView.ts
import { Item } from "@/types/item";

/**
 * Sort items by expiration_date ascending (soonest expiring first).
 * Handles ISO strings.
 */
export function sortByExpiration(items: Item[]): Item[] {
  return [...items].sort((a, b) => {
    const aTime = Date.parse(a.expiration_date);
    const bTime = Date.parse(b.expiration_date);

    // Push invalid dates to the bottom
    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return 0;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;

    return aTime - bTime;
  });
}

