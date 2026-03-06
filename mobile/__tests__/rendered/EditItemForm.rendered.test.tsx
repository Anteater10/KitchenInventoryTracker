/**
 * Rendered component tests for EditItemForm.
 *
 * Uses jest-expo preset (separate config: jest.render.config.js).
 * Run with: npx jest --config jest.render.config.js
 *
 * These are REAL render() tests — distinct from the logic-level tests in
 * __tests__/components/EditItemForm.test.tsx which replicate logic without
 * mounting the component.
 */

import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { SettingsProvider } from "@/context/settings-context";

// ---------------------------------------------------------------------------
// Module mocks — must be declared before any imports that trigger them
// ---------------------------------------------------------------------------

jest.mock("@react-native-community/datetimepicker", () => ({
  __esModule: true,
  default: "DateTimePicker",
  DateTimePickerAndroid: { open: jest.fn() },
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("expo-notifications", () => ({}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("@/context/auth-context", () => ({
  useAuth: jest.fn().mockReturnValue({
    session: { access_token: "test-token" },
  }),
}));

jest.mock("@/context/inventory-context", () => ({
  API_BASE_URL: "http://localhost:8000",
  useInventory: jest.fn().mockReturnValue({
    categories: [],
  }),
}));

jest.mock("@/constants/dateGuidance", () => ({
  DATE_LABEL_EXPLANATIONS: {},
  DISCLAIMER: "",
  getCategoryGuidance: jest.fn().mockReturnValue(""),
  inferCategoryFromName: jest.fn().mockReturnValue(null),
}));

// ---------------------------------------------------------------------------
// Component under test
// ---------------------------------------------------------------------------

import EditItemForm from "@/components/EditItemForm";
import { ToastProvider } from "@/context/toast-context";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <SettingsProvider>
      <ToastProvider>
        {ui}
      </ToastProvider>
    </SettingsProvider>
  );
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const BASE_ITEM = {
  id: "item-1",
  household_id: "hh-1",
  name: "Milk",
  category_id: null,
  category: "Dairy",
  quantity: 2,
  unit: "l",
  purchase_date: "2026-02-01",
  expiration_date: "2026-03-10",
  status: "active",
  canonical_name: "milk",
  display_name: "Milk",
  created_at: "2026-02-01T00:00:00Z",
  updated_at: "2026-02-01T00:00:00Z",
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("EditItemForm (rendered)", () => {
  it("renders without crashing and shows the item name", () => {
    const { getByDisplayValue } = renderWithProviders(
      <EditItemForm
        item={BASE_ITEM}
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    // The name TextInput should be pre-populated with the item name
    expect(getByDisplayValue("Milk")).toBeTruthy();
  });

  it("calls onCancel when the Cancel button is pressed", () => {
    const onCancel = jest.fn();
    const { getByText } = renderWithProviders(
      <EditItemForm
        item={BASE_ITEM}
        onSubmit={jest.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.press(getByText("Cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
