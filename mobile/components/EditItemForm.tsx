// mobile/components/EditItemForm.tsx
import React, { useMemo, useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { CATEGORIES, getCategoryIcon } from "@/utils/categoryMapping";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import { Item, ItemPayload, UNIT_OPTIONS, type Unit } from "@/types/item";
import DateLabelTooltip from "./DateLabelTooltip";

type EditItemFormProps = {
  item: Item;
  onSubmit: (updated: ItemPayload) => void;
  onCancel: () => void; 
};

function toISODate(d: Date) {
  return d.toISOString().split("T")[0]; // YYYY-MM-DD
}

export default function EditItemForm({ item, onSubmit, onCancel }: EditItemFormProps) {
  const [display_name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState<number>(item.quantity);
  const [category, setCategory] = useState(item.category || "Other");

  const [unit, setUnit] = useState<Unit>((item.unit as Unit) || "ea");
  const [unitOpen, setUnitOpen] = useState(false);
  const [draftUnit, setDraftUnit] = useState<Unit>((item.unit as Unit) || "ea");

  const [purchaseDate, setPurchaseDate] = useState<Date | null>(
    item.purchase_date ? new Date(item.purchase_date) : null
  );

  const [expirationDate, setExpirationDate] = useState<Date | null>(
    item.expiration_date ? new Date(item.expiration_date) : null
  );

  // iOS picker visibility
  const [showPurchasePicker, setShowPurchasePicker] = useState(false);
  const [showExpirationPicker, setShowExpirationPicker] = useState(false);

  const hasChanged = useMemo(() => {
    const purchaseIso = purchaseDate ? toISODate(purchaseDate) : null;
    const expIso = expirationDate ? toISODate(expirationDate) : null;

    return (
      display_name.trim() !== item.name ||
      quantity !== item.quantity ||
      category !== item.category ||
      unit !== ((item.unit as Unit) || "ea") ||
      purchaseIso !== (item.purchase_date ?? null) ||
      expIso !== (item.expiration_date ?? null)
    );
  }, [display_name, quantity, category, unit, purchaseDate, expirationDate, item]);

  const canSave = useMemo(() => {
    const nameOk = display_name.trim().length > 0;
    const qtyOk = Number.isInteger(quantity) && quantity > 0;

    const dateOk =
      purchaseDate == null ||
      expirationDate == null ||
      expirationDate >= purchaseDate;

    return nameOk && qtyOk && dateOk && hasChanged;
  }, [display_name, quantity, purchaseDate, expirationDate, hasChanged]);

  const openPurchasePicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: purchaseDate ?? new Date(),
        mode: "date",
        onChange: (_e, selected) => {
          if (!selected) return;
          setPurchaseDate(selected);
          if (expirationDate && selected > expirationDate) {
            setExpirationDate(selected);
          }
        },
      });
    } else {
      setShowPurchasePicker(true);
    }
  };

  const openExpirationPicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: expirationDate ?? purchaseDate ?? new Date(),
        mode: "date",
        minimumDate: purchaseDate ?? undefined,
        onChange: (_e, selected) => {
          if (!selected) return;
          setExpirationDate(selected);
        },
      });
    } else {
      setShowExpirationPicker(true);
    }
  };

  const clearExpiration = () => setExpirationDate(null);
  const clearPurchase = () => setPurchaseDate(null);

  const submitHandler = () => {
    if (!canSave) return;

    const payload: ItemPayload = {
      id: item.id,
      household_id: item.household_id,
      display_name: display_name.trim(),
      category: category,
      quantity,
      unit,
      purchase_date: purchaseDate ? toISODate(purchaseDate) : null,
      expiration_date: expirationDate ? toISODate(expirationDate) : null,
    };

    onSubmit(payload);
  };

  return (
    <KeyboardAvoidingView 
      style={styles.screen} 
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Edit Item</Text>

        <Text style={styles.label}>Name *</Text>
        <TextInput
          value={display_name}
          onChangeText={setName}
          style={styles.input}
          placeholderTextColor="#9CA3AF"
          returnKeyType="done"
        />

        <Text style={styles.label}>Quantity *</Text>
<Text style={styles.label}>Quantity *</Text>
        <View style={styles.quantityRow}>
          <TextInput
            value={String(quantity)}
            keyboardType="numeric"
            onChangeText={(t) => setQuantity(parseInt(t || "0", 10) || 0)}
            style={[styles.input, styles.quantityInput]}
            placeholderTextColor="#9CA3AF"
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
          />

          {Platform.OS === "ios" ? (
            <>
              <Pressable
                onPress={() => {
                  setDraftUnit(unit);
                  setUnitOpen(true);
                }}
                style={styles.unitDropdown}
              >
                <Text style={styles.unitDropdownText}>{unit}</Text>
                <Ionicons name="chevron-down" size={16} color="#6B7280" />
              </Pressable>

              <Modal visible={unitOpen} transparent animationType="fade">
                <Pressable style={styles.backdrop} onPress={() => setUnitOpen(false)} />
                <View style={styles.unitSheet}>
                  <View style={styles.unitSheetHeader}>
                    <Pressable onPress={() => setUnitOpen(false)} style={styles.sheetBtn}>
                      <Text style={styles.sheetBtnText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setUnit(draftUnit);
                        setUnitOpen(false);
                      }}
                      style={styles.sheetBtn}
                    >
                      <Text style={[styles.sheetBtnText, { fontWeight: "700" }]}>Done</Text>
                    </Pressable>
                  </View>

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
              </Modal>
            </>
          ) : (
            <Pressable
              style={styles.unitDropdown}
              onPress={() => setUnitOpen(!unitOpen)}
            >
              <Text style={styles.unitDropdownText}>{unit}</Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </Pressable>
          )}
        </View>

        {/* Android unit dropdown list */}
        {Platform.OS !== "ios" && unitOpen && (
          <View style={styles.unitDropdownList}>
            {UNIT_OPTIONS.map((u) => (
              <Pressable
                key={u}
                onPress={() => {
                  setUnit(u);
                  setUnitOpen(false);
                }}
                style={[
                  styles.unitDropdownItem,
                  u === unit && styles.unitDropdownItemActive,
                ]}
              >
                <Text
                  style={[
                    styles.unitDropdownItemText,
                    u === unit && styles.unitDropdownItemTextActive,
                  ]}
                >
                  {u}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.label}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
            {CATEGORIES.map((cat) => {
              const isActive = category === cat;
              const icon = getCategoryIcon(cat);
              
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.filterPill, isActive && styles.filterPillActive]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name={icon as any} size={14} color={isActive ? "white" : "#4B5563"} />
                    <Text style={[styles.pillText, isActive && styles.activeText]}>
                      {cat}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

        <Text style={styles.label}>Purchase Date (optional)</Text>
        <View style={styles.dateRow}>
          <Pressable onPress={openPurchasePicker} style={[styles.dateButton, { flex: 1 }]}>
            <Text style={styles.dateText}>
              {purchaseDate ? purchaseDate.toLocaleDateString() : "Not set"}
            </Text>
          </Pressable>
          {purchaseDate !== null && (
            <Pressable onPress={clearPurchase} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.labelRow}>
          <Text style={styles.label}>Expiration Date (optional)</Text>
          <DateLabelTooltip itemName={display_name} />
        </View>
        <View style={styles.dateRow}>
          <Pressable onPress={openExpirationPicker} style={[styles.dateButton, { flex: 1 }]}>
            <Text style={styles.dateText}>
              {expirationDate ? expirationDate.toLocaleDateString() : "Not set"}
            </Text>
          </Pressable>
          {expirationDate !== null && (
            <Pressable onPress={clearExpiration} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          )}
        </View>

        {/* iOS Modals for Pickers */}
        <Modal visible={showPurchasePicker && Platform.OS === "ios"} transparent animationType="slide">
          <Pressable style={styles.modalBackdrop} onPress={() => setShowPurchasePicker(false)} />
          <View style={styles.modalSheet}>
            <DateTimePicker
              value={purchaseDate ?? new Date()}
              mode="date"
              display="spinner"
              textColor="#111827"
              onChange={(_e, selected) => {
                if (selected) {
                  setPurchaseDate(selected);
                  if (expirationDate && selected > expirationDate) setExpirationDate(selected);
                }
              }}
            />
            <Pressable style={styles.modalDone} onPress={() => setShowPurchasePicker(false)}>
              <Text style={styles.modalDoneText}>Done</Text>
            </Pressable>
          </View>
        </Modal>

        <Modal visible={showExpirationPicker && Platform.OS === "ios"} transparent animationType="slide">
          <Pressable style={styles.modalBackdrop} onPress={() => setShowExpirationPicker(false)} />
          <View style={styles.modalSheet}>
            <DateTimePicker
              value={expirationDate ?? purchaseDate ?? new Date()}
              mode="date"
              minimumDate={purchaseDate ?? undefined}
              display="spinner"
              textColor="#111827"
              onChange={(_e, selected) => {
                if (selected) setExpirationDate(selected);
              }}
            />
            <Pressable style={styles.modalDone} onPress={() => setShowExpirationPicker(false)}>
              <Text style={styles.modalDoneText}>Done</Text>
            </Pressable>
          </View>
        </Modal>

        <View style={styles.actionsRow}>
          <Pressable onPress={onCancel} style={[styles.btn, styles.btnGhost]}>
            <Text style={[styles.btnText, styles.btnGhostText]}>Cancel</Text>
          </Pressable>

          <Pressable
            onPress={submitHandler}
            disabled={!canSave}
            style={[styles.btn, !canSave && styles.btnDisabled]}
          >
            <Text style={styles.btnText}>Save Changes</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "white",
  },
  card: { 
    padding: 16, 
    gap: 10,
    backgroundColor: "white",
  },
  title: { fontSize: 18, fontWeight: "700", marginBottom: 6, color: "#111827" },
  label: { fontSize: 12, fontWeight: "600", color: "#374151" },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "white",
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
  unitDropdown: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
  },
  unitDropdownText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  unitDropdownList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 4,
  },
  unitDropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.1)",
    borderWidth: 1,
    borderColor: "transparent",
  },
  unitDropdownItemActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  unitDropdownItemText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#4B5563",
  },
  unitDropdownItemTextActive: {
    color: "white",
    fontWeight: "600",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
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
  dateRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  dateButton: { 
    borderWidth: 1, 
    borderColor: "#E5E7EB", 
    borderRadius: 12, 
    padding: 12,
    backgroundColor: "white",
  },
  dateText: { fontSize: 16, color: "#111827" },
  clearBtn: { 
    minWidth: 70, 
    height: 44, 
    borderRadius: 12, 
    borderWidth: 1, 
    borderColor: "#E5E7EB", 
    alignItems: "center", 
    justifyContent: "center",
    backgroundColor: "white",
  },
  clearBtnText: { fontWeight: "700", color: "#111827" },
  actionsRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 12 },
  btn: { 
    backgroundColor: "#111827", 
    paddingVertical: 12, 
    paddingHorizontal: 14, 
    borderRadius: 12, 
    alignItems: "center", 
    minWidth: 120 
  },
  btnText: { color: "white", fontWeight: "700" },
  btnGhost: { 
    backgroundColor: "transparent", 
    borderWidth: 1, 
    borderColor: "#E5E7EB" 
  },
  btnGhostText: { color: "#111827" },
  btnDisabled: { opacity: 0.5 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  modalSheet: { 
    backgroundColor: "white", 
    paddingTop: 10, 
    paddingBottom: 14, 
    borderTopLeftRadius: 16, 
    borderTopRightRadius: 16 
  },
  modalDone: { alignSelf: "flex-end", paddingHorizontal: 14, paddingVertical: 10 },
  modalDoneText: { fontWeight: "700", color: "#111827", fontSize: 16 },
  categoryScroll: {
    paddingVertical: 4,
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
