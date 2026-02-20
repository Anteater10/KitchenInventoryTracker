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
import { initializeNotifications, weeklySummaryNotification } from "@/utils/notifications";
import { useAuth } from "@/context/auth-context";
import React from "react";

function RootLayoutInner() {
  const router = useRouter();
  const { session, loading, activeHouseholdId } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace("/(auth)/login");
      return;
    }
    if (!activeHouseholdId) {
      router.replace("/(auth)/household");
    }
  }, [session, loading, activeHouseholdId, router]);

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
        <InventoryProvider>
          <RootLayoutInner />
        </InventoryProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
