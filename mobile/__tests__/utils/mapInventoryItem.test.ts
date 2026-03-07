jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

import { mapInventoryItem } from "../../utils/mapInventoryItem";

describe("mapInventoryItem", () => {
  const baseRow = {
    id: "item-1",
    household_id: "hh-1",
    display_name: "Organic Milk",
    canonical_name: "organic milk",
    category_id: "cat-1",
    category: "Dairy",
    purchase_date: "2026-03-01",
    expiration_date: "2026-03-15",
    quantity: 2,
    unit: "l",
    status: "active",
    created_by: "user-1",
  };

  it("maps display_name to name", () => {
    const item = mapInventoryItem(baseRow);
    expect(item.name).toBe("Organic Milk");
  });

  it("preserves all standard fields", () => {
    const item = mapInventoryItem(baseRow);
    expect(item.id).toBe("item-1");
    expect(item.household_id).toBe("hh-1");
    expect(item.category_id).toBe("cat-1");
    expect(item.category).toBe("Dairy");
    expect(item.purchase_date).toBe("2026-03-01");
    expect(item.expiration_date).toBe("2026-03-15");
    expect(item.quantity).toBe(2);
    expect(item.unit).toBe("l");
  });

  it("falls back category to UNCATEGORIZED_LABEL when null", () => {
    const item = mapInventoryItem({ ...baseRow, category: null });
    expect(item.category).toBe("Other");
  });

  it("falls back category to UNCATEGORIZED_LABEL when empty string", () => {
    const item = mapInventoryItem({ ...baseRow, category: "" });
    expect(item.category).toBe("Other");
  });

  it("falls back category to UNCATEGORIZED_LABEL when whitespace-only", () => {
    const item = mapInventoryItem({ ...baseRow, category: "   " });
    expect(item.category).toBe("Other");
  });

  it("sets category_id to null when undefined", () => {
    const { category_id: _, ...rowWithout } = baseRow;
    const item = mapInventoryItem(rowWithout);
    expect(item.category_id).toBeNull();
  });
});
