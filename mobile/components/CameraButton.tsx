import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  Image,
  ActivityIndicator,
  StyleSheet,
  Platform,
  InteractionManager,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { fetchProductByBarcode } from "@/utils/barcodeProduct";

export type CameraButtonHandle = {
  openCamera: () => Promise<void>;
};

type Props = {
  onSuccess: (data: any) => void;
  onError: (errorMessage: string) => void;
  hideButton?: boolean;
};

const CameraButton = forwardRef<CameraButtonHandle, Props>(function CameraButton(
  { onSuccess, onError, hideButton = false },
  ref,
) {
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { session } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [loadingProduct, setLoadingProduct] = useState(false);

  const pendingRetakeRef = useRef(false);
  const scannedRef = useRef(false);


  const openCamera = useCallback(async () => {
    if (Platform.OS === "web") {
      onError("Camera not supported on web.");
      return;
    }

    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        onError("Camera permission required.");
        return;
      }
    }

    scannedRef.current = false;
    setScannerOpen(true);
  }, [permission, requestPermission, onError]);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scannedRef.current) return; 
    scannedRef.current = true;      
    setScannerOpen(false);          

    try {
      setLoadingProduct(true);
      const product = await fetchProductByBarcode(
        data,
        session?.access_token
      );
      setLoadingProduct(false);

      if (product?.error) {
        onError(product.error);
        return;
      }
      alert(`Scanned product: ${product.name ?? product.display_name ?? data}`);
      onSuccess(product);
    } catch (e: any) {
      onError(e?.message ?? "Failed to fetch product.");
    }
  };

  useImperativeHandle(ref, () => ({ openCamera }), [openCamera]);

  const uploadReceipt = async () => {
    if (!previewUri) return;

    try {
      setUploading(true);

      const form = new FormData();
      form.append(
        "image",
        {
          uri: previewUri,
          name: `receipt_${Date.now()}.jpg`,
          type: "image/jpeg",
        } as any,
      );

      const resp = await fetch(`${API_BASE_URL}/receipts/scan`, {
        method: "POST",
        headers: {
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: form,
      });

      const data = await resp.json();

      setModalOpen(false);
      setPreviewUri(null);
      onSuccess(data);
    } catch (e: any) {
      onError(e?.message ?? "Upload Failed");
    } finally {
      setUploading(false);
    }
  };

  const retake = () => {
    if (uploading) return;

    pendingRetakeRef.current = true;
    setModalOpen(false);
    setPreviewUri(null);
  };

  const close = () => {
    if (uploading) return;

    pendingRetakeRef.current = false;
    setModalOpen(false);
    setPreviewUri(null);
  };

  return (
    <>
      {!hideButton && (
        <Pressable
          onPress={openCamera}
          style={({ pressed }) => [styles.pill, pressed && styles.pillActive]}
          accessibilityLabel="Scan receipt with camera"
        >
          <Ionicons name="camera-outline" size={24} color="#fff" />
        </Pressable>
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={close}
        onDismiss={() => {
          if (!pendingRetakeRef.current) return;
          pendingRetakeRef.current = false;

          InteractionManager.runAfterInteractions(() => {
            requestAnimationFrame(() => {
              openCamera();
            });
          });
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Preview</Text>

            {previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={styles.preview}
                resizeMode="contain"
              />
            ) : null}

            {uploading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator />
                <Text style={styles.loadingText}>Scanning…</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <Pressable
                onPress={retake}
                disabled={uploading}
                style={[styles.actionBtn, styles.secondary]}
              >
                <Text style={styles.secondaryText}>Retake</Text>
              </Pressable>

              <Pressable
                onPress={uploadReceipt}
                disabled={uploading}
                style={[
                  styles.actionBtn,
                  styles.primary,
                  uploading && styles.disabled,
                ]}
              >
                <Text style={styles.primaryText}>Upload &amp; Scan</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={close}
              disabled={uploading}
              style={styles.cancelLink}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={scannerOpen} animationType="slide">
        <View style={{ flex: 1 }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{
              barcodeTypes: [
                "ean13",
                "ean8",
                "upc_a",
                "upc_e",
                "code128",
                "qr",
              ],
            }}
            onBarcodeScanned={scannedRef.current ? undefined : handleBarCodeScanned}
          />

          <Pressable
            onPress={() => setScannerOpen(false)}
            style={{
              position: "absolute",
              bottom: 40,
              alignSelf: "center",
              backgroundColor: "white",
              padding: 14,
              borderRadius: 12,
            }}
          >
            <Text>Cancel</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
});

export default CameraButton;

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#007AFF",
  },
  pillActive: { opacity: 0.85 },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 16,
  },
  card: { backgroundColor: "white", borderRadius: 12, padding: 14 },
  title: { fontWeight: "700", fontSize: 16, marginBottom: 10 },
  preview: {
    width: "100%",
    height: 360,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
  },

  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 12,
  },
  loadingText: { fontSize: 14, color: "#111827" },

  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  primary: { backgroundColor: "#007AFF" },
  secondary: { backgroundColor: "#E5E7EB" },
  disabled: { opacity: 0.7 },

  primaryText: { color: "white", fontWeight: "700" },
  secondaryText: { color: "#111827", fontWeight: "700" },

  cancelLink: { marginTop: 20, marginBottom: 5, alignItems: "center" },
  cancelText: { color: "#ff0000", fontWeight: "600" },
});
