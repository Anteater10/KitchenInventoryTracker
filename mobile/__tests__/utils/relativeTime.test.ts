import { formatRelativeTime } from "../../utils/relativeTime";

describe("formatRelativeTime", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-03-11T12:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());

  describe("empty / invalid input", () => {
    it("returns empty string for null", () => {
      expect(formatRelativeTime(null)).toBe("");
    });

    it("returns empty string for undefined", () => {
      expect(formatRelativeTime(undefined)).toBe("");
    });

    it("returns empty string for empty string", () => {
      expect(formatRelativeTime("")).toBe("");
    });

    it("returns empty string for an invalid ISO string", () => {
      expect(formatRelativeTime("not-a-date")).toBe("");
    });
  });

  describe("recent times", () => {
    it("returns 'just now' for a timestamp less than 60 seconds ago", () => {
      const thirtySecondsAgo = new Date("2026-03-11T11:59:30Z").toISOString();
      expect(formatRelativeTime(thirtySecondsAgo)).toBe("just now");
    });

    it("returns '1 minute ago' (singular) for exactly 1 minute ago", () => {
      const oneMinuteAgo = new Date("2026-03-11T11:59:00Z").toISOString();
      expect(formatRelativeTime(oneMinuteAgo)).toBe("1 minute ago");
    });

    it("returns '5 minutes ago' (plural) for 5 minutes ago", () => {
      const fiveMinutesAgo = new Date("2026-03-11T11:55:00Z").toISOString();
      expect(formatRelativeTime(fiveMinutesAgo)).toBe("5 minutes ago");
    });

    it("returns '1 hour ago' (singular) for exactly 1 hour ago", () => {
      const oneHourAgo = new Date("2026-03-11T11:00:00Z").toISOString();
      expect(formatRelativeTime(oneHourAgo)).toBe("1 hour ago");
    });

    it("returns '3 hours ago' (plural) for 3 hours ago", () => {
      const threeHoursAgo = new Date("2026-03-11T09:00:00Z").toISOString();
      expect(formatRelativeTime(threeHoursAgo)).toBe("3 hours ago");
    });
  });

  describe("older times", () => {
    it("returns 'Yesterday' for a timestamp on yesterday's date", () => {
      // Yesterday in UTC is 2026-03-10; use noon to avoid edge cases
      const yesterday = new Date("2026-03-10T12:00:00Z").toISOString();
      expect(formatRelativeTime(yesterday)).toBe("Yesterday");
    });

    it("returns 'Mar 5' for a same-year date more than 1 day ago", () => {
      const marchFifth = new Date("2026-03-05T10:00:00Z").toISOString();
      expect(formatRelativeTime(marchFifth)).toBe("Mar 5");
    });

    it("returns 'Feb 14, 2025' for a different-year date", () => {
      const valentines2025 = new Date("2025-02-14T10:00:00Z").toISOString();
      expect(formatRelativeTime(valentines2025)).toBe("Feb 14, 2025");
    });
  });
});
