import React, {useState} from 'react';
import { FlatList, Pressable, StyleSheet, View, Modal, Alert } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import InventoryItem from '@/components/inventoryitem';
import { Item } from '@/types/item';
import AddItemForm from '@/components/AddItemForm';
import EditItemForm from '@/components/EditItemForm';

// to test the empty state, change this to an empty array: const MOCK_DATA: Item[] = [];
const MOCK_DATA: Item[] = [
  { 
    id: '1', 
    household_id: 'h1', 
    name: 'Whole Milk', 
    purchase_date: '2026-01-20', 
    expiration_date: '2026-01-27', 
    quantity: 1 
  },
  { 
    id: '2', 
    household_id: 'h1', 
    name: 'Fresh Spinach', 
    purchase_date: '2026-01-21', 
    expiration_date: '2026-01-24', 
    quantity: 1 
  },
];

export default function InventoryScreen() {

  //inventory states
  const [inventoryItems, setInventoryItems] = useState<Item[]>(MOCK_DATA);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  
  // component to show when the list is empty
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={styles.emptyTitle}>Your kitchen is empty!</ThemedText>
      <ThemedText style={styles.emptySubtitle}>
        Add some items to start tracking!
      </ThemedText>
    </View>
  );

  //show edit page when item is pressed
  const handleItemPress = (item: Item) => {
    setEditingItem(item);
  };

  //update item after editing
  const handleItemUpdate = (updatedItem: Item) => {
    setInventoryItems((prevItems) =>
      prevItems.map((item) =>
        //check if item ids match, replace full
        item.id === updatedItem.id ? updatedItem : item
      )
    );
    setEditingItem(null);
  };

  const handleDelete = (item: Item) => {
    Alert.alert(
      "Delete item?",
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setInventoryItems((prev) =>
              prev.filter((it) => it.id !== item.id)
            );
            if (editingItem?.id === item.id) setEditingItem(null); // if currently editing it
          },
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
        <AddItemForm />
      </View>

      <FlatList
        data={inventoryItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <InventoryItem
            item={item}
            onPress={() => handleItemPress(item)}
            onDeletePress={() => console.log("delete pressed:", item.id)}
          />
        )}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.list}
      />
    <Modal visible={editingItem != null} animationType="slide">
  {editingItem && (
    <View style={styles.modalPage}>
      <EditItemForm
        item={editingItem}
        onSubmit={handleItemUpdate}
      />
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
    borderBottomColor: 'rgba(150, 150, 150, 0.3)',
    alignItems: 'center',
  },
  subtitle: {
    opacity: 0.6,
    marginTop: 4,
  },
  list: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    opacity: 0.6,
    lineHeight: 20,
  },
  //for date picker
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  //for edit page
  modalPage: {
  flex: 1,
  backgroundColor: 'white', 
  paddingTop: 60,           
  paddingHorizontal: 20,
},
});