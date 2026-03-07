import { View, Pressable, Text, Image, StyleSheet } from "react-native";
import { useState, useRef } from "react";
import { CameraView } from "expo-camera";
import { API_BASE_URL } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { Colors } from "@/constants/theme";

type Props = {
  onSuccess: (data: any) => void;
  onError: (msg: string) => void;
  onCancel: () => void;
};

export default function ReceiptCapture({ onSuccess, onError, onCancel }: Props) {
  const { session } = useAuth();
  const cameraRef = useRef<CameraView>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const takePhoto = async () => {
    const photo = await cameraRef.current?.takePictureAsync();
    if (photo?.uri) setPreview(photo.uri);
  };

  const upload = async () => {
    if (!preview) return;
    if (!session?.access_token) {
      onError("Please sign in to scan receipts");
      return;
    }

    const form = new FormData();
    form.append("image", {
      uri: preview,
      name: "receipt.jpg",
      type: "image/jpeg",
    } as any);

    try {
      const res = await fetch(`${API_BASE_URL}/receipts/scan`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: form,
      });

      const data = await res.json();
      if (!res.ok) {
        onError((data as { message?: string })?.message ?? `Scan failed (${res.status})`);
        return;
      }
      onSuccess(data);
    } catch (e: any) {
      onError(e?.message ?? "Upload failed");
    }
  };

  if (preview) {
    return (
      <View style={styles.previewContainer}>
        <Image source={{ uri: preview }} style={styles.previewImage} resizeMode="contain" />
        <View style={styles.previewActions}>
          <Pressable onPress={() => setPreview(null)} style={[styles.previewBtn, styles.secondaryBtn]}>
            <Text style={styles.secondaryBtnText}>Retake</Text>
          </Pressable>
          <Pressable onPress={upload} style={[styles.previewBtn, styles.primaryBtn]}>
            <Text style={styles.primaryBtnText}>Upload & Scan</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <CameraView ref={cameraRef} style={{ flex: 1 }} />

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

        <Pressable onPress={takePhoto}>
          <Text style={{ color: "white", fontSize: 16 }}>Capture</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewContainer: {
    flex: 1,
    backgroundColor: "#000",
  },
  previewImage: {
    flex: 1,
    width: "100%",
  },
  previewActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 40,
    gap: 12,
    backgroundColor: "#000",
  },
  previewBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    backgroundColor: Colors.light.tint,
  },
  secondaryBtn: {
    backgroundColor: "#333",
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});