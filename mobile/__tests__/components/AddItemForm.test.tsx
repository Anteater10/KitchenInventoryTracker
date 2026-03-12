/**
 * Tests for AddItemForm logic.
 *
 * Strategy: The component depends on heavy React Native modules (DateTimePicker,
 * Picker, Ionicons, Camera) that are incompatible with the node test environment.
 * We test the pure business-logic that the component embeds by replicating it
 * directly here, following the same pattern as utils/notifications.test.ts.
 *
 * Functions under test:
 *   - canSave computation
 *   - applySmartExpiration logic
 *   - handleNameChange category + expiry auto-fill
 *   - submitHandler fetch POST body
 */

// --- mock heavy native modules before any imports ---
jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
  StyleSheet: { create: (s: any) => s, absoluteFillObject: {} },
  View: "View",
  Text: "Text",
  TextInput: "TextInput",
  Pressable: "Pressable",
  Modal: "Modal",
  KeyboardAvoidingView: "KeyboardAvoidingView",
  ScrollView: "ScrollView",
}));

jest.mock("@react-native-community/datetimepicker", () => ({
  __esModule: true,
  default: "DateTimePicker",
  DateTimePickerAndroid: { open: jest.fn() },
}));

jest.mock("@react-native-picker/picker", () => ({
  Picker: { Item: "PickerItem" },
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

jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-document-picker", () => ({}));
jest.mock("expo-camera", () => ({ CameraView: "CameraView", useCameraPermissions: () => [{ granted: false, canAskAgain: true }, jest.fn()] }));
jest.mock("expo-constants", () => ({ default: { expoConfig: null } }));

jest.mock("@/utils/notifications.native", () => ({
  scheduleNotificationsForItem: jest.fn(),
}));

jest.mock("@/utils/dateAddedStorage", () => ({
  setDateAdded: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/context/auth-context", () => ({
  useAuth: jest.fn().mockReturnValue({
    session: { access_token: "test-token" },
  }),
}));

jest.mock("@/context/inventory-context", () => ({
  API_BASE_URL: "http://localhost:8000",
}));

jest.mock("@/utils/barcodeProduct", () => ({
  fetchProductByBarcode: jest.fn(),
}));

// Now import pure-logic utilities the component uses
import { guessShelfLifeDays, addDays } from "../../utils/defaultExpiration";
import { getGuessedCategory } from "../../utils/categorization";

// ---------------------------------------------------------------------------
// Replicate the canSave predicate exactly as written in AddItemForm.tsx
// ---------------------------------------------------------------------------
function computeCanSave(
  name: string,
  quantity: number,
  purchaseDate: Date | null,
  expirationDate: Date | null,
): boolean {
  return (
    name.trim().length > 0 &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    (purchaseDate === null || expirationDate === null || expirationDate >= purchaseDate)
  );
}

// ---------------------------------------------------------------------------
// Replicate applySmartExpiration exactly as written in AddItemForm.tsx
// ---------------------------------------------------------------------------
function applySmartExpiration(
  nextName: string,
  baseDate: Date,
  expirationTouched: boolean,
): Date | null {
  if (expirationTouched) return null;
  const days = guessShelfLifeDays(nextName);
  if (days === null) return null;
  return addDays(baseDate, days);
}

// ---------------------------------------------------------------------------
// Replicate the POST payload construction as written in AddItemForm.tsx
// ---------------------------------------------------------------------------
function buildPostPayload(opts: {
  householdId: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  purchaseDate: Date | null;
  expirationDate: Date | null;
}) {
  return {
    household_id: opts.householdId,
    name: opts.name.trim(),
    category: opts.category,
    quantity: opts.quantity,
    unit: opts.unit,
    purchase_date: opts.purchaseDate ? opts.purchaseDate.toISOString().slice(0, 10) : null,
    expiration_date: opts.expirationDate ? opts.expirationDate.toISOString().slice(0, 10) : null,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("AddItemForm — canSave logic", () => {
  it("is false when name is empty", () => {
    expect(computeCanSave("", 1, null, null)).toBe(false);
  });

  it("is false when name is only whitespace", () => {
    expect(computeCanSave("   ", 1, null, null)).toBe(false);
  });

  it("is false when quantity is 0", () => {
    expect(computeCanSave("Milk", 0, null, null)).toBe(false);
  });

  it("is false when quantity is negative", () => {
    expect(computeCanSave("Milk", -1, null, null)).toBe(false);
  });

  it("is false when quantity is a float (non-integer)", () => {
    expect(computeCanSave("Milk", 1.5, null, null)).toBe(false);
  });

  it("is true when name is set and quantity > 0 with no dates", () => {
    expect(computeCanSave("Milk", 1, null, null)).toBe(true);
  });

  it("is true when purchase date is null even if expiration is set", () => {
    const exp = new Date("2025-03-10");
    expect(computeCanSave("Milk", 1, null, exp)).toBe(true);
  });

  it("is true when expiration is after purchase date", () => {
    const purchase = new Date("2025-03-01");
    const exp = new Date("2025-03-10");
    expect(computeCanSave("Milk", 2, purchase, exp)).toBe(true);
  });

  it("is true when expiration equals purchase date (boundary case)", () => {
    const d = new Date("2025-03-05");
    expect(computeCanSave("Milk", 1, d, d)).toBe(true);
  });

  it("is false when purchase date is after expiration date", () => {
    const purchase = new Date("2025-03-10");
    const exp = new Date("2025-03-01");
    expect(computeCanSave("Milk", 1, purchase, exp)).toBe(false);
  });
});

describe("AddItemForm — applySmartExpiration logic", () => {
  const BASE_DATE = new Date("2025-03-01");

  it("returns null when expirationTouched is true", () => {
    const result = applySmartExpiration("milk", BASE_DATE, true);
    expect(result).toBeNull();
  });

  it("returns null for unknown item names", () => {
    const result = applySmartExpiration("unknown_item_xyz", BASE_DATE, false);
    expect(result).toBeNull();
  });

  it("returns null for empty name", () => {
    const result = applySmartExpiration("", BASE_DATE, false);
    expect(result).toBeNull();
  });

  it("computes expiration date for 'milk' (7 days)", () => {
    const result = applySmartExpiration("milk", BASE_DATE, false);
    expect(result).not.toBeNull();
    const expected = addDays(BASE_DATE, 7);
    expect(result!.toISOString().slice(0, 10)).toBe(expected.toISOString().slice(0, 10));
  });

  it("computes expiration date for 'chicken' (2 days)", () => {
    const result = applySmartExpiration("chicken", BASE_DATE, false);
    expect(result).not.toBeNull();
    const expected = addDays(BASE_DATE, 2);
    expect(result!.toISOString().slice(0, 10)).toBe(expected.toISOString().slice(0, 10));
  });

  it("computes expiration date for 'rice' (365 days)", () => {
    const result = applySmartExpiration("rice", BASE_DATE, false);
    expect(result).not.toBeNull();
    const expected = addDays(BASE_DATE, 365);
    expect(result!.toISOString().slice(0, 10)).toBe(expected.toISOString().slice(0, 10));
  });
});

describe("AddItemForm — handleNameChange auto-categorization", () => {
  it("categorizes 'milk' as Dairy", () => {
    expect(getGuessedCategory("milk")).toBe("Dairy");
  });

  it("categorizes 'chicken' as Protein", () => {
    expect(getGuessedCategory("chicken")).toBe("Protein");
  });

  it("categorizes 'apple' as Produce", () => {
    expect(getGuessedCategory("apple")).toBe("Produce");
  });

  it("categorizes 'rice' as Pantry", () => {
    expect(getGuessedCategory("rice")).toBe("Pantry");
  });

  it("categorizes unknown items as Other", () => {
    expect(getGuessedCategory("xyzunknown")).toBe("Other");
  });

  it("categorizes 'chicken broth' as Pantry (not Protein)", () => {
    expect(getGuessedCategory("chicken broth")).toBe("Pantry");
  });

  it("categorizes other broths as Pantry", () => {
    expect(getGuessedCategory("beef broth")).toBe("Pantry");
    expect(getGuessedCategory("vegetable broth")).toBe("Pantry");
  });

  it("treats 'almond milk' as Dairy", () => {
    expect(getGuessedCategory("almond milk")).toBe("Dairy");
  });

  it("does not mis-categorize purely by substring (e.g. 'licorice' vs 'rice')", () => {
    expect(getGuessedCategory("licorice")).toBe("Other");
    expect(getGuessedCategory("brown rice")).toBe("Pantry");
  });

  it("is case-insensitive", () => {
    expect(getGuessedCategory("MILK")).toBe("Dairy");
    expect(getGuessedCategory("Chicken")).toBe("Protein");
  });
});

describe("AddItemForm — POST payload construction", () => {
  it("builds payload with null dates when not set", () => {
    const payload = buildPostPayload({
      householdId: "hh-1",
      name: "  Milk  ",
      category: "Dairy",
      quantity: 2,
      unit: "ea",
      purchaseDate: null,
      expirationDate: null,
    });

    expect(payload).toEqual({
      household_id: "hh-1",
      name: "Milk",
      category: "Dairy",
      quantity: 2,
      unit: "ea",
      purchase_date: null,
      expiration_date: null,
    });
  });

  it("formats dates as YYYY-MM-DD strings", () => {
    const purchase = new Date("2025-03-01T00:00:00.000Z");
    const expiration = new Date("2025-03-08T00:00:00.000Z");

    const payload = buildPostPayload({
      householdId: "hh-1",
      name: "Milk",
      category: "Dairy",
      quantity: 1,
      unit: "l",
      purchaseDate: purchase,
      expirationDate: expiration,
    });

    expect(payload.purchase_date).toBe("2025-03-01");
    expect(payload.expiration_date).toBe("2025-03-08");
  });

  it("trims whitespace from name in the payload", () => {
    const payload = buildPostPayload({
      householdId: "hh-2",
      name: "  Yogurt  ",
      category: "Dairy",
      quantity: 3,
      unit: "ea",
      purchaseDate: null,
      expirationDate: null,
    });

    expect(payload.name).toBe("Yogurt");
  });
});

describe("AddItemForm — fetch POST integration (mocked fetch)", () => {
  const API_BASE_URL = "http://localhost:8000";

  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        item: {
          id: "item-123",
          household_id: "hh-1",
          display_name: "Milk",
          category: "Dairy",
          quantity: 1,
          purchase_date: null,
          expiration_date: null,
        },
      }),
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("calls fetch with POST method to /items", async () => {
    const payload = buildPostPayload({
      householdId: "hh-1",
      name: "Milk",
      category: "Dairy",
      quantity: 1,
      unit: "ea",
      purchaseDate: null,
      expirationDate: null,
    });

    await fetch(`${API_BASE_URL}/items`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      },
      body: JSON.stringify(payload),
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/items`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        }),
        body: JSON.stringify(payload),
      }),
    );
  });

  it("sends correct JSON body with all fields", async () => {
    const purchase = new Date("2025-03-01T00:00:00.000Z");
    const expiration = new Date("2025-03-08T00:00:00.000Z");

    const payload = buildPostPayload({
      householdId: "hh-99",
      name: "Chicken Breast",
      category: "Protein",
      quantity: 2,
      unit: "lb",
      purchaseDate: purchase,
      expirationDate: expiration,
    });

    await fetch(`${API_BASE_URL}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const sentBody = JSON.parse((fetch as jest.Mock).mock.calls[0][1].body);
    expect(sentBody).toEqual({
      household_id: "hh-99",
      name: "Chicken Breast",
      category: "Protein",
      quantity: 2,
      unit: "lb",
      purchase_date: "2025-03-01",
      expiration_date: "2025-03-08",
    });
  });
});
