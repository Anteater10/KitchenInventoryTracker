
// components/ui/Camera/ScannedItemsList.tsx
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { setDateAdded } from "@/utils/dateAddedStorage";
import type { Item } from "@/types/item";

export type ScannedProduct = {
  /** Unique key per scan (use barcode + timestamp so duplicates are allowed) */
  scanId: string;
  name: string;
  quantity: number;
  /** ISO date string or null */
  purchase_date: string | null;
  /** ISO date string or null */
  expiration_date: string | null;
  /** Raw product payload returned by fetchProductByBarcode */
  raw: any;
};

type Props = {
  items: ScannedProduct[];
  householdId: string;
  onDeleteItem: (scanId: string) => void;
  /** Called when user taps an item – parent should prefill AddItemForm */
  onPrefillItem: (item: ScannedProduct) => void;
  /** Called after all items are successfully submitted */
  onAllAdded: (added: Item[]) => void;
  onCancel: () => void;
};

export default function ScannedItemsList({
  items,
  householdId,
  onDeleteItem,
  onPrefillItem,
  onAllAdded,
  onCancel,
}: Props) {
  const { session } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleAddAll = async () => {
    if (items.length === 0 || submitting) return;
    setSubmitting(true);

    const added: Item[] = [];
    const failed: string[] = [];

    for (const product of items) {
      const payload = {
        household_id: householdId,
        name: product.name.trim(),
        category: product.raw?.category ?? "Other",
        quantity: product.quantity,
        unit: product.raw?.unit ?? "ea",
        purchase_date: product.purchase_date,
        expiration_date: product.expiration_date,
      };

      try {
        const res = await fetch(`${API_BASE_URL}/items`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token
              ? { Authorization: `Bearer ${session.access_token}` }
              : {}),
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json();

        if (!res.ok || data.ok === false) {
          failed.push(product.name);
          continue;
        }

        const newItem: Item = {
          id: data.item.id,
          household_id: data.item.household_id,
          name: data.item.display_name,
          category: data.item.category,
          quantity: data.item.quantity,
          purchase_date: data.item.purchase_date,
          expiration_date: data.item.expiration_date ?? null,
        };

        added.push(newItem);
        scheduleNotificationsForItem(newItem);
        await setDateAdded(newItem.id, new Date().toISOString());
      } catch {
        failed.push(product.name);
      }
    }

    setSubmitting(false);

    if (failed.length > 0) {
      Alert.alert(
        "Some items failed",
        `Could not add: ${failed.join(", ")}`,
        [{ text: "OK" }]
      );
    }

    if (added.length > 0) {
      onAllAdded(added);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Scanned Items</Text>
        <Text style={styles.subtitle}>{items.length} item{items.length !== 1 ? "s" : ""}</Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="barcode-outline" size={48} color="#9CA3AF" />
          <Text style={styles.emptyText}>No items scanned yet</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.scanId}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onPrefillItem(item)}
              style={({ pressed }) => [
                styles.itemRow,
                pressed && styles.itemRowPressed,
              ]}
            >
              {/* Left: item info */}
              <View style={styles.itemInfo}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {item.name}
                </Text>
                <View style={styles.itemMeta}>
                  <Text style={styles.metaText}>Qty: {item.quantity}</Text>
                  {item.purchase_date && (
                    <Text style={styles.metaText}>
                      Purchased:{" "}
                      {new Date(item.purchase_date).toLocaleDateString()}
                    </Text>
                  )}
                  {item.expiration_date && (
                    <Text style={styles.metaText}>
                      Expires:{" "}
                      {new Date(item.expiration_date).toLocaleDateString()}
                    </Text>
                  )}
                </View>
                <Text style={styles.tapHint}>Tap to edit before adding</Text>
              </View>

              {/* Right: delete button */}
              <Pressable
                onPress={() => onDeleteItem(item.scanId)}
                hitSlop={10}
                style={styles.deleteBtn}
              >
                <Ionicons name="trash-outline" size={20} color="#EF4444" />
              </Pressable>
            </Pressable>
          )}
        />
      )}

      {/* Footer actions */}
      <View style={styles.footer}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [
            styles.btn,
            styles.btnGhost,
            pressed && styles.btnPressed,
          ]}
        >
          <Text style={[styles.btnText, styles.btnGhostText]}>Cancel</Text>
        </Pressable>

        <Pressable
          onPress={handleAddAll}
          disabled={items.length === 0 || submitting}
          style={({ pressed }) => [
            styles.btn,
            styles.btnPrimary,
            (items.length === 0 || submitting) && styles.btnDisabled,
            pressed && items.length > 0 && styles.btnPressed,
          ]}
        >
          {submitting ? (
            <ActivityIndicator color="white" size="small" />
          ) : (
            <Text style={styles.btnText}>
              Add {items.length > 0 ? `${items.length} ` : ""}Item{items.length !== 1 ? "s" : ""}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "white",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
  },
  subtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  listContent: {
    padding: 16,
  },
  separator: {
    height: 10,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  itemRowPressed: {
    opacity: 0.85,
  },
  itemInfo: {
    flex: 1,
    marginRight: 12,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 4,
  },
  itemMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    color: "#6B7280",
  },
  tapHint: {
    fontSize: 11,
    color: "#9CA3AF",
    marginTop: 4,
    fontStyle: "italic",
  },
  deleteBtn: {
    padding: 6,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: "#9CA3AF",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    backgroundColor: "white",
  },
  btn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: {
    backgroundColor: "#111827",
  },
  btnGhost: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.45 },
  btnText: {
    color: "white",
    fontWeight: "700",
    fontSize: 15,
  },
  btnGhostText: {
    color: "#111827",
  },
});