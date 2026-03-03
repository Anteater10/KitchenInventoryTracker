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

import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { AuthProvider } from "@/context/auth-context";
import { InventoryProvider } from "@/context/inventory-context";
import { SettingsProvider } from "@/context/settings-context";
import { initializeNotifications, weeklySummaryNotification } from "@/utils/notifications";
import { useAuth } from "@/context/auth-context";
import { ToastProvider } from "@/context/toast-context";
import * as Notifications from "expo-notifications";

function RootLayoutInner() {
  const router = useRouter();
  const { session, loading } = useAuth();

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.type === "weekly_summary") {
        // router.replace avoids pushing a duplicate screen onto the stack
        router.replace("/(tabs)");
      }
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (loading) return;

    // not logged in, go to login page
    if (!session) {
      router.replace("/(auth)/login");
      return;
    }

    // logged in: go to home (tabs); user can open Household tab if needed
    router.replace("/(tabs)");
  }, [session, loading]);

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

  const { GestureHandlerRootView } = require('react-native-gesture-handler');
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <SettingsProvider>
          <InventoryProvider>
            <ToastProvider>
              <RootLayoutInner />
            </ToastProvider>
          </InventoryProvider>
        </SettingsProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
