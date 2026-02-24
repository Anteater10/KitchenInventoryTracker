// app/(tabs)/recipes.tsx
import React, { useEffect, useState, useCallback } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import UniversalHeader from "@/components/UniversalHeader";
import { Recipe } from "@/types/recipe";
import type { WeeklyStats } from "@/types/stats";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { Colors } from "@/constants/theme";

export default function RecipesScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const { items, householdId } = useInventory();
  const { session } = useAuth();

  const fetchByIngredients = useCallback(
    async (ingredients: string[]) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (!householdId) {
          setRecipes([]);
          setErrorMessage("Select a household to see recipes.");
          return;
        }
        const res = await fetch(
          `${API_BASE_URL}/recipes/by-ingredients/scored?household_id=${encodeURIComponent(
            householdId,
          )}&ingredients=${encodeURIComponent(ingredients.join(","))}&number=10`,
          {
            headers: session?.access_token
              ? { Authorization: `Bearer ${session.access_token}` }
              : undefined,
          },
        );
        const data = await res.json();

        if (!res.ok || data.ok === false) {
          throw new Error(data.message || "Failed to load recipes");
        }

        let mapped: Recipe[] = (data.results ?? []).map((item: any) => {
          const kitScore = item.kit_match?.score ?? 0;

          return {
            id: String(item.id),
            title: item.title ?? "Untitled recipe",
            kit_match: {
              score: kitScore,
              uses:
                item.kit_match?.uses ??
                (item.usedIngredients ?? []).map((u: any) => u.name),
              missing:
                item.kit_match?.missing ??
                (item.missedIngredients ?? []).map((m: any) => m.name),
              uses_expiring_soon: item.kit_match?.uses_expiring_soon ?? [],
            },
            score: kitScore,
            readyInMinutes: item.readyInMinutes ?? 0,
            timeMinutes: item.readyInMinutes ?? 0,
            totalIngredients:
              (item.usedIngredients?.length ?? 0) +
              (item.missedIngredients?.length ?? 0),
          };
        });

        mapped.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
        setRecipes(mapped);
      } catch (err: any) {
        setErrorMessage(err?.message ?? "Failed to load recipes");
      } finally {
        setLoading(false);
      }
    },
    [householdId, session?.access_token],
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
      setStats(data as WeeklyStats);
    } catch (err: any) {
      setStatsError(err?.message ?? "Couldn't load insights");
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  }, [householdId, session?.access_token]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    const names = items
      .map((it) => it.name)
      .filter(Boolean)
      .map((n) => n.trim())
      .filter((n) => n.length > 0);
    if (names.length === 0) {
      setRecipes([]);
      setLoading(false);
      setErrorMessage("Add inventory items to get recipe suggestions.");
      return;
    }
    fetchByIngredients(names);
  }, [items, fetchByIngredients]);

  const totalRemoved =
    stats != null
      ? stats.by_status.consumed.total_quantity +
        stats.by_status.discarded.total_quantity
      : 0;
  const savedRatio =
    totalRemoved > 0 && stats != null
      ? stats.by_status.consumed.total_quantity / totalRemoved
      : 0.5;

  const renderInsightsHeader = () => (
    <View style={styles.headerWrapper}>
      {/* Weekly insights – distinct block with icon */}
      <View style={[styles.insightsSection, styles.insightsSectionBlock]}>
        <View style={styles.insightsTitleRow}>
          <Ionicons
            name="stats-chart"
            size={22}
            color="#007AFF"
            style={styles.insightsTitleIcon}
          />
          <ThemedText style={styles.insightsTitle}>Weekly insights</ThemedText>
        </View>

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
              color="#007AFF"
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
                <Ionicons name="pie-chart-outline" size={20} color="#22c55e" />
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
                    <ThemedText style={styles.topSavedText} numberOfLines={1}>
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
                <Ionicons name="wallet-outline" size={20} color="#007AFF" />
                <ThemedText style={styles.insightCardTitle}>
                  Money saved
                </ThemedText>
              </View>
              {stats.money_saved_estimate != null &&
              stats.money_saved_estimate > 0 ? (
                <ThemedText style={styles.moneySavedText}>
                  ~${stats.money_saved_estimate.toFixed(2)} (estimate from items
                  used)
                </ThemedText>
              ) : (
                <ThemedText style={styles.insightPlaceholder}>
                  {'Mark items as "Consumed" to see your savings estimate.'}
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
      </View>

      {/* Clear separator and Recipe matches section label */}
      <View style={styles.recipeSectionDivider} />
      <View style={styles.recipeSectionHeader}>
        <Ionicons
          name="restaurant-outline"
          size={20}
          color={colors.tint}
          style={styles.recipeSectionIcon}
        />
        <ThemedText style={styles.recipeSectionTitle}>
          Recipe matches
        </ThemedText>
      </View>
      <ThemedText style={styles.recipeSectionSubtitle}>
        Based on your inventory
      </ThemedText>
    </View>
  );

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Recipes"
        subtitle="Based on expiring items"
        showProfileButton
      />

      {loading && recipes.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <ThemedText style={styles.loadingText}>Finding recipes...</ThemedText>
        </View>
      ) : (
        <FlatList
          data={recipes}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderInsightsHeader}
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              onPress={() => router.push(`/recipes/${item.id}`)}
            />
          )}
          onRefresh={() => {
            fetchStats();
            fetchByIngredients(items.map((it) => it.name));
          }}
          refreshing={loading}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <ThemedText style={styles.emptyTitle}>No recipes yet</ThemedText>
              <ThemedText style={styles.emptySubtitle}>
                {errorMessage ??
                  "Add items close to expiring to generate recipes."}
              </ThemedText>
            </View>
          }
          contentContainerStyle={styles.list}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    minHeight: 44,
  },
  centeredTextGroup: {
    alignItems: "center",
  },
  rightActions: {
    position: "absolute",
    right: 0,
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    padding: 8,
    backgroundColor: "rgba(150,150,150,0.15)",
    borderRadius: 12,
  },
  subtitle: {
    fontSize: 14,
    opacity: 0.6,
    marginTop: 2,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 90,
  },
  headerWrapper: {
    paddingBottom: 8,
  },
  insightsSection: {
    marginBottom: 4,
  },
  insightsSectionBlock: {
    backgroundColor: "rgba(0,122,255,0.06)",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(0,122,255,0.15)",
  },
  insightsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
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
  recipeSectionDivider: {
    height: 1,
    backgroundColor: "rgba(150,150,150,0.25)",
    marginVertical: 20,
    marginHorizontal: 4,
  },
  recipeSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  recipeSectionIcon: {
    marginRight: 8,
  },
  recipeSectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  recipeSectionSubtitle: {
    fontSize: 13,
    opacity: 0.65,
    marginBottom: 12,
    paddingHorizontal: 4,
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 15,
    fontSize: 16,
    opacity: 0.7,
  },
  emptyContainer: {
    marginTop: 100,
    alignItems: "center",
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    opacity: 0.6,
    textAlign: "center",
  },
});
