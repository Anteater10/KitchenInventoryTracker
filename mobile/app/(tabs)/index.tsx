// mobile/app/(tabs)/index.tsx
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Share } from "react-native";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useInventory } from "@/context/inventory-context";
import { calculateDaysToExpiration, getExpirationStatusFromDate } from "@/utils/expiration";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase";

type HouseholdInfo = { name: string; invite_code: string | null };
type MemberRow = { user_id: string; display_name: string | null; role: string };

export default function HomeScreen() {
  const router = useRouter();
  const { items } = useInventory();
  const { profile, memberships, activeHouseholdId, signOut } = useAuth();
  const [household, setHousehold] = useState<HouseholdInfo | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [copyFeedback, setCopyFeedback] = useState(false);

  const activeMembership = memberships.find((m) => m.household_id === activeHouseholdId);
  const isOwner = activeMembership?.role === "owner";

  useEffect(() => {
    if (!activeHouseholdId) {
      setHousehold(null);
      setMembers([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: hData } = await supabase
        .from("households")
        .select("name, invite_code")
        .eq("id", activeHouseholdId)
        .single();
      if (cancelled) return;
      setHousehold(hData ? { name: hData.name, invite_code: hData.invite_code ?? null } : null);

      const { data: memData } = await supabase
        .from("household_memberships")
        .select("user_id, role")
        .eq("household_id", activeHouseholdId);
      if (cancelled || !memData?.length) {
        if (!cancelled) setMembers([]);
        return;
      }
      const userIds = memData.map((m) => m.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, display_name")
        .in("user_id", userIds);
      const byId = (profiles ?? []).reduce<Record<string, string | null>>(
        (acc, p) => {
          const name = (p.display_name ?? "").trim() || null;
          acc[p.user_id] = name;
          return acc;
        },
        {}
      );
      setMembers(
        memData.map((m) => ({
          user_id: m.user_id,
          display_name: byId[m.user_id] ?? null,
          role: m.role,
        }))
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [activeHouseholdId]);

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
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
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

      {household && (
        <ThemedView style={styles.householdCard}>
          <ThemedText style={styles.householdCardTitle}>{household.name}</ThemedText>
          {isOwner && household.invite_code && (
            <View style={styles.inviteRow}>
              <ThemedText style={styles.inviteLabel}>Invite code</ThemedText>
              <ThemedText style={styles.inviteCode}>{household.invite_code}</ThemedText>
              <View style={styles.inviteActions}>
                <Pressable
                  style={styles.copyBtn}
                  onPress={async () => {
                    await Clipboard.setStringAsync(household.invite_code!);
                    setCopyFeedback(true);
                    setTimeout(() => setCopyFeedback(false), 1500);
                  }}
                >
                  <ThemedText style={styles.copyBtnText}>
                    {copyFeedback ? "Copied!" : "Copy"}
                  </ThemedText>
                </Pressable>
                <Pressable
                  style={styles.shareBtn}
                  onPress={() =>
                    Share.share({
                      message: `Join my household on KIT! Use this code: ${household.invite_code}`,
                      title: "Household invite",
                    })
                  }
                >
                  <ThemedText style={styles.shareBtnText}>Share</ThemedText>
                </Pressable>
              </View>
            </View>
          )}
          {!household.invite_code && isOwner && (
            <Pressable
              style={styles.generateLink}
              onPress={() => router.push("/(auth)/household")}
            >
              <ThemedText style={styles.generateLinkText}>Generate invite code</ThemedText>
            </Pressable>
          )}
          <ThemedText style={styles.membersTitle}>Members ({members.length})</ThemedText>
          {members.length === 0 ? (
            <ThemedText style={styles.membersEmpty}>Loading…</ThemedText>
          ) : (
            members.map((m) => (
              <View key={m.user_id} style={styles.memberRow}>
                <ThemedText style={styles.memberName}>
                  {m.display_name || "Member"}
                </ThemedText>
                <ThemedText style={styles.memberRole}>{m.role}</ThemedText>
              </View>
            ))
          )}
        </ThemedView>
      )}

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
  container: { flex: 1, paddingTop: 70, paddingHorizontal: 20 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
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

  householdCard: {
    marginTop: 12,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "rgba(150,150,150,0.08)",
  },
  householdCardTitle: { fontSize: 18, fontWeight: "800", marginBottom: 10 },
  inviteRow: { marginBottom: 12 },
  inviteLabel: { fontSize: 12, opacity: 0.8, marginBottom: 4 },
  inviteCode: { fontSize: 20, fontWeight: "700", letterSpacing: 2, marginBottom: 8 },
  inviteActions: { flexDirection: "row", gap: 10 },
  copyBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "rgba(37,99,235,0.15)",
  },
  copyBtnText: { fontSize: 14, fontWeight: "600", color: "#2563EB" },
  shareBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "rgba(34,197,94,0.15)",
  },
  shareBtnText: { fontSize: 14, fontWeight: "600", color: "#16a34a" },
  generateLink: { marginBottom: 12 },
  generateLinkText: { fontSize: 14, color: "#2563EB", fontWeight: "600" },
  membersTitle: { fontSize: 14, fontWeight: "700", marginTop: 4, marginBottom: 6 },
  membersEmpty: { fontSize: 14, opacity: 0.7 },
  memberRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 0,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  memberName: { fontWeight: "500" },
  memberRole: { fontSize: 12, opacity: 0.7, textTransform: "capitalize" },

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
