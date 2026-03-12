import React, { useRef, useState, useCallback } from "react";
import {
  Pressable,
  View,
  Modal,
  StyleSheet,
  Animated,
  Text,
} from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useAuth } from "@/context/auth-context";
import { useInventory } from "@/context/inventory-context";
import { useToast } from "@/context/toast-context";
import CameraButton from "@/components/ui/Camera/CameraButton";
import type { CameraButtonHandle } from "@/components/ui/Camera/CameraButton";
import type { CameraMode } from "@/components/ui/Camera/CameraButton";
import type { Item } from "@/types/item";
import { IconSymbol } from "@/components/ui/icon-symbol";

const ADD_BTN_SIZE = 56;

type FabMenuProps = {
  colorScheme: "light" | "dark";
};

export default function FabMenu({ colorScheme }: FabMenuProps) {
  const theme = Colors[colorScheme];
  const router = useRouter();
  const { activeHouseholdId } = useAuth();
  const { refreshInventory } = useInventory();
  const { showToast } = useToast();
  const cameraRef = useRef<CameraButtonHandle>(null);

  const [fabOpen, setFabOpen] = useState(false);
  const subButtonOpacity = useRef(new Animated.Value(0)).current;

  const openFabMenu = useCallback(() => {
    setFabOpen(true);
    Animated.spring(subButtonOpacity, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [subButtonOpacity]);

  const closeFabMenu = useCallback(() => {
    Animated.timing(subButtonOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(() => setFabOpen(false));
  }, [subButtonOpacity]);

  const handleTap = useCallback(() => {
    router.push({
      pathname: "/(tabs)/inventory",
      params: { add: "1" },
    });
  }, [router]);

  const handleLongPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    openFabMenu();
  }, [openFabMenu]);

  const handleScanOption = useCallback(
    (mode: CameraMode) => {
      closeFabMenu();
      setTimeout(() => {
        cameraRef.current?.openCamera(mode);
      }, 100);
    },
    [closeFabMenu],
  );

  return (
    <>
      {/* FAB Button */}
      <Pressable
        onPress={handleTap}
        onLongPress={handleLongPress}
        delayLongPress={350}
        hitSlop={14}
        style={styles.centerButtonWrap}
      >
        <View
          style={[
            styles.centerButtonOuter,
            colorScheme === "dark" && { backgroundColor: theme.background },
          ]}
        >
          <View
            style={[
              styles.centerButtonInner,
              { backgroundColor: Colors.light.tint },
            ]}
          >
            <IconSymbol
              size={28}
              name="plus"
              color={colorScheme === "dark" ? "#fff" : theme.background}
            />
          </View>
        </View>
      </Pressable>

      {/* FAB Overlay Modal */}
      <Modal
        visible={fabOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={closeFabMenu}
      >
        {/* Dismiss backdrop — full screen */}
        <Pressable style={styles.backdrop} onPress={closeFabMenu} />

        {/* Sub-buttons positioned above the FAB */}
        <View style={styles.subButtonsContainer} pointerEvents="box-none">
          <Animated.View
            style={[styles.subButtonsRow, { opacity: subButtonOpacity }]}
            pointerEvents="box-none"
          >
            {/* Receipt sub-button */}
            <Pressable
              style={styles.subButtonWrapper}
              onPress={() => handleScanOption("receipt")}
            >
              <View
                style={[
                  styles.subButtonCircle,
                  { backgroundColor: Colors.light.tint },
                ]}
              >
                <Ionicons name="receipt-outline" size={22} color="#fff" />
              </View>
              <Text style={[styles.subButtonLabel, { color: theme.text }]}>
                Receipt
              </Text>
            </Pressable>

            {/* Barcode sub-button */}
            <Pressable
              style={styles.subButtonWrapper}
              onPress={() => handleScanOption("barcode")}
            >
              <View
                style={[
                  styles.subButtonCircle,
                  { backgroundColor: Colors.light.tint },
                ]}
              >
                <Ionicons name="barcode-outline" size={22} color="#fff" />
              </View>
              <Text style={[styles.subButtonLabel, { color: theme.text }]}>
                Barcode
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>

      {/* CameraButton instance — only mount when activeHouseholdId is available */}
      {activeHouseholdId != null && (
        <CameraButton
          ref={cameraRef}
          householdId={activeHouseholdId}
          onSuccess={() => {}}
          onError={(msg) => showToast(msg, "error")}
          onPrefillItem={() => {}}
          onItemsAdded={(_items: Item[]) => {
            void refreshInventory();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  centerButtonWrap: {
    position: "absolute",
    left: "50%",
    transform: [{ translateX: -(ADD_BTN_SIZE / 2) }],
    top: -10,
    width: ADD_BTN_SIZE,
    height: ADD_BTN_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  centerButtonOuter: {
    width: ADD_BTN_SIZE,
    height: ADD_BTN_SIZE,
    borderRadius: ADD_BTN_SIZE / 2,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  centerButtonInner: {
    width: ADD_BTN_SIZE - 6,
    height: ADD_BTN_SIZE - 6,
    borderRadius: (ADD_BTN_SIZE - 6) / 2,
    alignItems: "center",
    justifyContent: "center",
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
  },

  subButtonsContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 100,
  },

  subButtonsRow: {
    flexDirection: "row",
    gap: 32,
    alignItems: "flex-end",
  },

  subButtonWrapper: {
    alignItems: "center",
    gap: 6,
  },

  subButtonCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  subButtonLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});
