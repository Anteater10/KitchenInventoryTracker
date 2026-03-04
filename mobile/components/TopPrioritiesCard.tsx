// mobile/components/TopPrioritiesCard.tsx
import { View, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import type { NextToExpireItem } from "@/types/stats";

type Props = {
  items: NextToExpireItem[];
  onViewAll: () => void;
};

export default function TopPrioritiesCard({ items, onViewAll }: Props) {
  if (items.length === 0) return null;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <View style={styles.titleLeft}>
          <Ionicons name="time-outline" size={18} color="#f59e0b" />
          <ThemedText style={styles.title}>Next to expire</ThemedText>
        </View>
        <Pressable onPress={onViewAll} style={styles.viewAllBtn}>
          <ThemedText style={styles.viewAllText}>View all</ThemedText>
          <Ionicons name="chevron-forward" size={13} color="#007AFF" />
        </Pressable>
      </View>

      {items.map((item, idx) => (
        <View
          key={item.id}
          style={[styles.row, idx === items.length - 1 && styles.rowLast]}
        >
          <View style={styles.rowLeft}>
            <ThemedText style={styles.itemName} numberOfLines={1}>
              {item.display_name}
            </ThemedText>
            <ThemedText style={styles.itemMeta}>
              {item.quantity} {item.unit}
            </ThemedText>
          </View>
          <View
            style={[
              styles.badge,
              {
                backgroundColor:
                  item.days_left === 0
                    ? "#ef444418"
                    : item.days_left <= 2
                      ? "#f59e0b18"
                      : "#22c55e18",
              },
            ]}
          >
            <ThemedText
              style={[
                styles.badgeText,
                {
                  color:
                    item.days_left === 0
                      ? "#ef4444"
                      : item.days_left <= 2
                        ? "#f59e0b"
                        : "#22c55e",
                },
              ]}
            >
              {item.days_left === 0 ? "Today" : `${item.days_left}d`}
            </ThemedText>
          </View>
        </View>
      ))}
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
  title: { fontSize: 18, fontWeight: "700" },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: { fontSize: 13, color: "#007AFF", fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.08)",
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  rowLeft: { flex: 1, marginRight: 10 },
  itemName: { fontSize: 14, fontWeight: "600" },
  itemMeta: { fontSize: 12, opacity: 0.6, marginTop: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: "700" },
});