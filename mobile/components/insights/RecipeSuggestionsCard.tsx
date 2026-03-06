// mobile/components/insights/RecipeSuggestionsCard.tsx
import { View, StyleSheet, Image, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import type { RecipeSuggestion } from "@/types/stats";

type Props = {
  recipes: RecipeSuggestion[];
  loading: boolean;
  error: string | null;
};

export default function RecipeSuggestionsCard({ recipes, loading, error }: Props) {
    if (!loading && !error && recipes.length === 0) return null;
    return (
    <ThemedView style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="restaurant-outline" size={18} color="#8b5cf6" />
        <ThemedText style={styles.title}>Recipe suggestions</ThemedText>
      </View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color="#8b5cf6" />
          <ThemedText style={styles.placeholder}> Finding recipes…</ThemedText>
        </View>
      ) : error ? (
        <ThemedText style={styles.placeholder}>{error}</ThemedText>
      ) : recipes.length === 0 ? (
        <ThemedText style={styles.placeholder}>
          No recipes found for your expiring items right now.
        </ThemedText>
      ) : (
        recipes.map((recipe, idx) => (
          <View
            key={recipe.id}
            style={[
              styles.recipeRow,
              idx === recipes.length - 1 && styles.recipeRowLast,
            ]}
          >
            {recipe.image ? (
              <Image
                source={{ uri: recipe.image }}
                style={styles.thumb}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]}>
                <Ionicons name="restaurant-outline" size={20} color="#8b5cf6" />
              </View>
            )}
            <View style={styles.recipeInfo}>
              <ThemedText style={styles.recipeTitle} numberOfLines={2}>
                {recipe.title}
              </ThemedText>
              <View style={styles.tagRow}>
                <View style={styles.tag}>
                  <Ionicons name="checkmark-circle-outline" size={12} color="#22c55e" />
                  <ThemedText style={[styles.tagText, { color: "#22c55e" }]}>
                    {recipe.usedIngredientCount} have
                  </ThemedText>
                </View>
                {recipe.missedIngredientCount > 0 && (
                  <View style={styles.tag}>
                    <Ionicons name="add-circle-outline" size={12} color="#f59e0b" />
                    <ThemedText style={[styles.tagText, { color: "#f59e0b" }]}>
                      {recipe.missedIngredientCount} needed
                    </ThemedText>
                  </View>
                )}
              </View>
              {recipe.kit_expiring.uses_expiring.length > 0 && (
                <ThemedText style={styles.expiringNote} numberOfLines={1}>
                  Uses: {recipe.kit_expiring.uses_expiring.join(", ")}
                </ThemedText>
              )}
            </View>
          </View>
        ))
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    backgroundColor: "rgba(150,150,150,0.07)",
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.12)",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 10,
  },
  title: { fontSize: 15, fontWeight: "700" },
  loadingRow: { flexDirection: "row", alignItems: "center" },
  placeholder: { fontSize: 14, opacity: 0.7 },
  recipeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.08)",
  },
  recipeRowLast: { borderBottomWidth: 0, marginBottom: 0, paddingBottom: 0 },
  thumb: { width: 60, height: 60, borderRadius: 10 },
  thumbPlaceholder: {
    backgroundColor: "rgba(139,92,246,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  recipeInfo: { flex: 1 },
  recipeTitle: { fontSize: 14, fontWeight: "600", marginBottom: 5 },
  tagRow: { flexDirection: "row", gap: 10, marginBottom: 3 },
  tag: { flexDirection: "row", alignItems: "center", gap: 3 },
  tagText: { fontSize: 12, fontWeight: "600" },
  expiringNote: { fontSize: 11, opacity: 0.55, fontStyle: "italic" },
});