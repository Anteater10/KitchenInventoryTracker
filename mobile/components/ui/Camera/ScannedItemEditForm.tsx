//sim to item form but changes save and cancel state to go back to scanneditemlist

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
import { useState } from "react";
import { UNIT_OPTIONS, type ActivePicker, type Unit } from "../../../types/item";
import { getGuessedCategory } from "../../../utils/categorization";
import { CATEGORIES, getCategoryIcon } from "../../../utils/categoryMapping";
import { guessShelfLifeDays, addDays } from "../../../utils/defaultExpiration";
import { useColorScheme } from "../../../hooks/use-color-scheme";
import { Colors } from "../../../constants/theme";
import type { ScannedProduct } from "./ScannedItemsList";
import { Ionicons } from "@expo/vector-icons";

const inputBorderLight = "#E5E7EB";
const inputBorderDark = "#374151";
const labelColorLight = "#374151";
const labelColorDark = "#9BA1A6";
const placeholderLight = "#9CA3AF";
const placeholderDark = "#6B7280";

type Props = {
  item: ScannedProduct;
  // saves edits and changes item
  onSave: (updated: ScannedProduct) => void;
  //doesnt save edits
  onCancel: () => void;
};

export default function ScannedItemEditForm({ item, onSave, onCancel }: Props) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(getGuessedCategory(item.name));
  const [quantity, setQuantity] = useState(item.quantity ?? 1);
  const [unit, setUnit] = useState<Unit>((item.raw?.unit as Unit) ?? "ea");
  const [unitOpen, setUnitOpen] = useState(false);
  const [draftUnit, setDraftUnit] = useState<Unit>((item.raw?.unit as Unit) ?? "ea");

  const [purchaseDate, setPurchaseDate] = useState<Date | null>(
    item.purchase_date ? new Date(item.purchase_date) : null
  );
  const [draftPurchaseDate, setDraftPurchaseDate] = useState<Date>(
    item.purchase_date ? new Date(item.purchase_date) : new Date()
  );
  const [expirationDate, setExpirationDate] = useState<Date | null>(
    item.expiration_date ? new Date(item.expiration_date) : null
  );
  const [draftExpirationDate, setDraftExpirationDate] = useState<Date>(
    item.expiration_date ? new Date(item.expiration_date) : new Date()
  );
  const [expirationTouched, setExpirationTouched] = useState(!!item.expiration_date);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);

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
    setCategory(getGuessedCategory(t));
    applySmartExpiration(t, purchaseDate ?? new Date());
  };

  const openPurchasePicker = () => {
    setActivePicker(null);
    const base = purchaseDate ?? new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: base,
        mode: "date",
        onChange: (_e, selected) => {
          if (!selected) return;
          setPurchaseDate(selected);
          if (!expirationTouched) applySmartExpiration(name, selected);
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
        onChange: (_e, selected) => {
          if (selected) {
            setExpirationTouched(true);
            setExpirationDate(selected);
          }
        },
      });
      return;
    }
    setExpirationTouched(true);
    setDraftExpirationDate(base);
    setActivePicker("expiration");
  };

  const commitPicker = () => {
    if (activePicker === "purchase") {
      setPurchaseDate(draftPurchaseDate);
      if (!expirationTouched) applySmartExpiration(name, draftPurchaseDate);
      else if (expirationDate && expirationDate < draftPurchaseDate) setExpirationDate(draftPurchaseDate);
    }
    if (activePicker === "expiration") {
      setExpirationTouched(true);
      setExpirationDate(draftExpirationDate);
    }
    setActivePicker(null);
  };

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      ...item,
      name: name.trim(),
      quantity,
      purchase_date: purchaseDate ? purchaseDate.toISOString().slice(0, 10) : null,
      expiration_date: expirationDate ? expirationDate.toISOString().slice(0, 10) : null,
      raw: { ...item.raw, unit, category },
    });
  };

  // ── Styles (mirrors ItemForm) ──
  const inputStyle = [
    styles.input,
    { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background, color: theme.text },
  ];
  const labelStyle = [styles.label, { color: isDark ? labelColorDark : labelColorLight }];
  const dateButtonStyle = (pressed?: boolean) => [
  styles.dateButton,
  { flex: 1 },
  { borderColor: isDark ? inputBorderDark : inputBorderLight },
  { backgroundColor: theme.background },
  pressed && styles.dateButtonPressed,
];
  const clearBtnStyle = [
  styles.btn,
  styles.btnGhost,
  { minWidth: 70, height: 44 },
  { borderColor: isDark ? inputBorderDark : inputBorderLight },
  { backgroundColor: theme.background },
];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ padding: 0 }}>
      <View style={[styles.card, { backgroundColor: theme.background }]}>

        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Edit Scanned Item</Text>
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
          {CATEGORIES.map((cat) => {
            const isActive = category === cat;
            const icon = getCategoryIcon(cat);
            const pillStyle = [
              styles.filterPill,
              !isActive && isDark && { backgroundColor: "rgba(255,255,255,0.08)", borderColor: inputBorderDark },
              isActive && (isDark
                ? { backgroundColor: theme.tint, borderColor: theme.tint }
                : styles.filterPillActive),
            ];
            const pillTextColor = isActive
              ? (isDark ? "#151718" : "white")
              : (isDark ? labelColorDark : "#4B5563");
            return (
              <Pressable key={cat} onPress={() => setCategory(cat)} style={pillStyle}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name={icon as any} size={14} color={pillTextColor} />
                  <Text style={[styles.pillText, { color: pillTextColor }, isActive && { fontWeight: "600" }]}>
                    {cat}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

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
                onPress={() => { setDraftUnit(unit); setUnitOpen(true); setActivePicker(null); }}
                style={[styles.unitButton, { borderColor: isDark ? inputBorderDark : inputBorderLight, backgroundColor: theme.background }]}
              >
                <Text style={[styles.unitButtonText, { color: theme.text }]}>{unit}</Text>
              </Pressable>
              <Modal visible={unitOpen} transparent animationType="fade">
                <Pressable style={styles.backdrop} onPress={() => setUnitOpen(false)} />
                <View style={[styles.unitSheet, { backgroundColor: theme.background }]}>
                  <View style={[styles.unitSheetHeader, { borderBottomColor: isDark ? inputBorderDark : inputBorderLight }]}>
                    <Pressable onPress={() => setUnitOpen(false)} style={styles.sheetBtn}>
                      <Text style={[styles.sheetBtnText, { color: theme.text }]}>Cancel</Text>
                    </Pressable>
                    <Pressable onPress={() => { setUnit(draftUnit); setUnitOpen(false); }} style={styles.sheetBtn}>
                      <Text style={[styles.sheetBtnText, { color: theme.text, fontWeight: "700" }]}>Done</Text>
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
                onValueChange={(val) => setUnit(val as Unit)}
                style={{ height: 44, width: "100%" }}
              >
                {UNIT_OPTIONS.map((u) => (
                  <Picker.Item key={u} label={u} value={u} />
                ))}
              </Picker>
            </View>
          )}
        </View>

        <Text style={labelStyle}>Purchase date (optional)</Text>
        <View style={styles.dateRow}>
          <Pressable onPress={openPurchasePicker} style={({ pressed }) => dateButtonStyle(pressed)}>
            <Text style={[styles.dateButtonText, { color: theme.text }]}>
              {purchaseDate ? purchaseDate.toLocaleDateString() : "Not set"}
            </Text>
          </Pressable>
          {purchaseDate && (
            <Pressable onPress={() => { setPurchaseDate(null); setDraftPurchaseDate(new Date()); setActivePicker(null); }} style={clearBtnStyle}>
              <Text style={{ fontWeight: "700", color: theme.text }}>Clear</Text>
            </Pressable>
          )}
        </View>
        {Platform.OS === "ios" && activePicker === "purchase" && (
          <View>
            <DateTimePicker value={draftPurchaseDate} mode="date" display="spinner" textColor={theme.text}
              onChange={(_, s) => s && setDraftPurchaseDate(s)} />
            <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
              <Text style={{ fontWeight: "600", color: theme.text }}>Done</Text>
            </Pressable>
          </View>
        )}

        <Text style={labelStyle}>Expiration date (optional)</Text>
        <View style={styles.dateRow}>
          <Pressable onPress={openExpirationPicker} style={({ pressed }) => dateButtonStyle(pressed)}>
            <Text style={[styles.dateButtonText, { color: theme.text }]}>
              {expirationDate ? expirationDate.toLocaleDateString() : "Not set"}
            </Text>
          </Pressable>
          {expirationDate && (
            <Pressable onPress={() => { setExpirationTouched(true); setExpirationDate(null); setActivePicker(null); }} style={clearBtnStyle}>
              <Text style={[styles.btnText, { color: theme.text }]}>Clear</Text>
            </Pressable>
          )}
        </View>
        {Platform.OS === "ios" && activePicker === "expiration" && (
          <View>
            <DateTimePicker value={draftExpirationDate} mode="date" display="spinner" textColor={theme.text}
              minimumDate={purchaseDate ?? undefined} onChange={(_, s) => s && setDraftExpirationDate(s)} />
            <Pressable style={{ alignSelf: "flex-end", padding: 8 }} onPress={commitPicker}>
              <Text style={{ fontWeight: "600", color: theme.text }}>Done</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.actionsRow}>
          <Pressable onPress={onCancel} style={[styles.btn, styles.btnGhost, { borderColor: isDark ? inputBorderDark : inputBorderLight }]}>
            <Text style={{ fontWeight: "700", color: theme.text }}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            style={[styles.btn, { backgroundColor: Colors.light.tint }, !canSave && styles.btnDisabled]}
          >
            <Text style={styles.btnText}>Save</Text>
          </Pressable>
        </View>

      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 20, gap: 12 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  label: { fontSize: 12, fontWeight: "600" },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  quantityRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  quantityInput: { flex: 1, height: 44 },
  unitPickerWrap: { width: 100, overflow: "hidden" },
  unitButton: { width: 100, height: 44, borderWidth: 1, borderRadius: 12, justifyContent: "center", paddingHorizontal: 10 },
  unitButtonText: { fontSize: 16, textAlign: "center" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  unitSheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: "hidden" },
  unitSheetHeader: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1 },
  sheetBtn: { padding: 6 },
  sheetBtnText: { fontSize: 16 },
  dateRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  dateButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  dateButtonPressed: { opacity: 0.85 },
  dateButtonText: { fontSize: 16 },
  categoryScroll: { paddingVertical: 4, marginBottom: 6 },
  filterPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, marginRight: 6, borderWidth: 1, borderColor: "transparent", backgroundColor: "rgba(150,150,150,0.1)" },
  filterPillActive: { backgroundColor: "#111827", borderColor: "#111827" },
  pillText: { fontSize: 12, fontWeight: "500" },
  actionsRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 12 },
  btn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, minWidth: 90, alignItems: "center", justifyContent: "center" },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1 },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.45 },
  btnText: { color: "white", fontWeight: "700" },
});