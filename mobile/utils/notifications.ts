import { Item } from "@/types/item";

/** * This file is used during SSR and Web builds to prevent the localStorage crash.
 * It contains no-op versions of all notification functions.
 */

export async function initializeNotifications() {
  return;
}

export async function cancelItemNotifications(itemId: string) {
  return Promise.resolve();
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  return Promise.resolve(false);
}

export async function scheduleNotificationsForItem(item: Item) {
  return Promise.resolve();
}
