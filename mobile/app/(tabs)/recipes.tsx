// app/(tabs)/recipes.tsx
import { useEffect, useState, useCallback } from "react";
import {
  FlatList,
  StyleSheet,
  View,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import UniversalHeader from "@/components/UniversalHeader";
import { Recipe } from "@/types/recipe";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { Colors } from "@/constants/theme";

export default function RecipesScreen() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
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

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Recipes"
        subtitle="Based on expiring items"
        showProfileButton
      />

      {loading && recipes.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.light.tint} />
          <ThemedText style={styles.loadingText}>Finding recipes...</ThemedText>
        </View>
      ) : (
        <FlatList
          data={recipes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              onPress={() => router.push(`/recipes/${item.id}`)}
            />
          )}
          onRefresh={async () => {
            setRefreshing(true);
            try {
              await refreshInventory();
              await fetchByIngredients(items.map((it) => it.name));
            } finally {
              setRefreshing(false);
            }
          }}
          refreshing={refreshing}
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
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 90,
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
