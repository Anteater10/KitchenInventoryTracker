import React, { useState } from 'react';
import { View, FlatList, StyleSheet, Pressable, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import UniversalHeader from '@/components/UniversalHeader';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ScannedItem, ItemPayload } from '@/types/item';

export default function ScanReviewScreen() {
  const router = useRouter();
  const { items: itemsParam, source } = useLocalSearchParams();
  
  const [items, setItems] = useState<ScannedItem[]>(
    itemsParam ? JSON.parse(itemsParam as string) : []
  );
  const [loading, setLoading] = useState(false);

  const handleConfirmAll = async () => {
    setLoading(true);
    
    // Map ScannedItem -> ItemPayload (or your backend's expected batch format)
    const payload = items.map(item => ({
      display_name: item.brand ? `${item.brand} ${item.name}` : item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      expiration_date: item.expiration_date,
      purchase_date: new Date().toISOString(), // Default to today
    }));

    try {
      const response = await fetch(`${process.env.EXPO_PUBLIC_API_BASE}/inventory/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payload }),
      });

      if (response.ok) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/(tabs)/inventory');
      }
    } catch (e) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "Failed to save items to your kitchen.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <UniversalHeader title={source === 'barcode' ? "Verify Items" : "Review Scan"} showBackButton />
      
      <FlatList
        data={items}
        keyExtractor={(item) => item.temp_id}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <ThemedText style={styles.itemName}>
                {item.brand && `${item.brand} `}{item.name}
              </ThemedText>
              <ThemedText style={styles.itemSub}>
                {item.category} • {item.quantity} {item.unit}
              </ThemedText>
            </View>
            <Pressable onPress={() => setItems(curr => curr.filter(i => i.temp_id !== item.temp_id))}>
              <Ionicons name="trash-outline" size={20} color="#FF3B30" />
            </Pressable>
          </View>
        )}
        contentContainerStyle={{ padding: 20 }}
      />

      <View style={styles.footer}>
        <Pressable style={styles.btn} onPress={handleConfirmAll} disabled={loading}>
          {loading ? <ActivityIndicator color="white" /> : <ThemedText style={styles.btnText}>Add to Inventory</ThemedText>}
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 0.5, borderBottomColor: '#ccc' },
  itemName: { fontSize: 16, fontWeight: '600' },
  itemSub: { fontSize: 13, opacity: 0.6 },
  footer: { padding: 20, paddingBottom: 40 },
  btn: { backgroundColor: '#007AFF', padding: 16, borderRadius: 12, alignItems: 'center' },
  btnText: { color: 'white', fontWeight: 'bold' }
});
