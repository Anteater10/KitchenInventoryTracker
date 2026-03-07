// mobile/app/(tabs)/profiles.tsx
import React, { useCallback, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import UniversalHeader from "@/components/UniversalHeader";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { ProfilesProvider, useProfiles } from "@/context/profiles-context";
import { Alert } from "react-native";

function ProfilesInner() {
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
  const dark = colorScheme === "dark";

  const ui = useMemo(() => {
    const surface = dark ? "rgba(255,255,255,0.06)" : "#FFFFFF";
    const surface2 = dark ? "rgba(255,255,255,0.04)" : "#F8FAFC";
    const border = dark ? "rgba(148,163,184,0.35)" : "#E5E7EB";
    const placeholder = dark ? "rgba(148,163,184,0.55)" : "#9CA3AF";
    const subtext = dark ? "rgba(226,232,240,0.72)" : "rgba(15,23,42,0.62)";
    const disabledBg = dark ? "rgba(255,255,255,0.05)" : "#F3F4F6";
    const disabledText = dark
      ? "rgba(226,232,240,0.75)"
      : "rgba(15,23,42,0.65)";
    const shadow = dark ? undefined : stylesLight.shadow;

    return {
      surface,
      surface2,
      border,
      placeholder,
      subtext,
      disabledBg,
      disabledText,
      shadow,
    };
  }, [dark]);

  const {
    displayName,
    setDisplayName,
    email,
    avatarRenderUrl,
    setAvatarUrl,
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
  } = useProfiles();

  const displayNameRef = useRef<TextInput | null>(null);
  const passwordRef = useRef<TextInput | null>(null);
  const confirmPasswordRef = useRef<TextInput | null>(null);

  const dismiss = useCallback(() => {
    displayNameRef.current?.blur();
    passwordRef.current?.blur();
    confirmPasswordRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  const onPressDeleteAccount = useCallback(() => {
    clearDeleteAccountMessages();
    Alert.alert(
      "Delete account",
      "To delete your account, you must NOT currently be a household owner.\n\nThis will permanently delete your account and associated data. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteAccount() },
      ],
    );
  }, [clearDeleteAccountMessages, deleteAccount]);

  useFocusEffect(useCallback(() => () => dismiss(), [dismiss]));

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Profile"
        subtitle="Manage Account"
        showBackButton={true}
        showNotificationButton={false}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={dismiss}
        showsVerticalScrollIndicator={false}
      >
          {/* Avatar card */}
          <View
            style={[
              styles.card,
              { backgroundColor: ui.surface, borderColor: ui.border },
              ui.shadow,
            ]}
          >
            <View style={styles.cardHeader}>
              <ThemedText style={styles.sectionTitle}>
                Profile picture
              </ThemedText>
              <ThemedText
                style={[styles.sectionSubtitle, { color: ui.subtext }]}
              >
                Upload a new profile picture.
              </ThemedText>
            </View>

            <View style={styles.avatarRow}>
              {avatarRenderUrl ? (
                <Image
                  source={{ uri: avatarRenderUrl }}
                  style={styles.avatar}
                />
              ) : (
                <View
                  style={[
                    styles.avatar,
                    styles.avatarPlaceholder,
                    {
                      borderColor: ui.border,
                      backgroundColor: ui.surface2,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.avatarPlaceholderText,
                      { color: theme.text },
                    ]}
                  >
                    No photo
                  </Text>
                </View>
              )}

              <View style={styles.avatarActions}>
                <Pressable
                  style={[
                    styles.secondaryButton,
                    { backgroundColor: ui.surface2, borderColor: ui.border },
                    isUploadingAvatar && styles.buttonDisabled,
                  ]}
                  onPress={isUploadingAvatar ? undefined : pickProfileImage}
                  disabled={isUploadingAvatar}
                >
                  {isUploadingAvatar ? (
                    <ActivityIndicator size="small" color={theme.tint} />
                  ) : (
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.tint },
                      ]}
                    >
                      Upload
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  style={[
                    styles.secondaryButton,
                    { backgroundColor: ui.surface2, borderColor: ui.border },
                    isUploadingAvatar && styles.buttonDisabled,
                  ]}
                  onPress={() => {
                    setAvatarUrl("");
                    clearAccountMessages();
                  }}
                  disabled={isUploadingAvatar}
                >
                  <Text
                    style={[styles.secondaryButtonText, { color: "#e22626" }]}
                  >
                    Remove
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Account card */}
          <View
            style={[
              styles.card,
              { backgroundColor: ui.surface, borderColor: ui.border },
              ui.shadow,
            ]}
          >
            <View style={styles.cardHeader}>
              <ThemedText style={styles.sectionTitle}>
                Account information
              </ThemedText>
              <ThemedText
                style={[styles.sectionSubtitle, { color: ui.subtext }]}
              >
                Update your display name.
              </ThemedText>
            </View>

            <ThemedText style={[styles.fieldLabel, { color: ui.subtext }]}>
              Display name
            </ThemedText>
            <TextInput
              ref={displayNameRef}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: ui.border,
                  backgroundColor: ui.surface2,
                },
              ]}
              value={displayName}
              onChangeText={(text) => {
                setDisplayName(text);
                if (accountError) clearAccountMessages();
              }}
              placeholder="Display name"
              placeholderTextColor={ui.placeholder}
              returnKeyType="done"
            />

            <ThemedText style={[styles.fieldLabel, { color: ui.subtext }]}>
              Email (read-only)
            </ThemedText>
            <View
              style={[
                styles.input,
                {
                  justifyContent: "center",
                  borderColor: ui.border,
                  backgroundColor: ui.disabledBg,
                },
              ]}
            >
              <Text style={{ color: ui.disabledText }}>{email}</Text>
            </View>

            {/* Linking accounts */}
            {/* <View style={{ marginTop: 14 }}>
              <Pressable
                style={[
                  styles.secondaryButton,
                  { backgroundColor: ui.surface2, borderColor: ui.border },
                  (isLinkingGoogle || isUnlinkingGoogle || (isGoogleLinked && !canUnlinkGoogle)) && styles.buttonDisabled,
                ]}
                onPress={() => {
                  clearGoogleMessages();

                  if (isGoogleLinked) {
                    if (canUnlinkGoogle) handleUnlinkGoogle();
                  } else {
                    handleLinkGoogle();
                  }
                }}
                disabled={
                  isLinkingGoogle ||
                  isUnlinkingGoogle ||
                  (isGoogleLinked && !canUnlinkGoogle)
                }
              >
                {isLinkingGoogle || isUnlinkingGoogle ? (
                  <ActivityIndicator size="small" color={theme.tint} />
                ) : (
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      { color: isGoogleLinked ? "#e22626" : theme.tint },
                    ]}
                  >
                    {isGoogleLinked ? "Unlink Google account" : "Link Google account"}
                  </Text>
                )}
              </Pressable>

              {isGoogleLinked && !canUnlinkGoogle ? (
                <Text style={[styles.sectionSubtitle, { color: ui.subtext, marginTop: 8 }]}>
                  You cannot unlink Google unless you have an email/password sign-in set up.
                </Text>
              ) : null}

              {unlinkGoogleError ? <Text style={styles.errorText}>{unlinkGoogleError}</Text> : null}
              {unlinkGoogleStatus ? <Text style={styles.successText}>{unlinkGoogleStatus}</Text> : null}
            </View> */}

            {accountError ? (
              <Text style={styles.errorText}>{accountError}</Text>
            ) : null}
            {accountStatus ? (
              <Text style={styles.successText}>{accountStatus}</Text>
            ) : null}

            <View style={styles.saveRow}>
              <Pressable
                style={[
                  styles.saveButton,
                  { backgroundColor: dark ? Colors.light.tint : theme.tint },
                  (!accountDirty || isSavingAccount || isUploadingAvatar) &&
                    styles.buttonDisabled,
                ]}
                disabled={!accountDirty || isSavingAccount || isUploadingAvatar}
                onPress={isSavingAccount ? undefined : handleSaveAccount}
              >
                <Text style={styles.saveButtonText}>
                  {isSavingAccount ? "Saving..." : "Save profile"}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Password card */}
          <View
            style={[
              styles.card,
              { backgroundColor: ui.surface, borderColor: ui.border },
              ui.shadow,
            ]}
          >
            <View style={styles.cardHeader}>
              <ThemedText style={styles.sectionTitle}>Password</ThemedText>
              <ThemedText
                style={[styles.sectionSubtitle, { color: ui.subtext }]}
              >
                Set a new password for your account.
              </ThemedText>
            </View>

            <ThemedText style={[styles.fieldLabel, { color: ui.subtext }]}>
              New password
            </ThemedText>
            <TextInput
              ref={passwordRef}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: ui.border,
                  backgroundColor: ui.surface2,
                },
              ]}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password"
              placeholderTextColor={ui.placeholder}
              secureTextEntry
            />

            <ThemedText style={[styles.fieldLabel, { color: ui.subtext }]}>
              Confirm new password
            </ThemedText>
            <TextInput
              ref={confirmPasswordRef}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: ui.border,
                  backgroundColor: ui.surface2,
                },
              ]}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm new password"
              placeholderTextColor={ui.placeholder}
              secureTextEntry
            />

            {passwordError ? (
              <Text style={styles.errorText}>{passwordError}</Text>
            ) : null}
            {passwordStatus ? (
              <Text style={styles.successText}>{passwordStatus}</Text>
            ) : null}

            <View style={styles.saveRow}>
              <Pressable
                style={[
                  styles.saveButton,
                  { backgroundColor: dark ? Colors.light.tint : theme.tint },
                  (!canSavePassword || isSavingPassword) &&
                    styles.buttonDisabled,
                ]}
                disabled={!canSavePassword || isSavingPassword}
                onPress={isSavingPassword ? undefined : handleSavePassword}
              >
                <Text style={styles.saveButtonText}>
                  {isSavingPassword ? "Saving..." : "Save password"}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Delete Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: ui.surface, borderColor: "rgba(226,38,38,0.35)" },
              ui.shadow,
            ]}
          >
            <View style={styles.cardHeader}>
              <ThemedText style={styles.sectionTitle}>Danger zone</ThemedText>
              <ThemedText style={[styles.sectionSubtitle, { color: ui.subtext }]}>
                Permanently delete your account.
              </ThemedText>
            </View>

            <Pressable
              style={[
                styles.secondaryButton,
                { backgroundColor: ui.surface2, borderColor: "rgba(226,38,38,0.45)" },
                isDeletingAccount && styles.buttonDisabled,
              ]}
              onPress={isDeletingAccount ? undefined : onPressDeleteAccount}
              disabled={isDeletingAccount}
            >
              <Text style={[styles.secondaryButtonText, { color: "#e22626" }]}>
                {isDeletingAccount ? "Deleting..." : "Delete account"}
              </Text>
            </Pressable>

            {deleteAccountError ? <Text style={styles.errorText}>{deleteAccountError}</Text> : null}
            {deleteAccountStatus ? <Text style={styles.successText}>{deleteAccountStatus}</Text> : null}
          </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

export default function ProfilesScreen() {
  return (
    <ProfilesProvider>
      <ProfilesInner />
    </ProfilesProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 14,
  },

  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: { marginBottom: 10 },

  sectionTitle: { fontSize: 16, fontWeight: "700", marginBottom: 4 },
  sectionSubtitle: { fontSize: 13, lineHeight: 18 },

  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 8,
    marginBottom: 6,
  },

  avatarRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 88, height: 88, borderRadius: 44 },
  avatarPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  avatarPlaceholderText: { fontSize: 12, fontWeight: "700" },
  avatarActions: { flex: 1, gap: 10 },

  input: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },

  saveRow: { marginTop: 14, flexDirection: "row" },
  saveButton: {
    borderRadius: 12,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  saveButtonText: { color: "white", fontWeight: "800", fontSize: 16 },

  secondaryButton: {
    borderRadius: 12,
    height: 44,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  secondaryButtonText: { fontWeight: "700" },

  errorText: { marginTop: 10, fontSize: 13, color: "#B91C1C" },
  successText: { marginTop: 10, fontSize: 13, color: "#15803D" },
  buttonDisabled: { opacity: 0.5 },
});

const stylesLight = StyleSheet.create({
  shadow: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
});
