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
import {
  calculateShoppingItemPricing,
  getAvailableSubstitutions,
} from "../../core/engine/planner";
import {
  formatDisplayQuantity,
  isFlexibleStaple,
  isItalicUnit,
} from "../../core/engine/units";
import {
  FlexibleStapleBuyUnit,
  Ingredient,
  IngredientBuyMode,
  ShoppingListItem,
} from "../../core/interfaces/types";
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

const PACK_SIZE_PRESETS = [6, 12, 30] as const;

const FLEXIBLE_OPEN_UNIT_OPTIONS: Array<{
  key: FlexibleStapleBuyUnit;
  i18nKey: string;
}> = [
  { key: "as_needed", i18nKey: "openUnits.asNeeded" },
  { key: "pack", i18nKey: "openUnits.pack" },
  { key: "pound", i18nKey: "openUnits.pound" },
  { key: "bottle", i18nKey: "openUnits.bottle" },
];

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export default function ShoppingScreen() {
  const locale = useAppStore((s) => s.locale);
  const doumInTiMamit = useAppStore((s) => s.doumInTiMamit);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);
  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const ingredientPackaging = useKitchenStore((s) => s.ingredientPackaging);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const shoppingList = useKitchenStore((s) => s.shoppingList);
  const toggleShoppingChecked = useKitchenStore((s) => s.toggleShoppingChecked);
  const moveCheckedShoppingToPantry = useKitchenStore(
    (s) => s.moveCheckedShoppingToPantry,
  );
  const clearCheckedShoppingItems = useKitchenStore(
    (s) => s.clearCheckedShoppingItems,
  );
  const addManualShoppingItem = useKitchenStore((s) => s.addManualShoppingItem);
  const removeShoppingItem = useKitchenStore((s) => s.removeShoppingItem);
  const applySubstitution = useKitchenStore((s) => s.applySubstitution);
  const setLocalPrice = useKitchenStore((s) => s.setLocalPrice);
  const setIngredientPackaging = useKitchenStore(
    (s) => s.setIngredientPackaging,
  );
  const colors = useThemeColors();

  const [subTarget, setSubTarget] = useState<ShoppingListItem | null>(null);
  const [editingItem, setEditingItem] = useState<ShoppingListItem | null>(null);
  const [editBuyMode, setEditBuyMode] = useState<IngredientBuyMode>("unit");
  const [editPackSizeInput, setEditPackSizeInput] = useState("12");
  const [editPriceInput, setEditPriceInput] = useState("");
  const [editOpenUnit, setEditOpenUnit] =
    useState<FlexibleStapleBuyUnit>("as_needed");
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
    () => getAllIngredients(customIngredients, ingredientOverrides),
    [customIngredients, ingredientOverrides],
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

  const openEditModal = (item: ShoppingListItem) => {
    const pkg = ingredientPackaging[item.ingredientId];
    const baseUnitPrice = getResolvedIngredientPriceHTG(
      item.ingredientId,
      localPriceMap,
      customIngredients,
      selectedDepartment,
    );
    const isStaple = isFlexibleStaple(item.ingredientId);
    const initialMode: IngredientBuyMode = pkg?.buyMode ?? "unit";
    const defaultPackSize =
      item.ingredientId === "eggs"
        ? 12
        : item.ingredientId === "sausage"
          ? 6
          : 6;
    const initialPackSize =
      pkg && pkg.packSize > 1 ? pkg.packSize : defaultPackSize;
    const initialOpenUnit: FlexibleStapleBuyUnit =
      pkg?.openUnit ?? "as_needed";

    let initialPrice = baseUnitPrice;
    if (initialMode === "pack") {
      initialPrice =
        pkg?.packPriceHTG !== undefined
          ? pkg.packPriceHTG
          : Math.round(baseUnitPrice * initialPackSize);
    } else if (isStaple && pkg?.packPriceHTG !== undefined) {
      initialPrice = pkg.packPriceHTG;
    }

    setEditBuyMode(initialMode);
    setEditPackSizeInput(String(initialPackSize));
    setEditOpenUnit(initialOpenUnit);
    setEditPriceInput(String(Math.round(initialPrice)));
    setEditingItem(item);
  };

  const handleSwitchEditBuyMode = (nextMode: IngredientBuyMode) => {
    if (!editingItem || nextMode === editBuyMode) return;
    const baseUnitPrice = getResolvedIngredientPriceHTG(
      editingItem.ingredientId,
      localPriceMap,
      customIngredients,
      selectedDepartment,
    );
    const pkg = ingredientPackaging[editingItem.ingredientId];
    const parsedPack = Math.max(
      2,
      Math.round(Number(editPackSizeInput.replace(",", ".").trim()) || 12),
    );

    if (nextMode === "pack") {
      const nextPrice =
        pkg?.packPriceHTG !== undefined && pkg.buyMode === "pack"
          ? pkg.packPriceHTG
          : Math.round(baseUnitPrice * parsedPack);
      setEditPriceInput(String(nextPrice));
    } else {
      setEditPriceInput(String(Math.round(baseUnitPrice)));
    }
    setEditBuyMode(nextMode);
  };

  const handleSaveItemEdit = async () => {
    if (!editingItem) return;
    const parsedPrice = Number(editPriceInput.replace(",", ".").trim());
    const validPrice =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice)
        : undefined;
    const parsedPackSize = Math.max(
      2,
      Math.round(Number(editPackSizeInput.replace(",", ".").trim()) || 6),
    );
    const isStaple = isFlexibleStaple(editingItem.ingredientId);

    if (editBuyMode === "pack") {
      await setIngredientPackaging({
        ingredientId: editingItem.ingredientId,
        buyMode: "pack",
        packSize: parsedPackSize,
        packPriceHTG: validPrice,
        openUnit: isStaple ? editOpenUnit : undefined,
      });
    } else {
      if (validPrice !== undefined && !isStaple) {
        await setLocalPrice(editingItem.ingredientId, validPrice);
      } else if (validPrice !== undefined && isStaple) {
        await setLocalPrice(editingItem.ingredientId, validPrice);
      }
      await setIngredientPackaging({
        ingredientId: editingItem.ingredientId,
        buyMode: "unit",
        packSize: 1,
        packPriceHTG: isStaple ? validPrice : undefined,
        openUnit: isStaple ? editOpenUnit : undefined,
      });
    }

    setEditingItem(null);
  };

  const { remainingCount, checkedCount, totalEstimatedHTG } = useMemo(() => {
    const remaining = shoppingList.filter((item) => !item.checked);
    const checked = shoppingList.length - remaining.length;
    const total = remaining.reduce((sum, item) => {
      const ing = getIngredientById(item.ingredientId, customIngredients);
      const baseUnitPriceHTG = getResolvedIngredientPriceHTG(
        item.ingredientId,
        localPriceMap,
        customIngredients,
        selectedDepartment,
      );
      const { estimatedCostHTG } = calculateShoppingItemPricing({
        ingredientId: item.ingredientId,
        neededQuantity: item.neededQuantity,
        unit: item.unit,
        baseUnitPriceHTG,
        defaultUnit: ing?.defaultUnit ?? item.unit ?? "inite",
        packaging: ingredientPackaging[item.ingredientId],
        doumInTiMamit,
      });
      return sum + estimatedCostHTG;
    }, 0);
    return {
      remainingCount: remaining.length,
      checkedCount: checked,
      totalEstimatedHTG: total,
    };
  }, [
    shoppingList,
    customIngredients,
    localPriceMap,
    ingredientPackaging,
    doumInTiMamit,
    selectedDepartment,
  ]);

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

  const editingIngredient = editingItem
    ? getIngredientById(editingItem.ingredientId, customIngredients)
    : undefined;
  const editingIsStaple = editingItem
    ? isFlexibleStaple(editingItem.ingredientId)
    : false;

  const editPreview = useMemo(() => {
    if (!editingItem) return null;
    const parsedPrice = Number(editPriceInput.replace(",", ".").trim());
    const safePrice =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice)
        : getResolvedIngredientPriceHTG(
            editingItem.ingredientId,
            localPriceMap,
            customIngredients,
            selectedDepartment,
          );
    const parsedPackSize = Math.max(
      2,
      Math.round(Number(editPackSizeInput.replace(",", ".").trim()) || 6),
    );
    return calculateShoppingItemPricing({
      ingredientId: editingItem.ingredientId,
      neededQuantity: editingItem.neededQuantity,
      unit: editingItem.unit,
      baseUnitPriceHTG: safePrice,
      defaultUnit: editingIngredient?.defaultUnit ?? editingItem.unit ?? "inite",
      packaging: {
        ingredientId: editingItem.ingredientId,
        buyMode: editBuyMode,
        packSize: editBuyMode === "pack" ? parsedPackSize : 1,
        packPriceHTG:
          editBuyMode === "pack" || editingIsStaple ? safePrice : undefined,
        openUnit: editingIsStaple ? editOpenUnit : undefined,
      },
      doumInTiMamit,
    });
  }, [
    editingItem,
    editPriceInput,
    editPackSizeInput,
    editBuyMode,
    editOpenUnit,
    editingIsStaple,
    editingIngredient,
    localPriceMap,
    customIngredients,
    doumInTiMamit,
    selectedDepartment,
  ]);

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
              <View className="gap-2">
                <AppButton
                  label={`${translate(locale, "shopping", "syncToPantryBtn")} (${checkedCount})`}
                  onPress={handleSyncBoughtToPantry}
                  loading={syncingPantry}
                  icon="basket-outline"
                  variant="primary"
                  size="md"
                  fullWidth
                />
                <AppButton
                  label={translate(locale, "shopping", "clearCheckedBtn")}
                  onPress={() => {
                    clearCheckedShoppingItems().catch(() => {});
                  }}
                  icon="trash-outline"
                  variant="ghost"
                  size="sm"
                  fullWidth
                />
              </View>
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
                const pkg = ingredientPackaging[item.ingredientId];
                const isStaple = isFlexibleStaple(item.ingredientId);
                const baseUnitPriceHTG = getResolvedIngredientPriceHTG(
                  item.ingredientId,
                  localPriceMap,
                  customIngredients,
                  selectedDepartment,
                );
                const pricing = calculateShoppingItemPricing({
                  ingredientId: item.ingredientId,
                  neededQuantity: item.neededQuantity,
                  unit: item.unit,
                  baseUnitPriceHTG,
                  defaultUnit: ingredient?.defaultUnit ?? item.unit ?? "inite",
                  packaging: pkg,
                  doumInTiMamit,
                });

                const openUnitLabel =
                  isStaple && pkg?.openUnit && pkg.openUnit !== "as_needed"
                    ? translate(
                        locale,
                        "shopping",
                        `openUnitQuantity.${pkg.openUnit}`,
                      )
                    : null;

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
                          {pricing.isPackMode && pkg ? (
                            translate(
                              locale,
                              "shopping",
                              pricing.packsNeeded === 1
                                ? "packSummaryOne"
                                : "packSummaryMany",
                              {
                                packs: pricing.packsNeeded,
                                totalUnits: pricing.packsNeeded * pkg.packSize,
                              },
                            )
                          ) : isStaple ? (
                            openUnitLabel ??
                            formatDisplayQuantity(
                              item.neededQuantity,
                              item.unit,
                              item.ingredientId,
                              "shopping",
                              locale,
                            )
                          ) : (
                            <>
                              {formatDisplayQuantity(
                                item.neededQuantity,
                                item.unit,
                                item.ingredientId,
                                "shopping",
                                locale,
                              )}{" "}
                              <Text
                                className={
                                  isItalicUnit(item.unit, locale)
                                    ? "italic"
                                    : undefined
                                }
                              >
                                {formatUnit(item.unit, locale)}
                              </Text>
                            </>
                          )}
                        </Text>
                      </Pressable>

                      {/* Tappable Price Badge (Edit Price & Unit/Pack) + Remove */}
                      <View className="flex-row items-center gap-1.5">
                        <AnimatedPressable
                          onPress={() => openEditModal(item)}
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel={translate(
                            locale,
                            "shopping",
                            "editModalTitle",
                          )}
                          className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full bg-primary-soft border border-primary/20"
                        >
                          <Text className="text-xs font-extrabold text-primary">
                            ~{pricing.estimatedCostHTG}{" "}
                            {APP_CONFIG.currency.code}
                          </Text>
                          <Ionicons
                            name="pencil-outline"
                            size={12}
                            color={colors.primary}
                          />
                        </AnimatedPressable>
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
              selectedDepartment,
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
                        qty: formatDisplayQuantity(
                          existing.neededQuantity,
                          existing.unit,
                          existing.ingredientId,
                          "shopping",
                          locale,
                        ),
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

      {/* Modal: Edit Shopping Price, Unit/Pack Mode & Flexible Staple Format */}
      <BottomSheetModal
        visible={editingItem !== null}
        onClose={() => setEditingItem(null)}
        title={translate(locale, "shopping", "editModalTitle")}
        subtitle={
          editingItem
            ? editingIngredient
              ? editingIngredient.name[locale]
              : editingItem.ingredientId
            : undefined
        }
        maxHeightClassName="max-h-[82%]"
      >
        <ScrollView
          contentContainerClassName="gap-4 pb-4"
          keyboardShouldPersistTaps="handled"
        >
          {/* Flexible Staple Quick Open-Unit Pills */}
          {editingIsStaple && (
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                {translate(locale, "shopping", "stapleFormatLabel")}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {FLEXIBLE_OPEN_UNIT_OPTIONS.map((opt) => {
                  const active =
                    editBuyMode === "unit" && editOpenUnit === opt.key;
                  return (
                    <AnimatedPressable
                      key={opt.key}
                      onPress={() => {
                        setEditOpenUnit(opt.key);
                        if (editBuyMode === "pack") {
                          setEditBuyMode("unit");
                        }
                      }}
                      className={`px-3 py-2 rounded-full border ${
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
                        {translate(locale, "shopping", opt.i18nKey)}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* Buying Mode Toggle: Unit vs. Pack */}
          <View className="gap-2">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted">
              {translate(locale, "shopping", "buyModeLabel")}
            </Text>
            <View className="flex-row bg-surface p-1 rounded-xl border border-border gap-1">
              {(["unit", "pack"] as IngredientBuyMode[]).map((mode) => {
                const active = editBuyMode === mode;
                return (
                  <AnimatedPressable
                    key={mode}
                    onPress={() => handleSwitchEditBuyMode(mode)}
                    className={`flex-1 py-2.5 rounded-lg items-center ${
                      active ? "bg-primary" : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? "text-on-primary" : "text-muted"
                      }`}
                    >
                      {translate(
                        locale,
                        "shopping",
                        mode === "unit" ? "buyModeUnit" : "buyModePack",
                      )}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>

          {/* Pack Size Input (when Pack mode is selected) */}
          {editBuyMode === "pack" && (
            <View className="gap-2">
              <Text className="text-xs font-bold text-muted">
                {translate(locale, "shopping", "packSizeLabel")}
              </Text>
              <View className="flex-row items-center gap-2">
                <TextInput
                  value={editPackSizeInput}
                  onChangeText={setEditPackSizeInput}
                  keyboardType="numeric"
                  placeholder="12"
                  placeholderTextColor={colors.muted}
                  className="flex-1 bg-surface text-ink px-3.5 py-2.5 rounded-xl border border-border text-sm font-bold"
                />
                {PACK_SIZE_PRESETS.map((preset) => {
                  const active = editPackSizeInput.trim() === String(preset);
                  return (
                    <AnimatedPressable
                      key={preset}
                      onPress={() => setEditPackSizeInput(String(preset))}
                      className={`px-3 py-2.5 rounded-xl border ${
                        active
                          ? "bg-primary-soft border-primary/40"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text
                        className={`text-xs font-extrabold ${
                          active ? "text-primary" : "text-ink"
                        }`}
                      >
                        {preset}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* HTG Price Input */}
          <View className="gap-1.5">
            <Text className="text-xs font-bold text-muted">
              {editBuyMode === "pack"
                ? translate(locale, "shopping", "packPriceLabel", {
                    currency: APP_CONFIG.currency.code,
                  })
                : editingIsStaple
                  ? translate(locale, "shopping", "staplePriceLabel", {
                      currency: APP_CONFIG.currency.code,
                    })
                  : translate(locale, "shopping", "unitPriceLabel", {
                      unit: formatUnit(
                        editingIngredient?.defaultUnit ??
                          editingItem?.unit ??
                          "inite",
                        locale,
                      ),
                      currency: APP_CONFIG.currency.code,
                    })}
            </Text>
            <View className="flex-row items-center bg-surface rounded-xl border border-border px-3.5">
              <TextInput
                value={editPriceInput}
                onChangeText={setEditPriceInput}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.muted}
                onSubmitEditing={handleSaveItemEdit}
                className="flex-1 py-3 text-base font-bold text-ink"
              />
              <Text className="text-sm font-bold text-muted">
                {APP_CONFIG.currency.code}
              </Text>
            </View>
          </View>

          {/* Live Cost Preview */}
          {editPreview && (
            <View className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl bg-primary-soft border border-primary/20">
              <Text className="text-xs font-bold text-ink">
                {translate(locale, "shopping", "estimatedLineTotal")}
              </Text>
              <Text className="text-sm font-extrabold text-primary">
                ~{editPreview.estimatedCostHTG} {APP_CONFIG.currency.code}
              </Text>
            </View>
          )}

          {/* Save / Cancel */}
          <View className="flex-row items-center gap-2.5 pt-1">
            <AppButton
              label={translate(locale, "common", "actions.cancel")}
              onPress={() => setEditingItem(null)}
              variant="secondary"
              size="md"
              className="flex-1"
            />
            <AppButton
              label={translate(locale, "common", "actions.save")}
              onPress={handleSaveItemEdit}
              variant="primary"
              size="md"
              className="flex-1"
            />
          </View>
        </ScrollView>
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
