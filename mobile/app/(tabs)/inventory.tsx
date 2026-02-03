// mobile/app/(tabs)/inventory.tsx
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  Modal,
  TouchableWithoutFeedback,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import InventoryItem from "@/components/inventoryitem";
import AddItemForm from "@/components/AddItemForm";
import EditItemForm from "@/components/EditItemForm";

import { Item, ItemPayload } from "@/types/item";
import { sortItems, type SortKey } from "@/utils/inventoryView";
import { useInventory } from "@/context/inventory-context";
import {
  cancelItemNotifications,
  scheduleNotificationsForItem,
} from "@/utils/notifications";

export default function InventoryScreen() {
  // shared inventory store
  const {
    householdId,
    items: inventoryItems,
    addItem,
    updateItem,
    deleteItem,
  } = useInventory();

  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [tempFilters, setTempFilters] = useState<string[]>([]);
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("expiration");

  // derived inventory view
  const visibleItems = useMemo(() => {
    let items = [...inventoryItems];

    if (activeFilters.length > 0) {
      items = items.filter((item) =>
        activeFilters.some((filter) =>
          item.name.toLowerCase().includes(filter.toLowerCase())
        )
      );
    }

    return sortItems(items, sortKey);
  }, [inventoryItems, sortKey, activeFilters]);

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>Your kitchen is empty!</ThemedText>
      <ThemedText style={styles.emptySubtitle}>
        Add some items to start tracking!
      </ThemedText>
    </View>
  );

  const handleItemPress = (item: Item) => {
    setEditingItem(item);
  };

  const handleItemUpdate = async (updatedItemPayload: ItemPayload) => {
    const updatedItem: Item = {
      id: updatedItemPayload.id,
      household_id: updatedItemPayload.household_id,
      name: updatedItemPayload.display_name,
      quantity: updatedItemPayload.quantity,
      purchase_date: updatedItemPayload.purchase_date,
      expiration_date: updatedItemPayload.expiration_date,
    };

    updateItem(updatedItem);

    // keep notifications correct after edits
    if (updatedItem.expiration_date) {
      await scheduleNotificationsForItem(updatedItem);
    } else {
      await cancelItemNotifications(updatedItem.id);
    }

    setEditingItem(null);
  };

  const handleNewItem = (item: Item) => {
    addItem(item);
  };

  const handleDelete = (item: Item) => {
    Alert.alert(
      "Delete item?",
      `Are you sure you want to delete '${item.name}'?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await cancelItemNotifications(item.id);
            deleteItem(item.id);
            if (editingItem?.id === item.id) setEditingItem(null);
          },
        },
      ]
    );
  };

  return (
    <ThemedView style={styles.container}>
      {/* Header */}
      <ThemedView style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.leftAction}>
            <AddItemForm
              householdId={householdId}
              onItemAdded={handleNewItem}
            />
          </View>

          <View style={styles.centeredTextGroup}>
            <ThemedText type="title">Kitchen</ThemedText>
            {inventoryItems.length > 0 && (
              <ThemedText style={styles.subtitle}>
                {inventoryItems.length} items tracked
              </ThemedText>
            )}
          </View>

          <Pressable
            onPress={() => {
              setTempFilters(activeFilters);
              setIsMenuVisible(true);
            }}
            style={({ pressed }) => [
              styles.iconButton,
              styles.rightAction,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="options-outline" size={24} color="#007AFF" />
            {activeFilters.length > 0 && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </ThemedView>

      {/* Inventory List */}
      <FlatList
        data={visibleItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <InventoryItem
            item={item}
            onPress={() => handleItemPress(item)}
            onDeletePress={() => handleDelete(item)}
          />
        )}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.list}
      />

      {/* Sort & Filter Modal */}
      <Modal
        visible={isMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsMenuVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <ThemedView style={styles.bottomSheet}>
                <View style={styles.sheetHandle} />

                <View style={styles.sheetHeader}>
                  <ThemedText style={styles.sheetTitle}>
                    Sort & Filter
                  </ThemedText>
                  <Pressable
                    onPress={() => {
                      setTempFilters([]);
                      setActiveFilters([]);
                    }}
                  >
                    <ThemedText style={styles.resetText}>Reset</ThemedText>
                  </Pressable>
                </View>

                <ThemedText style={styles.sectionTitle}>Sort By</ThemedText>
                <View style={styles.pillContainer}>
                  {["expiration", "alphabet", "addDate"].map((key) => (
                    <Pressable
                      key={key}
                      onPress={() => setSortKey(key as SortKey)}
                      style={[
                        styles.pill,
                        sortKey === key && styles.pillActive,
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.pillText,
                          sortKey === key && styles.pillTextActive,
                        ]}
                      >
                        {key === "expiration"
                          ? "Expiration"
                          : key === "alphabet"
                          ? "A–Z"
                          : "Date Added"}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>

                <ThemedText style={styles.sectionTitle}>
                  Categories
                </ThemedText>
                <View style={styles.pillContainer}>
                  {["Fridge", "Pantry", "Dairy", "Produce"].map((cat) => (
                    <Pressable
                      key={cat}
                      onPress={() =>
                        setTempFilters((prev) =>
                          prev.includes(cat)
                            ? prev.filter((c) => c !== cat)
                            : [...prev, cat]
                        )
                      }
                      style={[
                        styles.pill,
                        tempFilters.includes(cat) && styles.pillActive,
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.pillText,
                          tempFilters.includes(cat) &&
                            styles.pillTextActive,
                        ]}
                      >
                        {cat}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>

                <Pressable
                  style={styles.applyButton}
                  onPress={() => {
                    setActiveFilters(tempFilters);
                    setIsMenuVisible(false);
                  }}
                >
                  <ThemedText style={styles.applyButtonText}>
                    Apply Filters
                  </ThemedText>
                </Pressable>
              </ThemedView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Edit Item Modal */}
      <Modal visible={editingItem !== null} animationType="slide">
        {editingItem && (
          <ThemedView style={styles.modalPage}>
            <EditItemForm
              item={editingItem}
              onSubmit={handleItemUpdate}
              onClose={() => setEditingItem(null)}
            />
          </ThemedView>
        )}
      </Modal>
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
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    position: "relative",
    minHeight: 44,
  },
  centeredTextGroup: {
    alignItems: "center",
  },
  leftAction: {
    position: "absolute",
    left: 0,
    zIndex: 10,
  },
  rightAction: {
    position: "absolute",
    right: 0,
    zIndex: 10,
  },
  iconButton: {
    padding: 8,
    backgroundColor: "rgba(150,150,150,0.15)",
    borderRadius: 12,
  },
  filterDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    backgroundColor: "#007AFF",
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "white",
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  bottomSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 40,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: "rgba(150,150,150,0.3)",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "bold",
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    opacity: 0.5,
    textTransform: "uppercase",
    marginTop: 20,
    marginBottom: 12,
  },
  pillContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "rgba(150,150,150,0.1)",
  },
  pillActive: {
    backgroundColor: "#007AFF",
  },
  pillText: {
    fontSize: 14,
    fontWeight: "500",
  },
  pillTextActive: {
    color: "white",
  },
  applyButton: {
    marginTop: 30,
    backgroundColor: "#007AFF",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  applyButtonText: {
    color: "white",
    fontWeight: "700",
    fontSize: 16,
  },
  resetText: {
    color: "#FF3B30",
    fontWeight: "600",
  },
  modalPage: {
    flex: 1,
    paddingTop: 60,
    paddingHorizontal: 20,
  },
});
