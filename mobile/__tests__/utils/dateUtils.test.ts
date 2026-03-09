import { parseLocalDate, toISODateLocal, formatLocalDateString } from "@/utils/dateUtils";

describe("parseLocalDate", () => {
  it("parses valid YYYY-MM-DD string to local midnight", () => {
    const d = parseLocalDate("2026-01-15");
    expect(d).not.toBeNull();
    expect(d!.getFullYear()).toBe(2026);
    expect(d!.getMonth()).toBe(0); // January
    expect(d!.getDate()).toBe(15);
  });

  it("returns null for null/undefined/empty", () => {
    expect(parseLocalDate(null)).toBeNull();
    expect(parseLocalDate(undefined)).toBeNull();
    expect(parseLocalDate("")).toBeNull();
  });

  it("returns null for non-string input", () => {
    expect(parseLocalDate(123 as any)).toBeNull();
  });

  it("returns null for invalid format", () => {
    expect(parseLocalDate("01-15-2026")).toBeNull();
    expect(parseLocalDate("2026/01/15")).toBeNull();
    expect(parseLocalDate("not-a-date")).toBeNull();
  });

  it("returns null for invalid calendar date", () => {
    // Feb 30 doesn't exist
    expect(parseLocalDate("2026-02-30")).toBeNull();
    // Month 13 doesn't exist
    expect(parseLocalDate("2026-13-01")).toBeNull();
  });

  it("trims whitespace", () => {
    const d = parseLocalDate("  2026-03-08  ");
    expect(d).not.toBeNull();
    expect(d!.getDate()).toBe(8);
  });
});

describe("toISODateLocal", () => {
  it("formats a Date as YYYY-MM-DD", () => {
    const d = new Date(2026, 0, 5); // Jan 5
    expect(toISODateLocal(d)).toBe("2026-01-05");
  });

  it("pads month and day", () => {
    const d = new Date(2026, 2, 8); // Mar 8
    expect(toISODateLocal(d)).toBe("2026-03-08");
  });
});

describe("formatLocalDateString", () => {
  it("returns formatted string for valid date", () => {
    const result = formatLocalDateString("2026-01-15");
    // toLocaleDateString output varies by locale, just check it's non-empty
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns empty string for null/undefined", () => {
    expect(formatLocalDateString(null)).toBe("");
    expect(formatLocalDateString(undefined)).toBe("");
  });

  it("returns empty string for invalid date", () => {
    expect(formatLocalDateString("not-a-date")).toBe("");
  });
});
