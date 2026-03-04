// mobile/app/recipes/[id].tsx
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { 
  ActivityIndicator, 
  ScrollView, 
  Pressable, 
  StyleSheet, 
  View, 
  Image, 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { API_BASE_URL } from "@/context/inventory-context";
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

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
        // fetch live data from backend
        const response = await fetch(`${API_BASE_URL}/recipes/${id}/information`);
        
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        if (data.ok && data.recipe) {
          setRecipe(data.recipe);
        } else {
          throw new Error(data.message || "Failed to load recipe data");
        }
      } catch (e) {
        console.error("Fetch error:", e);
        setError("Could not connect to the recipe server.");
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchRecipe();
  }, [id]);

  if (loading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.light.tint} />
      </ThemedView>
    );
  }

  if (error || !recipe) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText style={styles.errorText}>{error || "Recipe not found"}</ThemedText>
        <Pressable onPress={() => router.back()} style={styles.retryButton}>
          <ThemedText style={{ color: '#FFF', fontWeight: 'bold' }}>Go Back</ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  // format spoonacular instructions
  const steps = recipe.instructions
    ? recipe.instructions
        .replace(/<[^>]*>?/gm, '') // strip HTML tags
        .split(/\. |\n/)
        .filter((s: string) => s.trim().length > 0)
    : [];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      <View style={styles.backButtonContainer}>
        <Pressable 
          onPress={() => router.back()} 
          style={({ pressed }) => [
            styles.backCircle, 
            { backgroundColor: colorScheme === 'dark' ? '#2C2C2E' : '#FFFFFF' },
            pressed && { opacity: 0.7 }
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.light.tint} />
        </Pressable>
      </View>

      <ScrollView bounces={true} contentContainerStyle={styles.scrollContent}>
        {recipe.image && (
          <Image 
            source={{ uri: recipe.image }} 
            style={styles.heroImage} 
            resizeMode="cover"
          />
        )}

        <View style={styles.textContainer}>
          <ThemedText type="title" style={styles.title}>{recipe.title}</ThemedText>
          
          <View style={styles.pillRow}>
            <View style={styles.pill}>
              <ThemedText style={styles.pillLabel}>TIME</ThemedText>
              <ThemedText style={styles.pillValue}>{recipe.readyInMinutes}m</ThemedText>
            </View>
            <View style={styles.pill}>
              <ThemedText style={styles.pillLabel}>SERVINGS</ThemedText>
              <ThemedText style={styles.pillValue}>{recipe.servings}</ThemedText>
            </View>
          </View>

          <ThemedText style={styles.sectionHeader}>Ingredients</ThemedText>
          {recipe.extendedIngredients?.map((ing: any, idx: number) => (
            <View key={ing.id || idx} style={styles.ingredientRow}>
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
            <ThemedText style={styles.bodyText}>Instructions unavailable.</ThemedText>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backButtonContainer: {
    position: 'absolute',
    top: 60,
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
    height: 340, 
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: '#ccc',
  },
  scrollContent: { paddingBottom: 100 },
  textContainer: { 
    padding: 24,
    marginTop: -10, 
  },
  title: { fontSize: 28, lineHeight: 34, fontWeight: 'bold' },
  pillRow: { 
    flexDirection: 'row', 
    gap: 8, 
    marginTop: 16, 
    marginBottom: 8 
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(150,150,150,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 6,
  },
  pillLabel: { 
    fontSize: 9, 
    fontWeight: '800', 
    opacity: 0.4, 
    letterSpacing: 0.5 
  },
  pillValue: { 
    fontSize: 13, 
    fontWeight: '700' 
  },
  sectionHeader: { 
    fontSize: 20, 
    fontWeight: 'bold', 
    marginTop: 32, 
    marginBottom: 16,
    color: Colors.light.tint, 
  },
  ingredientRow: { flexDirection: 'row', marginBottom: 8 },
  bullet: { marginRight: 8, color: Colors.light.tint, fontWeight: 'bold' },
  stepRow: { flexDirection: 'row', marginBottom: 16, gap: 12 },
  stepNumber: { 
    fontSize: 14, 
    fontWeight: 'bold', 
    color: Colors.light.tint, 
    backgroundColor: 'rgba(37,99,235,0.1)', 
    width: 24, 
    height: 24, 
    borderRadius: 12, 
    textAlign: 'center', 
    lineHeight: 24 
  },
  bodyText: { fontSize: 16, lineHeight: 24, opacity: 0.8, flex: 1 },
  errorText: { marginBottom: 20, opacity: 0.7 },
  retryButton: { backgroundColor: Colors.light.tint, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 15 },
});
