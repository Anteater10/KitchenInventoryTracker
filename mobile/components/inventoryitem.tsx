// mobile/components/inventoryitem.tsx
import { StyleSheet, View, Pressable, Platform } from 'react-native';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { IconSymbol } from './ui/icon-symbol';
import { Item } from '../types/item';
import { calculateDaysToExpiration, getExpirationStatusFromDate } from "../utils/expiration";
import { Ionicons } from "@expo/vector-icons";

interface InventoryItemProps {
  item: Item;
  onPress?: () => void;
  onDeletePress?: () => void;
}

const STATUS_COLORS = {
  GOOD_TO_GO: {
    bg: "rgba(34,197,94,0.10)",       // green tint
    border: "rgba(34,197,94,0.65)",
    pill: "rgba(34,197,94,0.18)",
  },
  SOON: {
    bg: "rgba(234,179,8,0.10)",       // yellow tint
    border: "rgba(234,179,8,0.70)",
    pill: "rgba(234,179,8,0.20)",
  },
  IMMEDIATE: {
    bg: "rgba(249,115,22,0.10)",      // orange tint
    border: "rgba(249,115,22,0.70)",
    pill: "rgba(249,115,22,0.20)",
  },
  EXPIRED: {
    bg: "rgba(239,68,68,0.10)",       // red tint
    border: "rgba(239,68,68,0.70)",
    pill: "rgba(239,68,68,0.20)",
  },
  UNKNOWN: {
    bg: "rgba(150,150,150,0.06)",
    border: "rgba(150,150,150,0.30)",
    pill: "rgba(150,150,150,0.12)",
  },
} as const;

export default function InventoryItem({ item, onPress, onDeletePress }: InventoryItemProps) {
  const isApple = Platform.OS === 'ios';
  const daysLeft = calculateDaysToExpiration(item.expiration_date);
  const status = getExpirationStatusFromDate(item.expiration_date) ?? "UNKNOWN";
  const colors = STATUS_COLORS[status];

  const subtitle =
    daysLeft === null
      ? `Qty: ${item.quantity} • Expiration: unknown`
      : `Qty: ${item.quantity} • ${daysLeft}d left`;

  const expText =
    item.expiration_date
      ? `Exp: ${new Date(item.expiration_date).toLocaleDateString()}`
      : "Exp: Unknown";

  return (
    <ThemedView
      style={[
        styles.container,
        {
          backgroundColor: colors.bg,
          borderLeftColor: colors.border,
        },
      ]}
    >
      <Pressable style={styles.leftSection} onPress={onPress}>
          {isApple ? (
            <IconSymbol name="bag.fill" size={24} color="#888" />
          ) : (
            <Ionicons name="bag-handle" size={24} color="#888" />
          )}
          
          <View style={styles.textDetails}>
            <ThemedText type="defaultSemiBold" numberOfLines={1}>{item.name}</ThemedText>
            <ThemedText style={styles.subtext}>{subtitle}</ThemedText>
          </View>
      </Pressable>

      <View style={styles.rightSection}>
        <View style={[styles.dateContainer, { backgroundColor: colors.pill }]}>
          <ThemedText style={styles.dateText}>{expText}</ThemedText>
        </View>

        {onDeletePress && (
          <Pressable 
            onPress={onDeletePress} 
            style={({ pressed }) => [
              styles.trashButton, 
              pressed && { opacity: 0.6 }
            ]}
          >
            {isApple ? (
              <IconSymbol name="trash" size={18} color="#FF3B30" />
            ) : (
              <Ionicons name="trash-outline" size={18} color="#FF3B30" />
            )}
          </Pressable>
        )}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.08)",
    borderLeftWidth: 5,
    borderRadius: 12,
    marginBottom: 10,
  },
  leftSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexShrink: 1,
  },
  textDetails: {
    flexDirection: "column",
    flexShrink: 1,
  },
  subtext: {
    fontSize: 14,
    opacity: 0.7,
  },
  dateContainer: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "600",
  },
  rightSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginLeft: 10,
  },
  trashButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.03)",
  },
});
