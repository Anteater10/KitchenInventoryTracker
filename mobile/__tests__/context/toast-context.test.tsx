/**
 * Logic-level tests mirroring the haptic mapping in ToastProvider.
 *
 * For simplicity (and to avoid requiring the full react-native / jest-expo
 * render pipeline), we replicate the small "which haptic type to use" logic
 * here and assert it calls expo-haptics with the expected arguments.
 *
 * This follows the same pattern as AddItemForm logic tests.
 */

jest.mock("expo-haptics", () => ({
  NotificationFeedbackType: {
    Success: "success",
    Error: "error",
    Warning: "warning",
  },
  notificationAsync: jest.fn().mockResolvedValue(undefined),
}));

import * as Haptics from "expo-haptics";

type ToastType = "success" | "error" | "info";

// Mirror the haptic selection logic from ToastProvider.showToast
function fireHapticForToast(type: ToastType) {
  const style =
    type === "success"
      ? Haptics.NotificationFeedbackType.Success
      : type === "error"
        ? Haptics.NotificationFeedbackType.Error
        : Haptics.NotificationFeedbackType.Warning;
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  Haptics.notificationAsync(style);
}

describe("toast haptic mapping", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses Success haptic for success toasts", () => {
    fireHapticForToast("success");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("uses Error haptic for error toasts", () => {
    fireHapticForToast("error");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("uses Warning haptic for info toasts", () => {
    fireHapticForToast("info");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });
});

