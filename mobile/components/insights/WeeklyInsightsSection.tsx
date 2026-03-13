// mobile/components/WeeklyInsightsSection.tsx
import { View, Pressable, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import type { WeeklyStats } from "@/types/stats";
import { styles } from "@/components/insights/InsightStyles";
import EnvImpactCard from "./EnvironmentalImpactCard";

type Props = {
  stats: WeeklyStats | null;
  loading: boolean;
  error: string | null;
  collapsed: boolean;
  onToggle: () => void;
  savedRatio: number;
};

export default function WeeklyInsightsSection({
  stats,
  loading,
  error,
  collapsed,
  onToggle,
  savedRatio,
}: Props) {
  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];

  return (
    <View style={styles.headerWrapper}>
          <View
            style={[
              styles.insightsSection,
              styles.insightsSectionBlock,
              collapsed && styles.insightsSectionBlockCollapsed,
            ]}
          >
            <Pressable
              onPress={onToggle}
              style={[
                styles.insightsHeaderRow,
                collapsed && styles.insightsHeaderRowCollapsed,
              ]}
            >
              <View style={styles.insightsTitleRow}>
                <Ionicons
                  name="stats-chart"
                  size={22}
                  color="#007AFF"
                  style={styles.insightsTitleIcon}
                />
                <ThemedText style={styles.insightsTitle}>Weekly insights</ThemedText>
                <View style={styles.dateChip}>
                  <ThemedText style={styles.dateChipText}>
                    {(() => {
                      const end = new Date();
                      const start = new Date();
                      start.setDate(end.getDate() - 7);
                      const fmt = (d: Date) =>
                        d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      return `${fmt(start)} – ${fmt(end)}`;
                    })()}
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name={collapsed ? "chevron-down" : "chevron-up"}
                size={18}
                color={colors.icon}
              />
            </Pressable>
    
            {!collapsed && (
              <>
                {loading ? (
                  <View style={styles.insightCard}>
                    <View style={styles.insightCardTitleRow}>
                      <Ionicons
                        name="hourglass-outline"
                        size={20}
                        color={colors.icon}
                      />
                      <ThemedText style={styles.insightPlaceholder}>
                        Loading insights...
                      </ThemedText>
                    </View>
                    <ActivityIndicator
                      size="small"
                      color="#007AFF"
                      style={styles.insightLoader}
                    />
                  </View>
                ) : error ? (
                  <View style={styles.insightCard}>
                    <View style={styles.insightCardTitleRow}>
                      <Ionicons name="warning-outline" size={20} color="#f59e0b" />
                      <ThemedText style={styles.insightPlaceholder}>
                        {error}
                      </ThemedText>
                    </View>
                  </View>
                ) : stats ? (
                  <>
                    <View style={styles.insightCard}>
                      <View style={styles.insightCardTitleRow}>
                        <Ionicons
                          name="pie-chart-outline"
                          size={20}
                          color="#22c55e"
                        />
                        <ThemedText style={styles.insightCardTitle}>
                          Waste vs saved
                        </ThemedText>
                      </View>
                      <View
                        style={[
                          styles.progressBarOuter,
                          { backgroundColor: colors.icon + "20" },
                        ]}
                      >
                        <View
                          style={[
                            styles.progressBarSaved,
                            { flex: savedRatio, backgroundColor: "#22c55e" },
                          ]}
                        />
                        <View
                          style={[
                            styles.progressBarWaste,
                            { flex: 1 - savedRatio, backgroundColor: "#ef4444" },
                          ]}
                        />
                      </View>
                      <View style={styles.progressLegend}>
                        <ThemedText style={styles.progressLegendText}>
                          Saved {stats.by_status.consumed.total_quantity}{" "}
                          {stats.by_status.consumed.unit_summary}
                        </ThemedText>
                        <ThemedText style={styles.progressLegendText}>
                          Wasted {stats.by_status.discarded.total_quantity}{" "}
                          {stats.by_status.discarded.unit_summary}
                        </ThemedText>
                      </View>
                    </View>
    
                    <View style={styles.insightCard}>
                      <View style={styles.insightCardTitleRow}>
                        <Ionicons name="leaf-outline" size={20} color="#22c55e" />
                        <ThemedText style={styles.insightCardTitle}>
                          Top 3 saved from expiring
                        </ThemedText>
                      </View>
                      {(stats.top_consumed_items?.length ?? 0) > 0 ? (
                        stats.top_consumed_items!.map((entry, idx) => (
                          <View key={idx} style={styles.topSavedRow}>
                            <ThemedText style={styles.topSavedRank}>
                              {idx + 1}.
                            </ThemedText>
                            <ThemedText
                              style={styles.topSavedText}
                              numberOfLines={1}
                            >
                              {entry.display_name} — {entry.quantity} {entry.unit}
                            </ThemedText>
                          </View>
                        ))
                      ) : (
                        <ThemedText style={styles.insightPlaceholder}>
                          {'Mark items as "Consumed" to see them here.'}
                        </ThemedText>
                      )}
                    </View>
    
                    <View style={styles.insightCard}>
                      <View style={styles.insightCardTitleRow}>
                        <Ionicons name="wallet-outline" size={20} color="#007AFF" />
                        <ThemedText style={styles.insightCardTitle}>
                          Money saved
                        </ThemedText>
                      </View>
                      {stats.money_saved_estimate != null &&
                      stats.money_saved_estimate > 0 ? (
                        <ThemedText style={styles.moneySavedText}>
                          ${stats.money_saved_estimate.toFixed(2)}
                        </ThemedText>
                      ) : (
                        <ThemedText style={styles.insightPlaceholder}>
                          {
                            'Mark items as "Consumed" to see your savings estimate.'
                          }
                        </ThemedText>
                      )}
                    </View>
                    <EnvImpactCard stats={stats} />
                  </>
                ) : (
                  <View style={styles.insightCard}>
                    <View style={styles.insightCardTitleRow}>
                      <Ionicons
                        name="information-circle-outline"
                        size={20}
                        color={colors.icon}
                      />
                      <ThemedText style={styles.insightPlaceholder}>
                        Select a household to see weekly insights.
                      </ThemedText>
                    </View>
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      );
}