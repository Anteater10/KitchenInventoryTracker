/**
 * Unit tests for notification reminder candidate logic.
 * We mock RN/Expo so we can import from notifications.native and only test the pure helper.
 */
jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("expo-notifications", () => ({}));
jest.mock("@react-native-async-storage/async-storage", () => ({}));

import { getExpirationReminderCandidates } from "../../utils/notifications.native";

describe("getExpirationReminderCandidates", () => {
  it("returns empty array for null expiration_date", () => {
    expect(
      getExpirationReminderCandidates({ name: "Milk", expiration_date: null })
    ).toEqual([]);
  });

  it("returns empty array for invalid expiration_date", () => {
    expect(
      getExpirationReminderCandidates({ name: "Milk", expiration_date: "invalid" })
    ).toEqual([]);
  });

  it("returns two candidates: 7 days and 3 days before expiration at 9 AM", () => {
    const item = { name: "Yogurt", expiration_date: "2025-03-15" };
    const result = getExpirationReminderCandidates(item);
    expect(result).toHaveLength(2);

    expect(result[0].title).toBe("Expiring soon");
    expect(result[0].body).toBe("Yogurt expires in 7 days.");
    expect(result[0].when).toEqual(
      new Date(2025, 2, 8, 9, 0, 0) // March 8, 2025 9:00 (exp - 7)
    );

    expect(result[1].title).toBe("Expiring very soon");
    expect(result[1].body).toBe("Yogurt expires in 3 days.");
    expect(result[1].when).toEqual(
      new Date(2025, 2, 12, 9, 0, 0) // March 12, 2025 9:00 (exp - 3)
    );
  });

  it("uses item name in body", () => {
    const result = getExpirationReminderCandidates({
      name: "Raw Chicken",
      expiration_date: "2025-06-01",
    });
    expect(result[0].body).toBe("Raw Chicken expires in 7 days.");
    expect(result[1].body).toBe("Raw Chicken expires in 3 days.");
  });

  it("produces 9 AM on the correct calendar days (UTC-friendly)", () => {
    const item = { name: "X", expiration_date: "2025-02-20" };
    const result = getExpirationReminderCandidates(item);
    expect(result[0].when.getHours()).toBe(9);
    expect(result[0].when.getMinutes()).toBe(0);
    expect(result[0].when.getDate()).toBe(13); // Feb 20 - 7 = Feb 13
    expect(result[1].when.getDate()).toBe(17); // Feb 20 - 3 = Feb 17
  });
});
