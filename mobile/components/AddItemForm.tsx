// mobile/components/AddItemForm.tsx
import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  Keyboard,
} from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UNIT_OPTIONS, type ActivePicker, type Item, type Unit } from "@/types/item";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { guessShelfLifeDays, addDays } from "@/utils/defaultExpiration";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import FileUploadButton from "./FileUploadButton";
import CameraButton from "./ui/Camera/CameraButton";
import ScanHelpTooltip from "./ScanHelpTooltip";
import { setDateAdded } from "@/utils/dateAddedStorage";
import type { ScannedProduct } from "./ui/Camera/ScannedItemsList";

import { Ionicons } from "@expo/vector-icons";
import { getGuessedCategory } from "@/utils/categorization";
import { UNCATEGORIZED_LABEL, getCategoryIcon } from "@/utils/categoryMapping";
import { useToast } from "@/context/toast-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

const inputBorderLight = "#E5E7EB";
const inputBorderDark = "#374151";
const labelColorLight = "#374151";
const labelColorDark = "#9BA1A6";
const placeholderLight = "#9CA3AF";
const placeholderDark = "#6B7280";

export default function AddItemForm({
  householdId,
  onItemAdded,
  onCancel,
  prefillData,
  onPrefillConsumed,

}: {
  householdId: string;
  onItemAdded?: (item: Item) => void;
  onCancel?: () => void;
  prefillData?: ScannedProduct | null;
  onPrefillConsumed?: () => void;
}) {
  const { session } = useAuth();
  const { categories } = useInventory();
  const insets = useSafeAreaInsets();
  const [scannedItems, setScannedItems] = useState<ScannedProduct[]>([]);
  const [showScannedList, setShowScannedList] = useState(false);
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);

  const [unit, setUnit] = useState<Unit>("ea");
  const [unitOpen, setUnitOpen] = useState(false);
  const [draftUnit, setDraftUnit] = useState<Unit>("ea");

  const [purchaseDate, setPurchaseDate] = useState<Date | null>(null);
  const [draftPurchaseDate, setDraftPurchaseDate] = useState<Date>(new Date());

  // expiration should default to unknown; we can auto-fill via name rules
  const [expirationDate, setExpirationDate] = useState<Date | null>(null);
  const [draftExpirationDate, setDraftExpirationDate] = useState<Date>(new Date());

  // prevents auto-default from overriding user's manual choice
  const [expirationTouched, setExpirationTouched] = useState(false);

  // prevents auto-categorization from overriding user's manual choice
  const [categoryTouched, setCategoryTouched] = useState(false);

  const [activePicker, setActivePicker] = useState<ActivePicker>(null);

  const [isSubmitting, setIsSubmitting] = useState(false)
  const { showToast } = useToast();

  const findCategoryIdByName = (rawName: string): string | null => {
    const normalized = rawName.trim().toLowerCase();
    if (!normalized) return null;
    const match = categories.find((c) => c.name.trim().toLowerCase() === normalized);
    return match?.id ?? null;
  };

  useEffect(() => {
    if (!prefillData) return;

    setName(prefillData.name);
    const guessedName = getGuessedCategory(prefillData.name);
    setCategoryId(findCategoryIdByName(guessedName));
    setQuantity(prefillData.quantity ?? 1);

    if (prefillData.purchase_date) {
      const d = new Date(prefillData.purchase_date);
      setPurchaseDate(d);
      setDraftPurchaseDate(d);
    }

    if (prefillData.expiration_date) {
      const d = new Date(prefillData.expiration_date);
      setExpirationDate(d);
      setDraftExpirationDate(d);
      setExpirationTouched(true);
    }

    onPrefillConsumed?.();
  }, [prefillData, categories]);

  const canSave =
    name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (purchaseDate === null || expirationDate === null || expirationDate >= purchaseDate);

  const applySmartExpiration = (nextName: string, baseDate: Date) => {
    if (expirationTouched) return;
    const days = guessShelfLifeDays(nextName);
    if (days === null) return;

    const exp = addDays(baseDate, days);
    setExpirationDate(exp);
    setDraftExpirationDate(exp);
  };

  const handleNameChange = (t: string) => {
    setName(t);
    // auto categorize (unless user has manually chosen a category)
    const guessed = getGuessedCategory(t);
    if (!categoryTouched) {
      setCategoryId(findCategoryIdByName(guessed));
    }
    // auto expire
    applySmartExpiration(t, purchaseDate ?? new Date());
  };

  const openPurchasePicker = () => {
    setActivePicker(null);

    const base = purchaseDate ?? new Date();

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: base,
        mode: "date",
        onChange: (_event, selected) => {
          if (!selected) return;

          setPurchaseDate(selected);

          // if user hasn't manually set expiration, recompute default based on name
          if (!expirationTouched) {
            applySmartExpiration(name, selected);
          } else if (expirationDate && selected > expirationDate) {
            // keep constraint: expiration >= purchase
            setExpirationDate(selected);
          }
        },
      });
      return;
    }

    setDraftPurchaseDate(base);
    setActivePicker("purchase");
  };

  const openExpirationPicker = () => {
    setActivePicker(null);

    const base = expirationDate ?? purchaseDate ?? new Date();

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: base,
        mode: "date",
        minimumDate: purchaseDate ?? undefined,
        onChange: (_event, selected) => {
          if (selected) {
            setExpirationTouched(true);
            setExpirationDate(selected);
          }
        },
      });
      return;
    }

    // iOS inline spinner
    setExpirationTouched(true);
    setDraftExpirationDate(base);
    setActivePicker("expiration");
  };

  const commitPicker = () => {
    if (activePicker === "purchase") {
      const nextPurchase = draftPurchaseDate;
      setPurchaseDate(nextPurchase);

      if (!expirationTouched) {
        applySmartExpiration(name, nextPurchase);
      } else if (expirationDate && expirationDate < nextPurchase) {
        setExpirationDate(nextPurchase);
      }
    }

    if (activePicker === "expiration") {
      setExpirationTouched(true);
      setExpirationDate(draftExpirationDate);
    }

    setActivePicker(null);
  };

  const resetForm = () => {
    const now = new Date();
    setName("");
    setQuantity(1);

    setUnit("ea");
    setDraftUnit("ea");
    setUnitOpen(false);

    setPurchaseDate(null);
    setDraftPurchaseDate(now);

    setExpirationDate(null);
    setDraftExpirationDate(now);
    setExpirationTouched(false);

    setCategoryId(null);
    setCategoryTouched(false);

    setActivePicker(null);
  };



  const submitHandler = async () => {
    if (!canSave || isSubmitting) return;

    setIsSubmitting(true);

    const payload = {
      household_id: householdId,
      name: name.trim(),
      category_id: categoryId,
      quantity,
      unit,
      purchase_date: purchaseDate ? purchaseDate.toISOString().slice(0, 10) : null,
      expiration_date: expirationDate ? expirationDate.toISOString().slice(0, 10) : null,
    };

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
      console.log("Create failed:", res.status, data);
      showToast(
        typeof data?.message === "string" && data.message.trim().length > 0
          ? data.message.trim()
          : "Failed to add item.",
        "error",
      );
      setIsSubmitting(false);
      return;
    }

    const newItem: Item = {
      id: data.item.id,
      household_id: data.item.household_id,
      name: data.item.display_name,
      category_id: data.item.category_id ?? null,
      category:
        typeof data.item.category === "string" && data.item.category.trim().length > 0
          ? data.item.category
          : UNCATEGORIZED_LABEL,
      quantity: data.item.quantity,
      purchase_date: data.item.purchase_date,
      expiration_date: data.item.expiration_date ?? null,
    };

    onItemAdded?.(newItem);
    // schedule notifications for this item (if expiration exists)
    scheduleNotificationsForItem(newItem);

    await setDateAdded(newItem.id, new Date().toISOString());

    //setOpen(false);

    resetForm();
    setIsSubmitting(false);
    onCancel?.();
    if (typeof data.message === "string" && data.message.trim().length > 0) {
      showToast(data.message.trim(), "success");
    } else {
      showToast("Item added to inventory.", "success");
    }
  };

  const centerWrapStyle = [
    styles.centerWrap,
    {
      backgroundColor: theme.background,
      paddingTop: Math.max(18, insets.top),
      paddingBottom: Math.max(18, insets.bottom),
    },
  ];
  const cardStyle = [styles.card, { backgroundColor: theme.background }];
  const titleStyle = [styles.title, { color: theme.text }];
  const labelStyle = [styles.label, { color: isDark ? labelColorDark : labelColorLight }];
  const inputStyle = [
    styles.input,
    {
      borderColor: isDark ? inputBorderDark : inputBorderLight,
      backgroundColor: theme.background,
      color: theme.text,
    },
  ];
  const dateButtonStyle = (pressed: boolean) => [
    styles.dateButton,
    { flex: 1 },
    { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background },
    pressed && styles.dateButtonPressed,
  ];
  const dateButtonTextStyle = [styles.dateButtonText, { color: theme.text }];
  const clearBtnStyle = [
    styles.btn,
    styles.btnGhost,
    { minWidth: 70, height: 44 },
    { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background },
  ];
  const clearBtnTextStyle = [styles.btnText, styles.btnGhostText, { color: theme.text }];
  const unitButtonStyle = [
    styles.unitButton,
    { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background },
  ];
  const unitButtonTextStyle = [styles.unitButtonText, { color: theme.text }];
  const unitSheetStyle = [styles.unitSheet, { backgroundColor: theme.background }];
  const unitSheetHeaderStyle = [
    styles.unitSheetHeader,
    { borderBottomColor: isDark ? inputBorderDark : inputBorderLight },
  ];
  const sheetBtnTextStyle = [styles.sheetBtnText, { color: theme.text }];
  const pickerTextColor = theme.text;
  const filterPillStyle = (active: boolean) => [
    styles.filterPill,
    !active && isDark && { backgroundColor: "rgba(255,255,255,0.08)", borderColor: inputBorderDark },
    active && (isDark ? { backgroundColor: theme.tint, borderColor: theme.tint } : styles.filterPillActive),
  ];
  const pillTextStyle = (active: boolean) => [
    styles.pillText,
    active && styles.activeText,
    active && isDark && { color: "#151718" },
    !active && isDark && { color: labelColorDark },
  ];
  const pillIconColor = (active: boolean) =>
    active ? (isDark ? "#151718" : "white") : (isDark ? labelColorDark : "#4B5563");
  const cancelBtnStyle = [styles.btn, styles.btnGhost, { borderColor: isDark ? inputBorderDark : inputBorderLight }];
  const cancelBtnTextStyle = [styles.btnText, styles.btnGhostText, { color: theme.text }];
  const saveBtnStyle = [styles.btn, { backgroundColor: Colors.light.tint }];

  return (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={centerWrapStyle}
        >
          <View style={cardStyle}>
            <View style={styles.headerRow}>
              <Text style={titleStyle}>Add Item</Text>
              <View
                style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
              >
                <ScanHelpTooltip />
                <FileUploadButton
                  onSuccess={(data) => {
                    // includes OCR text + parsed from backend
                    console.log("scan result:", data);
                  }}
                  onError={(err) => console.log("scan error:", err)}
                />
              <CameraButton
              householdId={householdId}
              onSuccess={(data) => console.log("scan result:", data)}
              onError={(err) => console.log("scan error:", err)}
              onPrefillItem={(item) => {
                setName(item.name);
                const guessedName = getGuessedCategory(item.name);
                setCategoryId(findCategoryIdByName(guessedName));
                setQuantity(item.quantity ?? 1);
                if (item.purchase_date) {
                  const d = new Date(item.purchase_date);
                  setPurchaseDate(d);
                  setDraftPurchaseDate(d);
                }
                if (item.expiration_date) {
                  const d = new Date(item.expiration_date);
                  setExpirationDate(d);
                  setDraftExpirationDate(d);
                  setExpirationTouched(true);
                }
              }}
              onItemsAdded={(items) => {
                items.forEach((item) => onItemAdded?.(item));
              }}
            />
              </View>
            </View>

            <Text style={labelStyle}>Name *</Text>
            <TextInput
              value={name}
              onFocus={() => setActivePicker(null)}
              onChangeText={handleNameChange}
              placeholder="e.g. Rice"
              placeholderTextColor={isDark ? placeholderDark : placeholderLight}
              style={inputStyle}
              returnKeyType="done"
            />

            <Text style={labelStyle}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
                {[{ id: null, name: UNCATEGORIZED_LABEL }, ...categories].map((cat) => {
                  const isActive = categoryId === cat.id;
                  const icon = getCategoryIcon(cat.name);

                  return (
                    <Pressable
                      key={cat.id ?? "uncategorized"}
                      onPress={() => {
                        setCategoryId(cat.id);
                        setCategoryTouched(true);
                      }}
                      style={filterPillStyle(isActive)}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Ionicons name={icon as any} size={14} color={pillIconColor(isActive)} />
                        <Text style={pillTextStyle(isActive)}>
                          {cat.name}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {categories.length === 0 && (
                <Text style={[styles.categoryHint, { color: isDark ? labelColorDark : labelColorLight }]}>
                  No custom categories yet. Create one in Settings.
                </Text>
              )}

            <Text style={labelStyle}>Quantity *</Text>
            <View style={styles.quantityRow}>
              <TextInput
                style={[inputStyle, styles.quantityInput]}
                onFocus={() => setActivePicker(null)}
                onChangeText={(t) => setQuantity(parseInt(t || "0", 10) || 0)}
                value={String(quantity)}
                keyboardType="numeric"
              />

              {Platform.OS === "ios" ? (
                <>
                  <Pressable
                    onPress={() => {
                      setDraftUnit(unit);
                      setUnitOpen(true);
                      setActivePicker(null);
                    }}
                    style={unitButtonStyle}
                  >
                    <Text style={unitButtonTextStyle}>{unit}</Text>
                  </Pressable>

                  <Modal visible={unitOpen} transparent animationType="fade">
                    <Pressable style={styles.backdrop} onPress={() => setUnitOpen(false)} />
                    <View style={unitSheetStyle}>
                      <View style={unitSheetHeaderStyle}>
                        <Pressable onPress={() => setUnitOpen(false)} style={styles.sheetBtn}>
                          <Text style={sheetBtnTextStyle}>Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setUnit(draftUnit);
                            setUnitOpen(false);
                          }}
                          style={styles.sheetBtn}
                        >
                          <Text style={[sheetBtnTextStyle, { fontWeight: "700" }]}>Done</Text>
                        </Pressable>
                      </View>

                      <Picker
                        selectedValue={draftUnit}
                        onValueChange={(val) => setDraftUnit(val as Unit)}
                        style={{ height: 216, backgroundColor: theme.background }}
                        itemStyle={{ color: theme.text }}
                      >
                        {UNIT_OPTIONS.map((u) => (
                          <Picker.Item key={u} label={u} value={u} color={theme.text} />
                        ))}
                      </Picker>
                    </View>
                  </Modal>
                </>
              ) : (
                <View style={styles.unitPickerWrap}>
                  <Picker
                    selectedValue={draftUnit}
                    onValueChange={(val) => setDraftUnit(val as Unit)}
                    style={{ height: 216, backgroundColor: "white" }}
                    itemStyle={{ color: "#111827" }}
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <Picker.Item key={u} label={u} value={u} color="#111827" />
                    ))}
                  </Picker>
                </View>
              )}
            </View>

            <Text style={labelStyle}>Purchase date (optional)</Text>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Pressable
                onPress={openPurchasePicker}
                style={({ pressed }) => dateButtonStyle(pressed)}
              >
                <Text style={dateButtonTextStyle}>
                  {purchaseDate ? purchaseDate.toLocaleDateString() : "Not set"}
                </Text>
              </Pressable>

              {purchaseDate !== null && (
                <Pressable
                  onPress={() => {
                    setPurchaseDate(null);
                    setDraftPurchaseDate(new Date());
                    setActivePicker(null);
                    if (!expirationTouched) applySmartExpiration(name, new Date());
                  }}
                  style={clearBtnStyle}
                >
                  <Text style={clearBtnTextStyle}>Clear</Text>
                </Pressable>
              )}
            </View>

            {Platform.OS === "ios" && activePicker === "purchase" && (
              <View>
                <DateTimePicker
                  value={draftPurchaseDate}
                  mode="date"
                  display="spinner"
                  textColor={pickerTextColor}
                  onChange={(_, selected) => {
                    if (selected) setDraftPurchaseDate(selected);
                  }}
                />
                <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
                  <Text style={[sheetBtnTextStyle, { fontWeight: "600" }]}>Done</Text>
                </Pressable>
              </View>
            )}

            <Text style={labelStyle}>Expiration date (optional)</Text>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Pressable
                onPress={openExpirationPicker}
                style={({ pressed }) => dateButtonStyle(pressed)}
              >
                <Text style={dateButtonTextStyle}>
                  {expirationDate ? expirationDate.toLocaleDateString() : "Not set"}
                </Text>
              </Pressable>

              {expirationDate !== null && (
                <Pressable
                  onPress={() => {
                    setExpirationTouched(true);
                    setExpirationDate(null);
                    setActivePicker(null);
                  }}
                  style={clearBtnStyle}
                >
                  <Text style={clearBtnTextStyle}>Clear</Text>
                </Pressable>
              )}
            </View>

            {Platform.OS === "ios" && activePicker === "expiration" && (
              <View>
                <DateTimePicker
                  value={draftExpirationDate}
                  mode="date"
                  display="spinner"
                  textColor={pickerTextColor}
                  minimumDate={purchaseDate ?? undefined}
                  onChange={(_, selected) => {
                    if (selected) setDraftExpirationDate(selected);
                  }}
                />
                <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
                  <Text style={[sheetBtnTextStyle, { fontWeight: "600" }]}>Done</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.row}>
              <Pressable
                onPress={() => {
                  resetForm();
                  onCancel?.();
                }}
                style={({ pressed }) => [
                  cancelBtnStyle,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={cancelBtnTextStyle}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={submitHandler}
                disabled={!canSave || isSubmitting}
                style={({ pressed }) => [
                  saveBtnStyle,
                  (!canSave || isSubmitting) && styles.btnDisabled,
                  pressed && canSave && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnText}>
                  {isSubmitting ? "Saving..." : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // trigger: {
  //   alignSelf: "flex-start",
  //   paddingHorizontal: 14,
  //   paddingVertical: 10,
  //   borderRadius: 10,
  //   backgroundColor: "#111827",
  // },
  // triggerPressed: { opacity: 0.85 },
  // triggerText: { color: "white", fontWeight: "600" },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  centerWrap: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
  },
  card: {
    borderRadius: 16,
    backgroundColor: "white",
    padding: 16,
    gap: 10,
  },

  title: { fontSize: 18, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "600", color: "#374151" },

  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },

  quantityRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  quantityInput: {
    flex: 1,
    height: 44,
  },

  unitPickerWrap: {
    width: 100,
    overflow: "hidden",
  },
  unitPickerAndroid: {
    height: 44,
    width: "100%",
  },

  unitButton: {
    width: 100,
    height: 44,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  unitButtonText: { fontSize: 16, color: "#111827", textAlign: "center" },

  unitSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: "hidden",
  },
  unitSheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  sheetBtn: { padding: 6 },
  sheetBtnText: { fontSize: 16, color: "#111827" },

  dateButton: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dateButtonPressed: { opacity: 0.85 },
  dateButtonText: { fontSize: 16, color: "#111827" },

  row: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 6,
  },

  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#111827",
    minWidth: 90,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhost: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.45 },

  btnText: { color: "white", fontWeight: "700" },
  btnGhostText: { color: "#111827" },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryScroll: {
    paddingVertical: 4,
    marginBottom: 6,
  },
  categoryHint: {
    fontSize: 12,
    marginBottom: 6,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.1)",
    marginRight: 6,
    borderWidth: 1,
    borderColor: "transparent",
  },
  filterPillActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  pillText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#4B5563",
  },
  activeText: {
    color: "white",
    fontWeight: "600",
  },
});
