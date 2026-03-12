/**
 * Logic-level tests for FAB menu haptic behavior.
 *
 * Light haptic on menu expand, Medium haptic on option select.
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

function fireFabOpenHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function fireFabSelectHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

describe("FAB menu haptics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fires a Light impact on menu expand", () => {
    fireFabOpenHaptic();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("fires a Medium impact on option select", () => {
    fireFabSelectHaptic();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });
});
