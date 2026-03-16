import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import UniversalHeader from "@/components/UniversalHeader";
import { useAuth } from "@/context/auth-context";
import { API_BASE_URL } from "@/context/inventory-context";
import { useToast } from "@/context/toast-context";
import { supabase } from "@/lib/supabase";
import { Colors } from "@/constants/theme";
import { avatarUrlToRenderUrl } from "@/lib/avatar";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Ionicons } from "@expo/vector-icons";
import ActivityFeed from "@/components/ActivityFeed";

type Household = { id: string; name: string; invite_code: string | null };
type MemberRow = { user_id: string; display_name: string | null; email: string | null; role: string; avatar_url: string | null };

export default function HouseholdTabScreen() {
  const {
    session,
    memberships,
    activeHouseholdId,
    setActiveHouseholdId,
    refreshProfile,
  } = useAuth();

  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];

  const [householdName, setHouseholdName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [householdsById, setHouseholdsById] = useState<
    Record<string, Household>
  >({});
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [generatingCodeFor, setGeneratingCodeFor] = useState<string | null>(
    null,
  );
  const [deletingFor, setDeletingFor] = useState<string | null>(null);
  const [leavingFor, setLeavingFor] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showAddHouseholdActions, setShowAddHouseholdActions] = useState(false);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.household_id === activeHouseholdId) ?? null,
    [memberships, activeHouseholdId],
  );
  const isActiveOwner = activeMembership?.role === "owner";

  const activeHousehold = activeHouseholdId
    ? (householdsById[activeHouseholdId] ?? null)
    : null;
  const otherMemberships = memberships.filter(
    (m) => m.household_id !== activeHouseholdId,
  );
  const hasActiveHousehold = !!activeHousehold;
  const hasMultipleHouseholds = memberships.length > 1;
  const hasOtherHouseholds = otherMemberships.length > 0;
  const shouldShowMembers = hasActiveHousehold && members.length > 1;
  const shouldShowSwitcher =
    hasOtherHouseholds && (hasMultipleHouseholds || !hasActiveHousehold);
  const shouldShowCreateJoinExpanded =
    !hasActiveHousehold || showAddHouseholdActions;
  const shouldShowDeleteSection = !!(isActiveOwner && activeHousehold);
  const compactMemberCount = `${members.length} member${members.length === 1 ? "" : "s"}`;

  const { showToast } = useToast();

  const loadHouseholds = useCallback(async () => {
    if (memberships.length === 0) {
      setHouseholdsById({});
      setInitialLoading(false);
      return;
    }

    const ids = memberships.map((m) => m.household_id);
    const { data, error } = await supabase
      .from("households")
      .select("id, name, invite_code")
      .in("id", ids);

    if (error) {
      console.error("Failed to fetch households:", error);
      setInitialLoading(false);
      return;
    }

    const next = (data ?? []).reduce<Record<string, Household>>((acc, h) => {
      acc[h.id] = {
        id: h.id,
        name: h.name,
        invite_code: h.invite_code ?? null,
      };
      return acc;
    }, {});
    setHouseholdsById(next);
    setInitialLoading(false);
  }, [memberships]);

  const loadMembers = useCallback(async () => {
    if (!activeHouseholdId || !session?.access_token) {
      setMembers([]);
      return;
    }

    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${activeHouseholdId}/members`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        console.error("Failed to fetch household members:", data?.message);
        setMembers([]);
        return;
      }
      setMembers(
        (data.members ?? []).map((m: any) => ({
          user_id: m.user_id,
          display_name: (m.display_name ?? "").trim() || null,
          email: m.email ?? null,
          role: m.role,
          avatar_url: (m.avatar_url ?? "").trim() || null,
        })),
      );
    } catch (err) {
      console.error("Failed to fetch household members:", err);
      setMembers([]);
    }
  }, [activeHouseholdId, session?.access_token]);

  useEffect(() => {
    loadHouseholds();
  }, [loadHouseholds]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshProfile();
      await Promise.all([loadHouseholds(), loadMembers()]);
      setActivityRefreshKey((k) => k + 1);
    } finally {
      setRefreshing(false);
    }
  }, [refreshProfile, loadHouseholds, loadMembers]);

  const authHeaders = (): Record<string, string> => {
    const token = session?.access_token;
    if (!token) return {};
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const handleCreate = async () => {
    if (!session?.access_token) return;
    if (!householdName.trim()) {
      setError("Enter a household name.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/households`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ name: householdName.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok || !data.household?.id) {
        setError(data?.message ?? "Failed to create household.");
        return;
      }

      await refreshProfile();
      await setActiveHouseholdId(data.household.id);
      router.replace("/(tabs)/household");
      setHouseholdName("");
      setShowAddHouseholdActions(false);
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        showToast(data.message.trim(), "success");
      } else {
        showToast("Household created.", "success");
      }
    } catch {
      setError("Failed to create household.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async () => {
    if (!session?.access_token) return;
    const code = joinCode.trim().toUpperCase();

    if (!code) {
      setError("Enter an invite code (e.g. KIT-XJ9L).");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/households/join`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ invite_code: code }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok || !data.household?.id) {
        setError(data?.message ?? "Failed to join household.");
        return;
      }

      await refreshProfile();
      await setActiveHouseholdId(data.household.id);
      router.replace("/(tabs)/household");
      setJoinCode("");
      setShowAddHouseholdActions(false);
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        showToast(data.message.trim(), "success");
      } else {
        showToast("Joined household.", "success");
      }
    } catch {
      setError("Failed to join household.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateInviteCode = async (householdId: string) => {
    if (!session?.access_token) return;

    setGeneratingCodeFor(householdId);
    setError(null);

    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${householdId}/invite-code`,
        {
          method: "PATCH",
          headers: authHeaders(),
        },
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.message ?? "Failed to generate invite code.");
        return;
      }

      const code = data.invite_code ?? data.household?.invite_code;
      if (code) {
        setHouseholdsById((prev) => ({
          ...prev,
          [householdId]: { ...prev[householdId], invite_code: code },
        }));
      }
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        showToast(data.message.trim(), "success");
      } else if (code) {
        showToast("Invite code ready to share.", "success");
      }
    } catch {
      setError("Failed to generate invite code.");
    } finally {
      setGeneratingCodeFor(null);
    }
  };

  const handleCopyInviteCode = async (code: string) => {
    await Clipboard.setStringAsync(code);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 1500);
  };

  const handleShareInviteCode = async (code: string) => {
    try {
      await Share.share({
        message: `Join my household on KIT! Use this code: ${code}`,
        title: "Household invite",
      });
    } catch {
      // Share cancelled or unavailable.
    }
  };

  const router = useRouter();

  const handleSwitch = async (householdId: string) => {
    try {
      await setActiveHouseholdId(householdId);
      router.replace("/(tabs)/household");
    } catch (e) {
      console.error("Failed to switch household:", e);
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
            try {
              const res = await fetch(`${API_BASE_URL}/households/${householdId}`, {
                method: "DELETE",
                headers: authHeaders(),
              });
              const data = await res.json().catch(() => ({}));

              if (res.status === 403 || res.status === 404) {
                setError(
                  data?.message ??
                    (res.status === 403
                      ? "Only the owner can delete this household."
                      : "Household not found."),
                );
                return;
              }
              if (!res.ok) {
                setError(data?.message ?? "Failed to delete household.");
                return;
              }

              await refreshProfile();
              router.replace("/(tabs)/household");
              if (typeof data.message === "string" && data.message.trim().length > 0) {
                showToast(data.message.trim(), "success");
              } else {
                showToast("Household deleted.", "success");
              }
            } catch {
              setError("Failed to delete household.");
            } finally {
              setDeletingFor(null);
            }
          },
        },
      ],
    );
  };

  const executeLeave = async (householdId: string) => {
    if (!session?.access_token) return;
    setLeavingFor(householdId);
    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${householdId}/leave`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message ?? "Failed to leave household.");
        return;
      }
      await refreshProfile();
      router.replace("/(tabs)/household");
      if (typeof data.message === "string" && data.message.trim().length > 0) {
        showToast(data.message.trim(), "success");
      } else {
        showToast("You left the household.", "success");
      }
    } catch {
      setError("Failed to leave household.");
    } finally {
      setLeavingFor(null);
    }
  };

  const handleLeaveHousehold = (householdId: string, name: string, role: string) => {
    setError(null);
    if (role === "owner") {
      showToast("Transfer ownership to another member first.", "error");
      return;
    }

    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        `You will no longer have access to "${name}". Leave?`,
      );
      if (confirmed) executeLeave(householdId);
      return;
    }

    Alert.alert(
      "Leave household?",
      `You will no longer have access to "${name}".`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: () => executeLeave(householdId),
        },
      ],
    );
  };

  const handleMemberTap = (member: MemberRow) => {
    if (!isActiveOwner || member.user_id === session?.user?.id) return;
    const displayName = member.display_name ?? member.email?.split("@")[0] ?? "this member";
    Alert.alert(displayName, `Role: ${member.role}`, [
      { text: "Change Role", onPress: () => showRoleChangePicker(member) },
      { text: "Transfer Ownership", onPress: () => confirmTransferOwnership(member) },
      { text: "Remove from Household", style: "destructive", onPress: () => confirmRemoveMember(member) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const showRoleChangePicker = (member: MemberRow) => {
    Alert.alert("Change role", `Current role: ${member.role}`, [
      { text: "Set to Member", onPress: () => handleChangeRole(member, "member") },
      { text: "Set to Viewer", onPress: () => handleChangeRole(member, "viewer") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleChangeRole = async (member: MemberRow, newRole: "member" | "viewer") => {
    if (member.role === newRole) {
      showToast(`Already a ${newRole}.`, "info");
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${activeHouseholdId}/members/${member.user_id}`,
        { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ role: newRole }) },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showToast(data?.message ?? "Failed to change role.", "error");
        return;
      }
      showToast(`Role changed to ${newRole}.`, "success");
      await loadMembers();
    } catch {
      showToast("Failed to change role.", "error");
    }
  };

  const confirmTransferOwnership = (member: MemberRow) => {
    const name = member.display_name ?? member.email?.split("@")[0] ?? "this member";
    Alert.alert(
      "Transfer ownership?",
      `${name} will become the new owner. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Transfer",
          style: "destructive",
          onPress: async () => {
            try {
              const res = await fetch(
                `${API_BASE_URL}/households/${activeHouseholdId}/transfer-ownership`,
                { method: "POST", headers: authHeaders(), body: JSON.stringify({ target_user_id: member.user_id }) },
              );
              const data = await res.json().catch(() => ({}));
              if (!res.ok || !data.ok) {
                showToast(data?.message ?? "Failed to transfer ownership.", "error");
                return;
              }
              await refreshProfile();
              showToast("Ownership transferred.", "success");
              await loadMembers();
            } catch {
              showToast("Failed to transfer ownership.", "error");
            }
          },
        },
      ],
    );
  };

  const confirmRemoveMember = (member: MemberRow) => {
    const name = member.display_name ?? member.email?.split("@")[0] ?? "this member";
    Alert.alert("Remove member?", `${name} will lose access to this household.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const res = await fetch(
              `${API_BASE_URL}/households/${activeHouseholdId}/members/${member.user_id}`,
              { method: "DELETE", headers: authHeaders() },
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
              showToast(data?.message ?? "Failed to remove member.", "error");
              return;
            }
            showToast(`${name} removed.`, "success");
            await loadMembers();
          } catch {
            showToast("Failed to remove member.", "error");
          }
        },
      },
    ]);
  };

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader
        title="Household"
        subtitle={
          activeHousehold
            ? `Member of ${activeHousehold.name}`
            : "Manage your homes"
        }
        showProfileButton
      />
      {initialLoading ? (
        <View style={styles.initialLoadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={90}
      >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <ThemedView style={styles.sectionCard}>
          <ThemedText style={styles.sectionTitle}>Current household</ThemedText>
          {activeHousehold ? (
            <>
              <View style={styles.currentTopRow}>
                <ThemedText style={styles.currentName}>
                  {activeHousehold.name}
                </ThemedText>
                <View style={styles.activeBadge}>
                  <ThemedText style={styles.activeBadgeText}>Active</ThemedText>
                </View>
              </View>
              <View style={styles.currentMetaRow}>
                <ThemedText style={styles.roleText}>
                  Role: {activeMembership?.role ?? "member"}
                </ThemedText>
                {!shouldShowMembers ? (
                  <ThemedText style={styles.memberCountText}>
                    {compactMemberCount}
                  </ThemedText>
                ) : null}
              </View>

              {isActiveOwner && (
                <View style={styles.ownerActionsWrap}>
                  <ThemedText style={styles.subtleLabel}>
                    Invite code
                  </ThemedText>

                  {activeHousehold.invite_code ? (
                    <>
                      <ThemedText style={styles.inviteCode}>
                        {activeHousehold.invite_code}
                      </ThemedText>
                      <View style={styles.inviteActionRow}>
                        <Pressable
                          style={styles.copyBtn}
                          onPress={() =>
                            handleCopyInviteCode(activeHousehold.invite_code!)
                          }
                        >
                          <ThemedText style={styles.copyBtnText}>
                            {copyFeedback ? "Copied!" : "Copy"}
                          </ThemedText>
                        </Pressable>
                        <Pressable
                          style={styles.shareBtn}
                          onPress={() =>
                            handleShareInviteCode(activeHousehold.invite_code!)
                          }
                        >
                          <ThemedText style={styles.shareBtnText}>
                            Share
                          </ThemedText>
                        </Pressable>
                      </View>
                    </>
                  ) : (
                    <Pressable
                      style={styles.generateCodeBtn}
                      onPress={() =>
                        handleGenerateInviteCode(activeHousehold.id)
                      }
                      disabled={generatingCodeFor === activeHousehold.id}
                    >
                      <ThemedText style={styles.generateCodeText}>
                        {generatingCodeFor === activeHousehold.id
                          ? "Generating…"
                          : "Generate invite code"}
                      </ThemedText>
                    </Pressable>
                  )}
                </View>
              )}

              {activeMembership && (
                <View style={styles.compactMembershipWrap}>
                  <Pressable
                    style={[
                      styles.compactLeaveBtn,
                      leavingFor === activeHousehold.id && styles.btnDisabled,
                    ]}
                    onPress={() =>
                      handleLeaveHousehold(
                        activeHousehold.id,
                        activeHousehold.name,
                        activeMembership.role,
                      )
                    }
                    disabled={!!leavingFor || !!deletingFor}
                  >
                    <ThemedText style={styles.compactLeaveBtnText}>
                      {leavingFor === activeHousehold.id ? "Leaving…" : "Leave household"}
                    </ThemedText>
                  </Pressable>
                </View>
              )}
            </>
          ) : (
            <ThemedText style={styles.emptyText}>
              No active household selected.
            </ThemedText>
          )}
        </ThemedView>

        {shouldShowMembers && (
          <ThemedView style={styles.sectionCard}>
            <ThemedText style={styles.sectionTitle}>Members</ThemedText>
            {members.length > 0 ? (
              members.map((member) => (
                <Pressable
                  key={member.user_id}
                  style={styles.memberRow}
                  onPress={() => handleMemberTap(member)}
                  disabled={!isActiveOwner || member.user_id === session?.user?.id}
                >
                  <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                    {member.avatar_url ? (
                      <Image
                        source={{ uri: avatarUrlToRenderUrl(member.avatar_url) }}
                        style={{ width: 32, height: 32, borderRadius: 16 }}
                      />
                    ) : (
                      <View style={{
                        width: 32, height: 32, borderRadius: 16,
                        backgroundColor: "rgba(150,150,150,0.15)",
                        alignItems: "center", justifyContent: "center",
                      }}>
                        <ThemedText style={{ fontSize: 14, fontWeight: "700" }}>
                          {(member.display_name ?? member.email ?? "?")[0].toUpperCase()}
                        </ThemedText>
                      </View>
                    )}
                    <ThemedText style={styles.memberName} numberOfLines={1}>
                      {member.display_name ?? member.email?.split("@")[0] ?? "Member"}
                      {member.user_id === session?.user?.id ? " (you)" : ""}
                    </ThemedText>
                  </View>
                  <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{
                      paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10,
                      backgroundColor: member.role === "owner"
                        ? "rgba(37,99,235,0.12)"
                        : "rgba(150,150,150,0.10)",
                    }}>
                      <ThemedText style={{
                        fontSize: 11, fontWeight: "600", textTransform: "capitalize",
                        color: member.role === "owner" ? Colors.light.tint : undefined,
                        opacity: member.role === "owner" ? 1 : 0.6,
                      }}>
                        {member.role}
                      </ThemedText>
                    </View>
                    {isActiveOwner && member.user_id !== session?.user?.id && (
                      <Ionicons name="chevron-forward" size={14} color="rgba(150,150,150,0.5)" />
                    )}
                  </View>
                </Pressable>
              ))
            ) : (
              <ThemedText style={styles.emptyText}>
                No members found.
              </ThemedText>
            )}
          </ThemedView>
        )}

        {hasActiveHousehold && activeHouseholdId && (
          <ThemedView style={styles.sectionCard}>
            <ThemedText style={styles.sectionTitle}>Recent activity</ThemedText>
            <View style={styles.activityFeedCard}>
              <ActivityFeed
                householdId={activeHouseholdId}
                accessToken={session?.access_token ?? null}
                refreshKey={activityRefreshKey}
              />
            </View>
          </ThemedView>
        )}

        {shouldShowSwitcher && (
          <ThemedView style={styles.sectionCard}>
            <ThemedText style={styles.sectionTitle}>Switch households</ThemedText>
            {otherMemberships.map((membership) => {
              const household = householdsById[membership.household_id];
              return (
                <Pressable
                  key={membership.household_id}
                  style={styles.switchRow}
                  onPress={() => void handleSwitch(membership.household_id)}
                >
                  <View>
                    <ThemedText style={styles.switchName}>
                      {household?.name ?? membership.household_id}
                    </ThemedText>
                    <ThemedText style={styles.switchRole}>
                      {membership.role}
                    </ThemedText>
                  </View>
                  <ThemedText style={styles.switchAction}>Switch</ThemedText>
                </Pressable>
              );
            })}
          </ThemedView>
        )}

        <ThemedView style={styles.sectionCard}>
          <View style={styles.createJoinHeader}>
            <ThemedText style={styles.sectionTitleNoMargin}>
              {hasActiveHousehold ? "Add another household" : "Create or join a household"}
            </ThemedText>
            {hasActiveHousehold && (
              <Pressable
                style={styles.expandCreateJoinBtn}
                onPress={() =>
                  setShowAddHouseholdActions((prev) => !prev)
                }
                disabled={submitting}
              >
                <ThemedText style={styles.expandCreateJoinText}>
                  {shouldShowCreateJoinExpanded ? "Hide" : "Create or join"}
                </ThemedText>
              </Pressable>
            )}
          </View>

          {shouldShowCreateJoinExpanded && (
            <>
              <ThemedText style={styles.subtleLabel}>Create household</ThemedText>
              <TextInput
                value={householdName}
                onChangeText={setHouseholdName}
                placeholder="e.g. Apartment 4B"
                style={[
                  styles.input,
                  {
                    color: theme.text,
                    borderColor:
                      colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                  },
                ]}
                placeholderTextColor={theme.icon}
              />
              <Pressable
                style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                onPress={handleCreate}
                disabled={submitting}
              >
                <ThemedText style={styles.primaryText}>Create</ThemedText>
              </Pressable>

              <View style={styles.createJoinDivider} />

              <ThemedText style={styles.subtleLabel}>Join household</ThemedText>
              <TextInput
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder="Invite code (e.g. KIT-XJ9L)"
                style={[
                  styles.input,
                  {
                    color: theme.text,
                    borderColor:
                      colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                  },
                ]}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholderTextColor={theme.icon}
              />
              <Pressable
                style={[styles.secondaryBtn, submitting && styles.btnDisabled]}
                onPress={handleJoin}
                disabled={submitting}
              >
                <ThemedText style={styles.secondaryText}>Join with code</ThemedText>
              </Pressable>
            </>
          )}
        </ThemedView>

        {shouldShowDeleteSection && activeHousehold && (
          <ThemedView style={styles.sectionCard}>
            <ThemedText style={styles.sectionTitle}>Delete household</ThemedText>
            <ThemedText style={styles.deleteHint}>
              This permanently deletes the household and all its data.
            </ThemedText>
            <Pressable
              style={[
                styles.dangerBtn,
                deletingFor === activeHousehold.id && styles.btnDisabled,
              ]}
              onPress={() =>
                handleDeleteHousehold(activeHousehold.id, activeHousehold.name)
              }
              disabled={!!deletingFor || !!leavingFor}
            >
              {deletingFor === activeHousehold.id ? (
                <View style={styles.btnContent}>
                  <ActivityIndicator size="small" color="#DC2626" />
                  <ThemedText style={styles.dangerBtnText}>Deleting…</ThemedText>
                </View>
              ) : (
                <ThemedText style={styles.dangerBtnText}>Delete household</ThemedText>
              )}
            </Pressable>
          </ThemedView>
        )}

        {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
      </ScrollView>
      </KeyboardAvoidingView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  initialLoadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  btnContent: { flexDirection: "row", alignItems: "center", gap: 8 },
  content: {
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 100,
    gap: 14,
  },
  title: { textAlign: "center", marginBottom: 4 },
  sectionCard: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(150,150,150,0.08)",
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.2)",
  },
  activityFeedCard: {
    height: 280,
    overflow: "hidden",
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", marginBottom: 8 },
  currentTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  currentName: { fontSize: 20, fontWeight: "800" },
  activeBadge: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "rgba(34,197,94,0.18)",
  },
  activeBadgeText: { color: "#16a34a", fontWeight: "700", fontSize: 12 },
  currentMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  roleText: { opacity: 0.7, textTransform: "capitalize" },
  memberCountText: { opacity: 0.65, fontSize: 12 },
  subtleLabel: { opacity: 0.7, fontSize: 12, marginBottom: 4 },
  ownerActionsWrap: { marginTop: 4 },
  compactMembershipWrap: { marginTop: 12, alignItems: "flex-start" },
  inviteCode: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 2,
    marginBottom: 8,
  },
  inviteActionRow: { flexDirection: "row", gap: 10 },
  copyBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "rgba(37,99,235,0.20)",
  },
  copyBtnText: { fontSize: 14, fontWeight: "600", color: Colors.light.tint },
  shareBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "rgba(34,197,94,0.15)",
  },
  shareBtnText: { fontSize: 14, fontWeight: "600", color: "#16a34a" },
  generateCodeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "rgba(37,99,235,0.15)",
    alignSelf: "flex-start",
  },
  generateCodeText: { color: Colors.light.tint, fontWeight: "600" },
  memberRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  memberName: { fontWeight: "600" },
  memberRole: { fontSize: 12, opacity: 0.75, textTransform: "capitalize" },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "rgba(150,150,150,0.25)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  switchName: { fontWeight: "600" },
  switchRole: {
    fontSize: 12,
    opacity: 0.7,
    marginTop: 2,
    textTransform: "capitalize",
  },
  switchAction: { color: Colors.light.tint, fontWeight: "700" },
  createJoinHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 12,
  },
  sectionTitleNoMargin: { fontSize: 15, fontWeight: "700", flex: 1 },
  expandCreateJoinBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(37,99,235,0.15)",
  },
  expandCreateJoinText: { color: Colors.light.tint, fontWeight: "700", fontSize: 12 },
  createJoinDivider: {
    borderTopWidth: 1,
    borderColor: "rgba(150,150,150,0.2)",
    marginVertical: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
  },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: Colors.light.tint,
  },
  primaryText: { color: "white", fontWeight: "700" },
  secondaryBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "rgba(37,99,235,0.20)",
  },
  secondaryText: { color: Colors.light.tint, fontWeight: "700" },
  btnDisabled: { opacity: 0.6 },
  deleteHint: { opacity: 0.8, marginBottom: 10 },
  dangerBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "rgba(220,38,38,0.15)",
    borderWidth: 1,
    borderColor: "rgba(220,38,38,0.25)",
  },
  dangerBtnText: { color: "#DC2626", fontWeight: "800" },
  compactLeaveBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "rgba(107,114,128,0.15)",
    borderWidth: 1,
    borderColor: "rgba(107,114,128,0.25)",
  },
  compactLeaveBtnText: { color: "#374151", fontWeight: "700" },
  emptyText: { opacity: 0.7 },
  error: { color: "#DC2626", marginTop: 4, marginBottom: 6 },
});
