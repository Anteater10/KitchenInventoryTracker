/**
 * Rendered tests for the Signup screen.
 *
 * Run with:
 *   cd mobile
 *   npx jest --config jest.render.config.js -- SignupScreen.rendered.test.tsx
 */

import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const mockSignUp = jest.fn();
jest.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    signUp: mockSignUp,
  }),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("@/context/settings-context", () => {
  const mockSettings = {
    warningBuffer: 3,
    setWarningBuffer: jest.fn(),
    notificationsEnabled: true,
    setNotificationsEnabled: jest.fn(),
    notificationTime: "08:00",
    setNotificationTime: jest.fn(),
    themePreference: "system",
    setThemePreference: jest.fn(),
    refreshSettings: jest.fn(),
  };
  return {
    useSettings: () => mockSettings,
    SettingsProvider: ({ children }: any) => children,
  };
});

import SignupScreen from "@/app/(auth)/signup";

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SignupScreen (rendered)", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockReplace.mockReset();
    mockSignUp.mockReset();
  });

  it("does not submit when email or password is missing", () => {
  const { getAllByText, queryByText } = render(<SignupScreen />);

  const signUpButtons = getAllByText("Sign up");
  fireEvent.press(signUpButtons[signUpButtons.length - 1]);

  expect(mockSignUp).not.toHaveBeenCalled();
  expect(queryByText("Enter your email and password.")).toBeNull();
});

  it("calls signUp with trimmed email and display name and shows backend error", async () => {
    mockSignUp.mockResolvedValueOnce({
      error: "Email already registered",
      needsEmailConfirm: false,
    });

    const { getByPlaceholderText, getAllByText, findByText } = render(
      <SignupScreen />,
    );

    fireEvent.changeText(getByPlaceholderText("Jane"), "  Jane Doe  ");
    fireEvent.changeText(
      getByPlaceholderText("you@domain.com"),
      "  user@example.com  ",
    );
    fireEvent.changeText(getByPlaceholderText("••••••••"), "password123");

    const signUpButtons = getAllByText("Sign up");
    fireEvent.press(signUpButtons[signUpButtons.length - 1]);

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledTimes(1);
      expect(mockSignUp).toHaveBeenCalledWith(
        "user@example.com",
        "password123",
        "Jane Doe",
      );
    });

    expect(await findByText("Email already registered")).toBeTruthy();
  });

  it("calls signUp with undefined display name when display name is blank", async () => {
    mockSignUp.mockResolvedValueOnce({
      error: "Email already registered",
      needsEmailConfirm: false,
    });

    const { getByPlaceholderText, getAllByText } = render(<SignupScreen />);

    fireEvent.changeText(getByPlaceholderText("Jane"), "   ");
    fireEvent.changeText(
      getByPlaceholderText("you@domain.com"),
      " user@example.com ",
    );
    fireEvent.changeText(getByPlaceholderText("••••••••"), "password123");

    const signUpButtons = getAllByText("Sign up");
    fireEvent.press(signUpButtons[signUpButtons.length - 1]);

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith(
        "user@example.com",
        "password123",
        undefined,
      );
    });
  });

  it("navigates to confirm-email when needsEmailConfirm is true", async () => {
    mockSignUp.mockResolvedValueOnce({
      error: null,
      needsEmailConfirm: true,
    });

    const { getByPlaceholderText, getAllByText } = render(<SignupScreen />);

    fireEvent.changeText(
      getByPlaceholderText("you@domain.com"),
      "user@example.com",
    );
    fireEvent.changeText(getByPlaceholderText("••••••••"), "password123");

    const signUpButtons = getAllByText("Sign up");
    fireEvent.press(signUpButtons[signUpButtons.length - 1]);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/(auth)/confirm-email",
        params: { email: "user@example.com" },
      });
    });
  });

  it("navigates back to login when the link is pressed", () => {
    const { getByText } = render(<SignupScreen />);

    fireEvent.press(getByText("Back to sign in"));

    expect(mockPush).toHaveBeenCalledWith("/(auth)/login");
  });
});