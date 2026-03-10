// app/(tabs)/recipes.tsx
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  FlatList,
  StyleSheet,
  View,
  ActivityIndicator,
  Pressable,
  ScrollView,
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
import { sortRecipesByFootprint, scoreRecipe } from "@/utils/recipeFootprint";
import type { SortMode } from "@/utils/recipeFootprint";
import type { FootprintInfo } from "@/components/recipeCard";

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

const FOOTPRINT_PILLS: { mode: Exclude<SortMode, "default">; label: string; color: string }[] = [
  { mode: "carbon", label: "🌿 Carbon", color: "#f59e0b" },
  { mode: "land",   label: "🌱 Land",   color: "#22c55e" },
  { mode: "water",  label: "💧 Water",  color: "#3b82f6" },
];

export default function RecipesScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [showMakeableOnly, setShowMakeableOnly] = useState(false);
  const [footprintSort, setFootprintSort] = useState<SortMode>("default");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { items, householdId, refreshInventory } = useInventory();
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

        const mapped: Recipe[] = (data.results ?? []).map(toMappedRecipe);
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

  const ingredientNames = items
    .map((it) => it.name)
    .filter(Boolean)
    .map((n) => n.trim())
    .filter((n) => n.length > 0);

  const filteredRecipes = useMemo((): Recipe[] => {
    const base = showMakeableOnly ? recipes.filter(isHundredPercentMatch) : recipes;
    return sortRecipesByFootprint(base as any[], footprintSort) as Recipe[];
  }, [recipes, showMakeableOnly, footprintSort]);

  const getFootprintForRecipe = (recipe: Recipe): FootprintInfo | undefined => {
    if (footprintSort === "default") return undefined;
    const scores = scoreRecipe(recipe as any);
    const valueMap = { carbon: scores.co2_kg, land: scores.land_m2, water: scores.water_l };
    const value = valueMap[footprintSort];
    if (value === 0) return undefined;
    return { mode: footprintSort, value };
  };

  const emptyStateMessage = showMakeableOnly
    ? "No 100% match recipes found. Try turning off this filter to see more options."
    : errorMessage ?? "Add items close to expiring to generate recipes.";

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Recipes"
        subtitle="Based on expiring items"
        showProfileButton
      />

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
              Can make now
            </ThemedText>
          </Pressable>

          {FOOTPRINT_PILLS.map((opt) => {
            const active = footprintSort === opt.mode;
            return (
              <Pressable
                key={opt.mode}
                onPress={() => setFootprintSort(active ? "default" : opt.mode)}
                style={[
                  styles.filterPill,
                  active && {
                    backgroundColor: opt.color + "22",
                    borderColor: opt.color,
                    borderWidth: 1,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.pillText,
                    active && { color: opt.color, fontWeight: "600" },
                  ]}
                >
                  {opt.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && recipes.length === 0 ? (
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
              footprint={getFootprintForRecipe(item)}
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
              await fetchByIngredients(ingredientNames);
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
});
