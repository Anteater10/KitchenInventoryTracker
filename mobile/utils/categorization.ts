const CATEGORIES = {
  Produce: ['apple', 'banana', 'spinach', 'kale', 'onion', 'garlic', 'potato', 'tomato', 'berry'],
  Protein: ['chicken', 'beef', 'pork', 'tofu', 'egg', 'fish', 'salmon', 'shrimp', 'turkey', 'steak'],
  Dairy: ['milk', 'cheese', 'yogurt', 'butter', 'cream'],
  Pantry: ['rice', 'pasta', 'flour', 'sugar', 'oil', 'bean', 'spice', 'salt', 'broth'],
} as const;

export const getGuessedCategory = (input: string): string => {
  const name = input.toLowerCase();
  
  // Find which category has a keyword inside the user's input
  for (const [category, keywords] of Object.entries(CATEGORIES)) {
    if (keywords.some(keyword => name.includes(keyword))) {
      return category;
    }
  }
  
  return "Other";
};
