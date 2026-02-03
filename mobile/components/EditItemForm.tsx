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

import Constants from "expo-constants";

type EditItemFormProps = {
  item: Item;
  onSubmit: (updated: ItemPayload) => void;
  onCancel: () => void;
};

export default function EditItemForm({item, onSubmit, onCancel}: EditItemFormProps) {
  const [display_name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [purchaseDate, setPurchaseDate] = useState<Date>(
    item.purchase_date ? new Date(item.purchase_date) : new Date()
  );
  const [expirationDate, setExpirationDate] = useState<Date>(
    item.expiration_date ? new Date(item.expiration_date) : new Date()
  );

  //  /* for iOS date pickers*/
  // const [showPurchasePicker, setShowPurchasePicker] = useState(false);
  // const [showExpirationPicker, setShowExpirationPicker] = useState(false);

  //consistent pickers:
  const [draftExpirationDate, setDraftExpirationDate] =
    useState<Date>(expirationDate);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [draftPurchaseDate, setDraftPurchaseDate] = useState<Date>
  (item.purchase_date ? new Date(item.purchase_date) : new Date());

  const hasChanged =
    display_name !== item.name ||
    quantity !== item.quantity ||
    purchaseDate.toISOString().split("T")[0] !== item.purchase_date ||
    expirationDate.toISOString().split("T")[0] !== item.expiration_date;

  const canSave =
    display_name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (expirationDate >= purchaseDate) &&
    hasChanged;


  const openPurchasePicker = () => {
  if (Platform.OS === "android") {
    DateTimePickerAndroid.open({
      value: purchaseDate,
      mode: "date",
      onChange: (_e, selected) => {
        if (selected) {
          setPurchaseDate(selected);
          if (selected > expirationDate) setExpirationDate(selected);
        }
      },
    });
  }
  setDraftPurchaseDate(purchaseDate);
  setActivePicker("purchase");
};

  const openExpirationPicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: expirationDate,
        mode: "date",
        minimumDate: purchaseDate,
        onChange: (_e, selected) => {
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

  const submitHandler = () => {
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

    const payload: ItemPayload = {
      id: item.id,
      household_id: item.household_id,
      display_name, //matches database
      quantity,
      purchase_date: purchaseDate.toISOString().split("T")[0], // YYYY-MM-DD
      expiration_date: expirationDate.toISOString().split("T")[0],
  };

    onSubmit(payload);
  };

  const cancelHandler = () => {
    onCancel();
  }

  return (
    <KeyboardAvoidingView style = {{flex: 1, backgroundColor: '#fff'}} behavior = "padding">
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
          {purchaseDate.toLocaleDateString()}
        </Text>
      </Pressable>
      
      {Platform.OS === "ios" &&
          activePicker === "purchase" && (
            <View>
              <DateTimePicker
                value={draftPurchaseDate}
                mode="date"
                display="spinner"
                textColor="#111827" 
                onChange={(_, selected) => {
                  if (selected)
                    setDraftPurchaseDate(selected);
                }}
              />
              <Pressable
                onPress={commitPicker}
                style={styles.doneBtn}
              >
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          )}

      <Text style={styles.label}>Expiration Date *</Text>
      <Pressable onPress={openExpirationPicker} style={styles.dateButton}>
        <Text>{expirationDate.toLocaleDateString()}</Text>
      </Pressable>
      

 {Platform.OS === "ios" &&
   activePicker === "expiration" && (
     <View>
       <DateTimePicker
         value={draftExpirationDate}
         mode="date"
         display="spinner"
         minimumDate={purchaseDate ?? undefined}
         textColor="#111827"
         onChange={(_, selected) => {
           if (selected) setDraftExpirationDate(selected);
         }}
       />
     <Pressable onPress={commitPicker} style={styles.doneBtn}>
        <Text style={styles.doneText}>Done</Text>
     </Pressable>
     </View>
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
  doneBtn: {
  alignSelf: "flex-end",
  padding: 8,
},
doneText: {
  fontWeight: "600",
  color: "#111827",
},
});

  