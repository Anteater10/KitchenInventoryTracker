// mobile/components/inventoryitem.tsx
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, Pressable, Modal, Image, TextInput } from "react-native";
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
import { avatarUrlToRenderUrl } from "@/lib/avatar";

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

export interface ConsumeModeProps {
  amount: number;
  maxAmount: number;
  unit: string;
  compatibleUnits?: string[];
  onUnitChange?: (unit: string) => void;
  onAmountChange: (text: string) => void;
  onStep: (delta: number) => void;
  selected: boolean;
}

interface InventoryItemProps {
  item: Item;
  onPress?: () => void;
  onDeletePress?: () => void;
  dateAdded?: string | null;
  consumeMode?: ConsumeModeProps;
}

const InventoryItem = React.memo(function InventoryItem({ item, onPress, onDeletePress, dateAdded, consumeMode }: InventoryItemProps) {
  const { warningBuffer } = useSettings();
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];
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

  const formatUnitForDisplay = (unit?: string): string => {
    const normalized = (unit ?? "").trim();
    if (!normalized || normalized === "ea") return "";
    return normalized.replace(/_/g, " ");
  };

  const unitLabel = formatUnitForDisplay(item.unit);
  const rounded = Math.ceil(item.quantity * 10) / 10;
  const qtyValue = rounded > 999 ? "999+" : rounded;
  const qtyText = `Qty: ${qtyValue}${unitLabel ? ` ${unitLabel}` : ""}`;

  const [fridgeModalVisible, setFridgeModalVisible] = useState(false);
  const [addedByModalVisible, setAddedByModalVisible] = useState(false);
  const [addedByAvatarFailed, setAddedByAvatarFailed] = useState(false);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const showFridgeButton = item.expiration_date == null;
  const addedByName = (item.added_by_display_name ?? "").trim();

  const addedByAvatarRenderUrl = useMemo(
    () => avatarUrlToRenderUrl(item.added_by_avatar_url ?? ""),
    [item.added_by_avatar_url],
  );

  useEffect(() => {
    setAddedByAvatarFailed(false);
  }, [item.added_by_avatar_url]);

  const addedLabel =
    resolvedDateAdded != null
      ? resolvedDateAdded.toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : null;
  const daysInFridgeLabel =
    daysInFridge != null ? String(daysInFridge) : null;

  const modalCardStyle = [
    styles.modalCard,
    {
      backgroundColor: colorScheme === "dark" ? "#262626" : "#fff",
      borderColor: colorScheme === "dark" ? "rgba(255,255,255,0.12)" : "rgba(17,24,39,0.12)",
      borderWidth: 1,
    },
  ];
  const modalCloseColor = colorScheme === "dark" ? "#E5E7EB" : "#333";

  if (consumeMode) {
    const isDark = colorScheme === "dark";

    return (
      <ThemedView
        style={[
          styles.container,
          {
            backgroundColor: consumeMode.selected
              ? (isDark ? "rgba(34,197,94,0.12)" : "rgba(34,197,94,0.08)")
              : cardBackground,
            borderLeftColor: consumeMode.selected ? "#22C55E" : colors.border,
          },
        ]}
      >
        <Pressable
          style={styles.consumePressable}
          onPress={onPress}
          android_ripple={{ color: "rgba(0,0,0,0.05)" }}
        >
          {/* Selection indicator */}
          <View style={styles.consumeCheckbox}>
            {consumeMode.selected ? (
              <Ionicons testID="consume-check" name="checkbox" size={22} color="#22C55E" />
            ) : (
              <Ionicons testID="consume-uncheck" name="square-outline" size={22} color={isDark ? "#6B7280" : "#9CA3AF"} />
            )}
          </View>

          {/* Item info */}
          <View style={styles.consumeInfo}>
            <ThemedText type="defaultSemiBold" numberOfLines={1} style={styles.consumeName}>
              {item.name.length > 20 ? `${item.name.slice(0, 20)}...` : item.name}
            </ThemedText>
            <ThemedText style={[styles.consumeAvailable, { color: isDark ? "#9CA3AF" : "#6B7280" }]}>
              Available: {consumeMode.maxAmount} {consumeMode.unit}
            </ThemedText>
            {/* Metadata row: added-by + expiration */}
            <View style={styles.consumeMeta}>
              {addedByName ? (
                <View style={styles.consumeAddedBy}>
                  {addedByAvatarRenderUrl && !addedByAvatarFailed ? (
                    <Image
                      source={{ uri: addedByAvatarRenderUrl }}
                      style={styles.consumeAvatar}
                      onError={() => setAddedByAvatarFailed(true)}
                    />
                  ) : (
                    <Ionicons
                      name="person-circle-outline"
                      size={14}
                      color={isDark ? "#9CA3AF" : "#6B7280"}
                    />
                  )}
                  <ThemedText style={[styles.consumeMetaText, { color: isDark ? "#9CA3AF" : "#6B7280" }]}>
                    {addedByName}
                  </ThemedText>
                </View>
              ) : null}
              <View style={[
                styles.consumeExpPill,
                {
                  backgroundColor: isDark ? "rgba(15,23,42,0.7)" : "rgba(0,0,0,0.06)",
                  borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)",
                },
              ]}>
                <ThemedText style={[styles.consumeMetaText, { color: isDark ? "#D1D5DB" : "#374151", fontWeight: "700" }]}>
                  {daysLeft !== null ? `${daysLeft}d` : "No exp."}
                </ThemedText>
              </View>
            </View>
          </View>

          {/* Stepper */}
          <View testID="consume-stepper" style={styles.consumeStepper}>
            <Pressable
              testID="consume-step-minus"
              onPress={() => consumeMode.onStep(-1)}
              style={({ pressed }) => [
                styles.consumeStepButton,
                { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)" },
                pressed && { opacity: 0.6 },
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="remove" size={16} color={isDark ? "#E5E7EB" : "#374151"} />
            </Pressable>

            <TextInput
              testID="consume-amount-input"
              style={[
                styles.consumeAmountInput,
                {
                  color: isDark ? "#F9FAFB" : "#111827",
                  backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
                  borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)",
                },
              ]}
              value={String(consumeMode.amount)}
              onChangeText={consumeMode.onAmountChange}
              keyboardType="decimal-pad"
              selectTextOnFocus
            />

            <Pressable
              testID="consume-step-plus"
              onPress={() => consumeMode.onStep(1)}
              style={({ pressed }) => [
                styles.consumeStepButton,
                { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)" },
                pressed && { opacity: 0.6 },
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="add" size={16} color={isDark ? "#E5E7EB" : "#374151"} />
            </Pressable>

            {/* Unit label / picker */}
            {consumeMode.compatibleUnits && consumeMode.onUnitChange ? (
              <View testID="consume-unit-picker">
                <Pressable
                  onPress={() => setUnitPickerOpen(!unitPickerOpen)}
                  style={({ pressed }) => [
                    styles.consumeUnitButton,
                    { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)" },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <ThemedText style={styles.consumeUnitLabel}>{consumeMode.unit}</ThemedText>
                  <Ionicons name="chevron-down" size={12} color={isDark ? "#9CA3AF" : "#6B7280"} />
                </Pressable>
                <Modal
                  visible={unitPickerOpen}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setUnitPickerOpen(false)}
                >
                  <Pressable
                    style={styles.unitPickerOverlay}
                    onPress={() => setUnitPickerOpen(false)}
                  >
                    <View style={[
                      styles.unitPickerCard,
                      { backgroundColor: isDark ? "#1F2937" : "#FFFFFF", borderColor: isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.12)" },
                    ]}>
                      <ThemedText style={styles.unitPickerTitle}>Select Unit</ThemedText>
                      {consumeMode.compatibleUnits.map((u) => (
                        <Pressable
                          key={u}
                          onPress={() => {
                            consumeMode.onUnitChange!(u);
                            setUnitPickerOpen(false);
                          }}
                          style={({ pressed }) => [
                            styles.consumeUnitOption,
                            u === consumeMode.unit && { backgroundColor: isDark ? "rgba(34,197,94,0.15)" : "rgba(34,197,94,0.1)" },
                            pressed && { opacity: 0.7 },
                          ]}
                        >
                          <ThemedText style={[styles.consumeUnitOptionText, u === consumeMode.unit && { fontWeight: "700" }]}>
                            {u}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </Pressable>
                </Modal>
              </View>
            ) : (
              <ThemedText style={[styles.consumeUnitLabel, { marginLeft: 4 }]}>{consumeMode.unit}</ThemedText>
            )}
          </View>
        </Pressable>
      </ThemedView>
    );
  }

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
          <Pressable style={modalCardStyle} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <ThemedText
                type="defaultSemiBold"
                style={styles.modalTitle}
              >
                Fridge info
              </ThemedText>
              <Pressable
                onPress={() => setFridgeModalVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="close" size={24} color={modalCloseColor} />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              <ThemedText style={styles.modalRow}>
                Added: {addedLabel ?? "Unknown"}
              </ThemedText>
              <ThemedText style={styles.modalRow}>
                Days in fridge: {daysInFridgeLabel ?? "Unknown"}
              </ThemedText>
              <ThemedText style={[styles.modalSource, { color: theme.icon }]}>
                Source: {fridgeInfoSourceLabel}
              </ThemedText>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={addedByModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddedByModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setAddedByModalVisible(false)}
        >
          <Pressable style={modalCardStyle} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <ThemedText
                type="defaultSemiBold"
                style={styles.modalTitle}
              >
                Added by
              </ThemedText>
              <Pressable
                onPress={() => setAddedByModalVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="close" size={24} color={modalCloseColor} />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              <ThemedText style={styles.modalRow}>
                {item.name} was added by {addedByName || "Unknown"}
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
                {item.name.length > 16 ? `${item.name.slice(0, 16)}...` : item.name}
              </ThemedText>

              {(withinWarning || (daysLeft ?? 0) < 0) && (
                <Ionicons name="warning-outline" size={14} color={colors.text} />
              )}

              <DateLabelTooltip itemName={item.name} />

              {(addedByName || (item.added_by_avatar_url ?? "").trim()) ? (
                <Pressable
                  onPress={() => setAddedByModalVisible(true)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={({ pressed }) => [
                    styles.addedByAvatarButton,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  {addedByAvatarRenderUrl && !addedByAvatarFailed ? (
                    <Image
                      source={{ uri: addedByAvatarRenderUrl }}
                      style={styles.addedByAvatarImg}
                      onError={() => setAddedByAvatarFailed(true)}
                    />
                  ) : (
                    <Ionicons
                      name="person-circle-outline"
                      size={18}
                      color={colorScheme === "dark" ? "#E5E7EB" : "#2563EB"}
                    />
                  )}
                </Pressable>
              ) : null}
            </View>

            <View style={styles.subtitleRow}>
              <ThemedText
                style={[
                  styles.subtext,
                  colorScheme === "dark" && styles.subtextDark,
                ]}
              >
                {qtyText}
              </ThemedText>

              {showFridgeButton && (
                <>
                  <ThemedText
                    style={[
                      styles.subtext,
                      colorScheme === "dark" && styles.subtextDark,
                    ]}
                  >
                    {" • "}
                  </ThemedText>
                  <Pressable onPress={() => setFridgeModalVisible(true)}>
                    <ThemedText type="link" style={styles.fridgeButtonLabel}>
                      Days in fridge
                    </ThemedText>
                  </Pressable>
                </>
              )}
            </View>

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
  addedByAvatarButton: {
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  addedByAvatarImg: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  dateContainer: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginRight: 0,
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
  fridgeButtonLabel: {
    fontSize: 12,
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
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  consumePressable: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 8,
  },
  consumeCheckbox: {
    justifyContent: "center",
    alignItems: "center",
    width: 28,
  },
  consumeInfo: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  consumeName: {
    fontSize: 14,
  },
  consumeAvailable: {
    fontSize: 11,
  },
  consumeMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 3,
  },
  consumeAddedBy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  consumeAvatar: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  consumeMetaText: {
    fontSize: 10,
  },
  consumeExpPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
  consumeStepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  consumeStepButton: {
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  consumeAmountInput: {
    width: 52,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "600",
    paddingVertical: 0,
    paddingHorizontal: 4,
  },
  consumeUnitButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
  },
  consumeUnitLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  unitPickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  unitPickerCard: {
    minWidth: 160,
    maxWidth: 240,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  unitPickerTitle: {
    fontSize: 14,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 6,
    opacity: 0.6,
  },
  consumeUnitOption: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  consumeUnitOptionText: {
    fontSize: 13,
  },
});
