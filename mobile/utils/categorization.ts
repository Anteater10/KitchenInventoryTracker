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
    "berries",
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
    "coconut",
    "mango",
    "melon",
    "watermelon",
    "peach",
    "pear",
    "plum",
    "celery",
    "asparagus",
    "squash",
    "pea",
    "peas",
    "green bean",
    "brussels",
    "arugula",
    "herb",
    "basil",
    "cilantro",
    "parsley",
  ],
  Protein: [
    "chicken",
    "beef",
    "pork",
    "tofu",
    "egg",
    "eggs",
    "fish",
    "salmon",
    "shrimp",
    "turkey",
    "steak",
    "bacon",
    "sausage",
    "ham",
    "lamb",
    "tuna",
    "tilapia",
    "cod",
    "crab",
    "lobster",
    "ground beef",
    "ground turkey",
    "chicken breast",
    "deli",
  ],
  Dairy: [
    "almond milk",
    "oat milk",
    "soy milk",
    "milk",
    "cheese",
    "yogurt",
    "butter",
    "cream",
    "sour cream",
    "cream cheese",
    "half and half",
    "ice cream",
    "cottage cheese",
    "mozzarella",
    "parmesan",
    "cheddar",
    "ricotta",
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
    "soup",
    "canned",
    "bread",
    "tortilla",
    "honey",
    "vinegar",
    "mustard",
    "ketchup",
    "mayo",
    "mayonnaise",
    "jam",
    "jelly",
    "nut butter",
    "peanut butter",
    "almond butter",
  ],
  Snack: [
    "chickpea",
    "chickpeas",
    "roasted",
    "salty",
    "chips",
    "crackers",
    "popcorn",
    "pretzel",
    "pretzels",
    "trail mix",
    "snack",
    "snacks",
    "nuts",
    "peanut",
    "almond",
    "cashew",
    "pistachio",
    "granola bar",
    "protein bar",
    "candy",
    "cookies",
    "cookie",
    "brownie",
    "gummies",
    "dried fruit",
    "raisins",
    "fruit snack",
  ],
  Beverage: [
    "water",
    "coconut water",
    "beverage",
    "beverages",
    "drink",
    "drinks",
    "juice",
    "soda",
    "coffee",
    "tea",
    "seltzer",
    "sparkling",
    "lemonade",
    "sports drink",
    "energy drink",
    "smoothie",
    "latte",
    "espresso",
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

/**
 * Normalize API/tag-style input (e.g. "en:salty-roasted-chickpeas") to words we can match.
 * Strips language prefix (en:, fr:, etc.) and replaces hyphens with spaces.
 */
function normalizeForMatching(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/^[a-z]{2}:/, "") // strip en:, fr:, etc.
    .replace(/-/g, " ");
}

export const getGuessedCategory = (input: string): string => {
  const name = normalizeForMatching(input);
  if (!name) return "Other";

  const tokens = name.split(/\s+/).filter(Boolean);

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
