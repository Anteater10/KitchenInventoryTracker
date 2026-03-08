import { View, Text, Pressable, StyleSheet } from "react-native";
import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { fetchProductByBarcode } from "@/utils/barcodeProduct";
import { useAuth } from "@/context/auth-context";
import { ScannedProduct } from "./ScannedItemsList";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Props = {
  onSuccess: (data: any) => void;
  onError: (msg: string) => void;
  onDone: (scannedItems: ScannedProduct[]) => void;
  onCancel: () => void;
};

export default function BarcodeScanner({
  onSuccess,
  onError,
  onDone,
  onCancel,
}: Props) {
  const { session } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const isDark = colorScheme === "dark";
  const overlayBg = isDark ? "rgba(21,23,24,0.85)" : "rgba(0,0,0,0.4)";
  const overlayBorder = isDark ? "rgba(236,237,238,0.5)" : "rgba(255,255,255,0.6)";
  const overlayBtnBg = isDark ? "rgba(236,237,238,0.15)" : "rgba(255,255,255,0.15)";
  const overlayText = isDark ? theme.text : "rgba(255,255,255,0.95)";
  const primaryBtnBg = isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.25)";
  const primaryBorder = isDark ? theme.text : "rgba(255,255,255,0.9)";
  const scanLockedRef = useRef(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [popupMessage, setPopupMessage] = useState<string | null>(null);
  const [scannedItems, setScannedItems] = useState<ScannedProduct[]>([]);

  const SCAN_DELAY = 3500;

  const handleScan = async ({ data }: { data: string }) => {
    if (scanLockedRef.current) return;
    scanLockedRef.current = true;

    try {
      const product = await fetchProductByBarcode(
        data,
        session?.access_token
      );
      const today = new Date().toISOString().split("T")[0];
      const scannedProduct: ScannedProduct = {
        scanId: `${data}-${Date.now()}`,
        name: product.name ?? "Unknown Product",
        quantity: 1,
        purchase_date: today,
        expiration_date: null,
        raw: product,
      }
      setScannedItems((prev) => [...prev, scannedProduct]);
      onSuccess(product);
      setPopupMessage(`${product.name} successfully scanned!`);
    } catch (e: any) {
      onError(e?.message ?? "Scan failed");
    }

    //after delay
    timeoutRef.current = setTimeout(() => {
      scanLockedRef.current = false;
      setPopupMessage(null);
    }, SCAN_DELAY);
  };

  return (
    <View style={{ flex: 1 }}>
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "upc_a", "qr"],
        }}
        onBarcodeScanned={handleScan}
      />

      {/* Horizontal barcode overlay */}
      <View
        style={{
          position: "absolute",
          alignSelf: "center",
          top: "40%",
          width: "80%",
          height: 120,
          borderWidth: 2,
          borderColor: isDark ? theme.tint : "white",
          borderRadius: 12,
        }}
      />
      {/* Success Popup */}
      {popupMessage && (
        <View
          style={{
            position: "absolute",
            top: "30%",
            alignSelf: "center",
            backgroundColor: theme.background,
            padding: 16,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)",
          }}
        >
          <Text style={{ color: theme.text, fontWeight: "600" }}>
            {popupMessage}
          </Text>
        </View>
      )}

      {/* Bottom Controls */}
      <View style={[styles.controls, { backgroundColor: overlayBg }]}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [
            styles.controlBtn,
            { borderColor: overlayBorder, backgroundColor: overlayBtnBg },
            pressed && styles.controlBtnPressed,
          ]}
          accessibilityLabel="Cancel"
          accessibilityRole="button"
        >
          <Text style={[styles.controlBtnText, { color: overlayText }]}>Cancel</Text>
        </Pressable>

        <Pressable
          onPress={() => onDone(scannedItems)}
          style={({ pressed }) => [
            styles.controlBtn,
            { borderColor: primaryBorder, backgroundColor: primaryBtnBg },
            pressed && styles.controlBtnPressed,
          ]}
          accessibilityLabel="Done"
          accessibilityRole="button"
        >
          <Text style={[styles.controlBtnText, { color: overlayText }]}>Done</Text>
        </Pressable>
      </View>
    </View>
  );
}

const MIN_TOUCH_HEIGHT = 52;

const styles = StyleSheet.create({
  controls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingHorizontal: 24,
    paddingVertical: 20,
    paddingBottom: 40,
  },
  controlBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_HEIGHT,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  controlBtnPressed: {
    opacity: 0.85,
  },
  controlBtnText: {
    fontSize: 17,
    fontWeight: "600",
  },
});