/**
 * Tests for ToastProvider / useToast haptic wiring.
 *
 * We do not assert any visual behavior here, only that calling showToast
 * invokes expo-haptics with the expected notification type.
 */

import React, { useEffect } from "react";
import { render } from "@testing-library/react-native";

jest.mock("expo-haptics", () => ({
  NotificationFeedbackType: {
    Success: "success",
    Error: "error",
    Warning: "warning",
  },
  notificationAsync: jest.fn().mockResolvedValue(undefined),
}));

import * as Haptics from "expo-haptics";
import { ToastProvider, useToast } from "@/context/toast-context";

function FireToastOnMount({ type }: { type: "success" | "error" | "info" }) {
  const { showToast } = useToast();
  useEffect(() => {
    showToast("Hello", type);
  }, [showToast, type]);
  return null;
}

describe("ToastProvider haptics integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fires success haptic for success toasts", () => {
    render(
      <ToastProvider>
        <FireToastOnMount type="success" />
      </ToastProvider>,
    );

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("fires error haptic for error toasts", () => {
    render(
      <ToastProvider>
        <FireToastOnMount type="error" />
      </ToastProvider>,
    );

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("fires warning haptic for info toasts", () => {
    render(
      <ToastProvider>
        <FireToastOnMount type="info" />
      </ToastProvider>,
    );

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });
});

