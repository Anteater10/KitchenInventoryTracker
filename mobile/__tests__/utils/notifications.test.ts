/**
 * Unit tests for notification reminder candidate logic.
 * We mock RN/Expo so we can import from notifications.native and only test the pure helper.
 */
jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("expo-notifications", () => ({}));
jest.mock("@react-native-async-storage/async-storage", () => ({}));

import { getWarningReminderCandidate } from "../../utils/notifications.native";

describe("getWarningReminderCandidate", () => {
  it("returns null for null expiration_date", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Milk", expiration_date: null },
        7,
        new Date(2025, 2, 1, 12, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });

  it("returns null for invalid expiration_date", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Milk", expiration_date: "invalid" },
        7,
        new Date(2025, 2, 1, 12, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });

  it("schedules when item enters the warning window", () => {
    const result = getWarningReminderCandidate(
      { name: "Yogurt", expiration_date: "2025-03-15" },
      7,
      new Date(2025, 2, 1, 12, 0, 0),
      "09:00",
    );

    expect(result).not.toBeNull();
    expect(result?.title).toBe("Expiring soon");
    expect(result?.body).toBe("Yogurt is expiring in 7 days.");
    expect(result?.when).toEqual(new Date(2025, 2, 8, 9, 0, 0));
  });

  it("schedules for today when already in warning window and notification time has not passed", () => {
    const result = getWarningReminderCandidate(
      { name: "Raw Chicken", expiration_date: "2025-03-15" },
      3,
      new Date(2025, 2, 13, 8, 0, 0),
      "09:00",
    );

    expect(result).not.toBeNull();
    expect(result?.body).toBe("Raw Chicken is expiring in 2 days.");
    expect(result?.when).toEqual(new Date(2025, 2, 13, 9, 0, 0));
  });

  it("schedules for tomorrow when already in warning window and notification time has passed", () => {
    const result = getWarningReminderCandidate(
      { name: "Cheese", expiration_date: "2025-03-15" },
      3,
      new Date(2025, 2, 13, 10, 0, 0),
      "09:00",
    );

    expect(result).not.toBeNull();
    expect(result?.body).toBe("Cheese is expiring in 1 day.");
    expect(result?.when).toEqual(new Date(2025, 2, 14, 9, 0, 0));
  });

  it("returns null for same-day expiration", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Lettuce", expiration_date: "2025-03-15" },
        7,
        new Date(2025, 2, 15, 8, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });

  it("returns null when warningBuffer is 0", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Milk", expiration_date: "2025-03-15" },
        0,
        new Date(2025, 2, 10, 8, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });

  it("returns null when warningBuffer is negative", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Milk", expiration_date: "2025-03-15" },
        -3,
        new Date(2025, 2, 10, 8, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });

  it("uses DEFAULT_WARNING_BUFFER when warningBuffer is Infinity", () => {
    const result = getWarningReminderCandidate(
      { name: "Eggs", expiration_date: "2025-03-15" },
      Infinity,
      new Date(2025, 2, 10, 8, 0, 0),
      "09:00",
    );
    expect(result).not.toBeNull();
    expect(result?.when).toEqual(new Date(2025, 2, 12, 9, 0, 0));
  });

  it("handles custom notification time", () => {
    const result = getWarningReminderCandidate(
      { name: "Yogurt", expiration_date: "2025-03-15" },
      7,
      new Date(2025, 2, 1, 12, 0, 0),
      "15:30",
    );
    expect(result).not.toBeNull();
    expect(result?.when).toEqual(new Date(2025, 2, 8, 15, 30, 0));
  });

  it('uses singular "day" label when daysAtTrigger is 1', () => {
    const result = getWarningReminderCandidate(
      { name: "Bread", expiration_date: "2025-03-15" },
      3,
      new Date(2025, 2, 13, 10, 0, 0),
      "09:00",
    );
    expect(result).not.toBeNull();
    expect(result?.body).toBe("Bread is expiring in 1 day.");
  });

  it("returns null for already-expired items", () => {
    expect(
      getWarningReminderCandidate(
        { name: "Old Milk", expiration_date: "2025-03-01" },
        7,
        new Date(2025, 2, 5, 8, 0, 0),
        "09:00",
      ),
    ).toBeNull();
  });
});
