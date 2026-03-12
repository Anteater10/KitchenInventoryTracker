// mobile/app/_layout.tsx
if (typeof localStorage === "undefined" || localStorage === null) {
  global.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    length: 0,
    key: () => null,
  } as any;
}

import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { Modal, Pressable, StyleSheet, Text, View, useColorScheme } from "react-native";
import { AuthProvider } from "@/context/auth-context";
import { InventoryProvider } from "@/context/inventory-context";
import { SettingsProvider } from "@/context/settings-context";
import { initializeNotifications, weeklySummaryNotification } from "@/utils/notifications";
import { useAuth } from "@/context/auth-context";
import { ToastProvider } from "@/context/toast-context";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import * as Notifications from "expo-notifications";
import { addNotificationToHistory } from "@/utils/notification-history";
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { OverlayPortalProvider } from "@/components/OverlayPortal";

function RootLayoutInner() {
  const router = useRouter();
  const segments = useSegments();
  const { session, loading, isPasswordRecovery } = useAuth();

  useEffect(() => {
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      void addNotificationToHistory(response.notification);
      const data = response.notification.request.content.data;
      if (data?.type === "weekly_summary") {
        router.replace("/(tabs)");
      }
    });

    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      void addNotificationToHistory(notification);
    });

    return () => {
      responseSub.remove();
      receivedSub.remove();
    };
  }, [router]);

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === "(auth)";

    if (!session) {
      // Unauthenticated users can only stay on auth screens.
      if (!inAuthGroup) router.replace("/(auth)/login");
      return;
    }

    // Password recovery — send to reset screen instead of main app
    if (isPasswordRecovery) {
      router.replace("/(auth)/reset-password");
      return;
    }

    // Authenticated users should not stay on auth screens.
    if (inAuthGroup) router.replace("/(tabs)");
  }, [session, loading, segments, router, isPasswordRecovery]);

  return <Stack screenOptions={{ headerShown: false }} />;
}

function SessionExpiredOverlay() {
  const { sessionExpired, acknowledgeSessionExpiry } = useAuth();
  const scheme = useColorScheme() ?? "light";
  const dark = scheme === "dark";

  if (!sessionExpired) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={expiredStyles.overlay}>
        <View
          style={[
            expiredStyles.card,
            { backgroundColor: dark ? "#1A1A1A" : "#FFFFFF" },
          ]}
        >
          <Text
            style={[expiredStyles.title, { color: dark ? "#F5F5F5" : "#0F0F0F" }]}
          >
            Session Expired
          </Text>
          <Text
            style={[expiredStyles.message, { color: dark ? "#A3A3A3" : "#6B7280" }]}
          >
            Your session has expired. Please log in again to continue.
          </Text>
          <Pressable
            style={({ pressed }) => [
              expiredStyles.button,
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => void acknowledgeSessionExpiry()}
          >
            <Text style={expiredStyles.buttonText}>Log in again</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const expiredStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  card: {
    width: "100%",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  button: {
    backgroundColor: "#2563EB",
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 14,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
});

export default function RootLayout() {
  useEffect(() => {
    (async () => {
      try {
        await initializeNotifications();
        await weeklySummaryNotification();
        console.log("weeklySummaryNotification scheduled");
      } catch (e) {
        console.log("notification init failed", e);
      }
    })();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <OverlayPortalProvider>
          <AuthProvider>
            <SettingsProvider>
              <InventoryProvider>
                <ToastProvider>
                  <RootLayoutInner />
                  <SessionExpiredOverlay />
                </ToastProvider>
              </InventoryProvider>
            </SettingsProvider>
          </AuthProvider>
        </OverlayPortalProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
