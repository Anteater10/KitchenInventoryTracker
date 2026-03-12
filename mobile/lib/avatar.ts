import { supabase } from "@/lib/supabase";

/**
 * Converts an avatar value (storage path or full Supabase storage URL) to a storage path.
 */
export function avatarUrlToPath(v: string): string {
  if (!v) return "";
  if (!v.startsWith("http")) return v;
  const m = v.match(/\/object\/(?:public|sign)\/[^/]+\/(.+?)(\?.*)?$/);
  return m?.[1] ?? "";
}

/**
 * Session-stable cache-bust tokens keyed by storage path.
 * Each path gets a single timestamp on first encounter so the URL stays
 * constant across re-renders, letting React Native cache the image.
 */
const bustTokens = new Map<string, number>();

/**
 * Call after the current user updates their own avatar to force a fresh fetch.
 */
export function invalidateAvatarCache(avatarValue: string): void {
  const path = avatarUrlToPath(avatarValue.trim());
  if (path) bustTokens.delete(path);
}

/**
 * Resolves profile avatar_url (path or full URL) to a public URL suitable for display,
 * with a session-stable cache-bust token so images load once and stay cached.
 */
export function avatarUrlToRenderUrl(avatarValue: string): string {
  const path = avatarUrlToPath(avatarValue.trim());
  if (!path) return "";
  if (!bustTokens.has(path)) {
    bustTokens.set(path, Date.now());
  }
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  const url = data.publicUrl;
  return `${url}${url.includes("?") ? "&" : "?"}t=${bustTokens.get(path)}`;
}
