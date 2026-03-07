import type { Item } from "@/types/item";
import { UNCATEGORIZED_LABEL } from "@/utils/categoryMapping";

/**
 * Map a raw inventory_items DB row (from API response or Realtime payload)
 * into the frontend Item type.
 *
 * Key transformation: DB `display_name` → frontend `name`.
 */
export function mapInventoryItem(row: Record<string, any>): Item {
  const fallbackCategory =
    typeof row.category === "string" && row.category.trim().length > 0
      ? row.category.trim()
      : UNCATEGORIZED_LABEL;

  return {
    ...row,
    name: row.display_name,
    category_id: row.category_id ?? null,
    category: fallbackCategory,
  } as Item;
}
