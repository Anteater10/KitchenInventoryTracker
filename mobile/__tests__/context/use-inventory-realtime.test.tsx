/**
 * Tests for useInventoryRealtime hook.
 *
 * Runs under jest-expo (jest.render.config.js) since it uses renderHook.
 */

import React from "react";
import { renderHook, act } from "@testing-library/react-native";

// ── Mocks ────────────────────────────────────────────────────────────────────
// Variables referenced inside jest.mock() factory must be prefixed with `mock`.

type OnCallback = (payload: any) => void;

let mockCapturedCallbacks: {
  event: string;
  callback: OnCallback;
}[] = [];
let mockSubscribeCalled = false;

const mockChannel: any = {
  on: jest.fn((_type: string, opts: { event: string }, cb: OnCallback) => {
    mockCapturedCallbacks.push({ event: opts.event, callback: cb });
    return mockChannel;
  }),
  subscribe: jest.fn(() => {
    mockSubscribeCalled = true;
    return mockChannel;
  }),
};

jest.mock("@/lib/supabase", () => ({
  supabase: {
    channel: jest.fn(() => mockChannel),
    removeChannel: jest.fn(),
  },
}));

// Must import after mocks are set up
import { useInventoryRealtime } from "@/hooks/use-inventory-realtime";
import { supabase } from "@/lib/supabase";

// ── Helpers ──────────────────────────────────────────────────────────────────

function fireEvent(event: string, payload: any) {
  const entry = mockCapturedCallbacks.find((c) => c.event === event);
  if (!entry) throw new Error(`No callback registered for event: ${event}`);
  entry.callback(payload);
}

const baseRow = {
  id: "item-1",
  household_id: "hh-1",
  display_name: "Bananas",
  category_id: "cat-1",
  category: "Produce",
  purchase_date: "2026-03-01",
  expiration_date: "2026-03-15",
  quantity: 6,
  unit: "ea",
  status: "active",
};

// ── Tests ────────────────────────────────────────────────────────────────────

describe("useInventoryRealtime", () => {
  let setItems: jest.Mock;
  let invalidateStats: jest.Mock;

  beforeEach(() => {
    mockCapturedCallbacks = [];
    mockSubscribeCalled = false;
    jest.clearAllMocks();

    // Re-wire mockChannel.on after clearAllMocks
    mockChannel.on.mockImplementation(
      (_type: string, opts: { event: string }, cb: OnCallback) => {
        mockCapturedCallbacks.push({ event: opts.event, callback: cb });
        return mockChannel;
      }
    );
    mockChannel.subscribe.mockImplementation(() => {
      mockSubscribeCalled = true;
      return mockChannel;
    });

    setItems = jest.fn((updater) => {
      if (typeof updater === "function") return updater;
      return updater;
    });
    invalidateStats = jest.fn();
  });

  it("creates a channel with the correct name and subscribes", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    expect(supabase.channel).toHaveBeenCalledWith("inventory:hh-1");
    expect(mockSubscribeCalled).toBe(true);
    expect(mockCapturedCallbacks).toHaveLength(3);
    expect(mockCapturedCallbacks.map((c) => c.event)).toEqual([
      "INSERT",
      "UPDATE",
      "DELETE",
    ]);
  });

  it("does not subscribe when householdId is empty", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "",
        setItems,
        invalidateStats,
      })
    );

    expect(supabase.channel).not.toHaveBeenCalled();
  });

  it("INSERT handler appends new active item", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    act(() => {
      fireEvent("INSERT", { new: baseRow });
    });

    expect(setItems).toHaveBeenCalled();
    const updater = setItems.mock.calls[0][0];
    const result = updater([]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Bananas");
    expect(result[0].id).toBe("item-1");
  });

  it("INSERT handler is idempotent (replaces existing item)", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    const existingItem = {
      id: "item-1",
      household_id: "hh-1",
      name: "Bananas",
      category_id: "cat-1",
      category: "Produce",
      purchase_date: "2026-03-01",
      expiration_date: "2026-03-15",
      quantity: 6,
      unit: "ea",
    };

    act(() => {
      fireEvent("INSERT", { new: baseRow });
    });

    const updater = setItems.mock.calls[0][0];
    const result = updater([existingItem]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Bananas");
  });

  it("INSERT handler skips non-active items", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    act(() => {
      fireEvent("INSERT", { new: { ...baseRow, status: "consumed" } });
    });

    expect(setItems).not.toHaveBeenCalled();
  });

  it("UPDATE handler replaces existing item", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    const existingItem = {
      id: "item-1",
      household_id: "hh-1",
      name: "Bananas",
      category_id: "cat-1",
      category: "Produce",
      purchase_date: "2026-03-01",
      expiration_date: "2026-03-15",
      quantity: 6,
      unit: "ea",
    };

    act(() => {
      fireEvent("UPDATE", {
        new: { ...baseRow, quantity: 3 },
      });
    });

    const updater = setItems.mock.calls[0][0];
    const result = updater([existingItem]);
    expect(result).toHaveLength(1);
    expect(result[0].quantity).toBe(3);
  });

  it("UPDATE handler removes item when status changes to consumed", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    const existingItem = {
      id: "item-1",
      household_id: "hh-1",
      name: "Bananas",
      category_id: "cat-1",
      category: "Produce",
      purchase_date: "2026-03-01",
      expiration_date: "2026-03-15",
      quantity: 6,
      unit: "ea",
    };

    act(() => {
      fireEvent("UPDATE", {
        new: { ...baseRow, status: "consumed" },
      });
    });

    const updater = setItems.mock.calls[0][0];
    const result = updater([existingItem]);
    expect(result).toHaveLength(0);
    expect(invalidateStats).toHaveBeenCalled();
  });

  it("DELETE handler removes item by id", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    const existingItem = {
      id: "item-1",
      household_id: "hh-1",
      name: "Bananas",
      category_id: "cat-1",
      category: "Produce",
      purchase_date: "2026-03-01",
      expiration_date: "2026-03-15",
      quantity: 6,
      unit: "ea",
    };

    act(() => {
      fireEvent("DELETE", { old: { id: "item-1" } });
    });

    const updater = setItems.mock.calls[0][0];
    const result = updater([existingItem]);
    expect(result).toHaveLength(0);
  });

  it("DELETE handler ignores payload without id", () => {
    renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    act(() => {
      fireEvent("DELETE", { old: {} });
    });

    expect(setItems).not.toHaveBeenCalled();
  });

  it("cleans up channel on unmount", () => {
    const { unmount } = renderHook(() =>
      useInventoryRealtime({
        householdId: "hh-1",
        setItems,
        invalidateStats,
      })
    );

    unmount();

    expect(supabase.removeChannel).toHaveBeenCalledWith(mockChannel);
  });
});
