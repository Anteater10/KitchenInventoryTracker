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
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/auth-context";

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

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { clearPasswordRecovery } = useAuth();
  const scheme = (useColorScheme() ?? "light") as Scheme;
  const c = getColors(scheme);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [secure, setSecure] = useState(true);
  const [secureConfirm, setSecureConfirm] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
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
    return newPassword.trim().length >= 8 && confirmPassword.trim().length > 0 && !submitting;
  }, [newPassword, confirmPassword, submitting]);

  const handleReset = async () => {
    const pw = newPassword.trim();
    const confirm = confirmPassword.trim();

    if (pw.length < 8) {
      showAlert("error", "Password must be at least 8 characters.");
      return;
    }
    if (pw !== confirm) {
      showAlert("error", "Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setAlert(null);

    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) {
        showAlert("error", error.message);
      } else {
        setDone(true);
        showAlert("success", "Password updated successfully!");
        setTimeout(async () => {
          await clearPasswordRecovery();
          router.replace("/(auth)/login");
        }, 1500);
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
              <Ionicons name="lock-closed-outline" size={20} color={c.text} />
            </View>
            <ThemedText type="title" style={[styles.title, { color: c.text }]}>
              Set New Password
            </ThemedText>
            <ThemedText style={[styles.subtitle, { color: c.subtext }]}>
              Enter your new password below.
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
              <ThemedText style={[styles.label, { color: c.text }]}>New Password</ThemedText>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.inputBg, borderColor: c.border },
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={c.icon}
                  style={styles.leftIcon}
                />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={secure}
                  style={[styles.input, { color: c.text }]}
                  placeholder="At least 8 characters"
                  placeholderTextColor={c.placeholder}
                  editable={!done}
                />
                <Pressable onPress={() => setSecure(!secure)} hitSlop={8}>
                  <Ionicons
                    name={secure ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={c.icon}
                  />
                </Pressable>
              </View>
            </View>

            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>Confirm Password</ThemedText>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.inputBg, borderColor: c.border },
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={c.icon}
                  style={styles.leftIcon}
                />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={secureConfirm}
                  style={[styles.input, { color: c.text }]}
                  placeholder="Re-enter password"
                  placeholderTextColor={c.placeholder}
                  editable={!done}
                />
                <Pressable onPress={() => setSecureConfirm(!secureConfirm)} hitSlop={8}>
                  <Ionicons
                    name={secureConfirm ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={c.icon}
                  />
                </Pressable>
              </View>
            </View>

            {(newPassword.length > 0 || confirmPassword.length > 0) && !done ? (
              <View style={styles.requirements}>
                <View style={styles.reqRow}>
                  <Ionicons
                    name={newPassword.trim().length >= 8 ? "checkmark-circle" : "ellipse-outline"}
                    size={14}
                    color={newPassword.trim().length >= 8 ? "#22C55E" : c.subtext}
                  />
                  <ThemedText style={[styles.reqText, { color: newPassword.trim().length >= 8 ? "#22C55E" : c.subtext }]}>
                    At least 8 characters
                  </ThemedText>
                </View>
                <View style={styles.reqRow}>
                  <Ionicons
                    name={confirmPassword.length > 0 && newPassword === confirmPassword ? "checkmark-circle" : "ellipse-outline"}
                    size={14}
                    color={confirmPassword.length > 0 && newPassword === confirmPassword ? "#22C55E" : c.subtext}
                  />
                  <ThemedText style={[styles.reqText, { color: confirmPassword.length > 0 && newPassword === confirmPassword ? "#22C55E" : c.subtext }]}>
                    Passwords match
                  </ThemedText>
                </View>
              </View>
            ) : null}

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

            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: c.primary },
                (!canSubmit || done) && styles.btnDisabled,
                pressed && canSubmit && !done && styles.btnPressed,
              ]}
              onPress={handleReset}
              disabled={!canSubmit || done}
            >
              {submitting ? (
                <ActivityIndicator color={c.primaryText} />
              ) : (
                <ThemedText style={[styles.primaryText, { color: c.primaryText }]}>
                  {done ? "Password Updated" : "Update Password"}
                </ThemedText>
              )}
            </Pressable>

            <Pressable
              style={styles.linkBtn}
              onPress={async () => {
                await clearPasswordRecovery();
                router.replace("/(auth)/login");
              }}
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
  requirements: { marginTop: 4, marginBottom: 4, gap: 4 },
  reqRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  reqText: { fontSize: 12 },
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
