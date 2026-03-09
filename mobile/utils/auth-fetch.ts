import { supabase } from "@/lib/supabase";

/**
 * Wrapper around fetch that intercepts 401 responses.
 * On 401, attempts to refresh the session and retry the request once.
 * If refresh fails, calls `onSessionExpired` so the UI can show the expiry screen.
 */
export async function authFetch(
  url: string,
  options: RequestInit | undefined,
  accessToken: string | undefined,
  onSessionExpired: () => void,
): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string> | undefined),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status !== 401) {
    return response;
  }

  // 401 — attempt to refresh the token and retry once.
  const { data, error } = await supabase.auth.refreshSession();
  if (error || !data.session) {
    onSessionExpired();
    return response;
  }

  const retryHeaders: Record<string, string> = {
    ...(options?.headers as Record<string, string> | undefined),
    Authorization: `Bearer ${data.session.access_token}`,
  };

  return fetch(url, { ...options, headers: retryHeaders });
}
