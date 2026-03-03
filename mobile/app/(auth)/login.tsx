import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { signInWithGoogleToBackend } from "@/lib/googleAuth";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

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
    if (err) {
      setError(err);
    }
    setGoogleSubmitting(false);
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Sign in
      </ThemedText>

      <View style={styles.field}>
        <ThemedText style={styles.label}>Email</ThemedText>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          style={styles.input}
          placeholder="you@domain.com"
        />
      </View>

      <View style={styles.field}>
        <ThemedText style={styles.label}>Password</ThemedText>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
          placeholder="••••••••"
        />
      </View>

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}

      <Pressable
        style={[styles.primaryBtn, submitting && styles.btnDisabled]}
        onPress={handleLogin}
        disabled={submitting}
      >
        <ThemedText style={styles.primaryText}>Sign in</ThemedText>
      </Pressable>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <ThemedText style={styles.dividerText}>or</ThemedText>
        <View style={styles.dividerLine} />
      </View>

      <Pressable
        style={[styles.googleBtn, (submitting || googleSubmitting) && styles.btnDisabled]}
        onPress={handleGoogleLogin}
        disabled={submitting || googleSubmitting}
      >
        {googleSubmitting ? (
          <ActivityIndicator color="#111827" />
        ) : (
          <>
            <Ionicons
              name="logo-google"
              size={18}
              color="#111827"
              style={{ marginRight: 8 }}
            />
            <ThemedText style={styles.googleText}>Continue with Google</ThemedText>
          </>
        )}
      </Pressable>

      <Pressable style={styles.linkBtn} onPress={() => router.push("/(auth)/signup")}>
        <ThemedText style={styles.linkText}>Create an account</ThemedText>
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
  },
  error: { color: "#DC2626", marginTop: 8 },
  primaryBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#111827",
  },
  primaryText: { color: "white", fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { color: "#2563EB", fontWeight: "600" },
    dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E5E7EB",
  },
  dividerText: {
    marginHorizontal: 8,
    fontSize: 12,
    color: "#6B7280",
  },
  googleBtn: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  googleText: {
    fontWeight: "600",
    color: "#111827",
  },
});
