import React, { useRef, useState, useCallback } from "react";
import { Pressable, View, Modal, StyleSheet, Text } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
} from "react-native-reanimated";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useInventory } from "@/context/inventory-context";
import { useToast } from "@/context/toast-context";
import CameraButton from "@/components/ui/Camera/CameraButton";
import type { CameraButtonHandle } from "@/components/ui/Camera/CameraButton";
import type { CameraMode } from "@/components/ui/Camera/CameraButton";
import type { Item } from "@/types/item";
import { IconSymbol } from "@/components/ui/icon-symbol";

const ADD_BTN_SIZE = 56;
const SUB_BTN_SIZE = 48;

const SPRING_CONFIG = {
  damping: 12,
  stiffness: 180,
  mass: 0.8,
};

type FabMenuProps = {
  colorScheme: "light" | "dark";
};

type SubButtonConfig = {
  label: string;
  accessibilityLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  offset: number; // vertical offset from FAB
  delay: number; // stagger delay in ms
};

const SUB_BUTTONS: SubButtonConfig[] = [
  {
    label: "Manual Add",
    accessibilityLabel: "Manual Add — open form to add item manually",
    icon: "create-outline",
    offset: 80,
    delay: 0,
  },
  {
    label: "Scan Receipt",
    accessibilityLabel: "Scan Receipt — open camera to scan a receipt",
    icon: "receipt-outline",
    offset: 150,
    delay: 30,
  },
  {
    label: "Scan Barcode",
    accessibilityLabel: "Scan Barcode — open camera to scan a barcode",
    icon: "barcode-outline",
    offset: 220,
    delay: 60,
  },
];

export default function FabMenu({ colorScheme }: FabMenuProps) {
  const theme = Colors[colorScheme];
  const router = useRouter();
  const { activeHouseholdId } = useAuth();
  const { refreshInventory } = useInventory();
  const { showToast } = useToast();
  const cameraRef = useRef<CameraButtonHandle>(null);

  const [fabOpen, setFabOpen] = useState(false);
  const progress = useSharedValue(0);

  const openFabMenu = useCallback(() => {
    setFabOpen(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    progress.value = withSpring(1, SPRING_CONFIG);
  }, [progress]);

  const closeFabMenu = useCallback(() => {
    progress.value = withTiming(0, { duration: 150 });
    // Delay state change until animation completes
    setTimeout(() => setFabOpen(false), 160);
  }, [progress]);

  const handleTap = useCallback(() => {
    if (fabOpen) {
      closeFabMenu();
    } else {
      openFabMenu();
    }
  }, [fabOpen, openFabMenu, closeFabMenu]);

  const handleManualAdd = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    closeFabMenu();
    setTimeout(() => {
      router.push({
        pathname: "/(tabs)/inventory",
        params: { add: "1" },
      });
    }, 100);
  }, [closeFabMenu, router]);

  const handleScanOption = useCallback(
    (mode: CameraMode) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      closeFabMenu();
      setTimeout(() => {
        cameraRef.current?.openCamera(mode);
      }, 100);
    },
    [closeFabMenu],
  );

  const handleOptionPress = useCallback(
    (index: number) => {
      switch (index) {
        case 0:
          handleManualAdd();
          break;
        case 1:
          handleScanOption("receipt");
          break;
        case 2:
          handleScanOption("barcode");
          break;
      }
    },
    [handleManualAdd, handleScanOption],
  );

  // Animated style for FAB rotation (+ rotates to ×)
  const fabAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` },
    ],
  }));

  // Animated style for backdrop opacity
  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 0.35]),
  }));

  return (
    <>
      {/* FAB Button */}
      <Pressable
        onPress={handleTap}
        hitSlop={14}
        style={styles.centerButtonWrap}
        accessibilityLabel={fabOpen ? "Close quick-action menu" : "Open quick-action menu"}
        accessibilityRole="button"
      >
        <View
          style={[
            styles.centerButtonOuter,
            colorScheme === "dark" && { backgroundColor: theme.background },
          ]}
        >
          <Animated.View
            style={[
              styles.centerButtonInner,
              { backgroundColor: Colors.light.tint },
              fabAnimatedStyle,
            ]}
          >
            <IconSymbol
              size={28}
              name="plus"
              color={colorScheme === "dark" ? "#fff" : theme.background}
            />
          </Animated.View>
        </View>
      </Pressable>

      {/* FAB Overlay Modal */}
      <Modal
        visible={fabOpen}
        transparent={true}
        animationType="none"
        onRequestClose={closeFabMenu}
      >
        {/* Animated backdrop */}
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFabMenu}>
          <Animated.View
            style={[styles.backdrop, backdropAnimatedStyle]}
          />
        </Pressable>

        {/* Sub-buttons fanning out above the FAB */}
        <View style={styles.subButtonsContainer} pointerEvents="box-none">
          {SUB_BUTTONS.map((btn, index) => (
            <SubButton
              key={btn.label}
              config={btn}
              index={index}
              progress={progress}
              colorScheme={colorScheme}
              onPress={() => handleOptionPress(index)}
            />
          ))}
        </View>
      </Modal>

      {/* CameraButton instance */}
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

type SubButtonProps = {
  config: SubButtonConfig;
  index: number;
  progress: Animated.SharedValue<number>;
  colorScheme: "light" | "dark";
  onPress: () => void;
};

function SubButton({
  config,
  progress,
  colorScheme,
  onPress,
}: SubButtonProps) {
  const theme = Colors[colorScheme];

  const animatedStyle = useAnimatedStyle(() => {
    const translateY = interpolate(progress.value, [0, 1], [0, -config.offset]);
    const opacity = interpolate(progress.value, [0, 0.3, 1], [0, 0, 1]);
    const scale = interpolate(progress.value, [0, 0.5, 1], [0.3, 0.8, 1]);

    return {
      transform: [{ translateY }, { scale }],
      opacity,
    };
  });

  return (
    <Animated.View style={[styles.subButtonPosition, animatedStyle]}>
      <Pressable
        style={styles.subButtonWrapper}
        onPress={onPress}
        accessibilityLabel={config.accessibilityLabel}
        accessibilityRole="button"
      >
        <View
          style={[
            styles.subButtonCircle,
            { backgroundColor: Colors.light.tint },
          ]}
        >
          <Ionicons name={config.icon} size={22} color="#fff" />
        </View>
        <Text style={[styles.subButtonLabel, { color: theme.text }]}>
          {config.label}
        </Text>
      </Pressable>
    </Animated.View>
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
    backgroundColor: "#000",
  },

  subButtonsContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    alignItems: "center",
    // Position buttons relative to the FAB location at the bottom
    paddingBottom: 70,
  },

  subButtonPosition: {
    position: "absolute",
    bottom: 70,
    alignItems: "center",
  },

  subButtonWrapper: {
    alignItems: "center",
    gap: 6,
  },

  subButtonCircle: {
    width: SUB_BTN_SIZE,
    height: SUB_BTN_SIZE,
    borderRadius: SUB_BTN_SIZE / 2,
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
