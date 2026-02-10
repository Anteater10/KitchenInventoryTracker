// mobile/app/(tabs)/index.tsx
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useInventory } from "@/context/inventory-context";
import { calculateDaysToExpiration, getExpirationStatusFromDate } from "@/utils/expiration";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/auth-context";

export default function HomeScreen() {
  const router = useRouter();
  const { items } = useInventory();
  const { profile, signOut } = useAuth();

  const counts = {
    EXPIRED: 0,
    IMMEDIATE: 0,
    SOON: 0,
    GOOD_TO_GO: 0,
    UNKNOWN: 0,
  };

  for (const it of items) {
    const status = getExpirationStatusFromDate(it.expiration_date) ?? "UNKNOWN";
    counts[status]++;
  }

  const urgent = items
    .map((it) => ({
      ...it,
      daysLeft: calculateDaysToExpiration(it.expiration_date),
      status: getExpirationStatusFromDate(it.expiration_date) ?? "UNKNOWN",
    }))
    .filter((it) => it.status !== "GOOD_TO_GO")
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999))
    .slice(0, 5);

  return (
    <ThemedView style={styles.container}>
      <View style={styles.headerRow}>
        <ThemedText type="title" style={styles.headerTitle}>Dashboard</ThemedText>
        <Pressable
          onPress={() => router.push("/(auth)/household")}
          style={styles.householdsBtn}
        >
          <Ionicons name="people-outline" size={18} color="#111827" />
          <ThemedText style={styles.householdsText}>Households</ThemedText>
        </Pressable>
        <Pressable onPress={signOut} style={styles.signOut}>
          <ThemedText style={styles.signOutText}>Sign out</ThemedText>
        </Pressable>
      </View>
      {profile?.display_name ? (
        <ThemedText style={styles.subtitle}>Welcome back, {profile.display_name}</ThemedText>
      ) : null}

      <View style={styles.row}>
        <StatCard title="Expired" value={counts.EXPIRED} />
        <StatCard title="Urgent (≤3d)" value={counts.IMMEDIATE} />
        <StatCard title="Soon (≤7d)" value={counts.SOON} />
      </View>

      {urgent.length === 0 ? (
        <ThemedText style={styles.placeholder}>Nothing urgent right now!</ThemedText>
      ) : (
        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Top priorities</ThemedText>

          {urgent.map((it) => (
            <ThemedText key={it.id} style={styles.itemLine}>
              • {it.name}
              {it.daysLeft === null
                ? " (unknown)"
                : it.daysLeft < 0
                ? " (expired)"
                : ` (${it.daysLeft}d left)`}
            </ThemedText>
          ))}

          <Pressable style={styles.cta} onPress={() => router.push("/(tabs)/inventory")}>
            <ThemedText style={styles.ctaText}>Go to Inventory</ThemedText>
          </Pressable>
        </ThemedView>
      )}
    </ThemedView>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <ThemedView style={styles.stat}>
      <ThemedText style={styles.statValue}>{value}</ThemedText>
      <ThemedText style={styles.statLabel}>{title}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 70, paddingHorizontal: 20 },
  headerTitle: {
    textAlign: "center",
    marginBottom: 8,
  },
  headerRow: {
    alignItems: "center",
  },
  signOut: {
    position: "absolute",
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.12)",
  },
  signOutText: { fontWeight: "600" },
  householdsBtn: {
    position: "absolute",
    left: 0,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(150,150,150,0.12)",
  },
  householdsText: { fontWeight: "600" },
  subtitle: { textAlign: "center", opacity: 0.7, marginBottom: 6 },
  placeholder: { textAlign: 'center', marginTop: 12, opacity: 0.7 },

  row: { flexDirection: "row", gap: 10, marginTop: 16 },

  stat: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: "rgba(150,150,150,0.08)",
    alignItems: "center",
  },
  statValue: { fontSize: 22, fontWeight: "800" },
  statLabel: { fontSize: 12, opacity: 0.7, marginTop: 4 },

  card: {
    marginTop: 16,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "rgba(150,150,150,0.08)",
  },
  cardTitle: { fontSize: 16, fontWeight: "800", marginBottom: 8 },
  itemLine: { opacity: 0.85, marginTop: 2 },

  cta: {
    marginTop: 12,
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(10,126,164,0.20)",
  },
  ctaText: { fontWeight: "700" },
});
