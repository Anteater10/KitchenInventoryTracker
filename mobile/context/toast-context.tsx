import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Animated, Easing, Modal, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

type ToastType = "success" | "error" | "info";

type ToastState = {
  id: number;
  message: string;
  type: ToastType;
} | null;

type ToastContextValue = {
  showToast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TOAST_DURATION_MS = 2500;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const [visible, setVisible] = useState(false);
  const opacity = useState(new Animated.Value(0))[0];
  const translateY = useState(new Animated.Value(20))[0];

  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const isDark = colorScheme === "dark";

  const showToast = useCallback((message: string, type: ToastType = "success") => {
    if (!message.trim()) return;
    const id = Date.now();
    setToast({ id, message: message.trim(), type });
    setVisible(true);
    // Fire a small haptic pulse to reinforce the confirmation.
    const style =
      type === "success"
        ? Haptics.NotificationFeedbackType.Success
        : type === "error"
          ? Haptics.NotificationFeedbackType.Error
          : Haptics.NotificationFeedbackType.Warning;
    void Haptics.notificationAsync(style).catch(() => {});
  }, []);

  useEffect(() => {
    if (!visible || !toast) return;

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();

    const timeout = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 20,
          duration: 160,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setVisible(false);
        setToast(null);
      });
    }, TOAST_DURATION_MS);

    return () => clearTimeout(timeout);
  }, [visible, toast, opacity, translateY]);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <Modal
          visible={!!toast}
          transparent
          animationType="none"
          statusBarTranslucent
          onRequestClose={() => {}}
        >
          <View style={styles.modalOverlay} pointerEvents="none">
            <Animated.View
              style={[
                styles.container,
                {
                  opacity,
                  transform: [{ translateY }],
                },
              ]}
            >
              <View
                style={[
                  styles.toast,
                  (() => {
                    const bg =
                      toast.type === "success"
                        ? "rgba(34,197,94,0.97)" // green
                        : toast.type === "error"
                          ? "rgba(239,68,68,0.97)" // red
                          : isDark
                            ? "rgba(37,99,235,0.98)"
                            : theme.tint;
                    const border =
                      toast.type === "success"
                        ? "#16a34a"
                        : toast.type === "error"
                          ? "#dc2626"
                          : theme.tint;
                    return {
                      backgroundColor: bg,
                      borderColor: border,
                      shadowColor: isDark ? "#000" : "#000",
                    };
                  })(),
                ]}
              >
                <Text style={styles.toastText}>
                  {toast.message}
                </Text>
              </View>
            </Animated.View>
          </View>
        </Modal>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    paddingBottom: 110,
    paddingHorizontal: 24,
  },
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  toast: {
    maxWidth: 480,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderWidth: 1,
    // backgroundColor, borderColor, shadowColor are set dynamically
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  toastText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
  },
});

