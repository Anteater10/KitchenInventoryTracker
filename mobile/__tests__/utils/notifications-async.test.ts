/**
 * Tests for async notification functions in notifications.native.ts.
 *
 * Separate from notifications.test.ts which tests the pure
 * getWarningReminderCandidate helper with lightweight empty-object mocks.
 * These tests use functional jest.fn() mocks for expo-notifications,
 * AsyncStorage, and settingsStorage.
 */

// --- Mock setup (must be before imports) ---

const mockSetNotificationHandler = jest.fn();
const mockSetNotificationChannelAsync = jest.fn().mockResolvedValue(undefined);
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockScheduleNotificationAsync = jest.fn();
const mockCancelScheduledNotificationAsync = jest
  .fn()
  .mockResolvedValue(undefined);

jest.mock("expo-notifications", () => ({
  setNotificationHandler: mockSetNotificationHandler,
  setNotificationChannelAsync: mockSetNotificationChannelAsync,
  getPermissionsAsync: mockGetPermissionsAsync,
  requestPermissionsAsync: mockRequestPermissionsAsync,
  scheduleNotificationAsync: mockScheduleNotificationAsync,
  cancelScheduledNotificationAsync: mockCancelScheduledNotificationAsync,
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date", CALENDAR: "calendar" },
}));

const mockGetItem = jest.fn();
const mockSetItem = jest.fn().mockResolvedValue(undefined);
const mockRemoveItem = jest.fn().mockResolvedValue(undefined);

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: mockGetItem,
  setItem: mockSetItem,
  removeItem: mockRemoveItem,
}));

const mockPlatform = { OS: "ios" as string };
jest.mock("react-native", () => ({ Platform: mockPlatform }));

const mockGetNotificationsEnabled = jest.fn();
const mockGetWarningBuffer = jest.fn();
const mockGetNotificationTime = jest.fn();

jest.mock("@/utils/settingsStorage", () => ({
  getNotificationsEnabled: mockGetNotificationsEnabled,
  getWarningBuffer: mockGetWarningBuffer,
  getNotificationTime: mockGetNotificationTime,
  DEFAULT_WARNING_BUFFER: 3,
  DEFAULT_NOTIFICATION_TIME: "09:00",
}));

// Set __DEV__ before importing the module
(global as any).__DEV__ = false;

import {
  initializeNotifications,
  cancelItemNotifications,
  ensureNotificationPermissions,
  scheduleNotificationsForItem,
  weeklySummaryNotification,
} from "@/utils/notifications.native";
import type { Item } from "@/types/item";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    household_id: "hh-1",
    name: "Yogurt",
    category_id: "cat-1",
    category: "dairy",
    purchase_date: "2025-03-01",
    expiration_date: "2025-03-15",
    quantity: 1,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetItem.mockResolvedValue(null);
  mockPlatform.OS = "ios";
  (global as any).__DEV__ = false;
});

// ---------------------------------------------------------------------------
// initializeNotifications
// ---------------------------------------------------------------------------

describe("initializeNotifications", () => {
  it("sets the notification handler", async () => {
    await initializeNotifications();
    expect(mockSetNotificationHandler).toHaveBeenCalledTimes(1);

    // Verify handler config
    const handler =
      mockSetNotificationHandler.mock.calls[0][0].handleNotification;
    const config = await handler();
    expect(config.shouldPlaySound).toBe(true);
    expect(config.shouldSetBadge).toBe(false);
  });

  it("creates Android notification channel on Android", async () => {
    mockPlatform.OS = "android";
    await initializeNotifications();
    expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith("default", {
      name: "default",
      importance: 3,
    });
  });

  it("does not create notification channel on iOS", async () => {
    mockPlatform.OS = "ios";
    await initializeNotifications();
    expect(mockSetNotificationChannelAsync).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// cancelItemNotifications
// ---------------------------------------------------------------------------

describe("cancelItemNotifications", () => {
  it("is a no-op when no stored IDs", async () => {
    mockGetItem.mockResolvedValue(null);
    await cancelItemNotifications("item-1");
    expect(mockCancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(mockRemoveItem).not.toHaveBeenCalled();
  });

  it("cancels all stored notification IDs and removes storage key", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(["notif-a", "notif-b"]));
    await cancelItemNotifications("item-1");
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      "notif-a"
    );
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      "notif-b"
    );
    expect(mockRemoveItem).toHaveBeenCalledWith("notif_ids:item-1");
  });

  it("handles JSON parse error gracefully", async () => {
    mockGetItem.mockResolvedValue("not-valid-json{{{");
    await expect(cancelItemNotifications("item-1")).resolves.toBeUndefined();
  });

  it("handles cancel error gracefully", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(["notif-a"]));
    mockCancelScheduledNotificationAsync.mockRejectedValueOnce(
      new Error("fail")
    );
    await expect(cancelItemNotifications("item-1")).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// ensureNotificationPermissions
// ---------------------------------------------------------------------------

describe("ensureNotificationPermissions", () => {
  it("returns true when already granted", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
    const result = await ensureNotificationPermissions();
    expect(result).toBe(true);
    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("requests and returns true when request is granted", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "undetermined" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" });
    const result = await ensureNotificationPermissions();
    expect(result).toBe(true);
  });

  it("returns false when request is denied", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "undetermined" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "denied" });
    const result = await ensureNotificationPermissions();
    expect(result).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// scheduleNotificationsForItem
// ---------------------------------------------------------------------------

describe("scheduleNotificationsForItem", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2025-03-08T08:00:00Z"));
    mockGetNotificationsEnabled.mockResolvedValue(true);
    mockGetWarningBuffer.mockResolvedValue(7);
    mockGetNotificationTime.mockResolvedValue("09:00");
    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockScheduleNotificationAsync.mockResolvedValue("new-notif-id");
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("is a no-op when item has no expiration_date", async () => {
    await scheduleNotificationsForItem(
      makeItem({ expiration_date: null })
    );
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("is a no-op when notifications are disabled", async () => {
    mockGetNotificationsEnabled.mockResolvedValue(false);
    await scheduleNotificationsForItem(makeItem());
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("is a no-op when permissions are denied", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "denied" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "denied" });
    await scheduleNotificationsForItem(makeItem());
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("cancels old notifications before scheduling new ones", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(["old-notif"]));
    await scheduleNotificationsForItem(makeItem());
    // Old notification should be cancelled
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      "old-notif"
    );
    // New notification should be scheduled
    expect(mockScheduleNotificationAsync).toHaveBeenCalled();
  });

  it("schedules notification in production mode", async () => {
    (global as any).__DEV__ = false;
    // Item expires 2025-03-15, now is 2025-03-08, buffer=7
    // Already within warning window → schedule for today/tomorrow at 09:00
    const item = makeItem({ expiration_date: "2025-03-15" });
    await scheduleNotificationsForItem(item);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const call = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(call.content.title).toBe("Expiring soon");
    expect(call.content.body).toContain("Yogurt");
    expect(call.trigger.type).toBe("date");
    // Should store the new notification ID
    expect(mockSetItem).toHaveBeenCalledWith(
      "notif_ids:item-1",
      JSON.stringify(["new-notif-id"])
    );
  });

  it("does not schedule for already-expired items", async () => {
    (global as any).__DEV__ = false;
    const item = makeItem({ expiration_date: "2025-03-01" }); // Past
    await scheduleNotificationsForItem(item);
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("schedules quick notification in dev mode", async () => {
    (global as any).__DEV__ = true;
    // Item expires 2025-03-15, now 2025-03-08, buffer=7 → within window
    const item = makeItem({ expiration_date: "2025-03-15" });
    await scheduleNotificationsForItem(item);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const call = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(call.content.title).toBe("Expiring soon");
    expect(call.trigger.type).toBe("date");
    // Dev trigger is ~10 seconds from now
    const triggerDate = call.trigger.date as Date;
    const diffMs = triggerDate.getTime() - Date.now();
    expect(diffMs).toBeCloseTo(10_000, -2); // ~10s
  });

  it("does not schedule in dev mode when outside warning window", async () => {
    (global as any).__DEV__ = true;
    // Item expires far in the future, well outside buffer
    const item = makeItem({ expiration_date: "2025-06-01" });
    await scheduleNotificationsForItem(item);
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// weeklySummaryNotification
// ---------------------------------------------------------------------------

describe("weeklySummaryNotification", () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockScheduleNotificationAsync.mockResolvedValue("weekly-id");
  });

  it("schedules a weekly notification", async () => {
    mockGetItem.mockResolvedValue(null);
    await weeklySummaryNotification();

    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const call = mockScheduleNotificationAsync.mock.calls[0][0];
    expect(call.content.title).toBe("KIT Weekly Check-in");
    expect(call.trigger.type).toBe("calendar");
    expect(call.trigger.weekday).toBe(1);
    expect(call.trigger.hour).toBe(19);
    expect(call.trigger.repeats).toBe(true);
    expect(mockSetItem).toHaveBeenCalledWith("weekly-summary-notif-id", "weekly-id");
  });

  it("cancels existing weekly notification before rescheduling", async () => {
    mockGetItem.mockResolvedValue("old-weekly-id");
    await weeklySummaryNotification();

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      "old-weekly-id"
    );
    expect(mockScheduleNotificationAsync).toHaveBeenCalled();
  });

  it("is a no-op when permissions are denied", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "denied" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "denied" });
    await weeklySummaryNotification();
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
