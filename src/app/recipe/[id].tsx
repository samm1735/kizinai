import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { FadeInView } from "../../components/FadeInView";
import { AppCard, Badge, RecipeCover } from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { getAvailableSubstitutions } from "../../core/engine/planner";
import { estimateRecipeCostHTG } from "../../core/engine/recommender";
import { INGREDIENT_BY_ID, RECIPE_BY_ID } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const locale = useAppStore((s) => s.locale);
  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const recipe = id ? RECIPE_BY_ID[id] : undefined;
  const [servings, setServings] = useState(
    user?.householdSize || recipe?.servings || 2,
  );
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  if (!recipe) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas p-6">
        <Text className="text-base text-muted">
          {translate(locale, "common", "recipe.notFound")}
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
      <Stack.Screen
        options={{
          title: recipe.title[locale],
          headerStyle: {
            backgroundColor: colors.card,
          },
          headerTintColor: colors.ink,
        }}
      />
      <ScrollView
        className="flex-1 bg-canvas"
        contentContainerClassName="p-4 gap-4 pb-12"
      >
        {/* Header Summary with Culinary Cover */}
        <FadeInView delay={0}>
          <AppCard className="gap-3.5">
            <RecipeCover recipe={recipe} size="hero" />

            <View className="gap-1.5">
              <Text className="text-2xl font-extrabold text-ink">
                {recipe.title[locale]}
              </Text>
              <Text className="text-sm text-muted leading-5">
                {recipe.description[locale]}
              </Text>
            </View>

            <View className="flex-row flex-wrap gap-2">
              <Badge
                label={`~${totalCost} ${APP_CONFIG.currency.code}`}
                variant="primary"
                size="md"
              />
              <Badge
                label={translate(locale, "common", "status.minutes", {
                  count: recipe.prepMinutes,
                })}
                icon="time-outline"
                variant="neutral"
                size="md"
              />
              <Badge
                label={`${recipe.caloriesPerServing} kcal • ${recipe.proteinGrams}g P`}
                variant="neutral"
                size="md"
              />
            </View>

            {/* Portion Scaler */}
            <View className="flex-row items-center justify-between pt-3 border-t border-border">
              <Text className="text-sm font-bold text-ink">
                {translate(locale, "common", "status.servings", {
                  count: servings,
                })}
              </Text>
              <View className="flex-row items-center gap-3">
                <AnimatedPressable
                  onPress={() => setServings((s) => Math.max(1, s - 1))}
                  className="w-8 h-8 rounded-full bg-surface border border-border items-center justify-center"
                >
                  <Ionicons name="remove" size={18} color={colors.ink} />
                </AnimatedPressable>
                <Text className="text-base font-extrabold text-ink w-6 text-center">
                  {servings}
                </Text>
                <AnimatedPressable
                  onPress={() => setServings((s) => Math.min(12, s + 1))}
                  className="w-8 h-8 rounded-full bg-primary items-center justify-center"
                >
                  <Ionicons name="add" size={18} color={colors.onPrimary} />
                </AnimatedPressable>
              </View>
            </View>
          </AppCard>
        </FadeInView>

        {/* Ingredients + Local Substitutions */}
        <FadeInView delay={50}>
          <AppCard className="gap-3">
            <Text className="text-base font-extrabold text-ink">
              {translate(locale, "common", "recipe.ingredients")}
            </Text>

            {recipe.ingredients.map((item, idx) => {
              const ing = INGREDIENT_BY_ID[item.ingredientId];
              const hasIt = pantryIds.has(item.ingredientId);
              const qty = Number((item.quantity * scale).toFixed(2));
              const subs = !hasIt
                ? getAvailableSubstitutions(item.ingredientId, pantry)
                : [];
              const isLast = idx === recipe.ingredients.length - 1;

              return (
                <View
                  key={item.ingredientId}
                  className={`gap-1 ${
                    isLast ? "" : "pb-2.5 border-b border-border"
                  }`}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2 flex-1">
                      <Ionicons
                        name={
                          hasIt ? "checkmark-circle" : "alert-circle-outline"
                        }
                        size={18}
                        color={hasIt ? colors.success : colors.warning}
                      />
                      <Text className="flex-1 text-sm font-semibold text-ink">
                        {ing ? ing.name[locale] : item.ingredientId}
                      </Text>
                    </View>
                    <Text className="text-sm font-bold text-muted shrink-0 ml-2">
                      {qty} {formatUnit(item.unit, locale)}
                    </Text>
                  </View>

                  {subs.length > 0 && (
                    <Text className="text-xs text-accent pl-6 leading-4">
                      {translate(locale, "common", "recipe.alternative")}:{" "}
                      {INGREDIENT_BY_ID[subs[0].ingredientId]?.name[locale]} —{" "}
                      {subs[0].note[locale]}
                    </Text>
                  )}
                </View>
              );
            })}
          </AppCard>
        </FadeInView>

        {/* Guided Step-by-Step Mode */}
        <FadeInView delay={100}>
          <AppCard className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-ink">
                {translate(locale, "common", "recipe.stepsTitle")}
              </Text>
              <Badge
                label={`${completedSteps.length}/${steps.length}`}
                variant="primary"
              />
            </View>

            {steps.map((stepText, idx) => {
              const done = completedSteps.includes(idx);
              return (
                <AnimatedPressable
                  key={idx}
                  onPress={() => toggleStep(idx)}
                  className={`flex-row items-start gap-3 p-3 rounded-xl border ${
                    done
                      ? "bg-primary-soft border-primary/40"
                      : "bg-surface border-border"
                  }`}
                >
                  <View
                    className={`w-6 h-6 rounded-full items-center justify-center mt-0.5 ${
                      done ? "bg-primary" : "bg-border"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        done ? "text-on-primary" : "text-ink"
                      }`}
                    >
                      {idx + 1}
                    </Text>
                  </View>
                  <Text
                    className={`flex-1 text-sm leading-5 ${
                      done ? "line-through text-muted" : "text-ink"
                    }`}
                  >
                    {stepText}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </AppCard>
        </FadeInView>

        <Text className="text-xs text-muted text-center px-2">
          {translate(locale, "common", "disclaimer")}
        </Text>
      </ScrollView>
    </>
  );
}
