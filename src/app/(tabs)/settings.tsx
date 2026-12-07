import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  Switch,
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
  EditIngredientModal,
  IngredientThumbnail,
} from "../../components/ui";
import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import { estimateDailyCalories } from "../../core/engine/nutrition";
import {
  isItalicUnit,
  MAX_DOUM_IN_TI_MAMIT,
  MIN_DOUM_IN_TI_MAMIT,
} from "../../core/engine/units";
import {
  ActivityLevel,
  Ingredient,
  KitchenEquipment,
} from "../../core/interfaces/types";
import { DEMO_SEED, getWfpDepartment, WFP_DEPARTMENTS } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { detectHaitiDepartment } from "../../providers/location/haitiLocation";
import {
  deleteGemmaModel,
  downloadGemmaModel,
  GemmaModelStatus,
  getGemmaModelStatus,
} from "../../providers/localAI/GemmaLocalProvider";
import {
  DietaryRestriction,
  useAppStore,
  WeightGoal,
} from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  getAllIngredients,
  getResolvedIngredientPriceHTG,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const WEIGHT_GOALS: WeightGoal[] = ["maintain", "lose", "gain"];
const HOUSEHOLD_OPTIONS = [1, 2, 3, 4] as const;
const ACTIVITY_OPTIONS: ActivityLevel[] = ["sedentary", "moderate", "active"];
const EQUIPMENT_OPTIONS: KitchenEquipment[] = [
  "stove_gas",
  "charcoal",
  "blender",
  "oven",
];

function formatCookedDate(iso: string, locale: SupportedLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return locale === "fr"
    ? `${day}/${month} • ${hours}h${minutes}`
    : `${day}/${month} • ${hours}:${minutes}`;
}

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

function parseOptionalNumber(raw: string): number | undefined {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : undefined;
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
  const doumInTiMamit = useAppStore((s) => s.doumInTiMamit);
  const setDoumInTiMamit = useAppStore((s) => s.setDoumInTiMamit);
  const preferOfflineGemma = useAppStore((s) => s.preferOfflineGemma);
  const setPreferOfflineGemma = useAppStore((s) => s.setPreferOfflineGemma);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);
  const setSelectedDepartment = useAppStore((s) => s.setSelectedDepartment);
  const locationRegionStatus = useAppStore((s) => s.locationRegionStatus);
  const setLocationRegionStatus = useAppStore((s) => s.setLocationRegionStatus);
  const resetOnboarding = useAppStore((s) => s.resetOnboarding);

  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const signOut = useAuthStore((s) => s.signOut);

  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const cookingHistory = useKitchenStore((s) => s.cookingHistory);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const recalculateForDepartment = useKitchenStore(
    (s) => s.recalculateForDepartment,
  );
  const colors = useThemeColors();
  const isDark = theme === "dark";

  const [budgetInput, setBudgetInput] = useState(String(dailyBudgetHTG));
  const [doumInput, setDoumInput] = useState(String(doumInTiMamit));
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAge, setEditAge] = useState("");
  const [editHeight, setEditHeight] = useState("");
  const [editWeight, setEditWeight] = useState("");
  const [editActivity, setEditActivity] = useState<ActivityLevel>("moderate");
  const [editHousehold, setEditHousehold] = useState<number>(1);
  const [editEquipment, setEditEquipment] = useState<KitchenEquipment[]>([
    "stove_gas",
  ]);
  const [savingProfile, setSavingProfile] = useState(false);

  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [allergiesModalVisible, setAllergiesModalVisible] = useState(false);
  const [pricesModalVisible, setPricesModalVisible] = useState(false);
  const [priceSearch, setPriceSearch] = useState("");
  const [recentlySavedId, setRecentlySavedId] = useState<string | null>(null);
  const [editingMarketIngredient, setEditingMarketIngredient] =
    useState<Ingredient | null>(null);
  const [reopenPricesAfterEdit, setReopenPricesAfterEdit] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoLoadedNotice, setDemoLoadedNotice] = useState(false);

  const [gemmaStatus, setGemmaStatus] =
    useState<GemmaModelStatus>("unsupported");
  const [gemmaDownloading, setGemmaDownloading] = useState(false);
  const [gemmaProgress, setGemmaProgress] = useState(0);
  const [gemmaError, setGemmaError] = useState(false);
  const [gemmaDeleting, setGemmaDeleting] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<
    "detected" | "outside_haiti" | "denied" | "error" | null
  >(null);

  const activeDepartment = getWfpDepartment(selectedDepartment);

  useEffect(() => {
    let active = true;
    getGemmaModelStatus()
      .then((status) => {
        if (active) setGemmaStatus(status);
      })
      .catch(() => {
        if (active) setGemmaStatus("unsupported");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setBudgetInput(String(dailyBudgetHTG));
  }, [dailyBudgetHTG]);

  useEffect(() => {
    setDoumInput(String(doumInTiMamit));
  }, [doumInTiMamit]);

  const customPriceCount = useMemo(
    () => Object.keys(localPriceMap).length,
    [localPriceMap],
  );

  const calorieTarget = useMemo(
    () => estimateDailyCalories(user ? { ...user, weightGoal } : null),
    [user, weightGoal],
  );

  const { mealsThisWeek, spentThisWeekHTG, weeklyBudgetHTG } = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let count = 0;
    let spent = 0;
    for (const entry of cookingHistory) {
      const ts = Date.parse(entry.cookedAt);
      if (Number.isFinite(ts) && ts >= sevenDaysAgo) {
        count += 1;
        spent += entry.estimatedCostHTG;
      }
    }
    return {
      mealsThisWeek: count,
      spentThisWeekHTG: Math.round(spent),
      weeklyBudgetHTG: Math.round(dailyBudgetHTG * 7),
    };
  }, [cookingHistory, dailyBudgetHTG]);

  const weeklySpendRatio =
    weeklyBudgetHTG > 0
      ? Math.min(1, spentThisWeekHTG / weeklyBudgetHTG)
      : 0;
  const isWeeklySpendOver = spentThisWeekHTG > weeklyBudgetHTG;

  const allIngredients = useMemo(
    () => getAllIngredients(customIngredients, ingredientOverrides),
    [customIngredients, ingredientOverrides],
  );

  const filteredIngredients = useMemo(() => {
    const q = normalizeSearch(priceSearch);
    if (!q) return allIngredients;
    return allIngredients.filter((ing) => {
      const candidates = [ing.name.ht, ing.name.fr, ...ing.synonyms];
      return candidates.some((text) => normalizeSearch(text).includes(q));
    });
  }, [priceSearch, allIngredients]);

  const openEditProfileModal = () => {
    setEditName(user?.fullName ?? "");
    setEditEmail(user?.email ?? "");
    setEditAge(user?.age ? String(user.age) : "");
    setEditHeight(user?.heightCm ? String(user.heightCm) : "");
    setEditWeight(user?.weightKg ? String(user.weightKg) : "");
    setEditActivity(user?.activityLevel ?? "moderate");
    setEditHousehold(user?.householdSize ?? 1);
    setEditEquipment(
      user?.equipment && user.equipment.length > 0
        ? user.equipment
        : ["stove_gas"],
    );
    setProfileModalVisible(true);
  };

  const toggleEditEquipment = (item: KitchenEquipment) => {
    setEditEquipment((prev) => {
      if (prev.includes(item)) {
        return prev.length > 1 ? prev.filter((eq) => eq !== item) : prev;
      }
      return [...prev, item];
    });
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    const trimmedName = editName.trim();
    if (!trimmedName) return;

    setSavingProfile(true);
    try {
      await updateProfile({
        fullName: trimmedName,
        email: editEmail.trim() || undefined,
        age: parseOptionalNumber(editAge),
        heightCm: parseOptionalNumber(editHeight),
        weightKg: parseOptionalNumber(editWeight),
        activityLevel: editActivity,
        householdSize: editHousehold,
        equipment: editEquipment,
      });
      setProfileModalVisible(false);
    } finally {
      setSavingProfile(false);
    }
  };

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

  const handleDoumStep = (delta: number) => {
    setDoumInTiMamit(Number((doumInTiMamit + delta).toFixed(1)));
  };

  const handleDoumBlur = () => {
    const parsed = Number(doumInput.replace(",", ".").trim());
    if (Number.isFinite(parsed)) {
      setDoumInTiMamit(parsed);
    } else {
      setDoumInput(String(doumInTiMamit));
    }
  };

  const handleSelectDepartment = (deptKey: string) => {
    setSelectedDepartment(deptKey);
    if (locationFeedback === "denied" || locationFeedback === "error") {
      setLocationFeedback(null);
    }
    recalculateForDepartment(deptKey).catch(() => {});
  };

  const handleDetectLocation = async () => {
    if (detectingLocation) return;
    setDetectingLocation(true);
    setLocationFeedback(null);
    try {
      const result = await detectHaitiDepartment();
      if (result.status === "in_haiti" && result.department) {
        setSelectedDepartment(result.department);
        setLocationRegionStatus("in_haiti");
        setLocationFeedback("detected");
        recalculateForDepartment(result.department).catch(() => {});
      } else if (result.status === "outside_haiti") {
        setLocationRegionStatus("outside_haiti");
        setLocationFeedback("outside_haiti");
      } else {
        setLocationFeedback(result.status === "denied" ? "denied" : "error");
      }
    } catch {
      setLocationFeedback("error");
    } finally {
      setDetectingLocation(false);
    }
  };

  const openEditMarketIngredient = (ing: Ingredient) => {
    setPricesModalVisible(false);
    setReopenPricesAfterEdit(true);
    setTimeout(() => setEditingMarketIngredient(ing), 180);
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
      setDemoLoadedNotice(true);
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleReplayOnboarding = () => {
    resetOnboarding();
    router.replace("/onboarding" as never);
  };

  const handleDownloadGemma = async () => {
    if (gemmaDownloading || gemmaDeleting) return;
    setGemmaDownloading(true);
    setGemmaError(false);
    setGemmaProgress(0);
    try {
      await downloadGemmaModel((pct) => {
        setGemmaProgress(pct);
      });
      const nextStatus = await getGemmaModelStatus();
      setGemmaStatus(nextStatus);
    } catch {
      setGemmaError(true);
    } finally {
      setGemmaDownloading(false);
    }
  };

  const handleDeleteGemma = () => {
    if (gemmaDeleting || gemmaDownloading) return;
    Alert.alert(
      translate(locale, "settings", "localAI.deleteConfirmTitle"),
      translate(locale, "settings", "localAI.deleteConfirmBody", {
        sizeMB: APP_CONFIG.providers.localLLM.approxSizeMB,
      }),
      [
        {
          text: translate(locale, "common", "actions.cancel"),
          style: "cancel",
        },
        {
          text: translate(locale, "common", "actions.delete"),
          style: "destructive",
          onPress: async () => {
            setGemmaDeleting(true);
            try {
              await deleteGemmaModel();
              setPreferOfflineGemma(false);
              setGemmaStatus(await getGemmaModelStatus());
            } finally {
              setGemmaDeleting(false);
            }
          },
        },
      ],
    );
  };

  const handleLogout = async () => {
    await signOut();
    router.replace("/onboarding" as never);
  };

  const localeOptions: Array<{ code: SupportedLocale; label: string }> = [
    { code: "ht", label: translate(locale, "onboarding", "creole") },
    { code: "fr", label: translate(locale, "onboarding", "french") },
  ];

  const userDisplayName =
    user?.fullName?.trim() || translate(locale, "settings", "guestDisplayName");
  const avatarInitial = userDisplayName.charAt(0).toUpperCase() || "?";
  const householdSize = user?.householdSize ?? 1;

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-12"
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile Card */}
        <FadeInView delay={0}>
          <AppCard className="gap-3.5">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-3 flex-1">
                <View className="w-12 h-12 rounded-full bg-primary-soft border border-primary/20 items-center justify-center shrink-0">
                  <Text className="text-lg font-extrabold text-primary">
                    {avatarInitial}
                  </Text>
                </View>

                <View className="flex-1">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                    {translate(locale, "settings", "profileTitle")}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-base font-extrabold text-ink mt-0.5"
                  >
                    {userDisplayName}
                  </Text>
                  {user?.email ? (
                    <Text numberOfLines={1} className="text-xs text-muted">
                      {user.email}
                    </Text>
                  ) : null}
                </View>
              </View>

              {user && (
                <AppButton
                  label={translate(locale, "settings", "editProfile")}
                  onPress={openEditProfileModal}
                  icon="create-outline"
                  variant="secondary"
                  size="sm"
                />
              )}
            </View>

            <View className="flex-row flex-wrap items-center gap-2 pt-2.5 border-t border-border">
              <Badge
                label={translate(locale, "settings", "householdValue", {
                  count: householdSize,
                })}
                icon="people-outline"
                variant="neutral"
              />
              {calorieTarget !== null && (
                <Badge
                  label={translate(locale, "settings", "calorieTargetValue", {
                    kcal: calorieTarget,
                  })}
                  icon="flame-outline"
                  variant="accent"
                />
              )}
            </View>

            {/* Cooking History Row */}
            <AnimatedPressable
              onPress={() => setHistoryModalVisible(true)}
              className="flex-row items-center justify-between pt-3 border-t border-border gap-2"
            >
              <View className="flex-row items-center gap-2.5 flex-1">
                <View className="w-8 h-8 rounded-full bg-primary-soft items-center justify-center shrink-0">
                  <Ionicons
                    name="restaurant-outline"
                    size={16}
                    color={colors.primary}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-ink">
                    {translate(locale, "settings", "cookingHistoryTitle")}
                  </Text>
                  <Text className="text-xs text-muted">
                    {mealsThisWeek === 1
                      ? translate(
                          locale,
                          "settings",
                          "cookingHistoryThisWeekOne",
                        )
                      : translate(locale, "settings", "cookingHistoryThisWeek", {
                          count: mealsThisWeek,
                        })}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                {cookingHistory.length > 0 && (
                  <Badge
                    label={String(cookingHistory.length)}
                    variant="primary"
                  />
                )}
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.muted}
                />
              </View>
            </AnimatedPressable>
          </AppCard>
        </FadeInView>

        {/* Card 1: Language & Appearance */}
        <FadeInView delay={30}>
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
        <FadeInView delay={60}>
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

        {/* Card 3: My Local Market Prices & Local Doum Measure */}
        <FadeInView delay={90}>
          <AppCard className="gap-3.5">
            <AnimatedPressable
              onPress={() => {
                setPriceSearch("");
                setRecentlySavedId(null);
                setPricesModalVisible(true);
              }}
              className="gap-2.5"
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
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.muted}
                />
              </View>

              <View className="flex-row flex-wrap items-center gap-1.5 pl-[52px]">
                <Badge
                  label={`📍 ${activeDepartment.label[locale]}`}
                  variant="primary"
                />
                <Badge
                  label={
                    customPriceCount > 0
                      ? translate(locale, "settings", "customPricesCount", {
                          count: customPriceCount,
                        })
                      : translate(locale, "settings", "defaultPricesHint")
                  }
                  variant="neutral"
                />
              </View>
            </AnimatedPressable>

            {/* Haitian Department & WFP Regional Market Prices */}
            <View className="pt-3 border-t border-border gap-2.5">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-sm font-bold text-ink">
                  {translate(locale, "settings", "location.title")}
                </Text>
                <AppButton
                  label={translate(locale, "settings", "location.detectBtn")}
                  onPress={handleDetectLocation}
                  loading={detectingLocation}
                  icon="locate-outline"
                  variant="secondary"
                  size="sm"
                />
              </View>

              {(locationRegionStatus === "outside_haiti" ||
                locationFeedback === "outside_haiti") && (
                <View className="flex-row items-start gap-2 p-2.5 rounded-xl bg-surface border border-border">
                  <Ionicons
                    name="globe-outline"
                    size={15}
                    color={colors.primary}
                    style={{ marginTop: 1 }}
                  />
                  <Text className="flex-1 text-xs text-ink leading-4">
                    {translate(
                      locale,
                      "settings",
                      "location.outsideHaitiNotice",
                      {
                        appName: APP_CONFIG.appName,
                        currency: APP_CONFIG.currency.code,
                      },
                    )}
                  </Text>
                </View>
              )}

              {locationFeedback === "detected" && (
                <View className="flex-row items-center gap-2 px-3 py-2 rounded-xl bg-primary-soft border border-primary/30">
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={colors.success}
                  />
                  <Text className="flex-1 text-xs font-bold text-primary">
                    {translate(locale, "settings", "location.detectedNotice", {
                      department: activeDepartment.label[locale],
                    })}
                  </Text>
                </View>
              )}

              {(locationFeedback === "denied" ||
                locationFeedback === "error") && (
                <Text className="text-xs text-muted leading-4">
                  {translate(
                    locale,
                    "settings",
                    locationFeedback === "denied"
                      ? "location.permissionDenied"
                      : "location.detectFailed",
                  )}
                </Text>
              )}

              <View className="flex-row flex-wrap gap-1.5">
                {WFP_DEPARTMENTS.map((dept) => {
                  const active = dept.key === activeDepartment.key;
                  return (
                    <AnimatedPressable
                      key={dept.key}
                      onPress={() => handleSelectDepartment(dept.key)}
                      className={`px-2.5 py-1.5 rounded-full border ${
                        active
                          ? "bg-primary border-primary"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          active ? "text-on-primary" : "text-ink"
                        }`}
                      >
                        {dept.label[locale]}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>

              <Text className="text-[11px] text-muted">
                {translate(locale, "settings", "location.wfpAttribution")}
              </Text>
            </View>

            {/* Local Market Doum Calibration: 1 doum = [ 2.5 ] ti mamit */}
            <View className="pt-3 border-t border-border gap-2">
              <View className="gap-0.5">
                <Text className="text-sm font-bold text-ink">
                  {translate(locale, "settings", "doumSizeTitle")}
                </Text>
                <Text className="text-xs text-muted">
                  {translate(locale, "settings", "doumSizeSubtitle")}
                </Text>
              </View>

              <View className="flex-row flex-wrap items-center justify-between gap-2 bg-surface px-3 py-2.5 rounded-xl border border-border">
                <Text className="text-sm font-bold text-ink">
                  1{" "}
                  <Text
                    className={
                      isItalicUnit("doum", locale) ? "italic" : undefined
                    }
                  >
                    {formatUnit("doum", locale)}
                  </Text>{" "}
                  =
                </Text>

                <View className="flex-row items-center gap-2">
                  <AnimatedPressable
                    onPress={() => handleDoumStep(-0.5)}
                    disabled={doumInTiMamit <= MIN_DOUM_IN_TI_MAMIT}
                    className="w-8 h-8 rounded-full bg-card border border-border items-center justify-center"
                  >
                    <Ionicons name="remove" size={16} color={colors.ink} />
                  </AnimatedPressable>

                  <TextInput
                    value={doumInput}
                    onChangeText={setDoumInput}
                    onBlur={handleDoumBlur}
                    onSubmitEditing={handleDoumBlur}
                    keyboardType="decimal-pad"
                    className="min-w-[54px] px-2 py-1 rounded-lg bg-card border border-border text-center text-sm font-extrabold text-ink"
                  />

                  <AnimatedPressable
                    onPress={() => handleDoumStep(0.5)}
                    disabled={doumInTiMamit >= MAX_DOUM_IN_TI_MAMIT}
                    className="w-8 h-8 rounded-full bg-primary items-center justify-center"
                  >
                    <Ionicons name="add" size={16} color={colors.onPrimary} />
                  </AnimatedPressable>

                  <Text className="text-xs font-bold text-muted">
                    {formatUnit("ti_mamit", locale)}
                  </Text>
                </View>
              </View>
            </View>
          </AppCard>
        </FadeInView>

        {/* Card 4: On-Device AI (Gemma 3) */}
        <FadeInView delay={105}>
          <AppCard className="gap-3.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2.5 flex-1">
                <View className="w-9 h-9 rounded-full bg-primary-soft items-center justify-center shrink-0">
                  <Ionicons
                    name="hardware-chip-outline"
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-extrabold text-ink">
                    {translate(locale, "settings", "localAI.title")}
                  </Text>
                  <Text className="text-xs text-muted">
                    {APP_CONFIG.providers.localLLM.modelName}
                  </Text>
                </View>
              </View>

              {gemmaStatus === "ready" ? (
                <Badge
                  label={translate(locale, "settings", "localAI.readyBadge")}
                  variant="success"
                />
              ) : gemmaStatus === "unsupported" ? (
                <Badge
                  label={translate(
                    locale,
                    "settings",
                    "localAI.unsupportedBadge",
                  )}
                  variant="neutral"
                />
              ) : (
                <Badge
                  label={`~${APP_CONFIG.providers.localLLM.approxSizeMB} MB`}
                  variant="neutral"
                />
              )}
            </View>

            {gemmaStatus === "unsupported" && (
              <Text className="text-xs text-muted leading-5">
                {translate(locale, "settings", "localAI.unsupportedHint")}
              </Text>
            )}

            {gemmaStatus === "not_downloaded" && (
              <View className="gap-3">
                <Text className="text-xs text-muted leading-5">
                  {translate(locale, "settings", "localAI.downloadHint", {
                    sizeMB: APP_CONFIG.providers.localLLM.approxSizeMB,
                  })}
                </Text>

                {gemmaDownloading && (
                  <View className="gap-1.5">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-bold text-primary">
                        {translate(locale, "settings", "localAI.downloading", {
                          pct: gemmaProgress,
                        })}
                      </Text>
                      <Text className="text-xs font-bold text-muted">
                        {gemmaProgress}%
                      </Text>
                    </View>
                    <View className="h-2 rounded-full bg-surface border border-border overflow-hidden">
                      <View
                        style={{ width: `${gemmaProgress}%` }}
                        className="h-full rounded-full bg-primary"
                      />
                    </View>
                  </View>
                )}

                {gemmaError && (
                  <Text className="text-xs font-semibold text-danger">
                    {translate(locale, "settings", "localAI.downloadError")}
                  </Text>
                )}

                <AppButton
                  label={
                    gemmaDownloading
                      ? translate(locale, "settings", "localAI.downloading", {
                          pct: gemmaProgress,
                        })
                      : translate(locale, "settings", "localAI.downloadBtn")
                  }
                  onPress={handleDownloadGemma}
                  loading={gemmaDownloading}
                  disabled={gemmaDownloading}
                  icon="cloud-download-outline"
                  variant="primary"
                  size="md"
                  fullWidth
                />
              </View>
            )}

            {gemmaStatus === "ready" && (
              <View className="gap-3">
                <View className="flex-row items-center justify-between gap-3 p-3 rounded-xl bg-surface border border-border">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-sm font-bold text-ink">
                      {translate(locale, "settings", "localAI.forceDemoTitle")}
                    </Text>
                    <Text className="text-xs text-muted leading-4">
                      {translate(
                        locale,
                        "settings",
                        "localAI.forceDemoSubtitle",
                      )}
                    </Text>
                  </View>
                  <Switch
                    value={preferOfflineGemma}
                    onValueChange={setPreferOfflineGemma}
                    trackColor={{
                      false: colors.border,
                      true: colors.primary,
                    }}
                    thumbColor={colors.onPrimary}
                  />
                </View>

                <AppButton
                  label={translate(locale, "settings", "localAI.deleteBtn")}
                  onPress={handleDeleteGemma}
                  loading={gemmaDeleting}
                  disabled={gemmaDeleting}
                  icon="trash-outline"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                />
              </View>
            )}
          </AppCard>
        </FadeInView>

        {/* Card 5: Offline Status, Account & Demo Tools */}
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
                {user?.isGuest
                  ? translate(locale, "settings", "guestMode")
                  : translate(locale, "settings", "localAccountMode")}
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

            {/* Logout Button */}
            <AnimatedPressable
              onPress={handleLogout}
              accessibilityRole="button"
              className="flex-row items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-surface border border-danger/35"
            >
              <Ionicons
                name="log-out-outline"
                size={16}
                color={colors.danger}
              />
              <Text className="text-xs font-bold text-danger">
                {translate(locale, "settings", "logout")}
              </Text>
            </AnimatedPressable>
          </AppCard>
        </FadeInView>

        {/* Non-Medical Disclaimer Footer */}
        <Text className="text-xs text-muted text-center px-2">
          {translate(locale, "common", "disclaimer")}
        </Text>
      </ScrollView>

      {/* Modal 0: Edit User Profile */}
      <BottomSheetModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        title={translate(locale, "settings", "editProfile")}
        subtitle={translate(locale, "settings", "editProfileSubtitle")}
        maxHeightClassName="max-h-[85%]"
      >
        <ScrollView
          contentContainerClassName="gap-3.5 pb-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {translate(locale, "onboarding", "nameLabel")} *
            </Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder={translate(locale, "onboarding", "namePlaceholder")}
              placeholderTextColor={colors.muted}
              autoCapitalize="words"
              className="bg-surface text-ink px-3.5 py-2.5 rounded-xl border border-border text-sm font-medium"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {translate(locale, "onboarding", "emailLabel")}
            </Text>
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder={translate(locale, "onboarding", "emailPlaceholder")}
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              className="bg-surface text-ink px-3.5 py-2.5 rounded-xl border border-border text-sm font-medium"
            />
          </View>

          {/* Household Size */}
          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {translate(locale, "settings", "householdLabel")}
            </Text>
            <View className="flex-row gap-2">
              {HOUSEHOLD_OPTIONS.map((count) => {
                const active = editHousehold === count;
                const label =
                  count === 4
                    ? translate(locale, "onboarding", "personCountPlus")
                    : translate(locale, "onboarding", "personCount", { count });
                return (
                  <AnimatedPressable
                    key={count}
                    onPress={() => setEditHousehold(count)}
                    className={`flex-1 py-2.5 px-1.5 rounded-xl border items-center justify-center ${
                      active
                        ? "bg-primary border-primary"
                        : "bg-surface border-border"
                    }`}
                  >
                    <Text
                      numberOfLines={1}
                      className={`text-xs font-bold ${
                        active ? "text-on-primary" : "text-ink"
                      }`}
                    >
                      {label}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>

          {/* Body Stats */}
          <View className="flex-row gap-2.5">
            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-bold text-muted">
                {translate(locale, "onboarding", "ageLabel")}
              </Text>
              <TextInput
                value={editAge}
                onChangeText={setEditAge}
                keyboardType="numeric"
                placeholder={translate(locale, "onboarding", "agePlaceholder")}
                placeholderTextColor={colors.muted}
                className="bg-surface text-ink px-3 py-2.5 rounded-xl border border-border text-sm font-semibold text-center"
              />
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-bold text-muted">
                {translate(locale, "onboarding", "heightLabel")}
              </Text>
              <TextInput
                value={editHeight}
                onChangeText={setEditHeight}
                keyboardType="numeric"
                placeholder={translate(
                  locale,
                  "onboarding",
                  "heightPlaceholder",
                )}
                placeholderTextColor={colors.muted}
                className="bg-surface text-ink px-3 py-2.5 rounded-xl border border-border text-sm font-semibold text-center"
              />
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-bold text-muted">
                {translate(locale, "onboarding", "weightLabel")}
              </Text>
              <TextInput
                value={editWeight}
                onChangeText={setEditWeight}
                keyboardType="numeric"
                placeholder={translate(
                  locale,
                  "onboarding",
                  "weightPlaceholder",
                )}
                placeholderTextColor={colors.muted}
                className="bg-surface text-ink px-3 py-2.5 rounded-xl border border-border text-sm font-semibold text-center"
              />
            </View>
          </View>

          {/* Activity Level */}
          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {translate(locale, "onboarding", "activityTitle")}
            </Text>
            <View className="flex-row gap-2">
              {ACTIVITY_OPTIONS.map((level) => {
                const active = editActivity === level;
                return (
                  <AnimatedPressable
                    key={level}
                    onPress={() => setEditActivity(level)}
                    className={`flex-1 py-2.5 px-2 rounded-xl border items-center justify-center ${
                      active
                        ? "bg-primary border-primary"
                        : "bg-surface border-border"
                    }`}
                  >
                    <Text
                      numberOfLines={1}
                      className={`text-xs font-bold ${
                        active ? "text-on-primary" : "text-ink"
                      }`}
                    >
                      {translate(locale, "onboarding", `activity.${level}`)}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>

          {/* Kitchen Equipment Pills */}
          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {translate(locale, "settings", "equipmentTitle")}
            </Text>
            <Text className="text-[11px] text-muted">
              {translate(locale, "settings", "equipmentHint")}
            </Text>
            <View className="flex-row flex-wrap gap-2 pt-0.5">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const active = editEquipment.includes(eq);
                return (
                  <AnimatedPressable
                    key={eq}
                    onPress={() => toggleEditEquipment(eq)}
                    className={`flex-row items-center gap-1.5 px-3 py-2 rounded-full border ${
                      active
                        ? "bg-primary border-primary"
                        : "bg-surface border-border"
                    }`}
                  >
                    {active && (
                      <Ionicons
                        name="checkmark"
                        size={13}
                        color={colors.onPrimary}
                      />
                    )}
                    <Text
                      className={`text-xs font-bold ${
                        active ? "text-on-primary" : "text-ink"
                      }`}
                    >
                      {translate(locale, "settings", `equipment.${eq}`)}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>

          <View className="flex-row items-center gap-2.5 pt-2">
            <AppButton
              label={translate(locale, "common", "actions.cancel")}
              onPress={() => setProfileModalVisible(false)}
              variant="secondary"
              size="md"
              className="flex-1"
            />
            <AppButton
              label={translate(locale, "common", "actions.save")}
              onPress={handleSaveProfile}
              loading={savingProfile}
              disabled={!editName.trim()}
              variant="primary"
              size="md"
              className="flex-1"
            />
          </View>
        </ScrollView>
      </BottomSheetModal>

      {/* Modal 0B: Cooking History */}
      <BottomSheetModal
        visible={historyModalVisible}
        onClose={() => setHistoryModalVisible(false)}
        title={translate(locale, "settings", "cookingHistoryTitle")}
        subtitle={translate(locale, "settings", "cookingHistorySubtitle")}
        maxHeightClassName="max-h-[82%]"
      >
        <View className="p-3.5 rounded-xl bg-primary-soft border border-primary/25 gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 flex-1">
              <Ionicons
                name="calendar-outline"
                size={16}
                color={colors.primary}
              />
              <Text className="text-xs font-extrabold text-primary flex-1">
                {translate(locale, "settings", "cookingHistoryWeekSpend", {
                  count: mealsThisWeek,
                  spent: spentThisWeekHTG,
                  currency: APP_CONFIG.currency.code,
                })}
              </Text>
            </View>
            <Badge
              label={translate(locale, "settings", "cookingHistoryWeeklyBudget", {
                budget: weeklyBudgetHTG,
                currency: APP_CONFIG.currency.code,
              })}
              variant={isWeeklySpendOver ? "warning" : "neutral"}
            />
          </View>

          <View className="h-1.5 rounded-full bg-border overflow-hidden">
            <View
              className={`h-full rounded-full ${
                isWeeklySpendOver ? "bg-accent" : "bg-primary"
              }`}
              style={{ width: `${Math.round(weeklySpendRatio * 100)}%` }}
            />
          </View>
        </View>

        {cookingHistory.length === 0 ? (
          <View className="py-8 items-center gap-2 px-4">
            <Ionicons
              name="restaurant-outline"
              size={28}
              color={colors.muted}
            />
            <Text className="text-xs text-muted text-center leading-5">
              {translate(locale, "settings", "cookingHistoryEmpty")}
            </Text>
          </View>
        ) : (
          <FlatList
            data={cookingHistory}
            keyExtractor={(item) => item.id}
            ItemSeparatorComponent={() => <View className="h-2" />}
            contentContainerStyle={{ paddingBottom: 16 }}
            renderItem={({ item }) => (
              <View className="flex-row items-center justify-between p-3.5 rounded-xl bg-surface border border-border gap-3">
                <View className="flex-1 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-bold text-ink"
                  >
                    {item.title[locale]}
                  </Text>
                  <Text className="text-xs text-muted">
                    {formatCookedDate(item.cookedAt, locale)} •{" "}
                    {translate(locale, "common", "status.servings", {
                      count: item.servings,
                    })}
                  </Text>
                </View>

                <Badge
                  label={`~${item.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
                  variant="primary"
                />
              </View>
            )}
          />
        )}
      </BottomSheetModal>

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
        <View className="gap-2 pb-2 border-b border-border">
          <View className="flex-row items-center justify-between gap-2">
            <Badge
              label={`📍 ${activeDepartment.label[locale]}`}
              variant="primary"
            />
            <AppButton
              label={translate(locale, "settings", "location.detectShortBtn")}
              onPress={handleDetectLocation}
              loading={detectingLocation}
              icon="locate-outline"
              variant="secondary"
              size="sm"
            />
          </View>

          {(locationRegionStatus === "outside_haiti" ||
            locationFeedback === "outside_haiti") && (
            <View className="flex-row items-start gap-2 p-2 rounded-xl bg-surface border border-border">
              <Ionicons
                name="globe-outline"
                size={14}
                color={colors.primary}
                style={{ marginTop: 1 }}
              />
              <Text className="flex-1 text-[11px] text-ink leading-4">
                {translate(locale, "settings", "location.outsideHaitiNotice", {
                  appName: APP_CONFIG.appName,
                  currency: APP_CONFIG.currency.code,
                })}
              </Text>
            </View>
          )}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
          >
            {WFP_DEPARTMENTS.map((dept) => {
              const active = dept.key === activeDepartment.key;
              return (
                <AnimatedPressable
                  key={dept.key}
                  onPress={() => handleSelectDepartment(dept.key)}
                  className={`px-2.5 py-1.5 rounded-full border ${
                    active
                      ? "bg-primary border-primary"
                      : "bg-surface border-border"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? "text-on-primary" : "text-ink"
                    }`}
                  >
                    {dept.label[locale]}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>

          <Text className="text-[11px] text-muted">
            {translate(locale, "settings", "location.wfpAttribution")}
          </Text>
        </View>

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
            const currentPrice = getResolvedIngredientPriceHTG(
              ing.id,
              localPriceMap,
              customIngredients,
              selectedDepartment,
            );
            const isCustomized =
              ing.id in localPriceMap ||
              ing.id in ingredientOverrides ||
              ing.id.startsWith("custom_");
            const isSaved = recentlySavedId === ing.id;

            return (
              <AnimatedPressable
                onPress={() => openEditMarketIngredient(ing)}
                className="p-3.5 rounded-xl bg-surface border border-border flex-row items-center justify-between gap-2.5"
              >
                <IngredientThumbnail ingredient={ing} />
                <View className="flex-1">
                  <View className="flex-row items-center gap-1.5 flex-wrap">
                    <Text className="text-sm font-bold text-ink">
                      {ing.name[locale]}
                    </Text>
                    {isCustomized && (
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
                    1{" "}
                    <Text
                      className={
                        isItalicUnit(ing.defaultUnit, locale)
                          ? "italic"
                          : undefined
                      }
                    >
                      {formatUnit(ing.defaultUnit, locale)}
                    </Text>
                  </Text>
                </View>

                <View className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border">
                  <Text className="text-xs font-extrabold text-primary">
                    {currentPrice} {APP_CONFIG.currency.code}
                  </Text>
                  <Ionicons
                    name="pencil-outline"
                    size={12}
                    color={colors.primary}
                  />
                </View>
              </AnimatedPressable>
            );
          }}
        />
      </BottomSheetModal>

      {/* Modal 3: Unified Edit Ingredient Modal (Name, Photo, Unit, Price, Reset/Delete) */}
      <EditIngredientModal
        ingredient={editingMarketIngredient}
        onSaved={(id) => setRecentlySavedId(id)}
        onClose={() => {
          setEditingMarketIngredient(null);
          if (reopenPricesAfterEdit) {
            setReopenPricesAfterEdit(false);
            setTimeout(() => setPricesModalVisible(true), 180);
          }
        }}
      />
    </View>
  );
}
