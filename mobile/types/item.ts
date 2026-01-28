
export type Item = {
  id: string;
  household_id: string;
  name: string;
  purchase_date: string; // ISO format
  expiration_date: string; // ISO format
  quantity: number;
};

export type ItemPayload = {
  id: string;
  household_id: string;
  display_name: string;
  purchase_date: string;
  expiration_date: string;
  quantity: number;
};

export type ActivePicker = "purchase" | "expiration" | null;

export const UNIT_OPTIONS = [
  "each",
  "oz",
  "lb",
  "g",
  "kg",
  "mL",
  "L",
  "tsp",
  "tbsp",
  "cup",
  "pint",
  "quart",
  "gallon",
  "package",
  "bag",
  "box",
  "can",
  "bottle",
] as const;

export type Unit = (typeof UNIT_OPTIONS)[number];

export type ExpirationStatus = 'EXPIRED' | 'IMMEDIATE' | 'SOON' | 'GOOD_TO_GO';