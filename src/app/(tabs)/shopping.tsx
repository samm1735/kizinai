import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { FadeInView } from "../../components/FadeInView";
import {
  AppButton,
  AppCard,
  Badge,
  BottomSheetModal,
  EmptyStateCard,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { getAvailableSubstitutions } from "../../core/engine/planner";
import { ShoppingListItem } from "../../core/interfaces/types";
import { INGREDIENT_BY_ID } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

export default function ShoppingScreen() {
  const locale = useAppStore((s) => s.locale);
  const pantry = useKitchenStore((s) => s.pantry);
  const shoppingList = useKitchenStore((s) => s.shoppingList);
  const toggleShoppingChecked = useKitchenStore((s) => s.toggleShoppingChecked);
  const applySubstitution = useKitchenStore((s) => s.applySubstitution);
  const colors = useThemeColors();

  const [subTarget, setSubTarget] = useState<ShoppingListItem | null>(null);

  const { remainingCount, totalEstimatedHTG } = useMemo(() => {
    const remaining = shoppingList.filter((item) => !item.checked);
    const total = remaining.reduce(
      (sum, item) => sum + item.estimatedCostHTG,
      0,
    );
    return {
      remainingCount: remaining.length,
      totalEstimatedHTG: total,
    };
  }, [shoppingList]);

  const activeSubstitutions = useMemo(() => {
    if (!subTarget) return [];
    return getAvailableSubstitutions(subTarget.ingredientId, pantry);
  }, [subTarget, pantry]);

  const handleApplySubstitution = async (substituteId: string) => {
    if (!subTarget) return;
    await applySubstitution(subTarget.ingredientId, substituteId);
    setSubTarget(null);
  };

  const remainingLabel =
    shoppingList.length > 0 && remainingCount === 0
      ? translate(locale, "shopping", "allChecked")
      : remainingCount === 1
        ? translate(locale, "shopping", "remainingCountOne")
        : translate(locale, "shopping", "remainingCount", {
            count: remainingCount,
          });

  const subTargetName = subTarget
    ? (INGREDIENT_BY_ID[subTarget.ingredientId]?.name[locale] ??
      subTarget.ingredientId)
    : "";

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-10"
      >
        {/* Top Total Summary Card */}
        <FadeInView delay={0}>
          <AppCard className="gap-2">
            <View className="flex-row flex-wrap items-start justify-between gap-2">
              <View className="shrink">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                  {translate(locale, "shopping", "totalEstimated")}
                </Text>
                <Text className="text-2xl font-extrabold text-primary mt-0.5">
                  {totalEstimatedHTG} {APP_CONFIG.currency.code}
                </Text>
              </View>
              <Badge label={remainingLabel} variant="primary" size="md" />
            </View>
            <Text className="text-xs text-muted">
              {translate(locale, "shopping", "subtitle")}
            </Text>
          </AppCard>
        </FadeInView>

        {/* Empty State or Checkable Shopping Cards */}
        {shoppingList.length === 0 ? (
          <FadeInView delay={50}>
            <EmptyStateCard
              icon="checkmark-done-outline"
              title={translate(locale, "shopping", "empty")}
              description={translate(locale, "shopping", "emptyHint")}
            />
          </FadeInView>
        ) : (
          <FadeInView delay={50}>
            <View className="gap-3">
              {shoppingList.map((item) => {
                const ingredient = INGREDIENT_BY_ID[item.ingredientId];
                const substitutions = getAvailableSubstitutions(
                  item.ingredientId,
                  pantry,
                );
                const subIngredient = item.substitutedWithId
                  ? INGREDIENT_BY_ID[item.substitutedWithId]
                  : undefined;

                return (
                  <AppCard
                    key={item.ingredientId}
                    className={`gap-2.5 ${
                      item.checked ? "border-primary/30 opacity-75" : ""
                    }`}
                  >
                    <View className="flex-row items-center gap-3">
                      {/* Checkbox */}
                      <AnimatedPressable
                        onPress={() =>
                          toggleShoppingChecked(
                            item.ingredientId,
                            !item.checked,
                          )
                        }
                        hitSlop={8}
                        className={`w-6 h-6 rounded-md items-center justify-center border ${
                          item.checked
                            ? "bg-primary border-primary"
                            : "bg-surface border-border"
                        }`}
                      >
                        {item.checked && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colors.onPrimary}
                          />
                        )}
                      </AnimatedPressable>

                      {/* Ingredient Name + Quantity */}
                      <Pressable
                        onPress={() =>
                          toggleShoppingChecked(
                            item.ingredientId,
                            !item.checked,
                          )
                        }
                        className="flex-1"
                      >
                        <Text
                          className={`text-base font-bold ${
                            item.checked
                              ? "line-through text-muted"
                              : "text-ink"
                          }`}
                        >
                          {ingredient
                            ? ingredient.name[locale]
                            : item.ingredientId}
                        </Text>
                        <Text className="text-xs text-muted mt-0.5">
                          {item.neededQuantity} {formatUnit(item.unit, locale)}
                        </Text>
                      </Pressable>

                      {/* Estimated Cost Badge */}
                      <Badge
                        label={`~${item.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
                        variant="primary"
                      />
                    </View>

                    {/* Substitution Applied Note & "Can't buy?" Button */}
                    {(subIngredient || substitutions.length > 0) && (
                      <View className="flex-row flex-wrap items-center justify-between gap-2 pl-9">
                        <View className="flex-1">
                          {subIngredient && (
                            <Badge
                              label={translate(
                                locale,
                                "shopping",
                                "substitutedWith",
                                {
                                  name: subIngredient.name[locale],
                                },
                              )}
                              icon="swap-horizontal"
                              variant="success"
                            />
                          )}
                        </View>

                        {substitutions.length > 0 && (
                          <AppButton
                            label={translate(locale, "shopping", "cantBuy")}
                            onPress={() => setSubTarget(item)}
                            icon="bulb-outline"
                            variant="accent"
                            size="sm"
                          />
                        )}
                      </View>
                    )}
                  </AppCard>
                );
              })}
            </View>
          </FadeInView>
        )}
      </ScrollView>

      {/* Modal: Curated Haitian Local Substitutions */}
      <BottomSheetModal
        visible={subTarget !== null}
        onClose={() => setSubTarget(null)}
        title={translate(locale, "shopping", "swapTitle")}
        subtitle={translate(locale, "shopping", "swapFor", {
          name: subTargetName,
        })}
        maxHeightClassName="max-h-[76%]"
      >
        <FlatList
          data={activeSubstitutions}
          keyExtractor={(opt) => opt.ingredientId}
          ItemSeparatorComponent={() => <View className="h-2.5" />}
          contentContainerStyle={{ paddingBottom: 16 }}
          renderItem={({ item: opt }) => {
            const altIngredient = INGREDIENT_BY_ID[opt.ingredientId];
            const altName = altIngredient
              ? altIngredient.name[locale]
              : opt.ingredientId;

            return (
              <AnimatedPressable
                onPress={() => handleApplySubstitution(opt.ingredientId)}
                className={`p-4 rounded-2xl border gap-1.5 ${
                  opt.inPantry
                    ? "bg-primary-soft border-primary/40"
                    : "bg-surface border-border"
                }`}
              >
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-base font-bold text-ink flex-1">
                    {altName}
                  </Text>

                  {opt.inPantry && (
                    <Badge
                      label={translate(locale, "shopping", "inPantryTag")}
                      icon="checkmark-circle"
                      variant="success"
                    />
                  )}
                </View>

                <Text className="text-xs text-muted leading-5">
                  {opt.note[locale]}
                </Text>
              </AnimatedPressable>
            );
          }}
        />
      </BottomSheetModal>
    </View>
  );
}
