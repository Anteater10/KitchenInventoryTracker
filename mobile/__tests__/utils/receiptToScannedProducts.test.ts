import { receiptDataToScannedProducts } from "@/utils/receiptToScannedProducts";

describe("receiptDataToScannedProducts", () => {
  it("returns empty array for null/undefined", () => {
    expect(receiptDataToScannedProducts(null)).toEqual([]);
    expect(receiptDataToScannedProducts(undefined)).toEqual([]);
  });

  it("returns empty array for non-object", () => {
    expect(receiptDataToScannedProducts("string")).toEqual([]);
    expect(receiptDataToScannedProducts(42)).toEqual([]);
  });

  it("returns empty array when items is empty", () => {
    expect(receiptDataToScannedProducts({ items: [] })).toEqual([]);
  });

  it("converts items array to ScannedProduct[]", () => {
    const data = {
      items: [
        { name: "Milk", quantity: 1, unit: "gal" },
        { name: "Bread", quantity: 2, unit: "ea" },
      ],
      purchase_date: "2026-01-10",
    };
    const result = receiptDataToScannedProducts(data);
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe("Milk");
    expect(result[0].quantity).toBe(1);
    expect(result[0].purchase_date).toBe("2026-01-10");
    expect(result[0].expiration_date).toBeNull();
    expect(result[0].raw.unit).toBe("gal");
    expect(result[0].scanId).toMatch(/^receipt-0-/);
    expect(result[1].name).toBe("Bread");
    expect(result[1].quantity).toBe(2);
  });

  it("falls back to lines array if items missing", () => {
    const data = {
      lines: [{ name: "Eggs", quantity: 12, unit: "ea" }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Eggs");
  });

  it("uses parsed_name when name is missing", () => {
    const data = {
      items: [{ parsed_name: "Yogurt", quantity: 1 }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].name).toBe("Yogurt");
  });

  it("uses raw_text when name and parsed_name missing", () => {
    const data = {
      items: [{ raw_text: "ORGANIC MILK 1GL", quantity: 1 }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].name).toBe("ORGANIC MILK 1GL");
  });

  it("defaults quantity to 1 when not a number", () => {
    const data = {
      items: [{ name: "Apple" }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].quantity).toBe(1);
  });

  it("uses parsed_quantity when quantity missing", () => {
    const data = {
      items: [{ name: "Banana", parsed_quantity: 3 }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].quantity).toBe(3);
  });

  it("uses parsed_unit as fallback for unit", () => {
    const data = {
      items: [{ name: "Flour", quantity: 1, parsed_unit: "lb" }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].raw.unit).toBe("lb");
  });

  it("defaults unit to ea", () => {
    const data = {
      items: [{ name: "Salt", quantity: 1 }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].raw.unit).toBe("ea");
  });

  it("uses purchase_date from individual line if present", () => {
    const data = {
      items: [{ name: "Milk", quantity: 1, purchase_date: "2026-02-01" }],
      purchase_date: "2026-01-10",
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].purchase_date).toBe("2026-02-01");
  });

  it("uses expiration_date from line if present", () => {
    const data = {
      items: [{ name: "Milk", quantity: 1, expiration_date: "2026-03-01" }],
    };
    const result = receiptDataToScannedProducts(data);
    expect(result[0].expiration_date).toBe("2026-03-01");
  });

  it("defaults purchase_date to local ISO date when not provided", () => {
    const data = {
      items: [{ name: "Juice", quantity: 1 }],
    };
    const result = receiptDataToScannedProducts(data);
    // Should be today's date in YYYY-MM-DD format
    expect(result[0].purchase_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns empty when no items or lines key exists", () => {
    expect(receiptDataToScannedProducts({ other: "data" })).toEqual([]);
  });
});
