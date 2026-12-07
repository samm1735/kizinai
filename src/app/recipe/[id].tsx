import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { FadeInView } from "../../components/FadeInView";
import {
  AppButton,
  AppCard,
  Badge,
  BottomSheetModal,
  CookingTimerBar,
  IngredientThumbnail,
  RecipeCover,
  TimerExternalStart,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { matchIngredientFromText } from "../../core/engine/ingredientMatcher";
import {
  getRecipeNutritionProfile,
  RecipeDietBadgeKey,
} from "../../core/engine/nutrition";
import { getAvailableSubstitutions } from "../../core/engine/planner";
import { estimateRecipeCostHTG } from "../../core/engine/recommender";
import {
  areMarmiteUnits,
  convertMarmiteQuantity,
  formatDisplayQuantity,
  isItalicUnit,
} from "../../core/engine/units";
import { RecipeStep } from "../../core/interfaces/types";
import { INGREDIENT_BY_ID, RECIPE_BY_ID } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { savedAIRecipeToCoverRecipe } from "../../providers/media/mediaResolver";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  getAllIngredients,
  getIngredientById,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const STEP_DURATION_REGEX = /(\d+)\s*(min|minit|minutes)/i;

function getStepTitle(step: RecipeStep): string {
  return typeof step === "string" ? step : step.title;
}

function getStepSubsteps(step: RecipeStep): string[] {
  return typeof step === "string" ? [] : (step.substeps ?? []);
}

function extractStepDurationMinutes(step: RecipeStep): number | null {
  const combined = [getStepTitle(step), ...getStepSubsteps(step)].join(" ");
  const match = combined.match(STEP_DURATION_REGEX);
  if (!match) return null;
  const mins = Number(match[1]);
  return Number.isFinite(mins) && mins > 0 ? mins : null;
}

export default function RecipeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const locale = useAppStore((s) => s.locale);
  const doumInTiMamit = useAppStore((s) => s.doumInTiMamit);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);
  const favoriteRecipeIds = useAppStore((s) => s.favoriteRecipeIds);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const savedAIRecipes = useKitchenStore((s) => s.savedAIRecipes);
  const deleteSavedAIRecipe = useKitchenStore((s) => s.deleteSavedAIRecipe);
  const addCookingHistory = useKitchenStore((s) => s.addCookingHistory);
  const deductRecipeFromPantry = useKitchenStore(
    (s) => s.deductRecipeFromPantry,
  );
  const addMissingToShoppingList = useKitchenStore(
    (s) => s.addMissingToShoppingList,
  );
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const builtinRecipe = id ? RECIPE_BY_ID[id] : undefined;
  const savedAIRecipe =
    !builtinRecipe && id
      ? savedAIRecipes.find((item) => item.id === id)
      : undefined;

  const [servings, setServings] = useState(
    savedAIRecipe
      ? savedAIRecipe.servings
      : user?.householdSize || builtinRecipe?.servings || 2,
  );
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [timerTrigger, setTimerTrigger] = useState<TimerExternalStart | null>(
    null,
  );
  const [addedMissingFeedback, setAddedMissingFeedback] = useState(false);
  const [nutritionExpanded, setNutritionExpanded] = useState(false);

  const [finishModalVisible, setFinishModalVisible] = useState(false);
  const [deductPantry, setDeductPantry] = useState(true);
  const [pantryDeducted, setPantryDeducted] = useState(false);
  const [finishCompleted, setFinishCompleted] = useState(false);
  const [deducting, setDeducting] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState(false);
  const historyLoggedRef = useRef(false);
  const finishCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (finishCloseTimeoutRef.current) {
        clearTimeout(finishCloseTimeoutRef.current);
      }
    };
  }, []);

  const pantryById = useMemo(
    () => new Map(pantry.map((p) => [p.ingredientId, p])),
    [pantry],
  );

  const allIngredients = useMemo(
    () => getAllIngredients(customIngredients, ingredientOverrides),
    [customIngredients, ingredientOverrides],
  );

  const nutritionProfile = useMemo(
    () => (builtinRecipe ? getRecipeNutritionProfile(builtinRecipe) : null),
    [builtinRecipe],
  );

  if (!builtinRecipe && !savedAIRecipe) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas p-6">
        <Text className="text-base text-muted">
          {translate(locale, "common", "recipe.notFound")}
        </Text>
      </View>
    );
  }

  const isAIRecipe = Boolean(savedAIRecipe);
  const activeId = builtinRecipe ? builtinRecipe.id : savedAIRecipe!.id;
  const displayTitle = builtinRecipe
    ? builtinRecipe.title[locale]
    : savedAIRecipe!.title[locale];
  const displayDescription = builtinRecipe
    ? builtinRecipe.description[locale]
    : savedAIRecipe!.summary[locale];
  const prepMinutes = builtinRecipe
    ? builtinRecipe.prepMinutes
    : savedAIRecipe!.prepMinutes;
  const coverRecipe = builtinRecipe
    ? builtinRecipe
    : savedAIRecipeToCoverRecipe(savedAIRecipe!);
  const isFavorite = favoriteRecipeIds.includes(activeId);

  const scale = builtinRecipe ? servings / builtinRecipe.servings : 1;
  const totalCost = builtinRecipe
    ? estimateRecipeCostHTG(
        builtinRecipe,
        localPriceMap,
        servings,
        selectedDepartment,
      )
    : savedAIRecipe!.estimatedCostHTG;
  const steps = builtinRecipe
    ? builtinRecipe.steps[locale]
    : savedAIRecipe!.steps[locale];
  const savedAIIngredients = savedAIRecipe
    ? savedAIRecipe.ingredients[locale]
    : [];
  const effectiveServings = builtinRecipe ? servings : savedAIRecipe!.servings;

  const ingredientAvailability = builtinRecipe
    ? builtinRecipe.ingredients.map((item) => {
        const neededQty = Number((item.quantity * scale).toFixed(2));
        const pantryItem = pantryById.get(item.ingredientId);
        let inStockQty = 0;
        if (pantryItem && pantryItem.quantity > 0) {
          inStockQty = areMarmiteUnits(pantryItem.unit, item.unit)
            ? convertMarmiteQuantity(
                pantryItem.quantity,
                pantryItem.unit,
                item.unit,
                doumInTiMamit,
              )
            : Number(pantryItem.quantity.toFixed(2));
        }

        const missingQty = Math.max(
          0,
          Number((neededQty - inStockQty).toFixed(2)),
        );
        const status: "full" | "partial" | "missing" =
          inStockQty >= neededQty - 0.01
            ? "full"
            : inStockQty > 0
              ? "partial"
              : "missing";

        return {
          item,
          neededQty,
          inStockQty,
          missingQty,
          status,
        };
      })
    : [];

  const missingIngredients = ingredientAvailability
    .filter((entry) => entry.missingQty > 0)
    .map((entry) => ({
      ingredientId: entry.item.ingredientId,
      quantity: entry.missingQty,
      unit: entry.item.unit,
    }));

  const toggleStep = (idx: number) => {
    setCompletedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  const handleStartStepTimer = (minutes: number) => {
    setTimerTrigger({ minutes, triggerKey: Date.now() });
  };

  const handleAddMissingToShopping = async () => {
    if (missingIngredients.length === 0) return;
    await addMissingToShoppingList(missingIngredients);
    setAddedMissingFeedback(true);
    setTimeout(() => setAddedMissingFeedback(false), 2500);
  };

  const handleShareRecipeText = async () => {
    const ingredientsLines = builtinRecipe
      ? builtinRecipe.ingredients
          .map((item) => {
            const ing = INGREDIENT_BY_ID[item.ingredientId];
            const qty = Number((item.quantity * scale).toFixed(2));
            return `• ${ing ? ing.name[locale] : item.ingredientId} (${formatDisplayQuantity(qty, item.unit, item.ingredientId, "recipe", locale)} ${formatUnit(item.unit, locale)})`;
          })
          .join("\n")
      : savedAIIngredients.map((line) => `• ${line}`).join("\n");

    const stepsLines = steps
      .map((step, idx) => {
        const title = getStepTitle(step);
        const substeps = getStepSubsteps(step);
        if (substeps.length === 0) {
          return `${idx + 1}. ${title}`;
        }
        const subLines = substeps.map((sub) => `   • ${sub}`).join("\n");
        return `${idx + 1}. ${title}\n${subLines}`;
      })
      .join("\n");

    const message = [
      `🍽️ ${displayTitle}`,
      `${translate(locale, "common", "status.minutes", { count: prepMinutes })} • ${translate(locale, "common", "status.servings", { count: effectiveServings })} • ~${totalCost} ${APP_CONFIG.currency.code}`,
      "",
      `${translate(locale, "common", "recipe.ingredients")}:`,
      ingredientsLines,
      "",
      `${translate(locale, "common", "recipe.stepsTitle")}:`,
      stepsLines,
      "",
      translate(locale, "common", "recipe.shareRecipeFooter"),
    ].join("\n");

    try {
      await Share.share({ message });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleOpenFinishModal = () => {
    if (finishCloseTimeoutRef.current) {
      clearTimeout(finishCloseTimeoutRef.current);
      finishCloseTimeoutRef.current = null;
    }
    setPermissionNotice(false);
    setFinishCompleted(false);
    setFinishModalVisible(true);
  };

  const handlePickPhoto = async (source: "camera" | "gallery") => {
    setPermissionNotice(false);
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setPermissionNotice(true);
        return;
      }

      const pickerOptions: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
      };

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(pickerOptions)
          : await ImagePicker.launchImageLibraryAsync(pickerOptions);

      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch {
      setPermissionNotice(true);
    }
  };

  const handleShareDishPhoto = async () => {
    const caption = translate(locale, "common", "recipe.shareDishCaption", {
      title: displayTitle,
    });

    try {
      if (photoUri && Platform.OS === "ios") {
        await Share.share({
          message: caption,
          url: photoUri,
        });
        return;
      }

      if (photoUri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(photoUri, {
          dialogTitle: caption,
        });
        return;
      }

      await Share.share({ message: caption });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleCloseAndReturn = () => {
    if (finishCloseTimeoutRef.current) {
      clearTimeout(finishCloseTimeoutRef.current);
      finishCloseTimeoutRef.current = null;
    }
    setFinishModalVisible(false);
    router.back();
  };

  const handleCompleteFinish = async () => {
    if (finishCompleted) {
      handleCloseAndReturn();
      return;
    }

    if (builtinRecipe && deductPantry && !pantryDeducted && !deducting) {
      setDeducting(true);
      try {
        await deductRecipeFromPantry(
          builtinRecipe.ingredients.map((item) => ({
            ingredientId: item.ingredientId,
            quantity: Number((item.quantity * scale).toFixed(2)),
            unit: item.unit,
          })),
        );
        setPantryDeducted(true);
      } finally {
        setDeducting(false);
      }
    }

    if (!historyLoggedRef.current) {
      historyLoggedRef.current = true;
      await addCookingHistory({
        recipeId: activeId,
        title: builtinRecipe ? builtinRecipe.title : savedAIRecipe!.title,
        servings: effectiveServings,
        estimatedCostHTG: totalCost,
        caloriesPerServing: builtinRecipe
          ? builtinRecipe.caloriesPerServing
          : 0,
      });
    }

    setFinishCompleted(true);
    finishCloseTimeoutRef.current = setTimeout(() => {
      finishCloseTimeoutRef.current = null;
      setFinishModalVisible(false);
      router.back();
    }, 1200);
  };

  const handleConfirmDeleteAIRecipe = () => {
    if (!savedAIRecipe) return;
    Alert.alert(
      translate(locale, "common", "recipe.deleteConfirmTitle"),
      translate(locale, "common", "recipe.deleteConfirmBody"),
      [
        {
          text: translate(locale, "common", "actions.cancel"),
          style: "cancel",
        },
        {
          text: translate(locale, "common", "actions.delete"),
          style: "destructive",
          onPress: async () => {
            await deleteSavedAIRecipe(savedAIRecipe.id);
            router.back();
          },
        },
      ],
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: displayTitle,
          headerBackButtonDisplayMode: "minimal",
          headerBackTitle: "",
          headerStyle: {
            backgroundColor: colors.card,
          },
          headerTintColor: colors.ink,
          headerRight: () => (
            <View className="flex-row items-center gap-1.5">
              <AnimatedPressable
                onPress={() => toggleFavorite(activeId)}
                hitSlop={8}
                accessibilityRole="button"
                className="w-9 h-9 rounded-full bg-surface border border-border items-center justify-center"
              >
                <Ionicons
                  name={isFavorite ? "heart" : "heart-outline"}
                  size={18}
                  color={isFavorite ? colors.danger : colors.ink}
                />
              </AnimatedPressable>

              <AnimatedPressable
                onPress={handleShareRecipeText}
                hitSlop={8}
                accessibilityRole="button"
                className="w-9 h-9 rounded-full bg-surface border border-border items-center justify-center"
              >
                <Ionicons name="share-outline" size={18} color={colors.ink} />
              </AnimatedPressable>
            </View>
          ),
        }}
      />
      <ScrollView
        className="flex-1 bg-canvas"
        contentContainerClassName="p-4 gap-4 pb-12"
      >
        {/* Header Summary with Culinary Cover */}
        <FadeInView delay={0}>
          <AppCard className="gap-3.5">
            <RecipeCover recipe={coverRecipe} size="hero" />

            <View className="gap-1.5">
              <Text className="text-2xl font-extrabold text-ink">
                {displayTitle}
              </Text>
              {displayDescription ? (
                <Text className="text-sm text-muted leading-5">
                  {displayDescription}
                </Text>
              ) : null}
            </View>

            <View className="flex-row flex-wrap gap-2">
              {isAIRecipe && (
                <Badge
                  label="IA"
                  icon="sparkles"
                  variant="accent"
                  size="md"
                />
              )}
              <Badge
                label={`~${totalCost} ${APP_CONFIG.currency.code}`}
                variant="primary"
                size="md"
              />
              <Badge
                label={translate(locale, "common", "status.minutes", {
                  count: prepMinutes,
                })}
                icon="time-outline"
                variant="neutral"
                size="md"
              />
              {builtinRecipe ? (
                <Badge
                  label={`${builtinRecipe.caloriesPerServing} kcal • ${builtinRecipe.proteinGrams}g P`}
                  variant="neutral"
                  size="md"
                />
              ) : (
                <Badge
                  label={translate(locale, "common", "status.servings", {
                    count: effectiveServings,
                  })}
                  icon="people-outline"
                  variant="neutral"
                  size="md"
                />
              )}
            </View>

            {/* AI Why It Fits Note */}
            {savedAIRecipe?.whyItFits[locale] ? (
              <View className="p-3 rounded-xl bg-primary-soft border border-primary/20">
                <Text className="text-xs text-ink leading-5">
                  <Text className="font-bold text-primary">
                    {translate(locale, "home", "whyMatch")}:{" "}
                  </Text>
                  {savedAIRecipe.whyItFits[locale]}
                </Text>
              </View>
            ) : null}

            {/* Portion Scaler (built-in recipes) */}
            {builtinRecipe && (
              <View className="flex-row items-center justify-between pt-3 border-t border-border">
                <Text className="text-sm font-bold text-ink">
                  {translate(locale, "common", "status.servings", {
                    count: servings,
                  })}
                </Text>
                <View className="flex-row items-center gap-3">
                  <AnimatedPressable
                    onPress={() => setServings((s) => Math.max(1, s - 1))}
                    className="w-8 h-8 rounded-full bg-surface border border-border items-center justify-center"
                  >
                    <Ionicons name="remove" size={18} color={colors.ink} />
                  </AnimatedPressable>
                  <Text className="text-base font-extrabold text-ink w-6 text-center">
                    {servings}
                  </Text>
                  <AnimatedPressable
                    onPress={() => setServings((s) => Math.min(12, s + 1))}
                    className="w-8 h-8 rounded-full bg-primary items-center justify-center"
                  >
                    <Ionicons name="add" size={18} color={colors.onPrimary} />
                  </AnimatedPressable>
                </View>
              </View>
            )}
          </AppCard>
        </FadeInView>

        {/* Collapsible Nutritional Profile (built-in recipes, collapsed by default) */}
        {builtinRecipe && nutritionProfile && (
          <FadeInView delay={25}>
            <AppCard className="gap-3">
              <AnimatedPressable
                onPress={() => setNutritionExpanded((prev) => !prev)}
                accessibilityRole="button"
                accessibilityState={{ expanded: nutritionExpanded }}
                className="flex-row items-center justify-between gap-2.5"
              >
                <View className="flex-row items-center gap-2.5 flex-1">
                  <View className="w-8 h-8 rounded-full bg-primary-soft items-center justify-center shrink-0">
                    <Ionicons
                      name="nutrition-outline"
                      size={17}
                      color={colors.primary}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-extrabold text-ink">
                      {translate(
                        locale,
                        "common",
                        "recipe.nutrition.title",
                      )}
                    </Text>
                    {!nutritionExpanded && (
                      <Text
                        numberOfLines={1}
                        className="text-xs text-muted mt-0.5"
                      >
                        {nutritionProfile.badges.length > 0
                          ? nutritionProfile.badges
                              .slice(0, 3)
                              .map((key) =>
                                translate(
                                  locale,
                                  "common",
                                  `recipe.nutrition.badges.${key}`,
                                ),
                              )
                              .join(" • ")
                          : translate(
                              locale,
                              "common",
                              "recipe.nutrition.tapHint",
                            )}
                      </Text>
                    )}
                  </View>
                </View>

                <Ionicons
                  name={nutritionExpanded ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.muted}
                />
              </AnimatedPressable>

              {nutritionExpanded && (
                <View className="gap-3.5 pt-2.5 border-t border-border">
                  {nutritionProfile.badges.length > 0 && (
                    <View className="flex-row flex-wrap gap-1.5">
                      {nutritionProfile.badges.map((badgeKey) => {
                        const variantMap: Record<
                          RecipeDietBadgeKey,
                          "success" | "primary" | "neutral"
                        > = {
                          vegan: "success",
                          vegetarian: "success",
                          high_protein: "primary",
                          keto: "primary",
                          gluten_free: "neutral",
                          low_sodium: "neutral",
                        };
                        return (
                          <Badge
                            key={badgeKey}
                            label={translate(
                              locale,
                              "common",
                              `recipe.nutrition.badges.${badgeKey}`,
                            )}
                            variant={variantMap[badgeKey]}
                          />
                        );
                      })}
                    </View>
                  )}

                  <View className="gap-2.5">
                    {(
                      [
                        "fiberPlants",
                        "proteinDensity",
                        "wholeFoods",
                        "lowGlycemic",
                      ] as const
                    ).map((traitKey) => {
                      const score = nutritionProfile.traits[traitKey];
                      const widthPct = Math.max(0, Math.min(100, score * 10));
                      return (
                        <View key={traitKey} className="gap-1">
                          <View className="flex-row items-center justify-between">
                            <Text className="text-xs font-semibold text-ink">
                              {translate(
                                locale,
                                "common",
                                `recipe.nutrition.traits.${traitKey}`,
                              )}
                            </Text>
                            <Text className="text-xs font-extrabold text-primary">
                              {score}/10
                            </Text>
                          </View>
                          <View className="h-2 rounded-full bg-surface border border-border overflow-hidden">
                            <View
                              style={{ width: `${widthPct}%` }}
                              className="h-full rounded-full bg-primary"
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <Text className="text-[11px] text-muted leading-4 pt-2 border-t border-border">
                    {translate(locale, "common", "disclaimer")}
                  </Text>
                </View>
              )}
            </AppCard>
          </FadeInView>
        )}

        {/* Ingredients */}
        <FadeInView delay={40}>
          <AppCard className="gap-3">
            <Text className="text-base font-extrabold text-ink">
              {translate(locale, "common", "recipe.ingredients")}
            </Text>

            {builtinRecipe
              ? ingredientAvailability.map((entry, idx) => {
                  const { item, neededQty, inStockQty, status } = entry;
                  const ing = getIngredientById(
                    item.ingredientId,
                    customIngredients,
                    ingredientOverrides,
                  );
                  const subs =
                    status === "missing"
                      ? getAvailableSubstitutions(item.ingredientId, pantry)
                      : [];
                  const isLast = idx === ingredientAvailability.length - 1;

                  return (
                    <View
                      key={item.ingredientId}
                      className={`gap-1.5 ${
                        isLast ? "" : "pb-2.5 border-b border-border"
                      }`}
                    >
                      <View className="flex-row items-center justify-between gap-2.5">
                        <View className="flex-row items-center gap-2.5 flex-1">
                          <IngredientThumbnail
                            ingredient={ing}
                            ingredientId={item.ingredientId}
                            size="sm"
                          />
                          <Ionicons
                            name={
                              status === "full"
                                ? "checkmark-circle"
                                : status === "partial"
                                  ? "pie-chart-outline"
                                  : "alert-circle-outline"
                            }
                            size={16}
                            color={
                              status === "full"
                                ? colors.success
                                : colors.warning
                            }
                          />
                          <View className="flex-1 gap-0.5">
                            <Text className="text-sm font-semibold text-ink">
                              {ing ? ing.name[locale] : item.ingredientId}
                            </Text>
                            {status === "partial" && (
                              <View className="self-start">
                                <Badge
                                  label={translate(
                                    locale,
                                    "common",
                                    "recipe.partialStock",
                                    {
                                      have: formatDisplayQuantity(
                                        inStockQty,
                                        item.unit,
                                        item.ingredientId,
                                        "recipe",
                                        locale,
                                      ),
                                      need: formatDisplayQuantity(
                                        neededQty,
                                        item.unit,
                                        item.ingredientId,
                                        "recipe",
                                        locale,
                                      ),
                                    },
                                  )}
                                  variant="warning"
                                />
                              </View>
                            )}
                          </View>
                        </View>
                        <Text className="text-sm font-bold text-muted shrink-0">
                          {formatDisplayQuantity(
                            neededQty,
                            item.unit,
                            item.ingredientId,
                            "recipe",
                            locale,
                          )}{" "}
                          <Text
                            className={
                              isItalicUnit(item.unit, locale)
                                ? "italic"
                                : undefined
                            }
                          >
                            {formatUnit(item.unit, locale)}
                          </Text>
                        </Text>
                      </View>

                      {subs.length > 0 && (
                        <Text className="text-xs text-accent pl-10 leading-4">
                          {translate(locale, "common", "recipe.alternative")}:{" "}
                          {INGREDIENT_BY_ID[subs[0].ingredientId]?.name[locale]}{" "}
                          — {subs[0].note[locale]}
                        </Text>
                      )}
                    </View>
                  );
                })
              : savedAIIngredients.map((line, idx) => {
                  const isLast = idx === savedAIIngredients.length - 1;
                  const matched = matchIngredientFromText(line, allIngredients);
                  return (
                    <View
                      key={idx}
                      className={`flex-row items-center gap-2.5 ${
                        isLast ? "" : "pb-2.5 border-b border-border"
                      }`}
                    >
                      {matched ? (
                        <IngredientThumbnail
                          ingredient={matched}
                          ingredientId={matched.id}
                          size="sm"
                        />
                      ) : (
                        <View className="w-8 h-8 rounded-lg bg-surface border border-border/60 items-center justify-center shrink-0">
                          <Ionicons
                            name="restaurant-outline"
                            size={14}
                            color={colors.muted}
                          />
                        </View>
                      )}
                      <Text className="flex-1 text-sm font-medium text-ink leading-5">
                        {line}
                      </Text>
                    </View>
                  );
                })}

            {missingIngredients.length > 0 && (
              <View className="pt-2 border-t border-border">
                <AppButton
                  label={
                    addedMissingFeedback
                      ? translate(locale, "common", "recipe.addedMissing")
                      : translate(locale, "common", "recipe.addMissingBtn")
                  }
                  onPress={handleAddMissingToShopping}
                  icon={
                    addedMissingFeedback
                      ? "checkmark-circle-outline"
                      : "cart-outline"
                  }
                  variant={addedMissingFeedback ? "secondary" : "accent"}
                  size="sm"
                  fullWidth
                />
              </View>
            )}
          </AppCard>
        </FadeInView>

        {/* Built-in Cooking Timer */}
        <FadeInView delay={70}>
          <CookingTimerBar
            externalStart={timerTrigger}
            cookMinutes={prepMinutes}
            recipeTitle={displayTitle}
          />
        </FadeInView>

        {/* Guided Step-by-Step Mode + Finish CTA */}
        <FadeInView delay={100}>
          <AppCard className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-ink">
                {translate(locale, "common", "recipe.stepsTitle")}
              </Text>
              <Badge
                label={`${completedSteps.length}/${steps.length}`}
                variant="primary"
              />
            </View>

            {steps.map((step, idx) => {
              const done = completedSteps.includes(idx);
              const stepTitle = getStepTitle(step);
              const substeps = getStepSubsteps(step);
              const stepMinutes = extractStepDurationMinutes(step);

              return (
                <View
                  key={idx}
                  className={`p-3 rounded-xl border gap-2 ${
                    done
                      ? "bg-primary-soft border-primary/40"
                      : "bg-surface border-border"
                  }`}
                >
                  {/* Main step row: numbered circle badge, bold title, and optional timer chip */}
                  <View className="flex-row items-start justify-between gap-2">
                    <AnimatedPressable
                      onPress={() => toggleStep(idx)}
                      className="flex-1 flex-row items-start gap-3"
                    >
                      <View
                        className={`w-6 h-6 rounded-full items-center justify-center mt-0.5 shrink-0 ${
                          done ? "bg-primary" : "bg-border"
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            done ? "text-on-primary" : "text-ink"
                          }`}
                        >
                          {idx + 1}
                        </Text>
                      </View>
                      <Text
                        className={`flex-1 text-sm leading-5 ${
                          substeps.length > 0 ? "font-bold" : "font-medium"
                        } ${done ? "line-through text-muted" : "text-ink"}`}
                      >
                        {stepTitle}
                      </Text>
                    </AnimatedPressable>

                    {stepMinutes !== null && (
                      <AnimatedPressable
                        onPress={() => handleStartStepTimer(stepMinutes)}
                        className="shrink-0 flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-card border border-primary/30"
                      >
                        <Ionicons
                          name="timer-outline"
                          size={12}
                          color={colors.primary}
                        />
                        <Text className="text-xs font-bold text-primary">
                          ⏱{" "}
                          {translate(locale, "common", "status.minutes", {
                            count: stepMinutes,
                          })}
                        </Text>
                      </AnimatedPressable>
                    )}
                  </View>

                  {/* Calm, indented sub-steps */}
                  {substeps.length > 0 && (
                    <View className="pl-9 gap-1.5">
                      {substeps.map((sub, subIdx) => (
                        <View
                          key={subIdx}
                          className="flex-row items-start gap-2"
                        >
                          <View
                            className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                              done ? "bg-muted/50" : "bg-primary/60"
                            }`}
                          />
                          <Text
                            className={`flex-1 text-xs leading-5 ${
                              done ? "text-muted" : "text-ink"
                            }`}
                          >
                            {sub}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}

            <View className="pt-2 gap-2.5">
              <AppButton
                label={translate(locale, "common", "recipe.finishBtn")}
                onPress={handleOpenFinishModal}
                icon="checkmark-done-outline"
                variant="primary"
                size="lg"
                fullWidth
              />

              {isAIRecipe && (
                <AnimatedPressable
                  onPress={handleConfirmDeleteAIRecipe}
                  accessibilityRole="button"
                  className="flex-row items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-surface border border-danger/35"
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={colors.danger}
                  />
                  <Text className="text-xs font-bold text-danger">
                    {translate(locale, "common", "recipe.deleteBtn")}
                  </Text>
                </AnimatedPressable>
              )}
            </View>
          </AppCard>
        </FadeInView>

        <Text className="text-xs text-muted text-center px-2">
          {translate(locale, "common", "disclaimer")}
        </Text>
      </ScrollView>

      {/* Celebratory Finish Cooking Modal */}
      <BottomSheetModal
        visible={finishModalVisible}
        onClose={() => {
          if (finishCompleted) {
            handleCloseAndReturn();
          } else {
            setFinishModalVisible(false);
          }
        }}
        title={translate(locale, "common", "recipe.finishTitle")}
        subtitle={translate(locale, "common", "recipe.finishSubtitle")}
        maxHeightClassName="max-h-[85%]"
      >
        <ScrollView contentContainerClassName="gap-3.5 pb-4">
          {finishCompleted ? (
            <FadeInView delay={0}>
              <View className="bg-primary-soft border border-primary/40 rounded-2xl p-5 items-center gap-2">
                <View className="w-12 h-12 rounded-full bg-primary items-center justify-center">
                  <Ionicons
                    name="checkmark"
                    size={26}
                    color={colors.onPrimary}
                  />
                </View>
                <Text className="text-base font-extrabold text-primary text-center">
                  {translate(locale, "common", "recipe.finishSuccessTitle")}
                </Text>
                {pantryDeducted && (
                  <Text className="text-xs font-semibold text-ink text-center">
                    ✓ {translate(locale, "common", "recipe.deductSuccess")}
                  </Text>
                )}
              </View>
            </FadeInView>
          ) : (
            <>
              {/* Deduct Pantry Toggle (for built-in recipes with structured ingredient IDs) */}
              {builtinRecipe && (
                <AnimatedPressable
                  onPress={() => {
                    if (!pantryDeducted) setDeductPantry((prev) => !prev);
                  }}
                  className={`flex-row items-center justify-between p-3.5 rounded-xl border gap-3 ${
                    deductPantry || pantryDeducted
                      ? "bg-primary-soft border-primary/40"
                      : "bg-surface border-border"
                  }`}
                >
                  <View className="flex-1 gap-0.5">
                    <Text className="text-sm font-bold text-ink">
                      {translate(locale, "common", "recipe.deductToggle")}
                    </Text>
                    {pantryDeducted && (
                      <Text className="text-xs font-semibold text-success">
                        ✓ {translate(locale, "common", "recipe.deductSuccess")}
                      </Text>
                    )}
                  </View>

                  <View
                    className={`w-6 h-6 rounded-md items-center justify-center border ${
                      deductPantry || pantryDeducted
                        ? "bg-primary border-primary"
                        : "bg-card border-border"
                    }`}
                  >
                    {(deductPantry || pantryDeducted) && (
                      <Ionicons
                        name="checkmark"
                        size={15}
                        color={colors.onPrimary}
                      />
                    )}
                  </View>
                </AnimatedPressable>
              )}

              {/* Photo Preview (when selected) */}
              {photoUri && (
                <View className="gap-2.5">
                  <Image
                    source={{ uri: photoUri }}
                    resizeMode="cover"
                    className="w-full h-48 rounded-2xl border border-border"
                  />
                  <AppButton
                    label={translate(locale, "common", "recipe.shareDish")}
                    onPress={handleShareDishPhoto}
                    icon="share-social-outline"
                    variant="accent"
                    size="md"
                    fullWidth
                  />
                </View>
              )}

              {/* Camera & Gallery Picker Buttons */}
              <View className="flex-row items-center gap-2.5">
                <AppButton
                  label={translate(locale, "common", "recipe.takePhoto")}
                  onPress={() => handlePickPhoto("camera")}
                  icon="camera-outline"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                />
                <AppButton
                  label={translate(locale, "common", "recipe.chooseGallery")}
                  onPress={() => handlePickPhoto("gallery")}
                  icon="images-outline"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                />
              </View>

              {permissionNotice && (
                <Text className="text-xs text-warning text-center">
                  {translate(locale, "common", "recipe.permissionDenied")}
                </Text>
              )}
            </>
          )}

          <AppButton
            label={
              finishCompleted
                ? translate(locale, "common", "recipe.doneBtn")
                : translate(locale, "common", "recipe.finishConfirmBtn")
            }
            onPress={handleCompleteFinish}
            loading={deducting}
            icon="checkmark-circle-outline"
            variant="primary"
            size="lg"
            fullWidth
          />
        </ScrollView>
      </BottomSheetModal>
    </>
  );
}
