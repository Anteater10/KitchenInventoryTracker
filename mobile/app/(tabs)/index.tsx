// mobile/app/(tabs)/index.tsx
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Pressable, ScrollView, StyleSheet, View, ActivityIndicator, RefreshControl } from "react-native";
import { useState, useEffect, useCallback } from "react";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import UniversalHeader from "@/components/UniversalHeader";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import type { WeeklyStats } from "@/types/stats";
import {
  calculateDaysToExpiration,
  isWithinWarningBuffer,
} from "@/utils/expiration";
import { useAuth } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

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
  const { profile } = useAuth();
  const { warningBuffer } = useSettings();
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const { session } = useAuth();
  const [insightsCollapsed, setInsightsCollapsed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const summary = items.reduce(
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
  );

  const urgent = items
    .map((it) => {
      const daysLeft = calculateDaysToExpiration(it.expiration_date);
      const withinWarning = isWithinWarningBuffer(
        daysLeft,
        warningBuffer ?? 3,
      );
      return {
        ...it,
        daysLeft,
        withinWarning,
      };
    })
    .filter(
      (it) =>
        it.daysLeft !== null &&
        (it.daysLeft < 0 || it.withinWarning),
    )
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999))
    .slice(0, 5);

  const totalRemoved =
    stats != null
      ? stats.by_status.consumed.total_quantity +
        stats.by_status.discarded.total_quantity
      : 0;
  const savedRatio =
    totalRemoved > 0 && stats != null
      ? stats.by_status.consumed.total_quantity / totalRemoved
      : 0.5;

  const hasDiscarded =
    (stats?.top_discarded_items?.length ?? 0) > 0 ||
    stats?.most_wasted_category != null;
  const hasQuicklyConsumed =
    (stats?.quickly_consumed_items?.length ?? 0) > 0;
  const showShopSmarter = hasDiscarded || hasQuicklyConsumed;

  const renderShopSmarter = () => {
    if (!stats || !showShopSmarter) return null;
    const discardedList =
      (stats.top_discarded_items?.length ?? 0) > 0
        ? stats.top_discarded_items!
        : stats.most_wasted_category
          ? [
              {
                display_name: stats.most_wasted_category.display_name,
                quantity: stats.most_wasted_category.quantity,
                unit: stats.most_wasted_category.unit,
              },
            ]
          : [];
    return (
      <ThemedView style={styles.shopSmarterCard}>
        <View style={styles.shopSmarterTitleRow}>
          <Ionicons
            name="cart-outline"
            size={20}
            color={Colors.light.tint}
            style={styles.shopSmarterIcon}
          />
          <ThemedText style={styles.shopSmarterTitle}>Shop Smarter</ThemedText>
        </View>
        <ThemedText style={styles.shopSmarterSubtitle}>
          Recommendations from your recent usage
        </ThemedText>
        {discardedList.length > 0 && (
          <View style={styles.shopSmarterBlock}>
            <ThemedText style={styles.shopSmarterLabel}>
              Avoid overbuying
            </ThemedText>
            {discardedList.map((entry, idx) => (
              <View key={idx} style={styles.shopSmarterBulletRow}>
                <ThemedText style={styles.shopSmarterBullet}>•</ThemedText>
                <ThemedText
                  style={styles.shopSmarterBulletText}
                  numberOfLines={2}
                >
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
            <ThemedText style={styles.shopSmarterLabel}>
              Consider buying more
            </ThemedText>
            {stats.quickly_consumed_items!.map((entry, idx) => (
              <View key={idx} style={styles.shopSmarterBulletRow}>
                <ThemedText style={styles.shopSmarterBullet}>•</ThemedText>
                <ThemedText
                  style={styles.shopSmarterBulletText}
                  numberOfLines={2}
                >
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

  const renderInsightsHeader = () => (
    <View style={styles.headerWrapper}>
      <View
        style={[
          styles.insightsSection,
          styles.insightsSectionBlock,
          insightsCollapsed && styles.insightsSectionBlockCollapsed,
        ]}
      >
        <Pressable
          onPress={() => setInsightsCollapsed((prev) => !prev)}
          style={[
            styles.insightsHeaderRow,
            insightsCollapsed && styles.insightsHeaderRowCollapsed,
          ]}
        >
          <View style={styles.insightsTitleRow}>
            <Ionicons
              name="stats-chart"
              size={22}
              color={Colors.light.tint}
              style={styles.insightsTitleIcon}
            />
            <ThemedText style={styles.insightsTitle}>Weekly insights</ThemedText>
          </View>
          <Ionicons
            name={insightsCollapsed ? "chevron-down" : "chevron-up"}
            size={18}
            color={colors.icon}
          />
        </Pressable>

        {!insightsCollapsed && (
          <>
            {statsLoading ? (
              <View style={styles.insightCard}>
                <View style={styles.insightCardTitleRow}>
                  <Ionicons
                    name="hourglass-outline"
                    size={20}
                    color={colors.icon}
                  />
                  <ThemedText style={styles.insightPlaceholder}>
                    Loading insights...
                  </ThemedText>
                </View>
                <ActivityIndicator
                  size="small"
                  color={Colors.light.tint}
                  style={styles.insightLoader}
                />
              </View>
            ) : statsError ? (
              <View style={styles.insightCard}>
                <View style={styles.insightCardTitleRow}>
                  <Ionicons name="warning-outline" size={20} color="#f59e0b" />
                  <ThemedText style={styles.insightPlaceholder}>
                    {statsError}
                  </ThemedText>
                </View>
              </View>
            ) : stats ? (
              <>
                <View style={styles.insightCard}>
                  <View style={styles.insightCardTitleRow}>
                    <Ionicons
                      name="pie-chart-outline"
                      size={20}
                      color="#22c55e"
                    />
                    <ThemedText style={styles.insightCardTitle}>
                      Waste vs saved
                    </ThemedText>
                  </View>
                  <View
                    style={[
                      styles.progressBarOuter,
                      { backgroundColor: colors.icon + "20" },
                    ]}
                  >
                    <View
                      style={[
                        styles.progressBarSaved,
                        { flex: savedRatio, backgroundColor: "#22c55e" },
                      ]}
                    />
                    <View
                      style={[
                        styles.progressBarWaste,
                        { flex: 1 - savedRatio, backgroundColor: "#ef4444" },
                      ]}
                    />
                  </View>
                  <View style={styles.progressLegend}>
                    <ThemedText style={styles.progressLegendText}>
                      Saved {stats.by_status.consumed.total_quantity}{" "}
                      {stats.by_status.consumed.unit_summary}
                    </ThemedText>
                    <ThemedText style={styles.progressLegendText}>
                      Wasted {stats.by_status.discarded.total_quantity}{" "}
                      {stats.by_status.discarded.unit_summary}
                    </ThemedText>
                  </View>
                </View>

                <View style={styles.insightCard}>
                  <View style={styles.insightCardTitleRow}>
                    <Ionicons name="leaf-outline" size={20} color="#22c55e" />
                    <ThemedText style={styles.insightCardTitle}>
                      Top 3 saved from expiring
                    </ThemedText>
                  </View>
                  {(stats.top_consumed_items?.length ?? 0) > 0 ? (
                    stats.top_consumed_items!.map((entry, idx) => (
                      <View key={idx} style={styles.topSavedRow}>
                        <ThemedText style={styles.topSavedRank}>
                          {idx + 1}.
                        </ThemedText>
                        <ThemedText
                          style={styles.topSavedText}
                          numberOfLines={1}
                        >
                          {entry.display_name} — {entry.quantity} {entry.unit}
                        </ThemedText>
                      </View>
                    ))
                  ) : (
                    <ThemedText style={styles.insightPlaceholder}>
                      {'Mark items as "Consumed" to see them here.'}
                    </ThemedText>
                  )}
                </View>

                <View style={styles.insightCard}>
                  <View style={styles.insightCardTitleRow}>
                    <Ionicons name="wallet-outline" size={20} color={Colors.light.tint} />
                    <ThemedText style={styles.insightCardTitle}>
                      Money saved
                    </ThemedText>
                  </View>
                  {stats.money_saved_estimate != null &&
                  stats.money_saved_estimate > 0 ? (
                    <ThemedText style={styles.moneySavedText}>
                      ${stats.money_saved_estimate.toFixed(2)}
                    </ThemedText>
                  ) : (
                    <ThemedText style={styles.insightPlaceholder}>
                      {
                        'Mark items as "Consumed" to see your savings estimate.'
                      }
                    </ThemedText>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.insightCard}>
                <View style={styles.insightCardTitleRow}>
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={colors.icon}
                  />
                  <ThemedText style={styles.insightPlaceholder}>
                    Select a household to see weekly insights.
                  </ThemedText>
                </View>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );

  const fetchStats = useCallback(async () => {
      if (!householdId || !session?.access_token) {
        setStats(null);
        return;
      }
      setStatsLoading(true);
      setStatsError(null);
      try {
        const res = await fetch(
          `${API_BASE_URL}/households/${encodeURIComponent(householdId)}/stats/last-7-days`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
          },
        );
        const text = await res.text();
        let data: unknown;
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          throw new Error(
            res.ok
              ? "Invalid response from server"
              : text || `Request failed (${res.status})`,
          );
        }
        if (
          !res.ok ||
          (data &&
            typeof data === "object" &&
            "ok" in data &&
            !(data as { ok?: boolean }).ok)
        ) {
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

  // When we have valid context cache (same household, version matches), restore it so we don't refetch
  const hasValidCache =
    cachedWeeklyStats != null &&
    cachedWeeklyStatsHouseholdId === householdId &&
    cachedWeeklyStatsInvalidationVersion === statsInvalidationVersion;

  // On mount: only restore from context cache (no fetch here to avoid duplicate with focus)
  useEffect(() => {
    if (!householdId || !session?.access_token) return;
    if (hasValidCache) {
      setStats(cachedWeeklyStats);
      setStatsError(null);
    }
  }, [householdId, session?.access_token, hasValidCache, cachedWeeklyStats]);

  // Single source of fetch: on focus only (covers initial load and returning to tab)
  useFocusEffect(
    useCallback(() => {
      if (!householdId || !session?.access_token) return;
      if (hasValidCache) {
        setStats(cachedWeeklyStats);
        setStatsError(null);
        return;
      }
      fetchStats();
    }, [
      fetchStats,
      householdId,
      session?.access_token,
      hasValidCache,
      cachedWeeklyStats,
    ]),
  );

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Dashboard"
        subtitle={
          profile?.display_name ? `Hi, ${profile.display_name}` : "Welcome back"
        }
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
                await Promise.all([refreshInventory(), fetchStats()]);
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        {renderInsightsHeader()}
        {renderShopSmarter()}

        <View style={styles.row}>
          <StatCard title="Expired" value={summary.expired} />
          <StatCard title="Expiring soon" value={summary.warning} />
          <StatCard title="Other items" value={summary.ok + summary.unknown} />
        </View>

        {urgent.length === 0 ? (
          <ThemedText style={styles.placeholder}>
            Nothing urgent right now!
          </ThemedText>
        ) : (
          <ThemedView style={styles.card}>
            <ThemedText style={styles.cardTitle}>Top priorities</ThemedText>

            {urgent.map((it) => (
              <ThemedText key={it.id} style={styles.itemLine}>
                • {it.name}
                {it.daysLeft === null
                  ? " (unknown)"
                  : it.daysLeft < 0
                    ? " (expired)"
                    : ` (${it.daysLeft}d left)`}
              </ThemedText>
            ))}

            <Pressable
              style={styles.cta}
              onPress={() => router.push("/(tabs)/inventory")}
            >
              <ThemedText style={styles.ctaText}>Go to Inventory</ThemedText>
            </Pressable>
          </ThemedView>
        )}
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
    paddingBottom: 100,
  },
  headerTitle: {
    textAlign: "center",
    marginBottom: 8,
  },
  headerRow: {
    alignItems: "center",
  },
  subtitle: { textAlign: "center", opacity: 0.7, marginBottom: 6 },
  placeholder: { textAlign: "center", marginTop: 12, opacity: 0.7 },

  row: { flexDirection: "row", gap: 10, marginTop: 0 },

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

  card: {
    marginTop: 16,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "rgba(150,150,150,0.08)",
  },
  cardTitle: { fontSize: 16, fontWeight: "800", marginBottom: 8 },
  itemLine: { opacity: 0.85, marginTop: 2 },

  cta: {
    marginTop: 12,
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.light.tint,
  },
  ctaText: { fontWeight: "700", color: "white" },

  insightsSection: {
    marginBottom: 4,
  },
  insightsSectionBlock: {
    backgroundColor: "rgba(37,99,235,0.08)",
    borderRadius: 16,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderWidth: 1,
    borderColor: "#2563EB",
  },
  insightsSectionBlockCollapsed: {
    paddingVertical: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  insightsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  insightsHeaderRowCollapsed: {
    marginBottom: 0,
  },
  insightsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  insightsTitleIcon: {
    marginRight: 8,
  },
  insightsTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  insightCard: {
    backgroundColor: "rgba(150,150,150,0.06)",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.12)",
  },
  insightCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  insightCardTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  insightLoader: {
    marginTop: 4,
  },
  insightPlaceholder: {
    fontSize: 14,
    opacity: 0.8,
  },
  progressBarOuter: {
    flexDirection: "row",
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    marginBottom: 8,
  },
  progressBarSaved: {
    minWidth: 4,
  },
  progressBarWaste: {
    minWidth: 4,
  },
  progressLegend: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  progressLegendText: {
    fontSize: 12,
    opacity: 0.8,
  },
  topSavedRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    gap: 6,
  },
  topSavedRank: {
    fontSize: 14,
    fontWeight: "600",
    opacity: 0.8,
    minWidth: 18,
  },
  topSavedText: {
    fontSize: 14,
    flex: 1,
    opacity: 0.9,
  },
  moneySavedText: {
    fontSize: 16,
    fontWeight: "600",
    opacity: 0.9,
  },
  headerWrapper: {
    paddingBottom: 16,
  },
  shopSmarterCard: {
    backgroundColor: "rgba(150,150,150,0.06)",
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.12)",
  },
  shopSmarterTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  shopSmarterIcon: {
    marginRight: 0,
  },
  shopSmarterTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  shopSmarterSubtitle: {
    fontSize: 12,
    opacity: 0.75,
    marginBottom: 12,
  },
  shopSmarterBlock: {
    marginTop: 8,
  },
  shopSmarterLabel: {
    fontSize: 13,
    fontWeight: "600",
    opacity: 0.9,
    marginBottom: 4,
  },
  shopSmarterBulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginBottom: 4,
  },
  shopSmarterBullet: {
    fontSize: 14,
    opacity: 0.9,
  },
  shopSmarterBulletText: {
    fontSize: 14,
    flex: 1,
    opacity: 0.9,
  },
});
