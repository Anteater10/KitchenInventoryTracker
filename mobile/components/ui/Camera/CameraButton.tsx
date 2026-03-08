import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  View,
  Pressable,
  Modal,
  StyleSheet,
  ScrollView,
  Animated,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BarcodeScanner from "./BarcodeScanner";
import ReceiptCapture from "./ReceiptCapture";
import { ThemedText } from "../../themed-text";
import { Colors } from "@/constants/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import ScannedItemsList, { ScannedProduct } from "./ScannedItemsList";
import type { Item } from "@/types/item";
import ScannedItemEditForm from "./ScannedItemEditForm";
import { receiptDataToScannedProducts } from "@/utils/receiptToScannedProducts";
import { useToast } from "@/context/toast-context";



export type CameraMode = "barcode" | "receipt";

export type CameraButtonHandle = {
  openCamera: () => Promise<void>;
  /** Open the scan-review list with these items (e.g. from file upload). Optionally show a toast when the list opens. */
  openScanReview: (items: ScannedProduct[], toastMessage?: string) => void;
};

type Props = {
  onSuccess: (result: { data: any; mode: "barcode" | "receipt" }) => void;
  onError: (errorMessage: string) => void;
  onPrefillItem: (item: ScannedProduct) => void;
  onItemsAdded: (items: Item[]) => void;
  householdId: string; //from additemform
};

const CameraButton = forwardRef<CameraButtonHandle, Props>(
  function CameraButton(
    { onSuccess, onError, onPrefillItem, onItemsAdded, householdId }, ref) {

    const colorScheme = useColorScheme() ?? "light";
    const theme = Colors[colorScheme];
    const { showToast } = useToast();
    const [CameraOpen, setCameraOpen] = useState(false);
    const [mode, setMode] = useState<"barcode" | "receipt">("barcode");
    const [scannedItems, setScannedItems] = useState<ScannedProduct[]>([]);
    const [showList, setShowList] = useState(false);
    const [toastMessageOnMount, setToastMessageOnMount] = useState<string | null>(null);
    const [mergingNextScan, setMergingNextScan] = useState(false);
    const insets = useSafeAreaInsets();
    const [editingItem, setEditingItem] = useState<ScannedProduct | null>(null);
    const overlayOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      if (editingItem) {
        overlayOpacity.setValue(0);
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }).start();
      }
    }, [editingItem]);

    const closeEditOverlay = useCallback(() => {
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(() => setEditingItem(null));
    }, [overlayOpacity]);

    const openCamera = useCallback(async () => {
      setMode("barcode");
      setScannedItems([]);
      setCameraOpen(true);
    }, []);

    const openScanReview = useCallback((items: ScannedProduct[], toastMessage?: string) => {
      setScannedItems(items);
      setToastMessageOnMount(toastMessage ?? null);
      setShowList(true);
    }, []);

    useImperativeHandle(ref, () => ({ openCamera, openScanReview }), [openCamera, openScanReview]);

    const handleBarcodeDone = (items: ScannedProduct[]) => {
      setCameraOpen(false);
      if (mergingNextScan) {
        setScannedItems((prev) => [...prev, ...items]);
        setMergingNextScan(false);
        setShowList(true);
      } else if (items.length > 0) {
        setScannedItems(items);
        setShowList(true);
      }
    };

    const handleScanMore = useCallback(() => {
      setShowList(false);
      setMergingNextScan(true);
      setMode("barcode");
      setCameraOpen(true);
    }, []);

    const getLocalISODate = useCallback(() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }, []);

    const handleAddManualItem = useCallback(() => {
      const blank: ScannedProduct = {
        scanId: `manual-${Date.now()}`,
        name: "",
        quantity: 1,
        purchase_date: getLocalISODate(),
        expiration_date: null,
        raw: { unit: "ea" },
      };
      setEditingItem(blank);
    }, [getLocalISODate]);

    return (
      <>
        <Pressable
          onPress={openCamera}
          style={({ pressed }) => [styles.pill, pressed && styles.pillActive]}
          accessibilityLabel="Open camera"
        >
          <Ionicons name="camera-outline" size={24} color="#fff" />
        </Pressable>

        <Modal visible={CameraOpen} animationType="slide">
          <View style={{ flex: 1, backgroundColor: "black" }}>

            {/* Segmented Toggle */}
            <View style={[styles.segmentedToggleContainer, { marginTop: insets.top + 10 }]}>
              <Pressable
                style={[
                  styles.segmentedToggleOption,
                  mode === "barcode" && styles.segmentedToggleOptionActive,
                  { borderTopLeftRadius: 20, borderBottomLeftRadius: 20 }, // left rounded
                ]}
                onPress={() => setMode("barcode")}
              >
                <ThemedText
                  style={[
                    styles.segmentedToggleText,
                    mode === "barcode" && styles.segmentedToggleTextActive,
                  ]}
                >
                  Barcode Scanner
                </ThemedText>
              </Pressable>

              <Pressable
                style={[
                  styles.segmentedToggleOption,
                  mode === "receipt" && styles.segmentedToggleOptionActive,
                  { borderTopRightRadius: 20, borderBottomRightRadius: 20 }, // right rounded
                ]}
                onPress={() => setMode("receipt")}
              >
                <ThemedText
                  style={[
                    styles.segmentedToggleText,
                    mode === "receipt" && styles.segmentedToggleTextActive,
                  ]}
                >
                  Receipt Scan
                </ThemedText>
              </Pressable>
            </View>

            {mode === "barcode" ? (
              <BarcodeScanner
                onSuccess={(data) => {
                  onSuccess({ data, mode: "barcode" });
                }}
                onError={onError}
                onDone={(items) => {
                  handleBarcodeDone(items);
                }}
                onCancel={() => {
                  setCameraOpen(false);
                }}
              />
            ) : (
              <ReceiptCapture
                onSuccess={(data) => {
                  const items = receiptDataToScannedProducts(data);
                  setCameraOpen(false);
                  if (items.length > 0) {
                    setScannedItems(items);
                    setToastMessageOnMount(
                      items.length === 1 ? "Receipt scanned — 1 item found" : `Receipt scanned — ${items.length} items found`
                    );
                    setShowList(true);
                  } else {
                    showToast("Receipt scanned — no items found", "success");
                    onSuccess({ data, mode: "receipt" });
                  }
                }}
                onError={onError}
                onCancel={() => {
                  setCameraOpen(false);
                }}
              />
            )}

          </View>
        </Modal>

        {/* Scanned Items List Modal — edit overlay rendered inside so it actually shows on top */}
        <Modal visible={showList} animationType="slide">
          <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: theme.background }}>
            <ScannedItemsList
              items={scannedItems}
              householdId={householdId}
              onDeleteItem={(scanId) =>
                setScannedItems((prev) => prev.filter((i) => i.scanId !== scanId))
              }
              onPrefillItem={(item) => {
                setEditingItem(item);
              }}
              onAllAdded={(added) => {
                setShowList(false);
                setScannedItems([]);
                setToastMessageOnMount(null);
                onItemsAdded(added);
              }}
              onCancel={() => {
                setShowList(false);
                setScannedItems([]);
                setToastMessageOnMount(null);
              }}
              onScanMore={handleScanMore}
              onAddManualItem={handleAddManualItem}
              onSetPurchaseDateForAll={(date) =>
                setScannedItems((prev) => prev.map((i) => ({ ...i, purchase_date: date })))
              }
              toastMessageOnMount={toastMessageOnMount}
              onToastMessageShown={() => setToastMessageOnMount(null)}
            />

            {/* Edit overlay inside same modal — fades in/out, list visible behind */}
            {editingItem && (
              <Animated.View
                style={[StyleSheet.absoluteFill, { opacity: overlayOpacity }]}
                pointerEvents="box-none"
              >
                <View style={[styles.formModalOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
                  <Pressable
                    style={styles.formModalBackdrop}
                    onPress={closeEditOverlay}
                  />
                  <View style={[styles.formModalCard, { backgroundColor: theme.background }]}>
                    <ScrollView
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={styles.formModalScrollContent}
                      showsVerticalScrollIndicator={false}
                    >
                      <ScannedItemEditForm
                        item={editingItem}
                        onSave={(updated) => {
                          const isNewManual = updated.scanId.startsWith("manual-");
                          if (isNewManual) {
                            setScannedItems((prev) => [...prev, updated]);
                          } else {
                            setScannedItems((prev) =>
                              prev.map((i) => (i.scanId === updated.scanId ? updated : i))
                            );
                          }
                          closeEditOverlay();
                        }}
                        onCancel={closeEditOverlay}
                      />
                    </ScrollView>
                  </View>
                </View>
              </Animated.View>
            )}
          </View>
        </Modal>
      </>
    );
  });

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.light.tint,
  },
  pillActive: { opacity: 0.85 },

  segmentedToggleContainer: {
    flexDirection: "row",
    alignSelf: "center",
    borderWidth: 1,
    borderColor: Colors.light.tint,
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 10,
  },
  segmentedToggleOption: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: "white",
    flex: 1,
    alignItems: "center",
  },
  segmentedToggleOptionActive: {
    backgroundColor: Colors.light.tint,
  },
  segmentedToggleText: {
    fontSize: 16,
    fontWeight: "500",
    color: Colors.light.tint,
  },
  segmentedToggleTextActive: {
    color: "white",
  },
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
    height: "74%",
    maxHeight: "74%",
  },
  formModalScroll: {
    flex: 1,
  },
  formModalScrollContent: {
    flexGrow: 1,
    paddingBottom: 32,
  },
});

export default CameraButton;

