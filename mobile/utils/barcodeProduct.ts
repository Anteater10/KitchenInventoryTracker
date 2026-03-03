import { API_BASE_URL } from "@/context/inventory-context";

export async function fetchProductByBarcode(
  barcode: string,
  accessToken?: string
) {
  const resp = await fetch(
    `${API_BASE_URL}/product/${barcode}`,
    {
      headers: {
        ...(accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : {}),
      },
    }
  );

  if (!resp.ok) {
    throw new Error("Failed to fetch product");
  }

  return resp.json();
}