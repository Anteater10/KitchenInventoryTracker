// mobile/types/recipe.ts
export interface Recipe {
  id: string;
  title: string;
  image?: string;
  readyInMinutes?: number;
  timeMinutes?: number;
  score?: number;
  totalIngredients?: number;
  usedIngredients?: RecipeIngredient[];
  missedIngredients?: RecipeIngredient[];
  kit_match: {
    score: number;
    uses: string[];
    missing: string[];
    uses_expiring_soon: string[];
  };
}

export interface RecipeIngredient {
  name?: string;
  original?: string;
  amount?: number;
  unit?: string;
}
