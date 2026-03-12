/**
 * Logic-level tests for InventoryProvider / useInventory.
 *
 * Uses @testing-library/react-native's renderHook under jest-expo for proper
 * React act() support. No deprecated react-test-renderer.
 */

import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: { hostUri: "127.0.0.1:19000" },
    manifest: { debuggerHost: "127.0.0.1:19000" },
  },
}));

const mockAuthValue: Record<string, any> = {
  activeHouseholdId: "hh-1",
  session: { access_token: "token-123" },
  refreshSession: jest.fn().mockResolvedValue(true),
};

jest.mock("@/context/auth-context", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { refreshSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }) },
  },
}));

jest.mock("@/hooks/use-inventory-realtime", () => ({
  useInventoryRealtime: jest.fn(),
}));

// Defer requiring inventory-context until after globals (like __DEV__) are set.
let InventoryProvider: any;
let useInventory: any;
let API_BASE_URL: string;

beforeAll(() => {
  (global as any).__DEV__ = true;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@/context/inventory-context");
  InventoryProvider = mod.InventoryProvider;
  useInventory = mod.useInventory;
  API_BASE_URL = mod.API_BASE_URL;
});

function renderInventoryProvider() {
  let wrapper: React.ComponentType<{ children: React.ReactNode }> = ({
    children,
  }) => <InventoryProvider>{children}</InventoryProvider>;
  const { result } = renderHook(() => useInventory(), { wrapper });
  return result;
}

describe("InventoryProvider fetchInventory", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).fetch = jest.fn().mockResolvedValue({
      json: async () => ({
        ok: true,
        items: [
          { id: "i1", display_name: "Milk" },
          { id: "i2", display_name: "Bread" },
        ],
      }),
    });
    mockAuthValue.activeHouseholdId = "hh-1";
    mockAuthValue.session = { access_token: "token-123" };
  });

  it("calls backend with auth header and maps display_name to name", async () => {
    const result = renderInventoryProvider();

    await waitFor(() => expect(result.current).toBeTruthy());

    await act(async () => {
      await result.current!.refreshInventory();
    });

    await waitFor(() => {
      expect(result.current!.items).toHaveLength(2);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/households/hh-1/inventory`,
      expect.objectContaining({
        headers: { Authorization: "Bearer token-123" },
      })
    );

    expect(result.current!.items[0]).toEqual(
      expect.objectContaining({ id: "i1", name: "Milk" })
    );
  });

  it("clears items and stops loading when householdId is empty", async () => {
    mockAuthValue.activeHouseholdId = null as any;
    mockAuthValue.session = null as any;

    const result = renderInventoryProvider();

    await waitFor(() => expect(result.current).toBeTruthy());
    await waitFor(() => {
      expect(result.current!.items).toEqual([]);
      expect(result.current!.loading).toBe(false);
    });

    expect(result.current!.householdId).toBe("");
  });
});

describe("InventoryProvider stats helpers", () => {
  it("exposes usable stats invalidation and caching functions", async () => {
    const result = renderInventoryProvider();

    await waitFor(() => expect(result.current).toBeTruthy());

    expect(typeof result.current!.invalidateStats).toBe("function");
    expect(typeof result.current!.setCachedWeeklyStats).toBe("function");

    const stats = {
      consumedCount: 1,
      discardedCount: 0,
      wasteRatio: 0,
      moneySavedEstimate: 0,
      byStatus: {},
      mostWastedCategory: null,
    } as any;

    act(() => {
      result.current!.invalidateStats();
      result.current!.setCachedWeeklyStats(stats, "hh-1", 0);
    });
  });
});
