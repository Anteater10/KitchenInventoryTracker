import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { ThemedText } from "@/components/themed-text";
import { API_BASE_URL } from "@/context/inventory-context";
import { formatRelativeTime } from "@/utils/relativeTime";

type ActivityEvent = {
  id: string;
  event_type: string;
  performer_display_name: string | null;
  item_display_name: string | null;
  delta_quantity: number | null;
  unit: string | null;
  created_at: string;
};

type Props = {
  householdId: string;
  accessToken: string | null;
  refreshKey?: number;
};

function formatEventText(e: ActivityEvent): string {
  const who = e.performer_display_name ?? "Someone";
  const what = e.item_display_name ?? "an item";
  switch (e.event_type) {
    case "created_from_receipt":
      return `${who} added ${what}`;
    case "consumed":
      return `${who} consumed ${what}`;
    case "discarded":
      return `${who} discarded ${what}`;
    case "quantity_adjusted":
      return `${who} adjusted ${what}`;
    case "expiration_corrected":
      return `${who} updated expiration of ${what}`;
    default:
      return `${who} updated ${what}`;
  }
}

export default function ActivityFeed({ householdId, accessToken, refreshKey }: Props) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE_URL}/households/${householdId}/activity?limit=50`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setEvents(data.events ?? []);
      }
    } catch {
      // silently fail — feed is non-critical
    } finally {
      setLoading(false);
    }
  }, [householdId, accessToken]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load, refreshKey]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (loading && events.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="small" />
      </View>
    );
  }

  if (!loading && events.length === 0) {
    return (
      <View style={styles.centered}>
        <ThemedText style={styles.emptyText}>No activity yet.</ThemedText>
      </View>
    );
  }

  return (
    <FlatList
      data={events}
      keyExtractor={(e) => e.id}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <ThemedText style={styles.eventText} numberOfLines={2}>
            {formatEventText(item)}
          </ThemedText>
          <ThemedText style={styles.timeText}>
            {formatRelativeTime(item.created_at)}
          </ThemedText>
        </View>
      )}
      scrollEnabled={true}
      nestedScrollEnabled={true}
    />
  );
}

const styles = StyleSheet.create({
  centered: { paddingVertical: 20, alignItems: "center" },
  emptyText: { opacity: 0.6 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.15)",
    gap: 12,
  },
  eventText: { flex: 1, fontSize: 14 },
  timeText: { fontSize: 12, opacity: 0.6, flexShrink: 0 },
});
