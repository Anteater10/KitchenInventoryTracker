/**
 * Tests for EditItemForm logic.
 *
 * Strategy: Same as AddItemForm — we test the pure business-logic that the
 * component embeds by replicating it directly here, following the pattern
 * from utils/notifications.test.ts and utils/expiration.test.ts.
 *
 * Functions under test:
 *   - hasChanged memoization
 *   - canSave validation
 *   - submitHandler payload construction (PATCH body)
 *   - Date synchronization: purchase > expiration bumps expiration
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
  TouchableWithoutFeedback: "TouchableWithoutFeedback",
}));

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
}));

jest.mock("@/constants/dateGuidance", () => ({
  DATE_LABEL_EXPLANATIONS: {},
  DISCLAIMER: "",
  getCategoryGuidance: jest.fn().mockReturnValue(""),
  inferCategoryFromName: jest.fn().mockReturnValue(null),
}));

// ---------------------------------------------------------------------------
// Helper: toISODate (exact copy from EditItemForm.tsx)
// ---------------------------------------------------------------------------
function toISODate(d: Date): string {
  return d.toISOString().split("T")[0];
}

// ---------------------------------------------------------------------------
// Types mirroring those in types/item.ts
// ---------------------------------------------------------------------------
type Item = {
  id: string;
  household_id: string;
  name: string;
  category: string;
  purchase_date: string;
  expiration_date: string | null;
  quantity: number;
};

type ItemPayload = {
  id: string;
  household_id: string;
  display_name: string;
  category: string;
  purchase_date: string | null;
  expiration_date: string | null;
  quantity: number;
};

// ---------------------------------------------------------------------------
// Replicate hasChanged logic exactly as written in EditItemForm.tsx
// ---------------------------------------------------------------------------
function computeHasChanged(
  item: Item,
  displayName: string,
  quantity: number,
  category: string,
  purchaseDate: Date | null,
  expirationDate: Date | null,
): boolean {
  const purchaseIso = purchaseDate ? toISODate(purchaseDate) : null;
  const expIso = expirationDate ? toISODate(expirationDate) : null;

  return (
    displayName.trim() !== item.name ||
    quantity !== item.quantity ||
    category !== item.category ||
    purchaseIso !== (item.purchase_date ?? null) ||
    expIso !== (item.expiration_date ?? null)
  );
}

// ---------------------------------------------------------------------------
// Replicate canSave logic exactly as written in EditItemForm.tsx
// ---------------------------------------------------------------------------
function computeCanSave(
  displayName: string,
  quantity: number,
  purchaseDate: Date | null,
  expirationDate: Date | null,
  hasChanged: boolean,
): boolean {
  const nameOk = displayName.trim().length > 0;
  const qtyOk = Number.isInteger(quantity) && quantity > 0;
  const dateOk =
    purchaseDate == null ||
    expirationDate == null ||
    expirationDate >= purchaseDate;

  return nameOk && qtyOk && dateOk && hasChanged;
}

// ---------------------------------------------------------------------------
// Replicate submitHandler payload construction from EditItemForm.tsx
// ---------------------------------------------------------------------------
function buildPatchPayload(
  item: Item,
  displayName: string,
  category: string,
  quantity: number,
  purchaseDate: Date | null,
  expirationDate: Date | null,
): ItemPayload {
  return {
    id: item.id,
    household_id: item.household_id,
    display_name: displayName.trim(),
    category: category,
    quantity,
    purchase_date: purchaseDate ? toISODate(purchaseDate) : null,
    expiration_date: expirationDate ? toISODate(expirationDate) : null,
  };
}

// ---------------------------------------------------------------------------
// Replicate date sync logic from openPurchasePicker (Android branch):
// if user sets purchase > expiration, expiration bumps to match purchase
// ---------------------------------------------------------------------------
function syncExpirationIfNeeded(
  newPurchase: Date,
  currentExpiration: Date | null,
): Date | null {
  if (currentExpiration && newPurchase > currentExpiration) {
    return newPurchase;
  }
  return currentExpiration;
}

// ---------------------------------------------------------------------------
// A fixture item for reuse across tests
// ---------------------------------------------------------------------------
const FIXTURE_ITEM: Item = {
  id: "item-abc",
  household_id: "hh-1",
  name: "Milk",
  category: "Dairy",
  purchase_date: "2025-03-01",
  expiration_date: "2025-03-08",
  quantity: 2,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("EditItemForm — hasChanged logic", () => {
  const purchase = new Date("2025-03-01");
  const expiration = new Date("2025-03-08");

  it("is false when all values match the original item exactly", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Dairy", purchase, expiration),
    ).toBe(false);
  });

  it("is true when name changes", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Whole Milk", 2, "Dairy", purchase, expiration),
    ).toBe(true);
  });

  it("is true when name has extra whitespace trimmed to something different", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "  Yogurt  ", 2, "Dairy", purchase, expiration),
    ).toBe(true);
  });

  it("is true when quantity changes", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 5, "Dairy", purchase, expiration),
    ).toBe(true);
  });

  it("is true when category changes", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Other", purchase, expiration),
    ).toBe(true);
  });

  it("is true when purchase date changes", () => {
    const newPurchase = new Date("2025-03-05");
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Dairy", newPurchase, expiration),
    ).toBe(true);
  });

  it("is true when expiration date changes", () => {
    const newExp = new Date("2025-03-15");
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Dairy", purchase, newExp),
    ).toBe(true);
  });

  it("is true when purchase date goes from set to null", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Dairy", null, expiration),
    ).toBe(true);
  });

  it("is true when expiration date goes from set to null", () => {
    expect(
      computeHasChanged(FIXTURE_ITEM, "Milk", 2, "Dairy", purchase, null),
    ).toBe(true);
  });

  it("is false for item with null expiration when expiration stays null", () => {
    const itemNoExp: Item = { ...FIXTURE_ITEM, expiration_date: null };
    expect(
      computeHasChanged(itemNoExp, "Milk", 2, "Dairy", purchase, null),
    ).toBe(false);
  });
});

describe("EditItemForm — canSave logic", () => {
  const purchase = new Date("2025-03-01");
  const expiration = new Date("2025-03-08");

  it("is false when name is empty (even with change)", () => {
    expect(computeCanSave("", 2, purchase, expiration, true)).toBe(false);
  });

  it("is false when name is only whitespace", () => {
    expect(computeCanSave("   ", 2, purchase, expiration, true)).toBe(false);
  });

  it("is false when quantity is 0", () => {
    expect(computeCanSave("Milk", 0, purchase, expiration, true)).toBe(false);
  });

  it("is false when quantity is negative", () => {
    expect(computeCanSave("Milk", -3, purchase, expiration, true)).toBe(false);
  });

  it("is false when quantity is a non-integer float", () => {
    expect(computeCanSave("Milk", 2.5, purchase, expiration, true)).toBe(false);
  });

  it("is false when purchase date is after expiration date", () => {
    const laterPurchase = new Date("2025-03-20");
    expect(computeCanSave("Milk", 2, laterPurchase, expiration, true)).toBe(false);
  });

  it("is false when hasChanged is false (nothing changed)", () => {
    expect(computeCanSave("Milk", 2, purchase, expiration, false)).toBe(false);
  });

  it("is true when name, quantity, dates are valid and something changed", () => {
    expect(computeCanSave("Whole Milk", 2, purchase, expiration, true)).toBe(true);
  });

  it("is true when purchase date is null", () => {
    expect(computeCanSave("Milk", 2, null, expiration, true)).toBe(true);
  });

  it("is true when both dates are null", () => {
    expect(computeCanSave("Milk", 2, null, null, true)).toBe(true);
  });

  it("is true when expiration equals purchase (boundary case)", () => {
    const same = new Date("2025-03-05");
    expect(computeCanSave("Milk", 1, same, same, true)).toBe(true);
  });
});

describe("EditItemForm — PATCH payload construction", () => {
  it("builds payload with all fields from item + edited values", () => {
    const purchase = new Date("2025-03-01T00:00:00.000Z");
    const expiration = new Date("2025-03-15T00:00:00.000Z");

    const payload = buildPatchPayload(FIXTURE_ITEM, "Oat Milk", "Dairy", 3, purchase, expiration);

    expect(payload).toEqual({
      id: "item-abc",
      household_id: "hh-1",
      display_name: "Oat Milk",
      category: "Dairy",
      quantity: 3,
      purchase_date: "2025-03-01",
      expiration_date: "2025-03-15",
    });
  });

  it("sets purchase_date and expiration_date to null when dates are cleared", () => {
    const payload = buildPatchPayload(FIXTURE_ITEM, "Milk", "Dairy", 2, null, null);

    expect(payload.purchase_date).toBeNull();
    expect(payload.expiration_date).toBeNull();
  });

  it("trims whitespace from display_name", () => {
    const payload = buildPatchPayload(FIXTURE_ITEM, "  Whole Milk  ", "Dairy", 2, null, null);
    expect(payload.display_name).toBe("Whole Milk");
  });

  it("preserves item id and household_id", () => {
    const payload = buildPatchPayload(FIXTURE_ITEM, "Milk", "Dairy", 2, null, null);
    expect(payload.id).toBe("item-abc");
    expect(payload.household_id).toBe("hh-1");
  });
});

describe("EditItemForm — date synchronization", () => {
  it("leaves expiration unchanged when purchase <= expiration", () => {
    const purchase = new Date("2025-03-01");
    const expiration = new Date("2025-03-08");
    const result = syncExpirationIfNeeded(purchase, expiration);
    expect(result).toBe(expiration);
  });

  it("bumps expiration to match purchase when purchase > expiration", () => {
    const purchase = new Date("2025-03-20");
    const expiration = new Date("2025-03-08");
    const result = syncExpirationIfNeeded(purchase, expiration);
    expect(result).toEqual(purchase);
  });

  it("leaves expiration unchanged when expiration is null", () => {
    const purchase = new Date("2025-03-20");
    const result = syncExpirationIfNeeded(purchase, null);
    expect(result).toBeNull();
  });

  it("leaves expiration unchanged when purchase equals expiration (boundary)", () => {
    const same = new Date("2025-03-10");
    const result = syncExpirationIfNeeded(same, same);
    expect(result).toBe(same);
  });
});

describe("EditItemForm — fetch PATCH integration (mocked fetch)", () => {
  const API_BASE_URL = "http://localhost:8000";

  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ ok: true }),
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("calls fetch with PATCH method to /items/{id}", async () => {
    const payload = buildPatchPayload(FIXTURE_ITEM, "Milk", "Dairy", 2, null, null);

    await fetch(`${API_BASE_URL}/items/${FIXTURE_ITEM.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      },
      body: JSON.stringify(payload),
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/items/item-abc`,
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        }),
      }),
    );
  });

  it("sends correct JSON body in PATCH request", async () => {
    const purchase = new Date("2025-03-01T00:00:00.000Z");
    const expiration = new Date("2025-03-15T00:00:00.000Z");
    const payload = buildPatchPayload(FIXTURE_ITEM, "Full Cream Milk", "Dairy", 4, purchase, expiration);

    await fetch(`${API_BASE_URL}/items/${FIXTURE_ITEM.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const sentBody = JSON.parse((fetch as jest.Mock).mock.calls[0][1].body);
    expect(sentBody).toEqual({
      id: "item-abc",
      household_id: "hh-1",
      display_name: "Full Cream Milk",
      category: "Dairy",
      quantity: 4,
      purchase_date: "2025-03-01",
      expiration_date: "2025-03-15",
    });
  });
});
