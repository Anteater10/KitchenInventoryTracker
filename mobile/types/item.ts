
export type Item = {
  id: string;
  household_id: string;
  name: string;
  purchase_date: string; // ISO format
  expiration_date: string; // ISO format
  quantity: number;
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