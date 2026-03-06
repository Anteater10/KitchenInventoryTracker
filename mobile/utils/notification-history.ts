import AsyncStorage from "@react-native-async-storage/async-storage";
import type * as Notifications from "expo-notifications";

const KEY_NOTIFICATION_HISTORY = "@kit/notifications/history";
const MAX_HISTORY_ITEMS = 200;

export type NotificationHistoryItem = {
  id: string;
  title: string;
  body: string;
  receivedAt: string;
  data?: Record<string, unknown>;
};

function toHistoryItem(notification: Notifications.Notification): NotificationHistoryItem {
  return {
    id: notification.request.identifier,
    title: notification.request.content.title ?? "Notification",
    body: notification.request.content.body ?? "",
    receivedAt: new Date().toISOString(),
    data: notification.request.content.data as Record<string, unknown> | undefined,
  };
}

function mergeUnique(items: NotificationHistoryItem[]): NotificationHistoryItem[] {
  const seen = new Set<string>();
  const unique: NotificationHistoryItem[] = [];

  for (const item of items) {
    const key = `${item.id}-${item.receivedAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  unique.sort((a, b) => {
    const aTs = new Date(a.receivedAt).getTime();
    const bTs = new Date(b.receivedAt).getTime();
    return bTs - aTs;
  });

  return unique.slice(0, MAX_HISTORY_ITEMS);
}

export async function getNotificationHistory(): Promise<NotificationHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY_NOTIFICATION_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotificationHistoryItem[];
    return Array.isArray(parsed) ? mergeUnique(parsed) : [];
  } catch {
    return [];
  }
}

export async function addNotificationToHistory(
  notification: Notifications.Notification
): Promise<void> {
  try {
    const existing = await getNotificationHistory();
    const next = mergeUnique([toHistoryItem(notification), ...existing]);
    await AsyncStorage.setItem(KEY_NOTIFICATION_HISTORY, JSON.stringify(next));
  } catch {
    // Best effort only
  }
}

export async function clearNotificationHistory(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_NOTIFICATION_HISTORY);
  } catch {
    // Best effort only
  }
}
