// mobile/app/(tabs)/index.tsx
import React from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import UniversalHeader from "@/components/UniversalHeader";
import { useInventory } from "@/context/inventory-context";
import {
  calculateDaysToExpiration,
  isWithinWarningBuffer,
} from "@/utils/expiration";
import { useAuth } from "@/context/auth-context";
import { useSettings } from "@/context/settings-context";

export default function HomeScreen() {
  const router = useRouter();
  const { items } = useInventory();
  const { profile, signOut } = useAuth();
   const { warningBuffer } = useSettings();

  const summary = items.reduce(
    (acc, it) => {
      const daysLeft = calculateDaysToExpiration(it.expiration_date);
      if (daysLeft === null) {
        acc.unknown += 1;
      } else if (daysLeft < 0) {
        acc.expired += 1;
      } else if (isWithinWarningBuffer(daysLeft, warningBuffer ?? 3)) {
        acc.warning += 1;
      } else {
        acc.ok += 1;
      }
      return acc;
    },
    { expired: 0, warning: 0, ok: 0, unknown: 0 },
  );

  const urgent = items
    .map((it) => {
      const daysLeft = calculateDaysToExpiration(it.expiration_date);
      const withinWarning = isWithinWarningBuffer(
        daysLeft,
        warningBuffer ?? 3,
      );
      return {
        ...it,
        daysLeft,
        withinWarning,
      };
    })
    .filter(
      (it) =>
        it.daysLeft !== null &&
        (it.daysLeft < 0 || it.withinWarning),
    )
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999))
    .slice(0, 5);

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Dashboard"
        subtitle={
          profile?.display_name ? `Hi, ${profile.display_name}` : "Welcome back"
        }
        showProfileButton={true}
        onProfilePress={signOut}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.row}>
          <StatCard title="Expired" value={summary.expired} />
          <StatCard title="Expiring soon" value={summary.warning} />
          <StatCard title="Other items" value={summary.ok + summary.unknown} />
        </View>

        {urgent.length === 0 ? (
          <ThemedText style={styles.placeholder}>
            Nothing urgent right now!
          </ThemedText>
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

            <Pressable
              style={styles.cta}
              onPress={() => router.push("/(tabs)/inventory")}
            >
              <ThemedText style={styles.ctaText}>Go to Inventory</ThemedText>
            </Pressable>
          </ThemedView>
        )}
      </ScrollView>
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
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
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
  subtitle: { textAlign: "center", opacity: 0.7, marginBottom: 6 },
  placeholder: { textAlign: "center", marginTop: 12, opacity: 0.7 },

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
