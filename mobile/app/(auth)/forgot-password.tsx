import { useState, useRef, useEffect, useMemo } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useColorScheme,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { supabase } from "@/lib/supabase";

type Scheme = "light" | "dark";
const getColors = (scheme: Scheme) => {
  const dark = scheme === "dark";
  return {
    bg: dark ? "#151718" : "#FAFAFA",
    card: dark ? "#0f0f0f" : "#FFFFFF",
    inputBg: dark ? "#161616" : "#F3F4F6",
    border: dark ? "#2A2A2A" : "#E5E7EB",
    text: dark ? "#F5F5F5" : "#0F0F0F",
    subtext: dark ? "#A3A3A3" : "#6B7280",
    placeholder: dark ? "#7A7A7A" : "#9CA3AF",
    icon: dark ? "#B3B3B3" : "#6B7280",
    primary: "#2563EB",
    primaryText: "#FFFFFF",
    link: "#2563EB",
    danger: "#DC2626",
    shadowOpacity: dark ? 0.35 : 0.08,
    badgeBg: dark ? "#1A1A1A" : "#F3F4F6",
    badgeBorder: dark ? "#2A2A2A" : "#E5E7EB",
  };
};

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const scheme = (useColorScheme() ?? "light") as Scheme;
  const c = getColors(scheme);

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [alert, setAlert] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showAlert = (type: "error" | "success", text: string) => {
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    setAlert({ type, text });
    alertTimerRef.current = setTimeout(() => {
      setAlert(null);
      alertTimerRef.current = null;
    }, 5000);
  };

  useEffect(
    () => () => {
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    },
    [],
  );

  const canSubmit = useMemo(() => {
    return !!email.trim() && !submitting;
  }, [email, submitting]);

  const handleReset = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      showAlert("error", "Enter your email address.");
      return;
    }

    setSubmitting(true);
    setAlert(null);

    try {
      const redirectTo = Linking.createURL("/(auth)/reset-password");
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo,
      });
      if (error) {
        showAlert("error", error.message);
      } else {
        setSent(true);
        showAlert("success", "If an account exists, a reset link has been sent.");
      }
    } catch {
      showAlert("error", "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={[styles.screen, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
        >
          <View style={styles.header}>
            <View
              style={[
                styles.brandBadge,
                { backgroundColor: c.badgeBg, borderColor: c.badgeBorder },
              ]}
            >
              <Ionicons name="key-outline" size={20} color={c.text} />
            </View>
            <ThemedText type="title" style={[styles.title, { color: c.text }]}>
              Reset Password
            </ThemedText>
            <ThemedText style={[styles.subtitle, { color: c.subtext }]}>
              Enter your email and we&apos;ll send you a link to reset your password.
            </ThemedText>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: c.card,
                borderColor: c.border,
                shadowOpacity: c.shadowOpacity,
              },
            ]}
          >
            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>Email</ThemedText>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.inputBg, borderColor: c.border },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={c.icon}
                  style={styles.leftIcon}
                />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={[styles.input, { color: c.text }]}
                  placeholder="you@domain.com"
                  placeholderTextColor={c.placeholder}
                  editable={!sent}
                />
              </View>
            </View>

            {alert?.type === "error" ? (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle-outline" size={16} color={c.danger} />
                <ThemedText style={[styles.errorText, { color: c.danger }]}>
                  {alert.text}
                </ThemedText>
              </View>
            ) : null}
            {alert?.type === "success" ? (
              <View style={styles.successRow}>
                <Ionicons name="checkmark-circle-outline" size={16} color={c.primary} />
                <ThemedText style={[styles.successText, { color: c.primary }]}>
                  {alert.text}
                </ThemedText>
              </View>
            ) : null}

            {sent ? (
              <ThemedText style={[styles.sentHint, { color: c.subtext }]}>
                Check your email for a password reset link. You can close this screen and
                log in with your new password once reset.
              </ThemedText>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: c.primary },
                (!canSubmit || sent) && styles.btnDisabled,
                pressed && canSubmit && !sent && styles.btnPressed,
              ]}
              onPress={handleReset}
              disabled={!canSubmit || sent}
            >
              {submitting ? (
                <ActivityIndicator color={c.primaryText} />
              ) : (
                <ThemedText style={[styles.primaryText, { color: c.primaryText }]}>
                  {sent ? "Link Sent" : "Send Reset Link"}
                </ThemedText>
              )}
            </Pressable>

            <Pressable
              style={styles.linkBtn}
              onPress={() => router.back()}
            >
              <ThemedText style={[styles.linkText, { color: c.link }]}>
                Back to Sign In
              </ThemedText>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    paddingHorizontal: 20,
    paddingTop: 130,
    flexGrow: 1,
  },
  header: { alignItems: "center", marginBottom: 18 },
  brandBadge: {
    height: 44,
    width: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    marginBottom: 10,
  },
  title: { textAlign: "center", letterSpacing: 0.5 },
  subtitle: { textAlign: "center", marginTop: 6, fontSize: 13 },
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },
  field: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: "700", marginBottom: 6 },
  inputWrap: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  leftIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16 },
  errorRow: {
    marginTop: 6,
    marginBottom: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  errorText: { fontSize: 15 },
  successRow: {
    marginTop: 6,
    marginBottom: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  successText: { fontSize: 14 },
  sentHint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryText: { fontWeight: "800" },
  btnDisabled: { opacity: 0.55 },
  btnPressed: { transform: [{ scale: 0.99 }] },
  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { fontWeight: "700" },
});
