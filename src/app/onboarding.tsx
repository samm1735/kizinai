import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AnimatedPressable } from "../components/AnimatedPressable";
import { FadeInView } from "../components/FadeInView";
import { AppButton } from "../components/ui";
import { SupportedLocale } from "../config/app.config";
import { DEMO_SEED } from "../data";
import { translate } from "../i18n";
import { useAppStore, WeightGoal } from "../store/useAppStore";
import { useKitchenStore } from "../store/useKitchenStore";
import { useThemeColors } from "../theme/useThemeColors";

export default function OnboardingScreen() {
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const setWeightGoal = useAppStore((s) => s.setWeightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const colors = useThemeColors();

  const [loadingDemo, setLoadingDemo] = useState(false);

  const handleStart = () => {
    completeOnboarding();
    router.replace("/(tabs)" as never);
  };

  const handleDemoStart = async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
      await loadDemoData({
        weightGoal,
        restrictions,
        dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
      });
      completeOnboarding();
      router.replace("/(tabs)" as never);
    } finally {
      setLoadingDemo(false);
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

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView contentContainerClassName="p-6 gap-6 pb-10">
        <FadeInView delay={0}>
          <View className="items-center mt-4 gap-2.5">
            <View className="w-16 h-16 rounded-2xl bg-primary items-center justify-center">
              <Ionicons name="restaurant" size={32} color={colors.onPrimary} />
            </View>
            <Text className="text-3xl font-extrabold text-primary text-center">
              {translate(locale, "onboarding", "welcome")}
            </Text>
            <Text className="text-sm text-muted text-center">
              {translate(locale, "common", "tagline")}
            </Text>
          </View>
        </FadeInView>

        <FadeInView delay={40}>
          <View className="gap-3">
            <Text className="text-base font-bold text-ink">
              {translate(locale, "onboarding", "chooseLanguage")}
            </Text>
            <View className="flex-row gap-3">
              {locales.map((item) => {
                const active = locale === item.code;
                return (
                  <AnimatedPressable
                    key={item.code}
                    onPress={() => setLocale(item.code)}
                    className={`flex-1 p-4 rounded-2xl border-2 ${
                      active
                        ? "border-primary bg-primary-soft"
                        : "border-border bg-card"
                    }`}
                  >
                    <Text className="text-base font-bold text-ink">
                      {item.label}
                    </Text>
                    <Text className="text-xs text-muted mt-1">{item.sub}</Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={80}>
          <View className="gap-3">
            <Text className="text-base font-bold text-ink">
              {translate(locale, "onboarding", "goalTitle")}
            </Text>
            <View className="gap-2.5">
              {goals.map((g) => {
                const active = weightGoal === g.key;
                return (
                  <AnimatedPressable
                    key={g.key}
                    onPress={() => setWeightGoal(g.key)}
                    className={`flex-row items-center gap-3 p-4 rounded-2xl border ${
                      active
                        ? "border-primary bg-primary-soft"
                        : "border-border bg-card"
                    }`}
                  >
                    <Ionicons
                      name={g.icon}
                      size={22}
                      color={active ? colors.primary : colors.muted}
                    />
                    <Text className="text-base font-semibold text-ink">
                      {translate(locale, "onboarding", `goals.${g.key}`)}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={120}>
          <View className="gap-3 mt-2">
            <AppButton
              label={translate(locale, "onboarding", "startBtn")}
              onPress={handleStart}
              variant="primary"
              size="lg"
              fullWidth
            />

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

        <Text className="text-xs text-muted text-center">
          {translate(locale, "common", "disclaimer")}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
