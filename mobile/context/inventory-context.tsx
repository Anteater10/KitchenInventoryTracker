// mobile/context/inventory-context.tsx
import { createContext, useContext, useMemo, useState, useEffect, useCallback } from "react";
import type { Item } from "@/types/item";
import type { WeeklyStats } from "@/types/stats";
import type { InventoryCategory } from "@/types/category";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { useAuth } from "@/context/auth-context";
import { DEFAULT_CATEGORIES, UNCATEGORIZED_LABEL } from "@/utils/categoryMapping";
import { mapInventoryItem } from "@/utils/mapInventoryItem";
import { useInventoryRealtime } from "@/hooks/use-inventory-realtime";
import { authFetch } from "@/utils/auth-fetch";

// Backend Config
const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE ??
  (() => {
    // grab host ip from expo manifest
    const hostUri = Constants.expoConfig?.hostUri ?? (Constants.manifest as any)?.debuggerHost;
    const devHost = hostUri ? hostUri.split(":")[0] : null;

    if (Platform.OS === "android") {
      return devHost ? `http://${devHost}:8000` : "http://10.0.2.2:8000";
    }
    return devHost ? `http://${devHost}:8000` : "http://localhost:8000";
  })();

export const API_BASE_URL = __DEV__ ? API_BASE : "https://your-production-url.fly.dev";

type CategoryMutationResult = {
  ok: boolean;
  message: string;
  reassignedItems?: number;
};

type InventoryCtx = {
  householdId: string;
  items: Item[];
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  deleteItem: (itemId: string) => void;
  loading: boolean;
  refreshing: boolean;
  refreshInventory: () => Promise<void>;
  categories: InventoryCategory[];
  categoriesLoading: boolean;
  refreshCategories: () => Promise<void>;
  createCategory: (name: string) => Promise<CategoryMutationResult>;
  renameCategory: (categoryId: string, name: string) => Promise<CategoryMutationResult>;
  deleteCategory: (categoryId: string) => Promise<CategoryMutationResult>;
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

const mapItem = mapInventoryItem;

function mapCategory(raw: any): InventoryCategory {
  return {
    id: String(raw.id),
    household_id: String(raw.household_id),
    name: String(raw.name),
    is_default: Boolean(raw.is_default),
  };
}

function sortCategories(input: InventoryCategory[]): InventoryCategory[] {
  const defaultOrder = new Map(DEFAULT_CATEGORIES.map((name, idx) => [name.toLowerCase(), idx]));
  return [...input].sort((a, b) => {
    const aDefault = Boolean(a.is_default);
    const bDefault = Boolean(b.is_default);
    if (aDefault && bDefault) {
      const aIdx = defaultOrder.get(a.name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      const bIdx = defaultOrder.get(b.name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      return aIdx - bIdx;
    }
    if (aDefault) return -1;
    if (bDefault) return 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

function dedupeItemsById(items: Item[]): Item[] {
  const latestById = new Map<string, Item>();
  for (const item of items) {
    latestById.set(item.id, item);
  }

  const seen = new Set<string>();
  const deduped: Item[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(latestById.get(item.id) ?? item);
  }
  return deduped;
}

function upsertItemById(items: Item[], next: Item): Item[] {
  const updated = items.map((item) => (item.id === next.id ? next : item));
  const withCandidate = items.some((item) => item.id === next.id)
    ? updated
    : [...updated, next];
  return dedupeItemsById(withCandidate);
}

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, session, refreshSession } = useAuth();

  const householdId = activeHouseholdId ?? "";
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [statsInvalidationVersion, setStatsInvalidationVersion] = useState(0);
  const [cachedWeeklyStats, setCachedWeeklyStatsState] = useState<WeeklyStats | null>(null);
  const [cachedWeeklyStatsHouseholdId, setCachedWeeklyStatsHouseholdId] = useState<string | null>(null);
  const [cachedWeeklyStatsInvalidationVersion, setCachedWeeklyStatsInvalidationVersion] = useState(-1);

  const accessToken = session?.access_token;

  const onSessionExpired = useCallback(() => {
    // Attempt refresh — if it fails, auth context sets sessionExpired = true.
    void refreshSession();
  }, [refreshSession]);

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

  const fetchInventory = useCallback(async () => {
    if (!householdId) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const response = await authFetch(
        `${API_BASE_URL}/households/${householdId}/inventory`,
        undefined,
        accessToken,
        onSessionExpired,
      );
      const data = await response.json();
      if (data.ok) {
        const mappedItems = (data.items ?? []).map((it: any) => mapItem(it));
        setItems(dedupeItemsById(mappedItems));
      }
    } catch (error) {
      console.error("Fetch error:", error);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, householdId, onSessionExpired]);

  const fetchCategories = useCallback(async () => {
    if (!householdId) {
      setCategories([]);
      return;
    }
    setCategoriesLoading(true);
    try {
      const response = await authFetch(
        `${API_BASE_URL}/households/${householdId}/categories`,
        undefined,
        accessToken,
        onSessionExpired,
      );
      const data = await response.json();
      if (data.ok) {
        const mapped = sortCategories((data.categories ?? []).map((c: any) => mapCategory(c)));
        setCategories(mapped);
      }
    } catch (error) {
      console.error("Category fetch error:", error);
      setCategories([]);
    } finally {
      setCategoriesLoading(false);
    }
  }, [accessToken, householdId, onSessionExpired]);

  useEffect(() => {
    if (!householdId) {
      setItems([]);
      setCategories([]);
      setLoading(false);
      setCategoriesLoading(false);
      return;
    }
    void fetchInventory();
    void fetchCategories();
  }, [householdId, fetchCategories, fetchInventory, accessToken]);

  // Real-time sync: subscribe to inventory_items changes for this household
  useInventoryRealtime({ householdId, setItems, invalidateStats });

  const refreshInventory = useCallback(async () => {
    if (!householdId) return;
    setRefreshing(true);
    try {
      const response = await authFetch(
        `${API_BASE_URL}/households/${householdId}/inventory`,
        undefined,
        accessToken,
        onSessionExpired,
      );
      const data = await response.json();
      if (data.ok) {
        const mappedItems = (data.items ?? []).map((it: any) => mapItem(it));
        setItems(dedupeItemsById(mappedItems));
      }
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setRefreshing(false);
    }
  }, [accessToken, householdId, onSessionExpired]);

  const refreshCategories = useCallback(async () => {
    await fetchCategories();
  }, [fetchCategories]);

  const createCategory = useCallback(
    async (name: string): Promise<CategoryMutationResult> => {
      if (!householdId) {
        return { ok: false, message: "Select a household before managing categories." };
      }
      try {
        const response = await authFetch(
          `${API_BASE_URL}/households/${householdId}/categories`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          },
          accessToken,
          onSessionExpired,
        );
        const data = await response.json();
        if (!response.ok || data.ok === false) {
          return { ok: false, message: data?.message ?? "Failed to create category." };
        }
        const created = mapCategory(data.category);
        setCategories((prev) => sortCategories([...prev, created]));
        return { ok: true, message: data?.message ?? "Category created." };
      } catch {
        return { ok: false, message: "Failed to create category." };
      }
    },
    [accessToken, householdId, onSessionExpired]
  );

  const renameCategory = useCallback(
    async (categoryId: string, name: string): Promise<CategoryMutationResult> => {
      if (!householdId) {
        return { ok: false, message: "Select a household before managing categories." };
      }
      try {
        const response = await authFetch(
          `${API_BASE_URL}/households/${householdId}/categories/${categoryId}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          },
          accessToken,
          onSessionExpired,
        );
        const data = await response.json();
        if (!response.ok || data.ok === false) {
          return { ok: false, message: data?.message ?? "Failed to rename category." };
        }
        const updated = mapCategory(data.category);
        setCategories((prev) => sortCategories(prev.map((c) => (c.id === updated.id ? updated : c))));
        setItems((prev) =>
          prev.map((item) =>
            item.category_id === updated.id
              ? {
                  ...item,
                  category: updated.name,
                }
              : item
          )
        );
        return { ok: true, message: data?.message ?? "Category renamed." };
      } catch {
        return { ok: false, message: "Failed to rename category." };
      }
    },
    [accessToken, householdId, onSessionExpired]
  );

  const deleteCategory = useCallback(
    async (categoryId: string): Promise<CategoryMutationResult> => {
      if (!householdId) {
        return { ok: false, message: "Select a household before managing categories." };
      }
      try {
        const response = await authFetch(
          `${API_BASE_URL}/households/${householdId}/categories/${categoryId}`,
          { method: "DELETE" },
          accessToken,
          onSessionExpired,
        );
        const data = await response.json();
        if (!response.ok || data.ok === false) {
          return { ok: false, message: data?.message ?? "Failed to delete category." };
        }
        setCategories((prev) => prev.filter((c) => c.id !== categoryId));
        setItems((prev) =>
          prev.map((item) =>
            item.category_id === categoryId
              ? {
                  ...item,
                  category_id: null,
                  category: UNCATEGORIZED_LABEL,
                }
              : item
          )
        );
        return {
          ok: true,
          message: data?.message ?? "Category deleted.",
          reassignedItems: Number(data?.reassigned_items ?? 0),
        };
      } catch {
        return { ok: false, message: "Failed to delete category." };
      }
    },
    [accessToken, householdId, onSessionExpired]
  );

  const value = useMemo<InventoryCtx>(
    () => ({
      householdId,
      items,
      categories,
      categoriesLoading,
      loading,
      refreshing,
      refreshInventory,
      refreshCategories,
      createCategory,
      renameCategory,
      deleteCategory,
      addItem: (item) => setItems((prev) => upsertItemById(prev, item)),
      updateItem: (next) => setItems((prev) => upsertItemById(prev, next)),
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
      categories,
      categoriesLoading,
      loading,
      refreshing,
      refreshInventory,
      refreshCategories,
      createCategory,
      renameCategory,
      deleteCategory,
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
