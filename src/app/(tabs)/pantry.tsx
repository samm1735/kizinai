import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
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
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import { Ingredient, PantryItem } from "../../core/interfaces/types";
import {
  DEMO_SEED,
  getIngredientPriceHTG,
  INGREDIENT_BY_ID,
  INGREDIENTS,
} from "../../data";
import { formatUnit, translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export default function PantryScreen() {
  const locale = useAppStore((s) => s.locale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);

  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const upsertPantryItem = useKitchenStore((s) => s.upsertPantryItem);
  const removePantryItem = useKitchenStore((s) => s.removePantryItem);
  const setLocalPrice = useKitchenStore((s) => s.setLocalPrice);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingPriceItem, setEditingPriceItem] = useState<PantryItem | null>(
    null,
  );
  const [priceInput, setPriceInput] = useState("");
  const [loadingDemo, setLoadingDemo] = useState(false);

  const pantryById = useMemo(
    () => Object.fromEntries(pantry.map((item) => [item.ingredientId, item])),
    [pantry],
  );

  const filteredIngredients = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return INGREDIENTS;
    return INGREDIENTS.filter((ing) => {
      const candidates = [ing.name.ht, ing.name.fr, ...ing.synonyms];
      return candidates.some((text) => normalizeSearch(text).includes(q));
    });
  }, [searchQuery]);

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
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleStepQuantity = async (item: PantryItem, delta: number) => {
    const nextQty = Number((item.quantity + delta).toFixed(2));
    if (nextQty <= 0) {
      await removePantryItem(item.ingredientId);
      return;
    }
    await upsertPantryItem(item.ingredientId, nextQty, item.unit);
  };

  const handleAddIngredient = async (ingredient: Ingredient) => {
    const existing = pantryById[ingredient.id];
    const nextQty = existing ? Number((existing.quantity + 1).toFixed(2)) : 1;
    await upsertPantryItem(
      ingredient.id,
      nextQty,
      existing?.unit ?? ingredient.defaultUnit,
    );
  };

  const openPriceModal = (item: PantryItem) => {
    const currentPrice = getIngredientPriceHTG(
      item.ingredientId,
      localPriceMap,
    );
    setEditingPriceItem(item);
    setPriceInput(String(currentPrice));
  };

  const handleSavePrice = async () => {
    if (!editingPriceItem) return;
    const parsed = Number(priceInput.replace(",", ".").trim());
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await setLocalPrice(editingPriceItem.ingredientId, Math.round(parsed));
    setEditingPriceItem(null);
    setPriceInput("");
  };

  const openAddModal = () => {
    setSearchQuery("");
    setAddModalVisible(true);
  };

  const itemCountLabel =
    pantry.length === 1
      ? translate(locale, "pantry", "itemCountOne")
      : translate(locale, "pantry", "itemCount", { count: pantry.length });

  const editingIngredient = editingPriceItem
    ? INGREDIENT_BY_ID[editingPriceItem.ingredientId]
    : undefined;

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-4 gap-4 pb-10"
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Card */}
        <FadeInView delay={0}>
          <AppCard className="gap-3.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text className="text-lg font-extrabold text-ink">
                  {translate(locale, "pantry", "title")}
                </Text>
                <Text className="text-xs font-semibold text-muted mt-0.5">
                  {itemCountLabel}
                </Text>
              </View>
              <View className="w-10 h-10 rounded-full bg-primary-soft items-center justify-center">
                <Ionicons
                  name="basket-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
            </View>

            <View className="flex-row items-center gap-2.5">
              {APP_CONFIG.features.showDemoDataButton && (
                <AppButton
                  label={translate(locale, "common", "actions.loadDemo")}
                  onPress={handleLoadDemo}
                  loading={loadingDemo}
                  icon="flash-outline"
                  variant="accent"
                  size="sm"
                  className="flex-1"
                />
              )}

              <AppButton
                label={translate(locale, "pantry", "addBtn")}
                onPress={openAddModal}
                icon="add"
                variant="primary"
                size="sm"
                className="flex-1"
              />
            </View>
          </AppCard>
        </FadeInView>

        {/* Empty State or Pantry Card List */}
        {pantry.length === 0 ? (
          <FadeInView delay={50}>
            <EmptyStateCard
              icon="leaf-outline"
              title={translate(locale, "pantry", "title")}
              description={translate(locale, "pantry", "empty")}
              primaryAction={{
                label: translate(locale, "pantry", "addIngredient"),
                onPress: openAddModal,
                icon: "add",
              }}
              secondaryAction={
                APP_CONFIG.features.showDemoDataButton
                  ? {
                      label: translate(locale, "common", "actions.loadDemo"),
                      onPress: handleLoadDemo,
                      icon: "flash-outline",
                      loading: loadingDemo,
                    }
                  : undefined
              }
            />
          </FadeInView>
        ) : (
          <FadeInView delay={50}>
            <View className="gap-3">
              {pantry.map((item) => {
                const ingredient = INGREDIENT_BY_ID[item.ingredientId];
                const priceHTG = getIngredientPriceHTG(
                  item.ingredientId,
                  localPriceMap,
                );

                return (
                  <AppCard key={item.ingredientId} className="gap-3">
                    {/* Top Row: Ingredient Name + Price Badge */}
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="flex-1 text-base font-bold text-ink">
                        {ingredient
                          ? ingredient.name[locale]
                          : item.ingredientId}
                      </Text>

                      <AnimatedPressable
                        onPress={() => openPriceModal(item)}
                        className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full bg-primary-soft border border-primary/20"
                      >
                        <Text className="text-xs font-extrabold text-primary">
                          {priceHTG} {APP_CONFIG.currency.code}
                        </Text>
                        <Ionicons
                          name="pencil-outline"
                          size={12}
                          color={colors.primary}
                        />
                      </AnimatedPressable>
                    </View>

                    {/* Bottom Row: Quantity + Unit with Stepper */}
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm font-semibold text-muted">
                        {item.quantity} {formatUnit(item.unit, locale)}
                      </Text>

                      <View className="flex-row items-center gap-2.5">
                        <AnimatedPressable
                          onPress={() => handleStepQuantity(item, -1)}
                          className="w-8 h-8 rounded-full bg-surface border border-border items-center justify-center"
                        >
                          <Ionicons
                            name={
                              item.quantity <= 1 ? "trash-outline" : "remove"
                            }
                            size={16}
                            color={
                              item.quantity <= 1 ? colors.danger : colors.ink
                            }
                          />
                        </AnimatedPressable>

                        <Text className="text-sm font-extrabold text-ink min-w-[28px] text-center">
                          {item.quantity}
                        </Text>

                        <AnimatedPressable
                          onPress={() => handleStepQuantity(item, 1)}
                          className="w-8 h-8 rounded-full bg-primary items-center justify-center"
                        >
                          <Ionicons
                            name="add"
                            size={16}
                            color={colors.onPrimary}
                          />
                        </AnimatedPressable>
                      </View>
                    </View>
                  </AppCard>
                );
              })}
            </View>
          </FadeInView>
        )}
      </ScrollView>

      {/* Modal: Edit Local Price */}
      <BottomSheetModal
        visible={editingPriceItem !== null}
        onClose={() => setEditingPriceItem(null)}
        title={translate(locale, "pantry", "editPriceTitle", {
          currency: APP_CONFIG.currency.code,
        })}
        subtitle={
          editingPriceItem
            ? `${editingIngredient ? editingIngredient.name[locale] : editingPriceItem.ingredientId} • ${translate(locale, "pantry", "pricePerUnit", { unit: formatUnit(editingPriceItem.unit, locale) })}`
            : undefined
        }
      >
        <View className="gap-4 pt-1">
          <View className="flex-row items-center bg-surface rounded-xl border border-border px-3.5">
            <TextInput
              value={priceInput}
              onChangeText={setPriceInput}
              keyboardType="numeric"
              placeholder={translate(locale, "pantry", "pricePlaceholder")}
              placeholderTextColor={colors.muted}
              autoFocus
              onSubmitEditing={handleSavePrice}
              className="flex-1 py-3 text-base font-bold text-ink"
            />
            <Text className="text-sm font-bold text-muted">
              {APP_CONFIG.currency.code}
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <AppButton
              label={translate(locale, "common", "actions.cancel")}
              onPress={() => setEditingPriceItem(null)}
              variant="secondary"
              size="md"
              className="flex-1"
            />
            <AppButton
              label={translate(locale, "common", "actions.save")}
              onPress={handleSavePrice}
              variant="primary"
              size="md"
              className="flex-1"
            />
          </View>
        </View>
      </BottomSheetModal>

      {/* Modal: Search & Add Ingredient */}
      <BottomSheetModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        title={translate(locale, "pantry", "addIngredient")}
      >
        <View className="flex-row items-center gap-2 bg-surface px-3 rounded-xl border border-border">
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={translate(locale, "pantry", "searchPlaceholder")}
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
              {translate(locale, "pantry", "noSearchResults")}
            </Text>
          }
          renderItem={({ item: ing }) => {
            const existing = pantryById[ing.id];
            const priceHTG = getIngredientPriceHTG(ing.id, localPriceMap);

            return (
              <AnimatedPressable
                onPress={() => handleAddIngredient(ing)}
                className="flex-row items-center justify-between p-3.5 rounded-xl bg-surface border border-border"
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-bold text-ink">
                    {ing.name[locale]}
                  </Text>
                  <Text className="text-xs text-muted mt-0.5">
                    {priceHTG} {APP_CONFIG.currency.code} /{" "}
                    {formatUnit(ing.defaultUnit, locale)}
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  {existing && (
                    <Badge
                      label={translate(locale, "pantry", "inPantryBadge", {
                        qty: existing.quantity,
                      })}
                      variant="success"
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
    </View>
  );
}
