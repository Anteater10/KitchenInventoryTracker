import { authFetch } from "@/utils/auth-fetch";

// Mock supabase
const mockRefreshSession = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      get refreshSession() {
        return mockRefreshSession;
      },
    },
  },
}));

// Mock global fetch
const mockFetch = jest.fn();
(global as any).fetch = mockFetch;

describe("authFetch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes through non-401 responses without refreshing", async () => {
    const okResponse = { status: 200, json: async () => ({ ok: true }) };
    mockFetch.mockResolvedValueOnce(okResponse);

    const result = await authFetch(
      "https://api.example.com/test",
      undefined,
      "valid-token",
      jest.fn(),
    );

    expect(result).toBe(okResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it("includes Authorization header when token is provided", async () => {
    mockFetch.mockResolvedValueOnce({ status: 200 });

    await authFetch("https://api.example.com/test", undefined, "my-token", jest.fn());

    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.example.com/test",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer my-token",
        }),
      }),
    );
  });

  it("retries with new token on 401 when refresh succeeds", async () => {
    const unauthorizedResponse = { status: 401 };
    const retryResponse = { status: 200, json: async () => ({ ok: true }) };

    mockFetch
      .mockResolvedValueOnce(unauthorizedResponse)
      .mockResolvedValueOnce(retryResponse);

    mockRefreshSession.mockResolvedValueOnce({
      data: { session: { access_token: "new-token" } },
      error: null,
    });

    const onExpired = jest.fn();
    const result = await authFetch(
      "https://api.example.com/test",
      undefined,
      "expired-token",
      onExpired,
    );

    expect(result).toBe(retryResponse);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(onExpired).not.toHaveBeenCalled();

    // Verify retry used the new token
    const retryCall = mockFetch.mock.calls[1];
    expect(retryCall[1].headers.Authorization).toBe("Bearer new-token");
  });

  it("calls onSessionExpired when refresh fails", async () => {
    const unauthorizedResponse = { status: 401 };
    mockFetch.mockResolvedValueOnce(unauthorizedResponse);

    mockRefreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "Token expired" },
    });

    const onExpired = jest.fn();
    const result = await authFetch(
      "https://api.example.com/test",
      undefined,
      "expired-token",
      onExpired,
    );

    expect(result).toBe(unauthorizedResponse);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1); // No retry
  });

  it("calls onSessionExpired when refresh returns no session", async () => {
    mockFetch.mockResolvedValueOnce({ status: 401 });
    mockRefreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    const onExpired = jest.fn();
    await authFetch("https://api.example.com/test", undefined, "bad-token", onExpired);

    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it("preserves custom headers and options on retry", async () => {
    mockFetch
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 200 });

    mockRefreshSession.mockResolvedValueOnce({
      data: { session: { access_token: "refreshed" } },
      error: null,
    });

    await authFetch(
      "https://api.example.com/test",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"key":"val"}',
      },
      "old-token",
      jest.fn(),
    );

    const retryCall = mockFetch.mock.calls[1];
    expect(retryCall[1].method).toBe("POST");
    expect(retryCall[1].body).toBe('{"key":"val"}');
    expect(retryCall[1].headers["Content-Type"]).toBe("application/json");
    expect(retryCall[1].headers.Authorization).toBe("Bearer refreshed");
  });
});
