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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { API_BASE_URL, useInventory } from "@/context/inventory-context";
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/context/toast-context";
import {
  normalizeUnit,
  convertAmount,
  formatServingLabel,
  buildIngredientGroups,
  recalcGroupTotals,
  rescaleGroups,
  getCompatibleUnits,
  type DetailedIngredient,
  type IngredientGroup,
} from '@/utils/consumeHelpers';
import InventoryItem from "@/components/inventoryitem";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ConsumeResponse = {
  ok: boolean;
  inventory_updates: {
    item_id: string;
    action: 'marked_consumed' | 'split_partial_consumption';
    deducted_quantity: number;
    unit: string;
    remaining_quantity?: number;
    remaining_item_id?: string;
  }[];
  ingredients_applied: {
    ingredient: string;
    fully_covered: boolean;
    requested_amount: number;
    requested_unit: string;
  }[];
  ingredients_skipped: {
    ingredient: string;
    reason: string;
    needed_amount?: number;
    unit?: string;
  }[];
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
  const { showToast } = useToast();

  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedServings, setSelectedServings] = useState(1);
  const [consuming, setConsuming] = useState(false);
  const [consumeEditorVisible, setConsumeEditorVisible] = useState(false);
  const [ingredientGroups, setIngredientGroups] = useState<IngredientGroup[]>([]);
  const [modalView, setModalView] = useState<'review' | 'summary'>('review');
  const [consumeSummary, setConsumeSummary] = useState<ConsumeResponse | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<number, boolean>>({});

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

  const changeServingsInModal = (delta: number) => {
    setSelectedServings((prev) => {
      const next = Math.max(1, prev + delta);
      const newScale = next / baseServings;
      setIngredientGroups((prevGroups) => rescaleGroups(prevGroups, newScale));
      return next;
    });
  };

  const openConsumeEditor = () => {
    const scaled = matchedIngredientsForConsume
      .map((entry) => ({
        ...entry,
        amount:
          typeof entry.amount === 'number' && Number.isFinite(entry.amount)
            ? Number((entry.amount * servingScale).toFixed(3))
            : entry.amount,
      }));
    const groups = buildIngredientGroups(scaled, items, servingScale);
    setIngredientGroups(groups);
    setModalView('review');
    setConsumeSummary(null);
    setConsumeEditorVisible(true);
  };

  // Toggle selection of a specific inventory item within a group
  const toggleItemSelection = (groupIdx: number, itemIdx: number) => {
    setIngredientGroups((prev) =>
      prev.map((group, gi) => {
        if (gi !== groupIdx) return group;
        const updated = {
          ...group,
          matchedItems: group.matchedItems.map((mi, ii) =>
            ii !== itemIdx ? mi : { ...mi, selected: !mi.selected, consumeAmount: mi.selected ? 0 : mi.consumeAmount || Math.min(group.scaledAmount, mi.item.quantity) },
          ),
        };
        return recalcGroupTotals(updated);
      }),
    );
  };

  // Update consume amount for a specific inventory item (text input)
  const updateItemConsumeAmount = (groupIdx: number, itemIdx: number, text: string) => {
    const sanitized = text.replace(',', '.');
    setIngredientGroups((prev) =>
      prev.map((group, gi) => {
        if (gi !== groupIdx) return group;
        const updated = {
          ...group,
          matchedItems: group.matchedItems.map((mi, ii) => {
            if (ii !== itemIdx) return mi;
            if (!sanitized.trim()) return { ...mi, consumeAmount: 0, consumeAmountInput: '' };
            if (!/^\d*\.?\d*$/.test(sanitized.trim())) return { ...mi, consumeAmountInput: text };
            const parsed = Number(sanitized);
            if (!Number.isFinite(parsed) || parsed < 0) return { ...mi, consumeAmountInput: text };
            const clamped = Math.min(parsed, mi.item.quantity);
            return { ...mi, consumeAmount: Number(clamped.toFixed(3)), consumeAmountInput: text, selected: clamped > 0 };
          }),
        };
        return recalcGroupTotals(updated);
      }),
    );
  };

  // Increment/decrement consume amount with stepper buttons
  const stepItemConsumeAmount = (groupIdx: number, itemIdx: number, delta: number) => {
    setIngredientGroups((prev) =>
      prev.map((group, gi) => {
        if (gi !== groupIdx) return group;
        const updated = {
          ...group,
          matchedItems: group.matchedItems.map((mi, ii) => {
            if (ii !== itemIdx) return mi;
            const next = Math.max(0, Math.min(mi.item.quantity, mi.consumeAmount + delta));
            const rounded = Number(next.toFixed(3));
            return { ...mi, consumeAmount: rounded, consumeAmountInput: '', selected: rounded > 0 };
          }),
        };
        return recalcGroupTotals(updated);
      }),
    );
  };

  // Remove an entire ingredient group (skip this ingredient)
  const removeIngredientGroup = (groupIdx: number) => {
    Alert.alert(
      'Skip ingredient?',
      'Remove this ingredient from consumption?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Skip', style: 'destructive', onPress: () => setIngredientGroups((prev) => prev.filter((_, i) => i !== groupIdx)) },
      ],
    );
  };

  // Switch the display unit for a specific inventory item
  const switchItemUnit = (groupIdx: number, itemIdx: number, newUnit: string) => {
    setIngredientGroups((prev) =>
      prev.map((group, gi) => {
        if (gi !== groupIdx) return group;
        return {
          ...group,
          matchedItems: group.matchedItems.map((mi, ii) =>
            ii !== itemIdx ? mi : { ...mi, displayUnit: newUnit },
          ),
        };
      }),
    );
  };

  const handleSummaryDone = () => {
    setConsumeEditorVisible(false);
    setModalView('review');
    setConsumeSummary(null);
    setIngredientGroups([]);
  };

  const consumeRecipe = async () => {
    if (!id) return;
    if (!householdId) {
      showToast('Select a household before updating inventory.', 'error');
      return;
    }
    if (!session?.access_token) {
      showToast('Please sign in again to update inventory.', 'error');
      return;
    }

    // Aggregate per-ingredient: sum selected amounts converted to recipe unit
    const cleanedIngredients: DetailedIngredient[] = ingredientGroups
      .map((group) => {
        const totalSelected = group.matchedItems
          .filter((mi) => mi.selected && mi.consumeAmount > 0)
          .reduce((sum, mi) => {
            const itemUnit = normalizeUnit(mi.item.unit);
            const recipeUnit = normalizeUnit(group.ingredient.unit);
            if (!recipeUnit || !itemUnit || recipeUnit === itemUnit) {
              return sum + mi.consumeAmount;
            }
            const inRecipeUnit = convertAmount(mi.consumeAmount, itemUnit, recipeUnit);
            return sum + (inRecipeUnit ?? mi.consumeAmount);
          }, 0);
        return {
          name: group.ingredient.name,
          original: group.ingredient.original,
          amount: Number(totalSelected.toFixed(3)),
          unit: group.ingredient.unit,
        };
      })
      .filter((entry) =>
        ((entry.name ?? '').length > 0 || (entry.original ?? '').length > 0) &&
        typeof entry.amount === 'number' &&
        Number.isFinite(entry.amount) &&
        entry.amount > 0,
      );

    // Build per-item deductions: one entry per selected inventory batch with its
    // native unit and exact amount the user chose. The backend will deduct exactly
    // these batch IDs + amounts without re-matching by name.
    const itemDeductions: { item_id: string; amount: number; unit: string }[] = [];
    for (const group of ingredientGroups) {
      for (const mi of group.matchedItems) {
        if (mi.selected && mi.consumeAmount > 0) {
          itemDeductions.push({
            item_id: mi.item.id,
            amount: mi.consumeAmount,
            unit: mi.item.unit ?? 'ea',
          });
        }
      }
    }

    if (itemDeductions.length === 0) {
      showToast('Select at least one ingredient to update inventory.', 'error');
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
          servings: baseServings,
          matched_ingredients: cleanedIngredients,  // kept for backward compat / summary display
          item_deductions: itemDeductions,           // per-batch deductions honoured by backend
        }),
      });
      const data = await response.json();
      if (!response.ok || data.ok === false) {
        throw new Error(data?.message || 'Failed to update inventory');
      }

      setConsumeSummary(data as ConsumeResponse);
      setModalView('summary');
      await refreshInventory();
      invalidateStats();
    } catch (e: any) {
      showToast(e?.message || 'Could not update inventory. Try again in a moment.', 'error');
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

  const hasSelectedIngredients = ingredientGroups.some((g) =>
    g.matchedItems.some((mi) => mi.selected && mi.consumeAmount > 0),
  );
  const allFulfilled = ingredientGroups.length > 0 && ingredientGroups.every((g) => g.status === 'fulfilled');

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
        onRequestClose={() => {
          if (modalView === 'summary') {
            handleSummaryDone();
          } else {
            setConsumeEditorVisible(false);
            setModalView('review');
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colorScheme === 'dark' ? '#1C1C1E' : '#FFF' }]}>

            {/* SUMMARY VIEW — COOK-04 */}
            {modalView === 'summary' && consumeSummary ? (
              <>
                <ThemedText style={[styles.modalTitle, { flex: 0, marginBottom: 8 }]}>Consumption Summary</ThemedText>
                <ScrollView style={styles.modalList} contentContainerStyle={{ paddingBottom: 8 }}>
                  {consumeSummary.ingredients_applied.map((item, idx) => (
                    <View key={`applied-${idx}`} style={styles.summaryRow}>
                      <ThemedText style={styles.summaryIngredientName}>{item.ingredient}</ThemedText>
                      <ThemedText style={styles.summaryDetail}>
                        Used {formatAmount(item.requested_amount)} {item.requested_unit}
                        {item.fully_covered ? '' : ' (partial — not fully covered)'}
                      </ThemedText>
                    </View>
                  ))}

                  {consumeSummary.inventory_updates.length > 0 && (
                    <View style={styles.summarySection}>
                      <ThemedText style={styles.summarySectionHeader}>Inventory Changes</ThemedText>
                      {consumeSummary.inventory_updates.map((update, idx) => (
                        <ThemedText key={`update-${idx}`} style={styles.summaryUpdateText}>
                          {update.action === 'split_partial_consumption'
                            ? `Deducted ${formatAmount(update.deducted_quantity)} ${update.unit}, ${formatAmount(update.remaining_quantity ?? 0)} ${update.unit} remaining`
                            : `Fully consumed ${formatAmount(update.deducted_quantity)} ${update.unit}`}
                        </ThemedText>
                      ))}
                    </View>
                  )}

                  {consumeSummary.ingredients_skipped.length > 0 && (
                    <View style={styles.summarySection}>
                      <ThemedText style={styles.summarySectionHeader}>Not consumed</ThemedText>
                      {consumeSummary.ingredients_skipped.map((item, idx) => (
                        <ThemedText key={`skipped-${idx}`} style={styles.summarySkippedText}>
                          {item.ingredient} — {item.reason.replace(/_/g, ' ')}
                        </ThemedText>
                      ))}
                    </View>
                  )}
                </ScrollView>
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={handleSummaryDone}
                    style={({ pressed }) => [styles.modalSaveButton, pressed && { opacity: 0.85 }]}
                  >
                    <ThemedText style={styles.modalSaveText}>Done</ThemedText>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                {/* Modal header with serving controls */}
                <View style={styles.modalHeader}>
                  <ThemedText style={styles.modalTitle}>
                    {formatServingLabel(selectedServings, baseServings)}
                  </ThemedText>
                  <View style={styles.servingControls}>
                    <Pressable
                      onPress={() => changeServingsInModal(-1)}
                      disabled={selectedServings <= 1}
                      style={({ pressed }) => [styles.servingButton, pressed && { opacity: 0.7 }]}
                    >
                      <Ionicons
                        name="remove-circle-outline"
                        size={28}
                        color={selectedServings <= 1 ? '#999' : Colors.light.tint}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => changeServingsInModal(1)}
                      style={({ pressed }) => [styles.servingButton, pressed && { opacity: 0.7 }]}
                    >
                      <Ionicons name="add-circle-outline" size={28} color={Colors.light.tint} />
                    </Pressable>
                  </View>
                </View>

                <ScrollView style={styles.modalList} contentContainerStyle={{ paddingBottom: 8 }}>
                  {ingredientGroups.length === 0 && (
                    <ThemedText style={styles.modalEmptyText}>
                      No ingredients selected for consumption.
                    </ThemedText>
                  )}

                  {allFulfilled && (
                    <View style={styles.quickConfirmBanner}>
                      <Ionicons name="checkmark-circle" size={24} color="#34C759" />
                      <ThemedText style={styles.quickConfirmText}>
                        All {ingredientGroups.length} ingredients matched! Adjust amounts if needed, then tap Confirm.
                      </ThemedText>
                    </View>
                  )}

                  {ingredientGroups.map((group, groupIdx) => {
                    const name = group.ingredient.name || group.ingredient.original || 'Ingredient';
                    const unit = group.ingredient.unit || '';
                    const statusColor = group.status === 'fulfilled' ? '#34C759'
                      : group.status === 'partial' ? '#F97316'
                      : group.status === 'unit_mismatch' ? '#EAB308'
                      : '#EF4444';
                    const progressPct = group.scaledAmount > 0
                      ? Math.min(100, (group.totalSelectedInRecipeUnit / group.scaledAmount) * 100)
                      : 0;

                    return (
                      <View key={`group-${name}-${groupIdx}`} style={[styles.ingredientGroupContainer, {
                        borderColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(75,85,99,0.18)',
                      }]}>
                        {/* Ingredient header — pressable to collapse/expand */}
                        <View style={styles.ingredientGroupHeader}>
                          <Pressable
                            onPress={() => setExpandedGroups(prev => ({ ...prev, [groupIdx]: !prev[groupIdx] }))}
                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                          >
                            <Ionicons
                              name={expandedGroups[groupIdx] ? 'chevron-down' : 'chevron-forward'}
                              size={16}
                              color={colorScheme === 'dark' ? '#9CA3AF' : '#6B7280'}
                            />
                            <View style={{ flex: 1 }}>
                              <ThemedText style={styles.ingredientGroupName}>{name}</ThemedText>
                              <View style={styles.ingredientGroupProgress}>
                                <ThemedText style={[styles.ingredientGroupProgressText, { color: statusColor }]}>
                                  {formatAmount(group.totalSelectedInRecipeUnit)} of {formatAmount(group.scaledAmount)} {unit} selected
                                </ThemedText>
                                <View style={[styles.progressBar, { backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                                  <View style={[styles.progressBarFill, { width: `${progressPct}%`, backgroundColor: statusColor }]} />
                                </View>
                              </View>
                            </View>
                          </Pressable>
                          <Pressable
                            onPress={() => removeIngredientGroup(groupIdx)}
                            style={({ pressed }) => [styles.deleteIngredientButton, pressed && { opacity: 0.7 }]}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons name="close-circle-outline" size={18} color="#8E8E93" />
                          </Pressable>
                        </View>

                        {/* Matched inventory cards — collapsible */}
                        {expandedGroups[groupIdx] && (group.matchedItems.length > 0 ? (
                          group.matchedItems.map((mi, itemIdx) => {
                            const nativeUnit = mi.item.unit ?? '';
                            const displayUnit = mi.displayUnit ?? nativeUnit;
                            const needsConvert = displayUnit && nativeUnit && displayUnit !== nativeUnit;
                            const displayAmount = needsConvert
                              ? (convertAmount(mi.consumeAmount, nativeUnit, displayUnit) ?? mi.consumeAmount)
                              : mi.consumeAmount;
                            const displayMax = needsConvert
                              ? (convertAmount(mi.item.quantity, nativeUnit, displayUnit) ?? mi.item.quantity)
                              : mi.item.quantity;
                            const compatible = getCompatibleUnits(nativeUnit);
                            return (
                            <View key={`item-${mi.item.id}-${itemIdx}`} style={styles.inventoryCardWrapper}>
                              <InventoryItem
                                item={mi.item}
                                onPress={() => toggleItemSelection(groupIdx, itemIdx)}
                                consumeMode={{
                                  amount: Number(displayAmount.toFixed(2)),
                                  maxAmount: Number(displayMax.toFixed(2)),
                                  unit: displayUnit,
                                  compatibleUnits: compatible.length > 1 ? compatible : undefined,
                                  onUnitChange: compatible.length > 1 ? (u) => switchItemUnit(groupIdx, itemIdx, u) : undefined,
                                  onAmountChange: (text) => {
                                    if (!needsConvert) { updateItemConsumeAmount(groupIdx, itemIdx, text); return; }
                                    const parsed = parseFloat(text.replace(',', '.'));
                                    if (isNaN(parsed)) { updateItemConsumeAmount(groupIdx, itemIdx, text); return; }
                                    const inNative = convertAmount(parsed, displayUnit, nativeUnit) ?? parsed;
                                    updateItemConsumeAmount(groupIdx, itemIdx, String(Number(inNative.toFixed(3))));
                                  },
                                  onStep: (delta) => {
                                    if (!needsConvert) { stepItemConsumeAmount(groupIdx, itemIdx, delta); return; }
                                    const stepInNative = convertAmount(delta, displayUnit, nativeUnit) ?? delta;
                                    stepItemConsumeAmount(groupIdx, itemIdx, stepInNative);
                                  },
                                  selected: mi.selected,
                                }}
                              />
                            </View>
                            );
                          })
                        ) : (
                          <View style={styles.noMatchContainer}>
                            <Ionicons name="alert-circle-outline" size={18} color="#EF4444" />
                            <ThemedText style={styles.noMatchText}>Not in inventory</ThemedText>
                          </View>
                        ))}
                      </View>
                    );
                  })}
                </ScrollView>

                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => {
                      setConsumeEditorVisible(false);
                      setModalView('review');
                    }}
                    style={({ pressed }) => [
                      styles.modalCancelButton,
                      {
                        borderColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(75,85,99,0.22)',
                        backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(17,24,39,0.03)',
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <ThemedText style={styles.modalCancelText}>Cancel</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={consumeRecipe}
                    disabled={consuming || !hasSelectedIngredients}
                    style={({ pressed }) => [
                      styles.modalSaveButton,
                      (consuming || !hasSelectedIngredients) && styles.consumeButtonDisabled,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    {consuming ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <ThemedText style={styles.modalSaveText}>Confirm</ThemedText>
                    )}
                  </Pressable>
                </View>
              </>
            )}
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
  // Modal header with serving controls — COOK-03
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  servingControls: {
    flexDirection: 'row',
    gap: 8,
  },
  servingButton: {
    padding: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    flex: 1,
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
  // Quick-confirm banner — COOK-01
  quickConfirmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: 'rgba(52, 199, 89, 0.12)',
    borderRadius: 8,
    marginBottom: 12,
  },
  quickConfirmText: {
    fontSize: 15,
    flex: 1,
  },
  ingredientGroupContainer: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    marginBottom: 6,
  },
  ingredientGroupHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  ingredientGroupName: {
    fontSize: 14,
    fontWeight: '700',
  },
  ingredientGroupProgress: {
    marginTop: 2,
    gap: 2,
  },
  ingredientGroupProgressText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressBar: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  inventoryCardWrapper: {
    marginBottom: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  noMatchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  noMatchText: {
    fontSize: 13,
    color: '#EF4444',
    fontWeight: '600',
  },
  deleteIngredientButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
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
    minWidth: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    color: '#fff',
    fontWeight: '700',
  },
  // Summary view styles — COOK-04
  summaryRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(150,150,150,0.2)',
  },
  summaryIngredientName: {
    fontSize: 15,
    fontWeight: '600',
  },
  summaryDetail: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 2,
  },
  summarySection: {
    marginTop: 16,
  },
  summarySectionHeader: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  summaryUpdateText: {
    fontSize: 13,
    color: '#8E8E93',
    marginBottom: 4,
  },
  summarySkippedText: {
    fontSize: 13,
    color: '#FF9500',
    marginBottom: 4,
  },
});
