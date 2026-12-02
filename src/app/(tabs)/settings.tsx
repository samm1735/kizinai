import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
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
} from "../../components/ui";
import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import { AuthUser } from "../../core/interfaces/types";
import { DEMO_SEED, getIngredientPriceHTG, INGREDIENTS } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { getAuthProvider } from "../../providers";
import {
  DietaryRestriction,
  useAppStore,
  WeightGoal,
} from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const WEIGHT_GOALS: WeightGoal[] = ["maintain", "lose", "gain"];

const ALL_RESTRICTIONS: DietaryRestriction[] = [
  "peanuts",
  "fish",
  "shellfish",
  "eggs",
  "dairy",
  "gluten",
  "pork",
  "vegetarian",
  "low_sodium",
  "low_sugar",
];

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export default function SettingsScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const setWeightGoal = useAppStore((s) => s.setWeightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const toggleRestriction = useAppStore((s) => s.toggleRestriction);
  const dailyBudgetHTG = useAppStore((s) => s.dailyBudgetHTG);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);
  const resetOnboarding = useAppStore((s) => s.resetOnboarding);

  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const setLocalPrice = useKitchenStore((s) => s.setLocalPrice);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const colors = useThemeColors();
  const isDark = theme === "dark";

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [budgetInput, setBudgetInput] = useState(String(dailyBudgetHTG));
  const [allergiesModalVisible, setAllergiesModalVisible] = useState(false);
  const [pricesModalVisible, setPricesModalVisible] = useState(false);
  const [priceSearch, setPriceSearch] = useState("");
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [editingPriceDraft, setEditingPriceDraft] = useState("");
  const [recentlySavedId, setRecentlySavedId] = useState<string | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoLoadedNotice, setDemoLoadedNotice] = useState(false);

  useEffect(() => {
    let active = true;
    getAuthProvider()
      .getCurrentUser()
      .then((user) => {
        if (active) setAuthUser(user);
      })
      .catch(() => {
        // Fallback cleanly to local guest display name
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setBudgetInput(String(dailyBudgetHTG));
  }, [dailyBudgetHTG]);

  const customPriceCount = useMemo(
    () => Object.keys(localPriceMap).length,
    [localPriceMap],
  );

  const filteredIngredients = useMemo(() => {
    const q = normalizeSearch(priceSearch);
    if (!q) return INGREDIENTS;
    return INGREDIENTS.filter((ing) => {
      const candidates = [ing.name.ht, ing.name.fr, ...ing.synonyms];
      return candidates.some((text) => normalizeSearch(text).includes(q));
    });
  }, [priceSearch]);

  const handleBudgetStep = (delta: number) => {
    const next = Math.max(100, dailyBudgetHTG + delta);
    setDailyBudgetHTG(next);
  };

  const handleBudgetBlur = () => {
    const parsed = Number(budgetInput.replace(",", ".").trim());
    if (Number.isFinite(parsed) && parsed >= 50) {
      setDailyBudgetHTG(Math.round(parsed));
    } else {
      setBudgetInput(String(dailyBudgetHTG));
    }
  };

  const startInlinePriceEdit = (ingredientId: string) => {
    const current = getIngredientPriceHTG(ingredientId, localPriceMap);
    setEditingIngId(ingredientId);
    setEditingPriceDraft(String(current));
    setRecentlySavedId(null);
  };

  const saveInlinePriceEdit = async (ingredientId: string) => {
    const parsed = Number(editingPriceDraft.replace(",", ".").trim());
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await setLocalPrice(ingredientId, Math.round(parsed));
    setEditingIngId(null);
    setEditingPriceDraft("");
    setRecentlySavedId(ingredientId);
  };

  const handleLoadDemo = async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
      await loadDemoData({
        weightGoal,
        restrictions,
        dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
      });
      setDemoLoadedNotice(true);
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleReplayOnboarding = () => {
    resetOnboarding();
    router.replace("/onboarding" as never);
  };

  const localeOptions: Array<{ code: SupportedLocale; label: string }> = [
    { code: "ht", label: translate(locale, "onboarding", "creole") },
    { code: "fr", label: translate(locale, "onboarding", "french") },
  ];

  const userDisplayName = authUser
    ? authUser.isGuest
      ? translate(locale, "settings", "guestDisplayName")
      : authUser.displayName
    : translate(locale, "settings", "guestDisplayName");

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-12"
        keyboardShouldPersistTaps="handled"
      >
        {/* Card 1: Language & Appearance */}
        <FadeInView delay={0}>
          <AppCard className="gap-4">
            <View className="flex-row items-center gap-2">
              <Ionicons
                name="language-outline"
                size={18}
                color={colors.primary}
              />
              <Text className="text-base font-extrabold text-ink">
                {translate(locale, "settings", "languageAppearanceTitle")}
              </Text>
            </View>

            {/* Language Selector */}
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                {translate(locale, "settings", "language")}
              </Text>
              <View className="flex-row bg-surface p-1 rounded-xl border border-border gap-1">
                {localeOptions.map((opt) => {
                  const active = locale === opt.code;
                  return (
                    <AnimatedPressable
                      key={opt.code}
                      onPress={() => setLocale(opt.code)}
                      className={`flex-1 py-2.5 rounded-lg items-center ${
                        active ? "bg-card border border-border" : ""
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          active ? "text-primary" : "text-muted"
                        }`}
                      >
                        {opt.label}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>

            {/* Appearance Toggle */}
            <View className="flex-row items-center justify-between pt-3 border-t border-border gap-2">
              <View className="flex-row items-center gap-2.5 flex-1">
                <Ionicons
                  name={isDark ? "moon-outline" : "sunny-outline"}
                  size={18}
                  color={colors.accent}
                />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-ink">
                    {translate(locale, "settings", "appearance")}
                  </Text>
                  <Text className="text-xs text-muted">
                    {isDark
                      ? translate(locale, "settings", "darkMode")
                      : translate(locale, "settings", "lightMode")}
                  </Text>
                </View>
              </View>

              <AppButton
                label={
                  isDark
                    ? translate(locale, "settings", "lightMode")
                    : translate(locale, "settings", "darkMode")
                }
                onPress={toggleTheme}
                icon={isDark ? "sunny-outline" : "moon-outline"}
                variant="secondary"
                size="sm"
              />
            </View>
          </AppCard>
        </FadeInView>

        {/* Card 2: Goals, Budget & Safety */}
        <FadeInView delay={40}>
          <AppCard className="gap-4">
            <View className="flex-row items-center gap-2">
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={colors.primary}
              />
              <Text className="text-base font-extrabold text-ink">
                {translate(locale, "settings", "goalsBudgetTitle")}
              </Text>
            </View>

            {/* Weight Goal Selector */}
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                {translate(locale, "settings", "weightGoalLabel")}
              </Text>
              <View className="flex-row gap-2">
                {WEIGHT_GOALS.map((goal) => {
                  const active = weightGoal === goal;
                  return (
                    <AnimatedPressable
                      key={goal}
                      onPress={() => setWeightGoal(goal)}
                      className={`flex-1 py-2.5 px-2 rounded-xl border items-center justify-center ${
                        active
                          ? "bg-primary border-primary"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text
                        numberOfLines={2}
                        className={`text-xs font-bold text-center leading-4 ${
                          active ? "text-on-primary" : "text-ink"
                        }`}
                      >
                        {translate(locale, "onboarding", `goals.${goal}`)}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>

            {/* Daily Budget Stepper + Input */}
            <View className="flex-row items-center justify-between gap-3 pt-3 border-t border-border">
              <Text className="text-sm font-bold text-ink flex-1">
                {translate(locale, "settings", "dailyBudgetLabel", {
                  currency: APP_CONFIG.currency.code,
                })}
              </Text>

              <View className="flex-row items-center gap-2">
                <AnimatedPressable
                  onPress={() => handleBudgetStep(-50)}
                  className="w-8 h-8 rounded-full bg-surface border border-border items-center justify-center"
                >
                  <Ionicons name="remove" size={16} color={colors.ink} />
                </AnimatedPressable>

                <TextInput
                  value={budgetInput}
                  onChangeText={setBudgetInput}
                  onBlur={handleBudgetBlur}
                  onSubmitEditing={handleBudgetBlur}
                  keyboardType="numeric"
                  className="min-w-[74px] px-2.5 py-1.5 rounded-xl bg-surface border border-border text-center text-sm font-extrabold text-ink"
                />

                <AnimatedPressable
                  onPress={() => handleBudgetStep(50)}
                  className="w-8 h-8 rounded-full bg-primary items-center justify-center"
                >
                  <Ionicons name="add" size={16} color={colors.onPrimary} />
                </AnimatedPressable>
              </View>
            </View>

            {/* Allergies & Precautions Row */}
            <AnimatedPressable
              onPress={() => setAllergiesModalVisible(true)}
              className="flex-row items-center justify-between pt-3 border-t border-border gap-2"
            >
              <View className="flex-1">
                <Text className="text-sm font-bold text-ink">
                  {translate(locale, "settings", "allergiesTitle")}
                </Text>
                <Text className="text-xs text-muted mt-0.5">
                  {translate(locale, "settings", "allergiesSubtitle")}
                </Text>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Badge
                  label={
                    restrictions.length > 0
                      ? translate(locale, "settings", "activeCount", {
                          count: restrictions.length,
                        })
                      : translate(locale, "settings", "noneSelected")
                  }
                  variant={restrictions.length > 0 ? "warning" : "neutral"}
                />
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.muted}
                />
              </View>
            </AnimatedPressable>
          </AppCard>
        </FadeInView>

        {/* Card 3: My Local Market Prices */}
        <FadeInView delay={80}>
          <AppCard
            onPress={() => {
              setPriceSearch("");
              setEditingIngId(null);
              setRecentlySavedId(null);
              setPricesModalVisible(true);
            }}
            className="gap-3"
          >
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-full bg-primary-soft items-center justify-center shrink-0">
                <Ionicons
                  name="pricetag-outline"
                  size={19}
                  color={colors.primary}
                />
              </View>
              <View className="flex-1">
                <Text className="text-base font-extrabold text-ink">
                  {translate(locale, "settings", "marketPricesTitle", {
                    currency: APP_CONFIG.currency.code,
                  })}
                </Text>
                <Text className="text-xs text-muted mt-0.5">
                  {translate(locale, "settings", "marketPricesSubtitle")}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>

            <View className="flex-row items-center pl-[52px]">
              <Badge
                label={
                  customPriceCount > 0
                    ? translate(locale, "settings", "customPricesCount", {
                        count: customPriceCount,
                      })
                    : translate(locale, "settings", "defaultPricesHint")
                }
                variant="primary"
              />
            </View>
          </AppCard>
        </FadeInView>

        {/* Card 4: Offline Status, Account & Demo Tools */}
        <FadeInView delay={120}>
          <AppCard className="gap-3.5">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="text-base font-extrabold text-ink">
                {translate(locale, "settings", "offlineToolsTitle")}
              </Text>
              <Badge
                label={translate(locale, "common", "status.offlineReady")}
                icon="cloud-offline-outline"
                variant="primary"
              />
            </View>

            {/* Account Info */}
            <View className="bg-surface p-3 rounded-xl border border-border gap-1">
              <View className="flex-row items-center justify-between">
                <Text className="text-xs font-bold text-ink">
                  {translate(locale, "settings", "accountStatusLabel")}:{" "}
                  {userDisplayName}
                </Text>
                <Text className="text-xs font-semibold text-muted">
                  v{APP_CONFIG.version}
                </Text>
              </View>
              <Text className="text-xs text-muted">
                {translate(locale, "settings", "guestMode")}
              </Text>
              <Text className="text-xs text-muted">
                {translate(locale, "settings", "cloudComingSoon")}
              </Text>
            </View>

            {/* Demo Data & Replay Onboarding Actions */}
            <View className="flex-row items-center gap-2.5">
              {APP_CONFIG.features.showDemoDataButton && (
                <AppButton
                  label={
                    demoLoadedNotice
                      ? translate(locale, "settings", "demoLoaded")
                      : translate(locale, "common", "actions.loadDemo")
                  }
                  onPress={handleLoadDemo}
                  loading={loadingDemo}
                  icon="flash-outline"
                  variant="accent"
                  size="sm"
                  className="flex-1"
                />
              )}

              <AppButton
                label={translate(locale, "settings", "replayOnboarding")}
                onPress={handleReplayOnboarding}
                icon="refresh-outline"
                variant="secondary"
                size="sm"
                className="flex-1"
              />
            </View>
          </AppCard>
        </FadeInView>

        {/* Non-Medical Disclaimer Footer */}
        <Text className="text-xs text-muted text-center px-2">
          {translate(locale, "common", "disclaimer")}
        </Text>
      </ScrollView>

      {/* Modal 1: Allergies & Dietary Precautions */}
      <BottomSheetModal
        visible={allergiesModalVisible}
        onClose={() => setAllergiesModalVisible(false)}
        title={translate(locale, "settings", "allergiesTitle")}
        subtitle={translate(locale, "settings", "allergiesSubtitle")}
        maxHeightClassName="max-h-[82%]"
      >
        <ScrollView contentContainerClassName="gap-2.5 pb-4">
          {ALL_RESTRICTIONS.map((restriction) => {
            const active = restrictions.includes(restriction);
            return (
              <AnimatedPressable
                key={restriction}
                onPress={() => toggleRestriction(restriction)}
                className={`flex-row items-center justify-between p-3.5 rounded-xl border ${
                  active
                    ? "bg-primary-soft border-primary/50"
                    : "bg-surface border-border"
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    active ? "text-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "settings", `restrictions.${restriction}`)}
                </Text>

                <View
                  className={`w-6 h-6 rounded-full items-center justify-center border ${
                    active
                      ? "bg-primary border-primary"
                      : "bg-card border-border"
                  }`}
                >
                  {active && (
                    <Ionicons
                      name="checkmark"
                      size={14}
                      color={colors.onPrimary}
                    />
                  )}
                </View>
              </AnimatedPressable>
            );
          })}
        </ScrollView>
      </BottomSheetModal>

      {/* Modal 2: Searchable Local Market Prices */}
      <BottomSheetModal
        visible={pricesModalVisible}
        onClose={() => setPricesModalVisible(false)}
        title={translate(locale, "settings", "marketPricesTitle", {
          currency: APP_CONFIG.currency.code,
        })}
        subtitle={translate(locale, "settings", "marketPricesSubtitle")}
      >
        <View className="flex-row items-center gap-2 bg-surface px-3 rounded-xl border border-border">
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={priceSearch}
            onChangeText={setPriceSearch}
            placeholder={translate(locale, "settings", "searchIngredients")}
            placeholderTextColor={colors.muted}
            className="flex-1 py-2.5 text-sm text-ink"
          />
          {priceSearch.length > 0 && (
            <Pressable onPress={() => setPriceSearch("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>

        <FlatList
          data={filteredIngredients}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View className="h-2" />}
          contentContainerStyle={{ paddingBottom: 16 }}
          ListEmptyComponent={
            <Text className="text-sm text-center text-muted py-8">
              {translate(locale, "settings", "noIngredientsFound")}
            </Text>
          }
          renderItem={({ item: ing }) => {
            const currentPrice = getIngredientPriceHTG(ing.id, localPriceMap);
            const isCustom = ing.id in localPriceMap;
            const isEditing = editingIngId === ing.id;
            const isSaved = recentlySavedId === ing.id;

            return (
              <View className="p-3.5 rounded-xl bg-surface border border-border gap-2.5">
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1">
                    <View className="flex-row items-center gap-1.5 flex-wrap">
                      <Text className="text-sm font-bold text-ink">
                        {ing.name[locale]}
                      </Text>
                      {isCustom && (
                        <Badge
                          label={translate(locale, "settings", "customBadge")}
                          variant="success"
                        />
                      )}
                      {isSaved && (
                        <Text className="text-[11px] font-bold text-success">
                          ✓ {translate(locale, "settings", "savedToast")}
                        </Text>
                      )}
                    </View>
                    <Text className="text-xs text-muted mt-0.5">
                      1 {formatUnit(ing.defaultUnit, locale)}
                    </Text>
                  </View>

                  {!isEditing && (
                    <AnimatedPressable
                      onPress={() => startInlinePriceEdit(ing.id)}
                      className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border"
                    >
                      <Text className="text-xs font-extrabold text-primary">
                        {currentPrice} {APP_CONFIG.currency.code}
                      </Text>
                      <Ionicons
                        name="pencil-outline"
                        size={12}
                        color={colors.primary}
                      />
                    </AnimatedPressable>
                  )}
                </View>

                {isEditing && (
                  <View className="flex-row items-center gap-2">
                    <View className="flex-1 flex-row items-center bg-card px-3 rounded-xl border border-primary/50">
                      <TextInput
                        value={editingPriceDraft}
                        onChangeText={setEditingPriceDraft}
                        keyboardType="numeric"
                        autoFocus
                        onSubmitEditing={() => saveInlinePriceEdit(ing.id)}
                        className="flex-1 py-2 text-sm font-bold text-ink"
                      />
                      <Text className="text-xs font-bold text-muted">
                        {APP_CONFIG.currency.code}
                      </Text>
                    </View>

                    <AnimatedPressable
                      onPress={() => setEditingIngId(null)}
                      className="w-9 h-9 rounded-xl bg-card border border-border items-center justify-center"
                    >
                      <Ionicons name="close" size={16} color={colors.muted} />
                    </AnimatedPressable>

                    <AppButton
                      label={translate(locale, "common", "actions.save")}
                      onPress={() => saveInlinePriceEdit(ing.id)}
                      variant="primary"
                      size="sm"
                    />
                  </View>
                )}
              </View>
            );
          }}
        />
      </BottomSheetModal>
    </View>
  );
}
