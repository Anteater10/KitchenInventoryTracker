/**
 * Logic-level tests for AuthProvider / useAuth.
 *
 * Uses @testing-library/react-native's renderHook under jest-expo for proper
 * React act() support. No deprecated react-test-renderer.
 */

import React from "react";
import { renderHook, waitFor } from "@testing-library/react-native";

import { AuthProvider, useAuth } from "@/context/auth-context";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

jest.mock("expo-web-browser", () => ({
  __esModule: true,
  openAuthSessionAsync: jest.fn(),
}));

jest.mock("expo-linking", () => ({
  __esModule: true,
  createURL: jest.fn(() => "myapp://auth-callback"),
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock("@/lib/supabase", () => {
  const mockSupabaseAuth = {
    getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
    signInWithPassword: jest.fn(),
    signInWithOtp: jest.fn(),
    verifyOtp: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    onAuthStateChange: jest.fn().mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    }),
  };

  const mockSupabaseFrom = jest.fn();

  return {
    __esModule: true,
    supabase: {
      auth: mockSupabaseAuth,
      from: mockSupabaseFrom,
    },
    mockSupabaseAuth,
    mockSupabaseFrom,
  };
});

const { mockSupabaseAuth } = jest.requireMock("@/lib/supabase") as {
  mockSupabaseAuth: {
    getSession: jest.Mock;
    signInWithPassword: jest.Mock;
    signInWithOtp: jest.Mock;
    verifyOtp: jest.Mock;
    signUp: jest.Mock;
    signOut: jest.Mock;
    onAuthStateChange: jest.Mock;
  };
};

function renderAuthProvider() {
  const { result } = renderHook(() => useAuth(), {
    wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
  });
  return result;
}

describe("AuthProvider signIn", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabaseAuth.getSession.mockResolvedValue({ data: { session: null } });
  });

  it("returns error message string when signInWithPassword fails", async () => {
    mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({
      error: { message: "Invalid login" },
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const signInResult = await result.current!.signIn("user@example.com", "password123");

    expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
    });
    expect(signInResult).toBe("Invalid login");
  });

  it("returns null when signInWithPassword succeeds", async () => {
    mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({
      error: null,
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const signInResult = await result.current!.signIn("user@example.com", "password123");

    expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(signInResult).toBeNull();
  });
});

describe("AuthProvider signUp", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabaseAuth.getSession.mockResolvedValue({ data: { session: null } });
  });

  it("propagates error and sets needsEmailConfirm=false when signUp fails", async () => {
    mockSupabaseAuth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "Email already registered" },
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const signUpResult = await result.current!.signUp(
      "user@example.com",
      "password123",
      "Jane Doe"
    );

    expect(mockSupabaseAuth.signUp).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
      options: { data: { display_name: "Jane Doe" } },
    });
    expect(signUpResult).toEqual({
      error: "Email already registered",
      needsEmailConfirm: false,
    });
  });

  it("returns needsEmailConfirm=true when signUp succeeds without session", async () => {
    mockSupabaseAuth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const signUpResult = await result.current!.signUp(
      "user@example.com",
      "password123",
      "Jane Doe"
    );

    expect(mockSupabaseAuth.signUp).toHaveBeenCalledTimes(1);
    expect(signUpResult).toEqual({
      error: null,
      needsEmailConfirm: true,
    });
  });
});

describe("AuthProvider email OTP", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabaseAuth.getSession.mockResolvedValue({ data: { session: null } });
  });

  it("returns error message when signInWithOtp fails", async () => {
    mockSupabaseAuth.signInWithOtp.mockResolvedValueOnce({
      error: { message: "Unable to send one-time code" },
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const otpResult = await result.current!.sendEmailOtp("user@example.com");

    expect(mockSupabaseAuth.signInWithOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      options: { shouldCreateUser: false },
    });
    expect(otpResult).toBe("Unable to send one-time code");
  });

  it("returns null when signInWithOtp succeeds", async () => {
    mockSupabaseAuth.signInWithOtp.mockResolvedValueOnce({
      error: null,
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const otpResult = await result.current!.sendEmailOtp("user@example.com");

    expect(mockSupabaseAuth.signInWithOtp).toHaveBeenCalledTimes(1);
    expect(otpResult).toBeNull();
  });

  it("returns error message when verifyOtp fails", async () => {
    mockSupabaseAuth.verifyOtp.mockResolvedValueOnce({
      error: { message: "Invalid one-time code" },
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const otpResult = await result.current!.signInWithEmailOtp("user@example.com", "12345678");

    expect(mockSupabaseAuth.verifyOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      token: "12345678",
      type: "email",
    });
    expect(otpResult).toBe("Invalid one-time code");
  });

  it("returns null when verifyOtp succeeds", async () => {
    mockSupabaseAuth.verifyOtp.mockResolvedValueOnce({
      error: null,
    });

    const result = renderAuthProvider();
    await waitFor(() => expect(result.current).toBeTruthy());

    const otpResult = await result.current!.signInWithEmailOtp("user@example.com", "12345678");

    expect(mockSupabaseAuth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(otpResult).toBeNull();
  });
});
