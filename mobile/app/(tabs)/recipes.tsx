// app/(tabs)/recipes.tsx
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  FlatList,
  StyleSheet,
  View,
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
} from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import UniversalHeader from "@/components/UniversalHeader";
import { Recipe, RecipeIngredient } from "@/types/recipe";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Ionicons } from "@expo/vector-icons";

const isHundredPercentMatch = (recipe: Recipe): boolean =>
  Number(recipe.kit_match?.score ?? recipe.score ?? 0) >= 100;

const toRecipeIngredient = (ingredient: any): RecipeIngredient => ({
  name: ingredient?.name,
  original: ingredient?.original,
  amount:
    typeof ingredient?.amount === "number"
      ? ingredient.amount
      : Number.isFinite(Number(ingredient?.amount))
        ? Number(ingredient.amount)
        : undefined,
  unit: ingredient?.unit,
});

const toMappedRecipe = (item: any): Recipe => {
  const kitScore = item.kit_match?.score ?? 0;
  const usedIngredients: RecipeIngredient[] = (item.usedIngredients ?? []).map(toRecipeIngredient);
  const missedIngredients: RecipeIngredient[] = (item.missedIngredients ?? []).map(toRecipeIngredient);

  return {
    id: String(item.id),
    title: item.title ?? "Untitled recipe",
    usedIngredients,
    missedIngredients,
    kit_match: {
      score: kitScore,
      uses: item.kit_match?.uses ?? usedIngredients.map((u) => u.name).filter(Boolean),
      missing: item.kit_match?.missing ?? missedIngredients.map((m) => m.name).filter(Boolean),
      uses_expiring_soon: item.kit_match?.uses_expiring_soon ?? [],
    },
    score: kitScore,
    readyInMinutes: item.readyInMinutes ?? 0,
    timeMinutes: item.readyInMinutes ?? 0,
    totalIngredients: usedIngredients.length + missedIngredients.length,
  };
};



export default function RecipesScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"suggested" | "search">("suggested");
  const [suggestedRecipes, setSuggestedRecipes] = useState<Recipe[]>([]);
  const [searchResults, setSearchResults] = useState<Recipe[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [lastSearchQuery, setLastSearchQuery] = useState("");
  const [showMakeableOnly, setShowMakeableOnly] = useState(false);
  const [loadingSuggested, setLoadingSuggested] = useState(true);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchRefreshing, setSearchRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchErrorMessage, setSearchErrorMessage] = useState<string | null>(null);
  const { items, householdId, refreshInventory } = useInventory();
  const [ecoModeEnabled, setEcoModeEnabled] = useState(false);
  const [ecoModeLoading, setEcoModeLoading] = useState(false);
  const { session } = useAuth();

  // Client-side caches to reduce redundant API calls
  const suggestedCacheRef = useRef<{
    key: string;
    data: Recipe[];
    timestamp: number;
  } | null>(null);
  const searchCacheRef = useRef<Map<string, { data: Recipe[]; timestamp: number }>>(new Map());
  const MOBILE_CACHE_TTL = 10 * 60 * 1000; // 10 min

  const fetchByIngredients = useCallback(
    async (ingredients: string[], opts?: { force?: boolean }) => {
      setLoadingSuggested(true);
      setErrorMessage(null);
      try {
        if (!householdId) {
          setSuggestedRecipes([]);
          setErrorMessage("Select a household to see recipes.");
          return;
        }
        const sortModeQuery = ecoModeEnabled ? "&sort_mode=eco" : "";

        const cacheKey = [...ingredients].sort().join(",").toLowerCase();
        const now = Date.now();
        if (
          !opts?.force &&
          suggestedCacheRef.current &&
          suggestedCacheRef.current.key === cacheKey &&
          now - suggestedCacheRef.current.timestamp < MOBILE_CACHE_TTL
        ) {
          setSuggestedRecipes(suggestedCacheRef.current.data);
          setEcoModeLoading(false);
          setLoadingSuggested(false);
          return;
        }

        const res = await fetch(
          `${API_BASE_URL}/recipes/by-ingredients/scored?household_id=${encodeURIComponent(
            householdId,
          )}&ingredients=${encodeURIComponent(ingredients.join(","))}&number=10${sortModeQuery}`,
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

        let mapped: Recipe[] = (data.results ?? []).map(toMappedRecipe);
        if (!ecoModeEnabled) {
          mapped.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
        }
        setSuggestedRecipes(mapped);
        suggestedCacheRef.current = { key: cacheKey, data: mapped, timestamp: Date.now() };
      } catch (err: any) {
        setErrorMessage(err?.message ?? "Failed to load recipes");
      } finally {
        setEcoModeLoading(false);
        setLoadingSuggested(false);
      }
    },
    [householdId, session?.access_token, ecoModeEnabled],
  );

  const fetchSearchRecipes = useCallback(
    async (
      query: string,
      opts?: {
        force?: boolean;
        isRefresh?: boolean;
      },
    ) => {
      const trimmed = query.trim();
      if (!trimmed) {
        setSearchResults([]);
        setSearchErrorMessage(null);
        setLastSearchQuery("");
        return;
      }
      if (!opts?.force && trimmed === lastSearchQuery) {
        return;
      }

      // Check client-side cache (bypass on pull-to-refresh)
      const cacheKeyLower = trimmed.toLowerCase();
      const now = Date.now();
      if (!opts?.isRefresh && !opts?.force) {
        const cached = searchCacheRef.current.get(cacheKeyLower);
        if (cached && now - cached.timestamp < MOBILE_CACHE_TTL) {
          setSearchResults(cached.data);
          setLastSearchQuery(trimmed);
          return;
        }
      }

      if (opts?.isRefresh) {
        setSearchRefreshing(true);
      } else {
        setLoadingSearch(true);
      }
      setSearchErrorMessage(null);

      try {
        const res = await fetch(
          `${API_BASE_URL}/recipes/search?query=${encodeURIComponent(trimmed)}&number=10`,
          {
            headers: session?.access_token
              ? { Authorization: `Bearer ${session.access_token}` }
              : undefined,
          },
        );
        const data = await res.json();
        if (!res.ok || data.ok === false) {
          throw new Error(data.message || "Failed to search recipes");
        }
        const mapped: Recipe[] = (data.results ?? []).map(toMappedRecipe);
        setSearchResults(mapped);
        setLastSearchQuery(trimmed);
        searchCacheRef.current.set(cacheKeyLower, { data: mapped, timestamp: Date.now() });
      } catch (err: any) {
        setSearchErrorMessage(err?.message ?? "Failed to search recipes");
      } finally {
        if (opts?.isRefresh) {
          setSearchRefreshing(false);
        } else {
          setLoadingSearch(false);
        }
      }
    },
    [lastSearchQuery, session?.access_token],
  );

  useEffect(() => {
    const names = items
      .map((it) => it.name)
      .filter(Boolean)
      .map((n) => n.trim())
      .filter((n) => n.length > 0);
    if (names.length === 0) {
      setSuggestedRecipes([]);
      setEcoModeLoading(false);
      setLoadingSuggested(false);
      setErrorMessage("Add inventory items to get recipe suggestions.");
      return;
    }
    fetchByIngredients(names);
  }, [items, fetchByIngredients]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  useEffect(() => {
    if (activeTab !== "search") return;
    const query = debouncedSearchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchErrorMessage(null);
      setLastSearchQuery("");
      setLoadingSearch(false);
      return;
    }
    void fetchSearchRecipes(query);
  }, [activeTab, debouncedSearchQuery, fetchSearchRecipes]);

  const ingredientNames = items
    .map((it) => it.name)
    .filter(Boolean)
    .map((n) => n.trim())
    .filter((n) => n.length > 0);

  const filteredRecipes = useMemo((): Recipe[] => {
  return showMakeableOnly
    ? suggestedRecipes.filter(isHundredPercentMatch)
    : suggestedRecipes;
  }, [suggestedRecipes, showMakeableOnly]);

  const emptyStateMessage = showMakeableOnly
    ? "No 100% match recipes found. Try turning off this filter to see more options."
    : errorMessage ?? "Add items close to expiring to generate recipes.";

  const searchEmptyStateMessage =
    searchErrorMessage ??
    (searchQuery.trim().length === 0
      ? "Search by recipe name or ingredient."
      : "Try another search term.");

  const handleEcoModeToggle = () => {
    if (ecoModeLoading) {
      return;
    }
    setEcoModeLoading(true);
    setEcoModeEnabled((prev) => !prev);
  };

  const ecoLoadingIndicatorColor =
    ecoModeEnabled || colorScheme === "dark" ? "white" : "#14532d";

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Recipes"
        subtitle="Based on expiring items"
        showProfileButton
      />

      <View style={styles.segmentedRow}>
        <Pressable
          onPress={() => setActiveTab("suggested")}
          style={[
            styles.segmentButton,
            activeTab === "suggested" && styles.segmentButtonActive,
          ]}
        >
          <ThemedText
            style={[
              styles.segmentButtonText,
              activeTab === "suggested" && styles.segmentButtonTextActive,
            ]}
          >
            Suggested
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab("search")}
          style={[
            styles.segmentButton,
            activeTab === "search" && styles.segmentButtonActive,
          ]}
        >
          <ThemedText
            style={[
              styles.segmentButtonText,
              activeTab === "search" && styles.segmentButtonTextActive,
            ]}
          >
            Search
          </ThemedText>
        </Pressable>
      </View>

      {activeTab === "search" && (
        <View style={styles.searchContainer}>
          <View style={styles.searchInputWrapper}>
            <Ionicons name="search" size={18} color="rgba(120,120,120,0.9)" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={() => void fetchSearchRecipes(searchQuery, { force: true })}
              placeholder="Search recipes..."
              placeholderTextColor="rgba(120,120,120,0.9)"
              returnKeyType="search"
              style={[
                styles.searchInput,
                { color: colorScheme === "dark" ? "#f3f4f6" : "#111827" },
              ]}      
              clearButtonMode="while-editing"
            />
          </View>
        </View>
      )}

      {activeTab === "suggested" ? (
        <>
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterBar}
            >
              <Pressable
                onPress={() => setShowMakeableOnly((prev) => !prev)}
                style={[
                  styles.filterPill,
                  showMakeableOnly && styles.filterPillActive,
                  colorScheme === "light" &&
                    showMakeableOnly && { backgroundColor: "rgba(0, 122, 255, 0.12)" },
                ]}
              >
                <ThemedText
                  style={[
                    styles.pillText,
                    showMakeableOnly && styles.pillTextActive,
                    showMakeableOnly && colorScheme === "light" && { color: "#111827" },
                  ]}
                >
                  Can Make Now
                </ThemedText>
                {showMakeableOnly && (
                  <Ionicons
                    name="close-circle"
                    size={14}
                    color={colorScheme === "light" ? "#111827" : "white"}
                    style={styles.closeIcon}
                  />
                )}
              </Pressable>

              <Pressable
                onPress={handleEcoModeToggle}
                disabled={ecoModeLoading}
                style={[
                  styles.filterPill,
                  ecoModeEnabled && styles.ecoPillActive,
                  colorScheme === "light" &&
                    ecoModeEnabled && { backgroundColor: "rgba(34, 197, 94, 0.18)" },
                  ecoModeLoading && styles.filterPillDisabled,
                ]}
              >
                <ThemedText
                  style={[
                    styles.pillText,
                    ecoModeEnabled && styles.ecoPillTextActive,
                    ecoModeEnabled && colorScheme === "light" && { color: "#14532d" },
                  ]}
                >
                  Environmental Priority
                </ThemedText>
                {ecoModeLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={ecoLoadingIndicatorColor}
                    style={styles.closeIcon}
                  />
                ) : (
                  ecoModeEnabled && (
                    <Ionicons
                      name="close-circle"
                      size={14}
                      color={colorScheme === "light" ? "#14532d" : "white"}
                      style={styles.closeIcon}
                    />
                  )
                )}
              </Pressable>
            </ScrollView>
      </View>

          {loadingSuggested && suggestedRecipes.length === 0 ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.light.tint} />
              <ThemedText style={styles.loadingText}>Finding recipes...</ThemedText>
            </View>
          ) : (
            <FlatList
              data={filteredRecipes}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <RecipeCard
                  recipe={item}
                  onPress={() =>
                    router.push({
                      pathname: "/recipes/[id]",
                      params: {
                        id: item.id,
                        canMakeNow: String(isHundredPercentMatch(item)),
                        usedIngredientsDetailed: JSON.stringify(item.usedIngredients ?? []),
                        missingIngredients: JSON.stringify(
                          (item.kit_match?.missing ?? []).filter(Boolean),
                        ),
                        missedIngredientsDetailed: JSON.stringify(item.missedIngredients ?? []),
                      },
                    })
                  }
                />
              )}
              onRefresh={async () => {
                setRefreshing(true);
                try {
                  await refreshInventory();
                  await fetchByIngredients(ingredientNames, { force: true });
                } finally {
                  setRefreshing(false);
                }
              }}
              refreshing={refreshing}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <ThemedText style={styles.emptyTitle}>
                    {showMakeableOnly ? "No makeable recipes found" : "No recipes yet"}
                  </ThemedText>
                  <ThemedText style={styles.emptySubtitle}>
                    {emptyStateMessage}
                  </ThemedText>
                </View>
              }
              contentContainerStyle={styles.list}
            />
          )}
        </>
      ) : loadingSearch && searchResults.length === 0 ? (
        <View style={styles.list}>
          {[0, 1, 2].map((item) => (
            <View key={item} style={styles.skeletonCard}>
              <View style={styles.skeletonLineLg} />
              <View style={styles.skeletonLineMd} />
              <View style={styles.skeletonLineSm} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={searchResults}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              onPress={() =>
                router.push({
                  pathname: "/recipes/[id]",
                  params: {
                    id: item.id,
                    canMakeNow: String(isHundredPercentMatch(item)),
                    usedIngredientsDetailed: JSON.stringify(item.usedIngredients ?? []),
                    missingIngredients: JSON.stringify(
                      (item.kit_match?.missing ?? []).filter(Boolean),
                    ),
                    missedIngredientsDetailed: JSON.stringify(item.missedIngredients ?? []),
                  },
                })
              }
            />
          )}
          onRefresh={async () => {
            if (searchQuery.trim().length === 0) {
              return;
            }
            await fetchSearchRecipes(searchQuery, { force: true, isRefresh: true });
          }}
          refreshing={searchRefreshing}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <ThemedText style={styles.emptyTitle}>
                {searchQuery.trim().length > 0 ? "No recipes found" : "Search recipes"}
              </ThemedText>
              <ThemedText style={styles.emptySubtitle}>
                {searchEmptyStateMessage}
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
  segmentedRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 6,
    borderRadius: 12,
    backgroundColor: "rgba(150,150,150,0.12)",
    padding: 4,
    gap: 4,
  },
  ecoPillActive: {
    backgroundColor: "rgba(34,197,94,0.22)",
    paddingRight: 6,
  },
  ecoPillTextActive: {
    color: "white",
    fontWeight: "600",
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 10,
  },
  segmentButtonActive: {
    backgroundColor: Colors.light.tint,
  },
  segmentButtonText: {
    fontSize: 13,
    fontWeight: "600",
    opacity: 0.8,
  },
  segmentButtonTextActive: {
    color: "#fff",
    opacity: 1,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 90,
  },
  filterBar: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 2,
  },
  searchInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.4)",
    backgroundColor: "rgba(150,150,150,0.08)",
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontSize: 15,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.1)",
    marginRight: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  filterPillActive: {
    backgroundColor: "rgba(37,99,235,0.22)",
    paddingRight: 6,
  },
  filterPillDisabled: {
    opacity: 0.8,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "500",
  },
  pillTextActive: {
    color: "white",
    fontWeight: "600",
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
  skeletonCard: {
    borderRadius: 16,
    marginBottom: 12,
    padding: 16,
    backgroundColor: "rgba(150,150,150,0.15)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.2)",
  },
  skeletonLineLg: {
    height: 16,
    width: "70%",
    borderRadius: 6,
    marginBottom: 10,
    backgroundColor: "rgba(150,150,150,0.25)",
  },
  skeletonLineMd: {
    height: 12,
    width: "90%",
    borderRadius: 6,
    marginBottom: 10,
    backgroundColor: "rgba(150,150,150,0.2)",
  },
  skeletonLineSm: {
    height: 12,
    width: "35%",
    borderRadius: 6,
    backgroundColor: "rgba(150,150,150,0.2)",
  },
  closeIcon: {
    marginLeft: 6,
    opacity: 0.8,
  },
});
