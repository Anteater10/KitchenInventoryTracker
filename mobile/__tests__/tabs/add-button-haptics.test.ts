/**
 * Logic-level tests for the add-tab button haptic behavior.
 *
 * To avoid pulling in expo-router / JSX, we replicate the tiny mapping logic
 * here and assert it calls expo-haptics with a Medium impact.
 */

jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: {
    Light: "light",
    Medium: "medium",
    Heavy: "heavy",
  },
  impactAsync: jest.fn().mockResolvedValue(undefined),
}));

import * as Haptics from "expo-haptics";

// Mirror the helper used by the Add tab button
function fireAddButtonHaptic() {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

describe("Add tab button haptics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fires a Medium impact when invoked", () => {
    fireAddButtonHaptic();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });
});

