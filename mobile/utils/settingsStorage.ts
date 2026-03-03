import AsyncStorage from "@react-native-async-storage/async-storage";

export const KEY_WARNING_BUFFER = "@kit/settings/warningBuffer";
export const KEY_NOTIFICATIONS_ENABLED = "@kit/settings/notificationsEnabled";
export const KEY_NOTIFICATION_TIME = "@kit/settings/notificationTime";
export const KEY_THEME_PREFERENCE = "@kit/settings/themePreference";

export const DEFAULT_WARNING_BUFFER = 3;
export const DEFAULT_NOTIFICATION_TIME = "09:00";
export const DEFAULT_THEME_PREFERENCE = "system";

export async function getWarningBuffer(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(KEY_WARNING_BUFFER);
    if (raw == null) return DEFAULT_WARNING_BUFFER;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return DEFAULT_WARNING_BUFFER;
    // Clamp to 0–30 for safety.
    if (parsed < 0) return 0;
    if (parsed > 30) return 30;
    return parsed;
  } catch {
    return DEFAULT_WARNING_BUFFER;
  }
}

export async function setWarningBuffer(value: number): Promise<void> {
  const clamped = Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), 30) : DEFAULT_WARNING_BUFFER;
  await AsyncStorage.setItem(KEY_WARNING_BUFFER, String(clamped));
}

export async function getNotificationsEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY_NOTIFICATIONS_ENABLED);
    if (raw == null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export async function setNotificationsEnabled(value: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_NOTIFICATIONS_ENABLED, value ? "true" : "false");
}

export async function getNotificationTime(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(KEY_NOTIFICATION_TIME);
    if (!raw) return DEFAULT_NOTIFICATION_TIME;
    // Basic HH:MM validation; fallback on malformed.
    const match = /^(\d{2}):(\d{2})$/.exec(raw);
    if (!match) return DEFAULT_NOTIFICATION_TIME;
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
      return DEFAULT_NOTIFICATION_TIME;
    }
    return raw;
  } catch {
    return DEFAULT_NOTIFICATION_TIME;
  }
}

export async function setNotificationTime(value: string): Promise<void> {
  // Store as-is; getNotificationTime will sanitize on read.
  await AsyncStorage.setItem(KEY_NOTIFICATION_TIME, value);
}

export type ThemePreference = "system" | "light" | "dark";

export async function getThemePreference(): Promise<ThemePreference> {
  try {
    const raw = await AsyncStorage.getItem(KEY_THEME_PREFERENCE);
    if (raw === "light" || raw === "dark" || raw === "system") {
      return raw;
    }
    return DEFAULT_THEME_PREFERENCE as ThemePreference;
  } catch {
    return DEFAULT_THEME_PREFERENCE as ThemePreference;
  }
}

export async function setThemePreference(value: ThemePreference): Promise<void> {
  await AsyncStorage.setItem(KEY_THEME_PREFERENCE, value);
}

