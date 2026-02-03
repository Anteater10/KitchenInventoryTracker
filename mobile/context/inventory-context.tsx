// mobile/context/inventory-context.tsx
import React, { createContext, useContext, useMemo, useState } from "react";
import type { Item } from "@/types/item";

const INITIAL: Item[] = [
  {
    id: "1",
    household_id: "h1",
    name: "Whole Milk",
    purchase_date: "2026-01-20",
    expiration_date: "2026-01-24",
    quantity: 1,
  },
  {
    id: "2",
    household_id: "h1",
    name: "Fresh Spinach",
    purchase_date: "2026-01-21",
    expiration_date: "2026-01-27",
    quantity: 1,
  },
];

type InventoryCtx = {
  householdId: string;
  items: Item[];
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (itemId: string) => void;
};

const Ctx = createContext<InventoryCtx | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const TEST_HOUSEHOLD_ID = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee";

  const [householdId] = useState(TEST_HOUSEHOLD_ID);
  const [items, setItems] = useState<Item[]>(INITIAL);

  const value = useMemo<InventoryCtx>(
    () => ({
      householdId,
      items,
      addItem: (item) => setItems((prev) => [...prev, item]),
      updateItem: (next) =>
        setItems((prev) => prev.map((it) => (it.id === next.id ? next : it))),
      deleteItem: (itemId) => setItems((prev) => prev.filter((it) => it.id !== itemId)),
    }),
    [householdId, items]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInventory() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useInventory must be used within InventoryProvider");
  return v;
}
