// mobile/context/inventory-context.tsx
import React, { createContext, useContext, useMemo, useState, useEffect } from "react";
import type { Item } from "@/types/item";
import { Platform } from "react-native";

// Backend Config
const DEV_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
export const API_BASE_URL = __DEV__ ? DEV_URL : 'https://your-production-url.fly.dev';

type InventoryCtx = {
  householdId: string;
  items: Item[];
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (itemId: string) => void;
  loading: boolean;
};

const Ctx = createContext<InventoryCtx | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const TEST_HOUSEHOLD_ID = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee";

  const [householdId] = useState(TEST_HOUSEHOLD_ID);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch inventory on mount
  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/households/${householdId}/inventory`);
      const data = await response.json();
      if (data.ok) {
        const mappedItems = data.items.map((it: any) => ({
          ...it,
          name: it.display_name,
        }));
        setItems(mappedItems);
      }
    } catch (error) {
      console.error("Fetch error:", error);
      // Fallback to empty array if fetch fails
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const value = useMemo<InventoryCtx>(
    () => ({
      householdId,
      items,
      loading,
      addItem: (item) => setItems((prev) => [...prev, item]),
      updateItem: (next) =>
        setItems((prev) => prev.map((it) => (it.id === next.id ? next : it))),
      deleteItem: (itemId) => setItems((prev) => prev.filter((it) => it.id !== itemId)),
    }),
    [householdId, items, loading]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInventory() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useInventory must be used within InventoryProvider");
  return v;
}
