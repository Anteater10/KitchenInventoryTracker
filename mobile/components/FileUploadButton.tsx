// mobile/components/UploadReceiptButton.tsx
import { forwardRef, useCallback, useImperativeHandle, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  Image,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { Colors } from "@/constants/theme";

type PickedFile = { uri: string; name: string; mimeType: string };
type PendingPick = "album" | "files" | null;

export type UploadReceiptButtonHandle = {
  openPicker: () => void;
};

type Props = {
  onSuccess: (data: any) => void;
  onError: (errorMessage: string) => void;
  hideButton?: boolean;
};

const UploadReceiptButton = forwardRef<UploadReceiptButtonHandle, Props>(function UploadReceiptButton(
  { onSuccess, onError, hideButton = false },
  ref,
) {
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [pendingPick, setPendingPick] = useState<PendingPick>(null);

  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [uploading, setUploading] = useState(false);

  const { session } = useAuth();

  const pickFromAlbum = useCallback(async () => {
    const permissions = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissions.granted) {
      onError("Photo library permission is required to upload receipts.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
      allowsEditing: false,
      exif: false,
      selectionLimit: 1,
    });

    if (result.canceled) return;

    const asset = result.assets?.[0];
    if (!asset?.uri) {
      onError("Failed to select image.");
      return;
    }

    setPicked({
      uri: asset.uri,
      name: `receipt_${Date.now()}.jpg`,
      mimeType: "image/jpeg",
    });
    setPreviewModalOpen(true);
  }, [onError]);

  const pickFromFiles = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      multiple: false,
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;

    const f = result.assets?.[0];
    if (!f?.uri) {
      onError("Failed to pick a file.");
      return;
    }

    setPicked({
      uri: f.uri,
      name: f.name ?? `upload_${Date.now()}`,
      mimeType: f.mimeType ?? "application/octet-stream",
    });
    setPreviewModalOpen(true);
  }, [onError]);

  const openPicker = useCallback(() => {
    if (uploading) return;
    setPendingPick(null);
    setSourceModalOpen(true);
  }, [uploading]);

  useImperativeHandle(ref, () => ({ openPicker }), [openPicker]);

  const chooseAlbum = () => {
    setPendingPick("album");
    setSourceModalOpen(false);
  };

  const chooseFiles = () => {
    setPendingPick("files");
    setSourceModalOpen(false);
  };

  const onSourceModalDismiss = useCallback(async () => {
    const action = pendingPick;
    setPendingPick(null);

    if (action === "album") await pickFromAlbum();
    if (action === "files") await pickFromFiles();
  }, [pendingPick, pickFromAlbum, pickFromFiles]);

  const closePreview = () => {
    if (uploading) return;
    setPreviewModalOpen(false);
    setPicked(null);
  };

  const uploadReceipt = async () => {
    if (!picked) return;
    if (uploading) return;

    setUploading(true);
    try {

      const form = new FormData();
      form.append(
        "image",
        { uri: picked.uri, name: picked.name, type: picked.mimeType } as any,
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

      setPreviewModalOpen(false);
      setPicked(null);
      onSuccess(data);
    } catch (e: any) {
      onError(e?.message ?? "Upload Failed");
    } finally {
      setUploading(false);
    }
  };

  const isImage = picked?.mimeType?.startsWith("image/") ?? false;

  return (
    <>
      {!hideButton && (
        <Pressable
          onPress={openPicker}
          style={({ pressed }) => [styles.pill, pressed && styles.pillActive]}
          accessibilityLabel="Upload receipt"
        >
          <Ionicons name="cloud-upload-outline" size={24} color="#fff" />
        </Pressable>
      )}

      <Modal
        visible={sourceModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSourceModalOpen(false)}
        onDismiss={onSourceModalDismiss}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Choose source</Text>

            <Pressable style={styles.sheetBtn} onPress={chooseAlbum} disabled={uploading}>
              <Ionicons name="images-outline" size={20} color="#111827" />
              <Text style={styles.sheetBtnText}>Photo Album</Text>
            </Pressable>

            <Pressable style={styles.sheetBtn} onPress={chooseFiles} disabled={uploading}>
              <Ionicons name="folder-open-outline" size={20} color="#111827" />
              <Text style={styles.sheetBtnText}>Files</Text>
            </Pressable>

            <Pressable style={styles.sheetCancel} onPress={() => setSourceModalOpen(false)} disabled={uploading}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={previewModalOpen}
        transparent
        animationType="fade"
        onRequestClose={closePreview}
      >
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Preview</Text>

            {picked ? (
              isImage ? (
                <Image source={{ uri: picked.uri }} style={styles.preview} resizeMode="contain" />
              ) : (
                <View style={styles.filePreview}>
                  <Ionicons name="document-text-outline" size={34} color="#111827" />
                  <Text style={styles.fileName} numberOfLines={2}>
                    {picked.name}
                  </Text>
                  <Text style={styles.fileMeta}>{picked.mimeType}</Text>
                </View>
              )
            ) : null}

            {uploading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator />
                <Text style={styles.loadingText}>Scanning…</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <Pressable
                onPress={closePreview}
                disabled={uploading}
                style={[styles.actionBtn, styles.secondary]}
              >
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={uploadReceipt}
                disabled={uploading}
                style={[styles.actionBtn, styles.primary, uploading && styles.disabled]}
              >
                <Text style={styles.primaryText}>Upload & Scan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
});

export default UploadReceiptButton;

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

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 16,
  },

  sheet: { backgroundColor: "white", borderRadius: 12, padding: 14 },
  sheetTitle: { fontWeight: "800", fontSize: 16, marginBottom: 12 },
  sheetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    marginBottom: 10,
  },
  sheetBtnText: { fontSize: 14, fontWeight: "700", color: "#111827" },
  sheetCancel: { marginTop: 6, alignItems: "center", paddingVertical: 10 },
  sheetCancelText: { color: "#ff0000", fontWeight: "700" },

  card: { backgroundColor: "white", borderRadius: 12, padding: 14 },
  title: { fontWeight: "700", fontSize: 16, marginBottom: 10 },
  preview: { width: "100%", height: 360, backgroundColor: "#f3f4f6", borderRadius: 12 },

  filePreview: {
    width: "100%",
    height: 220,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    gap: 8,
  },
  fileName: { fontSize: 14, fontWeight: "700", color: "#111827", textAlign: "center" },
  fileMeta: { fontSize: 12, color: "#6B7280" },

  loadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 12 },
  loadingText: { fontSize: 14, color: "#111827" },

  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  primary: { backgroundColor: Colors.light.tint },
  secondary: { backgroundColor: "#E5E7EB" },
  disabled: { opacity: 0.7 },

  primaryText: { color: "white", fontWeight: "700" },
  secondaryText: { color: "#111827", fontWeight: "700" },
});