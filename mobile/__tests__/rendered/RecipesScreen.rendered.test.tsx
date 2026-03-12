import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockInventoryValue = {
  items: [],
  householdId: "hh-1",
  refreshInventory: jest.fn(),
};
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock("@/context/inventory-context", () => ({
  API_BASE_URL: "http://localhost:8000",
  useInventory: () => mockInventoryValue,
}));

jest.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    session: null,
  }),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("@/context/settings-context", () => {
  const mockSettings = {
    warningBuffer: 3,
    setWarningBuffer: jest.fn(),
    notificationsEnabled: true,
    setNotificationsEnabled: jest.fn(),
    notificationTime: "08:00",
    setNotificationTime: jest.fn(),
    themePreference: "system",
    setThemePreference: jest.fn(),
    refreshSettings: jest.fn(),
  };
  return {
    useSettings: () => mockSettings,
    SettingsProvider: ({ children }: any) => children,
  };
});

jest.mock("@/components/UniversalHeader", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return ({ title, subtitle }: { title?: string; subtitle?: string }) => (
    <View>
      <Text>{title}</Text>
      <Text>{subtitle}</Text>
    </View>
  );
});

import RecipesScreen from "@/app/(tabs)/recipes";

describe("RecipesScreen (rendered)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockReset();
    mockInventoryValue.refreshInventory.mockReset();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        results: [{ id: 101, title: "Tomato Pasta", readyInMinutes: 20 }],
      }),
    }) as any;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("renders search results after debounce", async () => {
    const { getByText, getByPlaceholderText, findByText } = render(<RecipesScreen />);

    fireEvent.press(getByText("Search"));

    const input = getByPlaceholderText("Search recipes...");
    fireEvent.changeText(input, "pasta");

    act(() => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/recipes/search?query=pasta&number=10"),
        expect.anything(),
      );
    });

    expect(await findByText("Tomato Pasta")).toBeTruthy();
  });
});
