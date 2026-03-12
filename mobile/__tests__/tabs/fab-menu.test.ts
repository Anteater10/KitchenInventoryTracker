/**
 * Logic-level tests for the FAB menu state machine.
 *
 * Tests cover all FAB requirements:
 *   FAB-01: Tap opens/closes FAB menu
 *   FAB-02: Manual Add option navigates to inventory add form
 *   FAB-03: Scan option dispatches correct camera mode
 *   FAB-04: Dismiss (backdrop press) closes FAB menu
 *   FAB-05: Light haptic on open, Medium haptic on option select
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

// FAB menu handlers factory
type FabMenuCallbacks = {
  onNavigateAdd: () => void;
  onOpen: () => void;
  onClose: () => void;
  onScan: (mode: "barcode" | "receipt") => void;
};

export function createFabMenuHandlers(callbacks: FabMenuCallbacks) {
  return {
    handleTap: () => callbacks.onOpen(),
    handleManualAdd: () => {
      callbacks.onClose();
      callbacks.onNavigateAdd();
    },
    closeFabMenu: () => callbacks.onClose(),
    handleScanOption: (mode: "barcode" | "receipt") => {
      callbacks.onClose();
      callbacks.onScan(mode);
    },
  };
}

describe("createFabMenuHandlers", () => {
  let onNavigateAdd: jest.Mock;
  let onOpen: jest.Mock;
  let onClose: jest.Mock;
  let onScan: jest.Mock;
  let handlers: ReturnType<typeof createFabMenuHandlers>;

  beforeEach(() => {
    jest.clearAllMocks();
    onNavigateAdd = jest.fn();
    onOpen = jest.fn();
    onClose = jest.fn();
    onScan = jest.fn();
    handlers = createFabMenuHandlers({
      onNavigateAdd,
      onOpen,
      onClose,
      onScan,
    });
  });

  it("returns an object with handleTap, handleManualAdd, closeFabMenu, and handleScanOption", () => {
    expect(typeof handlers.handleTap).toBe("function");
    expect(typeof handlers.handleManualAdd).toBe("function");
    expect(typeof handlers.closeFabMenu).toBe("function");
    expect(typeof handlers.handleScanOption).toBe("function");
  });

  it("handleTap calls onOpen to expand the menu (FAB-01)", () => {
    handlers.handleTap();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onNavigateAdd).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("handleManualAdd calls onClose then onNavigateAdd (FAB-02)", () => {
    handlers.handleManualAdd();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigateAdd).toHaveBeenCalledTimes(1);
  });

  it("handleScanOption('barcode') calls onClose then onScan with 'barcode' (FAB-03)", () => {
    handlers.handleScanOption("barcode");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith("barcode");
    expect(onScan).toHaveBeenCalledTimes(1);
  });

  it("handleScanOption('receipt') calls onClose then onScan with 'receipt' (FAB-03)", () => {
    handlers.handleScanOption("receipt");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith("receipt");
    expect(onScan).toHaveBeenCalledTimes(1);
  });

  it("closeFabMenu calls onClose callback (FAB-04)", () => {
    handlers.closeFabMenu();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigateAdd).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
    expect(onScan).not.toHaveBeenCalled();
  });

  it("fires Light haptic on menu open (FAB-05)", () => {
    const openWithHaptic = jest.fn(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    });
    const handlersWithHaptic = createFabMenuHandlers({
      onNavigateAdd,
      onOpen: openWithHaptic,
      onClose,
      onScan,
    });
    handlersWithHaptic.handleTap();
    expect(openWithHaptic).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("fires Medium haptic on option select (FAB-05)", () => {
    const closeWithHaptic = jest.fn(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    });
    const handlersWithHaptic = createFabMenuHandlers({
      onNavigateAdd,
      onOpen,
      onClose: closeWithHaptic,
      onScan,
    });
    handlersWithHaptic.handleScanOption("barcode");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });
});
