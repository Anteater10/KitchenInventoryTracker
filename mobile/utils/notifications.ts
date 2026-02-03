import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Item } from "@/types/item";

const KEY = (itemId: string) => `notif_ids:${itemId}`;

function atNineAM(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0);
}

function addDays(d: Date, delta: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + delta);
  return x;
}

async function storeIds(itemId: string, ids: string[]) {
  await AsyncStorage.setItem(KEY(itemId), JSON.stringify(ids));
}

export async function cancelItemNotifications(itemId: string) {
  const raw = await AsyncStorage.getItem(KEY(itemId));
  if (!raw) return;

  const ids: string[] = JSON.parse(raw);
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  await AsyncStorage.removeItem(KEY(itemId));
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
  // no expiration => nothing to schedule
  if (!item.expiration_date) return;

  const ok = await ensureNotificationPermissions();
  if (!ok) return;

  // always reschedule cleanly
  await cancelItemNotifications(item.id);

  const exp = new Date(item.expiration_date);
  if (isNaN(exp.getTime())) return;

  const now = new Date();

  const triggers = [
    {
      when: atNineAM(addDays(exp, -7)),
      title: "Expiring soon",
      body: `${item.name} expires in 1 week.`,
    },
    {
      when: atNineAM(addDays(exp, -3)),
      title: "Expiring very soon",
      body: `${item.name} expires in 3 days.`,
    },
    {
      when: atNineAM(exp),
      title: "Expires today",
      body: `${item.name} expires today.`,
    },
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

  await storeIds(item.id, ids);
}