// mobile/components/inventoryitem.tsx
import React, { useState } from "react";
import { StyleSheet, View, Pressable, Modal } from "react-native";
import { ThemedText } from "./themed-text";
import { ThemedView } from "./themed-view";
import { Item } from "../types/item";
import {
  calculateDaysToExpiration,
  getExpirationStatusFromDate,
  isWithinWarningBuffer,
} from "../utils/expiration";
import { Ionicons } from "@expo/vector-icons";
import { STATUS_COLORS } from "../utils/style-helpers";
import { useSettings } from "@/context/settings-context";
import { parseLocalDate } from "@/utils/dateUtils";
import DateLabelTooltip from "./DateLabelTooltip";
import { getCategoryIcon } from "../utils/categoryMapping";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

const parseHexColor = (hex: string): { r: number; g: number; b: number } | null => {
  const normalized = hex.trim().replace("#", "");
  if (normalized.length === 3) {
    const r = Number.parseInt(normalized[0] + normalized[0], 16);
    const g = Number.parseInt(normalized[1] + normalized[1], 16);
    const b = Number.parseInt(normalized[2] + normalized[2], 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return null;
    return { r, g, b };
  }
  if (normalized.length === 6) {
    const r = Number.parseInt(normalized.slice(0, 2), 16);
    const g = Number.parseInt(normalized.slice(2, 4), 16);
    const b = Number.parseInt(normalized.slice(4, 6), 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return null;
    return { r, g, b };
  }
  return null;
};

const parseRgbaColor = (
  color: string,
): { r: number; g: number; b: number; a: number } | null => {
  const match = color
    .trim()
    .match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([01]?(?:\.\d+)?)\s*\)$/i);
  if (!match) return null;

  const r = Number.parseInt(match[1], 10);
  const g = Number.parseInt(match[2], 10);
  const b = Number.parseInt(match[3], 10);
  const a = Number.parseFloat(match[4]);
  if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;

  return {
    r: Math.max(0, Math.min(255, r)),
    g: Math.max(0, Math.min(255, g)),
    b: Math.max(0, Math.min(255, b)),
    a: Math.max(0, Math.min(1, a)),
  };
};

const toOpaqueCardColor = (overlay: string, baseHex: string): string => {
  const fg = parseRgbaColor(overlay);
  const bg = parseHexColor(baseHex);
  if (!fg || !bg) return overlay;

  const r = Math.round(fg.r * fg.a + bg.r * (1 - fg.a));
  const g = Math.round(fg.g * fg.a + bg.g * (1 - fg.a));
  const b = Math.round(fg.b * fg.a + bg.b * (1 - fg.a));
  return `rgb(${r},${g},${b})`;
};

const tightenBgForDark = (rgba: string): string => {
  if (!rgba.startsWith("rgba(")) return rgba;
  const inner = rgba.slice(5, -1);
  const parts = inner.split(",");
  if (parts.length !== 4) return rgba;
  const [r, g, b] = parts;
  // Slightly stronger alpha in dark mode for better contrast
  return `rgba(${r.trim()},${g.trim()},${b.trim()},0.18)`;
};

interface InventoryItemProps {
  item: Item;
  onPress?: () => void;
  onDeletePress?: () => void;
  dateAdded?: string | null;
}

const InventoryItem = React.memo(function InventoryItem({ item, onPress, onDeletePress, dateAdded }: InventoryItemProps) {
  const { warningBuffer } = useSettings();
  const colorScheme = useColorScheme() ?? "light";
  const daysLeft = calculateDaysToExpiration(item.expiration_date);
  const withinWarning = isWithinWarningBuffer(daysLeft, warningBuffer ?? 3);
  const status = getExpirationStatusFromDate(item.expiration_date) ?? "UNKNOWN";
  const colors = STATUS_COLORS[status];
  const tintedCardBackground =
    colorScheme === "dark" ? tightenBgForDark(colors.bg) : colors.bg;
  const cardBackground = toOpaqueCardColor(
    tintedCardBackground,
    Colors[colorScheme].background,
  );
  const iconName = getCategoryIcon(item.category);
  const categoryLabel =
    typeof item.category === "string" && item.category.trim().length > 0
      ? item.category
      : "Other";
  const today = new Date();
  const resolvedDateAdded = (() => {
    if (item.expiration_date) return null;
    const source = dateAdded ?? item.purchase_date ?? null;
    if (!source) return null;
    if (typeof source === "string" && /^\d{4}-\d{2}-\d{2}$/.test(source)) {
      const d = parseLocalDate(source);
      return d;
    }
    const parsed = new Date(source);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  })();

  const daysInFridge =
    resolvedDateAdded != null
      ? Math.max(
          0,
          Math.floor(
            (new Date(
              today.getFullYear(),
              today.getMonth(),
              today.getDate()
            ).getTime() -
              new Date(
                resolvedDateAdded.getFullYear(),
                resolvedDateAdded.getMonth(),
                resolvedDateAdded.getDate()
              ).getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        )
      : null;

  // UI-only: which fallback was used for fridge info (for modal "Source" line)
  const fridgeInfoSourceLabel =
    resolvedDateAdded == null
      ? "none"
      : dateAdded
        ? "device date added"
        : "purchase date";

  const unitLabel = item.unit && item.unit !== "ea" ? item.unit : "";
  const qtyText = `Qty: ${item.quantity}${unitLabel}`;

  const subtitle = (() => {
    if (item.expiration_date == null) {
      return `${qtyText} • No expiration date`;
    }
    if (daysLeft === null) {
      return `${qtyText} • Expiration: unknown`;
    }
    if (withinWarning) {
      const label = daysLeft === 1 ? "day" : "days";
      return `${qtyText} • Expiring in ${daysLeft} ${label}`;
    }
    return `${qtyText} • ${daysLeft}d left`;
  })();

  const [fridgeModalVisible, setFridgeModalVisible] = useState(false);
  const showFridgeButton = item.expiration_date == null;

  const addedLabel =
    resolvedDateAdded != null
      ? resolvedDateAdded.toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : null;
  const daysInFridgeLabel =
    daysInFridge != null ? String(daysInFridge) : null;

  return (
    <ThemedView
      style={[
        styles.container,
        {
          backgroundColor: cardBackground,
          borderLeftColor: colors.border,
        },
      ]}
    >
      <Modal
        visible={fridgeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFridgeModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setFridgeModalVisible(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <ThemedText
                type="defaultSemiBold"
                style={styles.modalTitle}
                lightColor="#1a1a1a"
                darkColor="#1a1a1a"
              >
                Fridge info
              </ThemedText>
              <Pressable
                onPress={() => setFridgeModalVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="close" size={24} color="#333" />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              <ThemedText style={styles.modalRow} lightColor="#333" darkColor="#333">
                Added: {addedLabel ?? "Unknown"}
              </ThemedText>
              <ThemedText style={styles.modalRow} lightColor="#333" darkColor="#333">
                Days in fridge: {daysInFridgeLabel ?? "Unknown"}
              </ThemedText>
              <ThemedText style={styles.modalSource} lightColor="#666" darkColor="#666">
                Source: {fridgeInfoSourceLabel}
              </ThemedText>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Pressable
        style={styles.mainPressable}
        onPress={onPress}
        android_ripple={{ color: "rgba(0,0,0,0.05)" }}
      >
        <View style={styles.leftSection}>
          <Ionicons name={iconName as any} size={24} color={colors.text} />

          <View style={styles.textDetails}>
            <View style={styles.nameRow}>
              <ThemedText type="defaultSemiBold" numberOfLines={1}>
                {item.name}
              </ThemedText>

              {(withinWarning || (daysLeft ?? 0) < 0) && (
                <Ionicons name="warning-outline" size={14} color={colors.text} />
              )}

              <DateLabelTooltip itemName={item.name} />
            </View>

            <ThemedText
              style={[
                styles.subtext,
                colorScheme === "dark" && styles.subtextDark,
              ]}
            >
              {subtitle}
            </ThemedText>

            <View
              style={[
                styles.categoryChip,
                colorScheme === "dark" ? styles.categoryChipDark : styles.categoryChipLight,
              ]}
            >
              <ThemedText
                style={[
                  styles.categoryChipText,
                  colorScheme === "dark" ? styles.categoryChipTextDark : styles.categoryChipTextLight,
                ]}
              >
                {categoryLabel}
              </ThemedText>
            </View>

            {item.added_by_display_name ? (
              <ThemedText
                style={[
                  styles.addedByText,
                  colorScheme === "dark" && styles.addedByTextDark,
                ]}
              >
                Added by {item.added_by_display_name}
              </ThemedText>
            ) : null}

            {showFridgeButton && (
              <Pressable
                onPress={() => setFridgeModalVisible(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={({ pressed }) => [
                  styles.fridgeButtonWrap,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <ThemedText type="link" style={styles.fridgeButtonLabel}>
                  Check fridge days
                </ThemedText>
              </Pressable>
            )}
          </View>
        </View>
        <View
          style={[
            styles.dateContainer,
            {
              backgroundColor:
                colorScheme === "dark"
                  ? "rgba(15,23,42,0.95)" // dark slate pill for strong contrast
                  : "rgba(255,255,255,0.95)",
              borderColor: colors.border,
              borderWidth: 1,
            },
          ]}
        >
          <ThemedText
            style={[
              styles.dateText,
              colorScheme === "dark"
                ? styles.dateTextDark
                : styles.dateTextLight,
            ]}
          >
            {daysLeft !== null ? `${daysLeft}d` : "N/A"}
          </ThemedText>
        </View>
      </Pressable>

      {onDeletePress && (
        <Pressable
          onPress={onDeletePress}
          style={({ pressed }) => [
            styles.removeButton,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close-circle-outline" size={20} color="#888" />
          <ThemedText style={styles.removeLabel}>Remove</ThemedText>
        </Pressable>
      )}
    </ThemedView>
  );
});

export default InventoryItem;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "space-between",
    paddingHorizontal: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.08)",
    borderLeftWidth: 5,
    borderRadius: 12,
    overflow: "hidden",
  },
  mainPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 8,
  },
  leftSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  textDetails: {
    flexDirection: "column",
    flexShrink: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  subtext: {
    fontSize: 14,
    opacity: 0.7,
  },
  subtextDark: {
    opacity: 0.35,
  },
  categoryChip: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryChipLight: {
    backgroundColor: "rgba(255,255,255,0.7)",
    borderColor: "rgba(17,24,39,0.12)",
  },
  categoryChipDark: {
    backgroundColor: "rgba(15,23,42,0.55)",
    borderColor: "rgba(255,255,255,0.18)",
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  categoryChipTextLight: {
    color: "#1F2937",
  },
  categoryChipTextDark: {
    color: "#E5E7EB",
  },
  addedByText: {
    fontSize: 12,
    opacity: 0.5,
  },
  addedByTextDark: {
    opacity: 0.3,
  },
  dateContainer: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginRight: 8,
  },
  dateText: {
    fontSize: 11,
    fontWeight: "800",
  },
  dateTextLight: {
    color: "#111827",
  },
  dateTextDark: {
    color: "#F9FAFB",
  },
  removeButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: "rgba(0,0,0,0.02)",
    gap: 2,
  },
  removeLabel: {
    fontSize: 10,
    color: "#888",
  },
  fridgeButtonWrap: {
    marginTop: 0,
  },
  fridgeButtonLabel: {
    fontSize: 13,
    lineHeight: 18,
    textDecorationLine: "underline",
    color: Colors.light.tint,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 18,
    maxWidth: 340,
    width: "100%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
  },
  modalBody: {
    gap: 8,
  },
  modalRow: {
    fontSize: 15,
    opacity: 0.9,
  },
  modalSource: {
    fontSize: 13,
    opacity: 0.6,
    marginTop: 8,
  },
});
