import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, Modal, Alert} from "react-native";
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

  // sort mode state
  const [sortKey, setSortKey] = useState<SortKey>("expiration");

  // derived view
  const visibleItems = useMemo(
    () => sortItems(inventoryItems, sortKey),
    [inventoryItems, sortKey]
  );

  // component to show when the list is empty
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>Your kitchen is empty!</ThemedText>
      <ThemedText style={styles.emptySubtitle}>
        Add some items to start tracking!
      </ThemedText>
    </View>
  );

  // show edit page when item is pressed
  const handleItemPress = (item: Item) => {
    setEditingItem(item);
  };

  //update item after editing
  const handleItemUpdate = (updatedItemPayload: ItemPayload) => {
    //convert payload back to Item type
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

  const handleNewItem = (item: Item) => {
    setInventoryItems((prev) => [...prev, item]);
  };

  const handleDelete = (item: Item) => {
    Alert.alert('Delete item?', `Are you sure you want to delete '${item.name}'?`, [
        {
          text: 'Cancel', 
          onPress: () => console.log('Cancel Pressed'),
          style: 'cancel',
        },
        {
          text: 'Delete',
          onPress: () => {
            console.log('Delete Pressed'),
            setInventoryItems((prev) =>
              prev.filter((it) => it.id !== item.id)
            );
            if (editingItem?.id === item.id) setEditingItem(null);
          },
          style: "destructive",
        },
      ]
    );
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title">Kitchen Inventory</ThemedText>

        {inventoryItems.length > 0 && (
          <ThemedText style={styles.subtitle}>
            {inventoryItems.length} items currently tracked
          </ThemedText>
        )}

        {/* Sort toggle */}
        <View style={styles.sortRow}>
          <Pressable
            onPress={() => setSortKey("expiration")}
            style={[
              styles.sortPill,
              sortKey === "expiration" && styles.sortPillActive,
            ]}
          >
            <ThemedText
              style={[
                styles.sortPillText,
                sortKey === "expiration" && styles.sortPillTextActive,
              ]}
            >
              Expiration
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => setSortKey("alphabet")}
            style={[
              styles.sortPill,
              sortKey === "alphabet" && styles.sortPillActive,
            ]}
          >
            <ThemedText
              style={[
                styles.sortPillText,
                sortKey === "alphabet" && styles.sortPillTextActive,
              ]}
            >
              A–Z
            </ThemedText>
          </Pressable>
        </View>

        <AddItemForm householdId={householdId} onItemAdded={handleNewItem} />
      </View>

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
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(150, 150, 150, 0.3)",
    alignItems: "center",
  },
  subtitle: {
    opacity: 0.6,
    marginTop: 4,
  },

  sortRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  sortPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.3)",
  },
  sortPillActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  sortPillText: {
    fontSize: 12,
    fontWeight: "600",
    opacity: 0.8,
  },
  sortPillTextActive: {
    color: "white",
    opacity: 1,
  },

  list: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 10,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: "center",
    opacity: 0.6,
    lineHeight: 20,
  },

  modalPage: {
    flex: 1,
    backgroundColor: "white",
    paddingTop: 60,
    paddingHorizontal: 20,
  },
});
