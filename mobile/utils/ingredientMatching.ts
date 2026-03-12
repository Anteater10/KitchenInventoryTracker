const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, " ").trim();

export const normalizeIngredientName = (value: string | null | undefined): string => {
  if (!value) return "";
  const normalized = normalizeWhitespace(value.toLowerCase().replace(/-/g, " "));
  return normalized;
};

export const isPantryStaple = (value: string | null | undefined): boolean => {
  void value;
  return false;
};

export const namesLikelyMatch = (a: string, b: string): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const aWords = new Set(a.split(" ").filter(Boolean));
  const bWords = new Set(b.split(" ").filter(Boolean));
  for (const word of aWords) {
    if (bWords.has(word)) return true;
  }
  return false;
};

export const ingredientSatisfiedByInventory = (
  ingredientName: string | null | undefined,
  inventoryNames: string[],
): boolean => {
  const normalizedIngredient = normalizeIngredientName(ingredientName);
  if (!normalizedIngredient) return true;
  return inventoryNames
    .map((name) => normalizeIngredientName(name))
    .some((inventoryName) => namesLikelyMatch(normalizedIngredient, inventoryName));
};
