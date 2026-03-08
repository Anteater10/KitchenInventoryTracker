jest.mock("@/context/inventory-context", () => ({
  API_BASE_URL: "http://test-api",
}));

const mockFetch = jest.fn();
global.fetch = mockFetch;

import { fetchProductByBarcode } from "../../utils/barcodeProduct";

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchProductByBarcode", () => {
  it("calls correct URL with barcode", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ product_name: "Milk" }),
    });
    await fetchProductByBarcode("1234567890");
    expect(mockFetch).toHaveBeenCalledWith(
      "http://test-api/product/1234567890",
      expect.any(Object),
    );
  });

  it("includes Authorization header when accessToken provided", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ product_name: "Milk" }),
    });
    await fetchProductByBarcode("123", "my-token");
    const callArgs = mockFetch.mock.calls[0][1];
    expect(callArgs.headers.Authorization).toBe("Bearer my-token");
  });

  it("omits Authorization header when accessToken not provided", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ product_name: "Milk" }),
    });
    await fetchProductByBarcode("123");
    const callArgs = mockFetch.mock.calls[0][1];
    expect(callArgs.headers.Authorization).toBeUndefined();
  });

  it("returns parsed JSON on success", async () => {
    const data = { product_name: "Milk", brand: "Organic" };
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(data),
    });
    const result = await fetchProductByBarcode("123");
    expect(result).toEqual(data);
  });

  it("throws Error when response is not ok (status 404)", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404 });
    await expect(fetchProductByBarcode("000")).rejects.toThrow("Failed to fetch product");
  });

  it("throws Error when response is not ok (status 500)", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });
    await expect(fetchProductByBarcode("000")).rejects.toThrow("Failed to fetch product");
  });
});
