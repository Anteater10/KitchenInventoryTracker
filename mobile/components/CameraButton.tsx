import { useState } from "react";
import { View, Text, Pressable, Modal, Image, ActivityIndicator, StyleSheet } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";

export default function CameraButton({
    onSuccess,
    onError,
}: {
    onSuccess: (imageUri: string) => void;
    onError: (errorMessage: string) => void; 
}) {
    const [previewUri, setPreviewUri] = useState<string | null>(null);
    const [modalOpen, setModalOpen] = useState(false); 
    const [uploading, setUploading] = useState(false);
    const { session } = useAuth();

    const openCamera = async () => {
        const permissions = await ImagePicker.requestCameraPermissionsAsync();
        if (!permissions.granted) {
            onError("Camera permission is required to scan receipts.");
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 1,
            allowsEditing: false,
            exif: false,
        });

        if (result.canceled) return

        const uri = result.assets?.[0]?.uri;
        if (!uri) {
            onError?.("Failed to capture image.");
            return;
        }

        setPreviewUri(uri);
        setModalOpen(true);
    }

    const uploadReceipt = async () => {
        if (!previewUri) return;

        try {
            setUploading(true)

            const form = new FormData()
            form.append("image", {
                uri: previewUri,
                name: `receipt_${Date.now()}.jpg`,
                type: "image/jpeg",
            } as any )

            const resp = await fetch(`${API_BASE_URL}/receipts/scan`, { 
                method: "POST",
                headers: {
                ...(session?.access_token
                ? { Authorization: `Bearer ${session.access_token}` }
                : {}),
            },
                body: form
            })
            // console.log("FORM:", form)

            // if (!resp.ok) {
            //     setUploading(false)
            //     onError?.(`HTTP error ${resp.status}: ${resp.statusText}`);
            //     return;
            // }

            const data = await resp.json();
            // console.log("DATA:", data)
            // use data to autofill add form (or any other desired behavior)

            // setModalOpen(false)
            // setPreviewUri(null)
            onSuccess?.(data)
        } catch (error) {
            onError?.("Upload Failed")
        } finally {
            setUploading(false)
        }
    }

    const retake = () => {
        if (uploading) return;
        setModalOpen(false)
        setPreviewUri(null);
        openCamera();
    }

    const close = () => {
        if (uploading) return;
        setModalOpen(false);
        setPreviewUri(null);
    }


    return (
      <>
        <Pressable
          onPress={openCamera}
          style={({ pressed }) => [
            styles.pill,
            pressed && styles.pillActive,
          ]}
          accessibilityLabel="Scan receipt with camera"
        >
          <Ionicons name="camera-outline" size={24} color={styles.pillActive.backgroundColor} />
        </Pressable>

        <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={close}>
          <View style={styles.backdrop}>
            <View style={styles.card}>
              <Text style={styles.title}>Preview</Text>

              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.preview} resizeMode="contain" />
              ) : null}

              {uploading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator />
                  <Text style={styles.loadingText}>Scanning…</Text>
                </View>
              ) : null}

              <View style={styles.actions}>
                <Pressable onPress={retake} disabled={uploading} style={[styles.actionBtn, styles.secondary]}>
                  <Text style={styles.secondaryText}>Retake</Text>
                </Pressable>

                <Pressable
                  onPress={uploadReceipt}
                  disabled={uploading}
                  style={[styles.actionBtn, styles.primary, uploading && styles.disabled]}
                >
                  <Text style={styles.primaryText}>Upload & Scan</Text>
                </Pressable>
              </View>

              <Pressable onPress={close} disabled={uploading} style={styles.cancelLink}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </>
    );
}

const styles = StyleSheet.create({

  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(150,150,150,0.1)",
  },
  pillActive: {
    backgroundColor: "#007AFF",
  },
  pillText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#007AFF",
  },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 16,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 14,
  },
  title: { fontWeight: "700", fontSize: 16, marginBottom: 10 },
  preview: { width: "100%", height: 360, backgroundColor: "#f3f4f6", borderRadius: 12 },

  loadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 12 },
  loadingText: { fontSize: 14, color: "#111827" },

  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  primary: { backgroundColor: "#007AFF" },
  secondary: { backgroundColor: "#E5E7EB" },
  disabled: { opacity: 0.7 },

  primaryText: { color: "white", fontWeight: "700" },
  secondaryText: { color: "#111827", fontWeight: "700" },

  cancelLink: { marginTop: 20, marginBottom: 5, alignItems: "center" },
  cancelText: { color: "#ff0000", fontWeight: "600" },
})