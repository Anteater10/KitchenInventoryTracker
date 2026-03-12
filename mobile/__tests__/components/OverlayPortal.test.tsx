/**
 * Tests for OverlayPortal context-based portal system.
 */

// --- mock react-native before any imports ---
jest.mock("react-native", () => ({
  View: "View",
  StyleSheet: { absoluteFill: {} },
}));

import React from "react";

import {
  OverlayPortalProvider,
  useOverlayPortal,
} from "@/components/OverlayPortal";

describe("OverlayPortal exports", () => {
  it("exports OverlayPortalProvider as a component", () => {
    expect(typeof OverlayPortalProvider).toBe("function");
  });

  it("exports useOverlayPortal as a hook", () => {
    expect(typeof useOverlayPortal).toBe("function");
  });
});
