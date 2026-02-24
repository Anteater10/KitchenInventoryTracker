export type DateLabelType = "Best By" | "Use By" | "Sell By" | "Expiration";

export type GuidanceCategory =
  | "shelf_stable"
  | "dairy"
  | "eggs"
  | "frozen"
  | "leftovers"
  | "produce"
  | "meat"
  | "generic";

export const DATE_LABEL_EXPLANATIONS: Record<DateLabelType, string> = {
  "Best By":
    "“Best By” dates usually describe peak quality. Food is often safe after this date if stored properly, but texture and flavor may decline.",
  "Use By":
    "“Use By” dates are often about safety for more perishable foods. After this date, the risk of spoilage or unsafe food increases.",
  "Sell By":
    "“Sell By” dates are for retailers, not consumers. Most foods are still safe to eat for some time after this date if kept cold and handled properly.",
  Expiration:
    "“Expiration” dates are the manufacturer’s recommendation for when the product is no longer guaranteed safe or high quality.",
};

export const CATEGORY_GUIDANCE: Record<GuidanceCategory, string> = {
  shelf_stable:
    "Shelf-stable items (like canned goods, dried grains, and unopened pantry staples) often remain safe weeks or months past the date if packages are intact, dry, and show no bulging, leaking, or off smells.",
  dairy:
    "Refrigerated dairy (milk, yogurt, soft cheeses) is more perishable. If it smells sour, curdles unexpectedly, or has mold (beyond intended cheeses), it should be discarded even before the date.",
  eggs:
    "Eggs kept consistently cold can often be safe slightly past the date, but cracks, off smells, or unusual textures mean they should be discarded.",
  frozen:
    "Frozen foods stay safe much longer but can lose quality over time. Look for heavy ice crystals, freezer burn, or off smells when thawed as signs of poor quality.",
  leftovers:
    "Refrigerated leftovers are often best within 3–4 days. If they were left out at room temperature for more than 2 hours or smell or look off, they should be discarded.",
  produce:
    "Fresh fruits and vegetables should be firm and free of large soft spots, slime, or mold. Wilted leaves, shriveling, or strong off odors are signs to discard.",
  meat:
    "Meat, poultry, and fish are high-risk foods. If they smell strong or sour, feel sticky or slimy, or change color significantly, they should be discarded, even if the date has not passed.",
  generic:
    "Check smell, color, and texture. When food shows mold, off odors, or unusual slime, it should be discarded even if the printed date has not arrived.",
};

export const DISCLAIMER =
  "General guidance only. When in doubt, discard. Follow local food safety guidance.";

const NAME_KEYWORDS: { category: GuidanceCategory; keywords: string[] }[] = [
  {
    category: "dairy",
    keywords: ["milk", "cheese", "yogurt", "cream", "butter"],
  },
  {
    category: "eggs",
    keywords: ["egg", "eggs"],
  },
  {
    category: "frozen",
    keywords: ["frozen", "ice cream", "ice-cream", "frozen meal"],
  },
  {
    category: "leftovers",
    keywords: ["leftover", "leftovers", "left over"],
  },
  {
    category: "meat",
    keywords: [
      "chicken",
      "beef",
      "pork",
      "turkey",
      "fish",
      "salmon",
      "steak",
      "sausage",
      "ham",
      "bacon",
    ],
  },
  {
    category: "produce",
    keywords: [
      "apple",
      "banana",
      "lettuce",
      "spinach",
      "carrot",
      "tomato",
      "berry",
      "berries",
      "orange",
      "grape",
    ],
  },
  {
    category: "shelf_stable",
    keywords: [
      "rice",
      "pasta",
      "noodle",
      "noodles",
      "canned",
      "can ",
      "beans",
      "lentil",
      "lentils",
      "oats",
      "oatmeal",
      "flour",
      "sugar",
      "oil",
      "vinegar",
      "cereal",
      "cracker",
      "crackers",
    ],
  },
];

export function inferCategoryFromName(
  itemName: string | null | undefined,
): GuidanceCategory | null {
  if (!itemName) return null;
  const lower = itemName.toLowerCase();
  for (const entry of NAME_KEYWORDS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.category;
    }
  }
  return null;
}

export function getCategoryGuidance(
  category: GuidanceCategory | null | undefined,
): string {
  if (!category) return CATEGORY_GUIDANCE.generic;
  return CATEGORY_GUIDANCE[category] ?? CATEGORY_GUIDANCE.generic;
}

