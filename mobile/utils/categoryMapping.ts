import { Platform } from 'react-native';

export const UNCATEGORIZED_LABEL = "Uncategorized";
export const CATEGORIES = ["Produce", "Protein", "Dairy", "Pantry", "Other"] as const;
export const DEFAULT_CATEGORIES = CATEGORIES;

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
    case "snacks":
      return "archive-outline";
    case "other":
      return "help-circle-outline";
    default:
      return Platform.OS === "ios" ? "pricetag-outline" : "pricetag-outline";
  }
};
