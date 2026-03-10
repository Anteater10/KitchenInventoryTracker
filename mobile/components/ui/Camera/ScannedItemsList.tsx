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
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { setDateAdded } from "@/utils/dateAddedStorage";
import type { Item } from "@/types/item";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { UNCATEGORIZED_LABEL } from "@/utils/categoryMapping";
import { formatLocalDateString, parseLocalDate, toISODateLocal } from "@/utils/dateUtils";
import { guessShelfLifeDays, addDays } from "@/utils/defaultExpiration";
import { getGuessedCategory } from "@/utils/categorization";
import { useToast } from "@/context/toast-context";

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
  /** If set, show this message as a toast when the list mounts (e.g. "Receipt scanned — N items found"). Call onToastMessageShown after showing. */
  toastMessageOnMount?: string | null;
  onToastMessageShown?: () => void;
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
  toastMessageOnMount,
  onToastMessageShown,
}: Props) {
  const { session } = useAuth();
  const { showToast } = useToast();
  const { categories } = useInventory();
  const colorScheme = useColorScheme() ?? "light";

  const findCategoryIdByName = useCallback(
    (rawName: string): string | null => {
      const normalized = rawName.trim().toLowerCase();
      if (!normalized) return null;
      const match = categories.find((c) => c.name.trim().toLowerCase() === normalized);
      return match?.id ?? null;
    },
    [categories]
  );
  const otherCategoryId = categories.find((c) => c.name === "Other")?.id ?? null;
  const theme = Colors[colorScheme];
  const accentColor = Colors.light.tint; // Same blue as camera button in both themes
  const [submitting, setSubmitting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showSetDateModal, setShowSetDateModal] = useState(false);
  const [draftDateForAll, setDraftDateForAll] = useState(() => new Date());
  const [inlineSuccessMessage, setInlineSuccessMessage] = useState<string | null>(null);
  const didShowMountToast = useRef(false);

  // When list opens with a receipt-scan message, show it inline (guaranteed visible) and fire global toast for haptic. Run once on mount so the hide timeout isn't cancelled when parent clears the prop.
  useEffect(() => {
    if (didShowMountToast.current || !toastMessageOnMount?.trim()) return;
    didShowMountToast.current = true;
    const msg = toastMessageOnMount.trim();
    setInlineSuccessMessage(msg);
    showToast(msg, "success");
    onToastMessageShown?.();
    const t = setTimeout(() => setInlineSuccessMessage(null), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: only run on mount so timeout isn't cleared when parent sets toastMessageOnMount to null
  }, []);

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
    const defaultDate = firstDate ? parseLocalDate(firstDate) ?? new Date() : new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: defaultDate,
        mode: "date",
        onChange: (_event, selected) => {
          if (_event.type === "set" && selected) {
            onSetPurchaseDateForAll(toISODateLocal(selected));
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
      onSetPurchaseDateForAll(toISODateLocal(draftDateForAll));
    }
    setShowSetDateModal(false);
  };

  const handleAddSelected = async () => {
    if (selectedItems.length === 0 || submitting) return;
    setSubmitting(true);

    const results = await Promise.all(
      selectedItems.map(async (product) => {
        let expiration_date = product.expiration_date;
        if (!expiration_date && product.name.trim()) {
          const baseDate = product.purchase_date
            ? parseLocalDate(product.purchase_date) ?? new Date()
            : new Date();
          const days = guessShelfLifeDays(product.name);
          if (days != null) {
            expiration_date = toISODateLocal(addDays(baseDate, days));
          }
        }
        const guessedCategoryName = getGuessedCategory(product.name);
        const category_id = findCategoryIdByName(guessedCategoryName) ?? otherCategoryId;
        const payload = {
          household_id: householdId,
          name: product.name.trim(),
          category_id,
          quantity: product.quantity,
          unit: product.raw?.unit ?? "ea",
          purchase_date: product.purchase_date,
          expiration_date: expiration_date ?? null,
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
            return { status: "failed" as const, name: product.name };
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

          scheduleNotificationsForItem(newItem);
          await setDateAdded(newItem.id, new Date().toISOString());

          return { status: "added" as const, item: newItem };
        } catch {
          return { status: "failed" as const, name: product.name };
        }
      })
    );

    setSubmitting(false);

    const added: Item[] = [];
    const failedNames: string[] = [];

    results.forEach((result) => {
      if (!result) return;
      if (result.status === "added") {
        added.push(result.item);
      } else if (result.status === "failed") {
        failedNames.push(result.name);
      }
    });

    if (failedNames.length > 0) {
      showToast(`Could not add: ${failedNames.join(", ")}`, "error");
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
      {inlineSuccessMessage && (
        <View style={[styles.inlineSuccessBanner, { backgroundColor: "rgba(34,197,94,0.92)" }]}>
          <Ionicons name="checkmark-circle" size={20} color="#fff" />
          <ThemedText style={styles.inlineSuccessText}>{inlineSuccessMessage}</ThemedText>
        </View>
      )}
      <View style={[styles.header, { borderBottomColor: borderColor, backgroundColor: theme.background }]}>
        <View style={styles.headerTitleBlock}>
          <ThemedText type="title" style={styles.title}>Scanned Items</ThemedText>
          <ThemedText style={[styles.subtitle, { color: secondaryText }]}>
            {items.length} item{items.length !== 1 ? "s" : ""}
            {items.length > 0 && (
              <> · {selectedCount} selected</>
            )}
          </ThemedText>
        </View>

        <View style={styles.primaryActionsRow}>
          {onAddManualItem && (
            <Pressable
              onPress={onAddManualItem}
              style={({ pressed }) => [
                styles.primaryActionBtn,
                { backgroundColor: accentColor },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add-circle-outline" size={20} color="#fff" />
              <ThemedText style={[styles.primaryActionText, { color: "#fff" }]}>
                Manual Add
              </ThemedText>
            </Pressable>
          )}
          {onScanMore && (
            <Pressable
              onPress={onScanMore}
              style={({ pressed }) => [
                styles.primaryActionBtn,
                { backgroundColor: accentColor },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="camera-outline" size={20} color="#fff" />
              <ThemedText style={[styles.primaryActionText, { color: "#fff" }]}>
                Scan more
              </ThemedText>
            </Pressable>
          )}
        </View>

        {items.length > 0 && (
          <View style={[styles.secondaryActionsWrap, { borderTopColor: borderColor }]}>
            <View style={styles.selectPairWrap}>
              <Pressable
                onPress={selectAll}
                style={({ pressed }) => [styles.secondaryActionBtn, { borderColor: accentColor }, pressed && styles.pressed]}
              >
                <Ionicons name="checkmark-done-outline" size={14} color={accentColor} />
                <ThemedText style={[styles.secondaryActionText, { color: accentColor }]} numberOfLines={1}>Select All</ThemedText>
              </Pressable>
              <Pressable
                onPress={selectNone}
                style={({ pressed }) => [styles.secondaryActionBtn, { borderColor: accentColor }, pressed && styles.pressed]}
              >
                <Ionicons name="close-outline" size={14} color={accentColor} />
                <ThemedText style={[styles.secondaryActionText, { color: accentColor }]} numberOfLines={1}>Select None</ThemedText>
              </Pressable>
            </View>
            {onSetPurchaseDateForAll && (
              <Pressable
                onPress={openSetPurchaseDateForAll}
                style={({ pressed }) => [styles.setDateBtn, { borderColor: accentColor }, pressed && styles.pressed]}
              >
                <Ionicons name="calendar-outline" size={13} color={accentColor} />
                <ThemedText style={[styles.setDateBtnText, { color: accentColor }]} numberOfLines={1}>Set date for all</ThemedText>
              </Pressable>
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
              style={({ pressed }) => [
                styles.emptyStateAddBtn,
                { backgroundColor: accentColor },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add-circle-outline" size={22} color="#fff" />
              <ThemedText style={[styles.emptyStateAddText, { color: "#fff" }]}>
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
                    color={isSelected ? accentColor : secondaryText}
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
                          {formatLocalDateString(item.purchase_date)}
                        </ThemedText>
                      )}
                      {item.expiration_date && (
                        <ThemedText style={[styles.metaText, { color: secondaryText }]}>
                          Expires:{" "}
                          {formatLocalDateString(item.expiration_date)}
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
          <ThemedText style={[styles.btnGhostText, { color: theme.text }]}>Cancel</ThemedText>
        </Pressable>

        <Pressable
          onPress={handleAddSelected}
          disabled={selectedCount === 0 || submitting}
          style={({ pressed }) => [
            styles.btn,
            styles.btnPrimary,
            { backgroundColor: accentColor },
            (selectedCount === 0 || submitting) && styles.btnDisabled,
            selectedCount > 0 && pressed && styles.pressed,
          ]}
        >
          {submitting ? (
            <ActivityIndicator
              color="#fff"
              size="small"
            />
          ) : (
            <Text
              style={[
                styles.btnText,
                { color: "#fff" },
              ]}
            >
              Add {selectedCount > 0 ? `${selectedCount} ` : ""}Item{selectedCount !== 1 ? "s" : ""}
            </Text>
          )}
        </Pressable>
      </View>

      {onSetPurchaseDateForAll && (
        <Modal
          visible={showSetDateModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSetDateModal(false)}
        >
          <View style={[styles.setDateModalBackdrop, { backgroundColor: colorScheme === "dark" ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.5)" }]}>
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
                  <ThemedText style={[styles.setDateModalBtnText, { color: accentColor }]}>Cancel</ThemedText>
                </Pressable>
                <Pressable
                  onPress={applySetPurchaseDateForAll}
                  style={({ pressed }) => [styles.setDateModalBtn, styles.setDateModalBtnPrimary, { backgroundColor: accentColor }, pressed && styles.pressed]}
                >
                  <ThemedText style={[styles.setDateModalBtnText, { color: "#fff" }]}>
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
  inlineSuccessBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  inlineSuccessText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerTitleBlock: {
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  primaryActionsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: "600",
  },
  secondaryActionsWrap: {
    flexDirection: "row",
    width: "100%",
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  selectPairWrap: {
    flex: 1,
    flexDirection: "row",
    gap: 8,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 28,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: "600",
  },
  setDateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 26,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
  },
  setDateBtnText: {
    fontSize: 11,
    fontWeight: "600",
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
  emptyStateAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 12,
  },
  emptyStateAddText: {
    fontSize: 16,
    fontWeight: "600",
  },
  setDateModalBackdrop: {
    flex: 1,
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
