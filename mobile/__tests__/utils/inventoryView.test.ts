import { sortItems } from "../../utils/inventoryView";
import type { Item } from "@/types/item";

function item(
  overrides: Partial<Item> & { id: string; name: string }
): Item {
  return {
    id: overrides.id,
    household_id: overrides.household_id ?? "hh1",
    name: overrides.name,
    category_id: overrides.category_id ?? null,
    category: overrides.category ?? "other",
    purchase_date: overrides.purchase_date ?? "2025-01-01",
    expiration_date: overrides.expiration_date ?? null,
    quantity: overrides.quantity ?? 1,
  };
}

describe("inventoryView utils", () => {
  describe("sortItems", () => {
    it("sorts by expiration (soonest first), nulls last", () => {
      const items: Item[] = [
        item({ id: "1", name: "C", expiration_date: "2025-03-01" }),
        item({ id: "2", name: "A", expiration_date: "2025-02-01" }),
        item({ id: "3", name: "B", expiration_date: null }),
        item({ id: "4", name: "D", expiration_date: "2025-02-15" }),
      ];
      const result = sortItems(items, "expiration");
      expect(result.map((i) => i.id)).toEqual(["2", "4", "1", "3"]);
    });
    it("sorts by alphabet (case-insensitive)", () => {
      const items: Item[] = [
        item({ id: "1", name: "Banana" }),
        item({ id: "2", name: "apple" }),
        item({ id: "3", name: "Carrot" }),
      ];
      const result = sortItems(items, "alphabet");
      expect(result.map((i) => i.name)).toEqual(["apple", "Banana", "Carrot"]);
    });
    it("sorts by addDate (newest first)", () => {
      const items: Item[] = [
        item({ id: "1", name: "A", purchase_date: "2025-01-01" }),
        item({ id: "2", name: "B", purchase_date: "2025-01-15" }),
        item({ id: "3", name: "C", purchase_date: "2025-01-10" }),
      ];
      const result = sortItems(items, "addDate");
      expect(result.map((i) => i.id)).toEqual(["2", "3", "1"]);
    });
    it("does not mutate the original array", () => {
      const items: Item[] = [
        item({ id: "1", name: "B" }),
        item({ id: "2", name: "A" }),
      ];
      const copy = [...items];
      sortItems(items, "alphabet");
      expect(items).toEqual(copy);
    });
    it("handles empty array", () => {
      expect(sortItems([], "expiration")).toEqual([]);
      expect(sortItems([], "alphabet")).toEqual([]);
      expect(sortItems([], "addDate")).toEqual([]);
    });
    it("handles single item", () => {
      const items = [item({ id: "1", name: "Only" })];
      expect(sortItems(items, "alphabet")).toEqual(items);
    });
    it("puts invalid date strings at end for expiration sort", () => {
      const items: Item[] = [
        item({ id: "1", name: "X", expiration_date: "invalid" }),
        item({ id: "2", name: "Y", expiration_date: "2025-02-01" }),
      ];
      const result = sortItems(items, "expiration");
      expect(result[0].id).toBe("2");
      expect(result[1].id).toBe("1");
    });
    it("keeps relative order for items with same expiration (stable sort)", () => {
      const items: Item[] = [
        item({ id: "a", name: "First", expiration_date: "2025-03-01" }),
        item({ id: "b", name: "Second", expiration_date: "2025-03-01" }),
      ];
      const result = sortItems(items, "expiration");
      expect(result.map((i) => i.id)).toEqual(["a", "b"]);
    });
    it("keeps relative order for items with same purchase_date", () => {
      const items: Item[] = [
        item({ id: "x", name: "A", purchase_date: "2025-01-10" }),
        item({ id: "y", name: "B", purchase_date: "2025-01-10" }),
      ];
      const result = sortItems(items, "addDate");
      expect(result.map((i) => i.id)).toEqual(["x", "y"]);
    });
  });
});
