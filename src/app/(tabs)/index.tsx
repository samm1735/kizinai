import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import { recommendRecipes } from "../../core/engine/recommender";
import { MealTag, RecipeRecommendation } from "../../core/interfaces/types";
import { DEMO_SEED } from "../../data";
import { getAIProvider } from "../../providers";
import { useAppStore } from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";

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
  const {
    locale,
    weightGoal,
    restrictions,
    dailyBudgetHTG,
    setDailyBudgetHTG,
    t,
  } = useAppStore();
  const { pantry, localPriceMap, loadDemoData } = useKitchenStore();

  const [query, setQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<MealTag[]>([]);
  const [results, setResults] = useState<RecipeRecommendation[]>([]);

  const runSearch = async (
    overrideQuery?: string,
    overrideTags?: MealTag[],
  ) => {
    const activeQuery = overrideQuery ?? query;
    const activeTags = overrideTags ?? selectedTags;
    const ai = getAIProvider();
    const intent = await ai.parseUserQuery(activeQuery, locale);
    const recs = recommendRecipes({
      intent,
      selectedTags: activeTags,
      pantry,
      profile: { weightGoal, restrictions, dailyBudgetHTG },
      localPriceMap,
    });
    setResults(recs);
  };

  useEffect(() => {
    runSearch();
  }, [pantry, locale, weightGoal, restrictions, dailyBudgetHTG, selectedTags]);

  const toggleTag = (tag: MealTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleLoadDemo = async () => {
    setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
    await loadDemoData({
      weightGoal,
      restrictions,
      dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
    });
    const sample = DEMO_SEED.samplePrompts[locale];
    setQuery(sample);
    await runSearch(sample, selectedTags);
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      contentContainerClassName="p-4 gap-4 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      {/* Top Status & Demo Data Bar */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950">
          <Ionicons name="cloud-offline-outline" size={14} color="#1B4332" />
          <Text className="text-xs font-semibold text-brand-primary dark:text-emerald-300">
            {t("common", "status.offlineReady")}
          </Text>
        </View>

        {APP_CONFIG.features.showDemoDataButton && (
          <Pressable
            onPress={handleLoadDemo}
            className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-950 border border-amber-300 dark:border-amber-800"
          >
            <Ionicons name="flash-outline" size={14} color="#b45309" />
            <Text className="text-xs font-bold text-amber-800 dark:text-amber-300">
              {t("common", "actions.loadDemo")}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Hybrid Natural-Language Prompt Box */}
      <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 gap-3">
        <Text className="text-lg font-extrabold text-slate-900 dark:text-white">
          {t("home", "title")}
        </Text>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("home", "promptPlaceholder")}
          placeholderTextColor="#94a3b8"
          multiline
          numberOfLines={3}
          className="bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[76px]"
          textAlignVertical="top"
        />

        <Pressable
          onPress={() => runSearch()}
          className="bg-brand-primary py-3 rounded-xl flex-row items-center justify-center gap-2"
        >
          <Ionicons name="sparkles" size={18} color="#ffffff" />
          <Text className="text-white font-bold text-sm">
            {t("home", "searchBtn")}
          </Text>
        </Pressable>
      </View>

      {/* Quick Preference Chips */}
      <View className="gap-2">
        <Text className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t("home", "quickPrefs")}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {QUICK_PREFS.map((pref) => {
            const active = selectedTags.includes(pref.tag);
            return (
              <Pressable
                key={pref.tag}
                onPress={() => toggleTag(pref.tag)}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? "bg-brand-primary border-brand-primary"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? "text-white" : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {t("home", pref.i18nKey)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Ranked Recipe Cards */}
      <View className="gap-3">
        <Text className="text-base font-extrabold text-slate-900 dark:text-white">
          {t("home", "resultsTitle")} ({results.length})
        </Text>

        {results.map((rec) => {
          const allAvailable = rec.missingIngredientIds.length === 0;
          return (
            <Pressable
              key={rec.recipe.id}
              onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: rec.recipe.id } })}
              className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 gap-2.5"
            >
              <View className="flex-row items-start justify-between gap-2">
                <Text className="flex-1 text-base font-bold text-slate-900 dark:text-white">
                  {rec.recipe.title[locale]}
                </Text>
                <View className="px-2.5 py-1 rounded-lg bg-brand-surface dark:bg-emerald-950">
                  <Text className="text-xs font-extrabold text-brand-primary dark:text-emerald-300">
                    ~{rec.estimatedCostHTG} {APP_CONFIG.currency.code}
                  </Text>
                </View>
              </View>

              <Text className="text-xs text-slate-600 dark:text-slate-300">
                {rec.recipe.description[locale]}
              </Text>

              <View className="flex-row flex-wrap items-center gap-2">
                <View
                  className={`px-2.5 py-1 rounded-full ${
                    allAvailable
                      ? "bg-emerald-100 dark:bg-emerald-950"
                      : "bg-amber-100 dark:bg-amber-950"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      allAvailable
                        ? "text-emerald-800 dark:text-emerald-300"
                        : "text-amber-800 dark:text-amber-300"
                    }`}
                  >
                    {allAvailable
                      ? t("home", "allAvailable")
                      : t("home", "missingCount", {
                          count: rec.missingIngredientIds.length,
                        })}
                  </Text>
                </View>

                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  ⏱{" "}
                  {t("common", "status.minutes", {
                    count: rec.recipe.prepMinutes,
                  })}
                </Text>
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  • {rec.recipe.caloriesPerServing} kcal •{" "}
                  {rec.recipe.proteinGrams}g P
                </Text>
              </View>

              <View className="bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl">
                <Text className="text-xs text-slate-700 dark:text-slate-300">
                  <Text className="font-bold">{t("home", "whyMatch")}: </Text>
                  {rec.explanation[locale]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
