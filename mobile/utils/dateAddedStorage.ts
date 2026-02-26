import AsyncStorage from "@react-native-async-storage/async-storage";

export const PREFIX = "@kit/dateAdded/";

export function dateAddedKey(itemId: string): string {
  return `${PREFIX}${itemId}`;
}

export async function getDateAdded(itemId: string): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(dateAddedKey(itemId));
    return raw ?? null;
  } catch {
    return null;
  }
}

export async function setDateAdded(
  itemId: string,
  isoDate: string,
): Promise<void> {
  try {
    await AsyncStorage.setItem(dateAddedKey(itemId), isoDate);
  } catch {
    // Non-fatal; UI will simply fall back to purchase_date or unknown.
  }
}

export async function getAllDateAdded(): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const dateKeys = keys.filter((k) => k.startsWith(PREFIX));
    if (dateKeys.length === 0) return result;

    const entries = await AsyncStorage.multiGet(dateKeys);
    for (const [key, value] of entries) {
      if (!key || value == null) continue;
      const id = key.substring(PREFIX.length);
      if (!id) continue;
      result.set(id, value);
    }
  } catch {
    // On error, return what we have (possibly empty).
  }
  return result;
}

