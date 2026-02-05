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

import { Stack } from "expo-router";
import { useEffect } from "react";
import { InventoryProvider } from "@/context/inventory-context";
import { initializeNotifications } from "@/utils/notifications";

export default function RootLayout() {
  useEffect(() => {
    // This calls the real setup on Mobile and a "do-nothing" stub on Web/Server
    initializeNotifications();
  }, []);

  return (
    <InventoryProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </InventoryProvider>
  );
}
