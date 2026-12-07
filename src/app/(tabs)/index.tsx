import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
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
  IngredientThumbnail,
  RecipeCover,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import {
  matchIngredientFromText,
  normalizeIngredientMatchText,
} from "../../core/engine/ingredientMatcher";
import {
  computeProposalHash,
  isDuplicateProposal,
} from "../../core/engine/proposalHash";
import {
  findClosestRecipeSuggestions,
  recommendRecipes,
} from "../../core/engine/recommender";
import {
  AIConversationTurn,
  AIErrorCode,
  AIProviderError,
  PantryItemPromptSummary,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  MealTag,
  RecipeRecommendation,
  SavedAIRecipe,
} from "../../core/interfaces/types";
import { DEMO_SEED, RECIPES } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { getAIProvider } from "../../providers";
import { OFFLINE_SMART_COMPOSER_NAME } from "../../providers/hybridAI/OfflineSmartComposer";
import { GEMMA_LOCAL_PROVIDER_NAME } from "../../providers/localAI/GemmaLocalProvider";
import { savedAIRecipeToCoverRecipe } from "../../providers/media/mediaResolver";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  customToIngredient,
  getAllIngredients,
  useKitchenStore,
} from "../../store/useKitchenStore";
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
  const favoriteRecipeIds = useAppStore((s) => s.favoriteRecipeIds);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);

  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const savedAIRecipes = useKitchenStore((s) => s.savedAIRecipes);
  const saveAIRecipe = useKitchenStore((s) => s.saveAIRecipe);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "";

  const [query, setQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<MealTag[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlySavedAI, setOnlySavedAI] = useState(false);
  const [results, setResults] = useState<RecipeRecommendation[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // Guided AI Sheet state
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [aiPromptDraft, setAiPromptDraft] = useState("");
  const [aiUsePantryOnly, setAiUsePantryOnly] = useState(true);
  const [aiFollowUpDraft, setAiFollowUpDraft] = useState("");
  const [aiConversationHistory, setAiConversationHistory] = useState<
    AIConversationTurn[]
  >([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiProposal, setAiProposal] = useState<AICustomMealProposal | null>(
    null,
  );
  const [aiErrorCode, setAiErrorCode] = useState<AIErrorCode | null>(null);
  const [savingProposal, setSavingProposal] = useState(false);
  const [justSavedHash, setJustSavedHash] = useState<string | null>(null);
  const isSavingRef = useRef(false);

  const trimmedQuery = query.trim();

  const allIngredients = useMemo(
    () => getAllIngredients(customIngredients, ingredientOverrides),
    [customIngredients, ingredientOverrides],
  );

  const matchedCustomQueryIngredient = useMemo(() => {
    if (!trimmedQuery || customIngredients.length === 0) return undefined;
    const normQ = normalizeIngredientMatchText(trimmedQuery);
    if (!normQ) return undefined;
    const customAsIngredients = customIngredients.map(customToIngredient);
    const direct = customAsIngredients.find((ing) => {
      const normName = normalizeIngredientMatchText(ing.name.ht);
      return (
        normName.includes(normQ) ||
        (normName.length >= 3 && normQ.includes(normName))
      );
    });
    return direct ?? matchIngredientFromText(trimmedQuery, customAsIngredients);
  }, [trimmedQuery, customIngredients]);

  const isMatchedCustomInPantry = useMemo(
    () =>
      matchedCustomQueryIngredient
        ? pantry.some(
            (item) => item.ingredientId === matchedCustomQueryIngredient.id,
          )
        : false,
    [matchedCustomQueryIngredient, pantry],
  );

  const currentProposalHash = useMemo(
    () => (aiProposal ? computeProposalHash(aiProposal) : null),
    [aiProposal],
  );

  const isCurrentProposalSaved = useMemo(() => {
    if (!aiProposal || !currentProposalHash) return false;
    if (justSavedHash === currentProposalHash) return true;
    return savedAIRecipes.some((existing) =>
      isDuplicateProposal(aiProposal, existing),
    );
  }, [aiProposal, currentProposalHash, justSavedHash, savedAIRecipes]);

  const computeRecommendations = useCallback(
    async (
      activeQuery: string,
      activeTags: MealTag[],
      favoritesOnly: boolean,
    ) => {
      const ai = getAIProvider();
      const intent = await ai.parseUserQuery(activeQuery, locale);
      const hasSearch = activeQuery.trim().length > 0;
      const recs = recommendRecipes({
        intent,
        selectedTags: activeTags,
        pantry,
        profile: { weightGoal, restrictions, dailyBudgetHTG },
        localPriceMap,
        selectedDepartment,
        limit:
          favoritesOnly || hasSearch
            ? RECIPES.length
            : APP_CONFIG.defaults.maxRecipeSuggestions,
      });
      return favoritesOnly
        ? recs.filter((rec) => favoriteRecipeIds.includes(rec.recipe.id))
        : recs;
    },
    [
      locale,
      pantry,
      weightGoal,
      restrictions,
      dailyBudgetHTG,
      localPriceMap,
      selectedDepartment,
      favoriteRecipeIds,
    ],
  );

  const runSearch = async (
    overrideQuery?: string,
    overrideTags?: MealTag[],
    overrideFavoritesOnly?: boolean,
  ) => {
    const activeQuery = overrideQuery ?? query;
    const activeTags = overrideTags ?? selectedTags;
    const activeFavs = overrideFavoritesOnly ?? onlyFavorites;
    const recs = await computeRecommendations(
      activeQuery,
      activeTags,
      activeFavs,
    );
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
    if (savedAIRecipes.length === 0 && onlySavedAI) {
      setOnlySavedAI(false);
    }
  }, [savedAIRecipes.length, onlySavedAI]);

  useEffect(() => {
    let cancelled = false;
    const delayMs = query.trim().length > 0 ? 100 : 0;
    const timer = setTimeout(() => {
      computeRecommendations(query, selectedTags, onlyFavorites)
        .then((recs) => {
          if (!cancelled) {
            setResults(recs);
          }
        })
        .catch(() => {
          // Offline recommender fallback is local; ignore transient cancellation
        });
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    query,
    pantry,
    localPriceMap,
    locale,
    weightGoal,
    restrictions,
    dailyBudgetHTG,
    selectedTags,
    onlyFavorites,
    favoriteRecipeIds,
    computeRecommendations,
  ]);

  const closestSuggestions = useMemo(() => {
    if (!trimmedQuery || onlyFavorites || onlySavedAI || results.length > 2) {
      return [];
    }
    return findClosestRecipeSuggestions({
      rawQuery: trimmedQuery,
      pantry,
      profile: { weightGoal, restrictions, dailyBudgetHTG },
      localPriceMap,
      selectedDepartment,
      excludeIds: results.map((r) => r.recipe.id),
      limit: 2,
    });
  }, [
    trimmedQuery,
    onlyFavorites,
    onlySavedAI,
    results,
    pantry,
    weightGoal,
    restrictions,
    dailyBudgetHTG,
    localPriceMap,
    selectedDepartment,
  ]);

  const toggleTag = (tag: MealTag) => {
    setOnlySavedAI(false);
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
      const recs = await computeRecommendations(
        sample,
        selectedTags,
        onlyFavorites,
      );
      setResults(recs);
    } finally {
      setLoadingDemo(false);
    }
  };

  const summarizeProposalForHistory = (
    proposal: AICustomMealProposal,
  ): string => {
    const ingList = proposal.ingredients[locale].slice(0, 8).join(", ");
    return `${proposal.title[locale]} (~${proposal.estimatedCostHTG} ${APP_CONFIG.currency.code}, ${proposal.prepMinutes} min). Ingredients: ${ingList}.`;
  };

  const triggerAIGeneration = async (
    promptText: string,
    options?: { isFollowUp?: boolean; usePantryOnly?: boolean },
  ) => {
    const isFollowUp = Boolean(options?.isFollowUp);
    const activeUsePantryOnly = options?.usePantryOnly ?? aiUsePantryOnly;
    const cleanedPrompt = promptText.trim();
    const priorHistory = isFollowUp
      ? aiConversationHistory.slice(-4)
      : [];

    setAiLoading(true);
    setAiErrorCode(null);
    setAiProposal(null);
    setJustSavedHash(null);
    if (!isFollowUp) {
      setAiConversationHistory([]);
      setAiFollowUpDraft("");
    }

    const allById = new Map(allIngredients.map((ing) => [ing.id, ing]));
    const customIdSet = new Set(customIngredients.map((c) => c.id));
    const customPantryNames: string[] = [];
    const regularPantryNames: string[] = [];
    const customPantryItems: PantryItemPromptSummary[] = [];
    const regularPantryItems: PantryItemPromptSummary[] = [];

    for (const item of pantry) {
      const resolved = allById.get(item.ingredientId);
      const name = resolved ? resolved.name[locale] : item.ingredientId;
      if (!name) continue;
      const formattedUnit = formatUnit(
        item.unit || resolved?.defaultUnit || "inite",
        locale,
      );
      const summaryEntry: PantryItemPromptSummary = {
        name,
        quantity: item.quantity,
        unit: formattedUnit,
      };
      if (customIdSet.has(item.ingredientId)) {
        if (!customPantryNames.includes(name)) {
          customPantryNames.push(name);
          customPantryItems.push(summaryEntry);
        }
      } else {
        if (!regularPantryNames.includes(name)) {
          regularPantryNames.push(name);
          regularPantryItems.push(summaryEntry);
        }
      }
    }

    const pantryNames = [...customPantryNames, ...regularPantryNames];
    const pantryItems = [...customPantryItems, ...regularPantryItems];

    try {
      const ai = getAIProvider();
      const proposal = await ai.proposeCustomMeal({
        prompt: cleanedPrompt,
        locale,
        pantryNames,
        pantryItems: pantryItems.length > 0 ? pantryItems : undefined,
        customPantryNames:
          customPantryNames.length > 0 ? customPantryNames : undefined,
        profile: { weightGoal, restrictions, dailyBudgetHTG },
        userName: firstName || undefined,
        householdSize: user?.householdSize ?? 1,
        equipment: user?.equipment,
        conversationHistory: priorHistory.length > 0 ? priorHistory : undefined,
        usePantryOnly: activeUsePantryOnly,
      });
      setAiProposal(proposal);
      setAiFollowUpDraft("");
      const nextTurns: AIConversationTurn[] = [
        ...priorHistory,
        ...(cleanedPrompt
          ? [{ role: "user" as const, text: cleanedPrompt }]
          : []),
        {
          role: "assistant" as const,
          text: summarizeProposalForHistory(proposal),
        },
      ].slice(-4);
      setAiConversationHistory(nextTurns);
    } catch (error) {
      if (error instanceof AIProviderError) {
        setAiErrorCode(error.code);
      } else {
        setAiErrorCode("FAILED");
      }
    } finally {
      setAiLoading(false);
    }
  };

  const openGuidedAISheet = (
    initialPrompt?: string,
    autoGenerate = false,
    options?: { usePantryOnly?: boolean },
  ) => {
    const resolvedPrompt = initialPrompt ?? trimmedQuery;
    const initialScope = options?.usePantryOnly ?? true;
    setAiPromptDraft(resolvedPrompt);
    setAiUsePantryOnly(initialScope);
    setAiFollowUpDraft("");
    setAiConversationHistory([]);
    setAiErrorCode(null);
    setAiProposal(null);
    setJustSavedHash(null);
    setAiModalVisible(true);

    if (autoGenerate) {
      triggerAIGeneration(resolvedPrompt, { usePantryOnly: initialScope });
    }
  };

  const handleSubmitFollowUp = (overrideText?: string) => {
    const text = (overrideText ?? aiFollowUpDraft).trim();
    if (!text || aiLoading) return;
    triggerAIGeneration(text, { isFollowUp: true });
  };

  const handleSaveCurrentProposal = async () => {
    if (!aiProposal || isSavingRef.current || isCurrentProposalSaved) return;
    isSavingRef.current = true;
    setSavingProposal(true);
    try {
      const { recipe } = await saveAIRecipe(aiProposal, locale);
      setJustSavedHash(recipe.contentHash);
    } finally {
      isSavingRef.current = false;
      setSavingProposal(false);
    }
  };

  const handleSaveAndCookProposal = async () => {
    if (!aiProposal || isSavingRef.current) return;
    isSavingRef.current = true;
    setSavingProposal(true);
    try {
      const { recipe } = await saveAIRecipe(aiProposal, locale);
      setJustSavedHash(recipe.contentHash);
      setAiModalVisible(false);
      router.push({
        pathname: "/recipe/[id]",
        params: { id: recipe.id },
      });
    } finally {
      isSavingRef.current = false;
      setSavingProposal(false);
    }
  };

  const getAIErrorCopy = (code: AIErrorCode) => {
    switch (code) {
      case "OFFLINE":
        return {
          icon: "cloud-offline-outline" as const,
          title: translate(locale, "home", "ai.offlineTitle"),
          body: translate(locale, "home", "ai.offlineBody"),
          canRetry: false,
        };
      case "TIMEOUT":
        return {
          icon: "time-outline" as const,
          title: translate(locale, "home", "ai.timeoutTitle"),
          body: translate(locale, "home", "ai.timeoutBody"),
          canRetry: true,
        };
      case "RATE_LIMIT":
        return {
          icon: "hourglass-outline" as const,
          title: translate(locale, "home", "ai.rateLimitTitle"),
          body: translate(locale, "home", "ai.rateLimitBody"),
          canRetry: true,
        };
      case "MISSING_KEY":
        return {
          icon: "key-outline" as const,
          title: translate(locale, "home", "ai.missingKeyTitle"),
          body: translate(locale, "home", "ai.missingKeyBody"),
          canRetry: false,
        };
      case "FAILED":
      default:
        return {
          icon: "alert-circle-outline" as const,
          title: translate(locale, "home", "ai.failedTitle"),
          body: translate(locale, "home", "ai.failedBody"),
          canRetry: true,
        };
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
        <View className="flex-row items-start justify-between gap-2">
          <RecipeCover recipe={rec.recipe} size="md" />
          <Badge
            label={`~${rec.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
            variant="primary"
          />
        </View>

        <Text
          numberOfLines={2}
          className="text-base font-bold text-ink leading-5 min-h-[40px]"
        >
          {rec.recipe.title[locale]}
        </Text>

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

  const renderSavedAIRecipeCard = (
    saved: SavedAIRecipe,
    isCarousel: boolean,
  ) => (
    <AppCard
      key={saved.id}
      onPress={() =>
        router.push({
          pathname: "/recipe/[id]",
          params: { id: saved.id },
        })
      }
      className={`gap-3 ${isCarousel ? "w-64" : "w-full"}`}
    >
      <View className="flex-row items-start justify-between gap-2">
        <RecipeCover recipe={savedAIRecipeToCoverRecipe(saved)} size="md" />
        <Badge
          label={`~${saved.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
          variant="primary"
        />
      </View>

      <Text
        numberOfLines={2}
        className="text-base font-bold text-ink leading-5 min-h-[40px]"
      >
        {saved.title[locale]}
      </Text>

      <View className="flex-row items-center justify-between gap-2 pt-1 border-t border-border">
        <View className="flex-row items-center gap-1">
          <Ionicons name="time-outline" size={13} color={colors.muted} />
          <Text className="text-xs font-medium text-muted">
            {translate(locale, "common", "status.minutes", {
              count: saved.prepMinutes,
            })}
          </Text>
        </View>

        <Badge label="IA ✓" icon="sparkles" variant="accent" />
      </View>
    </AppCard>
  );

  const starterPills: Array<{
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    usePantryOnly?: boolean;
  }> = [
    {
      key: "pantry",
      icon: "basket-outline",
      label: translate(locale, "home", "ai.starterPantry"),
      usePantryOnly: true,
    },
    {
      key: "quick",
      icon: "flash-outline",
      label: translate(locale, "home", "ai.starterQuickCheap"),
    },
    {
      key: "protein",
      icon: "fitness-outline",
      label: translate(locale, "home", "ai.starterHighProtein"),
    },
    {
      key: "variation",
      icon: "compass-outline",
      label: translate(locale, "home", "ai.starterVariation"),
      usePantryOnly: false,
    },
  ];

  const activeListCount = onlySavedAI ? savedAIRecipes.length : results.length;

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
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
                onChangeText={(text) => {
                  if (onlySavedAI) setOnlySavedAI(false);
                  setQuery(text);
                }}
                placeholder={translate(locale, "home", "promptPlaceholder")}
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                onSubmitEditing={() => runSearch()}
                className="flex-1 text-sm text-ink py-1"
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery("")} hitSlop={8}>
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={colors.muted}
                  />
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

        {/* Single-Row Horizontal Quick Preference Chips (♥ Favorites + IA ✓ + Prefs) */}
        <FadeInView delay={40}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="px-4 gap-2"
          >
            <AnimatedPressable
              onPress={() => {
                setOnlySavedAI(false);
                setOnlyFavorites((prev) => !prev);
              }}
              className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-full border ${
                onlyFavorites
                  ? "bg-primary border-primary"
                  : "bg-card border-border"
              }`}
            >
              <Ionicons
                name={onlyFavorites ? "heart" : "heart-outline"}
                size={14}
                color={onlyFavorites ? colors.onPrimary : colors.danger}
              />
              <Text
                className={`text-xs font-semibold ${
                  onlyFavorites ? "text-on-primary" : "text-ink"
                }`}
              >
                {translate(locale, "home", "favoritesFilter")}
                {favoriteRecipeIds.length > 0
                  ? ` (${favoriteRecipeIds.length})`
                  : ""}
              </Text>
            </AnimatedPressable>

            {savedAIRecipes.length > 0 && (
              <AnimatedPressable
                onPress={() => {
                  setOnlyFavorites(false);
                  setOnlySavedAI((prev) => !prev);
                }}
                className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-full border ${
                  onlySavedAI
                    ? "bg-primary border-primary"
                    : "bg-card border-border"
                }`}
              >
                <Ionicons
                  name="sparkles"
                  size={13}
                  color={onlySavedAI ? colors.onPrimary : colors.primary}
                />
                <Text
                  className={`text-xs font-semibold ${
                    onlySavedAI ? "text-on-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "home", "savedAIFilter")} (
                  {savedAIRecipes.length})
                </Text>
              </AnimatedPressable>
            )}

            {QUICK_PREFS.map((pref) => {
              const active = !onlySavedAI && selectedTags.includes(pref.tag);
              return (
                <AnimatedPressable
                  key={pref.tag}
                  onPress={() => toggleTag(pref.tag)}
                  className={`px-3.5 py-2 rounded-full border ${
                    active
                      ? "bg-primary border-primary"
                      : "bg-card border-border"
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

        {/* Ranked Recipe Results or Saved AI Meals */}
        <FadeInView delay={80}>
          <View className="gap-3">
            <View className="px-4 flex-row items-center justify-between gap-2">
              <Text className="text-base font-extrabold text-ink">
                {onlySavedAI
                  ? translate(locale, "home", "savedAITitle")
                  : translate(locale, "home", "resultsTitle")}{" "}
                ({activeListCount})
              </Text>

              {activeListCount > 0 && (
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

            {onlySavedAI ? (
              showAll ? (
                <View className="px-4 gap-3">
                  {savedAIRecipes.map((saved) =>
                    renderSavedAIRecipeCard(saved, false),
                  )}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="px-4 gap-3"
                >
                  {savedAIRecipes.map((saved) =>
                    renderSavedAIRecipeCard(saved, true),
                  )}
                </ScrollView>
              )
            ) : onlyFavorites && results.length === 0 ? (
              <View className="px-4">
                <EmptyStateCard
                  icon="heart-outline"
                  title={translate(locale, "home", "noFavoritesTitle")}
                  description={translate(locale, "home", "noFavoritesHint")}
                />
              </View>
            ) : results.length > 0 ? (
              showAll ? (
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
              )
            ) : null}

            {/* "Are you looking for..." Card when search matches are few/zero */}
            {trimmedQuery.length > 0 &&
              !onlyFavorites &&
              !onlySavedAI &&
              results.length <= 2 && (
                <View className="px-4 pt-1">
                  <AppCard className="gap-3">
                    {results.length === 0 && (
                      <View className="gap-0.5 pb-2 border-b border-border">
                        <Text className="text-sm font-extrabold text-ink">
                          {translate(locale, "home", "noSearchResultsTitle", {
                            query: trimmedQuery,
                          })}
                        </Text>
                        <Text className="text-xs text-muted leading-4">
                          {translate(locale, "home", "noSearchResultsHint")}
                        </Text>
                      </View>
                    )}

                    {closestSuggestions.length > 0 && (
                      <View className="gap-2">
                        <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                          {translate(locale, "home", "lookingForTitle")}
                        </Text>

                        {closestSuggestions.map((item) => (
                          <AnimatedPressable
                            key={item.recipe.id}
                            onPress={() =>
                              router.push({
                                pathname: "/recipe/[id]",
                                params: { id: item.recipe.id },
                              })
                            }
                            className="flex-row items-center gap-3 p-2.5 rounded-xl bg-surface border border-border"
                          >
                            <RecipeCover recipe={item.recipe} size="sm" />
                            <View className="flex-1 gap-0.5">
                              <Text
                                numberOfLines={1}
                                className="text-sm font-bold text-ink"
                              >
                                {item.recipe.title[locale]}
                              </Text>
                              <Text className="text-xs text-muted">
                                ~{item.estimatedCostHTG}{" "}
                                {APP_CONFIG.currency.code} •{" "}
                                {translate(locale, "common", "status.minutes", {
                                  count: item.recipe.prepMinutes,
                                })}
                              </Text>
                            </View>
                            <Ionicons
                              name="chevron-forward"
                              size={16}
                              color={colors.muted}
                            />
                          </AnimatedPressable>
                        ))}
                      </View>
                    )}

                    {matchedCustomQueryIngredient && (
                      <View className="flex-row items-center gap-2.5 p-2.5 rounded-xl bg-primary-soft border border-primary/20">
                        <IngredientThumbnail
                          ingredient={matchedCustomQueryIngredient}
                          ingredientId={matchedCustomQueryIngredient.id}
                          size="sm"
                        />
                        <View className="flex-1 gap-0.5">
                          <Text
                            numberOfLines={1}
                            className="text-sm font-bold text-ink"
                          >
                            {matchedCustomQueryIngredient.name[locale]}
                          </Text>
                          <Text className="text-xs font-semibold text-primary">
                            {translate(locale, "home", "ai.customPantryFound")}
                          </Text>
                        </View>
                      </View>
                    )}

                    {APP_CONFIG.features.enableOnlineAIBoost && (
                      <AppButton
                        label={
                          results.length === 0 || matchedCustomQueryIngredient
                            ? translate(
                                locale,
                                "home",
                                "ai.createWithQueryBtn",
                                {
                                  query:
                                    matchedCustomQueryIngredient?.name[
                                      locale
                                    ] ?? trimmedQuery,
                                },
                              )
                            : translate(locale, "home", "ai.proposeBtn")
                        }
                        onPress={() =>
                          openGuidedAISheet(
                            matchedCustomQueryIngredient?.name[locale] ??
                              trimmedQuery,
                            true,
                            {
                              usePantryOnly: matchedCustomQueryIngredient
                                ? isMatchedCustomInPantry
                                : pantry.length > 0,
                            },
                          )
                        }
                        icon="sparkles"
                        variant="primary"
                        size="sm"
                        fullWidth
                      />
                    )}
                  </AppCard>
                </View>
              )}
          </View>
        </FadeInView>

        {/* Option 1 — Calm Compact AI Card below the recipe carousel */}
        {APP_CONFIG.features.enableOnlineAIBoost && (
          <FadeInView delay={110}>
            <View className="px-4">
              <View className="bg-primary-soft border border-primary/25 rounded-2xl p-4 gap-3">
                <View className="flex-row items-start gap-3">
                  <View className="w-10 h-10 rounded-xl bg-primary items-center justify-center shrink-0">
                    <Ionicons
                      name="sparkles"
                      size={20}
                      color={colors.onPrimary}
                    />
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text className="text-base font-extrabold text-ink">
                      {trimmedQuery.length > 0
                        ? translate(locale, "home", "ai.cardTitleQuery", {
                            query: trimmedQuery,
                          })
                        : translate(locale, "home", "ai.cardTitleDefault")}
                    </Text>
                    <Text className="text-xs text-muted leading-4">
                      {trimmedQuery.length > 0
                        ? translate(locale, "home", "ai.cardSubtitleQuery")
                        : translate(locale, "home", "ai.cardSubtitleDefault")}
                    </Text>
                  </View>
                </View>

                <AppButton
                  label={translate(locale, "home", "ai.openBtn")}
                  onPress={() => openGuidedAISheet(trimmedQuery, false)}
                  icon="sparkles"
                  variant="primary"
                  size="md"
                  fullWidth
                />
              </View>
            </View>
          </FadeInView>
        )}
      </ScrollView>

      {/* Guided AI BottomSheetModal */}
      <BottomSheetModal
        visible={aiModalVisible}
        onClose={() => setAiModalVisible(false)}
        title={translate(locale, "home", "ai.modalTitle")}
        subtitle={translate(locale, "home", "ai.modalSubtitle")}
        maxHeightClassName="max-h-[85%]"
      >
        {aiLoading ? (
          <View className="py-10 items-center gap-3">
            <ActivityIndicator size="large" color={colors.primary} />
            <Text className="text-base font-extrabold text-ink text-center">
              {translate(locale, "home", "ai.thinking")}
            </Text>
            <Text className="text-xs text-muted text-center">
              {translate(locale, "home", "ai.thinkingHint")}
            </Text>
          </View>
        ) : aiErrorCode ? (
          (() => {
            const err = getAIErrorCopy(aiErrorCode);
            return (
              <View className="py-4 items-center gap-4">
                <View className="w-14 h-14 rounded-full bg-surface border border-border items-center justify-center">
                  <Ionicons name={err.icon} size={28} color={colors.muted} />
                </View>
                <View className="items-center gap-1.5 px-2">
                  <Text className="text-base font-extrabold text-ink text-center">
                    {err.title}
                  </Text>
                  <Text className="text-xs text-muted text-center leading-5">
                    {err.body}
                  </Text>
                </View>

                <View className="w-full gap-2.5 pt-1">
                  {err.canRetry && (
                    <AppButton
                      label={translate(locale, "home", "ai.tryAgain")}
                      onPress={() => triggerAIGeneration(aiPromptDraft)}
                      icon="refresh-outline"
                      variant="secondary"
                      size="md"
                      fullWidth
                    />
                  )}
                  <AppButton
                    label={translate(locale, "home", "ai.keepBrowsing")}
                    onPress={() => setAiModalVisible(false)}
                    variant="primary"
                    size="md"
                    fullWidth
                  />
                </View>
              </View>
            );
          })()
        ) : aiProposal ? (
          <ScrollView
            contentContainerClassName="gap-3.5 pb-4"
            showsVerticalScrollIndicator={false}
          >
            {aiProposal.providerName === GEMMA_LOCAL_PROVIDER_NAME ? (
              <Badge
                label={translate(locale, "home", "ai.gemmaLocalBadge")}
                variant="primary"
                size="md"
              />
            ) : aiProposal.providerName === OFFLINE_SMART_COMPOSER_NAME ? (
              <View className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-border self-start">
                <Ionicons
                  name="cloud-offline-outline"
                  size={14}
                  color={colors.muted}
                />
                <Text className="text-[11px] font-semibold text-muted flex-shrink">
                  {translate(locale, "home", "ai.offlineFallbackBadge")}
                </Text>
              </View>
            ) : null}

            {aiProposal.didYouMean?.[locale] ? (
              <View className="flex-row items-center gap-2 px-3 py-2 rounded-xl bg-accent-soft border border-accent/25">
                <Ionicons
                  name="bulb-outline"
                  size={15}
                  color={colors.accent}
                />
                <Text className="flex-1 text-xs font-semibold text-accent">
                  {aiProposal.didYouMean[locale]}
                </Text>
              </View>
            ) : null}

            <View className="gap-1">
              <Text className="text-xl font-extrabold text-ink">
                {aiProposal.title[locale]}
              </Text>
              {aiProposal.summary[locale] ? (
                <Text className="text-sm text-muted leading-5">
                  {aiProposal.summary[locale]}
                </Text>
              ) : null}
            </View>

            <View className="flex-row flex-wrap gap-2">
              <Badge
                label={`~${aiProposal.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
                variant="primary"
                size="md"
              />
              <Badge
                label={translate(locale, "common", "status.minutes", {
                  count: aiProposal.prepMinutes,
                })}
                icon="time-outline"
                variant="neutral"
                size="md"
              />
              <Badge
                label={translate(locale, "common", "status.servings", {
                  count: aiProposal.servings,
                })}
                icon="people-outline"
                variant="neutral"
                size="md"
              />
            </View>

            {aiProposal.whyItFits[locale] ? (
              <View className="p-3 rounded-xl bg-primary-soft border border-primary/20">
                <Text className="text-xs text-ink leading-5">
                  <Text className="font-bold text-primary">
                    {translate(locale, "home", "whyMatch")}:{" "}
                  </Text>
                  {aiProposal.whyItFits[locale]}
                </Text>
              </View>
            ) : null}

            {/* Ingredients */}
            <View className="p-3.5 rounded-xl bg-surface border border-border gap-2.5">
              <Text className="text-sm font-extrabold text-ink">
                {translate(locale, "common", "recipe.ingredients")}
              </Text>
              {aiProposal.ingredients[locale].map((line, idx) => {
                const matched = matchIngredientFromText(line, allIngredients);
                return (
                  <View key={idx} className="flex-row items-center gap-2.5">
                    {matched ? (
                      <IngredientThumbnail
                        ingredient={matched}
                        ingredientId={matched.id}
                        size="sm"
                      />
                    ) : (
                      <View className="w-8 h-8 rounded-lg bg-card border border-border/60 items-center justify-center shrink-0">
                        <Ionicons
                          name="restaurant-outline"
                          size={14}
                          color={colors.muted}
                        />
                      </View>
                    )}
                    <Text className="flex-1 text-xs font-medium text-ink leading-5">
                      {line}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Numbered Steps */}
            <View className="gap-2">
              <Text className="text-sm font-extrabold text-ink">
                {translate(locale, "common", "recipe.stepsTitle")}
              </Text>
              {aiProposal.steps[locale].map((step, idx) => {
                const stepTitle =
                  typeof step === "string" ? step : step.title;
                const substeps =
                  typeof step === "string" ? [] : (step.substeps ?? []);
                return (
                  <View
                    key={idx}
                    className="p-3 rounded-xl bg-surface border border-border gap-2"
                  >
                    <View className="flex-row items-start gap-2.5">
                      <View className="w-6 h-6 rounded-full bg-primary items-center justify-center mt-0.5 shrink-0">
                        <Text className="text-xs font-bold text-on-primary">
                          {idx + 1}
                        </Text>
                      </View>
                      <Text
                        className={`flex-1 text-xs text-ink leading-5 ${
                          substeps.length > 0 ? "font-bold" : ""
                        }`}
                      >
                        {stepTitle}
                      </Text>
                    </View>
                    {substeps.length > 0 && (
                      <View className="pl-8 gap-1">
                        {substeps.map((sub, subIdx) => (
                          <View
                            key={subIdx}
                            className="flex-row items-start gap-2"
                          >
                            <View className="w-1.5 h-1.5 rounded-full bg-primary/60 mt-1.5 shrink-0" />
                            <Text className="flex-1 text-xs text-muted leading-4">
                              {sub}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>

            {/* Conversational Follow-Up Refinement Bar */}
            <View className="p-3 rounded-2xl bg-surface border border-border gap-2.5">
              <Text className="text-xs font-extrabold text-muted uppercase tracking-wider">
                {translate(locale, "home", "ai.followUpTitle")}
              </Text>

              <View className="flex-row flex-wrap gap-2">
                <AnimatedPressable
                  onPress={() =>
                    handleSubmitFollowUp(
                      translate(locale, "home", "ai.followUpCheaper"),
                    )
                  }
                  className="px-3 py-1.5 rounded-full bg-card border border-border"
                >
                  <Text className="text-xs font-bold text-ink">
                    {translate(locale, "home", "ai.followUpCheaper")}
                  </Text>
                </AnimatedPressable>
                <AnimatedPressable
                  onPress={() =>
                    handleSubmitFollowUp(
                      translate(locale, "home", "ai.followUpSwap"),
                    )
                  }
                  className="px-3 py-1.5 rounded-full bg-card border border-border"
                >
                  <Text className="text-xs font-bold text-ink">
                    {translate(locale, "home", "ai.followUpSwap")}
                  </Text>
                </AnimatedPressable>
              </View>

              <View className="flex-row items-center gap-2 bg-card px-3 py-1.5 rounded-xl border border-border">
                <TextInput
                  value={aiFollowUpDraft}
                  onChangeText={setAiFollowUpDraft}
                  placeholder={translate(
                    locale,
                    "home",
                    "ai.followUpPlaceholder",
                  )}
                  placeholderTextColor={colors.muted}
                  returnKeyType="send"
                  onSubmitEditing={() => handleSubmitFollowUp()}
                  className="flex-1 text-xs text-ink py-1"
                />
                <AnimatedPressable
                  onPress={() => handleSubmitFollowUp()}
                  disabled={!aiFollowUpDraft.trim()}
                  accessibilityRole="button"
                  className={`w-8 h-8 rounded-lg items-center justify-center ${
                    aiFollowUpDraft.trim() ? "bg-primary" : "bg-surface"
                  }`}
                >
                  <Ionicons
                    name="arrow-up"
                    size={16}
                    color={
                      aiFollowUpDraft.trim() ? colors.onPrimary : colors.muted
                    }
                  />
                </AnimatedPressable>
              </View>
            </View>

            {/* 3 Clean Result Actions: Save & Cook, Save / Already Saved, Another Idea */}
            <View className="gap-2.5 pt-1">
              <AppButton
                label={translate(locale, "home", "ai.saveAndCook")}
                onPress={handleSaveAndCookProposal}
                loading={savingProposal}
                icon="restaurant-outline"
                variant="primary"
                size="lg"
                fullWidth
              />

              <View className="flex-row items-center gap-2.5">
                {isCurrentProposalSaved ? (
                  <View className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-primary-soft border border-primary/30">
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={colors.success}
                    />
                    <Text className="text-xs font-bold text-success">
                      {translate(locale, "home", "ai.alreadySaved")}
                    </Text>
                  </View>
                ) : (
                  <AppButton
                    label={translate(locale, "home", "ai.saveBtn")}
                    onPress={handleSaveCurrentProposal}
                    loading={savingProposal}
                    icon="bookmark-outline"
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                  />
                )}

                <AppButton
                  label={translate(locale, "home", "ai.anotherIdea")}
                  onPress={() => triggerAIGeneration(aiPromptDraft)}
                  icon="sparkles-outline"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                />
              </View>
            </View>

            <Text className="text-[11px] text-muted text-center">
              {translate(locale, "common", "disclaimer")}
            </Text>
          </ScrollView>
        ) : (
          /* Guided Idle / Prompt State */
          <ScrollView
            contentContainerClassName="gap-4 pb-4"
            keyboardShouldPersistTaps="handled"
          >
            {/* One-Tap Starter Pills */}
            <View className="gap-2">
              {starterPills.map((starter) => (
                <AnimatedPressable
                  key={starter.key}
                  onPress={() => {
                    const nextScope =
                      starter.usePantryOnly !== undefined
                        ? starter.usePantryOnly
                        : aiUsePantryOnly;
                    if (starter.usePantryOnly !== undefined) {
                      setAiUsePantryOnly(starter.usePantryOnly);
                    }
                    setAiPromptDraft(starter.label);
                    triggerAIGeneration(starter.label, {
                      usePantryOnly: nextScope,
                    });
                  }}
                  className="flex-row items-center justify-between p-3.5 rounded-xl bg-surface border border-border gap-3"
                >
                  <View className="flex-row items-center gap-2.5 flex-1">
                    <View className="w-8 h-8 rounded-lg bg-primary-soft items-center justify-center">
                      <Ionicons
                        name={starter.icon}
                        size={16}
                        color={colors.primary}
                      />
                    </View>
                    <Text className="text-sm font-bold text-ink flex-1">
                      {starter.label}
                    </Text>
                  </View>
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={colors.primary}
                  />
                </AnimatedPressable>
              ))}
            </View>

            {/* 2-Pill Scope Selector: Pantry Only vs Open/Pantry-Free */}
            <View className="flex-row gap-2">
              <AnimatedPressable
                onPress={() => setAiUsePantryOnly(true)}
                className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-full border ${
                  aiUsePantryOnly
                    ? "bg-primary border-primary"
                    : "bg-surface border-border"
                }`}
              >
                <Ionicons
                  name="basket-outline"
                  size={14}
                  color={aiUsePantryOnly ? colors.onPrimary : colors.muted}
                />
                <Text
                  numberOfLines={1}
                  className={`text-xs font-bold ${
                    aiUsePantryOnly ? "text-on-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "home", "ai.scopePantry")}
                </Text>
              </AnimatedPressable>

              <AnimatedPressable
                onPress={() => setAiUsePantryOnly(false)}
                className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-full border ${
                  !aiUsePantryOnly
                    ? "bg-primary border-primary"
                    : "bg-surface border-border"
                }`}
              >
                <Ionicons
                  name="compass-outline"
                  size={14}
                  color={!aiUsePantryOnly ? colors.onPrimary : colors.muted}
                />
                <Text
                  numberOfLines={1}
                  className={`text-xs font-bold ${
                    !aiUsePantryOnly ? "text-on-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "home", "ai.scopeOpen")}
                </Text>
              </AnimatedPressable>
            </View>

            {/* Optional Custom Request Input */}
            <View className="gap-1.5">
              <Text className="text-xs font-bold text-muted">
                {translate(locale, "home", "ai.inputLabel")}
              </Text>
              <TextInput
                value={aiPromptDraft}
                onChangeText={setAiPromptDraft}
                placeholder={translate(locale, "home", "ai.inputPlaceholder")}
                placeholderTextColor={colors.muted}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
                className="bg-surface text-ink px-3.5 py-3 rounded-xl border border-border text-sm min-h-[68px]"
              />
            </View>

            <AppButton
              label={translate(locale, "home", "ai.generateBtn")}
              onPress={() => triggerAIGeneration(aiPromptDraft)}
              icon="sparkles"
              variant="primary"
              size="lg"
              fullWidth
            />
          </ScrollView>
        )}
      </BottomSheetModal>
    </View>
  );
}
