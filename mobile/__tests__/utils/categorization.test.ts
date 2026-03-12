import { getGuessedCategory } from "../../utils/categorization";

describe("getGuessedCategory", () => {
  it('returns "Produce" for "apple"', () => {
    expect(getGuessedCategory("apple")).toBe("Produce");
  });

  it('returns "Produce" for "Spinach" (case insensitive)', () => {
    expect(getGuessedCategory("Spinach")).toBe("Produce");
  });

  it('returns "Produce" for "Green Bean" (multi-word phrase)', () => {
    expect(getGuessedCategory("Green Bean")).toBe("Produce");
  });

  it('returns "Protein" for "chicken"', () => {
    expect(getGuessedCategory("chicken")).toBe("Protein");
  });

  it('returns "Protein" for "ground beef" (multi-word phrase)', () => {
    expect(getGuessedCategory("ground beef")).toBe("Protein");
  });

  it('returns "Dairy" for "milk"', () => {
    expect(getGuessedCategory("milk")).toBe("Dairy");
  });

  it('returns "Dairy" for "almond milk" (multi-word phrase prioritized)', () => {
    expect(getGuessedCategory("almond milk")).toBe("Dairy");
  });

  it('returns "Pantry" for "rice"', () => {
    expect(getGuessedCategory("rice")).toBe("Pantry");
  });

  it('returns "Pantry" for "chicken broth" (multi-word phrase over single-word chicken)', () => {
    expect(getGuessedCategory("chicken broth")).toBe("Pantry");
  });

  it('returns "Snack" for "chips"', () => {
    expect(getGuessedCategory("chips")).toBe("Snack");
  });

  it('returns "Beverage" for "juice"', () => {
    expect(getGuessedCategory("juice")).toBe("Beverage");
  });

  it('returns "Other" for empty string', () => {
    expect(getGuessedCategory("")).toBe("Other");
  });

  it('returns "Other" for unknown item', () => {
    expect(getGuessedCategory("widget")).toBe("Other");
  });

  it("handles en: prefix stripping", () => {
    expect(getGuessedCategory("en:salty-roasted-chickpeas")).toBe("Snack");
  });

  it("handles hyphen replacement", () => {
    expect(getGuessedCategory("green-bean")).toBe("Produce");
  });

  it("handles extra whitespace", () => {
    expect(getGuessedCategory("  banana  ")).toBe("Produce");
  });

  it('returns "Beverage" for "coconut water" (multi-word phrase)', () => {
    expect(getGuessedCategory("coconut water")).toBe("Beverage");
  });

  it('returns "Produce" for "sweet potato"', () => {
    expect(getGuessedCategory("sweet potato")).toBe("Produce");
  });

  it('returns "Protein" for "tempeh"', () => {
    expect(getGuessedCategory("tempeh")).toBe("Protein");
  });

  it('returns "Dairy" for "goat cheese"', () => {
    expect(getGuessedCategory("goat cheese")).toBe("Dairy");
  });

  it('returns "Pantry" for "soy sauce"', () => {
    expect(getGuessedCategory("soy sauce")).toBe("Pantry");
  });

  it('returns "Protein" for "jerky"', () => {
    expect(getGuessedCategory("jerky")).toBe("Protein");
  });

  it('returns "Beverage" for "protein shake"', () => {
    expect(getGuessedCategory("protein shake")).toBe("Beverage");
  });
});
