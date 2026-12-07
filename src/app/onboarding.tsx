import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AnimatedPressable } from "../components/AnimatedPressable";
import { FadeInView } from "../components/FadeInView";
import { AppButton, AppCard, Badge } from "../components/ui";
import { APP_CONFIG, SupportedLocale } from "../config/app.config";
import { ActivityLevel } from "../core/interfaces/types";
import { DEMO_SEED, getWfpDepartment, WFP_DEPARTMENTS } from "../data";
import { translate } from "../i18n";
import { detectHaitiDepartment } from "../providers/location/haitiLocation";
import { useAppStore, WeightGoal } from "../store/useAppStore";
import { useAuthStore } from "../store/useAuthStore";
import { useKitchenStore } from "../store/useKitchenStore";
import { useThemeColors } from "../theme/useThemeColors";

const HOUSEHOLD_OPTIONS = [1, 2, 3, 4] as const;
const ACTIVITY_OPTIONS: ActivityLevel[] = ["sedentary", "moderate", "active"];

function parseOptionalNumber(raw: string): number | undefined {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const setWeightGoal = useAppStore((s) => s.setWeightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const dailyBudgetHTG = useAppStore((s) => s.dailyBudgetHTG);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);
  const setSelectedDepartment = useAppStore((s) => s.setSelectedDepartment);
  const locationRegionStatus = useAppStore((s) => s.locationRegionStatus);
  const setLocationRegionStatus = useAppStore((s) => s.setLocationRegionStatus);

  const localAccounts = useAuthStore((s) => s.localAccounts);
  const createAccount = useAuthStore((s) => s.createAccount);
  const signInLocal = useAuthStore((s) => s.signInLocal);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const recalculateForDepartment = useKitchenStore(
    (s) => s.recalculateForDepartment,
  );
  const colors = useThemeColors();

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [nameError, setNameError] = useState(false);
  const [householdSize, setHouseholdSize] = useState<number>(1);
  const [ageInput, setAgeInput] = useState("");
  const [heightInput, setHeightInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("moderate");
  const [submitting, setSubmitting] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<
    "detected" | "outside_haiti" | "denied" | "error" | null
  >(null);

  const activeDepartment = getWfpDepartment(selectedDepartment);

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

  const locales: Array<{ code: SupportedLocale; label: string; sub: string }> =
    [
      {
        code: "ht",
        label: translate(locale, "onboarding", "creole"),
        sub: "Defo / Par défaut",
      },
      {
        code: "fr",
        label: translate(locale, "onboarding", "french"),
        sub: "Français",
      },
    ];

  const goals: Array<{
    key: WeightGoal;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    { key: "maintain", icon: "checkmark-circle-outline" },
    { key: "lose", icon: "trending-down-outline" },
    { key: "gain", icon: "trending-up-outline" },
  ];

  const introHighlights: Array<{
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    { key: "local", icon: "wallet-outline" },
    { key: "planner", icon: "calendar-outline" },
    { key: "offlineAi", icon: "sparkles-outline" },
  ];

  const primarySavedAccount = localAccounts[0];

  const handleStep1Next = () => {
    if (!fullName.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setStep(2);
  };

  const handleSignInExisting = async (userId: string) => {
    if (submitting || loadingDemo) return;
    setSubmitting(true);
    try {
      await signInLocal(userId);
      router.replace("/(tabs)" as never);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAccount = async (includeBodyStats: boolean) => {
    if (submitting || loadingDemo) return;
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setStep(1);
      setNameError(true);
      return;
    }

    setSubmitting(true);
    try {
      await createAccount({
        fullName: trimmedName,
        email: email.trim() || undefined,
        weightGoal,
        restrictions,
        dailyBudgetHTG,
        householdSize,
        activityLevel,
        age: includeBodyStats ? parseOptionalNumber(ageInput) : undefined,
        heightCm: includeBodyStats
          ? parseOptionalNumber(heightInput)
          : undefined,
        weightKg: includeBodyStats
          ? parseOptionalNumber(weightInput)
          : undefined,
        isGuest: false,
      });
      router.replace("/(tabs)" as never);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoStart = async () => {
    if (loadingDemo || submitting) return;
    setLoadingDemo(true);
    try {
      const demoName =
        fullName.trim() || translate(locale, "onboarding", "demoName");
      setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
      await createAccount({
        fullName: demoName,
        email: email.trim() || undefined,
        weightGoal,
        restrictions,
        dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
        householdSize,
        activityLevel,
        age: parseOptionalNumber(ageInput),
        heightCm: parseOptionalNumber(heightInput),
        weightKg: parseOptionalNumber(weightInput),
        isGuest: false,
      });
      await loadDemoData(
        {
          weightGoal,
          restrictions,
          dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
        },
        householdSize,
      );
      router.replace("/(tabs)" as never);
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="p-5 gap-5 pb-10 flex-grow"
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 0: Calm Welcome Intro Presentation */}
          {step === 0 && (
            <FadeInView key="step-0" delay={0}>
              <View className="gap-6">
                {/* Clean Top Bar with Compact Language Switcher */}
                <View className="flex-row items-center justify-end">
                  <View className="flex-row bg-surface p-1 rounded-full border border-border">
                    {(["ht", "fr"] as SupportedLocale[]).map((code) => {
                      const active = locale === code;
                      return (
                        <AnimatedPressable
                          key={code}
                          onPress={() => setLocale(code)}
                          className={`px-3.5 py-1.5 rounded-full ${
                            active ? "bg-primary" : "bg-transparent"
                          }`}
                        >
                          <Text
                            className={`text-xs font-bold ${
                              active ? "text-on-primary" : "text-muted"
                            }`}
                          >
                            {code === "ht"
                              ? translate(locale, "onboarding", "intro.langHt")
                              : translate(locale, "onboarding", "intro.langFr")}
                          </Text>
                        </AnimatedPressable>
                      );
                    })}
                  </View>
                </View>

                {/* Centered Brand Hero */}
                <View className="items-center gap-2.5 pt-2 px-2">
                  <View className="w-16 h-16 rounded-2xl bg-primary items-center justify-center">
                    <Ionicons
                      name="restaurant"
                      size={32}
                      color={colors.onPrimary}
                    />
                  </View>

                  <Text className="text-2xl font-extrabold text-ink text-center mt-1">
                    {APP_CONFIG.appName}
                  </Text>

                  <Text
                    className="text-2xl text-primary text-center"
                    style={{
                      fontFamily: Platform.select({
                        ios: "Noteworthy-Bold",
                        android: "cursive",
                        default: "serif",
                      }),
                      fontStyle: "italic",
                    }}
                  >
                    {APP_CONFIG.splashMotto}
                  </Text>

                  <Text className="text-sm text-muted text-center leading-5 max-w-[310px] mt-1">
                    {translate(locale, "onboarding", "intro.subtitle")}
                  </Text>
                </View>

                {/* 3 Clean Scannable Value Cards */}
                <View className="gap-3">
                  {introHighlights.map((item) => (
                    <AppCard
                      key={item.key}
                      className="flex-row items-center gap-3.5 p-3.5"
                    >
                      <View className="w-10 h-10 rounded-xl bg-primary-soft items-center justify-center shrink-0">
                        <Ionicons
                          name={item.icon}
                          size={20}
                          color={colors.primary}
                        />
                      </View>
                      <View className="flex-1 gap-0.5">
                        <Text className="text-sm font-extrabold text-ink">
                          {translate(
                            locale,
                            "onboarding",
                            `intro.cards.${item.key}.title`,
                          )}
                        </Text>
                        <Text className="text-xs text-muted leading-4">
                          {translate(
                            locale,
                            "onboarding",
                            `intro.cards.${item.key}.body`,
                          )}
                        </Text>
                      </View>
                    </AppCard>
                  ))}
                </View>

                {/* Primary CTA + Optional 1-tap Saved Account Shortcut */}
                <View className="gap-3 pt-1">
                  <AppButton
                    label={translate(locale, "onboarding", "intro.startCta")}
                    onPress={() => setStep(1)}
                    icon="arrow-forward"
                    iconPosition="right"
                    variant="primary"
                    size="lg"
                    fullWidth
                  />

                  {primarySavedAccount && (
                    <AnimatedPressable
                      onPress={() =>
                        handleSignInExisting(primarySavedAccount.id)
                      }
                      disabled={submitting}
                      className="py-2 px-3 items-center justify-center flex-row gap-1.5"
                    >
                      <Text className="text-xs font-bold text-primary">
                        {translate(locale, "onboarding", "continueAs", {
                          name: primarySavedAccount.fullName,
                        })}
                      </Text>
                      <Ionicons
                        name="arrow-forward"
                        size={13}
                        color={colors.primary}
                      />
                    </AnimatedPressable>
                  )}
                </View>
              </View>
            </FadeInView>
          )}

          {/* Top Brand + 3-Segment Progress Bar (Steps 1–3) */}
          {step >= 1 && (
            <FadeInView delay={0}>
              <View className="gap-3">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2.5">
                    {step === 1 && (
                      <AnimatedPressable
                        onPress={() => setStep(0)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translate(
                          locale,
                          "common",
                          "actions.back",
                        )}
                        className="w-8 h-8 rounded-lg bg-surface border border-border items-center justify-center"
                      >
                        <Ionicons
                          name="chevron-back"
                          size={18}
                          color={colors.ink}
                        />
                      </AnimatedPressable>
                    )}
                    <View className="w-10 h-10 rounded-xl bg-primary items-center justify-center">
                      <Ionicons
                        name="restaurant"
                        size={20}
                        color={colors.onPrimary}
                      />
                    </View>
                    <Text className="text-lg font-extrabold text-primary">
                      {translate(locale, "onboarding", "welcome")}
                    </Text>
                  </View>
                  <Text className="text-xs font-bold text-muted">
                    {translate(locale, "onboarding", "stepOf", {
                      current: step,
                      total: 3,
                    })}
                  </Text>
                </View>

                {/* 3-Segment Progress Bar */}
                <View className="flex-row gap-2">
                  {[1, 2, 3].map((segment) => (
                    <View
                      key={segment}
                      className={`flex-1 h-1.5 rounded-full ${
                        segment <= step ? "bg-primary" : "bg-border"
                      }`}
                    />
                  ))}
                </View>
              </View>
            </FadeInView>
          )}

          {/* STEP 1: Language & Who's Cooking */}
          {step === 1 && (
            <FadeInView key="step-1" delay={20}>
              <View className="gap-4">
                {/* Language Cards */}
                <View className="gap-2.5">
                  <Text className="text-sm font-bold text-ink">
                    {translate(locale, "onboarding", "chooseLanguage")}
                  </Text>
                  <View className="flex-row gap-3">
                    {locales.map((item) => {
                      const active = locale === item.code;
                      return (
                        <AnimatedPressable
                          key={item.code}
                          onPress={() => setLocale(item.code)}
                          className={`flex-1 p-3.5 rounded-2xl border-2 ${
                            active
                              ? "border-primary bg-primary-soft"
                              : "border-border bg-card"
                          }`}
                        >
                          <Text className="text-sm font-bold text-ink">
                            {item.label}
                          </Text>
                          <Text className="text-xs text-muted mt-0.5">
                            {item.sub}
                          </Text>
                        </AnimatedPressable>
                      );
                    })}
                  </View>
                </View>

                {/* Name & Email Card */}
                <AppCard className="gap-3.5">
                  <Text className="text-lg font-extrabold text-ink">
                    {translate(locale, "onboarding", "step1Title")}
                  </Text>

                  <View className="gap-1.5">
                    <Text className="text-xs font-bold text-muted">
                      {translate(locale, "onboarding", "nameLabel")} *
                    </Text>
                    <TextInput
                      value={fullName}
                      onChangeText={(text) => {
                        setFullName(text);
                        if (nameError && text.trim()) setNameError(false);
                      }}
                      placeholder={translate(
                        locale,
                        "onboarding",
                        "namePlaceholder",
                      )}
                      placeholderTextColor={colors.muted}
                      autoCapitalize="words"
                      returnKeyType="next"
                      className={`bg-surface text-ink px-3.5 py-3 rounded-xl border text-sm font-medium ${
                        nameError ? "border-danger" : "border-border"
                      }`}
                    />
                    {nameError && (
                      <Text className="text-xs font-semibold text-danger">
                        {translate(locale, "onboarding", "nameRequired")}
                      </Text>
                    )}
                  </View>

                  <View className="gap-1.5">
                    <Text className="text-xs font-bold text-muted">
                      {translate(locale, "onboarding", "emailLabel")}
                    </Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder={translate(
                        locale,
                        "onboarding",
                        "emailPlaceholder",
                      )}
                      placeholderTextColor={colors.muted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      className="bg-surface text-ink px-3.5 py-3 rounded-xl border border-border text-sm font-medium"
                    />
                  </View>

                  <AppButton
                    label={translate(locale, "common", "actions.continue")}
                    onPress={handleStep1Next}
                    icon="arrow-forward"
                    iconPosition="right"
                    variant="primary"
                    size="lg"
                    fullWidth
                  />
                </AppCard>

                {/* Saved Local Accounts (1-tap sign back in) */}
                {localAccounts.length > 0 && (
                  <AppCard className="gap-2.5">
                    <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "onboarding", "savedAccountsTitle")}
                    </Text>
                    {localAccounts.map((acc) => {
                      const initial =
                        acc.fullName.trim().charAt(0).toUpperCase() || "?";
                      return (
                        <AnimatedPressable
                          key={acc.id}
                          onPress={() => handleSignInExisting(acc.id)}
                          disabled={submitting}
                          className="flex-row items-center justify-between p-3 rounded-xl bg-surface border border-border gap-3"
                        >
                          <View className="flex-row items-center gap-3 flex-1">
                            <View className="w-9 h-9 rounded-full bg-primary-soft items-center justify-center">
                              <Text className="text-sm font-extrabold text-primary">
                                {initial}
                              </Text>
                            </View>
                            <View className="flex-1">
                              <Text
                                numberOfLines={1}
                                className="text-sm font-bold text-ink"
                              >
                                {translate(locale, "onboarding", "continueAs", {
                                  name: acc.fullName,
                                })}
                              </Text>
                              {acc.email ? (
                                <Text
                                  numberOfLines={1}
                                  className="text-xs text-muted"
                                >
                                  {acc.email}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={colors.muted}
                          />
                        </AnimatedPressable>
                      );
                    })}
                  </AppCard>
                )}

                <AppButton
                  label={translate(locale, "onboarding", "demoShortcut")}
                  onPress={handleDemoStart}
                  loading={loadingDemo}
                  icon="flash-outline"
                  variant="accent"
                  size="md"
                  fullWidth
                />
              </View>
            </FadeInView>
          )}

          {/* STEP 2: Goal & Household */}
          {step === 2 && (
            <FadeInView key="step-2" delay={20}>
              <View className="gap-4">
                <AppCard className="gap-4">
                  <Text className="text-lg font-extrabold text-ink">
                    {translate(locale, "onboarding", "step2Title")}
                  </Text>

                  {/* Weight Goal Cards */}
                  <View className="gap-2">
                    <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "onboarding", "goalTitle")}
                    </Text>
                    <View className="gap-2">
                      {goals.map((g) => {
                        const active = weightGoal === g.key;
                        return (
                          <AnimatedPressable
                            key={g.key}
                            onPress={() => setWeightGoal(g.key)}
                            className={`flex-row items-center gap-3 p-3.5 rounded-xl border ${
                              active
                                ? "border-primary bg-primary-soft"
                                : "border-border bg-surface"
                            }`}
                          >
                            <Ionicons
                              name={g.icon}
                              size={20}
                              color={active ? colors.primary : colors.muted}
                            />
                            <Text className="text-sm font-bold text-ink">
                              {translate(locale, "onboarding", `goals.${g.key}`)}
                            </Text>
                          </AnimatedPressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Household Size Pills */}
                  <View className="gap-2 pt-2 border-t border-border">
                    <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "onboarding", "householdTitle")}
                    </Text>
                    <View className="flex-row gap-2">
                      {HOUSEHOLD_OPTIONS.map((count) => {
                        const active = householdSize === count;
                        const label =
                          count === 4
                            ? translate(locale, "onboarding", "personCountPlus")
                            : translate(locale, "onboarding", "personCount", {
                                count,
                              });
                        return (
                          <AnimatedPressable
                            key={count}
                            onPress={() => setHouseholdSize(count)}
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

                  {/* Local Market Department & Offline GPS Detection */}
                  <View className="gap-2.5 pt-2 border-t border-border">
                    <View className="flex-row flex-wrap items-center justify-between gap-2">
                      <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                        {translate(locale, "onboarding", "location.title")}
                      </Text>
                      <Badge
                        label={`📍 ${activeDepartment.label[locale]}`}
                        variant="primary"
                      />
                    </View>

                    <Text className="text-xs text-muted leading-4">
                      {translate(locale, "onboarding", "location.subtitle", {
                        currency: APP_CONFIG.currency.code,
                      })}
                    </Text>

                    <AppButton
                      label={
                        detectingLocation
                          ? translate(
                              locale,
                              "onboarding",
                              "location.detecting",
                            )
                          : translate(
                              locale,
                              "onboarding",
                              "location.detectBtn",
                            )
                      }
                      onPress={handleDetectLocation}
                      loading={detectingLocation}
                      icon="locate-outline"
                      variant="secondary"
                      size="sm"
                      fullWidth
                    />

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
                            "onboarding",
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
                          {translate(
                            locale,
                            "onboarding",
                            "location.detectedNotice",
                            { department: activeDepartment.label[locale] },
                          )}
                        </Text>
                      </View>
                    )}

                    {(locationFeedback === "denied" ||
                      locationFeedback === "error") && (
                      <Text className="text-xs text-muted leading-4">
                        {translate(
                          locale,
                          "onboarding",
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
                      {translate(
                        locale,
                        "onboarding",
                        "location.wfpAttribution",
                      )}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-2.5 pt-1">
                    <AppButton
                      label={translate(locale, "common", "actions.back")}
                      onPress={() => setStep(1)}
                      variant="secondary"
                      size="md"
                      className="flex-1"
                    />
                    <AppButton
                      label={translate(locale, "common", "actions.continue")}
                      onPress={() => setStep(3)}
                      icon="arrow-forward"
                      iconPosition="right"
                      variant="primary"
                      size="md"
                      className="flex-1"
                    />
                  </View>
                </AppCard>
              </View>
            </FadeInView>
          )}

          {/* STEP 3: Optional Body Info & Finish */}
          {step === 3 && (
            <FadeInView key="step-3" delay={20}>
              <View className="gap-4">
                <AppCard className="gap-4">
                  <View className="gap-1">
                    <Text className="text-lg font-extrabold text-ink">
                      {translate(locale, "onboarding", "step3Title")}
                    </Text>
                    <Text className="text-xs text-muted leading-4">
                      {translate(locale, "onboarding", "step3Subtitle")}
                    </Text>
                  </View>

                  {/* Age / Height / Weight Compact Row */}
                  <View className="flex-row gap-2.5">
                    <View className="flex-1 gap-1.5">
                      <Text className="text-xs font-bold text-muted">
                        {translate(locale, "onboarding", "ageLabel")}
                      </Text>
                      <TextInput
                        value={ageInput}
                        onChangeText={setAgeInput}
                        keyboardType="numeric"
                        placeholder={translate(
                          locale,
                          "onboarding",
                          "agePlaceholder",
                        )}
                        placeholderTextColor={colors.muted}
                        className="bg-surface text-ink px-3 py-2.5 rounded-xl border border-border text-sm font-semibold text-center"
                      />
                    </View>

                    <View className="flex-1 gap-1.5">
                      <Text className="text-xs font-bold text-muted">
                        {translate(locale, "onboarding", "heightLabel")}
                      </Text>
                      <TextInput
                        value={heightInput}
                        onChangeText={setHeightInput}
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
                        value={weightInput}
                        onChangeText={setWeightInput}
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

                  {/* Activity Level Pills */}
                  <View className="gap-2">
                    <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                      {translate(locale, "onboarding", "activityTitle")}
                    </Text>
                    <View className="flex-row gap-2">
                      {ACTIVITY_OPTIONS.map((level) => {
                        const active = activityLevel === level;
                        return (
                          <AnimatedPressable
                            key={level}
                            onPress={() => setActivityLevel(level)}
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
                              {translate(
                                locale,
                                "onboarding",
                                `activity.${level}`,
                              )}
                            </Text>
                          </AnimatedPressable>
                        );
                      })}
                    </View>
                  </View>

                  <View className="gap-2.5 pt-1">
                    <AppButton
                      label={translate(
                        locale,
                        "onboarding",
                        "createAccountBtn",
                      )}
                      onPress={() => handleCreateAccount(true)}
                      loading={submitting}
                      variant="primary"
                      size="lg"
                      fullWidth
                    />

                    <View className="flex-row items-center justify-between gap-2">
                      <AppButton
                        label={translate(locale, "common", "actions.back")}
                        onPress={() => setStep(2)}
                        variant="ghost"
                        size="sm"
                      />
                      <AppButton
                        label={translate(locale, "onboarding", "skipForNow")}
                        onPress={() => handleCreateAccount(false)}
                        disabled={submitting}
                        variant="ghost"
                        size="sm"
                      />
                    </View>
                  </View>
                </AppCard>

                <AppButton
                  label={translate(locale, "onboarding", "demoShortcut")}
                  onPress={handleDemoStart}
                  loading={loadingDemo}
                  icon="flash-outline"
                  variant="accent"
                  size="md"
                  fullWidth
                />
              </View>
            </FadeInView>
          )}

          <Text className="text-xs text-muted text-center px-2">
            {translate(locale, "common", "disclaimer")}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
