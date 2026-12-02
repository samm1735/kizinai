import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { FadeInView } from "../../components/FadeInView";
import { AppButton, AppCard, Badge, RecipeCover } from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { recommendRecipes } from "../../core/engine/recommender";
import { MealTag, RecipeRecommendation } from "../../core/interfaces/types";
import { DEMO_SEED } from "../../data";
import { translate } from "../../i18n";
import { getAIProvider } from "../../providers";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const QUICK_PREFS: Array<{ tag: MealTag; i18nKey: string }> = [
  { tag: "filling", i18nKey: "prefs.filling" },
  { tag: "light", i18nKey: "prefs.light" },
  { tag: "high_protein", i18nKey: "prefs.highProtein" },
  { tag: "low_cal", i18nKey: "prefs.lowCal" },
  { tag: "energizing", i18nKey: "prefs.energizing" },
  { tag: "easy_digest", i18nKey: "prefs.easyDigest" },
  { tag: "quick", i18nKey: "prefs.quick" },
  { tag: "budget", i18nKey: "prefs.budget" },
];

export default function HomeScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const dailyBudgetHTG = useAppStore((s) => s.dailyBudgetHTG);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);

  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "";

  const [query, setQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<MealTag[]>([]);
  const [results, setResults] = useState<RecipeRecommendation[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const computeRecommendations = useCallback(
    async (activeQuery: string, activeTags: MealTag[]) => {
      const ai = getAIProvider();
      const intent = await ai.parseUserQuery(activeQuery, locale);
      return recommendRecipes({
        intent,
        selectedTags: activeTags,
        pantry,
        profile: { weightGoal, restrictions, dailyBudgetHTG },
        localPriceMap,
      });
    },
    [locale, pantry, weightGoal, restrictions, dailyBudgetHTG, localPriceMap],
  );

  const runSearch = async (
    overrideQuery?: string,
    overrideTags?: MealTag[],
  ) => {
    const activeQuery = overrideQuery ?? query;
    const activeTags = overrideTags ?? selectedTags;
    const recs = await computeRecommendations(activeQuery, activeTags);
    setResults(recs);
  };

  useEffect(() => {
    setQuery((prev) => {
      if (
        prev === DEMO_SEED.samplePrompts.ht ||
        prev === DEMO_SEED.samplePrompts.fr
      ) {
        return DEMO_SEED.samplePrompts[locale];
      }
      return prev;
    });
  }, [locale]);

  useEffect(() => {
    let cancelled = false;
    computeRecommendations(query, selectedTags)
      .then((recs) => {
        if (!cancelled) {
          setResults(recs);
        }
      })
      .catch(() => {
        // Offline recommender fallback is local; ignore transient cancellation
      });
    return () => {
      cancelled = true;
    };
  }, [
    pantry,
    localPriceMap,
    locale,
    weightGoal,
    restrictions,
    dailyBudgetHTG,
    selectedTags,
    computeRecommendations,
  ]);

  const toggleTag = (tag: MealTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleLoadDemo = async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
      await loadDemoData(
        {
          weightGoal,
          restrictions,
          dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
        },
        user?.householdSize,
      );
      const sample = DEMO_SEED.samplePrompts[locale];
      setQuery(sample);
      const recs = await computeRecommendations(sample, selectedTags);
      setResults(recs);
    } finally {
      setLoadingDemo(false);
    }
  };

  const renderRecipeCard = (rec: RecipeRecommendation, isCarousel: boolean) => {
    const allAvailable = rec.missingIngredientIds.length === 0;
    return (
      <AppCard
        key={rec.recipe.id}
        onPress={() =>
          router.push({
            pathname: "/recipe/[id]",
            params: { id: rec.recipe.id },
          })
        }
        className={`gap-3 ${isCarousel ? "w-64" : "w-full"}`}
      >
        {/* Fact 1: Culinary Cover + HTG Price Badge */}
        <View className="flex-row items-start justify-between gap-2">
          <RecipeCover recipe={rec.recipe} size="md" />
          <Badge
            label={`~${rec.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
            variant="primary"
          />
        </View>

        {/* Fact 2: Recipe Title */}
        <Text
          numberOfLines={2}
          className="text-base font-bold text-ink leading-5 min-h-[40px]"
        >
          {rec.recipe.title[locale]}
        </Text>

        {/* Fact 3: Prep Time + Pantry Match */}
        <View className="flex-row items-center justify-between gap-2 pt-1 border-t border-border">
          <View className="flex-row items-center gap-1">
            <Ionicons name="time-outline" size={13} color={colors.muted} />
            <Text className="text-xs font-medium text-muted">
              {translate(locale, "common", "status.minutes", {
                count: rec.recipe.prepMinutes,
              })}
            </Text>
          </View>

          <Badge
            label={
              allAvailable
                ? translate(locale, "home", "allAvailable")
                : translate(locale, "home", "missingCount", {
                    count: rec.missingIngredientIds.length,
                  })
            }
            variant={allAvailable ? "success" : "warning"}
          />
        </View>
      </AppCard>
    );
  };

  return (
    <ScrollView
      className="flex-1 bg-canvas"
      contentContainerClassName="pt-4 pb-10 gap-5"
      keyboardShouldPersistTaps="handled"
    >
      {/* Calm Greeting & Single-Line Search Pill */}
      <FadeInView delay={0}>
        <View className="px-4 gap-3.5">
          <View className="gap-0.5">
            <Text className="text-2xl font-extrabold text-ink">
              {firstName
                ? translate(locale, "home", "greetingNamed", {
                    name: firstName,
                  })
                : translate(locale, "home", "greeting")}
            </Text>
            <Text className="text-sm text-muted">
              {translate(locale, "home", "title")}
            </Text>
          </View>

          <View className="bg-surface border border-border rounded-2xl flex-row items-center px-3.5 py-2 gap-2">
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={translate(locale, "home", "promptPlaceholder")}
              placeholderTextColor={colors.muted}
              returnKeyType="search"
              onSubmitEditing={() => runSearch()}
              className="flex-1 text-sm text-ink py-1"
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            )}
            <AnimatedPressable
              onPress={() => runSearch()}
              accessibilityRole="button"
              accessibilityLabel={translate(locale, "home", "searchBtn")}
              className="w-9 h-9 rounded-xl bg-primary items-center justify-center"
            >
              <Ionicons name="search" size={17} color={colors.onPrimary} />
            </AnimatedPressable>
          </View>
        </View>
      </FadeInView>

      {/* Demo Data Banner — ONLY when pantry is empty */}
      {pantry.length === 0 && APP_CONFIG.features.showDemoDataButton && (
        <FadeInView delay={25}>
          <View className="px-4">
            <AppCard className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-bold text-ink">
                  {translate(locale, "home", "demoBannerTitle")}
                </Text>
                <Text className="text-xs text-muted">
                  {translate(locale, "home", "demoBannerSubtitle")}
                </Text>
              </View>
              <AppButton
                label={translate(locale, "common", "actions.loadDemo")}
                onPress={handleLoadDemo}
                loading={loadingDemo}
                icon="flash-outline"
                variant="accent"
                size="sm"
              />
            </AppCard>
          </View>
        </FadeInView>
      )}

      {/* Single-Row Horizontal Quick Preference Chips */}
      <FadeInView delay={40}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="px-4 gap-2"
        >
          {QUICK_PREFS.map((pref) => {
            const active = selectedTags.includes(pref.tag);
            return (
              <AnimatedPressable
                key={pref.tag}
                onPress={() => toggleTag(pref.tag)}
                className={`px-3.5 py-2 rounded-full border ${
                  active ? "bg-primary border-primary" : "bg-card border-border"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? "text-on-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "home", pref.i18nKey)}
                </Text>
              </AnimatedPressable>
            );
          })}
        </ScrollView>
      </FadeInView>

      {/* Ranked Recipe Results: Carousel (default) or Vertical List */}
      <FadeInView delay={80}>
        <View className="gap-3">
          <View className="px-4 flex-row items-center justify-between gap-2">
            <Text className="text-base font-extrabold text-ink">
              {translate(locale, "home", "resultsTitle")} ({results.length})
            </Text>

            {results.length > 0 && (
              <AnimatedPressable
                onPress={() => setShowAll((prev) => !prev)}
                hitSlop={8}
                className="flex-row items-center gap-1 py-1 px-2 rounded-lg"
              >
                <Text className="text-xs font-bold text-primary">
                  {showAll
                    ? translate(locale, "home", "collapseList")
                    : translate(locale, "home", "seeAll")}
                </Text>
                <Ionicons
                  name={showAll ? "albums-outline" : "chevron-forward"}
                  size={14}
                  color={colors.primary}
                />
              </AnimatedPressable>
            )}
          </View>

          {showAll ? (
            <View className="px-4 gap-3">
              {results.map((rec) => renderRecipeCard(rec, false))}
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="px-4 gap-3"
            >
              {results.map((rec) => renderRecipeCard(rec, true))}
            </ScrollView>
          )}
        </View>
      </FadeInView>
    </ScrollView>
  );
}
