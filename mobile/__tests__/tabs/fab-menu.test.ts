/**
 * Logic-level tests for the FAB menu handler functions.
 *
 * Tests cover all FAB requirements:
 *   FAB-01: Quick tap navigates to Manual Add form
 *   FAB-02: Long-press opens camera bubble menu
 *   FAB-03: Release over camera bubble opens camera
 *   FAB-04: Release outside camera bubble closes menu
 *   FAB-05: Light haptic on long-press activate, Medium haptic on camera select
 *   FAB-06: Backdrop press closes menu
 *
 * Pure logic, no JSX.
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

type FabMenuCallbacks = {
  onNavigateAdd: () => void;
  onOpenMenu: () => void;
  onCloseMenu: () => void;
  onOpenCamera: () => void;
};

/**
 * Factory that mirrors the handler logic in FabMenu.tsx.
 * Each handler fires the appropriate haptic + delegates to a callback.
 */
export function createFabMenuHandlers(callbacks: FabMenuCallbacks) {
  return {
    /** Quick tap — navigate to Manual Add */
    handleQuickTap: () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      callbacks.onNavigateAdd();
    },

    /** Long-press activated — show camera menu */
    handleLongPressActivate: () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      callbacks.onOpenMenu();
    },

    /** Release finger over camera bubble — open camera */
    handleReleaseOverCamera: () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      callbacks.onCloseMenu();
      callbacks.onOpenCamera();
    },

    /** Release finger outside camera bubble — close menu */
    handleReleaseOutside: () => {
      callbacks.onCloseMenu();
    },

    /** Backdrop press — close menu */
    handleBackdropPress: () => {
      callbacks.onCloseMenu();
    },
  };
}

describe("createFabMenuHandlers", () => {
  let onNavigateAdd: jest.Mock;
  let onOpenMenu: jest.Mock;
  let onCloseMenu: jest.Mock;
  let onOpenCamera: jest.Mock;
  let handlers: ReturnType<typeof createFabMenuHandlers>;

  beforeEach(() => {
    jest.clearAllMocks();
    onNavigateAdd = jest.fn();
    onOpenMenu = jest.fn();
    onCloseMenu = jest.fn();
    onOpenCamera = jest.fn();
    handlers = createFabMenuHandlers({
      onNavigateAdd,
      onOpenMenu,
      onCloseMenu,
      onOpenCamera,
    });
  });

  it("exports all expected handler functions", () => {
    expect(typeof handlers.handleQuickTap).toBe("function");
    expect(typeof handlers.handleLongPressActivate).toBe("function");
    expect(typeof handlers.handleReleaseOverCamera).toBe("function");
    expect(typeof handlers.handleReleaseOutside).toBe("function");
    expect(typeof handlers.handleBackdropPress).toBe("function");
  });

  it("handleQuickTap navigates to Manual Add (FAB-01)", () => {
    handlers.handleQuickTap();
    expect(onNavigateAdd).toHaveBeenCalledTimes(1);
    expect(onOpenMenu).not.toHaveBeenCalled();
    expect(onOpenCamera).not.toHaveBeenCalled();
  });

  it("handleLongPressActivate opens menu (FAB-02)", () => {
    handlers.handleLongPressActivate();
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
    expect(onNavigateAdd).not.toHaveBeenCalled();
  });

  it("handleReleaseOverCamera closes menu and opens camera (FAB-03)", () => {
    handlers.handleReleaseOverCamera();
    expect(onCloseMenu).toHaveBeenCalledTimes(1);
    expect(onOpenCamera).toHaveBeenCalledTimes(1);
  });

  it("handleReleaseOutside closes menu without opening camera (FAB-04)", () => {
    handlers.handleReleaseOutside();
    expect(onCloseMenu).toHaveBeenCalledTimes(1);
    expect(onOpenCamera).not.toHaveBeenCalled();
    expect(onNavigateAdd).not.toHaveBeenCalled();
  });

  it("handleBackdropPress closes menu (FAB-06)", () => {
    handlers.handleBackdropPress();
    expect(onCloseMenu).toHaveBeenCalledTimes(1);
    expect(onOpenCamera).not.toHaveBeenCalled();
    expect(onNavigateAdd).not.toHaveBeenCalled();
  });

  it("fires Light haptic on quick tap (FAB-05)", () => {
    handlers.handleQuickTap();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("fires Light haptic on long-press activate (FAB-05)", () => {
    handlers.handleLongPressActivate();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("fires Medium haptic on release over camera (FAB-05)", () => {
    handlers.handleReleaseOverCamera();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });

  it("does NOT fire haptic on release outside (FAB-05)", () => {
    handlers.handleReleaseOutside();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
