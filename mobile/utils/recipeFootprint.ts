// mobile/utils/recipeFootprint.ts
import footprintData from "@/data/ingredientFootprints.json";

export type FootprintKey = "co2_kg" | "land_m2" | "water_l";
export type SortMode = "default" | "carbon" | "land" | "water";

type IngredientEntry = {
  co2_kg: number;
  land_m2: number;
  water_l: number;
};

const ingredients = footprintData.ingredients as Record<string, IngredientEntry>;
const aliases = footprintData.aliases as Record<string, string>;

/**
 * Normalizes an ingredient name and resolves it via alias map.
 * e.g. "Ground Beef" -> "beef"
 */
function resolveIngredient(name: string): string | null {
  const normalized = name.toLowerCase().trim();
  if (ingredients[normalized]) return normalized;
  if (aliases[normalized]) return aliases[normalized];

  // Partial match: check if any alias key is contained in the name
  for (const [alias, canonical] of Object.entries(aliases)) {
    if (normalized.includes(alias) || alias.includes(normalized)) {
      return canonical;
    }
  }

  // Partial match against ingredient keys directly
  for (const key of Object.keys(ingredients)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return key;
    }
  }

  return null;
}

/**
 * Returns a footprint entry for a single ingredient name.
 * Returns null if the ingredient is not found.
 */
export function getIngredientFootprint(name: string): IngredientEntry | null {
  const resolved = resolveIngredient(name);
  if (!resolved) return null;
  return ingredients[resolved] ?? null;
}

/**
 * Scores a recipe based on its expiring ingredients.
 * Unrecognized ingredients are skipped.
 */
export function scoreRecipe(recipe: { 
    kit_expiring?: { uses_expiring?: string[] };
    kit_match?: { uses_expiring_soon?: string[]; uses?: string[] };
  }): {
    co2_kg: number;
    land_m2: number;
    water_l: number;
    matchedCount: number;
  } {
    // Support both RecipeSuggestion (kit_expiring.uses_expiring)
    // and Recipe (kit_match.uses_expiring_soon or kit_match.uses)
    const ingredientNames =
      recipe.kit_expiring?.uses_expiring ??
      recipe.kit_match?.uses_expiring_soon ??
      recipe.kit_match?.uses ??
      [];
  
    let co2_kg = 0;
    let land_m2 = 0;
    let water_l = 0;
    let matchedCount = 0;
  
    for (const name of ingredientNames) {
      const footprint = getIngredientFootprint(name);
      if (footprint) {
        co2_kg += footprint.co2_kg;
        land_m2 += footprint.land_m2;
        water_l += footprint.water_l;
        matchedCount++;
      }
    }
  
    return { co2_kg, land_m2, water_l, matchedCount };
  }

/**
 * Sorts recipes by the given footprint metric (ascending = lower impact first).
 * Recipes with no matched ingredients are pushed to the end in original order.
 */
export function sortRecipesByFootprint<T extends { kit_expiring?: { uses_expiring?: string[] } }>(
  recipes: T[],
  mode: SortMode,
): T[] {
  if (mode === "default") return recipes;

  const keyMap: Record<Exclude<SortMode, "default">, FootprintKey> = {
    carbon: "co2_kg",
    land: "land_m2",
    water: "water_l",
  };

  const key = keyMap[mode];

  const scored = recipes.map((r) => ({
    recipe: r,
    score: scoreRecipe(r)[key],
    matched: scoreRecipe(r).matchedCount > 0,
  }));

  const withData = scored.filter((s) => s.matched).sort((a, b) => a.score - b.score);
  const withoutData = scored.filter((s) => !s.matched);

  return [...withData, ...withoutData].map((s) => s.recipe);
}