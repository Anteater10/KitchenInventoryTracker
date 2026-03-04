import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const theme = useColorScheme();
  const isDark = theme === "dark";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
        style={[styles.primaryBtn, isDark && styles.primaryBtnDark, submitting && styles.btnDisabled]}
        onPress={handleLogin}
        disabled={submitting}
      >
        <ThemedText style={styles.primaryText}>Sign in</ThemedText>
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
    backgroundColor: "#111827",
  },
  primaryBtnDark: {
    backgroundColor: "#1D4ED8",
  },
  primaryText: { color: "white", fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { color: "#2563EB", fontWeight: "600" },
});
