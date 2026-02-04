import React, { createContext, useContext, useMemo, useState, useEffect } from "react";
import type { Item } from "@/types/item";
import { Platform } from "react-native";

// Backend Config
const COMPUTER_IP = '169.231.156.151'; // IMPORTANT: CHANGE TO YOUR IP

const DEV_URL = __DEV__ 
  ? `http://${COMPUTER_IP}:8000` 
  : 'https://your-production-url.fly.dev';

export const API_BASE_URL = DEV_URL;

type InventoryCtx = {
  householdId: string;
  items: Item[];
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (itemId: string) => void;
  loading: boolean;
  refreshInventory: () => Promise<void>;
};

const Ctx = createContext<InventoryCtx | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const TEST_HOUSEHOLD_ID = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee";

  const [householdId] = useState(TEST_HOUSEHOLD_ID);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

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
      refreshInventory: fetchInventory,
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
