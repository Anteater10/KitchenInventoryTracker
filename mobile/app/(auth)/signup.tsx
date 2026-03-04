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
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";

type Scheme = "light" | "dark";
const getColors = (scheme: Scheme) => {
  const dark = scheme === "dark";
  return {
    bg: dark ? "#0B0B0B" : "#FFFFFF",
    card: dark ? "#121212" : "#FFFFFF",
    border: dark ? "#2A2A2A" : "#E5E7EB",
    text: dark ? "#F5F5F5" : "#111827",
    subtext: dark ? "#9CA3AF" : "#6B7280",
    inputBg: dark ? "#161616" : "#F9FAFB",
    placeholder: dark ? "#6B7280" : "#9CA3AF",
    icon: dark ? "#9CA3AF" : "#6B7280",
    primary: "#2563EB",
    primaryPressed: "#1D4ED8",
    primaryText: "#FFFFFF",
    danger: "#DC2626",
    link: "#2563EB",
    badgeBg: dark ? "#1A1A1A" : "#F3F4F6",
    shadowOpacity: dark ? 0.24 : 0.08,
  };
};

export default function SignupScreen() {
  const router = useRouter();
  const { signUp } = useAuth();

  const scheme = (useColorScheme() ?? "light") as Scheme;
  const c = getColors(scheme);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [secure, setSecure] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = useMemo(
    () => !!email.trim() && !!password && !submitting,
    [email, password, submitting],
  );

  const handleSignup = async () => {
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const result = await signUp(
      email.trim(),
      password,
      displayName.trim() || undefined,
    );

    if (result.error) {
      setError(result.error);
      setSubmitting(false);
      return;
    }

    if (result.needsEmailConfirm) {
      router.replace({
        pathname: "/(auth)/confirm-email",
        params: { email: email.trim() },
      });
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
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
          {/* Header */}
          <View style={styles.header}>
            <View
              style={[
                styles.brandBadge,
                { backgroundColor: c.badgeBg, borderColor: c.border },
              ]}
            >
              <Ionicons name="key-outline" size={20} color={c.text} />
            </View>
            <ThemedText type="title" style={[styles.title, { color: c.text }]}>
              Create account
            </ThemedText>
            <ThemedText style={[styles.subtitle, { color: c.subtext }]}>
              Get started with KIT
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
            {/* Display name */}
            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>
                Display name
              </ThemedText>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.inputBg, borderColor: c.border },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={18}
                  color={c.icon}
                  style={styles.leftIcon}
                />
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  style={[styles.input, { color: c.text }]}
                  placeholder="Jane"
                  placeholderTextColor={c.placeholder}
                />
              </View>
              <ThemedText style={[styles.helper, { color: c.subtext }]}>
                This can be changed later.
              </ThemedText>
            </View>

            {/* Email */}
            <View style={styles.field}>
              <ThemedText style={[styles.label, { color: c.text }]}>
                Email *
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
                Password *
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

            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: pressed ? c.primaryPressed : c.primary },
                (!canSubmit || submitting) && styles.btnDisabled,
              ]}
              onPress={handleSignup}
              disabled={!canSubmit || submitting}
            >
              {submitting ? (
                <ActivityIndicator color={c.primaryText} />
              ) : (
                <ThemedText
                  style={[styles.primaryText, { color: c.primaryText }]}
                >
                  Sign up
                </ThemedText>
              )}
            </Pressable>

            <Pressable
              style={styles.linkBtn}
              onPress={() => router.push("/(auth)/login")}
            >
              <ThemedText style={[styles.linkText, { color: c.link }]}>
                Back to sign in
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
  title: { textAlign: "center" },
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
  label: { fontSize: 12, fontWeight: "800", marginBottom: 6 },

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

  helper: { fontSize: 12, marginTop: 6 },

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
  primaryText: { fontWeight: "900" },
  btnDisabled: { opacity: 0.55 },
  btnPressed: { transform: [{ scale: 0.99 }] },

  linkBtn: { marginTop: 14, alignItems: "center" },
  linkText: { fontWeight: "800" },
});
