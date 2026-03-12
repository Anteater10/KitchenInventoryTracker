import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";

type Profile = {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  default_household_id: string | null;
};

type HouseholdMembership = {
  household_id: string;
  role: "owner" | "member" | "viewer";
};

type AuthCtx = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: HouseholdMembership[];
  activeHouseholdId: string | null;
  loading: boolean;
  sessionExpired: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  sendEmailOtp: (email: string) => Promise<string | null>;
  signInWithEmailOtp: (email: string, code: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<string | null>;
  signUp: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ error: string | null; needsEmailConfirm: boolean }>;
  signOut: () => Promise<void>;
  setActiveHouseholdId: (householdId: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  acknowledgeSessionExpiry: () => Promise<void>;
  /** Attempt to refresh the session token. Returns true if successful. */
  refreshSession: () => Promise<boolean>;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, display_name, avatar_url, default_household_id")
    .eq("user_id", userId)
    .single();

  if (error && error.code !== "PGRST116") {
    console.error("Failed to fetch profile:", error);
    return null;
  }
  return data ?? null;
}

async function ensureProfile(userId: string, displayName?: string) {
  return fetchProfile(userId);
}

async function fetchMemberships(userId: string): Promise<HouseholdMembership[]> {
  const { data, error } = await supabase
    .from("household_memberships")
    .select("household_id, role")
    .eq("user_id", userId);

  if (error) {
    console.error("Failed to fetch memberships:", error);
    return [];
  }
  return (data ?? []) as HouseholdMembership[];
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<HouseholdMembership[]>([]);
  const [activeHouseholdId, setActiveHouseholdIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  // Track whether sign-out was user-initiated so we can distinguish from token expiry.
  const userInitiatedSignOut = useRef(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const clearPasswordRecovery = async () => {
    await supabase.auth.signOut();
    setIsPasswordRecovery(false);
  };

  const hydrateUser = async (nextSession: Session | null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);
    if (!nextSession?.user) {
      setProfile(null);
      setMemberships([]);
      setActiveHouseholdIdState(null);
      return;
    }

    let nextProfile = await ensureProfile(nextSession.user.id);
    const nextMemberships = await fetchMemberships(nextSession.user.id);

    // Sync display_name from auth metadata to profile if profile has none
    const metaName = (nextSession.user.user_metadata?.display_name ?? "").trim();
    if (metaName && !nextProfile?.display_name?.trim()) {
      const { error: updateErr } = await supabase
        .from("profiles")
        .update({ display_name: metaName })
        .eq("user_id", nextSession.user.id);
      if (!updateErr) {
        nextProfile = nextProfile
          ? { ...nextProfile, display_name: metaName }
          : { user_id: nextSession.user.id, display_name: metaName, avatar_url: null, default_household_id: null };
      }
    }

    setProfile(nextProfile);
    setMemberships(nextMemberships);

    const preferred =
      nextProfile?.default_household_id ?? nextMemberships[0]?.household_id ?? null;
    setActiveHouseholdIdState(preferred);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (mounted) await hydrateUser(data.session);
      } catch (err: any) {
        // Stale or invalid refresh token (e.g. signed out elsewhere, server reset).
        // Clear local session so user can sign in again.
        const isRefreshTokenError =
          err?.message?.includes("Refresh Token") || err?.message?.includes("refresh_token");
        if (isRefreshTokenError) {
          void supabase.auth.signOut();
          if (mounted) await hydrateUser(null);
        } else {
          console.error("Auth getSession error:", err);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Detect token expiry: session went away but user didn't explicitly sign out.
      if (event === "SIGNED_OUT" && !userInitiatedSignOut.current && session) {
        setSessionExpired(true);
      }
      userInitiatedSignOut.current = false;
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
      hydrateUser(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // Handle deep links carrying recovery tokens (e.g. password reset email link)
  // Supports both implicit flow (#access_token=...) and PKCE flow (?code=...)
  useEffect(() => {
    const handleDeepLink = async (event: { url: string }) => {
      const url = event.url;
      if (!url) return;

      // PKCE flow: Supabase redirects with ?code=... query parameter
      const queryString = url.split("?")[1]?.split("#")[0];
      if (queryString) {
        const queryParams = new URLSearchParams(queryString);
        const code = queryParams.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            console.error("Failed to exchange recovery code:", error.message);
          }
          // onAuthStateChange will fire PASSWORD_RECOVERY and set the flag
          return;
        }
      }

      // Implicit flow: tokens in URL fragment (#access_token=...&type=recovery)
      const fragment = url.split("#")[1];
      if (!fragment) return;

      const params = new URLSearchParams(fragment);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const type = params.get("type");

      if (accessToken && refreshToken && type === "recovery") {
        setIsPasswordRecovery(true);
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    const sub = Linking.addEventListener("url", handleDeepLink);
    return () => {
      sub.remove();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    return null;
  };

  const sendEmailOtp = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (error) return error.message;
    return null;
  };

  const signInWithEmailOtp = async (email: string, code: string) => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: "email",
    });
    if (error) return error.message;
    return null;
  };

  const signInWithGoogle = async () => {
    const redirectTo = Linking.createURL("/");

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });

    if (error || !data.url) return error?.message ?? "Failed to start Google sign-in";

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    if (result.type === "success") {
      const fragment = result.url.split("#")[1];
      if (fragment) {
        const params = new URLSearchParams(fragment);
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");
        if (access_token && refresh_token) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          if (sessionError) return sessionError.message;
        }
      }
    }

    return null;
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    const trimmedName = (displayName ?? "").trim() || undefined;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: trimmedName ? { data: { display_name: trimmedName } } : undefined,
    });
    if (error) return { error: error.message, needsEmailConfirm: false };

    const needsEmailConfirm = !data.session;
    return { error: null, needsEmailConfirm };
  };

  const signOut = async () => {
    userInitiatedSignOut.current = true;
    await supabase.auth.signOut();
  };

  const setActiveHouseholdId = async (householdId: string) => {
    if (!user) return;
    setActiveHouseholdIdState(householdId);
    const { error } = await supabase
      .from("profiles")
      .update({ default_household_id: householdId })
      .eq("user_id", user.id);
    if (error) {
      console.error("Failed to update default household:", error);
    }
  };

  const acknowledgeSessionExpiry = useCallback(async () => {
    setSessionExpired(false);
    userInitiatedSignOut.current = true;
    await supabase.auth.signOut();
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session) {
        setSessionExpired(true);
        return false;
      }
      return true;
    } catch {
      setSessionExpired(true);
      return false;
    }
  }, []);

  const refreshProfile = async () => {
    if (!user) return;
    const nextProfile = await fetchProfile(user.id);
    const nextMemberships = await fetchMemberships(user.id);
    setProfile(nextProfile);
    setMemberships(nextMemberships);
    // Only set active to a household that is still in memberships (avoids broken state after leave/delete)
    const preferred =
      nextProfile?.default_household_id ?? nextMemberships[0]?.household_id ?? null;
    const stillMember =
      preferred && nextMemberships.some((m) => m.household_id === preferred);
    setActiveHouseholdIdState(stillMember ? preferred : (nextMemberships[0]?.household_id ?? null));
  };

  const value = useMemo<AuthCtx>(
    () => ({
      session,
      user,
      profile,
      memberships,
      activeHouseholdId,
      loading,
      sessionExpired,
      signIn,
      sendEmailOtp,
      signInWithEmailOtp,
      signInWithGoogle,
      signUp,
      signOut,
      setActiveHouseholdId,
      refreshProfile,
      acknowledgeSessionExpiry,
      refreshSession,
      isPasswordRecovery,
      clearPasswordRecovery,
    }),
    [session, user, profile, memberships, activeHouseholdId, loading, sessionExpired, acknowledgeSessionExpiry, refreshSession, isPasswordRecovery]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
