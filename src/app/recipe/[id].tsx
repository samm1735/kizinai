import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import { getAvailableSubstitutions } from "../../core/engine/planner";
import { estimateRecipeCostHTG } from "../../core/engine/recommender";
import { INGREDIENT_BY_ID, RECIPE_BY_ID } from "../../data";
import { useAppStore } from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale, t } = useAppStore();
  const { pantry, localPriceMap } = useKitchenStore();

  const recipe = id ? RECIPE_BY_ID[id] : undefined;
  const [servings, setServings] = useState(recipe?.servings ?? 2);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  if (!recipe) {
    return (
      <View className="flex-1 items-center justify-center bg-white dark:bg-slate-950 p-6">
        <Text className="text-base text-slate-700 dark:text-slate-300">
          Recipe not found.
        </Text>
      </View>
    );
  }

  const pantryIds = new Set(pantry.map((p) => p.ingredientId));
  const scale = servings / recipe.servings;
  const totalCost = estimateRecipeCostHTG(recipe, localPriceMap, servings);
  const steps = recipe.steps[locale];

  const toggleStep = (idx: number) => {
    setCompletedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: recipe.title[locale] }} />
      <ScrollView
        className="flex-1 bg-slate-50 dark:bg-slate-950"
        contentContainerClassName="p-4 gap-5 pb-12"
      >
        {/* Header Summary */}
        <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 gap-3">
          <Text className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {recipe.title[locale]}
          </Text>
          <Text className="text-sm text-slate-600 dark:text-slate-300">
            {recipe.description[locale]}
          </Text>

          <View className="flex-row flex-wrap gap-2">
            <View className="px-3 py-1 rounded-full bg-brand-surface dark:bg-emerald-950">
              <Text className="text-xs font-bold text-brand-primary dark:text-emerald-300">
                ~{totalCost} {APP_CONFIG.currency.code}
              </Text>
            </View>
            <View className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
              <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                ⏱ {t("common", "status.minutes", { count: recipe.prepMinutes })}
              </Text>
            </View>
            <View className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
              <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {recipe.caloriesPerServing} kcal • {recipe.proteinGrams}g P
              </Text>
            </View>
          </View>

          {/* Portion Scaler */}
          <View className="flex-row items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <Text className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {t("common", "status.servings", { count: servings })}
            </Text>
            <View className="flex-row items-center gap-3">
              <Pressable
                onPress={() => setServings((s) => Math.max(1, s - 1))}
                className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 items-center justify-center"
              >
                <Ionicons name="remove" size={18} color="#1B4332" />
              </Pressable>
              <Text className="text-base font-extrabold text-slate-900 dark:text-white w-6 text-center">
                {servings}
              </Text>
              <Pressable
                onPress={() => setServings((s) => Math.min(12, s + 1))}
                className="w-8 h-8 rounded-full bg-brand-primary items-center justify-center"
              >
                <Ionicons name="add" size={18} color="#ffffff" />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Ingredients + Local Substitutions */}
        <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 gap-3">
          <Text className="text-base font-extrabold text-slate-900 dark:text-white">
            {locale === "ht" ? "Engredyan" : "Ingrédients"}
          </Text>

          {recipe.ingredients.map((item) => {
            const ing = INGREDIENT_BY_ID[item.ingredientId];
            const hasIt = pantryIds.has(item.ingredientId);
            const qty = Number((item.quantity * scale).toFixed(2));
            const subs = !hasIt
              ? getAvailableSubstitutions(item.ingredientId, pantry)
              : [];

            return (
              <View
                key={item.ingredientId}
                className="pb-2.5 border-b border-slate-100 dark:border-slate-800 gap-1"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2 flex-1">
                    <Ionicons
                      name={hasIt ? "checkmark-circle" : "alert-circle-outline"}
                      size={18}
                      color={hasIt ? "#15803d" : "#d97706"}
                    />
                    <Text className="text-sm font-semibold text-slate-900 dark:text-white">
                      {ing ? ing.name[locale] : item.ingredientId}
                    </Text>
                  </View>
                  <Text className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {qty} {item.unit}
                  </Text>
                </View>

                {subs.length > 0 && (
                  <Text className="text-xs text-amber-700 dark:text-amber-300 pl-6">
                    💡 {locale === "ht" ? "Altènativ" : "Alternative"}:{" "}
                    {INGREDIENT_BY_ID[subs[0].ingredientId]?.name[locale]} —{" "}
                    {subs[0].note[locale]}
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        {/* Guided Step-by-Step Mode */}
        <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-extrabold text-slate-900 dark:text-white">
              {locale === "ht"
                ? "Etap preparasyon"
                : "Préparation étape par étape"}
            </Text>
            <Text className="text-xs font-bold text-brand-primary dark:text-emerald-400">
              {completedSteps.length}/{steps.length}
            </Text>
          </View>

          {steps.map((stepText, idx) => {
            const done = completedSteps.includes(idx);
            return (
              <Pressable
                key={idx}
                onPress={() => toggleStep(idx)}
                className={`flex-row items-start gap-3 p-3 rounded-xl border ${
                  done
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800"
                    : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                }`}
              >
                <View
                  className={`w-6 h-6 rounded-full items-center justify-center mt-0.5 ${
                    done ? "bg-brand-primary" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <Text className="text-xs font-bold text-white">
                    {idx + 1}
                  </Text>
                </View>
                <Text
                  className={`flex-1 text-sm leading-5 ${
                    done
                      ? "line-through text-slate-500 dark:text-slate-400"
                      : "text-slate-800 dark:text-slate-100"
                  }`}
                >
                  {stepText}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text className="text-xs text-slate-500 dark:text-slate-400 text-center">
          {t("common", "disclaimer")}
        </Text>
      </ScrollView>
    </>
  );
}
