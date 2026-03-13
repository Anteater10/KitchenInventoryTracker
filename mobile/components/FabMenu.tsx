import React, { useRef, useState, useCallback, useEffect } from "react";
import { Pressable, View, StyleSheet, Text, BackHandler, AccessibilityInfo } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  runOnJS,
  type SharedValue,
} from "react-native-reanimated";
import { useRouter, usePathname } from "expo-router";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useInventory } from "@/context/inventory-context";
import { useToast } from "@/context/toast-context";
import { useOverlayPortal } from "@/components/OverlayPortal";
import CameraButton from "@/components/ui/Camera/CameraButton";
import type { CameraButtonHandle } from "@/components/ui/Camera/CameraButton";
import type { Item } from "@/types/item";
import { IconSymbol } from "@/components/ui/icon-symbol";

const FAB_SIZE = 56;
const BUBBLE_SIZE = 48;
const BUBBLE_OFFSET_Y = 70;
const BUBBLE_OFFSET_X = 50;
const LONG_PRESS_MS = 150;

const SPRING_CONFIG = {
  damping: 12,
  stiffness: 180,
  mass: 0.8,
};

// isHovering: 0 = none, 1 = barcode (up-left), 2 = receipt (up-right)
const SWIPE_UP_THRESHOLD = 30;

type FabMenuProps = {
  colorScheme: "light" | "dark";
};

export default function FabMenu({ colorScheme }: FabMenuProps) {
  const theme = Colors[colorScheme];
  const router = useRouter();
  const pathname = usePathname();
  const { activeHouseholdId } = useAuth();
  const { refreshInventory } = useInventory();
  const { showToast } = useToast();
  const { setOverlayContent } = useOverlayPortal();
  const cameraRef = useRef<CameraButtonHandle>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const progress = useSharedValue(0);
  const isHovering = useSharedValue(0);

  const fabRef = useRef<View>(null);
  const fabLayout = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const tapDebounce = useRef(false);

  // ── Handlers ──────────────────────────────────────────

  const navigateToManualAdd = useCallback(() => {
    if (tapDebounce.current) return;
    tapDebounce.current = true;
    router.push({ pathname: "/(tabs)/inventory", params: { add: "1" } });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTimeout(() => { tapDebounce.current = false; }, 300);
  }, [router]);

  const openMenu = useCallback(() => {
    setMenuOpen(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    AccessibilityInfo.announceForAccessibility("Camera menu opened");
    progress.value = withSpring(1, SPRING_CONFIG);
  }, [progress]);

  const closeMenu = useCallback(() => {
    progress.value = withTiming(0, { duration: 150 });
    isHovering.value = 0;
    setTimeout(() => {
      setMenuOpen(false);
      setOverlayContent(null);
    }, 160);
  }, [progress, isHovering, setOverlayContent]);

  const openCamera = useCallback((mode: "barcode" | "receipt") => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    closeMenu();
    setTimeout(() => {
      cameraRef.current?.openCamera(mode);
    }, 200);
  }, [closeMenu]);

  // ── Gestures ──────────────────────────────────────────

  const tap = Gesture.Tap()
    .maxDuration(LONG_PRESS_MS)
    .onEnd(() => {
      runOnJS(navigateToManualAdd)();
    });

  const pan = Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .onStart(() => {
      runOnJS(openMenu)();
    })
    .onUpdate((event) => {
      const dy = event.y - FAB_SIZE / 2;
      if (dy < -SWIPE_UP_THRESHOLD) {
        const dx = event.x - FAB_SIZE / 2;
        isHovering.value = dx < 0 ? 1 : 2; // 1 = barcode (left), 2 = receipt (right)
      } else {
        isHovering.value = 0;
      }
    })
    .onEnd(() => {
      if (isHovering.value === 1) {
        runOnJS(openCamera)("barcode");
      } else if (isHovering.value === 2) {
        runOnJS(openCamera)("receipt");
      } else {
        runOnJS(closeMenu)();
      }
    });

  const composed = Gesture.Exclusive(pan, tap);

  // ── Overlay content ───────────────────────────────────

  useEffect(() => {
    if (!menuOpen) return;

    setOverlayContent(
      <FabOverlay
        progress={progress}
        isHovering={isHovering}
        colorScheme={colorScheme}
        onBackdropPress={closeMenu}
      />,
    );
  }, [menuOpen, progress, isHovering, colorScheme, closeMenu, setOverlayContent]);

  // ── Android back button ───────────────────────────────

  useEffect(() => {
    if (!menuOpen) return;
    const handler = () => {
      closeMenu();
      return true;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", handler);
    return () => sub.remove();
  }, [menuOpen, closeMenu]);

  // ── Auto-dismiss on route change ──────────────────────

  useEffect(() => {
    if (menuOpen) {
      closeMenu();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // ── Animated FAB rotation ─────────────────────────────

  const fabAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` },
    ],
  }));

  // ── Accessibility ─────────────────────────────────────

  const handleAccessibilityAction = useCallback(
    (event: { nativeEvent: { actionName: string } }) => {
      if (event.nativeEvent.actionName === "openBarcode") {
        cameraRef.current?.openCamera("barcode");
      } else if (event.nativeEvent.actionName === "openReceipt") {
        cameraRef.current?.openCamera("receipt");
      }
    },
    [],
  );

  return (
    <>
      <GestureDetector gesture={composed}>
        <Animated.View style={styles.centerButtonWrap}>
          <View
            ref={fabRef}
            onLayout={(e) => {
              fabLayout.current = e.nativeEvent.layout;
            }}
            style={[
              styles.centerButtonOuter,
              colorScheme === "dark" && { backgroundColor: theme.background },
            ]}
            accessibilityLabel={
              menuOpen ? "Close quick-action menu" : "Add item. Hold for scanner."
            }
            accessibilityRole="button"
            accessibilityActions={[
              { name: "activate", label: "Add item manually" },
              { name: "openBarcode", label: "Open barcode scanner" },
              { name: "openReceipt", label: "Open receipt scanner" },
            ]}
            onAccessibilityAction={handleAccessibilityAction}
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
        </Animated.View>
      </GestureDetector>

      {activeHouseholdId != null && (
        <CameraButton
          ref={cameraRef}
          showPill={false}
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

// ── Overlay (backdrop + camera bubble) ──────────────────

type FabOverlayProps = {
  progress: SharedValue<number>;
  isHovering: SharedValue<number>;
  colorScheme: "light" | "dark";
  onBackdropPress: () => void;
};

function FabOverlay({
  progress,
  isHovering,
  colorScheme,
  onBackdropPress,
}: FabOverlayProps) {
  const theme = Colors[colorScheme];

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 0.35]),
  }));

  // Barcode bubble (up-left) — hover when isHovering === 1
  const barcodeBubbleStyle = useAnimatedStyle(() => {
    const translateY = interpolate(progress.value, [0, 1], [0, -BUBBLE_OFFSET_Y]);
    const translateX = interpolate(progress.value, [0, 1], [0, -BUBBLE_OFFSET_X]);
    const opacity = interpolate(progress.value, [0, 0.3, 1], [0, 0, 1]);
    const baseScale = interpolate(progress.value, [0, 0.5, 1], [0.3, 0.8, 1]);
    const isActive = isHovering.value === 1 ? 1 : 0;
    const hoverScale = interpolate(isActive, [0, 1], [1, 1.15]);
    return {
      transform: [{ translateX }, { translateY }, { scale: baseScale * hoverScale }],
      opacity,
    };
  });

  const barcodeBgStyle = useAnimatedStyle(() => {
    const isActive = isHovering.value === 1 ? 1 : 0;
    const r = interpolate(isActive, [0, 1], [0, 30]);
    return {
      backgroundColor: isActive > 0.5
        ? `rgb(${50 + r}, ${130 + r}, ${246})`
        : Colors.light.tint,
    };
  });

  // Receipt bubble (up-right) — hover when isHovering === 2
  const receiptBubbleStyle = useAnimatedStyle(() => {
    const translateY = interpolate(progress.value, [0, 1], [0, -BUBBLE_OFFSET_Y]);
    const translateX = interpolate(progress.value, [0, 1], [0, BUBBLE_OFFSET_X]);
    const opacity = interpolate(progress.value, [0, 0.3, 1], [0, 0, 1]);
    const baseScale = interpolate(progress.value, [0, 0.5, 1], [0.3, 0.8, 1]);
    const isActive = isHovering.value === 2 ? 1 : 0;
    const hoverScale = interpolate(isActive, [0, 1], [1, 1.15]);
    return {
      transform: [{ translateX }, { translateY }, { scale: baseScale * hoverScale }],
      opacity,
    };
  });

  const receiptBgStyle = useAnimatedStyle(() => {
    const isActive = isHovering.value === 2 ? 1 : 0;
    const r = interpolate(isActive, [0, 1], [0, 30]);
    return {
      backgroundColor: isActive > 0.5
        ? `rgb(${50 + r}, ${130 + r}, ${246})`
        : Colors.light.tint,
    };
  });

  return (
    <>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onBackdropPress}
        accessibilityLabel="Close menu"
        accessibilityRole="button"
      >
        <Animated.View style={[styles.backdrop, backdropStyle]} />
      </Pressable>

      <View style={styles.bubbleAnchor} pointerEvents="box-none">
        <Animated.View style={[styles.bubblePosition, barcodeBubbleStyle]}>
          <Animated.View style={[styles.bubbleCircle, barcodeBgStyle]}>
            <Ionicons name="barcode-outline" size={22} color="#fff" />
          </Animated.View>
          <Text style={[styles.bubbleLabel, { color: theme.text }]}>Barcode</Text>
        </Animated.View>

        <Animated.View style={[styles.bubblePosition, receiptBubbleStyle]}>
          <Animated.View style={[styles.bubbleCircle, receiptBgStyle]}>
            <Ionicons name="receipt-outline" size={22} color="#fff" />
          </Animated.View>
          <Text style={[styles.bubbleLabel, { color: theme.text }]}>Receipt</Text>
        </Animated.View>
      </View>
    </>
  );
}

// ── Styles ──────────────────────────────────────────────

const styles = StyleSheet.create({
  centerButtonWrap: {
    position: "absolute",
    left: "50%",
    transform: [{ translateX: -(FAB_SIZE / 2) }],
    top: -10,
    width: FAB_SIZE,
    height: FAB_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  centerButtonOuter: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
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
    width: FAB_SIZE - 6,
    height: FAB_SIZE - 6,
    borderRadius: (FAB_SIZE - 6) / 2,
    alignItems: "center",
    justifyContent: "center",
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
  },

  bubbleAnchor: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 70,
  },

  bubblePosition: {
    position: "absolute",
    alignItems: "center",
    gap: 6,
  },

  bubbleCircle: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  bubbleLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});
