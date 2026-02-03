// mobile/components/EditItemForm.tsx
import { useMemo, useState } from "react";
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
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Item, ItemPayload } from "@/types/item";

type EditItemFormProps = {
  item: Item;
  onSubmit: (updated: ItemPayload) => void;
  onClose: () => void; // ✅ IMPORTANT: Cancel must NOT submit anything
};

function toISODate(d: Date) {
  return d.toISOString().split("T")[0]; // YYYY-MM-DD
}

export default function EditItemForm({ item, onSubmit, onClose }: EditItemFormProps) {
  // ✅ allow clearing expiration
  const [display_name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState<number>(item.quantity);

  const [purchaseDate, setPurchaseDate] = useState<Date | null>(
    item.purchase_date ? new Date(item.purchase_date) : null
  );

  const [expirationDate, setExpirationDate] = useState<Date | null>(
    item.expiration_date ? new Date(item.expiration_date) : null
  );

  // iOS picker visibility
  const [showPurchasePicker, setShowPurchasePicker] = useState(false);
  const [showExpirationPicker, setShowExpirationPicker] = useState(false);

  // ✅ compute change detection safely with null dates
  const hasChanged = useMemo(() => {
    const purchaseIso = purchaseDate ? toISODate(purchaseDate) : null;
    const expIso = expirationDate ? toISODate(expirationDate) : null;

    return (
      display_name.trim() !== item.name ||
      quantity !== item.quantity ||
      purchaseIso !== (item.purchase_date ?? null) ||
      expIso !== (item.expiration_date ?? null)
    );
  }, [display_name, quantity, purchaseDate, expirationDate, item]);

  // ✅ allow expiration to be null; enforce ordering only when both exist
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

          // ✅ keep invariant: if exp exists and becomes earlier than purchase, bump exp to purchase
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

  const submitHandler = () => {
    if (!canSave) return;

    const payload: ItemPayload = {
      id: item.id,
      household_id: item.household_id,
      display_name: display_name.trim(),
      quantity,
      purchase_date: purchaseDate ? toISODate(purchaseDate) : item.purchase_date, // keep existing if null
      expiration_date: expirationDate ? toISODate(expirationDate) : null, // ✅ allow clearing
    };

    onSubmit(payload);
  };

  // ✅ SAFE cancel: do NOT submit anything; just close
  const cancelHandler = () => {
    onClose();
  };

  const clearExpiration = () => {
    setExpirationDate(null);
  };

  const clearPurchase = () => {
    setPurchaseDate(null);
    // note: we do NOT auto-clear expiration here; leaving it as-is is safest
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.card}>
        <Text style={styles.title}>Edit Item</Text>

        <Text style={styles.label}>Name *</Text>
        <TextInput
          value={display_name}
          placeholder={item.name}
          onChangeText={setName}
          style={styles.input}
          returnKeyType="done"
        />

        <Text style={styles.label}>Quantity *</Text>
        <TextInput
          value={String(quantity)}
          placeholder={String(item.quantity)}
          keyboardType="numeric"
          onChangeText={(t) => setQuantity(parseInt(t || "0", 10) || 0)}
          style={styles.input}
          returnKeyType="done"
        />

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

        <Text style={styles.label}>Expiration Date (optional)</Text>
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

        {/* iOS pickers */}
        {showPurchasePicker && Platform.OS === "ios" && (
          <Modal transparent animationType="slide" onRequestClose={() => setShowPurchasePicker(false)}>
            <Pressable style={styles.modalBackdrop} onPress={() => setShowPurchasePicker(false)} />
            <View style={styles.modalSheet}>
              <DateTimePicker
                value={purchaseDate ?? new Date()}
                mode="date"
                display="spinner"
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
        )}

        {showExpirationPicker && Platform.OS === "ios" && (
          <Modal transparent animationType="slide" onRequestClose={() => setShowExpirationPicker(false)}>
            <Pressable style={styles.modalBackdrop} onPress={() => setShowExpirationPicker(false)} />
            <View style={styles.modalSheet}>
              <DateTimePicker
                value={expirationDate ?? purchaseDate ?? new Date()}
                mode="date"
                minimumDate={purchaseDate ?? undefined}
                display="spinner"
                onChange={(_e, selected) => {
                  if (selected) setExpirationDate(selected);
                }}
              />
              <Pressable style={styles.modalDone} onPress={() => setShowExpirationPicker(false)}>
                <Text style={styles.modalDoneText}>Done</Text>
              </Pressable>
            </View>
          </Modal>
        )}

        <View style={styles.actionsRow}>
          <Pressable onPress={cancelHandler} style={[styles.btn, styles.btnGhost]}>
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
  card: {
    padding: 16,
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    fontSize: 16,
  },
  dateRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  dateButton: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
  },
  dateText: {
    fontSize: 16,
    color: "#111827",
  },
  clearBtn: {
    minWidth: 70,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  clearBtnText: {
    fontWeight: "700",
    color: "#111827",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 12,
  },
  btn: {
    backgroundColor: "#111827",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    minWidth: 120,
  },
  btnText: {
    color: "white",
    fontWeight: "700",
  },
  btnGhost: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  btnGhostText: {
    color: "#111827",
  },
  btnDisabled: {
    opacity: 0.5,
  },

  // iOS modal picker sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  modalSheet: {
    backgroundColor: "white",
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: "hidden",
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
});
