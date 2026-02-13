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
  ActivityIndicator,
  Platform,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { BlurView } from "expo-blur";
import { useColorScheme } from "react-native";
import { Colors } from "@/constants/theme";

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
import { useInventory, API_BASE_URL } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";

export default function InventoryScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const router = useRouter();
  const {
    householdId,
    items: inventoryItems,
    addItem,
    updateItem,
    deleteItem,
    loading,
    refreshInventory,
  } = useInventory();
  const { session } = useAuth();

  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [isAddMenuVisible, setIsAddMenuVisible] = useState(false);
  const [isManualAddVisible, setIsManualAddVisible] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("expiration");
  const [searchQuery, setSearchQuery] = useState("");

  const visibleItems = useMemo(() => {
    let items = [...inventoryItems];

    if (searchQuery) {
      items = items.filter((item) =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return sortItems(items, sortKey);
  }, [inventoryItems, sortKey, searchQuery]);

  const handleItemUpdate = async (updatedItemPayload: ItemPayload) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/items/${updatedItemPayload.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token
              ? { Authorization: `Bearer ${session.access_token}` }
              : {}),
          },
          body: JSON.stringify(updatedItemPayload),
        },
      );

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
        updateItem(updatedItem);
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

  const handleDelete = (item: Item) => {
    const message = `Are you sure you want to delete '${item.name}'?`;
    const onConfirm = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/items/${item.id}`, {
          method: "DELETE",
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : undefined,
        });
        const data = await response.json();
        if (data.ok) {
          deleteItem(item.id);
          await cancelItemNotifications(item.id);
        }
      } catch (error) {
        Alert.alert("Error", "Failed to delete item.");
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(message)) onConfirm();
    } else {
      Alert.alert("Delete item?", message, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: onConfirm },
      ]);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.leftAction}>
            <Pressable
              onPress={() => setIsAddMenuVisible(true)}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="add" size={24} color="#007AFF" />
            </Pressable>
          </View>
          <View style={styles.centeredTextGroup}>
            <ThemedText type="title">Kitchen</ThemedText>
            {!loading && (
              <ThemedText style={styles.subtitle}>
                {inventoryItems.length} items tracked
              </ThemedText>
            )}
          </View>
          <View style={styles.rightActions}>
            <Pressable
              onPress={() => router.push("/(auth)/household")}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="people-outline" size={22} color="#007AFF" />
            </Pressable>
            <Pressable
              onPress={() => setIsMenuVisible(true)}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="swap-vertical" size={22} color="#007AFF" />
            </Pressable>
          </View>
        </View>
      </ThemedView>

      {loading && inventoryItems.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => item.id}
          stickyHeaderIndices={[0]}
          renderItem={({ item }) => (
            <InventoryItem
              item={item}
              onPress={() => setEditingItem(item)}
              onDeletePress={() => handleDelete(item)}
            />
          )}
          ListHeaderComponent={
            <View style={styles.headerWrapper}>
              <View style={styles.searchPill}>
                <BlurView
                  intensity={60}
                  tint={colorScheme === "dark" ? "dark" : "light"}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.searchContent}>
                  <Ionicons name="search" size={18} color={theme.icon} />
                  <TextInput
                    style={[styles.searchInput, { color: theme.text }]}
                    placeholder="Search your kitchen..."
                    placeholderTextColor={theme.icon}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    clearButtonMode="while-editing"
                  />
                </View>
              </View>
            </View>
          }
          onRefresh={refreshInventory}
          refreshing={loading}
          ListEmptyComponent={
            !loading ? (
              <View style={styles.emptyContainer}>
                <ThemedText style={styles.emptyTitle}>
                  Your kitchen is empty!
                </ThemedText>
                <ThemedText style={styles.emptySubtitle}>
                  Add some items to start tracking!
                </ThemedText>
              </View>
            ) : null
          }
          contentContainerStyle={styles.list}
        />
      )}

      <Modal visible={isMenuVisible} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={() => setIsMenuVisible(false)}>
          <View style={StyleSheet.absoluteFill}>
            <View
              style={[
                styles.islandMenu,
                {
                  top: 110,
                  right: 20,
                  borderColor:
                    colorScheme === "dark"
                      ? "rgba(255,255,255,0.1)"
                      : "rgba(0,0,0,0.05)",
                },
              ]}
            >
              <BlurView
                intensity={60}
                tint={colorScheme === "dark" ? "dark" : "light"}
                style={StyleSheet.absoluteFill}
              />
              <ThemedText style={styles.menuHeader}>SORT BY</ThemedText>
              {["expiration", "alphabet", "addDate"].map((key) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    setSortKey(key as SortKey);
                    setIsMenuVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.menuItem,
                    pressed && { backgroundColor: "rgba(150,150,150,0.2)" },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.menuItemText,
                      sortKey === key && {
                        color: "#007AFF",
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {key === "expiration"
                      ? "Expiration"
                      : key === "alphabet"
                        ? "A-Z"
                        : "Date Added"}
                  </ThemedText>
                  {sortKey === key && (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color="#007AFF"
                    />
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={isAddMenuVisible} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={() => setIsAddMenuVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <ThemedView style={styles.bottomSheet}>
                <View style={styles.sheetHandle} />
                <ThemedText style={styles.sheetTitle}>Add Item</ThemedText>
                {[
                  { icon: "image-outline", label: "Upload Photo" },
                  { icon: "camera-outline", label: "Open Camera" },
                  { icon: "create-outline", label: "Manual Input" },
                ].map((option, idx) => (
                  <Pressable
                    key={idx}
                    style={styles.addOption}
                    onPress={() => {
                      setIsAddMenuVisible(false);
                      if (option.label === "Manual Input")
                        setIsManualAddVisible(true);
                      else Alert.alert(option.label, `${option.label} TBA`);
                    }}
                  >
                    <Ionicons
                      name={option.icon as any}
                      size={22}
                      color="#007AFF"
                    />
                    <ThemedText style={styles.addOptionText}>
                      {option.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </ThemedView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={isManualAddVisible} animationType="slide">
        <ThemedView style={styles.modalPage}>
          <AddItemForm
            householdId={householdId}
            onItemAdded={(item) => {
              addItem(item);
              setIsManualAddVisible(false);
            }}
            onCancel={() => setIsManualAddVisible(false)}
          />
        </ThemedView>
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
  centeredTextGroup: { alignItems: "center" },
  leftAction: { position: "absolute", left: 0, zIndex: 10 },
  rightActions: {
    position: "absolute",
    right: 0,
    zIndex: 10,
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    padding: 8,
    backgroundColor: "rgba(150,150,150,0.15)",
    borderRadius: 12,
  },
  subtitle: { fontSize: 14, opacity: 0.6, marginTop: 2 },
  headerWrapper: {
    paddingVertical: 6,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  searchPill: {
    height: 46,
    borderRadius: 23,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.3)",
  },
  searchContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16 },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },
  emptyContainer: { marginTop: 100, alignItems: "center" },
  emptyTitle: { fontSize: 20, fontWeight: "bold", marginBottom: 8 },
  emptySubtitle: { fontSize: 14, opacity: 0.6, textAlign: "center" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  bottomSheet: {
    backgroundColor: "white",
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
  sheetTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 10 },
  modalPage: { flex: 1, paddingTop: 60, paddingHorizontal: 20 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  addOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.15)",
  },
  addOptionText: { fontSize: 16, fontWeight: "500" },
  islandMenu: {
    position: "absolute",
    width: 200,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 15,
  },
  menuHeader: {
    fontSize: 10,
    fontWeight: "700",
    opacity: 0.4,
    padding: 10,
    letterSpacing: 0.5,
  },
  menuItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuItemText: { fontSize: 15 },
});
