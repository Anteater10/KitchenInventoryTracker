// components/ui/Camera/ScannedItemsList.tsx
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { setDateAdded } from "@/utils/dateAddedStorage";
import type { Item } from "@/types/item";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { UNCATEGORIZED_LABEL } from "@/utils/categoryMapping";

export type ScannedProduct = {
  scanId: string;
  name: string;
  quantity: number;
  purchase_date: string | null;
  expiration_date: string | null;
  raw: any;
};

type Props = {
  items: ScannedProduct[];
  householdId: string;
  onDeleteItem: (scanId: string) => void;
  onPrefillItem: (item: ScannedProduct) => void;
  onAllAdded: (added: Item[]) => void;
  onCancel: () => void;
  onScanMore?: () => void;
  onAddManualItem?: () => void;
  onSetPurchaseDateForAll?: (date: string) => void;
};

export default function ScannedItemsList({
  items,
  householdId,
  onDeleteItem,
  onPrefillItem,
  onAllAdded,
  onCancel,
  onScanMore,
  onAddManualItem,
  onSetPurchaseDateForAll,
}: Props) {
  const { session } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const [submitting, setSubmitting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showSetDateModal, setShowSetDateModal] = useState(false);
  const [draftDateForAll, setDraftDateForAll] = useState(() => new Date());

  const toISODate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const itemIdsKey = useMemo(
    () => items.map((i) => i.scanId).sort().join(","),
    [items]
  );
  // Keep selection in sync with items: retain selected ids that still exist; if none, select all
  useEffect(() => {
    const idSet = new Set(items.map((i) => i.scanId));
    if (idSet.size === 0) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set<string>();
      prev.forEach((id) => {
        if (idSet.has(id)) next.add(id);
      });
      return next.size > 0 ? next : idSet;
    });
  }, [itemIdsKey]);

  const selectedCount = useMemo(
    () => items.filter((i) => selectedIds.has(i.scanId)).length,
    [items, selectedIds]
  );
  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.scanId)),
    [items, selectedIds]
  );

  const toggleSelection = (scanId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(scanId)) next.delete(scanId);
      else next.add(scanId);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(items.map((i) => i.scanId)));
  const selectNone = () => setSelectedIds(new Set());

  const openSetPurchaseDateForAll = () => {
    if (!onSetPurchaseDateForAll || items.length === 0) return;
    const firstDate = items.find((i) => i.purchase_date)?.purchase_date;
    const defaultDate = firstDate ? new Date(firstDate) : new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: defaultDate,
        mode: "date",
        onChange: (_event, selected) => {
          if (_event.type === "set" && selected) {
            onSetPurchaseDateForAll(toISODate(selected));
          }
        },
      });
      return;
    }
    setDraftDateForAll(defaultDate);
    setShowSetDateModal(true);
  };

  const applySetPurchaseDateForAll = () => {
    if (onSetPurchaseDateForAll) {
      onSetPurchaseDateForAll(toISODate(draftDateForAll));
    }
    setShowSetDateModal(false);
  };

  const handleAddSelected = async () => {
    if (selectedItems.length === 0 || submitting) return;
    setSubmitting(true);

    const added: Item[] = [];
    const failed: string[] = [];

    for (const product of selectedItems) {
      const payload = {
        household_id: householdId,
        name: product.name.trim(),
        category_id: null,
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
          category_id: data.item.category_id ?? null,
          category: data.item.category ?? UNCATEGORIZED_LABEL,
          quantity: data.item.quantity,
          unit: data.item.unit,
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

  const borderColor = colorScheme === "dark" ? "rgba(255,255,255,0.12)" : "#E5E7EB";
  const cardBg = colorScheme === "dark" ? "rgba(255,255,255,0.06)" : "#fff";
  const secondaryText = colorScheme === "dark" ? "#9CA3AF" : "#6B7280";
  const mutedText = colorScheme === "dark" ? "#6B7280" : "#9CA3AF";

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { borderBottomColor: borderColor, backgroundColor: theme.background }]}>
        <View style={styles.headerTopRow}>
          <View>
            <ThemedText type="title" style={styles.title}>Scanned Items</ThemedText>
            <ThemedText style={[styles.subtitle, { color: secondaryText }]}>
              {items.length} item{items.length !== 1 ? "s" : ""}
              {items.length > 0 && (
                <> · {selectedCount} selected</>
              )}
            </ThemedText>
          </View>
          <View style={styles.headerActions}>
            {onAddManualItem && (
              <Pressable
                onPress={onAddManualItem}
                style={({ pressed }) => [styles.scanMoreBtn, { backgroundColor: theme.tint }, pressed && styles.pressed]}
              >
                <Ionicons name="add-circle-outline" size={18} color={colorScheme === "dark" ? theme.background : "white"} />
                <ThemedText style={[styles.scanMoreText, { color: colorScheme === "dark" ? theme.background : "white" }]}>
                  Add item
                </ThemedText>
              </Pressable>
            )}
            {onScanMore && (
              <Pressable
                onPress={onScanMore}
                style={({ pressed }) => [styles.scanMoreBtn, { backgroundColor: theme.tint }, pressed && styles.pressed]}
              >
                <Ionicons name="camera-outline" size={18} color={colorScheme === "dark" ? theme.background : "white"} />
                <ThemedText style={[styles.scanMoreText, { color: colorScheme === "dark" ? theme.background : "white" }]}>
                  Scan more
                </ThemedText>
              </Pressable>
            )}
          </View>
        </View>
        {items.length > 0 && (
          <View style={styles.selectAllRow}>
            <Pressable
              onPress={selectAll}
              style={({ pressed }) => [styles.selectAllBtn, pressed && styles.pressed]}
            >
              <ThemedText style={[styles.selectAllText, { color: theme.tint }]}>
                Select All
              </ThemedText>
            </Pressable>
            <Text style={[styles.selectAllDot, { color: secondaryText }]}>·</Text>
            <Pressable
              onPress={selectNone}
              style={({ pressed }) => [styles.selectAllBtn, pressed && styles.pressed]}
            >
              <ThemedText style={[styles.selectAllText, { color: theme.tint }]}>
                Select None
              </ThemedText>
            </Pressable>
            {onSetPurchaseDateForAll && (
              <>
                <Text style={[styles.selectAllDot, { color: secondaryText }]}>·</Text>
                <Pressable
                  onPress={openSetPurchaseDateForAll}
                  style={({ pressed }) => [styles.selectAllBtn, pressed && styles.pressed]}
                >
                  <ThemedText style={[styles.selectAllText, { color: theme.tint }]}>
                    Set purchase date for all
                  </ThemedText>
                </Pressable>
              </>
            )}
          </View>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="barcode-outline" size={48} color={mutedText} />
          <ThemedText style={[styles.emptyText, { color: mutedText }]}>
            No items scanned yet
          </ThemedText>
          {onAddManualItem && (
            <Pressable
              onPress={onAddManualItem}
              style={({ pressed }) => [styles.addManualBtn, { backgroundColor: theme.tint }, pressed && styles.pressed]}
            >
              <Ionicons name="add-circle-outline" size={20} color={colorScheme === "dark" ? theme.background : "white"} />
              <ThemedText style={[styles.addManualText, { color: colorScheme === "dark" ? theme.background : "white" }]}>
                Add item manually
              </ThemedText>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.scanId}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: theme.background }]} />}
          renderItem={({ item }) => {
            const isSelected = selectedIds.has(item.scanId);
            return (
              <View style={[styles.itemRow, { backgroundColor: cardBg }]}>
                <Pressable
                  onPress={() => toggleSelection(item.scanId)}
                  style={styles.checkboxWrap}
                  hitSlop={8}
                >
                  <Ionicons
                    name={isSelected ? "checkbox" : "square-outline"}
                    size={24}
                    color={isSelected ? theme.tint : secondaryText}
                  />
                </Pressable>
                <Pressable
                  onPress={() => onPrefillItem(item)}
                  style={({ pressed }) => [
                    styles.itemContent,
                    pressed && styles.itemRowPressed,
                  ]}
                >
                  <View style={styles.itemInfo}>
                    <ThemedText style={styles.itemName} numberOfLines={1}>
                      {item.name}
                    </ThemedText>
                    <View style={styles.itemMeta}>
                      <ThemedText style={[styles.metaText, { color: secondaryText }]}>
                        Qty: {item.quantity}
                      </ThemedText>
                      {item.purchase_date && (
                        <ThemedText style={[styles.metaText, { color: secondaryText }]}>
                          Purchased:{" "}
                          {new Date(item.purchase_date).toLocaleDateString()}
                        </ThemedText>
                      )}
                      {item.expiration_date && (
                        <ThemedText style={[styles.metaText, { color: secondaryText }]}>
                          Expires:{" "}
                          {new Date(item.expiration_date).toLocaleDateString()}
                        </ThemedText>
                      )}
                    </View>
                    <ThemedText style={[styles.tapHint, { color: mutedText }]}>
                      Tap to edit before adding
                    </ThemedText>
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Alert.alert(
                      "Remove from list?",
                      `Remove "${item.name}" from the scanned items? You can add it again by scanning.`,
                      [
                        { text: "Cancel", style: "cancel" },
                        { text: "Remove", style: "destructive", onPress: () => onDeleteItem(item.scanId) },
                      ]
                    );
                  }}
                  hitSlop={10}
                  style={styles.deleteBtn}
                >
                  <Ionicons name="trash-outline" size={20} color="#EF4444" />
                </Pressable>
              </View>
            );
          }}
        />
      )}

      <View style={[styles.footer, { borderTopColor: borderColor, backgroundColor: theme.background }]}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [
            styles.btn,
            styles.btnGhost,
            { borderColor },
            pressed && styles.pressed,
          ]}
        >
          <ThemedText style={styles.btnGhostText}>Cancel</ThemedText>
        </Pressable>

        <Pressable
          onPress={handleAddSelected}
          disabled={selectedCount === 0 || submitting}
          style={({ pressed }) => [
            styles.btn,
            styles.btnPrimary,
            { backgroundColor: theme.tint },
            (selectedCount === 0 || submitting) && styles.btnDisabled,
            selectedCount > 0 && pressed && styles.pressed,
          ]}
        >
          {submitting ? (
            <ActivityIndicator
              color={colorScheme === "dark" ? theme.background : "white"}
              size="small"
            />
          ) : (
            <Text
              style={[
                styles.btnText,
                { color: colorScheme === "dark" ? theme.background : "white" },
              ]}
            >
              Add {selectedCount > 0 ? `${selectedCount} ` : ""}Item{selectedCount !== 1 ? "s" : ""}
            </Text>
          )}
        </Pressable>
      </View>

      {/* iOS: modal for "Set purchase date for all" */}
      {onSetPurchaseDateForAll && (
        <Modal
          visible={showSetDateModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSetDateModal(false)}
        >
          <View style={styles.setDateModalBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowSetDateModal(false)} />
            <View style={[styles.setDateModalContent, { backgroundColor: theme.background }]}>
              <ThemedText style={styles.setDateModalTitle}>Set purchase date for all items</ThemedText>
              <DateTimePicker
                value={draftDateForAll}
                mode="date"
                display="spinner"
                onChange={(_event, d) => d && setDraftDateForAll(d)}
              />
              <View style={styles.setDateModalActions}>
                <Pressable
                  onPress={() => setShowSetDateModal(false)}
                  style={({ pressed }) => [styles.setDateModalBtn, pressed && styles.pressed]}
                >
                  <ThemedText style={[styles.setDateModalBtnText, { color: theme.tint }]}>Cancel</ThemedText>
                </Pressable>
                <Pressable
                  onPress={applySetPurchaseDateForAll}
                  style={({ pressed }) => [styles.setDateModalBtn, styles.setDateModalBtnPrimary, { backgroundColor: theme.tint }, pressed && styles.pressed]}
                >
                  <ThemedText style={[styles.setDateModalBtnText, { color: colorScheme === "dark" ? theme.background : "white" }]}>
                    Apply
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  scanMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  scanMoreText: {
    fontSize: 14,
    fontWeight: "600",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  selectAllRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  selectAllBtn: {
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  selectAllText: {
    fontSize: 14,
    fontWeight: "600",
  },
  selectAllDot: {
    fontSize: 14,
    marginHorizontal: 6,
  },
  pressed: { opacity: 0.85 },
  listContent: {
    padding: 16,
  },
  separator: {
    height: 10,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  checkboxWrap: {
    paddingRight: 12,
  },
  itemContent: {
    flex: 1,
  },
  itemRowPressed: {
    opacity: 0.85,
  },
  itemInfo: {
    marginRight: 12,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  itemMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaText: {
    fontSize: 12,
  },
  tapHint: {
    fontSize: 11,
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
  },
  addManualBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginTop: 8,
  },
  addManualText: {
    fontSize: 15,
    fontWeight: "600",
  },
  setDateModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  setDateModalContent: {
    borderRadius: 16,
    padding: 20,
    minWidth: 280,
    alignItems: "center",
  },
  setDateModalTitle: {
    fontSize: 17,
    fontWeight: "600",
    marginBottom: 12,
  },
  setDateModalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  setDateModalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  setDateModalBtnPrimary: {},
  setDateModalBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
  },
  btn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: {},
  btnGhost: {
    backgroundColor: "transparent",
    borderWidth: 1,
  },
  btnDisabled: { opacity: 0.45 },
  btnText: {
    fontWeight: "700",
    fontSize: 15,
  },
  btnGhostText: {
    fontWeight: "700",
    fontSize: 15,
  },
});
