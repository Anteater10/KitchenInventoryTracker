import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  Modal,
  KeyboardAvoidingView,
} from "react-native";
import Constants from "expo-constants";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import {
  UNIT_OPTIONS,
  type ActivePicker,
  type Item,
  type Unit,
} from "@/types/item";

export default function AddItemForm({
  householdId,
  onItemAdded,
}: {
  householdId: string;
  onItemAdded?: (item: Item) => void;
}) {
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState<number>(1);
  const [unit, setUnit] = useState<Unit>("ea");
  const [unitOpen, setUnitOpen] = useState(false);
  const [draftUnit, setDraftUnit] = useState<Unit>(unit);

  const [purchaseDate, setPurchaseDate] = useState<Date | null>(null);
  const [draftPurchaseDate, setDraftPurchaseDate] = useState<Date>(new Date());
  const [expirationDate, setExpirationDate] = useState<Date>(new Date());
  const [draftExpirationDate, setDraftExpirationDate] =
    useState<Date>(expirationDate);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);


  const canSave =
    name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (purchaseDate === null || expirationDate >= purchaseDate);


  const openPurchasePicker = () => {
    setActivePicker(null);

    const base = purchaseDate || new Date();

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: base,
        mode: "date",
        onChange: (_event, selected) => {
          if (selected) {
            setPurchaseDate(selected);
            if (selected > expirationDate) setExpirationDate(selected);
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

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: expirationDate,
        mode: "date",
        minimumDate: purchaseDate ?? undefined,
        onChange: (_event, selected) => {
          if (selected) setExpirationDate(selected);
        },
      });
      return;
    }

    setDraftExpirationDate(expirationDate);
    setActivePicker("expiration");
  };

  const commitPicker = () => {
    if (activePicker === "purchase") {
      const nextPurchase = draftPurchaseDate;
      setPurchaseDate(nextPurchase);
      if (expirationDate < nextPurchase) setExpirationDate(nextPurchase);
    }
    if (activePicker === "expiration") setExpirationDate(draftExpirationDate);
    setActivePicker(null);
  };

  const resetForm = () => {
    const now = new Date();
    setName("");
    setQuantity(1);
    setPurchaseDate(null);
    setExpirationDate(now);
    setDraftPurchaseDate(now);
    setDraftExpirationDate(now);
    setActivePicker(null);
    setUnitOpen(false);
  };

  const cancelHandler = () => {
    setOpen(false);
    resetForm();
  };

  const submitHandler = async () => {
    if (!canSave) return;

    const API_BASE =
      process.env.EXPO_PUBLIC_API_BASE ??
      (() => {
        const hostUri =
          Constants.expoConfig?.hostUri ?? Constants.manifest?.debuggerHost;
        const devHost = hostUri ? hostUri.split(":")[0] : null;
        if (Platform.OS === "android") {
          return devHost ? `http://${devHost}:8000` : "http://10.0.2.2:8000";
        }
        return devHost ? `http://${devHost}:8000` : "http://127.0.0.1:8000";
      })();

    const payload = {
      household_id: householdId,
      name: name.trim(),
      quantity,
      unit,
      purchase_date: purchaseDate ? purchaseDate.toISOString().slice(0, 10) : null,
      expiration_date: expirationDate ? expirationDate.toISOString().slice(0, 10) : null,
    }

    const res = await fetch(`${API_BASE}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    const data = await res.json();

    if (!res.ok || data.ok === false) {
      console.log("Create failed:", res.status, data);
      return;
    }

    const newItem: Item = {
      id: data.item.id,
      household_id: data.item.household_id,
      name: data.item.display_name, // map display_name -> name
      quantity: data.item.quantity,
      purchase_date: data.item.purchase_date,
      expiration_date: data.item.expiration_date,
    };

  onItemAdded?.(newItem);

    setOpen(false);
    resetForm();
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          pressed && styles.triggerPressed,
        ]}
      >
        <Text style={styles.triggerText}>Add Item</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={cancelHandler}
      >
        <Pressable style={styles.backdrop} onPress={cancelHandler} />

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.centerWrap}
        >
          <View style={styles.card}>
            <Text style={styles.title}>Add Item</Text>

            <Text style={styles.label}>Name *</Text>
            <TextInput
              value={name}
              onFocus={() => setActivePicker(null)}
              onChangeText={setName}
              placeholder="e.g. Rice"
              style={styles.input}
              returnKeyType="done"
            />

            <Text style={styles.label}>Quantity *</Text>
            <View style={styles.quantityRow}>
              <TextInput
                style={[styles.input, styles.quantityInput]}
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
                    style={styles.unitButton}
                  >
                    <Text style={styles.unitButtonText}>{unit}</Text>
                  </Pressable>

                  <Modal visible={unitOpen} transparent animationType="fade">
                    <Pressable
                      style={styles.backdrop}
                      onPress={() => setUnitOpen(false)}
                    />
                    <View style={styles.unitSheet}>
                      <View style={styles.unitSheetHeader}>
                        <Pressable
                          onPress={() => setUnitOpen(false)}
                          style={styles.sheetBtn}
                        >
                          <Text style={styles.sheetBtnText}>Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setUnit(draftUnit);
                            setUnitOpen(false);
                          }}
                          style={styles.sheetBtn}
                        >
                          <Text
                            style={[styles.sheetBtnText, { fontWeight: "700" }]}
                          >
                            Done
                          </Text>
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
                <View style={styles.unitPickerWrap}>
                  <Picker
                    selectedValue={unit}
                    onValueChange={(val) => setUnit(val as Unit)}
                    style={styles.unitPickerAndroid}
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <Picker.Item key={u} label={u} value={u} />
                    ))}
                  </Picker>
                </View>
              )}
            </View>

            <Text style={styles.label}>Purchase date (optional)</Text>

            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Pressable
                onPress={openPurchasePicker}
                style={({ pressed }) => [
                  styles.dateButton,
                  { flex: 1 },
                  pressed && styles.dateButtonPressed,
                ]}
                >
                <Text style={styles.dateButtonText}>
                  {purchaseDate ? purchaseDate.toLocaleDateString() : "Not set"}
                </Text>
              </Pressable>

              {purchaseDate !== null && (
                <Pressable
                onPress={() => {
                  setPurchaseDate(null);
                  setActivePicker(null);
                }}
                style={[styles.btn, styles.btnGhost, { minWidth: 70, height: 44 }]}
                >
                  <Text style={[styles.btnText, styles.btnGhostText]}>Clear</Text>
                </Pressable>
              )}
            </View>

            {Platform.OS === "ios" && activePicker === "purchase" && (
              <View>
                <DateTimePicker
                  value={draftPurchaseDate}
                  mode="date"
                  display="spinner"
                  textColor="#111827"
                  onChange={(_, selected) => {
                    if (selected) setDraftPurchaseDate(selected);
                  }}
                />
                <Pressable
                  style={{ alignSelf: "flex-end", padding: 8 }}
                  onPress={commitPicker}
                >
                  <Text style={{ fontWeight: "600", color: "#111827" }}>Done</Text>
                </Pressable>
              </View>
            )}

            <Text style={styles.label}>Expiration date *</Text>
            <Pressable
              onPress={openExpirationPicker}
              style={({ pressed }) => [
                styles.dateButton,
                pressed && styles.dateButtonPressed,
              ]}
            >
              <Text style={styles.dateButtonText}>
                {expirationDate.toLocaleDateString()}
              </Text>
            </Pressable>

            {Platform.OS === "ios" && activePicker === "expiration" && (
              <View>
                <DateTimePicker
                  value={draftExpirationDate}
                  mode="date"
                  display="spinner"
                  textColor="#111827"
                  minimumDate={purchaseDate ?? undefined}
                  onChange={(_, selected) => {
                    if (selected) setDraftExpirationDate(selected);
                  }}
                />
                <Pressable
                  style={{ alignSelf: "flex-end", padding: 8 }}
                  onPress={commitPicker}
                >
                  <Text style={{ fontWeight: "600", color: "#111827" }}>Done</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.row}>
              <Pressable
                onPress={cancelHandler}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGhost,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                onPress={submitHandler}
                disabled={!canSave}
                style={({ pressed }) => [
                  styles.btn,
                  !canSave && styles.btnDisabled,
                  pressed && canSave && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#111827",
  },
  triggerPressed: { opacity: 0.85 },
  triggerText: { color: "white", fontWeight: "600" },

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
});

