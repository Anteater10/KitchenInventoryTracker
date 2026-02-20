import { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  Share,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { supabase } from "@/lib/supabase";

type Household = { id: string; name: string; invite_code: string | null };

export default function HouseholdSetupScreen() {
  const router = useRouter();
  const {
    user,
    session,
    memberships,
    activeHouseholdId,
    setActiveHouseholdId,
    refreshProfile,
  } = useAuth();

  const [householdName, setHouseholdName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [households, setHouseholds] = useState<Record<string, Household>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [generatingCodeFor, setGeneratingCodeFor] = useState<string | null>(null);
  const [deletingFor, setDeletingFor] = useState<string | null>(null);
  const [leavingFor, setLeavingFor] = useState<string | null>(null);

  useEffect(() => {
    const loadHouseholds = async () => {
      if (memberships.length === 0) return;
      const ids = memberships.map((m) => m.household_id);
      const { data, error } = await supabase
        .from("households")
        .select("id, name, invite_code")
        .in("id", ids);
      if (error) {
        console.error("Failed to fetch households:", error);
        return;
      }
      const next = (data ?? []).reduce<Record<string, Household>>((acc, h) => {
        acc[h.id] = { id: h.id, name: h.name, invite_code: h.invite_code ?? null };
        return acc;
      }, {});
      setHouseholds(next);
    };
    loadHouseholds();
  }, [memberships]);

  const authHeaders = (): Record<string, string> => {
    const token = session?.access_token;
    if (!token) return {};
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const handleCreate = async () => {
    if (!user || !session?.access_token) return;
    if (!householdName.trim()) {
      setError("Enter a household name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await fetch(`${API_BASE_URL}/households`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ name: householdName.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data?.message ?? "Failed to create household.");
      setSubmitting(false);
      return;
    }
    if (!data.ok || !data.household) {
      setError("Failed to create household.");
      setSubmitting(false);
      return;
    }
    await refreshProfile();
    await setActiveHouseholdId(data.household.id);
    setHouseholdName("");
    setSubmitting(false);
    router.replace("/(tabs)");
  };

  const handleGenerateInviteCode = async (householdId: string) => {
    if (!session?.access_token) return;
    setGeneratingCodeFor(householdId);
    setError(null);
    const res = await fetch(`${API_BASE_URL}/households/${householdId}/invite-code`, {
      method: "PATCH",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    setGeneratingCodeFor(null);
    if (!res.ok) {
      setError(data?.message ?? "Failed to generate invite code.");
      return;
    }
    const code = data.invite_code ?? data.household?.invite_code;
    if (code) {
      setHouseholds((prev) => ({
        ...prev,
        [householdId]: { ...prev[householdId], invite_code: code },
      }));
      try {
        await Share.share({
          message: `Join my household on KIT! Use this code: ${code}`,
          title: "Household invite",
        });
      } catch {
        // Share cancelled or not available
      }
    }
  };

  const handleDeleteHousehold = (householdId: string, name: string) => {
    setError(null);
    Alert.alert(
      "Delete household?",
      `"${name}" and all its data will be permanently removed. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (!session?.access_token) return;
            setDeletingFor(householdId);
            const res = await fetch(`${API_BASE_URL}/households/${householdId}`, {
              method: "DELETE",
              headers: authHeaders(),
            });
            const data = await res.json().catch(() => ({}));
            setDeletingFor(null);
            if (res.status === 403 || res.status === 404) {
              setError(data?.message ?? (res.status === 403 ? "Only the owner can delete this household." : "Household not found."));
              return;
            }
            if (!res.ok) {
              setError(data?.message ?? "Failed to delete household.");
              return;
            }
            await refreshProfile();
            router.replace("/(auth)/household");
          },
        },
      ]
    );
  };

  const handleLeaveHousehold = (householdId: string, name: string, role: string) => {
    setError(null);
    if (role === "owner") {
      Alert.alert(
        "Cannot leave",
        "Transfer ownership to another member first.",
        [{ text: "OK" }]
      );
      return;
    }
    Alert.alert(
      "Leave household?",
      `You will no longer have access to "${name}".`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          onPress: async () => {
            if (!session?.access_token) return;
            setLeavingFor(householdId);
            const res = await fetch(`${API_BASE_URL}/households/${householdId}/leave`, {
              method: "POST",
              headers: authHeaders(),
            });
            const data = await res.json().catch(() => ({}));
            setLeavingFor(null);
            if (!res.ok) {
              setError(data?.message ?? "Failed to leave household.");
              return;
            }
            await refreshProfile();
            router.replace("/(auth)/household");
          },
        },
      ]
    );
  };

  const handleJoin = async () => {
    if (!user || !session?.access_token) return;
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setError("Enter an invite code (e.g. KIT-XJ9L).");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await fetch(`${API_BASE_URL}/households/join`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ invite_code: code }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setError(data?.message ?? "Failed to join household.");
      return;
    }
    if (data.ok && data.household?.id) {
      await refreshProfile();
      await setActiveHouseholdId(data.household.id);
      setJoinCode("");
      router.replace("/(tabs)");
    } else {
      setError("Failed to join household.");
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Household setup
      </ThemedText>

      {memberships.length > 0 && (
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Your households</ThemedText>
          {memberships.map((m) => {
            const h = households[m.household_id];
            const hasCode = !!h?.invite_code;
            return (
              <View
                key={m.household_id}
                style={[
                  styles.row,
                  activeHouseholdId === m.household_id && styles.rowActive,
                ]}
              >
                <Pressable
                  style={styles.rowMain}
                  onPress={async () => {
                    await setActiveHouseholdId(m.household_id);
                    router.replace("/(tabs)");
                  }}
                >
                  <ThemedText style={styles.rowText}>
                    {h?.name ?? m.household_id}
                  </ThemedText>
                  <ThemedText style={styles.roleText}>{m.role}</ThemedText>
                  {hasCode && (
                    <ThemedText style={styles.inviteCodeText}>
                      Invite: {h.invite_code}
                    </ThemedText>
                  )}
                </Pressable>
                <View style={styles.rowActions}>
                  {!hasCode ? (
                    <Pressable
                      style={styles.generateCodeBtn}
                      onPress={() => handleGenerateInviteCode(m.household_id)}
                      disabled={generatingCodeFor === m.household_id}
                    >
                      <ThemedText style={styles.generateCodeText}>
                        {generatingCodeFor === m.household_id
                          ? "Generating…"
                          : "Generate invite code"}
                      </ThemedText>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={styles.shareCodeBtn}
                      onPress={() =>
                        h?.invite_code &&
                        Share.share({
                          message: `Join my household on KIT! Use this code: ${h.invite_code}`,
                          title: "Household invite",
                        })
                      }
                    >
                      <ThemedText style={styles.shareCodeText}>Share</ThemedText>
                    </Pressable>
                  )}
                  {m.role === "owner" && (
                    <Pressable
                      style={[styles.dangerBtn, deletingFor === m.household_id && styles.btnDisabled]}
                      onPress={() => handleDeleteHousehold(m.household_id, h?.name ?? m.household_id)}
                      disabled={!!deletingFor}
                    >
                      <ThemedText style={styles.dangerBtnText}>
                        {deletingFor === m.household_id ? "Deleting…" : "Delete"}
                      </ThemedText>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.leaveBtn, leavingFor === m.household_id && styles.btnDisabled]}
                    onPress={() => handleLeaveHousehold(m.household_id, h?.name ?? m.household_id, m.role)}
                    disabled={!!leavingFor}
                  >
                    <ThemedText style={styles.leaveBtnText}>
                      {leavingFor === m.household_id ? "Leaving…" : "Leave"}
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.section}>
        <ThemedText style={styles.sectionTitle}>Create a household</ThemedText>
        <TextInput
          value={householdName}
          onChangeText={setHouseholdName}
          placeholder="e.g. Apartment 4B"
          style={styles.input}
        />
        <Pressable
          style={[styles.primaryBtn, submitting && styles.btnDisabled]}
          onPress={handleCreate}
          disabled={submitting}
        >
          <ThemedText style={styles.primaryText}>Create</ThemedText>
        </Pressable>
      </View>

      <View style={styles.section}>
        <ThemedText style={styles.sectionTitle}>Join a household</ThemedText>
        <TextInput
          value={joinCode}
          onChangeText={setJoinCode}
          placeholder="Invite code (e.g. KIT-XJ9L)"
          style={styles.input}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Pressable
          style={[styles.secondaryBtn, submitting && styles.btnDisabled]}
          onPress={handleJoin}
          disabled={submitting}
        >
          <ThemedText style={styles.secondaryText}>Join with code</ThemedText>
        </Pressable>
      </View>

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 80, paddingHorizontal: 24 },
  title: { textAlign: "center", marginBottom: 16 },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#111827",
  },
  primaryText: { color: "white", fontWeight: "700" },
  secondaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "rgba(37,99,235,0.12)",
  },
  secondaryText: { color: "#2563EB", fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
  error: { color: "#DC2626", marginTop: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 8,
  },
  rowActive: {
    borderColor: "#2563EB",
    backgroundColor: "rgba(37,99,235,0.08)",
  },
  rowMain: { flex: 1 },
  rowText: { fontWeight: "600" },
  roleText: { fontSize: 12, opacity: 0.6, marginTop: 4 },
  inviteCodeText: { fontSize: 12, opacity: 0.8, marginTop: 2 },
  rowActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  dangerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(220,38,38,0.15)",
  },
  dangerBtnText: { fontSize: 12, color: "#DC2626", fontWeight: "600" },
  leaveBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(107,114,128,0.2)",
  },
  leaveBtnText: { fontSize: 12, color: "#6B7280", fontWeight: "600" },
  generateCodeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(37,99,235,0.15)",
  },
  generateCodeText: { fontSize: 12, color: "#2563EB", fontWeight: "600" },
  shareCodeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(34,197,94,0.15)",
  },
  shareCodeText: { fontSize: 12, color: "#16a34a", fontWeight: "600" },
});
