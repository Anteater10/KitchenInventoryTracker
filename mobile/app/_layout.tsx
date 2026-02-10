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
import { initializeNotifications } from "@/utils/notifications";
import { useAuth } from "@/context/auth-context";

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
    // This calls the real setup on Mobile and a "do-nothing" stub on Web/Server
    initializeNotifications();
  }, []);

  return (
    <AuthProvider>
      <InventoryProvider>
        <RootLayoutInner />
      </InventoryProvider>
    </AuthProvider>
  );
}
