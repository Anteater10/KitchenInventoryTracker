import React, { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedView } from "@/components/themed-view";
import { ThemedText } from "@/components/themed-text";
import UniversalHeader from "@/components/UniversalHeader";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export default function ProfileScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  React.useEffect(() => {
    setDisplayName(profile?.display_name ?? "");
  }, [profile?.display_name]);

  const handleSave = useCallback(async () => {
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError("Enter a display name.");
      return;
    }
    if (!user) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    const { error: updateErr } = await supabase
      .from("profiles")
      .update({ display_name: trimmed })
      .eq("user_id", user.id);
    if (updateErr) {
      setError("Failed to save display name.");
    } else {
      setSaved(true);
      await refreshProfile();
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
  }, [displayName, user, refreshProfile]);

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="My Profile"
        subtitle="Manage your identity"
        showBackButton
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.avatarRow}>
          <View style={styles.avatarCircle}>
            <Ionicons name="person" size={40} color={theme.icon} />
          </View>
          <View style={styles.avatarInfo}>
            <ThemedText style={styles.emailText}>
              {user?.email ?? ""}
            </ThemedText>
          </View>
        </View>

        <View style={styles.section}>
          <ThemedText style={styles.label}>Display name</ThemedText>
          <ThemedText style={styles.hint}>
            This is how other household members see you.
          </ThemedText>
          <TextInput
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor:
                  colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
              },
            ]}
            value={displayName}
            onChangeText={(t) => {
              setDisplayName(t);
              if (error) setError(null);
              if (saved) setSaved(false);
            }}
            placeholder="Your name"
            placeholderTextColor={colorScheme === "dark" ? "#6B7280" : "#9CA3AF"}
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          {saved && <Text style={styles.savedText}>Display name saved.</Text>}
          <Pressable
            style={[
              styles.saveBtn,
              {
                backgroundColor:
                  colorScheme === "dark" ? Colors.light.tint : theme.tint,
              },
              (saving || !displayName.trim()) && styles.saveBtnDisabled,
            ]}
            disabled={saving || !displayName.trim()}
            onPress={saving ? undefined : handleSave}
          >
            <Text style={styles.saveBtnText}>
              {saving ? "Saving..." : "Save"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 100,
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 28,
    gap: 14,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(150,150,150,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInfo: { flex: 1 },
  emailText: { fontSize: 14, opacity: 0.7 },
  section: { marginBottom: 32 },
  label: { fontSize: 16, fontWeight: "600", marginBottom: 4 },
  hint: { fontSize: 13, opacity: 0.7, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
  },
  errorText: { marginTop: 6, fontSize: 13, color: "#b91c1c" },
  savedText: { marginTop: 6, fontSize: 13, color: "#16a34a" },
  saveBtn: {
    marginTop: 18,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: "white", fontWeight: "700", fontSize: 16 },
});
