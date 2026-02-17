// mobile/utils/notifications.native.ts
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Item } from "@/types/item";
import { Platform } from "react-native";

const KEY = (itemId: string) => `notif_ids:${itemId}`;

// DEV-only: for testing notifications without waiting until 9am.
// In production, notifications will schedule at 9:00 AM local time.
const DEV_TEST_DELAY_SECONDS = 10;
// const WEEKLY_KEY = "weekly_notif_id:sunday_7pm";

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
  // const ok = await ensureNotificationPermissions();
  // if (!ok) return;
  // await scheduleWeeklySunday7pmReminder();
}

function addDays(d: Date, delta: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + delta);
  return x;
}

// Use dev-time override for quick testing, otherwise schedule at 9:00 AM.
function notificationTime(base: Date) {
  if (__DEV__) {
    return new Date(Date.now() + DEV_TEST_DELAY_SECONDS * 1000);
  }
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 9, 0, 0);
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

  const exp = new Date(item.expiration_date);
  if (isNaN(exp.getTime())) return;

  const now = new Date();

  const candidates = [
    {
      when: notificationTime(addDays(exp, -7)),
      title: "Expiring soon",
      body: `${item.name} expires in 7 days.`,
    },
    {
      when: notificationTime(addDays(exp, -3)),
      title: "Expiring very soon",
      body: `${item.name} expires in 3 days.`,
    },
  ];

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

// /** Cancels the weekly reminder (if scheduled). */
// export async function cancelWeeklyReminder() {
//   const existing = await AsyncStorage.getItem(WEEKLY_KEY);
//   if (existing) {
//     try {
//       await Notifications.cancelScheduledNotificationAsync(existing);
//     } catch (e) {
//       console.warn("Failed to cancel weekly reminder:", e);
//     }
//     await AsyncStorage.removeItem(WEEKLY_KEY);
//   }
// }

// /**
//  * Schedules a repeating weekly local notification:
//  * Every Sunday at 7:00 PM (device local time).
//  *
//  * DEV TIP (optional): if you want to test quickly, switch the trigger below to:
//  *   { type: "timeInterval", seconds: 15, repeats: true }
//  */
// export async function scheduleWeeklySunday7pmReminder() {
//   await cancelWeeklyReminder();

//   // const trigger: Notifications.NotificationTriggerInput = __DEV__
//   // ? ({ seconds: 15, repeats: true } as Notifications.NotificationTriggerInput) // timeInterval
//   // : ({ weekday: 1, hour: 19, minute: 0, repeats: true } as Notifications.NotificationTriggerInput); // calendar (Sun 7pm)

//   const trigger: Notifications.NotificationTriggerInput = __DEV__
//   ? ({ seconds: 15, repeats: true } as Notifications.NotificationTriggerInput) // timeInterval
//   : ({ weekday: 1, hour: 19, minute: 0, repeats: true } as Notifications.NotificationTriggerInput); // calendar

//   const id = await Notifications.scheduleNotificationAsync({
//     content: {
//       title: "KIT Weekly Check-in",
//       body: "It’s Sunday — review your inventory and remove anything expired.",
//       sound: "defautl",
//     },
//     trigger,
//   });

//   await AsyncStorage.setItem(WEEKLY_KEY, id);
//   return id;
// }

/**
 * Schedules a weekly notif on Sundays @7 PM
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
      body: "It’s Sunday — review your inventory and remove anything expired.",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
      weekday: 1,
      hour: 19,
      minute: 0,
      repeats: true,
    },
  });

  await AsyncStorage.setItem(storageKey, id);
}