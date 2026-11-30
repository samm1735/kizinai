import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SupportedLocale } from "../config/app.config";
import { DEMO_SEED } from "../data";
import { useAppStore, WeightGoal } from "../store/useAppStore";
import { useKitchenStore } from "../store/useKitchenStore";

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    locale,
    setLocale,
    weightGoal,
    setWeightGoal,
    restrictions,
    setDailyBudgetHTG,
    completeOnboarding,
    t,
  } = useAppStore();
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);

  const handleStart = () => {
    completeOnboarding();
    router.replace("/(tabs)" as never);
  };

  const handleDemoStart = async () => {
    setDailyBudgetHTG(DEMO_SEED.dailyBudgetHTG);
    await loadDemoData({
      weightGoal,
      restrictions,
      dailyBudgetHTG: DEMO_SEED.dailyBudgetHTG,
    });
    completeOnboarding();
    router.replace("/(tabs)" as never);
  };

  const locales: Array<{ code: SupportedLocale; label: string; sub: string }> =
    [
      {
        code: "ht",
        label: t("onboarding", "creole"),
        sub: "Defo / Par défaut",
      },
      { code: "fr", label: t("onboarding", "french"), sub: "Français" },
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
    <SafeAreaView className="flex-1 bg-white dark:bg-slate-950">
      <ScrollView contentContainerClassName="p-6 gap-6">
        <View className="items-center mt-4 gap-2">
          <View className="w-16 h-16 rounded-2xl bg-brand-primary items-center justify-center">
            <Ionicons name="restaurant" size={32} color="#ffffff" />
          </View>
          <Text className="text-3xl font-extrabold text-brand-primary dark:text-emerald-400 text-center">
            {t("onboarding", "welcome")}
          </Text>
          <Text className="text-sm text-slate-600 dark:text-slate-300 text-center">
            {t("common", "tagline")}
          </Text>
        </View>

        <View className="gap-3">
          <Text className="text-base font-bold text-slate-900 dark:text-white">
            {t("onboarding", "chooseLanguage")}
          </Text>
          <View className="flex-row gap-3">
            {locales.map((item) => {
              const active = locale === item.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => setLocale(item.code)}
                  className={`flex-1 p-4 rounded-xl border-2 ${
                    active
                      ? "border-brand-primary bg-brand-surface dark:bg-emerald-950"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <Text className="text-base font-bold text-slate-900 dark:text-white">
                    {item.label}
                  </Text>
                  <Text className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {item.sub}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-3">
          <Text className="text-base font-bold text-slate-900 dark:text-white">
            {t("onboarding", "goalTitle")}
          </Text>
          <View className="gap-2">
            {goals.map((g) => {
              const active = weightGoal === g.key;
              return (
                <Pressable
                  key={g.key}
                  onPress={() => setWeightGoal(g.key)}
                  className={`flex-row items-center gap-3 p-4 rounded-xl border ${
                    active
                      ? "border-brand-primary bg-brand-surface dark:bg-emerald-950"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <Ionicons
                    name={g.icon}
                    size={22}
                    color={active ? "#1B4332" : "#64748b"}
                  />
                  <Text className="text-base font-semibold text-slate-900 dark:text-white">
                    {t("onboarding", `goals.${g.key}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-3 mt-2">
          <Pressable
            onPress={handleStart}
            className="bg-brand-primary py-4 rounded-xl items-center"
          >
            <Text className="text-white font-bold text-base">
              {t("onboarding", "startBtn")}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleDemoStart}
            className="border border-brand-accent py-3.5 rounded-xl items-center"
          >
            <Text className="text-brand-accent font-bold text-sm">
              {t("onboarding", "demoShortcut")}
            </Text>
          </Pressable>
        </View>

        <Text className="text-xs text-slate-500 dark:text-slate-400 text-center">
          {t("common", "disclaimer")}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
