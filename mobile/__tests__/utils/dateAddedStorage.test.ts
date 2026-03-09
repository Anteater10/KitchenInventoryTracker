jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  getAllKeys: jest.fn(),
  multiGet: jest.fn(),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  PREFIX,
  dateAddedKey,
  getDateAdded,
  setDateAdded,
  getAllDateAdded,
} from "../../utils/dateAddedStorage";

const mockGetItem = AsyncStorage.getItem as jest.Mock;
const mockSetItem = AsyncStorage.setItem as jest.Mock;
const mockGetAllKeys = AsyncStorage.getAllKeys as jest.Mock;
const mockMultiGet = AsyncStorage.multiGet as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("dateAddedKey", () => {
  it("returns PREFIX + itemId", () => {
    expect(dateAddedKey("abc-123")).toBe(`${PREFIX}abc-123`);
  });
});

describe("getDateAdded", () => {
  it("returns stored date string for known itemId", async () => {
    mockGetItem.mockResolvedValue("2025-03-01");
    const result = await getDateAdded("item-1");
    expect(result).toBe("2025-03-01");
    expect(mockGetItem).toHaveBeenCalledWith(`${PREFIX}item-1`);
  });

  it("returns null when no entry exists", async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getDateAdded("item-2")).toBeNull();
  });

  it("returns null when AsyncStorage throws", async () => {
    mockGetItem.mockRejectedValue(new Error("storage error"));
    expect(await getDateAdded("item-3")).toBeNull();
  });
});

describe("setDateAdded", () => {
  it("calls setItem with correct key and value", async () => {
    await setDateAdded("item-1", "2025-03-01");
    expect(mockSetItem).toHaveBeenCalledWith(`${PREFIX}item-1`, "2025-03-01");
  });

  it("does not throw when AsyncStorage throws (silent catch)", async () => {
    mockSetItem.mockRejectedValue(new Error("write error"));
    await expect(setDateAdded("item-2", "2025-03-01")).resolves.toBeUndefined();
  });
});

describe("getAllDateAdded", () => {
  it("returns empty Map when no keys exist", async () => {
    mockGetAllKeys.mockResolvedValue([]);
    const result = await getAllDateAdded();
    expect(result.size).toBe(0);
  });

  it("returns Map with entries matching PREFIX", async () => {
    mockGetAllKeys.mockResolvedValue([`${PREFIX}item-1`, `${PREFIX}item-2`]);
    mockMultiGet.mockResolvedValue([
      [`${PREFIX}item-1`, "2025-03-01"],
      [`${PREFIX}item-2`, "2025-03-02"],
    ]);
    const result = await getAllDateAdded();
    expect(result.size).toBe(2);
    expect(result.get("item-1")).toBe("2025-03-01");
    expect(result.get("item-2")).toBe("2025-03-02");
  });

  it("filters out keys without PREFIX", async () => {
    mockGetAllKeys.mockResolvedValue(["other-key", `${PREFIX}item-1`]);
    mockMultiGet.mockResolvedValue([[`${PREFIX}item-1`, "2025-03-01"]]);
    const result = await getAllDateAdded();
    expect(result.size).toBe(1);
  });

  it("skips entries with null value", async () => {
    mockGetAllKeys.mockResolvedValue([`${PREFIX}item-1`]);
    mockMultiGet.mockResolvedValue([[`${PREFIX}item-1`, null]]);
    const result = await getAllDateAdded();
    expect(result.size).toBe(0);
  });

  it("returns empty Map on AsyncStorage error", async () => {
    mockGetAllKeys.mockRejectedValue(new Error("storage error"));
    const result = await getAllDateAdded();
    expect(result.size).toBe(0);
  });
});
