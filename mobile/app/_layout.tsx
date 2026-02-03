// 
import { Stack } from "expo-router";
import { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { InventoryProvider } from "@/context/inventory-context";

// Foreground behavior (shows banner while app is open)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,      // legacy / iOS compatibility
    shouldShowBanner: true,     // NEW (required)
    shouldShowList: true,       // NEW (required)
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  useEffect(() => {
    // Android notification channel
    if (Platform.OS === "android") {
      Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
  }, []);

  return (
    <InventoryProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </InventoryProvider>
  );
}
