import { View, Text, Pressable } from "react-native";
import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { fetchProductByBarcode } from "@/utils/barcodeProduct";
import { useAuth } from "@/context/auth-context";
import { ScannedProduct } from "./ScannedItemsList";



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
          borderColor: "white",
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
            backgroundColor: "rgba(0,0,0,0.8)",
            padding: 16,
            borderRadius: 12,
          }}
        >
          <Text style={{ color: "white", fontWeight: "600" }}>
            {popupMessage}
          </Text>
        </View>
      )}

      {/* Bottom Controls */}
      <View
        style={{
          position: "absolute",
          bottom: 40,
          width: "100%",
          flexDirection: "row",
          justifyContent: "space-around",
        }}
      >
        <Pressable onPress={onCancel}>
          <Text style={{ color: "white", fontSize: 16 }}>Cancel</Text>
        </Pressable>

        <Pressable onPress={() => onDone(scannedItems)}>
          <Text style={{ color: "white", fontSize: 16 }}>Done</Text>
        </Pressable>
      </View>

    </View>
  );
}