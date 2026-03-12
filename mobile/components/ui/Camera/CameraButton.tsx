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
  ActivityIndicator,
  InteractionManager,
  Linking,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useCameraPermissions } from "expo-camera";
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
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { scheduleNotificationsForItem } from "@/utils/notifications.native";
import { setDateAdded } from "@/utils/dateAddedStorage";
import { UNCATEGORIZED_LABEL } from "@/utils/categoryMapping";
import { formatLocalDateString, parseLocalDate, toISODateLocal } from "@/utils/dateUtils";
import { guessShelfLifeDays, addDays } from "@/utils/defaultExpiration";
import { getGuessedCategory } from "@/utils/categorization";



export type CameraMode = "barcode" | "receipt";

export type CameraButtonHandle = {
  openCamera: (initialMode?: CameraMode) => Promise<void>;
  /** Open the scan-review list with these items (e.g. from file upload). Optionally show a toast when the list opens. */
  openScanReview: (items: ScannedProduct[], toastMessage?: string) => void;
};

type Props = {
  showPill?: boolean;
  onSuccess: (result: { data: any; mode: "barcode" | "receipt" }) => void;
  onError: (errorMessage: string) => void;
  onPrefillItem: (item: ScannedProduct) => void;
  onItemsAdded: (items: Item[]) => void;
  householdId: string; //from additemform
};

const CameraButton = forwardRef<CameraButtonHandle, Props>(
  function CameraButton(
    { showPill = true, onSuccess, onError, onPrefillItem, onItemsAdded, householdId }, ref) {

    const { session } = useAuth();
    const { categories } = useInventory();
    const colorScheme = useColorScheme() ?? "light";
    const theme = Colors[colorScheme];
    const { showToast } = useToast();
    const [permission, requestPermission] = useCameraPermissions();
    const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);
    const [CameraOpen, setCameraOpen] = useState(false);
    const [mode, setMode] = useState<"barcode" | "receipt">("barcode");
    const [scannedItems, setScannedItems] = useState<ScannedProduct[]>([]);
    const [showList, setShowList] = useState(false);
    const [toastMessageOnMount, setToastMessageOnMount] = useState<string | null>(null);
    const [mergingNextScan, setMergingNextScan] = useState(false);
    const insets = useSafeAreaInsets();
    const [editingItem, setEditingItem] = useState<ScannedProduct | null>(null);
    const overlayOpacity = useRef(new Animated.Value(0)).current;
    const [backgroundAddCount, setBackgroundAddCount] = useState<number | null>(null);

    const findCategoryIdByName = useCallback(
      (rawName: string): string | null => {
        const normalized = rawName.trim().toLowerCase();
        if (!normalized) return null;
        const match = categories.find((c) => c.name.trim().toLowerCase() === normalized);
        return match?.id ?? null;
      },
      [categories],
    );
    const otherCategoryId = categories.find((c) => c.name === "Other")?.id ?? null;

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

    const openCamera = useCallback(async (initialMode: CameraMode = "barcode") => {
      if (!permission?.granted) {
        setShowPermissionPrompt(true);
        return;
      }
      setMode(initialMode);
      setScannedItems([]);
      setCameraOpen(true);
    }, [permission]);

    const handleGrantPermission = useCallback(async () => {
      // If user already denied via the native prompt, we can't re-ask — send to Settings
      if (permission && !permission.canAskAgain) {
        if (Platform.OS === "ios") {
          await Linking.openURL("app-settings:");
        } else {
          await Linking.openSettings();
        }
        setShowPermissionPrompt(false);
        return;
      }
      const result = await requestPermission();
      setShowPermissionPrompt(false);
      if (result.granted) {
        setMode("barcode");
        setScannedItems([]);
        setCameraOpen(true);
      }
    }, [permission, requestPermission]);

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

    const handleAddSelectedInBackground = useCallback(
      async (selected: ScannedProduct[]) => {
        if (selected.length === 0) return;

        setBackgroundAddCount(selected.length);
        const startedMessage =
          selected.length === 1
            ? "Adding 1 item from receipt..."
            : `Adding ${selected.length} items from receipt...`;
        showToast(startedMessage, "success");

        InteractionManager.runAfterInteractions(() => {
          (async () => {
            const results = await Promise.all(
              selected.map(async (product) => {
                let expiration_date = product.expiration_date;
                if (!expiration_date && product.name.trim()) {
                  const baseDate = product.purchase_date
                    ? parseLocalDate(product.purchase_date) ?? new Date()
                    : new Date();
                  const days = guessShelfLifeDays(product.name);
                  if (days != null) {
                    expiration_date = toISODateLocal(addDays(baseDate, days));
                  }
                }

                const guessedCategoryName = getGuessedCategory(product.name);
                const category_id = findCategoryIdByName(guessedCategoryName) ?? otherCategoryId;

                const payload = {
                  household_id: householdId,
                  name: product.name.trim(),
                  category_id,
                  quantity: product.quantity,
                  unit: product.raw?.unit ?? "ea",
                  purchase_date: product.purchase_date,
                  expiration_date: expiration_date ?? null,
                };

                try {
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
                    return { status: "failed" as const, name: product.name };
                  }

                  const newItem: Item = {
                    id: data.item.id,
                    household_id: data.item.household_id,
                    name: data.item.display_name,
                    category_id: data.item.category_id ?? null,
                    category: data.item.category ?? UNCATEGORIZED_LABEL,
                    quantity: data.item.quantity,
                    unit: data.item.unit,
                    purchase_date: data.item.purchase_date,
                    expiration_date: data.item.expiration_date ?? null,
                  };

                  scheduleNotificationsForItem(newItem);
                  await setDateAdded(newItem.id, new Date().toISOString());

                  return { status: "added" as const, item: newItem };
                } catch {
                  return { status: "failed" as const, name: product.name };
                }
              }),
            );

            try {
              const added: Item[] = [];
              const failedNames: string[] = [];

              results.forEach((result) => {
                if (!result) return;
                if (result.status === "added") {
                  added.push(result.item);
                } else if (result.status === "failed") {
                  failedNames.push(result.name);
                }
              });

              if (failedNames.length > 0) {
                showToast(`Could not add: ${failedNames.join(", ")}`, "error");
              }

              if (added.length > 0) {
                onItemsAdded(added);
                const doneMessage =
                  added.length === 1
                    ? "1 item added to inventory"
                    : `${added.length} items added to inventory`;
                showToast(doneMessage, "success");
              }
            } finally {
              setBackgroundAddCount(null);
            }
          })();
        });
      },
      [
        householdId,
        session?.access_token,
        findCategoryIdByName,
        otherCategoryId,
        showToast,
        onItemsAdded,
      ],
    );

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
        {showPill && (
          <>
            <Pressable
              onPress={backgroundAddCount ? undefined : () => void openCamera()}
              disabled={Boolean(backgroundAddCount)}
              style={styles.pill}
              accessibilityLabel="Open camera"
            >
              {backgroundAddCount ? (
                <>
                  <ActivityIndicator size="small" color="#fff" />
                  <ThemedText style={styles.pillText} numberOfLines={1}>
                    {backgroundAddCount === 1
                      ? "Adding 1 item..."
                      : `Adding ${backgroundAddCount} items...`}
                  </ThemedText>
                </>
              ) : (
                <Ionicons name="camera-outline" size={24} color="#fff" />
              )}
            </Pressable>

            {/* Lightweight, non-blocking overlay banner while receipt items are being added */}
            {backgroundAddCount && (
              <View pointerEvents="none" style={styles.addingBannerOverlay}>
                <View style={[styles.addingBannerCard, { backgroundColor: theme.background }]}>
                  <ActivityIndicator size="small" color={Colors.light.tint} />
                  <ThemedText style={styles.addingBannerTitle} numberOfLines={2}>
                    {backgroundAddCount === 1
                      ? "Adding 1 item from receipt..."
                      : `Adding ${backgroundAddCount} items from receipt...`}
                  </ThemedText>
                </View>
              </View>
            )}
          </>
        )}

        {/* Camera Permission Prompt */}
        <Modal visible={showPermissionPrompt} transparent animationType="fade">
          <View style={styles.permOverlay}>
            <View style={[styles.permCard, { backgroundColor: theme.background }]}>
              <View style={[styles.permIconCircle, { backgroundColor: Colors.light.tint + "18" }]}>
                <Ionicons name="camera" size={36} color={Colors.light.tint} />
              </View>
              <ThemedText style={styles.permTitle}>Camera Access</ThemedText>
              <ThemedText style={[styles.permBody, { color: theme.icon }]}>
                {permission && !permission.canAskAgain
                  ? "Camera access was previously denied. Please enable it in your device settings to scan barcodes and receipts."
                  : "KIT needs camera access to scan barcodes and receipts so you can quickly add items to your kitchen inventory."}
              </ThemedText>
              <Pressable
                onPress={handleGrantPermission}
                style={({ pressed }) => [
                  styles.permBtnPrimary,
                  { backgroundColor: Colors.light.tint },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <ThemedText style={styles.permBtnPrimaryText}>
                  {permission && !permission.canAskAgain ? "Open Settings" : "Allow Camera"}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => setShowPermissionPrompt(false)}
                style={({ pressed }) => [
                  styles.permBtnSecondary,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <ThemedText style={[styles.permBtnSecondaryText, { color: theme.icon }]}>
                  Not Now
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </Modal>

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
              onAddSelectedRequest={(selected) => {
                // Close the scanned list immediately so the UI never feels frozen,
                // then run the add flow in the background.
                setShowList(false);
                setScannedItems([]);
                setToastMessageOnMount(null);
                void handleAddSelectedInBackground(selected);
              }}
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.light.tint,
    gap: 8,
  },
  pillActive: { opacity: 0.85 },
  pillDisabled: { opacity: 0.9 },
  pillText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  addingBannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  addingBannerCard: {
    maxWidth: 420,
    width: "90%",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  addingBannerTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },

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
  permOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  permCard: {
    width: "100%",
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: "center",
  },
  permIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  permTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 10,
    textAlign: "center",
  },
  permBody: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 24,
  },
  permBtnPrimary: {
    width: "100%",
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  permBtnPrimaryText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
  },
  permBtnSecondary: {
    paddingVertical: 10,
    alignItems: "center",
  },
  permBtnSecondaryText: {
    fontSize: 15,
    fontWeight: "500",
  },
});

export default CameraButton;

