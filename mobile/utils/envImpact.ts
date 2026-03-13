// mobile/utils/envImpact.ts
// Environmental impact data from Poore & Nemecek (2018), Science.
// Values per kg of food product.

const ENVIRONMENTAL_DATA: Record<string, { co2_kg: number; land_m2: number; water_l: number }> = {
    beef: { co2_kg: 60.0, land_m2: 164.0, water_l: 15400 },
    lamb: { co2_kg: 24.0, land_m2: 185.0, water_l: 8763 },
    pork: { co2_kg: 7.6, land_m2: 11.0, water_l: 5988 },
    chicken: { co2_kg: 6.9, land_m2: 7.1, water_l: 4325 },
    turkey: { co2_kg: 10.9, land_m2: 10.9, water_l: 4690 },
    duck: { co2_kg: 9.0, land_m2: 9.0, water_l: 4500 },
    salmon: { co2_kg: 6.0, land_m2: 3.7, water_l: 2500 },
    tuna: { co2_kg: 6.1, land_m2: 3.8, water_l: 2600 },
    shrimp: { co2_kg: 26.9, land_m2: 10.6, water_l: 3600 },
    fish: { co2_kg: 3.5, land_m2: 3.7, water_l: 2000 },
    eggs: { co2_kg: 4.5, land_m2: 5.7, water_l: 3300 },
    milk: { co2_kg: 3.2, land_m2: 8.9, water_l: 1020 },
    cheese: { co2_kg: 13.5, land_m2: 40.0, water_l: 3178 },
    butter: { co2_kg: 23.8, land_m2: 59.0, water_l: 5553 },
    cream: { co2_kg: 12.0, land_m2: 28.0, water_l: 2500 },
    yogurt: { co2_kg: 3.0, land_m2: 8.0, water_l: 900 },
    tofu: { co2_kg: 3.0, land_m2: 2.2, water_l: 2100 },
    "soy milk": { co2_kg: 0.9, land_m2: 0.7, water_l: 297 },
    lentils: { co2_kg: 0.9, land_m2: 3.4, water_l: 1250 },
    chickpeas: { co2_kg: 0.8, land_m2: 3.1, water_l: 4263 },
    beans: { co2_kg: 2.0, land_m2: 3.8, water_l: 4055 },
    peas: { co2_kg: 0.9, land_m2: 3.4, water_l: 1140 },
    rice: { co2_kg: 4.0, land_m2: 2.8, water_l: 1670 },
    wheat: { co2_kg: 1.4, land_m2: 3.6, water_l: 1827 },
    bread: { co2_kg: 1.6, land_m2: 4.0, water_l: 1600 },
    pasta: { co2_kg: 1.7, land_m2: 4.0, water_l: 1849 },
    oats: { co2_kg: 1.6, land_m2: 7.6, water_l: 1788 },
    corn: { co2_kg: 1.0, land_m2: 1.8, water_l: 1222 },
    potatoes: { co2_kg: 0.5, land_m2: 0.9, water_l: 287 },
    tomatoes: { co2_kg: 1.4, land_m2: 0.8, water_l: 214 },
    onions: { co2_kg: 0.5, land_m2: 0.5, water_l: 272 },
    garlic: { co2_kg: 0.5, land_m2: 0.5, water_l: 379 },
    carrots: { co2_kg: 0.4, land_m2: 0.4, water_l: 195 },
    broccoli: { co2_kg: 0.4, land_m2: 0.3, water_l: 285 },
    spinach: { co2_kg: 0.4, land_m2: 0.4, water_l: 292 },
    lettuce: { co2_kg: 0.3, land_m2: 0.3, water_l: 237 },
    cabbage: { co2_kg: 0.4, land_m2: 0.2, water_l: 237 },
    cauliflower: { co2_kg: 0.4, land_m2: 0.3, water_l: 285 },
    celery: { co2_kg: 0.3, land_m2: 0.3, water_l: 200 },
    cucumber: { co2_kg: 0.7, land_m2: 0.5, water_l: 353 },
    peppers: { co2_kg: 1.0, land_m2: 0.8, water_l: 460 },
    mushrooms: { co2_kg: 1.1, land_m2: 0.2, water_l: 321 },
    zucchini: { co2_kg: 0.5, land_m2: 0.4, water_l: 250 },
    eggplant: { co2_kg: 0.6, land_m2: 0.5, water_l: 320 },
    "sweet potato": { co2_kg: 0.6, land_m2: 1.1, water_l: 419 },
    pumpkin: { co2_kg: 0.5, land_m2: 0.5, water_l: 336 },
    apples: { co2_kg: 0.4, land_m2: 0.5, water_l: 822 },
    bananas: { co2_kg: 0.9, land_m2: 1.5, water_l: 790 },
    oranges: { co2_kg: 0.5, land_m2: 0.8, water_l: 560 },
    grapes: { co2_kg: 1.0, land_m2: 1.4, water_l: 608 },
    strawberries: { co2_kg: 0.5, land_m2: 0.5, water_l: 348 },
    blueberries: { co2_kg: 0.9, land_m2: 0.8, water_l: 466 },
    avocado: { co2_kg: 2.5, land_m2: 10.0, water_l: 2291 },
    nuts: { co2_kg: 2.8, land_m2: 12.0, water_l: 9063 },
    almonds: { co2_kg: 3.5, land_m2: 12.0, water_l: 16194 },
    "olive oil": { co2_kg: 6.0, land_m2: 17.3, water_l: 14726 },
    "sunflower oil": { co2_kg: 3.5, land_m2: 11.3, water_l: 6909 },
    sugar: { co2_kg: 1.8, land_m2: 3.2, water_l: 1782 },
    "dark chocolate": { co2_kg: 19.0, land_m2: 34.9, water_l: 17196 },
    coffee: { co2_kg: 17.0, land_m2: 72.0, water_l: 18925 },
    "soy sauce": { co2_kg: 2.0, land_m2: 2.0, water_l: 1500 },
  };
  
  const ALIASES: Record<string, string> = {
    "ground beef": "beef", "beef steak": "beef", steak: "beef", "minced beef": "beef",
    "beef mince": "beef", "ground pork": "pork", "pork chops": "pork", "pork belly": "pork",
    bacon: "pork", ham: "pork", sausage: "pork", "chicken breast": "chicken",
    "chicken thigh": "chicken", "chicken wings": "chicken", "whole chicken": "chicken",
    "rotisserie chicken": "chicken", "ground turkey": "turkey", "lamb chops": "lamb",
    "ground lamb": "lamb", "salmon fillet": "salmon", "smoked salmon": "salmon",
    "tuna steak": "tuna", "canned tuna": "tuna", "tiger shrimp": "shrimp", prawns: "shrimp",
    "white fish": "fish", cod: "fish", tilapia: "fish", haddock: "fish", "sea bass": "fish",
    "whole milk": "milk", "skim milk": "milk", "2% milk": "milk", "heavy cream": "cream",
    "sour cream": "cream", "whipping cream": "cream", cheddar: "cheese", mozzarella: "cheese",
    parmesan: "cheese", feta: "cheese", "cream cheese": "cheese", "greek yogurt": "yogurt",
    "plain yogurt": "yogurt", "unsalted butter": "butter", "salted butter": "butter",
    "black beans": "beans", "kidney beans": "beans", "navy beans": "beans",
    "pinto beans": "beans", "cannellini beans": "beans", "white beans": "beans",
    edamame: "soy milk", "brown rice": "rice", "white rice": "rice", "jasmine rice": "rice",
    "basmati rice": "rice", "fried rice": "rice", "all purpose flour": "wheat", flour: "wheat",
    breadcrumbs: "bread", tortilla: "wheat", pita: "wheat", noodles: "pasta",
    spaghetti: "pasta", fettuccine: "pasta", penne: "pasta", macaroni: "pasta",
    "rolled oats": "oats", oatmeal: "oats", "corn tortilla": "corn", cornmeal: "corn",
    "sweet corn": "corn", "russet potato": "potatoes", "yukon gold potato": "potatoes",
    "mashed potato": "potatoes", "french fries": "potatoes", "cherry tomatoes": "tomatoes",
    "roma tomatoes": "tomatoes", "tomato sauce": "tomatoes", "tomato paste": "tomatoes",
    "canned tomatoes": "tomatoes", "yellow onion": "onions", "red onion": "onions",
    "green onion": "onions", scallions: "onions", shallots: "onions", "baby carrots": "carrots",
    carrot: "carrots", "bell pepper": "peppers", "red pepper": "peppers",
    "green pepper": "peppers", jalapeno: "peppers", "chili pepper": "peppers",
    "button mushrooms": "mushrooms", "cremini mushrooms": "mushrooms",
    "shiitake mushrooms": "mushrooms", "portobello mushrooms": "mushrooms",
    "summer squash": "zucchini", courgette: "zucchini", yam: "sweet potato",
    "butternut squash": "pumpkin", "acorn squash": "pumpkin", apple: "apples",
    banana: "bananas", orange: "oranges", lemon: "oranges", lime: "oranges",
    strawberry: "strawberries", "mixed nuts": "nuts", cashews: "nuts", walnuts: "nuts",
    peanuts: "nuts", "peanut butter": "nuts", "almond milk": "almonds",
    "extra virgin olive oil": "olive oil", "vegetable oil": "sunflower oil",
    "canola oil": "sunflower oil", "white sugar": "sugar", "brown sugar": "sugar",
    honey: "sugar", "maple syrup": "sugar", "milk chocolate": "dark chocolate",
    "cocoa powder": "dark chocolate", espresso: "coffee", tamari: "soy sauce",
    "teriyaki sauce": "soy sauce",
  };
  
  function resolveIngredient(name: string): string | null {
    const lower = name.toLowerCase().trim();
  
    // 1. Exact match in dataset or aliases
    if (ENVIRONMENTAL_DATA[lower]) return lower;
    if (ALIASES[lower]) return ALIASES[lower];
  
    // 2. Strip parenthetical notes e.g. "chicken breast (cooked)"
    const stripped = lower.replace(/\s*\(.*?\)/g, "").trim();
    if (stripped !== lower) {
      if (ENVIRONMENTAL_DATA[stripped]) return stripped;
      if (ALIASES[stripped]) return ALIASES[stripped];
    }
  
    // 3. Alias key appears inside the item name e.g. "chicken thigh strips" matches "chicken thigh"
    for (const alias of Object.keys(ALIASES)) {
      if (lower.includes(alias)) return ALIASES[alias];
    }
  
    // 4. Dataset key appears inside the item name e.g. "fresh spinach" matches "spinach"
    for (const key of Object.keys(ENVIRONMENTAL_DATA)) {
      if (lower.includes(key)) return key;
    }
  
    // 5. Item name appears inside a dataset key e.g. "chive" inside nothing, catches short forms
    for (const key of Object.keys(ENVIRONMENTAL_DATA)) {
      if (key.includes(lower)) return key;
    }
  
    return null;
  }
  
  /** Convert a quantity in a given unit to kilograms. */
  function toKg(quantity: number, unit: string): number {
    switch (unit.toLowerCase().trim()) {
      case "kg":                    return quantity;
      case "g":                     return quantity / 1000;
      case "lb": case "lbs":        return quantity * 0.453592;
      case "oz":                    return quantity * 0.0283495;
      case "ea": case "each": case "":
      default:                      return quantity * 0.3; // ~0.3 kg average item weight
    }
  }
  
  export type EnvImpactMetrics = {
    co2_kg: number;
    land_m2: number;
    water_l: number;
  };
  
  /**
   * Compute the aggregated environmental footprint for a list of items.
   * Returns null when none of the items can be matched to the dataset.
   */
  export function computeEnvImpact(
    items: Array<{ display_name: string; quantity: number; unit: string }>
  ): EnvImpactMetrics | null {
    let totalCo2 = 0;
    let totalLand = 0;
    let totalWater = 0;
    let matched = 0;
  
    for (const item of items) {
      const key = resolveIngredient(item.display_name);
      if (!key) continue;
      const data = ENVIRONMENTAL_DATA[key];
      const kg = toKg(Number(item.quantity), item.unit);
      totalCo2 += data.co2_kg * kg;
      totalLand += data.land_m2 * kg;
      totalWater += data.water_l * kg;
      matched++;
    }
  
    if (matched === 0) return null;
    return { co2_kg: totalCo2, land_m2: totalLand, water_l: totalWater };
  }