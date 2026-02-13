// mobile/app/recipes/[id].tsx
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { 
  ActivityIndicator, 
  ScrollView, 
  Pressable, 
  StyleSheet, 
  useColorScheme, 
  View, 
  Image 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { API_BASE_URL } from "@/context/inventory-context";
import { Colors } from '@/constants/theme';

export default function RecipeDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  
  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${API_BASE_URL}/recipes/${id}/information`);
        
        if (!response.ok) {
          throw new Error(`Server responded with ${response.status}`);
        }
        
        const data = await response.json();
        if (data.ok && data.recipe) {
          setRecipe(data.recipe);
        } else {
          throw new Error(data.message || "Recipe data is missing.");
        }
      } catch (e) {
        console.error("Failed to fetch recipe:", e);
        setError("Could not load recipe details. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchRecipe();
  }, [id]);

  // Loading State
  if (loading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator size="large" color="#007AFF" />
      </ThemedView>
    );
  }

  // Error/Blank State Guard - Prevents the "blank page" issue
  if (error || !recipe) {
    return (
      <ThemedView style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={48} color="#FF3B30" />
        <ThemedText style={styles.errorText}>{error || "Recipe not found"}</ThemedText>
        <Pressable 
          onPress={() => router.back()} 
          style={styles.retryButton}
        >
          <ThemedText style={{ color: '#FFF', fontWeight: 'bold' }}>Go Back</ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  // Format instructions into steps
  const steps = recipe.instructions
    ? recipe.instructions.replace(/<[^>]*>?/gm, '').split(/\. |\n/).filter((s: string) => s.trim().length > 0)
    : [];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      {/* ✅ Modern iOS Floating Back Button (Non-Liquid) */}
      <View style={styles.backButtonContainer}>
        <Pressable 
          onPress={() => router.back()} 
          style={({ pressed }) => [
            styles.backCircle, 
            { backgroundColor: colorScheme === 'dark' ? '#2C2C2E' : '#FFFFFF' },
            pressed && { opacity: 0.7 }
          ]}
        >
          <Ionicons name="chevron-back" size={24} color="#007AFF" />
        </Pressable>
      </View>

      <ScrollView bounces={true} contentContainerStyle={styles.scrollContent}>
        {recipe.image && (
          <Image source={{ uri: recipe.image }} style={styles.heroImage} />
        )}

        <View style={styles.textContainer}>
          <ThemedText type="title" style={styles.title}>{recipe.title}</ThemedText>
          
          <View style={styles.metaRow}>
            <ThemedText style={styles.metaLabel}>⏱️ {recipe.readyInMinutes}m</ThemedText>
            <ThemedText style={styles.metaLabel}>👥 {recipe.servings} servings</ThemedText>
          </View>

          <ThemedText style={styles.sectionHeader}>Ingredients</ThemedText>
          {recipe.extendedIngredients?.map((ing: any) => (
            <View key={ing.id} style={styles.ingredientRow}>
              <ThemedText style={styles.bullet}>•</ThemedText>
              <ThemedText style={styles.bodyText}>{ing.original}</ThemedText>
            </View>
          ))}

          <ThemedText style={styles.sectionHeader}>Instructions</ThemedText>
          {steps.length > 0 ? (
            steps.map((step: string, index: number) => (
              <View key={index} style={styles.stepRow}>
                <ThemedText style={styles.stepNumber}>{index + 1}</ThemedText>
                <ThemedText style={styles.bodyText}>{step.trim()}</ThemedText>
              </View>
            ))
          ) : (
            <ThemedText style={styles.bodyText}>Check the source for full instructions.</ThemedText>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  backButtonContainer: {
    position: 'absolute',
    top: 50,
    left: 20,
    zIndex: 10,
  },
  backCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  heroImage: {
    width: '100%',
    height: 300,
    backgroundColor: '#ccc',
  },
  scrollContent: { paddingBottom: 60 },
  textContainer: { padding: 24 },
  title: { fontSize: 28, lineHeight: 34 },
  metaRow: { flexDirection: 'row', gap: 16, marginTop: 12, marginBottom: 24 },
  metaLabel: { fontSize: 14, fontWeight: '600', opacity: 0.6 },
  sectionHeader: { 
    fontSize: 20, 
    fontWeight: 'bold', 
    marginTop: 32, 
    marginBottom: 16,
    color: '#007AFF' 
  },
  ingredientRow: { flexDirection: 'row', marginBottom: 8, paddingRight: 10 },
  bullet: { marginRight: 8, color: '#007AFF', fontWeight: 'bold' },
  stepRow: { flexDirection: 'row', marginBottom: 16, gap: 12 },
  stepNumber: { 
    fontSize: 14, 
    fontWeight: 'bold', 
    color: '#007AFF', 
    backgroundColor: 'rgba(0,122,255,0.1)', 
    width: 24, 
    height: 24, 
    borderRadius: 12, 
    textAlign: 'center', 
    lineHeight: 24 
  },
  bodyText: { fontSize: 16, lineHeight: 24, opacity: 0.8, flex: 1 },
  errorText: { marginTop: 12, marginBottom: 24, textAlign: 'center', opacity: 0.7 },
  retryButton: { 
    backgroundColor: '#007AFF', 
    paddingHorizontal: 24, 
    paddingVertical: 12, 
    borderRadius: 20 
  },
});
