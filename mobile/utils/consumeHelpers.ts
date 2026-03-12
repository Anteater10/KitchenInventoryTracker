// mobile/utils/consumeHelpers.ts
// Pure business logic extracted from [id].tsx for testability.
// Contains: unit conversion utilities, bucket classification, serving label formatting,
//           and inventory-card-based ingredient grouping.

import { Item } from '../types/item';
import { normalizeIngredientName, namesLikelyMatch } from './ingredientMatching';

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

export const getCompatibleUnits = (unit: string | undefined): string[] => {
  const normalized = normalizeUnit(unit);
  const kind = UNIT_TO_BASE[normalized]?.kind;
  if (!kind) return normalized ? [normalized] : [];
  return Object.entries(UNIT_TO_BASE)
    .filter(([, v]) => v.kind === kind)
    .map(([k]) => k);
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

// ---------------------------------------------------------------------------
// Inventory-card-based ingredient grouping (replaces bucket model)
// ---------------------------------------------------------------------------

/** Result from matching one inventory item to a recipe ingredient */
export type MatchResult = {
  item: Item;
  unitCompatible: boolean;
  convertedQtyInRecipeUnit: number | null;
};

/** One inventory item matched to a recipe ingredient, with user-editable consume amount */
export type MatchedInventoryItem = {
  item: Item;
  selected: boolean;
  consumeAmount: number;
  consumeAmountInput: string;
  convertedToRecipeUnit: number | null;
  displayUnit?: string;         // user's chosen display unit (defaults to item.unit)
};

/** One recipe ingredient with all its matching inventory items */
export type IngredientGroup = {
  ingredient: DetailedIngredient;
  baseAmount: number;
  scaledAmount: number;
  matchedItems: MatchedInventoryItem[];
  status: 'fulfilled' | 'partial' | 'no_match' | 'unit_mismatch';
  totalSelectedInRecipeUnit: number;
};

/**
 * Finds all inventory items matching a recipe ingredient by name.
 * Returns matches sorted FEFO (soonest expiration first, null-expiration last).
 */
export const findMatchingInventoryItems = (
  ingredient: DetailedIngredient,
  inventoryItems: Item[],
): MatchResult[] => {
  const ingredientName = normalizeIngredientName(ingredient.name || ingredient.original || '');
  if (!ingredientName) return [];
  const recipeUnit = normalizeUnit(String(ingredient.unit ?? '').trim().toLowerCase());

  const matches: MatchResult[] = [];
  for (const item of inventoryItems) {
    if ((item.quantity ?? 0) <= 0) continue;
    const itemName = normalizeIngredientName(item.name);
    if (!namesLikelyMatch(ingredientName, itemName)) continue;

    const itemUnit = normalizeUnit(String(item.unit ?? '').trim().toLowerCase());
    const unitCompatible = areUnitsCompatible(recipeUnit, itemUnit);

    let convertedQty: number | null = null;
    if (unitCompatible) {
      if (!recipeUnit || !itemUnit || recipeUnit === itemUnit) {
        convertedQty = item.quantity;
      } else {
        convertedQty = convertAmount(item.quantity, itemUnit, recipeUnit);
      }
    }

    matches.push({ item, unitCompatible, convertedQtyInRecipeUnit: convertedQty });
  }

  // Sort FEFO: soonest expiration first, null-expiration last
  matches.sort((a, b) => {
    const aExp = a.item.expiration_date;
    const bExp = b.item.expiration_date;
    if (!aExp && !bExp) return 0;
    if (!aExp) return 1;
    if (!bExp) return -1;
    return aExp.localeCompare(bExp);
  });

  return matches;
};

/**
 * Recomputes totalSelectedInRecipeUnit and status for a single group.
 */
export const recalcGroupTotals = (group: IngredientGroup): IngredientGroup => {
  const recipeUnit = normalizeUnit(group.ingredient.unit);
  let total = 0;
  let hasUnitMismatch = false;

  for (const mi of group.matchedItems) {
    if (!mi.selected || mi.consumeAmount <= 0) continue;
    const itemUnit = normalizeUnit(mi.item.unit);
    const compatible = areUnitsCompatible(recipeUnit, itemUnit);
    if (!compatible) {
      hasUnitMismatch = true;
      continue;
    }
    if (!recipeUnit || !itemUnit || recipeUnit === itemUnit) {
      total += mi.consumeAmount;
    } else {
      const converted = convertAmount(mi.consumeAmount, itemUnit, recipeUnit);
      if (converted !== null) {
        total += converted;
      } else {
        hasUnitMismatch = true;
      }
    }
  }

  const totalRounded = Number(total.toFixed(3));
  let status: IngredientGroup['status'];
  if (group.matchedItems.length === 0) {
    status = 'no_match';
  } else if (hasUnitMismatch && totalRounded < group.scaledAmount) {
    status = 'unit_mismatch';
  } else if (totalRounded >= group.scaledAmount) {
    status = 'fulfilled';
  } else {
    status = 'partial';
  }

  return { ...group, totalSelectedInRecipeUnit: totalRounded, status };
};

/**
 * Builds ingredient groups from recipe ingredients and inventory items.
 * Auto-selects items via FEFO greedy allocation.
 */
export const buildIngredientGroups = (
  ingredients: DetailedIngredient[],
  inventoryItems: Item[],
  servingScale: number,
): IngredientGroup[] => {
  const groups: IngredientGroup[] = [];

  for (const ingredient of ingredients) {
    const scaledAmount = Number(ingredient.amount ?? 0);
    const baseAmount = scaledAmount / (servingScale || 1);
    const matches = findMatchingInventoryItems(ingredient, inventoryItems);
    const recipeUnit = normalizeUnit(ingredient.unit);

    // FEFO greedy allocation
    let remaining = scaledAmount;
    const matchedItems: MatchedInventoryItem[] = matches.map((match) => {
      const itemUnit = normalizeUnit(match.item.unit);
      const compatible = match.unitCompatible;

      if (!compatible || remaining <= 0) {
        return {
          item: match.item,
          selected: false,
          consumeAmount: 0,
          consumeAmountInput: '',
          convertedToRecipeUnit: null,
        };
      }

      // Determine how much of this item to consume (in item's own unit)
      let consumeInItemUnit: number;
      let consumeInRecipeUnit: number;

      if (!recipeUnit || !itemUnit || recipeUnit === itemUnit) {
        // Same unit or no unit — consume directly
        consumeInItemUnit = Math.min(remaining, match.item.quantity);
        consumeInRecipeUnit = consumeInItemUnit;
      } else {
        // Need unit conversion: figure out how much of item unit = remaining recipe unit
        const itemQtyInRecipeUnit = match.convertedQtyInRecipeUnit ?? 0;
        if (itemQtyInRecipeUnit <= 0) {
          return {
            item: match.item,
            selected: false,
            consumeAmount: 0,
            consumeAmountInput: '',
            convertedToRecipeUnit: null,
          };
        }
        // How much of the item do we need?
        const neededInItemUnit = convertAmount(remaining, recipeUnit, itemUnit);
        if (neededInItemUnit === null) {
          return {
            item: match.item,
            selected: false,
            consumeAmount: 0,
            consumeAmountInput: '',
            convertedToRecipeUnit: null,
          };
        }
        consumeInItemUnit = Math.min(neededInItemUnit, match.item.quantity);
        const backConverted = convertAmount(consumeInItemUnit, itemUnit, recipeUnit);
        consumeInRecipeUnit = backConverted ?? 0;
      }

      consumeInItemUnit = Number(consumeInItemUnit.toFixed(3));
      consumeInRecipeUnit = Number(consumeInRecipeUnit.toFixed(3));
      remaining = Number((remaining - consumeInRecipeUnit).toFixed(3));

      return {
        item: match.item,
        selected: consumeInItemUnit > 0,
        consumeAmount: consumeInItemUnit,
        consumeAmountInput: '',
        convertedToRecipeUnit: consumeInRecipeUnit,
      };
    });

    const group: IngredientGroup = {
      ingredient,
      baseAmount,
      scaledAmount,
      matchedItems,
      status: 'no_match',
      totalSelectedInRecipeUnit: 0,
    };

    groups.push(recalcGroupTotals(group));
  }

  return groups;
};

/**
 * Re-scales all groups when serving count changes.
 * Recomputes scaledAmount and re-runs FEFO auto-allocation.
 */
export const rescaleGroups = (
  groups: IngredientGroup[],
  newServingScale: number,
): IngredientGroup[] => {
  return groups.map((group) => {
    const newScaled = Number((group.baseAmount * newServingScale).toFixed(3));
    const recipeUnit = normalizeUnit(group.ingredient.unit);

    // Re-run FEFO greedy allocation with new scaled amount
    let remaining = newScaled;
    const updatedItems = group.matchedItems.map((mi) => {
      const itemUnit = normalizeUnit(mi.item.unit);
      const compatible = areUnitsCompatible(recipeUnit, itemUnit);

      if (!compatible || remaining <= 0) {
        return { ...mi, selected: false, consumeAmount: 0, consumeAmountInput: '', convertedToRecipeUnit: null };
      }

      let consumeInItemUnit: number;
      let consumeInRecipeUnit: number;

      if (!recipeUnit || !itemUnit || recipeUnit === itemUnit) {
        consumeInItemUnit = Math.min(remaining, mi.item.quantity);
        consumeInRecipeUnit = consumeInItemUnit;
      } else {
        const neededInItemUnit = convertAmount(remaining, recipeUnit, itemUnit);
        if (neededInItemUnit === null) {
          return { ...mi, selected: false, consumeAmount: 0, consumeAmountInput: '', convertedToRecipeUnit: null };
        }
        consumeInItemUnit = Math.min(neededInItemUnit, mi.item.quantity);
        const backConverted = convertAmount(consumeInItemUnit, itemUnit, recipeUnit);
        consumeInRecipeUnit = backConverted ?? 0;
      }

      consumeInItemUnit = Number(consumeInItemUnit.toFixed(3));
      consumeInRecipeUnit = Number(consumeInRecipeUnit.toFixed(3));
      remaining = Number((remaining - consumeInRecipeUnit).toFixed(3));

      return {
        ...mi,
        selected: consumeInItemUnit > 0,
        consumeAmount: consumeInItemUnit,
        consumeAmountInput: '',
        convertedToRecipeUnit: consumeInRecipeUnit,
        displayUnit: mi.displayUnit, // preserve user's unit preference
      };
    });

    const updated: IngredientGroup = {
      ...group,
      scaledAmount: newScaled,
      matchedItems: updatedItems,
      status: 'no_match',
      totalSelectedInRecipeUnit: 0,
    };

    return recalcGroupTotals(updated);
  });
};
