// app/(tabs)/recipes.tsx
import { FlatList, Pressable, StyleSheet, View, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import { Recipe } from "@/types/recipe";

const DEFAULT_INGREDIENTS = ["spinach", "milk"];
const householdId = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee"; // test household id

export default function RecipesScreen() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const API_BASE =
    process.env.EXPO_PUBLIC_API_BASE ??
    (() => {
      const hostUri =
        Constants.expoConfig?.hostUri ?? Constants.manifest?.debuggerHost;
      const devHost = hostUri ? hostUri.split(":")[0] : null;
      if (Platform.OS === "android") {
        return devHost ? `http://${devHost}:8000` : "http://10.0.2.2:8000";
      }
      return devHost ? `http://${devHost}:8000` : "http://127.0.0.1:8000";
    })();

  useEffect(() => {
    const fetchByIngredients = async (ingredients: string[]) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetch(
          `${API_BASE}/recipes/by-ingredients/scored?household_id=${encodeURIComponent(
            householdId
          )}&ingredients=${encodeURIComponent(ingredients.join(","))}&number=10`
        );
        const data = await res.json();
        if (!res.ok || data.ok === false) {
          throw new Error(data.message || "Failed to load recipes");
        }

        const mapped: Recipe[] = (data.results ?? []).map((item: any) => {
          const uses = item.kit_match?.uses ?? (item.usedIngredients ?? []).map((u: any) => u.name);
          const missing = item.kit_match?.missing ?? (item.missedIngredients ?? []).map((m: any) => m.name);

          return {
            id: String(item.id),
            title: item.title ?? "Untitled recipe",
            uses,
            missing,
            totalIngredients: uses.length + missing.length,
            timeMinutes: item.readyInMinutes ?? 0,
            score: item.kit_match?.score ?? 0, // useful for debugging
          };
        });
        setRecipes(mapped);
      } catch (err: any) {
        setErrorMessage(err?.message ?? "Failed to load recipes");
      } finally {
        setLoading(false);
      }
    };

    fetchByIngredients(DEFAULT_INGREDIENTS);
  }, [API_BASE]);

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>
        {loading ? "Loading recipes..." : "No recipes yet"}
      </ThemedText>
      <ThemedText style={styles.emptySubtitle}>
        {errorMessage ??
          "Add items close to expiring to generate recipes."}
      </ThemedText>
    </View>
  );

  return (
    <ThemedView style={styles.container}>
      {/* Header */}
      <ThemedView style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.centeredTextGroup}>
            <ThemedText type="title">Recipes</ThemedText>
            {recipes.length > 0 && (
              <ThemedText style={styles.subtitle}>
                Based on expiring items
              </ThemedText>
            )}
          </View>

          <Pressable style={[styles.iconButton, styles.rightAction]}>
            <Ionicons name="options-outline" size={24} color="#007AFF" />
          </Pressable>
        </View>
      </ThemedView>

      {/* List */}
      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <RecipeCard
            recipe={item}
            onPress={() => router.push(`/recipes/${item.id}`)}
          />
        )}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.list}
      />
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
    justifyContent: "center",
    alignItems: "center",
    minHeight: 44,
  },
  centeredTextGroup: {
    alignItems: "center",
  },
  rightAction: {
    position: "absolute",
    right: 0,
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
    paddingBottom: 40,
  },
  emptyContainer: {
    marginTop: 100,
    alignItems: "center",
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
