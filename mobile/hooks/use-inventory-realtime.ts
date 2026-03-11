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

  const mergeAddedByFields = (prevItem: Item, nextItem: Item): Item => {
    // Realtime payloads are raw DB rows and do not include joined profile fields.
    // Preserve any already-known added_by_* values unless the next item explicitly has them.
    const nextName =
      typeof (nextItem as any).added_by_display_name === "string"
        ? ((nextItem as any).added_by_display_name as string).trim()
        : null;
    const nextAvatar =
      typeof (nextItem as any).added_by_avatar_url === "string"
        ? ((nextItem as any).added_by_avatar_url as string).trim()
        : null;

    return {
      ...nextItem,
      added_by_display_name: nextName || (prevItem.added_by_display_name ?? null),
      added_by_avatar_url: nextAvatar || (prevItem.added_by_avatar_url ?? null),
    };
  };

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
            const existing = prev.find((it) => it.id === newItem.id);
            const merged = existing ? mergeAddedByFields(existing, newItem) : newItem;
            return existing
              ? prev.map((it) => (it.id === merged.id ? merged : it))
              : [...prev, merged];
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
            const existing = prev.find((it) => it.id === updatedItem.id);
            const merged = existing ? mergeAddedByFields(existing, updatedItem) : updatedItem;
            return existing
              ? prev.map((it) => (it.id === merged.id ? merged : it))
              : [...prev, merged];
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
