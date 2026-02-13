// mobile/components/recipeCard.tsx
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "./themed-text";
import { ThemedView } from "./themed-view";
import { Recipe } from "@/types/recipe";

export default function RecipeCard({
  recipe,
  onPress,
}: {
  recipe: Recipe;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <ThemedView style={styles.card}>
        <View style={styles.headerRow}>
          <ThemedText style={styles.title}>{recipe.title}</ThemedText>
          <Ionicons name="chevron-forward" size={18} color="rgba(150,150,150,0.6)" />
        </View>

        <ThemedText style={styles.uses}>
          Uses: {recipe.uses.join(", ")}
        </ThemedText>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={14} />
            <ThemedText style={styles.metaText}>
              {recipe.timeMinutes} min
            </ThemedText>
          </View>

          <View style={styles.metaItem}>
            <Ionicons name="list-outline" size={14} />
            <ThemedText style={styles.metaText}>
              {recipe.totalIngredients} ingredients
            </ThemedText>
          </View>

          <View>
            {recipe.expiringCount ? recipe.expiringCount > 0 && (
              <ThemedView style={styles.expireBadge}>
                <ThemedText style={styles.expireBadgeText}>
                  {recipe.expiringCount} expiring
                </ThemedText>
              </ThemedView>
            ) : null}
          </View>
        </View>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: "rgba(150,150,150,0.08)",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  uses: {
    marginTop: 6,
    fontSize: 14,
    opacity: 0.7,
  },
  metaRow: {
    flexDirection: "row",
    marginTop: 12,
    gap: 16,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    fontSize: 13,
    opacity: 0.7,
  },
  expireBadge: {
    backgroundColor: "#FFEDD5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 8,
  },
  expireBadgeText: {
    color: "#B45309",
    fontSize: 12,
    fontWeight: "600",
  },
});
