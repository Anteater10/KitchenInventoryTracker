// mobile/__tests__/utils/consumeHelpers.test.ts
// Unit tests for COOK-01 (bucket classification), COOK-02 (unit conversion in buckets),
// and COOK-03 (serving scale math / label formatting).

import {
  buildDraftBuckets,
  formatServingLabel,
  type DetailedIngredient,
  type InventoryAmountFn,
  type InventoryAmountResult,
} from '@/utils/consumeHelpers';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeFn = (result: InventoryAmountResult): InventoryAmountFn => () => result;

const ingredient = (overrides: Partial<DetailedIngredient> = {}): DetailedIngredient => ({
  name: 'flour',
  amount: 200,
  unit: 'g',
  ...overrides,
});

// ---------------------------------------------------------------------------
// buildDraftBuckets
// ---------------------------------------------------------------------------

describe('buildDraftBuckets', () => {
  it('places ok/sufficient items in autoResolved', () => {
    const ing = ingredient({ amount: 200, unit: 'g' });
    const fn = makeFn({ status: 'ok', amount: 500, displayUnit: 'g' });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(autoResolved).toHaveLength(1);
    expect(needsAttention).toHaveLength(0);
    expect(autoResolved[0].baseAmount).toBe(200); // amount / servingScale = 200 / 1
  });

  it('stores baseAmount correctly for scaling (servingScale = 2)', () => {
    const ing = ingredient({ amount: 300, unit: 'g' });
    const fn = makeFn({ status: 'ok', amount: 1000, displayUnit: 'g' });

    const { autoResolved } = buildDraftBuckets([ing], fn, 2);

    expect(autoResolved).toHaveLength(1);
    expect(autoResolved[0].baseAmount).toBe(150); // 300 / 2
  });

  it('places not_found items in needsAttention', () => {
    const ing = ingredient({ unit: 'g' });
    const fn = makeFn({ status: 'not_found', recipeUnit: 'g' });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(needsAttention).toHaveLength(1);
    expect(autoResolved).toHaveLength(0);
  });

  it('auto-converts compatible unit_mismatch (tbsp -> oz) into autoResolved', () => {
    const ing = ingredient({ amount: 3, unit: 'tbsp' });
    // tbsp -> oz: 3 tbsp * 14.78676478125 ml/tbsp / 29.5735295625 ml/fl_oz
    // but oz is mass (28.349... g/oz) and tbsp is vol => this would be null in mass/vol cross
    // Actually tbsp is vol, oz is mass => incompatible kinds
    // Let's test tbsp -> cup instead (both vol)
    // 3 tbsp -> cup: 3 * 14.78676478125 / 236.5882365 ≈ 0.1875 cups
    const fn = makeFn({
      status: 'unit_mismatch',
      inventorySummary: '2 cup',
      recipeUnit: 'tbsp',
      inventoryUnits: ['cup'],
    });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(autoResolved).toHaveLength(1);
    expect(needsAttention).toHaveLength(0);
    expect(autoResolved[0].wasConverted).toBe(true);
    expect(autoResolved[0].unit).toBe('cup');
    expect(autoResolved[0].convertedFromUnit).toBe('tbsp');
    // 3 tbsp ≈ 0.1875 cup
    expect(autoResolved[0].amount).toBeCloseTo(0.1875, 3);
  });

  it('places truly incompatible unit_mismatch (pinch -> oz) in needsAttention', () => {
    // 'pinch' is not in UNIT_TO_BASE so convertAmount returns null
    const ing = ingredient({ amount: 2, unit: 'pinch' });
    const fn = makeFn({
      status: 'unit_mismatch',
      inventorySummary: '5 oz',
      recipeUnit: 'pinch',
      inventoryUnits: ['oz'],
    });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(needsAttention).toHaveLength(1);
    expect(autoResolved).toHaveLength(0);
  });

  it('places insufficient-quantity items in needsAttention', () => {
    // ingredient.amount (200g) > snapshot.amount (100g) → insufficient
    const ing = ingredient({ amount: 200, unit: 'g' });
    const fn = makeFn({ status: 'ok', amount: 100, displayUnit: 'g' });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(needsAttention).toHaveLength(1);
    expect(autoResolved).toHaveLength(0);
  });

  it('returns empty buckets for empty ingredients array', () => {
    const fn = makeFn({ status: 'ok', amount: 100, displayUnit: 'g' });

    const { autoResolved, needsAttention } = buildDraftBuckets([], fn, 1);

    expect(autoResolved).toHaveLength(0);
    expect(needsAttention).toHaveLength(0);
  });

  it('places unit_mismatch with multiple inventory units in needsAttention', () => {
    const ing = ingredient({ amount: 100, unit: 'g' });
    const fn = makeFn({
      status: 'unit_mismatch',
      inventorySummary: '5 oz, 2 lb',
      recipeUnit: 'g',
      inventoryUnits: ['oz', 'lb'],
    });

    const { autoResolved, needsAttention } = buildDraftBuckets([ing], fn, 1);

    expect(needsAttention).toHaveLength(1);
    expect(autoResolved).toHaveLength(0);
  });

  it('preserves ingredient properties in bucketed output', () => {
    const ing = ingredient({ name: 'salt', amount: 5, unit: 'tsp' });
    const fn = makeFn({ status: 'ok', amount: 50, displayUnit: 'tsp' });

    const { autoResolved } = buildDraftBuckets([ing], fn, 1);

    expect(autoResolved[0].name).toBe('salt');
    expect(autoResolved[0].unit).toBe('tsp');
  });
});

// ---------------------------------------------------------------------------
// formatServingLabel — COOK-03
// ---------------------------------------------------------------------------

describe('formatServingLabel', () => {
  it('formats 4 servings with scale 2x (4 / 2 = 2 → base 2 servings)', () => {
    // selectedServings=4, baseServings=2 → scale = 2 → "Cooking 4 servings (2x recipe)"
    expect(formatServingLabel(4, 2)).toBe('Cooking 4 servings (2x recipe)');
  });

  it('formats 2 servings with scale 1x (2 / 2 = 1)', () => {
    expect(formatServingLabel(2, 2)).toBe('Cooking 2 servings (1x recipe)');
  });

  it('formats 3 servings with scale 1.5x (3 / 2 = 1.5)', () => {
    expect(formatServingLabel(3, 2)).toBe('Cooking 3 servings (1.5x recipe)');
  });

  it('uses singular "serving" for 1 serving', () => {
    // selectedServings=1, baseServings=4 → scale = 0.25 → "Cooking 1 serving (0.3x recipe)"
    expect(formatServingLabel(1, 4)).toBe('Cooking 1 serving (0.3x recipe)');
  });

  it('formats whole number scale without decimal', () => {
    // selectedServings=6, baseServings=3 → scale = 2
    expect(formatServingLabel(6, 3)).toBe('Cooking 6 servings (2x recipe)');
  });

  it('formats fractional scale with one decimal place', () => {
    // selectedServings=5, baseServings=2 → scale = 2.5
    expect(formatServingLabel(5, 2)).toBe('Cooking 5 servings (2.5x recipe)');
  });
});
