import { Platform } from 'react-native';

/** Single catch-all for items with no category. Replaces legacy "Uncategorized". */
export const UNCATEGORIZED_LABEL = "Other";
export const CATEGORIES = ["Produce", "Protein", "Dairy", "Pantry", "Snack", "Beverage", "Other"] as const;
export const DEFAULT_CATEGORIES = CATEGORIES;
export type AppCategory = (typeof CATEGORIES)[number];

/**
 * Open Food Facts often returns long comma-separated category chains (e.g. in French or English).
 * Use the last segment as the most specific, readable label (e.g. "Eaux de coco" instead of
 * "Aliments et boissons à base de végétaux, Boissons, ..., Eaux de coco").
 */
export function getMostSpecificCategory(apiCategory: string | null | undefined): string | null {
  if (!apiCategory || typeof apiCategory !== "string") return null;
  const trimmed = apiCategory.trim();
  if (!trimmed) return null;
  const segments = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1]! : trimmed;
}

/**
 * Map Open Food Facts (or similar) category string to one of our app categories.
 * OFF returns comma-separated strings like "Dairy, Cheese" or "Meats, Fish".
 */
export function mapExternalCategoryToApp(externalCategory: string | null | undefined): AppCategory | null {
  if (!externalCategory || typeof externalCategory !== "string") return null;
  const lower = externalCategory.toLowerCase();
  if (/\b(dairy|cheese|milk|yogurt|butter|cream)\b/.test(lower)) return "Dairy";
  if (/\b(meat|fish|seafood|poultry|egg|protein)\b/.test(lower)) return "Protein";
  if (/\b(fruit|vegetable|produce|greens)\b/.test(lower)) return "Produce";
  if (/\b(snack|chickpea|roasted|chips|crackers|popcorn|pretzel)\b/.test(lower)) return "Snack";
  if (/\b(beverage|drink|juice|soda|water|coffee|tea)\b/.test(lower)) return "Beverage";
  if (/\b(pantry|grain|cereal|bread|pasta|rice|baking)\b/.test(lower)) return "Pantry";
  return null;
}

export const getCategoryIcon = (category: string): string => {
  const normalized = category.trim().toLowerCase();

  switch (normalized) {
    case "produce":
      return "leaf-outline";
    case "protein":
    case "meat":
      return "restaurant-outline";
    case "dairy":
      return "color-fill-outline";
    case "pantry":
      return "archive-outline";
    case "snack":
    case "snacks":
      return "fast-food-outline";
    case "beverage":
    case "beverages":
      return "water-outline";
    case "other":
      return "help-circle-outline";
    default:
      return Platform.OS === "ios" ? "pricetag-outline" : "pricetag-outline";
  }
};
