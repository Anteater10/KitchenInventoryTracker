// mobile/app/recipes/[id].tsx
import { useLocalSearchParams, Stack, useRouter } from "expo-router";
import { ScrollView, StyleSheet, View, Image, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";

const MOCK_RECIPE = {
  title: "Placeholder Spaghetti Carbonara",
  readyInMinutes: 20,
  servings: 4,
  image: "https://images.unsplash.com/photo-1612874742237-6526221588e3?q=80&w=1000&auto=format&fit=crop",
  extendedIngredients: [
    { original: "200g Spaghetti" },
    { original: "100g Pancetta" },
    { original: "2 Large Eggs" },
    { original: "50g Pecorino Romano" },
  ],
  instructions: "1. Boil water and cook pasta. 2. Fry pancetta until crispy. 3. Mix eggs and cheese in a bowl. 4. Combine everything with a splash of pasta water."
};

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  // for now, we just use the mock data directly
  const details = MOCK_RECIPE;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ 
        headerShown: false, // hide native header if you're making a custom back button
      }} />
      
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Pressable 
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
            <ThemedText style={styles.backText}>Back to Recipes</ThemedText>
          </Pressable>

          <Image source={{ uri: details.image }} style={styles.heroImage} />

          <View style={styles.textContainer}>
            <ThemedText type="title">{details.title}</ThemedText>
            
            <View style={styles.metaRow}>
              <ThemedText style={styles.metaText}>⏱️ {details.readyInMinutes} mins</ThemedText>
              <ThemedText style={styles.metaText}>👥 {details.servings} servings</ThemedText>
              <ThemedText style={styles.metaText}>ID: {id}</ThemedText>
            </View>

            <View style={styles.section}>
              <ThemedText style={styles.header}>Ingredients</ThemedText>
              {details.extendedIngredients.map((ing, index) => (
                <ThemedText key={index} style={styles.body}>• {ing.original}</ThemedText>
              ))}
            </View>

            <View style={styles.section}>
              <ThemedText style={styles.header}>Instructions</ThemedText>
              <ThemedText style={styles.body}>{details.instructions}</ThemedText>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 8,
  },
  backText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  heroImage: { width: '100%', height: 250, backgroundColor: '#ccc' },
  content: { paddingBottom: 40 },
  textContainer: { padding: 20 },
  metaRow: { flexDirection: 'row', gap: 15, marginTop: 5, marginBottom: 20, opacity: 0.6 },
  metaText: { fontSize: 14, fontWeight: '600' },
  section: { marginTop: 25 },
  header: { fontSize: 20, fontWeight: 'bold', marginBottom: 10, color: '#007AFF' },
  body: { fontSize: 16, lineHeight: 24, marginBottom: 4, opacity: 0.8 },
});
