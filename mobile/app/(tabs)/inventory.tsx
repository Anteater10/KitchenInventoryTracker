import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, Modal, TouchableWithoutFeedback } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import InventoryItem from "@/components/inventoryitem";
import { Item, ItemPayload } from "@/types/item";
import AddItemForm from "@/components/AddItemForm";
import EditItemForm from "@/components/EditItemForm";
import { sortItems, type SortKey } from "@/utils/inventoryView";

// to test the empty state, change this to an empty array: const MOCK_DATA: Item[] = [];
const MOCK_DATA: Item[] = [
  {
    id: "1",
    household_id: "h1",
    name: "Whole Milk",
    purchase_date: "2026-01-20",
    expiration_date: "2026-01-24",
    quantity: 1,
  },
  {
    id: "2",
    household_id: "h1",
    name: "Fresh Spinach",
    purchase_date: "2026-01-21",
    expiration_date: "2026-01-27",
    quantity: 1,
  },
];

export default function InventoryScreen() {

  // inventory states
  const TEST_HOUSEHOLD_ID = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee";
  const [householdId, setHouseholdId] = useState<string>(TEST_HOUSEHOLD_ID); // add logic for fetching household ID
  const [inventoryItems, setInventoryItems] = useState<Item[]>(MOCK_DATA);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  // menu visibility state
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  // sort mode state
  const [sortKey, setSortKey] = useState<SortKey>("expiration");

  // derived view
  const visibleItems = useMemo(
    () => sortItems(inventoryItems, sortKey),
    [inventoryItems, sortKey]
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>Your kitchen is empty!</ThemedText>
      <ThemedText style={styles.emptySubtitle}>Add some items to start tracking!</ThemedText>
    </View>
  );

  // show edit page when item is pressed
  const handleItemPress = (item: Item) => {
    setEditingItem(item);
  };

  // update item after editing
  const handleItemUpdate = (updatedItemPayload: ItemPayload) => {
    // convert payload back to Item type
    const updatedItem: Item = {
      id: updatedItemPayload.id,
      household_id: updatedItemPayload.household_id,
      name: updatedItemPayload.display_name,
      quantity: updatedItemPayload.quantity,
      purchase_date: updatedItemPayload.purchase_date,
      expiration_date: updatedItemPayload.expiration_date,
    };
    setInventoryItems((prevItems) =>
      prevItems.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
    setEditingItem(null);
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <ThemedText type="title">Kitchen</ThemedText>
          <Pressable
            onPress={() => setIsMenuVisible(true)}
            style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="options-outline" size={24} color="black" />
          </Pressable>
        </View>

        {inventoryItems.length > 0 && (
          <ThemedText style={styles.subtitle}>
            {inventoryItems.length} items tracked
          </ThemedText>
        )}

        <AddItemForm householdId={householdId} />
      </View>

      <FlatList
        data={visibleItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable onPress={() => handleItemPress(item)}>
            <InventoryItem item={item} />
          </Pressable>
        )}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.list}
      />

      {/* sort and filter bottom sheet */}
      <Modal
        visible={isMenuVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsMenuVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <ThemedView style={styles.bottomSheet}>
                <View style={styles.sheetHandle} />
                <ThemedText style={styles.sheetTitle}>Sort By</ThemedText>

                <Pressable
                  style={styles.menuOption}
                  onPress={() => { setSortKey("expiration"); setIsMenuVisible(false); }}
                >
                  <ThemedText style={[styles.menuText, sortKey === "expiration" && styles.activeMenuText]}>
                    Expiration Date
                  </ThemedText>
                  {sortKey === "expiration" && <Ionicons name="checkmark" size={20} color="#007AFF" />}
                </Pressable>

                <Pressable
                  style={styles.menuOption}
                  onPress={() => { setSortKey("alphabet"); setIsMenuVisible(false); }}
                >
                  <ThemedText style={[styles.menuText, sortKey === "alphabet" && styles.activeMenuText]}>
                    Alphabetical (A-Z)
                  </ThemedText>
                  {sortKey === "alphabet" && <Ionicons name="checkmark" size={20} color="#007AFF" />}
                </Pressable>

                <Pressable style={styles.cancelButton} onPress={() => setIsMenuVisible(false)}>
                  <ThemedText style={styles.cancelText}>Cancel</ThemedText>
                </Pressable>
              </ThemedView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* edit modal */}
      <Modal visible={editingItem != null} animationType="slide">
        {editingItem && (
          <View style={styles.modalPage}>
            <EditItemForm item={editingItem} onSubmit={handleItemUpdate} />
          </View>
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
    borderBottomColor: 'rgba(150, 150, 150, 0.2)', 
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  iconButton: {
    padding: 10,
    backgroundColor: 'rgba(150, 150, 150, 0.15)',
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
    backgroundColor: "rgba(150, 150, 150, 0.3)",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 16,
  },
  menuOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.1)',
  },
  menuText: {
    fontSize: 16,
  },
  activeMenuText: { 
    color: "#007AFF",
    fontWeight: "600" 
  },
  cancelButton: {
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: 'rgba(150, 150, 150, 0.1)',
  },
  cancelText: { 
    color: "#FF3B30",
    fontWeight: "600", 
    fontSize: 16 
  },
  modalPage: { 
    flex: 1, 
    paddingTop: 60, 
    paddingHorizontal: 20 
  },
});
