import { View, StyleSheet, Image, Pressable, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import type { RecipeSuggestion } from "@/types/stats";

type Props = {
  recipes: RecipeSuggestion[];
  loading: boolean;
  error: string | null;
  onViewAll?: () => void;
};

export default function RecipeSuggestionsCard({ recipes, loading, error, onViewAll }: Props) {
  if (!loading && !error && recipes.length === 0) return null;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.titleRow}>
        <View style={styles.titleLeft}>
          <Ionicons name="restaurant-outline" size={18} color="#8b5cf6" />
          <ThemedText style={styles.title}>Recipe suggestions</ThemedText>
        </View>

        {onViewAll && (
          <Pressable onPress={onViewAll} style={styles.viewAllBtn}>
            <ThemedText style={styles.viewAllText}>View all</ThemedText>
            <Ionicons name="chevron-forward" size={13} color="#007AFF" />
          </Pressable>
        )}
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color="#8b5cf6" />
          <ThemedText style={styles.loadingText}>Finding recipes…</ThemedText>
        </View>
      ) : error ? (
        <ThemedText style={styles.errorText}>{error}</ThemedText>
      ) : (
        <>
          {recipes.slice(0, 2).map((recipe, idx) => (
            <View
              key={recipe.id}
              style={[styles.row, idx === recipes.slice(0, 2).length - 1 && styles.rowLast]}
            >
              <View style={styles.rowLeft}>
                {recipe.image ? (
                  <Image source={{ uri: recipe.image }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbFallback]}>
                    <Ionicons name="restaurant-outline" size={12} color="#8b5cf6" />
                  </View>
                )}

                <ThemedText numberOfLines={1} style={styles.recipeName}>
                  {recipe.title}
                </ThemedText>
              </View>

              <Ionicons name="chevron-forward" size={14} color="rgba(150,150,150,0.6)" />
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(150,150,150,0.07)",
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.12)",
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  titleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  title: {
    fontSize: 15,
    fontWeight: "700",
  },

  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  viewAllText: {
    fontSize: 13,
    color: "#007AFF",
    fontWeight: "600",
  },

  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  loadingText: {
    fontSize: 13,
    opacity: 0.6,
  },

  errorText: {
    fontSize: 13,
    opacity: 0.6,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.08)",
  },

  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },

  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
    marginRight: 10,
  },

  thumb: {
    width: 26,
    height: 26,
    borderRadius: 6,
  },

  thumbFallback: {
    backgroundColor: "rgba(139,92,246,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },

  recipeName: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
});