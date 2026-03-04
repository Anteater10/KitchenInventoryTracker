import { useMemo, useState } from "react";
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
import { signInWithGoogleToBackend } from "@/lib/googleAuth";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";

type Scheme = "light" | "dark";
const getColors = (scheme: Scheme) => {
  const dark = scheme === "dark";
  return {
    bg: dark ? "#0B0B0B" : "#FAFAFA",
    card: dark ? "#121212" : "#FFFFFF",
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
  const { signIn } = useAuth();

  const scheme = (useColorScheme() ?? "light") as Scheme;
  const c = getColors(scheme);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [secure, setSecure] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const canSubmit = useMemo(() => {
    return !!email.trim() && !!password && !submitting && !googleSubmitting;
  }, [email, password, submitting, googleSubmitting]);

  const handleLogin = async () => {
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const err = await signIn(email.trim(), password);
    if (err) setError(err);
    setSubmitting(false);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleSubmitting(true);
    const err = await signInWithGoogleToBackend();
    if (err) setError(err);
    setGoogleSubmitting(false);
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
        >
          {/* Header / Brand */}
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

          {/* Card */}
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
            {/* Email */}
            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>
                Email
              </ThemedText>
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

            {/* Password */}
            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>
                Password
              </ThemedText>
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
            </View>

            {error ? (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={c.danger}
                />
                <ThemedText style={[styles.errorText, { color: c.danger }]}>
                  {error}
                </ThemedText>
              </View>
            ) : null}

            {/* Primary */}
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
                <ThemedText
                  style={[styles.primaryText, { color: c.primaryText }]}
                >
                  Sign in
                </ThemedText>
              )}
            </Pressable>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View
                style={[styles.dividerLine, { backgroundColor: c.border }]}
              />
              <ThemedText style={[styles.dividerText, { color: c.subtext }]}>
                or
              </ThemedText>
              <View
                style={[styles.dividerLine, { backgroundColor: c.border }]}
              />
            </View>

            {/* Google */}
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
                  <ThemedText
                    style={[styles.googleText, { color: c.googleText }]}
                  >
                    Continue with Google
                  </ThemedText>
                </>
              )}
            </Pressable>

            {/* Footer link */}
            <Pressable
              style={styles.linkBtn}
              onPress={() => router.push("/(auth)/signup")}
            >
              <ThemedText style={[styles.linkText, { color: c.link }]}>
                Create an account
              </ThemedText>
            </Pressable>
          </View>

          {/* Bottom hint */}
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
    paddingTop: 130,
    paddingHorizontal: 20,
    paddingBottom: 28,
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
  input: {
    flex: 1,
    fontSize: 16,
  },
  rightIconBtn: { paddingLeft: 10 },

  errorRow: {
    marginTop: 6,
    marginBottom: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  errorText: {},

  primaryBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryText: { fontWeight: "800" },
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

  linkBtn: { marginTop: 14, alignItems: "center" },
  linkText: { fontWeight: "700" },

  bottomHint: {
    marginTop: 16,
    textAlign: "center",
    fontSize: 12,
  },
});
