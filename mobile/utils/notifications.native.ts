import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Item } from "@/types/item";
import { Platform } from "react-native";

const KEY = (itemId: string) => `notif_ids:${itemId}`;

export async function initializeNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

function atNineAM(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0);
}

function addDays(d: Date, delta: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + delta);
  return x;
}

export async function cancelItemNotifications(itemId: string) {
  const raw = await AsyncStorage.getItem(KEY(itemId));
  if (!raw) return;
  try {
    const ids: string[] = JSON.parse(raw);
    await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
    await AsyncStorage.removeItem(KEY(itemId));
  } catch (e) {
    console.error("Failed to cancel notifications:", e);
  }
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.status !== "granted") {
    const req = await Notifications.requestPermissionsAsync();
    return req.status === "granted";
  }
  return true;
}

export async function scheduleNotificationsForItem(item: Item) {
  if (!item.expiration_date) return;
  
  const ok = await ensureNotificationPermissions();
  if (!ok) return;

  await cancelItemNotifications(item.id);

  const exp = new Date(item.expiration_date);
  if (isNaN(exp.getTime())) return;

  const now = new Date();
  const triggers = [
    { when: atNineAM(addDays(exp, -7)), title: "Expiring soon", body: `${item.name} expires in 1 week.` },
    { when: atNineAM(addDays(exp, -3)), title: "Expiring very soon", body: `${item.name} expires in 3 days.` },
    { when: atNineAM(exp), title: "Expires today", body: `${item.name} expires today.` },
  ].filter((t) => t.when.getTime() > now.getTime());

  const ids: string[] = [];
  for (const t of triggers) {
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: t.title, body: t.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: t.when,
      },
    });
    ids.push(id);
  }
  await AsyncStorage.setItem(KEY(item.id), JSON.stringify(ids));
}
