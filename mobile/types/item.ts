// mobile/types/item.ts
export type Item = {
  id: string;
  household_id: string;
  name: string;
  category_id: string | null;
  category: string;
  purchase_date: string; // ISO format
  expiration_date: string | null; // allow unknown
  quantity: number;
  unit?: string;
  added_by_display_name?: string | null;
  added_by_avatar_url?: string | null;
};

export type ItemPayload = {
  id: string;
  household_id: string;
  display_name: string;
  category_id?: string | null;
  category?: string;
  purchase_date: string | null;
  expiration_date: string | null;
  quantity: number;
  unit?: string;
};

export type ActivePicker = "purchase" | "expiration" | null;

export const UNIT_OPTIONS = [
  "ea",
  "g",
  "kg",
  "oz",
  "lb",
  "ml",
  "l",
  "fl_oz",
  "cup",
  "tbsp",
  "tsp",
] as const;

export type Unit = (typeof UNIT_OPTIONS)[number];

export type ExpirationStatus = "EXPIRED" | "IMMEDIATE" | "SOON" | "GOOD_TO_GO";
