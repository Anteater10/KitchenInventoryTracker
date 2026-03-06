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
 * Resolves profile avatar_url (path or full URL) to a public URL suitable for display,
 * with cache-busting so updates are visible.
 */
export function avatarUrlToRenderUrl(avatarValue: string): string {
  const path = avatarUrlToPath(avatarValue.trim());
  if (!path) return "";
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  const url = data.publicUrl;
  return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
}
