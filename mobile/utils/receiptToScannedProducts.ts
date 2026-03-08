/**
 * Convert receipt scan API response to ScannedProduct[] for the same list flow as barcode.
 * Handles common shapes: { items: [...] }, { lines: [...] }, or array at top level.
 */
import type { ScannedProduct } from "@/components/ui/Camera/ScannedItemsList";

type ReceiptLine = {
  name?: string;
  parsed_name?: string;
  raw_text?: string;
  quantity?: number;
  parsed_quantity?: number;
  unit?: string;
  parsed_unit?: string;
  purchase_date?: string;
  expiration_date?: string;
  [key: string]: unknown;
};

type ReceiptResponse = {
  items?: ReceiptLine[];
  lines?: ReceiptLine[];
  purchase_date?: string;
  [key: string]: unknown;
};

function getLocalISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function receiptDataToScannedProducts(data: unknown): ScannedProduct[] {
  if (!data || typeof data !== "object") return [];
  const obj = data as ReceiptResponse;
  const rawLines = obj.items ?? obj.lines ?? (Array.isArray(obj) ? obj : []);
  if (!Array.isArray(rawLines) || rawLines.length === 0) return [];

  const purchaseDate = obj.purchase_date ?? getLocalISODate();
  const ts = Date.now();

  return rawLines.map((line: ReceiptLine, i: number) => {
    const name =
      line.name ??
      line.parsed_name ??
      (typeof line.raw_text === "string" ? line.raw_text : null) ??
      "Unknown item";
    return {
      scanId: `receipt-${i}-${ts}`,
      name: String(name).trim() || "Unknown item",
      quantity: typeof line.quantity === "number" ? line.quantity : (line.parsed_quantity ?? 1),
      purchase_date: line.purchase_date ?? purchaseDate ?? null,
      expiration_date: line.expiration_date ?? null,
      raw: { ...line, unit: line.unit ?? line.parsed_unit ?? "ea" },
    };
  }).filter((p) => p.name !== "Unknown item" || p.quantity > 0);
}
