import { View, Pressable, Text, Image, StyleSheet, ActivityIndicator } from "react-native";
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
  const [uploading, setUploading] = useState(false);

  const takePhoto = async () => {
    const photo = await cameraRef.current?.takePictureAsync();
    if (photo?.uri) setPreview(photo.uri);
  };

  const upload = async () => {
    if (!preview) return;
    if (uploading) return;
    if (!session?.access_token) {
      onError("Please sign in to scan receipts");
      return;
    }

    setUploading(true);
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
    } finally {
      setUploading(false);
    }
  };

  if (preview) {
    return (
      <View style={styles.previewContainer}>
        <Image source={{ uri: preview }} style={styles.previewImage} resizeMode="contain" />
        <View style={styles.previewActions}>
          <Pressable
            onPress={() => !uploading && setPreview(null)}
            disabled={uploading}
            style={[styles.previewBtn, styles.secondaryBtn, uploading && styles.btnDisabled]}
          >
            <Text style={styles.secondaryBtnText}>Retake</Text>
          </Pressable>
          <Pressable
            onPress={upload}
            disabled={uploading}
            style={[styles.previewBtn, styles.primaryBtn, uploading && styles.btnDisabled]}
          >
            {uploading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>Upload & Scan</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <CameraView ref={cameraRef} style={{ flex: 1 }} />

      <View style={styles.hintContainer}>
        <Text style={styles.hintText}>Fit the full receipt in view, then tap Capture</Text>
      </View>

      <View style={styles.cameraControls}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [styles.cameraBtn, styles.cameraBtnSecondary, pressed && styles.cameraBtnPressed]}
          accessibilityLabel="Cancel"
          accessibilityRole="button"
        >
          <Text style={styles.cameraBtnText}>Cancel</Text>
        </Pressable>

        <Pressable
          onPress={takePhoto}
          style={({ pressed }) => [styles.captureButton, pressed && styles.captureButtonPressed]}
          accessibilityLabel="Capture photo"
          accessibilityRole="button"
        >
          <View style={styles.captureButtonInner} />
        </Pressable>

        <View style={styles.cameraBtnSpacer} />
      </View>
    </View>
  );
}

const MIN_TOUCH_HEIGHT = 52;
const CAPTURE_BUTTON_SIZE = 76;

const styles = StyleSheet.create({
  hintContainer: {
    position: "absolute",
    bottom: 120,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 24,
  },
  hintText: {
    color: "rgba(255,255,255,0.95)",
    fontSize: 15,
    fontWeight: "500",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  cameraControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 20,
    paddingBottom: 40,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  cameraBtn: {
    minHeight: MIN_TOUCH_HEIGHT,
    minWidth: 100,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
  },
  cameraBtnSecondary: {
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  cameraBtnPressed: {
    opacity: 0.8,
  },
  cameraBtnText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
  },
  cameraBtnSpacer: {
    width: 100,
    minHeight: MIN_TOUCH_HEIGHT,
  },
  captureButton: {
    width: CAPTURE_BUTTON_SIZE,
    height: CAPTURE_BUTTON_SIZE,
    borderRadius: CAPTURE_BUTTON_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "#fff",
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  captureButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
  captureButtonInner: {
    width: CAPTURE_BUTTON_SIZE - 24,
    height: CAPTURE_BUTTON_SIZE - 24,
    borderRadius: (CAPTURE_BUTTON_SIZE - 24) / 2,
    backgroundColor: "#fff",
  },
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
  btnDisabled: {
    opacity: 0.6,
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