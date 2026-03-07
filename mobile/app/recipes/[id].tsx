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
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from "@/context/auth-context";
import { normalizeIngredientName } from "@/utils/ingredientMatching";

type DetailedIngredient = {
  name?: string;
  original?: string;
  amount?: number | null;
  unit?: string;
};

type DraftIngredient = DetailedIngredient & {
  manualAmountInput?: string;
};

const getSingleParamValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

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
  const { id, usedIngredientsDetailed, missingIngredients, missedIngredientsDetailed } =
    useLocalSearchParams();
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const { householdId, refreshInventory, invalidateStats, items } = useInventory();
  const { session } = useAuth();
  
  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedServings, setSelectedServings] = useState(1);
  const [consuming, setConsuming] = useState(false);
  const [consumeEditorVisible, setConsumeEditorVisible] = useState(false);
  const [draftIngredients, setDraftIngredients] = useState<DraftIngredient[]>([]);

  const missingToBuy = useMemo(() => parseStringArrayParam(missingIngredients), [missingIngredients]);

  const missingToBuyDetailed = useMemo(
    () => parseDetailedIngredientsParam(missedIngredientsDetailed),
    [missedIngredientsDetailed],
  );
  const hasMissingItems = missingToBuyDetailed.length > 0 || missingToBuy.length > 0;

  const matchedIngredientsForConsume = useMemo(() => {
    return parseDetailedIngredientsParam(usedIngredientsDetailed).filter(
      (entry) =>
        ((entry.name ?? "").length > 0 || (entry.original ?? "").length > 0) &&
        typeof entry.amount === "number" &&
        Number.isFinite(entry.amount) &&
        entry.amount > 0,
    );
  }, [usedIngredientsDetailed]);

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

  const openConsumeEditor = () => {
    const scaled = matchedIngredientsForConsume
      .map((entry) => ({
        ...entry,
        amount:
          typeof entry.amount === 'number' && Number.isFinite(entry.amount)
            ? Number((entry.amount * servingScale).toFixed(3))
            : entry.amount,
        manualAmountInput: '',
      }))
      .filter((entry) => inventoryAmountForIngredient(entry).status !== 'not_found');
    setDraftIngredients(scaled);
    setConsumeEditorVisible(true);
  };

  const removeDraftIngredient = (index: number) => {
    setDraftIngredients((current) =>
      current.filter((_, idx) => idx !== index),
    );
  };

  const confirmRemoveDraftIngredient = (index: number) => {
    Alert.alert(
      'Remove ingredient?',
      'Remove this ingredient from what you consumed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeDraftIngredient(index),
        },
      ],
    );
  };

  const updateDraftIngredientAmount = (index: number, nextAmount: string) => {
    const sanitized = nextAmount.replace(',', '.');
    setDraftIngredients((current) =>
      current.map((entry, idx) => {
        if (idx !== index) return entry;
        const normalizedText = sanitized.trim();
        if (!normalizedText) return { ...entry, amount: null, manualAmountInput: '' };
        // Let users type in-progress decimals like "0." without clobbering input.
        if (!/^\d*\.?\d*$/.test(normalizedText)) return { ...entry, manualAmountInput: nextAmount };
        const parsed = Number(sanitized);
        if (!Number.isFinite(parsed) || parsed < 0) return { ...entry, manualAmountInput: nextAmount };
        return { ...entry, amount: Number(parsed.toFixed(3)), manualAmountInput: nextAmount };
      }),
    );
  };

  const namesLikelyMatch = (a: string, b: string): boolean => {
    if (!a || !b) return false;
    if (a === b || a.includes(b) || b.includes(a)) return true;
    const aWords = new Set(a.split(' ').filter(Boolean));
    const bWords = new Set(b.split(' ').filter(Boolean));
    for (const word of aWords) {
      if (bWords.has(word)) return true;
    }
    return false;
  };

  const normalizeUnit = (unit: string | null | undefined): string => {
    const raw = String(unit ?? '').trim().toLowerCase();
    if (!raw) return '';
    const map: Record<string, string> = {
      each: 'ea',
      item: 'ea',
      items: 'ea',
      piece: 'ea',
      pieces: 'ea',
      clove: 'ea',
      cloves: 'ea',
      teaspoons: 'tsp',
      teaspoon: 'tsp',
      tsps: 'tsp',
      tablespoons: 'tbsp',
      tablespoon: 'tbsp',
      tbsps: 'tbsp',
      'fl oz': 'fl_oz',
      floz: 'fl_oz',
      fluidounce: 'fl_oz',
      fluidounces: 'fl_oz',
      fluid_ounce: 'fl_oz',
      fluid_ounces: 'fl_oz',
      cups: 'cup',
      pounds: 'lb',
      pound: 'lb',
      ounces: 'oz',
      ounce: 'oz',
      grams: 'g',
      liters: 'l',
      litres: 'l',
      milliliters: 'ml',
      millilitres: 'ml',
    };
    return map[raw] ?? raw;
  };

  const UNIT_TO_BASE: Record<string, { kind: 'vol' | 'mass' | 'each'; factor: number }> = {
    g: { kind: 'mass', factor: 1 },
    kg: { kind: 'mass', factor: 1000 },
    oz: { kind: 'mass', factor: 28.349523125 },
    lb: { kind: 'mass', factor: 453.59237 },
    ml: { kind: 'vol', factor: 1 },
    l: { kind: 'vol', factor: 1000 },
    fl_oz: { kind: 'vol', factor: 29.5735295625 },
    tsp: { kind: 'vol', factor: 4.92892159375 },
    tbsp: { kind: 'vol', factor: 14.78676478125 },
    cup: { kind: 'vol', factor: 236.5882365 },
    ea: { kind: 'each', factor: 1 },
  };

  const unitKind = (unit: string): 'vol' | 'mass' | 'each' | null => {
    const normalized = normalizeUnit(unit);
    return UNIT_TO_BASE[normalized]?.kind ?? null;
  };

  const convertAmount = (amount: number, fromUnit: string, toUnit: string): number | null => {
    const from = UNIT_TO_BASE[normalizeUnit(fromUnit)];
    const to = UNIT_TO_BASE[normalizeUnit(toUnit)];
    if (!from || !to) return null;
    if (from.kind !== to.kind) return null;
    const base = amount * from.factor;
    return base / to.factor;
  };

  const areUnitsCompatible = (recipeUnit: string, inventoryUnit: string): boolean => {
    const a = normalizeUnit(recipeUnit);
    const b = normalizeUnit(inventoryUnit);
    if (!a || !b) return true;
    if (a === b) return true;
    return unitKind(a) !== null && unitKind(a) === unitKind(b);
  };

  const inventoryAmountForIngredient = (
    ingredient: DetailedIngredient,
  ):
    | { status: 'ok'; amount: number; displayUnit: string }
    | { status: 'unit_mismatch'; inventorySummary: string; recipeUnit: string; inventoryUnits: string[] }
    | { status: 'not_found'; recipeUnit: string } => {
    const ingredientName = normalizeIngredientName(ingredient.name || ingredient.original || '');
    const ingredientUnit = normalizeUnit(String(ingredient.unit ?? '').trim().toLowerCase());
    if (!ingredientName) return { status: 'not_found', recipeUnit: ingredientUnit };

    let total = 0;
    let nameMatched = false;
    let unitCompatibleMatch = false;
    const totalsByUnit = new Map<string, number>();
    for (const item of items) {
      const itemName = normalizeIngredientName(item.name);
      const itemUnit = normalizeUnit(String(item.unit ?? '').trim().toLowerCase());
      if (!namesLikelyMatch(ingredientName, itemName)) continue;
      nameMatched = true;
      totalsByUnit.set(itemUnit || 'ea', Number(totalsByUnit.get(itemUnit || 'ea') ?? 0) + Number(item.quantity ?? 0));
      if (!areUnitsCompatible(ingredientUnit, itemUnit)) continue;
      const itemQty = Number(item.quantity ?? 0);
      if (!Number.isFinite(itemQty)) continue;
      let normalizedQty = itemQty;
      if (ingredientUnit && itemUnit && ingredientUnit !== itemUnit) {
        const converted = convertAmount(itemQty, itemUnit, ingredientUnit);
        if (converted === null) continue;
        normalizedQty = converted;
      }
      unitCompatibleMatch = true;
      total += normalizedQty;
    }
    if (unitCompatibleMatch) {
      return {
        status: 'ok',
        amount: Number.isFinite(total) ? total : 0,
        displayUnit: ingredientUnit || 'ea',
      };
    }
    if (nameMatched) {
      const inventoryUnits = Array.from(totalsByUnit.keys()).filter(Boolean);
      const summary = Array.from(totalsByUnit.entries())
        .map(([unit, qty]) => `${formatAmount(qty)} ${unit || 'ea'}`)
        .join(', ');
      return {
        status: 'unit_mismatch',
        inventorySummary: summary || 'unknown amount',
        recipeUnit: ingredientUnit || 'recipe unit',
        inventoryUnits,
      };
    }
    return { status: 'not_found', recipeUnit: ingredientUnit || 'recipe unit' };
  };

  const consumeRecipe = async (selectedIngredients: DraftIngredient[]) => {
    if (!id) return;
    if (!householdId) {
      Alert.alert('Household required', 'Select a household before updating inventory.');
      return;
    }
    if (!session?.access_token) {
      Alert.alert('Sign in required', 'Please sign in again to update inventory.');
      return;
    }
    const preparedIngredients: DetailedIngredient[] = selectedIngredients.map((entry) => {
      const snapshot = inventoryAmountForIngredient(entry);
      if (snapshot.status === 'unit_mismatch' && snapshot.inventoryUnits.length === 1) {
        return {
          name: entry.name,
          original: entry.original,
          amount: entry.amount,
          unit: snapshot.inventoryUnits[0],
        };
      }
      return {
        name: entry.name,
        original: entry.original,
        unit: entry.unit,
        amount: entry.amount,
      };
    });

    const hasAmbiguousUnitMismatch = selectedIngredients.some((entry) => {
      const snapshot = inventoryAmountForIngredient(entry);
      return snapshot.status === 'unit_mismatch' && snapshot.inventoryUnits.length !== 1;
    });
    if (hasAmbiguousUnitMismatch) {
      Alert.alert(
        'Manual conversion needed',
        'Some items match multiple inventory units. Remove those rows or normalize their inventory units first.',
      );
      return;
    }

    const hasMissingManualInputs = selectedIngredients.some((entry) => {
      const snapshot = inventoryAmountForIngredient(entry);
      return snapshot.status !== 'ok' && (!entry.manualAmountInput || entry.manualAmountInput.trim().length === 0);
    });
    if (hasMissingManualInputs) {
      Alert.alert(
        'Manual amount required',
        'Enter a manual amount for each row requiring manual confirm, or delete that row.',
      );
      return;
    }

    const cleanedIngredients: DetailedIngredient[] = preparedIngredients.filter(
        (entry) =>
          ((entry.name ?? '').length > 0 || (entry.original ?? '').length > 0) &&
          typeof entry.amount === 'number' &&
          Number.isFinite(entry.amount) &&
          entry.amount > 0,
      );
    if (cleanedIngredients.length === 0) {
      Alert.alert('No ingredients selected', 'Add at least one ingredient to update inventory.');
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
          // Use base servings so ingredient amounts in the popup are treated as exact deductions.
          servings: baseServings,
          matched_ingredients: cleanedIngredients,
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
      setConsumeEditorVisible(false);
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
                style={({ pressed }) => [
                  styles.servingsButton,
                  {
                    backgroundColor: colorScheme === 'dark' ? '#2C2C2E' : 'rgba(255,255,255,0.7)',
                    borderColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(150,150,150,0.3)',
                  },
                  pressed && { opacity: 0.7 },
                ]}
                disabled={selectedServings <= 1 || consuming}
              >
                <Ionicons name="remove" size={18} color={Colors.light.tint} />
              </Pressable>
              <ThemedText style={styles.servingsValue}>{selectedServings}</ThemedText>
              <Pressable
                onPress={() => changeServings(1)}
                style={({ pressed }) => [
                  styles.servingsButton,
                  {
                    backgroundColor: colorScheme === 'dark' ? '#2C2C2E' : 'rgba(255,255,255,0.7)',
                    borderColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(150,150,150,0.3)',
                  },
                  pressed && { opacity: 0.7 },
                ]}
                disabled={consuming}
              >
                <Ionicons name="add" size={18} color={Colors.light.tint} />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={openConsumeEditor}
            disabled={consuming}
            style={({ pressed }) => [
              styles.consumeButton,
              consuming && styles.consumeButtonDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons name="restaurant-outline" size={16} color="#fff" />
            <ThemedText style={styles.consumeButtonText}>
              {consuming
                ? 'Updating Inventory...'
                : hasMissingItems
                  ? 'Cook Without Missing Items'
                  : 'Cook & Update Inventory'}
            </ThemedText>
          </Pressable>

          {hasMissingItems && (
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

      <Modal
        visible={consumeEditorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConsumeEditorVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colorScheme === 'dark' ? '#1C1C1E' : '#FFF' }]}>
            <ThemedText style={styles.modalTitle}>Review Inventory Updates</ThemedText>
            <ThemedText style={styles.modalSubtitle}>
              Confirm what you are consuming with this recipe. Left of {'->'} is current inventory. Right is inventory after cooking.
            </ThemedText>

            <ScrollView style={styles.modalList} contentContainerStyle={{ paddingBottom: 8 }}>
              {draftIngredients.length > 0 ? (
                draftIngredients.map((ingredient, idx) => {
                  const consumeAmount = Number(ingredient.amount ?? 0);
                  const inventorySnapshot = inventoryAmountForIngredient(ingredient);
                  const name = ingredient.name || ingredient.original || 'Ingredient';
                  const unit = ingredient.unit ? ` ${ingredient.unit}` : '';
                  const isManualConfirmRow = inventorySnapshot.status !== 'ok';
                  const statusText =
                    inventorySnapshot.status === 'unit_mismatch'
                      ? `Inventory has ${inventorySnapshot.inventorySummary}; recipe expects ${formatAmount(Math.max(0, consumeAmount))} ${inventorySnapshot.recipeUnit}.`
                      : inventorySnapshot.status === 'not_found'
                        ? `No matching inventory item found; recipe expects ${formatAmount(Math.max(0, consumeAmount))} ${inventorySnapshot.recipeUnit}.`
                        : null;
                  const fromToText =
                    inventorySnapshot.status === 'ok'
                      ? `${formatAmount(inventorySnapshot.amount)} ${inventorySnapshot.displayUnit} -> ${formatAmount(Math.max(0, inventorySnapshot.amount - consumeAmount))} ${inventorySnapshot.displayUnit}`
                      : `?${unit} -> ?${unit}`;
                  const manualPlaceholder =
                    inventorySnapshot.status === 'unit_mismatch'
                      ? inventorySnapshot.inventoryUnits.length === 1
                        ? `Amount in ${inventorySnapshot.inventoryUnits[0]}`
                        : 'Amount (ambiguous inventory unit)'
                      : `Amount in ${ingredient.unit || 'recipe unit'}`;
                  const manualHelp =
                    inventorySnapshot.status === 'unit_mismatch'
                      ? inventorySnapshot.inventoryUnits.length === 1
                        ? `Convert from recipe unit (${inventorySnapshot.recipeUnit}) to inventory unit (${inventorySnapshot.inventoryUnits[0]}) before confirming.`
                        : 'Multiple inventory units found for this ingredient. Delete this row or normalize inventory units first.'
                      : inventorySnapshot.status === 'not_found'
                        ? 'No inventory row exists for this ingredient. Keep or delete this row based on what you actually cooked.'
                        : null;
                  return (
                    <View
                      key={`${name}-${idx}`}
                      style={[
                        styles.modalIngredientRow,
                        {
                          borderColor:
                            colorScheme === 'dark'
                              ? 'rgba(255,255,255,0.16)'
                              : 'rgba(75,85,99,0.22)',
                          backgroundColor:
                            colorScheme === 'dark'
                              ? 'rgba(255,255,255,0.04)'
                              : 'rgba(17,24,39,0.03)',
                        },
                      ]}
                    >
                      <View style={styles.modalIngredientHeader}>
                        <ThemedText style={styles.modalIngredientName}>{name}</ThemedText>
                        <Pressable
                          onPress={() => confirmRemoveDraftIngredient(idx)}
                          style={({ pressed }) => [styles.deleteIngredientButton, pressed && { opacity: 0.7 }]}
                        >
                          <Ionicons name="trash-outline" size={18} color="#EF4444" />
                        </Pressable>
                      </View>
                      <ThemedText style={styles.modalAmountText}>{fromToText}</ThemedText>
                      {statusText ? (
                        <>
                          <ThemedText style={styles.modalStatusText}>{statusText}</ThemedText>
                          <View style={styles.manualEditRow}>
                            <ThemedText style={styles.manualEditLabel}>Enter converted consume amount</ThemedText>
                            <TextInput
                              value={ingredient.manualAmountInput ?? ''}
                              onChangeText={(text) => updateDraftIngredientAmount(idx, text)}
                              keyboardType="decimal-pad"
                              placeholder={manualPlaceholder}
                              placeholderTextColor="#8E8E93"
                              style={[
                                styles.manualEditInput,
                                { color: '#8E8E93' },
                              ]}
                            />
                          </View>
                        </>
                      ) : null}
                      {isManualConfirmRow && manualHelp ? (
                        <ThemedText style={styles.manualHelpText}>
                          {manualHelp}
                        </ThemedText>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                <ThemedText style={styles.modalEmptyText}>
                  No ingredients selected for consumption.
                </ThemedText>
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConsumeEditorVisible(false)}
                style={({ pressed }) => [
                  styles.modalCancelButton,
                  {
                    borderColor:
                      colorScheme === 'dark'
                        ? 'rgba(255,255,255,0.16)'
                        : 'rgba(75,85,99,0.22)',
                    backgroundColor:
                      colorScheme === 'dark'
                        ? 'rgba(255,255,255,0.04)'
                        : 'rgba(17,24,39,0.03)',
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <ThemedText style={styles.modalCancelText}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => consumeRecipe(draftIngredients)}
                disabled={consuming}
                style={({ pressed }) => [
                  styles.modalSaveButton,
                  consuming && styles.consumeButtonDisabled,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <ThemedText style={styles.modalSaveText}>{consuming ? 'Confirming...' : 'Confirm'}</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    alignItems: 'center',
    justifyContent: 'center',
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 12,
  },
  modalCard: {
    borderRadius: 14,
    padding: 16,
    maxHeight: '94%',
    minHeight: '80%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalSubtitle: {
    marginTop: 4,
    marginBottom: 2,
    opacity: 0.7,
    fontSize: 13,
  },
  modalLegend: {
    fontSize: 12,
    opacity: 0.65,
    marginBottom: 12,
  },
  modalList: {
    flex: 1,
  },
  modalIngredientRow: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  modalIngredientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  modalIngredientName: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalAmountText: {
    fontSize: 14,
    fontWeight: '600',
    opacity: 0.85,
  },
  modalStatusText: {
    marginTop: 4,
    fontSize: 12,
    color: '#F97316',
    fontWeight: '600',
  },
  manualEditRow: {
    marginTop: 8,
    gap: 6,
  },
  manualEditLabel: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.8,
  },
  manualEditInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(249,115,22,0.5)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
    backgroundColor: 'rgba(249,115,22,0.08)',
  },
  manualHelpText: {
    marginTop: 6,
    fontSize: 11,
    opacity: 0.7,
    lineHeight: 15,
  },
  deleteIngredientButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(239,68,68,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalEmptyText: {
    fontSize: 14,
    opacity: 0.65,
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  modalActions: {
    marginTop: 6,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelButton: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(150,150,150,0.45)',
  },
  modalCancelText: {
    fontWeight: '600',
  },
  modalSaveButton: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: Colors.light.tint,
  },
  modalSaveText: {
    color: '#fff',
    fontWeight: '700',
  },
});
