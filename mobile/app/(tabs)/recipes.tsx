// app/(tabs)/recipes.tsx
import { FlatList, Pressable, StyleSheet, View, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState, useCallback } from "react";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import { Recipe } from "@/types/recipe";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";

export default function RecipesScreen() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { items, householdId } = useInventory();
  const { session } = useAuth();

  const fetchByIngredients = useCallback(async (ingredients: string[]) => {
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
          householdId
        )}&ingredients=${encodeURIComponent(ingredients.join(","))}&number=10`
      ,
        {
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : undefined,
        }
      );
      const data = await res.json();
      
      if (!res.ok || data.ok === false) {
        throw new Error(data.message || "Failed to load recipes");
      }

      let mapped: Recipe[] = (data.results ?? []).map((item: any) => ({
        id: String(item.id),
        title: item.title ?? "Untitled recipe",
        uses: item.kit_match?.uses ?? (item.usedIngredients ?? []).map((u: any) => u.name),
        missing: item.kit_match?.missing ?? (item.missedIngredients ?? []).map((m: any) => m.name),
        totalIngredients: (item.kit_match?.uses?.length ?? 0) + (item.kit_match?.missing?.length ?? 0),
        timeMinutes: item.readyInMinutes ?? 0,
        score: item.kit_match?.score ?? 0, // useful for debugging
        usesExpiringSoon: item.kit_match?.uses_expiring_soon ?? [],
        expiringCount: (item.kit_match?.uses_expiring_soon ?? []).length,
      }));

      mapped = mapped.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
      setRecipes(mapped);
    } catch (err: any) {
      setErrorMessage(err?.message ?? "Failed to load recipes");
    } finally {
      setLoading(false);
    }
  }, [householdId, session?.access_token]);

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
      {/* Header */}
      <ThemedView style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.centeredTextGroup}>
            <ThemedText type="title">Recipes</ThemedText>
            {!loading && recipes.length > 0 && (
              <ThemedText style={styles.subtitle}>
                Based on expiring items
              </ThemedText>
            )}
          </View>

          <View style={styles.rightActions}>
            <Pressable
              style={[styles.iconButton]}
              onPress={() => router.push("/(auth)/household")}
            >
              <Ionicons name="people-outline" size={22} color="#007AFF" />
            </Pressable>
            <Pressable style={[styles.iconButton]}>
              <Ionicons name="options-outline" size={24} color="#007AFF" />
            </Pressable>
          </View>
        </View>
      </ThemedView>

      {loading && recipes.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <ThemedText style={styles.loadingText}>Finding recipes...</ThemedText>
        </View>
      ) : (
        <FlatList
          data={recipes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              onPress={() => 
                router.push({
                  pathname: "/recipes/[id]" as any,
                  params: { id: item.id }
                })
              }
            />
          )}
          onRefresh={() => fetchByIngredients(items.map((it) => it.name))}
          refreshing={loading}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <ThemedText style={styles.emptyTitle}>No recipes yet</ThemedText>
              <ThemedText style={styles.emptySubtitle}>
                {errorMessage ?? "Add items close to expiring to generate recipes."}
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
    flexDirection: 'row',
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
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
