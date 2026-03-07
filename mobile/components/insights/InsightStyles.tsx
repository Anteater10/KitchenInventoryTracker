// mobile/components/insightStyles.ts
import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
    headerWrapper: {
      marginBottom: 16,
    },
    insightsSection: {
      marginBottom: 4,
    },
    insightsSectionBlock: {
      backgroundColor: "rgba(37,99,235,0.08)",
      borderRadius: 16,
      paddingTop: 16,
      paddingHorizontal: 16,
      paddingBottom: 10,
      borderWidth: 1,
      borderColor: "rgba(150,150,150,0.12)",
    },
    insightsSectionBlockCollapsed: {
      paddingVertical: 14,
      paddingTop: 14,
      paddingBottom: 14,
    },
    insightsHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },
    insightsHeaderRowCollapsed: {
      marginBottom: 0,
    },
    insightsTitleRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    insightsTitleIcon: {
      marginRight: 8,
    },
    insightsTitle: {
      fontSize: 18,
      fontWeight: "700",
    },
    insightCard: {
      backgroundColor: "rgba(150,150,150,0.06)",
      borderRadius: 12,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: "rgba(150,150,150,0.12)",
    },
    insightCardTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 8,
    },
    insightCardTitle: {
      fontSize: 15,
      fontWeight: "600",
    },
    insightLoader: {
      marginTop: 4,
    },
    insightPlaceholder: {
      fontSize: 14,
      opacity: 0.8,
    },
    dateChip: {
      marginLeft: 25,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: "rgba(0,122,255,0.1)",
    },
    dateChipText: {
      fontSize: 10,
      fontWeight: "600",
      color: "#007AFF",
      opacity: 0.8,
    },
    progressBarOuter: {
      flexDirection: "row",
      height: 10,
      borderRadius: 5,
      overflow: "hidden",
      marginBottom: 8,
    },
    progressBarSaved: {
      minWidth: 4,
    },
    progressBarWaste: {
      minWidth: 4,
    },
    progressLegend: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    progressLegendText: {
      fontSize: 12,
      opacity: 0.8,
    },
    topSavedRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 4,
      gap: 6,
    },
    topSavedRank: {
      fontSize: 14,
      fontWeight: "600",
      opacity: 0.8,
      minWidth: 18,
    },
    topSavedText: {
      fontSize: 14,
      flex: 1,
      opacity: 0.9,
    },
    moneySavedText: {
      fontSize: 16,
      fontWeight: "600",
      opacity: 0.9,
    },
  });