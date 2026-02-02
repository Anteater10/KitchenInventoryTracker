// app/(tabs)/recipes.tsx
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import RecipeCard from "@/components/recipeCard";
import { Recipe } from "@/types/recipe";

const MOCK_RECIPES: Recipe[] = [
  {
    id: "r1",
    title: "Creamy Spinach Pasta",
    items: ["Whole Milk", "Fresh Spinach"],
    totalIngredients: 7,
    timeMinutes: 25,
  },
  {
    id: "r2",
    title: "Spinach Omelette",
    items: ["Fresh Spinach", "Milk"],
    totalIngredients: 5,
    timeMinutes: 10,
  },
];

export default function RecipesScreen() {
  const [recipes] = useState<Recipe[]>(MOCK_RECIPES);

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>No recipes yet</ThemedText>
      <ThemedText style={styles.emptySubtitle}>
        Add items close to expiring to generate recipes.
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
            onPress={() => {
              /* navigate to recipe detail */
            }}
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
