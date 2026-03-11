// mobile/utils/consumeHelpers.ts
// Pure business logic extracted from [id].tsx for testability.
// Contains: unit conversion utilities, bucket classification, serving label formatting.

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DetailedIngredient = {
  name?: string;
  original?: string;
  amount?: number | null;
  unit?: string;
};

export type DraftIngredient = DetailedIngredient & {
  manualAmountInput?: string;
};

export type BucketedIngredient = DraftIngredient & {
  baseAmount: number; // amount at servingScale = 1
  wasConverted?: boolean;
  convertedFromUnit?: string;
};

export type DraftBuckets = {
  needsAttention: BucketedIngredient[];
  autoResolved: BucketedIngredient[];
};

// ---------------------------------------------------------------------------
// Unit conversion utilities (moved from [id].tsx)
// ---------------------------------------------------------------------------

export const UNIT_TO_BASE: Record<string, { kind: 'vol' | 'mass' | 'each'; factor: number }> = {
  g: { kind: 'mass', factor: 1 },
  kg: { kind: 'mass', factor: 1000 },
  oz: { kind: 'mass', factor: 28.349523125 },
  lb: { kind: 'mass', factor: 453.59237 },
  ml: { kind: 'vol', factor: 1 },
  l: { kind: 'vol', factor: 1000 },
  fl_oz: { kind: 'vol', factor: 29.5735295625 },
  tsp: { kind: 'vol', factor: 4.92892159375 },
  tbsp: { kind: 'vol', factor: 14.78676478125 },
  cup: { kind: 'vol', factor: 236.5882365 },
  ea: { kind: 'each', factor: 1 },
};

export const normalizeUnit = (unit: string | null | undefined): string => {
  const raw = String(unit ?? '').trim().toLowerCase();
  if (!raw) return '';
  const map: Record<string, string> = {
    each: 'ea',
    item: 'ea',
    items: 'ea',
    piece: 'ea',
    pieces: 'ea',
    clove: 'ea',
    cloves: 'ea',
    teaspoons: 'tsp',
    teaspoon: 'tsp',
    tsps: 'tsp',
    tablespoons: 'tbsp',
    tablespoon: 'tbsp',
    tbsps: 'tbsp',
    'fl oz': 'fl_oz',
    floz: 'fl_oz',
    fluidounce: 'fl_oz',
    fluidounces: 'fl_oz',
    fluid_ounce: 'fl_oz',
    fluid_ounces: 'fl_oz',
    cups: 'cup',
    pounds: 'lb',
    pound: 'lb',
    ounces: 'oz',
    ounce: 'oz',
    grams: 'g',
    liters: 'l',
    litres: 'l',
    milliliters: 'ml',
    millilitres: 'ml',
  };
  return map[raw] ?? raw;
};

export const unitKind = (unit: string): 'vol' | 'mass' | 'each' | null => {
  const normalized = normalizeUnit(unit);
  return UNIT_TO_BASE[normalized]?.kind ?? null;
};

export const convertAmount = (amount: number, fromUnit: string, toUnit: string): number | null => {
  const from = UNIT_TO_BASE[normalizeUnit(fromUnit)];
  const to = UNIT_TO_BASE[normalizeUnit(toUnit)];
  if (!from || !to) return null;
  if (from.kind !== to.kind) return null;
  const base = amount * from.factor;
  return base / to.factor;
};

export const areUnitsCompatible = (recipeUnit: string, inventoryUnit: string): boolean => {
  const a = normalizeUnit(recipeUnit);
  const b = normalizeUnit(inventoryUnit);
  if (!a || !b) return true;
  if (a === b) return true;
  return unitKind(a) !== null && unitKind(a) === unitKind(b);
};

// ---------------------------------------------------------------------------
// Inventory amount callback type
// ---------------------------------------------------------------------------

export type InventoryAmountResult =
  | { status: 'ok'; amount: number; displayUnit: string }
  | { status: 'unit_mismatch'; inventorySummary: string; recipeUnit: string; inventoryUnits: string[] }
  | { status: 'not_found'; recipeUnit: string };

export type InventoryAmountFn = (ingredient: DetailedIngredient) => InventoryAmountResult;

// ---------------------------------------------------------------------------
// buildDraftBuckets — COOK-01 + COOK-02
// ---------------------------------------------------------------------------

/**
 * Classifies each ingredient into one of two buckets:
 *  - autoResolved: sufficient inventory or compatible unit conversion
 *  - needsAttention: not found, ambiguous unit mismatch, or insufficient quantity
 *
 * @param ingredients   List of recipe ingredients (at the current serving scale)
 * @param inventoryAmountFn  Pure callback (same signature as the inline function in [id].tsx)
 * @param servingScale  selectedServings / baseServings — used to compute baseAmount per ingredient
 */
export const buildDraftBuckets = (
  ingredients: DetailedIngredient[],
  inventoryAmountFn: InventoryAmountFn,
  servingScale: number,
): DraftBuckets => {
  const needsAttention: BucketedIngredient[] = [];
  const autoResolved: BucketedIngredient[] = [];

  for (const ingredient of ingredients) {
    const scaledAmount = Number(ingredient.amount ?? 0);
    const baseAmount = scaledAmount / (servingScale || 1);
    const snapshot = inventoryAmountFn(ingredient);

    if (snapshot.status === 'not_found') {
      needsAttention.push({ ...ingredient, baseAmount });
      continue;
    }

    if (snapshot.status === 'unit_mismatch') {
      if (snapshot.inventoryUnits.length === 1) {
        const targetUnit = snapshot.inventoryUnits[0];
        const converted = convertAmount(scaledAmount, ingredient.unit ?? '', targetUnit);
        if (converted !== null) {
          autoResolved.push({
            ...ingredient,
            amount: converted,
            unit: targetUnit,
            baseAmount: converted / (servingScale || 1),
            wasConverted: true,
            convertedFromUnit: ingredient.unit,
          });
        } else {
          needsAttention.push({ ...ingredient, baseAmount });
        }
      } else {
        // Multiple inventory units — ambiguous, cannot auto-resolve
        needsAttention.push({ ...ingredient, baseAmount });
      }
      continue;
    }

    // status === 'ok'
    if (scaledAmount > snapshot.amount) {
      // Insufficient inventory quantity
      needsAttention.push({ ...ingredient, baseAmount });
    } else {
      autoResolved.push({ ...ingredient, baseAmount });
    }
  }

  return { needsAttention, autoResolved };
};

// ---------------------------------------------------------------------------
// formatServingLabel — COOK-03
// ---------------------------------------------------------------------------

/**
 * Produces a human-readable label for the selected serving count and scale.
 * Examples:
 *   formatServingLabel(4, 2) → "Cooking 4 servings (2x recipe)"
 *   formatServingLabel(1, 4) → "Cooking 1 serving (0.3x recipe)"
 */
export const formatServingLabel = (
  selectedServings: number,
  baseServings: number,
): string => {
  const scale = selectedServings / (baseServings || 1);
  // Format scale: integer → no decimal, otherwise 1 decimal place
  const scaleText = Number.isInteger(scale)
    ? String(scale)
    : scale.toFixed(1);
  const servingWord = selectedServings === 1 ? 'serving' : 'servings';
  return `Cooking ${selectedServings} ${servingWord} (${scaleText}x recipe)`;
};
