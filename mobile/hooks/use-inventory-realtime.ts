import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Item } from "@/types/item";
import { mapInventoryItem } from "@/utils/mapInventoryItem";

type SetItems = React.Dispatch<React.SetStateAction<Item[]>>;

type UseInventoryRealtimeParams = {
  householdId: string;
  setItems: SetItems;
  invalidateStats: () => void;
};

/**
 * Subscribe to Supabase Realtime Postgres Changes on inventory_items,
 * filtered by household_id. Keeps local state in sync across devices.
 */
export function useInventoryRealtime({
  householdId,
  setItems,
  invalidateStats,
}: UseInventoryRealtimeParams): void {
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (!householdId) return;

    const channel = supabase
      .channel(`inventory:${householdId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "inventory_items",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, any>;
          if (row.status !== "active") return;

          const newItem = mapInventoryItem(row);

          // Idempotent: if item already exists (optimistic add), replace it
          setItems((prev) => {
            const exists = prev.some((it) => it.id === newItem.id);
            return exists
              ? prev.map((it) => (it.id === newItem.id ? newItem : it))
              : [...prev, newItem];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "inventory_items",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, any>;

          // Status changed away from active → remove from list
          if (row.status !== "active") {
            setItems((prev) => prev.filter((it) => it.id !== row.id));
            invalidateStats();
            return;
          }

          const updatedItem = mapInventoryItem(row);

          setItems((prev) => {
            const exists = prev.some((it) => it.id === updatedItem.id);
            return exists
              ? prev.map((it) =>
                  it.id === updatedItem.id ? updatedItem : it
                )
              : [...prev, updatedItem];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "inventory_items",
          filter: `household_id=eq.${householdId}`,
        },
        (payload) => {
          const oldRow = payload.old as Record<string, any>;
          const deletedId = oldRow?.id;
          if (!deletedId) return;

          setItems((prev) => prev.filter((it) => it.id !== deletedId));
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [householdId, setItems, invalidateStats]);
}
