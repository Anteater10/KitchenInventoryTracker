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
import React from "react";

function RootLayoutInner() {
  const router = useRouter();
  const { session, loading, activeHouseholdId } = useAuth();

  useEffect(() => {
    if (loading) return;

    // not logged in, go to login page
    if (!session) {
      router.replace("/(auth)/login");
      return;
    }

    // logged in with no household, so you go to household screen
    if (!activeHouseholdId) {
      router.replace("/(tabs)/household");
      return;
    }

    // logged in with household, so home page
    router.replace("/(tabs)/");
  }, [session, loading, activeHouseholdId]);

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
            <RootLayoutInner />
          </InventoryProvider>
        </SettingsProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
