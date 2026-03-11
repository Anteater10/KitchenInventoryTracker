// mobile/components/recipeCard.tsx
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "./themed-text";
import { ThemedView } from "./themed-view";
import { Recipe } from "@/types/recipe";
import { getScoreStyle } from "@/utils/style-helpers";
import { useColorScheme } from "@/hooks/use-color-scheme";


const adjustAlpha = (rgba: string, alpha: number): string => {
  if (!rgba.startsWith("rgba(")) return rgba;
  const inner = rgba.slice(5, -1);
  const parts = inner.split(",");
  if (parts.length !== 4) return rgba;
  const [r, g, b] = parts;
  return `rgba(${r.trim()},${g.trim()},${b.trim()},${alpha})`;
};

export type FootprintInfo = {
  mode: "carbon" | "land" | "water";
  value: number;
};

export default function RecipeCard({
  recipe,
  onPress,
  footprint,
}: {
  recipe: Recipe;
  onPress: () => void;
  footprint?: FootprintInfo;
}) {
  const score = recipe.kit_match?.score ?? 0;
  const theme = getScoreStyle(score);
  const colorScheme = useColorScheme() ?? "light";

  const footprintConfig = footprint
    ? {
        carbon: { label: `${footprint.value.toFixed(1)} kg CO₂`, color: "#f59e0b", icon: "cloud-outline" as const },
        land:   { label: `${footprint.value.toFixed(1)} m² land`, color: "#22c55e", icon: "leaf-outline" as const },
        water:  { label: `${footprint.value.toFixed(0)} L water`, color: "#3b82f6", icon: "water-outline" as const },
      }[footprint.mode]
    : null;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <ThemedView style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.titleContainer}>
            <ThemedText style={styles.title}>{recipe.title}</ThemedText>

            <View style={styles.pillRow}>
              <View
                style={[
                  styles.scorePill,
                  {
                    borderColor: theme.border,
                    backgroundColor:
                      colorScheme === "dark"
                        ? adjustAlpha(theme.bg, 0.16)
                        : theme.bg,
                  },
                ]}
              >
                <Ionicons
                  name={score >= 75 ? "leaf" : "analytics-outline"}
                  size={10}
                  color={theme.text}
                />
                <ThemedText style={[styles.scoreText, { color: theme.text }]}>
                  {score}% MATCH
                </ThemedText>
              </View>

              {footprintConfig && footprint && footprint.value > 0 && (
                <View
                  style={[
                    styles.footprintPill,
                    { backgroundColor: footprintConfig.color + "18", borderColor: footprintConfig.color },
                  ]}
                >
                  <Ionicons name={footprintConfig.icon} size={10} color={footprintConfig.color} />
                  <ThemedText style={[styles.scoreText, { color: footprintConfig.color }]}>
                    {footprintConfig.label}
                  </ThemedText>
                </View>
              )}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(150,150,150,0.6)" />
        </View>

        <ThemedText style={styles.uses} numberOfLines={1}>
          Uses: {recipe.kit_match?.uses.join(", ") || "No matches"}
        </ThemedText>

        <View style={styles.metaRow}>
          {recipe.kit_match?.uses_expiring_soon?.length > 0 && (
            <View style={styles.metaItem}>
              <Ionicons name="flame-outline" size={14} color="#F97316" />
              <ThemedText style={[styles.metaText, { color: "#F97316", fontWeight: "600" }]}>
                Saves {recipe.kit_match.uses_expiring_soon.length} items
              </ThemedText>
            </View>
          )}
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
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.15)",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  titleContainer: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  scorePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  footprintPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  scoreText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  uses: {
    marginTop: 8,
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
});
