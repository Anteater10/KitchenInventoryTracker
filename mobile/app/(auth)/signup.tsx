import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

export default function SignupScreen() {
  const router = useRouter();
  const { signUp, signInWithGoogle } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setError(null);
    const err = await signInWithGoogle();
    if (err) setError(err);
    setGoogleLoading(false);
  };

  const handleSignup = async () => {
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await signUp(email.trim(), password, displayName.trim() || undefined);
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
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Create account
      </ThemedText>

      <View style={styles.field}>
        <ThemedText style={styles.label}>Display name</ThemedText>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          style={[styles.input, isDark && styles.inputDark]}
          placeholderTextColor={isDark ? Colors.dark.icon : Colors.light.icon}
          placeholder="Jane"
        />
      </View>

      <View style={styles.field}>
        <ThemedText style={styles.label}>Email</ThemedText>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          style={[styles.input, isDark && styles.inputDark]}
          placeholderTextColor={isDark ? Colors.dark.icon : Colors.light.icon}
          placeholder="you@domain.com"
        />
      </View>

      <View style={styles.field}>
        <ThemedText style={styles.label}>Password</ThemedText>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={[styles.input, isDark && styles.inputDark]}
          placeholderTextColor={isDark ? Colors.dark.icon : Colors.light.icon}
          placeholder="••••••••"
        />
      </View>

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}

      <Pressable
        style={[
          styles.primaryBtn,
          submitting && styles.btnDisabled,
        ]}
        onPress={handleSignup}
        disabled={submitting}
      >
        <ThemedText style={styles.primaryText}>Sign up</ThemedText>
      </Pressable>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <ThemedText style={styles.dividerText}>or</ThemedText>
        <View style={styles.dividerLine} />
      </View>

      <Pressable
        style={[styles.googleBtn, googleLoading && styles.btnDisabled]}
        onPress={handleGoogleSignIn}
        disabled={googleLoading}
      >
        <ThemedText style={styles.googleText}>Continue with Google</ThemedText>
      </Pressable>

      <Pressable style={styles.linkBtn} onPress={() => router.push("/(auth)/login")}>
        <ThemedText style={styles.linkText}>Back to sign in</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 80, paddingHorizontal: 24 },
  title: { textAlign: "center", marginBottom: 20 },
  field: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: Colors.light.background,
    color: Colors.light.text,
  },
  inputDark: {
    borderColor: Colors.dark.icon,
    backgroundColor: Colors.dark.background,
    color: Colors.dark.text,
  },
  error: { color: "#DC2626", marginTop: 8 },
  primaryBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: Colors.light.tint,
  },
  primaryText: { color: "white", fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
  divider: { flexDirection: "row", alignItems: "center", marginTop: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#E5E7EB" },
  dividerText: { marginHorizontal: 12, fontSize: 13, color: "#9CA3AF" },
  googleBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  googleText: { fontWeight: "700", color: "#111827" },
  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { color: Colors.light.tint, fontWeight: "600" },
});
