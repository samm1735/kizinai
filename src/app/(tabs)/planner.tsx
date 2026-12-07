import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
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

type BudgetInputMode = "total" | "daily";

function formatNumber(val: number, locale: "ht" | "fr"): string {
  const rounded = Math.round(val);
  try {
    return rounded.toLocaleString(locale === "fr" ? "fr-FR" : "en-US");
  } catch {
    return String(rounded);
  }
}

export default function PlannerScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const dailyBudgetHTG = useAppStore((s) => s.dailyBudgetHTG);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);

  const mealPlan = useKitchenStore((s) => s.mealPlan);
  const shoppingList = useKitchenStore((s) => s.shoppingList);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const generateAndSavePlan = useKitchenStore((s) => s.generateAndSavePlan);
  const swapMealInPlan = useKitchenStore((s) => s.swapMealInPlan);
  const optimizePlanForBudget = useKitchenStore(
    (s) => s.optimizePlanForBudget,
  );
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const colors = useThemeColors();

  const householdSize = user?.householdSize ?? 1;
  const calorieTarget = useMemo(
    () => estimateDailyCalories(user ? { ...user, weightGoal } : null),
    [user, weightGoal],
  );

  const initialDays = useMemo(() => {
    if (mealPlan.length === 0) return APP_CONFIG.defaults.defaultPlanDays;
    const uniqueDays = new Set(mealPlan.map((entry) => entry.dayIndex)).size;
    return uniqueDays === 3 ? 3 : 7;
  }, [mealPlan]);

  const [selectedDays, setSelectedDays] = useState<number>(initialDays);
  const [generating, setGenerating] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [alreadyCheapestNotice, setAlreadyCheapestNotice] = useState(false);
  const [swapTarget, setSwapTarget] = useState<MealPlanEntry | null>(null);

  // Editable Budget Modal state
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [budgetMode, setBudgetMode] = useState<BudgetInputMode>("total");
  const [budgetDraft, setBudgetDraft] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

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

  const {
    fullMealValueHTG,
    outOfPocketHTG,
    pantrySavedHTG,
    periodBudgetHTG,
    activeBudgetDays,
  } = useMemo(() => {
    const daysCount =
      groupedDays.length > 0 ? groupedDays.length : selectedDays;
    let mealValueTotal = 0;
    for (const entry of mealPlan) {
      const recipe = RECIPE_BY_ID[entry.recipeId];
      if (!recipe) continue;
      mealValueTotal += estimateRecipeCostHTG(
        recipe,
        localPriceMap,
        entry.servings,
        selectedDepartment,
      );
    }
    const shoppingOutOfPocket =
      mealPlan.length > 0
        ? shoppingList.reduce((sum, item) => sum + item.estimatedCostHTG, 0)
        : 0;
    const roundedFullValue = Math.round(mealValueTotal);
    const roundedOutOfPocket = Math.round(shoppingOutOfPocket);
    return {
      fullMealValueHTG: roundedFullValue,
      outOfPocketHTG: roundedOutOfPocket,
      pantrySavedHTG: Math.max(0, roundedFullValue - roundedOutOfPocket),
      periodBudgetHTG: Math.round(dailyBudgetHTG * daysCount),
      activeBudgetDays: daysCount,
    };
  }, [
    groupedDays.length,
    selectedDays,
    mealPlan,
    shoppingList,
    localPriceMap,
    selectedDepartment,
    dailyBudgetHTG,
  ]);

  const rawBudgetRatio =
    periodBudgetHTG > 0 ? outOfPocketHTG / periodBudgetHTG : 0;
  const clampedProgressPct = Math.round(Math.min(1, rawBudgetRatio) * 100);
  const isOverBudget = mealPlan.length > 0 && outOfPocketHTG > periodBudgetHTG;
  const overrunHTG = Math.max(0, outOfPocketHTG - periodBudgetHTG);
  const progressBarColorClass =
    rawBudgetRatio > 1.0
      ? "bg-danger"
      : rawBudgetRatio > 0.8
        ? "bg-warning"
        : "bg-primary";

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
      if (bMatchesSlot !== aMatchesSlot) return bMatchesSlot - aMatchesSlot;
      return (
        estimateRecipeCostHTG(
          a,
          localPriceMap,
          swapTarget.servings,
          selectedDepartment,
        ) -
        estimateRecipeCostHTG(
          b,
          localPriceMap,
          swapTarget.servings,
          selectedDepartment,
        )
      );
    });
  }, [swapTarget, restrictions, localPriceMap, selectedDepartment]);

  const openBudgetModal = () => {
    setBudgetMode("total");
    setBudgetDraft(String(Math.round(dailyBudgetHTG * activeBudgetDays)));
    setBudgetModalVisible(true);
  };

  const handleSwitchBudgetMode = (nextMode: BudgetInputMode) => {
    if (nextMode === budgetMode) return;
    const parsed = Number(budgetDraft.replace(",", ".").trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      if (nextMode === "daily") {
        setBudgetDraft(
          String(Math.max(50, Math.round(parsed / activeBudgetDays))),
        );
      } else {
        setBudgetDraft(String(Math.round(parsed * activeBudgetDays)));
      }
    } else {
      setBudgetDraft(
        nextMode === "daily"
          ? String(dailyBudgetHTG)
          : String(Math.round(dailyBudgetHTG * activeBudgetDays)),
      );
    }
    setBudgetMode(nextMode);
  };

  const parsedBudgetDraft = Number(budgetDraft.replace(",", ".").trim());
  const hasValidBudgetDraft =
    Number.isFinite(parsedBudgetDraft) && parsedBudgetDraft >= 50;
  const previewDailyHTG = hasValidBudgetDraft
    ? budgetMode === "total"
      ? Math.max(50, Math.round(parsedBudgetDraft / activeBudgetDays))
      : Math.round(parsedBudgetDraft)
    : dailyBudgetHTG;
  const previewTotalHTG = hasValidBudgetDraft
    ? budgetMode === "total"
      ? Math.round(parsedBudgetDraft)
      : Math.round(parsedBudgetDraft * activeBudgetDays)
    : periodBudgetHTG;

  const handleSaveBudget = async () => {
    if (!hasValidBudgetDraft || savingBudget) return;
    setSavingBudget(true);
    try {
      const nextDaily =
        budgetMode === "total"
          ? Math.max(50, Math.round(parsedBudgetDraft / activeBudgetDays))
          : Math.max(50, Math.round(parsedBudgetDraft));
      setDailyBudgetHTG(nextDaily);
      setAlreadyCheapestNotice(false);
      if (user) {
        await updateProfile({ dailyBudgetHTG: nextDaily });
      }
      setBudgetModalVisible(false);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setAlreadyCheapestNotice(false);
    try {
      const targetTotal = Math.round(dailyBudgetHTG * selectedDays);
      await generateAndSavePlan(
        selectedDays,
        {
          weightGoal,
          restrictions,
          dailyBudgetHTG,
        },
        householdSize,
        targetTotal,
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleOptimizeForBudget = async () => {
    if (optimizing || mealPlan.length === 0) return;
    setOptimizing(true);
    try {
      const result = await optimizePlanForBudget(
        activeBudgetDays,
        periodBudgetHTG,
        {
          weightGoal,
          restrictions,
          dailyBudgetHTG,
        },
      );
      setAlreadyCheapestNotice(!result.fitsBudget);
    } finally {
      setOptimizing(false);
    }
  };

  const handleSelectSwap = async (newRecipeId: string) => {
    if (!swapTarget) return;
    setAlreadyCheapestNotice(false);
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
                    onPress={() => {
                      setSelectedDays(days);
                      setAlreadyCheapestNotice(false);
                    }}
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

            {/* Tappable Editable Budget Row */}
            <AnimatedPressable
              onPress={openBudgetModal}
              accessibilityRole="button"
              className="flex-row items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-primary-soft border border-primary/20"
            >
              <View className="flex-row items-center gap-2.5 flex-1">
                <View className="w-8 h-8 rounded-full bg-primary items-center justify-center shrink-0">
                  <Ionicons
                    name="wallet-outline"
                    size={15}
                    color={colors.onPrimary}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    {translate(locale, "planner", "myBudgetLabel")}
                  </Text>
                  <Text className="text-sm font-extrabold text-primary">
                    {formatNumber(periodBudgetHTG, locale)}{" "}
                    {APP_CONFIG.currency.code} /{" "}
                    {translate(locale, "planner", "daysOption", {
                      days: activeBudgetDays,
                    })}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text className="text-xs font-semibold text-muted">
                  ~{formatNumber(dailyBudgetHTG, locale)}{" "}
                  {translate(locale, "planner", "perDayShort", {
                    currency: APP_CONFIG.currency.code,
                  })}
                </Text>
                <View className="w-7 h-7 rounded-full bg-card border border-primary/25 items-center justify-center">
                  <Ionicons
                    name="pencil-outline"
                    size={13}
                    color={colors.primary}
                  />
                </View>
              </View>
            </AnimatedPressable>

            {/* Out-of-Pocket Shopping Cost vs Budget Progress Bar */}
            {mealPlan.length > 0 && (
              <View className="p-3.5 rounded-xl bg-surface border border-border gap-2.5">
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "planner", "outOfPocketLabel")}
                    </Text>
                    <Text
                      className={`text-lg font-extrabold mt-0.5 ${
                        isOverBudget ? "text-danger" : "text-ink"
                      }`}
                    >
                      ~{formatNumber(outOfPocketHTG, locale)}{" "}
                      {APP_CONFIG.currency.code}
                    </Text>
                  </View>

                  <View className="items-end">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "planner", "fullMealValueLabel")}
                    </Text>
                    <Text className="text-sm font-bold text-muted mt-0.5">
                      ~{formatNumber(fullMealValueHTG, locale)}{" "}
                      {APP_CONFIG.currency.code}
                    </Text>
                  </View>
                </View>

                {/* 3-State Budget Progress Bar (Navy <= 80%, Amber 80-100%, Red > 100%) */}
                <View className="h-2.5 rounded-full bg-card border border-border/60 overflow-hidden">
                  <View
                    className={`h-full rounded-full ${progressBarColorClass}`}
                    style={{ width: `${clampedProgressPct}%` }}
                  />
                </View>

                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  {pantrySavedHTG > 0 ? (
                    <Badge
                      label={translate(locale, "planner", "pantrySavedBadge", {
                        saved: formatNumber(pantrySavedHTG, locale),
                        currency: APP_CONFIG.currency.code,
                      })}
                      icon="basket-outline"
                      variant="success"
                    />
                  ) : (
                    <View />
                  )}

                  <Badge
                    label={translate(
                      locale,
                      "planner",
                      isOverBudget
                        ? "overBudget"
                        : rawBudgetRatio > 0.8
                          ? "closeToBudget"
                          : "withinBudget",
                    )}
                    variant={
                      isOverBudget
                        ? "warning"
                        : rawBudgetRatio > 0.8
                          ? "accent"
                          : "success"
                    }
                  />
                </View>

                {/* Live Over-Budget Alert Banner + 1-Tap Optimizer */}
                {isOverBudget && (
                  <View className="bg-danger/10 border border-danger/30 rounded-xl p-3 gap-2.5 mt-0.5">
                    <View className="gap-0.5">
                      <Text className="text-xs font-extrabold text-danger">
                        {translate(locale, "planner", "overBudgetAlert", {
                          overrun: formatNumber(overrunHTG, locale),
                          currency: APP_CONFIG.currency.code,
                        })}
                      </Text>
                      {alreadyCheapestNotice && (
                        <Text className="text-xs text-muted leading-4">
                          {translate(locale, "planner", "alreadyCheapestNote")}
                        </Text>
                      )}
                    </View>

                    <AppButton
                      label={translate(locale, "planner", "optimizeBudgetBtn")}
                      onPress={handleOptimizeForBudget}
                      loading={optimizing}
                      icon="sparkles-outline"
                      variant="primary"
                      size="sm"
                      fullWidth
                    />
                  </View>
                )}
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
                    const entryCost = estimateRecipeCostHTG(
                      recipe,
                      localPriceMap,
                      entry.servings,
                      selectedDepartment,
                    );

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
                            <View className="flex-row items-center gap-2 pt-0.5">
                              <View className="flex-row items-center gap-1">
                                <Ionicons
                                  name="time-outline"
                                  size={12}
                                  color={colors.muted}
                                />
                                <Text className="text-xs text-muted">
                                  {translate(
                                    locale,
                                    "common",
                                    "status.minutes",
                                    {
                                      count: recipe.prepMinutes,
                                    },
                                  )}
                                </Text>
                              </View>
                              <Text className="text-xs font-semibold text-muted">
                                • ~{entryCost} {APP_CONFIG.currency.code}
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

      {/* Modal: Edit Planner Budget (Total for 3/7 Days OR Per Day) */}
      <BottomSheetModal
        visible={budgetModalVisible}
        onClose={() => setBudgetModalVisible(false)}
        title={translate(locale, "planner", "editBudgetTitle")}
        subtitle={translate(locale, "planner", "editBudgetSubtitle", {
          days: activeBudgetDays,
        })}
      >
        <View className="gap-4 pb-2">
          {/* Mode Toggle: Total for X days vs Per Day */}
          <View className="flex-row bg-surface p-1 rounded-xl border border-border gap-1">
            <AnimatedPressable
              onPress={() => handleSwitchBudgetMode("total")}
              className={`flex-1 py-2.5 rounded-lg items-center ${
                budgetMode === "total" ? "bg-primary" : "bg-transparent"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  budgetMode === "total" ? "text-on-primary" : "text-muted"
                }`}
              >
                {translate(locale, "planner", "budgetModeTotal", {
                  days: activeBudgetDays,
                })}
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => handleSwitchBudgetMode("daily")}
              className={`flex-1 py-2.5 rounded-lg items-center ${
                budgetMode === "daily" ? "bg-primary" : "bg-transparent"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  budgetMode === "daily" ? "text-on-primary" : "text-muted"
                }`}
              >
                {translate(locale, "planner", "budgetModeDaily")}
              </Text>
            </AnimatedPressable>
          </View>

          {/* Numeric HTG Input */}
          <View className="gap-1.5">
            <View className="flex-row items-center bg-surface rounded-xl border border-border px-3.5">
              <TextInput
                value={budgetDraft}
                onChangeText={setBudgetDraft}
                keyboardType="numeric"
                placeholder="1500"
                placeholderTextColor={colors.muted}
                autoFocus
                onSubmitEditing={handleSaveBudget}
                className="flex-1 py-3 text-lg font-extrabold text-ink"
              />
              <Text className="text-sm font-bold text-muted">
                {APP_CONFIG.currency.code}
              </Text>
            </View>

            {/* Live Cross-Conversion Preview */}
            <View className="flex-row items-center justify-between px-3 py-2 rounded-xl bg-primary-soft border border-primary/20">
              <Text className="text-xs font-semibold text-ink">
                {budgetMode === "total"
                  ? translate(locale, "planner", "dailyBudget")
                  : translate(locale, "planner", "periodBudgetLabel", {
                      days: activeBudgetDays,
                    })}
              </Text>
              <Text className="text-xs font-extrabold text-primary">
                {budgetMode === "total"
                  ? `~${formatNumber(previewDailyHTG, locale)} ${translate(
                      locale,
                      "planner",
                      "perDayShort",
                      { currency: APP_CONFIG.currency.code },
                    )}`
                  : `${formatNumber(previewTotalHTG, locale)} ${APP_CONFIG.currency.code}`}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2.5 pt-1">
            <AppButton
              label={translate(locale, "common", "actions.cancel")}
              onPress={() => setBudgetModalVisible(false)}
              variant="secondary"
              size="md"
              className="flex-1"
            />
            <AppButton
              label={translate(locale, "common", "actions.save")}
              onPress={handleSaveBudget}
              loading={savingBudget}
              disabled={!hasValidBudgetDraft || savingBudget}
              variant="primary"
              size="md"
              className="flex-1"
            />
          </View>
        </View>
      </BottomSheetModal>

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
          renderItem={({ item: recipe }) => {
            const altCost = swapTarget
              ? estimateRecipeCostHTG(
                  recipe,
                  localPriceMap,
                  swapTarget.servings,
                  selectedDepartment,
                )
              : estimateRecipeCostHTG(
                  recipe,
                  localPriceMap,
                  undefined,
                  selectedDepartment,
                );
            return (
              <AnimatedPressable
                onPress={() => handleSelectSwap(recipe.id)}
                className="p-3 rounded-xl bg-surface border border-border flex-row items-center gap-3"
              >
                <RecipeCover recipe={recipe} size="sm" />
                <View className="flex-1 gap-1">
                  <Text className="text-sm font-bold text-ink">
                    {recipe.title[locale]}
                  </Text>
                  <View className="flex-row items-center gap-2">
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
                    <Text className="text-xs font-bold text-primary">
                      ~{altCost} {APP_CONFIG.currency.code}
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.muted}
                />
              </AnimatedPressable>
            );
          }}
        />
      </BottomSheetModal>
    </View>
  );
}
