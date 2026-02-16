// mobile/types/recipe.ts
export interface Recipe {
  id: number;
  title: string;
  image: string;
  kit_match: {
    score: number;
    uses: string[];
    missing: string[];
    uses_expiring_soon: string[];
  };
}