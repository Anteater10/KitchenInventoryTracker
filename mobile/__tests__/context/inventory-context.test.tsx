/**
 * Logic-level tests for InventoryProvider / useInventory.
 *
 * Uses react-test-renderer under the Node jest preset to exercise context
 * behavior without a full React Native environment.
 */

import React, { useEffect } from "react";
// @ts-ignore: react-test-renderer is only used in tests and is treated as any-typed here.
import TestRenderer, { act } from "react-test-renderer";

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

const mockAuthValue = {
  activeHouseholdId: "hh-1",
  session: { access_token: "token-123" },
};

jest.mock("@/context/auth-context", () => ({
  useAuth: () => mockAuthValue,
}));

// Defer requiring inventory-context until after globals (like __DEV__) are set.
type InventoryCtxValue = any;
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

async function renderInventoryProvider(): Promise<InventoryCtxValue> {
  let latest: InventoryCtxValue | null = null;

  function Capture() {
    const ctx = useInventory();
    useEffect(() => {
      latest = ctx;
    }, [ctx]);
    return null;
  }

  await act(async () => {
    TestRenderer.create(
      <InventoryProvider>
        <Capture />
      </InventoryProvider>,
    );
  });

  if (!latest) {
    throw new Error("Inventory context was not initialized");
  }
  return latest;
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
    const inventory = await renderInventoryProvider();

    await act(async () => {
      await inventory.refreshInventory();
    });

    expect(global.fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/households/hh-1/inventory`,
      expect.objectContaining({
        headers: { Authorization: "Bearer token-123" },
      }),
    );

    expect(inventory.items).toHaveLength(2);
    expect(inventory.items[0]).toEqual(
      expect.objectContaining({ id: "i1", name: "Milk" }),
    );
  });

  it("clears items and stops loading when householdId is empty", async () => {
    mockAuthValue.activeHouseholdId = null as any;
    mockAuthValue.session = null as any;

    const inventory = await renderInventoryProvider();

    expect(inventory.householdId).toBe("");
    expect(inventory.items).toEqual([]);
    expect(inventory.loading).toBe(false);
  });
});

describe("InventoryProvider stats helpers", () => {
  it("exposes usable stats invalidation and caching functions", async () => {
    const inventory = await renderInventoryProvider();

    expect(typeof inventory.invalidateStats).toBe("function");
    expect(typeof inventory.setCachedWeeklyStats).toBe("function");

    const stats = {
      consumedCount: 1,
      discardedCount: 0,
      wasteRatio: 0,
      moneySavedEstimate: 0,
      byStatus: {},
      mostWastedCategory: null,
    } as any;

    await act(async () => {
      inventory.invalidateStats();
      inventory.setCachedWeeklyStats(stats, "hh-1", 0);
    });
  });
});

