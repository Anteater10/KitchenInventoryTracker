// mobile/context/profiles-context.tsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { File } from "expo-file-system";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/auth-context";

WebBrowser.maybeCompleteAuthSession();

type ProfilesCtx = {
  displayName: string;
  setDisplayName: (v: string) => void;

  email: string;

  avatarUrl: string;
  setAvatarUrl: (v: string) => void;
  avatarRenderUrl: string;

  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;

  accountError: string | null;
  accountStatus: string | null;
  passwordError: string | null;
  passwordStatus: string | null;

  isSavingAccount: boolean;
  isSavingPassword: boolean;
  isUploadingAvatar: boolean;
  isLinkingGoogle: boolean;

  accountDirty: boolean;
  canSavePassword: boolean;

  isDeletingAccount: boolean;
  deleteAccountError: string | null;
  deleteAccountStatus: string | null;
  deleteAccount: () => Promise<void>;
  clearDeleteAccountMessages: () => void;

  isGoogleLinked: boolean;
  canUnlinkGoogle: boolean;

  isUnlinkingGoogle: boolean;
  unlinkGoogleError: string | null;
  unlinkGoogleStatus: string | null;

  handleUnlinkGoogle: () => Promise<void>;
  clearGoogleMessages: () => void;

  pickProfileImage: () => Promise<void>;
  handleLinkGoogle: () => Promise<void>;
  handleSaveAccount: () => Promise<void>;
  handleSavePassword: () => Promise<void>;

  clearAccountMessages: () => void;
};

const Ctx = createContext<ProfilesCtx | null>(null);

const b64ToBytes = (b64: string) => {
  const bin = globalThis.atob(b64.includes(",") ? b64.split(",")[1] : b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const uriToBytes = async (uri: string) => b64ToBytes(await new File(uri).base64());

const extAndType = (uri: string, mime?: string | null) => {
  const ct = mime ?? "";
  if (ct.startsWith("image/")) {
    const raw = ct.split("/")[1] || "jpg";
    return { ext: raw === "jpeg" ? "jpg" : raw, contentType: ct };
  }
  const u = uri.toLowerCase();
  if (u.endsWith(".png")) return { ext: "png", contentType: "image/png" };
  if (u.endsWith(".webp")) return { ext: "webp", contentType: "image/webp" };
  if (u.endsWith(".heic") || u.endsWith(".heif")) return { ext: "heic", contentType: "image/heic" };
  return { ext: "jpg", contentType: "image/jpeg" };
};

const toPath = (v: string) => {
  if (!v) return "";
  if (!v.startsWith("http")) return v;
  const m = v.match(/\/object\/(?:public|sign)\/[^/]+\/(.+?)(\?.*)?$/);
  return m?.[1] ?? "";
};

const resolveAvatarUrl = (avatarValue: string) => {
  const path = toPath(avatarValue);
  if (!path) return "";
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  const url = data.publicUrl;
  return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
};

export function ProfilesProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, refreshProfile } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? "");
  const [avatarRenderUrl, setAvatarRenderUrl] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);

  const [isSavingAccount, setIsSavingAccount] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isLinkingGoogle, setIsLinkingGoogle] = useState(false);

  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [deleteAccountStatus, setDeleteAccountStatus] = useState<string | null>(null);

  const [isUnlinkingGoogle, setIsUnlinkingGoogle] = useState(false);
  const [unlinkGoogleError, setUnlinkGoogleError] = useState<string | null>(null);
  const [unlinkGoogleStatus, setUnlinkGoogleStatus] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.display_name ?? "");
    setAvatarUrl(profile?.avatar_url ?? "");
  }, [profile?.display_name, profile?.avatar_url]);

  useEffect(() => {
    setEmail(user?.email ?? "");
  }, [user?.email]);

  useEffect(() => {
    setAvatarRenderUrl(resolveAvatarUrl(avatarUrl));
  }, [avatarUrl]);

  const clearAccountMessages = useCallback(() => {
    setAccountError(null);
    setAccountStatus(null);
  }, []);

  const clearDeleteAccountMessages = useCallback(() => {
    setDeleteAccountError(null);
    setDeleteAccountStatus(null);
  }, []);

  const clearGoogleMessages = useCallback(() => {
    setAccountError(null);
    setAccountStatus(null);
    setUnlinkGoogleError(null);
    setUnlinkGoogleStatus(null);
  }, []);

  const accountDirty = useMemo(() => {
    const initName = (profile?.display_name ?? "").trim();
    const initAvatar = (profile?.avatar_url ?? "").trim();
    return displayName.trim() !== initName || avatarUrl.trim() !== initAvatar;
  }, [avatarUrl, displayName, profile?.avatar_url, profile?.display_name]);

  const canSavePassword = useMemo(() => {
    const p = newPassword.trim();
    const c = confirmPassword.trim();
    return p.length >= 8 && p === c;
  }, [confirmPassword, newPassword]);

  const pickProfileImage = useCallback(async () => {
    if (!user) return;

    setAccountError(null);
    setAccountStatus(null);
    const previousAvatar = avatarUrl;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setAccountError("Photo library permission is required to select a profile picture.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
      selectionLimit: 1,
    });
    if (result.canceled) return;

    const asset = result.assets?.[0];
    if (!asset?.uri) {
      setAccountError("Failed to pick image.");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const { ext, contentType } = extAndType(asset.uri, asset.mimeType ?? null);
      const bytes = await uriToBytes(asset.uri);
      if (!bytes.byteLength) throw new Error("Selected image is empty (0 bytes).");

      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, bytes, {
        contentType,
        upsert: true,
        cacheControl: "3600",
      });
      if (error) throw error;

      setAvatarUrl(path);

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ avatar_url: path })
        .eq("user_id", user.id);
      if (profileError) throw profileError;

      const { error: authError } = await supabase.auth.updateUser({
        data: { avatar_url: path },
      });
      if (authError) throw authError;

      await refreshProfile();
      setAccountStatus("Profile picture uploaded and saved.");
    } catch (e: any) {
      setAvatarUrl(previousAvatar);
      setAccountError(e?.message ?? "Failed to upload profile picture.");
    } finally {
      setIsUploadingAvatar(false);
    }
  }, [avatarUrl, refreshProfile, user]);

  const handleLinkGoogle = useCallback(async () => {
    if (!user) return;

    setAccountError(null);
    setAccountStatus(null);
    setIsLinkingGoogle(true);

    try {
      const redirectTo = Linking.createURL("auth/callback");
      const authAny = supabase.auth as any;

      const { data, error } = await authAny.linkIdentity({
        provider: "google",
        options: { redirectTo },
      });
      if (error) throw error;

      const url = data?.url as string | undefined;
      if (!url) throw new Error("Failed to start Google linking flow.");

      const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
      if (result.type !== "success") throw new Error("Google linking was cancelled.");

      await refreshProfile();
      setAccountStatus("Google account linked.");
    } catch (e: any) {
      setAccountError(e?.message ?? "Failed to link Google account.");
    } finally {
      setIsLinkingGoogle(false);
    }
  }, [refreshProfile, user]);

  const handleSaveAccount = useCallback(async () => {
    if (!user) return;

    setAccountError(null);
    setAccountStatus(null);

    const nextName = displayName.trim();
    const nextAvatar = avatarUrl.trim();

    if (!nextName) {
      setAccountError("Display name cannot be empty.");
      return;
    }

    setIsSavingAccount(true);
    try {
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ display_name: nextName, avatar_url: nextAvatar || null })
        .eq("user_id", user.id);
      if (profileError) throw profileError;

      const { error: authError } = await supabase.auth.updateUser({
        data: { display_name: nextName, avatar_url: nextAvatar || null },
      });
      if (authError) throw authError;

      await refreshProfile();
      setAccountStatus("Profile updated.");
    } catch (e: any) {
      setAccountError(e?.message ?? "Failed to update profile.");
    } finally {
      setIsSavingAccount(false);
    }
  }, [avatarUrl, displayName, refreshProfile, user]);

  const handleSavePassword = useCallback(async () => {
    setPasswordError(null);
    setPasswordStatus(null);

    const p = newPassword.trim();
    const c = confirmPassword.trim();

    if (p.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (p !== c) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: p });
      if (error) throw error;

      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus("Password updated.");
    } catch (e: any) {
      setPasswordError(e?.message ?? "Failed to update password.");
    } finally {
      setIsSavingPassword(false);
    }
  }, [confirmPassword, newPassword]);

  const deleteAccount = useCallback(async () => {
    setDeleteAccountError(null);
    setDeleteAccountStatus(null);

    if (isDeletingAccount) return;

    setIsDeletingAccount(true);
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;

      const token = data.session?.access_token;
      if (!token) throw new Error("Missing session token.");

      const base = (process.env.EXPO_PUBLIC_API_BASE ?? "").replace(/\/+$/, "");
      if (!base) throw new Error("Missing EXPO_PUBLIC_API_BASE.");

      const res = await fetch(`${base}/account`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        const msg = json?.message || json?.detail || "Failed to delete account.";
        throw new Error(msg);
      }

      setDeleteAccountStatus("Account deleted.");
      await supabase.auth.signOut();
    } catch (e: any) {
      setDeleteAccountError(e?.message ?? "Failed to delete account.");
    } finally {
      setIsDeletingAccount(false);
    }
  }, [isDeletingAccount]);

  const providers = useMemo(() => {
    const list = (user as any)?.app_metadata?.providers;
    return Array.isArray(list) ? (list as string[]) : [];
  }, [user]);

  const identities = useMemo(() => {
    const list = (user as any)?.identities;
    return Array.isArray(list) ? list : [];
  }, [user]);

  const isGoogleLinked = useMemo(() => {
    if (providers.includes("google")) return true;
    return identities.some((i: any) => i?.provider === "google");
  }, [providers, identities]);

  const hasEmailProvider = useMemo(() => {
    if (providers.includes("email")) return true;
    return identities.some((i: any) => i?.provider === "email");
  }, [providers, identities]);

  const canUnlinkGoogle = useMemo(() => {
    return isGoogleLinked && hasEmailProvider;
  }, [isGoogleLinked, hasEmailProvider]);

    const handleUnlinkGoogle = useCallback(async () => {
    if (!user) return;

    setUnlinkGoogleError(null);
    setUnlinkGoogleStatus(null);

    if (!isGoogleLinked) {
      setUnlinkGoogleError("Google account is not linked.");
      return;
    }
    if (!hasEmailProvider) {
      setUnlinkGoogleError("You can’t unlink Google because you don’t have an email/password sign-in set up.");
      return;
    }

    setIsUnlinkingGoogle(true);
    try {
      const authAny = supabase.auth as any;
      const { error } = await authAny.unlinkIdentity({ provider: "google" });
      if (error) throw error;

      await refreshProfile();
      setUnlinkGoogleStatus("Google account unlinked.");
    } catch (e: any) {
      setUnlinkGoogleError(e?.message ?? "Failed to unlink Google account.");
    } finally {
      setIsUnlinkingGoogle(false);
    }
  }, [user, isGoogleLinked, hasEmailProvider, refreshProfile]);

  const value: ProfilesCtx = {
    displayName,
    setDisplayName,
    email,
    avatarUrl,
    setAvatarUrl,
    avatarRenderUrl,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    accountError,
    accountStatus,
    passwordError,
    passwordStatus,
    isSavingAccount,
    isSavingPassword,
    isUploadingAvatar,
    isLinkingGoogle,
    accountDirty,
    canSavePassword,
    pickProfileImage,
    handleLinkGoogle,
    handleSaveAccount,
    handleSavePassword,
    clearAccountMessages,
    isDeletingAccount,
    deleteAccountError,
    deleteAccountStatus,
    deleteAccount,
    clearDeleteAccountMessages,
    isGoogleLinked,
    canUnlinkGoogle,
    isUnlinkingGoogle,
    unlinkGoogleError,
    unlinkGoogleStatus,
    handleUnlinkGoogle,
    clearGoogleMessages,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProfiles() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useProfiles must be used within a ProfilesProvider");
  return ctx;
}