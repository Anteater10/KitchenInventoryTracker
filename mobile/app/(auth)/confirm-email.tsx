import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";

export default function ConfirmEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = typeof params.email === "string" ? params.email : "";

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Check your email
      </ThemedText>
      <ThemedText style={styles.subtitle}>
        We sent a confirmation link{email ? ` to ${email}` : ""}. Open it to
        activate your account.
      </ThemedText>

      <View style={styles.card}>
        <ThemedText style={styles.cardText}>
          After confirming, come back and sign in.
        </ThemedText>
        <Pressable style={styles.primaryBtn} onPress={() => router.replace("/(auth)/login")}>
          <ThemedText style={styles.primaryText}>Go to sign in</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 80, paddingHorizontal: 24 },
  title: { textAlign: "center", marginBottom: 12 },
  subtitle: { textAlign: "center", opacity: 0.7 },
  card: {
    marginTop: 24,
    borderRadius: 16,
    padding: 16,
    backgroundColor: "rgba(150,150,150,0.08)",
  },
  cardText: { marginBottom: 12 },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#111827",
  },
  primaryText: { color: "white", fontWeight: "700" },
});
