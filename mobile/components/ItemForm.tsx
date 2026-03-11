// mobile/components/ItemForm.tsx
// Unified Add/Edit item form — single component for consistent UI and logic.
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
} from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import {
  UNIT_OPTIONS,
  type ActivePicker,
  type Item,
  type ItemPayload,
  type Unit,
} from "@/types/item";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { guessShelfLifeDays, addDays } from "@/utils/defaultExpiration";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import FileUploadButton from "./FileUploadButton";
import CameraButton, { type CameraButtonHandle } from "./ui/Camera/CameraButton";
import { receiptDataToScannedProducts } from "@/utils/receiptToScannedProducts";
import ScanHelpTooltip from "./ScanHelpTooltip";
import DateLabelTooltip from "./DateLabelTooltip";
import { setDateAdded } from "@/utils/dateAddedStorage";
import type { ScannedProduct } from "./ui/Camera/ScannedItemsList";
import { Ionicons } from "@expo/vector-icons";
import { getGuessedCategory } from "@/utils/categorization";
import { DEFAULT_CATEGORIES, UNCATEGORIZED_LABEL, getCategoryIcon } from "@/utils/categoryMapping";
import { useToast } from "@/context/toast-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { parseLocalDate, toISODateLocal } from "@/utils/dateUtils";

const inputBorderLight = "#E5E7EB";
const inputBorderDark = "#374151";
const labelColorLight = "#374151";
const labelColorDark = "#9BA1A6";
const placeholderLight = "#9CA3AF";
const placeholderDark = "#6B7280";

export type ItemFormAddProps = {
  mode: "add";
  householdId: string;
  onItemAdded?: (item: Item) => void;
  onItemsAdded?: (items: Item[]) => void;
  onCancel?: () => void;
  prefillData?: ScannedProduct | null;
  onPrefillConsumed?: () => void;
};

export type ItemFormEditProps = {
  mode: "edit";
  item: Item;
  onSubmit: (payload: ItemPayload) => void;
  onCancel: () => void;
};

export type ItemFormScanEditProps = {
  mode: "scan-edit";
  item: ScannedProduct;
  onSave: (updated: ScannedProduct) => void;
  onCancel: () => void;
};

export type ItemFormProps = ItemFormAddProps | ItemFormEditProps | ItemFormScanEditProps;

export default function ItemForm(props: ItemFormProps) {
  const isAdd = props.mode === "add";
  const isScanEdit = props.mode === "scan-edit";
  const { session, profile } = useAuth();
  const { categories } = useInventory();
  const { showToast } = useToast();
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  // Initial values (scan-edit uses ScannedProduct; edit uses Item)
  // Scan-edit: ignore API category; use our name-based mapping. Only use raw.category if it looks like our saved value (no comma).
  const initialName = isAdd ? "" : props.item.name;
  const rawCat = props.mode === "scan-edit" ? (props.item as ScannedProduct).raw?.category : undefined;
  const isOurSavedCategory =
    props.mode === "scan-edit" &&
    rawCat &&
    typeof rawCat === "string" &&
    !rawCat.includes(",") &&
    rawCat.length < 80;
  const scanEditCategory = isOurSavedCategory ? String(rawCat).trim() : null;
  const initialCategoryId = isAdd ? null : (props.mode === "edit" ? (props.item as Item).category_id ?? null : null);
  const initialQuantity = isAdd ? 1 : props.item.quantity;
  const initialUnit = (isAdd ? "ea" : (isScanEdit ? ((props.item.raw?.unit as Unit) ?? "ea") : ((props.item as Item).unit as Unit) || "ea")) as Unit;
  const initialPurchase = isAdd ? null : (props.item.purchase_date ? parseLocalDate(props.item.purchase_date) ?? null : null);
  const initialExpiration = isAdd ? null : (props.item.expiration_date ? parseLocalDate(props.item.expiration_date) ?? null : null);

  const findCategoryIdByName = useCallback((rawName: string): string | null => {
    const normalized = rawName.trim().toLowerCase();
    if (!normalized) return null;
    const match = categories.find((c) => c.name.trim().toLowerCase() === normalized);
    return match?.id ?? null;
  }, [categories]);

  const otherCategoryId = categories.find((c) => c.name === "Other")?.id ?? null;
  const effectiveInitialCategoryId =
    initialCategoryId ?? (isAdd ? otherCategoryId : null);

  const [name, setName] = useState(initialName);
  const [categoryId, setCategoryId] = useState<string | null>(effectiveInitialCategoryId);
  const [quantity, setQuantity] = useState<number>(initialQuantity);
  const [unit, setUnit] = useState<Unit>(initialUnit);
  const [unitOpen, setUnitOpen] = useState(false);
  const [draftUnit, setDraftUnit] = useState<Unit>(initialUnit);
  const [purchaseDate, setPurchaseDate] = useState<Date | null>(initialPurchase);
  const [draftPurchaseDate, setDraftPurchaseDate] = useState<Date>(initialPurchase ?? new Date());
  const [expirationDate, setExpirationDate] = useState<Date | null>(initialExpiration);
  const [draftExpirationDate, setDraftExpirationDate] = useState<Date>(initialExpiration ?? new Date());
  const [expirationTouched, setExpirationTouched] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const cameraButtonRef = useRef<CameraButtonHandle>(null);

  const applyUnitChange = (nextUnit: Unit) => {
    setDraftUnit(nextUnit);
    setUnit(nextUnit);
  };

  const prefillData = isAdd ? props.prefillData : undefined;
  useEffect(() => {
    if (!isAdd || !prefillData) return;
    setName(prefillData.name);
    const guessedName = getGuessedCategory(prefillData.name);
    setCategoryId(findCategoryIdByName(guessedName) ?? otherCategoryId);
    setQuantity(prefillData.quantity ?? 1);
    if (prefillData.purchase_date) {
      const d = parseLocalDate(prefillData.purchase_date);
      if (d) {
        setPurchaseDate(d);
        setDraftPurchaseDate(d);
      }
    }
    if (prefillData.expiration_date) {
      const d = parseLocalDate(prefillData.expiration_date);
      if (d) {
        setExpirationDate(d);
        setDraftExpirationDate(d);
        setExpirationTouched(true);
      }
    }
    props.onPrefillConsumed?.();
  }, [isAdd, prefillData, categories, findCategoryIdByName, otherCategoryId]);

  // Scan-edit: set initial categoryId from raw category or guessed name when categories load
  useEffect(() => {
    if (!isScanEdit || !categories.length || categoryId !== null) return;
    const scanItem = (props as ItemFormScanEditProps).item;
    const nameToResolve = scanEditCategory ?? getGuessedCategory(scanItem.name);
    const id = findCategoryIdByName(nameToResolve) ?? otherCategoryId;
    if (id) setCategoryId(id);
  }, [isScanEdit, categories, categoryId, scanEditCategory, props, findCategoryIdByName, otherCategoryId]);

  const selectedCategoryName =
    categories.find((c) => c.id === categoryId)?.name ?? UNCATEGORIZED_LABEL;

  const applySmartExpiration = (nextName: string, baseDate: Date) => {
    if ((!isAdd && !isScanEdit) || expirationTouched) return;
    const days = guessShelfLifeDays(nextName);
    if (days === null) return;
    const exp = addDays(baseDate, days);
    setExpirationDate(exp);
    setDraftExpirationDate(exp);
  };

  const handleNameChange = (t: string) => {
    setName(t);
    if ((isAdd || isScanEdit) && !categoryTouched) {
      const guessed = getGuessedCategory(t);
      setCategoryId(findCategoryIdByName(guessed) ?? otherCategoryId);
    }
    if (isAdd || isScanEdit) applySmartExpiration(t, purchaseDate ?? new Date());
  };

  const editItem = props.mode === "edit" ? (props.item as Item) : null;
  const scanEditItem = props.mode === "scan-edit" ? (props.item as ScannedProduct) : null;
  const hasChanged = useMemo(() => {
    if (isAdd) return true;
    const purchaseIso = purchaseDate ? toISODateLocal(purchaseDate) : null;
    const expIso = expirationDate ? toISODateLocal(expirationDate) : null;
    if (editItem) {
      return (
        name.trim() !== editItem.name ||
        quantity !== editItem.quantity ||
        categoryId !== (editItem.category_id ?? null) ||
        unit !== ((editItem.unit as Unit) || "ea") ||
        purchaseIso !== (editItem.purchase_date ?? null) ||
        expIso !== (editItem.expiration_date ?? null)
      );
    }
    if (scanEditItem) {
      const baseCategoryId =
        findCategoryIdByName(
          scanEditCategory ?? getGuessedCategory(scanEditItem.name)
        ) ?? otherCategoryId;
      const baseUnit = (scanEditItem.raw?.unit as Unit) ?? "ea";
      return (
        name.trim() !== scanEditItem.name ||
        quantity !== scanEditItem.quantity ||
        categoryId !== baseCategoryId ||
        unit !== baseUnit ||
        purchaseIso !== (scanEditItem.purchase_date ?? null) ||
        expIso !== (scanEditItem.expiration_date ?? null)
      );
    }
    return true;
  }, [
    isAdd,
    editItem,
    scanEditItem,
    name,
    quantity,
    categoryId,
    unit,
    purchaseDate,
    expirationDate,
    scanEditCategory,
    findCategoryIdByName,
  ]);

  const canSave =
    name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (purchaseDate === null || expirationDate === null || expirationDate >= purchaseDate) &&
    (isAdd || isScanEdit ? true : hasChanged) &&
    (!isAdd || !isSubmitting);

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
          if (isAdd && !expirationTouched) applySmartExpiration(name, selected);
          else if (expirationDate && selected > expirationDate) setExpirationDate(selected);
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
            if (isAdd) setExpirationTouched(true);
            setExpirationDate(selected);
          }
        },
      });
      return;
    }
    if (isAdd) setExpirationTouched(true);
    setDraftExpirationDate(base);
    setActivePicker("expiration");
  };

  const commitPicker = () => {
    if (activePicker === "purchase") {
      const nextPurchase = draftPurchaseDate;
      setPurchaseDate(nextPurchase);
      if (isAdd && !expirationTouched) applySmartExpiration(name, nextPurchase);
      else if (expirationDate && expirationDate < nextPurchase) setExpirationDate(nextPurchase);
    }
    if (activePicker === "expiration") {
      if (isAdd) setExpirationTouched(true);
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
    if (!canSave) return;
    if (isAdd) {
      setIsSubmitting(true);
      const payload = {
        household_id: props.householdId,
        name: name.trim(),
        category_id: categoryId,
        quantity,
        unit,
        purchase_date: purchaseDate ? toISODateLocal(purchaseDate) : null,
        expiration_date: expirationDate ? toISODateLocal(expirationDate) : null,
      };
      const res = await fetch(`${API_BASE_URL}/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        showToast(
          typeof data?.message === "string" && data.message.trim().length > 0 ? data.message.trim() : "Failed to add item.",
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
        unit: data.item.unit,
        purchase_date: data.item.purchase_date,
        expiration_date: data.item.expiration_date ?? null,
        added_by_display_name: (profile?.display_name ?? "").trim() || null,
        added_by_avatar_url: (profile?.avatar_url ?? "").trim() || null,
      };
      props.onItemAdded?.(newItem);
      scheduleNotificationsForItem(newItem);
      await setDateAdded(newItem.id, new Date().toISOString());
      resetForm();
      setIsSubmitting(false);
      props.onCancel?.();
      showToast(typeof data.message === "string" && data.message.trim().length > 0 ? data.message.trim() : "Item added to inventory.", "success");
    } else if (isScanEdit) {
      const scanned = props.item as ScannedProduct;
      const updated: ScannedProduct = {
        ...scanned,
        name: name.trim(),
        quantity,
        purchase_date: purchaseDate ? toISODateLocal(purchaseDate) : null,
        expiration_date: expirationDate ? toISODateLocal(expirationDate) : null,
        raw: { ...scanned.raw, category: selectedCategoryName, unit },
      };
      (props as ItemFormScanEditProps).onSave(updated);
      (props as ItemFormScanEditProps).onCancel();
    } else {
      const payload: ItemPayload = {
        id: (props.item as Item).id,
        household_id: (props.item as Item).household_id,
        display_name: name.trim(),
        category_id: categoryId,
        quantity,
        unit,
        purchase_date: purchaseDate ? toISODateLocal(purchaseDate) : null,
        expiration_date: expirationDate ? toISODateLocal(expirationDate) : null,
      };
      props.onSubmit(payload);
      props.onCancel();
    }
  };

  const handleCancel = () => {
    if (isAdd) {
      resetForm();
      props.onCancel?.();
    } else if (isScanEdit) {
      (props as ItemFormScanEditProps).onCancel();
    } else {
      props.onCancel();
    }
  };

  const wrapperStyle = [styles.wrapper, { backgroundColor: "transparent" }];
  const cardScrollStyle = [styles.cardScroll, { backgroundColor: theme.background }];
  const cardContentStyle = [styles.cardContent];
  const titleStyle = [styles.title, { color: theme.text }];
  const labelStyle = [styles.label, { color: isDark ? labelColorDark : labelColorLight }];
  const inputStyle = [
    styles.input,
    { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background, color: theme.text },
  ];
  const dateButtonStyle = (pressed?: boolean) => [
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
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={wrapperStyle}>
      <ScrollView style={cardScrollStyle} contentContainerStyle={cardContentStyle} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={titleStyle}>
            {isAdd ? "Add Item" : isScanEdit && (props.item as ScannedProduct).scanId.startsWith("manual-") ? "Add item" : "Edit Item"}
          </Text>
          {isAdd && !isScanEdit ? (
            <View style={styles.headerActions}>
              <ScanHelpTooltip />
              <FileUploadButton
                onSuccess={(data) => {
                  const items = receiptDataToScannedProducts(data);
                  if (items.length > 0) {
                    const msg = items.length === 1 ? "Receipt scanned — 1 item found" : `Receipt scanned — ${items.length} items found`;
                    cameraButtonRef.current?.openScanReview(items, msg);
                  } else {
                    showToast("No items detected on receipt");
                  }
                }}
                onError={(err) => showToast(err)}
              />
              <CameraButton
                ref={cameraButtonRef}
                householdId={props.householdId}
                onSuccess={(data) => console.log("scan result:", data)}
                onError={(err) => console.log("scan error:", err)}
                onPrefillItem={(item) => {
                  setName(item.name);
                  const guessedName = getGuessedCategory(item.name);
                  setCategoryId(findCategoryIdByName(guessedName));
                  setQuantity(item.quantity ?? 1);
                  if (item.purchase_date) {
                    const d = parseLocalDate(item.purchase_date);
                    if (d) {
                      setPurchaseDate(d);
                      setDraftPurchaseDate(d);
                    }
                  }
                  if (item.expiration_date) {
                    const d = parseLocalDate(item.expiration_date);
                    if (d) {
                      setExpirationDate(d);
                      setDraftExpirationDate(d);
                      setExpirationTouched(true);
                    }
                  }
                }}
                onItemsAdded={(items) => {
                  props.onCancel?.();
                  const batch = (props as ItemFormAddProps).onItemsAdded;
                  if (batch) {
                    batch(items);
                  } else {
                    requestAnimationFrame(() => {
                      items.forEach((item) => props.onItemAdded?.(item));
                    });
                  }
                }}
              />
            </View>
          ) : (
            <View style={styles.headerActions} />
          )}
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
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryScroll}
          contentContainerStyle={styles.categoryScrollContent}
        >
          {categories.map((cat) => {
            const isActive = categoryId === cat.id;
            const icon = getCategoryIcon(cat.name);
            return (
              <Pressable
                key={cat.id}
                onPress={() => {
                  setCategoryId(cat.id);
                  if (isAdd || isScanEdit) setCategoryTouched(true);
                }}
                style={filterPillStyle(isActive)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name={icon as any} size={14} color={pillIconColor(isActive)} />
                  <Text style={pillTextStyle(isActive)}>{cat.name}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        {!DEFAULT_CATEGORIES.includes(selectedCategoryName as (typeof DEFAULT_CATEGORIES)[number]) && (
          <View style={styles.customCategoryRow}>
            <Text style={[styles.customCategoryLabel, { color: isDark ? placeholderDark : placeholderLight }]}>
              Custom / from API
            </Text>
            <TextInput
              value={selectedCategoryName}
              onChangeText={(t) => {
                const id = findCategoryIdByName(t.trim()) ?? null;
                setCategoryId(id);
                if (isAdd || isScanEdit) setCategoryTouched(true);
              }}
              onFocus={() => setActivePicker(null)}
              placeholder="e.g. Dairy, Cheese"
              placeholderTextColor={isDark ? placeholderDark : placeholderLight}
              style={[inputStyle, styles.customCategoryInput]}
            />
          </View>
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
                selectedValue={unit}
                onValueChange={(val) => applyUnitChange(val as Unit)}
                style={{ height: 216, backgroundColor: theme.background }}
                itemStyle={{ color: theme.text }}
              >
                {UNIT_OPTIONS.map((u) => (
                  <Picker.Item key={u} label={u} value={u} color={theme.text} />
                ))}
              </Picker>
            </View>
          )}
        </View>

        <View style={styles.labelRow}>
          <Text style={labelStyle}>Purchase date (optional)</Text>
        </View>
        <View style={styles.dateRow}>
          <Pressable onPress={openPurchasePicker} style={({ pressed }) => dateButtonStyle(pressed)}>
            <Text style={dateButtonTextStyle}>{purchaseDate ? purchaseDate.toLocaleDateString() : "Not set"}</Text>
          </Pressable>
          {purchaseDate !== null && (
            <Pressable
              onPress={() => {
                setPurchaseDate(null);
                setDraftPurchaseDate(new Date());
                setActivePicker(null);
                if (isAdd && !expirationTouched) applySmartExpiration(name, new Date());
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
              onChange={(_, selected) => selected && setDraftPurchaseDate(selected)}
            />
            <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
              <Text style={[sheetBtnTextStyle, { fontWeight: "600" }]}>Done</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.labelRow}>
          <Text style={labelStyle}>Expiration date (optional)</Text>
          {!isAdd && <DateLabelTooltip itemName={name} />}
        </View>
        <View style={styles.dateRow}>
          <Pressable onPress={openExpirationPicker} style={({ pressed }) => dateButtonStyle(pressed)}>
            <Text style={dateButtonTextStyle}>{expirationDate ? expirationDate.toLocaleDateString() : "Not set"}</Text>
          </Pressable>
          {expirationDate !== null && (
            <Pressable
              onPress={() => {
                if (isAdd) setExpirationTouched(true);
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
              onChange={(_, selected) => selected && setDraftExpirationDate(selected)}
            />
            <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
              <Text style={[sheetBtnTextStyle, { fontWeight: "600" }]}>Done</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.actionsRow}>
          <Pressable onPress={handleCancel} style={({ pressed }) => [cancelBtnStyle, pressed && styles.btnPressed]}>
            <Text style={cancelBtnTextStyle}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={submitHandler}
            disabled={!canSave}
            style={({ pressed }) => [
              saveBtnStyle,
              (!canSave || (isAdd && isSubmitting)) && styles.btnDisabled,
              pressed && canSave && styles.btnPressed,
            ]}
          >
            <Text style={styles.btnText}>
              {isAdd && isSubmitting ? "Saving..." : "Save"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, padding: 0 },
  cardScroll: {
    borderRadius: 16,
  },
  cardContent: {
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  label: { fontSize: 12, fontWeight: "600" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  quantityRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  quantityInput: { flex: 1, height: 44 },
  unitPickerWrap: { width: 100, overflow: "hidden" },
  unitButton: {
    width: 100,
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  unitButtonText: { fontSize: 16, textAlign: "center" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  unitSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
  },
  sheetBtn: { padding: 6 },
  sheetBtnText: { fontSize: 16 },
  dateRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  dateButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dateButtonPressed: { opacity: 0.85 },
  dateButtonText: { fontSize: 16 },
  actionsRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 12 },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    minWidth: 90,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1 },
  btnGhostText: { color: "#111827", fontWeight: "700" },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.45 },
  btnText: { color: "white", fontWeight: "700" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerActions: { flexDirection: "row", gap: 8, alignItems: "center", minWidth: 1 },
  categoryScroll: { paddingVertical: 4, marginBottom: 6 },
  categoryScrollContent: { paddingRight: 16 },
  customCategoryRow: { marginTop: 8, marginBottom: 4 },
  customCategoryLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  customCategoryInput: { marginTop: 0 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 6,
    borderWidth: 1,
    borderColor: "transparent",
  },
  filterPillActive: { backgroundColor: "#111827", borderColor: "#111827" },
  pillText: { fontSize: 12, fontWeight: "500" },
  activeText: { color: "white", fontWeight: "600" },
});
