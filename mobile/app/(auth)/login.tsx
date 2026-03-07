import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";

type Scheme = "light" | "dark";
const getColors = (scheme: Scheme) => {
  const dark = scheme === "dark";
  return {
    bg: dark ? "#151718" : "#FAFAFA",
    card: dark ? "#0f0f0f" : "#FFFFFF",
    inputBg: dark ? "#161616" : "#F3F4F6",
    border: dark ? "#2A2A2A" : "#E5E7EB",
    badgeBorder: dark ? "#2A2A2A" : "#E5E7EB",
    text: dark ? "#F5F5F5" : "#0F0F0F",
    subtext: dark ? "#A3A3A3" : "#6B7280",
    placeholder: dark ? "#7A7A7A" : "#9CA3AF",
    icon: dark ? "#B3B3B3" : "#6B7280",
    primary: "#2563EB",
    primaryPressed: "#1D4ED8",
    primaryText: "#FFFFFF",
    link: "#2563EB",
    danger: "#DC2626",
    badgeBg: dark ? "#1A1A1A" : "#F3F4F6",
    googleBg: dark ? "#121212" : "#FFFFFF",
    googlePressed: dark ? "#1A1A1A" : "#F3F4F6",
    googleText: dark ? "#F5F5F5" : "#0F0F0F",
    googleSpinner: dark ? "#F5F5F5" : "#0F0F0F",
    shadowOpacity: dark ? 0.35 : 0.08,
  };
};

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, sendEmailOtp, signInWithEmailOtp, signInWithGoogle } = useAuth();

  const scheme = (useColorScheme() ?? "light") as Scheme;
  const c = getColors(scheme);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [secure, setSecure] = useState(true);
  const [alert, setAlert] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [showOtpSection, setShowOtpSection] = useState(false);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAlert = () => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setAlert(null);
  };

  const showAlert = (type: "error" | "success", text: string) => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
    }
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
    []
  );

  const canSubmit = useMemo(() => {
    return !!email.trim() && !!password && !submitting && !googleSubmitting;
  }, [email, password, submitting, googleSubmitting]);

  const handleLogin = async () => {
    if (!email || !password) {
      showAlert("error", "Enter your email and password.");
      return;
    }
    setSubmitting(true);
    clearAlert();
    const err = await signIn(email.trim(), password);
    if (err) showAlert("error", err);
    setSubmitting(false);
  };

  const handleGoogleLogin = async () => {
    clearAlert();
    setGoogleSubmitting(true);
    const err = await signInWithGoogle();
    if (err) showAlert("error", err);
    setGoogleSubmitting(false);
  };

  const handleSendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      showAlert("error", "Enter your email to receive a one-time code.");
      return;
    }

    setShowOtpSection(true);
    clearAlert();
    setOtpSending(true);
    await sendEmailOtp(trimmedEmail);
    showAlert("success", "If the email exists, a one-time code was sent.");
    setOtpSending(false);
  };

  const handleOtpLogin = async () => {
    const trimmedEmail = email.trim();
    const trimmedCode = otpCode.trim();
    if (!trimmedEmail || !trimmedCode) {
      showAlert("error", "Enter your email and one-time code.");
      return;
    }

    clearAlert();
    setOtpSubmitting(true);
    const err = await signInWithEmailOtp(trimmedEmail, trimmedCode);
    if (err) showAlert("error", err);
    setOtpSubmitting(false);
  };

  return (
    <ThemedView style={[styles.screen, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.container,
            { paddingTop: showOtpSection ? 60 : 130 },
          ]}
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
              <Ionicons name="person-outline" size={20} color={c.text} />
            </View>
            <ThemedText type="title" style={[styles.title, { color: c.text }]}>
              KIT
            </ThemedText>
            <ThemedText style={[styles.subtitle, { color: c.subtext }]}>
              Sign in to manage your ingredients and recipes.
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
                />
              </View>
            </View>

            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>Password</ThemedText>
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
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={secure}
                  style={[styles.input, { color: c.text }]}
                  placeholder="••••••••"
                  placeholderTextColor={c.placeholder}
                />
                <Pressable
                  onPress={() => setSecure((s) => !s)}
                  hitSlop={10}
                  style={styles.rightIconBtn}
                >
                  <Ionicons
                    name={secure ? "eye-outline" : "eye-off-outline"}
                    size={18}
                    color={c.icon}
                  />
                </Pressable>
              </View>
              <Pressable
                style={[styles.forgotBtn, otpSending && styles.btnDisabled]}
                onPress={handleSendOtp}
                disabled={otpSending || otpSubmitting || submitting || googleSubmitting}
              >
                <ThemedText style={[styles.forgotText, { color: c.link }]}>
                  {otpSending ? "Sending one-time code..." : "Forgot password?"}
                </ThemedText>
              </Pressable>
            </View>

            {showOtpSection ? (
              <View style={styles.field}>
                <ThemedText style={[styles.label, { color: c.text }]}>One-time code</ThemedText>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: c.inputBg, borderColor: c.border },
                  ]}
                >
                  <Ionicons
                    name="key-outline"
                    size={18}
                    color={c.icon}
                    style={styles.leftIcon}
                  />
                  <TextInput
                    value={otpCode}
                    onChangeText={setOtpCode}
                    keyboardType="number-pad"
                    style={[styles.input, { color: c.text }]}
                    placeholder="12345678"
                    placeholderTextColor={c.placeholder}
                  />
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

            {showOtpSection ? (
              <Pressable
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { borderColor: c.primary },
                  (!email.trim() || !otpCode.trim() || otpSubmitting) && styles.btnDisabled,
                  pressed &&
                    !!email.trim() &&
                    !!otpCode.trim() &&
                    !otpSubmitting &&
                    styles.btnPressed,
                ]}
                onPress={handleOtpLogin}
                disabled={!email.trim() || !otpCode.trim() || otpSubmitting}
              >
                {otpSubmitting ? (
                  <ActivityIndicator color={c.primary} />
                ) : (
                  <ThemedText style={[styles.secondaryText, { color: c.primary }]}>
                    Sign in with code
                  </ThemedText>
                )}
              </Pressable>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: c.primary },
                (!canSubmit || submitting) && styles.btnDisabled,
                pressed && canSubmit && styles.btnPressed,
              ]}
              onPress={handleLogin}
              disabled={!canSubmit || submitting}
            >
              {submitting ? (
                <ActivityIndicator color={c.primaryText} />
              ) : (
                <ThemedText style={[styles.primaryText, { color: c.primaryText }]}>
                  Sign in
                </ThemedText>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: c.border }]} />
              <ThemedText style={[styles.dividerText, { color: c.subtext }]}>or</ThemedText>
              <View style={[styles.dividerLine, { backgroundColor: c.border }]} />
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.googleBtn,
                { backgroundColor: c.googleBg, borderColor: c.border },
                (submitting || googleSubmitting) && styles.btnDisabled,
                pressed &&
                  !(submitting || googleSubmitting) && {
                    backgroundColor: c.googlePressed,
                  },
              ]}
              onPress={handleGoogleLogin}
              disabled={submitting || googleSubmitting}
            >
              {googleSubmitting ? (
                <ActivityIndicator color={c.googleSpinner} />
              ) : (
                <>
                  <Ionicons
                    name="logo-google"
                    size={18}
                    color={c.googleText}
                    style={{ marginRight: 8 }}
                  />
                  <ThemedText style={[styles.googleText, { color: c.googleText }]}>
                    Continue with Google
                  </ThemedText>
                </>
              )}
            </Pressable>

            <Pressable
              style={styles.linkBtn}
              onPress={() => router.push("/(auth)/signup")}
            >
              <ThemedText style={[styles.linkText, { color: c.link }]}>
                Create an account
              </ThemedText>
            </Pressable>
          </View>

          <ThemedText style={[styles.bottomHint, { color: c.subtext }]}>
            A smarter way to reduce food waste.
          </ThemedText>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },

  container: {
    paddingHorizontal: 20,
    paddingBottom: 0,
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
  rightIconBtn: { paddingLeft: 10 },
  forgotBtn: { alignSelf: "flex-end", marginTop: 8, paddingVertical: 2 },
  forgotText: { fontSize: 12, fontWeight: "700" },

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
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryText: { fontWeight: "800" },
  secondaryBtn: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
  },
  secondaryText: { fontWeight: "800" },
  btnDisabled: { opacity: 0.55 },
  btnPressed: { transform: [{ scale: 0.99 }] },

  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    marginBottom: 12,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { marginHorizontal: 10, fontSize: 12 },

  googleBtn: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  googleText: { fontWeight: "700" },

  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { fontWeight: "700" },

  bottomHint: {
    marginTop: 16,
    textAlign: "center",
    fontSize: 12,
  },
});
