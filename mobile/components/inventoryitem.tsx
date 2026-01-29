import { StyleSheet, View } from 'react-native';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { IconSymbol } from './ui/icon-symbol';
import { Item } from '../types/item';
import { Pressable } from 'react-native';
import { calculateDaysToExpiration } from '../utils/expiration';

interface InventoryItemProps {
  item: Item;
  onPress?: () => void;
  onDeletePress?: () => void;
}

export default function InventoryItem({ item, onPress, onDeletePress }: InventoryItemProps) {
  return (
    <ThemedView style={styles.container}>
      <Pressable>
        <View style={styles.leftSection}>
          {/* placeholder icon from ui folder */}
          <IconSymbol name="bag.fill" size={24} color="#888" />
          <View style={styles.textDetails}>
            <ThemedText type="defaultSemiBold">{item.name}</ThemedText>
            <ThemedText style={styles.subtext}>
              Qty: {item.quantity} • {calculateDaysToExpiration(item.expiration_date)}d left
            </ThemedText>
          </View>
        </View>
      </Pressable>
      
      <View style={styles.rightSection}>
        <View style={styles.dateContainer}>
          <ThemedText style={styles.dateText}>
            Exp: {new Date(item.expiration_date).toLocaleDateString()}
          </ThemedText>
        </View>

        <View style={styles.trashButton}>
        <Pressable onPress={onDeletePress}>
        <IconSymbol
          name="trash"
          size={18}
          color="#444"
        />
      </Pressable>
        </View>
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
  dateContainer: {
    backgroundColor: 'rgba(150, 150, 150, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trashButton: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  
});
