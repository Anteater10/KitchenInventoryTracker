import {
  calculateDaysToExpiration,
  getExpirationStatus,
  getExpirationStatusFromDate,
} from "../../utils/expiration";

describe("expiration utils", () => {
  describe("calculateDaysToExpiration", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date("2025-02-19T12:00:00Z"));
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it("returns null for undefined", () => {
      expect(calculateDaysToExpiration(undefined)).toBeNull();
    });
    it("returns null for null", () => {
      expect(calculateDaysToExpiration(null)).toBeNull();
    });
    it("returns null for empty string", () => {
      expect(calculateDaysToExpiration("")).toBeNull();
    });
    it("returns null for invalid date string", () => {
      expect(calculateDaysToExpiration("not-a-date")).toBeNull();
    });
    it("returns 0 when expiration is today", () => {
      expect(calculateDaysToExpiration("2025-02-19T23:59:59Z")).toBe(0);
    });
    it("returns positive days when expiration is in the future", () => {
      expect(calculateDaysToExpiration("2025-02-22")).toBe(3);
      expect(calculateDaysToExpiration("2025-02-26")).toBe(7);
    });
    it("returns negative days when expiration is in the past", () => {
      expect(calculateDaysToExpiration("2025-02-18")).toBe(-1);
      expect(calculateDaysToExpiration("2025-02-10")).toBe(-9);
    });
    it("rounds up partial days to next full day", () => {
      expect(calculateDaysToExpiration("2025-02-20T00:00:01Z")).toBe(1);
    });
    it("returns 1 for expiration at midnight of next day (not 0)", () => {
      expect(calculateDaysToExpiration("2025-02-20T00:00:00Z")).toBe(1);
    });
  });

  describe("getExpirationStatus", () => {
    it("returns EXPIRED for negative days", () => {
      expect(getExpirationStatus(-1)).toBe("EXPIRED");
      expect(getExpirationStatus(-10)).toBe("EXPIRED");
    });
    it("returns IMMEDIATE for 0–3 days", () => {
      expect(getExpirationStatus(0)).toBe("IMMEDIATE");
      expect(getExpirationStatus(1)).toBe("IMMEDIATE");
      expect(getExpirationStatus(3)).toBe("IMMEDIATE");
    });
    it("returns SOON for 4–7 days", () => {
      expect(getExpirationStatus(4)).toBe("SOON");
      expect(getExpirationStatus(7)).toBe("SOON");
    });
    it("returns GOOD_TO_GO for more than 7 days", () => {
      expect(getExpirationStatus(8)).toBe("GOOD_TO_GO");
      expect(getExpirationStatus(100)).toBe("GOOD_TO_GO");
    });
    it("boundary: 3 is IMMEDIATE, 4 is SOON", () => {
      expect(getExpirationStatus(3)).toBe("IMMEDIATE");
      expect(getExpirationStatus(4)).toBe("SOON");
    });
    it("boundary: 7 is SOON, 8 is GOOD_TO_GO", () => {
      expect(getExpirationStatus(7)).toBe("SOON");
      expect(getExpirationStatus(8)).toBe("GOOD_TO_GO");
    });
  });

  describe("getExpirationStatusFromDate", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date("2025-02-19T12:00:00Z"));
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it("returns null for undefined or null date", () => {
      expect(getExpirationStatusFromDate(undefined)).toBeNull();
      expect(getExpirationStatusFromDate(null)).toBeNull();
    });
    it("returns null for invalid date string", () => {
      expect(getExpirationStatusFromDate("invalid")).toBeNull();
    });
    it("returns EXPIRED for past date", () => {
      expect(getExpirationStatusFromDate("2025-02-18")).toBe("EXPIRED");
    });
    it("returns IMMEDIATE for 0–3 days from today", () => {
      expect(getExpirationStatusFromDate("2025-02-19")).toBe("IMMEDIATE");
      expect(getExpirationStatusFromDate("2025-02-22")).toBe("IMMEDIATE");
    });
    it("returns SOON for 4–7 days from today", () => {
      expect(getExpirationStatusFromDate("2025-02-23")).toBe("SOON");
      expect(getExpirationStatusFromDate("2025-02-26")).toBe("SOON");
    });
    it("returns GOOD_TO_GO for more than 7 days", () => {
      expect(getExpirationStatusFromDate("2025-02-27")).toBe("GOOD_TO_GO");
    });
  });
});
