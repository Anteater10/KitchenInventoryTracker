/**
 * Tests for the ErrorBoundary component.
 *
 * Verifies that uncaught render errors are caught, a user-friendly
 * fallback is shown, and pressing "Try Again" recovers the tree.
 */

// --- mock react-native before any imports ---
jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
  StyleSheet: { create: (s: any) => s },
  SafeAreaView: "SafeAreaView",
  View: "View",
  Text: "Text",
  Pressable: "Pressable",
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { ErrorBoundary } from "@/components/ErrorBoundary";

// Suppress React error boundary console output during tests
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = (...args: unknown[]) => {
    const msg = typeof args[0] === "string" ? args[0] : "";
    if (
      msg.includes("ErrorBoundary") ||
      msg.includes("The above error occurred") ||
      msg.includes("Error: Uncaught") ||
      msg.includes("Test crash") ||
      msg.includes("react-test-renderer is deprecated") ||
      msg.includes("not configured to support act") ||
      msg.includes("recreate this component tree")
    ) {
      return;
    }
    originalConsoleError(...args);
  };
});
afterAll(() => {
  console.error = originalConsoleError;
});

function GoodChild() {
  return React.createElement("Text", null, "Child content");
}

function ThrowingChild(): React.ReactElement {
  throw new Error("Test crash");
}

function getTextContents(root: any): string[] {
  return root
    .findAllByType("Text" as any)
    .map((t: any) => t.children?.join("") ?? "");
}

describe("ErrorBoundary", () => {
  it("renders children when no error occurs", () => {
    let tree: any;
    act(() => {
      tree = renderer.create(
        React.createElement(ErrorBoundary, null, React.createElement(GoodChild)),
      );
    });
    const texts = getTextContents(tree!.root);
    expect(texts).toContain("Child content");
  });

  it("renders fallback UI when a child component throws", () => {
    let tree: any;
    act(() => {
      tree = renderer.create(
        React.createElement(
          ErrorBoundary,
          null,
          React.createElement(ThrowingChild),
        ),
      );
    });
    const texts = getTextContents(tree!.root);
    expect(texts).toContain("Something went wrong");
    expect(texts).toContain(
      "The app ran into an unexpected problem. Please try again.",
    );
    expect(texts).toContain("Try Again");
  });

  it("recovers when Try Again is pressed", () => {
    let shouldThrow = true;

    function ConditionalThrower(): React.ReactElement {
      if (shouldThrow) throw new Error("Test crash");
      return React.createElement("Text", null, "Recovered");
    }

    let tree: any;
    act(() => {
      tree = renderer.create(
        React.createElement(
          ErrorBoundary,
          null,
          React.createElement(ConditionalThrower),
        ),
      );
    });

    // Verify fallback is shown
    let texts = getTextContents(tree!.root);
    expect(texts).toContain("Something went wrong");

    // Fix the throw, press retry
    shouldThrow = false;
    const retryButton = tree!.root.findByProps({ testID: "error-boundary-retry" });
    act(() => {
      retryButton.props.onPress();
    });

    // Verify recovery
    texts = getTextContents(tree!.root);
    expect(texts).toContain("Recovered");
    expect(texts).not.toContain("Something went wrong");
  });
});
