// mobile/types/stats.ts
export type WeeklyStatsByStatus = {
  count: number;
  total_quantity: number;
  unit_summary: string;
};

export type TopConsumedItem = {
  display_name: string;
  quantity: number;
  unit: string;
};

export type TopDiscardedItem = {
  display_name: string;
  quantity: number;
  unit: string;
};

export type WeeklyStats = {
  ok: boolean;
  household_id: string;
  period_days: number;
  by_status: {
    consumed: WeeklyStatsByStatus;
    discarded: WeeklyStatsByStatus;
  };
  waste_ratio: number;
  most_wasted_category: {
    canonical_name: string;
    display_name: string;
    quantity: number;
    unit: string;
    message: string;
  } | null;
  top_consumed_items?: TopConsumedItem[];
  top_discarded_items?: TopDiscardedItem[];
  quickly_consumed_items?: TopConsumedItem[];
  all_consumed_items?: TopConsumedItem[];
  money_saved_estimate?: number;
};

export type NextToExpireItem = {
  id: string;
  display_name: string;
  expiration_date: string;
  days_left: number;
  quantity: number;
  unit: string;
};

export type RecipeSuggestion = {
  id: number;
  title: string;
  image?: string;
  usedIngredientCount: number;
  missedIngredientCount: number;
  usedIngredients: { name: string }[];
  missedIngredients: { name: string }[];
  kit_expiring: {
    uses_expiring: string[];
    seed_ingredients: string[];
    window_days: number;
  };
};