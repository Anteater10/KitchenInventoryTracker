/**
 * Rendered tests for InventoryItem consumeMode prop.
 *
 * Run with: npx jest --config jest.render.config.js InventoryItem
 */

import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { SettingsProvider } from "@/context/settings-context";

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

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

jest.mock("@/lib/avatar", () => ({
  avatarUrlToRenderUrl: jest.fn().mockReturnValue(""),
}));

// ---------------------------------------------------------------------------
// Component under test
// ---------------------------------------------------------------------------

import InventoryItem from "@/components/inventoryitem";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderWithProviders(ui: React.ReactElement) {
  return render(<SettingsProvider>{ui}</SettingsProvider>);
}

const BASE_ITEM = {
  id: "item-1",
  household_id: "hh-1",
  name: "Chicken Breast",
  category_id: "cat-1",
  category: "Meat",
  purchase_date: "2026-03-01",
  expiration_date: "2026-03-20",
  quantity: 2,
  unit: "lb",
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("InventoryItem — normal mode", () => {
  it("renders item name and quantity without consume UI", () => {
    const { getByText, queryByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} />
    );

    expect(getByText("Chicken Breast")).toBeTruthy();
    expect(getByText("Qty: 2 lb")).toBeTruthy();
    expect(queryByTestId("consume-stepper")).toBeNull();
  });
});

describe("InventoryItem — consumeMode", () => {
  const onAmountChange = jest.fn();
  const onStep = jest.fn();
  const onPress = jest.fn();

  const consumeProps = {
    amount: 1.5,
    maxAmount: 2,
    unit: "lb",
    onAmountChange,
    onStep,
    selected: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders consume stepper when consumeMode is provided", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    expect(getByTestId("consume-stepper")).toBeTruthy();
  });

  it("shows amount and unit in consume mode", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    const input = getByTestId("consume-amount-input");
    expect(input.props.value).toBe("1.5");
  });

  it("calls onStep(-1) when minus button pressed", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    fireEvent.press(getByTestId("consume-step-minus"));
    expect(onStep).toHaveBeenCalledWith(-1);
  });

  it("calls onStep(1) when plus button pressed", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    fireEvent.press(getByTestId("consume-step-plus"));
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it("calls onAmountChange when text input changes", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    fireEvent.changeText(getByTestId("consume-amount-input"), "1.75");
    expect(onAmountChange).toHaveBeenCalledWith("1.75");
  });

  it("shows selected visual state when selected is true", () => {
    const { getByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={{ ...consumeProps, selected: true }} />
    );

    expect(getByTestId("consume-check")).toBeTruthy();
  });

  it("shows unselected visual state when selected is false", () => {
    const { getByTestId, queryByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={{ ...consumeProps, selected: false }} />
    );

    expect(queryByTestId("consume-check")).toBeNull();
    expect(getByTestId("consume-uncheck")).toBeTruthy();
  });

  it("renders unit picker when compatibleUnits provided", () => {
    const onUnitChange = jest.fn();
    const { getByTestId } = renderWithProviders(
      <InventoryItem
        item={BASE_ITEM}
        onPress={onPress}
        consumeMode={{
          ...consumeProps,
          compatibleUnits: ["lb", "oz", "g", "kg"],
          onUnitChange,
        }}
      />
    );

    expect(getByTestId("consume-unit-picker")).toBeTruthy();
  });

  it("does not render unit picker when no compatibleUnits", () => {
    const { queryByTestId } = renderWithProviders(
      <InventoryItem item={BASE_ITEM} onPress={onPress} consumeMode={consumeProps} />
    );

    expect(queryByTestId("consume-unit-picker")).toBeNull();
  });
});
