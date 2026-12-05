import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, ScrollView, Text, View } from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { FadeInView } from "../../components/FadeInView";
import {
  AppButton,
  AppCard,
  Badge,
  BottomSheetModal,
  EmptyStateCard,
  RecipeCover,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { estimateDailyCalories } from "../../core/engine/nutrition";
import {
  estimateRecipeCostHTG,
  isRecipeSafeForProfile,
} from "../../core/engine/recommender";
import { MealPlanEntry, MealType, Recipe } from "../../core/interfaces/types";
import { RECIPE_BY_ID, RECIPES } from "../../data";
import { translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const DAY_OPTIONS = [3, 7] as const;
const SLOT_ORDER: Record<MealType, number> = {
  breakfast: 0,
  lunch: 1,
  dinner: 2,
  snack: 3,
};

export default function PlannerScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const dailyBudgetHTG = useAppStore((s) => s.dailyBudgetHTG);

  const mealPlan = useKitchenStore((s) => s.mealPlan);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const generateAndSavePlan = useKitchenStore((s) => s.generateAndSavePlan);
  const swapMealInPlan = useKitchenStore((s) => s.swapMealInPlan);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const householdSize = user?.householdSize ?? 1;
  const calorieTarget = useMemo(
    () =>
      estimateDailyCalories(
        user ? { ...user, weightGoal } : null,
      ),
    [user, weightGoal],
  );

  const initialDays = useMemo(() => {
    if (mealPlan.length === 0) return APP_CONFIG.defaults.defaultPlanDays;
    const uniqueDays = new Set(mealPlan.map((entry) => entry.dayIndex)).size;
    return uniqueDays === 3 ? 3 : 7;
  }, [mealPlan]);

  const [selectedDays, setSelectedDays] = useState<number>(initialDays);
  const [generating, setGenerating] = useState(false);
  const [swapTarget, setSwapTarget] = useState<MealPlanEntry | null>(null);

  const groupedDays = useMemo(() => {
    const map = new Map<number, MealPlanEntry[]>();
    for (const entry of mealPlan) {
      const list = map.get(entry.dayIndex) ?? [];
      list.push(entry);
      map.set(entry.dayIndex, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a - b)
      .map(([dayIndex, entries]) => ({
        dayIndex,
        entries: [...entries].sort(
          (a, b) =>
            (SLOT_ORDER[a.mealType] ?? 99) - (SLOT_ORDER[b.mealType] ?? 99),
        ),
      }));
  }, [mealPlan]);

  const { plannedCostHTG, periodBudgetHTG, planDaysCount } = useMemo(() => {
    const daysCount = groupedDays.length > 0 ? groupedDays.length : selectedDays;
    let total = 0;
    for (const entry of mealPlan) {
      const recipe = RECIPE_BY_ID[entry.recipeId];
      if (!recipe) continue;
      total += estimateRecipeCostHTG(recipe, localPriceMap, entry.servings);
    }
    return {
      plannedCostHTG: Math.round(total),
      periodBudgetHTG: Math.round(dailyBudgetHTG * daysCount),
      planDaysCount: daysCount,
    };
  }, [groupedDays.length, selectedDays, mealPlan, localPriceMap, dailyBudgetHTG]);

  const isOverBudget = plannedCostHTG > periodBudgetHTG;
  const budgetRatio =
    periodBudgetHTG > 0
      ? Math.min(1, plannedCostHTG / periodBudgetHTG)
      : 0;

  const safeAlternatives = useMemo<Recipe[]>(() => {
    if (!swapTarget) return [];
    const safe = RECIPES.filter(
      (recipe) =>
        recipe.id !== swapTarget.recipeId &&
        isRecipeSafeForProfile(recipe, restrictions),
    );
    return safe.sort((a, b) => {
      const aMatchesSlot = a.mealTypes.includes(swapTarget.mealType) ? 1 : 0;
      const bMatchesSlot = b.mealTypes.includes(swapTarget.mealType) ? 1 : 0;
      return bMatchesSlot - aMatchesSlot;
    });
  }, [swapTarget, restrictions]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      await generateAndSavePlan(
        selectedDays,
        {
          weightGoal,
          restrictions,
          dailyBudgetHTG,
        },
        householdSize,
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectSwap = async (newRecipeId: string) => {
    if (!swapTarget) return;
    await swapMealInPlan(swapTarget.id, newRecipeId);
    setSwapTarget(null);
  };

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-10"
      >
        {/* Top Summary Card */}
        <FadeInView delay={0}>
          <AppCard className="gap-3.5">
            <View className="gap-2">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-lg font-extrabold text-ink">
                  {translate(locale, "planner", "title")}
                </Text>

                <Badge
                  label={translate(locale, "onboarding", `goals.${weightGoal}`)}
                  icon="fitness-outline"
                  variant="primary"
                />
              </View>

              <View className="flex-row flex-wrap items-center gap-2">
                <Badge
                  label={translate(locale, "planner", "householdBadge", {
                    count: householdSize,
                  })}
                  icon="people-outline"
                  variant="neutral"
                />
                {calorieTarget !== null && (
                  <Badge
                    label={translate(locale, "planner", "calorieTarget", {
                      kcal: calorieTarget,
                    })}
                    icon="flame-outline"
                    variant="accent"
                  />
                )}
              </View>
            </View>

            {/* 3-day / 7-day Pill Toggle */}
            <View className="flex-row bg-surface p-1 rounded-xl border border-border gap-1">
              {DAY_OPTIONS.map((days) => {
                const active = selectedDays === days;
                return (
                  <AnimatedPressable
                    key={days}
                    onPress={() => setSelectedDays(days)}
                    className={`flex-1 py-2 rounded-lg items-center ${
                      active ? "bg-card border border-border" : ""
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? "text-primary" : "text-muted"
                      }`}
                    >
                      {translate(locale, "planner", "daysOption", { days })}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>

            {/* Weekly HTG Planned vs Budget Summary Strip */}
            {mealPlan.length > 0 && (
              <View className="p-3 rounded-xl bg-surface border border-border gap-2">
                <View className="flex-row items-center justify-between gap-2">
                  <View>
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "planner", "plannedCostLabel")}
                    </Text>
                    <Text className="text-base font-extrabold text-ink">
                      ~{plannedCostHTG} {APP_CONFIG.currency.code}
                    </Text>
                  </View>

                  <View className="items-end">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "planner", "periodBudgetLabel", {
                        days: planDaysCount,
                      })}
                    </Text>
                    <Text className="text-sm font-extrabold text-primary">
                      {periodBudgetHTG} {APP_CONFIG.currency.code}
                    </Text>
                  </View>
                </View>

                <View className="h-1.5 rounded-full bg-border overflow-hidden">
                  <View
                    className={`h-full rounded-full ${
                      isOverBudget ? "bg-accent" : "bg-primary"
                    }`}
                    style={{ width: `${Math.round(budgetRatio * 100)}%` }}
                  />
                </View>

                <View className="flex-row items-center justify-end">
                  <Badge
                    label={translate(
                      locale,
                      "planner",
                      isOverBudget ? "overBudget" : "withinBudget",
                    )}
                    variant={isOverBudget ? "warning" : "success"}
                  />
                </View>
              </View>
            )}

            {/* Primary Generate Plan Button */}
            <AppButton
              label={translate(locale, "planner", "generateBtn", {
                days: selectedDays,
              })}
              onPress={handleGenerate}
              loading={generating}
              icon="calendar-outline"
              variant="primary"
              size="md"
              fullWidth
            />
          </AppCard>
        </FadeInView>

        {/* Subtle Non-Medical Disclaimer Banner */}
        <FadeInView delay={40}>
          <View className="flex-row items-start gap-2 px-3.5 py-2.5 rounded-xl bg-surface border border-border">
            <Ionicons
              name="information-circle-outline"
              size={16}
              color={colors.muted}
              style={{ marginTop: 1 }}
            />
            <Text className="flex-1 text-xs text-muted leading-4">
              {translate(locale, "common", "disclaimer")}
            </Text>
          </View>
        </FadeInView>

        {/* Meal Plan Grouped by Day or Empty State */}
        {groupedDays.length === 0 ? (
          <FadeInView delay={80}>
            <EmptyStateCard
              icon="restaurant-outline"
              title={translate(locale, "planner", "emptyTitle")}
              description={translate(locale, "planner", "emptyBody")}
            />
          </FadeInView>
        ) : (
          <FadeInView delay={80}>
            <View className="gap-5">
              {groupedDays.map(({ dayIndex, entries }) => (
                <View key={dayIndex} className="gap-2.5">
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-muted px-1">
                    {translate(locale, "planner", "dayLabel", {
                      day: dayIndex + 1,
                    })}
                  </Text>

                  {entries.map((entry) => {
                    const recipe = RECIPE_BY_ID[entry.recipeId];
                    if (!recipe) return null;

                    return (
                      <AppCard
                        key={entry.id}
                        padded={false}
                        className="flex-row items-center overflow-hidden"
                      >
                        <AnimatedPressable
                          onPress={() =>
                            router.push({
                              pathname: "/recipe/[id]",
                              params: { id: recipe.id },
                            })
                          }
                          className="flex-1 p-3.5 flex-row items-center gap-3"
                        >
                          <RecipeCover recipe={recipe} size="sm" />

                          <View className="flex-1 gap-0.5">
                            <Text className="text-[11px] font-bold uppercase tracking-wide text-primary">
                              {translate(locale, "planner", entry.mealType)}
                            </Text>
                            <Text
                              numberOfLines={2}
                              className="text-sm font-bold text-ink leading-5"
                            >
                              {recipe.title[locale]}
                            </Text>
                            <View className="flex-row items-center gap-1 pt-0.5">
                              <Ionicons
                                name="time-outline"
                                size={12}
                                color={colors.muted}
                              />
                              <Text className="text-xs text-muted">
                                {translate(locale, "common", "status.minutes", {
                                  count: recipe.prepMinutes,
                                })}
                              </Text>
                            </View>
                          </View>
                        </AnimatedPressable>

                        <View className="pr-3">
                          <AppButton
                            label={translate(locale, "planner", "swap")}
                            onPress={() => setSwapTarget(entry)}
                            icon="swap-horizontal-outline"
                            variant="secondary"
                            size="sm"
                          />
                        </View>
                      </AppCard>
                    );
                  })}
                </View>
              ))}
            </View>
          </FadeInView>
        )}
      </ScrollView>

      {/* Modal: Swap Meal with Safe Alternatives */}
      <BottomSheetModal
        visible={swapTarget !== null}
        onClose={() => setSwapTarget(null)}
        title={translate(locale, "planner", "swapMeal")}
        subtitle={translate(locale, "planner", "swapSubtitle")}
        maxHeightClassName="max-h-[78%]"
      >
        <FlatList
          data={safeAlternatives}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={() => <View className="h-2.5" />}
          contentContainerStyle={{ paddingBottom: 16 }}
          ListEmptyComponent={
            <Text className="text-sm text-center text-muted py-8">
              {translate(locale, "planner", "noAlternatives")}
            </Text>
          }
          renderItem={({ item: recipe }) => (
            <AnimatedPressable
              onPress={() => handleSelectSwap(recipe.id)}
              className="p-3 rounded-xl bg-surface border border-border flex-row items-center gap-3"
            >
              <RecipeCover recipe={recipe} size="sm" />
              <View className="flex-1 gap-1">
                <Text className="text-sm font-bold text-ink">
                  {recipe.title[locale]}
                </Text>
                <View className="flex-row items-center gap-1">
                  <Ionicons
                    name="time-outline"
                    size={13}
                    color={colors.muted}
                  />
                  <Text className="text-xs text-muted">
                    {translate(locale, "common", "status.minutes", {
                      count: recipe.prepMinutes,
                    })}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </AnimatedPressable>
          )}
        />
      </BottomSheetModal>
    </View>
  );
}
