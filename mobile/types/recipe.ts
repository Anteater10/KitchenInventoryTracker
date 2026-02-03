// mobile/types/recipe.ts
export type Recipe = {
  id: string;
  title: string;
  items: string[];        // list of used ingredients (ids)
  totalIngredients: number;
  timeMinutes: number;
};