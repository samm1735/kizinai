import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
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
  EmptyStateCard,
  IngredientThumbnail,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { getAvailableSubstitutions } from "../../core/engine/planner";
import { formatQuantity, isItalicUnit } from "../../core/engine/units";
import { Ingredient, ShoppingListItem } from "../../core/interfaces/types";
import { INGREDIENT_BY_ID } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import {
  getAllIngredients,
  getIngredientById,
  getResolvedIngredientPriceHTG,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export default function ShoppingScreen() {
  const locale = useAppStore((s) => s.locale);
  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const shoppingList = useKitchenStore((s) => s.shoppingList);
  const toggleShoppingChecked = useKitchenStore((s) => s.toggleShoppingChecked);
  const moveCheckedShoppingToPantry = useKitchenStore(
    (s) => s.moveCheckedShoppingToPantry,
  );
  const addManualShoppingItem = useKitchenStore((s) => s.addManualShoppingItem);
  const removeShoppingItem = useKitchenStore((s) => s.removeShoppingItem);
  const applySubstitution = useKitchenStore((s) => s.applySubstitution);
  const colors = useThemeColors();

  const [subTarget, setSubTarget] = useState<ShoppingListItem | null>(null);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [addQty, setAddQty] = useState(1);
  const [syncingPantry, setSyncingPantry] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const allIngredients = useMemo(
    () => getAllIngredients(customIngredients),
    [customIngredients],
  );

  const shoppingById = useMemo(
    () =>
      Object.fromEntries(
        shoppingList.map((item) => [item.ingredientId, item]),
      ),
    [shoppingList],
  );

  const filteredIngredients = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return allIngredients;
    return allIngredients.filter((ing) => {
      const candidates = [ing.name.ht, ing.name.fr, ...ing.synonyms];
      return candidates.some((text) => normalizeSearch(text).includes(q));
    });
  }, [searchQuery, allIngredients]);

  const { remainingCount, checkedCount, totalEstimatedHTG } = useMemo(() => {
    const remaining = shoppingList.filter((item) => !item.checked);
    const checked = shoppingList.length - remaining.length;
    const total = remaining.reduce(
      (sum, item) => sum + item.estimatedCostHTG,
      0,
    );
    return {
      remainingCount: remaining.length,
      checkedCount: checked,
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

  const openAddModal = () => {
    setSearchQuery("");
    setAddQty(1);
    setAddModalVisible(true);
  };

  const handleAddManualItem = async (ing: Ingredient) => {
    await addManualShoppingItem(ing.id, addQty, ing.defaultUnit);
    setAddModalVisible(false);
  };

  const handleSyncBoughtToPantry = async () => {
    if (syncingPantry || checkedCount === 0) return;
    setSyncingPantry(true);
    try {
      const movedCount = await moveCheckedShoppingToPantry();
      const message =
        movedCount > 0
          ? translate(locale, "shopping", "syncSuccess", { count: movedCount })
          : translate(locale, "shopping", "syncSuccessNone");
      setSyncNotice(message);
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = setTimeout(() => {
        noticeTimerRef.current = null;
        setSyncNotice(null);
      }, 3500);
    } finally {
      setSyncingPantry(false);
    }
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
    ? (getIngredientById(subTarget.ingredientId, customIngredients)?.name[
        locale
      ] ?? subTarget.ingredientId)
    : "";

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-10"
      >
        {/* Top Total Summary Card */}
        <FadeInView delay={0}>
          <AppCard className="gap-3">
            <View className="flex-row flex-wrap items-start justify-between gap-2">
              <View className="shrink">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                  {translate(locale, "shopping", "totalEstimated")}
                </Text>
                <Text className="text-2xl font-extrabold text-primary mt-0.5">
                  {totalEstimatedHTG} {APP_CONFIG.currency.code}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Badge label={remainingLabel} variant="primary" size="md" />
                <AppButton
                  label={translate(locale, "shopping", "addBtn")}
                  onPress={openAddModal}
                  icon="add"
                  variant="primary"
                  size="sm"
                />
              </View>
            </View>
            <Text className="text-xs text-muted">
              {translate(locale, "shopping", "subtitle")}
            </Text>

            {checkedCount > 0 && (
              <AppButton
                label={`${translate(locale, "shopping", "syncToPantryBtn")} (${checkedCount})`}
                onPress={handleSyncBoughtToPantry}
                loading={syncingPantry}
                icon="basket-outline"
                variant="primary"
                size="md"
                fullWidth
              />
            )}

            {syncNotice && (
              <View className="flex-row items-center gap-2 px-3 py-2.5 rounded-xl bg-primary-soft border border-primary/30">
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={colors.success}
                />
                <Text className="flex-1 text-xs font-bold text-primary">
                  {syncNotice}
                </Text>
              </View>
            )}
          </AppCard>
        </FadeInView>

        {/* Empty State or Checkable Shopping Cards */}
        {shoppingList.length === 0 ? (
          <FadeInView delay={50}>
            <EmptyStateCard
              icon="checkmark-done-outline"
              title={translate(locale, "shopping", "empty")}
              description={translate(locale, "shopping", "emptyHint")}
              primaryAction={{
                label: translate(locale, "shopping", "addBtn"),
                onPress: openAddModal,
                icon: "add",
              }}
            />
          </FadeInView>
        ) : (
          <FadeInView delay={50}>
            <View className="gap-3">
              {shoppingList.map((item) => {
                const ingredient = getIngredientById(
                  item.ingredientId,
                  customIngredients,
                );
                const substitutions = getAvailableSubstitutions(
                  item.ingredientId,
                  pantry,
                );
                const subIngredient = item.substitutedWithId
                  ? getIngredientById(
                      item.substitutedWithId,
                      customIngredients,
                    )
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

                      {/* Thumbnail + Ingredient Name + Quantity */}
                      <IngredientThumbnail
                        ingredient={ingredient}
                        ingredientId={item.ingredientId}
                      />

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
                          {formatQuantity(item.neededQuantity, locale)}{" "}
                          <Text
                            className={
                              isItalicUnit(item.unit, locale)
                                ? "italic"
                                : undefined
                            }
                          >
                            {formatUnit(item.unit, locale)}
                          </Text>
                        </Text>
                      </Pressable>

                      {/* Estimated Cost Badge + Remove */}
                      <View className="flex-row items-center gap-1.5">
                        <Badge
                          label={`~${item.estimatedCostHTG} ${APP_CONFIG.currency.code}`}
                          variant="primary"
                        />
                        <AnimatedPressable
                          onPress={() => removeShoppingItem(item.ingredientId)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={translate(
                            locale,
                            "common",
                            "actions.delete",
                          )}
                          className="w-7 h-7 rounded-full bg-surface border border-border items-center justify-center"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={14}
                            color={colors.muted}
                          />
                        </AnimatedPressable>
                      </View>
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

      {/* Modal: Add Manual Shopping Item */}
      <BottomSheetModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        title={translate(locale, "shopping", "addModalTitle")}
        subtitle={translate(locale, "shopping", "addModalSubtitle")}
        maxHeightClassName="max-h-[82%]"
      >
        <View className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface border border-border">
          <Text className="text-xs font-bold text-muted">
            {translate(locale, "shopping", "quantityLabel")}
          </Text>
          <View className="flex-row items-center gap-2.5">
            <AnimatedPressable
              onPress={() => setAddQty((q) => Math.max(1, q - 1))}
              disabled={addQty <= 1}
              className="w-8 h-8 rounded-full bg-card border border-border items-center justify-center"
            >
              <Ionicons name="remove" size={16} color={colors.ink} />
            </AnimatedPressable>
            <Text className="text-sm font-extrabold text-ink min-w-[24px] text-center">
              {addQty}
            </Text>
            <AnimatedPressable
              onPress={() => setAddQty((q) => Math.min(50, q + 1))}
              className="w-8 h-8 rounded-full bg-primary items-center justify-center"
            >
              <Ionicons name="add" size={16} color={colors.onPrimary} />
            </AnimatedPressable>
          </View>
        </View>

        <View className="flex-row items-center gap-2 bg-surface px-3 rounded-xl border border-border">
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={translate(locale, "shopping", "searchPlaceholder")}
            placeholderTextColor={colors.muted}
            className="flex-1 py-2.5 text-sm text-ink"
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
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
              {translate(locale, "shopping", "noSearchResults")}
            </Text>
          }
          renderItem={({ item: ing }) => {
            const existing = shoppingById[ing.id];
            const priceHTG = getResolvedIngredientPriceHTG(
              ing.id,
              localPriceMap,
              customIngredients,
            );

            return (
              <AnimatedPressable
                onPress={() => handleAddManualItem(ing)}
                className="flex-row items-center justify-between p-3.5 rounded-xl bg-surface border border-border gap-2.5"
              >
                <IngredientThumbnail ingredient={ing} />
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-bold text-ink">
                    {ing.name[locale]}
                  </Text>
                  <Text className="text-xs text-muted mt-0.5">
                    ~{Math.round(priceHTG * addQty)} {APP_CONFIG.currency.code} •{" "}
                    {addQty} {formatUnit(ing.defaultUnit, locale)}
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  {existing && (
                    <Badge
                      label={translate(locale, "shopping", "inListBadge", {
                        qty: existing.neededQuantity,
                      })}
                      variant="neutral"
                    />
                  )}
                  <View className="w-8 h-8 rounded-full bg-primary items-center justify-center">
                    <Ionicons name="add" size={18} color={colors.onPrimary} />
                  </View>
                </View>
              </AnimatedPressable>
            );
          }}
        />
      </BottomSheetModal>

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
                <View className="flex-row items-center justify-between gap-2.5">
                  <View className="flex-row items-center gap-2.5 flex-1">
                    <IngredientThumbnail
                      ingredient={altIngredient}
                      ingredientId={opt.ingredientId}
                    />
                    <Text className="text-base font-bold text-ink flex-1">
                      {altName}
                    </Text>
                  </View>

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
