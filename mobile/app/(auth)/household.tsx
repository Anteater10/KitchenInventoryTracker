import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase";

type Household = { id: string; name: string };

export default function HouseholdSetupScreen() {
  const router = useRouter();
  const {
    user,
    memberships,
    activeHouseholdId,
    setActiveHouseholdId,
    refreshProfile,
  } = useAuth();

  const [householdName, setHouseholdName] = useState("");
  const [joinId, setJoinId] = useState("");
  const [households, setHouseholds] = useState<Record<string, Household>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadHouseholds = async () => {
      if (memberships.length === 0) return;
      const ids = memberships.map((m) => m.household_id);
      const { data, error } = await supabase
        .from("households")
        .select("id, name")
        .in("id", ids);
      if (error) {
        console.error("Failed to fetch households:", error);
        return;
      }
      const next = (data ?? []).reduce<Record<string, Household>>((acc, h) => {
        acc[h.id] = h;
        return acc;
      }, {});
      setHouseholds(next);
    };
    loadHouseholds();
  }, [memberships]);

  const handleCreate = async () => {
    if (!user) return;
    if (!householdName.trim()) {
      setError("Enter a household name.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const { data: household, error: createError } = await supabase
      .from("households")
      .insert({ name: householdName.trim(), created_by: user.id })
      .select("id, name")
      .single();

    if (createError || !household) {
      setError(createError?.message ?? "Failed to create household.");
      setSubmitting(false);
      return;
    }

    const { error: memberError } = await supabase.from("household_memberships").insert({
      household_id: household.id,
      user_id: user.id,
      role: "owner",
    });

    if (memberError) {
      setError(memberError.message);
      setSubmitting(false);
      return;
    }

    await refreshProfile();
    await setActiveHouseholdId(household.id);
    setHouseholdName("");
    setSubmitting(false);
    router.replace("/(tabs)");
  };

  const handleJoin = async () => {
    if (!user) return;
    if (!joinId.trim()) {
      setError("Enter a household ID.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: joinError } = await supabase.from("household_memberships").insert({
      household_id: joinId.trim(),
      user_id: user.id,
      role: "member",
    });
    if (joinError) {
      setError(joinError.message);
      setSubmitting(false);
      return;
    }
    await refreshProfile();
    await setActiveHouseholdId(joinId.trim());
    setJoinId("");
    setSubmitting(false);
    router.replace("/(tabs)");
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Household setup
      </ThemedText>

      {memberships.length > 0 && (
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Your households</ThemedText>
          {memberships.map((m) => (
            <Pressable
              key={m.household_id}
              style={[
                styles.row,
                activeHouseholdId === m.household_id && styles.rowActive,
              ]}
              onPress={async () => {
                await setActiveHouseholdId(m.household_id);
                router.replace("/(tabs)");
              }}
            >
              <ThemedText style={styles.rowText}>
                {households[m.household_id]?.name ?? m.household_id}
              </ThemedText>
              <ThemedText style={styles.roleText}>{m.role}</ThemedText>
            </Pressable>
          ))}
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
          value={joinId}
          onChangeText={setJoinId}
          placeholder="Household ID"
          style={styles.input}
          autoCapitalize="none"
        />
        <Pressable
          style={[styles.secondaryBtn, submitting && styles.btnDisabled]}
          onPress={handleJoin}
          disabled={submitting}
        >
          <ThemedText style={styles.secondaryText}>Join</ThemedText>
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
  rowText: { fontWeight: "600" },
  roleText: { fontSize: 12, opacity: 0.6, marginTop: 4 },
});
