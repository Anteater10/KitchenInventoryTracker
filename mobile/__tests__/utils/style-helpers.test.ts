import { STATUS_COLORS, getScoreStyle } from "../../utils/style-helpers";

describe("STATUS_COLORS", () => {
  it("has entries for all expected status keys", () => {
    const keys = Object.keys(STATUS_COLORS);
    expect(keys).toEqual(
      expect.arrayContaining(["GOOD", "GOOD_TO_GO", "SOON", "IMMEDIATE", "EXPIRED", "UNKNOWN"]),
    );
    expect(keys).toHaveLength(6);
  });

  it("each entry has bg, border, text, pill properties", () => {
    for (const [, theme] of Object.entries(STATUS_COLORS)) {
      expect(theme).toHaveProperty("bg");
      expect(theme).toHaveProperty("border");
      expect(theme).toHaveProperty("text");
      expect(theme).toHaveProperty("pill");
    }
  });

  it("GOOD and GOOD_TO_GO share identical colors", () => {
    expect(STATUS_COLORS.GOOD).toEqual(STATUS_COLORS.GOOD_TO_GO);
  });
});

describe("getScoreStyle", () => {
  it("returns GOOD colors for score >= 75", () => {
    expect(getScoreStyle(75)).toEqual(STATUS_COLORS.GOOD);
    expect(getScoreStyle(100)).toEqual(STATUS_COLORS.GOOD);
    expect(getScoreStyle(99)).toEqual(STATUS_COLORS.GOOD);
  });

  it("returns SOON colors for 50 <= score < 75", () => {
    expect(getScoreStyle(50)).toEqual(STATUS_COLORS.SOON);
    expect(getScoreStyle(74)).toEqual(STATUS_COLORS.SOON);
    expect(getScoreStyle(60)).toEqual(STATUS_COLORS.SOON);
  });

  it("returns IMMEDIATE colors for 25 <= score < 50", () => {
    expect(getScoreStyle(25)).toEqual(STATUS_COLORS.IMMEDIATE);
    expect(getScoreStyle(49)).toEqual(STATUS_COLORS.IMMEDIATE);
    expect(getScoreStyle(30)).toEqual(STATUS_COLORS.IMMEDIATE);
  });

  it("returns UNKNOWN colors for score < 25", () => {
    expect(getScoreStyle(0)).toEqual(STATUS_COLORS.UNKNOWN);
    expect(getScoreStyle(24)).toEqual(STATUS_COLORS.UNKNOWN);
    expect(getScoreStyle(10)).toEqual(STATUS_COLORS.UNKNOWN);
  });
});
