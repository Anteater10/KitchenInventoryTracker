import { View, Pressable, Text, Image } from "react-native";
import { useState, useRef } from "react";
import { CameraView } from "expo-camera";
import { API_BASE_URL } from "@/context/inventory-context";
import { useAuth } from "@/context/auth-context";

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
      onSuccess(data);
    } catch (e: any) {
      onError(e?.message ?? "Upload failed");
    }
  };

  if (preview) {
    return (
      <View style={{ flex: 1 }}>
        <Image source={{ uri: preview }} style={{ flex: 1 }} />
        <Pressable onPress={upload}>
          <Text>Upload</Text>
        </Pressable>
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