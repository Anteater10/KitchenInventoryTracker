import { View } from "react-native";
import { CameraView } from "expo-camera";
import { useRef } from "react";
import { fetchProductByBarcode } from "@/utils/barcodeProduct";
import { useAuth } from "@/context/auth-context";

type Props = {
  onSuccess: (data: any) => void;
  onError: (msg: string) => void;
};

export default function BarcodeScanner({ onSuccess, onError }: Props) {
  const { session } = useAuth();
  const scannedRef = useRef(false);

  const handleScan = async ({ data }: { data: string }) => {
    if (scannedRef.current) return;
    scannedRef.current = true;

    try {
      const product = await fetchProductByBarcode(
        data,
        session?.access_token
      );
      onSuccess(product);
    } catch (e: any) {
      onError(e?.message ?? "Scan failed");
    }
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
    </View>
  );
}