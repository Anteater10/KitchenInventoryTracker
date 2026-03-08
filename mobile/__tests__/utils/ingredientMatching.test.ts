import {
  normalizeIngredientName,
  isPantryStaple,
  ingredientSatisfiedByInventory,
} from "../../utils/ingredientMatching";

describe("normalizeIngredientName", () => {
  it("returns empty string for null", () => {
    expect(normalizeIngredientName(null)).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(normalizeIngredientName(undefined)).toBe("");
  });

  it("returns empty string for empty string", () => {
    expect(normalizeIngredientName("")).toBe("");
  });

  it("lowercases and trims", () => {
    expect(normalizeIngredientName("  Chicken  ")).toBe("chicken");
  });

  it("replaces hyphens with spaces", () => {
    expect(normalizeIngredientName("green-bean")).toBe("green bean");
  });

  it("collapses multiple whitespace to single space", () => {
    expect(normalizeIngredientName("red   bell   pepper")).toBe("red bell pepper");
  });
});

describe("isPantryStaple", () => {
  it("returns false (stub implementation)", () => {
    expect(isPantryStaple("salt")).toBe(false);
  });

  it("returns false for null", () => {
    expect(isPantryStaple(null)).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(isPantryStaple(undefined)).toBe(false);
  });
});

describe("ingredientSatisfiedByInventory", () => {
  it("returns true for null ingredient (vacuously satisfied)", () => {
    expect(ingredientSatisfiedByInventory(null, ["milk"])).toBe(true);
  });

  it("returns true for undefined ingredient", () => {
    expect(ingredientSatisfiedByInventory(undefined, ["milk"])).toBe(true);
  });

  it("returns true for empty string ingredient", () => {
    expect(ingredientSatisfiedByInventory("", ["milk"])).toBe(true);
  });

  it("returns true when exact match exists in inventory", () => {
    expect(ingredientSatisfiedByInventory("milk", ["milk", "eggs"])).toBe(true);
  });

  it("returns true when ingredient is substring of inventory name", () => {
    expect(ingredientSatisfiedByInventory("chicken", ["chicken breast", "rice"])).toBe(true);
  });

  it("returns true when inventory name is substring of ingredient", () => {
    expect(ingredientSatisfiedByInventory("whole milk", ["milk", "eggs"])).toBe(true);
  });

  it("returns true when a single overlapping word exists", () => {
    expect(ingredientSatisfiedByInventory("red pepper", ["green pepper"])).toBe(true);
  });

  it("returns false when no match in inventory", () => {
    expect(ingredientSatisfiedByInventory("butter", ["milk", "eggs"])).toBe(false);
  });

  it("returns false when inventory is empty array", () => {
    expect(ingredientSatisfiedByInventory("milk", [])).toBe(false);
  });

  it("handles case insensitive matching", () => {
    expect(ingredientSatisfiedByInventory("MILK", ["Milk"])).toBe(true);
  });

  it("handles hyphenated ingredient names", () => {
    expect(ingredientSatisfiedByInventory("half-and-half", ["half and half"])).toBe(true);
  });
});
