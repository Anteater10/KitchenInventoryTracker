import { View, Pressable, Text, Image, StyleSheet, ActivityIndicator } from "react-native";
import { useState, useRef } from "react";
import { CameraView } from "expo-camera";
import * as Haptics from "expo-haptics";
import { API_BASE_URL } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Props = {
  onSuccess: (data: any) => void;
  onError: (msg: string) => void;
  onCancel: () => void;
};

export default function ReceiptCapture({ onSuccess, onError, onCancel }: Props) {
  const { session } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const cameraRef = useRef<CameraView>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const isDark = colorScheme === "dark";

  const takePhoto = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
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
      <View style={[styles.previewContainer, { backgroundColor: theme.background }]}>
        <Image source={{ uri: preview }} style={styles.previewImage} resizeMode="contain" />
        <View style={[styles.previewActions, { backgroundColor: theme.background }]}>
          <Pressable
            onPress={() => !uploading && setPreview(null)}
            disabled={uploading}
            style={[
              styles.previewBtn,
              { borderWidth: 1.5, borderColor: theme.tint, backgroundColor: "transparent" },
              uploading && styles.btnDisabled,
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.tint }]}>Retake</Text>
          </Pressable>
          <Pressable
            onPress={upload}
            disabled={uploading}
            style={[
              styles.previewBtn,
              { backgroundColor: theme.tint },
              uploading && styles.btnDisabled,
            ]}
          >
            {uploading ? (
              <ActivityIndicator color={isDark ? theme.background : "#fff"} size="small" />
            ) : (
              <Text style={[styles.primaryBtnText, { color: isDark ? theme.background : "#fff" }]}>Upload & Scan</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  const overlayBg = isDark ? "rgba(21,23,24,0.85)" : "rgba(0,0,0,0.4)";
  const overlayBorder = isDark ? "rgba(236,237,238,0.5)" : "rgba(255,255,255,0.6)";
  const overlayBtnBg = isDark ? "rgba(236,237,238,0.15)" : "rgba(255,255,255,0.15)";
  const overlayText = isDark ? theme.text : "rgba(255,255,255,0.95)";
  const captureBorder = isDark ? theme.text : "#fff";
  const captureInnerBg = isDark ? theme.text : "#fff";

  return (
    <View style={{ flex: 1 }}>
      <CameraView ref={cameraRef} style={{ flex: 1 }} />

      <View style={styles.hintContainer}>
        <Text style={[styles.hintText, { color: overlayText }]}>Fit the full receipt in view, then tap Capture</Text>
      </View>

      <View style={[styles.cameraControls, { backgroundColor: overlayBg }]}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [
            styles.cameraBtn,
            { borderColor: overlayBorder, backgroundColor: overlayBtnBg },
            pressed && styles.cameraBtnPressed,
          ]}
          accessibilityLabel="Cancel"
          accessibilityRole="button"
        >
          <Text style={[styles.cameraBtnText, { color: overlayText }]}>Cancel</Text>
        </Pressable>

        <Pressable
          onPress={takePhoto}
          style={({ pressed }) => [
            styles.captureButton,
            { borderColor: captureBorder },
            pressed && styles.captureButtonPressed,
          ]}
          accessibilityLabel="Capture photo"
          accessibilityRole="button"
        >
          <View style={[styles.captureButtonInner, { backgroundColor: captureInnerBg }]} />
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
  },
  cameraBtn: {
    minHeight: MIN_TOUCH_HEIGHT,
    minWidth: 100,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  cameraBtnPressed: {
    opacity: 0.8,
  },
  cameraBtnText: {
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
    backgroundColor: "transparent",
  },
  captureButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
  captureButtonInner: {
    width: CAPTURE_BUTTON_SIZE - 24,
    height: CAPTURE_BUTTON_SIZE - 24,
    borderRadius: (CAPTURE_BUTTON_SIZE - 24) / 2,
  },
  previewContainer: {
    flex: 1,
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
  },
  previewBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
});