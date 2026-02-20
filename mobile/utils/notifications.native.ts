// mobile/utils/notifications.native.ts
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Item } from "@/types/item";
import { Platform } from "react-native";

const KEY = (itemId: string) => `notif_ids:${itemId}`;

// DEV-only: for testing notifications without waiting until 9am.
// In production, notifications will schedule at 9:00 AM local time.
const DEV_TEST_DELAY_SECONDS = 10;

export async function initializeNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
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

function addDays(d: Date, delta: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + delta);
  return x;
}

/** 9:00 AM on the given date (local time). */
function at9am(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0);
}

/**
 * Pure helper: returns the two reminder candidates (7 days and 3 days before expiration at 9 AM).
 * Used by scheduleNotificationsForItem; exported for unit tests.
 */
export function getExpirationReminderCandidates(item: {
  name: string;
  expiration_date: string | null;
}): { when: Date; title: string; body: string }[] {
  if (!item.expiration_date) return [];
  const exp = new Date(item.expiration_date);
  if (isNaN(exp.getTime())) return [];
  return [
    {
      when: at9am(addDays(exp, -7)),
      title: "Expiring soon",
      body: `${item.name} expires in 7 days.`,
    },
    {
      when: at9am(addDays(exp, -3)),
      title: "Expiring very soon",
      body: `${item.name} expires in 3 days.`,
    },
  ];
}

// Use dev-time override for quick testing, otherwise schedule at 9:00 AM.
function notificationTime(base: Date) {
  if (__DEV__) {
    return new Date(Date.now() + DEV_TEST_DELAY_SECONDS * 1000);
  }
  return at9am(base);
}

export async function cancelItemNotifications(itemId: string) {
  const raw = await AsyncStorage.getItem(KEY(itemId));
  if (!raw) return;

  try {
    const ids: string[] = JSON.parse(raw);
    await Promise.all(
      ids.map((id) => Notifications.cancelScheduledNotificationAsync(id))
    );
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

/**
 * Schedules TWO notifications for items nearing expiration (Issue #22):
 * - 7 days before expiration @ 9:00 AM (or DEV delay)
 * - 3 days before expiration @ 9:00 AM (or DEV delay)
 *
 * Also cancels any previously scheduled notifications for this item first.
 */
export async function scheduleNotificationsForItem(item: Item) {
  if (!item.expiration_date) return;

  const ok = await ensureNotificationPermissions();
  if (!ok) return;

  // remove previously scheduled notifications for this item
  await cancelItemNotifications(item.id);

  const candidates = getExpirationReminderCandidates(item).map((c) => ({
    ...c,
    when: notificationTime(c.when),
  }));

  const now = new Date();
  // only schedule future notifications
  const triggers = candidates.filter((t) => t.when.getTime() > now.getTime());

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

function weeklyTrigger(): Notifications.NotificationTriggerInput {
  // if (__DEV__) {
  //   return {
  //     type: Notifications.SchedulableTriggerInputTypes.DATE,
  //     date: new Date(Date.now() + DEV_TEST_DELAY_SECONDS * 1000),
  //   };
  // }

  // Prod: Sunday @7PM (local)
  return {
    type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
    weekday: 1,
    hour: 19,
    minute: 0,
    repeats: true,
  };
}

/**
 * Schedules a weekly notif on Sundays @7PM
 *
 */
export async function weeklySummaryNotification() {
  const ok = await ensureNotificationPermissions();
  if (!ok) return;

  const storageKey = "weekly-summary-notif-id";
  const existingId = await AsyncStorage.getItem(storageKey);
  if (existingId) {
    await Notifications.cancelScheduledNotificationAsync(existingId);
  }

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "KIT Weekly Check-in",
      body: "It’s Sunday! Check your weekly KIT report.",
    },
    trigger: weeklyTrigger(),
  });

  await AsyncStorage.setItem(storageKey, id);
}