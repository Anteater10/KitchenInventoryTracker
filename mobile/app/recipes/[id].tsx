// mobile/app/recipes/[id].tsx
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { 
  ActivityIndicator, 
  ScrollView, 
  Pressable, 
  StyleSheet, 
  View, 
  Image, 
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from "@/context/auth-context";

type DetailedIngredient = {
  name?: string;
  original?: string;
  amount?: number | null;
  unit?: string;
};

const getSingleParamValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const parseBooleanParam = (value: string | string[] | undefined): boolean | null => {
  const raw = getSingleParamValue(value);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
};

const parseStringArrayParam = (value: string | string[] | undefined): string[] => {
  const raw = getSingleParamValue(value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry) => String(entry).trim()).filter((entry) => entry.length > 0);
  } catch {
    return [];
  }
};

const parseDetailedIngredientsParam = (value: string | string[] | undefined): DetailedIngredient[] => {
  const raw = getSingleParamValue(value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: any) => ({
      name: typeof entry?.name === "string" ? entry.name.trim() : "",
      original: typeof entry?.original === "string" ? entry.original.trim() : "",
      amount:
        typeof entry?.amount === "number"
          ? entry.amount
          : Number.isFinite(Number(entry?.amount))
            ? Number(entry.amount)
            : null,
      unit: typeof entry?.unit === "string" ? entry.unit.trim() : "",
    }));
  } catch {
    return [];
  }
};

export default function RecipeDetailsScreen() {
  const { id, canMakeNow, usedIngredientsDetailed, missingIngredients, missedIngredientsDetailed } =
    useLocalSearchParams();
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const { householdId, refreshInventory, invalidateStats } = useInventory();
  const { session } = useAuth();
  
  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedServings, setSelectedServings] = useState(1);
  const [consuming, setConsuming] = useState(false);

  const missingToBuy = useMemo(() => parseStringArrayParam(missingIngredients), [missingIngredients]);

  const canMakeNowParam = useMemo(() => parseBooleanParam(canMakeNow), [canMakeNow]);

  const missingToBuyDetailed = useMemo(
    () => parseDetailedIngredientsParam(missedIngredientsDetailed),
    [missedIngredientsDetailed],
  );

  const matchedIngredientsForConsume = useMemo(() => {
    return parseDetailedIngredientsParam(usedIngredientsDetailed).filter(
      (entry) =>
        ((entry.name ?? "").length > 0 || (entry.original ?? "").length > 0) &&
        typeof entry.amount === "number" &&
        Number.isFinite(entry.amount) &&
        entry.amount > 0,
    );
  }, [usedIngredientsDetailed]);

  const canCookRecipe = canMakeNowParam ?? missingToBuy.length === 0;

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

  useEffect(() => {
    if (!recipe) return;
    const base = Number(recipe.servings);
    if (Number.isFinite(base) && base > 0) {
      setSelectedServings(Math.round(base));
    }
  }, [recipe]);

  const baseServings = (() => {
    const value = Number(recipe?.servings);
    return Number.isFinite(value) && value > 0 ? value : 1;
  })();
  const servingScale = selectedServings / baseServings;

  const formatAmount = (value: number) => {
    if (!Number.isFinite(value)) return '';
    const rounded = Number(value.toFixed(2));
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  };

  const formatScaledIngredientLabel = (ingredient: DetailedIngredient & { originalName?: string }) => {
    const amount = Number(ingredient?.amount);
    const unitRaw = typeof ingredient?.unit === 'string' ? ingredient.unit.trim() : '';
    const name =
      ingredient?.name ||
      ingredient?.originalName ||
      ingredient?.original ||
      'Ingredient';

    if (!Number.isFinite(amount) || amount <= 0) {
      return ingredient?.original || String(name);
    }

    const scaledAmount = amount * servingScale;
    const amountText = formatAmount(scaledAmount);
    if (!amountText) return ingredient?.original || String(name);

    return `${amountText}${unitRaw ? ` ${unitRaw}` : ''} ${name}`.trim();
  };


  const changeServings = (delta: number) => {
    setSelectedServings((current) => Math.max(1, current + delta));
  };

  const consumeRecipe = async () => {
    if (!id) return;
    if (!canCookRecipe) {
      Alert.alert(
        'Recipe not fully matched',
        'You can only cook recipes with a 100% inventory match.',
      );
      return;
    }
    if (!householdId) {
      Alert.alert('Household required', 'Select a household before updating inventory.');
      return;
    }
    if (!session?.access_token) {
      Alert.alert('Sign in required', 'Please sign in again to update inventory.');
      return;
    }
    try {
      setConsuming(true);
      const response = await fetch(`${API_BASE_URL}/recipes/${id}/consume`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          household_id: householdId,
          servings: selectedServings,
          matched_ingredients: matchedIngredientsForConsume,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.ok === false) {
        throw new Error(data?.message || 'Failed to update inventory');
      }

      await refreshInventory();
      invalidateStats();
      const consumedCount = Array.isArray(data.inventory_updates) ? data.inventory_updates.length : 0;
      Alert.alert(
        'Inventory updated',
        consumedCount > 0
          ? `Marked ${consumedCount} inventory items as consumed.`
          : 'No matching inventory items were consumed.',
      );
    } catch (e: any) {
      Alert.alert('Could not update inventory', e?.message || 'Try again in a moment.');
    } finally {
      setConsuming(false);
    }
  };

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

          <View style={styles.servingsSection}>
            <ThemedText style={styles.servingsLabel}>Cook servings</ThemedText>
            <View style={styles.servingsControls}>
              <Pressable
                onPress={() => changeServings(-1)}
                style={({ pressed }) => [styles.servingsButton, pressed && { opacity: 0.7 }]}
                disabled={selectedServings <= 1 || consuming}
              >
                <Ionicons name="remove" size={18} color={Colors.light.tint} />
              </Pressable>
              <ThemedText style={styles.servingsValue}>{selectedServings}</ThemedText>
              <Pressable
                onPress={() => changeServings(1)}
                style={({ pressed }) => [styles.servingsButton, pressed && { opacity: 0.7 }]}
                disabled={consuming}
              >
                <Ionicons name="add" size={18} color={Colors.light.tint} />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={consumeRecipe}
            disabled={consuming || !canCookRecipe}
            style={({ pressed }) => [
              styles.consumeButton,
              (consuming || !canCookRecipe) && styles.consumeButtonDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons name="restaurant-outline" size={16} color="#fff" />
            <ThemedText style={styles.consumeButtonText}>
              {consuming
                ? 'Updating Inventory...'
                : canCookRecipe
                  ? 'Cook & Update Inventory'
                  : '100% Match Required to Cook'}
            </ThemedText>
          </Pressable>

          {!canCookRecipe && (
            <View style={styles.buySection}>
              <ThemedText style={styles.buySectionTitle}>Need to buy first</ThemedText>
              {missingToBuyDetailed.length > 0 ? (
                missingToBuyDetailed.map((ingredient, idx) => (
                  <View
                    key={`${ingredient.name || ingredient.original || "missing"}-${idx}`}
                    style={styles.buyIngredientRow}
                  >
                    <ThemedText style={styles.bullet}>•</ThemedText>
                    <ThemedText style={styles.bodyText}>
                      {formatScaledIngredientLabel(ingredient)}
                    </ThemedText>
                  </View>
                ))
              ) : missingToBuy.length > 0 ? (
                missingToBuy.map((ingredient, idx) => (
                  <View key={`${ingredient}-${idx}`} style={styles.buyIngredientRow}>
                    <ThemedText style={styles.bullet}>•</ThemedText>
                    <ThemedText style={styles.bodyText}>{ingredient}</ThemedText>
                  </View>
                ))
              ) : (
                <ThemedText style={styles.bodyText}>
                  Missing ingredients are not available for this recipe.
                </ThemedText>
              )}
            </View>
          )}

          <ThemedText style={styles.sectionHeader}>Ingredients</ThemedText>
          {recipe.extendedIngredients?.map((ing: any, idx: number) => (
            <View key={`${String(ing?.id ?? 'ingredient')}-${idx}`} style={styles.ingredientRow}>
              <ThemedText style={styles.bullet}>•</ThemedText>
              <ThemedText style={styles.bodyText}>{formatScaledIngredientLabel(ing)}</ThemedText>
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
  servingsSection: {
    marginTop: 20,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(150,150,150,0.22)',
    backgroundColor: 'rgba(150,150,150,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  servingsLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  servingsControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  servingsButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(150,150,150,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  servingsValue: {
    minWidth: 30,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
  consumeButton: {
    marginTop: 14,
    borderRadius: 14,
    backgroundColor: Colors.light.tint,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  consumeButtonDisabled: {
    backgroundColor: 'rgba(37,99,235,0.45)',
    opacity: 0.85,
  },
  consumeButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  buySection: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(249,115,22,0.35)',
    backgroundColor: 'rgba(249,115,22,0.08)',
    padding: 12,
  },
  buySectionTitle: {
    color: '#F97316',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  buyIngredientRow: {
    flexDirection: 'row',
    marginBottom: 6,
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
