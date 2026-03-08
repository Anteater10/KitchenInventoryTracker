// mobile/app/(tabs)/inventory.tsx
import React, { useMemo, useState, useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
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
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Swipeable } from "react-native-gesture-handler";
import { Animated } from "react-native";
import type { Swipeable as SwipeableType } from "react-native-gesture-handler";

// for themed colors
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import InventoryItem from "@/components/inventoryitem";
import AddItemForm from "@/components/AddItemForm";
import EditItemForm from "@/components/EditItemForm";
import UniversalHeader from "@/components/UniversalHeader";

import { Item, ItemPayload } from "@/types/item";
import { sortItems, type SortKey } from "@/utils/inventoryView";
import {
  cancelItemNotifications,
  scheduleNotificationsForItem,
} from "@/utils/notifications";
import { useInventory, API_BASE_URL } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { getAllDateAdded } from "@/utils/dateAddedStorage";
import { UNCATEGORIZED_LABEL, getCategoryIcon } from "@/utils/categoryMapping";
import { useToast } from "@/context/toast-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const FILTER_ALL = "ALL";
const FILTER_OTHER = "OTHER"; // Catch-all: items with category_id null or Other

const formatNaturalList = (values: string[]): string => {
  if (values.length === 0) return "";
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values[values.length - 1]}`;
};

export default function InventoryScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ add?: string }>();
  const router = useRouter()

  const {
    householdId,
    items: inventoryItems,
    addItem,
    updateItem,
    deleteItem,
    loading,
    refreshing,
    refreshInventory,
    categories,
    invalidateStats,
  } = useInventory();
  const { session, memberships, activeHouseholdId } = useAuth();

  const activeMembership = memberships.find((m) => m.household_id === activeHouseholdId);
  const canEdit = activeMembership?.role === "owner" || activeMembership?.role === "member";

  const { showToast } = useToast();

  useEffect(() => {
    if (params.add === "1") {
      router.replace("/(tabs)/inventory");
      if (!canEdit) {
        Alert.alert(
          "View only",
          "You don't have permission to add or edit items in this household.",
        );
        return;
      }
      setIsManualAddVisible(true);
    }
  }, [params.add, canEdit, router]);

  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [isSortMenuVisible, setIsSortMenuVisible] = useState(false);
  const [isManualAddVisible, setIsManualAddVisible] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("expiration");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateAddedMap, setDateAddedMap] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [sortButtonY, setSortButtonY] = useState(0);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const map = await getAllDateAdded();
        if (isMounted) {
          setDateAddedMap(map);
        }
      } catch {
        // non-fatal; UI will fall back to purchase_date or unknown
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const [removingItemId, setRemovingItemId] = useState<string | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    FILTER_ALL,
  ]);
  const otherCategoryId = categories.find((c) => c.name === "Other")?.id ?? null;
  const categoryFilters = useMemo(
    () => [
      { id: FILTER_ALL, name: "All" },
      { id: FILTER_OTHER, name: "Other" },
      ...categories.filter((c) => c.name !== "Other").map((c) => ({ id: c.id, name: c.name })),
    ],
    [categories]
  );

  useEffect(() => {
    setSelectedCategories((prev) => {
      const validIds = new Set(categories.map((c) => c.id));
      const next = prev.filter(
        (id) => id === FILTER_ALL || id === FILTER_OTHER || validIds.has(id),
      );
      return next.length > 0 ? next : [FILTER_ALL];
    });
  }, [categories]);

  const visibleItems = useMemo(() => {
    let items = [...inventoryItems];

    // filter by selected categories
    if (!selectedCategories.includes(FILTER_ALL)) {
      items = items.filter((item) => {
        const matchesOther =
          selectedCategories.includes(FILTER_OTHER) &&
          (item.category_id == null || item.category_id === otherCategoryId);
        const matchesExact = selectedCategories.includes(item.category_id ?? "");
        return matchesOther || matchesExact;
      });
    }

    // filter by search query
    if (searchQuery) {
      items = items.filter((item) =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (sortKey === "addDate") {
      const parseTime = (s?: string | null): number => {
        if (!s) return Number.NEGATIVE_INFINITY;
        const t = Date.parse(s);
        return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
      };

      return items.sort((a, b) => {
        const aDate = dateAddedMap.get(a.id) ?? a.purchase_date ?? null;
        const bDate = dateAddedMap.get(b.id) ?? b.purchase_date ?? null;
        return parseTime(bDate) - parseTime(aDate);
      });
    }

    return sortItems(items, sortKey);
  }, [inventoryItems, sortKey, searchQuery, dateAddedMap, selectedCategories, otherCategoryId]);

  const emptyStateText = useMemo(() => {
    if (inventoryItems.length === 0) {
      return {
        title: "Your kitchen is empty!",
        subtitle: "Add some items to start tracking!",
      };
    }

    const activeCategoryIds = selectedCategories.filter((id) => id !== FILTER_ALL);
    if (activeCategoryIds.length > 0) {
      const selectedNames = activeCategoryIds.map((id) => {
        const categoryName = categoryFilters.find((category) => category.id === id)?.name ?? "Category";
        return categoryName === "Other" ? "other items" : categoryName.toLowerCase();
      });

      const categoryList = formatNaturalList(selectedNames);
      const usesSingularVerb =
        selectedNames.length === 1 && selectedNames[0] !== "other items";

      return {
        title: `Your ${categoryList} ${usesSingularVerb ? "is" : "are"} empty!`,
        subtitle: "Try another category or add items to your kitchen.",
      };
    }

    return {
      title: "No items match your current filters.",
      subtitle: "Try adjusting your search or category filters.",
    };
  }, [inventoryItems.length, selectedCategories, categoryFilters]);

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <ThemedText style={[styles.emptyTitle, styles.emptyTitleCentered]}>
        {emptyStateText.title}
      </ThemedText>
      <ThemedText style={styles.emptySubtitle}>{emptyStateText.subtitle}</ThemedText>
    </View>
  );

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

      if (response.status === 403) {
        Alert.alert("Permission denied", "You don't have permission to edit items in this household.");
        return;
      }

      const data = await response.json();
      if (data.ok) {
        const updatedItem: Item = {
          id: data.item.id,
          household_id: data.item.household_id,
          name: data.item.display_name,
          category_id: data.item.category_id ?? null,
          category: data.item.category ?? UNCATEGORIZED_LABEL,
          quantity: data.item.quantity,
          unit: data.item.unit,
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
      setEditModalVisible(false);
      setTimeout(() => setEditingItem(null), 320);
    }
  };

  const closeEditModal = () => {
    setEditModalVisible(false);
    setTimeout(() => setEditingItem(null), 320);
  };

  const markItemStatus = async (
    item: Item,
    status: "consumed" | "discarded",
    swipeRef?: Swipeable | null,
  ) => {
    setRemovingItemId(item.id);
    try {
      const response = await fetch(`${API_BASE_URL}/items/${item.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          id: item.id,
          household_id: item.household_id,
          display_name: item.name,
          category_id: item.category_id,
          quantity: item.quantity,
          purchase_date: item.purchase_date ?? null,
          expiration_date: item.expiration_date ?? null,
          status,
        }),
      });

      if (response.status === 403) {
        swipeRef?.close();
        Alert.alert(
          "Permission denied",
          "You don't have permission to edit items in this household.",
        );
        return;
      }

      const data = await response.json();
      if (data.ok) {
        swipeRef?.close();
        deleteItem(item.id);
        await cancelItemNotifications(item.id);
        invalidateStats();
        const base = status === "consumed" ? "Marked as consumed." : "Marked as discarded.";
        const name = (item.name || "").trim();
        const message = name ? `Item "${name}" ${base.replace("Marked ", "").toLowerCase()}` : base;
        showToast(message, "success");
      } else {
        swipeRef?.close();
        Alert.alert("Error", data.message ?? "Failed to update item.");
      }
    } catch (error) {
      swipeRef?.close();
      Alert.alert("Error", "Failed to update item.");
    } finally {
      setRemovingItemId(null);
    }
  };

  const handleDeletePermanently = async (
    item: Item,
    swipeRef?: Swipeable | null,
  ) => {
    setRemovingItemId(item.id);
    try {
      const response = await fetch(`${API_BASE_URL}/items/${item.id}`, {
        method: "DELETE",
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.status === 403) {
        swipeRef?.close();
        Alert.alert(
          "Permission denied",
          "You don't have permission to delete items in this household.",
        );
        return;
      }

      const data = await response.json();
      if (data.ok) {
        swipeRef?.close();
        deleteItem(item.id);
        await cancelItemNotifications(item.id);
        if (typeof data.message === "string" && data.message.trim().length > 0) {
          showToast(data.message.trim(), "success");
        } else {
          showToast("Item deleted.", "success");
        }
      } else {
        swipeRef?.close();
        Alert.alert("Error", data.message ?? "Failed to delete item.");
      }
    } catch (error) {
      swipeRef?.close();
      Alert.alert("Error", "Failed to delete item.");
    } finally {
      setRemovingItemId(null);
    }
  };

  const handleRemoveItem = (item: Item, swipeRef?: Swipeable | null) => {
    const title = "Remove from inventory?";
    const message = `What happened to '${item.name}'?`;

    if (Platform.OS === "web") {
      const choice = window.confirm(
        `${message}\n\nOK = Consumed, Cancel = dismiss. (Use the app for all options.)`,
      );
      if (choice) markItemStatus(item, "consumed", swipeRef);
      else swipeRef?.close();
      return;
    }

    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => swipeRef?.close() },
      {
        text: "Consumed",
        onPress: () => markItemStatus(item, "consumed", swipeRef),
      },
      {
        text: "Discarded",
        onPress: () => markItemStatus(item, "discarded", swipeRef),
      },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => handleDeletePermanently(item, swipeRef),
      },
    ]);
  };

  const renderRightActions = (
    progress: Animated.AnimatedInterpolation<number>,
    dragX: Animated.AnimatedInterpolation<number>,
    item: Item,
    swipeRef?: SwipeableType | null,
  ) => {
    const translateX = dragX.interpolate({
      inputRange: [-140, -80, -20, 0],
      outputRange: [0, 18, 34, 44],
      extrapolate: "clamp",
    });

    const opacity = dragX.interpolate({
      inputRange: [-120, -50, 0],
      outputRange: [1, 0.35, 0],
      extrapolate: "clamp",
    });

    const scale = dragX.interpolate({
      inputRange: [-120, -60, 0],
      outputRange: [1, 0.92, 0.9],
      extrapolate: "clamp",
    });

    return (
      <View style={styles.swipeActionsWrap}>
        <Animated.View
          style={[
            styles.trashFab,
            { opacity, transform: [{ translateX }, { scale }] },
          ]}
        >
          <Pressable
            onPress={() => handleRemoveItem(item, swipeRef)}
            style={({ pressed }) => [
              styles.trashFabPressable,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Ionicons name="close-circle-outline" size={22} color="#fff" />
          </Pressable>
        </Animated.View>
      </View>
    );
  };

  const selectCategory = (categoryKey: string) => {
    if (categoryKey === FILTER_ALL) {
      setSelectedCategories([FILTER_ALL]);
      return;
    }

    setSelectedCategories((prev) => {
      const withoutAll = prev.filter((id) => id !== FILTER_ALL);
      if (withoutAll.includes(categoryKey)) {
        return withoutAll;
      }
      return [...withoutAll, categoryKey];
    });
  };

  const removeCategory = (categoryKey: string) => {
    setSelectedCategories((prev) => {
      const next = prev.filter((id) => id !== categoryKey && id !== FILTER_ALL);
      return next.length > 0 ? next : [FILTER_ALL];
    });
  };

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Kitchen"
        subtitle={`${inventoryItems.length} items tracked${canEdit ? "" : " • View only"}`}
        showProfileButton
      />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
          {categoryFilters.map((cat) => {
            const isActive = selectedCategories.includes(cat.id);
            const icon = getCategoryIcon(cat.name);
            const activePillForeground =
              colorScheme === "light" ? "#111827" : "white";

            return (
              <Pressable
                key={cat.id}
                onPress={() => selectCategory(cat.id)}
                style={[
                  styles.filterPill,
                  isActive && styles.filterPillActive,
                  colorScheme === "light" &&
                    isActive && { backgroundColor: "rgba(0, 122, 255, 0.12)" },
                ]}
              >
                <View style={styles.pillContent}>
                  <Ionicons 
                    name={icon as any} 
                    size={14} 
                    color={isActive ? activePillForeground : theme.icon} 
                  />
                  <ThemedText
                    style={[
                      styles.pillText,
                      isActive && styles.pillTextActive,
                      isActive && colorScheme === "light" && { color: "#111827" },
                    ]}
                  >
                    {cat.name}
                  </ThemedText>
                  
                  {isActive && cat.id !== FILTER_ALL && (
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        removeCategory(cat.id);
                      }}
                      hitSlop={6}
                    >
                      <Ionicons
                        name="close-circle"
                        size={14}
                        color={activePillForeground}
                        style={styles.closeIcon}
                      />
                    </Pressable>
                  )}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && inventoryItems.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.light.tint} />
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => item.id}
          stickyHeaderIndices={[0]}
          initialNumToRender={15}
          maxToRenderPerBatch={10}
          windowSize={5}
          renderItem={({ item }) => {
            if (!canEdit) {
              return (
                <InventoryItem
                  item={item}
                  dateAdded={dateAddedMap.get(item.id) ?? null}
                  onPress={undefined}
                  onDeletePress={undefined}
                />
              );
            }

            let swipeRef: SwipeableType | null = null;

            return (
              <Swipeable
                ref={(ref) => {
                  swipeRef = ref;
                }}
                overshootRight={false}
                friction={1}
                rightThreshold={150}
                onSwipeableOpen={() => handleRemoveItem(item, swipeRef)}
                renderRightActions={(progress, dragX) =>
                  renderRightActions(progress, dragX, item, swipeRef)
                }
              >
                <InventoryItem
                  item={item}
                  dateAdded={dateAddedMap.get(item.id) ?? null}
                  onPress={() => {
                  setEditingItem(item);
                  setEditModalVisible(true);
                }}
                  onDeletePress={() => handleRemoveItem(item, swipeRef)}
                />
              </Swipeable>
            );
          }}
          ListHeaderComponent={
            <View style={styles.headerWrapper}>
              <View style={styles.searchSortRow}>
                <View style={[styles.searchPill, { flex: 1 }]}>
                  <BlurView
                    intensity={40}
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

                <View 
                  style={styles.sortButton}
                  onLayout={(event) => {
                    setSortButtonY(event.nativeEvent.layout.y); 
                  }}
                >
                  <BlurView
                    intensity={40}
                    tint={colorScheme === "dark" ? "dark" : "light"}
                    style={StyleSheet.absoluteFill}
                  />
                  <Pressable
                    style={styles.sortButtonContent}
                    onPress={() => setIsSortMenuVisible(true)}
                  >
                    <Ionicons name="swap-vertical" size={22} color={Colors.light.tint} />
                  </Pressable>
                </View>
              </View>
            </View>
          }
          onRefresh={refreshInventory}
          refreshing={refreshing}
          ListEmptyComponent={!loading ? renderEmptyState : null}
          contentContainerStyle={styles.list}
        />
      )}

      <Modal visible={isSortMenuVisible} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={() => setIsSortMenuVisible(false)}>
          <View style={StyleSheet.absoluteFill}>
            <View
              style={[
                styles.islandMenu,
                {
                  top: sortButtonY + 160,
                  right: 10,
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
                    setIsSortMenuVisible(false);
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
                          color: Colors.light.tint,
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
                      color={Colors.light.tint}
                    />
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={isManualAddVisible} transparent animationType="fade">
        <View style={styles.formModalOverlay}>
          <Pressable
            style={[styles.formModalBackdrop, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
            onPress={() => setIsManualAddVisible(false)}
          />
          <View style={[styles.formModalCard, { backgroundColor: theme.background }]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.formModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <AddItemForm
                householdId={householdId}
                onItemAdded={(item) => {
                  addItem(item);
                  setDateAddedMap((prev) => {
                    const next = new Map(prev);
                    next.set(item.id, new Date().toISOString());
                    return next;
                  });
                  setIsManualAddVisible(false);
                }}
                onItemsAdded={(items) => {
                  items.forEach((item) => {
                    addItem(item);
                    setDateAddedMap((prev) => {
                      const next = new Map(prev);
                      next.set(item.id, new Date().toISOString());
                      return next;
                    });
                  });
                  showToast(
                    items.length === 1 ? "1 item added to inventory" : `${items.length} items added to inventory`,
                    "success"
                  );
                  setIsManualAddVisible(false);
                }}
                onCancel={() => {
                  requestAnimationFrame(() => setIsManualAddVisible(false));
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={editModalVisible} transparent animationType="fade">
        {editingItem && (
          <View style={styles.formModalOverlay}>
            <Pressable
              style={[styles.formModalBackdrop, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
              onPress={closeEditModal}
            />
            <View style={[styles.formModalCard, { backgroundColor: theme.background }]}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.formModalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <EditItemForm
                  item={editingItem}
                  onSubmit={handleItemUpdate}
                  onCancel={closeEditModal}
                />
              </ScrollView>
            </View>
          </View>
        )}
      </Modal>


      {removingItemId !== null && (
        <View style={styles.removingOverlay}>
          <View style={styles.removingBox}>
            <ActivityIndicator size="large" color="#007AFF" />
            <ThemedText style={styles.removingText}>Removing item…</ThemedText>
          </View>
        </View>
      )}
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
    paddingVertical: 4,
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
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 90,
  },
  emptyContainer: { marginTop: 100, alignItems: "center" },
  emptyTitle: { fontSize: 20, fontWeight: "bold", marginBottom: 8 },
  emptyTitleCentered: { textAlign: "center" },
  emptySubtitle: { fontSize: 14, opacity: 0.6, textAlign: "center" },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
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
    backgroundColor: Colors.light.tint,
  },
  applyButton: {
    marginTop: 30,
    backgroundColor: Colors.light.tint,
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
  modalPage: { flex: 1, paddingTop: 60, paddingHorizontal: 20 },
  formModalOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  formModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  formModalCard: {
    borderRadius: 16,
    overflow: "hidden",
    padding: 20,
    maxHeight: "72%",
  },
  formModalScrollContent: {
    flexGrow: 1,
    paddingBottom: 20,
  },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  swipeActionsWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: 18,
  },

  trashFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FF3B30",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },

  trashFabPressable: {
    width: "100%",
    height: "100%",
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },

  islandMenu: {
    position: "absolute",
    width: 150,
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
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  menuItemText: {
    fontSize: 14,
  },
  searchSortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  sortButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.3)",
    marginLeft: 12,
  },

  sortButtonContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 23,
  },
  filterBar: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.1)",
    marginRight: 6,
  },
  filterPillActive: {
    backgroundColor: "rgba(37,99,235,0.22)",
    paddingRight: 6,
  },
  pillContent: {
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 6
  },
  pillText: {
    fontSize: 12,
    fontWeight: "500",
  },
  pillTextActive: {
    color: "white",
    fontWeight: "600",
  },
  closeIcon: {
    marginLeft: 2,
    opacity: 0.8
  },
  removingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  removingBox: {
    backgroundColor: "white",
    borderRadius: 16,
    paddingHorizontal: 32,
    paddingVertical: 24,
    alignItems: "center",
    gap: 12,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  removingText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
