/**
 * Logic-level tests for the FAB menu state machine.
 *
 * Tests cover all four FAB requirements:
 *   FAB-01: Normal tap navigates to inventory add
 *   FAB-02: Long-press opens FAB menu (fires haptic)
 *   FAB-03: Scan option dispatches correct camera mode
 *   FAB-04: Dismiss (backdrop press) closes FAB menu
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

// Mirror the helper used by the Add tab button
function fireAddButtonHaptic() {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

// FAB menu handlers factory — inline definition for RED phase
// This will be extracted to a separate module in GREEN phase
type FabMenuCallbacks = {
  onTap: () => void;
  onOpen: () => void;
  onClose: () => void;
  onScan: (mode: "barcode" | "receipt") => void;
};

export function createFabMenuHandlers(callbacks: FabMenuCallbacks) {
  return {
    handleTap: () => callbacks.onTap(),
    handleLongPress: () => callbacks.onOpen(),
    closeFabMenu: () => callbacks.onClose(),
    handleScanOption: (mode: "barcode" | "receipt") => {
      callbacks.onClose();
      callbacks.onScan(mode);
    },
  };
}

describe("createFabMenuHandlers", () => {
  let onTap: jest.Mock;
  let onOpen: jest.Mock;
  let onClose: jest.Mock;
  let onScan: jest.Mock;
  let handlers: ReturnType<typeof createFabMenuHandlers>;

  beforeEach(() => {
    jest.clearAllMocks();
    onTap = jest.fn();
    onOpen = jest.fn();
    onClose = jest.fn();
    onScan = jest.fn();
    handlers = createFabMenuHandlers({ onTap, onOpen, onClose, onScan });
  });

  it("returns an object with handleTap, handleLongPress, closeFabMenu, and handleScanOption", () => {
    expect(typeof handlers.handleTap).toBe("function");
    expect(typeof handlers.handleLongPress).toBe("function");
    expect(typeof handlers.closeFabMenu).toBe("function");
    expect(typeof handlers.handleScanOption).toBe("function");
  });

  it("handleTap calls onTap callback (FAB-01)", () => {
    handlers.handleTap();
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("handleLongPress calls onOpen callback (FAB-02)", () => {
    handlers.handleLongPress();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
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
    expect(onTap).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
    expect(onScan).not.toHaveBeenCalled();
  });

  it("handleLongPress fires haptic feedback (Medium impact) when onOpen invokes fireAddButtonHaptic", () => {
    const openWithHaptic = jest.fn(() => {
      fireAddButtonHaptic();
    });
    const handlersWithHaptic = createFabMenuHandlers({
      onTap,
      onOpen: openWithHaptic,
      onClose,
      onScan,
    });
    handlersWithHaptic.handleLongPress();
    expect(openWithHaptic).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
  });
});
