import { StyleSheet, View } from 'react-native';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { IconSymbol } from './ui/icon-symbol';

interface InventoryItemProps {
  name: string;
  quantity: string;
  daysLeft: number;
}

export default function InventoryItem({ name, quantity, daysLeft }: InventoryItemProps) {
  return (
    <ThemedView style={styles.container}>
      <View style={styles.leftSection}>
        {/* placeholder icon from ui folder */}
        <IconSymbol name="bag.fill" size={24} color="#888" />
        <View style={styles.textDetails}>
          <ThemedText type="defaultSemiBold">{name}</ThemedText>
          <ThemedText style={styles.subtext}>{quantity}</ThemedText>
        </View>
      </View>
      
      <View style={styles.badge}>
        <ThemedText style={styles.badgeText}>
          {daysLeft}d
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ccc',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  textDetails: {
    flexDirection: 'column',
  },
  subtext: {
    fontSize: 14,
    opacity: 0.6,
  },
  badge: {
    backgroundColor: 'rgba(150, 150, 150, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
});