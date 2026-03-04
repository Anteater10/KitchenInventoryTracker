// mobile/context/inventory-context.tsx
import { createContext, useContext, useMemo, useState, useEffect, useCallback } from "react";
import type { Item } from "@/types/item";
import type { WeeklyStats } from "@/types/stats";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { useAuth } from "@/context/auth-context";

// Backend Config
const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE ??
  (() => {
    // grab host ip from expo manifrest
    const hostUri = Constants.expoConfig?.hostUri ?? (Constants.manifest as any)?.debuggerHost;
    const devHost = hostUri ? hostUri.split(":")[0] : null;
    
    if (Platform.OS === "android") {
      return devHost ? `http://${devHost}:8000` : "http://10.0.2.2:8000";
    }
    return devHost ? `http://${devHost}:8000` : "http://localhost:8000";
  })();

export const API_BASE_URL = __DEV__ ? API_BASE : "https://your-production-url.fly.dev";

type InventoryCtx = {
  householdId: string;
  items: Item[];
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (itemId: string) => void;
  loading: boolean;
  refreshing: boolean;
  refreshInventory: () => Promise<void>;
  /** Bump this when an item is marked consumed/discarded so home refetches weekly insights. */
  statsInvalidationVersion: number;
  invalidateStats: () => void;
  /** Context cache for weekly stats (survives tab unmount). Home uses this to avoid refetch on every focus. */
  cachedWeeklyStats: WeeklyStats | null;
  cachedWeeklyStatsHouseholdId: string | null;
  cachedWeeklyStatsInvalidationVersion: number;
  setCachedWeeklyStats: (data: WeeklyStats, householdId: string, versionAtFetch: number) => void;
};

const Ctx = createContext<InventoryCtx | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, session } = useAuth();

  const householdId = activeHouseholdId ?? "";
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statsInvalidationVersion, setStatsInvalidationVersion] = useState(0);
  const [cachedWeeklyStats, setCachedWeeklyStatsState] = useState<WeeklyStats | null>(null);
  const [cachedWeeklyStatsHouseholdId, setCachedWeeklyStatsHouseholdId] = useState<string | null>(null);
  const [cachedWeeklyStatsInvalidationVersion, setCachedWeeklyStatsInvalidationVersion] = useState(-1);

  const invalidateStats = useCallback(() => {
    setStatsInvalidationVersion((v) => v + 1);
  }, []);

  const setCachedWeeklyStats = useCallback(
    (data: WeeklyStats, householdId: string, versionAtFetch: number) => {
      setCachedWeeklyStatsState(data);
      setCachedWeeklyStatsHouseholdId(householdId);
      setCachedWeeklyStatsInvalidationVersion(versionAtFetch);
    },
    []
  );

  useEffect(() => {
    if (!householdId) {
      setItems([]);
      setLoading(false);
      return;
    }
    fetchInventory();
  }, [householdId, session?.access_token]);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/households/${householdId}/inventory`, {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });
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

  const refreshInventory = async () => {
    setRefreshing(true);
    try {
      const response = await fetch(`${API_BASE_URL}/households/${householdId}/inventory`, {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });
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
    } finally {
      setRefreshing(false);
    }
  };

  const value = useMemo<InventoryCtx>(
    () => ({
      householdId,
      items,
      loading,
      refreshing,
      refreshInventory,
      addItem: (item) => setItems((prev) => [...prev, item]),
      updateItem: (next) =>
        setItems((prev) => prev.map((it) => (it.id === next.id ? next : it))),
      deleteItem: (itemId) => setItems((prev) => prev.filter((it) => it.id !== itemId)),
      statsInvalidationVersion,
      invalidateStats,
      cachedWeeklyStats,
      cachedWeeklyStatsHouseholdId,
      cachedWeeklyStatsInvalidationVersion,
      setCachedWeeklyStats,
    }),
    [
      householdId,
      items,
      loading,
      refreshing,
      statsInvalidationVersion,
      invalidateStats,
      cachedWeeklyStats,
      cachedWeeklyStatsHouseholdId,
      cachedWeeklyStatsInvalidationVersion,
      setCachedWeeklyStats,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInventory() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useInventory must be used within InventoryProvider");
  return v;
}
