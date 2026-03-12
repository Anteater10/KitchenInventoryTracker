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
                </ToastProvider>
              </InventoryProvider>
            </SettingsProvider>
          </AuthProvider>
        </OverlayPortalProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
