// mobile/__tests__/utils/consumeHelpersGroups.test.ts
// Tests for: buildIngredientGroups, recalcGroupTotals, rescaleGroups, getCompatibleUnits

import {
  buildIngredientGroups,
  recalcGroupTotals,
  rescaleGroups,
  getCompatibleUnits,
  type DetailedIngredient,
  type IngredientGroup,
  type MatchedInventoryItem,
} from '@/utils/consumeHelpers';
import type { Item } from '@/types/item';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeItem = (overrides: Partial<Item> = {}): Item => ({
  id: 'item-1',
  household_id: 'hh-1',
  name: 'flour',
  category_id: null,
  category: 'Pantry',
  purchase_date: '2026-01-01',
  expiration_date: '2026-12-01',
  quantity: 500,
  unit: 'g',
  ...overrides,
});

const makeIngredient = (overrides: Partial<DetailedIngredient> = {}): DetailedIngredient => ({
  name: 'flour',
  amount: 200,
  unit: 'g',
  ...overrides,
});

const makeMI = (overrides: Partial<MatchedInventoryItem> & { item: Item }): MatchedInventoryItem => ({
  selected: true,
  consumeAmount: 0,
  consumeAmountInput: '',
  convertedToRecipeUnit: null,
  ...overrides,
});

// ---------------------------------------------------------------------------
// getCompatibleUnits
// ---------------------------------------------------------------------------

describe('getCompatibleUnits', () => {
  it('returns all volume units for a volume unit', () => {
    const units = getCompatibleUnits('cup');
    expect(units).toContain('cup');
    expect(units).toContain('ml');
    expect(units).toContain('l');
    expect(units).toContain('tsp');
    expect(units).toContain('tbsp');
    expect(units).toContain('fl_oz');
    expect(units).not.toContain('g');
  });

  it('returns all mass units for a mass unit', () => {
    const units = getCompatibleUnits('g');
    expect(units).toContain('g');
    expect(units).toContain('kg');
    expect(units).toContain('oz');
    expect(units).toContain('lb');
    expect(units).not.toContain('ml');
  });

  it('returns [ea] for each units', () => {
    const units = getCompatibleUnits('ea');
    expect(units).toEqual(['ea']);
  });

  it('returns single-element array for unknown unit', () => {
    expect(getCompatibleUnits('pinch')).toEqual(['pinch']);
  });

  it('normalizes input before lookup', () => {
    const units = getCompatibleUnits('cups');
    expect(units).toContain('cup');
  });

  it('returns empty array for empty/undefined', () => {
    expect(getCompatibleUnits(undefined)).toEqual([]);
    expect(getCompatibleUnits('')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// buildIngredientGroups
// ---------------------------------------------------------------------------

describe('buildIngredientGroups', () => {
  it('matches ingredient to inventory item by name (case-insensitive)', () => {
    const ingredients = [makeIngredient({ name: 'Flour', amount: 200, unit: 'g' })];
    const items = [makeItem({ id: 'i1', name: 'flour', quantity: 500, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups).toHaveLength(1);
    expect(groups[0].matchedItems).toHaveLength(1);
    expect(groups[0].matchedItems[0].item.id).toBe('i1');
  });

  it('creates a group with no matchedItems when ingredient not in inventory', () => {
    const ingredients = [makeIngredient({ name: 'saffron', amount: 1, unit: 'g' })];
    const items = [makeItem({ id: 'i1', name: 'flour', quantity: 500, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups).toHaveLength(1);
    expect(groups[0].matchedItems).toHaveLength(0);
    expect(groups[0].status).toBe('no_match');
  });

  it('matches multiple inventory batches for same ingredient', () => {
    const ingredients = [makeIngredient({ name: 'flour', amount: 600, unit: 'g' })];
    const items = [
      makeItem({ id: 'i1', name: 'flour', quantity: 400, unit: 'g', expiration_date: '2026-06-01' }),
      makeItem({ id: 'i2', name: 'flour', quantity: 300, unit: 'g', expiration_date: '2026-07-01' }),
    ];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups).toHaveLength(1);
    expect(groups[0].matchedItems).toHaveLength(2);
  });

  it('sets scaledAmount from ingredient amount', () => {
    const ingredients = [makeIngredient({ amount: 300, unit: 'g' })];
    const items = [makeItem({ quantity: 500, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups[0].scaledAmount).toBe(300);
  });

  it('auto-selects items and sets consumeAmount via FEFO greedy', () => {
    const ingredients = [makeIngredient({ amount: 200, unit: 'g' })];
    const items = [makeItem({ quantity: 500, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups[0].matchedItems[0].selected).toBe(true);
    expect(groups[0].matchedItems[0].consumeAmount).toBe(200);
  });

  it('auto-selects across multiple batches greedily', () => {
    const ingredients = [makeIngredient({ name: 'flour', amount: 500, unit: 'g' })];
    const items = [
      makeItem({ id: 'i1', name: 'flour', quantity: 300, unit: 'g', expiration_date: '2026-06-01' }),
      makeItem({ id: 'i2', name: 'flour', quantity: 400, unit: 'g', expiration_date: '2026-07-01' }),
    ];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups[0].matchedItems[0].consumeAmount).toBe(300);
    expect(groups[0].matchedItems[1].consumeAmount).toBe(200);
    expect(groups[0].status).toBe('fulfilled');
  });

  it('marks status partial when inventory < needed', () => {
    const ingredients = [makeIngredient({ name: 'flour', amount: 1000, unit: 'g' })];
    const items = [makeItem({ id: 'i1', name: 'flour', quantity: 300, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups[0].status).toBe('partial');
    expect(groups[0].totalSelectedInRecipeUnit).toBe(300);
  });

  it('returns empty array for empty ingredients', () => {
    expect(buildIngredientGroups([], [makeItem()], 1)).toEqual([]);
  });

  it('handles unit conversion between compatible units', () => {
    const ingredients = [makeIngredient({ name: 'flour', amount: 1, unit: 'lb' })];
    const items = [makeItem({ id: 'i1', name: 'flour', quantity: 500, unit: 'g' })];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups).toHaveLength(1);
    expect(groups[0].matchedItems).toHaveLength(1);
    // consumeAmount in item native unit (g), 1 lb = 453.59g
    expect(groups[0].matchedItems[0].consumeAmount).toBeCloseTo(453.592, 0);
    // totalSelectedInRecipeUnit in recipe unit (lb)
    expect(groups[0].totalSelectedInRecipeUnit).toBeCloseTo(1.0, 1);
  });

  it('sorts matches FEFO (soonest expiration first)', () => {
    const ingredients = [makeIngredient({ name: 'flour', amount: 100, unit: 'g' })];
    const items = [
      makeItem({ id: 'later', name: 'flour', quantity: 200, unit: 'g', expiration_date: '2026-12-01' }),
      makeItem({ id: 'sooner', name: 'flour', quantity: 200, unit: 'g', expiration_date: '2026-06-01' }),
    ];

    const groups = buildIngredientGroups(ingredients, items, 1);

    expect(groups[0].matchedItems[0].item.id).toBe('sooner');
    expect(groups[0].matchedItems[1].item.id).toBe('later');
  });
});

// ---------------------------------------------------------------------------
// recalcGroupTotals
// ---------------------------------------------------------------------------

describe('recalcGroupTotals', () => {
  const baseGroup = (overrides: Partial<IngredientGroup> = {}): IngredientGroup => ({
    ingredient: makeIngredient({ amount: 200, unit: 'g' }),
    baseAmount: 200,
    scaledAmount: 200,
    status: 'fulfilled',
    totalSelectedInRecipeUnit: 0,
    matchedItems: [],
    ...overrides,
  });

  it('sums selected items and sets fulfilled when >= scaledAmount', () => {
    const group = baseGroup({
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 500, unit: 'g' }), selected: true, consumeAmount: 200 }),
      ],
    });

    const result = recalcGroupTotals(group);

    expect(result.totalSelectedInRecipeUnit).toBe(200);
    expect(result.status).toBe('fulfilled');
  });

  it('sets partial when selected < scaledAmount', () => {
    const group = baseGroup({
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 500, unit: 'g' }), selected: true, consumeAmount: 100 }),
      ],
    });

    const result = recalcGroupTotals(group);

    expect(result.totalSelectedInRecipeUnit).toBe(100);
    expect(result.status).toBe('partial');
  });

  it('sets no_match when no matched items', () => {
    const result = recalcGroupTotals(baseGroup({ matchedItems: [] }));

    expect(result.totalSelectedInRecipeUnit).toBe(0);
    expect(result.status).toBe('no_match');
  });

  it('ignores unselected items in total', () => {
    const group = baseGroup({
      matchedItems: [
        makeMI({ item: makeItem({ id: 'i1', quantity: 500, unit: 'g' }), selected: false, consumeAmount: 0 }),
        makeMI({ item: makeItem({ id: 'i2', quantity: 500, unit: 'g' }), selected: true, consumeAmount: 200 }),
      ],
    });

    const result = recalcGroupTotals(group);

    expect(result.totalSelectedInRecipeUnit).toBe(200);
    expect(result.status).toBe('fulfilled');
  });

  it('converts item native unit to recipe unit for total', () => {
    const group = baseGroup({
      ingredient: makeIngredient({ amount: 1, unit: 'lb' }),
      scaledAmount: 1,
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 500, unit: 'g' }), selected: true, consumeAmount: 453.59 }),
      ],
    });

    const result = recalcGroupTotals(group);

    expect(result.totalSelectedInRecipeUnit).toBeCloseTo(1.0, 1);
    expect(result.status).toBe('fulfilled');
  });
});

// ---------------------------------------------------------------------------
// rescaleGroups
// ---------------------------------------------------------------------------

describe('rescaleGroups', () => {
  it('scales amounts when serving changes', () => {
    // baseAmount=200 at scale 1, rescale to 2x
    const group: IngredientGroup = {
      ingredient: makeIngredient({ amount: 200, unit: 'g' }),
      baseAmount: 200,
      scaledAmount: 200,
      status: 'fulfilled',
      totalSelectedInRecipeUnit: 200,
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 1000, unit: 'g' }), selected: true, consumeAmount: 200 }),
      ],
    };

    const rescaled = rescaleGroups([group], 2);

    expect(rescaled[0].scaledAmount).toBe(400);
    expect(rescaled[0].matchedItems[0].consumeAmount).toBe(400);
  });

  it('clamps consumeAmount to item quantity', () => {
    const group: IngredientGroup = {
      ingredient: makeIngredient({ amount: 200, unit: 'g' }),
      baseAmount: 200,
      scaledAmount: 200,
      status: 'fulfilled',
      totalSelectedInRecipeUnit: 200,
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 1000, unit: 'g' }), selected: true, consumeAmount: 200 }),
      ],
    };

    const rescaled = rescaleGroups([group], 6); // 200 * 6 = 1200 > 1000

    expect(rescaled[0].scaledAmount).toBe(1200);
    expect(rescaled[0].matchedItems[0].consumeAmount).toBe(1000);
  });

  it('recalculates status after rescaling', () => {
    const group: IngredientGroup = {
      ingredient: makeIngredient({ amount: 200, unit: 'g' }),
      baseAmount: 200,
      scaledAmount: 200,
      status: 'fulfilled',
      totalSelectedInRecipeUnit: 200,
      matchedItems: [
        makeMI({ item: makeItem({ quantity: 1000, unit: 'g' }), selected: true, consumeAmount: 200 }),
      ],
    };

    const rescaled = rescaleGroups([group], 6);

    expect(rescaled[0].status).toBe('partial');
  });

  it('handles empty groups array', () => {
    expect(rescaleGroups([], 2)).toEqual([]);
  });
});
