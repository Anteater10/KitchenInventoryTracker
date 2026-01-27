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
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import {
  UNIT_OPTIONS,
  type ActivePicker,
  type Item,
  type ItemPayload,
  type Unit,
} from "@/types/item";

type EditItemFormProps = {
  item: Item;
  onSubmit: (updated: ItemPayload) => void;
};

export default function EditItemForm({item, onSubmit}: EditItemFormProps) {
  const [display_name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [purchaseDate, setPurchaseDate] = useState<Date>(
    item.purchase_date ? new Date(item.purchase_date) : new Date()
  );
  const [expirationDate, setExpirationDate] = useState<Date>(
    item.expiration_date ? new Date(item.expiration_date) : new Date()
  );

   /* for iOS date pickers*/
  const [showPurchasePicker, setShowPurchasePicker] = useState(false);
  const [showExpirationPicker, setShowExpirationPicker] = useState(false);

  const hasChanged =
    display_name !== item.name ||
    quantity !== item.quantity ||
    (purchaseDate.toISOString().split("T")[0] || null) !== item.purchase_date ||
    expirationDate.toISOString().split("T")[0] !== item.expiration_date;

  const canSave =
    display_name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (purchaseDate != null && expirationDate >= purchaseDate) &&
    hasChanged;


  const openPurchasePicker = () => {
  if (Platform.OS === "android") {
    DateTimePickerAndroid.open({
      value: purchaseDate || new Date(),
      mode: "date",
      onChange: (_e, selected) => {
        if (selected) {
          setPurchaseDate(selected);
          if (selected > expirationDate) setExpirationDate(selected);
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
      value: expirationDate,
      mode: "date",
      minimumDate: purchaseDate ?? undefined,
      onChange: (_e, selected) => {
        if (selected) setExpirationDate(selected);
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
    display_name, // maps your internal state to API
    quantity,
    purchase_date: purchaseDate.toISOString().split("T")[0], // YYYY-MM-DD
    expiration_date: expirationDate.toISOString().split("T")[0],
  };

    onSubmit(payload);
  };

  const cancelHandler = () => {
    //submits original item 
    const payload: ItemPayload = {
    id: item.id,
    household_id: item.household_id,
    display_name: item.name,  
    quantity: item.quantity,
    purchase_date: item.purchase_date,
    expiration_date: item.expiration_date,
  };

  onSubmit(payload);
  }

  return (
    <KeyboardAvoidingView style = {{flex: 1}} behavior = "padding">
    <View style={styles.card}>
      <Text style={styles.title}>Edit Item</Text>

      <Text style={styles.label}>Name *</Text>
      <TextInput
        value={display_name}
        placeholder={item.name}
        onChangeText={setName}
        style={styles.input}
      />

      <Text style={styles.label}>Quantity *</Text>
      <TextInput
        value={String(quantity)}
        placeholder={String(item.quantity)}
        keyboardType="numeric"
        onChangeText={(t) => setQuantity(parseInt(t || "0", 10) || 0)}
        style={styles.input}
      />

      <Text style={styles.label}>Purchase Date</Text>
      <Pressable onPress={openPurchasePicker} style={styles.dateButton}>
        <Text>
          {purchaseDate
            ? purchaseDate.toLocaleDateString()
            : "Not set"}
        </Text>
      </Pressable>

      <Text style={styles.label}>Expiration Date *</Text>
      <Pressable onPress={openExpirationPicker} style={styles.dateButton}>
        <Text>{expirationDate.toLocaleDateString()}</Text>
      </Pressable>


      {showPurchasePicker && (
        <Modal transparent animationType="slide">
          <View style={styles.modalContainer}>
            <DateTimePicker
              value={purchaseDate}
              mode="date"
              display="spinner"
              onChange={(_e, selected) => {
                setShowPurchasePicker(false);
                if (selected) {
                  setPurchaseDate(selected);
                  if (selected > expirationDate) setExpirationDate(selected);
                }
              }}
            />
          </View>
        </Modal>
      )}

      {showExpirationPicker && (
        <Modal transparent animationType="slide">
          <View style={styles.modalContainer}>
            <DateTimePicker
              value={expirationDate}
              mode="date"
              minimumDate={purchaseDate}
              display="spinner"
              onChange={(_e, selected) => {
                setShowExpirationPicker(false);
                if (selected) setExpirationDate(selected);
              }}
            />
          </View>
        </Modal>
      )}
    

      <Pressable
        onPress={submitHandler}
        disabled={!canSave}
        style={[styles.btn, !canSave && styles.disabled]}
      >
        <Text style={styles.btnText}>Save Changes</Text>
      </Pressable>

       <Pressable
        onPress={cancelHandler}
        style={[styles.btn]}
      >
        <Text style={styles.btnText}>Cancel Changes</Text>
      </Pressable>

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
  modalContainer: {
  flex: 1,
  justifyContent: "flex-end",
  backgroundColor: "rgba(0,0,0,0.3)",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    fontSize: 16,
  },
  dateButton: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
  },
  btn: {
    marginTop: 10,
    backgroundColor: "#111827",
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  btnText: {
    color: "white",
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.5,
  },
});

  