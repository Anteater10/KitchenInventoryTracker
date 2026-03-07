/**
 * Rendered tests for the Login screen.
 *
 * Run with:
 *   cd mobile
 *   npx jest --config jest.render.config.js -- LoginScreen.rendered.test.tsx
 */

import React from "react";
import { render, fireEvent, waitFor, act } from "@testing-library/react-native";

// ---------------------------------------------------------------------------
// Mocks (MUST be before importing the screen)
// ---------------------------------------------------------------------------

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockSignIn = jest.fn();
const mockSendEmailOtp = jest.fn();
const mockSignInWithEmailOtp = jest.fn();
const mockSignInWithGoogle = jest.fn();
jest.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    sendEmailOtp: mockSendEmailOtp,
    signInWithEmailOtp: mockSignInWithEmailOtp,
    signInWithGoogle: mockSignInWithGoogle,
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

// Import after mocks
import LoginScreen from "@/app/(auth)/login";

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("LoginScreen (rendered)", () => {
  beforeEach(() => {
    jest.useRealTimers();
    mockPush.mockReset();
    mockSignIn.mockReset();
    mockSendEmailOtp.mockReset();
    mockSignInWithEmailOtp.mockReset();
    mockSignInWithGoogle.mockReset();
  });

  it("does not submit when email or password is missing", () => {
  const { getAllByText, queryByText } = render(<LoginScreen />);

  const signInButtons = getAllByText("Sign in");
  fireEvent.press(signInButtons[signInButtons.length - 1]);

  expect(mockSignIn).not.toHaveBeenCalled();
  expect(queryByText("Enter your email and password.")).toBeNull();
});

  it("calls signIn with trimmed email and shows backend error message", async () => {
    mockSignIn.mockResolvedValueOnce("Invalid login");

    const { getByPlaceholderText, getAllByText, findByText } = render(<LoginScreen />);

    fireEvent.changeText(getByPlaceholderText("you@domain.com"), "  user@example.com  ");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "password123");

    const signInButtons = getAllByText("Sign in");
    fireEvent.press(signInButtons[signInButtons.length - 1]);

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledTimes(1);
      expect(mockSignIn).toHaveBeenCalledWith("user@example.com", "password123");
    });

    expect(await findByText("Invalid login")).toBeTruthy();
  });

  it("navigates to signup when the link is pressed", () => {
    const { getByText } = render(<LoginScreen />);

    fireEvent.press(getByText("Create an account"));

    expect(mockPush).toHaveBeenCalledWith("/(auth)/signup");
  });

  it("does not send one-time code when email is missing", () => {
    const { getByText } = render(<LoginScreen />);

    fireEvent.press(getByText("Forgot password?"));

    expect(mockSendEmailOtp).not.toHaveBeenCalled();
  });

  it("hides one-time code section until code email is requested", () => {
    const { queryByPlaceholderText, queryByText } = render(<LoginScreen />);

    expect(queryByPlaceholderText("12345678")).toBeNull();
    expect(queryByText("Sign in with code")).toBeNull();
  });

  it("sends one-time code with trimmed address and shows confirmation", async () => {
    mockSendEmailOtp.mockResolvedValueOnce(null);

    const { getByPlaceholderText, getByText, findByText } = render(<LoginScreen />);

    fireEvent.changeText(getByPlaceholderText("you@domain.com"), "  user@example.com ");
    fireEvent.press(getByText("Forgot password?"));

    await waitFor(() => {
      expect(mockSendEmailOtp).toHaveBeenCalledTimes(1);
      expect(mockSendEmailOtp).toHaveBeenCalledWith("user@example.com");
    });

    expect(await findByText("If the email exists, a one-time code was sent.")).toBeTruthy();
  });

  it("shows the same confirmation when otp send fails", async () => {
    mockSendEmailOtp.mockResolvedValueOnce("User not found");

    const { getByPlaceholderText, getByText, findByText, queryByText } = render(<LoginScreen />);

    fireEvent.changeText(getByPlaceholderText("you@domain.com"), "user@example.com");
    fireEvent.press(getByText("Forgot password?"));

    expect(await findByText("If the email exists, a one-time code was sent.")).toBeTruthy();
    expect(queryByText("User not found")).toBeNull();
  });

  it("submits one-time code login with trimmed email and code", async () => {
    mockSignInWithEmailOtp.mockResolvedValueOnce(null);

    const { getByPlaceholderText, getByText } = render(<LoginScreen />);

    fireEvent.changeText(getByPlaceholderText("you@domain.com"), "  user@example.com ");
    fireEvent.press(getByText("Forgot password?"));
    fireEvent.changeText(getByPlaceholderText("12345678"), " 654321 ");
    fireEvent.press(getByText("Sign in with code"));

    await waitFor(() => {
      expect(mockSignInWithEmailOtp).toHaveBeenCalledTimes(1);
      expect(mockSignInWithEmailOtp).toHaveBeenCalledWith("user@example.com", "654321");
    });
  });

  it("auto-dismisses alert after 5 seconds", async () => {
    jest.useFakeTimers();
    mockSendEmailOtp.mockResolvedValueOnce(null);

    const { getByPlaceholderText, getByText, findByText, queryByText } = render(<LoginScreen />);

    fireEvent.changeText(getByPlaceholderText("you@domain.com"), "user@example.com");
    fireEvent.press(getByText("Forgot password?"));
    expect(await findByText("If the email exists, a one-time code was sent.")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(queryByText("If the email exists, a one-time code was sent.")).toBeNull();
    });
  });
});
