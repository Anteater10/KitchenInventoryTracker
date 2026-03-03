const CATEGORIES = {
  Produce: [
    "apple",
    "banana",
    "spinach",
    "kale",
    "onion",
    "garlic",
    "potato",
    "tomato",
    "berry",
    "lettuce",
    "cucumber",
    "pepper",
    "carrot",
    "broccoli",
    "strawberry",
    "grapes",
    "orange",
    "lemon",
    "lime",
    "avocado",
    "mushroom",
    "cabbage",
    "corn",
    "zucchini",
  ],
  Protein: [
    "chicken",
    "beef",
    "pork",
    "tofu",
    "egg",
    "fish",
    "salmon",
    "shrimp",
    "turkey",
    "steak",
    "bacon",
    "sausage",
    "ham",
    "lamb",
  ],
  Dairy: [
    "milk",
    "cheese",
    "yogurt",
    "butter",
    "cream",
    "sour cream",
    "cream cheese",
    "half and half",
    "ice cream",
  ],
  Pantry: [
    "rice",
    "pasta",
    "flour",
    "sugar",
    "oil",
    "bean",
    "beans",
    "lentil",
    "lentils",
    "oat",
    "oats",
    "oatmeal",
    "cereal",
    "spice",
    "salt",
    "sauce",
    "broth",
    "stock",
    "chicken broth",
    "vegetable broth",
    "beef broth",
  ],
} as const;

type CategoryKey = keyof typeof CATEGORIES;

type KeywordEntry = {
  category: CategoryKey;
  keyword: string;
};

const KEYWORD_INDEX: KeywordEntry[] = Object.entries(CATEGORIES)
  .flatMap(([category, keywords]) =>
    (keywords as readonly string[]).map((keyword) => ({
      category: category as CategoryKey,
      keyword,
    })),
  )
  // Prefer more specific (longer) phrases like "chicken broth" over "chicken" or "broth"
  .sort((a, b) => b.keyword.length - a.keyword.length);

export const getGuessedCategory = (input: string): string => {
  const name = input.toLowerCase().trim();
  if (!name) return "Other";

  const tokens = name.split(/[^a-z0-9]+/).filter(Boolean);

  for (const { category, keyword } of KEYWORD_INDEX) {
    const isPhrase = keyword.includes(" ");
    if (isPhrase) {
      // For multi-word phrases, a substring match is usually what we want.
      if (name.includes(keyword)) {
        return category;
      }
    } else {
      // For single words, require a whole-word match to avoid false positives
      if (tokens.includes(keyword)) {
        return category;
      }
    }
  }

  return "Other";
};
