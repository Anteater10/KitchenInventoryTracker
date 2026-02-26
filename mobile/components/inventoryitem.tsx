// mobile/components/inventoryitem.tsx
import { StyleSheet, View, Pressable, Platform } from 'react-native';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { IconSymbol } from './ui/icon-symbol';
import { Item } from '../types/item';
import { calculateDaysToExpiration, getExpirationStatusFromDate } from "../utils/expiration";
import { Ionicons } from "@expo/vector-icons";
import { STATUS_COLORS } from "../utils/style-helpers";
import { getCategoryIcon } from "../utils/categoryMapping";

interface InventoryItemProps {
  item: Item;
  onPress?: () => void;
  onDeletePress?: () => void;
}

export default function InventoryItem({ item, onPress, onDeletePress }: InventoryItemProps) {
  const isApple = Platform.OS === 'ios';
  const daysLeft = calculateDaysToExpiration(item.expiration_date);
  const status = getExpirationStatusFromDate(item.expiration_date) ?? "UNKNOWN";
  const colors = STATUS_COLORS[status];
  const iconName = getCategoryIcon(item.category);

  const subtitle =
    daysLeft === null
      ? `Qty: ${item.quantity} • Expiration: unknown`
      : `Qty: ${item.quantity} • ${daysLeft}d left`;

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
      <Pressable 
        style={styles.mainPressable} 
        onPress={onPress}
        android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
      >
        <View style={styles.leftSection}>
            <Ionicons name={iconName as any} size={24} color={colors.text} />
          
          <View style={styles.textDetails}>
            <ThemedText type="defaultSemiBold" numberOfLines={1}>{item.name}</ThemedText>
            <ThemedText style={styles.subtext}>{subtitle}</ThemedText>
          </View>
        </View>

        <View style={[styles.dateContainer, { backgroundColor: 'rgba(255,255,255,0.4)', borderColor: colors.border, borderWidth: 1 }]}>
          <ThemedText style={[styles.dateText, { color: colors.text }]}>
            {daysLeft !== null ? `${daysLeft}d` : "—"}
          </ThemedText>
        </View>
      </Pressable>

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
    </ThemedView>
  );
}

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
    marginBottom: 10,
    overflow: 'hidden',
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
  subtext: {
    fontSize: 14,
    opacity: 0.7,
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
  trashButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: "rgba(0,0,0,0.02)",
  },
});
