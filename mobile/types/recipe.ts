// mobile/types/recipe.ts
export type Recipe = {
  id: string;
  title: string;
  uses: string[]; 
  missing: string[];      
  totalIngredients: number;
  timeMinutes: number;
  score?: number;
  usesExpiringSoon?: string[]; 
  expiringCount?: number; 
};