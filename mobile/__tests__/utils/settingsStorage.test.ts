jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getWarningBuffer,
  setWarningBuffer,
  getNotificationsEnabled,
  setNotificationsEnabled,
  getNotificationTime,
  setNotificationTime,
  getThemePreference,
  setThemePreference,
  DEFAULT_WARNING_BUFFER,
  DEFAULT_NOTIFICATION_TIME,
  DEFAULT_THEME_PREFERENCE,
  KEY_WARNING_BUFFER,
  KEY_NOTIFICATIONS_ENABLED,
  KEY_NOTIFICATION_TIME,
  KEY_THEME_PREFERENCE,
} from "../../utils/settingsStorage";

const mockGetItem = AsyncStorage.getItem as jest.Mock;
const mockSetItem = AsyncStorage.setItem as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("getWarningBuffer", () => {
  it("returns DEFAULT_WARNING_BUFFER when nothing stored", async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getWarningBuffer()).toBe(DEFAULT_WARNING_BUFFER);
  });

  it("returns stored integer value", async () => {
    mockGetItem.mockResolvedValue("5");
    expect(await getWarningBuffer()).toBe(5);
  });

  it("returns default on NaN stored value", async () => {
    mockGetItem.mockResolvedValue("abc");
    expect(await getWarningBuffer()).toBe(DEFAULT_WARNING_BUFFER);
  });

  it("clamps negative values to 0", async () => {
    mockGetItem.mockResolvedValue("-5");
    expect(await getWarningBuffer()).toBe(0);
  });

  it("clamps values > 30 to 30", async () => {
    mockGetItem.mockResolvedValue("50");
    expect(await getWarningBuffer()).toBe(30);
  });

  it("returns default on AsyncStorage error", async () => {
    mockGetItem.mockRejectedValue(new Error("storage error"));
    expect(await getWarningBuffer()).toBe(DEFAULT_WARNING_BUFFER);
  });
});

describe("setWarningBuffer", () => {
  it("stores clamped rounded value", async () => {
    await setWarningBuffer(7.6);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_WARNING_BUFFER, "8");
  });

  it("clamps negative to 0", async () => {
    await setWarningBuffer(-3);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_WARNING_BUFFER, "0");
  });

  it("clamps > 30 to 30", async () => {
    await setWarningBuffer(100);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_WARNING_BUFFER, "30");
  });

  it("stores default for NaN", async () => {
    await setWarningBuffer(NaN);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_WARNING_BUFFER, String(DEFAULT_WARNING_BUFFER));
  });

  it("stores default for Infinity", async () => {
    await setWarningBuffer(Infinity);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_WARNING_BUFFER, String(DEFAULT_WARNING_BUFFER));
  });
});

describe("getNotificationsEnabled", () => {
  it("returns true by default", async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getNotificationsEnabled()).toBe(true);
  });

  it('returns true when "true" stored', async () => {
    mockGetItem.mockResolvedValue("true");
    expect(await getNotificationsEnabled()).toBe(true);
  });

  it('returns false when "false" stored', async () => {
    mockGetItem.mockResolvedValue("false");
    expect(await getNotificationsEnabled()).toBe(false);
  });

  it("returns true on error", async () => {
    mockGetItem.mockRejectedValue(new Error("fail"));
    expect(await getNotificationsEnabled()).toBe(true);
  });
});

describe("setNotificationsEnabled", () => {
  it('stores "true" for true', async () => {
    await setNotificationsEnabled(true);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_NOTIFICATIONS_ENABLED, "true");
  });

  it('stores "false" for false', async () => {
    await setNotificationsEnabled(false);
    expect(mockSetItem).toHaveBeenCalledWith(KEY_NOTIFICATIONS_ENABLED, "false");
  });
});

describe("getNotificationTime", () => {
  it("returns default when nothing stored", async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("returns valid stored time", async () => {
    mockGetItem.mockResolvedValue("14:30");
    expect(await getNotificationTime()).toBe("14:30");
  });

  it("returns default for malformed time 99:99", async () => {
    mockGetItem.mockResolvedValue("99:99");
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("returns default for non-HH:MM format", async () => {
    mockGetItem.mockResolvedValue("9am");
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("returns default for hours out of range", async () => {
    mockGetItem.mockResolvedValue("25:00");
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("returns default for minutes out of range", async () => {
    mockGetItem.mockResolvedValue("12:60");
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("returns default on error", async () => {
    mockGetItem.mockRejectedValue(new Error("fail"));
    expect(await getNotificationTime()).toBe(DEFAULT_NOTIFICATION_TIME);
  });
});

describe("setNotificationTime", () => {
  it("stores value as-is", async () => {
    await setNotificationTime("15:45");
    expect(mockSetItem).toHaveBeenCalledWith(KEY_NOTIFICATION_TIME, "15:45");
  });
});

describe("getThemePreference", () => {
  it('returns "system" by default', async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await getThemePreference()).toBe(DEFAULT_THEME_PREFERENCE);
  });

  it('returns "light" when stored', async () => {
    mockGetItem.mockResolvedValue("light");
    expect(await getThemePreference()).toBe("light");
  });

  it('returns "dark" when stored', async () => {
    mockGetItem.mockResolvedValue("dark");
    expect(await getThemePreference()).toBe("dark");
  });

  it('returns "system" for invalid value', async () => {
    mockGetItem.mockResolvedValue("sepia");
    expect(await getThemePreference()).toBe("system");
  });

  it("returns default on error", async () => {
    mockGetItem.mockRejectedValue(new Error("fail"));
    expect(await getThemePreference()).toBe(DEFAULT_THEME_PREFERENCE);
  });
});

describe("setThemePreference", () => {
  it("stores the theme value", async () => {
    await setThemePreference("dark");
    expect(mockSetItem).toHaveBeenCalledWith(KEY_THEME_PREFERENCE, "dark");
  });
});
