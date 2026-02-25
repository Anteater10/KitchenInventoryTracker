import { Platform } from 'react-native';

export const CATEGORIES = ["Produce", "Protein", "Dairy", "Pantry", "Other"] as const;

export const getCategoryIcon = (category: string): string => {
  const isApple = Platform.OS === 'ios';

  switch (category) {
    case "Produce":
      return "leaf-outline";
    case "Protein":
      return "restaurant-outline";
    case "Dairy":
      return "color-fill-outline";
    case "Pantry":
      return "archive-outline";
    default:
      return "help-circle-outline";
  }
};
