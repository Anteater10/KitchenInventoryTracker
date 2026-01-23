import { FlatList, StyleSheet } from 'react-native';
import { ThemedText } from '../components/themed-text';
import { ThemedView } from '../components/themed-view';
import InventoryItem from '../components/inventoryitem';

// mock data
const MOCK_DATA = [
  { id: '1', name: 'Whole Milk', quantity: '1 Gal', daysLeft: 2 },
  { id: '2', name: 'Spinach', quantity: '1 Bag', daysLeft: 1 },
  { id: '3', name: 'Chicken Breast', quantity: '2 lbs', daysLeft: 5 },
  { id: '4', name: 'Eggs', quantity: '12 count', daysLeft: 8 },
];

export default function InventoryScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">Kitchen Inventory</ThemedText>
        <ThemedText style={styles.subtitle}>Tracked items (only input for now)</ThemedText>
      </ThemedView>

      <FlatList
        data={MOCK_DATA}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <InventoryItem 
            name={item.name} 
            quantity={item.quantity} 
            daysLeft={item.daysLeft} 
          />
        )}
        contentContainerStyle={styles.list}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  subtitle: {
    opacity: 0.6,
    marginTop: 4,
  },
  list: {
    paddingBottom: 40,
  },
});