// mobile/types/item.ts
export type Item = {
  id: string;
  household_id: string;
  name: string;
  category: string;
  purchase_date: string; // ISO format
  expiration_date: string | null; // allow unknown
  quantity: number;
  unit?: string;
};

export type ItemPayload = {
  id: string;
  household_id: string;
  display_name: string;
  category: string;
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
  "tbps",
  "tsp",
] as const;

export type Unit = (typeof UNIT_OPTIONS)[number];

export type ExpirationStatus = "EXPIRED" | "IMMEDIATE" | "SOON" | "GOOD_TO_GO";

export type ScannedItem = {
  temp_id: string;
  name: string;
  brand?: string;
  category: string;
  quantity: number;
  unit: Unit;
  expiration_date: string | null;
  source: 'ocr' | 'barcode';
};
