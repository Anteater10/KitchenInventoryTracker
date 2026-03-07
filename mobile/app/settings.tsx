import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  TouchableWithoutFeedback,
  View,
  useColorScheme as useRNColorScheme,
  Alert,
  ScrollView,
} from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import { Switch, Platform, Modal, KeyboardAvoidingView } from "react-native";
import { ThemedView } from "@/components/themed-view";
import { ThemedText } from "@/components/themed-text";
import { useSettings } from "@/context/settings-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import UniversalHeader from "@/components/UniversalHeader";
import { useInventory } from "@/context/inventory-context";
import { useToast } from "@/context/toast-context";
import { useAuth } from "@/context/auth-context";
import type { InventoryCategory } from "@/types/category";
import { DEFAULT_CATEGORIES } from "@/utils/categoryMapping";

const APPEARANCE_SWITCH_TRACK = {
  false: "rgba(120,120,120,0.35)",
  true: "#34C759",
} as const;

const CATEGORY_NAME_MAX = 40;

function parseTimeStringToDate(time: string): Date {
  const [hStr, mStr] = time.split(":");
  const hours = Number.parseInt(hStr ?? "9", 10);
  const minutes = Number.parseInt(mStr ?? "0", 10);
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(Number.isFinite(hours) ? hours : 9, Number.isFinite(minutes) ? minutes : 0);
  return d;
}

function formatTimeDisplay(time: string): string {
  const d = parseTimeStringToDate(time);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
}

export default function SettingsScreen() {
  const { showToast } = useToast();
  const { memberships, activeHouseholdId } = useAuth();
  const {
    warningBuffer,
    setWarningBuffer,
    notificationsEnabled,
    setNotificationsEnabled,
    notificationTime,
    setNotificationTime,
    themePreference,
    setThemePreference,
  } = useSettings();
  const {
    categories,
    categoriesLoading,
    createCategory,
    renameCategory,
    deleteCategory,
  } = useInventory();

  const colorScheme = useColorScheme() ?? "light";
  const systemScheme = useRNColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const appearanceOverride = themePreference !== "system";
  const [switchValue, setSwitchValue] = useState(appearanceOverride);
  React.useEffect(() => {
    setSwitchValue(appearanceOverride);
  }, [appearanceOverride]);

  const [bufferInput, setBufferInput] = useState<string>(
    String(warningBuffer ?? 3),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showTimePickerIOS, setShowTimePickerIOS] = useState(false);
  const [draftTimeIOS, setDraftTimeIOS] = useState<Date>(
    parseTimeStringToDate(notificationTime),
  );
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [editingCategory, setEditingCategory] = useState<InventoryCategory | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);

  const activeMembership = memberships.find((m) => m.household_id === activeHouseholdId);
  const canManageCategories =
    activeMembership?.role === "owner" || activeMembership?.role === "member";
  const defaultCategories = useMemo(
    () =>
      categories.filter((category) => {
        if (category.is_default) return true;
        return DEFAULT_CATEGORIES.some(
          (name) => name.toLowerCase() === category.name.trim().toLowerCase()
        );
      }),
    [categories]
  );
  const customCategories = useMemo(
    () => categories.filter((category) => !defaultCategories.some((d) => d.id === category.id)),
    [categories, defaultCategories]
  );

  const warningBufferInputRef = useRef<TextInput | null>(null);

  const dismissKeyboardAndBlur = useCallback(() => {
    warningBufferInputRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        dismissKeyboardAndBlur();
      };
    }, [dismissKeyboardAndBlur]),
  );

  const parsedBuffer = useMemo(() => {
    const trimmed = bufferInput.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(value)) return null;
    if (value < 0 || value > 30) return null;
    return value;
  }, [bufferInput]);

  const handleSave = useCallback(async () => {
    dismissKeyboardAndBlur();

    const trimmed = bufferInput.trim();
    if (!trimmed) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(value) || value < 0 || value > 30) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await setWarningBuffer(value);
    } catch {
      // Surface a generic inline error for failures.
      setError("Enter a whole number from 0 to 30.");
    } finally {
      dismissKeyboardAndBlur();
      setIsSaving(false);
    }
  }, [bufferInput, dismissKeyboardAndBlur, setWarningBuffer]);

  const handleChangeText = (text: string) => {
    setBufferInput(text);
    if (error) {
      setError(null);
    }
  };

  const handleOpenTimePicker = () => {
    const baseDate = parseTimeStringToDate(notificationTime);

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "time",
        value: baseDate,
        onChange: (_event, selected) => {
          if (!selected) return;
          const hours = selected.getHours();
          const minutes = selected.getMinutes();
          const hh = String(hours).padStart(2, "0");
          const mm = String(minutes).padStart(2, "0");
          void setNotificationTime(`${hh}:${mm}`);
        },
      });
      return;
    }

    setDraftTimeIOS(baseDate);
    setShowTimePickerIOS(true);
  };

  const handleConfirmTimeIOS = () => {
    const hours = draftTimeIOS.getHours();
    const minutes = draftTimeIOS.getMinutes();
    const hh = String(hours).padStart(2, "0");
    const mm = String(minutes).padStart(2, "0");
    void setNotificationTime(`${hh}:${mm}`);
    setShowTimePickerIOS(false);
  };

  const validateCategoryName = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return "Category name cannot be empty.";
    if (trimmed.length > CATEGORY_NAME_MAX) {
      return `Category name must be ${CATEGORY_NAME_MAX} characters or fewer.`;
    }
    return null;
  };

  const hasCategoryNameConflict = useCallback((value: string, excludeCategoryId?: string): boolean => {
    const normalized = value.trim().toLowerCase();
    return categories.some((category) => {
      if (excludeCategoryId && category.id === excludeCategoryId) return false;
      return category.name.trim().toLowerCase() === normalized;
    });
  }, [categories]);

  const handleCreateCategory = useCallback(async () => {
    if (!canManageCategories) {
      setCategoryError("You don't have permission to manage categories.");
      return;
    }
    const validationError = validateCategoryName(newCategoryName);
    if (validationError) {
      setCategoryError(validationError);
      return;
    }
    if (hasCategoryNameConflict(newCategoryName)) {
      setCategoryError("A category with this name already exists.");
      return;
    }

    setCategoryBusy(true);
    setCategoryError(null);
    const result = await createCategory(newCategoryName.trim());
    setCategoryBusy(false);
    if (!result.ok) {
      setCategoryError(result.message);
      showToast(result.message, "error");
      return;
    }
    setNewCategoryName("");
    showToast(result.message, "success");
  }, [canManageCategories, createCategory, hasCategoryNameConflict, newCategoryName, showToast]);

  const openRenameModal = (category: InventoryCategory) => {
    setEditingCategory(category);
    setRenameValue(category.name);
    setCategoryError(null);
  };

  const handleRenameCategory = useCallback(async () => {
    if (!editingCategory) return;
    if (!canManageCategories) {
      setCategoryError("You don't have permission to manage categories.");
      return;
    }
    const validationError = validateCategoryName(renameValue);
    if (validationError) {
      setCategoryError(validationError);
      return;
    }
    if (hasCategoryNameConflict(renameValue, editingCategory.id)) {
      setCategoryError("A category with this name already exists.");
      return;
    }
    setRenameBusy(true);
    setCategoryError(null);
    const result = await renameCategory(editingCategory.id, renameValue.trim());
    setRenameBusy(false);
    if (!result.ok) {
      setCategoryError(result.message);
      showToast(result.message, "error");
      return;
    }
    setEditingCategory(null);
    setRenameValue("");
    showToast(result.message, "success");
  }, [canManageCategories, editingCategory, hasCategoryNameConflict, renameCategory, renameValue, showToast]);

  const confirmDeleteCategory = (category: InventoryCategory) => {
    if (!canManageCategories) {
      setCategoryError("You don't have permission to manage categories.");
      return;
    }
    Alert.alert(
      "Delete category?",
      `Items in "${category.name}" will move to Other.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await deleteCategory(category.id);
            if (!result.ok) {
              setCategoryError(result.message);
              showToast(result.message, "error");
              return;
            }
            showToast(result.message, "success");
          },
        },
      ]
    );
  };

  return (
    <TouchableWithoutFeedback
      onPress={dismissKeyboardAndBlur}
      testID="settings-screen-touch-dismiss"
    >
      <ThemedView style={styles.container}>
        <UniversalHeader 
          title="Settings" 
          subtitle="Preferences" 
          showBackButton={true}
          showNotificationButton={false}
        />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>
              Warning buffer (days)
            </ThemedText>
            <ThemedText style={styles.sectionSubtitle}>
              Choose how many days before an item&apos;s date it should be
              treated as a warning in your inventory list.
            </ThemedText>

            <TextInput
              ref={warningBufferInputRef}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor:
                    colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                },
              ]}
              value={bufferInput}
              onChangeText={handleChangeText}
              keyboardType="number-pad"
              returnKeyType="done"
              testID="warning-buffer-input"
            />
            {error && (
              <Text style={styles.errorText}>
                Enter a whole number from 0 to 30.
              </Text>
            )}

            <View style={styles.saveRow}>
              <Pressable
                style={[
                  styles.saveButton,
                  {
                    backgroundColor:
                      colorScheme === "dark" ? Colors.light.tint : theme.tint,
                  },
                  (!parsedBuffer || isSaving) && styles.saveButtonDisabled,
                ]}
                disabled={!parsedBuffer || isSaving}
                onPress={isSaving ? undefined : handleSave}
                testID="save-warning-buffer-button"
              >
                 <Text style={styles.saveButtonText}>
                  {isSaving ? "Saving..." : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>
              Expiration Notifications
            </ThemedText>
            <ThemedText style={styles.sectionSubtitle}>
              Control device-local reminders about upcoming expiration dates.
            </ThemedText>

            <View style={styles.toggleRow}>
              <ThemedText style={styles.toggleLabel}>
                Enable notifications
              </ThemedText>
              <Switch
                value={notificationsEnabled}
                onValueChange={(value) => {
                  void setNotificationsEnabled(value);
                }}
              />
            </View>
            <ThemedText style={styles.helperText}>
              When enabled, KIT will schedule local reminders before items
              reach their expiration dates. You can adjust system notification
              settings from your device settings.
            </ThemedText>

            <Pressable
              style={[
                styles.timeRow,
                {
                  borderColor:
                    colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                  backgroundColor:
                    colorScheme === "dark" ? "transparent" : "#F9FAFB",
                },
              ]}
              onPress={handleOpenTimePicker}
            >
              <View>
                <ThemedText style={styles.timeLabel}>
                  Notify me at
                </ThemedText>
              </View>
              <Text
                style={[
                  styles.timeValue,
                  { color: theme.text },
                ]}
              >
                {formatTimeDisplay(notificationTime)}
              </Text>
            </Pressable>
          </View>

          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Appearance</ThemedText>
            <View style={styles.toggleRow}>
              <ThemedText style={styles.toggleLabel}>Light/Dark mode</ThemedText>
              <Switch
                value={switchValue}
                onValueChange={(isOn) => {
                  setSwitchValue(isOn);
                  const delay = Platform.OS === "ios" ? 120 : 80;
                  setTimeout(() => {
                    if (isOn) {
                      const opposite =
                        systemScheme === "dark" ? "light" : "dark";
                      setThemePreference(opposite);
                    } else {
                      setThemePreference("system");
                    }
                  }, delay);
                }}
                trackColor={APPEARANCE_SWITCH_TRACK}
                thumbColor="#fff"
              />
            </View>
          </View>

          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Inventory Categories</ThemedText>
            <ThemedText style={styles.sectionSubtitle}>
              Create custom categories for this household. Names must be unique.
            </ThemedText>
            {!canManageCategories && (
              <Text style={styles.helperText}>
                Viewers cannot create, rename, or delete categories.
              </Text>
            )}

            <View style={styles.categoryInputRow}>
              <TextInput
                style={[
                  styles.input,
                  styles.categoryInput,
                  {
                    color: theme.text,
                    borderColor:
                      colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                  },
                ]}
                value={newCategoryName}
                onChangeText={(text) => {
                  setNewCategoryName(text);
                  if (categoryError) setCategoryError(null);
                }}
                placeholder="New category name"
                placeholderTextColor={colorScheme === "dark" ? "#9CA3AF" : "#6B7280"}
                editable={canManageCategories && !categoryBusy}
                maxLength={CATEGORY_NAME_MAX}
              />
              <Pressable
                style={[
                  styles.categoryActionButton,
                  {
                    backgroundColor:
                      colorScheme === "dark" ? Colors.light.tint : theme.tint,
                  },
                  (!canManageCategories || categoryBusy) && styles.saveButtonDisabled,
                ]}
                disabled={!canManageCategories || categoryBusy}
                onPress={handleCreateCategory}
              >
                <Text style={styles.saveButtonText}>
                  {categoryBusy ? "Adding..." : "Add"}
                </Text>
              </Pressable>
            </View>

            {categoryError && <Text style={styles.errorText}>{categoryError}</Text>}

            {categoriesLoading ? (
              <Text style={styles.helperText}>Loading categories...</Text>
            ) : (
              <>
                <ThemedText style={styles.categorySubheading}>Default Categories</ThemedText>
                <View style={styles.categoryList}>
                  {defaultCategories.map((category) => (
                    <View
                      key={category.id}
                      style={[
                        styles.categoryRow,
                        {
                          borderColor:
                            colorScheme === "dark" ? "rgba(148,163,184,0.5)" : "#E5E7EB",
                        },
                      ]}
                    >
                      <ThemedText style={styles.categoryName}>{category.name}</ThemedText>
                      <Text style={styles.categoryLockedText}>Locked</Text>
                    </View>
                  ))}
                </View>

                <ThemedText style={styles.categorySubheading}>Custom Categories</ThemedText>
                {customCategories.length === 0 ? (
                  <View style={styles.categoryEmptyState}>
                    <Text style={styles.helperText}>
                      No custom categories yet. Add your first category above.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.categoryList}>
                    {customCategories.map((category) => (
                      <View
                        key={category.id}
                        style={[
                          styles.categoryRow,
                          {
                            borderColor:
                              colorScheme === "dark" ? "rgba(148,163,184,0.5)" : "#E5E7EB",
                          },
                        ]}
                      >
                        <ThemedText style={styles.categoryName}>{category.name}</ThemedText>
                        <View style={styles.categoryActions}>
                          <Pressable
                            onPress={() => openRenameModal(category)}
                            disabled={!canManageCategories}
                            style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                          >
                            <Text style={styles.categoryEditText}>Rename</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => confirmDeleteCategory(category)}
                            disabled={!canManageCategories}
                            style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                          >
                            <Text style={styles.categoryDeleteText}>Delete</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        </ScrollView>
        </KeyboardAvoidingView>

        <Modal
          visible={editingCategory != null}
          transparent
          animationType="fade"
          onRequestClose={() => setEditingCategory(null)}
        >
          <TouchableWithoutFeedback onPress={() => setEditingCategory(null)}>
            <View style={styles.modalBackdropCenter}>
              <TouchableWithoutFeedback>
                <View
                  style={[
                    styles.renameCard,
                    {
                      backgroundColor: theme.background,
                      borderColor:
                        colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                    },
                  ]}
                >
                  <ThemedText style={styles.sectionTitle}>Rename Category</ThemedText>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        color: theme.text,
                        borderColor:
                          colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                      },
                    ]}
                    value={renameValue}
                    onChangeText={(text) => {
                      setRenameValue(text);
                      if (categoryError) setCategoryError(null);
                    }}
                    maxLength={CATEGORY_NAME_MAX}
                    editable={!renameBusy}
                    placeholder="Category name"
                    placeholderTextColor={colorScheme === "dark" ? "#9CA3AF" : "#6B7280"}
                  />
                  {categoryError && <Text style={styles.errorText}>{categoryError}</Text>}
                  <View style={styles.renameActions}>
                    <Pressable
                      style={[styles.categorySecondaryButton, styles.categorySecondaryButtonBorder]}
                      onPress={() => setEditingCategory(null)}
                      disabled={renameBusy}
                    >
                      <Text style={styles.categorySecondaryText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.categoryActionButton,
                        { backgroundColor: colorScheme === "dark" ? Colors.light.tint : theme.tint },
                        renameBusy && styles.saveButtonDisabled,
                      ]}
                      onPress={handleRenameCategory}
                      disabled={renameBusy}
                    >
                      <Text style={styles.saveButtonText}>
                        {renameBusy ? "Saving..." : "Save"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {Platform.OS === "ios" && (
          <Modal
            visible={showTimePickerIOS}
            transparent
            animationType="slide"
            onRequestClose={() => setShowTimePickerIOS(false)}
          >
            <TouchableWithoutFeedback
              onPress={() => setShowTimePickerIOS(false)}
            >
              <View style={styles.modalBackdrop}>
                <TouchableWithoutFeedback>
                  <View
                    style={[
                      styles.modalSheet,
                      { backgroundColor: theme.background },
                    ]}
                  >
                    <DateTimePicker
                      mode="time"
                      value={draftTimeIOS}
                      display="spinner"
                      textColor={theme.text}
                      onChange={(_e, selected) => {
                        if (selected) {
                          setDraftTimeIOS(selected);
                        }
                      }}
                    />
                    <Pressable
                      style={styles.modalDone}
                      onPress={handleConfirmTimeIOS}
                    >
                      <Text
                        style={[styles.modalDoneText, { color: theme.text }]}
                      >
                        Done
                      </Text>
                    </Pressable>
                  </View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        )}
      </ThemedView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  contentInner: {
    paddingBottom: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 24,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    opacity: 0.7,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
  },
  errorText: {
    marginTop: 6,
    fontSize: 13,
    color: "#b91c1c",
  },
  saveRow: {
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  saveButton: {
    borderRadius: 12,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    width: "100%",
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "white",
    fontWeight: "700",
    fontSize: 16,
  },
  categoryInputRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  categoryInput: {
    flex: 1,
  },
  categoryActionButton: {
    minWidth: 86,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  categoryList: {
    marginTop: 12,
    gap: 8,
  },
  categorySubheading: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: "600",
    opacity: 0.8,
  },
  categoryRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryName: {
    fontSize: 15,
    fontWeight: "500",
  },
  categoryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  categoryEditText: {
    color: "#2563EB",
    fontWeight: "600",
  },
  categoryDeleteText: {
    color: "#DC2626",
    fontWeight: "600",
  },
  categoryLockedText: {
    color: "#6B7280",
    fontWeight: "600",
    fontSize: 12,
  },
  categoryEmptyState: {
    marginTop: 8,
  },
  toggleRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  helperText: {
    marginTop: 8,
    fontSize: 13,
    color: "#6B7280",
  },
  timeRow: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  timeValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  renameCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  renameActions: {
    marginTop: 4,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  categorySecondaryButton: {
    minWidth: 86,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  categorySecondaryButtonBorder: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  categorySecondaryText: {
    color: "#111827",
    fontWeight: "600",
  },
  modalSheet: {
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalDone: {
    alignSelf: "flex-end",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalDoneText: {
    fontWeight: "700",
    color: "#111827",
    fontSize: 16,
  },
  themeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  themeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.6)",
  },
  themeChipActive: {
    backgroundColor: "rgba(59,130,246,0.15)",
    borderColor: "#3B82F6",
  },
  themeChipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  themeChipTextActive: {
    fontWeight: "600",
  },
});
