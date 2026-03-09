jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getNotificationHistory,
  addNotificationToHistory,
  clearNotificationHistory,
} from "../../utils/notification-history";

const mockGetItem = AsyncStorage.getItem as jest.Mock;
const mockSetItem = AsyncStorage.setItem as jest.Mock;
const mockRemoveItem = AsyncStorage.removeItem as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

function makeMockNotification(id: string, title: string, body: string) {
  return {
    date: Date.now(),
    request: {
      identifier: id,
      content: {
        title,
        body,
        data: { key: "value" },
      },
      trigger: null,
    },
  } as any;
}

describe("getNotificationHistory", () => {
  it("returns empty array when nothing stored", async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getNotificationHistory()).toEqual([]);
  });

  it("returns parsed items from storage", async () => {
    const items = [
      { id: "n1", title: "Test", body: "Body", receivedAt: "2025-03-01T10:00:00Z" },
    ];
    mockGetItem.mockResolvedValue(JSON.stringify(items));
    const result = await getNotificationHistory();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("n1");
  });

  it("returns empty array on invalid JSON", async () => {
    mockGetItem.mockResolvedValue("not json!!!");
    expect(await getNotificationHistory()).toEqual([]);
  });

  it("returns empty array on AsyncStorage error", async () => {
    mockGetItem.mockRejectedValue(new Error("fail"));
    expect(await getNotificationHistory()).toEqual([]);
  });

  it("deduplicates items by id+receivedAt", async () => {
    const items = [
      { id: "n1", title: "A", body: "B", receivedAt: "2025-03-01T10:00:00Z" },
      { id: "n1", title: "A", body: "B", receivedAt: "2025-03-01T10:00:00Z" },
    ];
    mockGetItem.mockResolvedValue(JSON.stringify(items));
    const result = await getNotificationHistory();
    expect(result).toHaveLength(1);
  });

  it("sorts by receivedAt descending (newest first)", async () => {
    const items = [
      { id: "n1", title: "Old", body: "B", receivedAt: "2025-03-01T10:00:00Z" },
      { id: "n2", title: "New", body: "B", receivedAt: "2025-03-02T10:00:00Z" },
    ];
    mockGetItem.mockResolvedValue(JSON.stringify(items));
    const result = await getNotificationHistory();
    expect(result[0].id).toBe("n2");
    expect(result[1].id).toBe("n1");
  });

  it("returns non-array parsed data as empty array", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ not: "array" }));
    expect(await getNotificationHistory()).toEqual([]);
  });
});

describe("addNotificationToHistory", () => {
  it("adds new notification to history", async () => {
    mockGetItem.mockResolvedValue(null);
    await addNotificationToHistory(makeMockNotification("n1", "Title", "Body"));
    expect(mockSetItem).toHaveBeenCalledTimes(1);
    const stored = JSON.parse(mockSetItem.mock.calls[0][1]);
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("n1");
  });

  it("merges with existing history", async () => {
    const existing = [
      { id: "n1", title: "Old", body: "B", receivedAt: "2025-03-01T10:00:00Z" },
    ];
    mockGetItem.mockResolvedValue(JSON.stringify(existing));
    await addNotificationToHistory(makeMockNotification("n2", "New", "Body"));
    const stored = JSON.parse(mockSetItem.mock.calls[0][1]);
    expect(stored.length).toBeGreaterThanOrEqual(2);
  });

  it("silently handles errors", async () => {
    mockGetItem.mockRejectedValue(new Error("fail"));
    await expect(
      addNotificationToHistory(makeMockNotification("n1", "T", "B")),
    ).resolves.toBeUndefined();
  });
});

describe("clearNotificationHistory", () => {
  it("removes the storage key", async () => {
    await clearNotificationHistory();
    expect(mockRemoveItem).toHaveBeenCalledTimes(1);
  });

  it("silently handles errors", async () => {
    mockRemoveItem.mockRejectedValue(new Error("fail"));
    await expect(clearNotificationHistory()).resolves.toBeUndefined();
  });
});
