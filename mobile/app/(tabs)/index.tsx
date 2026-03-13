// mobile/app/(tabs)/index.tsx
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Pressable, ScrollView, StyleSheet, View, ActivityIndicator, RefreshControl } from "react-native";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import UniversalHeader from "@/components/UniversalHeader";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import type { NextToExpireItem, WeeklyStats, RecipeSuggestion } from "@/types/stats";
import {
  calculateDaysToExpiration,
  isWithinWarningBuffer,
} from "@/utils/expiration";
import { useAuth } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/theme";
import WeeklyInsightsSection from "@/components/insights/WeeklyInsightsSection";
import TopPrioritiesCard from "@/components/TopPrioritiesCard";
import RecipeSuggestionsCard from "@/components/insights/RecipeSuggestionsCard";

export default function HomeScreen() {
  const router = useRouter();
  const {
    items,
    householdId,
    refreshInventory,
    invalidateStats,
    statsInvalidationVersion,
    cachedWeeklyStats,
    cachedWeeklyStatsHouseholdId,
    cachedWeeklyStatsInvalidationVersion,
    setCachedWeeklyStats,
  } = useInventory();
  const { profile, session } = useAuth();
  const { warningBuffer } = useSettings();

  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [insightsCollapsed, setInsightsCollapsed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [recipes, setRecipes] = useState<RecipeSuggestion[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [recipesError, setRecipesError] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      items.reduce(
        (acc, it) => {
          const daysLeft = calculateDaysToExpiration(it.expiration_date);
          if (daysLeft === null) {
            acc.unknown += 1;
          } else if (daysLeft < 0) {
            acc.expired += 1;
          } else if (isWithinWarningBuffer(daysLeft, warningBuffer ?? 3)) {
            acc.warning += 1;
          } else {
            acc.ok += 1;
          }
          return acc;
        },
        { expired: 0, warning: 0, ok: 0, unknown: 0 },
      ),
    [items, warningBuffer],
  );

  const nextToExpire: NextToExpireItem[] = useMemo(
    () =>
      items
        .filter((it) => {
          const d = calculateDaysToExpiration(it.expiration_date);
          return d !== null && d >= 0;
        })
        .map((it) => ({
          id: it.id,
          display_name: it.name,
          expiration_date: it.expiration_date ?? "",
          days_left: calculateDaysToExpiration(it.expiration_date) ?? 0,
          quantity: it.quantity,
          unit: (it as any).unit ?? "ea",
        }))
        .sort((a, b) => a.days_left - b.days_left)
        .slice(0, 5),
    [items],
  );

  const savedRatio = useMemo(() => {
    const totalRemoved =
      stats != null
        ? stats.by_status.consumed.total_quantity +
          stats.by_status.discarded.total_quantity
        : 0;
    return totalRemoved > 0 && stats != null
      ? stats.by_status.consumed.total_quantity / totalRemoved
      : 0.5;
  }, [stats]);

  // ── Inventory fingerprint for recipe caching ─────────────────────────────
  const inventoryFingerprint = useMemo(
    () =>
      items
        .map((it) => `${it.id}:${it.quantity}`)
        .sort()
        .join(","),
    [items],
  );
  const recipesCacheRef = useRef<{
    fingerprint: string;
    data: RecipeSuggestion[];
  } | null>(null);

  const hasDiscarded =
    (stats?.top_discarded_items?.length ?? 0) > 0 || stats?.most_wasted_category != null;
  const hasQuicklyConsumed = (stats?.quickly_consumed_items?.length ?? 0) > 0;
  const showShopSmarter = hasDiscarded || hasQuicklyConsumed;

  // ── Fetch functions ───────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    if (!householdId || !session?.access_token) { setStats(null); return; }
    setStatsLoading(true);
    setStatsError(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${encodeURIComponent(householdId)}/stats/last-7-days`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      const text = await res.text();
      let data: unknown;
      try { data = text ? JSON.parse(text) : {}; } catch {
        throw new Error(res.ok ? "Invalid response from server" : text || `Request failed (${res.status})`);
      }
      if (!res.ok || (data && typeof data === "object" && "ok" in data && !(data as { ok?: boolean }).ok)) {
        const msg =
          data && typeof data === "object" && "message" in data
            ? String((data as { message?: string }).message)
            : data && typeof data === "object" && "error" in data
              ? String((data as { error?: string }).error)
              : text || "Failed to load stats";
        throw new Error(msg);
      }
      const weeklyData = data as WeeklyStats;
      setStats(weeklyData);
      setCachedWeeklyStats(weeklyData, householdId, statsInvalidationVersion);
    } catch (err: any) {
      setStatsError(err?.message ?? "Couldn't load insights");
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  }, [householdId, session?.access_token, statsInvalidationVersion, setCachedWeeklyStats]);

  const fetchRecipes = useCallback(async (opts?: { force?: boolean }) => {
    if (!householdId || !session?.access_token) return;

    // Return cached results if inventory hasn't changed
    if (
      !opts?.force &&
      recipesCacheRef.current &&
      recipesCacheRef.current.fingerprint === inventoryFingerprint
    ) {
      setRecipes(recipesCacheRef.current.data);
      return;
    }

    setRecipesLoading(true);
    setRecipesError(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${encodeURIComponent(householdId)}/recipes/expiring?window_days=7&number=10`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      const data = await res.json();
      if (data.ok) {
        const results = data.results ?? [];
        setRecipes(results);
        recipesCacheRef.current = { fingerprint: inventoryFingerprint, data: results };
      } else {
        setRecipesError(data.message ?? "Couldn't load recipes");
      }
    } catch {
      setRecipesError("Couldn't load recipe suggestions");
    } finally {
      setRecipesLoading(false);
    }
  }, [householdId, session?.access_token, inventoryFingerprint]);

  // ── Cache + focus logic ───────────────────────────────────────────────────
  const hasValidCache =
    cachedWeeklyStats != null &&
    cachedWeeklyStatsHouseholdId === householdId &&
    cachedWeeklyStatsInvalidationVersion === statsInvalidationVersion;

  useEffect(() => {
    if (!householdId || !session?.access_token) return;
    if (hasValidCache) { setStats(cachedWeeklyStats); setStatsError(null); }
  }, [householdId, session?.access_token, hasValidCache, cachedWeeklyStats]);

  useFocusEffect(
    useCallback(() => {
      if (!householdId || !session?.access_token) return;
      if (hasValidCache) { setStats(cachedWeeklyStats); setStatsError(null); }
      else fetchStats();
      fetchRecipes();
    }, [fetchStats, fetchRecipes, householdId, session?.access_token, hasValidCache, cachedWeeklyStats]),
  );

  // ── Shop smarter render ───────────────────────────────────────────────────
  const renderShopSmarter = () => {
    if (!stats || !showShopSmarter) return null;
    const discardedList =
      (stats.top_discarded_items?.length ?? 0) > 0
        ? stats.top_discarded_items!
        : stats.most_wasted_category
          ? [{ display_name: stats.most_wasted_category.display_name, quantity: stats.most_wasted_category.quantity, unit: stats.most_wasted_category.unit }]
          : [];
    return (
      <ThemedView style={styles.shopSmarterCard}>
        <View style={styles.shopSmarterTitleRow}>
          <Ionicons name="cart-outline" size={20} color={Colors.light.tint} style={styles.shopSmarterIcon} />
          <ThemedText style={styles.shopSmarterTitle}>Shop Smarter</ThemedText>
        </View>
        <ThemedText style={styles.shopSmarterSubtitle}>Recommendations from your recent usage</ThemedText>
        {discardedList.length > 0 && (
          <View style={styles.shopSmarterBlock}>
            <ThemedText style={styles.shopSmarterLabel}>Avoid overbuying</ThemedText>
            {discardedList.map((entry, idx) => (
              <View key={idx} style={styles.shopSmarterBulletRow}>
                <ThemedText style={styles.shopSmarterBullet}>•</ThemedText>
                <ThemedText style={styles.shopSmarterBulletText} numberOfLines={2}>
                  {entry.unit === "ea"
                    ? `You discarded ${entry.quantity} ${entry.display_name}.`
                    : `You discarded ${entry.quantity} ${entry.unit} of ${entry.display_name}.`}
                </ThemedText>
              </View>
            ))}
          </View>
        )}
        {(stats.quickly_consumed_items?.length ?? 0) > 0 && (
          <View style={styles.shopSmarterBlock}>
            <ThemedText style={styles.shopSmarterLabel}>Consider buying more</ThemedText>
            {stats.quickly_consumed_items!.map((entry, idx) => (
              <View key={idx} style={styles.shopSmarterBulletRow}>
                <ThemedText style={styles.shopSmarterBullet}>•</ThemedText>
                <ThemedText style={styles.shopSmarterBulletText} numberOfLines={2}>
                  {entry.unit === "ea"
                    ? `You used ${entry.quantity} ${entry.display_name} quickly.`
                    : `You used ${entry.quantity} ${entry.unit} of ${entry.display_name} quickly.`}
                </ThemedText>
              </View>
            ))}
          </View>
        )}
      </ThemedView>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Dashboard"
        subtitle={profile?.display_name ? `Hi, ${profile.display_name}` : "Welcome back"}
        showProfileButton={true}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                invalidateStats();
                await Promise.all([refreshInventory(), fetchStats(), fetchRecipes({ force: true })]);
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        <View style={styles.row}>
          <StatCard title="Expired" value={summary.expired} />
          <StatCard title="Expiring soon" value={summary.warning} />
          <StatCard title="Other items" value={summary.ok + summary.unknown} />
        </View>
        
        <TopPrioritiesCard
          items={nextToExpire}
          onViewAll={() => router.push("/(tabs)/inventory")}
        />

        <RecipeSuggestionsCard
          recipes={recipes}
          loading={recipesLoading}
          error={recipesError}
          onViewAll={() => router.push("/(tabs)/recipes")}
        />

        {renderShopSmarter()}

        <WeeklyInsightsSection
          stats={stats}
          loading={statsLoading}
          error={statsError}
          collapsed={insightsCollapsed}
          onToggle={() => setInsightsCollapsed((prev) => !prev)}
          savedRatio={savedRatio}
        />
      </ScrollView>
    </ThemedView>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <ThemedView style={styles.stat}>
      <ThemedText style={styles.statValue}>{value}</ThemedText>
      <ThemedText style={styles.statLabel}>{title}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1, minHeight: 0 },
  scrollContent: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 95,
    gap: 15,
  },
  placeholder: { textAlign: "center", marginTop: 12, opacity: 0.7 },
  row: { flexDirection: "row", gap: 10 },
  stat: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: "rgba(150,150,150,0.08)",
    alignItems: "center",
  },
  statValue: { fontSize: 22, fontWeight: "800" },
  statLabel: { fontSize: 12, opacity: 0.7, marginTop: 4 },
  shopSmarterCard: {
    backgroundColor: "rgba(150,150,150,0.06)",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.12)",
  },
  shopSmarterTitleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  shopSmarterIcon: { marginRight: 0 },
  shopSmarterTitle: { fontSize: 15, fontWeight: "600" },
  shopSmarterSubtitle: { fontSize: 12, opacity: 0.75, marginBottom: 12 },
  shopSmarterBlock: { marginTop: 8 },
  shopSmarterLabel: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 4 },
  shopSmarterBulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginBottom: 4 },
  shopSmarterBullet: { fontSize: 14, opacity: 0.9 },
  shopSmarterBulletText: { fontSize: 14, flex: 1, opacity: 0.9 },
});
