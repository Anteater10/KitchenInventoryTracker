import { guessShelfLifeDays, addDays } from "../../utils/defaultExpiration";

describe("defaultExpiration utils", () => {
  describe("guessShelfLifeDays", () => {
    it("returns null for empty or whitespace-only string", () => {
      expect(guessShelfLifeDays("")).toBeNull();
      expect(guessShelfLifeDays("   ")).toBeNull();
    });
    it("matches milk and returns 7 days", () => {
      expect(guessShelfLifeDays("milk")).toBe(7);
      expect(guessShelfLifeDays("MILK")).toBe(7);
      expect(guessShelfLifeDays("  dairy milk  ")).toBe(7);
    });
    it("matches yogurt and returns 14 days", () => {
      expect(guessShelfLifeDays("yogurt")).toBe(14);
    });
    it("matches eggs and returns 21 days", () => {
      expect(guessShelfLifeDays("egg")).toBe(21);
      expect(guessShelfLifeDays("eggs")).toBe(21);
    });
    it("matches bread/toast/buns and returns 5 days", () => {
      expect(guessShelfLifeDays("bread")).toBe(5);
      expect(guessShelfLifeDays("toast")).toBe(5);
      expect(guessShelfLifeDays("bun")).toBe(5);
      expect(guessShelfLifeDays("buns")).toBe(5);
    });
    it("matches lettuce/spinach/salad and returns 5 days", () => {
      expect(guessShelfLifeDays("lettuce")).toBe(5);
      expect(guessShelfLifeDays("spinach")).toBe(5);
      expect(guessShelfLifeDays("salad")).toBe(5);
    });
    it("matches banana(s) and returns 5 days", () => {
      expect(guessShelfLifeDays("banana")).toBe(5);
      expect(guessShelfLifeDays("bananas")).toBe(5);
    });
    it("matches apple(s) and returns 21 days", () => {
      expect(guessShelfLifeDays("apple")).toBe(21);
      expect(guessShelfLifeDays("apples")).toBe(21);
    });
    it("matches raw meat and returns correct days", () => {
      expect(guessShelfLifeDays("chicken")).toBe(2);
      expect(guessShelfLifeDays("raw chicken")).toBe(2);
      expect(guessShelfLifeDays("beef")).toBe(3);
      expect(guessShelfLifeDays("raw beef")).toBe(3);
      expect(guessShelfLifeDays("fish")).toBe(2);
      expect(guessShelfLifeDays("salmon")).toBe(2);
      expect(guessShelfLifeDays("tuna")).toBe(2);
    });
    it("matches rice/pasta and returns 365 days", () => {
      expect(guessShelfLifeDays("rice")).toBe(365);
      expect(guessShelfLifeDays("pasta")).toBe(365);
    });
    it("matches cereal and returns 180 days", () => {
      expect(guessShelfLifeDays("cereal")).toBe(180);
    });
    it("returns null for unknown item", () => {
      expect(guessShelfLifeDays("unknown item")).toBeNull();
      expect(guessShelfLifeDays("random food")).toBeNull();
    });
    it("uses first matching rule when multiple could apply", () => {
      expect(guessShelfLifeDays("chicken")).toBe(2);
    });
    it("uses word boundary so substrings do not match", () => {
      expect(guessShelfLifeDays("milkshake")).toBeNull();
      expect(guessShelfLifeDays("eggshell")).toBeNull();
    });
  });

  describe("addDays", () => {
    it("adds positive days correctly", () => {
      const d = new Date("2025-02-19");
      expect(addDays(d, 1)).toEqual(new Date("2025-02-20"));
      expect(addDays(d, 7)).toEqual(new Date("2025-02-26"));
      expect(addDays(d, 10)).toEqual(new Date("2025-03-01"));
    });
    it("subtracts when days is negative", () => {
      const d = new Date("2025-02-19");
      expect(addDays(d, -1)).toEqual(new Date("2025-02-18"));
    });
    it("does not mutate the original date", () => {
      const d = new Date("2025-02-19");
      addDays(d, 5);
      expect(d).toEqual(new Date("2025-02-19"));
    });
    it("handles month boundary", () => {
      const d = new Date("2025-01-31");
      expect(addDays(d, 1)).toEqual(new Date("2025-02-01"));
    });
    it("handles year boundary", () => {
      const d = new Date("2025-12-31");
      expect(addDays(d, 1)).toEqual(new Date("2026-01-01"));
    });
    it("returns same calendar date when adding 0 days (no mutation)", () => {
      const d = new Date("2025-02-19");
      expect(addDays(d, 0)).toEqual(new Date("2025-02-19"));
      expect(d).toEqual(new Date("2025-02-19"));
    });
  });
});
