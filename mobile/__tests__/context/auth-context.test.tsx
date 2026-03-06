/**
 * Logic-level tests for AuthProvider / useAuth.
 *
 * These run under the Node jest preset (no React Native environment).
 * We exercise the auth helpers by mounting the provider with react-test-renderer
 * and calling methods off the exposed context.
 */

import React, { useEffect } from "react";
// @ts-ignore: react-test-renderer is only used in tests and is treated as any-typed here.
import TestRenderer, { act } from "react-test-renderer";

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

type AuthCtxValue = ReturnType<typeof useAuth>;

function renderAuthProvider(): AuthCtxValue {
  let latest: AuthCtxValue | null = null;

  function Capture() {
    const ctx = useAuth();
    useEffect(() => {
      latest = ctx;
    }, [ctx]);
    return null;
  }

  act(() => {
    TestRenderer.create(
      <AuthProvider>
        <Capture />
      </AuthProvider>,
    );
  });

  if (!latest) {
    throw new Error("Auth context was not initialized");
  }
  return latest;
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

    const auth = renderAuthProvider();
    const result = await auth.signIn("user@example.com", "password123");

    expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
    });
    expect(result).toBe("Invalid login");
  });

  it("returns null when signInWithPassword succeeds", async () => {
    mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({
      error: null,
    });

    const auth = renderAuthProvider();
    const result = await auth.signIn("user@example.com", "password123");

    expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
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

    const auth = renderAuthProvider();
    const result = await auth.signUp("user@example.com", "password123", "Jane Doe");

    expect(mockSupabaseAuth.signUp).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
      options: { data: { display_name: "Jane Doe" } },
    });
    expect(result).toEqual({
      error: "Email already registered",
      needsEmailConfirm: false,
    });
  });

  it("returns needsEmailConfirm=true when signUp succeeds without session", async () => {
    mockSupabaseAuth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    const auth = renderAuthProvider();
    const result = await auth.signUp("user@example.com", "password123", "Jane Doe");

    expect(mockSupabaseAuth.signUp).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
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

    const auth = renderAuthProvider();
    const result = await auth.sendEmailOtp("user@example.com");

    expect(mockSupabaseAuth.signInWithOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      options: { shouldCreateUser: false },
    });
    expect(result).toBe("Unable to send one-time code");
  });

  it("returns null when signInWithOtp succeeds", async () => {
    mockSupabaseAuth.signInWithOtp.mockResolvedValueOnce({
      error: null,
    });

    const auth = renderAuthProvider();
    const result = await auth.sendEmailOtp("user@example.com");

    expect(mockSupabaseAuth.signInWithOtp).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
  });

  it("returns error message when verifyOtp fails", async () => {
    mockSupabaseAuth.verifyOtp.mockResolvedValueOnce({
      error: { message: "Invalid one-time code" },
    });

    const auth = renderAuthProvider();
    const result = await auth.signInWithEmailOtp("user@example.com", "123456");

    expect(mockSupabaseAuth.verifyOtp).toHaveBeenCalledWith({
      email: "user@example.com",
      token: "123456",
      type: "email",
    });
    expect(result).toBe("Invalid one-time code");
  });

  it("returns null when verifyOtp succeeds", async () => {
    mockSupabaseAuth.verifyOtp.mockResolvedValueOnce({
      error: null,
    });

    const auth = renderAuthProvider();
    const result = await auth.signInWithEmailOtp("user@example.com", "123456");

    expect(mockSupabaseAuth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
  });
});
