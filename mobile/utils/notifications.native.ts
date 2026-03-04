// mobile/utils/notifications.native.ts
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Item } from "@/types/item";
import { Platform } from "react-native";
import {
  getWarningBuffer,
  getNotificationsEnabled,
  getNotificationTime,
  DEFAULT_WARNING_BUFFER,
  DEFAULT_NOTIFICATION_TIME,
} from "@/utils/settingsStorage";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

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

function normalizeToMidnight(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseTimeToHoursMinutes(time: string): { hours: number; minutes: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) {
    return { hours: 9, minutes: 0 };
  }
  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return { hours: 9, minutes: 0 };
  }
  return { hours, minutes };
}

function applyTimeOfDay(base: Date, time: string): Date {
  const { hours, minutes } = parseTimeToHoursMinutes(time);
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    hours,
    minutes,
    0,
    0,
  );
}

/**
 * Pure helper: returns a single reminder candidate based on the warning buffer.
 *
 * Rules:
 * - withinWarning window is 1 <= daysLeft <= warningBuffer
 * - If today is outside the window, schedule for the day the item ENTERS the window:
 *     triggerDay = expirationDate - warningBufferDays
 * - If already inside the window, schedule for the next notificationTime occurrence
 *   (today at notificationTime if still upcoming, otherwise tomorrow).
 *
 * The `when` value includes the user's chosen notification time, and the body
 * follows the pattern: "[Item name] is expiring in X day(s).", where X is
 * computed for the calendar day the notification fires.
 */
export function getWarningReminderCandidate(
  item: {
    name: string;
    expiration_date: string | null;
  },
  warningBuffer: number,
  now: Date,
  notificationTime: string,
): { when: Date; title: string; body: string } | null {
  if (!item.expiration_date) return null;

  const exp = new Date(item.expiration_date);
  if (Number.isNaN(exp.getTime())) return null;

  const bufferDays = Math.floor(
    Number.isFinite(warningBuffer) ? warningBuffer : DEFAULT_WARNING_BUFFER,
  );
  if (bufferDays <= 0) return null;

  const expMidnight = normalizeToMidnight(exp);
  const todayMidnight = normalizeToMidnight(now);

  const diffMsNow = expMidnight.getTime() - todayMidnight.getTime();
  const daysLeftNow = Math.ceil(diffMsNow / MS_PER_DAY);

  // Do not schedule warnings for already-expired or same-day items.
  if (daysLeftNow <= 0) return null;

  // Decide which calendar day the notification should fire.
  let triggerDay: Date;

  if (daysLeftNow > bufferDays) {
    // Not yet in the warning window: schedule for the day it ENTERS the window.
    triggerDay = addDays(expMidnight, -bufferDays);
  } else {
    // Already within the warning window: schedule for the next notificationTime.
    const todayAtTime = applyTimeOfDay(todayMidnight, notificationTime);
    if (todayAtTime.getTime() > now.getTime()) {
      triggerDay = todayMidnight;
    } else {
      triggerDay = addDays(todayMidnight, 1);
    }
  }

  const triggerMidnight = normalizeToMidnight(triggerDay);
  const diffMsTrigger = expMidnight.getTime() - triggerMidnight.getTime();
  const daysAtTrigger = Math.ceil(diffMsTrigger / MS_PER_DAY);

  if (daysAtTrigger < 0) return null;

  const when = applyTimeOfDay(triggerDay, notificationTime);
  const label = daysAtTrigger === 1 ? "day" : "days";
  const body = `${item.name} is expiring in ${daysAtTrigger} ${label}.`;

  return {
    when,
    title: "Expiring soon",
    body,
  };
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

export async function scheduleNotificationsForItem(item: Item) {
  if (!item.expiration_date) return;

  const [notificationsEnabled, warningBuffer, notificationTime] =
    await Promise.all([
      getNotificationsEnabled(),
      getWarningBuffer(),
      getNotificationTime(),
    ]);

  if (!notificationsEnabled) return;

  const ok = await ensureNotificationPermissions();
  if (!ok) return;

  // remove previously scheduled notifications for this item
  await cancelItemNotifications(item.id);

  const now = new Date();
  const effectiveBuffer = warningBuffer ?? DEFAULT_WARNING_BUFFER;
  const effectiveTime = notificationTime ?? DEFAULT_NOTIFICATION_TIME;

  // In development, schedule a quick notification (DEV_TEST_DELAY_SECONDS)
  // when the item is already inside the warning window. This keeps local
  // testing fast while still respecting the warning buffer.
  if (__DEV__) {
    const exp = new Date(item.expiration_date);
    if (Number.isNaN(exp.getTime())) return;

    const expMidnight = normalizeToMidnight(exp);
    const todayMidnight = normalizeToMidnight(now);
    const diffMsNow = expMidnight.getTime() - todayMidnight.getTime();
    const daysLeftNow = Math.ceil(diffMsNow / MS_PER_DAY);
    const bufferDays = Math.floor(effectiveBuffer);

    if (bufferDays <= 0) return;
    if (daysLeftNow <= 0 || daysLeftNow > bufferDays) return;

    const label = daysLeftNow === 1 ? "day" : "days";
    const body = `${item.name} is expiring in ${daysLeftNow} ${label}.`;
    const triggerDate = new Date(
      now.getTime() + DEV_TEST_DELAY_SECONDS * 1000,
    );

    const id = await Notifications.scheduleNotificationAsync({
      content: { title: "Expiring soon", body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });

    await AsyncStorage.setItem(KEY(item.id), JSON.stringify([id]));
    return;
  }

  // Production: schedule a single warning notification based on the day the
  // item enters (or is already within) the warning window and the user's
  // chosen notification time.
  const candidate = getWarningReminderCandidate(
    item,
    effectiveBuffer,
    now,
    effectiveTime,
  );

  if (!candidate) return;

  if (candidate.when.getTime() <= now.getTime()) return;

  const id = await Notifications.scheduleNotificationAsync({
    content: { title: candidate.title, body: candidate.body },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: candidate.when,
    },
  });

  await AsyncStorage.setItem(KEY(item.id), JSON.stringify([id]));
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
      data: {type: "weekly_summary"},
    },
    trigger: weeklyTrigger(),
  });

  await AsyncStorage.setItem(storageKey, id);
}