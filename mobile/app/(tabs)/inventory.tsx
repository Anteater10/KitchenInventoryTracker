// mobile/app/(tabs)/inventory.tsx
import React, { useMemo, useState, useEffect } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  Modal,
  TouchableWithoutFeedback,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import InventoryItem from "@/components/inventoryitem";
import AddItemForm from "@/components/AddItemForm";
import EditItemForm from "@/components/EditItemForm";

import { Item, ItemPayload } from "@/types/item";
import { sortItems, type SortKey } from "@/utils/inventoryView";
import {
  cancelItemNotifications,
  scheduleNotificationsForItem,
} from "@/utils/notifications";

// Backend Config
const DEV_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
export const API_BASE_URL = __DEV__ ? DEV_URL : 'https://your-production-url.fly.dev';

export default function InventoryScreen() {
  const TEST_HOUSEHOLD_ID = "c715a89e-2226-4fa7-8adc-c1bfb6d0b6ee";
  
  const [householdId] = useState<string>(TEST_HOUSEHOLD_ID);
  const [inventoryItems, setInventoryItems] = useState<Item[]>([]);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [tempFilters, setTempFilters] = useState<string[]>([]);
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("expiration");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/households/${householdId}/inventory`);
      const data = await response.json();
      if (data.ok) {
        const mappedItems = data.items.map((it: any) => ({
          ...it,
          name: it.display_name,
        }));
        setInventoryItems(mappedItems);
      }
    } catch (error) {
      console.error("Fetch error:", error);
      Alert.alert("Connection Error", "Could not reach the kitchen server.");
    } finally {
      setLoading(false);
    }
  };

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

  const handleItemUpdate = async (updatedItemPayload: ItemPayload) => {
    try {
      const response = await fetch(`${API_BASE_URL}/items/${updatedItemPayload.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedItemPayload),
      });

      const data = await response.json();

      if (data.ok) {
        const updatedItem: Item = {
          id: data.item.id,
          household_id: data.item.household_id,
          name: data.item.display_name,
          quantity: data.item.quantity,
          purchase_date: data.item.purchase_date,
          expiration_date: data.item.expiration_date,
        };

        // UI Update
        setInventoryItems((prev) =>
          prev.map((it) => (it.id === updatedItem.id ? updatedItem : it))
        );

        // Notification Logic
        if (updatedItem.expiration_date) {
          await scheduleNotificationsForItem(updatedItem);
        } else {
          await cancelItemNotifications(updatedItem.id);
        }
      }
    } catch (error) {
      Alert.alert("Error", "Failed to save changes to the server.");
    } finally {
      setEditingItem(null);
    }
  };

  const handleNewItem = (item: Item) => {
    setInventoryItems((prev) => [...prev, item]);
  };

  const handleDelete = (item: Item) => {
    const message = `Are you sure you want to delete '${item.name}'?`;
    const onConfirm = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/items/${item.id}`, { method: 'DELETE' });
        const data = await response.json();
        if (data.ok) {
          await cancelItemNotifications(item.id);
          setInventoryItems((prev) => prev.filter((it) => it.id !== item.id));
        }
      } catch (error) {
        Alert.alert("Error", "Failed to delete item.");
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(message)) onConfirm();
    } else {
      Alert.alert('Delete item?', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: "destructive", onPress: onConfirm },
      ]);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.leftAction}>
            <AddItemForm householdId={householdId} onItemAdded={handleNewItem} />
          </View>
          <View style={styles.centeredTextGroup}>
            <ThemedText type="title">Kitchen</ThemedText>
            {!loading && <ThemedText style={styles.subtitle}>{inventoryItems.length} items tracked</ThemedText>}
          </View>
          <Pressable 
            onPress={() => { setTempFilters(activeFilters); setIsMenuVisible(true); }} 
            style={({pressed}) => [styles.iconButton, styles.rightAction, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="options-outline" size={24} color="#007AFF" />
            {activeFilters.length > 0 && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </ThemedView>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(it) => it.id}
          renderItem={({ item }) => (
            <InventoryItem
              item={item}
              onPress={() => setEditingItem(item)}
              onDeletePress={() => handleDelete(item)}
            />
          )}
          ListEmptyComponent={<ThemedText style={{ textAlign: 'center', marginTop: 50 }}>Kitchen is empty!</ThemedText>}
          contentContainerStyle={styles.list}
          onRefresh={fetchInventory}
          refreshing={loading}
        />
      )}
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
                
                <View style={styles.sheetHeader}>
                  <ThemedText style={styles.sheetTitle}>Sort & Filter</ThemedText>
                  <Pressable onPress={() => {setTempFilters([]); setActiveFilters([]);}}>
                    <ThemedText style={styles.resetText}>Reset</ThemedText>
                  </Pressable>
                </View>

                <ThemedText style={styles.sectionTitle}>Sort By</ThemedText>
                  <View style={styles.pillContainer}>
                    {['expiration', 'alphabet', 'addDate'].map((key) => (
                      <Pressable 
                        key={key}
                        onPress={() => setSortKey(key as SortKey)}
                        style={[styles.pill, sortKey === key && styles.pillActive]}
                      >
                        <ThemedText style={[styles.pillText, sortKey === key && styles.pillTextActive]}>
                          {key === 'expiration' ? 'Expiration' : 
                          key === 'alphabet' ? 'A-Z' : 'Date Added'} 
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>

                <ThemedText style={styles.sectionTitle}>Categories</ThemedText>
                <View style={styles.pillContainer}>
                  {['Fridge', 'Pantry', 'Dairy', 'Produce'].map((cat) => (
                    <Pressable 
                      key={cat}
                      onPress={() => setTempFilters(prev => prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat])}
                      style={[styles.pill, tempFilters.includes(cat) && styles.pillActive]}
                    >
                      <ThemedText style={[styles.pillText, tempFilters.includes(cat) && styles.pillTextActive]}>
                        {cat}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>

                <Pressable style={styles.applyButton} onPress={() => {setActiveFilters(tempFilters); setIsMenuVisible(false);}}>
                  <ThemedText style={styles.applyButtonText}>Apply Filters</ThemedText>
                </Pressable>
              </ThemedView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={editingItem !== null} animationType="slide">
        {editingItem && (
          <ThemedView style={styles.modalPage}>
            <EditItemForm
              item={editingItem}
              onSubmit={handleItemUpdate}
              onCancel={() => setEditingItem(null)}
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 15,
    fontSize: 16,
    opacity: 0.7,
    fontWeight: '500',
  },
});
