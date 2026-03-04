import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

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
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ error: string | null; needsEmailConfirm: boolean }>;
  signOut: () => Promise<void>;
  setActiveHouseholdId: (householdId: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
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

  const hydrateUser = async (nextSession: Session | null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);
    if (!nextSession?.user) {
      setProfile(null);
      setMemberships([]);
      setActiveHouseholdIdState(null);
      return;
    }

    const nextProfile = await ensureProfile(nextSession.user.id);
    const nextMemberships = await fetchMemberships(nextSession.user.id);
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

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      hydrateUser(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    return null;
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message, needsEmailConfirm: false };

    const needsEmailConfirm = !data.session;
    return { error: null, needsEmailConfirm };
  };

  const signOut = async () => {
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
      signIn,
      signUp,
      signOut,
      setActiveHouseholdId,
      refreshProfile,
    }),
    [session, user, profile, memberships, activeHouseholdId, loading]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
