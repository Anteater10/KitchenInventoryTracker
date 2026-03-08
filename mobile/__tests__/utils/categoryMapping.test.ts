jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));

import {
  UNCATEGORIZED_LABEL,
  CATEGORIES,
  DEFAULT_CATEGORIES,
  getMostSpecificCategory,
  mapExternalCategoryToApp,
  getCategoryIcon,
} from "../../utils/categoryMapping";

describe("CATEGORIES and constants", () => {
  it('UNCATEGORIZED_LABEL is "Other"', () => {
    expect(UNCATEGORIZED_LABEL).toBe("Other");
  });

  it("CATEGORIES has 7 entries", () => {
    expect(CATEGORIES).toHaveLength(7);
  });

  it("DEFAULT_CATEGORIES equals CATEGORIES", () => {
    expect(DEFAULT_CATEGORIES).toEqual(CATEGORIES);
  });

  it("CATEGORIES contains expected values", () => {
    expect(CATEGORIES).toContain("Produce");
    expect(CATEGORIES).toContain("Protein");
    expect(CATEGORIES).toContain("Dairy");
    expect(CATEGORIES).toContain("Pantry");
    expect(CATEGORIES).toContain("Snack");
    expect(CATEGORIES).toContain("Beverage");
    expect(CATEGORIES).toContain("Other");
  });
});

describe("getMostSpecificCategory", () => {
  it("returns null for null", () => {
    expect(getMostSpecificCategory(null)).toBeNull();
  });

  it("returns null for undefined", () => {
    expect(getMostSpecificCategory(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(getMostSpecificCategory("")).toBeNull();
  });

  it("returns null for whitespace-only string", () => {
    expect(getMostSpecificCategory("   ")).toBeNull();
  });

  it("returns last segment of comma-separated string", () => {
    expect(getMostSpecificCategory("Dairy, Cheese, Cheddar")).toBe("Cheddar");
  });

  it("returns the only segment when no commas", () => {
    expect(getMostSpecificCategory("Produce")).toBe("Produce");
  });

  it("trims whitespace from segments", () => {
    expect(getMostSpecificCategory("  Dairy , Cheese  ")).toBe("Cheese");
  });
});

describe("mapExternalCategoryToApp", () => {
  it("returns null for null", () => {
    expect(mapExternalCategoryToApp(null)).toBeNull();
  });

  it("returns null for undefined", () => {
    expect(mapExternalCategoryToApp(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(mapExternalCategoryToApp("")).toBeNull();
  });

  it('returns "Dairy" for "Dairy, Cheese"', () => {
    expect(mapExternalCategoryToApp("Dairy, Cheese")).toBe("Dairy");
  });

  it('returns "Protein" for "Meats, Fish"', () => {
    expect(mapExternalCategoryToApp("Meats, Fish")).toBe("Protein");
  });

  it('returns "Produce" for "Fresh Fruit"', () => {
    expect(mapExternalCategoryToApp("Fresh Fruit")).toBe("Produce");
  });

  it('returns "Snack" for "salty snack"', () => {
    expect(mapExternalCategoryToApp("salty snack")).toBe("Snack");
  });

  it('returns "Beverage" for "Hot drinks, Coffee"', () => {
    expect(mapExternalCategoryToApp("Hot drinks, Coffee")).toBe("Beverage");
  });

  it('returns "Pantry" for "Grains, Pasta"', () => {
    expect(mapExternalCategoryToApp("Grains, Pasta")).toBe("Pantry");
  });

  it("returns null for unrecognized category", () => {
    expect(mapExternalCategoryToApp("Miscellaneous Items")).toBeNull();
  });
});

describe("getCategoryIcon", () => {
  it('returns "leaf-outline" for "produce"', () => {
    expect(getCategoryIcon("produce")).toBe("leaf-outline");
  });

  it('returns "restaurant-outline" for "protein"', () => {
    expect(getCategoryIcon("protein")).toBe("restaurant-outline");
  });

  it('returns "restaurant-outline" for "meat" (alias)', () => {
    expect(getCategoryIcon("meat")).toBe("restaurant-outline");
  });

  it('returns "color-fill-outline" for "dairy"', () => {
    expect(getCategoryIcon("dairy")).toBe("color-fill-outline");
  });

  it('returns "archive-outline" for "pantry"', () => {
    expect(getCategoryIcon("pantry")).toBe("archive-outline");
  });

  it('returns "fast-food-outline" for "snack"', () => {
    expect(getCategoryIcon("snack")).toBe("fast-food-outline");
  });

  it('returns "fast-food-outline" for "snacks" (alias)', () => {
    expect(getCategoryIcon("snacks")).toBe("fast-food-outline");
  });

  it('returns "water-outline" for "beverage"', () => {
    expect(getCategoryIcon("beverage")).toBe("water-outline");
  });

  it('returns "water-outline" for "beverages" (alias)', () => {
    expect(getCategoryIcon("beverages")).toBe("water-outline");
  });

  it('returns "help-circle-outline" for "other"', () => {
    expect(getCategoryIcon("other")).toBe("help-circle-outline");
  });

  it('returns "pricetag-outline" for unknown category', () => {
    expect(getCategoryIcon("frozen")).toBe("pricetag-outline");
  });

  it("handles leading/trailing whitespace", () => {
    expect(getCategoryIcon("  produce  ")).toBe("leaf-outline");
  });
});
